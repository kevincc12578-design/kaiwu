use kaiwu_contracts::{LockedGeometrySnapshot, RuntimeObservation, Viewport};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::{
    KernelError,
    error::{LOCKED_GEOMETRY_DRIFT, LOCKED_GEOMETRY_UNVERIFIED},
    model::{VIEWPORTS, has_probe, nullable},
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum LockedDriftCode {
    LockedRectDrift,
    LockedStyleDrift,
    LockedOccluded,
    LockedMissing,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LockedDrift {
    pub viewport: Viewport,
    pub eu_id: String,
    pub code: LockedDriftCode,
    pub detail: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub delta_px: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LockedDriftResult {
    pub ok: bool,
    pub max_drift_px: f64,
    pub drifts: Vec<LockedDrift>,
}

/// Select complete sentinels from an observation whose collector signature the caller has verified.
pub fn locked_geometry<'a>(
    observation: Option<&'a RuntimeObservation>,
    locked_ids: &[String],
) -> Option<&'a [LockedGeometrySnapshot]> {
    let observation = observation.filter(|obs| {
        nullable(&obs.collector_attestation).is_some() && has_probe(Some(obs), "locked-geometry")
    })?;
    let snapshots = observation.locked_geometry.as_deref()?;
    (snapshots.len() == VIEWPORTS.len()
        && VIEWPORTS
            .iter()
            .all(|viewport| snapshots.iter().any(|sample| sample.viewport == *viewport))
        && snapshots.iter().all(|sample| {
            locked_ids.iter().all(|id| {
                sample
                    .locked_nodes
                    .iter()
                    .filter(|node| node.eu_id == *id)
                    .count()
                    == 1
            })
        }))
    .then_some(snapshots)
}

pub fn evaluate_locked_geometry_drift(
    baseline: &[LockedGeometrySnapshot],
    candidate: &[LockedGeometrySnapshot],
    tolerance_px: f64,
) -> LockedDriftResult {
    let mut drifts = Vec::new();
    let mut maximum: f64 = 0.0;
    for previous in baseline {
        let measured = candidate
            .iter()
            .find(|snapshot| snapshot.viewport == previous.viewport);
        for node in &previous.locked_nodes {
            use LockedDriftCode::*;
            let mut report = |code, detail: &str, delta_px| {
                drifts.push(LockedDrift {
                    viewport: previous.viewport,
                    eu_id: node.eu_id.clone(),
                    code,
                    detail: detail.into(),
                    delta_px,
                })
            };
            let Some(current) = measured.and_then(|snapshot| {
                snapshot
                    .locked_nodes
                    .iter()
                    .find(|current| current.eu_id == node.eu_id)
            }) else {
                report(LockedMissing, "No measurement for this locked EU.", None);
                continue;
            };
            let delta = (node.rect.x - current.rect.x)
                .abs()
                .max((node.rect.y - current.rect.y).abs())
                .max((node.rect.width - current.rect.width).abs())
                .max((node.rect.height - current.rect.height).abs());
            maximum = maximum.max(delta);
            if delta > tolerance_px {
                report(
                    LockedRectDrift,
                    "The rectangle exceeded its drift tolerance.",
                    Some(delta),
                );
            }
            if node.style_signature != current.style_signature {
                report(
                    LockedStyleDrift,
                    "The computed style signature changed.",
                    None,
                );
            }
            if node.hit_testable && !current.hit_testable {
                report(
                    LockedOccluded,
                    "The center is no longer hit-testable.",
                    None,
                );
            }
        }
    }
    LockedDriftResult {
        ok: drifts.is_empty(),
        max_drift_px: maximum,
        drifts,
    }
}

pub fn compare_locked_geometry(
    baseline: Option<&[LockedGeometrySnapshot]>,
    candidate: Option<&[LockedGeometrySnapshot]>,
) -> Result<(), KernelError> {
    let Some((baseline, candidate)) = baseline.zip(candidate) else {
        return Err(KernelError::new(LOCKED_GEOMETRY_UNVERIFIED, "The locked geometry lacks complete isolated measurements.")
            .with_details(json!({ "baselineComplete": baseline.is_some(), "candidateComplete": candidate.is_some() })));
    };
    let drift = evaluate_locked_geometry_drift(baseline, candidate, 0.5);
    if drift.ok {
        return Ok(());
    }
    Err(KernelError::new(
        LOCKED_GEOMETRY_DRIFT,
        "The patch changes locked geometry or availability.",
    )
    .with_details(serde_json::to_value(drift)?))
}
