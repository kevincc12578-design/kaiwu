//! Kaiwu v3.6 dual-origin (4360 control / 4361 preview) native Rust Axum HTTP workbench server.

pub mod backend;
mod control;
mod payload;
mod preview;
pub mod security;

pub use backend::{BoxFuture, RenderedPreview, ServerApiError, WorkbenchBackend};
pub use security::{
    MAX_BODY_BYTES, constant_time_eq, generate_session_token, inject_index_meta,
    is_allowed_control_host, is_allowed_origin, resolve_safe_static_path,
};

use std::{io, net::Ipv4Addr, path::PathBuf, sync::Arc};

use axum::Router;
use kaiwu_contracts::{DEFAULT_CONTROL_PORT, DEFAULT_PREVIEW_PORT};
use kaiwu_fonts::FontRegistry;
use tokio::{net::TcpListener, sync::watch, task::JoinHandle};

#[derive(Debug, Clone)]
pub struct WorkbenchServerConfig {
    pub control_port: u16,
    pub preview_port: u16,
    pub dist_dir: PathBuf,
    pub session_token: Option<String>,
}

impl Default for WorkbenchServerConfig {
    fn default() -> Self {
        Self {
            control_port: DEFAULT_CONTROL_PORT,
            preview_port: DEFAULT_PREVIEW_PORT,
            dist_dir: PathBuf::from("apps/workbench/dist"),
            session_token: None,
        }
    }
}

#[derive(Debug, thiserror::Error)]
pub enum ServerStartError {
    #[error("could not open the {server} listener on 127.0.0.1:{port}: {source}")]
    Listener {
        server: &'static str,
        port: u16,
        #[source]
        source: io::Error,
    },
    #[error("could not generate the workbench session token: {0}")]
    SessionToken(getrandom::Error),
}

pub struct WorkbenchServerHandle {
    pub control_port: u16,
    pub preview_port: u16,
    pub control_origin: String,
    pub preview_origin: String,
    pub session_token: String,
    shutdown: watch::Sender<bool>,
    servers: [JoinHandle<()>; 2],
}

impl WorkbenchServerHandle {
    /// Stops accepting connections on both ports and waits for active requests to finish.
    pub async fn shutdown(self) {
        let _ = self.shutdown.send(true);
        for server in self.servers {
            if let Err(error) = server.await {
                tracing::error!(%error, "workbench HTTP task failed");
            }
        }
    }
}

struct ServerState {
    control_port: u16,
    control_origin: String,
    preview_origin: String,
    dist_dir: PathBuf,
    session_token: String,
    backend: Arc<dyn WorkbenchBackend>,
    fonts: Arc<FontRegistry>,
}

pub async fn start_workbench_servers(
    config: WorkbenchServerConfig,
    backend: Arc<dyn WorkbenchBackend>,
    fonts: Arc<FontRegistry>,
) -> Result<WorkbenchServerHandle, ServerStartError> {
    let session_token = match config.session_token {
        Some(token) => token,
        None => security::try_generate_session_token().map_err(ServerStartError::SessionToken)?,
    };
    let (control_listener, control_port) = bind_loopback("control", config.control_port).await?;
    let (preview_listener, preview_port) = bind_loopback("preview", config.preview_port).await?;
    let control_origin = format!("http://127.0.0.1:{control_port}");
    let preview_origin = format!("http://127.0.0.1:{preview_port}");

    let state = Arc::new(ServerState {
        control_port,
        control_origin: control_origin.clone(),
        preview_origin: preview_origin.clone(),
        dist_dir: config.dist_dir,
        session_token: session_token.clone(),
        backend,
        fonts,
    });
    let (shutdown, signal) = watch::channel(false);
    let servers = [
        serve(
            "control",
            control_listener,
            control::router(state.clone()),
            signal.clone(),
        ),
        serve("preview", preview_listener, preview::router(state), signal),
    ];

    println!("[kaiwu-workbench] Control Server: {control_origin}");
    println!("[kaiwu-workbench] Preview Origin: {preview_origin}");

    Ok(WorkbenchServerHandle {
        control_port,
        preview_port,
        control_origin,
        preview_origin,
        session_token,
        shutdown,
        servers,
    })
}

async fn bind_loopback(
    server: &'static str,
    port: u16,
) -> Result<(TcpListener, u16), ServerStartError> {
    let bind_error = |source| ServerStartError::Listener {
        server,
        port,
        source,
    };
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, port))
        .await
        .map_err(bind_error)?;
    let port = listener.local_addr().map_err(bind_error)?.port();
    Ok((listener, port))
}

fn serve(
    server: &'static str,
    listener: TcpListener,
    router: Router,
    mut signal: watch::Receiver<bool>,
) -> JoinHandle<()> {
    tokio::spawn(async move {
        let shutdown = async move {
            let _ = signal.changed().await;
        };
        if let Err(error) = axum::serve(listener, router)
            .with_graceful_shutdown(shutdown)
            .await
        {
            tracing::error!(server, %error, "workbench HTTP listener failed");
        }
    })
}
