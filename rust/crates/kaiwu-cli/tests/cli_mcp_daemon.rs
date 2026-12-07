use std::{
    fs,
    io::{BufRead, BufReader, Read, Write},
    net::{Ipv4Addr, TcpStream},
    path::{Path, PathBuf},
    process::{Child, ChildStdin, Command, Stdio},
    sync::mpsc::{self, Receiver},
    thread,
    time::{Duration, Instant},
};

use serde_json::{Value, json};
use tempfile::TempDir;

const KAIWU: &str = env!("CARGO_BIN_EXE_kaiwu");
const VERSION: &str = kaiwu_contracts::KAIWU_VERSION;
const AURORA: &str = "v34-defined-aurora";
const TALMO: &str = "flagship-talmo-studio";
const TIMEOUT: Duration = Duration::from_secs(25);

fn repo() -> &'static Path {
    Path::new(concat!(env!("CARGO_MANIFEST_DIR"), "/../../.."))
}

fn templates() -> PathBuf {
    repo().join("apps/workbench/templates/v34")
}

fn command() -> Command {
    let mut command = Command::new(KAIWU);
    command
        .current_dir(repo())
        .env("KAIWU_REPO_ROOT", repo())
        .env_remove("KAIWU_TEMPLATES_ROOT")
        .env_remove("KAIWU_DATA_DIR")
        .env_remove("KAIWU_MCP_STANDALONE")
        .env_remove("KAIWU_TRUST_ROOT_DIR")
        .env_remove("KAIWU_DAEMON_PORT")
        .env_remove("KAIWU_DAEMON_IDLE_TIMEOUT");
    command
}

fn json_command(command: &mut Command) -> Value {
    let result = command.output().unwrap();
    assert!(
        result.status.success(),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
    serde_json::from_slice(&result.stdout).expect("expected JSON output")
}

fn public_trust() -> TempDir {
    let directory = tempfile::tempdir().unwrap();
    let public_key = fs::read_to_string(
        repo().join("packages/mcp-server/tests/fixtures/template-verifier-public.pem"),
    )
    .unwrap();
    fs::write(
        directory.path().join("verifier-public.pem"),
        public_key.replace("\r\n", "\n"),
    )
    .unwrap();
    directory
}

fn manifest() -> Value {
    serde_json::from_slice(&fs::read(templates().join("manifest.json")).unwrap()).unwrap()
}

#[test]
fn registry_command_lists_all_components_and_recipes() {
    let result = json_command(command().args(["registry", "list"]));
    assert_eq!(result["components"].as_array().unwrap().len(), 50);
    assert_eq!(result["recipes"].as_array().unwrap().len(), 2);
}

#[test]
fn templates_command_and_strict_audit_cover_the_full_manifest() {
    let result = json_command(command().args(["templates", "list"]));
    assert_eq!(result["version"], VERSION);
    assert_eq!(result["totalCount"], 31);
    assert_eq!(result["templates"], manifest()["templates"]);

    let report = json_command(command().args(["audit-semantics", "--strict"]));
    assert_eq!(report["ok"], true);
    assert_eq!(report["totalCount"], 31);
    assert_eq!(report["passedCount"], 31);
    assert!(
        report["projects"]
            .as_array()
            .unwrap()
            .iter()
            .all(|project| project["score"] == 100)
    );
}

#[test]
fn template_directory_override_accepts_an_independent_manifest() {
    let scratch = tempfile::tempdir().unwrap();
    let original = manifest();
    let aurora = &original["templates"][0];
    fs::write(
        scratch.path().join("manifest.json"),
        json!({"schemaVersion": "3.6.0", "count": 1, "templates": [aurora]}).to_string(),
    )
    .unwrap();
    let list = json_command(
        command()
            .env("KAIWU_TEMPLATES_ROOT", scratch.path())
            .args(["templates", "list"]),
    );
    assert_eq!(list["totalCount"], 1);
    assert_eq!(list["templates"], json!([aurora]));
}

#[test]
fn verify_witness_command_checks_auroras_primary_and_react_proofs() {
    let trust = public_trust();
    let report = json_command(
        command()
            .env("KAIWU_TRUST_ROOT_DIR", trust.path())
            .arg("verify-witness")
            .arg(templates().join(AURORA).join("witness.json")),
    );
    assert_eq!(report["ok"], true);
    assert_eq!(report["react"]["ok"], true);
    assert_eq!(report["trustRootKeyId"], "80da72038b31e779");
}

#[test]
fn verify_command_signs_a_fresh_observation_for_an_offline_artifact() {
    let scratch = tempfile::tempdir().unwrap();
    let trust = scratch.path().join("trust");
    let output = scratch.path().join("artifact");
    fs::create_dir(&output).unwrap();
    let mut mcp = Mcp::start(
        command()
            .env("KAIWU_DATA_DIR", scratch.path().join("mcp-store"))
            .args(["mcp", "--standalone"]),
    );
    mcp.initialize();
    let export = mcp.call(
        "kaiwu_artifact_export",
        json!({"projectId": AURORA, "target":"single-file-html", "fontMode":"inline"}),
    );
    fs::write(
        output.join("index.html"),
        export["files"][0]["content"].as_str().unwrap(),
    )
    .unwrap();
    mcp.close();
    let report = json_command(
        command()
            .env("KAIWU_TRUST_ROOT_DIR", &trust)
            .args(["verify", "--contract"])
            .arg(templates().join(AURORA).join("contract.json"))
            .arg("--artifact")
            .arg(&output)
            .arg("--source")
            .arg(&output)
            .args(["--policy", "standard_v36"]),
    );
    assert_eq!(report["projectId"], AURORA);
    assert_eq!(report["engineering"], "PASS");
    assert_eq!(report["adjudicationTier"], "tier2_full");
    assert_eq!(report["witnessAttestation"]["algorithm"], "Ed25519");
    assert!(
        report["observationHash"]
            .as_str()
            .unwrap()
            .starts_with("sha256:")
    );
}

#[test]
fn add_command_writes_the_exported_component_files() {
    let scratch = tempfile::tempdir().unwrap();
    let report = json_command(
        command()
            .args(["add", "data-metric-card", "--out"])
            .arg(scratch.path()),
    );
    assert_eq!(report["target"], "react-source");
    assert!(
        report["artifactHash"]
            .as_str()
            .unwrap()
            .starts_with("sha256:")
    );
    for entry in report["files"].as_array().unwrap() {
        let path = scratch.path().join(entry["path"].as_str().unwrap());
        assert_eq!(
            fs::read_to_string(path).unwrap(),
            entry["content"].as_str().unwrap()
        );
    }
    let invalid = command()
        .args(["add", "../data-metric-card", "--out"])
        .arg(scratch.path())
        .output()
        .unwrap();
    assert!(!invalid.status.success());
    assert!(String::from_utf8_lossy(&invalid.stderr).contains("invalid component slug"));
}

struct Process(Child);

impl Process {
    fn wait(&mut self) {
        let status = wait_for(|| self.0.try_wait().unwrap());
        assert!(status.success(), "Kaiwu exited with {status}");
    }
}

impl Drop for Process {
    fn drop(&mut self) {
        if self.0.try_wait().ok().flatten().is_none() {
            let _ = self.0.kill();
        }
        let _ = self.0.wait();
    }
}

fn wait_for<T>(mut ready: impl FnMut() -> Option<T>) -> T {
    let start = Instant::now();
    loop {
        if let Some(result) = ready() {
            return result;
        }
        assert!(start.elapsed() < TIMEOUT, "timed out waiting for Kaiwu");
        thread::sleep(Duration::from_millis(25));
    }
}

fn output_lines(child: &mut Process) -> Receiver<String> {
    let stdout = child.0.stdout.take().unwrap();
    let (send, receive) = mpsc::channel();
    thread::spawn(move || {
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            if send.send(line).is_err() {
                break;
            }
        }
    });
    receive
}

struct Mcp {
    input: ChildStdin,
    lines: Receiver<String>,
    next_id: u64,
    process: Process,
}

impl Mcp {
    fn start(command: &mut Command) -> Self {
        let mut process = Process(
            command
                .stdin(Stdio::piped())
                .stdout(Stdio::piped())
                .spawn()
                .unwrap(),
        );
        Self {
            input: process.0.stdin.take().unwrap(),
            lines: output_lines(&mut process),
            next_id: 0,
            process,
        }
    }

    fn initialize(&mut self) {
        let result = self.request("initialize", json!({"protocolVersion": "2025-03-26", "capabilities": {}, "clientInfo": {"name": "rust-cli-test", "version": "1"}}));
        assert_eq!(
            result,
            json!({"protocolVersion":"2025-03-26", "capabilities":{"tools":{"listChanged":false}}, "serverInfo":{"name":"kaiwu","version":VERSION}})
        );
        self.send(&json!({"jsonrpc": "2.0", "method": "notifications/initialized"}));
        self.send(&json!({"jsonrpc": "2.0", "method": "notifications/cancelled", "params": {"requestId": -1}}));
        assert_eq!(self.request("ping", json!({})), json!({}));
    }

    fn send(&mut self, value: &Value) {
        writeln!(&mut self.input, "{value}").unwrap();
        self.input.flush().unwrap();
    }

    fn request(&mut self, method: &str, params: Value) -> Value {
        self.next_id += 1;
        let id = self.next_id;
        self.send(&json!({"jsonrpc":"2.0", "id":id, "method":method, "params":params}));
        let message = self.lines.recv_timeout(TIMEOUT).expect("MCP reply");
        let reply: Value =
            serde_json::from_str(&message).expect("stdout must contain only JSON-RPC");
        assert_eq!(reply["id"], id, "{reply}");
        assert_eq!(reply["jsonrpc"], "2.0");
        assert!(reply.get("error").is_none(), "{reply}");
        reply["result"].clone()
    }

    fn call(&mut self, tool: &str, arguments: Value) -> Value {
        let result = self.request("tools/call", json!({"name":tool,"arguments":arguments}));
        assert_ne!(result["isError"], true, "{}", result["content"]);
        assert_eq!(result["content"][0]["type"], "text");
        let structured = result["structuredContent"].clone();
        assert!(structured.is_object());
        let encoded: Value =
            serde_json::from_str(result["content"][0]["text"].as_str().unwrap()).unwrap();
        assert_eq!(encoded, structured);
        structured
    }

    fn error(&mut self, name: &str, arguments: Value) -> Value {
        let result = self.request("tools/call", json!({"name":name,"arguments":arguments}));
        assert_eq!(result["isError"], true);
        serde_json::from_str(result["content"][0]["text"].as_str().unwrap()).unwrap()
    }

    fn close(self) {
        let Self {
            input, mut process, ..
        } = self;
        drop(input);
        process.wait();
    }
}

#[test]
fn standalone_stdio_discovers_all_tools_and_calls_live_services() {
    let trust = public_trust();
    let scratch = tempfile::tempdir().unwrap();
    let mut mcp = Mcp::start(
        command()
            .env("KAIWU_TRUST_ROOT_DIR", trust.path())
            .env("KAIWU_DATA_DIR", scratch.path())
            .args(["mcp", "--standalone"]),
    );
    mcp.initialize();
    let list = mcp.request("tools/list", json!({}));
    assert!(list.get("nextCursor").is_none());
    let schemas: &[(&str, &[&str], &[&str])] = &[
        (
            "kaiwu_artifact_export",
            &["target"],
            &["renderMode", "fontMode"],
        ),
        (
            "kaiwu_assumptions_manage",
            &["projectId", "expectedRevision", "action"],
            &["assumptionId"],
        ),
        ("kaiwu_contract_lift", &["manifest", "draftContract"], &[]),
        (
            "kaiwu_contract_patch",
            &[
                "projectId",
                "expectedBaseRevision",
                "writeSet",
                "impactRefs",
                "advisoryReferences",
                "nodePatches",
                "atomPatches",
            ],
            &["stylePatches", "actorRole", "edgePatches"],
        ),
        ("kaiwu_project_inspect", &["projectId"], &[]),
        (
            "kaiwu_registry_search",
            &[],
            &["category", "spatialTier", "query"],
        ),
        (
            "kaiwu_templates_list",
            &[],
            &["format", "tier", "primaryBranch", "query"],
        ),
        (
            "kaiwu_verify_run",
            &[],
            &[
                "projectId",
                "contract",
                "shotsDir",
                "artifactDir",
                "timeoutMs",
            ],
        ),
        (
            "kaiwu_visual_review_signoff",
            &["projectId", "reviewer", "decision", "shotsChecked"],
            &["notes"],
        ),
        (
            "kaiwu_witness_verify",
            &[],
            &["bundlePath", "witness", "contract", "observation"],
        ),
    ];
    let tools = list["tools"].as_array().unwrap();
    assert_eq!(tools.len(), schemas.len());
    for (tool, (name, required, optional)) in tools.iter().zip(schemas) {
        assert_eq!(tool["name"], *name);
        let schema = &tool["inputSchema"];
        assert_eq!(schema["type"], "object");
        if !required.is_empty() {
            assert_eq!(schema["required"], json!(required));
        }
        for field in required.iter().chain(optional.iter()) {
            assert!(
                schema["properties"].get(field).is_some(),
                "{name} omitted {field}"
            );
        }
    }

    let registry = mcp.call("kaiwu_registry_search", json!({"category":"primitives"}));
    assert!(
        registry["components"]
            .as_array()
            .unwrap()
            .iter()
            .any(|item| item["id"] == "@kaiwu/data-metric-card")
    );
    let list = mcp.call("kaiwu_templates_list", json!({"format":"v36-dual"}));
    assert_eq!(list["templates"], manifest()["templates"]);

    let expected_bundle = templates().join(TALMO).join("witness.json");
    let mut bundle: Value = serde_json::from_slice(&fs::read(&expected_bundle).unwrap()).unwrap();
    let inspect = mcp.call("kaiwu_project_inspect", json!({"projectId": TALMO}));
    assert_eq!(inspect["source"], "template");
    assert_eq!(inspect["witnessVerifiedOffline"], true);
    assert_eq!(
        inspect["latestWitness"]["witnessId"],
        bundle["witness"]["witnessId"]
    );
    assert!(
        inspect["lockedEuIds"]
            .as_array()
            .unwrap()
            .contains(&json!("eu_L2_tm_kpi_strip"))
    );

    let verified = mcp.call(
        "kaiwu_witness_verify",
        json!({"bundlePath": expected_bundle}),
    );
    assert_eq!(verified["ok"], true);
    let signature = bundle["witness"]["witnessAttestation"]["signature"]
        .as_str()
        .unwrap();
    let prefix = if signature.starts_with('A') { 'B' } else { 'A' };
    bundle["witness"]["witnessAttestation"]["signature"] =
        json!(format!("{prefix}{}", &signature[1..]));
    let tampered = scratch.path().join("tampered.json");
    fs::write(&tampered, bundle.to_string()).unwrap();
    let rejected = mcp.call("kaiwu_witness_verify", json!({"bundlePath": tampered}));
    assert_eq!(rejected["ok"], false);
    assert!(!rejected["errors"].as_array().unwrap().is_empty());
    let mixed = mcp.error("kaiwu_witness_verify", json!({"bundlePath": expected_bundle, "contract": bundle["contract"], "witness": bundle["witness"]}));
    assert_eq!(mixed["error"]["code"], "INVALID_ARGUMENT");
    let mixed = mcp.error(
        "kaiwu_verify_run",
        json!({"projectId": TALMO, "artifactDir": scratch.path()}),
    );
    assert_eq!(mixed["error"]["code"], "INVALID_ARGUMENT");

    let export = mcp.call(
        "kaiwu_artifact_export",
        json!({"projectId": TALMO, "target":"react-source"}),
    );
    assert_eq!(export["target"], "react-source");
    assert!(
        export["files"]
            .as_array()
            .unwrap()
            .iter()
            .any(|file| file["path"].as_str().unwrap().ends_with(".tsx"))
    );
    let component = mcp.call("kaiwu_artifact_export", json!({"componentId":"@kaiwu/data-metric-card", "target":"single-file-html", "renderMode":"csr", "fontMode":"none", "paramOverrides":{"label":"Offline CLI fixture"}}));
    assert_eq!(
        component["files"][0]["path"],
        "data-metric-card.standalone.html"
    );
    let html = component["files"][0]["content"].as_str().unwrap();
    assert!(html.contains("Offline CLI fixture"));
    assert!(!html.contains("/fonts/stylesheet.css"));
    mcp.close();
    assert!(!scratch.path().join("daemon.json").exists());
}

#[test]
fn content_length_stdio_framing_replies_in_kind() {
    let scratch = tempfile::tempdir().unwrap();
    let mut child = Process(
        command()
            .env("KAIWU_DATA_DIR", scratch.path())
            .args(["mcp", "--standalone"])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .unwrap(),
    );
    let request = r#"{"jsonrpc":"2.0","method":"ping","id":"test-id"}"#;
    let mut stdin = child.0.stdin.take().unwrap();
    write!(stdin, "Content-Length: {}\r\n\r\n{request}", request.len()).unwrap();
    drop(stdin);
    let mut stdout = child.0.stdout.take().unwrap();
    let (send, receive) = mpsc::channel();
    thread::spawn(move || {
        let mut bytes = String::new();
        stdout.read_to_string(&mut bytes).unwrap();
        let _ = send.send(bytes);
    });
    let response = receive.recv_timeout(TIMEOUT).unwrap();
    let (headers, body) = response.split_once("\r\n\r\n").unwrap();
    assert_eq!(headers, format!("Content-Length: {}", body.len()));
    assert_eq!(
        serde_json::from_str::<Value>(body).unwrap(),
        json!({"jsonrpc":"2.0", "id":"test-id", "result":{}})
    );
    child.wait();
}

#[test]
fn mcp_uses_isolated_data_locally_and_recovers_a_stale_daemon_when_requested() {
    let scratch = tempfile::tempdir().unwrap();
    let descriptor = scratch.path().join("daemon.json");
    let mut standalone = Mcp::start(command().env("KAIWU_DATA_DIR", scratch.path()).arg("mcp"));
    standalone.initialize();
    assert_eq!(
        standalone.call("kaiwu_templates_list", json!({}))["totalCount"],
        31
    );
    standalone.close();
    assert!(!descriptor.exists());

    fs::write(&descriptor, "{}").unwrap();
    let mut proxy = Mcp::start(
        command()
            .env("KAIWU_DATA_DIR", scratch.path())
            .env("KAIWU_DAEMON_IDLE_TIMEOUT", "3")
            .args(["mcp", "--use-daemon"]),
    );
    proxy.initialize();
    let registry = proxy.call("kaiwu_registry_search", json!({}));
    let live: Value = serde_json::from_slice(&fs::read(&descriptor).unwrap()).unwrap();
    proxy.close();
    wait_for(|| (!descriptor.exists()).then_some(()));
    assert_eq!(registry["components"].as_array().unwrap().len(), 50);
    assert_eq!(live["version"], VERSION);
}

#[test]
fn eight_stdio_proxies_share_one_daemon_and_shutdown_cleans_the_descriptor() {
    let scratch = tempfile::tempdir().unwrap();
    let trust = public_trust();
    fs::copy(
        templates().join(AURORA).join("witness.json"),
        scratch.path().join("aurora.json"),
    )
    .unwrap();
    let mut daemon = Process(
        command()
            .env("KAIWU_TRUST_ROOT_DIR", trust.path())
            .arg("daemon")
            .args(["--port", "0", "--idle-timeout", "4", "--data-dir"])
            .arg(scratch.path())
            .spawn()
            .unwrap(),
    );
    let path = scratch.path().join("daemon.json");
    let descriptor: Value = wait_for(|| {
        fs::read(&path)
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
    });
    assert_eq!(descriptor["pid"], daemon.0.id());
    assert_eq!(descriptor["token"].as_str().unwrap().len(), 64);
    let port = descriptor["port"].as_u64().unwrap() as u16;
    let (status, health) = http(port, "GET", "/health", &[], "");
    assert_eq!(status, 200);
    let health: Value = serde_json::from_str(&health).unwrap();
    assert_eq!(health["pid"], daemon.0.id());
    assert_eq!(health["version"], VERSION);
    assert_eq!(health["templatesRoot"], descriptor["templatesRoot"]);
    let (status, _) = http(
        port,
        "POST",
        "/mcp/call",
        &[],
        r#"{"name":"kaiwu_templates_list","arguments":{}}"#,
    );
    assert_eq!(status, 401);
    let duplicate = command()
        .env("KAIWU_TRUST_ROOT_DIR", trust.path())
        .arg("daemon")
        .arg("--data-dir")
        .arg(scratch.path())
        .output()
        .unwrap();
    assert!(!duplicate.status.success());

    let mut proxies: Vec<_> = (0..8)
        .map(|_| {
            Mcp::start(
                command()
                    .current_dir(scratch.path())
                    .env("KAIWU_TRUST_ROOT_DIR", trust.path())
                    .args(["mcp", "--use-daemon", "--data-dir"])
                    .arg(scratch.path()),
            )
        })
        .collect();
    thread::scope(|scope| {
        for proxy in &mut proxies {
            scope.spawn(|| {
                proxy.initialize();
                let registry = proxy.call("kaiwu_registry_search", json!({}));
                assert_eq!(registry["components"].as_array().unwrap().len(), 50);
            });
        }
    });
    assert_eq!(
        proxies[0].call("kaiwu_witness_verify", json!({"bundlePath":"aurora.json"}))["ok"],
        true
    );
    let actual: Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    assert_eq!(actual, descriptor);
    for proxy in proxies {
        proxy.close();
    }
    daemon.wait();
    assert!(!path.exists());
}

#[test]
fn workbench_serves_health_projects_preview_and_protects_production_exports() {
    let scratch = tempfile::tempdir().unwrap();
    let mut server = Process(
        command()
            .env("KAIWU_TRUST_ROOT_DIR", scratch.path().join("trust"))
            .args([
                "workbench",
                "--control-port",
                "0",
                "--preview-port",
                "0",
                "--data-dir",
            ])
            .arg(scratch.path().join("store"))
            .stdout(Stdio::piped())
            .spawn()
            .unwrap(),
    );
    let lines = output_lines(&mut server);
    let control = port_line(&lines, "[kaiwu-workbench] Control Server: ");
    let preview = port_line(&lines, "[kaiwu-workbench] Preview Origin: ");
    assert_ne!(control, preview);
    let (status, health) = http(control, "GET", "/api/v1/health", &[], "");
    assert_eq!(status, 200);
    let data: Value = serde_json::from_str(&health).unwrap();
    assert_eq!(data["data"]["registryCount"], 50);
    assert_eq!(data["data"]["registeredRules"], 20);
    assert_eq!(
        data["data"]["previewOrigin"],
        format!("http://127.0.0.1:{preview}")
    );
    let (status, index) = http(control, "GET", "/", &[], "");
    assert_eq!(status, 200);
    let session = index
        .split_once("name=\"kaiwu-session\" content=\"")
        .unwrap()
        .1
        .split_once('"')
        .unwrap()
        .0;
    let header = ("X-Kaiwu-Session", session);
    let (status, list) = http(control, "GET", "/api/v1/projects", &[header], "");
    assert_eq!(status, 200, "{list}");
    let data: Value = serde_json::from_str(&list).unwrap();
    let projects = data["data"]["projects"].as_array().unwrap();
    assert_eq!(projects.len(), 31);
    assert!(
        projects
            .iter()
            .all(|project| project["format"] == "v36-dual")
    );
    let (status, detail) = http(
        control,
        "GET",
        &format!("/api/v1/projects/{AURORA}"),
        &[header],
        "",
    );
    assert_eq!(status, 200);
    assert_eq!(
        serde_json::from_str::<Value>(&detail).unwrap()["data"]["previewUrl"],
        format!("http://127.0.0.1:{preview}/preview/{AURORA}")
    );
    let (status, html) = http(preview, "GET", &format!("/preview/{AURORA}"), &[], "");
    assert_eq!(status, 200, "{html}");
    assert!(html.contains("kaiwu-bootstrap"));
    let origin = format!("http://127.0.0.1:{control}");
    let (status, blocked) = http(
        control,
        "POST",
        "/api/v1/registry/export",
        &[header, ("Origin", &origin)],
        &json!({"projectId":AURORA,"target":"single-file-html"}).to_string(),
    );
    assert_eq!(status, 403);
    assert_eq!(
        serde_json::from_str::<Value>(&blocked).unwrap()["error"]["code"],
        "PRODUCTION_EXPORT_BLOCKED"
    );
}

fn port_line(lines: &Receiver<String>, prefix: &str) -> u16 {
    let line = lines.recv_timeout(TIMEOUT).expect("Workbench startup line");
    line.strip_prefix(prefix)
        .expect("Workbench startup prefix")
        .rsplit_once(':')
        .unwrap()
        .1
        .parse()
        .unwrap()
}

fn http(
    port: u16,
    method: &str,
    path: &str,
    headers: &[(&str, &str)],
    body: &str,
) -> (u16, String) {
    let mut socket = TcpStream::connect((Ipv4Addr::LOCALHOST, port)).unwrap();
    socket.set_read_timeout(Some(TIMEOUT)).unwrap();
    write!(socket, "{method} {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: {}\r\n", body.len()).unwrap();
    for (name, value) in headers {
        write!(socket, "{name}: {value}\r\n").unwrap();
    }
    write!(socket, "\r\n{body}").unwrap();
    let mut response = String::new();
    socket.read_to_string(&mut response).unwrap();
    let (headers, body) = response.split_once("\r\n\r\n").unwrap();
    let status = headers
        .split_ascii_whitespace()
        .nth(1)
        .unwrap()
        .parse()
        .unwrap();
    (status, body.into())
}
