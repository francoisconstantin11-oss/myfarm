use std::net::SocketAddr;
use std::path::PathBuf;
use tracing_subscriber::EnvFilter;

use serre_backend::db::{
    apply_migrations, backup_database, open_db, resolve_database_path, seed::seed_database,
    AppState,
};
use serre_backend::routes::build_router;

#[tokio::main]
async fn main() {
    let _ = dotenvy::dotenv();

    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .init();

    let args: Vec<String> = std::env::args().collect();
    let cmd = args.get(1).map(String::as_str).unwrap_or("serve");

    match cmd {
        "migrate" => {
            let db_path = resolve_database_path();
            let conn = open_db(&db_path).expect("Impossible d'ouvrir la base SQLite");
            apply_migrations(&conn).expect("Échec des migrations SQLite");
            println!(
                "Migrations SQLite appliquées avec succès ({}).",
                db_path.display()
            );
        }
        "seed" => {
            let demo = args.iter().any(|a| a == "--demo")
                || std::env::var("SEED_DEMO")
                    .map(|v| v.eq_ignore_ascii_case("true"))
                    .unwrap_or(false);
            let db_path = resolve_database_path();
            let mut conn = open_db(&db_path).expect("Impossible d'ouvrir la base SQLite");
            apply_migrations(&conn).expect("Échec des migrations SQLite");
            let summary = seed_database(&mut conn, demo, None).expect("Échec du seed SQLite");
            println!(
                "Seed MyFarm Passion terminé : {}",
                serde_json::to_string_pretty(&summary).unwrap()
            );
        }
        "backup" => {
            let db_path = resolve_database_path();
            let keep = args
                .windows(2)
                .find(|w| w[0] == "--keep")
                .and_then(|w| w[1].parse::<usize>().ok())
                .or_else(|| {
                    std::env::var("BACKUP_RETENTION")
                        .ok()
                        .and_then(|v| v.parse::<usize>().ok())
                })
                .unwrap_or(14);
            let backup_dir = std::env::var("BACKUP_DIR")
                .map(PathBuf::from)
                .unwrap_or_else(|_| {
                    db_path
                        .parent()
                        .map(|p| p.join("backups"))
                        .unwrap_or_else(|| PathBuf::from("./data/backups"))
                });
            let dest = backup_database(&db_path, &backup_dir, keep)
                .expect("Échec de la sauvegarde SQLite");
            println!("Sauvegarde SQLite créée : {}", dest.display());
        }
        _ => {
            let db_path = resolve_database_path();
            let mut conn = open_db(&db_path).expect("Impossible d'ouvrir la base SQLite");
            apply_migrations(&conn).expect("Échec des migrations SQLite");
            let demo = std::env::var("SEED_DEMO")
                .map(|v| v.eq_ignore_ascii_case("true"))
                .unwrap_or(false);
            let _ = seed_database(&mut conn, demo, None).expect("Échec du seed initial");

            let state = AppState::new(conn);
            let app = build_router(state);

            let host = std::env::var("BACKEND_HOST").unwrap_or_else(|_| "0.0.0.0".to_string());
            let port: u16 = std::env::var("BACKEND_PORT")
                .or_else(|_| std::env::var("PORT"))
                .ok()
                .and_then(|p| p.parse().ok())
                .unwrap_or(8080);
            let addr: SocketAddr = format!("{host}:{port}")
                .parse()
                .expect("Adresse d'écoute invalide");

            tracing::info!(
                "Serre Aquaponique Rust backend v{} écoute sur http://{addr} (DB: {})",
                serre_backend::version(),
                db_path.display()
            );

            let listener = tokio::net::TcpListener::bind(addr)
                .await
                .expect("Impossible de lier le port TCP");
            axum::serve(listener, app)
                .await
                .expect("Erreur fatale du serveur HTTP");
        }
    }
}
