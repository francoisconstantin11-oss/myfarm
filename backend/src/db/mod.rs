pub mod seed;
pub mod seed_data;

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use rusqlite::backup::Backup;
use rusqlite::Connection;

use crate::error::{AppError, AppResult};

pub const INIT_SQL: &str = include_str!("../../migrations/0000_init.sql");

#[derive(Clone)]
pub struct AppState {
    pub db: Arc<Mutex<Connection>>,
}

impl AppState {
    pub fn new(conn: Connection) -> Self {
        Self {
            db: Arc::new(Mutex::new(conn)),
        }
    }

    pub fn from_path(path: &Path) -> AppResult<Self> {
        let conn = open_db(path)?;
        Ok(Self::new(conn))
    }

    pub fn in_memory() -> AppResult<Self> {
        let conn = open_memory_db()?;
        Ok(Self::new(conn))
    }
}

pub fn resolve_database_path() -> PathBuf {
    if let Ok(raw) = std::env::var("DATABASE_PATH") {
        let trimmed = raw.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    PathBuf::from("./data/serre.db")
}

pub fn open_db(path: &Path) -> AppResult<Connection> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() && !parent.exists() {
            std::fs::create_dir_all(parent)
                .map_err(|e| AppError::internal(format!("Impossible de créer le dossier DB : {e}")))?;
        }
    }
    let conn = Connection::open(path)?;
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "foreign_keys", "ON")?;
    conn.pragma_update(None, "busy_timeout", 5000)?;
    Ok(conn)
}

pub fn open_memory_db() -> AppResult<Connection> {
    let conn = Connection::open_in_memory()?;
    conn.pragma_update(None, "foreign_keys", "ON")?;
    apply_migrations(&conn)?;
    Ok(conn)
}

/// Applies the Drizzle-compatible SQLite schema idempotently.
/// If the core tables already exist (e.g. existing `serre.db` created by Node/Drizzle),
/// this is a no-op so existing data is preserved 100%.
pub fn apply_migrations(conn: &Connection) -> AppResult<()> {
    conn.pragma_update(None, "foreign_keys", "ON")?;
    let already_initialized: bool = conn.query_row(
        "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='culture')",
        [],
        |row| row.get(0),
    )?;

    if already_initialized {
        ensure_journal_deplacement_migration(conn)?;
        return Ok(());
    }

    for stmt in INIT_SQL.split("--> statement-breakpoint") {
        let trimmed = stmt.trim();
        if !trimmed.is_empty() {
            conn.execute_batch(trimmed)?;
        }
    }
    Ok(())
}

/// Ensures existing `journal_operations` tables accept `'déplacement'` in their CHECK constraint.
fn ensure_journal_deplacement_migration(conn: &Connection) -> AppResult<()> {
    let ddl: Option<String> = conn
        .query_row(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='journal_operations'",
            [],
            |row| row.get(0),
        )
        .ok();

    let Some(table_sql) = ddl else {
        return Ok(());
    };
    if table_sql.contains("'déplacement'") {
        return Ok(());
    }

    with_savepoint(conn, "sp_mig_journal_deplacement", |tx| {
        tx.execute_batch(
            r#"
            CREATE TABLE `journal_operations_new` (
                `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
                `date` text NOT NULL,
                `type_operation` text NOT NULL,
                `details` text,
                `resultat` text,
                `operation_source` text,
                `created_at` text NOT NULL,
                CONSTRAINT "chk_journal_type_operation" CHECK("type_operation" IN ('semis', 'germination', 'déplacement', 'repiquage', 'récolte', 'arrachage', 'production de graines', 'achat', 'maintenance', 'distribution d''alimentation', 'apport de sels minéraux', 'mesure d''eau', 'note libre'))
            );
            INSERT INTO `journal_operations_new` (`id`, `date`, `type_operation`, `details`, `resultat`, `operation_source`, `created_at`)
            SELECT `id`, `date`, `type_operation`, `details`, `resultat`, `operation_source`, `created_at`
            FROM `journal_operations`;
            DROP TABLE `journal_operations`;
            ALTER TABLE `journal_operations_new` RENAME TO `journal_operations`;
            CREATE INDEX `idx_journal_operations_date` ON `journal_operations` (`date`);
            CREATE INDEX `idx_journal_operations_type` ON `journal_operations` (`type_operation`);
            "#,
        )?;
        Ok(())
    })
}

/// Performs a hot consistent SQLite backup (WAL-safe) and rotates old backups.
pub fn backup_database(
    db_path: &Path,
    backup_dir: &Path,
    keep: usize,
) -> AppResult<PathBuf> {
    if !backup_dir.exists() {
        std::fs::create_dir_all(backup_dir)
            .map_err(|e| AppError::internal(format!("Impossible de créer le dossier backup : {e}")))?;
    }

    let timestamp = chrono::Local::now().format("%Y-%m-%d-%H%M%S");
    let dest_path = backup_dir.join(format!("serre-{timestamp}.db"));

    let src = Connection::open(db_path)?;
    let mut dst = Connection::open(&dest_path)?;
    {
        let backup = Backup::new(&src, &mut dst)?;
        backup.run_to_completion(100, std::time::Duration::from_millis(10), None)?;
    }

    // Rotate backups (keep newest `keep` files matching serre-*.db)
    if keep > 0 {
        let mut files: Vec<PathBuf> = std::fs::read_dir(backup_dir)
            .map_err(|e| AppError::internal(e.to_string()))?
            .filter_map(|entry| entry.ok().map(|e| e.path()))
            .filter(|p| {
                p.file_name()
                    .and_then(|n| n.to_str())
                    .map(|n| n.starts_with("serre-") && n.ends_with(".db"))
                    .unwrap_or(false)
            })
            .collect();
        files.sort();
        if files.len() > keep {
            for old in &files[..files.len() - keep] {
                let _ = std::fs::remove_file(old);
            }
        }
    }

    Ok(dest_path)
}

/// Runs `f` inside a SQLite SAVEPOINT (works both at top-level and nested inside another savepoint/transaction).
pub fn with_savepoint<T>(
    conn: &Connection,
    name: &str,
    f: impl FnOnce(&Connection) -> AppResult<T>,
) -> AppResult<T> {
    conn.execute_batch(&format!("SAVEPOINT {name}"))?;
    match f(conn) {
        Ok(val) => {
            conn.execute_batch(&format!("RELEASE SAVEPOINT {name}"))?;
            Ok(val)
        }
        Err(err) => {
            let _ = conn.execute_batch(&format!("ROLLBACK TO SAVEPOINT {name}; RELEASE SAVEPOINT {name}"));
            Err(err)
        }
    }
}

