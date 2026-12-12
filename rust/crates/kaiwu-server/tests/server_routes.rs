use std::{
    collections::BTreeMap,
    fmt::Write as _,
    fs,
    future::ready,
    net::Ipv4Addr,
    path::{Path, PathBuf},
    sync::{Arc, Mutex, OnceLock},
    time::Duration,
};

use http::StatusCode;
use kaiwu_contracts::ChangeInputEU;
use kaiwu_fonts::{FontRegistry, KaiwuFontId};
use kaiwu_server::{
    BoxFuture, RenderedPreview, ServerApiError, ServerStartError, WorkbenchBackend,
    WorkbenchServerConfig, WorkbenchServerHandle, start_workbench_servers,
};
use serde_json::{Value, json};
use tempfile::TempDir;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
    sync::Notify,
    time::{sleep, timeout},
};

const PROJECT: &str = "workbench-demo";
const PROJECT_API: &str = "/api/v1/projects/workbench-demo";
const VERIFY: &str = "/api/v1/projects/workbench-demo/verify";
const SESSION_HEADER: &str = "X-Kaiwu-Session";

#[derive(Debug, PartialEq)]
enum Call {
    List,
    Registry(Option<String>, Option<String>, Option<String>),
    Export(Value),
    Detail(String, String),
    Patch(String, Value, String),
    Verify(String, Value),
    Assumptions(String, Value),
    Review(String, Value),
    Preview(String, Option<String>, Option<String>, String),
}

#[derive(Default)]
struct TestBackend {
    calls: Mutex<Vec<Call>>,
    preview_pause: Option<Arc<PreviewPause>>,
}

#[derive(Default)]
struct PreviewPause {
    entered: Notify,
    finish: Notify,
}

impl TestBackend {
    fn record(&self, call: Call) {
        self.calls.lock().unwrap().push(call);
    }

    fn calls(&self) -> Vec<Call> {
        std::mem::take(&mut *self.calls.lock().unwrap())
    }
}

impl WorkbenchBackend for TestBackend {
    fn health<'a>(
        &'a self,
        control_port: u16,
        preview_origin: &'a str,
    ) -> BoxFuture<'a, Result<Value, ServerApiError>> {
        Box::pin(ready(Ok(json!({
            "version": kaiwu_contracts::KAIWU_VERSION, "controlPort": control_port, "previewOrigin": preview_origin,
            "activeDomains": ["uiux", "web", "3d", "kit", "visual", "motion"], "registeredRules": 24,
            "registryCount": 68, "policyIds": ["standard_v36", "flagship_strict_v36"],
            "trustRootKeyId": "test-key",
        }))))
    }

    fn list_projects(&self) -> BoxFuture<'_, Result<Value, ServerApiError>> {
        self.record(Call::List);
        Box::pin(ready(Ok(json!([{
            "projectId": PROJECT, "title": "Workbench", "revision": "rev-1",
            "primaryBranch": "APP_WORKBENCH", "activeDomains": ["uiux", "web"],
            "admission": "BLOCKED", "openAssumptions": 0, "updatedAt": "2026-12-03T00:00:00Z",
        }]))))
    }

    fn get_project<'a>(
        &'a self,
        project_id: &'a str,
        preview_origin: &'a str,
    ) -> BoxFuture<'a, Result<Value, ServerApiError>> {
        self.record(Call::Detail(project_id.into(), preview_origin.into()));
        if project_id != PROJECT {
            return Box::pin(ready(Err(ServerApiError {
                status: StatusCode::NOT_FOUND,
                code: "PROJECT_NOT_FOUND".into(),
                message: "Project was not found.".into(),
                details: None,
            })));
        }
        Box::pin(ready(Ok(json!({
            "contract": { "projectId": PROJECT, "revision": "rev-1" }, "latestWitness": null,
            "previewUrl": format!("{preview_origin}/preview/{project_id}"),
            "witnessVerifiedOffline": false, "format": "v36-dual", "policyId": "standard_v36",
        }))))
    }

    fn patch_project<'a>(
        &'a self,
        project_id: &'a str,
        body: Value,
        preview_origin: &'a str,
    ) -> BoxFuture<'a, Result<Value, ServerApiError>> {
        self.record(Call::Patch(project_id.into(), body, preview_origin.into()));
        Box::pin(ready(Ok(json!({
            "contract": { "projectId": PROJECT, "revision": "rev-2" },
            "deltaLedger": { "baseRevision": "rev-1", "nextRevision": "rev-2" },
            "previewUrl": format!("{preview_origin}/preview/{project_id}?rev=rev-2"),
            "artifactHash": "sha256:patched",
        }))))
    }

    fn verify_project<'a>(
        &'a self,
        project_id: &'a str,
        body: Value,
    ) -> BoxFuture<'a, Result<Value, ServerApiError>> {
        self.record(Call::Verify(project_id.into(), body));
        Box::pin(ready(Ok(json!({
            "witness": { "snapshotRevision": "rev-1" }, "witnessVerifiedOffline": false,
            "observationSummary": { "executedProbes": ["GN-01"], "durationMs": 18, "consoleErrorCount": 0 },
        }))))
    }

    fn manage_assumptions<'a>(
        &'a self,
        project_id: &'a str,
        body: Value,
    ) -> BoxFuture<'a, Result<Value, ServerApiError>> {
        self.record(Call::Assumptions(project_id.into(), body));
        Box::pin(ready(Ok(json!({
            "revision": "rev-2", "assumptions": [], "admission": "BLOCKED", "witness": null,
            "engineering": "UNKNOWN", "visual": "PENDING", "witnessVerifiedOffline": false,
            "permissions": { "preview": false, "stagingShare": false, "productionExport": false },
        }))))
    }

    fn signoff_visual_review<'a>(
        &'a self,
        project_id: &'a str,
        body: Value,
    ) -> BoxFuture<'a, Result<Value, ServerApiError>> {
        let has_witness = body["expectedRevision"] == "rev-2";
        let status = body["status"].clone();
        self.record(Call::Review(project_id.into(), body));
        if !has_witness {
            return Box::pin(ready(Err(ServerApiError {
                status: StatusCode::UNPROCESSABLE_ENTITY,
                code: "VISUAL_REVIEW_REQUIRES_WITNESS".into(),
                message: "Visual review requires an existing witness.".into(),
                details: Some(json!({"projectId": project_id})),
            })));
        }
        Box::pin(ready(Ok(json!({
            "contract": { "projectId": PROJECT, "revision": "rev-2" },
            "witness": { "snapshotRevision": "rev-2", "visual": status },
            "revision": "rev-2", "engineering": "PASS", "visual": status,
            "permissions": { "preview": true, "stagingShare": true, "productionExport": false },
            "witnessVerifiedOffline": true,
        }))))
    }

    fn search_registry(
        &self,
        category: Option<String>,
        tier: Option<String>,
        q: Option<String>,
    ) -> BoxFuture<'_, Result<Value, ServerApiError>> {
        self.record(Call::Registry(category, tier, q));
        Box::pin(ready(Ok(json!({"components": [], "recipes": []}))))
    }

    fn export_registry(&self, body: Value) -> BoxFuture<'_, Result<Value, ServerApiError>> {
        let target = body["target"].clone();
        self.record(Call::Export(body));
        Box::pin(ready(Ok(json!({
            "target": target, "artifactHash": "sha256:exported",
            "files": [{ "path": "index.html", "content": "<!doctype html>" }],
        }))))
    }

    fn render_preview<'a>(
        &'a self,
        id: &'a str,
        mode: Option<String>,
        rev: Option<String>,
        control_origin: &'a str,
    ) -> BoxFuture<'a, Result<RenderedPreview, ServerApiError>> {
        self.record(Call::Preview(
            id.into(),
            mode,
            rev.clone(),
            control_origin.into(),
        ));
        if id == "missing-preview" {
            return Box::pin(ready(Err(ServerApiError {
                status: StatusCode::NOT_FOUND,
                code: "PREVIEW_NOT_FOUND".into(),
                message: "Preview artifact not found".into(),
                details: None,
            })));
        }
        if id == "failed-preview" {
            return Box::pin(ready(Err(ServerApiError {
                status: StatusCode::INTERNAL_SERVER_ERROR,
                code: "PREVIEW_BUILD_FAILED".into(),
                message: "Internal build information.".into(),
                details: None,
            })));
        }
        Box::pin(async move {
            if let Some(pause) = &self.preview_pause {
                pause.entered.notify_one();
                pause.finish.notified().await;
            }
            Ok(RenderedPreview {
                html: format!("<!doctype html><main>{id}</main>"),
                artifact_hash: "sha256:preview-artifact".into(),
                revision: rev.unwrap_or_else(|| "rev-1".into()),
            })
        })
    }
}

fn fonts() -> Arc<FontRegistry> {
    static REGISTRY: OnceLock<Arc<FontRegistry>> = OnceLock::new();
    REGISTRY
        .get_or_init(|| {
            Path::new(env!("CARGO_MANIFEST_DIR"))
                .ancestors()
                .skip(3)
                .filter(|root| root.join("pnpm-workspace.yaml").is_file())
                .find_map(|root| FontRegistry::from_repo_root(root).ok())
                .map(Arc::new)
                .expect("installed font packages in the worktree or its parent checkout")
        })
        .clone()
}

struct Fixture {
    root: TempDir,
    dist: PathBuf,
    handle: WorkbenchServerHandle,
    backend: Arc<TestBackend>,
}

impl Fixture {
    async fn start(session_token: Option<&str>) -> Self {
        Self::with_backend(session_token, Arc::new(TestBackend::default())).await
    }

    async fn with_backend(session_token: Option<&str>, backend: Arc<TestBackend>) -> Self {
        let root = tempfile::tempdir().unwrap();
        let dist = root.path().join("dist");
        fs::create_dir(&dist).unwrap();
        let handle = start_workbench_servers(
            WorkbenchServerConfig {
                control_port: 0,
                preview_port: 0,
                dist_dir: dist.clone(),
                session_token: session_token.map(str::to_owned),
            },
            backend.clone(),
            fonts(),
        )
        .await
        .unwrap();
        Self {
            root,
            dist,
            handle,
            backend,
        }
    }

    async fn get(&self, path: &str) -> Reply {
        request(self.handle.control_port, "GET", path, &[], "").await
    }

    async fn get_api(&self, path: &str) -> Reply {
        request(self.handle.control_port, "GET", path, &[self.session()], "").await
    }

    async fn post(&self, path: &str, body: &str) -> Reply {
        request(
            self.handle.control_port,
            "POST",
            path,
            &[
                self.session(),
                self.origin(),
                ("Content-Type", "application/json"),
            ],
            body,
        )
        .await
    }

    async fn preview(&self, method: &str, path: &str) -> Reply {
        request(self.handle.preview_port, method, path, &[], "").await
    }

    fn session(&self) -> (&str, &str) {
        (SESSION_HEADER, &self.handle.session_token)
    }

    fn origin(&self) -> (&str, &str) {
        ("Origin", &self.handle.control_origin)
    }
}

struct Reply {
    status: u16,
    headers: BTreeMap<String, String>,
    body: Vec<u8>,
}

impl Reply {
    fn text(&self) -> &str {
        std::str::from_utf8(&self.body).unwrap()
    }

    fn header(&self, name: &str) -> Option<&str> {
        self.headers.get(name).map(String::as_str)
    }

    fn security_headers(&self, cache_control: &str) {
        assert_eq!(self.header("x-content-type-options"), Some("nosniff"));
        assert_eq!(self.header("referrer-policy"), Some("no-referrer"));
        assert_eq!(self.header("cache-control"), Some(cache_control));
        assert_eq!(self.header("access-control-allow-credentials"), None);
    }

    fn csp(&self, control_origin: &str) {
        assert_eq!(
            self.header("content-security-policy").unwrap(),
            format!(
                "default-src 'self' 'unsafe-inline' blob: data:; connect-src 'none'; frame-ancestors {control_origin};"
            )
        );
    }

    fn json(&self, status: u16) -> Value {
        assert_eq!(self.status, status, "{}", self.text());
        self.security_headers("no-store");
        assert_eq!(
            self.header("content-type"),
            Some("application/json; charset=utf-8")
        );
        assert_eq!(self.header("access-control-allow-origin"), None);
        serde_json::from_slice(&self.body).unwrap()
    }

    fn success(&self) -> Value {
        let payload = self.json(200);
        assert_eq!(payload["ok"], true);
        assert!(payload.get("data").is_some());
        payload["data"].clone()
    }

    fn error(&self, status: u16, code: &str) -> Value {
        let payload = self.json(status);
        assert_eq!(payload["ok"], false);
        assert_eq!(payload["error"]["code"], code);
        assert!(!payload["error"]["message"].as_str().unwrap().is_empty());
        payload["error"].clone()
    }
}

async fn request(
    port: u16,
    method: &str,
    path: &str,
    headers: &[(&str, &str)],
    body: &str,
) -> Reply {
    let mut head = format!("{method} {path} HTTP/1.1\r\nConnection: close\r\n");
    if !headers
        .iter()
        .any(|(name, _)| name.eq_ignore_ascii_case("host"))
    {
        write!(head, "Host: 127.0.0.1:{port}\r\n").unwrap();
    }
    for (name, value) in headers {
        write!(head, "{name}: {value}\r\n").unwrap();
    }
    if !headers
        .iter()
        .any(|(name, _)| name.eq_ignore_ascii_case("transfer-encoding"))
    {
        write!(head, "Content-Length: {}\r\n", body.len()).unwrap();
    }
    head.push_str("\r\n");

    // Use the literal request target so the HTTP client cannot normalize traversal segments.
    let bytes = timeout(Duration::from_secs(10), async {
        let (mut reader, mut writer) = TcpStream::connect((Ipv4Addr::LOCALHOST, port))
            .await
            .unwrap()
            .into_split();
        writer.write_all(head.as_bytes()).await.unwrap();
        let mut bytes = Vec::new();
        let (send, read) = tokio::join!(
            writer.write_all(body.as_bytes()),
            reader.read_to_end(&mut bytes)
        );
        // A rejected upload can close the connection before the last request bytes are sent.
        if bytes.is_empty() {
            send.unwrap();
            read.unwrap();
        }
        bytes
    })
    .await
    .unwrap();

    let split = bytes
        .windows(4)
        .position(|part| part == b"\r\n\r\n")
        .unwrap();
    let mut lines = std::str::from_utf8(&bytes[..split]).unwrap().split("\r\n");
    let status = lines
        .next()
        .unwrap()
        .split_whitespace()
        .nth(1)
        .unwrap()
        .parse()
        .unwrap();
    let headers = lines
        .map(|line| {
            let (name, value) = line.split_once(':').unwrap();
            (name.to_ascii_lowercase(), value.trim().into())
        })
        .collect();
    Reply {
        status,
        headers,
        body: bytes[split + 4..].to_vec(),
    }
}

#[tokio::test]
async fn health_is_public_get_only_on_the_control_listener() {
    let f = Fixture::start(None).await;
    assert_ne!(f.handle.control_port, 0);
    assert_ne!(f.handle.preview_port, 0);
    assert_ne!(f.handle.control_port, f.handle.preview_port);
    assert_eq!(f.handle.session_token.len(), 64);
    assert!(
        f.handle
            .session_token
            .bytes()
            .all(|ch| ch.is_ascii_digit() || (b'a'..=b'f').contains(&ch))
    );
    let health = f.get("/api/v1/health").await.success();
    assert_eq!(health["version"], kaiwu_contracts::KAIWU_VERSION);
    assert_eq!(health["controlPort"], f.handle.control_port);
    assert_eq!(health["previewOrigin"], f.handle.preview_origin);
    request(f.handle.control_port, "POST", "/api/v1/health", &[], "")
        .await
        .error(405, "METHOD_NOT_ALLOWED");
    let head = request(f.handle.control_port, "HEAD", "/api/v1/health", &[], "").await;
    assert_eq!(head.status, 405);
    assert!(head.body.is_empty());
    head.security_headers("no-store");
    f.handle.shutdown().await;
}

#[tokio::test]
async fn rejects_non_loopback_control_hosts_before_routes() {
    let f = Fixture::start(None).await;
    let localhost = format!("LOCALHOST:{}", f.handle.control_port);
    request(
        f.handle.control_port,
        "GET",
        "/api/v1/health",
        &[("Host", &localhost)],
        "",
    )
    .await
    .success();
    for host in [
        "localhost".into(),
        format!("127.0.0.1:{}", f.handle.preview_port),
        format!("example.invalid:{}", f.handle.control_port),
    ] {
        for path in ["/api/v1/health", "/", "/fonts/kaiwu-fonts.css"] {
            request(f.handle.control_port, "GET", path, &[("Host", &host)], "")
                .await
                .error(403, "FORBIDDEN_HOST");
        }
    }
    f.handle.shutdown().await;
}

#[tokio::test]
async fn protects_every_non_health_api_with_session_then_origin() {
    let f = Fixture::start(Some("local-session")).await;
    for path in ["/api/v1/projects", "/api/v1/registry", "/api/v1/unknown"] {
        f.get(path).await.error(401, "UNAUTHORIZED_SESSION");
    }
    for headers in [
        vec![(SESSION_HEADER, "local-sessioX")],
        vec![(SESSION_HEADER, "")],
        vec![f.session(), f.session()],
        vec![(SESSION_HEADER, "wrong"), ("Origin", "null")],
    ] {
        request(f.handle.control_port, "GET", PROJECT_API, &headers, "")
            .await
            .error(401, "UNAUTHORIZED_SESSION");
    }
    for method in ["POST", "PUT", "PATCH", "DELETE"] {
        request(f.handle.control_port, method, VERIFY, &[f.session()], "{")
            .await
            .error(403, "FORBIDDEN_ORIGIN");
    }
    for origin in [
        f.handle.preview_origin.clone(),
        "null".into(),
        format!("{}/", f.handle.control_origin),
    ] {
        for (method, path) in [("GET", PROJECT_API), ("POST", VERIFY)] {
            request(
                f.handle.control_port,
                method,
                path,
                &[f.session(), ("Origin", &origin)],
                "",
            )
            .await
            .error(403, "FORBIDDEN_ORIGIN");
        }
    }
    request(
        f.handle.control_port,
        "GET",
        PROJECT_API,
        &[f.session(), f.origin(), f.origin()],
        "",
    )
    .await
    .error(403, "FORBIDDEN_ORIGIN");
    assert!(f.backend.calls().is_empty());
    let padded = format!(" \t{} \t", f.handle.control_origin);
    request(
        f.handle.control_port,
        "GET",
        PROJECT_API,
        &[f.session(), ("Origin", &padded)],
        "",
    )
    .await
    .success();
    f.get_api("/api/v1/unknown")
        .await
        .error(404, "API_NOT_FOUND");
    f.post("/api/v1/projects", "{")
        .await
        .error(404, "API_NOT_FOUND");
    f.handle.shutdown().await;
}

#[tokio::test]
async fn lists_projects_and_forwards_validated_detail_ids() {
    let f = Fixture::start(None).await;
    let projects = f.get_api("/api/v1/projects").await.success();
    assert_eq!(projects["projects"][0]["projectId"], PROJECT);
    let detail = f
        .get_api("/api/v1/projects/workbench%2Ddemo")
        .await
        .success();
    assert_eq!(
        detail["previewUrl"],
        format!("{}/preview/{PROJECT}", f.handle.preview_origin)
    );
    for id in [
        "x",
        "Workbench",
        "x%2Fy",
        "bad%FF",
        "long...............................................................",
    ] {
        f.get_api(&format!("/api/v1/projects/{id}"))
            .await
            .error(400, "INVALID_PROJECT_ID");
    }
    f.post("/api/v1/projects/INVALID/verify", "{")
        .await
        .error(400, "INVALID_PROJECT_ID");
    let missing = f
        .get_api("/api/v1/projects/missing-project")
        .await
        .error(404, "PROJECT_NOT_FOUND");
    assert!(missing.get("details").is_none());
    assert_eq!(
        f.backend.calls(),
        [
            Call::List,
            Call::Detail(PROJECT.into(), f.handle.preview_origin.clone()),
            Call::Detail("missing-project".into(), f.handle.preview_origin.clone()),
        ]
    );
    f.handle.shutdown().await;
}

#[tokio::test]
async fn registry_uses_first_decoded_filter_value() {
    let f = Fixture::start(None).await;
    assert_eq!(f.get_api("/api/v1/registry?category=tactile-3d&category=other&tier=&q=%E5%BC%80%E7%89%A9+%2B&extra=ignored")
        .await.success(), json!({"components": [], "recipes": []}));
    f.get_api("/api/v1/registry").await.success();
    assert_eq!(
        f.backend.calls(),
        [
            Call::Registry(Some("tactile-3d".into()), None, Some("开物 +".into())),
            Call::Registry(None, None, None)
        ]
    );
    f.handle.shutdown().await;
}

#[tokio::test]
async fn validates_and_passes_registry_export_and_assumptions() {
    let f = Fixture::start(None).await;
    let export = "/api/v1/registry/export";
    let body = json!({"target": "single-file-html", "componentId": "@kaiwu/chip",
        "paramOverrides": {"width": 24, "visible": true, "name": "Chip"}});
    f.post(export, &body.to_string()).await.success();
    for invalid in [
        r#"{"target":"unknown"}"#,
        r#"{"target":"react-source","projectId":""}"#,
        r#"{"target":"react-source","paramOverrides":{"width":null}}"#,
    ] {
        f.post(export, invalid)
            .await
            .error(400, "INVALID_EXPORT_INPUT");
    }
    let assumptions = format!("{PROJECT_API}/assumptions");
    let manage = json!({"action": "confirm", "assumptionId": "a-1", "expectedRevision": "rev-1"});
    let reply = f.post(&assumptions, &manage.to_string()).await.success();
    assert_eq!(reply["revision"], "rev-2");
    for invalid in [
        r#"{"action":"other","expectedRevision":"rev-1"}"#,
        r#"{"action":"reset","expectedRevision":""}"#,
        r#"{"action":"confirm","expectedRevision":"rev-1","assumptionId":null}"#,
    ] {
        f.post(&assumptions, invalid)
            .await
            .error(400, "INVALID_ASSUMPTION_BODY");
    }
    assert_eq!(
        f.backend.calls(),
        [
            Call::Export(body),
            Call::Assumptions(PROJECT.into(), manage)
        ]
    );
    f.handle.shutdown().await;
}

#[tokio::test]
async fn patch_replaces_caller_role_and_retains_legacy_defaults() {
    let f = Fixture::start(None).await;
    let patch = format!("{PROJECT_API}/patch");
    let body = json!({"projectId": PROJECT, "expectedBaseRevision": "rev-1", "writeSet": ["eu-shelf"],
    "impactRefs": [], "advisoryReferences": [], "atomPatches": [], "actorRole": "gate_admin",
    "nodePatches": [{"op": "update", "nodeId": "eu-shelf", "partial": {
        "componentRef": {"registryId": "@kaiwu/folder", "versionRange": "^3.6.0", "variant": "archive",
            "paramOverrides": {"flapTilt": -26}}
    }}]});
    let output = f.post(&patch, &body.to_string()).await.success();
    assert_eq!(
        output["previewUrl"],
        format!("{}/preview/{PROJECT}?rev=rev-2", f.handle.preview_origin)
    );
    let mut forwarded = body.clone();
    forwarded["actorRole"] = json!("patch_agent");
    forwarded["stylePatches"] = json!([]);
    forwarded["edgePatches"] = json!([]);
    assert_eq!(
        f.backend.calls(),
        [Call::Patch(
            PROJECT.into(),
            forwarded,
            f.handle.preview_origin.clone()
        )]
    );
    let mut invalid = body.clone();
    invalid["nodePatches"][0]["partial"]["name"] = Value::Null;
    f.post(&patch, &invalid.to_string())
        .await
        .error(400, "INVALID_PATCH_BODY");
    f.post(&patch, "{}").await.error(400, "INVALID_PATCH_BODY");
    assert!(f.backend.calls().is_empty());
    f.handle.shutdown().await;
}

#[tokio::test]
async fn nested_patch_payload_matches_the_engine_contract_and_legacy_schema() {
    let f = Fixture::start(None).await;
    let path = format!("{PROJECT_API}/patch");
    let body = json!({
        "projectId": PROJECT, "expectedBaseRevision": "rev-1", "writeSet": ["eu-new"],
        "impactRefs": [], "advisoryReferences": [], "atomPatches": [], "unknownField": "discarded",
        "nodePatches": [{"op": "add", "nodeId": "eu-new", "node": {
            "id": "eu-new", "name": "Node", "level": "L1", "parentId": "eu-parent", "childrenIds": [],
            "nodeKind": "workbench.stage", "role": "main", "templateSlot": null, "rendered": true,
            "mutable": "OPEN", "atomRefs": [], "assertions": [],
            "epistemic": {"origin": "observed", "validation": "verified", "lineage": {
                "sourceRefs": [], "parentRefs": [], "operatorRef": "patch", "ruleRevRefs": [], "baseSnapshotRev": "rev-1"
            }},
            "spatial": {"tier": "2D", "maxDrawCalls": 4.0, "a11yMirror": true},
            "contentBrief": {"intent": "Describe the stage", "unknownField": "discarded"}
        }}],
        "edgePatches": [{"op": "add", "edgeId": "edge-new", "edge": {
            "edgeId": "edge-new", "edgeType": "TRIGGERS_STATE", "sourceEuId": "eu-new",
            "targetEuId": "eu-parent", "label": "Open panel", "evidenceRef": null,
            "replayPlan": {"steps": [{"action": "click"}]}
        }}],
        "stylePatches": [{"targetEuId": "eu-new", "css": "[data-eu-id=eu-new] {color: red}"}]
    });
    f.post(&path, &body.to_string()).await.success();
    let calls = f.backend.calls();
    let [Call::Patch(_, forwarded, _)] = calls.as_slice() else {
        panic!("unexpected calls: {calls:?}");
    };
    let change: ChangeInputEU = serde_json::from_value(forwarded.clone()).unwrap();
    assert_eq!(change.edge_patches.unwrap().len(), 1);
    assert_eq!(change.style_patches.unwrap().len(), 1);
    assert!(forwarded.get("unknownField").is_none());
    let node = &forwarded["nodePatches"][0]["node"];
    assert_eq!(node["spatial"]["maxDrawCalls"], 4);
    assert_eq!(
        node["contentBrief"],
        json!({
            "intent": "Describe the stage", "density": "editorial", "visualPriority": "primary", "domainEntities": []
        })
    );

    let mut invalid = body.clone();
    invalid["nodePatches"][0]["node"]["spatial"]["maxDrawCalls"] = json!(0);
    f.post(&path, &invalid.to_string())
        .await
        .error(400, "INVALID_PATCH_BODY");
    let mut invalid = body;
    invalid["edgePatches"][0]["edge"]["replayPlan"]["steps"] = json!([]);
    f.post(&path, &invalid.to_string())
        .await
        .error(400, "INVALID_PATCH_BODY");
    assert!(f.backend.calls().is_empty());
    f.handle.shutdown().await;
}

#[tokio::test]
async fn verify_treats_empty_bodies_as_objects_and_rejects_extra_fields() {
    let f = Fixture::start(None).await;
    let options = json!({"forceRebuild": true, "policyId": "flagship_strict_v36"});
    let data = f.post(VERIFY, &options.to_string()).await.success();
    assert_eq!(data["witnessVerifiedOffline"], false);
    assert_eq!(
        data["observationSummary"]["executedProbes"],
        json!(["GN-01"])
    );
    f.post(VERIFY, "").await.success();
    f.post(VERIFY, " \r\n\t").await.success();
    for invalid in [
        r#"{"forceRebuild":"true"}"#,
        r#"{"forceRebuild":null}"#,
        r#"{"policyId":"unknown"}"#,
        r#"{"policyId":null}"#,
        r#"{"rebuild":true}"#,
        "[]",
        "null",
    ] {
        f.post(VERIFY, invalid)
            .await
            .error(400, "INVALID_VERIFY_BODY");
    }
    for invalid in ["{", "[1,]", "{}{}"] {
        f.post(VERIFY, invalid).await.error(400, "INVALID_JSON");
    }
    assert_eq!(
        f.backend.calls(),
        [
            Call::Verify(PROJECT.into(), options),
            Call::Verify(PROJECT.into(), json!({})),
            Call::Verify(PROJECT.into(), json!({}))
        ]
    );
    f.handle.shutdown().await;
}

#[tokio::test]
async fn enforces_two_mib_limit_for_sized_and_chunked_bodies() {
    let f = Fixture::start(None).await;
    let limit = 2 * 1024 * 1024;
    let at_limit = format!("{{}}{}", " ".repeat(limit - 2));
    f.post(VERIFY, &at_limit).await.success();
    let over = at_limit + " ";
    f.post(VERIFY, &over).await.error(413, "PAYLOAD_TOO_LARGE");
    let split = over.len() / 2;
    let chunked = format!(
        "{:x}\r\n{}\r\n{:x}\r\n{}\r\n0\r\n\r\n",
        split,
        &over[..split],
        over.len() - split,
        &over[split..]
    );
    request(
        f.handle.control_port,
        "POST",
        VERIFY,
        &[f.session(), f.origin(), ("Transfer-Encoding", "chunked")],
        &chunked,
    )
    .await
    .error(413, "PAYLOAD_TOO_LARGE");
    assert_eq!(f.backend.calls(), [Call::Verify(PROJECT.into(), json!({}))]);
    f.handle.shutdown().await;
}

#[tokio::test]
async fn visual_review_requires_strict_fields_and_reports_backend_witness_errors() {
    let f = Fixture::start(None).await;
    let path = format!("{PROJECT_API}/visual-review");
    let base = json!({"expectedRevision": "rev-1", "status": "SIGNED_OFF", "reviewer": "Reviewer"});
    for (key, value) in [
        ("artifactHash", json!("client-controlled")),
        ("status", json!("PENDING")),
        ("reviewer", json!("")),
        ("reviewer", json!("x".repeat(65))),
        ("reviewer", json!("🙂".repeat(33))),
        ("notes", json!("x".repeat(501))),
        ("notes", Value::Null),
        ("expectedRevision", json!("")),
    ] {
        let mut body = base.clone();
        body[key] = value;
        f.post(&path, &body.to_string())
            .await
            .error(400, "INVALID_VISUAL_REVIEW_BODY");
    }
    assert!(f.backend.calls().is_empty());
    let rejected = f
        .post(&path, &base.to_string())
        .await
        .error(422, "VISUAL_REVIEW_REQUIRES_WITNESS");
    assert_eq!(rejected["details"], json!({"projectId": PROJECT}));
    let review = json!({"expectedRevision": "rev-2", "status": "REJECTED",
        "reviewer": "🙂".repeat(31), "notes": "x".repeat(500)});
    assert_eq!(
        f.post(&path, &review.to_string()).await.success()["visual"],
        "REJECTED"
    );
    let mut defaulted = base;
    defaulted["notes"] = json!("");
    assert_eq!(
        f.backend.calls(),
        [
            Call::Review(PROJECT.into(), defaulted),
            Call::Review(PROJECT.into(), review)
        ]
    );
    f.handle.shutdown().await;
}

#[tokio::test]
async fn injects_bootstrap_meta_into_dist_and_the_fallback_shell() {
    let f = Fixture::start(Some("provided-token")).await;
    let token = r#"<meta name="kaiwu-session" content="provided-token" />"#;
    let origin = format!(
        r#"<meta name="kaiwu-preview-origin" content="{}" />"#,
        f.handle.preview_origin
    );
    let fallback = f.get("/").await;
    assert_eq!(fallback.status, 200);
    assert!(fallback.text().contains("三域隔离实时调参工作台"));
    assert!(fallback.text().contains(token));
    assert!(fallback.text().contains(&origin));

    fs::write(
        f.dist.join("index.html"),
        r#"<!doctype html><html><head>
<meta name="kaiwu-session" content="stale-token" />
<meta name="kaiwu-preview-origin" content="http://stale.invalid" />
</head><body>built workbench</body></html>"#,
    )
    .unwrap();
    for path in ["/", "/index.html"] {
        let resp = f.get(path).await;
        assert_eq!(resp.status, 200);
        resp.security_headers("no-store");
        assert_eq!(resp.header("access-control-allow-origin"), None);
        assert_eq!(
            resp.header("content-type"),
            Some("text/html; charset=utf-8")
        );
        assert!(resp.text().contains("built workbench"));
        assert_eq!(resp.text().matches("kaiwu-session").count(), 1);
        assert_eq!(resp.text().matches("kaiwu-preview-origin").count(), 1);
        assert!(resp.text().contains(token));
        assert!(resp.text().contains(&origin));
        assert!(!resp.text().contains("stale"));
        let head = request(f.handle.control_port, "HEAD", path, &[], "").await;
        assert_eq!(head.status, 200);
        assert!(head.body.is_empty());
        assert_eq!(head.header("content-type"), resp.header("content-type"));
    }
    f.handle.shutdown().await;
}

#[tokio::test]
async fn serves_static_mime_types_and_handles_head_and_favicon() {
    let f = Fixture::start(None).await;
    fs::create_dir(f.dist.join("assets")).unwrap();
    for (extension, mime) in [
        ("html", "text/html; charset=utf-8"),
        ("js", "application/javascript; charset=utf-8"),
        ("mjs", "application/javascript; charset=utf-8"),
        ("css", "text/css; charset=utf-8"),
        ("json", "application/json; charset=utf-8"),
        ("svg", "image/svg+xml"),
        ("png", "image/png"),
        ("ico", "image/x-icon"),
        ("woff2", "font/woff2"),
        ("bin", "application/octet-stream"),
    ] {
        fs::write(
            f.dist.join(format!("assets/app file.{extension}")),
            b"asset",
        )
        .unwrap();
        let path = format!("/assets/app%20file.{extension}?v=1");
        let resp = f.get(&path).await;
        assert_eq!(resp.status, 200);
        assert_eq!(resp.header("content-type"), Some(mime));
        assert_eq!(resp.body, b"asset");
        resp.security_headers("no-store");
        let head = request(f.handle.control_port, "HEAD", &path, &[], "").await;
        assert_eq!(head.status, 200);
        assert_eq!(head.header("content-type"), Some(mime));
        assert!(head.body.is_empty());
    }
    for method in ["GET", "HEAD"] {
        let favicon = request(f.handle.control_port, method, "/favicon.ico", &[], "").await;
        assert_eq!(favicon.status, 204);
        assert!(favicon.body.is_empty());
        favicon.security_headers("no-store");
    }
    f.get("/assets/missing.js").await.error(404, "NOT_FOUND");
    f.post("/index.html", "")
        .await
        .error(405, "METHOD_NOT_ALLOWED");
    f.handle.shutdown().await;
}

#[tokio::test]
async fn rejects_raw_and_encoded_static_traversal_and_links_outside_dist() {
    let f = Fixture::start(None).await;
    fs::create_dir(f.dist.join("assets")).unwrap();
    fs::write(f.dist.join("package.json"), "inside").unwrap();
    fs::write(f.root.path().join("package.json"), "outside").unwrap();
    link_directory(f.root.path(), &f.dist.join("link"));
    for path in [
        "/../package.json",
        "/assets/../package.json",
        "/assets/%2E%2e/package.json",
        "/assets%2F..%2Fpackage.json",
        "/assets%5c..%5cpackage.json",
        "/assets/abc%00.js",
        "/assets/abc%zz.js",
        "/assets/%FF.js",
        "/link/package.json",
    ] {
        f.get(path).await.error(404, "NOT_FOUND");
    }
    assert_eq!(f.get("/package.json").await.text(), "inside");
    f.handle.shutdown().await;
}

#[cfg(unix)]
fn link_directory(target: &Path, link: &Path) {
    std::os::unix::fs::symlink(target, link).unwrap();
}

#[cfg(windows)]
fn link_directory(target: &Path, link: &Path) {
    if std::os::windows::fs::symlink_dir(target, link).is_err() {
        // Creating a directory junction also tests the escape on hosts without symlink privileges.
        let status = std::process::Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-Command",
                "New-Item -ItemType Junction -Path $env:KAIWU_TEST_LINK -Target $env:KAIWU_TEST_TARGET -ErrorAction Stop | Out-Null"])
            .env("KAIWU_TEST_LINK", link)
            .env("KAIWU_TEST_TARGET", target)
            .status()
            .unwrap();
        assert!(status.success());
    }
}

#[tokio::test]
async fn serves_real_font_assets_on_both_ports_and_rejects_font_traversal() {
    let f = Fixture::start(None).await;
    fs::write(
        f.dist.join("package.json"),
        "should not be returned as a font",
    )
    .unwrap();
    let registry = fonts();
    let filename = &registry.get_font_faces(KaiwuFontId::Inter).unwrap()[0].filename;
    let font = format!("/fonts/inter/{filename}");
    for port in [f.handle.control_port, f.handle.preview_port] {
        for (path, mime, cache) in [
            (
                "/fonts/kaiwu-fonts.css",
                "text/css; charset=utf-8",
                "public, max-age=86400",
            ),
            (&font, "font/woff2", "public, max-age=31536000, immutable"),
        ] {
            let resp = request(port, "GET", path, &[], "").await;
            assert_eq!(resp.status, 200);
            assert_eq!(resp.header("content-type"), Some(mime));
            assert_eq!(resp.header("access-control-allow-origin"), Some("*"));
            assert_eq!(
                resp.header("cross-origin-resource-policy"),
                Some("cross-origin")
            );
            resp.security_headers(cache);
            if mime == "font/woff2" {
                assert!(resp.body.starts_with(b"wOF2"));
            } else {
                assert!(resp.text().contains(&format!("url({font})")));
            }
            if port == f.handle.preview_port {
                resp.csp(&f.handle.control_origin);
            }
            let head = request(port, "HEAD", path, &[], "").await;
            assert_eq!(head.status, 200);
            assert_eq!(head.header("access-control-allow-origin"), Some("*"));
            assert!(head.body.is_empty());
        }
        for path in [
            "/fonts/",
            "/fonts/inter/../package.json",
            "/fonts/inter/%2e%2e/package.json",
            "/fonts/inter/../../package.json",
            "/fonts/inter/not-a-font.woff2",
        ] {
            let resp = request(port, "GET", path, &[], "").await;
            assert_eq!(resp.status, 404);
            assert_eq!(resp.text(), "Font asset not found");
            assert_eq!(resp.header("access-control-allow-origin"), None);
            resp.security_headers("no-store");
            if port == f.handle.preview_port {
                resp.csp(&f.handle.control_origin);
            }
        }
    }
    f.handle.shutdown().await;
}

#[tokio::test]
async fn preview_blocks_api_and_non_read_methods_with_csp() {
    let f = Fixture::start(None).await;
    for path in ["/api", "/api/", "/api/v1/health", "/api/v1/projects"] {
        let resp = request(
            f.handle.preview_port,
            "POST",
            path,
            &[f.session(), f.origin()],
            "{}",
        )
        .await;
        resp.error(404, "PREVIEW_API_FORBIDDEN");
        resp.csp(&f.handle.control_origin);
    }
    let health = f.preview("GET", "/api/v1/health").await;
    health.error(404, "PREVIEW_API_FORBIDDEN");
    health.csp(&f.handle.control_origin);
    let denied = f.preview("POST", "/preview/workbench-demo").await;
    assert_eq!(denied.status, 405);
    assert_eq!(denied.text(), "Method Not Allowed");
    denied.security_headers("no-store");
    denied.csp(&f.handle.control_origin);
    for path in [
        "/",
        "/index.html",
        "/preview/INVALID",
        "/preview/..%2Fpackage.json",
    ] {
        let resp = f.preview("GET", path).await;
        assert_eq!(resp.status, 404);
        assert_eq!(resp.text(), "Preview artifact not found");
        resp.security_headers("no-store");
        resp.csp(&f.handle.control_origin);
    }
    assert!(f.backend.calls().is_empty());
    f.handle.shutdown().await;
}

#[tokio::test]
async fn preview_passes_options_and_exposes_artifact_headers_for_projects_and_components() {
    let f = Fixture::start(None).await;
    let preview = f
        .preview("GET", "/preview/workbench-demo?mode=dark&rev=rev%2D2")
        .await;
    assert_eq!(preview.status, 200);
    assert_eq!(
        preview.header("content-type"),
        Some("text/html; charset=utf-8")
    );
    assert_eq!(
        preview.header("x-kaiwu-artifact-hash"),
        Some("sha256:preview-artifact")
    );
    assert_eq!(preview.header("x-kaiwu-revision"), Some("rev-2"));
    assert_eq!(preview.header("access-control-allow-origin"), None);
    assert_eq!(preview.text(), "<!doctype html><main>workbench-demo</main>");
    preview.csp(&f.handle.control_origin);
    preview.security_headers("no-store");
    for id in ["comp-CARD", "component-CARD"] {
        let head = f
            .preview("HEAD", &format!("/preview/{id}?mode=unsupported"))
            .await;
        assert_eq!(head.status, 200);
        assert_eq!(
            head.header("x-kaiwu-artifact-hash"),
            Some("sha256:preview-artifact")
        );
        assert_eq!(head.header("x-kaiwu-revision"), Some("rev-1"));
        assert!(head.body.is_empty());
        head.csp(&f.handle.control_origin);
    }
    let control = f.handle.control_origin.clone();
    assert_eq!(
        f.backend.calls(),
        [
            Call::Preview(
                PROJECT.into(),
                Some("dark".into()),
                Some("rev-2".into()),
                control.clone()
            ),
            Call::Preview("comp-CARD".into(), None, None, control.clone()),
            Call::Preview("component-CARD".into(), None, None, control),
        ]
    );
    f.handle.shutdown().await;
}

#[tokio::test]
async fn preview_backend_errors_keep_legacy_plain_text_and_csp() {
    let f = Fixture::start(None).await;
    for (path, status, message) in [
        (
            "/preview/missing-preview",
            404,
            "Preview artifact not found",
        ),
        ("/preview/failed-preview", 500, "Preview render error"),
    ] {
        let response = f.preview("GET", path).await;
        assert_eq!(response.status, status);
        assert_eq!(response.text(), message);
        assert_eq!(
            response.header("content-type"),
            Some("text/plain; charset=utf-8")
        );
        response.security_headers("no-store");
        response.csp(&f.handle.control_origin);
    }
    f.handle.shutdown().await;
}

#[tokio::test]
async fn shutdown_releases_both_ports_and_bind_conflicts_are_errors() {
    let f = Fixture::start(None).await;
    let occupied = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).await.unwrap();
    let occupied_port = occupied.local_addr().unwrap().port();
    let conflict = start_workbench_servers(
        WorkbenchServerConfig {
            control_port: 0,
            preview_port: occupied_port,
            dist_dir: f.dist.clone(),
            session_token: None,
        },
        f.backend.clone(),
        fonts(),
    )
    .await;
    assert!(
        matches!(conflict, Err(ServerStartError::Listener { server: "preview", port, .. }) if port == occupied_port)
    );
    let control = f.handle.control_port;
    let preview = f.handle.preview_port;
    f.handle.shutdown().await;
    assert!(
        TcpStream::connect((Ipv4Addr::LOCALHOST, control))
            .await
            .is_err()
    );
    assert!(
        TcpStream::connect((Ipv4Addr::LOCALHOST, preview))
            .await
            .is_err()
    );
}

#[tokio::test]
async fn shutdown_drains_an_in_flight_preview_request() {
    let pause = Arc::new(PreviewPause::default());
    let backend = Arc::new(TestBackend {
        preview_pause: Some(pause.clone()),
        ..TestBackend::default()
    });
    let f = Fixture::with_backend(None, backend).await;
    let port = f.handle.preview_port;
    let pending = tokio::spawn(request(port, "GET", "/preview/workbench-demo", &[], ""));
    timeout(Duration::from_secs(5), pause.entered.notified())
        .await
        .unwrap();
    let closing = tokio::spawn(f.handle.shutdown());
    timeout(Duration::from_secs(5), async {
        while TcpStream::connect((Ipv4Addr::LOCALHOST, port))
            .await
            .is_ok()
        {
            sleep(Duration::from_millis(10)).await;
        }
    })
    .await
    .unwrap();
    assert!(!closing.is_finished());

    pause.finish.notify_one();
    let response = pending.await.unwrap();
    assert_eq!(response.status, 200);
    assert_eq!(
        response.text(),
        "<!doctype html><main>workbench-demo</main>"
    );
    closing.await.unwrap();
}
