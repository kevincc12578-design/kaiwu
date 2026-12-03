use std::{collections::BTreeMap, marker::PhantomData};

use axum::extract::{FromRequest, Request};
use bytes::Bytes;
use http::StatusCode;
use kaiwu_contracts::{ParamValue, PolicyId};
use serde::{
    Deserialize, Deserializer, Serialize,
    de::{self, DeserializeOwned, MapAccess, Visitor, value::MapAccessDeserializer},
};
use serde_json::Value;

use crate::{MAX_BODY_BYTES, ServerApiError};

mod patch;
pub(crate) use patch::PatchBody;

pub(crate) async fn read<T: DeserializeOwned + Serialize>(
    request: Request,
    code: &'static str,
    message: &'static str,
) -> Result<Value, ServerApiError> {
    let bytes = Bytes::from_request(request, &()).await.map_err(|error| {
        if error.status() == StatusCode::PAYLOAD_TOO_LARGE {
            ServerApiError::new(
                StatusCode::PAYLOAD_TOO_LARGE,
                "PAYLOAD_TOO_LARGE",
                format!("Request payload exceeds the {MAX_BODY_BYTES} byte limit."),
            )
        } else {
            ServerApiError::new(
                StatusCode::BAD_REQUEST,
                "BAD_REQUEST",
                "Failed to read request body.",
            )
        }
    })?;

    let raw = String::from_utf8_lossy(&bytes);
    // Match String.trim() in the legacy endpoint, including a leading UTF-8 BOM.
    let raw =
        raw.trim_matches(|ch: char| ch == '\u{feff}' || (ch.is_whitespace() && ch != '\u{85}'));
    let value = if raw.is_empty() {
        Value::Object(Default::default())
    } else {
        serde_json::from_str(raw).map_err(|_| {
            ServerApiError::new(
                StatusCode::BAD_REQUEST,
                "INVALID_JSON",
                "Request body must be valid JSON.",
            )
        })?
    };

    let parsed = serde_json::from_value::<JsonObject<T>>(value)
        .map_err(|_| ServerApiError::new(StatusCode::BAD_REQUEST, code, message))?;
    serde_json::to_value(parsed).map_err(|_| {
        ServerApiError::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "INTERNAL_ERROR",
            "Internal workbench server error.",
        )
    })
}

// Serde structs also accept positional arrays by default. The HTTP schemas require objects.
#[derive(Serialize)]
#[serde(transparent)]
struct JsonObject<T>(T);

impl<'de, T: Deserialize<'de>> Deserialize<'de> for JsonObject<T> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        struct ObjectVisitor<T>(PhantomData<T>);

        impl<'de, T: Deserialize<'de>> Visitor<'de> for ObjectVisitor<T> {
            type Value = JsonObject<T>;

            fn expecting(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
                formatter.write_str("a JSON object")
            }

            fn visit_map<M: MapAccess<'de>>(self, map: M) -> Result<Self::Value, M::Error> {
                T::deserialize(MapAccessDeserializer::new(map)).map(JsonObject)
            }
        }

        deserializer.deserialize_map(ObjectVisitor(PhantomData))
    }
}

// An omitted optional property is allowed, while an explicit null must match its value type.
#[derive(Serialize)]
#[serde(transparent)]
struct Optional<T>(Option<T>);

impl<T> Optional<T> {
    fn is_absent(&self) -> bool {
        self.0.is_none()
    }
}

impl<T> Default for Optional<T> {
    fn default() -> Self {
        Self(None)
    }
}

impl<'de, T: Deserialize<'de>> Deserialize<'de> for Optional<T> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        T::deserialize(deserializer).map(|value| Self(Some(value)))
    }
}

#[derive(Serialize)]
#[serde(transparent)]
struct Text<const MIN: usize, const MAX: usize = { usize::MAX }>(String);

impl<const MAX: usize> Default for Text<0, MAX> {
    fn default() -> Self {
        Self(String::new())
    }
}

impl<'de, const MIN: usize, const MAX: usize> Deserialize<'de> for Text<MIN, MAX> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let text = String::deserialize(deserializer)?;
        // JavaScript string lengths count UTF-16 code units.
        if (MIN..=MAX).contains(&text.encode_utf16().count()) {
            Ok(Self(text))
        } else {
            Err(de::Error::custom(
                "string length is outside the allowed range",
            ))
        }
    }
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct VerifyBody {
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    force_rebuild: Optional<bool>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    policy_id: Optional<PolicyId>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
enum VisualReviewDecision {
    SignedOff,
    Rejected,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct VisualReviewBody {
    expected_revision: Text<1>,
    status: VisualReviewDecision,
    reviewer: Text<1, 64>,
    #[serde(default)]
    notes: Text<0, 500>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
enum AssumptionAction {
    Confirm,
    ConfirmAll,
    Reset,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AssumptionsBody {
    action: AssumptionAction,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    assumption_id: Optional<Text<1>>,
    expected_revision: Text<1>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "kebab-case")]
enum ExportTarget {
    ReactSource,
    SingleFileHtml,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ExportBody {
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    project_id: Optional<Text<1>>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    component_id: Optional<Text<1>>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    param_overrides: Optional<BTreeMap<String, ParamValue>>,
    target: ExportTarget,
}
