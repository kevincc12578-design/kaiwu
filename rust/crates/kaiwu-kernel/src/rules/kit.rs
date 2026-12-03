use std::collections::HashSet;

use kaiwu_contracts::{KitSliderProbeResult, RuleDomain, SliderExtremum};

use super::{
    Evaluation, RegisteredRule, RuleContext, Threshold::Numeric, Thresholds, Unknown, metric_number,
};

pub(super) const RULES: [RegisteredRule; 2] = [
    RegisteredRule::new(
        "KT-01",
        "Slider extreme robustness",
        RuleDomain::Kit,
        true,
        &["kit-extremes"],
        &[
            ("max_console_errors", Numeric(0.0)),
            ("max_overflow_px", Numeric(0.0)),
        ],
        extremes,
    ),
    RegisteredRule::new(
        "KT-02",
        "Global style isolation",
        RuleDomain::Kit,
        true,
        &["kit-extremes"],
        &[("max_global_style_leaks", Numeric(0.0))],
        style_isolation,
    ),
];

fn kit_samples<'a>(context: &RuleContext<'a>) -> Option<&'a [KitSliderProbeResult]> {
    let samples = &context.observation?.kit_probes;
    let measured: HashSet<_> = samples.iter().map(|sample| &sample.component_id).collect();
    (!samples.is_empty()
        && measured.len() == samples.len()
        && !context.contract.nodes.iter().any(|node| {
            node.rendered
                && node
                    .component_ref
                    .as_ref()
                    .is_some_and(|reference| !measured.contains(&reference.registry_id))
        }))
    .then_some(samples)
}

fn extremes(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let max_errors = thresholds.number("max_console_errors");
    let max_overflow = thresholds.number("max_overflow_px");
    let presets = [
        SliderExtremum::Min,
        SliderExtremum::Default,
        SliderExtremum::Max,
    ];
    let Some(samples) = kit_samples(context).filter(|samples| {
        samples.iter().all(|sample| {
            sample.extremes_tested.len() == presets.len()
                && presets.iter().all(|preset| {
                    sample
                        .extremes_tested
                        .iter()
                        .any(|sample| sample.preset == *preset)
                })
        })
    }) else {
        return Evaluation::new(
            Unknown,
            "kit-extremes",
            "Each component requires one sample for min, default, and max presets.",
        );
    };
    let failed: HashSet<_> = samples
        .iter()
        .filter(|sample| {
            sample.extremes_tested.iter().any(|sample| {
                sample.console_errors as f64 > max_errors
                    || sample.overflow_px > max_overflow
                    || !sample.passed
            })
        })
        .map(|sample| &sample.component_id)
        .collect();
    Evaluation::measured(
        failed.is_empty(),
        format!(
            "component_extremes={}/{}",
            samples.len() - failed.len(),
            samples.len()
        ),
        "Each measured preset must complete without console errors or horizontal overflow.",
    )
    .ids(component_nodes(context, &failed))
}

fn style_isolation(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let limit = thresholds.number("max_global_style_leaks");
    let Some(samples) = kit_samples(context) else {
        return Evaluation::new(
            Unknown,
            "kit-style-isolation",
            "Kit style isolation measurements are missing or ambiguous.",
        );
    };
    let leaks: u128 = samples
        .iter()
        .map(|sample| u128::from(sample.global_style_leaks))
        .sum();
    let leaking = samples
        .iter()
        .filter(|sample| sample.global_style_leaks > 0)
        .map(|sample| &sample.component_id)
        .collect();
    Evaluation::measured(
        leaks as f64 <= limit,
        format!("global_style_leaks={leaks}/{}", metric_number(limit)),
        "Component styles must remain scoped to the component.",
    )
    .ids(component_nodes(context, &leaking))
}

fn component_nodes<'a>(context: &RuleContext<'a>, components: &HashSet<&String>) -> Vec<&'a str> {
    context
        .contract
        .nodes
        .iter()
        .filter(|node| {
            node.component_ref
                .as_ref()
                .is_some_and(|reference| components.contains(&reference.registry_id))
        })
        .map(|node| node.id.as_str())
        .collect()
}
