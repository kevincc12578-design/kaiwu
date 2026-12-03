use std::{fs, path::Path, sync::Arc};

use axum::{
    Router,
    extract::{DefaultBodyLimit, FromRequestParts, Path as AxumPath, Request, State},
    middleware::{self, Next},
    response::Response,
    routing::any,
};
use http::{
    HeaderMap, HeaderValue, Method, StatusCode, Uri,
    header::{AsHeaderName, HOST, ORIGIN},
    request::Parts,
};
use kaiwu_contracts::{SESSION_HEADER_NAME, is_valid_project_id};
use serde_json::{Value, json};

use crate::{
    MAX_BODY_BYTES, ServerApiError, ServerState,
    backend::json_success,
    payload::{self, AssumptionsBody, ExportBody, PatchBody, VerifyBody, VisualReviewBody},
    security::{
        HTML_CONTENT_TYPE, apply_security_headers, constant_time_eq, inject_index_meta,
        is_allowed_control_host, is_allowed_origin, is_read_method, query_value,
        resolve_safe_static_path, serve_font, typed_response,
    },
};

const HEALTH_PATH: &str = "/api/v1/health";
const FALLBACK_SHELL_HTML: &str = r#"<!doctype html>
<html lang="zh-CN" data-theme="light">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>开物 v3.6 · 三域隔离实时调参工作台</title>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>"#;

type ApiResult = Result<Response, ServerApiError>;

pub(crate) fn router(state: Arc<ServerState>) -> Router {
    Router::new()
        .route(HEALTH_PATH, any(health))
        .route("/api/v1/projects", any(list_projects))
        .route("/api/v1/registry", any(search_registry))
        .route("/api/v1/registry/export", any(export_registry))
        .route("/api/v1/projects/{id}", any(get_project))
        .route("/api/v1/projects/{id}/patch", any(patch_project))
        .route("/api/v1/projects/{id}/verify", any(verify_project))
        .route("/api/v1/projects/{id}/assumptions", any(manage_assumptions))
        .route(
            "/api/v1/projects/{id}/visual-review",
            any(signoff_visual_review),
        )
        .route("/", any(index))
        .route("/index.html", any(index))
        .route("/favicon.ico", any(favicon))
        .route("/fonts/", any(serve_font))
        .route("/fonts/{*rest}", any(serve_font))
        .route("/{*path}", any(static_asset))
        .fallback(static_asset)
        .layer(DefaultBodyLimit::max(MAX_BODY_BYTES))
        .layer(middleware::from_fn_with_state(
            state.clone(),
            protect_control,
        ))
        .with_state(state)
}

async fn protect_control(
    State(state): State<Arc<ServerState>>,
    request: Request,
    next: Next,
) -> Response {
    let mut response = match authorize(&state, &request) {
        Ok(()) => next.run(request).await,
        Err(error) => error.into_response(),
    };
    apply_security_headers(response.headers_mut());
    response
}

fn authorize(state: &ServerState, request: &Request) -> Result<(), ServerApiError> {
    let headers = request.headers();
    let host = single_header(headers, HOST).and_then(|value| value.to_str().ok());
    if !host.is_some_and(|host| is_allowed_control_host(host, state.control_port)) {
        return Err(ServerApiError::new(
            StatusCode::FORBIDDEN,
            "FORBIDDEN_HOST",
            "Host header is not permitted by Control Server.",
        ));
    }

    let path = request.uri().path();
    if !is_api_path(path) {
        if !is_read_method(request.method()) {
            return Err(method_not_allowed(
                "Only GET is allowed for static UI routes.",
            ));
        }
        return Ok(());
    }
    if path == HEALTH_PATH {
        return Ok(());
    }

    let valid_session = single_header(headers, SESSION_HEADER_NAME).is_some_and(|value| {
        !value.is_empty() && constant_time_eq(value.as_bytes(), state.session_token.as_bytes())
    });
    if !valid_session {
        return Err(ServerApiError::new(
            StatusCode::UNAUTHORIZED,
            "UNAUTHORIZED_SESSION",
            "Missing or invalid X-Kaiwu-Session header.",
        ));
    }

    if headers.contains_key(ORIGIN)
        || matches!(
            *request.method(),
            Method::POST | Method::PUT | Method::PATCH | Method::DELETE
        )
    {
        let origin = single_header(headers, ORIGIN).and_then(|value| value.to_str().ok());
        if !origin.is_some_and(|origin| is_allowed_origin(origin, &state.control_origin)) {
            return Err(ServerApiError::new(
                StatusCode::FORBIDDEN,
                "FORBIDDEN_ORIGIN",
                "Origin header does not match Control Server origin.",
            ));
        }
    }
    Ok(())
}

fn single_header(headers: &HeaderMap, name: impl AsHeaderName) -> Option<&HeaderValue> {
    let mut values = headers.get_all(name).iter();
    let value = values.next()?;
    values.next().is_none().then_some(value)
}

fn is_api_path(path: &str) -> bool {
    path.starts_with("/api/v1/")
}

fn method_not_allowed(message: &str) -> ServerApiError {
    ServerApiError::new(
        StatusCode::METHOD_NOT_ALLOWED,
        "METHOD_NOT_ALLOWED",
        message,
    )
}

fn api_not_found() -> ServerApiError {
    ServerApiError::new(
        StatusCode::NOT_FOUND,
        "API_NOT_FOUND",
        "Requested API endpoint does not exist.",
    )
}

fn require_api_method(actual: &Method, expected: Method) -> Result<(), ServerApiError> {
    if *actual != expected {
        return Err(api_not_found());
    }
    Ok(())
}

struct ProjectId(String);

impl<S: Send + Sync> FromRequestParts<S> for ProjectId {
    type Rejection = ServerApiError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        match AxumPath::<String>::from_request_parts(parts, state).await {
            Ok(AxumPath(id)) if is_valid_project_id(&id) => Ok(Self(id)),
            _ => Err(ServerApiError::new(
                StatusCode::BAD_REQUEST,
                "INVALID_PROJECT_ID",
                "Project identifier violates naming rules.",
            )),
        }
    }
}

async fn health(State(state): State<Arc<ServerState>>, method: Method) -> ApiResult {
    if method != Method::GET {
        return Err(method_not_allowed("Only GET is allowed for health check."));
    }
    let data = state
        .backend
        .health(state.control_port, &state.preview_origin)
        .await?;
    Ok(json_success(data))
}

async fn list_projects(State(state): State<Arc<ServerState>>, method: Method) -> ApiResult {
    require_api_method(&method, Method::GET)?;
    let data = state.backend.list_projects().await?;
    Ok(json_success(if data.is_array() {
        json!({"projects": data})
    } else {
        data
    }))
}

async fn search_registry(
    State(state): State<Arc<ServerState>>,
    method: Method,
    uri: Uri,
) -> ApiResult {
    require_api_method(&method, Method::GET)?;
    let query = |name| query_value(&uri, name).filter(|value| !value.is_empty());
    let data = state
        .backend
        .search_registry(query("category"), query("tier"), query("q"))
        .await?;
    Ok(json_success(data))
}

async fn export_registry(State(state): State<Arc<ServerState>>, request: Request) -> ApiResult {
    require_api_method(request.method(), Method::POST)?;
    let body = payload::read::<ExportBody>(
        request,
        "INVALID_EXPORT_INPUT",
        "Export request body failed schema validation.",
    )
    .await?;
    Ok(json_success(state.backend.export_registry(body).await?))
}

async fn get_project(
    State(state): State<Arc<ServerState>>,
    ProjectId(id): ProjectId,
    method: Method,
) -> ApiResult {
    require_api_method(&method, Method::GET)?;
    let data = state
        .backend
        .get_project(&id, &state.preview_origin)
        .await?;
    Ok(json_success(data))
}

async fn patch_project(
    State(state): State<Arc<ServerState>>,
    ProjectId(id): ProjectId,
    request: Request,
) -> ApiResult {
    require_api_method(request.method(), Method::POST)?;
    let mut body = payload::read::<PatchBody>(
        request,
        "INVALID_PATCH_BODY",
        "ChangeInputEU failed validation.",
    )
    .await?;
    body["actorRole"] = Value::String("patch_agent".into());
    let data = state
        .backend
        .patch_project(&id, body, &state.preview_origin)
        .await?;
    Ok(json_success(data))
}

async fn verify_project(
    State(state): State<Arc<ServerState>>,
    ProjectId(id): ProjectId,
    request: Request,
) -> ApiResult {
    require_api_method(request.method(), Method::POST)?;
    let body = payload::read::<VerifyBody>(
        request,
        "INVALID_VERIFY_BODY",
        "Verify payload failed validation.",
    )
    .await?;
    Ok(json_success(state.backend.verify_project(&id, body).await?))
}

async fn manage_assumptions(
    State(state): State<Arc<ServerState>>,
    ProjectId(id): ProjectId,
    request: Request,
) -> ApiResult {
    require_api_method(request.method(), Method::POST)?;
    let body = payload::read::<AssumptionsBody>(
        request,
        "INVALID_ASSUMPTION_BODY",
        "Assumption request body failed validation.",
    )
    .await?;
    Ok(json_success(
        state.backend.manage_assumptions(&id, body).await?,
    ))
}

async fn signoff_visual_review(
    State(state): State<Arc<ServerState>>,
    ProjectId(id): ProjectId,
    request: Request,
) -> ApiResult {
    require_api_method(request.method(), Method::POST)?;
    let body = payload::read::<VisualReviewBody>(
        request,
        "INVALID_VISUAL_REVIEW_BODY",
        "Visual review request body failed schema validation.",
    )
    .await?;
    Ok(json_success(
        state.backend.signoff_visual_review(&id, body).await?,
    ))
}

async fn index(State(state): State<Arc<ServerState>>) -> Response {
    let index = read_static(state.clone(), "index.html".into()).await;
    let html = index
        .as_ref()
        .map(|(bytes, _)| String::from_utf8_lossy(bytes));
    let html = inject_index_meta(
        html.as_deref().unwrap_or(FALLBACK_SHELL_HTML),
        &state.session_token,
        &state.preview_origin,
    );
    typed_response(StatusCode::OK, HTML_CONTENT_TYPE, html)
}

async fn favicon() -> StatusCode {
    StatusCode::NO_CONTENT
}

async fn static_asset(State(state): State<Arc<ServerState>>, uri: Uri) -> ApiResult {
    let path = uri.path();
    if is_api_path(path) {
        return Err(api_not_found());
    }

    let (body, mime) = read_static(state, path.to_owned()).await.ok_or_else(|| {
        ServerApiError::new(
            StatusCode::NOT_FOUND,
            "NOT_FOUND",
            "Requested resource was not found.",
        )
    })?;
    Ok(typed_response(
        StatusCode::OK,
        HeaderValue::from_static(mime),
        body,
    ))
}

async fn read_static(
    state: Arc<ServerState>,
    request_path: String,
) -> Option<(Vec<u8>, &'static str)> {
    tokio::task::spawn_blocking(move || {
        let path = resolve_safe_static_path(&state.dist_dir, &request_path)?;
        if !path.is_file() {
            return None;
        }
        Some((fs::read(&path).ok()?, content_type(&path)))
    })
    .await
    .ok()
    .flatten()
}

fn content_type(path: &Path) -> &'static str {
    let extension = path
        .extension()
        .and_then(|ext| ext.to_str())
        .unwrap_or_default();
    match extension.to_ascii_lowercase().as_str() {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "application/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        _ => "application/octet-stream",
    }
}
