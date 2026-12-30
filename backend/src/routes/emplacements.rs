use std::collections::HashMap;
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::routing::{get, post};
use axum::{Json, Router};
use serde_json::{json, Value};

use crate::db::AppState;
use crate::error::{AppError, AppResult};
use crate::modules::emplacements as emp;
use crate::routes::{lock_db, parse_id, qp_i64, qp_str};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/occupation", get(get_occupation))
        .route(
            "/api/structure",
            get(get_structure)
                .post(post_structure)
                .patch(patch_structure)
                .delete(delete_structure),
        )
        .route(
            "/api/emplacements",
            get(get_emplacements).post(post_emplacement),
        )
        .route(
            "/api/emplacements/zones",
            post(post_zone).patch(patch_zone).delete(delete_zone),
        )
        .route("/api/plateaux", get(get_plateaux).post(post_plateau))
        .route(
            "/api/plateaux/{id}/placement",
            get(get_plateau_placement)
                .post(post_plateau_placement)
                .patch(patch_plateau_placement),
        )
        .route("/api/agencement", get(get_agencement).put(put_agencement))
}

async fn get_occupation(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let occ = emp::consulter_occupation_serre(&conn, qp_str(&q, "dateReference").as_deref())?;
    Ok(Json(serde_json::to_value(occ)?))
}

async fn get_structure(State(state): State<AppState>) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let s = emp::lister_structure(&conn)?;
    Ok(Json(serde_json::to_value(s)?))
}

async fn post_structure(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let kind = body
        .get("type")
        .and_then(|v| v.as_str())
        .ok_or_else(|| AppError::validation("Le champ 'type' (bac | tour | plateau) est requis."))?;
    let numero = body
        .get("numero")
        .and_then(|v| v.as_str())
        .ok_or_else(|| AppError::validation("Le champ 'numero' est requis."))?;
    let conn = lock_db(&state)?;
    let res = match kind {
        "bac" => serde_json::to_value(emp::creer_bac(&conn, numero)?)?,
        "tour" => {
            let nom_seau = body.get("nomSeau").and_then(|v| v.as_str());
            serde_json::to_value(emp::creer_tour(&conn, numero, nom_seau)?)?
        }
        "plateau" => serde_json::to_value(emp::creer_plateau(&conn, numero)?)?,
        _ => return Err(AppError::validation(format!("Type de structure invalide : {kind}"))),
    };
    Ok((StatusCode::CREATED, Json(res)))
}

async fn patch_structure(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let kind = body
        .get("type")
        .and_then(|v| v.as_str())
        .ok_or_else(|| AppError::validation("Le champ 'type' est requis."))?;
    let id = body
        .get("id")
        .and_then(|v| v.as_i64())
        .filter(|&i| i > 0)
        .ok_or_else(|| AppError::validation("Le champ 'id' est invalide."))?;
    let numero = body
        .get("numero")
        .and_then(|v| v.as_str())
        .ok_or_else(|| AppError::validation("Le champ 'numero' est requis."))?;
    let conn = lock_db(&state)?;
    let res = match kind {
        "bac" => serde_json::to_value(emp::modifier_bac(&conn, id, numero)?)?,
        "tour" => serde_json::to_value(emp::modifier_tour(&conn, id, numero)?)?,
        "plateau" => serde_json::to_value(emp::modifier_plateau(&conn, id, numero)?)?,
        _ => return Err(AppError::validation(format!("Type de structure invalide : {kind}"))),
    };
    Ok(Json(res))
}

async fn delete_structure(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
    body: Option<Json<Value>>,
) -> AppResult<Json<Value>> {
    let (kind, id) = if let (Some(t), Some(raw_id)) = (qp_str(&q, "type"), qp_str(&q, "id")) {
        (t, parse_id(&raw_id, "de structure")?)
    } else if let Some(Json(b)) = body {
        let t = b.get("type").and_then(|v| v.as_str()).ok_or_else(|| AppError::validation("type requis."))?.to_string();
        let i = b.get("id").and_then(|v| v.as_i64()).filter(|&i| i > 0).ok_or_else(|| AppError::validation("id invalide."))?;
        (t, i)
    } else {
        return Err(AppError::validation("Les paramètres type et id sont requis."));
    };
    let conn = lock_db(&state)?;
    let deleted = match kind.as_str() {
        "bac" => serde_json::to_value(emp::supprimer_bac(&conn, id)?)?,
        "tour" => serde_json::to_value(emp::supprimer_tour(&conn, id)?)?,
        "plateau" => serde_json::to_value(emp::supprimer_plateau(&conn, id)?)?,
        _ => return Err(AppError::validation(format!("Type de structure invalide : {kind}"))),
    };
    Ok(Json(json!({ "supprime": deleted })))
}

async fn get_emplacements(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let filtres = emp::FiltrerEmplacementsInput {
        emp_type: qp_str(&q, "type"),
        tour_id: qp_i64(&q, "tourId")?,
        bac_id: qp_i64(&q, "bacId")?,
        plateau_id: qp_i64(&q, "plateauId")?,
    };
    let conn = lock_db(&state)?;
    let emplacements = emp::lister_emplacements(&conn, filtres)?;
    Ok(Json(json!({ "emplacements": emplacements })))
}

async fn post_emplacement(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: emp::CreerEmplacementInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let created = emp::creer_emplacement(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn post_zone(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let bac_id = body.get("bacId").and_then(|v| v.as_i64()).filter(|&i| i > 0).ok_or_else(|| AppError::validation("bacId invalide."))?;
    let nom = body.get("nom").and_then(|v| v.as_str()).ok_or_else(|| AppError::validation("nom obligatoire."))?;
    let ordre = body.get("ordre").and_then(|v| v.as_i64());
    let conn = lock_db(&state)?;
    let zone = emp::creer_zone_bac(&conn, bac_id, nom, ordre)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(zone)?)))
}

async fn patch_zone(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    if body.get("zoneIds").is_some() {
        let bac_id = body.get("bacId").and_then(|v| v.as_i64()).filter(|&i| i > 0).ok_or_else(|| AppError::validation("bacId invalide."))?;
        let zone_ids: Vec<i64> = serde_json::from_value(body["zoneIds"].clone())?;
        let zones = emp::reordonner_zones_bac(&conn, bac_id, &zone_ids)?;
        return Ok(Json(json!({ "zones": zones })));
    }
    let zone_id = body
        .get("zoneId")
        .or_else(|| body.get("id"))
        .and_then(|v| v.as_i64())
        .filter(|&i| i > 0)
        .ok_or_else(|| AppError::validation("zoneId invalide."))?;
    let nom = body.get("nom").and_then(|v| v.as_str()).map(String::from);
    let ordre = body.get("ordre").and_then(|v| v.as_i64());
    let zone = emp::modifier_zone_bac(&conn, zone_id, nom, ordre)?;
    Ok(Json(serde_json::to_value(zone)?))
}

async fn delete_zone(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
    body: Option<Json<Value>>,
) -> AppResult<Json<Value>> {
    let zone_id = if let Some(raw) = qp_str(&q, "zoneId").or_else(|| qp_str(&q, "id")) {
        parse_id(&raw, "de zone")?
    } else if let Some(Json(b)) = body {
        b.get("zoneId")
            .or_else(|| b.get("id"))
            .and_then(|v| v.as_i64())
            .filter(|&i| i > 0)
            .ok_or_else(|| AppError::validation("zoneId invalide."))?
    } else {
        return Err(AppError::validation("zoneId requis."));
    };
    let conn = lock_db(&state)?;
    let deleted = emp::supprimer_zone_bac(&conn, zone_id)?;
    Ok(Json(json!({ "supprime": deleted })))
}

async fn get_plateaux(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let plateaux = emp::lister_plateaux(&conn, qp_str(&q, "dateReference").as_deref())?;
    Ok(Json(json!({ "plateaux": plateaux })))
}

async fn post_plateau(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let conn = lock_db(&state)?;
    if body.get("remplacerPlateauId").is_some()
        || body.get("action").and_then(|v| v.as_str()) == Some("remplacer")
    {
        let pid = body
            .get("remplacerPlateauId")
            .or_else(|| body.get("plateauId"))
            .and_then(|v| v.as_i64())
            .filter(|&i| i > 0)
            .ok_or_else(|| AppError::validation("plateauId invalide."))?;
        let res = emp::remplacer_plateau(&conn, pid)?;
        return Ok((StatusCode::OK, Json(serde_json::to_value(res)?)));
    }
    let numero = body.get("numero").and_then(|v| v.as_str()).ok_or_else(|| AppError::validation("Le numéro du plateau est obligatoire."))?;
    let created = emp::creer_plateau(&conn, numero)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn get_plateau_placement(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let pid = parse_id(&id, "de plateau")?;
    let conn = lock_db(&state)?;
    let data = emp::obtenir_placement_plateau(&conn, pid, qp_str(&q, "dateReference").as_deref())?;
    Ok(Json(serde_json::to_value(data)?))
}

async fn post_plateau_placement(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let pid = parse_id(&id, "de plateau")?;
    let date = body.get("date").and_then(|v| v.as_str()).map(String::from);
    let mut lieu = body.get("lieu").and_then(|v| v.as_str()).map(String::from);
    let mut exposition = body.get("exposition").and_then(|v| v.as_str()).map(String::from);
    let statut = body.get("statut").and_then(|v| v.as_str()).unwrap_or("suggéré");
    let utiliser_sug = body.get("utiliserSuggestion").and_then(|v| v.as_bool()).unwrap_or(false);

    let conn = lock_db(&state)?;
    if utiliser_sug || (lieu.is_none() && exposition.is_none()) {
        let sug = emp::suggerer_placement_plateau(&conn, pid, date.as_deref())?;
        if lieu.is_none() { lieu = Some(sug.lieu); }
        if exposition.is_none() { exposition = Some(sug.exposition); }
    }
    let (Some(l), Some(e)) = (lieu, exposition) else {
        return Err(AppError::validation(
            "Les champs lieu et exposition sont requis (ou passer utiliserSuggestion: true).",
        ));
    };
    let pl = emp::enregistrer_placement_plateau(&conn, pid, date.as_deref(), &l, &e, statut)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(pl)?)))
}

async fn patch_plateau_placement(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let pid = parse_id(&id, "de plateau")?;
    let conn = lock_db(&state)?;
    let etat = emp::obtenir_placement_plateau(&conn, pid, None)?;
    let target_id = match body.get("placementId").and_then(|v| v.as_i64()) {
        Some(tid) => {
            if !etat.historique.iter().any(|p| p.id == tid) {
                return Err(AppError::not_found(format!(
                    "Le placement #{tid} n'appartient pas au plateau #{pid}."
                )));
            }
            tid
        }
        None => etat
            .placement_courant
            .map(|p| p.id)
            .ok_or_else(|| AppError::not_found(format!("Aucun placement à valider pour le plateau #{pid}.")))?,
    };
    let updated = emp::valider_placement_plateau(
        &conn,
        target_id,
        body.get("lieu").and_then(|v| v.as_str()),
        body.get("exposition").and_then(|v| v.as_str()),
        body.get("date").and_then(|v| v.as_str()),
    )?;
    Ok(Json(serde_json::to_value(updated)?))
}

async fn get_agencement(State(state): State<AppState>) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let items = emp::lister_agencement(&conn)?;
    Ok(Json(json!({ "items": items })))
}

async fn put_agencement(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let raw_items = if let Some(arr) = body.get("items") {
        arr.clone()
    } else {
        body
    };
    let items_in: Vec<emp::AgencementItemInput> = serde_json::from_value(raw_items)?;
    let conn = lock_db(&state)?;
    let items = emp::mettre_a_jour_agencement(&conn, items_in)?;
    Ok(Json(json!({ "items": items })))
}
