use std::collections::HashMap;
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::routing::{get, post};
use axum::{Json, Router};
use serde_json::{json, Value};

use crate::db::AppState;
use crate::error::AppResult;
use crate::modules::achat as ac;
use crate::routes::{lock_db, parse_id, qp_i64, qp_str};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/achats", get(get_achats).post(post_achat))
        .route("/api/achats/{id}", get(get_achat).delete(delete_achat))
        .route("/api/achats/{id}/realiser", post(post_achat_realiser))
}

async fn get_achats(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let filtres = ac::FiltrerAchatsInput {
        statut: qp_str(&q, "statut"),
        achat_type: qp_str(&q, "type"),
        origine: qp_str(&q, "origine"),
        variete_id: qp_i64(&q, "varieteId")?,
        date_debut: qp_str(&q, "dateDebut"),
        date_fin: qp_str(&q, "dateFin"),
    };
    let conn = lock_db(&state)?;
    let items = ac::lister_achats(&conn, filtres)?;
    Ok(Json(json!({ "items": items })))
}

async fn post_achat(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: ac::CreerAchatARealiserInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let created = ac::creer_achat_a_realiser(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn get_achat(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let detail = ac::obtenir_achat(&conn, parse_id(&id, "d'achat")?)?;
    Ok(Json(serde_json::to_value(detail)?))
}

async fn delete_achat(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let deleted = ac::supprimer_achat(&conn, parse_id(&id, "d'achat")?)?;
    Ok(Json(serde_json::to_value(deleted)?))
}

async fn post_achat_realiser(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let input: ac::EnregistrerAchatRealiseInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let res = ac::enregistrer_achat_realise(&conn, parse_id(&id, "d'achat")?, input)?;
    Ok(Json(serde_json::to_value(res)?))
}
