use kaiwu_contracts::{
    AdjudicationTier, BaseObservationTier, RuntimeObservation, ScopedProofWitness,
    TrustRootMaterial, VisualReviewRecord,
};

use crate::{
    KernelError, LatestRevision, RevisionWriteGuard,
    error::WITNESS_VERIFICATION_FAILED,
    model::{nullable, observation_matches_tier},
    rules::protected_baseline_for_proof,
    store::read_observation,
    visual_contract_hash,
};

use super::{AdmitInput, VerifyWitnessInput, admit::admit_with_coverage, verify_witness_offline};

pub(crate) fn verified_full_observation(
    guard: &RevisionWriteGuard,
    latest: &LatestRevision,
    root: &TrustRootMaterial,
) -> Result<Option<RuntimeObservation>, KernelError> {
    let Some(witness) = latest.witness.as_ref().filter(|witness| {
        witness.base_observation_tier == Some(BaseObservationTier::Tier2Full)
            && witness.adjudication_tier != Some(AdjudicationTier::Tier1Partial)
            && witness.reused_probes.as_ref().is_none_or(Vec::is_empty)
            && nullable(&witness.parent_observation_hash).is_none()
            && nullable(&witness.collector_attestation).is_some()
            && nullable(&witness.witness_attestation).is_some()
    }) else {
        return Ok(None);
    };
    let Some(hash) = nullable(&witness.observation_hash) else {
        return Ok(None);
    };
    let Some(observation) = read_observation(guard.project(), hash)? else {
        return Ok(None);
    };
    if !observation_matches_tier(&observation, AdjudicationTier::Tier0Readjudicate) {
        return Ok(None);
    }
    let report = verify_witness_offline(VerifyWitnessInput {
        witness,
        contract: &latest.contract,
        artifact_hash: &witness.artifact_hash,
        public_key_pem: &root.public_key_pem,
        expected_policy_id: witness.policy_id,
        observation: Some(&observation),
    });
    Ok(report.ok.then_some(observation))
}

pub(crate) fn readjudicate(
    contract: &kaiwu_contracts::EUContractGraph,
    previous: &ScopedProofWitness,
    observation: &RuntimeObservation,
    review: Option<&VisualReviewRecord>,
    root: &TrustRootMaterial,
) -> Result<ScopedProofWitness, KernelError> {
    let visual_hash = visual_contract_hash(contract)?;
    if previous.visual_contract_hash.as_deref() != Some(visual_hash.as_str())
        || previous.artifact_hash != observation.artifact_hash
        || nullable(&previous.observation_hash) != nullable(&observation.observation_hash)
    {
        return Err(KernelError::new(
            WITNESS_VERIFICATION_FAILED,
            "The new revision does not match the cached observation scope.",
        ));
    }
    let mut input = AdmitInput::new(contract, &previous.artifact_hash);
    input.observation = Some(observation);
    input.policy_id = previous.policy_id;
    input.visual_review = review;
    input.adjudication_tier = AdjudicationTier::Tier0Readjudicate;
    input.reused_observation_from_rev = nullable(&previous.reused_observation_from_rev)
        .map(String::as_str)
        .or(Some(previous.snapshot_revision.as_str()));
    input.expected_base_locked_digest = protected_baseline_for_proof(&previous.rule_results);
    input.trust_root = Some(root);
    let witness = admit_with_coverage(input, Some(&previous.coverage))?;
    let report = verify_witness_offline(VerifyWitnessInput {
        witness: &witness,
        contract,
        artifact_hash: &previous.artifact_hash,
        public_key_pem: &root.public_key_pem,
        expected_policy_id: previous.policy_id,
        observation: Some(observation),
    });
    if !report.ok
        || witness.engineering != previous.engineering
        || witness.rule_set_rev != previous.rule_set_rev
    {
        return Err(KernelError::new(
            WITNESS_VERIFICATION_FAILED,
            "Tier 0 did not preserve the authenticated engineering scope.",
        )
        .with_details(serde_json::to_value(&report.errors)?));
    }
    Ok(witness)
}
