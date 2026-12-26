#include "kernel/operators.hpp"
#include "kernel/model.hpp"

#include <algorithm>

namespace kaiwu::kernel {

using namespace kaiwu::contracts;
using kaiwu::base::Json;

std::string_view to_string(PatchAttemptAction a) {
    switch (a) {
        case PatchAttemptAction::PassCommit: return "PASS_COMMIT";
        case PatchAttemptAction::ContinuePatch: return "CONTINUE_PATCH";
        case PatchAttemptAction::HaltAndRollback: return "HALT_AND_ROLLBACK";
    }
    return "HALT_AND_ROLLBACK";
}

Json to_json(PatchAttemptAction a) {
    return Json(std::string(to_string(a)));
}

Json to_json(const PatchAttempt& a) {
    return Json::object({
        {"round", static_cast<uint64_t>(a.round)},
        {"revision", a.revision},
        {"failureSignature", a.failure_signature.has_value() ? Json(*a.failure_signature) : Json::null()},
        {"passed", a.passed},
    });
}

PatchCircuitBreaker PatchCircuitBreaker::create(const EUContractGraph& base) {
    return with_limits(base.project_id, &base, 3, 2);
}

PatchCircuitBreaker PatchCircuitBreaker::with_limits(
    std::string_view project_id_in,
    const EUContractGraph* last_passed,
    size_t max_rounds_in,
    size_t max_repeated_in) {
    PatchCircuitBreaker b;
    b.project_id = std::string(project_id_in);
    b.max_rounds = std::max<size_t>(max_rounds_in, 1);
    b.max_repeated_signature = std::max<size_t>(max_repeated_in, 1);
    if (last_passed) {
        b.last_passed_revision = last_passed->revision;
        b.last_passed_contract = *last_passed;
        b.base_revision_ = last_passed->revision;
    }
    return b;
}

void PatchCircuitBreaker::reset(const EUContractGraph& base) {
    *this = with_limits(base.project_id, &base, max_rounds, max_repeated_signature);
}

void PatchCircuitBreaker::check_base(const EUContractGraph& base) {
    if (project_id != base.project_id) {
        throw KernelError(REVISION_CONFLICT, "The patch circuit belongs to another project.");
    }
    if (!base_revision_.has_value() || *base_revision_ != base.revision) {
        reset(base);
    }
    if (halt_reason.has_value()) {
        throw KernelError(
            *halt_reason,
            "The patch circuit halted. Verify the current revision before patching again.")
            .with_details(Json::object({
                {"rollbackRevision",
                 last_passed_revision.has_value() ? Json(*last_passed_revision) : Json::null()},
                {"circuitBreakerHalted", true},
            }));
    }
}

KernelError PatchCircuitBreaker::record_patch_error(
    const EUContractGraph& base,
    KernelError error) {
    std::vector<std::string> codes = {error.code};
    std::string signature = compute_failure_signature({}, codes);
    record_failure(base.revision, std::move(signature));
    if (!halt_reason.has_value()) {
        return error;
    }
    return KernelError(
               *halt_reason,
               "The patch circuit halted and retained the current revision.")
        .with_details(Json::object({
            {"failure", error.code},
            {"details", error.details.has_value() ? *error.details : Json::null()},
            {"rollbackRevision",
             last_passed_revision.has_value() ? Json(*last_passed_revision) : Json::null()},
            {"circuitBreakerHalted", true},
        }));
}

PatchAttemptAction PatchCircuitBreaker::record_verification_attempt(
    const EUContractGraph& contract,
    const ScopedProofWitness& witness,
    const std::vector<std::string>& extra_error_codes) {
    if (project_id != contract.project_id ||
        witness.project_id != contract.project_id ||
        witness.snapshot_revision != contract.revision) {
        throw KernelError(
            REVISION_CONFLICT,
            "The verification attempt belongs to another project or revision.");
    }
    if (halted()) {
        return PatchAttemptAction::HaltAndRollback;
    }
    if (witness.engineering == EngineeringVerdict::Pass && extra_error_codes.empty()) {
        attempts.push_back(PatchAttempt{
            attempts.size() + 1,
            contract.revision,
            std::nullopt,
            true,
        });
        last_passed_revision = contract.revision;
        last_passed_contract = contract;
        return PatchAttemptAction::PassCommit;
    }
    std::string signature = compute_failure_signature(witness.rule_results, extra_error_codes);
    record_failure(contract.revision, std::move(signature));
    return halted() ? PatchAttemptAction::HaltAndRollback : PatchAttemptAction::ContinuePatch;
}

void PatchCircuitBreaker::record_failure(std::string_view revision, std::string signature) {
    attempts.push_back(PatchAttempt{
        attempts.size() + 1,
        std::string(revision),
        std::move(signature),
        false,
    });
    const auto& last = attempts.back().failure_signature;
    size_t repeated = std::max<size_t>(max_repeated_signature, 1);
    if (attempts.size() >= repeated) {
        bool all_same = true;
        for (size_t i = 0; i < repeated; ++i) {
            if (attempts[attempts.size() - 1 - i].failure_signature != last) {
                all_same = false;
                break;
            }
        }
        if (all_same) {
            halt_reason = CIRCUIT_BREAKER_REPEATED_SIGNATURE;
            return;
        }
    }
    if (attempts.size() >= std::max<size_t>(max_rounds, 1)) {
        halt_reason = CIRCUIT_BREAKER_MAX_ROUNDS;
    }
}

std::string compute_failure_signature(
    const std::vector<RuleEvaluationResult>& results,
    const std::vector<std::string>& extra_error_codes) {
    std::vector<std::string> rules;
    for (const auto& rule : results) {
        if (rule.verdict != RuleVerdict::Fail && rule.verdict != RuleVerdict::Unknown) continue;
        auto ids = detail::unique_preserve(rule.violated_node_ids);
        detail::utf16_sort(ids);
        Json::Array ids_arr;
        ids_arr.reserve(ids.size());
        for (const auto& id : ids) ids_arr.emplace_back(id);
        Json entry = Json::object({
            {"ruleId", rule.rule_id},
            {"verdict", to_json(rule.verdict)},
            {"violatedNodeIds", Json(std::move(ids_arr))},
        });
        rules.push_back(kaiwu::contracts::canonical_json(entry));
    }
    detail::utf16_sort(rules);

    auto codes = detail::unique_preserve(extra_error_codes);
    detail::utf16_sort(codes);

    Json::Array rules_arr;
    for (const auto& r : rules) rules_arr.emplace_back(r);
    Json::Array codes_arr;
    for (const auto& c : codes) codes_arr.emplace_back(c);

    return hash_canonical_value(Json::object({
        {"rules", Json(std::move(rules_arr))},
        {"extraErrorCodes", Json(std::move(codes_arr))},
    }));
}

} // namespace kaiwu::kernel
