pub mod achat;
pub mod cultures_semences;
pub mod emplacements;
pub mod planification;
pub mod plants;
pub mod recoltes;
pub mod taches;
pub mod tracabilite;

use std::collections::HashMap;
use axum::Router;
use tower_http::cors::CorsLayer;

use crate::db::AppState;
use crate::error::{AppError, AppResult};

pub fn build_router(state: AppState) -> Router {
    Router::new()
        .merge(cultures_semences::router())
        .merge(emplacements::router())
        .merge(plants::router())
        .merge(recoltes::router())
        .merge(taches::router())
        .merge(planification::router())
        .merge(tracabilite::router())
        .merge(achat::router())
        .layer(CorsLayer::permissive())
        .with_state(state)
}

pub fn parse_id(raw: &str, label: &str) -> AppResult<i64> {
    if raw.is_empty() || !raw.chars().all(|c| c.is_ascii_digit()) {
        return Err(AppError::validation(format!(
            "Identifiant {label} invalide : {raw}"
        )));
    }
    let id = raw
        .parse::<i64>()
        .map_err(|_| AppError::validation(format!("Identifiant {label} invalide : {raw}")))?;
    if id <= 0 {
        return Err(AppError::validation(format!(
            "Identifiant {label} invalide : {raw}"
        )));
    }
    Ok(id)
}

pub fn qp_str(params: &HashMap<String, String>, key: &str) -> Option<String> {
    params
        .get(key)
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

pub fn qp_i64(params: &HashMap<String, String>, key: &str) -> AppResult<Option<i64>> {
    match qp_str(params, key) {
        None => Ok(None),
        Some(s) => {
            let v = s
                .parse::<i64>()
                .map_err(|_| AppError::validation(format!("Paramètre {key} invalide : {s}")))?;
            if v <= 0 {
                return Err(AppError::validation(format!(
                    "Paramètre {key} doit être un entier positif."
                )));
            }
            Ok(Some(v))
        }
    }
}

pub fn qp_i64_any(params: &HashMap<String, String>, key: &str) -> AppResult<Option<i64>> {
    match qp_str(params, key) {
        None => Ok(None),
        Some(s) => {
            let v = s
                .parse::<i64>()
                .map_err(|_| AppError::validation(format!("Paramètre {key} invalide : {s}")))?;
            Ok(Some(v))
        }
    }
}

pub fn qp_bool(params: &HashMap<String, String>, key: &str) -> AppResult<Option<bool>> {
    match qp_str(params, key) {
        None => Ok(None),
        Some(s) => match s.to_lowercase().as_str() {
            "true" | "1" => Ok(Some(true)),
            "false" | "0" => Ok(Some(false)),
            _ => Err(AppError::validation(format!(
                "Paramètre booléen {key} invalide : {s}"
            ))),
        },
    }
}

pub fn lock_db(state: &AppState) -> AppResult<std::sync::MutexGuard<'_, rusqlite::Connection>> {
    state
        .db
        .lock()
        .map_err(|_| AppError::internal("Verrou de base de données corrompu."))
}
