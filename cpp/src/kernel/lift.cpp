#include "kernel/operators.hpp"
#include "kernel/rules.hpp"

#include <algorithm>
#include <unordered_set>

namespace kaiwu::kernel {

using namespace kaiwu::contracts;
using kaiwu::base::Json;

Json to_json(const LiftOutput& out) {
    Json::Array rules_arr;
    for (const auto& r : out.activated_rule_ids) rules_arr.emplace_back(r);
    Json::Array missing_arr;
    for (const auto& m : out.obligations_missing) missing_arr.emplace_back(m);
    return Json::object({
        {"contract", kaiwu::contracts::to_json(out.contract)},
        {"coverage", kaiwu::contracts::to_json(out.coverage)},
        {"activatedRuleIds", Json(std::move(rules_arr))},
        {"obligationsMissing", Json(std::move(missing_arr))},
    });
}

LiftOutput lift_contract(
    const SourceManifest& manifest,
    const EUContractGraph& draft_contract) {
    EUContractGraph contract = draft_contract;
    std::unordered_set<std::string> source_refs;
    for (const auto& node : contract.nodes) {
        for (const auto& ref : node.epistemic.lineage.source_refs) {
            source_refs.insert(ref);
        }
    }
    for (const auto& node : contract.nodes) {
        for (const auto& id : node.atom_refs) {
            auto it = contract.atoms.evidence.find(id);
            if (it != contract.atoms.evidence.end() &&
                !it->second.digest.empty() &&
                std::find(it->second.used_by.begin(), it->second.used_by.end(), node.id) !=
                    it->second.used_by.end()) {
                source_refs.insert(it->second.source_ref);
            }
        }
    }

    CoverageReport coverage;
    coverage.manifest_id = manifest.manifest_id;
    coverage.total_partitions = static_cast<uint64_t>(manifest.partitions.size());
    coverage.total_obligations = static_cast<uint64_t>(manifest.obligations.size());

    for (const auto& partition : manifest.partitions) {
        std::string anchor = manifest.manifest_id + "#" + partition.partition_id;
        std::string region_id = "coverage:" + anchor;
        auto existing_it = std::find_if(
            contract.unresolved_regions.begin(), contract.unresolved_regions.end(),
            [&](const UnresolvedRegion& r) { return r.region_id == region_id; });
        bool covered = source_refs.count(partition.anchor) > 0 ||
                       source_refs.count(partition.partition_id) > 0 ||
                       source_refs.count(anchor) > 0;
        if (covered) {
            coverage.covered_partition_ids.push_back(partition.partition_id);
            if (existing_it != contract.unresolved_regions.end()) {
                contract.unresolved_regions.erase(existing_it);
            }
            continue;
        }
        coverage.uncovered_partition_ids.push_back(partition.partition_id);
        UnresolvedRegion region;
        region.region_id = std::move(region_id);
        region.source_ref = partition.anchor;
        region.blocks_release = partition.required;
        region.reason = "Manifest partition " + partition.label + " has no EU source evidence.";
        if (existing_it != contract.unresolved_regions.end()) {
            *existing_it = std::move(region);
        } else {
            contract.unresolved_regions.push_back(std::move(region));
        }
    }

    const auto& registered = all_rules();
    for (const auto& obligation : manifest.obligations) {
        bool matched = false;
        for (auto& node : contract.nodes) {
            if (node.role != obligation.target_role) continue;
            matched = true;
            bool has_assertion = std::any_of(
                node.assertions.begin(), node.assertions.end(),
                [&](const NodeAssertion& a) { return a.rule_id == obligation.rule_id; });
            if (!has_assertion) {
                NodeAssertion a;
                a.rule_id = obligation.rule_id;
                node.assertions.push_back(std::move(a));
            }
        }
        bool known_rule = std::any_of(
            registered.begin(), registered.end(),
            [&](const RegisteredRule& r) { return r.id == obligation.rule_id; });
        if (matched && known_rule) {
            coverage.fulfilled_obligation_ids.push_back(obligation.obligation_id);
        } else if (obligation.mandatory) {
            coverage.unfulfilled_obligation_ids.push_back(obligation.obligation_id);
        }
    }

    auto activated = active_rule_ids(contract);
    auto missing = coverage.unfulfilled_obligation_ids;
    return LiftOutput{
        std::move(contract),
        std::move(coverage),
        std::move(activated),
        std::move(missing),
    };
}

} // namespace kaiwu::kernel
