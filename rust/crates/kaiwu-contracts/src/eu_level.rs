use std::{collections::HashMap, fmt, sync::LazyLock};

use regex::Regex;
use serde::{Deserialize, Serialize};

use crate::{EUContractGraph, EUContractNode};

pub const EU_LEVEL_HIERARCHY_INVALID: &str = "EU_LEVEL_HIERARCHY_INVALID";
pub const RAW_EU_ID_NAME_PATTERN: &str = r"(?-u:\beu_L\d+_[a-zA-Z0-9_]+)";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum EULevel {
    L0,
    L1,
    L2,
    L3,
    L4,
    L5,
}

const LEVELS: [EULevel; 6] = [
    EULevel::L0,
    EULevel::L1,
    EULevel::L2,
    EULevel::L3,
    EULevel::L4,
    EULevel::L5,
];

impl fmt::Display for EULevel {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "L{}", eu_level_index(*self))
    }
}

pub fn eu_level_index(level: EULevel) -> usize {
    level as usize
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EuLevelViolation {
    pub node_id: String,
    pub actual_level: EULevel,
    pub expected_level: String,
    pub parent_id: Option<String>,
    pub reason: String,
}

pub fn find_eu_level_violations(contract: &EUContractGraph) -> Vec<EuLevelViolation> {
    eu_level_violations_by_index(contract)
        .into_iter()
        .map(|(_, violation)| violation)
        .collect()
}

pub(crate) fn eu_level_violations_by_index(
    contract: &EUContractGraph,
) -> Vec<(usize, EuLevelViolation)> {
    let nodes = &contract.nodes;
    let indices: HashMap<_, _> = nodes
        .iter()
        .enumerate()
        .map(|(index, node)| (node.id.as_str(), index))
        .collect();
    let root = indices.get(contract.root_id.as_str()).copied();
    let mut violations = Vec::new();
    let mut reported = vec![false; nodes.len()];

    if let Some(index) = root.filter(|&index| nodes[index].level != EULevel::L0) {
        reported[index] = true;
        violations.push((
            index,
            violation(
                &nodes[index],
                Some(EULevel::L0),
                "The root EU must have level L0.".into(),
            ),
        ));
    }

    // Check all declared parent links, including links outside the root's tree.
    for (index, node) in nodes.iter().enumerate() {
        if node.id == contract.root_id {
            continue;
        }
        let Some(parent_index) = node.parent_id.as_deref().and_then(|id| indices.get(id)) else {
            continue;
        };
        let parent = &nodes[*parent_index];
        let expected_index = eu_level_index(parent.level) + 1;
        let expected = LEVELS.get(expected_index).copied();
        if Some(node.level) != expected {
            reported[index] = true;
            let reason = format!(
                "EU {} has level {}, expected L{expected_index} under parent {} ({}).",
                node.id, node.level, parent.id, parent.level
            );
            violations.push((index, violation(node, expected, reason)));
        }
    }

    let mut visited = vec![false; nodes.len()];
    let mut pending: Vec<_> = root.into_iter().map(|index| (index, 0)).collect();
    while let Some((index, depth)) = pending.pop() {
        let node = &nodes[index];
        let expected = LEVELS.get(depth).copied();
        if !reported[index] && Some(node.level) != expected {
            reported[index] = true;
            let reason = match expected {
                Some(level) => format!(
                    "EU {} has level {}, expected {level} at tree depth {depth}.",
                    node.id, node.level
                ),
                None => format!(
                    "EU {} has level {} at tree depth {depth}, exceeding L5.",
                    node.id, node.level
                ),
            };
            violations.push((index, violation(node, expected, reason)));
        }
        // Reaching a previously visited node can reveal an inconsistent depth.
        if visited[index] {
            continue;
        }
        visited[index] = true;
        pending.extend(
            node.children_ids
                .iter()
                .filter_map(|id| indices.get(id.as_str()).map(|&child| (child, depth + 1))),
        );
    }
    violations
}

fn violation(
    node: &EUContractNode,
    expected_level: Option<EULevel>,
    reason: String,
) -> EuLevelViolation {
    EuLevelViolation {
        node_id: node.id.clone(),
        actual_level: node.level,
        expected_level: expected_level.map_or_else(|| "OVERFLOW".into(), |level| level.to_string()),
        parent_id: node.parent_id.clone(),
        reason,
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RawEuNameViolation {
    pub eu_id: String,
    pub name: String,
    pub message: String,
}

pub fn find_raw_eu_display_name_violations(contract: &EUContractGraph) -> Vec<RawEuNameViolation> {
    static PATTERN: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(RAW_EU_ID_NAME_PATTERN).expect("valid raw EU name pattern"));
    contract.nodes.iter().filter_map(|node| {
        let trimmed = node.name.trim_matches(js_whitespace);
        let message = if trimmed.is_empty() {
            format!("EU \"{}\" display name must not be empty", node.id)
        } else if PATTERN.is_match(trimmed) {
            format!("EU \"{}\" display name \"{}\" must be human-readable instead of a raw eu_L* identifier",
                node.id, node.name)
        } else {
            return None;
        };
        Some(RawEuNameViolation { eu_id: node.id.clone(), name: node.name.clone(), message })
    }).collect()
}

fn js_whitespace(ch: char) -> bool {
    matches!(ch, '\u{0009}'..='\u{000d}' | ' ' | '\u{00a0}' | '\u{1680}' | '\u{2000}'..='\u{200a}'
        | '\u{2028}' | '\u{2029}' | '\u{202f}' | '\u{205f}' | '\u{3000}' | '\u{feff}')
}
