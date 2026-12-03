use std::{collections::BTreeMap, sync::LazyLock};

use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::ParamValue;

pub const KAIWU_VERSION: &str = "3.6.0-phase3";
pub const KAIWU_PROTOCOL_VERSION: &str = "kaiwu-3.6";
pub const DEFAULT_CONTROL_PORT: u16 = 4360;
pub const DEFAULT_PREVIEW_PORT: u16 = 4361;
pub const SESSION_HEADER_NAME: &str = "x-kaiwu-session";
pub const PROJECT_ID_REGEX: &str = "^[a-z0-9][a-z0-9_-]{1,63}$";

pub fn is_valid_project_id(id: &str) -> bool {
    static PATTERN: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(PROJECT_ID_REGEX).expect("valid project ID pattern"));
    PATTERN.is_match(id)
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ApiSuccess<T> {
    pub ok: bool,
    pub data: T,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ApiErrorBody {
    pub code: String,
    pub message: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub details: Option<Value>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ApiFailure {
    pub ok: bool,
    pub error: ApiErrorBody,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum ApiResponse<T> {
    Success(ApiSuccess<T>),
    Failure(ApiFailure),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ProtocolVersion {
    #[serde(rename = "kaiwu-3.6")]
    V36,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PreviewTheme {
    Light,
    Dark,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(
    tag = "type",
    rename_all = "SCREAMING_SNAKE_CASE",
    rename_all_fields = "camelCase"
)]
pub enum ParentToPreviewMessage {
    HandshakeInit {
        proto: ProtocolVersion,
        rev: String,
    },
    HighlightEu {
        proto: ProtocolVersion,
        rev: String,
        #[serde(deserialize_with = "Option::deserialize")]
        eu_id: Option<String>,
    },
    SetParams {
        proto: ProtocolVersion,
        rev: String,
        eu_id: String,
        params: BTreeMap<String, ParamValue>,
    },
    SetSimulation {
        proto: ProtocolVersion,
        rev: String,
        theme: PreviewTheme,
        reduced_motion: bool,
        low_gpu: bool,
    },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(
    tag = "type",
    rename_all = "SCREAMING_SNAKE_CASE",
    rename_all_fields = "camelCase"
)]
pub enum PreviewToParentMessage {
    HandshakeAck {
        proto: ProtocolVersion,
        rev: String,
    },
    SelectEu {
        proto: ProtocolVersion,
        rev: String,
        eu_id: String,
    },
    RuntimeTelemetry {
        proto: ProtocolVersion,
        rev: String,
        #[serde(rename = "activeWebGLContexts")]
        active_webgl_contexts: u64,
        scroll_progress: f64,
    },
}

#[cfg(test)]
mod tests {
    use super::is_valid_project_id;

    #[test]
    fn project_id_uses_the_wire_alphabet_and_length() {
        for id in ["aa", "0_", "a-b_1", &"a".repeat(64)] {
            assert!(is_valid_project_id(id), "{id:?}");
        }
        for id in [
            "",
            "a",
            "_a",
            "Ab",
            "a.b",
            "a/1",
            "aa\n",
            "a甲",
            &"a".repeat(65),
        ] {
            assert!(!is_valid_project_id(id), "{id:?}");
        }
    }
}
