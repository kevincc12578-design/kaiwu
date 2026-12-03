use std::{
    fs::{self, File, OpenOptions},
    io::Write,
    net::Ipv4Addr,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::{
        Arc, Mutex,
        atomic::{AtomicUsize, Ordering},
    },
    time::{Duration, Instant},
};

use anyhow::{Context, Result, bail, ensure};
use axum::{
    Json, Router,
    body::Bytes,
    extract::{DefaultBodyLimit, State},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use http::{
    HeaderMap, StatusCode,
    header::{AUTHORIZATION, HOST},
};
use kaiwu_contracts::{ApiErrorBody, ApiResponse, ApiSuccess, KAIWU_VERSION, parse_canonical_json};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::{
    net::TcpListener,
    time::{sleep, timeout},
};

use crate::{config::EngineConfig, engine::KaiwuEngine, error::EngineError, http_client};

const DESCRIPTOR: &str = "daemon.json";
const HEALTH_TIMEOUT: Duration = Duration::from_millis(600);
const START_TIMEOUT: Duration = Duration::from_secs(12);
const CALL_TIMEOUT: Duration = Duration::from_secs(300);

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Identity {
    pid: u32,
    version: String,
    repo_root: PathBuf,
    templates_root: PathBuf,
    store_dir: PathBuf,
    trust_root_dir: PathBuf,
}

impl Identity {
    fn new(config: &EngineConfig, pid: u32) -> Self {
        Self {
            pid,
            version: KAIWU_VERSION.into(),
            repo_root: config.repo_root.clone(),
            templates_root: config.templates_root.clone(),
            store_dir: config.store_dir.clone(),
            trust_root_dir: config.trust_root_dir.clone(),
        }
    }
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Descriptor {
    #[serde(flatten)]
    identity: Identity,
    port: u16,
    token: String,
}

#[derive(Deserialize, Serialize)]
struct Health {
    ok: bool,
    #[serde(flatten)]
    identity: Identity,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Call {
    name: String,
    arguments: Value,
}

struct DaemonState {
    engine: KaiwuEngine,
    descriptor: Descriptor,
    pending: AtomicUsize,
    last_activity: Mutex<Instant>,
}

impl DaemonState {
    fn check_host(&self, headers: &HeaderMap) -> std::result::Result<(), EngineError> {
        let expected = format!("127.0.0.1:{}", self.descriptor.port);
        let mut hosts = headers.get_all(HOST).iter();
        if hosts
            .next()
            .is_some_and(|host| host.as_bytes() == expected.as_bytes())
            && hosts.next().is_none()
        {
            return Ok(());
        }
        Err(EngineError::new(
            StatusCode::FORBIDDEN,
            "FORBIDDEN_HOST",
            "The daemon requires its loopback Host header.",
        ))
    }

    fn authorize(&self, headers: &HeaderMap) -> std::result::Result<(), EngineError> {
        self.check_host(headers)?;
        let mut values = headers.get_all(AUTHORIZATION).iter();
        let token = values
            .next()
            .and_then(|value| value.as_bytes().strip_prefix(b"Bearer "));
        if values.next().is_some()
            || !token.is_some_and(|token| {
                kaiwu_server::constant_time_eq(token, self.descriptor.token.as_bytes())
            })
        {
            return Err(EngineError::new(
                StatusCode::UNAUTHORIZED,
                "INVALID_DAEMON_TOKEN",
                "Invalid daemon token.",
            ));
        }
        Ok(())
    }
}

struct Activity<'a>(&'a DaemonState);

impl<'a> Activity<'a> {
    fn start(state: &'a DaemonState) -> Self {
        state.pending.fetch_add(1, Ordering::AcqRel);
        Self(state)
    }
}

impl Drop for Activity<'_> {
    fn drop(&mut self) {
        *self.0.last_activity.lock().expect("daemon activity mutex") = Instant::now();
        self.0.pending.fetch_sub(1, Ordering::AcqRel);
    }
}

struct PublishedDescriptor {
    path: PathBuf,
    token: String,
    _lock: File,
}

impl Drop for PublishedDescriptor {
    fn drop(&mut self) {
        if read_descriptor(&self.path).is_ok_and(|descriptor| descriptor.token == self.token) {
            if let Err(error) = fs::remove_file(&self.path) {
                tracing::error!(%error, "could not remove daemon descriptor");
            }
        }
    }
}

fn read_descriptor(path: &Path) -> Result<Descriptor> {
    Ok(serde_json::from_slice(&fs::read(path)?)?)
}

fn lock_daemon(path: &Path) -> Result<File> {
    let lock = OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(path)?;
    // The Wave 3 toolchain supplies a process-scoped OS lock, released on exit or crash.
    #[allow(clippy::incompatible_msrv)]
    lock.try_lock()
        .context("another kaiwu daemon already holds the data directory lock")?;
    Ok(lock)
}

pub async fn serve(config: EngineConfig, port: u16, idle: Option<Duration>) -> Result<()> {
    fs::create_dir_all(&config.store_dir).context("create daemon data directory")?;
    let lock = lock_daemon(&config.store_dir.join(".daemon.lock"))?;
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, port))
        .await
        .context("bind daemon loopback listener")?;
    let port = listener.local_addr()?.port();
    let mut random = [0u8; 32];
    getrandom::fill(&mut random)
        .map_err(|error| anyhow::anyhow!("could not generate daemon token: {error}"))?;
    let descriptor = Descriptor {
        identity: Identity::new(&config, std::process::id()),
        port,
        token: hex::encode(random),
    };
    let path = config.store_dir.join(DESCRIPTOR);
    let mut temporary = tempfile::NamedTempFile::new_in(&config.store_dir)?;
    serde_json::to_writer(temporary.as_file_mut(), &descriptor)?;
    temporary.as_file_mut().flush()?;
    temporary
        .persist(&path)
        .context("publish daemon descriptor")?;
    let _published = PublishedDescriptor {
        path,
        token: descriptor.token.clone(),
        _lock: lock,
    };
    let state = Arc::new(DaemonState {
        engine: KaiwuEngine::new(config),
        descriptor,
        pending: AtomicUsize::new(0),
        last_activity: Mutex::new(Instant::now()),
    });
    let router = Router::new()
        .route("/health", get(health))
        .route("/mcp/call", post(call))
        .route("/rpc", post(call))
        .layer(DefaultBodyLimit::max(32 * 1024 * 1024))
        .with_state(state.clone());
    tracing::info!(port, "shared Kaiwu daemon listening on loopback");
    axum::serve(listener, router).with_graceful_shutdown(async move {
        tokio::select! { _ = crate::shutdown_signal() => {}, _ = idle_shutdown(&state, idle) => {} }
    }).await?;
    Ok(())
}

async fn idle_shutdown(state: &DaemonState, idle: Option<Duration>) {
    let Some(idle) = idle else {
        return std::future::pending().await;
    };
    loop {
        sleep(idle.min(Duration::from_millis(250))).await;
        let elapsed = state
            .last_activity
            .lock()
            .expect("daemon activity mutex")
            .elapsed();
        if state.pending.load(Ordering::Acquire) == 0 && elapsed >= idle {
            return;
        }
    }
}

async fn health(State(state): State<Arc<DaemonState>>, headers: HeaderMap) -> Response {
    let authorized = if headers.contains_key(AUTHORIZATION) {
        state.authorize(&headers)
    } else {
        state.check_host(&headers)
    };
    if let Err(error) = authorized {
        return failure(error);
    }
    let _activity = headers
        .contains_key(AUTHORIZATION)
        .then(|| Activity::start(&state));
    Json(Health {
        ok: true,
        identity: state.descriptor.identity.clone(),
    })
    .into_response()
}

async fn call(State(state): State<Arc<DaemonState>>, headers: HeaderMap, body: Bytes) -> Response {
    if let Err(error) = state.authorize(&headers) {
        return failure(error);
    }
    let _activity = Activity::start(&state);
    let request = std::str::from_utf8(&body)
        .ok()
        .and_then(|body| parse_canonical_json(body).ok())
        .and_then(|body| serde_json::from_value::<Call>(body).ok());
    let Some(call) = request else {
        return failure(EngineError::invalid("Expected a daemon MCP call object."));
    };
    match state.engine.call_tool(&call.name, call.arguments).await {
        Ok(data) => Json(ApiSuccess { ok: true, data }).into_response(),
        Err(error) => failure(error),
    }
}

fn failure(error: EngineError) -> Response {
    (error.status, Json(error.into_failure())).into_response()
}

pub struct DaemonClient(Descriptor);

impl DaemonClient {
    pub async fn connect(config: &EngineConfig) -> Result<Self> {
        let path = config.store_dir.join(DESCRIPTOR);
        let mut last_error = match Self::probe(&path, config).await {
            Ok(Some(client)) => return Ok(client),
            Ok(None) => None,
            Err(error) => Some(error),
        };
        let mut child = spawn_daemon(config).context("could not start the shared Kaiwu daemon")?;
        let started = Instant::now();
        loop {
            match Self::probe(&path, config).await {
                Ok(Some(client)) => {
                    // A competing client can publish its daemon while our child is still starting.
                    if client.0.identity.pid != child.id() && child.try_wait()?.is_none() {
                        let _ = child.kill();
                        let _ = child.wait();
                    }
                    return Ok(client);
                }
                Ok(None) => {}
                Err(error) => last_error = Some(error),
            }
            if started.elapsed() >= START_TIMEOUT {
                let exit = child.try_wait()?;
                let details = last_error.map_or_else(
                    || "no live matching descriptor".into(),
                    |error| format!("{error:#}"),
                );
                bail!(
                    "Shared Kaiwu daemon did not become ready ({details}, child status {exit:?}). Start `kaiwu daemon` to diagnose or pass `--standalone`."
                );
            }
            sleep(Duration::from_millis(60)).await;
        }
    }

    async fn probe(path: &Path, config: &EngineConfig) -> Result<Option<Self>> {
        if !path.is_file() {
            return Ok(None);
        }
        let descriptor = read_descriptor(path)?;
        ensure!(
            descriptor.port != 0
                && descriptor.token.len() == 64
                && descriptor
                    .token
                    .bytes()
                    .all(|byte| byte.is_ascii_hexdigit()),
            "invalid daemon descriptor"
        );
        let (status, body) = timeout(
            HEALTH_TIMEOUT,
            http_client::request(
                descriptor.port,
                "GET",
                "/health",
                Some(&descriptor.token),
                &[],
            ),
        )
        .await??;
        ensure!(status.is_success(), "daemon health returned {status}");
        let health: Health = serde_json::from_slice(&body)?;
        ensure!(
            health.ok
                && health.identity == descriptor.identity
                && health.identity == Identity::new(config, descriptor.identity.pid),
            "daemon identity mismatch for version, repository, templates, data directory, or trust root"
        );
        Ok(Some(Self(descriptor)))
    }

    pub async fn call(&self, name: String, mut arguments: Value) -> crate::error::Result<Value> {
        let paths: &[&str] = match name.as_str() {
            "kaiwu_verify_run" => &["artifactDir", "sourceDir", "shotsDir"],
            "kaiwu_witness_verify" => &["bundlePath"],
            _ => &[],
        };
        for key in paths {
            if let Some(text) = arguments[*key].as_str().filter(|text| !text.is_empty()) {
                // Resolve caller-relative tool paths before forwarding them to the shared process.
                arguments[*key] = serde_json::to_value(std::path::absolute(text)?)?;
            }
        }
        let body = serde_json::to_vec(&Call { name, arguments })?;
        let failed = |message: String| {
            EngineError::new(StatusCode::BAD_GATEWAY, "DAEMON_UNAVAILABLE", message)
        };
        let (status, response) = timeout(
            CALL_TIMEOUT,
            http_client::request(self.0.port, "POST", "/mcp/call", Some(&self.0.token), &body),
        )
        .await
        .map_err(|error| failed(error.to_string()))?
        .map_err(|error| failed(format!("{error:#}")))?;
        let response = std::str::from_utf8(&response)
            .ok()
            .and_then(|body| parse_canonical_json(body).ok())
            .and_then(|body| serde_json::from_value::<ApiResponse<Value>>(body).ok());
        match response {
            Some(ApiResponse::Success(success)) if status.is_success() && success.ok => {
                Ok(success.data)
            }
            Some(ApiResponse::Failure(failure)) => Err(EngineError {
                status,
                body: failure.error,
            }),
            _ => Err(EngineError {
                status,
                body: ApiErrorBody {
                    code: "DAEMON_RESPONSE_INVALID".into(),
                    message: format!("Expected a Kaiwu daemon response, received {status}."),
                    details: None,
                },
            }),
        }
    }
}

fn spawn_daemon(config: &EngineConfig) -> Result<std::process::Child> {
    let mut command = Command::new(std::env::current_exe()?);
    command
        .arg("daemon")
        .arg("--repo-root")
        .arg(&config.repo_root)
        .arg("--data-dir")
        .arg(&config.store_dir)
        .env("KAIWU_TEMPLATES_ROOT", &config.templates_root)
        .env("KAIWU_TRUST_ROOT_DIR", &config.trust_root_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000);
    }
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        command.process_group(0);
    }
    Ok(command.spawn()?)
}
