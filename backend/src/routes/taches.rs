use std::collections::HashMap;
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::routing::get;
use axum::{Json, Router};
use serde_json::{json, Value};

use crate::db::AppState;
use crate::error::{AppError, AppResult};
use crate::modules::taches as ta;
use crate::routes::{lock_db, parse_id, qp_bool, qp_i64, qp_i64_any, qp_str};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/types-taches", get(get_types_taches).post(post_type_tache))
        .route(
            "/api/types-taches/{id}",
            get(get_type_tache)
                .patch(patch_type_tache)
                .delete(delete_type_tache),
        )
        .route("/api/taches", get(get_taches).post(post_tache))
        .route(
            "/api/taches/{id}",
            get(get_tache).patch(patch_tache).delete(delete_tache),
        )
        .route("/api/rappels", get(get_rappels))
        .route("/api/maintenance", get(get_maintenance))
        .route("/api/maintenance/eau", get(get_eau).post(post_eau))
        .route(
            "/api/maintenance/cibles-eau",
            get(get_cibles_eau)
                .post(post_cible_eau)
                .put(put_cible_eau)
                .delete(delete_cible_eau),
        )
        .route("/api/maintenance/sels", get(get_sels).post(post_sels))
        .route(
            "/api/maintenance/alimentation",
            get(get_alimentation).post(post_alimentation),
        )
        .route(
            "/api/maintenance/reglages",
            get(get_reglages).post(post_reglage),
        )
}

async fn get_types_taches(State(state): State<AppState>) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let items = ta::lister_types_taches(&conn)?;
    Ok(Json(json!({ "items": items })))
}

async fn post_type_tache(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let nom = body.get("nom").and_then(|v| v.as_str()).ok_or_else(|| AppError::validation("Le nom du type de tâche est obligatoire."))?;
    let conn = lock_db(&state)?;
    let created = ta::creer_type_tache(&conn, nom)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn get_type_tache(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let item = ta::obtenir_type_tache(&conn, parse_id(&id, "de type de tâche")?)?;
    Ok(Json(serde_json::to_value(item)?))
}

async fn patch_type_tache(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let nom = body.get("nom").and_then(|v| v.as_str()).ok_or_else(|| AppError::validation("Le nom du type de tâche est obligatoire."))?;
    let conn = lock_db(&state)?;
    let updated = ta::modifier_type_tache(&conn, parse_id(&id, "de type de tâche")?, nom)?;
    Ok(Json(serde_json::to_value(updated)?))
}

async fn delete_type_tache(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let deleted = ta::supprimer_type_tache(&conn, parse_id(&id, "de type de tâche")?)?;
    Ok(Json(serde_json::to_value(deleted)?))
}

async fn get_taches(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let filtres = ta::FiltresTachesInput {
        statut: qp_str(&q, "statut"),
        cible: qp_str(&q, "cible"),
        type_id: qp_i64(&q, "typeId")?,
        cible_plant_id: qp_i64(&q, "ciblePlantId")?,
        cible_groupe_id: qp_i64(&q, "cibleGroupeId")?,
        recurrente: qp_bool(&q, "recurrente")?,
        date_debut: qp_str(&q, "dateDebut"),
        date_fin: qp_str(&q, "dateFin"),
    };
    let conn = lock_db(&state)?;
    let items = ta::lister_taches(&conn, filtres)?;
    Ok(Json(json!({ "items": items })))
}

async fn post_tache(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: ta::PlanifierTacheInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let created = ta::planifier_tache(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn get_tache(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let item = ta::obtenir_tache(&conn, parse_id(&id, "de tâche")?)?;
    Ok(Json(serde_json::to_value(item)?))
}

async fn patch_tache(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let tid = parse_id(&id, "de tâche")?;
    let action = body.get("action").and_then(|v| v.as_str());
    let statut = body.get("statut").and_then(|v| v.as_str());
    let obs = body.get("observations").map(|v| {
        if v.is_null() {
            None
        } else {
            v.as_str().map(String::from)
        }
    });

    let conn = lock_db(&state)?;
    if action == Some("realiser") || statut == Some("faite") {
        let dr = body
            .get("dateRealisation")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AppError::validation("dateRealisation est obligatoire pour réaliser une tâche."))?;
        let res = ta::realiser_tache(&conn, tid, dr, obs)?;
        return Ok(Json(serde_json::to_value(res)?));
    }
    if action == Some("annuler") || statut == Some("annulée") {
        let dt = body.get("date").and_then(|v| v.as_str());
        let res = ta::annuler_tache(&conn, tid, dt, obs)?;
        return Ok(Json(serde_json::to_value(res)?));
    }
    let updated = ta::modifier_tache(&conn, tid, &body)?;
    Ok(Json(serde_json::to_value(updated)?))
}

async fn delete_tache(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let deleted = ta::supprimer_tache(&conn, parse_id(&id, "de tâche")?)?;
    Ok(Json(serde_json::to_value(deleted)?))
}

async fn get_rappels(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let date_ref = qp_str(&q, "dateRef");
    let jours = qp_i64_any(&q, "inclureAVenirJours")?;
    let conn = lock_db(&state)?;
    let (dref, items) = ta::consulter_rappels(&conn, date_ref.as_deref(), jours)?;
    Ok(Json(json!({ "dateRef": dref, "items": items })))
}

fn parse_filtres_maint(q: &HashMap<String, String>) -> AppResult<ta::FiltresMaintenanceInput> {
    Ok(ta::FiltresMaintenanceInput {
        date_debut: qp_str(q, "dateDebut"),
        date_fin: qp_str(q, "dateFin"),
        parametre: qp_str(q, "parametre"),
        limit: qp_i64(q, "limit")?,
    })
}

async fn get_maintenance(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let f = parse_filtres_maint(&q)?;
    let conn = lock_db(&state)?;
    let s = ta::consulter_maintenance(&conn, &f)?;
    Ok(Json(serde_json::to_value(s)?))
}

async fn get_eau(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let f = parse_filtres_maint(&q)?;
    let conn = lock_db(&state)?;
    let items = ta::lister_mesures_eau(&conn, &f)?;
    Ok(Json(json!({ "items": items })))
}

async fn post_eau(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: ta::EnregistrerMesureEauInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let created = ta::enregistrer_mesure_eau(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn get_cibles_eau(State(state): State<AppState>) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let items = ta::lister_cibles_eau(&conn)?;
    Ok(Json(json!({ "items": items })))
}

async fn post_cible_eau(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: ta::UpsertCibleEauInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let saved = ta::upsert_cible_eau(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(saved)?)))
}

async fn put_cible_eau(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let input: ta::UpsertCibleEauInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let saved = ta::upsert_cible_eau(&conn, input)?;
    Ok(Json(serde_json::to_value(saved)?))
}

async fn delete_cible_eau(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    if let Some(raw_id) = qp_str(&q, "id") {
        let deleted = ta::supprimer_cible_eau_par_id(&conn, parse_id(&raw_id, "de cible")?)?;
        return Ok(Json(serde_json::to_value(deleted)?));
    }
    if let Some(param) = qp_str(&q, "parametre") {
        let deleted = ta::supprimer_cible_eau_par_parametre(&conn, &param)?;
        return Ok(Json(serde_json::to_value(deleted)?));
    }
    Err(AppError::validation(
        "Le paramètre de requête 'id' ou 'parametre' est requis pour supprimer une valeur cible.",
    ))
}

async fn get_sels(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let f = parse_filtres_maint(&q)?;
    let conn = lock_db(&state)?;
    let items = ta::lister_apports_sels(&conn, &f)?;
    Ok(Json(json!({ "items": items })))
}

async fn post_sels(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: ta::EnregistrerApportSelsInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let created = ta::enregistrer_apport_sels(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn get_alimentation(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let f = parse_filtres_maint(&q)?;
    let conn = lock_db(&state)?;
    let items = ta::lister_distributions_alimentation(&conn, &f)?;
    Ok(Json(json!({ "items": items })))
}

async fn post_alimentation(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: ta::EnregistrerDistributionInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let created = ta::enregistrer_distribution_alimentation(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn get_reglages(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let f = parse_filtres_maint(&q)?;
    let conn = lock_db(&state)?;
    let items = ta::lister_reglages_distributeur(&conn, &f)?;
    let courant = ta::obtenir_reglage_courant(&conn)?;
    Ok(Json(json!({ "items": items, "reglageCourant": courant })))
}

async fn post_reglage(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: ta::EnregistrerReglageInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let created = ta::enregistrer_reglage_distributeur(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}
