use std::{
    borrow::Cow,
    fs,
    path::{Path, PathBuf},
    sync::Arc,
};

use axum::{
    extract::State,
    response::{IntoResponse, Response},
};
use http::{
    HeaderMap, HeaderValue, Method, StatusCode, Uri,
    header::{
        ACCESS_CONTROL_ALLOW_CREDENTIALS, ACCESS_CONTROL_ALLOW_ORIGIN, CACHE_CONTROL, CONTENT_TYPE,
        REFERRER_POLICY, X_CONTENT_TYPE_OPTIONS,
    },
};
use percent_encoding::percent_decode_str;

use crate::ServerState;

pub const MAX_BODY_BYTES: usize = 2 * 1024 * 1024;

pub(crate) const HTML_CONTENT_TYPE: HeaderValue =
    HeaderValue::from_static("text/html; charset=utf-8");
pub(crate) const JSON_CONTENT_TYPE: HeaderValue =
    HeaderValue::from_static("application/json; charset=utf-8");
pub(crate) const TEXT_CONTENT_TYPE: HeaderValue =
    HeaderValue::from_static("text/plain; charset=utf-8");

pub fn generate_session_token() -> String {
    try_generate_session_token().expect("OS random source for workbench session token")
}

pub(crate) fn try_generate_session_token() -> Result<String, getrandom::Error> {
    let mut bytes = [0; 32];
    getrandom::fill(&mut bytes)?;
    Ok(hex::encode(bytes))
}

/// Compares all bytes when the inputs have the same length.
pub fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    a.iter().zip(b).fold(0, |difference, (a, b)| {
        difference | std::hint::black_box(a ^ b)
    }) == 0
}

pub fn is_allowed_control_host(host: &str, control_port: u16) -> bool {
    let Some((hostname, port)) = host.trim().split_once(':') else {
        return false;
    };
    (hostname == "127.0.0.1" || hostname.eq_ignore_ascii_case("localhost"))
        && port == control_port.to_string()
}

pub fn is_allowed_origin(origin: &str, control_origin: &str) -> bool {
    origin.trim() == control_origin
}

pub fn inject_index_meta(html: &str, session_token: &str, preview_origin: &str) -> String {
    let with_session = inject_meta(html, "kaiwu-session", session_token);
    inject_meta(&with_session, "kaiwu-preview-origin", preview_origin)
}

fn inject_meta(html: &str, name: &str, value: &str) -> String {
    let safe_value = value
        .replace('&', "&amp;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");
    let tag = format!(r#"<meta name="{name}" content="{safe_value}" />"#);
    let lowercase = html.to_ascii_lowercase();
    let name_attribute = format!(r#"name="{name}""#);
    let existing = lowercase
        .match_indices("<meta")
        .find_map(|(start, prefix)| {
            let attributes = &lowercase[start + prefix.len()..];
            if !attributes
                .as_bytes()
                .first()
                .is_some_and(u8::is_ascii_whitespace)
                || !attributes.trim_start().starts_with(&name_attribute)
            {
                return None;
            }
            let end = start + prefix.len() + attributes.find('>')? + 1;
            Some(start..end)
        });
    if let Some(existing) = existing {
        let mut next = html.to_owned();
        next.replace_range(existing, &tag);
        next
    } else if let Some(end_of_head) = lowercase.find("</head>") {
        let (before, after) = html.split_at(end_of_head);
        format!("{before}  {tag}\n{after}")
    } else {
        format!("{tag}\n{html}")
    }
}

pub fn resolve_safe_static_path(dist_dir: &Path, req_path: &str) -> Option<PathBuf> {
    let decoded = decode_safe_path(req_path)?;
    let root = fs::canonicalize(dist_dir).ok()?;
    let candidate = fs::canonicalize(root.join(decoded.trim_start_matches('/'))).ok()?;
    candidate.starts_with(root).then_some(candidate)
}

fn decode_safe_path(path: &str) -> Option<Cow<'_, str>> {
    let bytes = path.as_bytes();
    for (offset, byte) in bytes.iter().enumerate() {
        if *byte == b'%'
            && !bytes
                .get(offset + 1..offset + 3)
                .is_some_and(|pair| pair.iter().all(u8::is_ascii_hexdigit))
        {
            return None;
        }
    }

    let decoded = percent_decode_str(path).decode_utf8().ok()?;
    if decoded.contains(['\\', '\0']) || decoded.split('/').any(|part| part == "..") {
        return None;
    }
    // Windows treats colons as drive or stream delimiters and can trim spaces from path segments.
    if cfg!(windows)
        && (decoded.contains(':')
            || decoded
                .split('/')
                .any(|part| part.trim_end_matches(' ') == ".."))
    {
        return None;
    }
    Some(decoded)
}

pub(crate) fn apply_security_headers(headers: &mut HeaderMap) {
    headers.insert(X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
    headers.insert(REFERRER_POLICY, HeaderValue::from_static("no-referrer"));
    headers
        .entry(CACHE_CONTROL)
        .or_insert(HeaderValue::from_static("no-store"));
    headers.remove(ACCESS_CONTROL_ALLOW_CREDENTIALS);
}

pub(crate) fn is_read_method(method: &Method) -> bool {
    matches!(*method, Method::GET | Method::HEAD)
}

pub(crate) async fn serve_font(State(state): State<Arc<ServerState>>, uri: Uri) -> Response {
    let path = uri.path();
    // Validate the raw target before dispatching to the registry's font allowlist.
    if decode_safe_path(path).is_some() {
        let path = path.to_owned();
        let asset =
            tokio::task::spawn_blocking(move || state.fonts.resolve_font_asset(&path)).await;
        if let Ok(Some(asset)) = asset {
            let mut response = typed_response(
                StatusCode::OK,
                HeaderValue::from_static(asset.content_type),
                asset.content,
            );
            let headers = response.headers_mut();
            headers.insert(CACHE_CONTROL, HeaderValue::from_static(asset.cache_control));
            headers.insert(ACCESS_CONTROL_ALLOW_ORIGIN, HeaderValue::from_static("*"));
            headers.insert(
                "cross-origin-resource-policy",
                HeaderValue::from_static("cross-origin"),
            );
            return response;
        }
    }
    typed_response(
        StatusCode::NOT_FOUND,
        TEXT_CONTENT_TYPE,
        "Font asset not found",
    )
}

pub(crate) fn typed_response(
    status: StatusCode,
    content_type: HeaderValue,
    body: impl IntoResponse,
) -> Response {
    (status, [(CONTENT_TYPE, content_type)], body).into_response()
}

pub(crate) fn query_value(uri: &Uri, key: &str) -> Option<String> {
    uri.query()?.split('&').find_map(|pair| {
        let (name, value) = pair.split_once('=').unwrap_or((pair, ""));
        (decode_query_part(name) == key).then(|| decode_query_part(value))
    })
}

fn decode_query_part(part: &str) -> String {
    percent_decode_str(&part.replace('+', " "))
        .decode_utf8_lossy()
        .into_owned()
}
