use std::{io, path::PathBuf};

use thiserror::Error;

#[derive(Debug, Error)]
pub enum ContractError {
    #[error("invalid JSON contract: {0}")]
    Json(#[from] serde_json::Error),
    #[error("{path}: {source}")]
    Io {
        path: PathBuf,
        #[source]
        source: io::Error,
    },
    #[error("trust root {path}: {reason}")]
    TrustRoot { path: PathBuf, reason: &'static str },
    #[error("could not generate trust-root randomness: {0}")]
    Random(String),
    #[error("invalid Ed25519 key material: {0}")]
    Key(String),
    #[error("invalid Ed25519 attestation: {0}")]
    Signature(&'static str),
    #[error("{field}: {detail}")]
    InvalidField { field: String, detail: String },
    #[error("{part} proof: {source}")]
    Proof {
        part: &'static str,
        #[source]
        source: Box<ContractError>,
    },
}

impl ContractError {
    pub(crate) fn invalid(field: impl Into<String>, detail: impl Into<String>) -> Self {
        Self::InvalidField {
            field: field.into(),
            detail: detail.into(),
        }
    }
}
