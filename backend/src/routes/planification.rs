use std::collections::HashMap;
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::routing::{get, post};
use axum::{Json, Router};
use serde_json::{json, Value};

use crate::db::AppState;
use crate::error::{AppError, AppResult};
use crate::modules::planification as plan;
use crate::routes::{lock_db, parse_id, qp_bool, qp_i64, qp_str};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/plans-semis", get(get_plans_semis).post(post_plan_semis))
        .route(
            "/api/plans-semis/{id}",
            get(get_plan_semis)
                .patch(patch_plan_semis)
                .delete(delete_plan_semis),
        )
        .route(
            "/api/plans-occupation",
            get(get_plans_occ).post(post_plan_occ),
        )
        .route(
            "/api/plans-occupation/{id}",
            get(get_plan_occ).patch(patch_plan_occ),
        )
        .route(
            "/api/plans-occupation/{id}/calculer-ia",
            post(post_plan_occ_ia),
        )
        .route(
            "/api/plans-occupation/{id}/valider",
            post(post_plan_occ_valider),
        )
        .route(
            "/api/plans-occupation/{id}/affectations",
            post(post_plan_occ_aff)
                .patch(patch_plan_occ_aff)
                .delete(delete_plan_occ_aff),
        )
        .route("/api/planification/successions", get(get_successions))
        .route("/api/planification/ecarts", get(get_ecarts))
}

async fn get_plans_semis(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let f = plan::FiltresCalendrierSemisInput {
        statut: qp_str(&q, "statut"),
        variete_id: qp_i64(&q, "varieteId")?,
        mode: qp_str(&q, "mode"),
        date_debut: qp_str(&q, "dateDebut"),
        date_fin: qp_str(&q, "dateFin"),
    };
    let conn = lock_db(&state)?;
    let items = plan::consulter_calendrier_semis(&conn, f)?;
    Ok(Json(json!({ "items": items })))
}

async fn post_plan_semis(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: plan::CreerPlanSemisInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let created = plan::creer_plan_semis(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn get_plan_semis(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let item = plan::obtenir_plan_semis(&conn, parse_id(&id, "de plan de semis")?)?;
    Ok(Json(serde_json::to_value(item)?))
}

async fn patch_plan_semis(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let pid = parse_id(&id, "de plan de semis")?;
    let conn = lock_db(&state)?;
    if let Some(st) = body.get("statut").and_then(|v| v.as_str()) {
        let updated = plan::changer_statut_plan_semis(&conn, pid, st)?;
        return Ok(Json(serde_json::to_value(updated)?));
    }
    let updated = plan::modifier_plan_semis(&conn, pid, &body)?;
    Ok(Json(serde_json::to_value(updated)?))
}

async fn delete_plan_semis(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let deleted = plan::supprimer_plan_semis(&conn, parse_id(&id, "de plan de semis")?)?;
    Ok(Json(serde_json::to_value(deleted)?))
}

async fn get_plans_occ(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let items = plan::lister_plans_occupation(&conn, qp_str(&q, "statutValidation").as_deref())?;
    Ok(Json(json!({ "items": items })))
}

async fn post_plan_occ(
    State(state): State<AppState>,
    body: Option<Json<Value>>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: plan::CreerPlanOccupationInput = match body {
        Some(Json(v)) => serde_json::from_value(v)?,
        None => plan::CreerPlanOccupationInput::default(),
    };
    let conn = lock_db(&state)?;
    let created = plan::creer_plan_occupation(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn get_plan_occ(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let detail = plan::obtenir_plan_occupation(&conn, parse_id(&id, "de plan d'occupation")?)?;
    Ok(Json(serde_json::to_value(detail)?))
}

async fn patch_plan_occ(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let updated = plan::modifier_instructions_occupation(
        &conn,
        parse_id(&id, "de plan d'occupation")?,
        &body,
    )?;
    Ok(Json(serde_json::to_value(updated)?))
}

async fn post_plan_occ_ia(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let pid = parse_id(&id, "de plan d'occupation")?;
    let res = plan::calculer_plan_occupation_ia(&state.db, pid).await?;
    Ok(Json(serde_json::to_value(res)?))
}

async fn post_plan_occ_valider(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let pid = parse_id(&id, "de plan d'occupation")?;
    let st = body
        .get("statutValidation")
        .and_then(|v| v.as_str())
        .ok_or_else(|| AppError::validation("statutValidation obligatoire."))?;
    let dv = body
        .get("dateValidation")
        .and_then(|v| v.as_str())
        .ok_or_else(|| AppError::validation("dateValidation obligatoire."))?;
    let conn = lock_db(&state)?;
    let updated = plan::valider_ou_rejeter_plan_occupation(&conn, pid, st, dv)?;
    Ok(Json(serde_json::to_value(updated)?))
}

async fn post_plan_occ_aff(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let pid = parse_id(&id, "de plan d'occupation")?;
    let conn = lock_db(&state)?;
    let res = plan::ajuster_affectations_plan(&conn, pid, "creer", &body)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(res)?)))
}

async fn patch_plan_occ_aff(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let pid = parse_id(&id, "de plan d'occupation")?;
    let conn = lock_db(&state)?;
    if body.get("action").and_then(|v| v.as_str()) == Some("prolonger") {
        let eid = body.get("emplacementId").and_then(|v| v.as_i64()).ok_or_else(|| AppError::validation("emplacementId obligatoire."))?;
        let ndf = body.get("nouvelleDateFin").and_then(|v| v.as_str()).ok_or_else(|| AppError::validation("nouvelleDateFin obligatoire."))?;
        let vid = body.get("varieteId").and_then(|v| v.as_i64());
        let aid = body.get("affectationId").and_then(|v| v.as_i64());
        let res = plan::prolonger_occupation_production_graines(&conn, eid, ndf, Some(pid), vid, aid)?;
        return Ok(Json(serde_json::to_value(res)?));
    }
    let res = plan::ajuster_affectations_plan(&conn, pid, "modifier", &body)?;
    Ok(Json(serde_json::to_value(res)?))
}

async fn delete_plan_occ_aff(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Query(q): Query<HashMap<String, String>>,
    body: Option<Json<Value>>,
) -> AppResult<Json<Value>> {
    let pid = parse_id(&id, "de plan d'occupation")?;
    let aid = if let Some(raw) = qp_str(&q, "affectationId") {
        parse_id(&raw, "d'affectation")?
    } else if let Some(Json(b)) = body {
        b.get("affectationId")
            .and_then(|v| v.as_i64())
            .filter(|&i| i > 0)
            .ok_or_else(|| AppError::validation("affectationId est obligatoire pour supprimer une affectation."))?
    } else {
        return Err(AppError::validation(
            "affectationId est obligatoire pour supprimer une affectation.",
        ));
    };
    let conn = lock_db(&state)?;
    let res = plan::ajuster_affectations_plan(
        &conn,
        pid,
        "supprimer",
        &json!({ "affectationId": aid }),
    )?;
    Ok(Json(serde_json::to_value(res)?))
}

async fn get_successions(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let f = plan::FiltresSuccessionsInput {
        emplacement_id: qp_i64(&q, "emplacementId")?,
        emp_type: qp_str(&q, "type"),
        tour_id: qp_i64(&q, "tourId")?,
        bac_id: qp_i64(&q, "bacId")?,
        inclure_vides: qp_bool(&q, "inclureVides")?,
    };
    let conn = lock_db(&state)?;
    let items = plan::consulter_succession_cultures(&conn, f)?;
    Ok(Json(json!({ "items": items })))
}

async fn get_ecarts(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let f = plan::FiltresEcartsInput {
        plan_occupation_id: qp_i64(&q, "planOccupationId")?,
        variete_id: qp_i64(&q, "varieteId")?,
        date_debut: qp_str(&q, "dateDebut"),
        date_fin: qp_str(&q, "dateFin"),
    };
    let conn = lock_db(&state)?;
    let res = plan::suivre_ecarts_planifie_reel(&conn, f)?;
    Ok(Json(serde_json::to_value(res)?))
}
