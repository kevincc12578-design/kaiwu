use std::collections::HashMap;

use kaiwu_contracts::{EULevel, FalsificationTarget, RuleDomain};

use crate::model::{sample_viewports, unique};

use super::{
    Evaluation, Fail, RegisteredRule, RuleContext, Threshold::Numeric, Thresholds, Unknown,
    metric_number, uiux::max_overflow,
};

pub(super) const RULES: [RegisteredRule; 2] = [
    RegisteredRule::new(
        "WB-01",
        "Monotonic scroll to end",
        RuleDomain::Web,
        true,
        &["scroll-monotonic"],
        &[("min_scroll_samples", Numeric(2.0))],
        scroll_integrity,
    ),
    RegisteredRule::new(
        "WB-02",
        "Responsive narrative visibility",
        RuleDomain::Web,
        true,
        &["viewport-layout"],
        &[
            ("max_overflow_px", Numeric(0.0)),
            ("min_visible_text_nodes", Numeric(1.0)),
        ],
        narrative_layout,
    ),
];

fn scroll_integrity(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let minimum = thresholds.number("min_scroll_samples");
    let Some(scroll) = context
        .observation
        .and_then(|obs| obs.scroll.as_ref())
        .filter(|scroll| scroll.samples.len() as f64 >= minimum)
    else {
        return Evaluation::new(
            Unknown,
            "scroll-monotonic",
            "Scroll evidence needs an ordered sequence of samples.",
        );
    };
    let mut progress = HashMap::new();
    let mut previous_y = f64::NEG_INFINITY;
    let mut monotonic = true;
    for sample in &scroll.samples {
        monotonic &= sample.scroll_y >= previous_y;
        previous_y = sample.scroll_y;
        for (chapter, value) in &sample.chapters {
            if let Some(previous) = progress.insert(chapter, *value) {
                monotonic &= *value >= previous;
            }
        }
    }
    let passed = scroll.monotonic && monotonic && scroll.reached_end;
    Evaluation::measured(
        passed,
        format!(
            "scroll_samples={}, end_reached={}",
            scroll.samples.len(),
            scroll.reached_end
        ),
        if passed {
            "Scroll progresses monotonically and reaches the end."
        } else {
            "Scroll regressed or failed to reach the end."
        },
    )
}

fn narrative_layout(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let max_overflow_px = thresholds.number("max_overflow_px");
    let min_text = thresholds.number("min_visible_text_nodes");
    if !context.contract.nodes.iter().any(|node| {
        node.level == EULevel::L1
            && node.rendered
            && node.parent_id.as_ref() == Some(&context.contract.root_id)
    }) {
        return Evaluation::new(
            Fail,
            "narrative_surfaces=0",
            "The narrative requires a rendered L1 surface.",
        )
        .target_if(true, FalsificationTarget::RuleApplicability);
    }
    let Some(views) = sample_viewports(context.observation) else {
        return Evaluation::new(
            Unknown,
            "viewport-layout",
            "Narrative layout evidence requires all prescribed breakpoints.",
        );
    };
    let ids = unique(views.iter().flat_map(|view| &view.occluded_text_eu_ids));
    let overflow = max_overflow(views);
    let text = views
        .iter()
        .map(|view| view.text_node_count)
        .min()
        .unwrap_or_default();
    let passed = overflow <= max_overflow_px && text as f64 >= min_text && ids.is_empty();
    Evaluation::measured(passed, format!("overflow_px={}, min_visible_text_nodes={text}, occluded_eus={}",
        metric_number(overflow), ids.len()),
        "Narrative text must be visible and unobstructed, with no horizontal overflow at any breakpoint.").ids(ids)
}
