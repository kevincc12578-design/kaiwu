use kaiwu_contracts::ContractError;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

pub const REVISION_CONFLICT: &str = "REVISION_CONFLICT";
pub const WRITE_LOCK_TIMEOUT: &str = "WRITE_LOCK_TIMEOUT";
pub const LOCKED_NODE_VIOLATION: &str = "LOCKED_NODE_VIOLATION";
pub const OPAQUE_REGION_VIOLATION: &str = "OPAQUE_REGION_VIOLATION";
pub const WRITE_SET_OUT_OF_BOUNDS: &str = "WRITE_SET_OUT_OF_BOUNDS";
pub const ASSERTION_TAMPER_FORBIDDEN: &str = "ASSERTION_TAMPER_FORBIDDEN";
pub const STYLE_PATCH_FORBIDDEN: &str = "STYLE_PATCH_FORBIDDEN";
pub const CIRCUIT_BREAKER_REPEATED_SIGNATURE: &str = "CIRCUIT_BREAKER_REPEATED_SIGNATURE";
pub const CIRCUIT_BREAKER_MAX_ROUNDS: &str = "CIRCUIT_BREAKER_MAX_ROUNDS";
pub const ASSUMPTION_REQUIRED: &str = "ASSUMPTION_REQUIRED";
pub const ASSUMPTION_NOT_FOUND: &str = "ASSUMPTION_NOT_FOUND";
pub const VISUAL_REVIEW_REQUIRES_WITNESS: &str = "VISUAL_REVIEW_REQUIRES_WITNESS";
pub const VISUAL_REVIEW_SCOPE_MISMATCH: &str = "VISUAL_REVIEW_SCOPE_MISMATCH";
pub const WITNESS_VERIFICATION_FAILED: &str = "WITNESS_VERIFICATION_FAILED";
pub const SCOPED_CSS_DIGEST_MISMATCH: &str = "SCOPED_CSS_DIGEST_MISMATCH";
pub const LOCKED_GEOMETRY_UNVERIFIED: &str = "LOCKED_GEOMETRY_UNVERIFIED";
pub const LOCKED_GEOMETRY_DRIFT: &str = "LOCKED_GEOMETRY_DRIFT";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, thiserror::Error)]
#[error("{code}: {message}")]
pub struct KernelError {
    pub code: String,
    pub message: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub details: Option<Value>,
}

impl KernelError {
    pub fn new(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
            details: None,
        }
    }

    pub fn with_details(mut self, details: Value) -> Self {
        self.details = Some(details);
        self
    }

    pub(crate) fn with_ids(self, ids: impl IntoIterator<Item = impl AsRef<str>>) -> Self {
        let ids = crate::model::unique(ids.into_iter().map(|id| id.as_ref().to_owned()));
        self.with_details(json!({ "violatedIds": ids }))
    }
}

impl From<ContractError> for KernelError {
    fn from(error: ContractError) -> Self {
        Self::new("INVALID_CONTRACT", error.to_string())
    }
}

impl From<serde_json::Error> for KernelError {
    fn from(error: serde_json::Error) -> Self {
        Self::new("SCHEMA_INVALID", error.to_string())
    }
}
