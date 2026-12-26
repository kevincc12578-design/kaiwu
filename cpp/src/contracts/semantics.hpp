#pragma once

#include "base/json.hpp"
#include "contracts/epistemic.hpp"
#include "contracts/error.hpp"

#include <array>
#include <cstdint>
#include <map>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::contracts {

struct EUContractGraph;
struct EUContractNode;

inline constexpr std::array<std::string_view, 29> STANDARD_SEMANTIC_NODE_KINDS = {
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
};

inline constexpr std::array<std::string_view, 6> DISALLOWED_LEGACY_NODE_KINDS = {
    "region.semantic",
    "semantic.group",
    "semantic.button",
    "product",
    "territory",
    "region",
};

enum class ContentDensity {
    Hero,
    Editorial,
    DenseData,
    Ambient,
};

enum class VisualPriority {
    Focal,
    Primary,
    Secondary,
    Chrome,
};

enum class SemanticSeverity {
    Error,
    Warning,
};

std::string_view to_string(ContentDensity v);
std::string_view to_string(VisualPriority v);
std::string_view to_string(SemanticSeverity v);

kaiwu::base::Json to_json(ContentDensity v);
kaiwu::base::Json to_json(VisualPriority v);
kaiwu::base::Json to_json(SemanticSeverity v);

template <> ContentDensity from_json<ContentDensity>(const kaiwu::base::Json& j);
template <> VisualPriority from_json<VisualPriority>(const kaiwu::base::Json& j);
template <> SemanticSeverity from_json<SemanticSeverity>(const kaiwu::base::Json& j);

struct ContentBrief {
    std::string intent;
    std::optional<std::vector<std::string>> domain_entities;
    std::optional<ContentDensity> density;
    std::optional<VisualPriority> visual_priority;
    std::optional<std::string> data_binding_key;
    std::optional<std::string> lock_rationale;
    std::optional<std::string> upgrade_notes;
    Extensions extensions;

    bool operator==(const ContentBrief& other) const = default;
};

struct SlotCompositionEntry {
    std::string slot_eu_id;
    std::string primitive_id;
    std::string role;
    Extensions extensions;

    bool operator==(const SlotCompositionEntry& other) const = default;
};

struct ContentQualityBar {
    uint64_t min_interactive_flows = 0;
    uint64_t min_distinct_states = 0;
    bool supports_multi_palette = false;
    bool supports_dual_theme = false;
    bool supports_layout_flip = false;
    Extensions extensions;

    bool operator==(const ContentQualityBar& other) const = default;
};

struct FlagshipSemantics {
    std::string domain;
    std::string audience;
    std::vector<std::string> narrative_arc;
    std::string art_direction_thesis;
    ContentQualityBar content_quality_bar;
    std::optional<std::vector<SlotCompositionEntry>> slot_composition;
    Extensions extensions;

    bool operator==(const FlagshipSemantics& other) const = default;
};

struct SemanticNodeBrief {
    std::string name;
    std::string intent;
    std::optional<std::string> data_binding_key;
    Mutability mutable_policy = Mutability::Open;

    bool operator==(const SemanticNodeBrief& other) const = default;
};

struct SemanticContentPayload {
    std::string title;
    std::optional<std::string> domain;
    std::optional<std::string> art_direction_thesis;
    std::map<std::string, AtomValue> narrative_atoms;
    std::map<std::string, SemanticNodeBrief> node_briefs;

    bool operator==(const SemanticContentPayload& other) const = default;
};

struct SemanticIssue {
    std::string code;
    std::string path;
    std::string message;
    SemanticSeverity severity = SemanticSeverity::Error;

    bool operator==(const SemanticIssue& other) const = default;
};

struct SemanticAuditStats {
    size_t eu_count = 0;
    size_t briefed_eu_count = 0;
    size_t locked_count = 0;
    size_t locked_with_rationale_count = 0;
    size_t replayable_edge_count = 0;
    std::vector<std::string> disallowed_kinds;
    size_t slot_composition_count = 0;
    bool has_visual_domain = false;
    bool has_flagship_semantics = false;
    size_t level_violation_count = 0;

    bool operator==(const SemanticAuditStats& other) const = default;
};

struct SemanticAuditResult {
    bool ok = false;
    uint8_t score = 0;
    std::vector<SemanticIssue> issues;
    SemanticAuditStats stats;

    bool operator==(const SemanticAuditResult& other) const = default;
};

kaiwu::base::Json to_json(const ContentBrief& v);
kaiwu::base::Json to_json(const SlotCompositionEntry& v);
kaiwu::base::Json to_json(const ContentQualityBar& v);
kaiwu::base::Json to_json(const FlagshipSemantics& v);
kaiwu::base::Json to_json(const SemanticNodeBrief& v);
kaiwu::base::Json to_json(const SemanticContentPayload& v);
kaiwu::base::Json to_json(const SemanticIssue& v);
kaiwu::base::Json to_json(const SemanticAuditStats& v);
kaiwu::base::Json to_json(const SemanticAuditResult& v);

template <> ContentBrief from_json<ContentBrief>(const kaiwu::base::Json& j);
template <> SlotCompositionEntry from_json<SlotCompositionEntry>(const kaiwu::base::Json& j);
template <> ContentQualityBar from_json<ContentQualityBar>(const kaiwu::base::Json& j);
template <> FlagshipSemantics from_json<FlagshipSemantics>(const kaiwu::base::Json& j);
template <> SemanticNodeBrief from_json<SemanticNodeBrief>(const kaiwu::base::Json& j);
template <> SemanticContentPayload from_json<SemanticContentPayload>(const kaiwu::base::Json& j);
template <> SemanticIssue from_json<SemanticIssue>(const kaiwu::base::Json& j);
template <> SemanticAuditStats from_json<SemanticAuditStats>(const kaiwu::base::Json& j);
template <> SemanticAuditResult from_json<SemanticAuditResult>(const kaiwu::base::Json& j);

SemanticContentPayload extract_semantic_content(const EUContractGraph& contract);
SemanticAuditResult audit_contract_semantics(const EUContractGraph& contract, bool strict);

// Internal helper shared with contract validation.
struct SemanticDiagnostic {
    std::string code;
    std::string path;
    std::string message;
};
std::vector<SemanticDiagnostic> flagship_node_issues(const EUContractNode& node, size_t index);

} // namespace kaiwu::contracts
