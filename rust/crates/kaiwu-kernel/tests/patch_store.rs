use std::{
    fs,
    time::{Duration, Instant},
};

use kaiwu_contracts::{
    ChangeInputEU, EUContractGraph, Mutability, parse_canonical_json, sha256_hex,
};
use kaiwu_kernel::{PatchCircuitBreaker, RevisionStore, apply_patch};
use serde_json::{Value, json};

#[test]
fn locked_geometry_reports_rect_style_availability_and_missing_measurements() {
    let snapshot = |viewport: &str| -> kaiwu_contracts::LockedGeometrySnapshot {
        serde_json::from_value(json!({
            "viewport": viewport, "docWidth": 1440, "docHeight": 900, "scrollAnchors": [],
            "proxies": [], "sentinelDigest": "baseline",
            "lockedNodes": [{
                "euId": "locked", "rect": {"x": 3, "y": 5, "width": 20, "height": 10},
                "styleSignature": "baseline", "hitTestable": true,
            }]
        }))
        .unwrap()
    };
    let baseline = [
        snapshot("1440x900"),
        snapshot("768x1024"),
        snapshot("390x844"),
    ];
    let mut candidate = baseline[..2].to_vec();
    let modified = &mut candidate[0].locked_nodes[0];
    modified.rect.height -= 1.25;
    modified.style_signature = "different".into();
    modified.hit_testable = false;
    let incomplete = kaiwu_kernel::compare_locked_geometry(None, Some(&candidate)).unwrap_err();
    assert_eq!(incomplete.code, "LOCKED_GEOMETRY_UNVERIFIED");
    let drift =
        kaiwu_kernel::compare_locked_geometry(Some(&baseline), Some(&candidate)).unwrap_err();
    assert_eq!(drift.code, "LOCKED_GEOMETRY_DRIFT");
    let details = drift.details.unwrap();
    assert_eq!(details["maxDriftPx"], 1.25);
    let codes = details["drifts"]
        .as_array()
        .unwrap()
        .iter()
        .map(|drift| drift["code"].as_str().unwrap());
    assert!(codes.eq([
        "LOCKED_RECT_DRIFT",
        "LOCKED_STYLE_DRIFT",
        "LOCKED_OCCLUDED",
        "LOCKED_MISSING"
    ]));
    assert!(kaiwu_kernel::compare_locked_geometry(Some(&baseline), Some(&baseline)).is_ok());
}

fn base_contract() -> EUContractGraph {
    serde_json::from_value(
        parse_canonical_json(include_str!(
            "../../../../apps/workbench/templates/v34/v34-defined-aurora/contract.json"
        ))
        .unwrap(),
    )
    .unwrap()
}

fn style_change(contract: &EUContractGraph, target: &str, css: &str) -> ChangeInputEU {
    serde_json::from_value(json!({
        "projectId": contract.project_id, "expectedBaseRevision": contract.revision,
        "writeSet": [target], "impactRefs": [], "advisoryReferences": [],
        "nodePatches": [], "atomPatches": [], "stylePatches": [{ "targetEuId": target, "css": css }]
    }))
    .unwrap()
}

#[test]
fn protects_locked_nodes_and_scope_and_halts_repeated_css_rejections() {
    let mut contract = base_contract();
    let target = contract.nodes[1].id.clone();
    contract.nodes[1].mutable = Mutability::Locked;
    let mut breaker = PatchCircuitBreaker::new(&contract);
    let change = style_change(&contract, &target, ":scope { position: fixed; }");
    let first = apply_patch(&contract, &change, &mut breaker).unwrap_err();
    assert_eq!(first.code, "STYLE_PATCH_FORBIDDEN");
    let second = apply_patch(&contract, &change, &mut breaker).unwrap_err();
    assert_eq!(second.code, "CIRCUIT_BREAKER_REPEATED_SIGNATURE");
    assert_eq!(
        breaker.last_passed_revision.as_deref(),
        Some(contract.revision.as_str())
    );

    contract.nodes[1].mutable = Mutability::Open;
    let mut breaker = PatchCircuitBreaker::new(&contract);
    let change = style_change(
        &contract,
        &target,
        ".card { color: red ! /* gap */ important; }",
    );
    let error = apply_patch(&contract, &change, &mut breaker).unwrap_err();
    assert_eq!(error.code, "STYLE_PATCH_FORBIDDEN");
    assert!(error.message.contains("FORBIDDEN_IMPORTANT"));
}

#[test]
fn publishes_the_node_store_snapshot_and_cumulative_content_addressed_css() {
    let directory = tempfile::tempdir().unwrap();
    let store = RevisionStore::new(directory.path());
    let mut base = base_contract();
    base.nodes[1].mutable = Mutability::Open;
    let target = base.nodes[1].id.clone();
    store.save_contract_atomic(&base, None).unwrap();
    let mut breaker = PatchCircuitBreaker::new(&base);
    let change = style_change(&base, &target, ".card { color: blue; }");
    let patch = apply_patch(&base, &change, &mut breaker).unwrap();
    let css = patch.scoped_patch_css.as_ref().unwrap();
    assert_eq!(
        css,
        &format!(
            "@layer patch-eu {{\n@scope ([data-eu-id=\"{target}\"]) to ([data-eu-mutable=\"LOCKED\"]) {{\n.card{{color:blue}}\n}}\n}}"
        )
    );
    let next = store.save_patch_atomic(&patch).unwrap();
    let evidence = &next.atoms.evidence["kaiwu-workbench-scoped-css"];
    assert_eq!(evidence.source_ref, "workbench:scoped-css");
    assert_eq!(
        patch.scoped_patch_digest.as_deref(),
        Some(evidence.digest.as_str())
    );
    let expected_css = directory.path().join(".scoped-css").join(format!(
        "{}.css",
        evidence.digest.strip_prefix("sha256:").unwrap()
    ));
    assert_eq!(fs::read_to_string(expected_css).unwrap(), *css);
    assert_eq!(
        store.read_contract_scoped_css(&next).unwrap().as_deref(),
        Some(css.as_str())
    );

    let change = style_change(&next, &target, ".card { color: red; }");
    let second = apply_patch(&next, &change, &mut breaker).unwrap();
    let latest = store.save_patch_atomic(&second).unwrap();
    assert_eq!(
        store.read_contract_scoped_css(&latest).unwrap().unwrap(),
        format!("{css}\n{}", second.scoped_patch_css.unwrap())
    );
    let project = directory.path().join(&base.project_id);
    let snapshot = project
        .join("revisions")
        .join(format!("{}.json", sha256_hex(latest.revision.as_bytes())));
    let raw: Value = serde_json::from_slice(&fs::read(snapshot).unwrap()).unwrap();
    assert_eq!(raw["baseRevision"], next.revision);
    assert_eq!(raw["contract"]["revision"], latest.revision);
    assert_eq!(
        store
            .get_latest(&base.project_id)
            .unwrap()
            .unwrap()
            .contract,
        latest
    );
    assert!(!project.join(".write-lock").exists());
}

#[test]
fn project_lock_times_out_and_releases_for_the_next_writer() {
    let directory = tempfile::tempdir().unwrap();
    let store = RevisionStore::new(directory.path());
    let contract = base_contract();
    let guard = store.lock_project(&contract.project_id).unwrap();
    let started = Instant::now();
    let result = store.save_contract_atomic(&contract, None);
    assert_eq!(result.unwrap_err().code, "WRITE_LOCK_TIMEOUT");
    assert!(started.elapsed() >= Duration::from_secs(5));
    assert!(store.get_latest(&contract.project_id).unwrap().is_none());
    drop(guard);
    assert_eq!(
        store.save_contract_atomic(&contract, None).unwrap(),
        contract.revision
    );
}

#[test]
fn concurrent_writers_cannot_both_commit_against_the_same_base() {
    let directory = tempfile::tempdir().unwrap();
    let store = RevisionStore::new(directory.path());
    let base = base_contract();
    store.save_contract_atomic(&base, None).unwrap();
    let mut first = base.clone();
    first.revision = "first-candidate".into();
    let mut second = base.clone();
    second.revision = "second-candidate".into();
    let barrier = std::sync::Barrier::new(3);
    let (first, second) = std::thread::scope(|scope| {
        let first = scope.spawn(|| {
            barrier.wait();
            store.save_contract_atomic(&first, Some(&base.revision))
        });
        let second = scope.spawn(|| {
            barrier.wait();
            store.save_contract_atomic(&second, Some(&base.revision))
        });
        barrier.wait();
        let observed = store.get_latest(&base.project_id).unwrap().unwrap();
        assert!(
            [
                "first-candidate",
                "second-candidate",
                base.revision.as_str()
            ]
            .contains(&observed.contract.revision.as_str())
        );
        (first.join().unwrap(), second.join().unwrap())
    });
    let (winner, loser) = match (first, second) {
        (Ok(winner), Err(loser)) | (Err(loser), Ok(winner)) => (winner, loser),
        pair => panic!("expected one success and one conflict: {pair:?}"),
    };
    assert_eq!(loser.code, "REVISION_CONFLICT");
    assert_eq!(
        store
            .get_latest(&base.project_id)
            .unwrap()
            .unwrap()
            .contract
            .revision,
        winner
    );
}

#[test]
fn reclaims_an_expired_node_store_owner_marker() {
    let directory = tempfile::tempdir().unwrap();
    let store = RevisionStore::new(directory.path());
    let contract = base_contract();
    let project = directory.path().join(&contract.project_id);
    let lock = project.join(".write-lock");
    fs::create_dir_all(&lock).unwrap();
    let owner = lock.join(".write-lock-Expired1.owner");
    let timestamp = std::time::SystemTime::now() - Duration::from_secs(31);
    fs::File::create(&owner)
        .unwrap()
        .set_modified(timestamp)
        .unwrap();
    let mut options = fs::OpenOptions::new();
    options.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        // FILE_WRITE_ATTRIBUTES and FILE_FLAG_BACKUP_SEMANTICS permit setting a directory mtime.
        options.access_mode(0x100).custom_flags(0x0200_0000);
    }
    options
        .open(&lock)
        .unwrap()
        .set_modified(timestamp)
        .unwrap();

    store.save_contract_atomic(&contract, None).unwrap();
    assert!(!lock.exists());
}

#[test]
fn rejects_a_scoped_css_sidecar_whose_bytes_no_longer_match() {
    let directory = tempfile::tempdir().unwrap();
    let store = RevisionStore::new(directory.path());
    let digest = store.write_scoped_css(".card{color:blue}").unwrap();
    let hex = digest.strip_prefix("sha256:").unwrap();
    fs::write(
        directory
            .path()
            .join(".scoped-css")
            .join(format!("{hex}.css")),
        ".card{color:red}",
    )
    .unwrap();

    assert_eq!(
        store.read_scoped_css(&digest).unwrap_err().code,
        "SCOPED_CSS_DIGEST_MISMATCH"
    );
    assert_eq!(
        store
            .write_scoped_css(".card{color:blue}")
            .unwrap_err()
            .code,
        "SCOPED_CSS_DIGEST_MISMATCH"
    );
}

#[test]
fn scoped_styles_reject_global_mutability_and_escaped_forbidden_syntax() {
    let mut graph = base_contract();
    graph.nodes[1].mutable = Mutability::Open;
    let target = &graph.nodes[1].id;
    for (stylesheet, violation) in [
        (
            r".outer { & > b\6f dy { color: red; } }",
            "FORBIDDEN_GLOBAL_SELECTOR",
        ),
        (
            r".card { color: red ! \69 mportant; }",
            "FORBIDDEN_IMPORTANT",
        ),
        (
            r".card { --\6b w-accent: red; }",
            "FORBIDDEN_SHARED_TOKEN_OVERRIDE",
        ),
        (
            r".card { background: u\72 l(//example.invalid/bg); }",
            "FORBIDDEN_EXTERNAL_URL",
        ),
        (
            r#"[data-eu-id="outside"] { inset: 0; }"#,
            "FORBIDDEN_GLOBAL_SELECTOR",
        ),
        (
            r#"[data-eu-mutable="LOCKED"] { inset: 0; }"#,
            "LOCKED_TARGET",
        ),
        (
            r#".card { content: "</style>"; }"#,
            "FORBIDDEN_SCRIPT_INJECTION",
        ),
        (
            "@layer anywhere { .card { color: red; } }",
            "FORBIDDEN_AT_RULE",
        ),
    ] {
        let error =
            kaiwu_kernel::audit_and_scope_style_patch(&graph, target, stylesheet).unwrap_err();
        assert_eq!(error.code, "STYLE_PATCH_FORBIDDEN");
        assert!(error.message.contains(violation), "{stylesheet:?}: {error}");
    }
    let css = kaiwu_kernel::audit_and_scope_style_patch(&graph, target,
        r#"/*! not a rule </style> */ @keyframes reveal { to { opacity: 1; } }
           @media (min-width: 20px) { .card { animation: 2s ease reveal; animation-name: reveal,other; content: "reveal"; } }"#,
    ).unwrap();
    let name = css
        .split_once("@keyframes ")
        .unwrap()
        .1
        .split_once('{')
        .unwrap()
        .0;
    assert!(name.starts_with("reveal_"));
    assert!(css.contains(&format!("animation:2s ease {name}")));
    assert!(css.contains(&format!("animation-name:{name},other")));
    assert!(css.contains(r#"content:"reveal""#));
}

#[test]
fn patches_protect_node_atom_and_assertion_writes_and_reject_implicit_changes_outside_scope() {
    let mut graph = base_contract();
    let id = graph.nodes[1].id.clone();
    let template = |graph: &EUContractGraph,
                    write_set: &[&str],
                    node_patches: Value|
     -> ChangeInputEU {
        serde_json::from_value(json!({
            "projectId": graph.project_id, "expectedBaseRevision": graph.revision, "writeSet": write_set,
            "advisoryReferences": [], "impactRefs": [], "atomPatches": [], "nodePatches": node_patches,
        })).unwrap()
    };
    let update = json!([{ "op": "update", "nodeId": id, "partial": {"name": "Updated name"} }]);
    graph.nodes[1].mutable = Mutability::Locked;
    let change = template(&graph, &[&id], update.clone());
    assert_eq!(
        apply_patch(&graph, &change, &mut PatchCircuitBreaker::new(&graph))
            .unwrap_err()
            .code,
        "LOCKED_NODE_VIOLATION"
    );

    graph.nodes[1].mutable = Mutability::Open;
    graph.opaque_artifact_refs.push(id.clone());
    let change = template(&graph, &[&id], update.clone());
    assert_eq!(
        apply_patch(&graph, &change, &mut PatchCircuitBreaker::new(&graph))
            .unwrap_err()
            .code,
        "OPAQUE_REGION_VIOLATION"
    );
    graph.opaque_artifact_refs.pop();
    let change = template(&graph, &[], update);
    assert_eq!(
        apply_patch(&graph, &change, &mut PatchCircuitBreaker::new(&graph))
            .unwrap_err()
            .code,
        "WRITE_SET_OUT_OF_BOUNDS"
    );

    let tamper = json!([{ "op": "update", "nodeId": id, "partial": {"assertions": []} }]);
    let change = template(&graph, &[&id], tamper);
    assert_eq!(
        apply_patch(&graph, &change, &mut PatchCircuitBreaker::new(&graph))
            .unwrap_err()
            .code,
        "ASSERTION_TAMPER_FORBIDDEN"
    );

    let new_id = "new-test-unit";
    graph.nodes[0].mutable = Mutability::Open;
    let mut child = graph.nodes[1].clone();
    child.id = new_id.into();
    child.children_ids.clear();
    child.atom_refs.clear();
    let add = json!([{ "op": "add", "nodeId": new_id, "node": child }]);
    let change = template(&graph, &[new_id], add);
    let error = apply_patch(&graph, &change, &mut PatchCircuitBreaker::new(&graph)).unwrap_err();
    assert_eq!(error.code, "WRITE_SET_OUT_OF_BOUNDS");
    assert!(error.message.contains("parent"));
}

#[test]
fn breaker_halts_at_three_distinct_patch_failures() {
    let mut graph = base_contract();
    graph.nodes[1].mutable = Mutability::Open;
    let target = &graph.nodes[1].id;
    let mut breaker = PatchCircuitBreaker::new(&graph);
    let css = style_change(&graph, target, ":root { color:red }");
    assert_eq!(
        apply_patch(&graph, &css, &mut breaker).unwrap_err().code,
        "STYLE_PATCH_FORBIDDEN"
    );

    let mut out_of_scope = style_change(&graph, target, ".card { color:red }");
    out_of_scope.write_set.clear();
    assert_eq!(
        apply_patch(&graph, &out_of_scope, &mut breaker)
            .unwrap_err()
            .code,
        "WRITE_SET_OUT_OF_BOUNDS"
    );

    let mut opaque = style_change(&graph, target, ".card { color:red }");
    opaque
        .extensions
        .insert("opaqueArtifactRefs".into(), Value::Null);
    let third = apply_patch(&graph, &opaque, &mut breaker).unwrap_err();
    assert_eq!(third.code, "CIRCUIT_BREAKER_MAX_ROUNDS");
    assert_eq!(third.details.unwrap()["rollbackRevision"], graph.revision);
}
