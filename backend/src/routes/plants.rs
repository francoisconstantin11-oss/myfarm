use std::collections::HashMap;
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::routing::{get, post};
use axum::{Json, Router};
use serde_json::{json, Value};

use crate::db::AppState;
use crate::error::{AppError, AppResult};
use crate::modules::plants as pl;
use crate::routes::{lock_db, parse_id, qp_bool, qp_i64, qp_str};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/plants", get(get_plants))
        .route("/api/plants/semis-plateau", post(post_semis_plateau))
        .route("/api/plants/semis-direct", post(post_semis_direct))
        .route("/api/plants/achat", post(post_achat_plants))
        .route("/api/plants/{id}", get(get_plant))
        .route("/api/plants/{id}/germination", post(post_plant_germination))
        .route("/api/plants/{id}/scinder", post(post_plant_scinder))
        .route(
            "/api/plants/{id}/deplacer-plateau",
            post(post_plant_deplacer_plateau),
        )
        .route(
            "/api/plants/{id}/repiquer",
            get(get_plant_repiquer).post(post_plant_repiquer),
        )
        .route(
            "/api/plants/{id}/etat",
            post(post_plant_etat).patch(post_plant_etat),
        )
        .route(
            "/api/plants/{id}/production-graines",
            post(post_plant_prod_graines),
        )
        .route("/api/plants/{id}/arracher", post(post_plant_arracher))
        .route("/api/groupes", get(get_groupes))
        .route("/api/groupes/{id}", get(get_groupe).patch(patch_groupe))
}

async fn get_plants(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let filtres = pl::FiltrerPlantsInput {
        etat: qp_str(&q, "etat"),
        actifs_uniquement: qp_bool(&q, "actifsUniquement")?,
        variete_id: qp_i64(&q, "varieteId")?,
        culture_id: qp_i64(&q, "cultureId")?,
        emplacement_id: qp_i64(&q, "emplacementId")?,
        plateau_id: qp_i64(&q, "plateauId")?,
        tour_id: qp_i64(&q, "tourId")?,
        bac_id: qp_i64(&q, "bacId")?,
        origine: qp_str(&q, "origine"),
        production_graines: qp_bool(&q, "productionGraines")?,
    };
    let conn = lock_db(&state)?;
    let plants = pl::lister_plants(&conn, filtres)?;
    Ok(Json(json!({ "plants": plants })))
}

async fn get_plant(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let plant = pl::obtenir_plant(&conn, parse_id(&id, "de plant")?)?;
    Ok(Json(serde_json::to_value(plant)?))
}

async fn post_semis_plateau(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: pl::EnregistrerSemisPlateauInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let res = pl::enregistrer_semis_plateau(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(res)?)))
}

async fn post_semis_direct(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: pl::EnregistrerSemisDirectInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let res = pl::enregistrer_semis_direct(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(res)?)))
}

async fn post_achat_plants(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: pl::EnregistrerAchatPlantsInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let res = pl::enregistrer_achat_plants(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(res)?)))
}

async fn post_plant_germination(
    State(state): State<AppState>,
    Path(id): Path<String>,
    body: Option<Json<Value>>,
) -> AppResult<Json<Value>> {
    let input: pl::EnregistrerGerminationInput = match body {
        Some(Json(v)) => serde_json::from_value(v)?,
        None => pl::EnregistrerGerminationInput::default(),
    };
    let conn = lock_db(&state)?;
    let res = pl::enregistrer_germination_plant(&conn, parse_id(&id, "de plant")?, input)?;
    Ok(Json(serde_json::to_value(res)?))
}

async fn post_plant_scinder(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: pl::ScinderPlantInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let res = pl::scinder_plant(&conn, parse_id(&id, "de plant")?, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(res)?)))
}

async fn post_plant_deplacer_plateau(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let input: pl::DeplacerPlantPlateauInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let res = pl::deplacer_plant_plateau(&conn, parse_id(&id, "de plant")?, input)?;
    Ok(Json(serde_json::to_value(res)?))
}

async fn get_plant_repiquer(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let plant_detail = pl::obtenir_plant(&conn, parse_id(&id, "de plant")?)?;
    let sug = pl::suggerer_emplacement_repiquage(
        &conn,
        plant_detail.plant.variete_id,
        qp_str(&q, "dateReference").as_deref(),
    )?;
    Ok(Json(serde_json::to_value(sug)?))
}

async fn post_plant_repiquer(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let input: pl::EnregistrerRepiquageInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let res = pl::enregistrer_repiquage(&conn, parse_id(&id, "de plant")?, input)?;
    Ok(Json(serde_json::to_value(res)?))
}

async fn post_plant_etat(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let input: pl::ChangerEtatInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let res = pl::changer_etat_plant(&conn, parse_id(&id, "de plant")?, input)?;
    Ok(Json(serde_json::to_value(res)?))
}

async fn post_plant_prod_graines(
    State(state): State<AppState>,
    Path(id): Path<String>,
    body: Option<Json<Value>>,
) -> AppResult<Json<Value>> {
    let input: pl::SelectionnerProductionGrainesInput = match body {
        Some(Json(v)) => serde_json::from_value(v)?,
        None => pl::SelectionnerProductionGrainesInput::default(),
    };
    let conn = lock_db(&state)?;
    let res = pl::selectionner_production_graines(&conn, parse_id(&id, "de plant")?, input)?;
    Ok(Json(serde_json::to_value(res)?))
}

async fn post_plant_arracher(
    State(state): State<AppState>,
    Path(id): Path<String>,
    body: Option<Json<Value>>,
) -> AppResult<Json<Value>> {
    let input: pl::EnregistrerArrachageInput = match body {
        Some(Json(v)) => serde_json::from_value(v)?,
        None => pl::EnregistrerArrachageInput::default(),
    };
    let conn = lock_db(&state)?;
    let res = pl::enregistrer_arrachage_plant(&conn, parse_id(&id, "de plant")?, input)?;
    Ok(Json(serde_json::to_value(res)?))
}

async fn get_groupes(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let filtres = pl::FiltrerGroupesInput {
        etat: qp_str(&q, "etat"),
        actifs_uniquement: qp_bool(&q, "actifsUniquement")?,
        variete_id: qp_i64(&q, "varieteId")?,
        culture_id: qp_i64(&q, "cultureId")?,
        emplacement_id: qp_i64(&q, "emplacementId")?,
        bac_id: qp_i64(&q, "bacId")?,
        tour_id: qp_i64(&q, "tourId")?,
    };
    let conn = lock_db(&state)?;
    let groupes = pl::lister_groupes(&conn, filtres)?;
    Ok(Json(json!({ "groupes": groupes })))
}

async fn get_groupe(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let groupe = pl::obtenir_groupe(&conn, parse_id(&id, "de groupe")?)?;
    Ok(Json(serde_json::to_value(groupe)?))
}

async fn patch_groupe(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let gid = parse_id(&id, "de groupe")?;
    let action = body
        .get("action")
        .and_then(|v| v.as_str())
        .ok_or_else(|| AppError::validation("Le champ 'action' (germination | etat | arracher) est requis."))?;
    let conn = lock_db(&state)?;
    let res = match action {
        "germination" => {
            let input: pl::EnregistrerGerminationInput = serde_json::from_value(body)?;
            serde_json::to_value(pl::enregistrer_germination_groupe(&conn, gid, input)?)?
        }
        "arracher" => {
            let input: pl::EnregistrerArrachageInput = serde_json::from_value(body)?;
            serde_json::to_value(pl::enregistrer_arrachage_groupe(&conn, gid, input)?)?
        }
        "etat" => {
            let input: pl::ChangerEtatInput = serde_json::from_value(body)?;
            serde_json::to_value(pl::changer_etat_groupe(&conn, gid, input)?)?
        }
        _ => return Err(AppError::validation(format!("Action de groupe invalide : {action}"))),
    };
    Ok(Json(res))
}
