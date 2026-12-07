use std::{
    io,
    path::{Path, PathBuf},
    sync::{
        Arc,
        atomic::{AtomicU64, Ordering},
    },
};

use axum::{
    Router,
    body::Body,
    extract::{Request, State},
    response::{IntoResponse, Response},
};
use bytes::{Bytes, BytesMut};
use futures_util::stream;
use http::{Method, StatusCode, header};
use tokio::{
    fs::{self, File},
    io::{AsyncReadExt, AsyncSeekExt, SeekFrom},
    net::TcpListener,
    task::JoinHandle,
};

use crate::VerifierError;

struct ServerState {
    root: PathBuf,
    host: String,
    blocked: AtomicU64,
}

pub struct LoopbackArtifactServer {
    origin: String,
    state: Arc<ServerState>,
    task: JoinHandle<()>,
}

impl LoopbackArtifactServer {
    pub async fn start(artifact_dir: PathBuf) -> Result<Self, VerifierError> {
        let root = fs::canonicalize(&artifact_dir)
            .await
            .map_err(|error| VerifierError::io(&artifact_dir, error))?;
        locate_file(&root, "/index.html").await.map_err(|status| {
            VerifierError::Artifact(format!(
                "Cannot serve {} ({status})",
                root.join("index.html").display()
            ))
        })?;
        let listener = TcpListener::bind((std::net::Ipv4Addr::LOCALHOST, 0)).await?;
        let host = listener.local_addr()?.to_string();
        let state = Arc::new(ServerState {
            root,
            host: host.clone(),
            blocked: AtomicU64::new(0),
        });
        let app = Router::new().fallback(serve).with_state(Arc::clone(&state));
        let task = tokio::spawn(async move {
            if let Err(error) = axum::serve(listener, app).await {
                tracing::error!(%error, "Loopback artifact server exited");
            }
        });
        Ok(Self {
            origin: format!("http://{host}"),
            state,
            task,
        })
    }

    pub fn origin(&self) -> &str {
        &self.origin
    }

    pub fn host(&self) -> &str {
        &self.state.host
    }

    pub fn blocked_requests(&self) -> u64 {
        self.state.blocked.load(Ordering::Relaxed)
    }
}

impl Drop for LoopbackArtifactServer {
    fn drop(&mut self) {
        self.task.abort();
    }
}

async fn serve(State(state): State<Arc<ServerState>>, request: Request) -> Response {
    let uri = request.uri();
    let headers = request.headers();
    let mut hosts = headers.get_all(header::HOST).iter();
    let local_host =
        hosts.next().is_some_and(|host| host == state.host.as_str()) && hosts.next().is_none();
    let upgrade = headers.contains_key(header::UPGRADE)
        || headers.get_all(header::CONNECTION).iter().any(|value| {
            value.to_str().is_ok_and(|value| {
                value
                    .split(',')
                    .any(|part| part.trim().eq_ignore_ascii_case("upgrade"))
            })
        });
    if !local_host
        || request.method() == Method::CONNECT
        || upgrade
        || uri.scheme().is_some()
        || uri.authority().is_some()
        || !uri.path().starts_with('/')
        || uri.path().starts_with("//")
    {
        return forbidden(&state);
    }
    if request.method() != Method::GET && request.method() != Method::HEAD {
        return (
            StatusCode::METHOD_NOT_ALLOWED,
            [(header::ALLOW, "GET, HEAD")],
        )
            .into_response();
    }
    let path = match locate_file(&state.root, uri.path()).await {
        Ok(path) => path,
        Err(StatusCode::FORBIDDEN) => return forbidden(&state),
        Err(status) => return status.into_response(),
    };
    match serve_file(&state.root, &path, request).await {
        Ok(response) => response,
        Err(error) => {
            let status = filesystem_status(&error);
            if status == StatusCode::FORBIDDEN {
                return forbidden(&state);
            }
            if status == StatusCode::INTERNAL_SERVER_ERROR {
                tracing::warn!(path = %path.display(), %error, "Static artifact read failed");
            }
            status.into_response()
        }
    }
}

fn forbidden(state: &ServerState) -> Response {
    state.blocked.fetch_add(1, Ordering::Relaxed);
    (StatusCode::FORBIDDEN, [(header::CONNECTION, "close")]).into_response()
}

fn filesystem_status(error: &io::Error) -> StatusCode {
    match error.kind() {
        io::ErrorKind::NotFound | io::ErrorKind::NotADirectory => StatusCode::NOT_FOUND,
        io::ErrorKind::PermissionDenied => StatusCode::FORBIDDEN,
        _ => StatusCode::INTERNAL_SERVER_ERROR,
    }
}

fn decode_path(path: &str) -> Result<String, StatusCode> {
    let mut bytes = path.bytes();
    let mut decoded = Vec::with_capacity(path.len());
    while let Some(byte) = bytes.next() {
        if byte == b'%' {
            let mut digit = || {
                bytes
                    .next()
                    .and_then(|byte| char::from(byte).to_digit(16))
                    .ok_or(StatusCode::BAD_REQUEST)
            };
            decoded.push((digit()? * 16 + digit()?) as u8);
        } else {
            decoded.push(byte);
        }
    }
    String::from_utf8(decoded).map_err(|_| StatusCode::BAD_REQUEST)
}

fn unsafe_segment(segment: &str) -> bool {
    if matches!(segment, "." | "..") || segment.contains(['\\', '\0', ':']) {
        return true;
    }
    if cfg!(windows) {
        // Win32 aliases trailing dots/spaces and resolves device names outside the tree.
        let stem = segment.split('.').next().unwrap_or_default().trim_end();
        let upper = stem.to_ascii_uppercase();
        return segment.ends_with([' ', '.'])
            || matches!(
                upper.as_str(),
                "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
            )
            || ["COM", "LPT"].iter().any(|prefix| {
                upper.strip_prefix(prefix).is_some_and(|suffix| {
                    matches!(
                        suffix,
                        "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³"
                    )
                })
            });
    }
    false
}

fn is_link(metadata: &std::fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        // Includes directory junctions and other reparse points.
        metadata.file_attributes() & 0x400 != 0
    }
    #[cfg(not(windows))]
    {
        metadata.file_type().is_symlink()
    }
}

async fn locate_file(root: &Path, path: &str) -> Result<PathBuf, StatusCode> {
    let decoded = decode_path(path)?;
    let mut file = root.to_path_buf();
    let segments: Vec<_> = decoded
        .split('/')
        .filter(|segment| !segment.is_empty())
        .collect();
    if decoded.starts_with("//") || segments.iter().any(|segment| unsafe_segment(segment)) {
        return Err(StatusCode::FORBIDDEN);
    }
    for segment in segments {
        file.push(segment);
        if is_link(
            &fs::symlink_metadata(&file)
                .await
                .map_err(|error| filesystem_status(&error))?,
        ) {
            return Err(StatusCode::FORBIDDEN);
        }
    }
    let mut metadata = fs::symlink_metadata(&file)
        .await
        .map_err(|error| filesystem_status(&error))?;
    if metadata.is_dir() {
        file.push("index.html");
        metadata = fs::symlink_metadata(&file)
            .await
            .map_err(|error| filesystem_status(&error))?;
    }
    if is_link(&metadata) {
        return Err(StatusCode::FORBIDDEN);
    }
    if !metadata.is_file() {
        return Err(StatusCode::NOT_FOUND);
    }
    let canonical = fs::canonicalize(file)
        .await
        .map_err(|error| filesystem_status(&error))?;
    if !canonical.starts_with(root) {
        return Err(StatusCode::FORBIDDEN);
    }
    Ok(canonical)
}

async fn serve_file(root: &Path, path: &Path, request: Request) -> io::Result<Response> {
    let mut file = File::open(path).await?;
    // Check the opened handle as well as the pathname, which may have changed since lookup.
    check_opened_file(root, &file).await?;
    let metadata = file.metadata().await?;
    if !metadata.is_file() {
        return Err(io::ErrorKind::NotFound.into());
    }
    let size = metadata.len();
    let (status, start, length) = if let Some(range) = request.headers().get(header::RANGE) {
        let Some((start, end)) = range
            .to_str()
            .ok()
            .and_then(|range| byte_range(range, size))
        else {
            return Ok((
                StatusCode::RANGE_NOT_SATISFIABLE,
                [(header::CONTENT_RANGE, format!("bytes */{size}"))],
            )
                .into_response());
        };
        (StatusCode::PARTIAL_CONTENT, start, end - start + 1)
    } else {
        (StatusCode::OK, 0, size)
    };
    let body = if request.method() == Method::HEAD {
        Body::empty()
    } else {
        if start != 0 {
            file.seek(SeekFrom::Start(start)).await?;
        }
        Body::from_stream(stream::try_unfold(
            (file, length),
            |(mut file, remaining)| async move {
                if remaining == 0 {
                    return Ok::<_, io::Error>(None);
                }
                let limit = remaining.min(64 * 1024);
                let mut chunk = BytesMut::with_capacity(limit as usize);
                let read = (&mut file).take(limit).read_buf(&mut chunk).await?;
                if read == 0 {
                    return Err(io::ErrorKind::UnexpectedEof.into());
                }
                Ok(Some((Bytes::from(chunk), (file, remaining - read as u64))))
            },
        ))
    };
    let mut response = Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, content_type(path))
        .header(header::CONTENT_LENGTH, length)
        .header(header::CACHE_CONTROL, "no-store")
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        .header(header::ACCEPT_RANGES, "bytes");
    if status == StatusCode::PARTIAL_CONTENT {
        response = response.header(
            header::CONTENT_RANGE,
            format!("bytes {start}-{}/{size}", start + length - 1),
        );
    }
    response.body(body).map_err(io::Error::other)
}

#[cfg(windows)]
async fn check_opened_file(root: &Path, file: &File) -> io::Result<()> {
    use std::{
        ffi::OsString,
        os::windows::{ffi::OsStringExt, io::AsRawHandle},
    };

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetFinalPathNameByHandleW(
            file: *mut std::ffi::c_void,
            name: *mut u16,
            size: u32,
            flags: u32,
        ) -> u32;
    }

    // SAFETY: The file handle is live and the buffer is writable for the advertised capacity.
    let mut name = vec![0; 32_768];
    let written = unsafe {
        GetFinalPathNameByHandleW(
            file.as_raw_handle(),
            name.as_mut_ptr(),
            name.len() as u32,
            0,
        )
    };
    if written == 0 {
        return Err(io::Error::last_os_error());
    }
    if written as usize >= name.len()
        || !PathBuf::from(OsString::from_wide(&name[..written as usize])).starts_with(root)
    {
        return Err(io::ErrorKind::PermissionDenied.into());
    }
    Ok(())
}

#[cfg(target_os = "linux")]
async fn check_opened_file(root: &Path, file: &File) -> io::Result<()> {
    use std::os::fd::AsRawFd;
    let resolved = fs::read_link(format!("/proc/self/fd/{}", file.as_raw_fd())).await?;
    if !resolved.starts_with(root) {
        return Err(io::ErrorKind::PermissionDenied.into());
    }
    Ok(())
}

#[cfg(not(any(windows, target_os = "linux")))]
async fn check_opened_file(_root: &Path, _file: &File) -> io::Result<()> {
    Ok(())
}

fn byte_range(header: &str, size: u64) -> Option<(u64, u64)> {
    let last = size.checked_sub(1)?;
    let (first, end) = header.strip_prefix("bytes=")?.split_once('-')?;
    let (start, end) = if first.is_empty() {
        (size.saturating_sub(end.parse().ok()?), last)
    } else {
        let start = first.parse().ok()?;
        let end = if end.is_empty() {
            last
        } else {
            last.min(end.parse().ok()?)
        };
        (start, end)
    };
    (start <= end).then_some((start, end))
}

fn content_type(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|ext| ext.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase()
        .as_str()
    {
        "html" | "htm" => "text/html; charset=utf-8",
        "js" | "mjs" | "cjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" | "map" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "avif" => "image/avif",
        "ico" => "image/x-icon",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        "mp3" => "audio/mpeg",
        "ogg" => "audio/ogg",
        "wav" => "audio/wav",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        "wasm" => "application/wasm",
        "txt" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}
