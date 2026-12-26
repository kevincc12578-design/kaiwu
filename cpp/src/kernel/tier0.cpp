#include "kernel/operators.hpp"
#include "kernel/model.hpp"
#include "kernel/rules.hpp"

#include <algorithm>
#include <cctype>

namespace kaiwu::kernel {

using namespace kaiwu::contracts;
using kaiwu::base::Json;

namespace detail {

std::optional<RuntimeObservation> verified_full_observation(
    const RevisionWriteGuard& guard,
    const LatestRevision& latest,
    const TrustRootMaterial& root) {
    if (!latest.witness.has_value()) return std::nullopt;
    const auto& witness = *latest.witness;
    bool reused_empty = !witness.reused_probes.has_value() || witness.reused_probes->empty();
    if (witness.base_observation_tier != BaseObservationTier::Tier2Full ||
        witness.adjudication_tier == AdjudicationTier::Tier1Partial ||
        !reused_empty ||
        witness.parent_observation_hash.is_present() ||
        !witness.collector_attestation.is_present() ||
        !witness.witness_attestation.is_present()) {
        return std::nullopt;
    }
    const std::string* hash = witness.observation_hash.ptr();
    if (!hash) return std::nullopt;
    auto obs = read_observation_from_project(guard.project(), *hash);
    if (!obs.has_value()) return std::nullopt;
    if (!observation_matches_tier(*obs, AdjudicationTier::Tier0Readjudicate)) {
        return std::nullopt;
    }
    VerifyWitnessInput vin;
    vin.witness = &witness;
    vin.contract = &latest.contract;
    vin.artifact_hash = witness.artifact_hash;
    vin.public_key_pem = root.public_key_pem;
    vin.expected_policy_id = witness.policy_id;
    vin.observation = &(*obs);
    auto report = verify_witness_offline(vin);
    if (!report.ok) return std::nullopt;
    return obs;
}

ScopedProofWitness readjudicate(
    const EUContractGraph& contract,
    const ScopedProofWitness& previous,
    const RuntimeObservation& observation,
    const VisualReviewRecord* review,
    const TrustRootMaterial& root) {
    std::string visual_hash = visual_contract_hash(contract);
    const std::string* prev_obs_h = previous.observation_hash.ptr();
    const std::string* cur_obs_h = observation.observation_hash.ptr();
    bool same_obs_h = (prev_obs_h == nullptr && cur_obs_h == nullptr) ||
                      (prev_obs_h != nullptr && cur_obs_h != nullptr && *prev_obs_h == *cur_obs_h);
    if (!previous.visual_contract_hash.has_value() ||
        *previous.visual_contract_hash != visual_hash ||
        previous.artifact_hash != observation.artifact_hash ||
        !same_obs_h) {
        throw KernelError(
            WITNESS_VERIFICATION_FAILED,
            "The new revision does not match the cached observation scope.");
    }

    auto input = AdmitInput::create(contract, previous.artifact_hash);
    input.observation = &observation;
    input.policy_id = previous.policy_id;
    input.visual_review = review;
    input.adjudication_tier = AdjudicationTier::Tier0Readjudicate;
    if (const std::string* reused_from = previous.reused_observation_from_rev.ptr()) {
        input.reused_observation_from_rev = *reused_from;
    } else {
        input.reused_observation_from_rev = previous.snapshot_revision;
    }
    auto baseline_opt = protected_baseline_for_proof(previous.rule_results);
    if (baseline_opt.has_value()) {
        input.expected_base_locked_digest = *baseline_opt;
    }
    input.trust_root = &root;

    ScopedProofWitness witness = admit_with_coverage(input, &previous.coverage);
    VerifyWitnessInput vin;
    vin.witness = &witness;
    vin.contract = &contract;
    vin.artifact_hash = previous.artifact_hash;
    vin.public_key_pem = root.public_key_pem;
    vin.expected_policy_id = previous.policy_id;
    vin.observation = &observation;
    auto report = verify_witness_offline(vin);
    if (!report.ok || witness.engineering != previous.engineering ||
        witness.rule_set_rev != previous.rule_set_rev) {
        Json::Array errs;
        for (const auto& e : report.errors) errs.push_back(to_json(e));
        throw KernelError(
            WITNESS_VERIFICATION_FAILED,
            "Tier 0 did not preserve the authenticated engineering scope.")
            .with_details(Json(std::move(errs)));
    }
    return witness;
}

} // namespace detail

std::string_view to_string(AssumptionAction action) {
    switch (action) {
        case AssumptionAction::Confirm: return "confirm";
        case AssumptionAction::ConfirmAll: return "confirm_all";
        case AssumptionAction::Reset: return "reset";
    }
    return "confirm";
}

AssumptionAction parse_assumption_action(std::string_view s) {
    if (s == "confirm") return AssumptionAction::Confirm;
    if (s == "confirm_all") return AssumptionAction::ConfirmAll;
    if (s == "reset") return AssumptionAction::Reset;
    throw KernelError("SCHEMA_INVALID", "Unknown assumption action: " + std::string(s));
}

LatestRevision manage_assumptions(
    const RevisionStore& store,
    std::string_view project_id,
    std::string_view expected_revision,
    AssumptionAction action,
    std::optional<std::string_view> assumption_id,
    const TrustRootMaterial& trust_root) {
    auto cur = store.current(project_id, expected_revision);
    const auto& contract = cur.latest.contract;
    if (action == AssumptionAction::Confirm &&
        (!assumption_id.has_value() || assumption_id->empty())) {
        throw KernelError(ASSUMPTION_REQUIRED, "A single confirmation requires an assumption ID.");
    }
    if (assumption_id.has_value()) {
        bool exists = std::any_of(
            contract.assumptions.begin(), contract.assumptions.end(),
            [&](const AssumptionRecord& a) { return a.assumption_id == *assumption_id; });
        if (!exists) {
            throw KernelError(
                ASSUMPTION_NOT_FOUND,
                "Assumption " + std::string(*assumption_id) + " is unavailable.");
        }
    }

    std::string updated_at = detail::now_iso8601();
    auto assumptions = contract.assumptions;
    for (auto& assumption : assumptions) {
        bool previously_confirmed = detail::confirmed_at_revision(assumption, contract.revision);
        bool selected = (action == AssumptionAction::ConfirmAll) ||
                        (!assumption_id.has_value() || assumption.assumption_id == *assumption_id);
        bool confirmed = selected ? (action != AssumptionAction::Reset) : previously_confirmed;
        assumption.status = confirmed ? AssumptionStatus::Confirmed : AssumptionStatus::Open;
        if (!confirmed) {
            assumption.confirmed_at = std::nullopt;
        } else if (previously_confirmed) {
            // keep existing confirmed_at
        } else {
            assumption.confirmed_at = updated_at;
        }
    }
    if (assumptions == contract.assumptions) {
        return std::move(cur.latest);
    }

    Json::Array assump_arr;
    for (const auto& a : assumptions) assump_arr.push_back(kaiwu::contracts::to_json(a));
    std::string revision = hash_canonical_value(Json::object({
        {"baseRevision", contract.revision},
        {"assumptions", Json(std::move(assump_arr))},
    }));
    for (auto& a : assumptions) {
        a.bound_snapshot_rev = revision;
    }

    EUContractGraph next = contract;
    next.revision = std::move(revision);
    next.assumptions = std::move(assumptions);

    auto observation = detail::verified_full_observation(cur.guard, cur.latest, trust_root);
    std::optional<ScopedProofWitness> witness;
    if (cur.latest.witness.has_value() && observation.has_value()) {
        const VisualReviewRecord* rev_ptr =
            cur.latest.visual_review.has_value() ? &(*cur.latest.visual_review) : nullptr;
        witness = detail::readjudicate(next, *cur.latest.witness, *observation, rev_ptr, trust_root);
    }

    auto review = cur.latest.visual_review;
    detail::publish_contract(
        cur.guard,
        next,
        &cur.index,
        witness.has_value() ? &(*witness) : nullptr,
        review,
        updated_at);
    return LatestRevision{std::move(next), std::move(witness), std::move(review)};
}

LatestRevision signoff_visual_review(
    const RevisionStore& store,
    std::string_view project_id,
    std::string_view expected_revision,
    VisualReviewStatus status,
    std::string_view reviewer,
    std::optional<std::string_view> notes,
    const std::vector<std::string>& shots_checked,
    const TrustRootMaterial& trust_root) {
    auto is_blank = [](std::string_view s) {
        return std::all_of(s.begin(), s.end(), [](unsigned char c) { return std::isspace(c); });
    };
    bool bad_shots = std::any_of(shots_checked.begin(), shots_checked.end(),
                                 [&](const std::string& shot) { return is_blank(shot); });
    if (is_blank(reviewer) || status == VisualReviewStatus::Pending || bad_shots) {
        throw KernelError(
            "INVALID_VISUAL_REVIEW_BODY",
            "A verdict, reviewer, and valid shot labels are required.");
    }

    auto cur = store.current(project_id, expected_revision);
    auto require_witness = []() {
        return KernelError(
            VISUAL_REVIEW_REQUIRES_WITNESS,
            "Visual signoff requires a verified, full observation and witness for the saved revision.");
    };
    if (!cur.latest.witness.has_value()) throw require_witness();
    const auto& previous = *cur.latest.witness;
    auto observation = detail::verified_full_observation(cur.guard, cur.latest, trust_root);
    if (!observation.has_value()) throw require_witness();

    const auto& contract = cur.latest.contract;
    std::string visual_hash = visual_contract_hash(contract);
    if (!previous.visual_contract_hash.has_value() ||
        *previous.visual_contract_hash != visual_hash ||
        previous.artifact_hash != observation->artifact_hash) {
        throw KernelError(
            VISUAL_REVIEW_SCOPE_MISMATCH,
            "Visual review must identify the current artifact and visual contract.");
    }

    std::string reviewed_at = detail::now_iso8601();
    std::string_view notes_sv = notes.value_or("");
    std::string_view decision = (status == VisualReviewStatus::SignedOff) ? "approved" : "rejected";
    Json::Array shots_arr;
    for (const auto& s : shots_checked) shots_arr.emplace_back(s);
    std::string review_id = hash_canonical_value(Json::object({
        {"reviewer", std::string(reviewer)},
        {"reviewedAt", reviewed_at},
        {"decision", std::string(decision)},
        {"notes", std::string(notes_sv)},
        {"shotsChecked", Json(std::move(shots_arr))},
        {"artifactHash", previous.artifact_hash},
        {"visualContractHash", visual_hash},
    }));

    VisualReviewRecord review;
    review.review_id = std::move(review_id);
    review.artifact_hash = previous.artifact_hash;
    review.visual_contract_hash = std::move(visual_hash);
    review.status = status;
    review.reviewer = std::string(reviewer);
    review.reviewed_at = reviewed_at;
    review.notes = std::string(notes_sv);

    ScopedProofWitness witness =
        detail::readjudicate(contract, previous, *observation, &review, trust_root);
    if (witness.rule_results != previous.rule_results) {
        throw require_witness();
    }
    detail::publish_witness(cur.guard, std::move(cur.index), witness, review, reviewed_at);
    return LatestRevision{std::move(cur.latest.contract), std::move(witness), std::move(review)};
}

} // namespace kaiwu::kernel
