use kaiwu_contracts::{AssumptionStatus, TrustRootMaterial, hash_canonical_value};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::{
    KernelError, LatestRevision, RevisionStore,
    error::{ASSUMPTION_NOT_FOUND, ASSUMPTION_REQUIRED},
    model::{confirmed_at_revision, now},
    store::publish_contract,
};

use super::tier0::{readjudicate, verified_full_observation};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AssumptionAction {
    Confirm,
    ConfirmAll,
    Reset,
}

pub fn manage_assumptions(
    store: &RevisionStore,
    project_id: &str,
    expected_revision: &str,
    action: AssumptionAction,
    assumption_id: Option<&str>,
    trust_root: &TrustRootMaterial,
) -> Result<LatestRevision, KernelError> {
    let (guard, index, latest) = store.current(project_id, expected_revision)?;
    let contract = &latest.contract;
    if action == AssumptionAction::Confirm && assumption_id.is_none_or(str::is_empty) {
        return Err(KernelError::new(
            ASSUMPTION_REQUIRED,
            "A single confirmation requires an assumption ID.",
        ));
    }
    if let Some(id) = assumption_id
        && !contract
            .assumptions
            .iter()
            .any(|item| item.assumption_id == id)
    {
        return Err(KernelError::new(
            ASSUMPTION_NOT_FOUND,
            format!("Assumption {id} is unavailable."),
        ));
    }
    let updated_at = now();
    let mut assumptions = contract.assumptions.clone();
    for assumption in &mut assumptions {
        let previously_confirmed = confirmed_at_revision(assumption, &contract.revision);
        let selected = action == AssumptionAction::ConfirmAll
            || assumption_id.is_none_or(|id| assumption.assumption_id == id);
        let confirmed = if selected {
            action != AssumptionAction::Reset
        } else {
            previously_confirmed
        };
        assumption.status = if confirmed {
            AssumptionStatus::Confirmed
        } else {
            AssumptionStatus::Open
        };
        assumption.confirmed_at = if !confirmed {
            None
        } else if previously_confirmed {
            assumption.confirmed_at.take()
        } else {
            Some(updated_at.clone())
        };
    }
    if assumptions == contract.assumptions {
        return Ok(latest);
    }
    let revision = hash_canonical_value(
        &json!({ "baseRevision": contract.revision, "assumptions": assumptions }),
    );
    for assumption in &mut assumptions {
        assumption.bound_snapshot_rev.clone_from(&revision);
    }
    let mut next = contract.clone();
    next.revision = revision;
    next.assumptions = assumptions;
    let observation = verified_full_observation(&guard, &latest, trust_root)?;
    let witness = latest
        .witness
        .as_ref()
        .zip(observation.as_ref())
        .map(|(previous, observation)| {
            readjudicate(
                &next,
                previous,
                observation,
                latest.visual_review.as_ref(),
                trust_root,
            )
        })
        .transpose()?;
    let review = latest.visual_review;
    publish_contract(
        &guard,
        &next,
        Some(&index),
        witness.as_ref(),
        review.clone(),
        &updated_at,
    )?;
    Ok(LatestRevision {
        contract: next,
        witness,
        visual_review: review,
    })
}
