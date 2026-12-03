use kaiwu_contracts::{RuleDomain, Viewport};

use crate::model::wire_name;

use super::{
    Evaluation, RegisteredRule, RuleContext, Threshold::Numeric, Thresholds, Unknown, metric_number,
};

pub(super) const RULES: [RegisteredRule; 3] = [
    RegisteredRule::new(
        "V-01",
        "Desktop composition budget",
        RuleDomain::Visual,
        true,
        &["visual-composition"],
        &[
            ("max_header_ratio", Numeric(0.10)),
            ("max_first_fold_doc_ratio", Numeric(1.45)),
        ],
        composition,
    ),
    RegisteredRule::new(
        "V-02",
        "Sampled text contrast",
        RuleDomain::Visual,
        true,
        &["visual-contrast"],
        &[
            ("min_normal_text_contrast", Numeric(4.5)),
            ("min_large_text_contrast", Numeric(3.0)),
            ("max_contrast_violations", Numeric(0.0)),
        ],
        contrast,
    ),
    RegisteredRule::new(
        "V-03",
        "Text clipping and control visibility",
        RuleDomain::Visual,
        true,
        &["visual-composition"],
        &[
            ("max_clipped_text_elements", Numeric(0.0)),
            ("max_zero_size_interactive_controls", Numeric(0.0)),
        ],
        clipping,
    ),
];

fn composition(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let max_header = thresholds.number("max_header_ratio");
    let max_fold = thresholds.number("max_first_fold_doc_ratio");
    let Some(desktop) = context
        .observation
        .and_then(|obs| obs.visual_composition.as_ref())
        .and_then(|samples| {
            samples
                .iter()
                .find(|sample| sample.viewport == Viewport::Desktop)
        })
    else {
        return Evaluation::new(
            Unknown,
            "visual-composition",
            "Desktop composition evidence at 1440x900 is missing.",
        );
    };
    Evaluation::measured(
        desktop.header_ratio <= max_header && desktop.first_fold_doc_ratio <= max_fold,
        format!(
            "header_ratio={}/{}, doc_ratio={}/{}",
            metric_number(desktop.header_ratio),
            metric_number(max_header),
            metric_number(desktop.first_fold_doc_ratio),
            metric_number(max_fold)
        ),
        "Desktop header height and document height relative to the viewport.",
    )
}

fn contrast(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let min_normal = thresholds.number("min_normal_text_contrast");
    let min_large = thresholds.number("min_large_text_contrast");
    let limit = thresholds.number("max_contrast_violations");
    let Some(contrast) = context
        .observation
        .and_then(|obs| crate::model::nullable(&obs.visual_contrast))
    else {
        return Evaluation::new(
            Unknown,
            "visual-contrast",
            "Text contrast evidence is missing.",
        );
    };
    let violations: Vec<_> = contrast
        .violations
        .iter()
        .filter(|sample| {
            sample.ratio
                < if sample.is_large_text {
                    min_large
                } else {
                    min_normal
                }
        })
        .collect();
    let detail = if violations.is_empty() {
        format!(
            "Computed text-to-surface contrast sampled at {} text nodes.",
            contrast.checked_nodes
        )
    } else {
        violations
            .iter()
            .map(|sample| {
                let label = if sample.eu_id.is_empty() {
                    &sample.text_preview
                } else {
                    &sample.eu_id
                };
                format!("{label} ({:.3}:1)", sample.ratio)
            })
            .collect::<Vec<_>>()
            .join(", ")
    };
    Evaluation::measured(
        violations.len() as f64 <= limit,
        format!(
            "contrast_violations={}/{}",
            violations.len(),
            metric_number(limit)
        ),
        detail,
    )
    .ids(
        violations
            .iter()
            .map(|sample| &sample.eu_id)
            .filter(|id| !id.is_empty()),
    )
}

fn clipping(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let max_clipped = thresholds.number("max_clipped_text_elements");
    let max_zero = thresholds.number("max_zero_size_interactive_controls");
    let Some(samples) = context
        .observation
        .and_then(|obs| obs.visual_composition.as_ref())
        .filter(|samples| !samples.is_empty())
    else {
        return Evaluation::new(
            Unknown,
            "visual-composition",
            "Viewport clipping and control visibility evidence is missing.",
        );
    };
    let metrics = samples
        .iter()
        .map(|sample| {
            format!(
                "{} clipped={}/{}, zero_size_controls={}/{}",
                wire_name(sample.viewport),
                sample.clipped_text_eu_ids.len(),
                metric_number(max_clipped),
                sample.zero_size_interactive_count,
                metric_number(max_zero)
            )
        })
        .collect::<Vec<_>>();
    let clipped = samples
        .iter()
        .filter(|sample| sample.clipped_text_eu_ids.len() as f64 > max_clipped)
        .flat_map(|sample| &sample.clipped_text_eu_ids)
        .collect::<Vec<_>>();
    let passed = clipped.is_empty()
        && !samples
            .iter()
            .any(|sample| sample.zero_size_interactive_count as f64 > max_zero);
    Evaluation::measured(
        passed,
        metrics.join(" | "),
        "Text clipping and zero-size interactive controls at each measured viewport.",
    )
    .ids(clipped)
}
