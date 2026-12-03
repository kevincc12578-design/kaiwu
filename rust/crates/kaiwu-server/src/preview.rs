use std::sync::Arc;

use axum::{
    Router,
    extract::{Request, State},
    middleware::{self, Next},
    response::Response,
    routing::any,
};
use http::{HeaderValue, StatusCode, Uri, header::CONTENT_SECURITY_POLICY};
use kaiwu_contracts::is_valid_project_id;

use crate::{
    ServerApiError, ServerState,
    security::{
        HTML_CONTENT_TYPE, TEXT_CONTENT_TYPE, apply_security_headers, is_read_method, query_value,
        serve_font, typed_response,
    },
};

pub(crate) fn router(state: Arc<ServerState>) -> Router {
    let csp = HeaderValue::from_str(&format!(
        "default-src 'self' 'unsafe-inline' blob: data:; connect-src 'none'; frame-ancestors {};",
        state.control_origin,
    ))
    .expect("loopback origin forms a valid CSP header");

    Router::new()
        .route("/api", any(api_forbidden))
        .route("/api/", any(api_forbidden))
        .route("/api/{*rest}", any(api_forbidden))
        .route("/fonts/", any(serve_font))
        .route("/fonts/{*rest}", any(serve_font))
        .route("/preview/{id}", any(render_preview))
        .fallback(|| async { not_found() })
        .layer(middleware::from_fn_with_state(csp, protect_preview))
        .with_state(state)
}

async fn protect_preview(State(csp): State<HeaderValue>, request: Request, next: Next) -> Response {
    let path = request.uri().path();
    let mut response =
        if is_read_method(request.method()) || path == "/api" || path.starts_with("/api/") {
            next.run(request).await
        } else {
            typed_response(
                StatusCode::METHOD_NOT_ALLOWED,
                TEXT_CONTENT_TYPE,
                "Method Not Allowed",
            )
        };
    apply_security_headers(response.headers_mut());
    response.headers_mut().insert(CONTENT_SECURITY_POLICY, csp);
    response
}

async fn api_forbidden() -> ServerApiError {
    ServerApiError::new(
        StatusCode::NOT_FOUND,
        "PREVIEW_API_FORBIDDEN",
        "Preview origin does not serve API routes.",
    )
}

fn not_found() -> Response {
    typed_response(
        StatusCode::NOT_FOUND,
        TEXT_CONTENT_TYPE,
        "Preview artifact not found",
    )
}

fn render_error() -> Response {
    typed_response(
        StatusCode::INTERNAL_SERVER_ERROR,
        TEXT_CONTENT_TYPE,
        "Preview render error",
    )
}

async fn render_preview(State(state): State<Arc<ServerState>>, uri: Uri) -> Response {
    // Keep the literal segment, as the preview URL carries a project ID or catalog slug.
    let Some(id) = uri.path().strip_prefix("/preview/") else {
        return not_found();
    };
    if !(id.starts_with("comp-") || id.starts_with("component-") || is_valid_project_id(id)) {
        return not_found();
    }

    let mode = query_value(&uri, "mode").filter(|mode| matches!(mode.as_str(), "light" | "dark"));
    let rev = query_value(&uri, "rev");
    let rendered = match state
        .backend
        .render_preview(id, mode, rev, &state.control_origin)
        .await
    {
        Ok(rendered) => rendered,
        Err(error) if error.status == StatusCode::NOT_FOUND => return not_found(),
        Err(error) => {
            tracing::error!(status = %error.status, code = %error.code, "preview rendering failed");
            return render_error();
        }
    };
    let (Ok(artifact_hash), Ok(revision)) = (
        HeaderValue::from_str(&rendered.artifact_hash),
        HeaderValue::from_str(&rendered.revision),
    ) else {
        tracing::error!("backend returned invalid preview metadata headers");
        return render_error();
    };

    let mut response = typed_response(StatusCode::OK, HTML_CONTENT_TYPE, rendered.html);
    let headers = response.headers_mut();
    headers.insert("x-kaiwu-artifact-hash", artifact_hash);
    headers.insert("x-kaiwu-revision", revision);
    response
}
