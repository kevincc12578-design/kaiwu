use std::{
    collections::{BTreeSet, HashMap},
    time::Duration,
};

use base64::{Engine, engine::general_purpose::STANDARD};
use futures_util::{SinkExt, StreamExt};
use http::Uri;
use kaiwu_contracts::{Viewport, parse_canonical_json};
use serde::de::DeserializeOwned;
use serde_json::{Value, json};
use tokio::{
    net::TcpStream,
    time::{Instant, timeout, timeout_at},
};
use tokio_websockets::{ClientBuilder, MaybeTlsStream, Message, WebSocketStream};

use crate::{BROWSER_PROBE_JS, VerifierError};

const STARTUP_LIMIT: Duration = Duration::from_secs(8);

#[derive(Clone, Copy)]
pub(crate) struct Breakpoint {
    pub(crate) name: Viewport,
    pub(crate) width: u32,
    pub(crate) height: u32,
}

pub(crate) const VIEWPORTS: [Breakpoint; 3] = [
    Breakpoint {
        name: Viewport::Desktop,
        width: 1440,
        height: 900,
    },
    Breakpoint {
        name: Viewport::Tablet,
        width: 768,
        height: 1024,
    },
    Breakpoint {
        name: Viewport::Mobile,
        width: 390,
        height: 844,
    },
];

#[derive(Default)]
struct DocumentLoad {
    complete: bool,
    response: Option<(String, u64)>,
}

pub(crate) struct Cdp {
    socket: WebSocketStream<MaybeTlsStream<TcpStream>>,
    page_session: String,
    origin: String,
    host: String,
    timeout: Duration,
    next_id: u64,
    sessions: HashMap<String, (String, String)>,
    internal: HashMap<u64, (&'static str, String)>,
    documents: HashMap<String, DocumentLoad>,
    pub(crate) console_errors: Vec<String>,
    pub(crate) external_requests_blocked: BTreeSet<String>,
}

impl Cdp {
    pub(crate) async fn connect(
        endpoint: Uri,
        origin: &str,
        host: &str,
        deadline: Duration,
    ) -> Result<Self, VerifierError> {
        let (socket, _) = timeout(
            STARTUP_LIMIT.min(deadline),
            ClientBuilder::from_uri(endpoint).connect(),
        )
        .await
        .map_err(|_| VerifierError::Timeout("CDP WebSocket handshake".into()))??;
        let mut connection = Self {
            socket,
            timeout: deadline,
            next_id: 0,
            origin: origin.into(),
            host: host.into(),
            page_session: String::new(),
            sessions: HashMap::new(),
            internal: HashMap::new(),
            documents: HashMap::new(),
            console_errors: Vec::new(),
            external_requests_blocked: BTreeSet::new(),
        };
        connection
            .call_on(
                None,
                "Browser.setDownloadBehavior",
                json!({"behavior":"deny"}),
            )
            .await?;
        // Pause each new page before any artifact code runs, including popups.
        connection
            .call_on(
                None,
                "Target.setAutoAttach",
                auto_attach(json!([{"type":"page"}])),
            )
            .await?;
        let result = connection
            .call_on(None, "Target.createTarget", json!({"url":"about:blank"}))
            .await?;
        let target = required_text(&result, "targetId")?;
        let session = timeout(STARTUP_LIMIT.min(deadline), async {
            loop {
                if let Some((session, _)) = connection.sessions.get(target) {
                    break Ok::<_, VerifierError>(session.clone());
                }
                connection.receive().await?;
            }
        })
        .await
        .map_err(|_| VerifierError::Timeout("CDP page attachment".into()))??;
        connection.page_session = session;
        connection.call("Page.enable", json!({})).await?;
        connection
            .call("Page.setLifecycleEventsEnabled", json!({"enabled":true}))
            .await?;
        connection.resize(VIEWPORTS[0]).await?;
        Ok(connection)
    }

    pub(crate) async fn chromium_version(&mut self) -> Result<String, VerifierError> {
        let version = self.call_on(None, "Browser.getVersion", json!({})).await?;
        let product = required_text(&version, "product")?;
        Ok(product
            .split_once('/')
            .map_or(product, |(_, version)| version)
            .into())
    }

    pub(crate) async fn call(
        &mut self,
        method: &str,
        params: Value,
    ) -> Result<Value, VerifierError> {
        let session = self.page_session.clone();
        self.call_on(Some(&session), method, params).await
    }

    async fn call_on(
        &mut self,
        session: Option<&str>,
        method: &str,
        params: Value,
    ) -> Result<Value, VerifierError> {
        timeout(self.timeout, async {
            let id = self.send(session, method, params).await?;
            loop {
                if let Some(response) = self.receive().await?
                    && response["id"].as_u64() == Some(id)
                {
                    if let Some(error) = response.get("error") {
                        return Err(VerifierError::Cdp(format!("{method}: {error}")));
                    }
                    return Ok(response["result"].clone());
                }
            }
        })
        .await
        .map_err(|_| VerifierError::Timeout(method.into()))?
    }

    async fn send(
        &mut self,
        session: Option<&str>,
        method: &str,
        params: Value,
    ) -> Result<u64, VerifierError> {
        self.next_id += 1;
        let mut message = json!({"id":self.next_id, "method":method, "params":params});
        if let Some(session) = session {
            message["sessionId"] = json!(session);
        }
        self.socket.send(Message::text(message.to_string())).await?;
        Ok(self.next_id)
    }

    async fn send_internal(
        &mut self,
        session: &str,
        method: &'static str,
        params: Value,
    ) -> Result<(), VerifierError> {
        let id = self.send(Some(session), method, params).await?;
        self.internal.insert(id, (method, session.into()));
        Ok(())
    }

    async fn receive(&mut self) -> Result<Option<Value>, VerifierError> {
        let message =
            self.socket.next().await.ok_or_else(|| {
                VerifierError::Cdp("Chromium closed its DevTools WebSocket".into())
            })??;
        if message.is_close() {
            return Err(VerifierError::Cdp(
                "Chromium closed its DevTools WebSocket".into(),
            ));
        }
        let Some(text) = message.as_text() else {
            return Ok(None);
        };
        let packet = parse_canonical_json(text)?;
        if let Some(id) = packet["id"].as_u64() {
            if let Some((method, session)) = self.internal.remove(&id) {
                if let Some(error) = packet.get("error") {
                    // A request or transient renderer can go away between event and acknowledgement.
                    let message = error["message"].as_str().unwrap_or_default();
                    if let Some((_, kind)) = self
                        .sessions
                        .values()
                        .find(|(active, _)| active == &session)
                        && !matches!(method, "Fetch.continueRequest" | "Fetch.failRequest")
                        && !message.contains("Session with given id not found")
                    {
                        return Err(VerifierError::Cdp(format!(
                            "{method} on {kind} target: {error}"
                        )));
                    }
                    tracing::debug!(%method, %error, "CDP event response was rejected");
                }
                return Ok(None);
            }
            return Ok(Some(packet));
        }
        self.on_event(&packet).await?;
        Ok(None)
    }

    async fn on_event(&mut self, packet: &Value) -> Result<(), VerifierError> {
        let params = &packet["params"];
        let session = packet["sessionId"].as_str().unwrap_or_default();
        match packet["method"].as_str().unwrap_or_default() {
            "Target.attachedToTarget" => {
                let new_session = required_text(params, "sessionId")?;
                let target = &params["targetInfo"];
                let kind = required_text(target, "type")?;
                self.sessions.insert(
                    required_text(target, "targetId")?.into(),
                    (new_session.into(), kind.into()),
                );
                self.initialize_target(new_session, kind).await?;
            }
            "Target.detachedFromTarget" => {
                let detached = required_text(params, "sessionId")?;
                self.sessions.retain(|_, (active, _)| active != detached);
            }
            "Fetch.requestPaused" => {
                let url = required_text(&params["request"], "url")?;
                let request_id = required_text(params, "requestId")?;
                if self.allowed_request(url) {
                    self.send_internal(
                        session,
                        "Fetch.continueRequest",
                        json!({"requestId":request_id}),
                    )
                    .await?;
                } else {
                    self.external_requests_blocked.insert(url.into());
                    self.send_internal(
                        session,
                        "Fetch.failRequest",
                        json!({"requestId":request_id,"errorReason":"BlockedByClient"}),
                    )
                    .await?;
                }
            }
            "Network.requestWillBeSent" => self.record_blocked(&params["request"]["url"], false),
            "Network.webSocketCreated" => self.record_blocked(&params["url"], true),
            "Network.responseReceived"
                if session == self.page_session && params["type"] == "Document" =>
            {
                let response = &params["response"];
                if let (Some(loader), Some(url), Some(status)) = (
                    params["loaderId"].as_str(),
                    response["url"].as_str(),
                    response["status"].as_u64(),
                ) {
                    self.documents.entry(loader.into()).or_default().response =
                        Some((url.into(), status));
                }
            }
            "Page.lifecycleEvent" if session == self.page_session && params["name"] == "load" => {
                if let Some(loader) = params["loaderId"].as_str() {
                    self.documents.entry(loader.into()).or_default().complete = true;
                }
            }
            "Runtime.consoleAPICalled" if params["type"] == "error" => {
                let mut error = Vec::new();
                if let Some(args) = params["args"].as_array() {
                    for arg in args {
                        error.push(
                            if let Some(text) =
                                arg["value"].as_str().or(arg["description"].as_str())
                            {
                                text.into()
                            } else {
                                arg["value"].to_string()
                            },
                        );
                    }
                }
                self.console_errors.push(error.join(" "));
            }
            "Runtime.exceptionThrown" => self
                .console_errors
                .push(exception_detail(&params["exceptionDetails"])),
            _ => {}
        }
        Ok(())
    }

    async fn initialize_target(&mut self, session: &str, kind: &str) -> Result<(), VerifierError> {
        self.send_internal(session, "Runtime.enable", json!({}))
            .await?;
        self.send_internal(session, "Network.enable", json!({}))
            .await?;
        if matches!(kind, "page" | "iframe") {
            // Worker sessions expose Network events. Their transport is still bound to the blackhole proxy.
            self.send_internal(
                session,
                "Fetch.enable",
                json!({"patterns":[{"urlPattern":"*","requestStage":"Request"}]}),
            )
            .await?;
            self.send_internal(
                session,
                "Network.setCacheDisabled",
                json!({"cacheDisabled":true}),
            )
            .await?;
            self.send_internal(
                session,
                "Network.setBypassServiceWorker",
                json!({"bypass":true}),
            )
            .await?;
            self.send_internal(
                session,
                "Page.addScriptToEvaluateOnNewDocument",
                json!({"source": BROWSER_PROBE_JS}),
            )
            .await?;
        }
        self.send_internal(session, "Target.setAutoAttach", auto_attach(json!([
            {"type":"iframe"}, {"type":"worker"}, {"type":"shared_worker"}, {"type":"service_worker"},
        ]))).await?;
        self.send_internal(session, "Runtime.runIfWaitingForDebugger", json!({}))
            .await
    }

    fn record_blocked(&mut self, url: &Value, websocket: bool) {
        if let Some(url) = url.as_str()
            && (websocket || !self.allowed_request(url))
        {
            // Static serving rejects all Upgrade requests, including same-origin WebSockets.
            self.external_requests_blocked.insert(url.into());
        }
    }

    fn artifact_url(&self, url: &str) -> bool {
        url.parse::<Uri>().is_ok_and(|uri| {
            uri.scheme_str() == Some("http")
                && uri
                    .authority()
                    .is_some_and(|authority| authority == self.host.as_str())
        })
    }

    fn allowed_request(&self, url: &str) -> bool {
        self.artifact_url(url)
            || ["data:", "blob:", "about:"]
                .iter()
                .any(|scheme| url.starts_with(scheme))
    }

    pub(crate) async fn eval_js(
        &mut self,
        expression: &str,
        await_promise: bool,
    ) -> Result<Value, VerifierError> {
        let result = self
            .call(
                "Runtime.evaluate",
                json!({
                    "expression": expression, "awaitPromise": await_promise, "returnByValue": true
                }),
            )
            .await?;
        if let Some(exception) = result.get("exceptionDetails") {
            return Err(VerifierError::Probe(exception_detail(exception)));
        }
        Ok(result["result"]["value"].clone())
    }

    pub(crate) async fn js<T: DeserializeOwned>(
        &mut self,
        function: &str,
        args: Value,
    ) -> Result<T, VerifierError> {
        let value = self
            .eval_js(&format!("({function})(...{args})"), true)
            .await?;
        Ok(serde_json::from_value(value)?)
    }

    pub(crate) async fn probe<T: DeserializeOwned>(
        &mut self,
        method: &str,
        args: Value,
    ) -> Result<T, VerifierError> {
        let value = self
            .eval_js(&format!("window.__KAIWU_PROBE__.{method}(...{args})"), true)
            .await?;
        Ok(serde_json::from_value(value)?)
    }

    pub(crate) async fn resize(&mut self, viewport: Breakpoint) -> Result<(), VerifierError> {
        self.call("Emulation.setDeviceMetricsOverride", json!({
            "width":viewport.width, "height":viewport.height, "deviceScaleFactor":1, "mobile":false
        })).await?;
        Ok(())
    }

    pub(crate) async fn reload(&mut self) -> Result<(), VerifierError> {
        self.documents.clear();
        let url = format!("{}/", self.origin);
        let stop = Instant::now() + STARTUP_LIMIT.min(self.timeout);
        timeout_at(stop, async {
            let response = self.call("Page.navigate", json!({"url":url})).await?;
            if let Some(error) = response["errorText"].as_str() {
                return Err(VerifierError::Artifact(format!(
                    "Could not navigate to artifact index.html: {error}"
                )));
            }
            let loader = required_text(&response, "loaderId")?;
            loop {
                if let Some(document) = self.documents.get(loader) {
                    if let Some((url, status)) = &document.response {
                        if !self.artifact_url(url) || !(200..300).contains(status) {
                            return Err(VerifierError::Artifact(format!(
                                "Artifact index.html returned HTTP {status} at {url}"
                            )));
                        }
                        if document.complete {
                            break;
                        }
                    }
                }
                self.receive().await?;
            }
            Ok(())
        })
        .await
        .map_err(|_| VerifierError::Timeout("artifact document load".into()))??;
        self.eval_js("document.fonts.ready.then(() => undefined)", true)
            .await?;
        self.settle(850).await
    }

    pub(crate) async fn frames(&mut self, count: u8) -> Result<(), VerifierError> {
        self.js("async count => { for (let i = 0; i < count; i++) await new Promise(requestAnimationFrame); }", json!([count])).await
    }

    pub(crate) async fn settle(&mut self, animation_budget_ms: u32) -> Result<(), VerifierError> {
        self.frames(4).await?;
        self.js::<()>(r#"async budget => {
            const running = document.getAnimations().filter(animation =>
                animation.playState === 'running' && Number.isFinite(animation.effect?.getComputedTiming().activeDuration));
            if (running.length) await Promise.race([
                Promise.all(running.map(animation => animation.finished.catch(() => undefined))),
                new Promise(resolve => setTimeout(resolve, budget)),
            ]);
        }"#, json!([animation_budget_ms])).await?;
        self.frames(2).await
    }

    pub(crate) async fn reduced_motion(&mut self, enabled: bool) -> Result<(), VerifierError> {
        self.call("Emulation.setEmulatedMedia", json!({"features":[
            {"name":"prefers-reduced-motion","value":if enabled {"reduce"} else {"no-preference"}}
        ]})).await?;
        Ok(())
    }

    pub(crate) async fn screenshot(
        &mut self,
        clip: Option<Value>,
    ) -> Result<Vec<u8>, VerifierError> {
        let mut params =
            json!({"format":"png", "fromSurface":true, "captureBeyondViewport":clip.is_some()});
        if let Some(clip) = clip {
            params["clip"] = clip;
        }
        let screenshot = self.call("Page.captureScreenshot", params).await?;
        let png = STANDARD
            .decode(required_text(&screenshot, "data")?)
            .map_err(|error| VerifierError::Cdp(format!("Invalid screenshot encoding: {error}")))?;
        if !png.starts_with(b"\x89PNG\r\n\x1a\n") {
            return Err(VerifierError::Cdp(
                "Screenshot response is not a PNG".into(),
            ));
        }
        Ok(png)
    }
}

fn required_text<'a>(response: &'a Value, key: &str) -> Result<&'a str, VerifierError> {
    response[key]
        .as_str()
        .filter(|value| !value.is_empty())
        .ok_or_else(|| VerifierError::Cdp(format!("Missing CDP field {key}")))
}

fn exception_detail(details: &Value) -> String {
    details["exception"]["description"]
        .as_str()
        .or(details["exception"]["value"].as_str())
        .or(details["text"].as_str())
        .unwrap_or("JavaScript exception")
        .into()
}

fn auto_attach(mut filter: Value) -> Value {
    filter.as_array_mut().unwrap().push(json!({"exclude":true}));
    json!({"autoAttach":true, "waitForDebuggerOnStart":true, "flatten":true, "filter":filter})
}
