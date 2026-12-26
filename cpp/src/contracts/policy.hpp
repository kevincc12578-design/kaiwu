#pragma once

#include "base/json.hpp"
#include "contracts/contract.hpp"
#include "contracts/error.hpp"

#include <cstdint>
#include <map>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::contracts {

extern const std::string_view KAIWU_POLICIES_JSON;

enum class PolicyId {
    StandardV36,
    FlagshipStrictV36,
};

std::string_view to_string(PolicyId v);
PolicyId parse_policy_id(std::string_view s);
kaiwu::base::Json to_json(PolicyId v);
template <> PolicyId from_json<PolicyId>(const kaiwu::base::Json& j);

struct BudgetThreshold {
    enum class Kind {
        Number,
        Boolean,
    };

    Kind kind = Kind::Number;
    kaiwu::base::Json number_val;
    bool bool_val = false;

    static BudgetThreshold from_number(kaiwu::base::Json n) {
        BudgetThreshold b;
        b.kind = Kind::Number;
        b.number_val = std::move(n);
        return b;
    }
    static BudgetThreshold from_bool(bool v) {
        BudgetThreshold b;
        b.kind = Kind::Boolean;
        b.bool_val = v;
        return b;
    }

    bool operator==(const BudgetThreshold& other) const {
        if (kind != other.kind) return false;
        return kind == Kind::Number ? (number_val == other.number_val) : (bool_val == other.bool_val);
    }
    bool operator!=(const BudgetThreshold& other) const { return !(*this == other); }
};

struct VisualCompositionBudget {
    double max_header_ratio = 0.0;
    double max_first_fold_doc_ratio = 0.0;
    Extensions extensions;

    bool operator==(const VisualCompositionBudget& other) const = default;
};

struct SpatialRenderBudget {
    uint64_t max_draw_calls = 0;
    uint64_t max_triangles = 0;
    uint64_t max_undisposed_resources_delta = 0;
    bool require_pause_when_hidden = true;
    Extensions extensions;

    bool operator==(const SpatialRenderBudget& other) const = default;
};

// Strict deny_unknown_fields.
struct SpatialBudgetsByTier {
    SpatialRenderBudget shader_single_pass;
    SpatialRenderBudget instanced_mesh;

    bool operator==(const SpatialBudgetsByTier& other) const = default;
};

struct KaiwuPolicy {
    PolicyId id = PolicyId::StandardV36;
    std::string version;
    std::string description;
    bool require_visual_signoff_for_export = false;
    bool require_zero_open_assumptions_for_export = true;
    uint64_t min_causal_edges_for_flagship = 0;
    std::map<std::string, std::map<std::string, BudgetThreshold>> threshold_overrides;
    std::map<BranchId, VisualCompositionBudget> visual_budgets_by_branch;
    SpatialBudgetsByTier spatial_budgets_by_tier;
    Extensions extensions;

    bool operator==(const KaiwuPolicy& other) const = default;
};

kaiwu::base::Json to_json(const BudgetThreshold& v);
kaiwu::base::Json to_json(const VisualCompositionBudget& v);
kaiwu::base::Json to_json(const SpatialRenderBudget& v);
kaiwu::base::Json to_json(const SpatialBudgetsByTier& v);
kaiwu::base::Json to_json(const KaiwuPolicy& v);

template <> BudgetThreshold from_json<BudgetThreshold>(const kaiwu::base::Json& j);
template <> VisualCompositionBudget from_json<VisualCompositionBudget>(const kaiwu::base::Json& j);
template <> SpatialRenderBudget from_json<SpatialRenderBudget>(const kaiwu::base::Json& j);
template <> SpatialBudgetsByTier from_json<SpatialBudgetsByTier>(const kaiwu::base::Json& j);
template <> KaiwuPolicy from_json<KaiwuPolicy>(const kaiwu::base::Json& j);

KaiwuPolicy load_kaiwu_policy(PolicyId policy_id);
KaiwuPolicy load_kaiwu_policy(std::string_view policy_id);
std::vector<KaiwuPolicy> list_kaiwu_policies();

std::string compute_rule_set_rev(
    const std::vector<std::string>& rule_ids,
    const KaiwuPolicy& policy);

std::string compute_rule_set_rev(
    const std::vector<std::string_view>& rule_ids,
    const KaiwuPolicy& policy);

} // namespace kaiwu::contracts
