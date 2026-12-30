use std::collections::HashMap;
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::routing::get;
use axum::{Json, Router};
use serde_json::{json, Value};

use crate::db::AppState;
use crate::error::AppResult;
use crate::modules::tracabilite as tr;
use crate::routes::{lock_db, parse_id, qp_i64, qp_i64_any, qp_str};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/journal", get(get_journal).post(post_journal))
        .route("/api/campagnes", get(get_campagnes).post(post_campagne))
        .route(
            "/api/campagnes/{id}",
            get(get_campagne)
                .patch(patch_campagne)
                .delete(delete_campagne),
        )
}

async fn get_journal(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let filtres = tr::FiltresJournalInput {
        campagne_id: qp_i64(&q, "campagneId")?,
        type_operation: qp_str(&q, "typeOperation"),
        date_debut: qp_str(&q, "dateDebut"),
        date_fin: qp_str(&q, "dateFin"),
        recherche: qp_str(&q, "recherche"),
        limit: qp_i64(&q, "limit")?,
        offset: qp_i64_any(&q, "offset")?,
    };
    let conn = lock_db(&state)?;
    let res = tr::lister_journal(&conn, filtres)?;
    Ok(Json(serde_json::to_value(res)?))
}

async fn post_journal(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: tr::AjouterNoteLibreInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let note = tr::ajouter_note_libre(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(note)?)))
}

async fn get_campagnes(State(state): State<AppState>) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let items = tr::lister_campagnes(&conn)?;
    Ok(Json(json!({ "items": items })))
}

async fn post_campagne(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: tr::CreerCampagneInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let created = tr::creer_campagne(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn get_campagne(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let detail = tr::obtenir_campagne(&conn, parse_id(&id, "de campagne")?)?;
    Ok(Json(serde_json::to_value(detail)?))
}

async fn patch_campagne(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let input: tr::ModifierCampagneInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let updated = tr::modifier_campagne(&conn, parse_id(&id, "de campagne")?, input)?;
    Ok(Json(serde_json::to_value(updated)?))
}

async fn delete_campagne(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let deleted = tr::supprimer_campagne(&conn, parse_id(&id, "de campagne")?)?;
    Ok(Json(serde_json::to_value(deleted)?))
}
