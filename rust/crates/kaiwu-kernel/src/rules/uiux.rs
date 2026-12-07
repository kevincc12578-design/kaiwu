use std::collections::{HashMap, HashSet};

use kaiwu_contracts::{
    AssertionValue, CausalEdgeType, EUContractGraph, FORBIDDEN_DEFENSIVE_MICROCOPY,
    FalsificationTarget, InteractionReplayResult, ParamValue, RuleDomain, ViewportMeasurement,
};

use crate::model::{atom_sections, has_probe, sample_viewports, unique};

use super::{
    Evaluation, Fail, NotApplicable, RegisteredRule, RuleContext,
    Threshold::{Flag, Numeric},
    Thresholds, Unknown, metric_number,
};

pub(super) const RULES: [RegisteredRule; 4] = [
    RegisteredRule::new(
        "UI-01",
        "Responsive overflow",
        RuleDomain::Uiux,
        true,
        &["viewport-layout"],
        &[("max_overflow_px", Numeric(0.0))],
        layout,
    ),
    RegisteredRule::new(
        "UI-02",
        "Computed tokens and reduced motion",
        RuleDomain::Uiux,
        true,
        &["token-computed", "reduced-motion"],
        &[
            ("min_token_coverage", Numeric(1.0)),
            ("require_reduced_motion", Flag(true)),
        ],
        tokens,
    ),
    RegisteredRule::new(
        "UI-03",
        "FSM and keyboard replay",
        RuleDomain::Uiux,
        true,
        &[],
        &[("min_causal_edges", Numeric(0.0))],
        interactions,
    ),
    RegisteredRule::new(
        "UI-04",
        "Bitmap, EU bindings, and copy",
        RuleDomain::Uiux,
        true,
        &["viewport-layout"],
        &[
            ("max_non_allowed_bitmap_ratio", Numeric(0.0)),
            ("min_eu_binding_coverage", Numeric(1.0)),
            ("max_defensive_microcopy_hits", Numeric(0.0)),
        ],
        visual_integrity,
    ),
];

pub fn defensive_microcopy_hits<'a>(
    text_blocks: impl IntoIterator<Item = &'a str>,
) -> Vec<&'static str> {
    let normalized: Vec<_> = text_blocks
        .into_iter()
        .map(|text| text.split_whitespace().collect::<Vec<_>>().join(" "))
        .collect();
    FORBIDDEN_DEFENSIVE_MICROCOPY
        .iter()
        .copied()
        .filter(|phrase| normalized.iter().any(|text| text.contains(phrase)))
        .collect()
}

pub(super) fn max_overflow(views: &[ViewportMeasurement]) -> f64 {
    views
        .iter()
        .map(|view| {
            view.horizontal_overflow_px
                .max(view.scroll_width as f64 - view.client_width as f64)
        })
        .fold(f64::NEG_INFINITY, f64::max)
}

fn layout(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let limit = thresholds.number("max_overflow_px");
    let Some(views) = sample_viewports(context.observation) else {
        return Evaluation::new(
            Unknown,
            "viewport-layout",
            "Exactly one layout sample is required at each prescribed breakpoint.",
        );
    };
    let overflow = max_overflow(views);
    Evaluation::measured(
        overflow <= limit,
        format!(
            "overflow_px={}/{}",
            metric_number(overflow),
            metric_number(limit)
        ),
        "Horizontal overflow across all three breakpoints.",
    )
}

fn tokens(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let minimum = thresholds.number("min_token_coverage");
    let require_motion = thresholds.flag("require_reduced_motion");
    let Some((views, observation)) = sample_viewports(context.observation).zip(context.observation)
    else {
        return Evaluation::new(
            Unknown,
            "token-computed",
            "Token measurements require all three breakpoints.",
        );
    };
    let names = unique(atom_sections(&context.contract.atoms).into_iter().flat_map(
        |(_, atoms)| {
            atoms
                .values()
                .filter_map(|atom| atom.css_var.as_deref().filter(|name| !name.is_empty()))
        },
    ));
    let mut total = 0;
    let mut good = 0;
    for view in views {
        for name in &names {
            let Some(token) = view.computed_tokens.get(*name) else {
                return Evaluation::new(
                    Unknown,
                    "token-computed",
                    "At least one required CSS variable has no measurement.",
                );
            };
            total += 1;
            if token.declared && token.referenced && !token.resolved_value.trim().is_empty() {
                good += 1;
            }
        }
    }
    if require_motion {
        if !has_probe(Some(observation), "reduced-motion") {
            return Evaluation::new(
                Unknown,
                "reduced-motion",
                "Reduced-motion execution evidence is missing.",
            );
        }
        if !observation.ast_audit.has_reduced_motion_query {
            return Evaluation::measured(
                false,
                "reduced_motion=false",
                "The reduced-motion media query is missing.",
            );
        }
    }
    if total == 0 {
        return Evaluation::new(
            NotApplicable,
            "tokens=0",
            "The contract declares no CSS tokens to measure.",
        );
    }
    Evaluation::measured(
        good as f64 / total as f64 >= minimum,
        format!("token_coverage={good}/{total}"),
        "Each required token must be declared, referenced, and resolved at every breakpoint.",
    )
}

fn interactive(edge: CausalEdgeType) -> bool {
    matches!(
        edge,
        CausalEdgeType::TriggersState
            | CausalEdgeType::RestoresFocus
            | CausalEdgeType::FiltersView
            | CausalEdgeType::ModulatesNeighbor
            | CausalEdgeType::ScrollsIndependently
    )
}

fn replay_inputs(contract: &EUContractGraph) -> (Vec<usize>, Vec<&str>) {
    let mut edges: Vec<_> = contract
        .edges
        .iter()
        .enumerate()
        .filter_map(|(index, edge)| {
            (interactive(edge.edge_type)
                || edge
                    .replay_plan
                    .as_ref()
                    .is_some_and(|plan| !plan.steps.is_empty()))
            .then_some(index)
        })
        .collect();
    let node_ids: HashSet<_> = contract.nodes.iter().map(|node| node.id.as_str()).collect();
    let mut invalid = Vec::new();
    for node in &contract.nodes {
        let Some(fsm) = &node.fsm else {
            continue;
        };
        if !fsm.states.contains(&fsm.initial) {
            invalid.push(node.id.as_str());
        }
        for transition in &fsm.transitions {
            let mut found = false;
            for (index, edge) in contract.edges.iter().enumerate().filter(|(_, edge)| {
                edge.source_eu_id == node.id
                    && edge.target_eu_id == transition.target_eu_id
                    && edge.edge_type == transition.causal_edge
            }) {
                let _ = edge;
                found = true;
                if !edges.contains(&index) {
                    edges.push(index);
                }
            }
            if !found || !fsm.states.contains(&transition.target) {
                invalid.push(&node.id);
            }
        }
    }
    let mut edge_ids = HashSet::new();
    for &index in &edges {
        let edge = &contract.edges[index];
        if !edge_ids.insert(&edge.edge_id)
            || !node_ids.contains(edge.source_eu_id.as_str())
            || !node_ids.contains(edge.target_eu_id.as_str())
        {
            invalid.push(&edge.source_eu_id);
        }
    }
    (edges, unique(invalid))
}

fn replay_result(checks: Vec<(&str, Vec<&InteractionReplayResult>)>, probe: &str) -> Evaluation {
    let missing: Vec<_> = checks
        .iter()
        .filter_map(|(eu, samples)| (samples.len() != 1 || !samples[0].executed).then_some(*eu))
        .collect();
    if !missing.is_empty() {
        return Evaluation::new(
            Unknown,
            probe,
            "Replay evidence is missing, ambiguous, or unexecuted.",
        )
        .ids(missing);
    }
    let failed: Vec<_> = checks
        .iter()
        .filter_map(|(eu, samples)| (!samples[0].passed).then_some(*eu))
        .collect();
    Evaluation::measured(
        failed.is_empty(),
        format!("replays={}/{}", checks.len() - failed.len(), checks.len()),
        "Executed replays must satisfy the declared interaction or focus contract.",
    )
    .ids(failed)
}

fn interactions(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let minimum_edges = thresholds.number("min_causal_edges");
    let contract = context.contract;
    if (contract.edges.len() as f64) < minimum_edges {
        return Evaluation::new(
            Fail,
            format!(
                "causal_edges={}/{}",
                contract.edges.len(),
                metric_number(minimum_edges)
            ),
            "The policy requires more declared causal edges.",
        )
        .target_if(true, FalsificationTarget::RuleApplicability);
    }
    let Some(observation) = context.observation else {
        return Evaluation::new(
            Unknown,
            "interaction",
            "Interaction observation is missing.",
        );
    };
    let (edges, invalid) = replay_inputs(contract);
    if !invalid.is_empty() {
        return Evaluation::new(
            Fail,
            "fsm-contract",
            "The FSM has invalid states, targets, or causal edge declarations.",
        )
        .ids(invalid)
        .target_if(true, FalsificationTarget::InputAssumption);
    }
    let probe = if edges.is_empty() {
        "keyboard-focus"
    } else {
        "fsm-replay"
    };
    if !has_probe(Some(observation), probe) {
        return Evaluation::new(
            Unknown,
            probe,
            format!("Execution evidence for {probe} is missing."),
        );
    }
    if !edges.is_empty() {
        let checks = edges
            .into_iter()
            .map(|index| {
                let edge = &contract.edges[index];
                (
                    edge.source_eu_id.as_str(),
                    observation
                        .interactions
                        .iter()
                        .filter(|sample| {
                            sample.edge_id == edge.edge_id && sample.edge_type == edge.edge_type
                        })
                        .collect(),
                )
            })
            .collect();
        return replay_result(checks, probe);
    }
    let rendered = || contract.nodes.iter().filter(|node| node.rendered);
    let mut slots: Vec<_> = rendered()
        .filter(|node| {
            node.assertions.iter().any(|assertion| {
                assertion.rule_id == "UI-03"
                    && ["requireKeyboardFocus", "requireFocusRing"]
                        .iter()
                        .any(|key| {
                            matches!(
                                assertion.params.get(*key),
                                Some(AssertionValue::Scalar(ParamValue::Boolean(true)))
                            )
                        })
            })
        })
        .collect();
    if slots.is_empty() {
        slots.extend(rendered().filter(|node| node.template_slot.is_some()));
    }
    if slots.is_empty() {
        return Evaluation::new(
            Unknown,
            probe,
            "An empty FSM requires a focus measurement for declared rendered slots.",
        );
    }
    let checks = slots.iter().map(|node| {
        let edge_id = format!("keyboard-focus:{}", node.id);
        (node.id.as_str(), observation.interactions.iter().filter(|sample| {
            sample.edge_type == CausalEdgeType::RestoresFocus && (sample.edge_id == edge_id
                || matches!(sample.metrics.get("euId"), Some(ParamValue::Text(id)) if *id == node.id))
        }).collect())
    }).collect();
    replay_result(checks, probe)
}

fn visual_integrity(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let max_bitmap = thresholds.number("max_non_allowed_bitmap_ratio");
    let min_binding = thresholds.number("min_eu_binding_coverage");
    let max_copy = thresholds.number("max_defensive_microcopy_hits");
    let Some(views) = sample_viewports(context.observation) else {
        return Evaluation::new(
            Unknown,
            "viewport-layout",
            "Bitmap, binding, and copy evidence require all three breakpoints.",
        );
    };
    let expected: Vec<_> = context
        .contract
        .nodes
        .iter()
        .filter(|node| node.rendered)
        .map(|node| &node.id)
        .collect();
    let mut violations = Vec::new();
    let mut minimum: f64 = 1.0;
    for view in views {
        let mut counts = HashMap::new();
        for id in &view.bound_eu_ids {
            *counts.entry(id).or_insert(0) += 1;
        }
        violations.extend(
            unique(view.bound_eu_ids.iter())
                .into_iter()
                .filter(|id| counts[id] > 1),
        );
        violations.extend(&view.duplicate_eu_ids);
        if !expected.is_empty() {
            let missing: Vec<_> = expected
                .iter()
                .copied()
                .filter(|id| counts.get(id) != Some(&1) || view.duplicate_eu_ids.contains(id))
                .collect();
            let coverage = (expected.len() - missing.len()) as f64 / expected.len() as f64;
            minimum = minimum.min(coverage);
            if coverage < min_binding {
                violations.extend(missing);
            }
        }
    }
    let bitmap = views
        .iter()
        .map(|view| view.non_allowed_bitmap_area_ratio)
        .fold(f64::NEG_INFINITY, f64::max);
    // The signed viewport probe matches the forbidden phrases against visible text.
    let hits: usize = views
        .iter()
        .map(|view| view.defensive_microcopy_hits.len())
        .sum();
    let failed = !violations.is_empty() || bitmap > max_bitmap || hits as f64 > max_copy;
    Evaluation::measured(
        !failed,
        format!(
            "bitmap_ratio={}, eu_coverage={}, copy_hits={hits}",
            metric_number(bitmap),
            metric_number(minimum)
        ),
        "Verify approved bitmap use, unique bindings for rendered EUs, and visible copy.",
    )
    .ids(violations)
}
