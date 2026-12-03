use kaiwu_contracts::{
    AdjudicationTier, AdmissionStatus, BaseObservationTier, EUContractGraph, EngineeringVerdict,
    KaiwuPermissions, KaiwuPolicy, PolicyId, RuleEvaluationResult, RuleVerdict, RuntimeObservation,
    SchemaVersion, ScopedProofWitness, VisualReviewStatus, WitnessCoverage, WitnessRuleSummary,
    compute_key_id, compute_observation_core_hash_value, compute_visual_contract_hash_value,
    hash_canonical, hash_canonical_value, load_kaiwu_policy, verify_collector_attestation_value,
    verify_payload_signature,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::{
    KernelError,
    model::{confirmed_at_revision, matching_review, nullable, observation_matches_tier, unique},
    rules::{active_rule_ids, compute_rule_set_rev, evaluate_rules, protected_baseline_for_proof},
};

use super::admit::{observation_for_evaluation, valid_review};

pub struct VerifyWitnessInput<'a> {
    pub witness: &'a ScopedProofWitness,
    pub contract: &'a EUContractGraph,
    pub artifact_hash: &'a str,
    pub public_key_pem: &'a str,
    pub expected_policy_id: Option<PolicyId>,
    pub observation: Option<&'a RuntimeObservation>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VerifyWitnessFailure {
    pub code: String,
    pub detail: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VerifyWitnessReport {
    pub ok: bool,
    pub errors: Vec<VerifyWitnessFailure>,
    pub witness_id: String,
    pub trust_root_key_id: String,
    pub admission: AdmissionStatus,
    pub permissions: KaiwuPermissions,
}

struct Checks {
    errors: Vec<VerifyWitnessFailure>,
}

impl Checks {
    fn require(&mut self, condition: bool, code: &str, detail: impl Into<String>) {
        if !condition {
            self.errors.push(VerifyWitnessFailure {
                code: code.into(),
                detail: detail.into(),
            });
        }
    }
}

pub fn verify_witness_offline(input: VerifyWitnessInput<'_>) -> VerifyWitnessReport {
    let witness = input.witness;
    let mut checks = Checks { errors: Vec::new() };
    if let Err(error) = verify(&input, &mut checks) {
        checks.require(false, "SCHEMA_INVALID", error.to_string());
    }
    let ok = checks.errors.is_empty();
    VerifyWitnessReport {
        ok,
        errors: checks.errors,
        witness_id: witness.witness_id.clone(),
        trust_root_key_id: compute_key_id(input.public_key_pem),
        admission: if ok {
            witness.admission
        } else {
            AdmissionStatus::Blocked
        },
        permissions: if ok {
            witness
                .permissions
                .clone()
                .unwrap_or_else(blocked_permissions)
        } else {
            blocked_permissions()
        },
    }
}

fn verify(input: &VerifyWitnessInput<'_>, checks: &mut Checks) -> Result<(), KernelError> {
    let VerifyWitnessInput {
        witness,
        contract,
        artifact_hash,
        public_key_pem,
        expected_policy_id,
        observation,
    } = *input;
    if witness.schema_version != SchemaVersion::V36
        || nullable(&witness.visual_review).is_some_and(|review| !valid_review(review))
        || contract.validate().is_err()
    {
        checks.require(
            false,
            "SCHEMA_INVALID",
            "Expected a valid v3.6 witness and EU contract.",
        );
        return Ok(());
    }
    let contract_value = serde_json::to_value(contract)?;
    let contract_hash = hash_canonical_value(&contract_value);
    let visual_hash = compute_visual_contract_hash_value(&contract_value)?;
    checks.require(
        witness.project_id == contract.project_id,
        "PROJECT_MISMATCH",
        "Witness belongs to another project.",
    );
    checks.require(
        witness.snapshot_revision == contract.revision,
        "REVISION_MISMATCH",
        "Witness revision does not match the snapshot.",
    );
    checks.require(
        witness.contract_hash == contract_hash,
        "CONTRACT_HASH_MISMATCH",
        "The contract has changed.",
    );
    checks.require(
        witness.visual_contract_hash.as_deref() == Some(&visual_hash),
        "VISUAL_CONTRACT_HASH_MISMATCH",
        "The visual contract has changed.",
    );
    checks.require(
        witness.artifact_hash == artifact_hash,
        "ARTIFACT_HASH_MISMATCH",
        "Witness belongs to another artifact.",
    );
    checks.require(
        witness.assumption_rev == hash_canonical(&contract.assumptions)?,
        "ASSUMPTION_REV_MISMATCH",
        "The assumption ledger has changed.",
    );

    let policy_id = witness.policy_id.unwrap_or_default();
    let policy = load_kaiwu_policy(policy_id)?;
    let active = active_rule_ids(contract);
    let rule_ids: Vec<_> = active.iter().map(String::as_str).collect();
    checks.require(
        expected_policy_id.is_none_or(|id| id == policy_id)
            && witness.rule_set_rev == compute_rule_set_rev(&rule_ids, &policy)?,
        "POLICY_MISMATCH",
        "Witness policy or rule-set revision differs.",
    );

    let tier = witness.adjudication_tier.unwrap_or_default();
    let reuse = tier == AdjudicationTier::Tier0Readjudicate;
    let source_revision = nullable(&witness.reused_observation_from_rev);
    let source_is_current = source_revision == Some(&contract.revision);
    let valid_reuse = if reuse {
        source_revision.is_some_and(|rev| !rev.is_empty())
            && (!source_is_current
                || (observation.is_some_and(|obs| obs.contract_hash == contract_hash)
                    && matching_review(
                        nullable(&witness.visual_review),
                        artifact_hash,
                        &visual_hash,
                    )
                    .is_some()))
    } else {
        source_revision.is_none()
    };
    checks.require(
        valid_reuse,
        "REVISION_MISMATCH",
        "The source revision does not match the claimed full observation reuse.",
    );

    let observation_matches = verify_observation(input, &contract_hash, &visual_hash, checks)?;
    let has_verified_observation = valid_reuse && observation_matches;
    let signature = nullable(&witness.witness_attestation);
    let payload = witness_signing_payload(witness)?;
    checks.require(
        witness.witness_id == hash_canonical_value(&payload),
        "WITNESS_ID_MISMATCH",
        "Witness ID does not match the canonical witness.",
    );
    let signature_valid = if let Some(signature) = signature {
        verify_payload_signature(&payload, signature, public_key_pem)
            .map_err(|error| error.to_string())
    } else {
        Err("Missing witness attestation.".into())
    };
    if let Err(detail) = &signature_valid {
        checks.require(false, "INVALID_WITNESS_SIGNATURE", detail);
    }
    if let (Some(collector), Some(attestation)) =
        (nullable(&witness.collector_attestation), signature)
    {
        checks.require(
            collector.key_id == attestation.key_id,
            "INVALID_COLLECTOR_SIGNATURE",
            "The collector and witness attestations use different key IDs.",
        );
    }

    let signed_rule_ids = witness
        .rule_results
        .iter()
        .map(|rule| rule.rule_id.as_str());
    let summary = summarize_rule_results(&witness.rule_results);
    let consistent = signed_rule_ids.eq(rule_ids.iter().copied())
        && summary == witness.summary
        && coverage_is_consistent(&witness.coverage);
    checks.require(
        consistent,
        "SUMMARY_MISMATCH",
        "Rule totals, active rules, or coverage counts are inconsistent.",
    );

    let evaluation_view = observation
        .filter(|_| has_verified_observation)
        .map(observation_for_evaluation);
    let evaluated = evaluate_rules(
        contract,
        evaluation_view.as_deref(),
        &policy,
        protected_baseline_for_proof(&witness.rule_results),
        "No runtime observation.",
    )?;
    for (computed, signed) in evaluated.iter().zip(&witness.rule_results) {
        // An unsigned observation is absent from the proof, so its rejection wording
        // cannot be recovered. The rule and all other result fields remain reproducible.
        let matches = if !has_verified_observation
            && computed.metric == "unverified"
            && computed.verdict == RuleVerdict::Unknown
        {
            let mut recomputed = computed.clone();
            recomputed.detail.clone_from(&signed.detail);
            &recomputed == signed
        } else {
            computed == signed
        };
        checks.require(
            matches,
            "RULE_RESULT_MISMATCH",
            format!(
                "{} recomputed as {:?} using {:?}, witness declares {:?} using {:?}.",
                computed.rule_id,
                computed.verdict,
                computed.thresholds_used,
                signed.verdict,
                signed.thresholds_used,
            ),
        );
    }
    let derived = derive_verdicts_for(
        witness,
        &evaluated,
        contract,
        &policy,
        has_verified_observation,
        signature_valid.is_ok(),
    );
    checks.require(
        witness.engineering == Some(derived.engineering)
            && witness.visual == Some(derived.visual)
            && witness.permissions.as_ref() == Some(&derived.permissions)
            && witness.admission == derived.admission,
        "VERDICT_OR_PERMISSION_MISMATCH",
        "Verdicts, permissions, and admission must match the evidence and policy.",
    );
    Ok(())
}

fn verify_observation(
    input: &VerifyWitnessInput<'_>,
    contract_hash: &str,
    visual_hash: &str,
    checks: &mut Checks,
) -> Result<bool, KernelError> {
    let witness = input.witness;
    let tier = witness.adjudication_tier.unwrap_or_default();
    let reused = tier == AdjudicationTier::Tier0Readjudicate;
    let collector = nullable(&witness.collector_attestation);
    let hash = nullable(&witness.observation_hash);
    let reused_probes = witness.reused_probes.as_deref().unwrap_or_default();
    let parent = nullable(&witness.parent_observation_hash);
    if witness.base_observation_tier != Some(BaseObservationTier::Tier2Full) {
        checks.require(
            !reused
                && collector.is_none()
                && hash.is_none()
                && input.observation.is_none()
                && reused_probes.is_empty()
                && parent.is_none(),
            "OBSERVATION_HASH_MISMATCH",
            "The witness has no authenticated base observation.",
        );
        return Ok(false);
    }
    checks.require(
        collector.is_some(),
        "MISSING_COLLECTOR_ATTESTATION",
        "Full runtime evidence requires a collector signature.",
    );
    let Some(observation) = input.observation else {
        checks.require(
            false,
            "OBSERVATION_HASH_MISMATCH",
            "Supply the runtime observation bound to this witness.",
        );
        return Ok(false);
    };
    let observation_value = serde_json::to_value(observation)?;
    let matches = hash.is_some()
        && nullable(&observation.observation_hash) == hash
        && hash == Some(&compute_observation_core_hash_value(&observation_value)?)
        && observation.artifact_hash == witness.artifact_hash
        && observation.verifier_rev == witness.verifier_rev
        && (reused || observation.contract_hash == contract_hash)
        && observation.env == witness.env
        && observation_matches_tier(observation, tier)
        && observation.reused_probes.as_deref().unwrap_or_default() == reused_probes
        && nullable(&observation.reused_from_observation_hash) == parent;
    checks.require(
        matches,
        "OBSERVATION_HASH_MISMATCH",
        "The observation does not match the signed runtime evidence.",
    );
    if collector.is_none() {
        return Ok(false);
    }
    let same_attestation = nullable(&observation.collector_attestation) == collector;
    let verified = verify_collector_attestation_value(
        &observation_value,
        visual_hash,
        &witness.artifact_hash,
        input.public_key_pem,
    );
    checks.require(
        same_attestation && verified.is_ok(),
        "INVALID_COLLECTOR_SIGNATURE",
        verified.as_ref().err().map_or_else(
            || "The witness and observation collector attestations differ.".into(),
            ToString::to_string,
        ),
    );
    Ok(matches && same_attestation && verified.is_ok())
}

pub(crate) fn witness_signing_payload(witness: &ScopedProofWitness) -> Result<Value, KernelError> {
    let mut core = serde_json::to_value(witness)?;
    let fields = core
        .as_object_mut()
        .ok_or_else(|| KernelError::new("SCHEMA_INVALID", "Expected a witness object."))?;
    fields.remove("witnessId");
    fields.remove("witnessAttestation");
    Ok(json!({ "observationHash": core["observationHash"], "witnessCore": core }))
}

pub(crate) fn coverage_is_consistent(coverage: &WitnessCoverage) -> bool {
    let uncovered = coverage.uncovered_obligations.len();
    unique(&coverage.uncovered_obligations).len() == uncovered
        && coverage
            .measured_obligations
            .checked_add(uncovered as u64)
            .is_some_and(|sum| sum <= coverage.total_obligations)
}

pub(crate) fn summarize_rule_results(results: &[RuleEvaluationResult]) -> WitnessRuleSummary {
    let mut summary = WitnessRuleSummary {
        total_active: results.len() as u64,
        passed: 0,
        failed: 0,
        unknown: 0,
        not_applicable: 0,
        extensions: Default::default(),
    };
    for result in results {
        match result.verdict {
            RuleVerdict::Pass => summary.passed += 1,
            RuleVerdict::Fail => summary.failed += 1,
            RuleVerdict::Unknown => summary.unknown += 1,
            RuleVerdict::NotApplicable => summary.not_applicable += 1,
        }
    }
    summary
}

pub(crate) struct DerivedVerdicts {
    pub engineering: EngineeringVerdict,
    pub visual: VisualReviewStatus,
    pub permissions: KaiwuPermissions,
    pub admission: AdmissionStatus,
}

pub(crate) fn derive_verdicts(
    witness: &ScopedProofWitness,
    contract: &EUContractGraph,
    policy: &KaiwuPolicy,
    verified_observation: bool,
    signed_witness: bool,
) -> DerivedVerdicts {
    derive_verdicts_for(
        witness,
        &witness.rule_results,
        contract,
        policy,
        verified_observation,
        signed_witness,
    )
}

fn derive_verdicts_for(
    witness: &ScopedProofWitness,
    results: &[RuleEvaluationResult],
    contract: &EUContractGraph,
    policy: &KaiwuPolicy,
    verified_observation: bool,
    signed_witness: bool,
) -> DerivedVerdicts {
    let summary = summarize_rule_results(results);
    let passed = |id| {
        results
            .iter()
            .any(|rule| rule.rule_id == id && rule.verdict == RuleVerdict::Pass)
    };
    let enough_edges = contract.edges.len() as u64 >= policy.min_causal_edges_for_flagship;
    let complete_rules = active_rule_ids(contract)
        .iter()
        .all(|id| results.iter().any(|rule| rule.rule_id == *id));
    let engineering = if summary.failed > 0
        || !witness.coverage.uncovered_obligations.is_empty()
        || !enough_edges
    {
        EngineeringVerdict::Fail
    } else if !verified_observation || summary.unknown > 0 || !passed("GN-05") || !complete_rules {
        EngineeringVerdict::Unknown
    } else {
        EngineeringVerdict::Pass
    };
    let visual = matching_review(
        nullable(&witness.visual_review),
        &witness.artifact_hash,
        witness.visual_contract_hash.as_deref().unwrap_or_default(),
    )
    .map_or(VisualReviewStatus::Pending, |review| review.status);
    let assumptions_closed = contract
        .assumptions
        .iter()
        .all(|item| confirmed_at_revision(item, &contract.revision));
    let preview = verified_observation && passed("GN-01") && passed("GN-05");
    let staging_share = preview && engineering == EngineeringVerdict::Pass && signed_witness;
    let production_export = staging_share
        && witness.base_observation_tier == Some(BaseObservationTier::Tier2Full)
        && witness.adjudication_tier != Some(AdjudicationTier::Tier1Partial)
        && witness.reused_probes.as_ref().is_none_or(Vec::is_empty)
        && nullable(&witness.parent_observation_hash).is_none()
        && (!policy.require_zero_open_assumptions_for_export || assumptions_closed)
        && visual != VisualReviewStatus::Rejected
        && (!policy.require_visual_signoff_for_export || visual == VisualReviewStatus::SignedOff);
    let permissions = KaiwuPermissions {
        preview,
        staging_share,
        production_export,
        extensions: Default::default(),
    };
    let admission = if production_export {
        AdmissionStatus::ReleaseReady
    } else if staging_share {
        AdmissionStatus::Provisional
    } else {
        AdmissionStatus::Blocked
    };
    DerivedVerdicts {
        engineering,
        visual,
        permissions,
        admission,
    }
}

pub(crate) fn blocked_permissions() -> KaiwuPermissions {
    KaiwuPermissions {
        preview: false,
        staging_share: false,
        production_export: false,
        extensions: Default::default(),
    }
}
