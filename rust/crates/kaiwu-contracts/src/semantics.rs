use std::collections::{BTreeMap, BTreeSet, HashMap};

use serde::{Deserialize, Serialize};

use crate::{
    AtomValue, DomainId, EU_LEVEL_HIERARCHY_INVALID, EUContractGraph, EUContractNode, Extensions,
    Mutability, SchemaVersion, SpatialTier, find_eu_level_violations,
};

pub const STANDARD_SEMANTIC_NODE_KINDS: &[&str] = &[
    "workspace.shell",
    "chrome.topbar",
    "chrome.brand",
    "chrome.nav",
    "chrome.search",
    "chrome.action",
    "workbench.stage",
    "workbench.kpi_strip",
    "workbench.focal_metric",
    "workbench.chart_panel",
    "workbench.timeline_board",
    "workbench.feed_list",
    "workbench.inspector_panel",
    "workbench.report_panel",
    "narrative.stage",
    "narrative.hero",
    "narrative.chapter",
    "narrative.manifesto",
    "narrative.specimen_grid",
    "narrative.specimen_card",
    "narrative.comparison_deck",
    "spatial.webgl_stage",
    "spatial.dom_proxy",
    "spatial.parameter_console",
    "spatial.fallback_stage",
    "overlay.dialog",
    "overlay.drawer",
    "feedback.toast",
    "feedback.status_bar",
];

pub const DISALLOWED_LEGACY_NODE_KINDS: &[&str] = &[
    "region.semantic",
    "semantic.group",
    "semantic.button",
    "product",
    "territory",
    "region",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ContentDensity {
    Hero,
    Editorial,
    DenseData,
    Ambient,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum VisualPriority {
    Focal,
    Primary,
    Secondary,
    Chrome,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentBrief {
    pub intent: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub domain_entities: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub density: Option<ContentDensity>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub visual_priority: Option<VisualPriority>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub data_binding_key: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lock_rationale: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub upgrade_notes: Option<String>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SlotCompositionEntry {
    pub slot_eu_id: String,
    pub primitive_id: String,
    pub role: String,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentQualityBar {
    pub min_interactive_flows: u64,
    pub min_distinct_states: u64,
    pub supports_multi_palette: bool,
    pub supports_dual_theme: bool,
    pub supports_layout_flip: bool,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FlagshipSemantics {
    pub domain: String,
    pub audience: String,
    pub narrative_arc: Vec<String>,
    pub art_direction_thesis: String,
    pub content_quality_bar: ContentQualityBar,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub slot_composition: Option<Vec<SlotCompositionEntry>>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SemanticContentPayload {
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub domain: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub art_direction_thesis: Option<String>,
    pub narrative_atoms: BTreeMap<String, AtomValue>,
    pub node_briefs: BTreeMap<String, SemanticNodeBrief>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SemanticNodeBrief {
    pub name: String,
    pub intent: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub data_binding_key: Option<String>,
    pub mutable: Mutability,
}

pub fn extract_semantic_content(contract: &EUContractGraph) -> SemanticContentPayload {
    let flagship = contract.flagship_semantics.as_ref();
    SemanticContentPayload {
        title: contract.title.clone(),
        domain: flagship.map(|semantics| semantics.domain.clone()),
        art_direction_thesis: flagship.map(|semantics| semantics.art_direction_thesis.clone()),
        narrative_atoms: contract
            .atoms
            .narrative
            .iter()
            .map(|(id, atom)| (id.clone(), atom.value.clone()))
            .collect(),
        node_briefs: contract
            .nodes
            .iter()
            .filter_map(|node| {
                node.content_brief.as_ref().map(|brief| {
                    (
                        node.id.clone(),
                        SemanticNodeBrief {
                            name: node.name.clone(),
                            intent: brief.intent.clone(),
                            data_binding_key: brief.data_binding_key.clone(),
                            mutable: node.mutable,
                        },
                    )
                })
            })
            .collect(),
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SemanticSeverity {
    Error,
    Warning,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SemanticIssue {
    pub code: String,
    pub path: String,
    pub message: String,
    pub severity: SemanticSeverity,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SemanticAuditStats {
    pub eu_count: usize,
    pub briefed_eu_count: usize,
    pub locked_count: usize,
    pub locked_with_rationale_count: usize,
    pub replayable_edge_count: usize,
    pub disallowed_kinds: Vec<String>,
    pub slot_composition_count: usize,
    pub has_visual_domain: bool,
    pub has_flagship_semantics: bool,
    pub level_violation_count: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SemanticAuditResult {
    pub ok: bool,
    pub score: u8,
    pub issues: Vec<SemanticIssue>,
    pub stats: SemanticAuditStats,
}

const MISSING_LOCK_RATIONALE: &str = "MISSING_LOCK_RATIONALE";
const DISALLOWED_LEGACY_NODE_KIND: &str = "DISALLOWED_LEGACY_NODE_KIND";
const MISSING_RENDER_BUDGET_TIER: &str = "MISSING_RENDER_BUDGET_TIER";

#[derive(Clone)]
pub(crate) struct SemanticDiagnostic {
    code: &'static str,
    pub(crate) path: String,
    pub(crate) message: String,
}

fn has_lock_rationale(node: &EUContractNode) -> bool {
    node.content_brief
        .as_ref()
        .and_then(|brief| brief.lock_rationale.as_deref())
        .is_some_and(|rationale| !rationale.is_empty())
}

pub(crate) fn flagship_node_issues(node: &EUContractNode, index: usize) -> Vec<SemanticDiagnostic> {
    let mut issues = Vec::new();
    if node.mutable == Mutability::Locked && !has_lock_rationale(node) {
        issues.push(SemanticDiagnostic {
            code: MISSING_LOCK_RATIONALE,
            path: format!("nodes.{index}.contentBrief.lockRationale"),
            message: format!("Locked EU {} requires a lock rationale.", node.id),
        });
    }
    if DISALLOWED_LEGACY_NODE_KINDS.contains(&node.node_kind.as_str()) {
        issues.push(SemanticDiagnostic {
            code: DISALLOWED_LEGACY_NODE_KIND,
            path: format!("nodes.{index}.nodeKind"),
            message: format!(
                "EU {} uses the legacy nodeKind \"{}\".",
                node.id, node.node_kind
            ),
        });
    }
    if node.rendered
        && node.spatial.as_ref().is_some_and(|spatial| {
            matches!(
                spatial.tier,
                SpatialTier::DomSynced3d | SpatialTier::ScrollStage3d
            ) && spatial.render_budget_tier.is_none()
        })
    {
        issues.push(SemanticDiagnostic {
            code: MISSING_RENDER_BUDGET_TIER,
            path: format!("nodes.{index}.spatial.renderBudgetTier"),
            message: format!("Rendered GPU EU {} requires a render budget tier.", node.id),
        });
    }
    issues
}

pub fn audit_contract_semantics(contract: &EUContractGraph, strict: bool) -> SemanticAuditResult {
    let nodes = &contract.nodes;
    let locked: Vec<_> = nodes
        .iter()
        .filter(|node| node.mutable == Mutability::Locked)
        .collect();
    let levels = find_eu_level_violations(contract);
    let disallowed: BTreeSet<_> = nodes
        .iter()
        .filter_map(|node| {
            DISALLOWED_LEGACY_NODE_KINDS
                .contains(&node.node_kind.as_str())
                .then_some(node.node_kind.clone())
        })
        .collect();
    let stats = SemanticAuditStats {
        eu_count: nodes.len(),
        briefed_eu_count: nodes
            .iter()
            .filter(|node| node.content_brief.is_some())
            .count(),
        locked_count: locked.len(),
        locked_with_rationale_count: locked
            .iter()
            .filter(|node| has_lock_rationale(node))
            .count(),
        replayable_edge_count: contract
            .edges
            .iter()
            .filter(|edge| {
                edge.replay_plan
                    .as_ref()
                    .is_some_and(|plan| !plan.steps.is_empty())
            })
            .count(),
        disallowed_kinds: disallowed.into_iter().collect(),
        slot_composition_count: contract
            .flagship_semantics
            .as_ref()
            .and_then(|flagship| flagship.slot_composition.as_ref())
            .map_or(0, Vec::len),
        has_visual_domain: contract.active_domains.contains(&DomainId::Visual),
        has_flagship_semantics: contract.flagship_semantics.is_some(),
        level_violation_count: levels.len(),
    };

    let node_issues: Vec<_> = nodes
        .iter()
        .enumerate()
        .flat_map(|(index, node)| flagship_node_issues(node, index))
        .collect();
    let node_issues_for = |code| {
        node_issues
            .iter()
            .filter(move |issue| issue.code == code)
            .cloned()
    };
    let mut lock_issues = report_if_missing(
        stats.locked_count >= 2,
        "LOCKED_EU_COUNT",
        "nodes",
        format!(
            "Expected at least 2 locked EUs, found {}.",
            stats.locked_count
        ),
    );
    lock_issues.extend(node_issues_for(MISSING_LOCK_RATIONALE));
    let checks = [
        report_if_missing(
            contract.schema_version == SchemaVersion::V36,
            "SCHEMA_VERSION",
            "schemaVersion",
            "Expected schemaVersion 3.6.0.",
        ),
        report_if_missing(
            stats.has_visual_domain,
            "MISSING_VISUAL_DOMAIN",
            "activeDomains",
            "Activate the visual domain.",
        ),
        report_if_missing(
            stats.has_flagship_semantics,
            "MISSING_FLAGSHIP_SEMANTICS",
            "flagshipSemantics",
            "Declare flagship semantics.",
        ),
        node_issues_for(DISALLOWED_LEGACY_NODE_KIND).collect(),
        nodes
            .iter()
            .enumerate()
            .filter(|(_, node)| node.rendered && node.content_brief.is_none())
            .map(|(index, node)| SemanticDiagnostic {
                code: "MISSING_CONTENT_BRIEF",
                path: format!("nodes.{index}.contentBrief"),
                message: format!("Rendered EU {} requires a content brief.", node.id),
            })
            .collect(),
        lock_issues,
        report_if_missing(
            stats.replayable_edge_count >= 3,
            "REPLAYABLE_EDGE_COUNT",
            "edges",
            format!(
                "Expected at least 3 edges with replay plans, found {}.",
                stats.replayable_edge_count
            ),
        ),
        node_issues_for(MISSING_RENDER_BUDGET_TIER).collect(),
    ];
    let passed = checks.iter().filter(|failures| failures.is_empty()).count();
    let score = ((100 * passed + checks.len() / 2) / checks.len()) as u8;
    let severity = if strict {
        SemanticSeverity::Error
    } else {
        SemanticSeverity::Warning
    };
    let mut issues: Vec<_> = checks
        .into_iter()
        .flatten()
        .map(|issue| SemanticIssue {
            code: issue.code.into(),
            path: issue.path,
            message: issue.message,
            severity,
        })
        .collect();
    let indices: HashMap<_, _> = nodes
        .iter()
        .enumerate()
        .map(|(index, node)| (node.id.as_str(), index))
        .collect();
    issues.extend(levels.into_iter().map(|level| SemanticIssue {
        code: EU_LEVEL_HIERARCHY_INVALID.into(),
        path: format!("nodes.{}.level", indices[level.node_id.as_str()]),
        message: level.reason,
        severity: SemanticSeverity::Error,
    }));

    SemanticAuditResult {
        ok: issues
            .iter()
            .all(|issue| issue.severity != SemanticSeverity::Error),
        score: if stats.level_violation_count == 0 {
            score
        } else {
            score.min(99)
        },
        issues,
        stats,
    }
}

fn report_if_missing(
    ok: bool,
    code: &'static str,
    path: &str,
    message: impl Into<String>,
) -> Vec<SemanticDiagnostic> {
    if ok {
        Vec::new()
    } else {
        vec![SemanticDiagnostic {
            code,
            path: path.into(),
            message: message.into(),
        }]
    }
}
