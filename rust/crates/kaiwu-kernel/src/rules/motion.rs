use kaiwu_contracts::RuleDomain;

use crate::model::{has_probe, nullable};

use super::{
    Evaluation, RegisteredRule, RuleContext,
    Threshold::{Flag, Numeric},
    Thresholds, Unknown, metric_number,
};

pub(super) const RULES: [RegisteredRule; 4] = [
    RegisteredRule::new(
        "M-01",
        "Compositor-only motion audit",
        RuleDomain::Motion,
        true,
        &["motion-craft"],
        &[
            ("max_layout_thrash_properties", Numeric(0.0)),
            ("max_transition_all_rules", Numeric(0.0)),
        ],
        compositor_only,
    ),
    RegisteredRule::new(
        "M-02",
        "Interaction frame budget and neighbor stability",
        RuleDomain::Motion,
        true,
        &["motion-craft"],
        &[
            ("max_interaction_p95_frame_ms", Numeric(34.0)),
            ("max_neighbor_jitter_px", Numeric(1.0)),
        ],
        frame_and_stability,
    ),
    RegisteredRule::new(
        "M-03",
        "Interruptible rapid retarget",
        RuleDomain::Motion,
        true,
        &["motion-craft"],
        &[
            ("require_interruptible_pass", Flag(true)),
            ("max_stuck_animations", Numeric(0.0)),
        ],
        interruptible_retarget,
    ),
    RegisteredRule::new(
        "M-04",
        "Response snappiness and reduced-motion convergence",
        RuleDomain::Motion,
        true,
        &["motion-craft", "reduced-motion"],
        &[
            ("max_first_response_ms", Numeric(100.0)),
            ("max_settle_ms", Numeric(850.0)),
            ("require_reduced_motion_settled", Flag(true)),
        ],
        response_snappiness,
    ),
];

fn compositor_only(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let max_thrash = thresholds.number("max_layout_thrash_properties");
    let max_transition_all = thresholds.number("max_transition_all_rules");
    if !has_probe(context.observation, "motion-craft") {
        return Evaluation::new(
            Unknown,
            "motion-craft",
            "Compositor-only motion audit evidence is missing.",
        );
    }
    let Some(motion) = context
        .observation
        .and_then(|obs| nullable(&obs.motion_craft))
    else {
        return Evaluation::new(
            Unknown,
            "motion-craft",
            "Compositor-only motion audit evidence is missing.",
        );
    };
    let thrash_count = motion.layout_thrash_properties.len();
    let transition_all_count = motion.transition_all_count;
    let passed = (thrash_count as f64) <= max_thrash
        && (transition_all_count as f64) <= max_transition_all;
    let detail = if passed {
        "All transitions and animations stay on compositor-safe properties with zero transition-all rules.".into()
    } else {
        format!(
            "Layout-thrashing animated properties=[{}], transition_all={}.",
            motion.layout_thrash_properties.join(", "),
            transition_all_count
        )
    };
    let eval = Evaluation::measured(
        passed,
        format!(
            "layout_thrash={}/{}, transition_all={}/{}",
            thrash_count,
            metric_number(max_thrash),
            transition_all_count,
            metric_number(max_transition_all)
        ),
        detail,
    );
    if passed {
        eval
    } else {
        eval.ids(&motion.violated_eu_ids)
    }
}

fn frame_and_stability(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let max_p95 = thresholds.number("max_interaction_p95_frame_ms");
    let max_jitter = thresholds.number("max_neighbor_jitter_px");
    if !has_probe(context.observation, "motion-craft") {
        return Evaluation::new(
            Unknown,
            "motion-craft",
            "Interaction frame budget and neighbor stability evidence is missing.",
        );
    }
    let Some(motion) = context
        .observation
        .and_then(|obs| nullable(&obs.motion_craft))
    else {
        return Evaluation::new(
            Unknown,
            "motion-craft",
            "Interaction frame budget and neighbor stability evidence is missing.",
        );
    };
    let Some(p95) = motion.interaction_p95_frame_ms else {
        return Evaluation::new(
            Unknown,
            "motion-craft",
            "Interaction frame time samples were not captured.",
        );
    };
    let jitter = motion.max_neighbor_jitter_px;
    let passed = p95 <= max_p95 && jitter <= max_jitter;
    let eval = Evaluation::measured(
        passed,
        format!(
            "p95_frame_ms={}/{}, neighbor_jitter_px={}/{}",
            metric_number((p95 * 100.0).round() / 100.0),
            metric_number(max_p95),
            metric_number((jitter * 100.0).round() / 100.0),
            metric_number(max_jitter)
        ),
        "Interactive transitions must maintain frame budget without shifting neighboring EUs.",
    );
    if passed {
        eval
    } else {
        eval.ids(&motion.violated_eu_ids)
    }
}

fn interruptible_retarget(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let require_interruptible = thresholds.flag("require_interruptible_pass");
    let max_stuck = thresholds.number("max_stuck_animations");
    if !has_probe(context.observation, "motion-craft") {
        return Evaluation::new(
            Unknown,
            "motion-craft",
            "Interruptible retargeting evidence is missing.",
        );
    }
    let Some(motion) = context
        .observation
        .and_then(|obs| nullable(&obs.motion_craft))
    else {
        return Evaluation::new(
            Unknown,
            "motion-craft",
            "Interruptible retargeting evidence is missing.",
        );
    };
    let passed = (!require_interruptible || motion.interruptible_passed)
        && (motion.stuck_animations_count as f64) <= max_stuck;
    let eval = Evaluation::measured(
        passed,
        format!(
            "interruptible={}, stuck_animations={}/{}",
            motion.interruptible_passed,
            motion.stuck_animations_count,
            metric_number(max_stuck)
        ),
        "Rapid mid-flight interaction reversals must retarget cleanly with zero stuck animations.",
    );
    if passed {
        eval
    } else {
        eval.ids(&motion.violated_eu_ids)
    }
}

fn response_snappiness(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let max_first = thresholds.number("max_first_response_ms");
    let max_settle = thresholds.number("max_settle_ms");
    let require_reduced = thresholds.flag("require_reduced_motion_settled");
    if !has_probe(context.observation, "motion-craft") {
        return Evaluation::new(
            Unknown,
            "motion-craft",
            "Response snappiness evidence is missing.",
        );
    }
    if require_reduced && !has_probe(context.observation, "reduced-motion") {
        return Evaluation::new(
            Unknown,
            "reduced-motion",
            "Reduced-motion convergence evidence is missing.",
        );
    }
    let Some(motion) = context
        .observation
        .and_then(|obs| nullable(&obs.motion_craft))
    else {
        return Evaluation::new(
            Unknown,
            "motion-craft",
            "Response snappiness evidence is missing.",
        );
    };
    let (Some(first), Some(settle)) = (motion.first_response_ms, motion.max_settle_ms) else {
        return Evaluation::new(
            Unknown,
            "motion-craft",
            "Interaction response or settle timing was not measured.",
        );
    };
    let passed = first <= max_first
        && settle <= max_settle
        && (!require_reduced || motion.reduced_motion_settled);
    let eval = Evaluation::measured(
        passed,
        format!(
            "first_response_ms={}/{}, settle_ms={}/{}, reduced_settled={}",
            metric_number((first * 10.0).round() / 10.0),
            metric_number(max_first),
            metric_number((settle * 10.0).round() / 10.0),
            metric_number(max_settle),
            motion.reduced_motion_settled
        ),
        "Controls must respond immediately, settle within the micro-interaction budget, and converge cleanly under reduced motion.",
    );
    if passed {
        eval
    } else {
        eval.ids(&motion.violated_eu_ids)
    }
}
