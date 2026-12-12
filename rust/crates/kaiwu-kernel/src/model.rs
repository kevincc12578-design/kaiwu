use std::collections::{BTreeMap, HashSet};

use chrono::{SecondsFormat, Utc};
use kaiwu_contracts::{
    AdjudicationTier, AssumptionRecord, AssumptionStatus, AtomEntry, AtomRegistry, AtomSection,
    EUContractGraph, RuntimeObservation, Viewport, ViewportMeasurement, VisualReviewRecord,
    compute_visual_contract_hash_value,
};
use serde::Serialize;

use crate::KernelError;

pub(crate) const VIEWPORTS: [Viewport; 3] = [Viewport::Desktop, Viewport::Tablet, Viewport::Mobile];
pub const TIER1_REUSABLE_PROBES: &[&str] = &[
    "fsm-replay",
    "keyboard-focus",
    "scroll-monotonic",
    "webgl-budget",
    "webgl-context-loss",
    "reduced-motion",
    "motion-craft",
];

pub(crate) fn unique<T: Eq + std::hash::Hash + Clone>(
    items: impl IntoIterator<Item = T>,
) -> Vec<T> {
    let mut seen = HashSet::new();
    items
        .into_iter()
        .filter(|item| seen.insert(item.clone()))
        .collect()
}

pub(crate) fn utf16_sort(items: &mut [String]) {
    items.sort_by(|left, right| left.encode_utf16().cmp(right.encode_utf16()));
}

pub(crate) fn nullable<T>(value: &Option<Option<T>>) -> Option<&T> {
    value.as_ref().and_then(Option::as_ref)
}

pub(crate) fn digest_hex(digest: &str) -> Option<&str> {
    digest.strip_prefix("sha256:").filter(|hex| {
        hex.len() == 64
            && hex
                .bytes()
                .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
    })
}

pub fn visual_contract_hash(contract: &EUContractGraph) -> Result<String, KernelError> {
    Ok(compute_visual_contract_hash_value(&serde_json::to_value(
        contract,
    )?)?)
}

pub(crate) fn now() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}

pub(crate) fn wire_name(value: impl Serialize) -> String {
    match serde_json::to_value(value) {
        Ok(serde_json::Value::String(text)) => text,
        _ => unreachable!("expected a string-backed wire enum"),
    }
}

pub(crate) fn has_probe(observation: Option<&RuntimeObservation>, probe: &str) -> bool {
    observation.is_some_and(|observation| {
        observation.executed_probes.iter().any(|item| item == probe)
            && !observation.missing_probes.iter().any(|item| item == probe)
    })
}

pub(crate) fn observation_matches_tier(
    observation: &RuntimeObservation,
    tier: AdjudicationTier,
) -> bool {
    let probes = observation.reused_probes.as_deref().unwrap_or_default();
    let parent = nullable(&observation.reused_from_observation_hash);
    if tier != AdjudicationTier::Tier1Partial {
        return probes.is_empty() && parent.is_none();
    }
    parent.is_some_and(|hash| {
        digest_hex(hash).is_some() && Some(hash) != nullable(&observation.observation_hash)
    }) && unique(probes.iter()).len() == probes.len()
        && probes.iter().all(|probe| {
            TIER1_REUSABLE_PROBES.contains(&probe.as_str())
                && !observation.missing_probes.contains(probe)
        })
}

pub(crate) fn matching_review<'a>(
    review: Option<&'a VisualReviewRecord>,
    artifact_hash: &str,
    visual_hash: &str,
) -> Option<&'a VisualReviewRecord> {
    review.filter(|review| {
        review.artifact_hash == artifact_hash && review.visual_contract_hash == visual_hash
    })
}

pub(crate) fn sample_viewports(
    observation: Option<&RuntimeObservation>,
) -> Option<&[ViewportMeasurement]> {
    let views = &observation?.viewports;
    (views.len() == VIEWPORTS.len()
        && VIEWPORTS
            .iter()
            .all(|viewport| views.iter().any(|view| view.viewport == *viewport)))
    .then_some(views)
}

pub(crate) fn confirmed_at_revision(assumption: &AssumptionRecord, revision: &str) -> bool {
    assumption.status == AssumptionStatus::Confirmed
        && assumption.bound_snapshot_rev == revision
        && assumption
            .confirmed_at
            .as_ref()
            .is_some_and(|at| !at.trim().is_empty())
}

pub(crate) fn atom_sections(
    atoms: &AtomRegistry,
) -> [(&'static str, &BTreeMap<String, AtomEntry>); 6] {
    [
        ("surface", &atoms.surface),
        ("typography", &atoms.typography),
        ("layout", &atoms.layout),
        ("motion", &atoms.motion),
        ("spatial3d", &atoms.spatial3d),
        ("narrative", &atoms.narrative),
    ]
}

pub(crate) fn atom_section_mut(
    atoms: &mut AtomRegistry,
    section: AtomSection,
) -> &mut BTreeMap<String, AtomEntry> {
    match section {
        AtomSection::Surface => &mut atoms.surface,
        AtomSection::Typography => &mut atoms.typography,
        AtomSection::Layout => &mut atoms.layout,
        AtomSection::Motion => &mut atoms.motion,
        AtomSection::Spatial3d => &mut atoms.spatial3d,
        AtomSection::Narrative => &mut atoms.narrative,
    }
}
