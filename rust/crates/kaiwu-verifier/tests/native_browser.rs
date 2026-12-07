use std::{fs, net::TcpListener, path::PathBuf};

use kaiwu_contracts::{
    EUContractGraph, RuntimeObservation, Viewport, compute_observation_core_hash_value,
    compute_visual_contract_hash_value, hash_canonical_value, load_public_trust_root,
    parse_canonical_json, sha256_hex, verify_collector_attestation_value,
};
use kaiwu_verifier::{VerifyRunOptions, discover_chromium_executable, verify_run};
use serde_json::{Value, json, to_value};

fn node(id: &str, level: &str, parent: Option<&str>, children: &[&str], mutable: &str) -> Value {
    json!({
        "id":id, "name":id, "level":level, "parentId":parent, "childrenIds":children,
        "nodeKind":"element", "role":"content", "templateSlot":null, "rendered":true, "mutable":mutable,
        "atomRefs":[], "assertions":[],
        "epistemic":{"origin":"observed","validation":"verified","lineage":{
            "sourceRefs":[],"parentRefs":[],"operatorRef":"test","ruleRevRefs":[],"baseSnapshotRev":"r1"
        }}
    })
}

fn contract() -> EUContractGraph {
    let mut toggle = node("toggle", "L1", Some("root"), &[], "LOCKED");
    toggle["templateSlot"] = json!("header");
    toggle["atomRefs"] = json!(["accent"]);
    let mut canvas = node("scene", "L1", Some("root"), &[], "OPEN");
    canvas["role"] = json!("3d_stage");
    canvas["spatial"] = json!({"tier":"DOM_SYNCED_3D","a11yMirror":true,
        "scrollAnchor":{"chapterId":"intro","range":[0,1],"drive":"css-scroll"}});
    let mut kit = node("kit", "L1", Some("root"), &[], "OPEN");
    kit["componentRef"] =
        json!({"registryId":"demo-kit","versionRange":"*","variant":"default","paramOverrides":{}});
    serde_json::from_value(json!({
        "schemaVersion":"3.6.0","projectId":"native-cdp-test","revision":"r1","title":"Native verifier",
        "activeDomains":["uiux","3d","kit"], "primaryBranch":"APP_WORKBENCH","recipeId":"pro-workbench",
        "rootId":"root", "nodes":[node("root", "L0", None, &["toggle","target","scene","kit"], "OPEN"),
            toggle, node("target","L1",Some("root"),&[],"OPEN"), canvas, kit],
        "edges":[{"edgeId":"change-state","edgeType":"TRIGGERS_STATE","sourceEuId":"toggle",
            "targetEuId":"target","label":"Change state","evidenceRef":null,
            "replayPlan":{"steps":[{"action":"click","expectAttr":"data-state","expectAttrValue":"changed","expectTextDelta":true}]}}],
        "atoms":{"surface":{"accent":{"atomId":"accent","name":"Accent","cssVar":"--accent","value":"navy",
            "unit":null,"usedBy":["toggle"],"epistemic":{
                "origin":"observed","validation":"verified","lineage":{
                    "sourceRefs":[],"parentRefs":[],"operatorRef":"test","ruleRevRefs":[],"baseSnapshotRev":"r1"
                }}}},"typography":{},"layout":{},"motion":{},"spatial3d":{},"narrative":{},"evidence":{}},
        "opaqueArtifactRefs":[],"unresolvedRegions":[],"assumptions":[]
    })).unwrap()
}

const FIXTURE: &str = r#"<!doctype html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8">
  <style>
    :root { --accent: navy; }
    body { margin:0; color:#eee; background:#171725; font: 16px Arial; }
    [data-theme=light] body { color:#121212; background:#f3f3e0; }
    main { min-height: 2400px; padding: 24px; }
    button { color:white; background:var(--accent); padding: 10px; margin-left: 0px; }
    #scene { display:block; width:120px; height:70px; }
    @media (prefers-reduced-motion: reduce) { * { animation:none; transition:none; } }
  </style>
</head>
<body>
  <main data-eu-id="root">
    <header><button id="toggle" data-eu-id="toggle" aria-expanded="false">Change state</button></header>
    <p id="target" data-eu-id="target" data-state="initial">Initial content</p>
    <canvas id="scene" data-eu-id="scene" data-eu-3d-proxy="scene" data-scroll-chapter="intro" width="120" height="70"></canvas>
    <p id="fallback" data-kaiwu-fallback hidden>Static fallback</p>
    <section data-eu-id="kit">
      <label>Scale <input type="range" min="2" max="8" value="4"></label>
    </section>
    <img src="__FOREIGN_ORIGIN__/blocked.png" alt="" hidden>
  </main>
  <script>
    const canvas = document.querySelector('#scene');
    const control = document.querySelector('#toggle');
    const target = document.querySelector('#target');
    const descriptor = Object.getOwnPropertyDescriptor(window, '__KAIWU_PROBE__');
    if (!descriptor || descriptor.writable || descriptor.configurable || !Object.isFrozen(descriptor.value)) {
      throw new Error('Init script did not securely install the probe before artifact scripts');
    }
    control.addEventListener('click', event => {
      if (!event.isTrusted) return;
      control.setAttribute('aria-expanded', 'true');
      target.dataset.state = 'changed';
      target.textContent = 'Changed content';
      console.error('fixture replay console');
      setTimeout(() => { throw new Error('fixture replay exception'); }, 0);
    });
    const gl = canvas.getContext('webgl2', {preserveDrawingBuffer:true});
    if (!gl) throw new Error('Fixture requires a real WebGL2 context');
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, '#version 300 es\nvoid main() { const vec2 p[3] = vec2[3](vec2(-1,-1), vec2(1,-1), vec2(0,1)); gl_Position=vec4(p[gl_VertexID],0,1); }'],
      [gl.FRAGMENT_SHADER, '#version 300 es\nprecision mediump float; out vec4 ink; void main() { ink=vec4(0.2,0.7,0.4,1); }'],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    canvas.addEventListener('webglcontextlost', () => { document.querySelector('#fallback').hidden = false; });
    const render = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.setAttribute('data-3d-projected-rect', JSON.stringify([rect.x, rect.y, rect.width, rect.height]));
      const root = document.scrollingElement;
      canvas.dataset.scrollProgress = String(scrollY / (root.scrollHeight - root.clientHeight));
      if (canvas.checkVisibility() && !gl.isContextLost()) gl.drawArrays(gl.TRIANGLES, 0, 3);
      requestAnimationFrame(render);
    };
    render();
    new Worker('/worker.js');
    new WebSocket('__FOREIGN_WEBSOCKET__/blocked-socket');
  </script>
</body>
</html>"#;

fn signed(observation: &RuntimeObservation, options: &VerifyRunOptions) {
    let visual = compute_visual_contract_hash_value(&to_value(&options.contract).unwrap()).unwrap();
    let root = load_public_trust_root(options.trust_root_dir.as_deref()).unwrap();
    // Exercise the actual wire representation after persistence and parsing.
    let value = parse_canonical_json(&serde_json::to_string(observation).unwrap()).unwrap();
    assert_eq!(
        value["observationHash"],
        compute_observation_core_hash_value(&value).unwrap()
    );
    verify_collector_attestation_value(
        &value,
        &visual,
        &options.artifact_hash,
        &root.public_key_pem,
    )
    .unwrap();
    let mut tampered = value;
    tampered["viewports"][0]["clientWidth"] = json!(1);
    assert!(
        verify_collector_attestation_value(
            &tampered,
            &visual,
            &options.artifact_hash,
            &root.public_key_pem
        )
        .is_err()
    );
}

#[tokio::test]
async fn real_headless_chromium_collects_signs_and_reuses_evidence() {
    let executable = discover_chromium_executable(None)
        .expect("Install a local Chromium to run the real CDP integration test");
    let dir = tempfile::tempdir().unwrap();
    let artifact = dir.path().join("artifact");
    fs::create_dir(&artifact).unwrap();
    let foreign = TcpListener::bind("127.0.0.1:0").unwrap();
    foreign.set_nonblocking(true).unwrap();
    let addr = foreign.local_addr().unwrap();
    let fixture = FIXTURE
        .replace("__FOREIGN_ORIGIN__", &format!("http://{addr}"))
        .replace("__FOREIGN_WEBSOCKET__", &format!("ws://{addr}"));
    fs::write(artifact.join("index.html"), &fixture).unwrap();
    fs::write(
        artifact.join("worker.js"),
        format!("fetch('http://{addr}/blocked-worker').catch(() => {{}});"),
    )
    .unwrap();
    let shots = dir.path().join("shots");
    let options = |html: &str, shots_dir: Option<PathBuf>, parent| VerifyRunOptions {
        contract: contract(),
        artifact_dir: artifact.clone(),
        source_dir: None,
        artifact_hash: format!("sha256:{}", sha256_hex(html.as_bytes())),
        trust_root_dir: Some(dir.path().join("trust-root")),
        timeout_ms: None,
        executable_path: Some(executable.clone()),
        include_kit_slider_extremes: true,
        shots_dir,
        selected_probes: Some(vec!["locked-geometry".into(), "visual-composition".into()]),
        base_observation: parent,
    };
    let request = options(&fixture, Some(shots.clone()), None);
    let base = verify_run(options(&fixture, Some(shots.clone()), None))
        .await
        .unwrap();
    assert!(base.ast_audit.passed, "{:?}", base.ast_audit);
    assert!(base.ast_audit.has_reduced_motion_query);
    assert!(base.missing_probes.is_empty(), "{:?}", base.console_errors);
    assert_eq!(
        base.contract_hash,
        hash_canonical_value(&to_value(&request.contract).unwrap())
    );
    assert_eq!(
        base.viewports
            .iter()
            .map(|view| view.viewport)
            .collect::<Vec<_>>(),
        [Viewport::Desktop, Viewport::Tablet, Viewport::Mobile]
    );
    for view in &base.viewports {
        assert!(view.bound_eu_ids.iter().any(|id| id == "scene"));
        assert!(
            view.computed_tokens["--accent"].declared
                && view.computed_tokens["--accent"].referenced
        );
        assert_eq!(view.computed_tokens["--accent"].resolved_value, "navy");
    }
    assert_eq!(base.visual_composition.as_ref().unwrap().len(), 3);
    assert!(
        base.visual_contrast
            .as_ref()
            .unwrap()
            .as_ref()
            .unwrap()
            .checked_nodes
            > 0
    );
    assert_eq!(base.locked_geometry.as_ref().unwrap().len(), 3);
    assert!(
        base.interactions
            .iter()
            .any(|edge| edge.edge_id == "change-state" && edge.passed),
        "{:?}",
        base.interactions
    );
    assert!(
        base.interactions
            .iter()
            .any(|edge| edge.edge_id == "keyboard-focus:toggle" && edge.passed),
        "{:?}",
        base.interactions
    );
    assert!(
        base.console_errors
            .iter()
            .any(|line| line == "fixture replay console")
    );
    assert!(
        base.console_errors
            .iter()
            .any(|line| line.contains("fixture replay exception"))
    );
    let blocked = [
        format!("http://{addr}/blocked.png"),
        format!("http://{addr}/blocked-worker"),
        format!("ws://{addr}/blocked-socket"),
    ];
    for url in blocked {
        assert!(
            base.external_requests_blocked.contains(&url),
            "{url}: {:?}",
            base.external_requests_blocked
        );
    }
    assert_eq!(
        foreign.accept().unwrap_err().kind(),
        std::io::ErrorKind::WouldBlock
    );
    let scroll = base.scroll.as_ref().unwrap();
    assert!(scroll.monotonic && scroll.reached_end);
    assert_eq!(
        scroll
            .samples
            .iter()
            .map(|sample| sample.chapters["intro"])
            .collect::<Vec<_>>(),
        [0.0, 0.25, 0.5, 0.75, 1.0]
    );
    let webgl = base.webgl.as_ref().unwrap();
    assert!(
        webgl.active_contexts >= 1
            && webgl.max_draw_calls_per_frame >= 1
            && webgl.max_triangles_per_frame >= 1
    );
    assert!(
        webgl.paused_when_hidden && webgl.reduced_motion_zeroed,
        "{webgl:?}"
    );
    assert_eq!(webgl.max_dom_sync_drift_px, 0.0);
    assert!(
        webgl.context_lost_fallback_visible && webgl.context_lost_fallback_ms.unwrap() <= 300.0,
        "{webgl:?}"
    );
    assert_eq!(base.kit_probes[0].extremes_tested.len(), 3);
    assert!(
        base.kit_probes[0].extremes_tested.iter().all(|p| p.passed),
        "{:?}",
        base.kit_probes
    );

    let evidence = base.visual_shots.as_ref().unwrap();
    let expected = [
        ("1440_default", 1440, 900),
        ("1440_interactive", 1440, 900),
        ("1440_alt_theme", 1440, 900),
        ("768_tablet", 768, 1024),
        ("390_mobile", 390, 844),
    ];
    assert_eq!(evidence.len(), expected.len());
    for (shot, (label, width, height)) in evidence.iter().zip(expected) {
        assert_eq!(shot.label, label);
        let png = fs::read(shots.join(&shot.file)).unwrap();
        assert_eq!(&png[..8], b"\x89PNG\r\n\x1a\n");
        assert_eq!(sha256_hex(&png), shot.sha256);
        assert_eq!(u32::from_be_bytes(png[16..20].try_into().unwrap()), width);
        assert_eq!(u32::from_be_bytes(png[20..24].try_into().unwrap()), height);
    }
    assert_ne!(evidence[0].sha256, evidence[1].sha256);
    assert_ne!(evidence[0].sha256, evidence[2].sha256);
    let report: Value =
        serde_json::from_slice(&fs::read(shots.join("visual-report.json")).unwrap()).unwrap();
    assert_eq!(report["shots"], to_value(evidence).unwrap());
    assert_eq!(report["controlActivated"], true);
    signed(&base, &request);

    let reused = verify_run(options(&fixture, None, Some(base.clone())))
        .await
        .unwrap();
    assert_eq!(reused.reused_from_observation_hash, base.observation_hash);
    assert_eq!(reused.scroll, base.scroll);
    assert_eq!(reused.webgl, base.webgl);
    assert_eq!(reused.interactions, base.interactions);
    assert_eq!(reused.reused_probes.as_ref().unwrap().len(), 6);
    signed(&reused, &request);

    let shifted = fixture.replace("margin-left: 0px", "margin-left: 8px");
    fs::write(artifact.join("index.html"), &shifted).unwrap();
    let measured = verify_run(options(&shifted, None, Some(base)))
        .await
        .unwrap();
    assert!(measured.reused_from_observation_hash.is_none());
    assert!(measured.scroll.unwrap().reached_end);
    println!(
        "Chromium {}: three viewports, {} blocked requests, five PNGs, signed Tier 2 and Tier 1 observations, geometry drift remeasured",
        measured.env.chromium_version,
        measured.external_requests_blocked.len()
    );
}

#[tokio::test]
async fn repository_flagship_replays_its_declared_edges_in_chromium() {
    let template = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../apps/workbench/templates/v34/flagship-veltrix-revenue");
    let html = fs::read(template.join("template.html")).unwrap();
    let fixture = tempfile::tempdir().unwrap();
    let artifact = fixture.path().join("artifact");
    fs::create_dir(&artifact).unwrap();
    fs::write(artifact.join("index.html"), &html).unwrap();
    let contract: EUContractGraph = serde_json::from_value(
        parse_canonical_json(&fs::read_to_string(template.join("contract.json")).unwrap()).unwrap(),
    )
    .unwrap();
    let make_request = || VerifyRunOptions {
        contract: contract.clone(),
        artifact_dir: artifact.clone(),
        source_dir: Some(template.clone()),
        artifact_hash: format!("sha256:{}", sha256_hex(&html)),
        trust_root_dir: Some(fixture.path().join("trust-root")),
        timeout_ms: None,
        executable_path: None,
        include_kit_slider_extremes: false,
        shots_dir: None,
        selected_probes: None,
        base_observation: None,
    };
    let observation = verify_run(make_request()).await.unwrap();
    assert!(
        observation.ast_audit.passed,
        "{:?}",
        observation.ast_audit.forbidden_patterns_found
    );
    assert!(
        observation.external_requests_blocked.is_empty(),
        "{:?}",
        observation.external_requests_blocked
    );
    assert_eq!(observation.viewports.len(), 3);
    for edge in &contract.edges {
        let replay = observation
            .interactions
            .iter()
            .find(|replay| replay.edge_id == edge.edge_id)
            .unwrap();
        assert!(replay.executed && replay.passed, "{replay:?}");
    }
    signed(&observation, &make_request());
    println!(
        "{}: {} declared edges replayed successfully at desktop with three signed viewport measurements",
        contract.project_id,
        contract.edges.len()
    );
}
