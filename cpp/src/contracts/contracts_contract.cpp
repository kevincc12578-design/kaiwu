#include "contracts/contract.hpp"
#include "contracts/eu_level.hpp"
#include "contracts/hash.hpp"
#include "contracts/json_helpers.hpp"
#include "contracts/protocol.hpp"
#include "contracts/semantics.hpp"

#include <algorithm>
#include <array>
#include <unordered_map>

namespace kaiwu::contracts {

using namespace detail;

namespace {

constexpr EnumPair<SchemaVersion> kSchemaVersionTable[] = {
    {SchemaVersion::V35, "3.5.0"},
    {SchemaVersion::V36, "3.6.0"},
};
constexpr EnumPair<SpatialTier> kSpatialTierTable[] = {
    {SpatialTier::TwoD, "2D"},
    {SpatialTier::Css3d, "CSS_3D"},
    {SpatialTier::DomSynced3d, "DOM_SYNCED_3D"},
    {SpatialTier::ScrollStage3d, "SCROLL_STAGE_3D"},
};
constexpr EnumPair<RenderBudgetTier> kRenderBudgetTierTable[] = {
    {RenderBudgetTier::ShaderSinglePass, "shader_single_pass"},
    {RenderBudgetTier::InstancedMesh, "instanced_mesh"},
};
constexpr EnumPair<DomainId> kDomainIdTable[] = {
    {DomainId::Uiux, "uiux"},
    {DomainId::Web, "web"},
    {DomainId::ThreeD, "3d"},
    {DomainId::Kit, "kit"},
    {DomainId::Visual, "visual"},
    {DomainId::Motion, "motion"},
};
constexpr EnumPair<BranchId> kBranchIdTable[] = {
    {BranchId::AppWorkbench, "APP_WORKBENCH"},
    {BranchId::NarrativeSite, "NARRATIVE_SITE"},
    {BranchId::Spatial3d, "SPATIAL_3D"},
    {BranchId::WidgetAsset, "WIDGET_ASSET"},
};
constexpr EnumPair<RecipeId> kRecipeIdTable[] = {
    {RecipeId::ProWorkbench, "pro-workbench"},
    {RecipeId::TactileEditorial, "tactile-editorial"},
};
constexpr EnumPair<CausalEdgeType> kCausalEdgeTypeTable[] = {
    {CausalEdgeType::TriggersState, "TRIGGERS_STATE"},
    {CausalEdgeType::RestoresFocus, "RESTORES_FOCUS"},
    {CausalEdgeType::FiltersView, "FILTERS_VIEW"},
    {CausalEdgeType::ModulatesNeighbor, "MODULATES_NEIGHBOR"},
    {CausalEdgeType::ScrollsIndependently, "SCROLLS_INDEPENDENTLY"},
    {CausalEdgeType::DrivesScrollProgress, "DRIVES_SCROLL_PROGRESS"},
    {CausalEdgeType::Syncs3dProxy, "SYNCS_3D_PROXY"},
    {CausalEdgeType::SharesToken, "SHARES_TOKEN"},
};
constexpr EnumPair<ScrollDrive> kScrollDriveTable[] = {
    {ScrollDrive::CssScroll, "css-scroll"},
    {ScrollDrive::Lenis, "lenis"},
    {ScrollDrive::Pin, "pin"},
};
constexpr EnumPair<ReplayAction> kReplayActionTable[] = {
    {ReplayAction::Click, "click"},
    {ReplayAction::Hover, "hover"},
    {ReplayAction::Input, "input"},
    {ReplayAction::Keypress, "keypress"},
    {ReplayAction::Drag, "drag"},
};
constexpr EnumPair<EvidenceKind> kEvidenceKindTable[] = {
    {EvidenceKind::RuntimeDom, "runtime_dom"},
    {EvidenceKind::RuntimeWebgl, "runtime_webgl"},
    {EvidenceKind::AstStatic, "ast_static"},
    {EvidenceKind::ManifestAnchor, "manifest_anchor"},
    {EvidenceKind::HumanSignoff, "human_signoff"},
};
constexpr EnumPair<PatchActorRole> kPatchActorRoleTable[] = {
    {PatchActorRole::PatchAgent, "patch_agent"},
    {PatchActorRole::GateAdmin, "gate_admin"},
    {PatchActorRole::Human, "human"},
};
constexpr EnumPair<AdvisoryRole> kAdvisoryRoleTable[] = {
    {AdvisoryRole::StyleExample, "style_example"},
    {AdvisoryRole::MotionExample, "motion_example"},
    {AdvisoryRole::LayoutHint, "layout_hint"},
};
constexpr EnumPair<ReferenceBinding> kReferenceBindingTable[] = {
    {ReferenceBinding::Advisory, "advisory"},
};
constexpr EnumPair<PatchOperation> kPatchOperationTable[] = {
    {PatchOperation::Add, "add"},
    {PatchOperation::Update, "update"},
    {PatchOperation::Remove, "remove"},
};
constexpr EnumPair<AtomSection> kAtomSectionTable[] = {
    {AtomSection::Surface, "surface"},
    {AtomSection::Typography, "typography"},
    {AtomSection::Layout, "layout"},
    {AtomSection::Motion, "motion"},
    {AtomSection::Spatial3d, "spatial3d"},
    {AtomSection::Narrative, "narrative"},
};

constexpr auto kFSMTransitionSchema = [](auto& io, auto& v) {
    io.req("on", v.on)
      .opt("guard", v.guard)
      .req("target", v.target)
      .req("causalEdge", v.causal_edge)
      .req("targetEuId", v.target_eu_id);
};
constexpr auto kFSMContractSchema = [](auto& io, auto& v) {
    io.req("initial", v.initial)
      .req("states", v.states)
      .req("transitions", v.transitions);
};
constexpr auto kScrollAnchorSchema = [](auto& io, auto& v) {
    io.req("chapterId", v.chapter_id)
      .req("range", v.range)
      .req("drive", v.drive);
};
constexpr auto kSpatialContractSchema = [](auto& io, auto& v) {
    io.req("tier", v.tier)
      .opt("scrollAnchor", v.scroll_anchor)
      .req("a11yMirror", v.a11y_mirror)
      .opt("maxDrawCalls", v.max_draw_calls)
      .opt("maxTriangles", v.max_triangles)
      .opt("maxSyncDriftPx", v.max_sync_drift_px)
      .opt("renderBudgetTier", v.render_budget_tier);
};
constexpr auto kComponentRefContractSchema = [](auto& io, auto& v) {
    io.req("registryId", v.registry_id)
      .req("versionRange", v.version_range)
      .req("variant", v.variant)
      .req("paramOverrides", v.param_overrides);
};
constexpr auto kNodeAssertionSchema = [](auto& io, auto& v) {
    io.req("ruleId", v.rule_id).req("params", v.params);
};
constexpr auto kEUContractNodeSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("name", v.name)
      .req("level", v.level)
      .req_null("parentId", v.parent_id)
      .req("childrenIds", v.children_ids)
      .req("nodeKind", v.node_kind)
      .req("role", v.role)
      .req_null("templateSlot", v.template_slot)
      .req("rendered", v.rendered)
      .req("mutable", v.mutable_policy)
      .req("atomRefs", v.atom_refs)
      .req("epistemic", v.epistemic)
      .opt("fsm", v.fsm)
      .opt("spatial", v.spatial)
      .opt("componentRef", v.component_ref)
      .req("assertions", v.assertions)
      .opt("contentBrief", v.content_brief);
};
constexpr auto kDragDeltaSchema = [](auto& io, auto& v) {
    io.req("dx", v.dx).req("dy", v.dy);
};
constexpr auto kReplayPlanStepSchema = [](auto& io, auto& v) {
    io.opt("selector", v.selector)
      .req("action", v.action)
      .opt("inputValue", v.input_value)
      .opt("key", v.key)
      .opt("dragDelta", v.drag_delta)
      .opt("expectAttr", v.expect_attr)
      .opt("expectAttrValue", v.expect_attr_value)
      .opt("expectTextDelta", v.expect_text_delta);
};
constexpr auto kReplayPlanSchema = [](auto& io, auto& v) {
    io.req("steps", v.steps);
};
constexpr auto kCausalEdgeSchema = [](auto& io, auto& v) {
    io.req("edgeId", v.edge_id)
      .req("edgeType", v.edge_type)
      .req("sourceEuId", v.source_eu_id)
      .req("targetEuId", v.target_eu_id)
      .req("label", v.label)
      .req_null("evidenceRef", v.evidence_ref)
      .opt("replayPlan", v.replay_plan);
};
constexpr auto kAtomEntrySchema = [](auto& io, auto& v) {
    io.req("atomId", v.atom_id)
      .req("name", v.name)
      .req_null("cssVar", v.css_var)
      .req("value", v.value)
      .req_null("unit", v.unit)
      .req("usedBy", v.used_by)
      .req("epistemic", v.epistemic);
};
constexpr auto kEvidenceEntrySchema = [](auto& io, auto& v) {
    io.req("atomId", v.atom_id)
      .req("sourceRef", v.source_ref)
      .req("kind", v.kind)
      .req("digest", v.digest)
      .req("usedBy", v.used_by);
};
constexpr auto kAtomRegistrySchema = [](auto& io, auto& v) {
    io.req("surface", v.surface)
      .req("typography", v.typography)
      .req("layout", v.layout)
      .req("motion", v.motion)
      .req("spatial3d", v.spatial3d)
      .req("narrative", v.narrative)
      .req("evidence", v.evidence);
};
constexpr auto kUnresolvedRegionSchema = [](auto& io, auto& v) {
    io.req("regionId", v.region_id)
      .req("sourceRef", v.source_ref)
      .req("reason", v.reason)
      .req("blocksRelease", v.blocks_release);
};
constexpr auto kEUContractGraphSchema = [](auto& io, auto& v) {
    io.req("schemaVersion", v.schema_version)
      .req("projectId", v.project_id)
      .req("revision", v.revision)
      .req("title", v.title)
      .req("activeDomains", v.active_domains)
      .req("primaryBranch", v.primary_branch)
      .req("recipeId", v.recipe_id)
      .req("rootId", v.root_id)
      .req("nodes", v.nodes)
      .req("edges", v.edges)
      .req("atoms", v.atoms)
      .req("opaqueArtifactRefs", v.opaque_artifact_refs)
      .req("unresolvedRegions", v.unresolved_regions)
      .req("assumptions", v.assumptions)
      .opt("flagshipSemantics", v.flagship_semantics);
};
constexpr auto kStylePatchSchema = [](auto& io, auto& v) {
    io.req("targetEuId", v.target_eu_id).req("css", v.css);
};
constexpr auto kAdvisoryReferenceSchema = [](auto& io, auto& v) {
    io.req("refId", v.ref_id).req("role", v.role).req("binding", v.binding);
};
constexpr auto kNodePartialPatchSchema = [](auto& io, auto& v) {
    io.opt("name", v.name)
      .opt("role", v.role)
      .opt("componentRef", v.component_ref)
      .opt("fsm", v.fsm)
      .opt("spatial", v.spatial)
      .opt("assertions", v.assertions)
      .opt("atomRefs", v.atom_refs);
};
constexpr auto kNodePatchSchema = [](auto& io, auto& v) {
    io.req("op", v.op)
      .req("nodeId", v.node_id)
      .opt("node", v.node)
      .opt("partial", v.partial);
};
constexpr auto kAtomPatchSchema = [](auto& io, auto& v) {
    io.req("section", v.section).req("atomId", v.atom_id).req("value", v.value);
};
constexpr auto kEdgePatchSchema = [](auto& io, auto& v) {
    io.req("op", v.op).req("edgeId", v.edge_id).opt("edge", v.edge);
};
constexpr auto kChangeInputEUSchema = [](auto& io, auto& v) {
    io.req("projectId", v.project_id)
      .req("expectedBaseRevision", v.expected_base_revision)
      .req("writeSet", v.write_set)
      .req("impactRefs", v.impact_refs)
      .req("advisoryReferences", v.advisory_references)
      .req("nodePatches", v.node_patches)
      .req("atomPatches", v.atom_patches)
      .opt("actorRole", v.actor_role)
      .opt("stylePatches", v.style_patches)
      .opt("edgePatches", v.edge_patches);
};
constexpr auto kSparseDeltaLedgerSchema = [](auto& io, auto& v) {
    io.req("baseRevision", v.base_revision)
      .req("nextRevision", v.next_revision)
      .req("changedIds", v.changed_ids)
      .req("lostIds", v.lost_ids)
      .req("derivedIds", v.derived_ids)
      .req("unresolvedIds", v.unresolved_ids)
      .req("preservedLockedIds", v.preserved_locked_ids)
      .req("opaquePreservedRefs", v.opaque_preserved_refs);
};

} // namespace

// Enum codecs

std::string_view to_string(SchemaVersion v) { return enum_to_string(v, kSchemaVersionTable, "schemaVersion", "SchemaVersion"); }
std::string_view to_string(SpatialTier v) { return enum_to_string(v, kSpatialTierTable, "spatialTier", "SpatialTier"); }
std::string_view to_string(RenderBudgetTier v) { return enum_to_string(v, kRenderBudgetTierTable, "renderBudgetTier", "RenderBudgetTier"); }
std::string_view to_string(DomainId v) { return enum_to_string(v, kDomainIdTable, "domain", "DomainId"); }
std::string_view to_string(BranchId v) { return enum_to_string(v, kBranchIdTable, "branch", "BranchId"); }
std::string_view to_string(RecipeId v) { return enum_to_string(v, kRecipeIdTable, "recipeId", "RecipeId"); }
std::string_view to_string(CausalEdgeType v) { return enum_to_string(v, kCausalEdgeTypeTable, "edgeType", "CausalEdgeType"); }
std::string_view to_string(ScrollDrive v) { return enum_to_string(v, kScrollDriveTable, "drive", "ScrollDrive"); }
std::string_view to_string(ReplayAction v) { return enum_to_string(v, kReplayActionTable, "action", "ReplayAction"); }
std::string_view to_string(EvidenceKind v) { return enum_to_string(v, kEvidenceKindTable, "kind", "EvidenceKind"); }
std::string_view to_string(PatchActorRole v) { return enum_to_string(v, kPatchActorRoleTable, "actorRole", "PatchActorRole"); }
std::string_view to_string(AdvisoryRole v) { return enum_to_string(v, kAdvisoryRoleTable, "role", "AdvisoryRole"); }
std::string_view to_string(ReferenceBinding v) { return enum_to_string(v, kReferenceBindingTable, "binding", "ReferenceBinding"); }
std::string_view to_string(PatchOperation v) { return enum_to_string(v, kPatchOperationTable, "op", "PatchOperation"); }
std::string_view to_string(AtomSection v) { return enum_to_string(v, kAtomSectionTable, "section", "AtomSection"); }

Json to_json(SchemaVersion v) { return Json(to_string(v)); }
Json to_json(SpatialTier v) { return Json(to_string(v)); }
Json to_json(RenderBudgetTier v) { return Json(to_string(v)); }
Json to_json(DomainId v) { return Json(to_string(v)); }
Json to_json(BranchId v) { return Json(to_string(v)); }
Json to_json(RecipeId v) { return Json(to_string(v)); }
Json to_json(CausalEdgeType v) { return Json(to_string(v)); }
Json to_json(ScrollDrive v) { return Json(to_string(v)); }
Json to_json(ReplayAction v) { return Json(to_string(v)); }
Json to_json(EvidenceKind v) { return Json(to_string(v)); }
Json to_json(PatchActorRole v) { return Json(to_string(v)); }
Json to_json(AdvisoryRole v) { return Json(to_string(v)); }
Json to_json(ReferenceBinding v) { return Json(to_string(v)); }
Json to_json(PatchOperation v) { return Json(to_string(v)); }
Json to_json(AtomSection v) { return Json(to_string(v)); }

template <> SchemaVersion from_json<SchemaVersion>(const Json& j) { return enum_from_json(j, kSchemaVersionTable, "SchemaVersion"); }
template <> SpatialTier from_json<SpatialTier>(const Json& j) { return enum_from_json(j, kSpatialTierTable, "SpatialTier"); }
template <> RenderBudgetTier from_json<RenderBudgetTier>(const Json& j) { return enum_from_json(j, kRenderBudgetTierTable, "RenderBudgetTier"); }
template <> DomainId from_json<DomainId>(const Json& j) { return enum_from_json(j, kDomainIdTable, "DomainId"); }
template <> BranchId from_json<BranchId>(const Json& j) { return enum_from_json(j, kBranchIdTable, "BranchId"); }
template <> RecipeId from_json<RecipeId>(const Json& j) { return enum_from_json(j, kRecipeIdTable, "RecipeId"); }
template <> CausalEdgeType from_json<CausalEdgeType>(const Json& j) { return enum_from_json(j, kCausalEdgeTypeTable, "CausalEdgeType"); }
template <> ScrollDrive from_json<ScrollDrive>(const Json& j) { return enum_from_json(j, kScrollDriveTable, "ScrollDrive"); }
template <> ReplayAction from_json<ReplayAction>(const Json& j) { return enum_from_json(j, kReplayActionTable, "ReplayAction"); }
template <> EvidenceKind from_json<EvidenceKind>(const Json& j) { return enum_from_json(j, kEvidenceKindTable, "EvidenceKind"); }
template <> PatchActorRole from_json<PatchActorRole>(const Json& j) { return enum_from_json(j, kPatchActorRoleTable, "PatchActorRole"); }
template <> AdvisoryRole from_json<AdvisoryRole>(const Json& j) { return enum_from_json(j, kAdvisoryRoleTable, "AdvisoryRole"); }
template <> ReferenceBinding from_json<ReferenceBinding>(const Json& j) { return enum_from_json(j, kReferenceBindingTable, "ReferenceBinding"); }
template <> PatchOperation from_json<PatchOperation>(const Json& j) { return enum_from_json(j, kPatchOperationTable, "PatchOperation"); }
template <> AtomSection from_json<AtomSection>(const Json& j) { return enum_from_json(j, kAtomSectionTable, "AtomSection"); }

// Struct codecs

Json to_json(const FSMTransition& v) { return encode_ext(v, kFSMTransitionSchema); }
template <> FSMTransition from_json<FSMTransition>(const Json& j) { return decode_ext<FSMTransition>(j, "FSMTransition", kFSMTransitionSchema); }

Json to_json(const FSMContract& v) { return encode_ext(v, kFSMContractSchema); }
template <> FSMContract from_json<FSMContract>(const Json& j) { return decode_ext<FSMContract>(j, "FSMContract", kFSMContractSchema); }

Json to_json(const ScrollAnchor& v) { return encode_ext(v, kScrollAnchorSchema); }
template <> ScrollAnchor from_json<ScrollAnchor>(const Json& j) { return decode_ext<ScrollAnchor>(j, "ScrollAnchor", kScrollAnchorSchema); }

Json to_json(const SpatialContract& v) { return encode_ext(v, kSpatialContractSchema); }
template <> SpatialContract from_json<SpatialContract>(const Json& j) { return decode_ext<SpatialContract>(j, "SpatialContract", kSpatialContractSchema); }

Json to_json(const ComponentRefContract& v) { return encode_ext(v, kComponentRefContractSchema); }
template <> ComponentRefContract from_json<ComponentRefContract>(const Json& j) { return decode_ext<ComponentRefContract>(j, "ComponentRefContract", kComponentRefContractSchema); }

Json to_json(const AssertionValue& v) {
    return (v.kind == AssertionValue::Kind::Scalar) ? to_json(v.scalar) : to_json_string_vec(v.text_list);
}
template <>
AssertionValue from_json<AssertionValue>(const Json& j) {
    return j.is_array()
        ? AssertionValue::from_text_list(require_string_vec(j, "AssertionValue"))
        : AssertionValue::from_scalar(from_json<ParamValue>(j));
}

Json to_json(const NodeAssertion& v) { return encode_ext(v, kNodeAssertionSchema); }
template <> NodeAssertion from_json<NodeAssertion>(const Json& j) { return decode_ext<NodeAssertion>(j, "NodeAssertion", kNodeAssertionSchema); }

Json to_json(const EUContractNode& v) { return encode_ext(v, kEUContractNodeSchema); }
template <> EUContractNode from_json<EUContractNode>(const Json& j) { return decode_ext<EUContractNode>(j, "EUContractNode", kEUContractNodeSchema); }

Json to_json(const DragDelta& v) { return encode_ext(v, kDragDeltaSchema); }
template <> DragDelta from_json<DragDelta>(const Json& j) { return decode_ext<DragDelta>(j, "DragDelta", kDragDeltaSchema); }

Json to_json(const ReplayPlanStep& v) { return encode_ext(v, kReplayPlanStepSchema); }
template <> ReplayPlanStep from_json<ReplayPlanStep>(const Json& j) { return decode_ext<ReplayPlanStep>(j, "ReplayPlanStep", kReplayPlanStepSchema); }

Json to_json(const ReplayPlan& v) { return encode_ext(v, kReplayPlanSchema); }
template <> ReplayPlan from_json<ReplayPlan>(const Json& j) { return decode_ext<ReplayPlan>(j, "ReplayPlan", kReplayPlanSchema); }

Json to_json(const CausalEdge& v) { return encode_ext(v, kCausalEdgeSchema); }
template <> CausalEdge from_json<CausalEdge>(const Json& j) { return decode_ext<CausalEdge>(j, "CausalEdge", kCausalEdgeSchema); }

Json to_json(const AtomEntry& v) { return encode_ext(v, kAtomEntrySchema); }
template <> AtomEntry from_json<AtomEntry>(const Json& j) { return decode_ext<AtomEntry>(j, "AtomEntry", kAtomEntrySchema); }

Json to_json(const EvidenceEntry& v) { return encode_ext(v, kEvidenceEntrySchema); }
template <> EvidenceEntry from_json<EvidenceEntry>(const Json& j) { return decode_ext<EvidenceEntry>(j, "EvidenceEntry", kEvidenceEntrySchema); }

Json to_json(const AtomRegistry& v) { return encode_ext(v, kAtomRegistrySchema); }
template <> AtomRegistry from_json<AtomRegistry>(const Json& j) { return decode_ext<AtomRegistry>(j, "AtomRegistry", kAtomRegistrySchema); }

Json to_json(const UnresolvedRegion& v) { return encode_ext(v, kUnresolvedRegionSchema); }
template <> UnresolvedRegion from_json<UnresolvedRegion>(const Json& j) { return decode_ext<UnresolvedRegion>(j, "UnresolvedRegion", kUnresolvedRegionSchema); }

Json to_json(const EUContractGraph& v) { return encode_ext(v, kEUContractGraphSchema); }
template <> EUContractGraph from_json<EUContractGraph>(const Json& j) { return decode_ext<EUContractGraph>(j, "EUContractGraph", kEUContractGraphSchema); }

std::vector<std::string> EUContractGraph::validate() const {
    std::unordered_map<std::string_view, const EUContractNode*> node_map;
    node_map.reserve(nodes.size());
    for (const auto& node : nodes) node_map[node.id] = &node;

    struct AtomUse {
        std::string_view section;
        std::string_view id;
        const std::vector<std::string>* used_by;
    };
    std::vector<AtomUse> all_uses;
    const std::pair<std::string_view, const std::map<std::string, AtomEntry>*> sections[] = {
        {"surface", &atoms.surface},
        {"typography", &atoms.typography},
        {"layout", &atoms.layout},
        {"motion", &atoms.motion},
        {"spatial3d", &atoms.spatial3d},
        {"narrative", &atoms.narrative},
    };
    for (const auto& [sec, map_ptr] : sections) {
        for (const auto& [id, entry] : *map_ptr) {
            all_uses.push_back(AtomUse{sec, id, &entry.used_by});
        }
    }
    for (const auto& [id, entry] : atoms.evidence) {
        all_uses.push_back(AtomUse{"evidence", id, &entry.used_by});
    }

    std::unordered_map<std::string_view, const std::vector<std::string>*> atom_map;
    atom_map.reserve(all_uses.size());
    for (const auto& u : all_uses) atom_map[u.id] = u.used_by;

    std::vector<std::string> errors;
    auto issue = [&](std::string path, std::string_view message) {
        errors.push_back(std::move(path) + ": " + std::string(message));
    };

    if (!is_valid_project_id(project_id)) issue("projectId", "Invalid project ID.");
    if (auto root_it = node_map.find(root_id); root_it == node_map.end() || root_it->second->parent_id.has_value()) {
        issue("rootId", "The root must name an existing parentless EU.");
    }
    for (const auto& [idx, violation] : eu_level_violations_by_index(*this)) {
        issue("nodes." + std::to_string(idx) + ".level", violation.reason);
    }
    for (size_t i = 0; i < nodes.size(); ++i) {
        const auto& node = nodes[i];
        if (node.children_ids.size() > 7) {
            issue("nodes." + std::to_string(i) + ".childrenIds", "An EU can have at most seven children.");
        }
        if (node.fsm.has_value()) {
            for (size_t ti = 0; ti < node.fsm->transitions.size(); ++ti) {
                if (node.fsm->transitions[ti].causal_edge == CausalEdgeType::DrivesScrollProgress) {
                    issue(
                        "nodes." + std::to_string(i) + ".fsm.transitions." + std::to_string(ti) + ".causalEdge",
                        "Scroll progress belongs on a graph edge.");
                }
            }
        }
        for (size_t ai = 0; ai < node.atom_refs.size(); ++ai) {
            const auto& id = node.atom_refs[ai];
            auto ait = atom_map.find(id);
            bool found_back = ait != atom_map.end()
                && std::find(ait->second->begin(), ait->second->end(), node.id) != ait->second->end();
            if (!found_back) {
                issue(
                    "nodes." + std::to_string(i) + ".atomRefs." + std::to_string(ai),
                    "Atom " + id + " must list " + node.id + " in usedBy.");
            }
        }
    }
    for (size_t i = 0; i < edges.size(); ++i) {
        if (!node_map.count(edges[i].source_eu_id)) {
            issue("edges." + std::to_string(i) + ".sourceEuId", "Edge source must be an existing EU.");
        }
        if (!node_map.count(edges[i].target_eu_id)) {
            issue("edges." + std::to_string(i) + ".targetEuId", "Edge target must be an existing EU.");
        }
    }
    for (const auto& u : all_uses) {
        for (size_t i = 0; i < u.used_by->size(); ++i) {
            const auto& eu_id = (*u.used_by)[i];
            auto nit = node_map.find(eu_id);
            bool valid = nit != node_map.end() && (u.section == "evidence"
                || std::find(nit->second->atom_refs.begin(), nit->second->atom_refs.end(), u.id)
                    != nit->second->atom_refs.end());
            if (!valid) {
                issue(
                    "atoms." + std::string(u.section) + "." + std::string(u.id) + ".usedBy." + std::to_string(i),
                    "EU " + eu_id + " must exist and reference atom " + std::string(u.id) + " when required.");
            }
        }
    }
    if (schema_version == SchemaVersion::V36 && flagship_semantics.has_value()) {
        for (size_t i = 0; i < nodes.size(); ++i) {
            for (const auto& diag : flagship_node_issues(nodes[i], i)) issue(diag.path, diag.message);
        }
        if (flagship_semantics->slot_composition.has_value()) {
            const auto& slots = *flagship_semantics->slot_composition;
            for (size_t i = 0; i < slots.size(); ++i) {
                auto nit = node_map.find(slots[i].slot_eu_id);
                if (nit == node_map.end() || !nit->second->rendered) {
                    issue(
                        "flagshipSemantics.slotComposition." + std::to_string(i) + ".slotEuId",
                        "Slot " + slots[i].slot_eu_id + " must name a rendered EU.");
                }
            }
        }
    }
    return errors;
}

std::string compute_visual_contract_hash_value(const Json& contract_val) {
    if (!contract_val.is_object()) {
        throw ContractError::invalid("contract", "expected a JSON object");
    }
    const auto& src = contract_val.as_object();
    static constexpr std::array<std::string_view, 10> kVisualKeys = {
        "projectId", "activeDomains", "primaryBranch", "recipeId", "rootId",
        "nodes", "edges", "atoms", "opaqueArtifactRefs", "unresolvedRegions",
    };
    JsonObject visual;
    for (auto key : kVisualKeys) {
        if (const Json* v = src.get(key)) visual.insert_or_assign(std::string(key), *v);
    }
    return hash_canonical_value(Json(std::move(visual)));
}

Json to_json(const StylePatch& v) { return encode_ext(v, kStylePatchSchema); }
template <> StylePatch from_json<StylePatch>(const Json& j) { return decode_ext<StylePatch>(j, "StylePatch", kStylePatchSchema); }

Json to_json(const AdvisoryReference& v) { return encode_ext(v, kAdvisoryReferenceSchema); }
template <> AdvisoryReference from_json<AdvisoryReference>(const Json& j) { return decode_ext<AdvisoryReference>(j, "AdvisoryReference", kAdvisoryReferenceSchema); }

Json to_json(const NodePartialPatch& v) { return encode_plain(v, kNodePartialPatchSchema); }
template <> NodePartialPatch from_json<NodePartialPatch>(const Json& j) { return decode_strict_plain<NodePartialPatch>(j, "NodePartialPatch", kNodePartialPatchSchema); }

Json to_json(const NodePatch& v) { return encode_ext(v, kNodePatchSchema); }
template <> NodePatch from_json<NodePatch>(const Json& j) { return decode_ext<NodePatch>(j, "NodePatch", kNodePatchSchema); }

Json to_json(const AtomPatch& v) { return encode_ext(v, kAtomPatchSchema); }
template <> AtomPatch from_json<AtomPatch>(const Json& j) { return decode_ext<AtomPatch>(j, "AtomPatch", kAtomPatchSchema); }

Json to_json(const EdgePatch& v) { return encode_ext(v, kEdgePatchSchema); }
template <> EdgePatch from_json<EdgePatch>(const Json& j) { return decode_ext<EdgePatch>(j, "EdgePatch", kEdgePatchSchema); }

Json to_json(const ChangeInputEU& v) { return encode_ext(v, kChangeInputEUSchema); }
template <> ChangeInputEU from_json<ChangeInputEU>(const Json& j) { return decode_ext<ChangeInputEU>(j, "ChangeInputEU", kChangeInputEUSchema); }

Json to_json(const SparseDeltaLedger& v) { return encode_ext(v, kSparseDeltaLedgerSchema); }
template <> SparseDeltaLedger from_json<SparseDeltaLedger>(const Json& j) { return decode_ext<SparseDeltaLedger>(j, "SparseDeltaLedger", kSparseDeltaLedgerSchema); }

} // namespace kaiwu::contracts
