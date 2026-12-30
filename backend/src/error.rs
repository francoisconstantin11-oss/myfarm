use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Serialize;
use serde_json::Value;

#[derive(Debug, Clone)]
pub struct AppError {
    pub code: String,
    pub message: String,
    pub status: StatusCode,
    pub details: Option<Value>,
}

impl AppError {
    pub fn new(
        message: impl Into<String>,
        code: impl Into<String>,
        status: StatusCode,
        details: Option<Value>,
    ) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
            status,
            details,
        }
    }

    pub fn validation(message: impl Into<String>) -> Self {
        Self::new(message, "VALIDATION_INVALIDE", StatusCode::BAD_REQUEST, None)
    }

    pub fn validation_with_details(message: impl Into<String>, details: Value) -> Self {
        Self::new(
            message,
            "VALIDATION_INVALIDE",
            StatusCode::BAD_REQUEST,
            Some(details),
        )
    }

    pub fn not_found(message: impl Into<String>) -> Self {
        Self::new(message, "RESSOURCE_INTROUVABLE", StatusCode::NOT_FOUND, None)
    }

    pub fn capacity(message: impl Into<String>, details: Option<Value>) -> Self {
        Self::new(message, "CAPACITE_DEPASSEE", StatusCode::CONFLICT, details)
    }

    pub fn conflict(message: impl Into<String>) -> Self {
        Self::new(message, "CONFLIT_METIER", StatusCode::CONFLICT, None)
    }

    pub fn conflict_with_details(message: impl Into<String>, details: Value) -> Self {
        Self::new(message, "CONFLIT_METIER", StatusCode::CONFLICT, Some(details))
    }

    pub fn invalid_transition(message: impl Into<String>, details: Option<Value>) -> Self {
        Self::new(
            message,
            "TRANSITION_INTERDITE",
            StatusCode::UNPROCESSABLE_ENTITY,
            details,
        )
    }

    pub fn ai_provider(message: impl Into<String>) -> Self {
        Self::new(message, "ERREUR_FOURNISSEUR_IA", StatusCode::BAD_GATEWAY, None)
    }

    pub fn download(message: impl Into<String>) -> Self {
        Self::new(message, "ERREUR_TELECHARGEMENT", StatusCode::BAD_GATEWAY, None)
    }

    pub fn timeout(message: impl Into<String>) -> Self {
        Self::new(message, "DELAI_DEPASSE", StatusCode::GATEWAY_TIMEOUT, None)
    }

    pub fn internal(message: impl Into<String>) -> Self {
        Self::new(
            message,
            "ERREUR_INTERNE",
            StatusCode::INTERNAL_SERVER_ERROR,
            None,
        )
    }
}

impl std::fmt::Display for AppError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "[{}] {}", self.code, self.message)
    }
}

impl std::error::Error for AppError {}

impl From<rusqlite::Error> for AppError {
    fn from(err: rusqlite::Error) -> Self {
        AppError::internal(err.to_string())
    }
}

impl From<serde_json::Error> for AppError {
    fn from(err: serde_json::Error) -> Self {
        AppError::validation(format!("Corps JSON invalide : {err}"))
    }
}

#[derive(Serialize)]
struct ErrorBody {
    code: String,
    message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    details: Option<Value>,
}

#[derive(Serialize)]
struct ErrorEnvelope {
    erreur: ErrorBody,
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let payload = ErrorEnvelope {
            erreur: ErrorBody {
                code: self.code,
                message: self.message,
                details: self.details,
            },
        };
        (self.status, Json(payload)).into_response()
    }
}

pub type AppResult<T> = Result<T, AppError>;

pub fn is_unique_violation(err: &rusqlite::Error) -> bool {
    matches!(
        err,
        rusqlite::Error::SqliteFailure(e, _)
            if e.code == rusqlite::ErrorCode::ConstraintViolation
                && (e.extended_code == 2067 || e.extended_code == 1555)
    )
}

pub fn is_fk_violation(err: &rusqlite::Error) -> bool {
    matches!(
        err,
        rusqlite::Error::SqliteFailure(e, _)
            if e.code == rusqlite::ErrorCode::ConstraintViolation
                && (e.extended_code == 787 || e.extended_code == 1811)
    )
}
