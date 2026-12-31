use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use axum::Router;
use axum::body::Body;
use axum::extract::{Path, Request, State};
use axum::http::header::{CACHE_CONTROL, LOCATION};
use axum::http::{HeaderName, HeaderValue, StatusCode, Uri};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{any, get};
use tower_http::compression::CompressionLayer;
use tower_http::services::{ServeDir, ServeFile};
use tower_http::set_status::SetStatus;
use tower_http::trace::TraceLayer;

type StaticServeDir = ServeDir<SetStatus<ServeFile>>;

#[derive(Clone)]
pub struct FrontendConfig {
    pub static_dir: PathBuf,
    pub backend_url: String,
    pub client: reqwest::Client,
}

impl FrontendConfig {
    pub fn new(static_dir: PathBuf, backend_url: impl Into<String>) -> Self {
        let backend_url = backend_url.into().trim_end_matches('/').to_string();
        let client = reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(10))
            .timeout(Duration::from_secs(120))
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .expect("Impossible d'initialiser le client HTTP du proxy");

        Self {
            static_dir,
            backend_url,
            client,
        }
    }
}

pub fn build_router(config: FrontendConfig) -> Router {
    let not_found_file = config.static_dir.join("404.html");
    let serve_dir = ServeDir::new(&config.static_dir)
        .append_index_html_on_directories(true)
        .not_found_service(ServeFile::new(not_found_file));

    let state = Arc::new(config);

    let static_router = Router::new()
        .route("/plants/{id}", get(legacy_plant_redirect))
        .route("/plants/{id}/", get(legacy_plant_redirect))
        .fallback_service(serve_dir.clone())
        .with_state(serve_dir)
        .layer(middleware::from_fn(cache_headers_middleware));

    Router::new()
        .route("/api", any(proxy_api))
        .route("/api/{*path}", any(proxy_api))
        .with_state(state)
        .merge(static_router)
        .layer(CompressionLayer::new())
        .layer(TraceLayer::new_for_http())
}

async fn legacy_plant_redirect(
    Path(id): Path<String>,
    uri: Uri,
    State(serve_dir): State<StaticServeDir>,
    req: Request,
) -> Response {
    if !id.is_empty() && id.chars().all(|c| c.is_ascii_digit()) {
        let location = match uri.query() {
            Some(q) if !q.is_empty() => format!("/plants/detail/?id={id}&{q}"),
            _ => format!("/plants/detail/?id={id}"),
        };

        if let Ok(header_val) = HeaderValue::from_str(&location) {
            return (StatusCode::PERMANENT_REDIRECT, [(LOCATION, header_val)]).into_response();
        }
    }

    // Pour les sous-routes non numériques (ex. /plants/semis, /plants/detail), servir le fichier statique.
    use tower::ServiceExt;
    match serve_dir.oneshot(req).await {
        Ok(res) => res.into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

async fn cache_headers_middleware(req: Request, next: Next) -> Response {
    let path = req.uri().path().to_string();
    let mut res = next.run(req).await;

    if res.status().is_success() && !res.headers().contains_key(CACHE_CONTROL) {
        let cache_value = if path.starts_with("/_next/static/") {
            HeaderValue::from_static("public, max-age=31536000, immutable")
        } else if path.ends_with(".html")
            || path.ends_with('/')
            || !path.rsplit('/').next().unwrap_or("").contains('.')
        {
            HeaderValue::from_static("no-cache")
        } else {
            HeaderValue::from_static("public, max-age=3600")
        };

        res.headers_mut().insert(CACHE_CONTROL, cache_value);
    }

    res
}

fn is_hop_by_hop(name: &HeaderName) -> bool {
    matches!(
        name.as_str(),
        "connection"
            | "keep-alive"
            | "proxy-authenticate"
            | "proxy-authorization"
            | "proxy-connection"
            | "te"
            | "trailer"
            | "transfer-encoding"
            | "upgrade"
            | "host"
    )
}

async fn proxy_api(State(config): State<Arc<FrontendConfig>>, req: Request) -> Response {
    let method = req.method().clone();
    let path_and_query = req
        .uri()
        .path_and_query()
        .map(|pq| pq.as_str())
        .unwrap_or("/api");
    let target_url = format!("{}{}", config.backend_url, path_and_query);

    let mut upstream_req = config.client.request(method, &target_url);

    for (name, value) in req.headers() {
        if !is_hop_by_hop(name) {
            upstream_req = upstream_req.header(name, value);
        }
    }

    let body_stream = req.into_body().into_data_stream();
    upstream_req = upstream_req.body(reqwest::Body::wrap_stream(body_stream));

    match upstream_req.send().await {
        Ok(upstream_resp) => {
            let status = upstream_resp.status();
            let mut builder = Response::builder().status(status);

            if let Some(headers) = builder.headers_mut() {
                for (name, value) in upstream_resp.headers() {
                    if !is_hop_by_hop(name) {
                        headers.append(name, value.clone());
                    }
                }
            }

            let stream = upstream_resp.bytes_stream();
            builder
                .body(Body::from_stream(stream))
                .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
        }
        Err(err) => {
            tracing::error!(target_url = %target_url, error = %err, "Erreur proxy vers le backend");
            let payload = r#"{"erreur":{"code":"BACKEND_INDISPONIBLE","message":"Le serveur backend est temporairement inaccessible."}}"#;
            (
                StatusCode::BAD_GATEWAY,
                [(http::header::CONTENT_TYPE, "application/json; charset=utf-8")],
                payload,
            )
                .into_response()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::routing::post;
    use http_body_util::BodyExt;
    use std::fs;
    use tempfile::TempDir;
    use tower::ServiceExt;

    fn create_sample_static_dir() -> TempDir {
        let dir = TempDir::new().expect("tempdir");
        fs::write(dir.path().join("index.html"), "<html>Accueil</html>").unwrap();
        fs::write(dir.path().join("404.html"), "<html>Introuvable</html>").unwrap();

        fs::create_dir_all(dir.path().join("plants/semis")).unwrap();
        fs::write(
            dir.path().join("plants/semis/index.html"),
            "<html>Semis</html>",
        )
        .unwrap();

        fs::create_dir_all(dir.path().join("plants/detail")).unwrap();
        fs::write(
            dir.path().join("plants/detail/index.html"),
            "<html>Detail</html>",
        )
        .unwrap();

        fs::create_dir_all(dir.path().join("_next/static/chunks")).unwrap();
        fs::write(
            dir.path().join("_next/static/chunks/app.js"),
            "console.log('ok');",
        )
        .unwrap();

        dir
    }

    #[tokio::test]
    async fn sert_fichiers_statiques_et_cache_headers() {
        let dir = create_sample_static_dir();
        let app = build_router(FrontendConfig::new(
            dir.path().to_path_buf(),
            "http://127.0.0.1:9",
        ));

        let res = app
            .clone()
            .oneshot(Request::builder().uri("/").body(Body::empty()).unwrap())
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        assert_eq!(res.headers().get(CACHE_CONTROL).unwrap(), "no-cache");
        let body = res.into_body().collect().await.unwrap().to_bytes();
        assert_eq!(body, "<html>Accueil</html>");

        let res_chunk = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/_next/static/chunks/app.js")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res_chunk.status(), StatusCode::OK);
        assert_eq!(
            res_chunk.headers().get(CACHE_CONTROL).unwrap(),
            "public, max-age=31536000, immutable"
        );
    }

    #[tokio::test]
    async fn redirige_anciennes_urls_plants_numeriques_uniquement() {
        let dir = create_sample_static_dir();
        let app = build_router(FrontendConfig::new(
            dir.path().to_path_buf(),
            "http://127.0.0.1:9",
        ));

        let res_legacy = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/plants/42?action=repiquer")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res_legacy.status(), StatusCode::PERMANENT_REDIRECT);
        assert_eq!(
            res_legacy.headers().get(LOCATION).unwrap(),
            "/plants/detail/?id=42&action=repiquer"
        );

        let res_semis = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/plants/semis/")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res_semis.status(), StatusCode::OK);
        let body = res_semis.into_body().collect().await.unwrap().to_bytes();
        assert_eq!(body, "<html>Semis</html>");
    }

    #[tokio::test]
    async fn renvoie_404_html_pour_route_inconnue() {
        let dir = create_sample_static_dir();
        let app = build_router(FrontendConfig::new(
            dir.path().to_path_buf(),
            "http://127.0.0.1:9",
        ));

        let res = app
            .oneshot(
                Request::builder()
                    .uri("/route-inexistante")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::NOT_FOUND);
        let body = res.into_body().collect().await.unwrap().to_bytes();
        assert_eq!(body, "<html>Introuvable</html>");
    }

    #[tokio::test]
    async fn proxifie_api_vers_backend_et_gere_502() {
        let dir = create_sample_static_dir();

        // Démarrer un mini serveur backend de test
        let mock_backend = Router::new().route(
            "/api/echo",
            post(|uri: Uri, body: String| async move {
                (
                    StatusCode::CREATED,
                    format!("query={:?};body={body}", uri.query()),
                )
            }),
        );
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        tokio::spawn(async move {
            axum::serve(listener, mock_backend).await.unwrap();
        });

        let app = build_router(FrontendConfig::new(
            dir.path().to_path_buf(),
            format!("http://{addr}"),
        ));

        let res = app
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/echo?foo=bar")
                    .header("content-type", "text/plain")
                    .body(Body::from("bonjour"))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::CREATED);
        let body = res.into_body().collect().await.unwrap().to_bytes();
        assert_eq!(body, "query=Some(\"foo=bar\");body=bonjour");

        // Vérifier le 502 JSON lorsque le backend est indisponible
        let app_down = build_router(FrontendConfig::new(
            dir.path().to_path_buf(),
            "http://127.0.0.1:1",
        ));
        let res_down = app_down
            .oneshot(
                Request::builder()
                    .uri("/api/occupation")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res_down.status(), StatusCode::BAD_GATEWAY);
        let body_down = res_down.into_body().collect().await.unwrap().to_bytes();
        let body_str = std::str::from_utf8(&body_down).unwrap();
        assert!(body_str.contains("BACKEND_INDISPONIBLE"));
    }
}
