use std::collections::{HashMap, HashSet};

use kaiwu_contracts::{
    DomainId, EUContractGraph, EUContractNode, EULevel, EpistemicOrigin, EpistemicState,
    EpistemicValidation, FORBIDDEN_TREE_KIND_PREFIXES, FalsificationTarget, Mutability, RuleDomain,
    eu_level_index, hash_canonical_value,
};
use serde_json::{Map, Value, json};

use crate::{
    KernelError,
    model::{atom_sections, has_probe, sample_viewports, unique, utf16_sort, wire_name},
};

use super::{
    Evaluation, Fail, Pass, RegisteredRule, RuleContext, Threshold::Numeric, Thresholds, Unknown,
    metric_number,
};

const BASELINE_DRIFT_DETAIL: &str = "The protected baseline digest changed. Expected digest: ";

pub(crate) fn protected_baseline_for_proof(
    results: &[kaiwu_contracts::RuleEvaluationResult],
) -> Option<&str> {
    // Keep this rule input in a v3.6 field that both witness readers retain.
    results
        .iter()
        .find(|rule| rule.rule_id == "GN-04" && rule.verdict == Fail)?
        .detail
        .strip_prefix(BASELINE_DRIFT_DETAIL)?
        .strip_suffix('.')
}

pub(super) const RULES: [RegisteredRule; 5] = [
    RegisteredRule::new(
        "GN-01",
        "EU tree integrity",
        RuleDomain::General,
        false,
        &[],
        &[("max_degree", Numeric(7.0))],
        tree_integrity,
    ),
    RegisteredRule::new(
        "GN-02",
        "Slot, branch, and probe integrity",
        RuleDomain::General,
        false,
        &[],
        &[],
        slot_and_probe_integrity,
    ),
    RegisteredRule::new(
        "GN-03",
        "Atom indexes and epistemic evidence",
        RuleDomain::General,
        false,
        &[],
        &[],
        atom_integrity,
    ),
    RegisteredRule::new(
        "GN-04",
        "Protected regions",
        RuleDomain::General,
        false,
        &[],
        &[],
        preservation,
    ),
    RegisteredRule::new(
        "GN-05",
        "Security and integrity guard",
        RuleDomain::General,
        true,
        &["static-ast"],
        &[
            ("max_forbidden_ast_patterns", Numeric(0.0)),
            ("max_external_requests_blocked", Numeric(0.0)),
            ("max_console_errors", Numeric(0.0)),
        ],
        security_integrity,
    ),
];

fn tree_integrity(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let max_degree = thresholds.number("max_degree");
    let contract = context.contract;
    let mut nodes = HashMap::new();
    let mut violations = Vec::new();
    let mut level_violations = Vec::new();
    let mut observed_degree = 0;
    for node in &contract.nodes {
        if nodes.insert(node.id.as_str(), node).is_some() {
            violations.push(node.id.as_str());
        }
        let degree = node.children_ids.len();
        observed_degree = observed_degree.max(degree);
        if degree as f64 > max_degree
            || unique(&node.children_ids).len() != degree
            || FORBIDDEN_TREE_KIND_PREFIXES
                .iter()
                .any(|prefix| node.node_kind.starts_with(prefix))
        {
            violations.push(&node.id);
        }
    }
    for id in unique(contract.nodes.iter().map(|node| node.id.as_str())) {
        let node = nodes[id];
        let parent = node.parent_id.as_deref().and_then(|id| nodes.get(id));
        let root = node.id == contract.root_id;
        if if root {
            node.parent_id.is_some()
        } else {
            !parent.is_some_and(|parent| parent.children_ids.contains(&node.id))
        } {
            violations.push(&node.id);
        }
        let expected = if root {
            Some(0)
        } else {
            parent.map(|parent| eu_level_index(parent.level) + 1)
        };
        if expected.is_some_and(|level| level != eu_level_index(node.level)) {
            level_violations.push(node.id.as_str());
        }
        for child in &node.children_ids {
            if nodes
                .get(child.as_str())
                .and_then(|child| child.parent_id.as_deref())
                != Some(id)
            {
                violations.push(&node.id);
            }
        }
    }
    let mut visited = HashSet::new();
    let mut pending = vec![(contract.root_id.as_str(), 0)];
    while let Some((id, depth)) = pending.pop() {
        let node = nodes.get(id);
        if node.is_some_and(|node| depth > 5 || eu_level_index(node.level) != depth) {
            level_violations.push(id);
        }
        if let Some(node) = node.filter(|_| visited.insert(id)) {
            pending.extend(node.children_ids.iter().map(|id| (id.as_str(), depth + 1)));
        } else {
            violations.push(id);
        }
    }
    violations.extend(
        contract
            .nodes
            .iter()
            .map(|node| node.id.as_str())
            .filter(|id| !visited.contains(id)),
    );
    let invalid_hierarchy = !level_violations.is_empty();
    violations.extend(level_violations);
    let passed = violations.is_empty();
    let detail = if invalid_hierarchy {
        "EU tree has an invalid level hierarchy. The root must be L0 and children must advance one level through L5."
    } else if passed {
        "Every EU belongs to one rooted tree with reciprocal links and valid branching degree."
    } else {
        "EU tree has invalid links, reachability, node kinds, or branching degree."
    };
    Evaluation::new(
        if passed { Pass } else { Fail },
        format!("max_degree={observed_degree}/{}", metric_number(max_degree)),
        detail,
    )
    .ids(violations)
}

fn slot_and_probe_integrity(context: &RuleContext<'_>, _: &mut Thresholds<'_>) -> Evaluation {
    use kaiwu_contracts::BranchId;
    let contract = context.contract;
    let mut active = Vec::new();
    for domain in &contract.active_domains {
        if !active.contains(&domain) {
            active.push(domain);
        }
    }
    let mut slots = HashMap::new();
    let mut invalid = Vec::new();
    for node in &contract.nodes {
        if let Some(slot) = node.template_slot.as_deref()
            && let Some(previous) = slots.insert(slot, node)
        {
            invalid.extend([&previous.id, &node.id]);
        }
    }
    let mut missing = Vec::new();
    let mut branches = Vec::new();
    for domain in active {
        let (branch, slot) = match domain {
            DomainId::Uiux => (BranchId::AppWorkbench, "primary_surface"),
            DomainId::Web => (BranchId::NarrativeSite, "scroll_narrative"),
            DomainId::ThreeD => (BranchId::Spatial3d, "spatial_stage"),
            DomainId::Kit => (BranchId::WidgetAsset, "widget_root"),
            DomainId::Visual | DomainId::Motion => continue,
        };
        branches.push(branch);
        let candidates: Vec<&EUContractNode> = slots.get(slot).map_or_else(
            || {
                contract
                    .nodes
                    .iter()
                    .filter(|node| node.role == slot)
                    .collect()
            },
            |node| vec![*node],
        );
        invalid.extend(
            candidates
                .iter()
                .filter(|node| node.level != EULevel::L1)
                .map(|node| &node.id),
        );
        if *domain == DomainId::Uiux
            && candidates.is_empty()
            && !contract
                .nodes
                .iter()
                .any(|node| node.rendered && node.level == EULevel::L1)
        {
            missing.push("uiux:primary_surface");
        }
    }
    let metric = format!("slots={}", slots.len());
    if !branches.is_empty() && !branches.contains(&contract.primary_branch) {
        return Evaluation::new(
            Fail,
            metric,
            format!(
                "No active domain owns primary branch {}.",
                wire_name(contract.primary_branch)
            ),
        )
        .ids(invalid);
    }
    if !invalid.is_empty() || !missing.is_empty() {
        let detail = if missing.is_empty() {
            "Invalid slot bindings.".into()
        } else {
            format!("Invalid slot bindings, missing {}.", missing.join(", "))
        };
        return Evaluation::new(Fail, metric, detail).ids(invalid);
    }
    let absent: Vec<_> = context
        .applicable_probes
        .iter()
        .copied()
        .filter(|probe| !has_probe(context.observation, probe))
        .collect();
    let incomplete = context.incomplete_probe_rule_ids;
    if !absent.is_empty() || !incomplete.is_empty() {
        let combined: Vec<_> = absent.iter().chain(incomplete).copied().collect();
        return Evaluation::new(
            Unknown,
            format!(
                "missing_probes={}, incomplete_rules={}",
                absent.len(),
                incomplete.len()
            ),
            format!(
                "Active probe evidence is incomplete: {}.",
                combined.join(", ")
            ),
        );
    }
    Evaluation::new(
        Pass,
        metric,
        "Slot bindings, primary branch, and active probe execution are consistent.",
    )
}

fn needs_assumption(state: &EpistemicState) -> bool {
    matches!(
        state.origin,
        EpistemicOrigin::Inferred | EpistemicOrigin::Hypothesis
    ) && state.validation != EpistemicValidation::Verified
}

fn atom_integrity(context: &RuleContext<'_>, _: &mut Thresholds<'_>) -> Evaluation {
    let contract = context.contract;
    let nodes: HashMap<_, _> = contract
        .nodes
        .iter()
        .map(|node| (node.id.as_str(), node))
        .collect();
    let assumptions: HashSet<_> = contract
        .assumptions
        .iter()
        .map(|record| record.eu_id.as_str())
        .collect();
    let mut atoms = HashMap::new();
    let mut violations = Vec::new();
    let mut bad_atoms = HashSet::new();
    let mut css_variables = HashSet::new();
    let mut evidence_owners = HashSet::new();
    let mut epistemic_violations = Vec::new();
    for (_, section) in atom_sections(&contract.atoms) {
        for (id, atom) in section {
            if atoms
                .insert(id.as_str(), (&atom.used_by, Some(&atom.epistemic)))
                .is_some()
                || *id != atom.atom_id
                || unique(&atom.used_by).len() != atom.used_by.len()
            {
                bad_atoms.insert(id);
            }
            if let Some(css_var) = &atom.css_var
                && !css_variables.insert(css_var)
            {
                bad_atoms.insert(id);
            }
            if atom.epistemic.validation == EpistemicValidation::Falsified {
                bad_atoms.insert(id);
                epistemic_violations.extend(atom.used_by.iter().map(String::as_str));
            }
            for eu in &atom.used_by {
                if !nodes
                    .get(eu.as_str())
                    .is_some_and(|node| node.atom_refs.contains(id))
                {
                    bad_atoms.insert(id);
                    violations.push(eu.as_str());
                }
            }
        }
    }
    for (id, evidence) in &contract.atoms.evidence {
        if atoms
            .insert(id.as_str(), (&evidence.used_by, None))
            .is_some()
            || *id != evidence.atom_id
            || unique(&evidence.used_by).len() != evidence.used_by.len()
        {
            bad_atoms.insert(id);
        }
        for eu in &evidence.used_by {
            if !nodes.contains_key(eu.as_str()) {
                bad_atoms.insert(id);
                violations.push(eu);
            }
            if !evidence.source_ref.trim().is_empty() && !evidence.digest.trim().is_empty() {
                evidence_owners.insert(eu);
            }
        }
    }
    for node in &contract.nodes {
        if unique(&node.atom_refs).len() != node.atom_refs.len()
            || node.atom_refs.iter().any(|id| {
                !atoms
                    .get(id.as_str())
                    .is_some_and(|(used_by, _)| used_by.contains(&node.id))
            })
            || (node.epistemic.validation == EpistemicValidation::Verified
                && (node.epistemic.origin == EpistemicOrigin::Unknown
                    || !evidence_owners.contains(&node.id)))
        {
            violations.push(&node.id);
        }
        let missing_assumption = node.rendered && !assumptions.contains(node.id.as_str());
        if node.epistemic.validation == EpistemicValidation::Falsified
            || (missing_assumption
                && (needs_assumption(&node.epistemic)
                    || node.atom_refs.iter().any(|id| {
                        atoms
                            .get(id.as_str())
                            .and_then(|(_, state)| *state)
                            .is_some_and(needs_assumption)
                            && !assumptions.contains(id.as_str())
                    })))
        {
            epistemic_violations.push(&node.id);
        }
    }
    let epistemic_failure = !epistemic_violations.is_empty();
    let failed = epistemic_failure || !bad_atoms.is_empty() || !violations.is_empty();
    let detail = if epistemic_failure {
        "An EU or atom is falsified, or a rendered inference has no assumption record."
    } else if failed {
        "Atom indexes or verified EU provenance is inconsistent."
    } else {
        "Atom indexes and epistemic evidence are consistent."
    };
    Evaluation::new(
        if failed { Fail } else { Pass },
        format!("invalid_atoms={}", bad_atoms.len()),
        detail,
    )
    .ids(violations.into_iter().chain(epistemic_violations))
    .target_if(epistemic_failure, FalsificationTarget::InputAssumption)
}

pub fn compute_locked_digest(contract: &EUContractGraph) -> Result<String, KernelError> {
    let locked: Vec<_> = contract
        .nodes
        .iter()
        .filter(|node| node.mutable == Mutability::Locked)
        .collect();
    let ids: HashSet<_> = locked.iter().map(|node| &node.id).collect();
    let refs: HashSet<_> = locked.iter().flat_map(|node| &node.atom_refs).collect();
    let mut opaque = contract.opaque_artifact_refs.clone();
    utf16_sort(&mut opaque);
    let nodes = locked
        .iter()
        .map(|node| Ok((node.id.clone(), serde_json::to_value(node)?)))
        .collect::<Result<Map<String, Value>, serde_json::Error>>()?;
    let edges = contract
        .edges
        .iter()
        .filter(|edge| {
            ids.contains(&edge.source_eu_id)
                || ids.contains(&edge.target_eu_id)
                || opaque.contains(&edge.edge_id)
                || edge
                    .evidence_ref
                    .as_ref()
                    .is_some_and(|id| opaque.contains(id))
        })
        .map(|edge| Ok((edge.edge_id.clone(), serde_json::to_value(edge)?)))
        .collect::<Result<Map<String, Value>, serde_json::Error>>()?;
    let strip_used_by = |mut value: Value| {
        if let Some(object) = value.as_object_mut() {
            object.remove("usedBy");
        }
        value
    };
    let mut atoms = Map::new();
    for (name, map) in atom_sections(&contract.atoms) {
        let entries = map
            .iter()
            .filter(|(id, _)| refs.contains(id))
            .map(|(id, atom)| Ok((id.clone(), strip_used_by(serde_json::to_value(atom)?))))
            .collect::<Result<Map<String, Value>, serde_json::Error>>()?;
        atoms.insert(name.into(), Value::Object(entries));
    }
    let evidence = contract
        .atoms
        .evidence
        .iter()
        .filter(|(id, _)| refs.contains(id))
        .map(|(id, atom)| Ok((id.clone(), strip_used_by(serde_json::to_value(atom)?))))
        .collect::<Result<Map<String, Value>, serde_json::Error>>()?;
    atoms.insert("evidence".into(), Value::Object(evidence));
    Ok(hash_canonical_value(
        &json!({"nodes": nodes, "edges": edges, "atoms": atoms, "opaqueArtifactRefs": opaque}),
    ))
}

fn preservation(context: &RuleContext<'_>, _: &mut Thresholds<'_>) -> Evaluation {
    let contract = context.contract;
    let digest = context.locked_digest;
    let locked = || {
        contract
            .nodes
            .iter()
            .filter(|node| node.mutable == Mutability::Locked)
            .map(|node| &node.id)
    };
    if let Some(base) = context
        .expected_base_locked_digest
        .filter(|base| *base != digest)
    {
        return Evaluation::new(Fail, digest, format!("{BASELINE_DRIFT_DETAIL}{base}."))
            .ids(locked());
    }
    let blocking: Vec<_> = contract
        .unresolved_regions
        .iter()
        .filter(|region| region.blocks_release)
        .map(|region| region.region_id.as_str())
        .collect();
    if !blocking.is_empty() {
        return Evaluation::new(
            Fail,
            digest,
            format!("Unresolved release boundaries: {}.", blocking.join(", ")),
        )
        .target_if(true, FalsificationTarget::InputAssumption);
    }
    let rendered: Vec<_> = contract
        .nodes
        .iter()
        .filter(|node| node.rendered && node.mutable == Mutability::Locked)
        .collect();
    if !rendered.is_empty() {
        let views = sample_viewports(context.observation)
            .filter(|_| has_probe(context.observation, "viewport-layout"));
        let Some(views) = views else {
            return Evaluation::new(
                Unknown,
                digest,
                "Rendered LOCKED EUs require complete viewport evidence.",
            )
            .ids(locked());
        };
        if rendered.iter().any(|node| {
            views.iter().any(|view| {
                view.bound_eu_ids
                    .iter()
                    .filter(|id| **id == node.id)
                    .count()
                    != 1
                    || view.duplicate_eu_ids.contains(&node.id)
                    || view.occluded_text_eu_ids.contains(&node.id)
            })
        }) {
            return Evaluation::new(
                Fail,
                digest,
                "At least one rendered LOCKED EU lost its unique visible binding.",
            )
            .ids(locked());
        }
    }
    Evaluation::new(
        Pass,
        digest,
        "Protected regions satisfy the preservation gate.",
    )
}

fn security_integrity(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let max_patterns = thresholds.number("max_forbidden_ast_patterns");
    let max_requests = thresholds.number("max_external_requests_blocked");
    let max_errors = thresholds.number("max_console_errors");
    let Some(observation) = context
        .observation
        .filter(|_| has_probe(context.observation, "static-ast"))
    else {
        return Evaluation::new(
            Unknown,
            "static-ast",
            "Static audit execution evidence is missing.",
        );
    };
    let patterns = observation.ast_audit.forbidden_patterns_found.len();
    let requests = observation.external_requests_blocked.len();
    let errors = observation.console_errors.len();
    let passed = observation.ast_audit.passed
        && patterns as f64 <= max_patterns
        && requests as f64 <= max_requests
        && errors as f64 <= max_errors;
    Evaluation::measured(
        passed,
        format!(
            "forbidden_ast_patterns={patterns}/{}, external_requests_blocked={requests}/{}, console_errors={errors}/{}",
            metric_number(max_patterns),
            metric_number(max_requests),
            metric_number(max_errors)
        ),
        if passed {
            "The static audit and runtime security checks passed."
        } else {
            "Static audit or runtime security limits were violated."
        },
    )
}
