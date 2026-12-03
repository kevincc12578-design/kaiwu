//! HTTP validation and defaults for the legacy ChangeInputEU schema.

use std::collections::BTreeMap;

use kaiwu_contracts::{
    AdvisoryRole, AssertionValue, AtomSection, AtomValue, CausalEdgeType, ContentDensity, EULevel,
    EpistemicOrigin, EpistemicValidation, Mutability, ParamValue, PatchActorRole, PatchOperation,
    ReferenceBinding, RenderBudgetTier, ReplayAction, ScrollDrive, SpatialTier, VisualPriority,
    is_valid_project_id,
};
use serde::{Deserialize, Deserializer, Serialize, de};
use serde_json::Number;

use super::{JsonObject, Optional, Text};

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PatchBody {
    #[serde(deserialize_with = "project_id")]
    project_id: String,
    expected_base_revision: Text<1>,
    write_set: Vec<Text<1>>,
    impact_refs: Vec<String>,
    advisory_references: Vec<JsonObject<AdvisoryReference>>,
    node_patches: Vec<JsonObject<NodePatch>>,
    atom_patches: Vec<JsonObject<AtomPatch>>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    actor_role: Optional<PatchActorRole>,
    #[serde(default)]
    style_patches: Vec<JsonObject<StylePatch>>,
    #[serde(default)]
    edge_patches: Vec<JsonObject<EdgePatch>>,
}

fn project_id<'de, D: Deserializer<'de>>(deserializer: D) -> Result<String, D::Error> {
    let id = String::deserialize(deserializer)?;
    if is_valid_project_id(&id) {
        Ok(id)
    } else {
        Err(de::Error::custom("invalid project identifier"))
    }
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct AdvisoryReference {
    ref_id: Text<1>,
    role: AdvisoryRole,
    binding: ReferenceBinding,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct NodePatch {
    op: PatchOperation,
    node_id: Text<1>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    node: Optional<JsonObject<Node>>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    partial: Optional<JsonObject<NodePartial>>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct AtomPatch {
    section: AtomSection,
    atom_id: Text<1>,
    value: AtomValue,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct StylePatch {
    target_eu_id: Text<1>,
    css: Text<1, 32768>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct EdgePatch {
    op: PatchOperation,
    edge_id: Text<1>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    edge: Optional<JsonObject<Edge>>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Node {
    id: Text<1>,
    name: Text<1>,
    level: EULevel,
    #[serde(deserialize_with = "Option::deserialize")]
    parent_id: Option<String>,
    children_ids: Vec<String>,
    node_kind: Text<1>,
    role: Text<1>,
    #[serde(deserialize_with = "Option::deserialize")]
    template_slot: Option<String>,
    rendered: bool,
    mutable: Mutability,
    atom_refs: Vec<String>,
    epistemic: JsonObject<EpistemicState>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    fsm: Optional<JsonObject<Fsm>>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    spatial: Optional<JsonObject<Spatial>>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    component_ref: Optional<JsonObject<ComponentRef>>,
    assertions: Vec<JsonObject<Assertion>>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    content_brief: Optional<JsonObject<ContentBrief>>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct NodePartial {
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    name: Optional<Text<1>>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    role: Optional<Text<1>>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    component_ref: Optional<JsonObject<ComponentRef>>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    fsm: Optional<JsonObject<Fsm>>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    spatial: Optional<JsonObject<Spatial>>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    assertions: Optional<Vec<JsonObject<Assertion>>>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    atom_refs: Optional<Vec<String>>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct EpistemicState {
    origin: EpistemicOrigin,
    validation: EpistemicValidation,
    lineage: JsonObject<EpistemicLineage>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct EpistemicLineage {
    source_refs: Vec<String>,
    parent_refs: Vec<String>,
    operator_ref: Text<1>,
    rule_rev_refs: Vec<String>,
    base_snapshot_rev: Text<1>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Fsm {
    initial: Text<1>,
    #[serde(deserialize_with = "items::<_, _, 1, {usize::MAX}>")]
    states: Vec<Text<1>>,
    transitions: Vec<JsonObject<FsmTransition>>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct FsmTransition {
    on: Text<1>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    guard: Optional<String>,
    target: Text<1>,
    causal_edge: CausalEdgeType,
    target_eu_id: Text<1>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Spatial {
    tier: SpatialTier,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    scroll_anchor: Optional<JsonObject<ScrollAnchor>>,
    a11y_mirror: bool,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    max_draw_calls: Optional<PositiveInteger>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    max_triangles: Optional<PositiveInteger>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    max_sync_drift_px: Optional<PositiveNumber>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    render_budget_tier: Optional<RenderBudgetTier>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct ScrollAnchor {
    chapter_id: Text<1>,
    range: [UnitInterval; 2],
    drive: ScrollDrive,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct ComponentRef {
    registry_id: Text<1>,
    version_range: Text<1>,
    variant: Text<1>,
    param_overrides: BTreeMap<String, ParamValue>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Assertion {
    rule_id: Text<1>,
    params: BTreeMap<String, AssertionValue>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct ContentBrief {
    intent: Text<4>,
    #[serde(default)]
    domain_entities: Vec<Text<1>>,
    #[serde(default = "editorial_density")]
    density: ContentDensity,
    #[serde(default = "primary_priority")]
    visual_priority: VisualPriority,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    data_binding_key: Optional<Text<1>>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    lock_rationale: Optional<Text<4>>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    upgrade_notes: Optional<Text<4>>,
}

fn editorial_density() -> ContentDensity {
    ContentDensity::Editorial
}

fn primary_priority() -> VisualPriority {
    VisualPriority::Primary
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Edge {
    edge_id: Text<1>,
    edge_type: CausalEdgeType,
    source_eu_id: Text<1>,
    target_eu_id: Text<1>,
    label: Text<1>,
    #[serde(deserialize_with = "Option::deserialize")]
    evidence_ref: Option<String>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    replay_plan: Optional<JsonObject<ReplayPlan>>,
}

#[derive(Deserialize, Serialize)]
struct ReplayPlan {
    #[serde(deserialize_with = "items::<_, _, 1, 8>")]
    steps: Vec<JsonObject<ReplayStep>>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct ReplayStep {
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    selector: Optional<Text<1>>,
    action: ReplayAction,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    input_value: Optional<String>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    key: Optional<String>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    drag_delta: Optional<JsonObject<DragDelta>>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    expect_attr: Optional<Text<1>>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    expect_attr_value: Optional<String>,
    #[serde(default, skip_serializing_if = "Optional::is_absent")]
    expect_text_delta: Optional<bool>,
}

#[derive(Deserialize, Serialize)]
struct DragDelta {
    dx: Number,
    dy: Number,
}

fn items<'de, D: Deserializer<'de>, T: Deserialize<'de>, const MIN: usize, const MAX: usize>(
    deserializer: D,
) -> Result<Vec<T>, D::Error> {
    let values = Vec::deserialize(deserializer)?;
    if (MIN..=MAX).contains(&values.len()) {
        Ok(values)
    } else {
        Err(de::Error::custom(
            "array length is outside the allowed range",
        ))
    }
}

#[derive(Deserialize, Serialize)]
#[serde(transparent)]
struct PositiveNumber(#[serde(deserialize_with = "positive_number")] Number);

fn positive_number<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Number, D::Error> {
    let number = Number::deserialize(deserializer)?;
    if number.as_f64().is_some_and(|value| value > 0.0) {
        Ok(number)
    } else {
        Err(de::Error::custom("expected a positive number"))
    }
}

#[derive(Deserialize, Serialize)]
#[serde(transparent)]
struct PositiveInteger(#[serde(deserialize_with = "positive_integer")] Number);

fn positive_integer<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Number, D::Error> {
    let number = positive_number(deserializer)?;
    if number.is_u64() {
        return Ok(number);
    }
    let value = number
        .as_f64()
        .filter(|value| value.fract() == 0.0)
        .ok_or_else(|| de::Error::custom("expected a positive integer"))?;
    // Normalize integral JSON decimals for the Rust backend's integer fields.
    if value < u64::MAX as f64 {
        Ok(Number::from(value as u64))
    } else {
        Ok(number)
    }
}

#[derive(Deserialize, Serialize)]
#[serde(transparent)]
struct UnitInterval(#[serde(deserialize_with = "unit_interval")] Number);

fn unit_interval<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Number, D::Error> {
    let number = Number::deserialize(deserializer)?;
    if number
        .as_f64()
        .is_some_and(|value| (0.0..=1.0).contains(&value))
    {
        Ok(number)
    } else {
        Err(de::Error::custom("expected a number between 0 and 1"))
    }
}
