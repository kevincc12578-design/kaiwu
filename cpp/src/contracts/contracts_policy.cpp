#include "contracts/policy.hpp"
#include "contracts/hash.hpp"
#include "contracts/json_helpers.hpp"
#include "contracts/protocol.hpp"

#include <algorithm>
#include <array>
#include <type_traits>

namespace kaiwu::contracts {

using namespace detail;

const std::string_view KAIWU_POLICIES_JSON = R"KW_POLICIES([
  {
    "id": "standard_v36",
    "version": "3.6.0",
    "description": "Standard v3.6 adjudication with closed assumptions required for export.",
    "requireVisualSignoffForExport": false,
    "requireZeroOpenAssumptionsForExport": true,
    "minCausalEdgesForFlagship": 0,
    "thresholdOverrides": {},
    "visualBudgetsByBranch": {
      "APP_WORKBENCH": { "max_header_ratio": 0.10, "max_first_fold_doc_ratio": 1.45 },
      "NARRATIVE_SITE": { "max_header_ratio": 0.25, "max_first_fold_doc_ratio": 25 },
      "SPATIAL_3D": { "max_header_ratio": 0.25, "max_first_fold_doc_ratio": 25 },
      "WIDGET_ASSET": { "max_header_ratio": 0.30, "max_first_fold_doc_ratio": 4 }
    },
    "spatialBudgetsByTier": {
      "shader_single_pass": { "max_draw_calls": 4, "max_triangles": 150000, "max_undisposed_resources_delta": 0, "require_pause_when_hidden": true },
      "instanced_mesh": { "max_draw_calls": 32, "max_triangles": 150000, "max_undisposed_resources_delta": 0, "require_pause_when_hidden": true }
    }
  },
  {
    "id": "flagship_strict_v36",
    "version": "3.6.0",
    "description": "Flagship adjudication with causal replay and tighter 3D thresholds.",
    "requireVisualSignoffForExport": false,
    "requireZeroOpenAssumptionsForExport": true,
    "minCausalEdgesForFlagship": 1,
    "visualBudgetsByBranch": {
      "APP_WORKBENCH": { "max_header_ratio": 0.10, "max_first_fold_doc_ratio": 1.25 },
      "NARRATIVE_SITE": { "max_header_ratio": 0.25, "max_first_fold_doc_ratio": 25 },
      "SPATIAL_3D": { "max_header_ratio": 0.25, "max_first_fold_doc_ratio": 25 },
      "WIDGET_ASSET": { "max_header_ratio": 0.30, "max_first_fold_doc_ratio": 4 }
    },
    "thresholdOverrides": {
      "S3D-02": {
        "max_draw_calls": 4,
        "max_triangles": 150000,
        "max_undisposed_resources_delta": 0,
        "require_pause_when_hidden": true
      },
      "S3D-03": {
        "max_dom_sync_drift_px": 1,
        "max_occluded_text_eus": 0
      },
      "S3D-04": {
        "max_fallback_ms": 50,
        "require_reduced_motion": true
      }
    },
    "spatialBudgetsByTier": {
      "shader_single_pass": { "max_draw_calls": 4, "max_triangles": 150000, "max_undisposed_resources_delta": 0, "require_pause_when_hidden": true },
      "instanced_mesh": { "max_draw_calls": 24, "max_triangles": 150000, "max_undisposed_resources_delta": 0, "require_pause_when_hidden": true }
    }
  }
]
)KW_POLICIES";

namespace {

constexpr EnumPair<PolicyId> kPolicyIdTable[] = {
    {PolicyId::StandardV36, "standard_v36"},
    {PolicyId::FlagshipStrictV36, "flagship_strict_v36"},
};

struct BranchBudgetSpec {
    BranchId branch;
    double max_header_ratio;
    double max_first_fold_doc_ratio;
};

constexpr std::array<BranchBudgetSpec, 4> kDefaultBranchBudgets = {{
    {BranchId::AppWorkbench, 0.10, 1.45},
    {BranchId::NarrativeSite, 0.25, 25.0},
    {BranchId::Spatial3d, 0.25, 25.0},
    {BranchId::WidgetAsset, 0.30, 4.0},
}};

std::map<BranchId, VisualCompositionBudget> default_visual_budgets() {
    std::map<BranchId, VisualCompositionBudget> out;
    for (const auto& b : kDefaultBranchBudgets) {
        out.emplace(b.branch, VisualCompositionBudget{b.max_header_ratio, b.max_first_fold_doc_ratio, {}});
    }
    return out;
}

SpatialBudgetsByTier default_spatial_budgets() {
    auto make_budget = [](uint64_t draw_calls) {
        return SpatialRenderBudget{draw_calls, 150000, 0, true, {}};
    };
    return SpatialBudgetsByTier{make_budget(4), make_budget(32)};
}

const std::vector<KaiwuPolicy>& cached_policies() {
    static const std::vector<KaiwuPolicy> presets = []() {
        return require_vec<KaiwuPolicy>(parse_canonical_json(KAIWU_POLICIES_JSON), "kaiwu-policies.json");
    }();
    return presets;
}

constexpr auto kVisualCompositionBudgetSchema = [](auto& io, auto& v) {
    io.req("max_header_ratio", v.max_header_ratio)
      .req("max_first_fold_doc_ratio", v.max_first_fold_doc_ratio);
};
constexpr auto kSpatialRenderBudgetSchema = [](auto& io, auto& v) {
    io.req("max_draw_calls", v.max_draw_calls)
      .req("max_triangles", v.max_triangles)
      .req("max_undisposed_resources_delta", v.max_undisposed_resources_delta)
      .req("require_pause_when_hidden", v.require_pause_when_hidden);
};
constexpr auto kSpatialBudgetsByTierSchema = [](auto& io, auto& v) {
    io.req("shader_single_pass", v.shader_single_pass)
      .req("instanced_mesh", v.instanced_mesh);
};
constexpr auto kKaiwuPolicySchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("version", v.version)
      .req("description", v.description)
      .req("requireVisualSignoffForExport", v.require_visual_signoff_for_export)
      .req("requireZeroOpenAssumptionsForExport", v.require_zero_open_assumptions_for_export)
      .req("minCausalEdgesForFlagship", v.min_causal_edges_for_flagship)
      .req("thresholdOverrides", v.threshold_overrides);
    if constexpr (std::decay_t<decltype(io)>::is_writer) {
        JsonObject visual_obj;
        for (const auto& [branch, b] : v.visual_budgets_by_branch) {
            visual_obj.insert_or_assign(std::string(to_string(branch)), to_json(b));
        }
        io.raw().insert_or_assign("visualBudgetsByBranch", Json(std::move(visual_obj)));
        io.req("spatialBudgetsByTier", v.spatial_budgets_by_tier);
    } else {
        io.mark_known("visualBudgetsByBranch");
        io.mark_known("spatialBudgetsByTier");
        if (const Json* vb = io.raw().get("visualBudgetsByBranch")) {
            const auto& vobj = require_object(*vb, "visualBudgetsByBranch");
            for (const auto& [k, val] : vobj) {
                v.visual_budgets_by_branch.emplace(
                    from_json<BranchId>(Json(k)),
                    from_json<VisualCompositionBudget>(val));
            }
            for (const auto& spec : kDefaultBranchBudgets) {
                if (!v.visual_budgets_by_branch.count(spec.branch)) {
                    throw ContractError::json("every branch needs a visual composition budget");
                }
            }
        } else {
            v.visual_budgets_by_branch = default_visual_budgets();
        }
        if (const Json* sb = io.raw().get("spatialBudgetsByTier")) {
            v.spatial_budgets_by_tier = from_json<SpatialBudgetsByTier>(*sb);
        } else {
            v.spatial_budgets_by_tier = default_spatial_budgets();
        }
    }
};

} // namespace

std::string_view to_string(PolicyId v) { return enum_to_string(v, kPolicyIdTable, "policyId", "PolicyId"); }
PolicyId parse_policy_id(std::string_view s) { return enum_from_string(s, kPolicyIdTable, "PolicyId"); }
Json to_json(PolicyId v) { return Json(to_string(v)); }
template <> PolicyId from_json<PolicyId>(const Json& j) { return enum_from_json(j, kPolicyIdTable, "PolicyId"); }

Json to_json(const BudgetThreshold& v) {
    return (v.kind == BudgetThreshold::Kind::Number) ? v.number_val : Json(v.bool_val);
}

template <>
BudgetThreshold from_json<BudgetThreshold>(const Json& j) {
    if (j.is_number()) return BudgetThreshold::from_number(j);
    if (j.is_bool()) return BudgetThreshold::from_bool(j.as_bool());
    throw ContractError::json("BudgetThreshold: expected number or boolean");
}

Json to_json(const VisualCompositionBudget& v) { return encode_ext(v, kVisualCompositionBudgetSchema); }
template <> VisualCompositionBudget from_json<VisualCompositionBudget>(const Json& j) { return decode_ext<VisualCompositionBudget>(j, "VisualCompositionBudget", kVisualCompositionBudgetSchema); }

Json to_json(const SpatialRenderBudget& v) { return encode_ext(v, kSpatialRenderBudgetSchema); }
template <> SpatialRenderBudget from_json<SpatialRenderBudget>(const Json& j) { return decode_ext<SpatialRenderBudget>(j, "SpatialRenderBudget", kSpatialRenderBudgetSchema); }

Json to_json(const SpatialBudgetsByTier& v) { return encode_plain(v, kSpatialBudgetsByTierSchema); }
template <> SpatialBudgetsByTier from_json<SpatialBudgetsByTier>(const Json& j) { return decode_strict_plain<SpatialBudgetsByTier>(j, "SpatialBudgetsByTier", kSpatialBudgetsByTierSchema); }

Json to_json(const KaiwuPolicy& v) { return encode_ext(v, kKaiwuPolicySchema); }
template <> KaiwuPolicy from_json<KaiwuPolicy>(const Json& j) { return decode_ext<KaiwuPolicy>(j, "KaiwuPolicy", kKaiwuPolicySchema); }

KaiwuPolicy load_kaiwu_policy(PolicyId policy_id) {
    return load_kaiwu_policy(to_string(policy_id));
}

KaiwuPolicy load_kaiwu_policy(std::string_view policy_id) {
    for (const auto& p : cached_policies()) {
        if (to_string(p.id) == policy_id) return p;
    }
    throw ContractError::invalid("policyId", "unknown Kaiwu policy " + std::string(policy_id));
}

std::vector<KaiwuPolicy> list_kaiwu_policies() {
    return cached_policies();
}

std::string compute_rule_set_rev(
    const std::vector<std::string_view>& rule_ids,
    const KaiwuPolicy& policy) {
    std::vector<std::string_view> sorted = rule_ids;
    std::sort(sorted.begin(), sorted.end(), [](std::string_view a, std::string_view b) {
        return utf16_cmp(a, b) < 0;
    });
    sorted.erase(std::unique(sorted.begin(), sorted.end()), sorted.end());

    Json::Array ids_arr;
    ids_arr.reserve(sorted.size());
    for (auto id : sorted) ids_arr.emplace_back(id);

    return hash_canonical_value(Json::object({
        {"version", Json(KAIWU_VERSION)},
        {"ruleIds", Json(std::move(ids_arr))},
        {"policyHash", Json(hash_canonical(policy))},
    }));
}

std::string compute_rule_set_rev(
    const std::vector<std::string>& rule_ids,
    const KaiwuPolicy& policy) {
    return compute_rule_set_rev(
        std::vector<std::string_view>(rule_ids.begin(), rule_ids.end()),
        policy);
}

} // namespace kaiwu::contracts
