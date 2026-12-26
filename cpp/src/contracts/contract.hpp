#pragma once

#include "base/json.hpp"
#include "contracts/epistemic.hpp"
#include "contracts/error.hpp"
#include "contracts/eu_level.hpp"
#include "contracts/semantics.hpp"

#include <array>
#include <cstdint>
#include <map>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::contracts {

enum class SchemaVersion {
    V35,
    V36,
};

enum class SpatialTier {
    TwoD,
    Css3d,
    DomSynced3d,
    ScrollStage3d,
};

enum class RenderBudgetTier {
    ShaderSinglePass,
    InstancedMesh,
};

enum class DomainId {
    Uiux,
    Web,
    ThreeD,
    Kit,
    Visual,
    Motion,
};

enum class BranchId {
    AppWorkbench,
    NarrativeSite,
    Spatial3d,
    WidgetAsset,
};

enum class RecipeId {
    ProWorkbench,
    TactileEditorial,
};

enum class CausalEdgeType {
    TriggersState,
    RestoresFocus,
    FiltersView,
    ModulatesNeighbor,
    ScrollsIndependently,
    DrivesScrollProgress,
    Syncs3dProxy,
    SharesToken,
};

enum class ScrollDrive {
    CssScroll,
    Lenis,
    Pin,
};

enum class ReplayAction {
    Click,
    Hover,
    Input,
    Keypress,
    Drag,
};

enum class EvidenceKind {
    RuntimeDom,
    RuntimeWebgl,
    AstStatic,
    ManifestAnchor,
    HumanSignoff,
};

enum class PatchActorRole {
    PatchAgent,
    GateAdmin,
    Human,
};

enum class AdvisoryRole {
    StyleExample,
    MotionExample,
    LayoutHint,
};

enum class ReferenceBinding {
    Advisory,
};

enum class PatchOperation {
    Add,
    Update,
    Remove,
};

enum class AtomSection {
    Surface,
    Typography,
    Layout,
    Motion,
    Spatial3d,
    Narrative,
};

inline constexpr std::array<std::string_view, 5> FORBIDDEN_TREE_KIND_PREFIXES = {
    "interaction.",
    "event.",
    "state.",
    "edge.",
    "transition.",
};

std::string_view to_string(SchemaVersion v);
std::string_view to_string(SpatialTier v);
std::string_view to_string(RenderBudgetTier v);
std::string_view to_string(DomainId v);
std::string_view to_string(BranchId v);
std::string_view to_string(RecipeId v);
std::string_view to_string(CausalEdgeType v);
std::string_view to_string(ScrollDrive v);
std::string_view to_string(ReplayAction v);
std::string_view to_string(EvidenceKind v);
std::string_view to_string(PatchActorRole v);
std::string_view to_string(AdvisoryRole v);
std::string_view to_string(ReferenceBinding v);
std::string_view to_string(PatchOperation v);
std::string_view to_string(AtomSection v);

kaiwu::base::Json to_json(SchemaVersion v);
kaiwu::base::Json to_json(SpatialTier v);
kaiwu::base::Json to_json(RenderBudgetTier v);
kaiwu::base::Json to_json(DomainId v);
kaiwu::base::Json to_json(BranchId v);
kaiwu::base::Json to_json(RecipeId v);
kaiwu::base::Json to_json(CausalEdgeType v);
kaiwu::base::Json to_json(ScrollDrive v);
kaiwu::base::Json to_json(ReplayAction v);
kaiwu::base::Json to_json(EvidenceKind v);
kaiwu::base::Json to_json(PatchActorRole v);
kaiwu::base::Json to_json(AdvisoryRole v);
kaiwu::base::Json to_json(ReferenceBinding v);
kaiwu::base::Json to_json(PatchOperation v);
kaiwu::base::Json to_json(AtomSection v);

template <> SchemaVersion from_json<SchemaVersion>(const kaiwu::base::Json& j);
template <> SpatialTier from_json<SpatialTier>(const kaiwu::base::Json& j);
template <> RenderBudgetTier from_json<RenderBudgetTier>(const kaiwu::base::Json& j);
template <> DomainId from_json<DomainId>(const kaiwu::base::Json& j);
template <> BranchId from_json<BranchId>(const kaiwu::base::Json& j);
template <> RecipeId from_json<RecipeId>(const kaiwu::base::Json& j);
template <> CausalEdgeType from_json<CausalEdgeType>(const kaiwu::base::Json& j);
template <> ScrollDrive from_json<ScrollDrive>(const kaiwu::base::Json& j);
template <> ReplayAction from_json<ReplayAction>(const kaiwu::base::Json& j);
template <> EvidenceKind from_json<EvidenceKind>(const kaiwu::base::Json& j);
template <> PatchActorRole from_json<PatchActorRole>(const kaiwu::base::Json& j);
template <> AdvisoryRole from_json<AdvisoryRole>(const kaiwu::base::Json& j);
template <> ReferenceBinding from_json<ReferenceBinding>(const kaiwu::base::Json& j);
template <> PatchOperation from_json<PatchOperation>(const kaiwu::base::Json& j);
template <> AtomSection from_json<AtomSection>(const kaiwu::base::Json& j);

struct FSMTransition {
    std::string on;
    std::optional<std::string> guard;
    std::string target;
    CausalEdgeType causal_edge = CausalEdgeType::TriggersState;
    std::string target_eu_id;
    Extensions extensions;

    bool operator==(const FSMTransition& other) const = default;
};

struct FSMContract {
    std::string initial;
    std::vector<std::string> states;
    std::vector<FSMTransition> transitions;
    Extensions extensions;

    bool operator==(const FSMContract& other) const = default;
};

struct ScrollAnchor {
    std::string chapter_id;
    std::array<double, 2> range{0.0, 0.0};
    ScrollDrive drive = ScrollDrive::CssScroll;
    Extensions extensions;

    bool operator==(const ScrollAnchor& other) const = default;
};

struct SpatialContract {
    SpatialTier tier = SpatialTier::TwoD;
    std::optional<ScrollAnchor> scroll_anchor;
    bool a11y_mirror = false;
    std::optional<uint64_t> max_draw_calls;
    std::optional<uint64_t> max_triangles;
    std::optional<double> max_sync_drift_px;
    std::optional<RenderBudgetTier> render_budget_tier;
    Extensions extensions;

    bool operator==(const SpatialContract& other) const = default;
};

struct ComponentRefContract {
    std::string registry_id;
    std::string version_range;
    std::string variant;
    std::map<std::string, ParamValue> param_overrides;
    Extensions extensions;

    bool operator==(const ComponentRefContract& other) const = default;
};

struct AssertionValue {
    enum class Kind {
        Scalar,
        TextList,
    };

    Kind kind = Kind::Scalar;
    ParamValue scalar;
    std::vector<std::string> text_list;

    static AssertionValue from_scalar(ParamValue s) {
        AssertionValue v;
        v.kind = Kind::Scalar;
        v.scalar = std::move(s);
        return v;
    }
    static AssertionValue from_text_list(std::vector<std::string> list) {
        AssertionValue v;
        v.kind = Kind::TextList;
        v.text_list = std::move(list);
        return v;
    }

    bool operator==(const AssertionValue& other) const {
        if (kind != other.kind) return false;
        return kind == Kind::Scalar ? (scalar == other.scalar) : (text_list == other.text_list);
    }
    bool operator!=(const AssertionValue& other) const { return !(*this == other); }
};

struct NodeAssertion {
    std::string rule_id;
    std::map<std::string, AssertionValue> params;
    Extensions extensions;

    bool operator==(const NodeAssertion& other) const = default;
};

struct EUContractNode {
    std::string id;
    std::string name;
    EULevel level = EULevel::L0;
    std::optional<std::string> parent_id;     // Required key in JSON, nullable
    std::vector<std::string> children_ids;
    std::string node_kind;
    std::string role;
    std::optional<std::string> template_slot; // Required key in JSON, nullable
    bool rendered = false;
    Mutability mutable_policy = Mutability::Open;
    std::vector<std::string> atom_refs;
    EpistemicState epistemic;
    std::optional<FSMContract> fsm;
    std::optional<SpatialContract> spatial;
    std::optional<ComponentRefContract> component_ref;
    std::vector<NodeAssertion> assertions;
    std::optional<ContentBrief> content_brief;
    Extensions extensions;

    bool operator==(const EUContractNode& other) const = default;
};

struct DragDelta {
    double dx = 0.0;
    double dy = 0.0;
    Extensions extensions;

    bool operator==(const DragDelta& other) const = default;
};

struct ReplayPlanStep {
    std::optional<std::string> selector;
    ReplayAction action = ReplayAction::Click;
    std::optional<std::string> input_value;
    std::optional<std::string> key;
    std::optional<DragDelta> drag_delta;
    std::optional<std::string> expect_attr;
    std::optional<std::string> expect_attr_value;
    std::optional<bool> expect_text_delta;
    Extensions extensions;

    bool operator==(const ReplayPlanStep& other) const = default;
};

struct ReplayPlan {
    std::vector<ReplayPlanStep> steps;
    Extensions extensions;

    bool operator==(const ReplayPlan& other) const = default;
};

struct CausalEdge {
    std::string edge_id;
    CausalEdgeType edge_type = CausalEdgeType::TriggersState;
    std::string source_eu_id;
    std::string target_eu_id;
    std::string label;
    std::optional<std::string> evidence_ref; // Required key in JSON, nullable
    std::optional<ReplayPlan> replay_plan;
    Extensions extensions;

    bool operator==(const CausalEdge& other) const = default;
};

struct AtomEntry {
    std::string atom_id;
    std::string name;
    std::optional<std::string> css_var; // Required key in JSON, nullable
    AtomValue value;
    std::optional<std::string> unit;    // Required key in JSON, nullable
    std::vector<std::string> used_by;
    EpistemicState epistemic;
    Extensions extensions;

    bool operator==(const AtomEntry& other) const = default;
};

struct EvidenceEntry {
    std::string atom_id;
    std::string source_ref;
    EvidenceKind kind = EvidenceKind::RuntimeDom;
    std::string digest;
    std::vector<std::string> used_by;
    Extensions extensions;

    bool operator==(const EvidenceEntry& other) const = default;
};

struct AtomRegistry {
    std::map<std::string, AtomEntry> surface;
    std::map<std::string, AtomEntry> typography;
    std::map<std::string, AtomEntry> layout;
    std::map<std::string, AtomEntry> motion;
    std::map<std::string, AtomEntry> spatial3d;
    std::map<std::string, AtomEntry> narrative;
    std::map<std::string, EvidenceEntry> evidence;
    Extensions extensions;

    bool operator==(const AtomRegistry& other) const = default;
};

struct UnresolvedRegion {
    std::string region_id;
    std::string source_ref;
    std::string reason;
    bool blocks_release = false;
    Extensions extensions;

    bool operator==(const UnresolvedRegion& other) const = default;
};

struct EUContractGraph {
    SchemaVersion schema_version = SchemaVersion::V36;
    std::string project_id;
    std::string revision;
    std::string title;
    std::vector<DomainId> active_domains;
    BranchId primary_branch = BranchId::AppWorkbench;
    RecipeId recipe_id = RecipeId::ProWorkbench;
    std::string root_id;
    std::vector<EUContractNode> nodes;
    std::vector<CausalEdge> edges;
    AtomRegistry atoms;
    std::vector<std::string> opaque_artifact_refs;
    std::vector<UnresolvedRegion> unresolved_regions;
    std::vector<AssumptionRecord> assumptions;
    std::optional<FlagshipSemantics> flagship_semantics;
    Extensions extensions;

    // Returns empty vector when valid; otherwise list of "<path>: <message>" diagnostics.
    std::vector<std::string> validate() const;
    bool is_valid() const { return validate().empty(); }

    bool operator==(const EUContractGraph& other) const = default;
};

std::string compute_visual_contract_hash_value(const kaiwu::base::Json& contract_val);

struct StylePatch {
    std::string target_eu_id;
    std::string css;
    Extensions extensions;

    bool operator==(const StylePatch& other) const = default;
};

struct AdvisoryReference {
    std::string ref_id;
    AdvisoryRole role = AdvisoryRole::StyleExample;
    ReferenceBinding binding = ReferenceBinding::Advisory;
    Extensions extensions;

    bool operator==(const AdvisoryReference& other) const = default;
};

// Strict deny_unknown_fields partial patch for EUContractNode.
struct NodePartialPatch {
    std::optional<std::string> name;
    std::optional<std::string> role;
    std::optional<ComponentRefContract> component_ref;
    std::optional<FSMContract> fsm;
    std::optional<SpatialContract> spatial;
    std::optional<std::vector<NodeAssertion>> assertions;
    std::optional<std::vector<std::string>> atom_refs;

    bool operator==(const NodePartialPatch& other) const = default;
};

struct NodePatch {
    PatchOperation op = PatchOperation::Update;
    std::string node_id;
    std::optional<EUContractNode> node;
    std::optional<NodePartialPatch> partial;
    Extensions extensions;

    bool operator==(const NodePatch& other) const = default;
};

struct AtomPatch {
    AtomSection section = AtomSection::Surface;
    std::string atom_id;
    AtomValue value;
    Extensions extensions;

    bool operator==(const AtomPatch& other) const = default;
};

struct EdgePatch {
    PatchOperation op = PatchOperation::Add;
    std::string edge_id;
    std::optional<CausalEdge> edge;
    Extensions extensions;

    bool operator==(const EdgePatch& other) const = default;
};

struct ChangeInputEU {
    std::string project_id;
    std::string expected_base_revision;
    std::vector<std::string> write_set;
    std::vector<std::string> impact_refs;
    std::vector<AdvisoryReference> advisory_references;
    std::vector<NodePatch> node_patches;
    std::vector<AtomPatch> atom_patches;
    std::optional<PatchActorRole> actor_role;
    std::optional<std::vector<StylePatch>> style_patches;
    std::optional<std::vector<EdgePatch>> edge_patches;
    Extensions extensions;

    bool operator==(const ChangeInputEU& other) const = default;
};

struct SparseDeltaLedger {
    std::string base_revision;
    std::string next_revision;
    std::vector<std::string> changed_ids;
    std::vector<std::string> lost_ids;
    std::vector<std::string> derived_ids;
    std::vector<std::string> unresolved_ids;
    std::vector<std::string> preserved_locked_ids;
    std::vector<std::string> opaque_preserved_refs;
    Extensions extensions;

    bool operator==(const SparseDeltaLedger& other) const = default;
};

kaiwu::base::Json to_json(const FSMTransition& v);
kaiwu::base::Json to_json(const FSMContract& v);
kaiwu::base::Json to_json(const ScrollAnchor& v);
kaiwu::base::Json to_json(const SpatialContract& v);
kaiwu::base::Json to_json(const ComponentRefContract& v);
kaiwu::base::Json to_json(const AssertionValue& v);
kaiwu::base::Json to_json(const NodeAssertion& v);
kaiwu::base::Json to_json(const EUContractNode& v);
kaiwu::base::Json to_json(const DragDelta& v);
kaiwu::base::Json to_json(const ReplayPlanStep& v);
kaiwu::base::Json to_json(const ReplayPlan& v);
kaiwu::base::Json to_json(const CausalEdge& v);
kaiwu::base::Json to_json(const AtomEntry& v);
kaiwu::base::Json to_json(const EvidenceEntry& v);
kaiwu::base::Json to_json(const AtomRegistry& v);
kaiwu::base::Json to_json(const UnresolvedRegion& v);
kaiwu::base::Json to_json(const EUContractGraph& v);
kaiwu::base::Json to_json(const StylePatch& v);
kaiwu::base::Json to_json(const AdvisoryReference& v);
kaiwu::base::Json to_json(const NodePartialPatch& v);
kaiwu::base::Json to_json(const NodePatch& v);
kaiwu::base::Json to_json(const AtomPatch& v);
kaiwu::base::Json to_json(const EdgePatch& v);
kaiwu::base::Json to_json(const ChangeInputEU& v);
kaiwu::base::Json to_json(const SparseDeltaLedger& v);

template <> FSMTransition from_json<FSMTransition>(const kaiwu::base::Json& j);
template <> FSMContract from_json<FSMContract>(const kaiwu::base::Json& j);
template <> ScrollAnchor from_json<ScrollAnchor>(const kaiwu::base::Json& j);
template <> SpatialContract from_json<SpatialContract>(const kaiwu::base::Json& j);
template <> ComponentRefContract from_json<ComponentRefContract>(const kaiwu::base::Json& j);
template <> AssertionValue from_json<AssertionValue>(const kaiwu::base::Json& j);
template <> NodeAssertion from_json<NodeAssertion>(const kaiwu::base::Json& j);
template <> EUContractNode from_json<EUContractNode>(const kaiwu::base::Json& j);
template <> DragDelta from_json<DragDelta>(const kaiwu::base::Json& j);
template <> ReplayPlanStep from_json<ReplayPlanStep>(const kaiwu::base::Json& j);
template <> ReplayPlan from_json<ReplayPlan>(const kaiwu::base::Json& j);
template <> CausalEdge from_json<CausalEdge>(const kaiwu::base::Json& j);
template <> AtomEntry from_json<AtomEntry>(const kaiwu::base::Json& j);
template <> EvidenceEntry from_json<EvidenceEntry>(const kaiwu::base::Json& j);
template <> AtomRegistry from_json<AtomRegistry>(const kaiwu::base::Json& j);
template <> UnresolvedRegion from_json<UnresolvedRegion>(const kaiwu::base::Json& j);
template <> EUContractGraph from_json<EUContractGraph>(const kaiwu::base::Json& j);
template <> StylePatch from_json<StylePatch>(const kaiwu::base::Json& j);
template <> AdvisoryReference from_json<AdvisoryReference>(const kaiwu::base::Json& j);
template <> NodePartialPatch from_json<NodePartialPatch>(const kaiwu::base::Json& j);
template <> NodePatch from_json<NodePatch>(const kaiwu::base::Json& j);
template <> AtomPatch from_json<AtomPatch>(const kaiwu::base::Json& j);
template <> EdgePatch from_json<EdgePatch>(const kaiwu::base::Json& j);
template <> ChangeInputEU from_json<ChangeInputEU>(const kaiwu::base::Json& j);
template <> SparseDeltaLedger from_json<SparseDeltaLedger>(const kaiwu::base::Json& j);

} // namespace kaiwu::contracts
