use kaiwu_contracts::{
    LockedGeometrySnapshot, RuntimeObservation, Viewport, compute_observation_core_hash_value,
    hash_canonical_value, verify_collector_attestation_value,
};
use serde_json::to_value;

use crate::{VERIFIER_REV, VerifyRunOptions, cdp::VIEWPORTS, mark_executed};

const INTERACTIONS: [&str; 2] = ["fsm-replay", "keyboard-focus"];
const SCENE: [&str; 5] = [
    "scroll-monotonic",
    "webgl-budget",
    "webgl-context-loss",
    "reduced-motion",
    "motion-craft",
];
const AVAILABLE: [&str; 7] = [
    "static-ast",
    "viewport-layout",
    "token-computed",
    "visual-composition",
    "visual-contrast",
    "locked-geometry",
    "kit-extremes",
];

pub(crate) struct ReusePlan<'a> {
    base: &'a RuntimeObservation,
    hash: &'a str,
    pub(crate) replay_interactions: bool,
    selected: &'a [String],
}

impl ReusePlan<'_> {
    pub(crate) fn selects(&self, probe: &str) -> bool {
        self.selected.iter().any(|selection| selection == probe)
    }
}

pub(crate) fn plan<'a>(options: &'a VerifyRunOptions, public_key: &str) -> Option<ReusePlan<'a>> {
    let selected = options.selected_probes.as_deref()?;
    let base = options.base_observation.as_ref()?;
    let contains = |probe: &str| selected.iter().any(|selection| selection == probe);
    let replay_interactions = INTERACTIONS.into_iter().all(contains);
    if !contains("locked-geometry")
        || INTERACTIONS.into_iter().any(contains) != replay_interactions
        || SCENE.into_iter().any(contains)
        || selected.iter().any(|probe| {
            let probe = probe.as_str();
            (!AVAILABLE.contains(&probe) && !INTERACTIONS.contains(&probe))
                || (probe == "kit-extremes" && !options.include_kit_slider_extremes)
        })
        || base.verifier_rev != VERIFIER_REV
        || !executed(base, "locked-geometry")
    {
        return None;
    }
    let base_id = base
        .observation_id
        .strip_prefix(&format!("{}/", options.contract.project_id))?;
    let (_, visual) = base_id.split_once('@')?;
    if !visual.strip_prefix("sha256:").is_some_and(|hex| {
        hex.len() == 64
            && hex
                .bytes()
                .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
    }) {
        return None;
    }
    let hash = base.observation_hash.as_ref()?.as_deref()?;
    let value = to_value(base).ok()?;
    if compute_observation_core_hash_value(&value).ok()? != hash
        || verify_collector_attestation_value(&value, visual, &base.artifact_hash, public_key)
            .is_err()
    {
        return None;
    }
    Some(ReusePlan {
        base,
        hash,
        replay_interactions,
        selected,
    })
}

fn executed(observation: &RuntimeObservation, probe: &str) -> bool {
    observation.executed_probes.iter().any(|name| name == probe)
        && !observation.missing_probes.iter().any(|name| name == probe)
}

pub(crate) fn sentinel_digest(sample: &LockedGeometrySnapshot) -> Option<String> {
    let mut value = to_value(sample).ok()?;
    value.as_object_mut()?.remove("sentinelDigest");
    Some(hash_canonical_value(&value))
}

fn sentinel_digests<'a>(
    samples: Option<&'a [LockedGeometrySnapshot]>,
    required: &[&str],
) -> Option<[&'a str; 3]> {
    let samples = samples?;
    if samples.len() != VIEWPORTS.len() {
        return None;
    }
    let digest = |viewport: Viewport| {
        let mut matching = samples
            .iter()
            .filter(|snapshot| snapshot.viewport == viewport);
        let sample = matching.next()?;
        if matching.next().is_some()
            || sentinel_digest(sample).as_deref() != Some(&sample.sentinel_digest)
            || required
                .iter()
                .any(|id| !sample.locked_nodes.iter().any(|node| node.eu_id == *id))
        {
            return None;
        }
        Some(sample.sentinel_digest.as_str())
    };
    Some([
        digest(Viewport::Desktop)?,
        digest(Viewport::Tablet)?,
        digest(Viewport::Mobile)?,
    ])
}

pub(crate) fn apply(
    result: &mut RuntimeObservation,
    plan: &ReusePlan<'_>,
    required_ids: &[&str],
) -> bool {
    let base = plan.base;
    if result.env.chromium_version != base.env.chromium_version
        || result.env.platform != base.env.platform
        || result.env.headless != base.env.headless
        || !executed(result, "locked-geometry")
    {
        return false;
    }
    let current = sentinel_digests(result.locked_geometry.as_deref(), required_ids);
    if current.is_none()
        || current != sentinel_digests(base.locked_geometry.as_deref(), required_ids)
    {
        return false;
    }
    let skipped: Vec<_> = INTERACTIONS
        .into_iter()
        .chain(SCENE)
        .filter(|name| !plan.selects(name))
        .collect();
    let reused: Vec<_> = skipped
        .iter()
        .copied()
        .filter(|probe| executed(base, probe))
        .collect();
    if reused.is_empty() {
        return false;
    }
    for missing in &base.missing_probes {
        if (skipped.contains(&missing.as_str()) || missing == "webgl-projection")
            && !result.missing_probes.contains(missing)
        {
            result.missing_probes.push(missing.clone());
        }
    }
    for probe in &reused {
        mark_executed(result, probe);
    }
    if !plan.replay_interactions {
        result.interactions.clone_from(&base.interactions);
    }
    result.scroll.clone_from(&base.scroll);
    result.webgl.clone_from(&base.webgl);
    if base.motion_craft.is_some() {
        result.motion_craft.clone_from(&base.motion_craft);
    }
    result
        .env
        .webgl_renderer
        .clone_from(&base.env.webgl_renderer);
    result
        .console_errors
        .extend(base.console_errors.iter().cloned());
    result
        .external_requests_blocked
        .extend(base.external_requests_blocked.iter().cloned());
    result.reused_probes = Some(reused.into_iter().map(str::to_owned).collect());
    result.reused_from_observation_hash = Some(Some(plan.hash.into()));
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    fn snapshot(viewport: Viewport) -> LockedGeometrySnapshot {
        let mut sample = LockedGeometrySnapshot {
            viewport,
            doc_width: 1440.0,
            doc_height: 900.0,
            locked_nodes: Vec::new(),
            scroll_anchors: Vec::new(),
            proxies: Vec::new(),
            sentinel_digest: String::new(),
            extensions: Default::default(),
        };
        sample.sentinel_digest = sentinel_digest(&sample).unwrap();
        sample
    }

    #[test]
    fn reuse_requires_all_viewports_and_intact_sentinels() {
        let mut samples = VIEWPORTS.map(|viewport| snapshot(viewport.name));
        assert!(sentinel_digests(Some(&samples), &[]).is_some());
        assert!(sentinel_digests(Some(&samples), &["missing"]).is_none());
        assert!(sentinel_digests(Some(&samples[..2]), &[]).is_none());
        samples[1].doc_height += 1.0;
        assert!(sentinel_digests(Some(&samples), &[]).is_none());
        samples[1] = samples[0].clone();
        assert!(sentinel_digests(Some(&samples), &[]).is_none());
    }
}
