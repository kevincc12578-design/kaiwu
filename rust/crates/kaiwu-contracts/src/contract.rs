use std::collections::{BTreeMap, HashMap};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Number, Value};

use crate::{
    AssumptionRecord, ContentBrief, ContractError, EULevel, EpistemicState, Extensions,
    FlagshipSemantics, eu_level::eu_level_violations_by_index, hash_canonical_value,
    is_valid_project_id, semantics::flagship_node_issues,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum SchemaVersion {
    #[serde(rename = "3.5.0")]
    V35,
    #[serde(rename = "3.6.0")]
    V36,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Mutability {
    Locked,
    SlotOnly,
    Open,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum SpatialTier {
    #[serde(rename = "2D")]
    TwoD,
    #[serde(rename = "CSS_3D")]
    Css3d,
    #[serde(rename = "DOM_SYNCED_3D")]
    DomSynced3d,
    #[serde(rename = "SCROLL_STAGE_3D")]
    ScrollStage3d,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RenderBudgetTier {
    ShaderSinglePass,
    InstancedMesh,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DomainId {
    Uiux,
    Web,
    #[serde(rename = "3d")]
    ThreeD,
    Kit,
    Visual,
    Motion,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum BranchId {
    AppWorkbench,
    NarrativeSite,
    #[serde(rename = "SPATIAL_3D")]
    Spatial3d,
    WidgetAsset,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum RecipeId {
    ProWorkbench,
    TactileEditorial,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CausalEdgeType {
    TriggersState,
    RestoresFocus,
    FiltersView,
    ModulatesNeighbor,
    ScrollsIndependently,
    DrivesScrollProgress,
    #[serde(rename = "SYNCS_3D_PROXY")]
    Syncs3dProxy,
    SharesToken,
}

pub const FORBIDDEN_TREE_KIND_PREFIXES: &[&str] =
    &["interaction.", "event.", "state.", "edge.", "transition."];

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FSMTransition {
    pub on: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub guard: Option<String>,
    pub target: String,
    pub causal_edge: CausalEdgeType,
    pub target_eu_id: String,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FSMContract {
    pub initial: String,
    pub states: Vec<String>,
    pub transitions: Vec<FSMTransition>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ScrollDrive {
    CssScroll,
    Lenis,
    Pin,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScrollAnchor {
    pub chapter_id: String,
    pub range: [f64; 2],
    pub drive: ScrollDrive,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpatialContract {
    pub tier: SpatialTier,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scroll_anchor: Option<ScrollAnchor>,
    pub a11y_mirror: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_draw_calls: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_triangles: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_sync_drift_px: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub render_budget_tier: Option<RenderBudgetTier>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum ParamValue {
    Number(Number),
    Text(String),
    Boolean(bool),
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ComponentRefContract {
    pub registry_id: String,
    pub version_range: String,
    pub variant: String,
    pub param_overrides: BTreeMap<String, ParamValue>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum AssertionValue {
    Scalar(ParamValue),
    TextList(Vec<String>),
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NodeAssertion {
    pub rule_id: String,
    pub params: BTreeMap<String, AssertionValue>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EUContractNode {
    pub id: String,
    pub name: String,
    pub level: EULevel,
    #[serde(deserialize_with = "Option::deserialize")]
    pub parent_id: Option<String>,
    pub children_ids: Vec<String>,
    pub node_kind: String,
    pub role: String,
    #[serde(deserialize_with = "Option::deserialize")]
    pub template_slot: Option<String>,
    pub rendered: bool,
    pub mutable: Mutability,
    pub atom_refs: Vec<String>,
    pub epistemic: EpistemicState,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fsm: Option<FSMContract>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub spatial: Option<SpatialContract>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub component_ref: Option<ComponentRefContract>,
    pub assertions: Vec<NodeAssertion>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub content_brief: Option<ContentBrief>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ReplayAction {
    Click,
    Hover,
    Input,
    Keypress,
    Drag,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DragDelta {
    pub dx: f64,
    pub dy: f64,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReplayPlanStep {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub selector: Option<String>,
    pub action: ReplayAction,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub input_value: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub key: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub drag_delta: Option<DragDelta>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expect_attr: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expect_attr_value: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expect_text_delta: Option<bool>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ReplayPlan {
    pub steps: Vec<ReplayPlanStep>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CausalEdge {
    pub edge_id: String,
    pub edge_type: CausalEdgeType,
    pub source_eu_id: String,
    pub target_eu_id: String,
    pub label: String,
    #[serde(deserialize_with = "Option::deserialize")]
    pub evidence_ref: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub replay_plan: Option<ReplayPlan>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum AtomValue {
    Scalar(ParamValue),
    Object(Extensions),
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AtomEntry {
    pub atom_id: String,
    pub name: String,
    #[serde(deserialize_with = "Option::deserialize")]
    pub css_var: Option<String>,
    pub value: AtomValue,
    #[serde(deserialize_with = "Option::deserialize")]
    pub unit: Option<String>,
    pub used_by: Vec<String>,
    pub epistemic: EpistemicState,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EvidenceKind {
    RuntimeDom,
    RuntimeWebgl,
    AstStatic,
    ManifestAnchor,
    HumanSignoff,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EvidenceEntry {
    pub atom_id: String,
    pub source_ref: String,
    pub kind: EvidenceKind,
    pub digest: String,
    pub used_by: Vec<String>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct AtomRegistry {
    pub surface: BTreeMap<String, AtomEntry>,
    pub typography: BTreeMap<String, AtomEntry>,
    pub layout: BTreeMap<String, AtomEntry>,
    pub motion: BTreeMap<String, AtomEntry>,
    pub spatial3d: BTreeMap<String, AtomEntry>,
    pub narrative: BTreeMap<String, AtomEntry>,
    pub evidence: BTreeMap<String, EvidenceEntry>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

impl AtomRegistry {
    fn uses(&self) -> impl Iterator<Item = (&str, &str, &[String])> {
        [
            ("surface", &self.surface),
            ("typography", &self.typography),
            ("layout", &self.layout),
            ("motion", &self.motion),
            ("spatial3d", &self.spatial3d),
            ("narrative", &self.narrative),
        ]
        .into_iter()
        .flat_map(|(section, entries)| {
            entries
                .iter()
                .map(move |(id, atom)| (section, id.as_str(), atom.used_by.as_slice()))
        })
        .chain(
            self.evidence
                .iter()
                .map(|(id, atom)| ("evidence", id.as_str(), atom.used_by.as_slice())),
        )
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UnresolvedRegion {
    pub region_id: String,
    pub source_ref: String,
    pub reason: String,
    pub blocks_release: bool,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EUContractGraph {
    pub schema_version: SchemaVersion,
    pub project_id: String,
    pub revision: String,
    pub title: String,
    pub active_domains: Vec<DomainId>,
    pub primary_branch: BranchId,
    pub recipe_id: RecipeId,
    pub root_id: String,
    pub nodes: Vec<EUContractNode>,
    pub edges: Vec<CausalEdge>,
    pub atoms: AtomRegistry,
    pub opaque_artifact_refs: Vec<String>,
    pub unresolved_regions: Vec<UnresolvedRegion>,
    pub assumptions: Vec<AssumptionRecord>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub flagship_semantics: Option<FlagshipSemantics>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

impl EUContractGraph {
    pub fn validate(&self) -> Result<(), Vec<String>> {
        let nodes: HashMap<_, _> = self
            .nodes
            .iter()
            .map(|node| (node.id.as_str(), node))
            .collect();
        let atoms: HashMap<_, _> = self
            .atoms
            .uses()
            .map(|(_, id, used_by)| (id, used_by))
            .collect();
        let mut errors = Vec::new();
        let mut issue = |path: String, message: &str| errors.push(format!("{path}: {message}"));

        if !is_valid_project_id(&self.project_id) {
            issue("projectId".into(), "Invalid project ID.");
        }
        if !nodes
            .get(self.root_id.as_str())
            .is_some_and(|node| node.parent_id.is_none())
        {
            issue(
                "rootId".into(),
                "The root must name an existing parentless EU.",
            );
        }
        for (index, violation) in eu_level_violations_by_index(self) {
            issue(format!("nodes.{index}.level"), &violation.reason);
        }
        for (index, node) in self.nodes.iter().enumerate() {
            if node.children_ids.len() > 7 {
                issue(
                    format!("nodes.{index}.childrenIds"),
                    "An EU can have at most seven children.",
                );
            }
            if let Some(fsm) = &node.fsm {
                for (transition_index, transition) in fsm.transitions.iter().enumerate() {
                    if transition.causal_edge == CausalEdgeType::DrivesScrollProgress {
                        issue(
                            format!("nodes.{index}.fsm.transitions.{transition_index}.causalEdge"),
                            "Scroll progress belongs on a graph edge.",
                        );
                    }
                }
            }
            for (atom_index, id) in node.atom_refs.iter().enumerate() {
                if !atoms
                    .get(id.as_str())
                    .is_some_and(|used_by| used_by.contains(&node.id))
                {
                    issue(
                        format!("nodes.{index}.atomRefs.{atom_index}"),
                        &format!("Atom {id} must list {} in usedBy.", node.id),
                    );
                }
            }
        }
        for (index, edge) in self.edges.iter().enumerate() {
            if !nodes.contains_key(edge.source_eu_id.as_str()) {
                issue(
                    format!("edges.{index}.sourceEuId"),
                    "Edge source must be an existing EU.",
                );
            }
            if !nodes.contains_key(edge.target_eu_id.as_str()) {
                issue(
                    format!("edges.{index}.targetEuId"),
                    "Edge target must be an existing EU.",
                );
            }
        }
        for (section, id, used_by) in self.atoms.uses() {
            for (index, eu_id) in used_by.iter().enumerate() {
                if !nodes.get(eu_id.as_str()).is_some_and(|node| {
                    section == "evidence" || node.atom_refs.iter().any(|atom| atom == id)
                }) {
                    issue(
                        format!("atoms.{section}.{id}.usedBy.{index}"),
                        &format!("EU {eu_id} must exist and reference atom {id} when required."),
                    );
                }
            }
        }
        if self.schema_version == SchemaVersion::V36 {
            if let Some(flagship) = &self.flagship_semantics {
                for (index, node) in self.nodes.iter().enumerate() {
                    for diagnostic in flagship_node_issues(node, index) {
                        issue(diagnostic.path, &diagnostic.message);
                    }
                }
                for (index, slot) in flagship
                    .slot_composition
                    .as_deref()
                    .unwrap_or_default()
                    .iter()
                    .enumerate()
                {
                    if !nodes
                        .get(slot.slot_eu_id.as_str())
                        .is_some_and(|node| node.rendered)
                    {
                        issue(
                            format!("flagshipSemantics.slotComposition.{index}.slotEuId"),
                            &format!("Slot {} must name a rendered EU.", slot.slot_eu_id),
                        );
                    }
                }
            }
        }
        if errors.is_empty() {
            Ok(())
        } else {
            Err(errors)
        }
    }
}

pub fn compute_visual_contract_hash_value(contract_val: &Value) -> Result<String, ContractError> {
    let contract = contract_val
        .as_object()
        .ok_or_else(|| ContractError::invalid("contract", "expected a JSON object"))?;
    let visual: Map<_, _> = [
        "projectId",
        "activeDomains",
        "primaryBranch",
        "recipeId",
        "rootId",
        "nodes",
        "edges",
        "atoms",
        "opaqueArtifactRefs",
        "unresolvedRegions",
    ]
    .into_iter()
    .filter_map(|key| contract.get(key).map(|value| (key.into(), value.clone())))
    .collect();
    Ok(hash_canonical_value(&Value::Object(visual)))
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PatchActorRole {
    PatchAgent,
    GateAdmin,
    Human,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StylePatch {
    pub target_eu_id: String,
    pub css: String,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AdvisoryRole {
    StyleExample,
    MotionExample,
    LayoutHint,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ReferenceBinding {
    Advisory,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdvisoryReference {
    pub ref_id: String,
    pub role: AdvisoryRole,
    pub binding: ReferenceBinding,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PatchOperation {
    Add,
    Update,
    Remove,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NodePartialPatch {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub role: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub component_ref: Option<ComponentRefContract>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fsm: Option<FSMContract>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub spatial: Option<SpatialContract>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub assertions: Option<Vec<NodeAssertion>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub atom_refs: Option<Vec<String>>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NodePatch {
    pub op: PatchOperation,
    pub node_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub node: Option<EUContractNode>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub partial: Option<NodePartialPatch>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AtomSection {
    Surface,
    Typography,
    Layout,
    Motion,
    Spatial3d,
    Narrative,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AtomPatch {
    pub section: AtomSection,
    pub atom_id: String,
    pub value: AtomValue,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EdgePatch {
    pub op: PatchOperation,
    pub edge_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub edge: Option<CausalEdge>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChangeInputEU {
    pub project_id: String,
    pub expected_base_revision: String,
    pub write_set: Vec<String>,
    pub impact_refs: Vec<String>,
    pub advisory_references: Vec<AdvisoryReference>,
    pub node_patches: Vec<NodePatch>,
    pub atom_patches: Vec<AtomPatch>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub actor_role: Option<PatchActorRole>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub style_patches: Option<Vec<StylePatch>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub edge_patches: Option<Vec<EdgePatch>>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SparseDeltaLedger {
    pub base_revision: String,
    pub next_revision: String,
    pub changed_ids: Vec<String>,
    pub lost_ids: Vec<String>,
    pub derived_ids: Vec<String>,
    pub unresolved_ids: Vec<String>,
    pub preserved_locked_ids: Vec<String>,
    pub opaque_preserved_refs: Vec<String>,
    #[serde(flatten)]
    pub extensions: Extensions,
}
