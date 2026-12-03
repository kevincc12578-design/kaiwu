use http::StatusCode;
use kaiwu_contracts::{ApiErrorBody, ApiFailure};
use kaiwu_kernel::KernelError;
use kaiwu_server::ServerApiError;
use serde_json::Value;

pub type Result<T> = std::result::Result<T, EngineError>;

#[derive(Debug, thiserror::Error)]
#[error("{}: {}", .body.code, .body.message)]
pub struct EngineError {
    pub status: StatusCode,
    pub body: ApiErrorBody,
}

impl EngineError {
    pub fn new(status: StatusCode, code: &str, message: impl Into<String>) -> Self {
        Self {
            status,
            body: ApiErrorBody {
                code: code.into(),
                message: message.into(),
                details: None,
            },
        }
    }

    pub fn invalid(message: impl Into<String>) -> Self {
        Self::new(StatusCode::BAD_REQUEST, "INVALID_ARGUMENT", message)
    }

    pub fn internal(error: impl std::fmt::Display) -> Self {
        Self::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "INTERNAL_ERROR",
            error.to_string(),
        )
    }

    pub fn details(mut self, details: Value) -> Self {
        self.body.details = Some(details);
        self
    }

    pub fn into_failure(self) -> ApiFailure {
        ApiFailure {
            ok: false,
            error: self.body,
        }
    }
}

impl From<EngineError> for ServerApiError {
    fn from(error: EngineError) -> Self {
        Self {
            status: error.status,
            code: error.body.code,
            message: error.body.message,
            details: error.body.details,
        }
    }
}

impl From<KernelError> for EngineError {
    fn from(error: KernelError) -> Self {
        let status = match error.code.as_str() {
            "REVISION_CONFLICT" | "VISUAL_REVIEW_SCOPE_MISMATCH" => StatusCode::CONFLICT,
            "PROJECT_NOT_FOUND" | "ASSUMPTION_NOT_FOUND" => StatusCode::NOT_FOUND,
            "INVALID_PROJECT_ID" => StatusCode::BAD_REQUEST,
            "STORE_IO" | "CORRUPT_INDEX" | "CORRUPT_OBSERVATION" => {
                StatusCode::INTERNAL_SERVER_ERROR
            }
            _ => StatusCode::UNPROCESSABLE_ENTITY,
        };
        Self {
            status,
            body: ApiErrorBody {
                code: error.code,
                message: error.message,
                details: error.details,
            },
        }
    }
}

impl From<kaiwu_compiler::CompilerError> for EngineError {
    fn from(error: kaiwu_compiler::CompilerError) -> Self {
        Self::internal(error)
    }
}

impl From<kaiwu_contracts::ContractError> for EngineError {
    fn from(error: kaiwu_contracts::ContractError) -> Self {
        Self::internal(error)
    }
}

impl From<serde_json::Error> for EngineError {
    fn from(error: serde_json::Error) -> Self {
        Self::internal(error)
    }
}

impl From<std::io::Error> for EngineError {
    fn from(error: std::io::Error) -> Self {
        Self::internal(error)
    }
}

pub fn parse<T: serde::de::DeserializeOwned>(value: Value) -> Result<T> {
    if !value.is_object() {
        return Err(EngineError::invalid("Tool arguments must be an object."));
    }
    serde_json::from_value(value).map_err(|error| EngineError::invalid(error.to_string()))
}
