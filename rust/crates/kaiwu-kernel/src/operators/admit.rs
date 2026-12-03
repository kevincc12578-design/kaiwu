use std::borrow::Cow;

use kaiwu_contracts::{
    AdjudicationTier, AdmissionStatus, BaseObservationTier, CoverageReport, EUContractGraph,
    ExtensibleAttestation, PolicyId, RuntimeEnvironment, RuntimeObservation, SchemaVersion,
    ScopedProofWitness, TrustRootMaterial, VisualReviewRecord, WitnessCoverage,
    compute_observation_core_hash_value, compute_visual_contract_hash_value, hash_canonical,
    hash_canonical_value, load_kaiwu_policy, sign_payload_value,
    verify_collector_attestation_value,
};

use crate::{
    KernelError,
    error::WITNESS_VERIFICATION_FAILED,
    model::{digest_hex, matching_review, now, nullable, observation_matches_tier, unique},
    rules::{compute_rule_set_rev, evaluate_rules},
};

use super::verify_witness::{derive_verdicts, summarize_rule_results, witness_signing_payload};

pub struct AdmitInput<'a> {
    pub contract: &'a EUContractGraph,
    pub observation: Option<&'a RuntimeObservation>,
    pub coverage: Option<&'a CoverageReport>,
    pub artifact_hash: &'a str,
    pub expected_base_locked_digest: Option<&'a str>,
    pub policy_id: Option<PolicyId>,
    pub visual_review: Option<&'a VisualReviewRecord>,
    pub adjudication_tier: AdjudicationTier,
    pub reused_observation_from_rev: Option<&'a str>,
    pub trust_root: Option<&'a TrustRootMaterial>,
    pub public_key_pem: Option<&'a str>,
}

impl<'a> AdmitInput<'a> {
    pub fn new(contract: &'a EUContractGraph, artifact_hash: &'a str) -> Self {
        Self {
            contract,
            artifact_hash,
            observation: None,
            coverage: None,
            expected_base_locked_digest: None,
            policy_id: None,
            visual_review: None,
            adjudication_tier: AdjudicationTier::Tier2Full,
            reused_observation_from_rev: None,
            trust_root: None,
            public_key_pem: None,
        }
    }
}

pub fn admit(input: AdmitInput<'_>) -> Result<ScopedProofWitness, KernelError> {
    admit_with_coverage(input, None)
}

pub(crate) fn admit_with_coverage(
    input: AdmitInput<'_>,
    previous_coverage: Option<&WitnessCoverage>,
) -> Result<ScopedProofWitness, KernelError> {
    let contract = input.contract;
    if let Err(issues) = contract.validate()
        && issues.iter().any(|issue| {
            !issue
                .split_once(": ")
                .is_some_and(|(path, _)| path.starts_with("nodes.") && path.ends_with(".level"))
        })
    {
        return Err(
            KernelError::new("SCHEMA_INVALID", "Invalid EU contract graph.")
                .with_details(serde_json::json!(issues)),
        );
    }
    if input.artifact_hash.is_empty()
        || input
            .visual_review
            .is_some_and(|review| !valid_review(review))
    {
        return Err(KernelError::new(
            "SCHEMA_INVALID",
            "Invalid artifact hash or visual review.",
        ));
    }

    let contract_value = serde_json::to_value(contract)?;
    let contract_hash = hash_canonical_value(&contract_value);
    let visual_hash = compute_visual_contract_hash_value(&contract_value)?;
    let policy_id = input.policy_id.unwrap_or_default();
    let policy = load_kaiwu_policy(policy_id)?;
    let trusted_pem = input
        .trust_root
        .map(|root| root.public_key_pem.as_str())
        .or(input.public_key_pem);
    let observed = scoped_observation(&input, &contract_hash, &visual_hash, trusted_pem);
    let (observation, gap) = match &observed {
        Ok(observation) => (Some(*observation), ""),
        Err(gap) => (None, gap.as_str()),
    };
    let evaluation_view = observation.map(observation_for_evaluation);
    let rule_results = evaluate_rules(
        contract,
        evaluation_view.as_deref(),
        &policy,
        input.expected_base_locked_digest,
        gap,
    )?;
    let rule_ids: Vec<_> = rule_results
        .iter()
        .map(|rule| rule.rule_id.as_str())
        .collect();
    let summary = summarize_rule_results(&rule_results);
    let coverage = previous_coverage.cloned().unwrap_or_else(|| {
        input.coverage.map_or_else(
            || WitnessCoverage {
                total_obligations: 0,
                measured_obligations: 0,
                uncovered_obligations: Vec::new(),
                extensions: Default::default(),
            },
            |coverage| WitnessCoverage {
                total_obligations: coverage.total_obligations,
                measured_obligations: unique(&coverage.fulfilled_obligation_ids).len() as u64,
                uncovered_obligations: unique(coverage.unfulfilled_obligation_ids.clone()),
                extensions: Default::default(),
            },
        )
    });
    if !super::verify_witness::coverage_is_consistent(&coverage) {
        return Err(KernelError::new(
            "SCHEMA_INVALID",
            "The coverage report has inconsistent obligation counts.",
        ));
    }
    let full_reuse = input.adjudication_tier == AdjudicationTier::Tier0Readjudicate;
    let partial = input.adjudication_tier == AdjudicationTier::Tier1Partial;
    let mut witness = ScopedProofWitness {
        schema_version: SchemaVersion::V36,
        witness_id: String::new(),
        issued_at: observation.map_or_else(
            || "1970-01-01T00:00:00.000Z".into(),
            |obs| obs.observed_at.clone(),
        ),
        project_id: contract.project_id.clone(),
        snapshot_revision: contract.revision.clone(),
        contract_hash,
        artifact_hash: input.artifact_hash.into(),
        rule_set_rev: compute_rule_set_rev(&rule_ids, &policy)?,
        verifier_rev: observation
            .map_or_else(|| "unobserved".into(), |obs| obs.verifier_rev.clone()),
        assumption_rev: hash_canonical(&contract.assumptions)?,
        env: observation.map_or_else(
            || RuntimeEnvironment {
                chromium_version: String::new(),
                platform: String::new(),
                webgl_renderer: String::new(),
                headless: false,
                extensions: Default::default(),
            },
            |obs| obs.env.clone(),
        ),
        coverage,
        summary,
        rule_results,
        admission: AdmissionStatus::Blocked,
        policy_id: Some(policy_id),
        observation_hash: Some(
            observation
                .and_then(|obs| nullable(&obs.observation_hash))
                .cloned(),
        ),
        visual_contract_hash: Some(visual_hash),
        engineering: None,
        visual: None,
        permissions: None,
        adjudication_tier: Some(input.adjudication_tier),
        base_observation_tier: Some(if observation.is_some() {
            BaseObservationTier::Tier2Full
        } else {
            BaseObservationTier::None
        }),
        reused_observation_from_rev: Some(
            full_reuse
                .then_some(input.reused_observation_from_rev)
                .flatten()
                .map(str::to_owned),
        ),
        reused_probes: Some(if partial {
            observation
                .and_then(|obs| obs.reused_probes.clone())
                .unwrap_or_default()
        } else {
            Vec::new()
        }),
        parent_observation_hash: Some(if partial {
            observation
                .and_then(|obs| nullable(&obs.reused_from_observation_hash))
                .cloned()
        } else {
            None
        }),
        collector_attestation: Some(
            observation
                .and_then(|obs| nullable(&obs.collector_attestation))
                .cloned(),
        ),
        witness_attestation: Some(None),
        visual_review: Some(input.visual_review.cloned().map(|mut review| {
            review.notes.get_or_insert_with(String::new);
            review
        })),
        extensions: Default::default(),
    };
    let signing_root = input
        .trust_root
        .filter(|root| root.private_key_pem.is_some());
    let verdicts = derive_verdicts(
        &witness,
        contract,
        &policy,
        observation.is_some(),
        signing_root.is_some(),
    );
    witness.engineering = Some(verdicts.engineering);
    witness.visual = Some(verdicts.visual);
    witness.permissions = Some(verdicts.permissions);
    witness.admission = verdicts.admission;

    let payload = witness_signing_payload(&witness)?;
    witness.witness_id = hash_canonical_value(&payload);
    if let Some(root) = signing_root {
        let attestation = sign_payload_value(&payload, root, &now())
            .map_err(|error| KernelError::new(WITNESS_VERIFICATION_FAILED, error.to_string()))?;
        if nullable(&witness.collector_attestation)
            .is_some_and(|collector| collector.key_id != attestation.key_id)
        {
            return Err(KernelError::new(
                WITNESS_VERIFICATION_FAILED,
                "The collector and witness trust roots differ.",
            ));
        }
        witness.witness_attestation = Some(Some(ExtensibleAttestation {
            attestation,
            extensions: Default::default(),
        }));
    }
    Ok(witness)
}

pub(crate) fn valid_review(review: &VisualReviewRecord) -> bool {
    !review.review_id.is_empty()
        && !review.reviewer.trim().is_empty()
        && !review.reviewed_at.is_empty()
        && digest_hex(&review.artifact_hash).is_some()
        && digest_hex(&review.visual_contract_hash).is_some()
}

pub(crate) fn observation_for_evaluation(
    observation: &RuntimeObservation,
) -> Cow<'_, RuntimeObservation> {
    let Some(reused) = observation
        .reused_probes
        .as_ref()
        .filter(|probes| !probes.is_empty())
    else {
        return Cow::Borrowed(observation);
    };
    let mut evaluation = observation.clone();
    evaluation.executed_probes = unique(observation.executed_probes.iter().chain(reused).cloned());
    Cow::Owned(evaluation)
}

fn scoped_observation<'a>(
    input: &AdmitInput<'a>,
    contract_hash: &str,
    visual_hash: &str,
    public_key_pem: Option<&str>,
) -> Result<&'a RuntimeObservation, String> {
    let observation = input.observation.ok_or("No runtime observation.")?;
    let reused = input.adjudication_tier == AdjudicationTier::Tier0Readjudicate;
    if observation.artifact_hash != input.artifact_hash
        || (!reused && observation.contract_hash != contract_hash)
    {
        return Err("Observation hashes do not match this contract and artifact.".into());
    }
    if !observation_matches_tier(observation, input.adjudication_tier) {
        return Err("Observation probe provenance does not match this tier.".into());
    }
    if reused
        && !input.reused_observation_from_rev.is_some_and(|revision| {
            !revision.is_empty()
                && (revision != input.contract.revision
                    || (observation.contract_hash == contract_hash
                        && matching_review(input.visual_review, input.artifact_hash, visual_hash)
                            .is_some()))
        })
    {
        return Err("Tier 0 requires the source revision of a full observation or a matching current visual review.".into());
    }
    let raw = serde_json::to_value(observation).map_err(|error| error.to_string())?;
    let computed = compute_observation_core_hash_value(&raw).map_err(|error| error.to_string())?;
    if nullable(&observation.observation_hash) != Some(&computed)
        || nullable(&observation.collector_attestation).is_none()
    {
        return Err("Collector attestation or observation hash is missing or invalid.".into());
    }
    let public_key_pem = public_key_pem.ok_or("Collector attestation could not be verified.")?;
    verify_collector_attestation_value(&raw, visual_hash, input.artifact_hash, public_key_pem)
        .map_err(|error| error.to_string())?;
    Ok(observation)
}
