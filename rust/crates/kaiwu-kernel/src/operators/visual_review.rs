use kaiwu_contracts::{
    TrustRootMaterial, VisualReviewRecord, VisualReviewStatus, hash_canonical_value,
};
use serde_json::json;

use crate::{
    KernelError, LatestRevision, RevisionStore,
    error::{VISUAL_REVIEW_REQUIRES_WITNESS, VISUAL_REVIEW_SCOPE_MISMATCH},
    model::now,
    store::publish_witness,
    visual_contract_hash,
};

use super::tier0::{readjudicate, verified_full_observation};

#[allow(
    clippy::too_many_arguments,
    reason = "operator parameters mirror the Workbench and MCP request"
)]
pub fn signoff_visual_review(
    store: &RevisionStore,
    project_id: &str,
    expected_revision: &str,
    status: VisualReviewStatus,
    reviewer: &str,
    notes: Option<&str>,
    shots_checked: &[String],
    trust_root: &TrustRootMaterial,
) -> Result<LatestRevision, KernelError> {
    if reviewer.trim().is_empty()
        || status == VisualReviewStatus::Pending
        || shots_checked.iter().any(|shot| shot.trim().is_empty())
    {
        return Err(KernelError::new(
            "INVALID_VISUAL_REVIEW_BODY",
            "A verdict, reviewer, and valid shot labels are required.",
        ));
    }
    let (guard, index, latest) = store.current(project_id, expected_revision)?;
    let require_witness = || {
        KernelError::new(
            VISUAL_REVIEW_REQUIRES_WITNESS,
            "Visual signoff requires a verified, full observation and witness for the saved revision.",
        )
    };
    let previous = latest.witness.as_ref().ok_or_else(require_witness)?;
    let observation =
        verified_full_observation(&guard, &latest, trust_root)?.ok_or_else(require_witness)?;
    let contract = &latest.contract;
    let visual_hash = visual_contract_hash(contract)?;
    if previous.visual_contract_hash.as_deref() != Some(visual_hash.as_str())
        || previous.artifact_hash != observation.artifact_hash
    {
        return Err(KernelError::new(
            VISUAL_REVIEW_SCOPE_MISMATCH,
            "Visual review must identify the current artifact and visual contract.",
        ));
    }
    let reviewed_at = now();
    let notes = notes.unwrap_or("");
    let decision = if status == VisualReviewStatus::SignedOff {
        "approved"
    } else {
        "rejected"
    };
    // The v3.6 VisualReviewRecord carries the review ID that binds the MCP shot checklist.
    let review_id = hash_canonical_value(&json!({
        "reviewer": reviewer, "reviewedAt": reviewed_at, "decision": decision, "notes": notes,
        "shotsChecked": shots_checked, "artifactHash": previous.artifact_hash, "visualContractHash": visual_hash,
    }));
    let review = VisualReviewRecord {
        review_id,
        artifact_hash: previous.artifact_hash.clone(),
        visual_contract_hash: visual_hash,
        status,
        reviewer: reviewer.into(),
        reviewed_at: reviewed_at.clone(),
        notes: Some(notes.into()),
        extensions: Default::default(),
    };
    let witness = readjudicate(contract, previous, &observation, Some(&review), trust_root)?;
    if witness.rule_results != previous.rule_results {
        return Err(require_witness());
    }
    publish_witness(&guard, index, &witness, Some(review.clone()), &reviewed_at)?;
    Ok(LatestRevision {
        contract: latest.contract,
        witness: Some(witness),
        visual_review: Some(review),
    })
}
