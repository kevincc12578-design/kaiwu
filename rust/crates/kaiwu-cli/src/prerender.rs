use std::{
    net::Ipv4Addr,
    sync::{Arc, Mutex},
    time::Duration,
};

use anyhow::{Context, Result, ensure};
use axum::{
    Router,
    body::Bytes,
    extract::{DefaultBodyLimit, Request, State},
    middleware::{self, Next},
    response::{Html, IntoResponse, Response},
    routing::{get, post},
};
use http::{StatusCode, header::HOST};
use kaiwu_verifier::{BrowserProcess, discover_chromium_executable};
use tokio::{net::TcpListener, sync::oneshot, task::JoinHandle, time::timeout};

use crate::http_client;

const DEADLINE: Duration = Duration::from_secs(20);
const ROOT: &str = "<div id=\"root\"></div>";

struct Capture {
    html: String,
    result: Mutex<Option<oneshot::Sender<String>>>,
}

struct Listener(JoinHandle<()>);

impl Drop for Listener {
    fn drop(&mut self) {
        self.0.abort();
    }
}

pub async fn render(html: &str) -> Result<String> {
    let (before, after) = html
        .split_once(ROOT)
        .context("compiler output is missing its prerender mount")?;
    let markup = timeout(DEADLINE, capture(html))
        .await
        .context("Chromium prerender timed out")??;
    // Chromium's serialized DOM does not contain React's server hydration markers.
    // Keep the static snapshot available with scripting disabled and the interactive mount empty.
    Ok(format!(
        "{before}<noscript>{markup}</noscript>{ROOT}{after}"
    ))
}

async fn capture(html: &str) -> Result<String> {
    let executable = discover_chromium_executable(None)?;
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).await?;
    let host = listener.local_addr()?.to_string();
    let origin = format!("http://{host}");
    let key = uuid::Uuid::new_v4();
    let capture_path = format!("/capture/{key}");
    let script = format!(
        r#"<script>
      (() => {{
        const root = document.getElementById('root');
        const collect = () => {{
          if (!root.firstElementChild) return;
          observer.disconnect();
          setTimeout(() => fetch('{capture_path}', {{ method: 'POST', body: root.innerHTML }}), 0);
        }};
        const observer = new MutationObserver(collect);
        observer.observe(root, {{ childList: true }});
        collect();
      }})();
    </script>"#
    );
    let (sender, receiver) = oneshot::channel();
    let mut document_html = html.to_owned();
    let end = document_html
        .rfind("</body>")
        .context("compiler output is missing its closing body tag")?;
    document_html.insert_str(end, &script);
    let state = Arc::new(Capture {
        html: document_html,
        result: Mutex::new(Some(sender)),
    });
    let routes = Router::new()
        .route("/", get(document))
        .route(&capture_path, post(complete))
        .layer(DefaultBodyLimit::max(16 * 1024 * 1024))
        .layer(middleware::from_fn_with_state(host.clone(), local_origin))
        .with_state(state);
    let _listener = Listener(tokio::spawn(async move {
        let _ = axum::serve(listener, routes).await;
    }));
    let browser =
        BrowserProcess::launch(&executable, &origin, &host, Duration::from_secs(8)).await?;
    let debug_port = browser
        .endpoint()
        .port_u16()
        .context("Chromium omitted its DevTools port")?;
    let (code, body) = http_client::request(
        debug_port,
        "PUT",
        &format!("/json/new?{origin}/"),
        None,
        &[],
    )
    .await?;
    ensure!(
        code.is_success(),
        "Chromium could not open the prerender page: {code} {}",
        String::from_utf8_lossy(&body)
    );
    let markup = receiver
        .await
        .context("Chromium did not return the prerendered DOM")?;
    browser.shutdown()?;
    Ok(markup)
}

async fn local_origin(State(host): State<String>, request: Request, next: Next) -> Response {
    if request
        .headers()
        .get(HOST)
        .and_then(|value| value.to_str().ok())
        != Some(&host)
        || request
            .uri()
            .authority()
            .is_some_and(|authority| authority.as_str() != host)
    {
        return StatusCode::FORBIDDEN.into_response();
    }
    next.run(request).await
}

async fn document(State(state): State<Arc<Capture>>) -> Html<String> {
    Html(state.html.clone())
}

async fn complete(State(state): State<Arc<Capture>>, body: Bytes) -> StatusCode {
    let Ok(html) = std::str::from_utf8(&body) else {
        return StatusCode::BAD_REQUEST;
    };
    if html.is_empty() {
        return StatusCode::BAD_REQUEST;
    }
    if let Some(sender) = state.result.lock().expect("prerender result mutex").take() {
        let _ = sender.send(html.into());
    }
    StatusCode::NO_CONTENT
}
