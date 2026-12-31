use std::net::SocketAddr;
use std::path::PathBuf;
use std::time::Duration;

use serre_frontend::{FrontendConfig, build_router};
use tracing_subscriber::EnvFilter;

fn resolve_port() -> u16 {
    std::env::var("FRONTEND_PORT")
        .or_else(|_| std::env::var("PORT"))
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(3000)
}

fn resolve_host() -> String {
    std::env::var("FRONTEND_HOST")
        .or_else(|_| std::env::var("HOSTNAME"))
        .unwrap_or_else(|_| "0.0.0.0".to_string())
}

fn resolve_static_dir() -> PathBuf {
    std::env::var("STATIC_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("/app/static"))
}

fn resolve_backend_url() -> String {
    std::env::var("BACKEND_URL").unwrap_or_else(|_| "http://127.0.0.1:8080".to_string())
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
        "serve" => {
            let host = resolve_host();
            let port = resolve_port();
            let static_dir = resolve_static_dir();
            let backend_url = resolve_backend_url();

            let addr: SocketAddr = format!("{host}:{port}")
                .parse()
                .expect("Adresse d'écoute invalide (FRONTEND_HOST / PORT)");

            tracing::info!(
                listen = %addr,
                static_dir = %static_dir.display(),
                backend_url = %backend_url,
                "Démarrage du serveur frontend Rust MyFarm Passion"
            );

            let router = build_router(FrontendConfig::new(static_dir, backend_url));
            let listener = tokio::net::TcpListener::bind(addr)
                .await
                .expect("Impossible de lier le socket TCP du serveur frontend");

            axum::serve(listener, router)
                .with_graceful_shutdown(shutdown_signal())
                .await
                .expect("Erreur critique du serveur HTTP frontend");
        }
        other => {
            eprintln!("Sous-commande inconnue : '{other}'. Commandes supportées : serve, healthcheck");
            std::process::exit(2);
        }
    }
}
