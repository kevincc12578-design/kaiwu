#include "kernel/operators.hpp"
#include "kernel/model.hpp"
#include "kernel/rules.hpp"

#include <algorithm>
#include <cctype>

namespace kaiwu::kernel {

using namespace kaiwu::contracts;
using kaiwu::base::Json;

namespace detail {

bool valid_review(const VisualReviewRecord& review) {
    bool reviewer_non_empty = std::any_of(
        review.reviewer.begin(), review.reviewer.end(),
        [](unsigned char c) { return !std::isspace(c); });
    return !review.review_id.empty() &&
           reviewer_non_empty &&
           !review.reviewed_at.empty() &&
           digest_hex(review.artifact_hash).has_value() &&
           digest_hex(review.visual_contract_hash).has_value();
}

namespace {

struct ScopedObsResult {
    const RuntimeObservation* observation = nullptr;
    std::string gap;
};

ScopedObsResult scoped_observation(
    const AdmitInput& input,
    std::string_view contract_hash,
    std::string_view visual_hash,
    std::optional<std::string_view> public_key_pem) {
    if (!input.observation) {
        return {nullptr, "No runtime observation."};
    }
    const auto& obs = *input.observation;
    bool reused = (input.adjudication_tier == AdjudicationTier::Tier0Readjudicate);
    if (obs.artifact_hash != input.artifact_hash ||
        (!reused && obs.contract_hash != contract_hash)) {
        return {nullptr, "Observation hashes do not match this contract and artifact."};
    }
    if (!observation_matches_tier(obs, input.adjudication_tier)) {
        return {nullptr, "Observation probe provenance does not match this tier."};
    }
    if (reused) {
        bool ok_rev = false;
        if (input.reused_observation_from_rev.has_value() &&
            !input.reused_observation_from_rev->empty()) {
            std::string_view rev = *input.reused_observation_from_rev;
            if (rev != input.contract->revision ||
                (obs.contract_hash == contract_hash &&
                 matching_review(input.visual_review, input.artifact_hash, visual_hash) != nullptr)) {
                ok_rev = true;
            }
        }
        if (!ok_rev) {
            return {nullptr,
                    "Tier 0 requires the source revision of a full observation or a matching current visual review."};
        }
    }
    try {
        Json raw = kaiwu::contracts::to_json(obs);
        std::string computed = compute_observation_core_hash_value(raw);
        const std::string* obs_h = obs.observation_hash.ptr();
        if (!obs_h || *obs_h != computed || !obs.collector_attestation.is_present()) {
            return {nullptr, "Collector attestation or observation hash is missing or invalid."};
        }
        if (!public_key_pem.has_value()) {
            return {nullptr, "Collector attestation could not be verified."};
        }
        verify_collector_attestation_value(raw, visual_hash, input.artifact_hash, *public_key_pem);
        return {&obs, ""};
    } catch (const std::exception& e) {
        return {nullptr, e.what()};
    }
}

RuntimeObservation make_evaluation_view(const RuntimeObservation& obs) {
    if (!obs.reused_probes.has_value() || obs.reused_probes->empty()) {
        return obs;
    }
    RuntimeObservation copy = obs;
    std::vector<std::string> combined = obs.executed_probes;
    combined.insert(combined.end(), obs.reused_probes->begin(), obs.reused_probes->end());
    copy.executed_probes = unique_preserve(combined);
    return copy;
}

} // namespace

ScopedProofWitness admit_with_coverage(
    const AdmitInput& input,
    const WitnessCoverage* previous_coverage) {
    if (!input.contract) {
        throw KernelError("SCHEMA_INVALID", "Invalid EU contract graph.");
    }
    const auto& contract = *input.contract;
    auto issues = contract.validate();
    bool has_non_level_issue = std::any_of(issues.begin(), issues.end(), [](const std::string& issue) {
        auto pos = issue.find(": ");
        if (pos == std::string::npos) return true;
        std::string_view path(issue.data(), pos);
        return !(path.size() >= 12 &&
                 path.substr(0, 6) == "nodes." &&
                 path.substr(path.size() - 6) == ".level");
    });
    if (has_non_level_issue) {
        Json::Array arr;
        for (const auto& s : issues) arr.emplace_back(s);
        throw KernelError("SCHEMA_INVALID", "Invalid EU contract graph.")
            .with_details(Json(std::move(arr)));
    }
    if (input.artifact_hash.empty() ||
        (input.visual_review != nullptr && !valid_review(*input.visual_review))) {
        throw KernelError("SCHEMA_INVALID", "Invalid artifact hash or visual review.");
    }

    Json contract_value = kaiwu::contracts::to_json(contract);
    std::string contract_hash = hash_canonical_value(contract_value);
    std::string visual_hash = compute_visual_contract_hash_value(contract_value);
    PolicyId policy_id = input.policy_id.value_or(PolicyId::StandardV36);
    KaiwuPolicy policy;
    try {
        policy = load_kaiwu_policy(policy_id);
    } catch (const ContractError& e) {
        throw KernelError("INVALID_CONTRACT", e.what());
    }

    std::optional<std::string_view> trusted_pem;
    if (input.trust_root) {
        trusted_pem = input.trust_root->public_key_pem;
    } else if (input.public_key_pem.has_value()) {
        trusted_pem = *input.public_key_pem;
    }

    auto scoped = scoped_observation(input, contract_hash, visual_hash, trusted_pem);
    std::optional<RuntimeObservation> eval_view;
    if (scoped.observation) {
        eval_view = make_evaluation_view(*scoped.observation);
    }
    auto rule_results = evaluate_rules(
        contract,
        eval_view.has_value() ? &(*eval_view) : nullptr,
        policy,
        input.expected_base_locked_digest,
        scoped.gap);

    std::vector<std::string> rule_ids;
    rule_ids.reserve(rule_results.size());
    for (const auto& r : rule_results) rule_ids.push_back(r.rule_id);
    auto summary = summarize_rule_results(rule_results);

    WitnessCoverage coverage;
    if (previous_coverage) {
        coverage = *previous_coverage;
    } else if (input.coverage) {
        coverage.total_obligations = input.coverage->total_obligations;
        coverage.measured_obligations =
            static_cast<uint64_t>(unique_preserve(input.coverage->fulfilled_obligation_ids).size());
        coverage.uncovered_obligations = unique_preserve(input.coverage->unfulfilled_obligation_ids);
    }
    if (!coverage_is_consistent(coverage)) {
        throw KernelError("SCHEMA_INVALID", "The coverage report has inconsistent obligation counts.");
    }

    bool full_reuse = (input.adjudication_tier == AdjudicationTier::Tier0Readjudicate);
    bool partial = (input.adjudication_tier == AdjudicationTier::Tier1Partial);

    Json::Array assump_arr;
    for (const auto& a : contract.assumptions) assump_arr.push_back(kaiwu::contracts::to_json(a));
    std::string assump_rev = hash_canonical_value(Json(std::move(assump_arr)));

    ScopedProofWitness witness;
    witness.schema_version = SchemaVersion::V36;
    witness.witness_id.clear();
    witness.issued_at = scoped.observation ? scoped.observation->observed_at : "1970-01-01T00:00:00.000Z";
    witness.project_id = contract.project_id;
    witness.snapshot_revision = contract.revision;
    witness.contract_hash = std::move(contract_hash);
    witness.artifact_hash = std::string(input.artifact_hash);
    witness.rule_set_rev = compute_rule_set_rev(rule_ids, policy);
    witness.verifier_rev = scoped.observation ? scoped.observation->verifier_rev : "unobserved";
    witness.assumption_rev = std::move(assump_rev);
    if (scoped.observation) {
        witness.env = scoped.observation->env;
    } else {
        witness.env = RuntimeEnvironment{};
        witness.env.headless = false;
    }
    witness.coverage = std::move(coverage);
    witness.summary = std::move(summary);
    witness.rule_results = std::move(rule_results);
    witness.admission = AdmissionStatus::Blocked;
    witness.policy_id = policy_id;
    if (scoped.observation && scoped.observation->observation_hash.is_present()) {
        witness.observation_hash =
            OptionalNullable<std::string>::present(scoped.observation->observation_hash.value());
    } else {
        witness.observation_hash = OptionalNullable<std::string>::null_val();
    }
    witness.visual_contract_hash = visual_hash;
    witness.adjudication_tier = input.adjudication_tier;
    witness.base_observation_tier =
        scoped.observation ? BaseObservationTier::Tier2Full : BaseObservationTier::None;

    if (full_reuse && input.reused_observation_from_rev.has_value()) {
        witness.reused_observation_from_rev =
            OptionalNullable<std::string>::present(std::string(*input.reused_observation_from_rev));
    } else {
        witness.reused_observation_from_rev = OptionalNullable<std::string>::null_val();
    }

    if (partial && scoped.observation && scoped.observation->reused_probes.has_value()) {
        witness.reused_probes = *scoped.observation->reused_probes;
    } else {
        witness.reused_probes = std::vector<std::string>{};
    }

    if (partial && scoped.observation && scoped.observation->reused_from_observation_hash.is_present()) {
        witness.parent_observation_hash = OptionalNullable<std::string>::present(
            scoped.observation->reused_from_observation_hash.value());
    } else {
        witness.parent_observation_hash = OptionalNullable<std::string>::null_val();
    }

    if (scoped.observation && scoped.observation->collector_attestation.is_present()) {
        witness.collector_attestation = OptionalNullable<ExtensibleAttestation>::present(
            scoped.observation->collector_attestation.value());
    } else {
        witness.collector_attestation = OptionalNullable<ExtensibleAttestation>::null_val();
    }

    witness.witness_attestation = OptionalNullable<ExtensibleAttestation>::null_val();

    if (input.visual_review) {
        VisualReviewRecord rev = *input.visual_review;
        if (!rev.notes.has_value()) rev.notes = std::string();
        witness.visual_review = OptionalNullable<VisualReviewRecord>::present(std::move(rev));
    } else {
        witness.visual_review = OptionalNullable<VisualReviewRecord>::null_val();
    }

    const TrustRootMaterial* signing_root =
        (input.trust_root && input.trust_root->private_key_pem.has_value()) ? input.trust_root : nullptr;
    auto verdicts = derive_verdicts(
        witness, contract, policy, scoped.observation != nullptr, signing_root != nullptr);
    witness.engineering = verdicts.engineering;
    witness.visual = verdicts.visual;
    witness.permissions = std::move(verdicts.permissions);
    witness.admission = verdicts.admission;

    Json payload = witness_signing_payload(witness);
    witness.witness_id = hash_canonical_value(payload);
    if (signing_root) {
        AttestationSignature att;
        try {
            att = sign_payload_value(payload, *signing_root, now_iso8601());
        } catch (const std::exception& e) {
            throw KernelError(WITNESS_VERIFICATION_FAILED, e.what());
        }
        if (const auto* collector = witness.collector_attestation.ptr();
            collector && collector->attestation.key_id != att.key_id) {
            throw KernelError(
                WITNESS_VERIFICATION_FAILED,
                "The collector and witness trust roots differ.");
        }
        ExtensibleAttestation ext_att;
        ext_att.attestation = std::move(att);
        witness.witness_attestation =
            OptionalNullable<ExtensibleAttestation>::present(std::move(ext_att));
    }
    return witness;
}

} // namespace detail

ScopedProofWitness admit(const AdmitInput& input) {
    return detail::admit_with_coverage(input, nullptr);
}

} // namespace kaiwu::kernel
