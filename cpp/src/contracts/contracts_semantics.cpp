#include "contracts/semantics.hpp"
#include "contracts/contract.hpp"
#include "contracts/eu_level.hpp"
#include "contracts/json_helpers.hpp"

#include <algorithm>
#include <array>
#include <set>
#include <unordered_map>

namespace kaiwu::contracts {

using namespace detail;

namespace {

constexpr const char* kMissingLockRationale = "MISSING_LOCK_RATIONALE";
constexpr const char* kDisallowedLegacyNodeKind = "DISALLOWED_LEGACY_NODE_KIND";
constexpr const char* kMissingRenderBudgetTier = "MISSING_RENDER_BUDGET_TIER";

bool is_disallowed_legacy_kind(std::string_view kind) {
    return std::find(
        DISALLOWED_LEGACY_NODE_KINDS.begin(),
        DISALLOWED_LEGACY_NODE_KINDS.end(),
        kind) != DISALLOWED_LEGACY_NODE_KINDS.end();
}

bool has_lock_rationale(const EUContractNode& node) {
    return node.content_brief.has_value()
        && node.content_brief->lock_rationale.has_value()
        && !node.content_brief->lock_rationale->empty();
}

std::vector<SemanticDiagnostic> report_if_missing(
    bool ok,
    const char* code,
    std::string path,
    std::string message) {
    if (ok) return {};
    return {SemanticDiagnostic{code, std::move(path), std::move(message)}};
}

constexpr EnumPair<ContentDensity> kContentDensityTable[] = {
    {ContentDensity::Hero, "hero"},
    {ContentDensity::Editorial, "editorial"},
    {ContentDensity::DenseData, "dense_data"},
    {ContentDensity::Ambient, "ambient"},
};
constexpr EnumPair<VisualPriority> kVisualPriorityTable[] = {
    {VisualPriority::Focal, "focal"},
    {VisualPriority::Primary, "primary"},
    {VisualPriority::Secondary, "secondary"},
    {VisualPriority::Chrome, "chrome"},
};
constexpr EnumPair<SemanticSeverity> kSemanticSeverityTable[] = {
    {SemanticSeverity::Error, "error"},
    {SemanticSeverity::Warning, "warning"},
};

constexpr auto kContentBriefSchema = [](auto& io, auto& v) {
    io.req("intent", v.intent)
      .opt("domainEntities", v.domain_entities)
      .opt("density", v.density)
      .opt("visualPriority", v.visual_priority)
      .opt("dataBindingKey", v.data_binding_key)
      .opt("lockRationale", v.lock_rationale)
      .opt("upgradeNotes", v.upgrade_notes);
};
constexpr auto kSlotCompositionEntrySchema = [](auto& io, auto& v) {
    io.req("slotEuId", v.slot_eu_id)
      .req("primitiveId", v.primitive_id)
      .req("role", v.role);
};
constexpr auto kContentQualityBarSchema = [](auto& io, auto& v) {
    io.req("minInteractiveFlows", v.min_interactive_flows)
      .req("minDistinctStates", v.min_distinct_states)
      .req("supportsMultiPalette", v.supports_multi_palette)
      .req("supportsDualTheme", v.supports_dual_theme)
      .req("supportsLayoutFlip", v.supports_layout_flip);
};
constexpr auto kFlagshipSemanticsSchema = [](auto& io, auto& v) {
    io.req("domain", v.domain)
      .req("audience", v.audience)
      .req("narrativeArc", v.narrative_arc)
      .req("artDirectionThesis", v.art_direction_thesis)
      .req("contentQualityBar", v.content_quality_bar)
      .opt("slotComposition", v.slot_composition);
};
constexpr auto kSemanticNodeBriefSchema = [](auto& io, auto& v) {
    io.req("name", v.name)
      .req("intent", v.intent)
      .opt("dataBindingKey", v.data_binding_key)
      .req("mutable", v.mutable_policy);
};
constexpr auto kSemanticContentPayloadSchema = [](auto& io, auto& v) {
    io.req("title", v.title)
      .opt("domain", v.domain)
      .opt("artDirectionThesis", v.art_direction_thesis)
      .req("narrativeAtoms", v.narrative_atoms)
      .req("nodeBriefs", v.node_briefs);
};
constexpr auto kSemanticIssueSchema = [](auto& io, auto& v) {
    io.req("code", v.code)
      .req("path", v.path)
      .req("message", v.message)
      .req("severity", v.severity);
};
constexpr auto kSemanticAuditStatsSchema = [](auto& io, auto& v) {
    io.req("euCount", v.eu_count)
      .req("briefedEuCount", v.briefed_eu_count)
      .req("lockedCount", v.locked_count)
      .req("lockedWithRationaleCount", v.locked_with_rationale_count)
      .req("replayableEdgeCount", v.replayable_edge_count)
      .req("disallowedKinds", v.disallowed_kinds)
      .req("slotCompositionCount", v.slot_composition_count)
      .req("hasVisualDomain", v.has_visual_domain)
      .req("hasFlagshipSemantics", v.has_flagship_semantics)
      .req("levelViolationCount", v.level_violation_count);
};
constexpr auto kSemanticAuditResultSchema = [](auto& io, auto& v) {
    io.req("ok", v.ok)
      .req("score", v.score)
      .req("issues", v.issues)
      .req("stats", v.stats);
};

} // namespace

std::string_view to_string(ContentDensity v) { return enum_to_string(v, kContentDensityTable, "density", "ContentDensity"); }
std::string_view to_string(VisualPriority v) { return enum_to_string(v, kVisualPriorityTable, "visualPriority", "VisualPriority"); }
std::string_view to_string(SemanticSeverity v) { return enum_to_string(v, kSemanticSeverityTable, "severity", "SemanticSeverity"); }

Json to_json(ContentDensity v) { return Json(to_string(v)); }
Json to_json(VisualPriority v) { return Json(to_string(v)); }
Json to_json(SemanticSeverity v) { return Json(to_string(v)); }

template <> ContentDensity from_json<ContentDensity>(const Json& j) { return enum_from_json(j, kContentDensityTable, "ContentDensity"); }
template <> VisualPriority from_json<VisualPriority>(const Json& j) { return enum_from_json(j, kVisualPriorityTable, "VisualPriority"); }
template <> SemanticSeverity from_json<SemanticSeverity>(const Json& j) { return enum_from_json(j, kSemanticSeverityTable, "SemanticSeverity"); }

Json to_json(const ContentBrief& v) { return encode_ext(v, kContentBriefSchema); }
template <> ContentBrief from_json<ContentBrief>(const Json& j) { return decode_ext<ContentBrief>(j, "ContentBrief", kContentBriefSchema); }

Json to_json(const SlotCompositionEntry& v) { return encode_ext(v, kSlotCompositionEntrySchema); }
template <> SlotCompositionEntry from_json<SlotCompositionEntry>(const Json& j) { return decode_ext<SlotCompositionEntry>(j, "SlotCompositionEntry", kSlotCompositionEntrySchema); }

Json to_json(const ContentQualityBar& v) { return encode_ext(v, kContentQualityBarSchema); }
template <> ContentQualityBar from_json<ContentQualityBar>(const Json& j) { return decode_ext<ContentQualityBar>(j, "ContentQualityBar", kContentQualityBarSchema); }

Json to_json(const FlagshipSemantics& v) { return encode_ext(v, kFlagshipSemanticsSchema); }
template <> FlagshipSemantics from_json<FlagshipSemantics>(const Json& j) { return decode_ext<FlagshipSemantics>(j, "FlagshipSemantics", kFlagshipSemanticsSchema); }

Json to_json(const SemanticNodeBrief& v) { return encode_plain(v, kSemanticNodeBriefSchema); }
template <> SemanticNodeBrief from_json<SemanticNodeBrief>(const Json& j) { return decode_plain<SemanticNodeBrief>(j, "SemanticNodeBrief", kSemanticNodeBriefSchema); }

Json to_json(const SemanticContentPayload& v) { return encode_plain(v, kSemanticContentPayloadSchema); }
template <> SemanticContentPayload from_json<SemanticContentPayload>(const Json& j) { return decode_plain<SemanticContentPayload>(j, "SemanticContentPayload", kSemanticContentPayloadSchema); }

Json to_json(const SemanticIssue& v) { return encode_plain(v, kSemanticIssueSchema); }
template <> SemanticIssue from_json<SemanticIssue>(const Json& j) { return decode_plain<SemanticIssue>(j, "SemanticIssue", kSemanticIssueSchema); }

Json to_json(const SemanticAuditStats& v) { return encode_plain(v, kSemanticAuditStatsSchema); }
template <> SemanticAuditStats from_json<SemanticAuditStats>(const Json& j) { return decode_plain<SemanticAuditStats>(j, "SemanticAuditStats", kSemanticAuditStatsSchema); }

Json to_json(const SemanticAuditResult& v) { return encode_plain(v, kSemanticAuditResultSchema); }
template <> SemanticAuditResult from_json<SemanticAuditResult>(const Json& j) { return decode_plain<SemanticAuditResult>(j, "SemanticAuditResult", kSemanticAuditResultSchema); }

SemanticContentPayload extract_semantic_content(const EUContractGraph& contract) {
    SemanticContentPayload out;
    out.title = contract.title;
    if (contract.flagship_semantics.has_value()) {
        out.domain = contract.flagship_semantics->domain;
        out.art_direction_thesis = contract.flagship_semantics->art_direction_thesis;
    }
    for (const auto& [id, atom] : contract.atoms.narrative) {
        out.narrative_atoms.emplace(id, atom.value);
    }
    for (const auto& node : contract.nodes) {
        if (node.content_brief.has_value()) {
            out.node_briefs.emplace(
                node.id,
                SemanticNodeBrief{
                    node.name,
                    node.content_brief->intent,
                    node.content_brief->data_binding_key,
                    node.mutable_policy,
                });
        }
    }
    return out;
}

std::vector<SemanticDiagnostic> flagship_node_issues(const EUContractNode& node, size_t index) {
    std::vector<SemanticDiagnostic> issues;
    const std::string prefix = "nodes." + std::to_string(index);
    if (node.mutable_policy == Mutability::Locked && !has_lock_rationale(node)) {
        issues.push_back({
            kMissingLockRationale,
            prefix + ".contentBrief.lockRationale",
            "Locked EU " + node.id + " requires a lock rationale.",
        });
    }
    if (is_disallowed_legacy_kind(node.node_kind)) {
        issues.push_back({
            kDisallowedLegacyNodeKind,
            prefix + ".nodeKind",
            "EU " + node.id + " uses the legacy nodeKind \"" + node.node_kind + "\".",
        });
    }
    if (node.rendered && node.spatial.has_value()) {
        const auto& sp = *node.spatial;
        if ((sp.tier == SpatialTier::DomSynced3d || sp.tier == SpatialTier::ScrollStage3d)
            && !sp.render_budget_tier.has_value()) {
            issues.push_back({
                kMissingRenderBudgetTier,
                prefix + ".spatial.renderBudgetTier",
                "Rendered GPU EU " + node.id + " requires a render budget tier.",
            });
        }
    }
    return issues;
}

SemanticAuditResult audit_contract_semantics(const EUContractGraph& contract, bool strict) {
    const auto& nodes = contract.nodes;
    size_t locked_count = 0;
    size_t locked_with_rationale = 0;
    size_t briefed_count = 0;
    std::set<std::string> disallowed;
    for (const auto& node : nodes) {
        if (node.mutable_policy == Mutability::Locked) {
            ++locked_count;
            if (has_lock_rationale(node)) ++locked_with_rationale;
        }
        if (node.content_brief.has_value()) ++briefed_count;
        if (is_disallowed_legacy_kind(node.node_kind)) disallowed.insert(node.node_kind);
    }

    auto levels = find_eu_level_violations(contract);
    size_t replayable_edges = static_cast<size_t>(std::count_if(
        contract.edges.begin(), contract.edges.end(),
        [](const CausalEdge& e) { return e.replay_plan.has_value() && !e.replay_plan->steps.empty(); }));
    bool has_visual = std::find(
        contract.active_domains.begin(), contract.active_domains.end(), DomainId::Visual)
        != contract.active_domains.end();

    SemanticAuditStats stats;
    stats.eu_count = nodes.size();
    stats.briefed_eu_count = briefed_count;
    stats.locked_count = locked_count;
    stats.locked_with_rationale_count = locked_with_rationale;
    stats.replayable_edge_count = replayable_edges;
    stats.disallowed_kinds.assign(disallowed.begin(), disallowed.end());
    stats.slot_composition_count = (contract.flagship_semantics.has_value()
        && contract.flagship_semantics->slot_composition.has_value())
        ? contract.flagship_semantics->slot_composition->size()
        : 0;
    stats.has_visual_domain = has_visual;
    stats.has_flagship_semantics = contract.flagship_semantics.has_value();
    stats.level_violation_count = levels.size();

    std::vector<SemanticDiagnostic> node_issues;
    std::vector<SemanticDiagnostic> missing_briefs;
    for (size_t i = 0; i < nodes.size(); ++i) {
        auto diags = flagship_node_issues(nodes[i], i);
        node_issues.insert(node_issues.end(), diags.begin(), diags.end());
        if (nodes[i].rendered && !nodes[i].content_brief.has_value()) {
            missing_briefs.push_back({
                "MISSING_CONTENT_BRIEF",
                "nodes." + std::to_string(i) + ".contentBrief",
                "Rendered EU " + nodes[i].id + " requires a content brief.",
            });
        }
    }

    auto node_issues_for = [&](const char* code) {
        std::vector<SemanticDiagnostic> filtered;
        for (const auto& d : node_issues) {
            if (d.code == code) filtered.push_back(d);
        }
        return filtered;
    };

    auto lock_issues = report_if_missing(
        stats.locked_count >= 2,
        "LOCKED_EU_COUNT",
        "nodes",
        "Expected at least 2 locked EUs, found " + std::to_string(stats.locked_count) + ".");
    auto missing_rat = node_issues_for(kMissingLockRationale);
    lock_issues.insert(lock_issues.end(), missing_rat.begin(), missing_rat.end());

    std::array<std::vector<SemanticDiagnostic>, 8> checks = {
        report_if_missing(contract.schema_version == SchemaVersion::V36, "SCHEMA_VERSION", "schemaVersion", "Expected schemaVersion 3.6.0."),
        report_if_missing(stats.has_visual_domain, "MISSING_VISUAL_DOMAIN", "activeDomains", "Activate the visual domain."),
        report_if_missing(stats.has_flagship_semantics, "MISSING_FLAGSHIP_SEMANTICS", "flagshipSemantics", "Declare flagship semantics."),
        node_issues_for(kDisallowedLegacyNodeKind),
        std::move(missing_briefs),
        std::move(lock_issues),
        report_if_missing(
            stats.replayable_edge_count >= 3,
            "REPLAYABLE_EDGE_COUNT",
            "edges",
            "Expected at least 3 edges with replay plans, found " + std::to_string(stats.replayable_edge_count) + "."),
        node_issues_for(kMissingRenderBudgetTier),
    };

    size_t passed = static_cast<size_t>(std::count_if(checks.begin(), checks.end(), [](const auto& c) { return c.empty(); }));
    uint8_t score = static_cast<uint8_t>((100 * passed + checks.size() / 2) / checks.size());
    SemanticSeverity sev = strict ? SemanticSeverity::Error : SemanticSeverity::Warning;

    std::vector<SemanticIssue> issues;
    for (const auto& bucket : checks) {
        for (const auto& d : bucket) {
            issues.push_back(SemanticIssue{d.code, d.path, d.message, sev});
        }
    }

    std::unordered_map<std::string_view, size_t> indices;
    indices.reserve(nodes.size());
    for (size_t i = 0; i < nodes.size(); ++i) indices[nodes[i].id] = i;
    for (const auto& lv : levels) {
        auto it = indices.find(lv.node_id);
        size_t idx = (it != indices.end()) ? it->second : 0;
        issues.push_back(SemanticIssue{
            std::string(EU_LEVEL_HIERARCHY_INVALID),
            "nodes." + std::to_string(idx) + ".level",
            lv.reason,
            SemanticSeverity::Error,
        });
    }

    bool ok = std::none_of(issues.begin(), issues.end(),
        [](const SemanticIssue& iss) { return iss.severity == SemanticSeverity::Error; });
    uint8_t final_score = stats.level_violation_count == 0 ? score : std::min<uint8_t>(score, 99);
    return SemanticAuditResult{ok, final_score, std::move(issues), std::move(stats)};
}

} // namespace kaiwu::contracts
