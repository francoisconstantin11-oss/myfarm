use std::collections::HashMap;
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::routing::get;
use axum::{Json, Router};
use serde_json::{json, Value};

use crate::db::AppState;
use crate::error::{AppError, AppResult};
use crate::modules::recoltes as rec;
use crate::routes::{lock_db, parse_id, qp_i64, qp_str};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/recoltes", get(get_recoltes).post(post_recolte))
        .route(
            "/api/gaspillages",
            get(get_gaspillages).post(post_gaspillage),
        )
        .route(
            "/api/motifs-gaspillage",
            get(get_motifs).post(post_motif),
        )
        .route(
            "/api/motifs-gaspillage/{id}",
            get(get_motif).patch(patch_motif).delete(delete_motif),
        )
}

async fn get_recoltes(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let filtres = rec::FiltresRecoltesInput {
        variete_id: qp_i64(&q, "varieteId")?,
        culture_id: qp_i64(&q, "cultureId")?,
        plant_id: qp_i64(&q, "plantId")?,
        groupe_id: qp_i64(&q, "groupeId")?,
        type_recolte: qp_str(&q, "type"),
        date_debut: qp_str(&q, "dateDebut"),
        date_fin: qp_str(&q, "dateFin"),
        campagne_id: qp_i64(&q, "campagneId")?,
    };
    let conn = lock_db(&state)?;
    let recoltes = rec::lister_recoltes(&conn, filtres)?;
    Ok(Json(json!({ "recoltes": recoltes })))
}

async fn post_recolte(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: rec::EnregistrerRecolteInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let res = rec::enregistrer_recolte(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(res)?)))
}

async fn get_gaspillages(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let filtres = rec::FiltresGaspillagesInput {
        variete_id: qp_i64(&q, "varieteId")?,
        culture_id: qp_i64(&q, "cultureId")?,
        motif_id: qp_i64(&q, "motifId")?,
        plant_id: qp_i64(&q, "plantId")?,
        date_debut: qp_str(&q, "dateDebut"),
        date_fin: qp_str(&q, "dateFin"),
        campagne_id: qp_i64(&q, "campagneId")?,
    };
    let conn = lock_db(&state)?;
    let gaspillages = rec::lister_gaspillages(&conn, filtres)?;
    Ok(Json(json!({ "gaspillages": gaspillages })))
}

async fn post_gaspillage(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: rec::EnregistrerGaspillageInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let res = rec::enregistrer_gaspillage(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(res)?)))
}

async fn get_motifs(State(state): State<AppState>) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let motifs = rec::lister_motifs_gaspillage(&conn)?;
    Ok(Json(json!({ "motifs": motifs })))
}

async fn post_motif(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let nom = body
        .get("nom")
        .and_then(|v| v.as_str())
        .ok_or_else(|| AppError::validation("Le nom du motif de gaspillage est obligatoire."))?;
    let conn = lock_db(&state)?;
    let created = rec::creer_motif_gaspillage(&conn, nom)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn get_motif(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let motif = rec::obtenir_motif_gaspillage(&conn, parse_id(&id, "de motif")?)?;
    Ok(Json(serde_json::to_value(motif)?))
}

async fn patch_motif(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let nom = body
        .get("nom")
        .and_then(|v| v.as_str())
        .ok_or_else(|| AppError::validation("Le nom du motif de gaspillage est obligatoire."))?;
    let conn = lock_db(&state)?;
    let updated = rec::modifier_motif_gaspillage(&conn, parse_id(&id, "de motif")?, nom)?;
    Ok(Json(serde_json::to_value(updated)?))
}

async fn delete_motif(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let deleted = rec::supprimer_motif_gaspillage(&conn, parse_id(&id, "de motif")?)?;
    Ok(Json(serde_json::to_value(deleted)?))
}
