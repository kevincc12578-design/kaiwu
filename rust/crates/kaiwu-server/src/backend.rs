use std::{future::Future, pin::Pin};

use axum::{
    Json,
    response::{IntoResponse, Response},
};
use http::{StatusCode, header::CONTENT_TYPE};
use kaiwu_contracts::{ApiErrorBody, ApiFailure, ApiSuccess};
use serde::Serialize;
use serde_json::Value;

use crate::security::{JSON_CONTENT_TYPE, apply_security_headers};

pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

#[derive(Debug, Clone, thiserror::Error)]
#[error("{code}: {message}")]
pub struct ServerApiError {
    pub status: StatusCode,
    pub code: String,
    pub message: String,
    pub details: Option<Value>,
}

impl ServerApiError {
    pub fn new(status: StatusCode, code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            status,
            code: code.into(),
            message: message.into(),
            details: None,
        }
    }

    pub fn into_response(self) -> Response {
        let mut response = json_response(
            self.status,
            ApiFailure {
                ok: false,
                error: ApiErrorBody {
                    code: self.code,
                    message: self.message,
                    details: self.details,
                },
            },
        );
        apply_security_headers(response.headers_mut());
        response
    }
}

impl IntoResponse for ServerApiError {
    fn into_response(self) -> Response {
        Self::into_response(self)
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RenderedPreview {
    pub html: String,
    pub artifact_hash: String,
    pub revision: String,
}

/// The engine behind the workbench HTTP routes.
///
/// Each JSON success value contains the data consumed by the workbench client.
/// The server adds the `ok`/`data` wrapper. `list_projects` may return the project
/// array directly, which the server puts under `data.projects`.
pub trait WorkbenchBackend: Send + Sync + 'static {
    fn health<'a>(
        &'a self,
        control_port: u16,
        preview_origin: &'a str,
    ) -> BoxFuture<'a, Result<Value, ServerApiError>>;

    fn list_projects(&self) -> BoxFuture<'_, Result<Value, ServerApiError>>;

    fn get_project<'a>(
        &'a self,
        project_id: &'a str,
        preview_origin: &'a str,
    ) -> BoxFuture<'a, Result<Value, ServerApiError>>;

    fn patch_project<'a>(
        &'a self,
        project_id: &'a str,
        body: Value,
        preview_origin: &'a str,
    ) -> BoxFuture<'a, Result<Value, ServerApiError>>;

    fn verify_project<'a>(
        &'a self,
        project_id: &'a str,
        body: Value,
    ) -> BoxFuture<'a, Result<Value, ServerApiError>>;

    fn manage_assumptions<'a>(
        &'a self,
        project_id: &'a str,
        body: Value,
    ) -> BoxFuture<'a, Result<Value, ServerApiError>>;

    fn signoff_visual_review<'a>(
        &'a self,
        project_id: &'a str,
        body: Value,
    ) -> BoxFuture<'a, Result<Value, ServerApiError>>;

    fn search_registry(
        &self,
        category: Option<String>,
        tier: Option<String>,
        q: Option<String>,
    ) -> BoxFuture<'_, Result<Value, ServerApiError>>;

    fn export_registry(&self, body: Value) -> BoxFuture<'_, Result<Value, ServerApiError>>;

    fn render_preview<'a>(
        &'a self,
        id: &'a str,
        mode: Option<String>,
        rev: Option<String>,
        control_origin: &'a str,
    ) -> BoxFuture<'a, Result<RenderedPreview, ServerApiError>>;
}

pub(crate) fn json_success(data: Value) -> Response {
    json_response(StatusCode::OK, ApiSuccess { ok: true, data })
}

fn json_response(status: StatusCode, payload: impl Serialize) -> Response {
    let mut response = (status, Json(payload)).into_response();
    response
        .headers_mut()
        .insert(CONTENT_TYPE, JSON_CONTENT_TYPE);
    response
}
