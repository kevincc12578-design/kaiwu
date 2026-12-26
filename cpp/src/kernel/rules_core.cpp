#include "kernel/rules.hpp"
#include "kernel/model.hpp"

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <limits>
#include <sstream>
#include <unordered_map>
#include <unordered_set>

namespace kaiwu::kernel {

using namespace kaiwu::contracts;
using kaiwu::base::Json;

namespace {

constexpr std::string_view BASELINE_DRIFT_DETAIL =
    "The protected baseline digest changed. Expected digest: ";

struct RuleContext {
    const EUContractGraph* contract = nullptr;
    const RuntimeObservation* observation = nullptr;
    std::optional<std::string_view> expected_base_locked_digest;
    std::string_view locked_digest;
    const std::vector<std::string_view>* applicable_probes = nullptr;
    const std::vector<std::string_view>* incomplete_probe_rule_ids = nullptr;
};

struct Evaluation {
    RuleVerdict verdict = RuleVerdict::Unknown;
    std::string metric;
    std::string detail;
    std::vector<std::string> ids;
    std::optional<FalsificationTarget> target;

    static Evaluation make(RuleVerdict v, std::string m, std::string d) {
        Evaluation e;
        e.verdict = v;
        e.metric = std::move(m);
        e.detail = std::move(d);
        return e;
    }

    static Evaluation measured(bool passed, std::string m, std::string d) {
        Evaluation e = make(passed ? RuleVerdict::Pass : RuleVerdict::Fail, std::move(m), std::move(d));
        if (!passed) {
            e.target = FalsificationTarget::ImplementationConformance;
        }
        return e;
    }

    Evaluation&& with_ids(std::vector<std::string> raw_ids) && {
        ids = detail::unique_preserve(raw_ids);
        return std::move(*this);
    }

    Evaluation&& target_if(bool condition, FalsificationTarget t) && {
        if (condition) {
            target = t;
        } else {
            target = std::nullopt;
        }
        return std::move(*this);
    }
};

struct ThresholdValue {
    bool is_flag = false;
    double numeric = 0.0;
    bool flag = false;
};

std::optional<RenderBudgetTier> spatial_budget_tier(const EUContractGraph& contract) {
    std::optional<RenderBudgetTier> best;
    for (const auto& node : contract.nodes) {
        if (!node.rendered || !node.spatial.has_value()) continue;
        const auto& spatial = *node.spatial;
        if (spatial.tier != SpatialTier::DomSynced3d &&
            spatial.tier != SpatialTier::ScrollStage3d) {
            continue;
        }
        if (!spatial.render_budget_tier.has_value()) continue;
        RenderBudgetTier tier = *spatial.render_budget_tier;
        if (!best.has_value() || static_cast<int>(tier) > static_cast<int>(*best)) {
            best = tier;
        }
    }
    return best;
}

class Thresholds {
public:
    Thresholds(const RegisteredRule& rule, const EUContractGraph& ctx, const KaiwuPolicy& policy)
        : rule_(rule), context_(ctx), policy_(policy) {}

    double number(std::string_view key) {
        auto v = read(key);
        return v.is_flag ? (v.flag ? 1.0 : 0.0) : v.numeric;
    }

    bool flag(std::string_view key) {
        auto v = read(key);
        return v.is_flag && v.flag;
    }

    std::vector<std::string> take_used() { return std::move(used_); }

private:
    ThresholdValue read(std::string_view key) {
        if (std::find(used_.begin(), used_.end(), key) == used_.end()) {
            used_.emplace_back(key);
        }
        if (rule_.id == "V-01") {
            auto it = policy_.visual_budgets_by_branch.find(context_.primary_branch);
            if (it != policy_.visual_budgets_by_branch.end()) {
                if (key == "max_header_ratio") {
                    return ThresholdValue{false, it->second.max_header_ratio, false};
                }
                if (key == "max_first_fold_doc_ratio") {
                    return ThresholdValue{false, it->second.max_first_fold_doc_ratio, false};
                }
            }
        }
        if (rule_.id == "S3D-02") {
            if (auto tier = spatial_budget_tier(context_); tier.has_value()) {
                const SpatialRenderBudget& budget =
                    (*tier == RenderBudgetTier::ShaderSinglePass)
                        ? policy_.spatial_budgets_by_tier.shader_single_pass
                        : policy_.spatial_budgets_by_tier.instanced_mesh;
                if (key == "max_draw_calls") {
                    return ThresholdValue{false, static_cast<double>(budget.max_draw_calls), false};
                }
                if (key == "max_triangles") {
                    return ThresholdValue{false, static_cast<double>(budget.max_triangles), false};
                }
                if (key == "max_undisposed_resources_delta") {
                    return ThresholdValue{
                        false, static_cast<double>(budget.max_undisposed_resources_delta), false};
                }
                if (key == "require_pause_when_hidden") {
                    return ThresholdValue{true, 0.0, budget.require_pause_when_hidden};
                }
            }
        }
        if (auto rit = policy_.threshold_overrides.find(std::string(rule_.id));
            rit != policy_.threshold_overrides.end()) {
            if (auto kit = rit->second.find(std::string(key)); kit != rit->second.end()) {
                const auto& val = kit->second;
                if (val.kind == BudgetThreshold::Kind::Number) {
                    auto d = val.number_val.try_double();
                    return ThresholdValue{
                        false,
                        d.value_or(std::numeric_limits<double>::quiet_NaN()),
                        false};
                }
                return ThresholdValue{true, 0.0, val.bool_val};
            }
        }
        if (rule_.id == "UI-03" && key == "min_causal_edges") {
            return ThresholdValue{
                false, static_cast<double>(policy_.min_causal_edges_for_flagship), false};
        }
        for (const auto& def : rule_.defaults) {
            if (def.key == key) {
                return ThresholdValue{def.is_flag, def.numeric_value, def.flag_value};
            }
        }
        throw KernelError("INTERNAL_RULE_ERROR",
                          "undeclared threshold " + std::string(key) + " for " + std::string(rule_.id));
    }

    const RegisteredRule& rule_;
    const EUContractGraph& context_;
    const KaiwuPolicy& policy_;
    std::vector<std::string> used_;
};

std::string metric_number(double value) {
    return kaiwu::contracts::canonical_json(Json(value));
}

double max_overflow(const std::vector<ViewportMeasurement>& views) {
    double best = -std::numeric_limits<double>::infinity();
    for (const auto& view : views) {
        double v = std::max(
            view.horizontal_overflow_px,
            static_cast<double>(view.scroll_width) - static_cast<double>(view.client_width));
        if (v > best) best = v;
    }
    return best;
}

std::string join_strings(const std::vector<std::string_view>& items, std::string_view sep) {
    std::string out;
    for (size_t i = 0; i < items.size(); ++i) {
        if (i > 0) out += sep;
        out += items[i];
    }
    return out;
}

std::string join_strings(const std::vector<std::string>& items, std::string_view sep) {
    std::string out;
    for (size_t i = 0; i < items.size(); ++i) {
        if (i > 0) out += sep;
        out += items[i];
    }
    return out;
}

// ===================== GENERAL RULES (GN-01 .. GN-05) =====================

Evaluation rule_gn01(const RuleContext& ctx, Thresholds& thresholds) {
    double max_degree = thresholds.number("max_degree");
    const auto& contract = *ctx.contract;
    std::unordered_map<std::string_view, const EUContractNode*> nodes;
    std::vector<std::string> violations;
    std::vector<std::string> level_violations;
    size_t observed_degree = 0;

    for (const auto& node : contract.nodes) {
        if (!nodes.emplace(node.id, &node).second) {
            violations.push_back(node.id);
        }
        size_t degree = node.children_ids.size();
        observed_degree = std::max(observed_degree, degree);
        bool forbidden_prefix = std::any_of(
            FORBIDDEN_TREE_KIND_PREFIXES.begin(),
            FORBIDDEN_TREE_KIND_PREFIXES.end(),
            [&](std::string_view prefix) {
                return node.node_kind.size() >= prefix.size() &&
                       std::string_view(node.node_kind).substr(0, prefix.size()) == prefix;
            });
        if (static_cast<double>(degree) > max_degree ||
            detail::unique_preserve(node.children_ids).size() != degree ||
            forbidden_prefix) {
            violations.push_back(node.id);
        }
    }

    std::vector<std::string> unique_ids;
    unique_ids.reserve(contract.nodes.size());
    for (const auto& node : contract.nodes) unique_ids.push_back(node.id);
    unique_ids = detail::unique_preserve(unique_ids);

    for (const auto& id : unique_ids) {
        const EUContractNode* node = nodes.at(id);
        const EUContractNode* parent = nullptr;
        if (node->parent_id.has_value()) {
            auto pit = nodes.find(*node->parent_id);
            if (pit != nodes.end()) parent = pit->second;
        }
        bool is_root = (node->id == contract.root_id);
        bool bad_link = false;
        if (is_root) {
            bad_link = node->parent_id.has_value();
        } else {
            bad_link = !(parent &&
                         std::find(parent->children_ids.begin(), parent->children_ids.end(), node->id) !=
                             parent->children_ids.end());
        }
        if (bad_link) {
            violations.push_back(node->id);
        }
        std::optional<size_t> expected_level;
        if (is_root) {
            expected_level = 0;
        } else if (parent) {
            expected_level = eu_level_index(parent->level) + 1;
        }
        if (expected_level.has_value() && *expected_level != eu_level_index(node->level)) {
            level_violations.push_back(node->id);
        }
        for (const auto& child_id : node->children_ids) {
            auto cit = nodes.find(child_id);
            if (cit == nodes.end() || !cit->second->parent_id.has_value() ||
                *cit->second->parent_id != id) {
                violations.push_back(node->id);
            }
        }
    }

    std::unordered_set<std::string_view> visited;
    std::vector<std::pair<std::string_view, size_t>> pending;
    pending.emplace_back(contract.root_id, 0);
    while (!pending.empty()) {
        auto [id, depth] = pending.back();
        pending.pop_back();
        auto nit = nodes.find(id);
        const EUContractNode* node = (nit != nodes.end()) ? nit->second : nullptr;
        if (node && (depth > 5 || eu_level_index(node->level) != depth)) {
            level_violations.emplace_back(id);
        }
        if (node && visited.insert(id).second) {
            for (const auto& cid : node->children_ids) {
                pending.emplace_back(cid, depth + 1);
            }
        } else {
            violations.emplace_back(id);
        }
    }
    for (const auto& node : contract.nodes) {
        if (visited.find(node.id) == visited.end()) {
            violations.push_back(node.id);
        }
    }
    bool invalid_hierarchy = !level_violations.empty();
    for (auto& lv : level_violations) violations.push_back(std::move(lv));
    bool passed = violations.empty();
    std::string detail_msg;
    if (invalid_hierarchy) {
        detail_msg =
            "EU tree has an invalid level hierarchy. The root must be L0 and children must advance one level through L5.";
    } else if (passed) {
        detail_msg =
            "Every EU belongs to one rooted tree with reciprocal links and valid branching degree.";
    } else {
        detail_msg = "EU tree has invalid links, reachability, node kinds, or branching degree.";
    }
    return Evaluation::make(
               passed ? RuleVerdict::Pass : RuleVerdict::Fail,
               "max_degree=" + std::to_string(observed_degree) + "/" + metric_number(max_degree),
               std::move(detail_msg))
        .with_ids(std::move(violations));
}

Evaluation rule_gn02(const RuleContext& ctx, Thresholds&) {
    const auto& contract = *ctx.contract;
    std::vector<DomainId> active;
    for (DomainId d : contract.active_domains) {
        if (std::find(active.begin(), active.end(), d) == active.end()) {
            active.push_back(d);
        }
    }
    std::unordered_map<std::string_view, const EUContractNode*> slots;
    std::vector<std::string> invalid;
    for (const auto& node : contract.nodes) {
        if (node.template_slot.has_value()) {
            auto [it, inserted] = slots.emplace(*node.template_slot, &node);
            if (!inserted) {
                invalid.push_back(it->second->id);
                invalid.push_back(node.id);
                it->second = &node;
            }
        }
    }
    std::vector<std::string_view> missing;
    std::vector<BranchId> branches;
    for (DomainId domain : active) {
        BranchId branch;
        std::string_view slot;
        switch (domain) {
            case DomainId::Uiux:
                branch = BranchId::AppWorkbench;
                slot = "primary_surface";
                break;
            case DomainId::Web:
                branch = BranchId::NarrativeSite;
                slot = "scroll_narrative";
                break;
            case DomainId::ThreeD:
                branch = BranchId::Spatial3d;
                slot = "spatial_stage";
                break;
            case DomainId::Kit:
                branch = BranchId::WidgetAsset;
                slot = "widget_root";
                break;
            case DomainId::Visual:
            case DomainId::Motion:
                continue;
        }
        branches.push_back(branch);
        std::vector<const EUContractNode*> candidates;
        if (auto sit = slots.find(slot); sit != slots.end()) {
            candidates.push_back(sit->second);
        } else {
            for (const auto& node : contract.nodes) {
                if (node.role == slot) {
                    candidates.push_back(&node);
                }
            }
        }
        for (const auto* node : candidates) {
            if (node->level != EULevel::L1) {
                invalid.push_back(node->id);
            }
        }
        if (domain == DomainId::Uiux && candidates.empty()) {
            bool any_rendered_l1 = std::any_of(
                contract.nodes.begin(),
                contract.nodes.end(),
                [](const EUContractNode& node) { return node.rendered && node.level == EULevel::L1; });
            if (!any_rendered_l1) {
                missing.push_back("uiux:primary_surface");
            }
        }
    }
    std::string metric = "slots=" + std::to_string(slots.size());
    if (!branches.empty() &&
        std::find(branches.begin(), branches.end(), contract.primary_branch) == branches.end()) {
        return Evaluation::make(
                   RuleVerdict::Fail,
                   std::move(metric),
                   "No active domain owns primary branch " +
                       std::string(to_string(contract.primary_branch)) + ".")
            .with_ids(std::move(invalid));
    }
    if (!invalid.empty() || !missing.empty()) {
        std::string detail_msg =
            missing.empty()
                ? "Invalid slot bindings."
                : ("Invalid slot bindings, missing " + join_strings(missing, ", ") + ".");
        return Evaluation::make(RuleVerdict::Fail, std::move(metric), std::move(detail_msg))
            .with_ids(std::move(invalid));
    }
    std::vector<std::string_view> absent;
    if (ctx.applicable_probes) {
        for (std::string_view p : *ctx.applicable_probes) {
            if (!detail::has_probe(ctx.observation, p)) {
                absent.push_back(p);
            }
        }
    }
    const auto& incomplete = *ctx.incomplete_probe_rule_ids;
    if (!absent.empty() || !incomplete.empty()) {
        std::vector<std::string_view> combined = absent;
        combined.insert(combined.end(), incomplete.begin(), incomplete.end());
        return Evaluation::make(
            RuleVerdict::Unknown,
            "missing_probes=" + std::to_string(absent.size()) +
                ", incomplete_rules=" + std::to_string(incomplete.size()),
            "Active probe evidence is incomplete: " + join_strings(combined, ", ") + ".");
    }
    return Evaluation::make(
        RuleVerdict::Pass,
        std::move(metric),
        "Slot bindings, primary branch, and active probe execution are consistent.");
}

bool needs_assumption(const EpistemicState& state) {
    return (state.origin == EpistemicOrigin::Inferred ||
            state.origin == EpistemicOrigin::Hypothesis) &&
           state.validation != EpistemicValidation::Verified;
}

Evaluation rule_gn03(const RuleContext& ctx, Thresholds&) {
    const auto& contract = *ctx.contract;
    std::unordered_map<std::string_view, const EUContractNode*> nodes;
    for (const auto& node : contract.nodes) nodes[node.id] = &node;

    std::unordered_set<std::string_view> assumptions;
    for (const auto& record : contract.assumptions) assumptions.insert(record.eu_id);

    struct AtomInfo {
        const std::vector<std::string>* used_by = nullptr;
        const EpistemicState* epistemic = nullptr;
    };
    std::unordered_map<std::string_view, AtomInfo> atoms;
    std::vector<std::string> violations;
    std::unordered_set<std::string_view> bad_atoms;
    std::unordered_set<std::string_view> css_variables;
    std::unordered_set<std::string_view> evidence_owners;
    std::vector<std::string> epistemic_violations;

    for (const auto& [_, section] : detail::atom_sections(contract.atoms)) {
        for (const auto& [id, atom] : *section) {
            auto [it, inserted] = atoms.emplace(id, AtomInfo{&atom.used_by, &atom.epistemic});
            if (!inserted) it->second = AtomInfo{&atom.used_by, &atom.epistemic};
            if (!inserted || id != atom.atom_id ||
                detail::unique_preserve(atom.used_by).size() != atom.used_by.size()) {
                bad_atoms.insert(id);
            }
            if (atom.css_var.has_value()) {
                if (!css_variables.insert(*atom.css_var).second) {
                    bad_atoms.insert(id);
                }
            }
            if (atom.epistemic.validation == EpistemicValidation::Falsified) {
                bad_atoms.insert(id);
                for (const auto& u : atom.used_by) epistemic_violations.push_back(u);
            }
            for (const auto& eu : atom.used_by) {
                auto nit = nodes.find(eu);
                if (nit == nodes.end() ||
                    std::find(nit->second->atom_refs.begin(), nit->second->atom_refs.end(), id) ==
                        nit->second->atom_refs.end()) {
                    bad_atoms.insert(id);
                    violations.push_back(eu);
                }
            }
        }
    }

    for (const auto& [id, evidence] : contract.atoms.evidence) {
        auto [it, inserted] = atoms.emplace(id, AtomInfo{&evidence.used_by, nullptr});
        if (!inserted) it->second = AtomInfo{&evidence.used_by, nullptr};
        if (!inserted || id != evidence.atom_id ||
            detail::unique_preserve(evidence.used_by).size() != evidence.used_by.size()) {
            bad_atoms.insert(id);
        }
        bool non_empty_ref =
            std::any_of(evidence.source_ref.begin(), evidence.source_ref.end(),
                        [](unsigned char c) { return !std::isspace(c); }) &&
            std::any_of(evidence.digest.begin(), evidence.digest.end(),
                        [](unsigned char c) { return !std::isspace(c); });
        for (const auto& eu : evidence.used_by) {
            if (nodes.find(eu) == nodes.end()) {
                bad_atoms.insert(id);
                violations.push_back(eu);
            }
            if (non_empty_ref) {
                evidence_owners.insert(eu);
            }
        }
    }

    for (const auto& node : contract.nodes) {
        bool bad_ref = detail::unique_preserve(node.atom_refs).size() != node.atom_refs.size();
        if (!bad_ref) {
            for (const auto& aid : node.atom_refs) {
                auto ait = atoms.find(aid);
                if (ait == atoms.end() ||
                    std::find(ait->second.used_by->begin(), ait->second.used_by->end(), node.id) ==
                        ait->second.used_by->end()) {
                    bad_ref = true;
                    break;
                }
            }
        }
        bool bad_verified = node.epistemic.validation == EpistemicValidation::Verified &&
                            (node.epistemic.origin == EpistemicOrigin::Unknown ||
                             evidence_owners.find(node.id) == evidence_owners.end());
        if (bad_ref || bad_verified) {
            violations.push_back(node.id);
        }

        bool missing_assumption = node.rendered && assumptions.find(node.id) == assumptions.end();
        bool atom_needs_assumption = false;
        if (missing_assumption) {
            for (const auto& aid : node.atom_refs) {
                auto ait = atoms.find(aid);
                if (ait != atoms.end() && ait->second.epistemic &&
                    needs_assumption(*ait->second.epistemic) &&
                    assumptions.find(aid) == assumptions.end()) {
                    atom_needs_assumption = true;
                    break;
                }
            }
        }
        if (node.epistemic.validation == EpistemicValidation::Falsified ||
            (missing_assumption && (needs_assumption(node.epistemic) || atom_needs_assumption))) {
            epistemic_violations.push_back(node.id);
        }
    }

    bool epistemic_failure = !epistemic_violations.empty();
    bool failed = epistemic_failure || !bad_atoms.empty() || !violations.empty();
    std::string detail_msg;
    if (epistemic_failure) {
        detail_msg = "An EU or atom is falsified, or a rendered inference has no assumption record.";
    } else if (failed) {
        detail_msg = "Atom indexes or verified EU provenance is inconsistent.";
    } else {
        detail_msg = "Atom indexes and epistemic evidence are consistent.";
    }
    for (auto& ev : epistemic_violations) violations.push_back(std::move(ev));
    return Evaluation::make(
               failed ? RuleVerdict::Fail : RuleVerdict::Pass,
               "invalid_atoms=" + std::to_string(bad_atoms.size()),
               std::move(detail_msg))
        .with_ids(std::move(violations))
        .target_if(epistemic_failure, FalsificationTarget::InputAssumption);
}

Evaluation rule_gn04(const RuleContext& ctx, Thresholds&) {
    const auto& contract = *ctx.contract;
    std::string_view digest = ctx.locked_digest;
    auto locked_ids = [&]() {
        std::vector<std::string> ids;
        for (const auto& node : contract.nodes) {
            if (node.mutable_policy == Mutability::Locked) ids.push_back(node.id);
        }
        return ids;
    };

    if (ctx.expected_base_locked_digest.has_value() &&
        *ctx.expected_base_locked_digest != digest) {
        return Evaluation::make(
                   RuleVerdict::Fail,
                   std::string(digest),
                   std::string(BASELINE_DRIFT_DETAIL) +
                       std::string(*ctx.expected_base_locked_digest) + ".")
            .with_ids(locked_ids());
    }

    std::vector<std::string_view> blocking;
    for (const auto& region : contract.unresolved_regions) {
        if (region.blocks_release) {
            blocking.push_back(region.region_id);
        }
    }
    if (!blocking.empty()) {
        return Evaluation::make(
                   RuleVerdict::Fail,
                   std::string(digest),
                   "Unresolved release boundaries: " + join_strings(blocking, ", ") + ".")
            .target_if(true, FalsificationTarget::InputAssumption);
    }

    std::vector<const EUContractNode*> rendered_locked;
    for (const auto& node : contract.nodes) {
        if (node.rendered && node.mutable_policy == Mutability::Locked) {
            rendered_locked.push_back(&node);
        }
    }
    if (!rendered_locked.empty()) {
        const auto* views = detail::has_probe(ctx.observation, "viewport-layout")
                                ? detail::sample_viewports(ctx.observation)
                                : nullptr;
        if (!views) {
            return Evaluation::make(
                       RuleVerdict::Unknown,
                       std::string(digest),
                       "Rendered LOCKED EUs require complete viewport evidence.")
                .with_ids(locked_ids());
        }
        for (const auto* node : rendered_locked) {
            for (const auto& view : *views) {
                auto cnt = std::count(view.bound_eu_ids.begin(), view.bound_eu_ids.end(), node->id);
                bool dup = std::find(view.duplicate_eu_ids.begin(), view.duplicate_eu_ids.end(),
                                     node->id) != view.duplicate_eu_ids.end();
                bool occ = std::find(view.occluded_text_eu_ids.begin(),
                                     view.occluded_text_eu_ids.end(),
                                     node->id) != view.occluded_text_eu_ids.end();
                if (cnt != 1 || dup || occ) {
                    return Evaluation::make(
                               RuleVerdict::Fail,
                               std::string(digest),
                               "At least one rendered LOCKED EU lost its unique visible binding.")
                        .with_ids(locked_ids());
                }
            }
        }
    }

    return Evaluation::make(
        RuleVerdict::Pass,
        std::string(digest),
        "Protected regions satisfy the preservation gate.");
}

Evaluation rule_gn05(const RuleContext& ctx, Thresholds& thresholds) {
    double max_patterns = thresholds.number("max_forbidden_ast_patterns");
    double max_requests = thresholds.number("max_external_requests_blocked");
    double max_errors = thresholds.number("max_console_errors");
    if (!ctx.observation || !detail::has_probe(ctx.observation, "static-ast")) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "static-ast",
            "Static audit execution evidence is missing.");
    }
    const auto& obs = *ctx.observation;
    size_t patterns = obs.ast_audit.forbidden_patterns_found.size();
    size_t requests = obs.external_requests_blocked.size();
    size_t errors = obs.console_errors.size();
    bool passed = obs.ast_audit.passed &&
                  static_cast<double>(patterns) <= max_patterns &&
                  static_cast<double>(requests) <= max_requests &&
                  static_cast<double>(errors) <= max_errors;
    return Evaluation::measured(
        passed,
        "forbidden_ast_patterns=" + std::to_string(patterns) + "/" + metric_number(max_patterns) +
            ", external_requests_blocked=" + std::to_string(requests) + "/" + metric_number(max_requests) +
            ", console_errors=" + std::to_string(errors) + "/" + metric_number(max_errors),
        passed ? "The static audit and runtime security checks passed."
               : "Static audit or runtime security limits were violated.");
}

// ===================== UIUX RULES (UI-01 .. UI-04) =====================

Evaluation rule_ui01(const RuleContext& ctx, Thresholds& thresholds) {
    double limit = thresholds.number("max_overflow_px");
    const auto* views = detail::sample_viewports(ctx.observation);
    if (!views) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "viewport-layout",
            "Exactly one layout sample is required at each prescribed breakpoint.");
    }
    double overflow = max_overflow(*views);
    return Evaluation::measured(
        overflow <= limit,
        "overflow_px=" + metric_number(overflow) + "/" + metric_number(limit),
        "Horizontal overflow across all three breakpoints.");
}

Evaluation rule_ui02(const RuleContext& ctx, Thresholds& thresholds) {
    double minimum = thresholds.number("min_token_coverage");
    bool require_motion = thresholds.flag("require_reduced_motion");
    const auto* views = detail::sample_viewports(ctx.observation);
    if (!views || !ctx.observation) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "token-computed",
            "Token measurements require all three breakpoints.");
    }
    std::vector<std::string> names;
    for (const auto& [_, section] : detail::atom_sections(ctx.contract->atoms)) {
        for (const auto& [__, atom] : *section) {
            if (atom.css_var.has_value() && !atom.css_var->empty()) {
                names.push_back(*atom.css_var);
            }
        }
    }
    names = detail::unique_preserve(names);
    size_t total = 0;
    size_t good = 0;
    for (const auto& view : *views) {
        for (const auto& name : names) {
            auto it = view.computed_tokens.find(name);
            if (it == view.computed_tokens.end()) {
                return Evaluation::make(
                    RuleVerdict::Unknown,
                    "token-computed",
                    "At least one required CSS variable has no measurement.");
            }
            ++total;
            const auto& token = it->second;
            bool non_empty_val = std::any_of(
                token.resolved_value.begin(), token.resolved_value.end(),
                [](unsigned char c) { return !std::isspace(c); });
            if (token.declared && token.referenced && non_empty_val) {
                ++good;
            }
        }
    }
    if (require_motion) {
        if (!detail::has_probe(ctx.observation, "reduced-motion")) {
            return Evaluation::make(
                RuleVerdict::Unknown,
                "reduced-motion",
                "Reduced-motion execution evidence is missing.");
        }
        if (!ctx.observation->ast_audit.has_reduced_motion_query) {
            return Evaluation::measured(
                false,
                "reduced_motion=false",
                "The reduced-motion media query is missing.");
        }
    }
    if (total == 0) {
        return Evaluation::make(
            RuleVerdict::NotApplicable,
            "tokens=0",
            "The contract declares no CSS tokens to measure.");
    }
    return Evaluation::measured(
        static_cast<double>(good) / static_cast<double>(total) >= minimum,
        "token_coverage=" + std::to_string(good) + "/" + std::to_string(total),
        "Each required token must be declared, referenced, and resolved at every breakpoint.");
}

bool is_interactive_edge(CausalEdgeType edge) {
    switch (edge) {
        case CausalEdgeType::TriggersState:
        case CausalEdgeType::RestoresFocus:
        case CausalEdgeType::FiltersView:
        case CausalEdgeType::ModulatesNeighbor:
        case CausalEdgeType::ScrollsIndependently:
            return true;
        default:
            return false;
    }
}

std::pair<std::vector<size_t>, std::vector<std::string>> replay_inputs(const EUContractGraph& contract) {
    std::vector<size_t> edges;
    for (size_t i = 0; i < contract.edges.size(); ++i) {
        const auto& edge = contract.edges[i];
        if (is_interactive_edge(edge.edge_type) ||
            (edge.replay_plan.has_value() && !edge.replay_plan->steps.empty())) {
            edges.push_back(i);
        }
    }
    std::unordered_set<std::string_view> node_ids;
    for (const auto& node : contract.nodes) node_ids.insert(node.id);
    std::vector<std::string> invalid;
    for (const auto& node : contract.nodes) {
        if (!node.fsm.has_value()) continue;
        const auto& fsm = *node.fsm;
        if (std::find(fsm.states.begin(), fsm.states.end(), fsm.initial) == fsm.states.end()) {
            invalid.push_back(node.id);
        }
        for (const auto& tr : fsm.transitions) {
            bool found = false;
            for (size_t i = 0; i < contract.edges.size(); ++i) {
                const auto& edge = contract.edges[i];
                if (edge.source_eu_id == node.id &&
                    edge.target_eu_id == tr.target_eu_id &&
                    edge.edge_type == tr.causal_edge) {
                    found = true;
                    if (std::find(edges.begin(), edges.end(), i) == edges.end()) {
                        edges.push_back(i);
                    }
                }
            }
            if (!found ||
                std::find(fsm.states.begin(), fsm.states.end(), tr.target) == fsm.states.end()) {
                invalid.push_back(node.id);
            }
        }
    }
    std::unordered_set<std::string_view> edge_ids;
    for (size_t idx : edges) {
        const auto& edge = contract.edges[idx];
        if (!edge_ids.insert(edge.edge_id).second ||
            node_ids.find(edge.source_eu_id) == node_ids.end() ||
            node_ids.find(edge.target_eu_id) == node_ids.end()) {
            invalid.push_back(edge.source_eu_id);
        }
    }
    return {std::move(edges), detail::unique_preserve(invalid)};
}

Evaluation replay_result(
    const std::vector<std::pair<std::string_view, std::vector<const InteractionReplayResult*>>>& checks,
    std::string_view probe) {
    std::vector<std::string> missing;
    for (const auto& [eu, samples] : checks) {
        if (samples.size() != 1 || !samples[0]->executed) {
            missing.emplace_back(eu);
        }
    }
    if (!missing.empty()) {
        return Evaluation::make(
                   RuleVerdict::Unknown,
                   std::string(probe),
                   "Replay evidence is missing, ambiguous, or unexecuted.")
            .with_ids(std::move(missing));
    }
    std::vector<std::string> failed;
    for (const auto& [eu, samples] : checks) {
        if (!samples[0]->passed) {
            failed.emplace_back(eu);
        }
    }
    return Evaluation::measured(
               failed.empty(),
               "replays=" + std::to_string(checks.size() - failed.size()) + "/" +
                   std::to_string(checks.size()),
               "Executed replays must satisfy the declared interaction or focus contract.")
        .with_ids(std::move(failed));
}

Evaluation rule_ui03(const RuleContext& ctx, Thresholds& thresholds) {
    double minimum_edges = thresholds.number("min_causal_edges");
    const auto& contract = *ctx.contract;
    if (static_cast<double>(contract.edges.size()) < minimum_edges) {
        return Evaluation::make(
                   RuleVerdict::Fail,
                   "causal_edges=" + std::to_string(contract.edges.size()) + "/" +
                       metric_number(minimum_edges),
                   "The policy requires more declared causal edges.")
            .target_if(true, FalsificationTarget::RuleApplicability);
    }
    if (!ctx.observation) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "interaction",
            "Interaction observation is missing.");
    }
    const auto& obs = *ctx.observation;
    auto [edges, invalid] = replay_inputs(contract);
    if (!invalid.empty()) {
        return Evaluation::make(
                   RuleVerdict::Fail,
                   "fsm-contract",
                   "The FSM has invalid states, targets, or causal edge declarations.")
            .with_ids(std::move(invalid))
            .target_if(true, FalsificationTarget::InputAssumption);
    }
    std::string_view probe = edges.empty() ? "keyboard-focus" : "fsm-replay";
    if (!detail::has_probe(&obs, probe)) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            std::string(probe),
            "Execution evidence for " + std::string(probe) + " is missing.");
    }
    if (!edges.empty()) {
        std::vector<std::pair<std::string_view, std::vector<const InteractionReplayResult*>>> checks;
        for (size_t idx : edges) {
            const auto& edge = contract.edges[idx];
            std::vector<const InteractionReplayResult*> matched;
            for (const auto& sample : obs.interactions) {
                if (sample.edge_id == edge.edge_id && sample.edge_type == edge.edge_type) {
                    matched.push_back(&sample);
                }
            }
            checks.emplace_back(edge.source_eu_id, std::move(matched));
        }
        return replay_result(checks, probe);
    }

    std::vector<const EUContractNode*> slots;
    for (const auto& node : contract.nodes) {
        if (!node.rendered) continue;
        bool wants_focus = std::any_of(
            node.assertions.begin(), node.assertions.end(),
            [](const NodeAssertion& a) {
                if (a.rule_id != "UI-03") return false;
                for (std::string_view key : {"requireKeyboardFocus", "requireFocusRing"}) {
                    auto it = a.params.find(std::string(key));
                    if (it != a.params.end() &&
                        it->second.kind == AssertionValue::Kind::Scalar &&
                        it->second.scalar.kind == ParamValue::Kind::Boolean &&
                        it->second.scalar.bool_val) {
                        return true;
                    }
                }
                return false;
            });
        if (wants_focus) slots.push_back(&node);
    }
    if (slots.empty()) {
        for (const auto& node : contract.nodes) {
            if (node.rendered && node.template_slot.has_value()) {
                slots.push_back(&node);
            }
        }
    }
    if (slots.empty()) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            std::string(probe),
            "An empty FSM requires a focus measurement for declared rendered slots.");
    }

    std::vector<std::pair<std::string_view, std::vector<const InteractionReplayResult*>>> checks;
    for (const auto* node : slots) {
        std::string edge_id = "keyboard-focus:" + node->id;
        std::vector<const InteractionReplayResult*> matched;
        for (const auto& sample : obs.interactions) {
            bool match_eu_metric = false;
            if (auto mit = sample.metrics.find("euId"); mit != sample.metrics.end()) {
                match_eu_metric = (mit->second.kind == ParamValue::Kind::Text &&
                                   mit->second.text_val == node->id);
            }
            if (sample.edge_type == CausalEdgeType::RestoresFocus &&
                (sample.edge_id == edge_id || match_eu_metric)) {
                matched.push_back(&sample);
            }
        }
        checks.emplace_back(node->id, std::move(matched));
    }
    return replay_result(checks, probe);
}

Evaluation rule_ui04(const RuleContext& ctx, Thresholds& thresholds) {
    double max_bitmap = thresholds.number("max_non_allowed_bitmap_ratio");
    double min_binding = thresholds.number("min_eu_binding_coverage");
    double max_copy = thresholds.number("max_defensive_microcopy_hits");
    const auto* views = detail::sample_viewports(ctx.observation);
    if (!views) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "viewport-layout",
            "Bitmap, binding, and copy evidence require all three breakpoints.");
    }
    std::vector<std::string_view> expected;
    for (const auto& node : ctx.contract->nodes) {
        if (node.rendered) expected.push_back(node.id);
    }
    std::vector<std::string> violations;
    double minimum = 1.0;
    for (const auto& view : *views) {
        std::unordered_map<std::string_view, size_t> counts;
        for (const auto& id : view.bound_eu_ids) ++counts[id];
        for (const auto& id : detail::unique_preserve(view.bound_eu_ids)) {
            if (counts[id] > 1) violations.push_back(id);
        }
        for (const auto& id : view.duplicate_eu_ids) violations.push_back(id);
        if (!expected.empty()) {
            std::vector<std::string_view> missing;
            for (std::string_view id : expected) {
                auto it = counts.find(id);
                bool dup = std::find(view.duplicate_eu_ids.begin(), view.duplicate_eu_ids.end(),
                                     id) != view.duplicate_eu_ids.end();
                if (it == counts.end() || it->second != 1 || dup) {
                    missing.push_back(id);
                }
            }
            double coverage = static_cast<double>(expected.size() - missing.size()) /
                              static_cast<double>(expected.size());
            minimum = std::min(minimum, coverage);
            if (coverage < min_binding) {
                for (std::string_view id : missing) violations.emplace_back(id);
            }
        }
    }
    double bitmap = -std::numeric_limits<double>::infinity();
    size_t hits = 0;
    for (const auto& view : *views) {
        if (view.non_allowed_bitmap_area_ratio > bitmap) {
            bitmap = view.non_allowed_bitmap_area_ratio;
        }
        hits += view.defensive_microcopy_hits.size();
    }
    bool failed = !violations.empty() || bitmap > max_bitmap ||
                  static_cast<double>(hits) > max_copy;
    return Evaluation::measured(
               !failed,
               "bitmap_ratio=" + metric_number(bitmap) +
                   ", eu_coverage=" + metric_number(minimum) +
                   ", copy_hits=" + std::to_string(hits),
               "Verify approved bitmap use, unique bindings for rendered EUs, and visible copy.")
        .with_ids(std::move(violations));
}

// ===================== WEB RULES (WB-01 .. WB-02) =====================

Evaluation rule_wb01(const RuleContext& ctx, Thresholds& thresholds) {
    double minimum = thresholds.number("min_scroll_samples");
    if (!ctx.observation || !ctx.observation->scroll.has_value() ||
        static_cast<double>(ctx.observation->scroll->samples.size()) < minimum) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "scroll-monotonic",
            "Scroll evidence needs an ordered sequence of samples.");
    }
    const auto& scroll = *ctx.observation->scroll;
    std::unordered_map<std::string_view, double> progress;
    double previous_y = -std::numeric_limits<double>::infinity();
    bool monotonic = true;
    for (const auto& sample : scroll.samples) {
        monotonic = monotonic && (sample.scroll_y >= previous_y);
        previous_y = sample.scroll_y;
        for (const auto& [chapter, value] : sample.chapters) {
            auto [it, inserted] = progress.emplace(chapter, value);
            if (!inserted) {
                monotonic = monotonic && (value >= it->second);
                it->second = value;
            }
        }
    }
    bool passed = scroll.monotonic && monotonic && scroll.reached_end;
    return Evaluation::measured(
        passed,
        "scroll_samples=" + std::to_string(scroll.samples.size()) +
            ", end_reached=" + std::string(scroll.reached_end ? "true" : "false"),
        passed ? "Scroll progresses monotonically and reaches the end."
               : "Scroll regressed or failed to reach the end.");
}

Evaluation rule_wb02(const RuleContext& ctx, Thresholds& thresholds) {
    double max_overflow_px = thresholds.number("max_overflow_px");
    double min_text = thresholds.number("min_visible_text_nodes");
    bool has_surface = std::any_of(
        ctx.contract->nodes.begin(), ctx.contract->nodes.end(),
        [&](const EUContractNode& node) {
            return node.level == EULevel::L1 && node.rendered &&
                   node.parent_id.has_value() && *node.parent_id == ctx.contract->root_id;
        });
    if (!has_surface) {
        return Evaluation::make(
                   RuleVerdict::Fail,
                   "narrative_surfaces=0",
                   "The narrative requires a rendered L1 surface.")
            .target_if(true, FalsificationTarget::RuleApplicability);
    }
    const auto* views = detail::sample_viewports(ctx.observation);
    if (!views) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "viewport-layout",
            "Narrative layout evidence requires all prescribed breakpoints.");
    }
    std::vector<std::string> ids;
    uint64_t min_nodes = std::numeric_limits<uint64_t>::max();
    for (const auto& view : *views) {
        for (const auto& id : view.occluded_text_eu_ids) ids.push_back(id);
        min_nodes = std::min(min_nodes, view.text_node_count);
    }
    if (views->empty()) min_nodes = 0;
    ids = detail::unique_preserve(ids);
    double overflow = max_overflow(*views);
    bool passed = overflow <= max_overflow_px &&
                  static_cast<double>(min_nodes) >= min_text &&
                  ids.empty();
    return Evaluation::measured(
               passed,
               "overflow_px=" + metric_number(overflow) +
                   ", min_visible_text_nodes=" + std::to_string(min_nodes) +
                   ", occluded_eus=" + std::to_string(ids.size()),
               "Narrative text must be visible and unobstructed, with no horizontal overflow at any breakpoint.")
        .with_ids(std::move(ids));
}

// ===================== SPATIAL 3D RULES (S3D-01 .. S3D-04) =====================

const WebGLProbeResult* budget_sample(const RuleContext& ctx) {
    if (!ctx.observation || !ctx.observation->webgl.has_value()) return nullptr;
    if (!detail::has_probe(ctx.observation, "webgl-budget")) return nullptr;
    return &(*ctx.observation->webgl);
}

bool software_only(const RuleContext& ctx) {
    if (ctx.contract->primary_branch == BranchId::Spatial3d) return false;
    bool any_spatial = false;
    for (const auto& node : ctx.contract->nodes) {
        if (!node.spatial.has_value()) continue;
        any_spatial = true;
        if (node.spatial->tier != SpatialTier::TwoD &&
            node.spatial->tier != SpatialTier::Css3d) {
            return false;
        }
    }
    const auto* gl = budget_sample(ctx);
    return any_spatial && gl != nullptr && gl->active_contexts == 0;
}

Evaluation rule_s3d01(const RuleContext& ctx, Thresholds& thresholds) {
    double limit = thresholds.number("max_active_contexts");
    bool primary = ctx.contract->primary_branch == BranchId::Spatial3d;
    bool stages = std::any_of(
        ctx.contract->nodes.begin(), ctx.contract->nodes.end(),
        [](const EUContractNode& node) {
            return node.rendered && node.spatial.has_value() &&
                   (node.spatial->tier == SpatialTier::DomSynced3d ||
                    node.spatial->tier == SpatialTier::ScrollStage3d);
        });
    if (primary && !stages) {
        return Evaluation::make(
                   RuleVerdict::Fail,
                   "rendered_gpu_stages=0",
                   "SPATIAL_3D primaryBranch requires at least one rendered DOM_SYNCED_3D or SCROLL_STAGE_3D node")
            .target_if(true, FalsificationTarget::RuleApplicability);
    }
    const auto* webgl = budget_sample(ctx);
    if (!webgl) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "webgl-budget",
            "WebGL context measurements are missing.");
    }
    uint64_t active = webgl->active_contexts;
    if (primary && active != 1) {
        return Evaluation::measured(
            false,
            "active_contexts=" + std::to_string(active) + "/1",
            "SPATIAL_3D requires exactly one measured WebGL context.");
    }
    return Evaluation::measured(
        static_cast<double>(active) <= limit,
        "active_contexts=" + std::to_string(active) + "/" + metric_number(limit),
        "Count live GPU contexts across the artifact.");
}

Evaluation rule_s3d02(const RuleContext& ctx, Thresholds& thresholds) {
    double policy_draw = thresholds.number("max_draw_calls");
    double policy_triangles = thresholds.number("max_triangles");
    double resources = thresholds.number("max_undisposed_resources_delta");
    bool must_pause = thresholds.flag("require_pause_when_hidden");
    auto tier_opt = spatial_budget_tier(*ctx.contract);
    std::string tier = tier_opt.has_value() ? std::string(to_string(*tier_opt)) : "default";
    if (software_only(ctx)) {
        return Evaluation::make(
            RuleVerdict::NotApplicable,
            "tier=" + tier + ", active_contexts=0",
            "The declared 2D/CSS scene has no observed GPU context.");
    }
    const auto* webgl = budget_sample(ctx);
    if (!webgl || webgl->active_contexts == 0) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "tier=" + tier + ", webgl-budget",
            "A live GPU frame sample is required.");
    }
    double draw = policy_draw;
    double triangles = policy_triangles;
    for (const auto& node : ctx.contract->nodes) {
        if (!node.spatial.has_value()) continue;
        if (node.spatial->max_draw_calls.has_value()) {
            draw = std::min(draw, static_cast<double>(*node.spatial->max_draw_calls));
        }
        if (node.spatial->max_triangles.has_value()) {
            triangles = std::min(triangles, static_cast<double>(*node.spatial->max_triangles));
        }
    }
    bool passed = static_cast<double>(webgl->max_draw_calls_per_frame) <= draw &&
                  static_cast<double>(webgl->max_triangles_per_frame) <= triangles &&
                  static_cast<double>(webgl->undisposed_resources_delta) <= resources &&
                  (!must_pause || webgl->paused_when_hidden);
    return Evaluation::measured(
        passed,
        "tier=" + tier +
            ", draw_calls=" + std::to_string(webgl->max_draw_calls_per_frame) + "/" + metric_number(draw) +
            ", triangles=" + std::to_string(webgl->max_triangles_per_frame) + "/" + metric_number(triangles) +
            ", resources_delta=" + std::to_string(webgl->undisposed_resources_delta) +
            ", paused=" + std::string(webgl->paused_when_hidden ? "true" : "false"),
        "Frame budget, resource disposal, and hidden-scene pause are measured requirements.");
}

Evaluation rule_s3d03(const RuleContext& ctx, Thresholds& thresholds) {
    double max_drift = thresholds.number("max_dom_sync_drift_px");
    double max_occluded = thresholds.number("max_occluded_text_eus");
    std::vector<std::pair<std::string_view, const SpatialContract*>> tier2;
    for (const auto& node : ctx.contract->nodes) {
        if (node.spatial.has_value() && node.spatial->tier == SpatialTier::DomSynced3d) {
            tier2.emplace_back(node.id, &(*node.spatial));
        }
    }
    if (tier2.empty()) {
        return Evaluation::make(
            RuleVerdict::NotApplicable,
            "tier_2_eus=0",
            "No DOM-synced Tier 2 EU is declared.");
    }
    const auto* views = detail::sample_viewports(ctx.observation);
    const WebGLProbeResult* webgl = nullptr;
    if (ctx.observation && ctx.observation->webgl.has_value() &&
        ctx.observation->webgl->active_contexts > 0 &&
        std::find(ctx.observation->missing_probes.begin(),
                  ctx.observation->missing_probes.end(),
                  "webgl-projection") == ctx.observation->missing_probes.end()) {
        webgl = &(*ctx.observation->webgl);
    }
    if (!webgl || !views) {
        std::vector<std::string> ids;
        for (const auto& [id, _] : tier2) ids.emplace_back(id);
        return Evaluation::make(
                   RuleVerdict::Unknown,
                   "dom-sync",
                   "Tier 2 requires live GPU measurements and text visibility at all breakpoints.")
            .with_ids(std::move(ids));
    }
    double drift = webgl->max_dom_sync_drift_px;
    double limit = max_drift;
    for (const auto& [_, spatial] : tier2) {
        if (spatial->max_sync_drift_px.has_value()) {
            limit = std::min(limit, *spatial->max_sync_drift_px);
        }
    }
    std::vector<std::string> occluded;
    for (const auto& view : *views) {
        for (const auto& id : view.occluded_text_eu_ids) occluded.push_back(id);
    }
    occluded = detail::unique_preserve(occluded);
    size_t count = occluded.size();
    bool drifted = drift > limit;
    std::vector<std::string> ids;
    if (drifted) {
        for (const auto& [id, _] : tier2) ids.emplace_back(id);
    }
    for (auto& id : occluded) ids.push_back(std::move(id));
    return Evaluation::measured(
               !drifted && static_cast<double>(count) <= max_occluded,
               "dom_sync_drift_px=" + metric_number(drift) + "/" + metric_number(limit) +
                   ", occluded_eus=" + std::to_string(count),
               "Tier 2 projections must stay aligned with their DOM proxies while text remains visible.")
        .with_ids(std::move(ids));
}

Evaluation rule_s3d04(const RuleContext& ctx, Thresholds& thresholds) {
    double limit = thresholds.number("max_fallback_ms");
    bool require_motion = thresholds.flag("require_reduced_motion");
    if (!ctx.observation || !ctx.observation->webgl.has_value()) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "webgl-context-loss",
            "Context loss and reduced-motion evidence are missing.");
    }
    const auto& obs = *ctx.observation;
    const auto& webgl = *obs.webgl;
    bool reduced = webgl.reduced_motion_zeroed;
    if (require_motion) {
        if (!detail::has_probe(&obs, "reduced-motion")) {
            return Evaluation::make(
                RuleVerdict::Unknown,
                "reduced-motion",
                "Reduced-motion execution evidence is missing.");
        }
        if (!obs.ast_audit.has_reduced_motion_query || !reduced) {
            return Evaluation::measured(
                false,
                "reduced_motion=" + std::string(reduced ? "true" : "false"),
                "A reduced-motion media query and suppression of animation are required.");
        }
    }
    if (software_only(ctx)) {
        if (require_motion) {
            return Evaluation::make(
                RuleVerdict::Pass,
                "reduced_motion=true",
                "The declared 2D/CSS scene suppresses animation under reduced motion.");
        }
        return Evaluation::make(
            RuleVerdict::NotApplicable,
            "active_contexts=0",
            "The 2D/CSS scene has no GPU context and reduced motion is optional.");
    }
    if (!detail::has_probe(&obs, "webgl-context-loss")) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "webgl-context-loss",
            "Context-loss execution evidence is missing.");
    }
    bool visible = webgl.context_lost_fallback_visible;
    const auto& elapsed = webgl.context_lost_fallback_ms;
    if (visible && !elapsed.has_value()) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "fallback_timing",
            "Visible fallback has no timing evidence.");
    }
    return Evaluation::measured(
        visible && elapsed.has_value() && *elapsed <= limit,
        "fallback_ms=" + (elapsed.has_value() ? metric_number(*elapsed) : std::string("null")) +
            "/" + metric_number(limit) +
            ", visible=" + std::string(visible ? "true" : "false") +
            ", reduced_motion=" + std::string(reduced ? "true" : "false"),
        "Context loss must yield visible fallback within budget, and reduced motion must suppress animation.");
}

// ===================== KIT RULES (KT-01 .. KT-02) =====================

const std::vector<KitSliderProbeResult>* kit_samples(const RuleContext& ctx) {
    if (!ctx.observation) return nullptr;
    const auto& samples = ctx.observation->kit_probes;
    if (samples.empty()) return nullptr;
    std::unordered_set<std::string_view> measured;
    for (const auto& s : samples) measured.insert(s.component_id);
    if (measured.size() != samples.size()) return nullptr;
    for (const auto& node : ctx.contract->nodes) {
        if (node.rendered && node.component_ref.has_value() &&
            measured.find(node.component_ref->registry_id) == measured.end()) {
            return nullptr;
        }
    }
    return &samples;
}

std::vector<std::string> component_nodes(
    const RuleContext& ctx,
    const std::unordered_set<std::string_view>& components) {
    std::vector<std::string> ids;
    for (const auto& node : ctx.contract->nodes) {
        if (node.component_ref.has_value() &&
            components.find(node.component_ref->registry_id) != components.end()) {
            ids.push_back(node.id);
        }
    }
    return ids;
}

Evaluation rule_kt01(const RuleContext& ctx, Thresholds& thresholds) {
    double max_errors = thresholds.number("max_console_errors");
    double max_overflow_px = thresholds.number("max_overflow_px");
    static constexpr std::array<SliderExtremum, 3> kPresets = {
        SliderExtremum::Min,
        SliderExtremum::Default,
        SliderExtremum::Max,
    };
    const auto* samples = kit_samples(ctx);
    bool valid = samples != nullptr &&
                 std::all_of(samples->begin(), samples->end(), [](const KitSliderProbeResult& sample) {
                     if (sample.extremes_tested.size() != kPresets.size()) return false;
                     for (SliderExtremum p : kPresets) {
                         bool found = std::any_of(
                             sample.extremes_tested.begin(), sample.extremes_tested.end(),
                             [&](const KitSliderMeasurement& m) { return m.preset == p; });
                         if (!found) return false;
                     }
                     return true;
                 });
    if (!valid) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "kit-extremes",
            "Each component requires one sample for min, default, and max presets.");
    }
    std::unordered_set<std::string_view> failed;
    for (const auto& sample : *samples) {
        bool bad = std::any_of(
            sample.extremes_tested.begin(), sample.extremes_tested.end(),
            [&](const KitSliderMeasurement& m) {
                return static_cast<double>(m.console_errors) > max_errors ||
                       m.overflow_px > max_overflow_px || !m.passed;
            });
        if (bad) failed.insert(sample.component_id);
    }
    return Evaluation::measured(
               failed.empty(),
               "component_extremes=" + std::to_string(samples->size() - failed.size()) + "/" +
                   std::to_string(samples->size()),
               "Each measured preset must complete without console errors or horizontal overflow.")
        .with_ids(component_nodes(ctx, failed));
}

Evaluation rule_kt02(const RuleContext& ctx, Thresholds& thresholds) {
    double limit = thresholds.number("max_global_style_leaks");
    const auto* samples = kit_samples(ctx);
    if (!samples) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "kit-style-isolation",
            "Kit style isolation measurements are missing or ambiguous.");
    }
    double leaks_f = 0.0;
    uint64_t leaks_u = 0;
    bool overflowed = false;
    std::unordered_set<std::string_view> leaking;
    for (const auto& sample : *samples) {
        if (std::numeric_limits<uint64_t>::max() - leaks_u < sample.global_style_leaks) {
            overflowed = true;
        } else {
            leaks_u += sample.global_style_leaks;
        }
        leaks_f += static_cast<double>(sample.global_style_leaks);
        if (sample.global_style_leaks > 0) {
            leaking.insert(sample.component_id);
        }
    }
    std::string leaks_str = overflowed ? metric_number(leaks_f) : std::to_string(leaks_u);
    return Evaluation::measured(
               leaks_f <= limit,
               "global_style_leaks=" + leaks_str + "/" + metric_number(limit),
               "Component styles must remain scoped to the component.")
        .with_ids(component_nodes(ctx, leaking));
}

// ===================== VISUAL RULES (V-01 .. V-03) =====================

Evaluation rule_v01(const RuleContext& ctx, Thresholds& thresholds) {
    double max_header = thresholds.number("max_header_ratio");
    double max_fold = thresholds.number("max_first_fold_doc_ratio");
    const VisualCompositionProbe* desktop = nullptr;
    if (ctx.observation && ctx.observation->visual_composition.has_value()) {
        for (const auto& s : *ctx.observation->visual_composition) {
            if (s.viewport == Viewport::Desktop) {
                desktop = &s;
                break;
            }
        }
    }
    if (!desktop) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "visual-composition",
            "Desktop composition evidence at 1440x900 is missing.");
    }
    return Evaluation::measured(
        desktop->header_ratio <= max_header && desktop->first_fold_doc_ratio <= max_fold,
        "header_ratio=" + metric_number(desktop->header_ratio) + "/" + metric_number(max_header) +
            ", doc_ratio=" + metric_number(desktop->first_fold_doc_ratio) + "/" + metric_number(max_fold),
        "Desktop header height and document height relative to the viewport.");
}

Evaluation rule_v02(const RuleContext& ctx, Thresholds& thresholds) {
    double min_normal = thresholds.number("min_normal_text_contrast");
    double min_large = thresholds.number("min_large_text_contrast");
    double limit = thresholds.number("max_contrast_violations");
    const auto* contrast = ctx.observation ? ctx.observation->visual_contrast.ptr() : nullptr;
    if (!contrast) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "visual-contrast",
            "Text contrast evidence is missing.");
    }
    std::vector<const ContrastViolation*> violations;
    for (const auto& s : contrast->violations) {
        double required = s.is_large_text ? min_large : min_normal;
        if (s.ratio < required) {
            violations.push_back(&s);
        }
    }
    std::string detail_msg;
    if (violations.empty()) {
        detail_msg = "Computed text-to-surface contrast sampled at " +
                     std::to_string(contrast->checked_nodes) + " text nodes.";
    } else {
        std::vector<std::string> parts;
        parts.reserve(violations.size());
        for (const auto* s : violations) {
            const std::string& label = s->eu_id.empty() ? s->text_preview : s->eu_id;
            char buf[64];
            std::snprintf(buf, sizeof(buf), "%.3f", s->ratio);
            parts.push_back(label + " (" + buf + ":1)");
        }
        detail_msg = join_strings(parts, ", ");
    }
    std::vector<std::string> ids;
    for (const auto* s : violations) {
        if (!s->eu_id.empty()) ids.push_back(s->eu_id);
    }
    return Evaluation::measured(
               static_cast<double>(violations.size()) <= limit,
               "contrast_violations=" + std::to_string(violations.size()) + "/" + metric_number(limit),
               std::move(detail_msg))
        .with_ids(std::move(ids));
}

Evaluation rule_v03(const RuleContext& ctx, Thresholds& thresholds) {
    double max_clipped = thresholds.number("max_clipped_text_elements");
    double max_zero = thresholds.number("max_zero_size_interactive_controls");
    if (!ctx.observation || !ctx.observation->visual_composition.has_value() ||
        ctx.observation->visual_composition->empty()) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "visual-composition",
            "Viewport clipping and control visibility evidence is missing.");
    }
    const auto& samples = *ctx.observation->visual_composition;
    std::vector<std::string> metrics;
    std::vector<std::string> clipped;
    bool any_zero = false;
    for (const auto& s : samples) {
        metrics.push_back(
            std::string(to_string(s.viewport)) +
            " clipped=" + std::to_string(s.clipped_text_eu_ids.size()) + "/" + metric_number(max_clipped) +
            ", zero_size_controls=" + std::to_string(s.zero_size_interactive_count) + "/" + metric_number(max_zero));
        if (static_cast<double>(s.clipped_text_eu_ids.size()) > max_clipped) {
            for (const auto& id : s.clipped_text_eu_ids) clipped.push_back(id);
        }
        if (static_cast<double>(s.zero_size_interactive_count) > max_zero) {
            any_zero = true;
        }
    }
    bool passed = clipped.empty() && !any_zero;
    return Evaluation::measured(
               passed,
               join_strings(metrics, " | "),
               "Text clipping and zero-size interactive controls at each measured viewport.")
        .with_ids(std::move(clipped));
}

// ===================== MOTION RULES (M-01 .. M-04) =====================

Evaluation rule_m01(const RuleContext& ctx, Thresholds& thresholds) {
    double max_thrash = thresholds.number("max_layout_thrash_properties");
    double max_transition_all = thresholds.number("max_transition_all_rules");
    if (!detail::has_probe(ctx.observation, "motion-craft")) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "motion-craft",
            "Compositor-only motion audit evidence is missing.");
    }
    const auto* motion = ctx.observation ? ctx.observation->motion_craft.ptr() : nullptr;
    if (!motion) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "motion-craft",
            "Compositor-only motion audit evidence is missing.");
    }
    size_t thrash_count = motion->layout_thrash_properties.size();
    uint64_t transition_all_count = motion->transition_all_count;
    bool passed = static_cast<double>(thrash_count) <= max_thrash &&
                  static_cast<double>(transition_all_count) <= max_transition_all;
    std::string detail_msg =
        passed ? "All transitions and animations stay on compositor-safe properties with zero transition-all rules."
               : ("Layout-thrashing animated properties=[" +
                  join_strings(motion->layout_thrash_properties, ", ") +
                  "], transition_all=" + std::to_string(transition_all_count) + ".");
    auto eval = Evaluation::measured(
        passed,
        "layout_thrash=" + std::to_string(thrash_count) + "/" + metric_number(max_thrash) +
            ", transition_all=" + std::to_string(transition_all_count) + "/" +
            metric_number(max_transition_all),
        std::move(detail_msg));
    if (!passed) {
        eval = std::move(eval).with_ids(motion->violated_eu_ids);
    }
    return eval;
}

Evaluation rule_m02(const RuleContext& ctx, Thresholds& thresholds) {
    double max_p95 = thresholds.number("max_interaction_p95_frame_ms");
    double max_jitter = thresholds.number("max_neighbor_jitter_px");
    if (!detail::has_probe(ctx.observation, "motion-craft")) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "motion-craft",
            "Interaction frame budget and neighbor stability evidence is missing.");
    }
    const auto* motion = ctx.observation ? ctx.observation->motion_craft.ptr() : nullptr;
    if (!motion) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "motion-craft",
            "Interaction frame budget and neighbor stability evidence is missing.");
    }
    if (motion->sampled_controls == 0) {
        return Evaluation::make(RuleVerdict::Unknown, "motion-craft", "No controls were sampled.");
    }
    if (!motion->interaction_p95_frame_ms.has_value()) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "motion-craft",
            "Interaction frame time samples were not captured.");
    }
    double p95 = *motion->interaction_p95_frame_ms;
    double jitter = motion->max_neighbor_jitter_px;
    bool passed = p95 <= max_p95 && jitter <= max_jitter;
    auto eval = Evaluation::measured(
        passed,
        "p95_frame_ms=" + metric_number(std::round(p95 * 100.0) / 100.0) + "/" + metric_number(max_p95) +
            ", neighbor_jitter_px=" + metric_number(std::round(jitter * 100.0) / 100.0) + "/" +
            metric_number(max_jitter),
        "Interactive transitions must maintain frame budget without shifting neighboring EUs.");
    if (!passed) {
        eval = std::move(eval).with_ids(motion->violated_eu_ids);
    }
    return eval;
}

Evaluation rule_m03(const RuleContext& ctx, Thresholds& thresholds) {
    bool require_interruptible = thresholds.flag("require_interruptible_pass");
    double max_stuck = thresholds.number("max_stuck_animations");
    if (!detail::has_probe(ctx.observation, "motion-craft")) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "motion-craft",
            "Interruptible retargeting evidence is missing.");
    }
    const auto* motion = ctx.observation ? ctx.observation->motion_craft.ptr() : nullptr;
    if (!motion) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "motion-craft",
            "Interruptible retargeting evidence is missing.");
    }
    if (motion->sampled_controls == 0) {
        return Evaluation::make(RuleVerdict::Unknown, "motion-craft", "No controls were sampled.");
    }
    bool passed = (!require_interruptible || motion->interruptible_passed) &&
                  static_cast<double>(motion->stuck_animations_count) <= max_stuck;
    auto eval = Evaluation::measured(
        passed,
        "interruptible=" + std::string(motion->interruptible_passed ? "true" : "false") +
            ", stuck_animations=" + std::to_string(motion->stuck_animations_count) + "/" +
            metric_number(max_stuck),
        "Rapid mid-flight interaction reversals must retarget cleanly with zero stuck animations.");
    if (!passed) {
        eval = std::move(eval).with_ids(motion->violated_eu_ids);
    }
    return eval;
}

Evaluation rule_m04(const RuleContext& ctx, Thresholds& thresholds) {
    double max_first = thresholds.number("max_first_response_ms");
    double max_settle = thresholds.number("max_settle_ms");
    bool require_reduced = thresholds.flag("require_reduced_motion_settled");
    if (!detail::has_probe(ctx.observation, "motion-craft")) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "motion-craft",
            "Response snappiness evidence is missing.");
    }
    if (require_reduced && !detail::has_probe(ctx.observation, "reduced-motion")) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "reduced-motion",
            "Reduced-motion convergence evidence is missing.");
    }
    const auto* motion = ctx.observation ? ctx.observation->motion_craft.ptr() : nullptr;
    if (!motion) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "motion-craft",
            "Response snappiness evidence is missing.");
    }
    if (motion->sampled_controls == 0) {
        return Evaluation::make(RuleVerdict::Unknown, "motion-craft", "No controls were sampled.");
    }
    if (!motion->first_response_ms.has_value() || !motion->max_settle_ms.has_value()) {
        return Evaluation::make(
            RuleVerdict::Unknown,
            "motion-craft",
            "Interaction response or settle timing was not measured.");
    }
    double first = *motion->first_response_ms;
    double settle = *motion->max_settle_ms;
    bool passed = first <= max_first && settle <= max_settle &&
                  (!require_reduced || motion->reduced_motion_settled);
    auto eval = Evaluation::measured(
        passed,
        "first_response_ms=" + metric_number(std::round(first * 10.0) / 10.0) + "/" + metric_number(max_first) +
            ", settle_ms=" + metric_number(std::round(settle * 10.0) / 10.0) + "/" + metric_number(max_settle) +
            ", reduced_settled=" + std::string(motion->reduced_motion_settled ? "true" : "false"),
        "Controls must respond immediately, settle within the micro-interaction budget, and converge cleanly under reduced motion.");
    if (!passed) {
        eval = std::move(eval).with_ids(motion->violated_eu_ids);
    }
    return eval;
}

using RuleEvaluatorFn = Evaluation (*)(const RuleContext&, Thresholds&);

struct RuleEntry {
    RegisteredRule meta;
    RuleEvaluatorFn fn = nullptr;
};

const std::vector<RuleEntry>& rule_table() {
    static const std::vector<RuleEntry> kTable = {
        // General (5)
        {{"GN-01", "EU tree integrity", RuleDomain::General, RuleSeverity::Blocker, false, {},
          {RuleThresholdDefault::numeric("max_degree", 7.0)}},
         &rule_gn01},
        {{"GN-02", "Slot, branch, and probe integrity", RuleDomain::General, RuleSeverity::Blocker, false, {}, {}},
         &rule_gn02},
        {{"GN-03", "Atom indexes and epistemic evidence", RuleDomain::General, RuleSeverity::Blocker, false, {}, {}},
         &rule_gn03},
        {{"GN-04", "Protected regions", RuleDomain::General, RuleSeverity::Blocker, false, {}, {}},
         &rule_gn04},
        {{"GN-05", "Security and integrity guard", RuleDomain::General, RuleSeverity::Blocker, true, {"static-ast"},
          {RuleThresholdDefault::numeric("max_forbidden_ast_patterns", 0.0),
           RuleThresholdDefault::numeric("max_external_requests_blocked", 0.0),
           RuleThresholdDefault::numeric("max_console_errors", 0.0)}},
         &rule_gn05},
        // UIUX (4)
        {{"UI-01", "Responsive overflow", RuleDomain::Uiux, RuleSeverity::Blocker, true, {"viewport-layout"},
          {RuleThresholdDefault::numeric("max_overflow_px", 0.0)}},
         &rule_ui01},
        {{"UI-02", "Computed tokens and reduced motion", RuleDomain::Uiux, RuleSeverity::Blocker, true,
          {"token-computed", "reduced-motion"},
          {RuleThresholdDefault::numeric("min_token_coverage", 1.0),
           RuleThresholdDefault::flag("require_reduced_motion", true)}},
         &rule_ui02},
        {{"UI-03", "FSM and keyboard replay", RuleDomain::Uiux, RuleSeverity::Blocker, true, {},
          {RuleThresholdDefault::numeric("min_causal_edges", 0.0)}},
         &rule_ui03},
        {{"UI-04", "Bitmap, EU bindings, and copy", RuleDomain::Uiux, RuleSeverity::Blocker, true, {"viewport-layout"},
          {RuleThresholdDefault::numeric("max_non_allowed_bitmap_ratio", 0.0),
           RuleThresholdDefault::numeric("min_eu_binding_coverage", 1.0),
           RuleThresholdDefault::numeric("max_defensive_microcopy_hits", 0.0)}},
         &rule_ui04},
        // Web (2)
        {{"WB-01", "Monotonic scroll to end", RuleDomain::Web, RuleSeverity::Blocker, true, {"scroll-monotonic"},
          {RuleThresholdDefault::numeric("min_scroll_samples", 2.0)}},
         &rule_wb01},
        {{"WB-02", "Responsive narrative visibility", RuleDomain::Web, RuleSeverity::Blocker, true, {"viewport-layout"},
          {RuleThresholdDefault::numeric("max_overflow_px", 0.0),
           RuleThresholdDefault::numeric("min_visible_text_nodes", 1.0)}},
         &rule_wb02},
        // 3D (4)
        {{"S3D-01", "Single GPU context", RuleDomain::ThreeD, RuleSeverity::Blocker, true, {},
          {RuleThresholdDefault::numeric("max_active_contexts", 1.0)}},
         &rule_s3d01},
        {{"S3D-02", "GPU frame and resource budget", RuleDomain::ThreeD, RuleSeverity::Blocker, true, {"webgl-budget"},
          {RuleThresholdDefault::numeric("max_draw_calls", 120.0),
           RuleThresholdDefault::numeric("max_triangles", 150000.0),
           RuleThresholdDefault::numeric("max_undisposed_resources_delta", 0.0),
           RuleThresholdDefault::flag("require_pause_when_hidden", true)}},
         &rule_s3d02},
        {{"S3D-03", "Tier 2 DOM alignment", RuleDomain::ThreeD, RuleSeverity::Blocker, true,
          {"webgl-budget", "viewport-layout"},
          {RuleThresholdDefault::numeric("max_dom_sync_drift_px", 2.0),
           RuleThresholdDefault::numeric("max_occluded_text_eus", 0.0)}},
         &rule_s3d03},
        {{"S3D-04", "Context-loss and motion degradation", RuleDomain::ThreeD, RuleSeverity::Blocker, true, {},
          {RuleThresholdDefault::numeric("max_fallback_ms", 300.0),
           RuleThresholdDefault::flag("require_reduced_motion", true)}},
         &rule_s3d04},
        // Kit (2)
        {{"KT-01", "Slider extreme robustness", RuleDomain::Kit, RuleSeverity::Blocker, true, {"kit-extremes"},
          {RuleThresholdDefault::numeric("max_console_errors", 0.0),
           RuleThresholdDefault::numeric("max_overflow_px", 0.0)}},
         &rule_kt01},
        {{"KT-02", "Global style isolation", RuleDomain::Kit, RuleSeverity::Blocker, true, {"kit-extremes"},
          {RuleThresholdDefault::numeric("max_global_style_leaks", 0.0)}},
         &rule_kt02},
        // Visual (3)
        {{"V-01", "Desktop composition budget", RuleDomain::Visual, RuleSeverity::Blocker, true, {"visual-composition"},
          {RuleThresholdDefault::numeric("max_header_ratio", 0.10),
           RuleThresholdDefault::numeric("max_first_fold_doc_ratio", 1.45)}},
         &rule_v01},
        {{"V-02", "Sampled text contrast", RuleDomain::Visual, RuleSeverity::Blocker, true, {"visual-contrast"},
          {RuleThresholdDefault::numeric("min_normal_text_contrast", 4.5),
           RuleThresholdDefault::numeric("min_large_text_contrast", 3.0),
           RuleThresholdDefault::numeric("max_contrast_violations", 0.0)}},
         &rule_v02},
        {{"V-03", "Text clipping and control visibility", RuleDomain::Visual, RuleSeverity::Blocker, true,
          {"visual-composition"},
          {RuleThresholdDefault::numeric("max_clipped_text_elements", 0.0),
           RuleThresholdDefault::numeric("max_zero_size_interactive_controls", 0.0)}},
         &rule_v03},
        // Motion (4)
        {{"M-01", "Compositor-only motion audit", RuleDomain::Motion, RuleSeverity::Blocker, true, {"motion-craft"},
          {RuleThresholdDefault::numeric("max_layout_thrash_properties", 0.0),
           RuleThresholdDefault::numeric("max_transition_all_rules", 0.0)}},
         &rule_m01},
        {{"M-02", "Interaction frame budget and neighbor stability", RuleDomain::Motion, RuleSeverity::Blocker, true,
          {"motion-craft"},
          {RuleThresholdDefault::numeric("max_interaction_p95_frame_ms", 34.0),
           RuleThresholdDefault::numeric("max_neighbor_jitter_px", 1.0)}},
         &rule_m02},
        {{"M-03", "Interruptible rapid retarget", RuleDomain::Motion, RuleSeverity::Blocker, true, {"motion-craft"},
          {RuleThresholdDefault::flag("require_interruptible_pass", true),
           RuleThresholdDefault::numeric("max_stuck_animations", 0.0)}},
         &rule_m03},
        {{"M-04", "Response snappiness and reduced-motion convergence", RuleDomain::Motion, RuleSeverity::Blocker, true,
          {"motion-craft", "reduced-motion"},
          {RuleThresholdDefault::numeric("max_first_response_ms", 100.0),
           RuleThresholdDefault::numeric("max_settle_ms", 850.0),
           RuleThresholdDefault::flag("require_reduced_motion_settled", true)}},
         &rule_m04},
    };
    return kTable;
}

const RuleEntry* find_rule_entry(std::string_view id) {
    for (const auto& entry : rule_table()) {
        if (entry.meta.id == id) return &entry;
    }
    return nullptr;
}

RuleEvaluationResult evaluate_single_rule(
    std::string_view id,
    const RuleEntry* entry,
    const RuleContext& ctx,
    const KaiwuPolicy& policy,
    std::string_view observation_gap) {
    auto make_unknown = [](std::string detail_msg) {
        return Evaluation::make(RuleVerdict::Unknown, "unverified", std::move(detail_msg))
            .target_if(true, FalsificationTarget::EvaluatorBehavior);
    };
    std::vector<std::string> used;
    Evaluation evaluated;
    if (!entry) {
        evaluated = make_unknown("Rule " + std::string(id) + " is not registered.");
    } else if (entry->meta.requires_runtime_observation && !ctx.observation) {
        evaluated = make_unknown(std::string(observation_gap));
    } else {
        Thresholds thresholds(entry->meta, *ctx.contract, policy);
        Evaluation res = (entry->fn)(ctx, thresholds);
        used = thresholds.take_used();
        std::vector<std::string_view> missing;
        for (std::string_view probe : entry->meta.required_probes) {
            if (!detail::has_probe(ctx.observation, probe)) {
                missing.push_back(probe);
            }
        }
        if (res.verdict != RuleVerdict::NotApplicable && !missing.empty()) {
            evaluated = make_unknown(
                "Probes have no execution evidence: " + join_strings(missing, ", ") + ".");
        } else {
            evaluated = std::move(res);
        }
    }

    std::optional<FalsificationTarget> target;
    if (evaluated.verdict == RuleVerdict::Pass) {
        target = std::nullopt;
    } else if (evaluated.target == FalsificationTarget::EvaluatorBehavior) {
        target = FalsificationTarget::EvaluatorBehavior;
    } else if (evaluated.verdict == RuleVerdict::NotApplicable) {
        target = FalsificationTarget::RuleApplicability;
    } else if (evaluated.target.has_value()) {
        target = evaluated.target;
    } else if (evaluated.verdict == RuleVerdict::Unknown) {
        target = FalsificationTarget::EvaluatorBehavior;
    } else {
        bool unconfirmed = std::any_of(
            ctx.contract->assumptions.begin(), ctx.contract->assumptions.end(),
            [&](const AssumptionRecord& a) {
                return a.bound_rule_id == id &&
                       (evaluated.ids.empty() ||
                        std::find(evaluated.ids.begin(), evaluated.ids.end(), a.eu_id) !=
                            evaluated.ids.end()) &&
                       !detail::confirmed_at_revision(a, ctx.contract->revision);
            });
        target = unconfirmed ? FalsificationTarget::InputAssumption
                             : FalsificationTarget::ImplementationConformance;
    }

    RuleEvaluationResult out;
    out.rule_id = std::string(id);
    out.name = entry ? std::string(entry->meta.name) : std::string(id);
    out.domain = entry ? entry->meta.domain : RuleDomain::General;
    out.severity = RuleSeverity::Blocker;
    out.verdict = evaluated.verdict;
    out.metric = std::move(evaluated.metric);
    out.detail = std::move(evaluated.detail);
    out.violated_node_ids = std::move(evaluated.ids);
    out.thresholds_used = std::move(used);
    out.falsification_target = target;
    return out;
}

std::string normalize_whitespace(std::string_view text) {
    std::string out;
    bool in_word = false;
    size_t i = 0;
    while (i < text.size()) {
        unsigned char c = static_cast<unsigned char>(text[i]);
        // Collapse ASCII whitespace (space, tab, LF, CR, VT, FF) and Unicode NBSP/CJK space.
        bool is_ws = (c == ' ' || c == '\t' || c == '\n' || c == '\r' || c == '\v' || c == '\f');
        size_t ws_len = 1;
        if (!is_ws && c == 0xC2 && i + 1 < text.size() && static_cast<unsigned char>(text[i + 1]) == 0xA0) {
            is_ws = true;
            ws_len = 2;
        } else if (!is_ws && c == 0xE3 && i + 2 < text.size() &&
                   static_cast<unsigned char>(text[i + 1]) == 0x80 &&
                   static_cast<unsigned char>(text[i + 2]) == 0x80) {
            is_ws = true;
            ws_len = 3;
        }
        if (is_ws) {
            i += ws_len;
            in_word = false;
        } else {
            if (!in_word && !out.empty()) {
                out.push_back(' ');
            }
            in_word = true;
            out.push_back(text[i]);
            ++i;
        }
    }
    return out;
}

} // namespace

const std::vector<RegisteredRule>& all_rules() {
    static const std::vector<RegisteredRule> kRules = [] {
        std::vector<RegisteredRule> out;
        out.reserve(rule_table().size());
        for (const auto& entry : rule_table()) {
            out.push_back(entry.meta);
        }
        return out;
    }();
    return kRules;
}

std::vector<std::string> active_rule_ids(const EUContractGraph& contract) {
    auto domain_id = [](DomainId d) -> RuleDomain {
        switch (d) {
            case DomainId::Uiux: return RuleDomain::Uiux;
            case DomainId::Web: return RuleDomain::Web;
            case DomainId::ThreeD: return RuleDomain::ThreeD;
            case DomainId::Kit: return RuleDomain::Kit;
            case DomainId::Visual: return RuleDomain::Visual;
            case DomainId::Motion: return RuleDomain::Motion;
        }
        return RuleDomain::General;
    };
    std::vector<std::string> ids;
    auto push_domain = [&](RuleDomain dom) {
        for (const auto& rule : all_rules()) {
            if (rule.domain == dom) {
                ids.emplace_back(rule.id);
            }
        }
    };
    push_domain(RuleDomain::General);
    for (DomainId d : contract.active_domains) {
        push_domain(domain_id(d));
    }
    for (const auto& node : contract.nodes) {
        for (const auto& assertion : node.assertions) {
            ids.push_back(assertion.rule_id);
        }
    }
    for (const auto& assumption : contract.assumptions) {
        ids.push_back(assumption.bound_rule_id);
    }
    return detail::unique_preserve(ids);
}

std::string compute_locked_digest(const EUContractGraph& contract) {
    std::vector<const EUContractNode*> locked;
    std::unordered_set<std::string_view> locked_ids;
    std::unordered_set<std::string_view> locked_refs;
    for (const auto& node : contract.nodes) {
        if (node.mutable_policy == Mutability::Locked) {
            locked.push_back(&node);
            locked_ids.insert(node.id);
            for (const auto& ref : node.atom_refs) locked_refs.insert(ref);
        }
    }
    std::vector<std::string> opaque = contract.opaque_artifact_refs;
    detail::utf16_sort(opaque);
    std::unordered_set<std::string_view> opaque_set(opaque.begin(), opaque.end());

    Json::Object nodes_obj;
    for (const auto* node : locked) {
        nodes_obj.insert_or_assign(node->id, to_json(*node));
    }
    Json::Object edges_obj;
    for (const auto& edge : contract.edges) {
        bool include =
            locked_ids.find(edge.source_eu_id) != locked_ids.end() ||
            locked_ids.find(edge.target_eu_id) != locked_ids.end() ||
            opaque_set.find(edge.edge_id) != opaque_set.end() ||
            (edge.evidence_ref.has_value() && opaque_set.find(*edge.evidence_ref) != opaque_set.end());
        if (include) {
            edges_obj.insert_or_assign(edge.edge_id, to_json(edge));
        }
    }

    auto strip_used_by = [](Json v) -> Json {
        if (v.is_object()) {
            v.erase("usedBy");
        }
        return v;
    };

    Json::Object atoms_obj;
    for (const auto& [name, section] : detail::atom_sections(contract.atoms)) {
        Json::Object entries;
        for (const auto& [id, atom] : *section) {
            if (locked_refs.find(id) != locked_refs.end()) {
                entries.insert_or_assign(id, strip_used_by(to_json(atom)));
            }
        }
        atoms_obj.insert_or_assign(std::string(name), Json(std::move(entries)));
    }
    Json::Object evidence_obj;
    for (const auto& [id, ev] : contract.atoms.evidence) {
        if (locked_refs.find(id) != locked_refs.end()) {
            evidence_obj.insert_or_assign(id, strip_used_by(to_json(ev)));
        }
    }
    atoms_obj.insert_or_assign("evidence", Json(std::move(evidence_obj)));

    Json::Array opaque_arr;
    opaque_arr.reserve(opaque.size());
    for (const auto& o : opaque) opaque_arr.emplace_back(o);

    Json payload = Json::object({
        {"nodes", Json(std::move(nodes_obj))},
        {"edges", Json(std::move(edges_obj))},
        {"atoms", Json(std::move(atoms_obj))},
        {"opaqueArtifactRefs", Json(std::move(opaque_arr))},
    });
    return hash_canonical_value(payload);
}

std::vector<std::string_view> defensive_microcopy_hits(const std::vector<std::string_view>& text_blocks) {
    std::vector<std::string> normalized;
    normalized.reserve(text_blocks.size());
    for (std::string_view t : text_blocks) {
        normalized.push_back(normalize_whitespace(t));
    }
    std::vector<std::string_view> hits;
    for (std::string_view phrase : FORBIDDEN_DEFENSIVE_MICROCOPY) {
        bool found = std::any_of(normalized.begin(), normalized.end(), [&](const std::string& t) {
            return t.find(phrase) != std::string::npos;
        });
        if (found) hits.push_back(phrase);
    }
    return hits;
}

std::vector<std::string_view> defensive_microcopy_hits(const std::vector<std::string>& text_blocks) {
    std::vector<std::string_view> views;
    views.reserve(text_blocks.size());
    for (const auto& s : text_blocks) views.emplace_back(s);
    return defensive_microcopy_hits(views);
}

std::optional<std::string> protected_baseline_for_proof(
    const std::vector<RuleEvaluationResult>& results) {
    for (const auto& r : results) {
        if (r.rule_id == "GN-04" && r.verdict == RuleVerdict::Fail) {
            std::string_view d = r.detail;
            if (d.size() > BASELINE_DRIFT_DETAIL.size() + 1 &&
                d.substr(0, BASELINE_DRIFT_DETAIL.size()) == BASELINE_DRIFT_DETAIL &&
                d.back() == '.') {
                return std::string(
                    d.substr(BASELINE_DRIFT_DETAIL.size(), d.size() - BASELINE_DRIFT_DETAIL.size() - 1));
            }
            return std::nullopt;
        }
    }
    return std::nullopt;
}

std::vector<RuleEvaluationResult> evaluate_rules(
    const EUContractGraph& contract,
    const RuntimeObservation* observation,
    const KaiwuPolicy& policy,
    std::optional<std::string_view> expected_base_locked_digest,
    std::string_view observation_gap) {
    auto active = active_rule_ids(contract);
    std::string digest = compute_locked_digest(contract);
    std::vector<std::string_view> applicable;
    std::vector<std::string_view> incomplete;
    std::vector<RuleEvaluationResult> results;
    results.reserve(active.size());

    std::vector<std::string_view> eval_order;
    eval_order.reserve(active.size());
    bool has_gn02 = false;
    for (const auto& id : active) {
        if (id == "GN-02") {
            has_gn02 = true;
        } else {
            eval_order.emplace_back(id);
        }
    }
    if (has_gn02) {
        eval_order.emplace_back("GN-02");
    }

    for (std::string_view id : eval_order) {
        const RuleEntry* entry = find_rule_entry(id);
        RuleContext ctx{
            &contract,
            observation,
            expected_base_locked_digest,
            digest,
            &applicable,
            &incomplete,
        };
        RuleEvaluationResult output = evaluate_single_rule(id, entry, ctx, policy, observation_gap);
        if (entry) {
            if (output.verdict != RuleVerdict::NotApplicable) {
                for (std::string_view probe : entry->meta.required_probes) {
                    if (std::find(applicable.begin(), applicable.end(), probe) == applicable.end()) {
                        applicable.push_back(probe);
                    }
                }
            }
            if (entry->meta.requires_runtime_observation &&
                output.verdict == RuleVerdict::Unknown &&
                output.falsification_target == FalsificationTarget::EvaluatorBehavior) {
                incomplete.push_back(entry->meta.id);
            }
        }
        results.push_back(std::move(output));
    }

    if (has_gn02 && results.size() >= 2) {
        RuleEvaluationResult gn02 = std::move(results.back());
        results.pop_back();
        results.insert(results.begin() + 1, std::move(gn02));
    }
    return results;
}

} // namespace kaiwu::kernel
