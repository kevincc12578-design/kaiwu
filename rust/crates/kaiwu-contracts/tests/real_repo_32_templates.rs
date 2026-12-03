use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

use kaiwu_contracts::{
    CausalEdgeType, DomainId, EUContractGraph, EULevel, Mutability, SchemaVersion,
    SemanticSeverity, TemplateManifest, WitnessBundle, audit_contract_semantics, canonical_json,
    compute_key_id, find_eu_level_violations, find_raw_eu_display_name_violations,
    load_public_trust_root, parse_canonical_json, verify_witness_bundle_offline_value,
};
use serde_json::{Value, json};

fn templates_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../apps/workbench/templates/v34")
}

fn read_json(path: &Path) -> Value {
    let text =
        fs::read_to_string(path).unwrap_or_else(|error| panic!("{}: {error}", path.display()));
    parse_canonical_json(&text).unwrap_or_else(|error| panic!("{}: {error}", path.display()))
}

fn manifest() -> TemplateManifest {
    let manifest: TemplateManifest =
        serde_json::from_value(read_json(&templates_dir().join("manifest.json"))).unwrap();
    assert_eq!(manifest.count, 32);
    assert_eq!(manifest.templates.len(), 32);
    let ids: BTreeSet<_> = manifest
        .templates
        .iter()
        .map(|entry| &entry.project_id)
        .collect();
    assert_eq!(ids.len(), 32);
    manifest
}

fn public_key() -> String {
    let dir = std::env::home_dir()
        .expect("the real v36 trust root requires a home directory")
        .join(".kaiwu-trust-root/v36");
    let trust_root = load_public_trust_root(Some(&dir)).unwrap_or_else(|error| {
        panic!("real v36 trust root {} is required: {error}", dir.display())
    });
    assert_eq!(
        compute_key_id(&trust_root.public_key_pem),
        "80da72038b31e779"
    );
    assert!(trust_root.private_key_pem.is_none());
    trust_root.public_key_pem
}

fn aurora(file: &str) -> Value {
    read_json(&templates_dir().join("v34-defined-aurora").join(file))
}

#[test]
fn real_contracts_32_of_32_score_100_of_100() {
    for entry in manifest().templates {
        let id = &entry.project_id;
        let original = read_json(&templates_dir().join(id).join("contract.json"));
        let graph: EUContractGraph = serde_json::from_value(original.clone())
            .unwrap_or_else(|error| panic!("{id}: {error}"));
        assert_eq!(&graph.project_id, id);
        graph
            .validate()
            .unwrap_or_else(|errors| panic!("{id}: {errors:?}"));
        assert!(find_eu_level_violations(&graph).is_empty(), "{id}");
        assert!(
            find_raw_eu_display_name_violations(&graph).is_empty(),
            "{id}"
        );
        let audit = audit_contract_semantics(&graph, true);
        assert!(audit.ok && audit.score == 100, "{id}: {audit:?}");
        assert_eq!(
            canonical_json(&original),
            canonical_json(&serde_json::to_value(graph).unwrap()),
            "{id}: typed contract changed the canonical JSON"
        );
    }
    println!("32/32 real template contracts scored 100/100 in strict semantic audit");
}

#[test]
fn real_witnesses_64_of_64_pass_offline_ed25519() {
    let public_key = public_key();
    let mut verified_primary = 0;
    let mut verified_react = 0;
    for entry in manifest().templates {
        let id = &entry.project_id;
        let dir = templates_dir().join(id);
        let original = read_json(&dir.join("witness.json"));
        let contract = read_json(&dir.join("contract.json"));
        assert_eq!(
            canonical_json(&original["contract"]),
            canonical_json(&contract),
            "{id}"
        );
        let summary = verify_witness_bundle_offline_value(&original, &public_key)
            .unwrap_or_else(|error| panic!("{id}: {error}"));
        assert_eq!(&summary.project_id, id);
        assert_eq!(summary.key_id, "80da72038b31e779");
        assert_eq!(summary.primary.witness_id, original["witness"]["witnessId"]);
        let react = summary
            .react
            .unwrap_or_else(|| panic!("{id} lacks a verified React proof"));
        assert_eq!(react.witness_id, original["react"]["witness"]["witnessId"]);
        verified_primary += 1;
        verified_react += 1;

        let typed: WitnessBundle = serde_json::from_value(original.clone())
            .unwrap_or_else(|error| panic!("{id}: {error}"));
        assert_eq!(
            canonical_json(&original),
            canonical_json(&serde_json::to_value(typed).unwrap()),
            "{id}: typed bundle changed the canonical JSON"
        );
    }
    assert_eq!((verified_primary, verified_react), (32, 32));
    println!(
        "64/64 real Ed25519 proofs verified offline (32 primary and 32 React, each with two attestations)"
    );
}

#[test]
fn real_witness_rejects_single_character_tampering() {
    let public_key = public_key();
    let original = aurora("witness.json");
    verify_witness_bundle_offline_value(&original, &public_key).unwrap();
    let cases = [
        ("/contract/title", "contractHash"),
        ("/contract/nodes/0/name", "visualContractHash"),
        ("/artifactHash", "artifactHash"),
        (
            "/observation/collectorAttestation/signature",
            "collector attestation",
        ),
        ("/witness/ruleSetRev", "ruleSetRev"),
        (
            "/witness/witnessAttestation/signature",
            "witness attestation",
        ),
        (
            "/react/witness/witnessAttestation/signature",
            "witness attestation",
        ),
    ];
    for (pointer, expected) in cases {
        let mut modified = original.clone();
        let field = modified.pointer_mut(pointer).unwrap();
        let value = field.as_str().unwrap();
        let last = value.char_indices().next_back().unwrap().0;
        // Flip the first signature character so the encoding is still valid.
        let changed = if pointer.ends_with("/signature") {
            let replacement = if value.starts_with('A') { 'B' } else { 'A' };
            format!("{replacement}{}", &value[1..])
        } else {
            let replacement = if value.ends_with('a') { 'b' } else { 'a' };
            format!("{}{replacement}", &value[..last])
        };
        *field = Value::String(changed);
        let error = verify_witness_bundle_offline_value(&modified, &public_key).unwrap_err();
        assert!(error.to_string().contains(expected), "{pointer}: {error}");
    }
    println!("Single-character tampering rejected in each tested contract and proof field");
}

#[test]
fn typed_bundle_preserves_nested_extensions_and_distinguishes_missing_from_null() {
    let mut original = aurora("witness.json");
    original["newBundleField"] = json!({"probeVersion": [1, null, "v4"]});
    original["contract"]["nodes"][0]["newNodeField"] = Value::Null;
    original["observation"]["viewports"][0]["newProbeField"] = json!({"raw": [0.1, "0.10"]});
    original["observation"]["visualContrast"] = Value::Null;
    original["observation"]["collectorAttestation"]["newAttestationField"] = json!(42);
    original["witness"]["collectorAttestation"]["newAttestationField"] = json!(42);
    original["witness"]["newWitnessField"] = json!({"metadata": null});
    original["react"]["newReactField"] = Value::Null;
    original["react"]["observation"]
        .as_object_mut()
        .unwrap()
        .remove("visualContrast");
    original["react"]["witness"]
        .as_object_mut()
        .unwrap()
        .remove("visualReview");

    let typed: WitnessBundle = serde_json::from_value(original.clone()).unwrap();
    assert_eq!(
        canonical_json(&serde_json::to_value(typed).unwrap()),
        canonical_json(&original)
    );
}

#[test]
fn witness_bundle_can_verify_a_primary_proof_without_a_react_entry() {
    let mut original = aurora("witness.json");
    original.as_object_mut().unwrap().remove("react");
    let public_key = public_key();
    let summary = verify_witness_bundle_offline_value(&original, &public_key).unwrap();
    assert!(summary.react.is_none());
    original["react"] = Value::Null;
    assert!(verify_witness_bundle_offline_value(&original, &public_key).is_err());
}

#[test]
fn semantic_checks_score_as_eight_buckets_with_a_separate_level_cap() {
    let graph: EUContractGraph = serde_json::from_value(aurora("contract.json")).unwrap();
    type Change = fn(&mut EUContractGraph);
    let changes: [(&str, Change); 8] = [
        ("SCHEMA_VERSION", |graph| {
            graph.schema_version = SchemaVersion::V35
        }),
        ("MISSING_VISUAL_DOMAIN", |graph| {
            graph
                .active_domains
                .retain(|domain| *domain != DomainId::Visual)
        }),
        ("MISSING_FLAGSHIP_SEMANTICS", |graph| {
            graph.flagship_semantics = None
        }),
        ("DISALLOWED_LEGACY_NODE_KIND", |graph| {
            graph.nodes[0].node_kind = "region".into()
        }),
        ("MISSING_CONTENT_BRIEF", |graph| {
            graph
                .nodes
                .iter_mut()
                .find(|node| node.rendered && node.mutable != Mutability::Locked)
                .unwrap()
                .content_brief = None;
        }),
        ("MISSING_LOCK_RATIONALE", |graph| {
            graph
                .nodes
                .iter_mut()
                .find(|node| node.mutable == Mutability::Locked)
                .unwrap()
                .content_brief
                .as_mut()
                .unwrap()
                .lock_rationale = None;
        }),
        ("REPLAYABLE_EDGE_COUNT", |graph| {
            for edge in &mut graph.edges {
                edge.replay_plan = None;
            }
        }),
        ("MISSING_RENDER_BUDGET_TIER", |graph| {
            graph
                .nodes
                .iter_mut()
                .filter(|node| node.rendered)
                .filter_map(|node| node.spatial.as_mut())
                .find(|spatial| spatial.render_budget_tier.is_some())
                .unwrap()
                .render_budget_tier = None;
        }),
    ];
    for (code, change) in changes {
        let mut modified = graph.clone();
        change(&mut modified);
        for (strict, severity) in [
            (false, SemanticSeverity::Warning),
            (true, SemanticSeverity::Error),
        ] {
            let audit = audit_contract_semantics(&modified, strict);
            assert_eq!(audit.score, 88, "{code}: {audit:?}");
            assert_eq!(audit.ok, !strict, "{code}: {audit:?}");
            assert_eq!(audit.issues.len(), 1, "{code}: {audit:?}");
            assert_eq!(
                (&audit.issues[0].code[..], audit.issues[0].severity),
                (code, severity)
            );
        }
    }
    let mut wrong_level = graph;
    wrong_level.nodes[0].level = EULevel::L1;
    let audit = audit_contract_semantics(&wrong_level, false);
    assert_eq!(audit.score, 99);
    assert!(!audit.ok);
    assert!(
        audit
            .issues
            .iter()
            .all(|issue| issue.severity == SemanticSeverity::Error)
    );
    assert_eq!(audit.issues[0].path, "nodes.0.level");
    assert_eq!(audit.issues[0].message, "The root EU must have level L0.");
}

#[test]
fn graph_invariants_reject_invalid_links_and_unrendered_slots() {
    let mut graph: EUContractGraph = serde_json::from_value(aurora("contract.json")).unwrap();
    let root = &mut graph.nodes[0];
    root.parent_id = Some("detached".into());
    root.rendered = false;
    root.children_ids.resize(8, String::new());
    root.atom_refs.push("missing-atom".into());
    let atom = graph.atoms.narrative.values_mut().next().unwrap();
    atom.used_by.push("missing-eu".into());
    let transition = graph
        .nodes
        .iter_mut()
        .filter_map(|node| node.fsm.as_mut())
        .find_map(|fsm| fsm.transitions.first_mut())
        .unwrap();
    transition.causal_edge = CausalEdgeType::DrivesScrollProgress;
    graph.edges[0].source_eu_id = "missing-eu".into();
    graph.edges[0].target_eu_id = "missing-eu".into();

    let issues = graph.validate().unwrap_err();
    for fragment in [
        "rootId:",
        "nodes.0.childrenIds:",
        "nodes.0.atomRefs.",
        "atoms.narrative.",
        "causalEdge: Scroll progress",
        "edges.0.sourceEuId:",
        "edges.0.targetEuId:",
        "flagshipSemantics.slotComposition.0.slotEuId:",
    ] {
        assert!(
            issues.iter().any(|issue| issue.contains(fragment)),
            "{fragment}: {issues:?}"
        );
    }
}

#[test]
fn raw_eu_names_match_javascript_whitespace_and_word_boundaries() {
    let mut graph: EUContractGraph = serde_json::from_value(aurora("contract.json")).unwrap();
    graph.nodes[0].name = "\u{feff}\t".into();
    graph.nodes[1].name = "中文eu_L2_toolbar".into();
    graph.nodes[2].name = "x_eu_L2_toolbar".into();
    graph.nodes[3].name = "eu_L２_toolbar".into();
    let violations = find_raw_eu_display_name_violations(&graph);
    let ids: Vec<_> = violations
        .iter()
        .map(|violation| violation.eu_id.as_str())
        .collect();
    assert_eq!(ids, [&graph.nodes[0].id[..], &graph.nodes[1].id[..]]);
}
