use std::net::SocketAddr;
use std::path::PathBuf;
use std::time::Duration;
use tracing_subscriber::EnvFilter;

use serre_backend::db::{
    apply_migrations, backup_database, open_db, resolve_database_path, restore_database,
    seed::seed_database, AppState,
};
use serre_backend::routes::build_router;

fn resolve_port() -> u16 {
    std::env::var("BACKEND_PORT")
        .or_else(|_| std::env::var("PORT"))
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(8080)
}

fn resolve_backup_dir(db_path: &std::path::Path) -> PathBuf {
    std::env::var("BACKUP_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| {
            db_path
                .parent()
                .map(|p| p.join("backups"))
                .unwrap_or_else(|| PathBuf::from("./data/backups"))
        })
}

fn resolve_backup_keep(args: &[String], default_keep: usize) -> usize {
    args.windows(2)
        .find(|w| w[0] == "--keep")
        .and_then(|w| w[1].parse::<usize>().ok())
        .or_else(|| {
            std::env::var("BACKUP_RETENTION")
                .ok()
                .and_then(|v| v.parse::<usize>().ok())
        })
        .unwrap_or(default_keep)
}

async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };

    #[cfg(unix)]
    let terminate = async {
        if let Ok(mut sigterm) =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        {
            sigterm.recv().await;
        }
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
}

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
        "healthcheck" => {
            let url = args
                .windows(2)
                .find(|w| w[0] == "--url")
                .map(|w| w[1].clone())
                .unwrap_or_else(|| {
                    format!("http://127.0.0.1:{}/api/occupation", resolve_port())
                });

            let client = reqwest::Client::builder()
                .timeout(Duration::from_secs(4))
                .build();

            match client {
                Ok(c) => match c.get(&url).send().await {
                    Ok(resp) if resp.status().is_success() => std::process::exit(0),
                    Ok(resp) => {
                        eprintln!(
                            "[healthcheck] Échec sur {url} : HTTP {}",
                            resp.status().as_u16()
                        );
                        std::process::exit(1);
                    }
                    Err(e) => {
                        eprintln!("[healthcheck] Erreur de connexion sur {url} : {e}");
                        std::process::exit(1);
                    }
                },
                Err(e) => {
                    eprintln!("[healthcheck] Impossible d'initialiser le client HTTP : {e}");
                    std::process::exit(1);
                }
            }
        }
        "db-exists" => {
            let db_path = resolve_database_path();
            let exists = std::fs::metadata(&db_path)
                .map(|m| m.is_file() && m.len() > 0)
                .unwrap_or(false);
            std::process::exit(if exists { 0 } else { 1 });
        }
        "restore" => {
            let Some(source_arg) = args.get(2) else {
                eprintln!("Usage : serre-backend restore <chemin_fichier_source>");
                std::process::exit(1);
            };
            let source_path = PathBuf::from(source_arg);
            let db_path = resolve_database_path();
            match restore_database(&source_path, &db_path) {
                Ok(()) => {
                    println!(
                        "Base SQLite restaurée : {} -> {}",
                        source_path.display(),
                        db_path.display()
                    );
                }
                Err(e) => {
                    eprintln!("Échec de la restauration SQLite : {e}");
                    std::process::exit(1);
                }
            }
        }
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
            let keep = resolve_backup_keep(&args, 14);
            let backup_dir = resolve_backup_dir(&db_path);
            let dest = backup_database(&db_path, &backup_dir, keep)
                .expect("Échec de la sauvegarde SQLite");
            println!("Sauvegarde SQLite créée : {}", dest.display());
        }
        "backup-loop" => {
            let db_path = resolve_database_path();
            let keep = resolve_backup_keep(&args, 30);
            let backup_dir = resolve_backup_dir(&db_path);
            let interval_secs = args
                .windows(2)
                .find(|w| w[0] == "--interval")
                .and_then(|w| w[1].parse::<u64>().ok())
                .or_else(|| {
                    std::env::var("BACKUP_INTERVAL_SECONDS")
                        .ok()
                        .and_then(|v| v.parse::<u64>().ok())
                })
                .unwrap_or(86_400)
                .max(1);

            println!(
                "[serre-backup] Démarré (intervalle: {interval_secs}s, rétention: {keep})."
            );

            loop {
                match backup_database(&db_path, &backup_dir, keep) {
                    Ok(dest) => {
                        println!("[serre-backup] Sauvegarde SQLite créée : {}", dest.display());
                    }
                    Err(e) => {
                        eprintln!("[serre-backup] Erreur lors de la sauvegarde : {e}");
                    }
                }

                tokio::select! {
                    _ = tokio::time::sleep(Duration::from_secs(interval_secs)) => {},
                    _ = shutdown_signal() => {
                        println!("[serre-backup] Arrêt demandé.");
                        break;
                    }
                }
            }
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
            let port = resolve_port();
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
