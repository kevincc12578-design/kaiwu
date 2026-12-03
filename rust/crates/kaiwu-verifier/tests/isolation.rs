use std::fs;

use kaiwu_verifier::{LoopbackArtifactServer, run_static_ast_audit};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

#[test]
fn collects_literal_traces_and_active_motion_css() {
    let source = tempfile::tempdir().unwrap();
    let artifact = tempfile::tempdir().unwrap();
    fs::create_dir(source.path().join("node_modules")).unwrap();
    fs::write(
        source.path().join("node_modules/dependency.js"),
        "window.__KAIWU_PROBE__ = null",
    )
    .unwrap();
    fs::write(
        source.path().join("main.tsx"),
        r#"
        // window.__KAIWU_PROBE__ = null
        const message = "parent.postMessage({ value: 1 }, '*')";
        const pattern = /window\.__KAIWU_PROBE__ = null/;
        if (message && /window\.__KAIWU_PROBE__ = null/.test(message)) console.info(message);
        const current = window.__KAIWU_PROBE__.webglSnapshot();
        const props = {['data-eu-id']: 'object-trace'};
        button.setAttribute('data-eu-id', 'attribute-trace');
        button.dataset.euId = 'dataset-trace';
        button.dataset.euId = 'asi-trace'
        button.disabled = false;
        const node = <section data-eu-id={"jsx-trace"} />;
        "#,
    )
    .unwrap();
    fs::write(
        artifact.path().join("index.html"),
        r#"<!-- <div data-eu-id="comment"> -->
        <style>
          /* @media (prefers-reduced-motion: reduce) {} */
          @media not (prefers-reduced-motion: reduce) { p { color: red } }
          @media (width < 600px), (prefers-reduced-motion: reduce) { p { animation: none } }
        </style>
        <main DATA-EU-ID=html-trace></main>"#,
    )
    .unwrap();
    let audit = run_static_ast_audit(source.path(), artifact.path()).unwrap();
    assert!(audit.passed, "{:?}", audit.forbidden_patterns_found);
    assert!(audit.has_reduced_motion_query);
    assert_eq!(
        audit.static_trace_ids,
        [
            "asi-trace",
            "attribute-trace",
            "dataset-trace",
            "html-trace",
            "jsx-trace",
            "object-trace"
        ]
    );
}

#[test]
fn rejects_probe_mutations_wildcard_cors_and_wildcard_messages() {
    let dir = tempfile::tempdir().unwrap();
    fs::write(
        dir.path().join("main.js"),
        r#"window['__KAIWU_PROBE__'].webglSnapshot ??= () => null;
delete (window.__KAIWU_PROBE__.measureViewport);
Object.defineProperty(window, "\u005f_KAIWU_PROBE__", {});
response.setHeader("access-control-allow-origin", " * ");
parent["postMessage"]({ nested: ["ignored", fn(0, 1)] }, '*');
window.postMessage(payload, {targetOrigin: `*`});
delete window?.['__KAIWU_PROBE__'];
++ (window.__KAIWU_PROBE__.frame);
headers['Access-Control-Allow-Origin'] = ('*')
headers.get('Access-Control-Allow-Origin');
"#,
    )
    .unwrap();
    fs::write(
        dir.path().join("_headers"),
        "/*\n  Access-Control-Allow-Origin: *\n",
    )
    .unwrap();
    fs::write(
        dir.path().join("index.html"),
        r#"<meta content='&#42;' http-equiv='Access-Control-Allow-Origin'>
        <style>@media not screen and (prefers-reduced-motion: reduce) { p {} }</style>"#,
    )
    .unwrap();
    let audit = run_static_ast_audit(dir.path(), dir.path()).unwrap();
    assert!(!audit.passed);
    assert!(!audit.has_reduced_motion_query);
    for file_and_line in [
        "main.js:1",
        "main.js:2",
        "main.js:3",
        "main.js:4",
        "main.js:5",
        "main.js:6",
        "main.js:7",
        "main.js:8",
        "main.js:9",
        "_headers:2",
        "index.html:1",
    ] {
        assert!(
            audit
                .forbidden_patterns_found
                .iter()
                .any(|entry| entry.starts_with(file_and_line)),
            "{file_and_line}: {:?}",
            audit.forbidden_patterns_found
        );
    }
}

async fn request(server: &LoopbackArtifactServer, line: &str, host: &str, extra: &str) -> String {
    let mut socket = TcpStream::connect(server.host()).await.unwrap();
    socket
        .write_all(format!("{line}\r\nHost: {host}\r\nConnection: close\r\n{extra}\r\n").as_bytes())
        .await
        .unwrap();
    let mut bytes = Vec::new();
    socket.read_to_end(&mut bytes).await.unwrap();
    String::from_utf8(bytes).unwrap()
}

#[tokio::test]
async fn loopback_serves_static_ranges_and_counts_denied_proxy_requests() {
    let dir = tempfile::tempdir().unwrap();
    fs::write(dir.path().join("index.html"), "abcdef").unwrap();
    let server = LoopbackArtifactServer::start(dir.path().into())
        .await
        .unwrap();
    assert!(server.origin().starts_with("http://127.0.0.1:"));
    let host = server.host();
    let ranged = request(&server, "GET / HTTP/1.1", host, "Range: bytes=1-3\r\n").await;
    assert!(ranged.starts_with("HTTP/1.1 206"));
    assert!(ranged.ends_with("\r\n\r\nbcd"));
    let head = request(&server, "HEAD / HTTP/1.1", host, "").await;
    assert!(head.starts_with("HTTP/1.1 200") && head.ends_with("\r\n\r\n"));
    for (line, host, extra) in [
        ("GET /%2e%2e/index.html HTTP/1.1", host, ""),
        ("GET /%5c..%5cindex.html HTTP/1.1", host, ""),
        ("GET /index.html HTTP/1.1", "elsewhere.test", ""),
        ("GET http://elsewhere.test/ HTTP/1.1", host, ""),
        ("CONNECT elsewhere.test:443 HTTP/1.1", host, ""),
        ("GET / HTTP/1.1", host, "Upgrade: websocket\r\n"),
    ] {
        let response = request(&server, line, host, extra).await;
        assert!(response.starts_with("HTTP/1.1 403"), "{line}: {response}");
    }
    assert_eq!(server.blocked_requests(), 6);
}
