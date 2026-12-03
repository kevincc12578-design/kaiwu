use kaiwu_contracts::{
    AdjudicationTier, AdmissionStatus, AssumptionStatus, EUContractGraph, ExtensibleAttestation,
    ScopedProofWitness, TrustRootMaterial, VisualReviewStatus, WitnessBundle,
    compute_observation_core_hash_value, hash_canonical, hash_canonical_value,
    load_or_create_trust_root, parse_canonical_json, sign_payload_value,
};
use kaiwu_kernel::{
    AdmitInput, AssumptionAction, RevisionStore, VerifyWitnessInput, admit, manage_assumptions,
    signoff_visual_review, verify_witness_offline, visual_contract_hash,
};
use serde_json::json;

#[test]
fn a_failed_protected_baseline_is_reproducible_in_a_signed_witness() {
    let directory = tempfile::tempdir().unwrap();
    let root = load_or_create_trust_root(Some(directory.path())).unwrap();
    let bundle = bundle();
    let contract = &bundle.contract;
    let observation = observation_for(&bundle, contract, &root, vec![]);
    let baseline = format!("sha256:{}", "0".repeat(64));
    let mut input = AdmitInput::new(contract, &observation.artifact_hash);
    input.observation = Some(&observation);
    input.trust_root = Some(&root);
    input.expected_base_locked_digest = Some(&baseline);

    let failed = admit(input).unwrap();
    let rule = failed
        .rule_results
        .iter()
        .find(|rule| rule.rule_id == "GN-04")
        .unwrap();
    assert!(rule.detail.contains(&baseline));
    assert_eq!(rule.verdict, kaiwu_contracts::RuleVerdict::Fail);
    assert!(!failed.permissions.as_ref().unwrap().production_export);
    assert!(verify_again(contract, &failed, &observation, &root).ok);
}

fn bundle() -> WitnessBundle {
    serde_json::from_value(
        parse_canonical_json(include_str!(
            "../../../../apps/workbench/templates/v34/v34-defined-aurora/witness.json"
        ))
        .unwrap(),
    )
    .unwrap()
}

fn observation_for(
    bundle: &WitnessBundle,
    contract: &EUContractGraph,
    root: &TrustRootMaterial,
    console_errors: Vec<String>,
) -> kaiwu_contracts::RuntimeObservation {
    let mut obs = bundle.observation.clone().flatten().unwrap();
    obs.contract_hash = hash_canonical(contract).unwrap();
    obs.console_errors = console_errors;
    sign_observation(&mut obs, contract, root);
    obs
}

fn sign_observation(
    obs: &mut kaiwu_contracts::RuntimeObservation,
    contract: &EUContractGraph,
    root: &TrustRootMaterial,
) {
    let hash = compute_observation_core_hash_value(&serde_json::to_value(&*obs).unwrap()).unwrap();
    obs.observation_hash = Some(Some(hash.clone()));
    let payload = json!({
        "observationId": obs.observation_id,
        "observationHash": hash,
        "visualContractHash": visual_contract_hash(contract).unwrap(),
        "artifactHash": obs.artifact_hash, "verifierRev": obs.verifier_rev, "observedAt": obs.observed_at,
    });
    let attestation = sign_payload_value(&payload, root, &obs.observed_at).unwrap();
    obs.collector_attestation = Some(Some(ExtensibleAttestation {
        attestation,
        extensions: Default::default(),
    }));
}

fn admit_again(
    contract: &EUContractGraph,
    observation: &kaiwu_contracts::RuntimeObservation,
    root: &TrustRootMaterial,
) -> ScopedProofWitness {
    let mut input = AdmitInput::new(contract, &observation.artifact_hash);
    input.observation = Some(observation);
    input.trust_root = Some(root);
    admit(input).unwrap()
}

fn verify_again(
    contract: &EUContractGraph,
    witness: &ScopedProofWitness,
    observation: &kaiwu_contracts::RuntimeObservation,
    root: &TrustRootMaterial,
) -> kaiwu_kernel::VerifyWitnessReport {
    verify_witness_offline(VerifyWitnessInput {
        witness,
        contract,
        artifact_hash: &observation.artifact_hash,
        public_key_pem: &root.public_key_pem,
        expected_policy_id: witness.policy_id,
        observation: Some(observation),
    })
}

#[test]
fn assumptions_and_review_readjudicate_one_cached_observation_and_flip_export_permissions() {
    let directory = tempfile::tempdir().unwrap();
    let root = load_or_create_trust_root(Some(&directory.path().join("key"))).unwrap();
    let store = RevisionStore::new(directory.path().join(".kaiwu-data"));
    let bundle = bundle();
    let mut contract = bundle.contract.clone();
    contract.assumptions.push(serde_json::from_value(json!({
        "assumptionId": "manual-check", "euId": contract.nodes[1].id, "title": "Manual evidence check",
        "category": "scope_boundary", "assumedValue": "Ready", "evidenceGap": "Signoff still open",
        "boundRuleId": "GN-03", "status": "open", "confirmedAt": null, "boundSnapshotRev": contract.revision,
    })).unwrap());
    let id = &contract.project_id;
    let observation = observation_for(&bundle, &contract, &root, vec![]);
    let witness = admit_again(&contract, &observation, &root);

    store.save_contract_atomic(&contract, None).unwrap();
    let missing = signoff_visual_review(
        &store,
        id,
        &contract.revision,
        VisualReviewStatus::SignedOff,
        "reviewer",
        None,
        &[],
        &root,
    )
    .unwrap_err();
    assert_eq!(missing.code, "VISUAL_REVIEW_REQUIRES_WITNESS");
    let saved = store.save_observation_atomic(id, &observation).unwrap();
    assert_eq!(
        saved.path.file_name().unwrap().to_str().unwrap(),
        format!(
            "obs-{}.json",
            saved.observation_hash.strip_prefix("sha256:").unwrap()
        )
    );
    store.save_witness_atomic(&witness).unwrap();
    assert_eq!(witness.admission, AdmissionStatus::Provisional);
    assert!(!witness.permissions.as_ref().unwrap().production_export);

    let confirmed = manage_assumptions(
        &store,
        id,
        &contract.revision,
        AssumptionAction::Confirm,
        Some("manual-check"),
        &root,
    )
    .unwrap();
    let confirmed_witness = confirmed.witness.as_ref().unwrap();
    assert_eq!(
        confirmed.contract.assumptions[0].status,
        AssumptionStatus::Confirmed
    );
    assert_ne!(confirmed.contract.revision, contract.revision);
    assert_eq!(
        confirmed_witness.adjudication_tier,
        Some(AdjudicationTier::Tier0Readjudicate)
    );
    assert_eq!(
        confirmed_witness.reused_observation_from_rev,
        Some(Some(contract.revision.clone()))
    );
    assert!(
        confirmed_witness
            .permissions
            .as_ref()
            .unwrap()
            .production_export
    );
    assert!(verify_again(&confirmed.contract, confirmed_witness, &observation, &root).ok);
    let stale = signoff_visual_review(
        &store,
        id,
        &contract.revision,
        VisualReviewStatus::SignedOff,
        "reviewer",
        None,
        &[],
        &root,
    )
    .unwrap_err();
    assert_eq!(stale.code, "REVISION_CONFLICT");

    let rejected = signoff_visual_review(
        &store,
        id,
        &confirmed.contract.revision,
        VisualReviewStatus::Rejected,
        "reviewer",
        Some("Review completed"),
        &["1440x900".into()],
        &root,
    )
    .unwrap();
    assert_eq!(rejected.contract.revision, confirmed.contract.revision);
    let rejected_witness = rejected.witness.as_ref().unwrap();
    assert_eq!(rejected_witness.visual, Some(VisualReviewStatus::Rejected));
    assert!(
        !rejected_witness
            .permissions
            .as_ref()
            .unwrap()
            .production_export
    );
    assert!(rejected_witness.permissions.as_ref().unwrap().staging_share);
    assert!(verify_again(&rejected.contract, rejected_witness, &observation, &root).ok);

    let approved = signoff_visual_review(
        &store,
        id,
        &confirmed.contract.revision,
        VisualReviewStatus::SignedOff,
        "reviewer",
        None,
        &["1440x900".into()],
        &root,
    )
    .unwrap();
    assert!(
        approved
            .witness
            .as_ref()
            .unwrap()
            .permissions
            .as_ref()
            .unwrap()
            .production_export
    );
    assert_eq!(store.get_latest(id).unwrap().unwrap(), approved);

    let reset = manage_assumptions(
        &store,
        id,
        &confirmed.contract.revision,
        AssumptionAction::Reset,
        None,
        &root,
    )
    .unwrap();
    assert_eq!(reset.contract.assumptions[0].status, AssumptionStatus::Open);
    assert!(
        !reset
            .witness
            .unwrap()
            .permissions
            .unwrap()
            .production_export
    );
    assert_eq!(store.list_summaries().unwrap()[0].open_assumptions, 1);
    let reconfirmed = manage_assumptions(
        &store,
        id,
        &reset.contract.revision,
        AssumptionAction::ConfirmAll,
        None,
        &root,
    )
    .unwrap();
    assert!(
        reconfirmed
            .witness
            .unwrap()
            .permissions
            .unwrap()
            .production_export
    );
    assert_eq!(
        std::fs::read_dir(saved.path.parent().unwrap())
            .unwrap()
            .count(),
        1
    );
}

#[test]
fn an_authentic_signature_cannot_override_recomputed_rules_or_grant_export() {
    let directory = tempfile::tempdir().unwrap();
    let root = load_or_create_trust_root(Some(directory.path())).unwrap();
    let bundle = bundle();
    let contract = &bundle.contract;
    let good = observation_for(&bundle, contract, &root, vec![]);
    let failing = observation_for(&bundle, contract, &root, vec!["fixture error".into()]);
    let pass = admit_again(contract, &good, &root);
    let mut forged = admit_again(contract, &failing, &root);
    assert!(!forged.permissions.as_ref().unwrap().preview);
    forged.rule_results = pass.rule_results;
    forged.summary = pass.summary;
    forged.permissions = pass.permissions;
    forged.engineering = pass.engineering;
    forged.admission = pass.admission;

    let mut core = serde_json::to_value(&forged).unwrap();
    let fields = core.as_object_mut().unwrap();
    fields.remove("witnessId");
    fields.remove("witnessAttestation");
    let payload = json!({ "observationHash": core["observationHash"], "witnessCore": core });
    forged.witness_id = hash_canonical_value(&payload);
    let attestation = sign_payload_value(&payload, &root, "2026-12-03T00:00:00.000Z").unwrap();
    forged.witness_attestation = Some(Some(ExtensibleAttestation {
        attestation,
        extensions: Default::default(),
    }));

    let report = verify_again(contract, &forged, &failing, &root);
    assert!(!report.ok);
    assert!(!report.permissions.preview && !report.permissions.production_export);
    assert!(
        report
            .errors
            .iter()
            .any(|error| error.code == "RULE_RESULT_MISMATCH" && error.detail.contains("GN-05"))
    );
    assert!(
        report
            .errors
            .iter()
            .any(|error| error.code == "VERDICT_OR_PERMISSION_MISMATCH")
    );
    assert!(
        !report
            .errors
            .iter()
            .any(|error| error.code.contains("SIGNATURE"))
    );
}

#[test]
fn tier_one_can_reuse_signed_replays_without_gaining_production_export() {
    let directory = tempfile::tempdir().unwrap();
    let root = load_or_create_trust_root(Some(directory.path())).unwrap();
    let bundle = bundle();
    let contract = &bundle.contract;
    let mut partial = observation_for(&bundle, contract, &root, vec![]);
    let parent = partial.observation_hash.clone();
    partial.observation_id.push_str("-tier1");
    partial
        .executed_probes
        .retain(|probe| probe != "fsm-replay");
    partial.reused_probes = Some(vec!["fsm-replay".into()]);
    partial.reused_from_observation_hash = parent.clone();
    sign_observation(&mut partial, contract, &root);
    let mut input = AdmitInput::new(contract, &partial.artifact_hash);
    input.observation = Some(&partial);
    input.trust_root = Some(&root);
    input.adjudication_tier = AdjudicationTier::Tier1Partial;
    let witness = admit(input).unwrap();
    assert_eq!(witness.admission, AdmissionStatus::Provisional);
    let permissions = witness.permissions.as_ref().unwrap();
    assert!(permissions.preview && permissions.staging_share && !permissions.production_export);
    assert_eq!(witness.parent_observation_hash, parent);
    assert!(verify_again(contract, &witness, &partial, &root).ok);

    let mut wrong_key = witness;
    wrong_key
        .witness_attestation
        .as_mut()
        .unwrap()
        .as_mut()
        .unwrap()
        .attestation
        .key_id = "falsified-key-id".into();
    let verified = verify_again(contract, &wrong_key, &partial, &root);
    assert!(!verified.ok);
    assert!(
        verified
            .errors
            .iter()
            .any(|error| error.code == "INVALID_WITNESS_SIGNATURE")
    );
    assert!(
        verified
            .errors
            .iter()
            .any(|error| error.code == "INVALID_COLLECTOR_SIGNATURE")
    );
}

#[test]
fn lift_turns_missing_partitions_and_mandatory_obligations_into_release_boundaries() {
    let mut graph = bundle().contract;
    let node = &mut graph.nodes[1];
    node.epistemic
        .lineage
        .source_refs
        .push("manifest#observed".into());
    let target_role = node.role.clone();
    let manifest = serde_json::from_value(json!({
        "manifestId": "manifest", "modality": "web",
        "sourceHash": "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "frozenAt": "2026-12-03T00:00:00.000Z",
        "partitions": [
            {"partitionId": "observed", "label": "Observed", "anchor": "fixture:observed", "required": true},
            {"partitionId": "missing", "label": "Missing", "anchor": "fixture:missing", "required": true},
        ],
        "obligations": [
            {"obligationId": "valid-rule", "ruleId": "UI-01", "targetRole": target_role, "mandatory": true},
            {"obligationId": "absent-role", "ruleId": "UI-02", "targetRole": "missing-role", "mandatory": true},
            {"obligationId": "optional-role", "ruleId": "UI-02", "targetRole": "missing-role", "mandatory": false},
        ],
    })).unwrap();
    let lifted = kaiwu_kernel::lift_contract(&manifest, &graph).unwrap();
    assert_eq!(lifted.coverage.covered_partition_ids, ["observed"]);
    assert_eq!(lifted.coverage.uncovered_partition_ids, ["missing"]);
    assert_eq!(lifted.coverage.fulfilled_obligation_ids, ["valid-rule"]);
    assert_eq!(lifted.obligations_missing, ["absent-role"]);
    assert!(
        lifted.contract.nodes[1]
            .assertions
            .iter()
            .any(|assertion| assertion.rule_id == "UI-01")
    );
    assert!(
        lifted
            .contract
            .unresolved_regions
            .iter()
            .any(|region| region.region_id == "coverage:manifest#missing" && region.blocks_release)
    );
}
