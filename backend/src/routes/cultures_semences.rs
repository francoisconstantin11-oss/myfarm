use std::collections::HashMap;
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::routing::{get, post};
use axum::{Json, Router};
use serde_json::{json, Value};

use crate::db::AppState;
use crate::error::{AppError, AppResult};
use crate::modules::cultures_semences as cs;
use crate::routes::{lock_db, parse_id, qp_i64, qp_str};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/cultures", get(get_cultures).post(post_culture))
        .route(
            "/api/cultures/{id}",
            get(get_culture).patch(patch_culture).delete(delete_culture),
        )
        .route(
            "/api/cultures/{id}/emplacements-adaptes",
            get(get_emp_adaptes)
                .post(post_emp_adapte)
                .put(put_emp_adaptes)
                .patch(patch_emp_adapte)
                .delete(delete_emp_adapte),
        )
        .route("/api/varietes", get(get_varietes).post(post_variete))
        .route(
            "/api/varietes/{id}",
            get(get_variete).patch(patch_variete).delete(delete_variete),
        )
        .route("/api/symbioses", get(get_symbioses).post(post_symbiose))
        .route(
            "/api/symbioses/{id}",
            get(get_symbiose)
                .patch(patch_symbiose)
                .delete(delete_symbiose),
        )
        .route(
            "/api/fournisseurs",
            get(get_fournisseurs).post(post_fournisseur),
        )
        .route(
            "/api/fournisseurs/{id}",
            get(get_fournisseur)
                .patch(patch_fournisseur)
                .delete(delete_fournisseur),
        )
        .route(
            "/api/lots-graines",
            get(get_lots_graines).post(post_lot_graines),
        )
        .route(
            "/api/lots-graines/production-interne",
            post(post_lot_production_interne),
        )
        .route(
            "/api/lots-graines/{id}",
            get(get_lot_graines)
                .patch(patch_lot_graines)
                .delete(delete_lot_graines),
        )
        .route(
            "/api/consommables",
            get(get_consommables).post(post_consommable),
        )
        .route(
            "/api/consommables/{id}",
            get(get_consommable)
                .patch(patch_consommable)
                .delete(delete_consommable),
        )
        .route("/api/stocks", get(get_stocks))
        .route("/api/ia/import-reference", post(post_ia_import_reference))
        .route(
            "/api/ia/import-reference/confirmer",
            post(post_ia_import_confirmer),
        )
}

async fn get_cultures(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let items = cs::lister_cultures(&conn, qp_str(&q, "recherche").as_deref())?;
    Ok(Json(json!({ "items": items })))
}

async fn post_culture(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: cs::CreerCultureInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let created = cs::creer_culture(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn get_culture(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let detail = cs::obtenir_culture(&conn, parse_id(&id, "de culture")?)?;
    Ok(Json(serde_json::to_value(detail)?))
}

async fn patch_culture(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let input: cs::ModifierCultureInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let updated = cs::modifier_culture(&conn, parse_id(&id, "de culture")?, input)?;
    Ok(Json(serde_json::to_value(updated)?))
}

async fn delete_culture(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let deleted = cs::supprimer_culture(&conn, parse_id(&id, "de culture")?)?;
    Ok(Json(serde_json::to_value(deleted)?))
}

async fn get_emp_adaptes(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let items = cs::lister_emplacements_adaptes(&conn, parse_id(&id, "de culture")?)?;
    Ok(Json(json!({ "items": items })))
}

async fn post_emp_adapte(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let cid = parse_id(&id, "de culture")?;
    let input: cs::CreerEmplacementAdapteInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let created = cs::creer_emplacement_adapte(&conn, cid, &input.type_emplacement, input.preference)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn put_emp_adaptes(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let cid = parse_id(&id, "de culture")?;
    let input: cs::RemplacerEmplacementsAdaptesInput = serde_json::from_value(body)?;
    let mut conn = lock_db(&state)?;
    let items = cs::remplacer_emplacements_adaptes(&mut conn, cid, input)?;
    Ok(Json(json!({ "items": items })))
}

async fn patch_emp_adapte(
    State(state): State<AppState>,
    Path(_id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let emp_id = body
        .get("id")
        .or_else(|| body.get("emplacementAdapteId"))
        .and_then(|v| v.as_i64())
        .filter(|&i| i > 0)
        .ok_or_else(|| AppError::validation("Identifiant d'emplacement adapté invalide."))?;
    let te = body.get("typeEmplacement").and_then(|v| v.as_str()).map(String::from);
    let pref = body.get("preference").and_then(|v| v.as_i64());
    let conn = lock_db(&state)?;
    let updated = cs::modifier_emplacement_adapte(&conn, emp_id, te, pref)?;
    Ok(Json(serde_json::to_value(updated)?))
}

async fn delete_emp_adapte(
    State(state): State<AppState>,
    Path(_id): Path<String>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let raw = q
        .get("emplacementAdapteId")
        .or_else(|| q.get("id"))
        .map(String::as_str)
        .unwrap_or("");
    let emp_id = parse_id(raw, "d'emplacement adapté")?;
    let conn = lock_db(&state)?;
    let deleted = cs::supprimer_emplacement_adapte(&conn, emp_id)?;
    Ok(Json(serde_json::to_value(deleted)?))
}

async fn get_varietes(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let cid = qp_i64(&q, "cultureId")?;
    let rech = qp_str(&q, "recherche");
    let conn = lock_db(&state)?;
    let items = cs::lister_varietes(&conn, cid, rech.as_deref())?;
    Ok(Json(json!({ "items": items })))
}

async fn post_variete(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: cs::CreerVarieteInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let created = cs::creer_variete(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn get_variete(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let detail = cs::obtenir_variete(&conn, parse_id(&id, "de variété")?)?;
    Ok(Json(serde_json::to_value(detail)?))
}

async fn patch_variete(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let updated = cs::modifier_variete(&conn, parse_id(&id, "de variété")?, &body)?;
    Ok(Json(serde_json::to_value(updated)?))
}

async fn delete_variete(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let deleted = cs::supprimer_variete(&conn, parse_id(&id, "de variété")?)?;
    Ok(Json(serde_json::to_value(deleted)?))
}

async fn get_symbioses(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let cid = qp_i64(&q, "cultureId")?;
    let conn = lock_db(&state)?;
    let items = cs::lister_associations_symbiotiques(&conn, cid)?;
    Ok(Json(json!({ "items": items })))
}

async fn post_symbiose(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: cs::CreerAssociationInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let created = cs::creer_association_symbiotique(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn get_symbiose(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let detail = cs::obtenir_association_symbiotique(&conn, parse_id(&id, "d'association")?)?;
    Ok(Json(serde_json::to_value(detail)?))
}

async fn patch_symbiose(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let updated = cs::modifier_association_symbiotique(&conn, parse_id(&id, "d'association")?, &body)?;
    Ok(Json(serde_json::to_value(updated)?))
}

async fn delete_symbiose(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let deleted = cs::supprimer_association_symbiotique(&conn, parse_id(&id, "d'association")?)?;
    Ok(Json(serde_json::to_value(deleted)?))
}

async fn get_fournisseurs(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let items = cs::lister_fournisseurs(&conn, qp_str(&q, "recherche").as_deref())?;
    Ok(Json(json!({ "items": items })))
}

async fn post_fournisseur(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: cs::NomInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let created = cs::creer_fournisseur(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn get_fournisseur(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let detail = cs::obtenir_fournisseur(&conn, parse_id(&id, "de fournisseur")?)?;
    Ok(Json(serde_json::to_value(detail)?))
}

async fn patch_fournisseur(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let input: cs::NomInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let updated = cs::modifier_fournisseur(&conn, parse_id(&id, "de fournisseur")?, input)?;
    Ok(Json(serde_json::to_value(updated)?))
}

async fn delete_fournisseur(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let deleted = cs::supprimer_fournisseur(&conn, parse_id(&id, "de fournisseur")?)?;
    Ok(Json(serde_json::to_value(deleted)?))
}

async fn get_lots_graines(
    State(state): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let filtres = cs::FiltresLotsInput {
        variete_id: qp_i64(&q, "varieteId")?,
        origine: qp_str(&q, "origine"),
        type_semence: qp_str(&q, "typeSemence"),
        fournisseur_id: qp_i64(&q, "fournisseurId")?,
    };
    let conn = lock_db(&state)?;
    let items = cs::lister_lots_graines(&conn, filtres)?;
    Ok(Json(json!({ "items": items })))
}

async fn post_lot_graines(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: cs::CreerLotGrainesInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let created = cs::creer_lot_graines(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn post_lot_production_interne(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: cs::CreerLotProductionInterneInput = serde_json::from_value(body)?;
    let mut conn = lock_db(&state)?;
    let created = cs::creer_lot_production_interne(&mut conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn get_lot_graines(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let detail = cs::obtenir_lot_graines(&conn, parse_id(&id, "de lot de graines")?)?;
    Ok(Json(serde_json::to_value(detail)?))
}

async fn patch_lot_graines(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let updated = cs::modifier_lot_graines(&conn, parse_id(&id, "de lot de graines")?, &body)?;
    Ok(Json(serde_json::to_value(updated)?))
}

async fn delete_lot_graines(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let deleted = cs::supprimer_lot_graines(&conn, parse_id(&id, "de lot de graines")?)?;
    Ok(Json(serde_json::to_value(deleted)?))
}

async fn get_consommables(State(state): State<AppState>) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let items = cs::lister_consommables(&conn)?;
    Ok(Json(json!({ "items": items })))
}

async fn post_consommable(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let input: cs::CreerConsommableInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let created = cs::creer_consommable(&conn, input)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(created)?)))
}

async fn get_consommable(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let detail = cs::obtenir_consommable(&conn, parse_id(&id, "de consommable")?)?;
    Ok(Json(serde_json::to_value(detail)?))
}

async fn patch_consommable(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<Value>,
) -> AppResult<Json<Value>> {
    let input: cs::ModifierConsommableInput = serde_json::from_value(body)?;
    let conn = lock_db(&state)?;
    let updated = cs::modifier_consommable(&conn, parse_id(&id, "de consommable")?, input)?;
    Ok(Json(serde_json::to_value(updated)?))
}

async fn delete_consommable(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let deleted = cs::supprimer_consommable(&conn, parse_id(&id, "de consommable")?)?;
    Ok(Json(serde_json::to_value(deleted)?))
}

async fn get_stocks(State(state): State<AppState>) -> AppResult<Json<Value>> {
    let conn = lock_db(&state)?;
    let stocks = cs::consulter_stocks(&conn)?;
    Ok(Json(serde_json::to_value(stocks)?))
}

async fn post_ia_import_reference(Json(body): Json<Value>) -> AppResult<Json<Value>> {
    let input: cs::AnalyserFicheInput = serde_json::from_value(body)?;
    let resultat = cs::analyser_fiche_fournisseur(input).await?;
    Ok(Json(serde_json::to_value(resultat)?))
}

async fn post_ia_import_confirmer(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> AppResult<(StatusCode, Json<Value>)> {
    let draft: cs::ImportReferenceDraft = serde_json::from_value(body)?;
    let mut conn = lock_db(&state)?;
    let resultat = cs::confirmer_import_reference(&mut conn, draft)?;
    Ok((StatusCode::CREATED, Json(serde_json::to_value(resultat)?)))
}
