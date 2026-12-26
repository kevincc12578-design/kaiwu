#include "kernel/operators.hpp"
#include "kernel/model.hpp"
#include "kernel/rules.hpp"

#include <algorithm>
#include <sstream>

#include "base/fs_util.hpp"

namespace kaiwu::kernel {

using namespace kaiwu::contracts;
using kaiwu::base::Json;

namespace detail {

KaiwuPermissions blocked_permissions() {
    KaiwuPermissions p;
    p.preview = false;
    p.staging_share = false;
    p.production_export = false;
    return p;
}

bool coverage_is_consistent(const WitnessCoverage& coverage) {
    size_t uncovered = coverage.uncovered_obligations.size();
    if (unique_preserve(coverage.uncovered_obligations).size() != uncovered) return false;
    uint64_t u = static_cast<uint64_t>(uncovered);
    if (std::numeric_limits<uint64_t>::max() - coverage.measured_obligations < u) return false;
    return (coverage.measured_obligations + u) <= coverage.total_obligations;
}

WitnessRuleSummary summarize_rule_results(const std::vector<RuleEvaluationResult>& results) {
    WitnessRuleSummary summary;
    summary.total_active = static_cast<uint64_t>(results.size());
    for (const auto& r : results) {
        switch (r.verdict) {
            case RuleVerdict::Pass: ++summary.passed; break;
            case RuleVerdict::Fail: ++summary.failed; break;
            case RuleVerdict::Unknown: ++summary.unknown; break;
            case RuleVerdict::NotApplicable: ++summary.not_applicable; break;
        }
    }
    return summary;
}

Json witness_signing_payload(const ScopedProofWitness& witness) {
    Json core = kaiwu::contracts::to_json(witness);
    if (!core.is_object()) {
        throw KernelError("SCHEMA_INVALID", "Expected a witness object.");
    }
    core.erase("witnessId");
    core.erase("witnessAttestation");
    Json obs_hash = core.contains("observationHash") ? core.at("observationHash") : Json::null();
    return Json::object({
        {"observationHash", std::move(obs_hash)},
        {"witnessCore", std::move(core)},
    });
}

static DerivedVerdicts derive_verdicts_for(
    const ScopedProofWitness& witness,
    const std::vector<RuleEvaluationResult>& results,
    const EUContractGraph& contract,
    const KaiwuPolicy& policy,
    bool verified_observation,
    bool signed_witness) {
    auto summary = summarize_rule_results(results);
    auto passed = [&](std::string_view id) {
        return std::any_of(results.begin(), results.end(), [&](const RuleEvaluationResult& r) {
            return r.rule_id == id && r.verdict == RuleVerdict::Pass;
        });
    };
    bool enough_edges = static_cast<uint64_t>(contract.edges.size()) >= policy.min_causal_edges_for_flagship;
    auto active = active_rule_ids(contract);
    bool complete_rules = std::all_of(active.begin(), active.end(), [&](const std::string& id) {
        return std::any_of(results.begin(), results.end(), [&](const RuleEvaluationResult& r) {
            return r.rule_id == id;
        });
    });

    EngineeringVerdict engineering = EngineeringVerdict::Pass;
    if (summary.failed > 0 || !witness.coverage.uncovered_obligations.empty() || !enough_edges) {
        engineering = EngineeringVerdict::Fail;
    } else if (!verified_observation || summary.unknown > 0 || !passed("GN-05") || !complete_rules) {
        engineering = EngineeringVerdict::Unknown;
    }

    const VisualReviewRecord* matched_rev = matching_review(
        witness.visual_review.ptr(),
        witness.artifact_hash,
        witness.visual_contract_hash.value_or(""));
    VisualReviewStatus visual = matched_rev ? matched_rev->status : VisualReviewStatus::Pending;

    bool assumptions_closed = std::all_of(
        contract.assumptions.begin(), contract.assumptions.end(),
        [&](const AssumptionRecord& a) { return confirmed_at_revision(a, contract.revision); });

    bool preview = verified_observation && passed("GN-01") && passed("GN-05");
    bool staging_share = preview && engineering == EngineeringVerdict::Pass && signed_witness;
    bool no_reused_probes = !witness.reused_probes.has_value() || witness.reused_probes->empty();
    bool production_export =
        staging_share &&
        witness.base_observation_tier == BaseObservationTier::Tier2Full &&
        witness.adjudication_tier != AdjudicationTier::Tier1Partial &&
        no_reused_probes &&
        !witness.parent_observation_hash.is_present() &&
        (!policy.require_zero_open_assumptions_for_export || assumptions_closed) &&
        visual != VisualReviewStatus::Rejected &&
        (!policy.require_visual_signoff_for_export || visual == VisualReviewStatus::SignedOff);

    KaiwuPermissions perms;
    perms.preview = preview;
    perms.staging_share = staging_share;
    perms.production_export = production_export;

    AdmissionStatus admission = AdmissionStatus::Blocked;
    if (production_export) {
        admission = AdmissionStatus::ReleaseReady;
    } else if (staging_share) {
        admission = AdmissionStatus::Provisional;
    }
    return DerivedVerdicts{engineering, visual, std::move(perms), admission};
}

DerivedVerdicts derive_verdicts(
    const ScopedProofWitness& witness,
    const EUContractGraph& contract,
    const KaiwuPolicy& policy,
    bool verified_observation,
    bool signed_witness) {
    return derive_verdicts_for(
        witness, witness.rule_results, contract, policy, verified_observation, signed_witness);
}

} // namespace detail

Json to_json(const VerifyWitnessFailure& f) {
    return Json::object({
        {"code", f.code},
        {"detail", f.detail},
    });
}

Json to_json(const VerifyWitnessReport& r) {
    Json::Array errs;
    errs.reserve(r.errors.size());
    for (const auto& e : r.errors) errs.push_back(to_json(e));
    return Json::object({
        {"ok", r.ok},
        {"errors", Json(std::move(errs))},
        {"witnessId", r.witness_id},
        {"trustRootKeyId", r.trust_root_key_id},
        {"admission", kaiwu::contracts::to_json(r.admission)},
        {"permissions", kaiwu::contracts::to_json(r.permissions)},
    });
}

namespace {

struct Checks {
    std::vector<VerifyWitnessFailure> errors;
    void require(bool condition, std::string_view code, std::string detail_msg) {
        if (!condition) {
            errors.push_back(VerifyWitnessFailure{std::string(code), std::move(detail_msg)});
        }
    }
};

RuntimeObservation observation_for_eval_copy(const RuntimeObservation& obs) {
    if (!obs.reused_probes.has_value() || obs.reused_probes->empty()) {
        return obs;
    }
    RuntimeObservation copy = obs;
    std::vector<std::string> combined = obs.executed_probes;
    combined.insert(combined.end(), obs.reused_probes->begin(), obs.reused_probes->end());
    copy.executed_probes = detail::unique_preserve(combined);
    return copy;
}

bool verify_observation(
    const VerifyWitnessInput& input,
    std::string_view contract_hash,
    std::string_view visual_hash,
    Checks& checks) {
    const auto& witness = *input.witness;
    AdjudicationTier tier = witness.adjudication_tier.value_or(AdjudicationTier::Tier2Full);
    bool reused = (tier == AdjudicationTier::Tier0Readjudicate);
    const auto* collector = witness.collector_attestation.ptr();
    const auto* hash = witness.observation_hash.ptr();
    const std::vector<std::string> empty_probes;
    const auto& reused_probes =
        witness.reused_probes.has_value() ? *witness.reused_probes : empty_probes;
    const auto* parent = witness.parent_observation_hash.ptr();

    if (witness.base_observation_tier != BaseObservationTier::Tier2Full) {
        checks.require(
            !reused && collector == nullptr && hash == nullptr &&
                input.observation == nullptr && reused_probes.empty() && parent == nullptr,
            "OBSERVATION_HASH_MISMATCH",
            "The witness has no authenticated base observation.");
        return false;
    }
    checks.require(
        collector != nullptr,
        "MISSING_COLLECTOR_ATTESTATION",
        "Full runtime evidence requires a collector signature.");
    if (!input.observation) {
        checks.require(
            false,
            "OBSERVATION_HASH_MISMATCH",
            "Supply the runtime observation bound to this witness.");
        return false;
    }
    const auto& obs = *input.observation;
    Json obs_val = kaiwu::contracts::to_json(obs);
    std::string computed_core = compute_observation_core_hash_value(obs_val);
    const auto& obs_reused_probes =
        obs.reused_probes.has_value() ? *obs.reused_probes : empty_probes;

    bool matches =
        hash != nullptr &&
        obs.observation_hash.ptr() != nullptr &&
        *obs.observation_hash.ptr() == *hash &&
        *hash == computed_core &&
        obs.artifact_hash == witness.artifact_hash &&
        obs.verifier_rev == witness.verifier_rev &&
        (reused || obs.contract_hash == contract_hash) &&
        obs.env == witness.env &&
        detail::observation_matches_tier(obs, tier) &&
        obs_reused_probes == reused_probes &&
        ((obs.reused_from_observation_hash.ptr() == nullptr && parent == nullptr) ||
         (obs.reused_from_observation_hash.ptr() != nullptr && parent != nullptr &&
          *obs.reused_from_observation_hash.ptr() == *parent));
    checks.require(
        matches,
        "OBSERVATION_HASH_MISMATCH",
        "The observation does not match the signed runtime evidence.");
    if (!collector) return false;

    bool same_att = obs.collector_attestation.ptr() != nullptr &&
                    *obs.collector_attestation.ptr() == *collector;
    bool sig_ok = false;
    std::string sig_err;
    try {
        verify_collector_attestation_value(obs_val, visual_hash, witness.artifact_hash, input.public_key_pem);
        sig_ok = true;
    } catch (const std::exception& e) {
        sig_err = e.what();
    }
    checks.require(
        same_att && sig_ok,
        "INVALID_COLLECTOR_SIGNATURE",
        sig_ok ? std::string("The witness and observation collector attestations differ.") : sig_err);
    return matches && same_att && sig_ok;
}

std::string format_thresholds(const std::vector<std::string>& thresholds) {
    std::string out = "[";
    for (size_t i = 0; i < thresholds.size(); ++i) {
        if (i > 0) out += ", ";
        out += "\"" + thresholds[i] + "\"";
    }
    out += "]";
    return out;
}

std::string format_verdict_debug(RuleVerdict v) {
    switch (v) {
        case RuleVerdict::Pass: return "Pass";
        case RuleVerdict::Fail: return "Fail";
        case RuleVerdict::Unknown: return "Unknown";
        case RuleVerdict::NotApplicable: return "NotApplicable";
    }
    return "Unknown";
}

void run_verify(const VerifyWitnessInput& input, Checks& checks) {
    const auto& witness = *input.witness;
    const auto& contract = *input.contract;

    bool bad_review = witness.visual_review.ptr() != nullptr &&
                      !detail::valid_review(*witness.visual_review.ptr());
    if (witness.schema_version != SchemaVersion::V36 || bad_review || !contract.validate().empty()) {
        checks.require(false, "SCHEMA_INVALID", "Expected a valid v3.6 witness and EU contract.");
        return;
    }

    Json contract_value = kaiwu::contracts::to_json(contract);
    std::string contract_hash = hash_canonical_value(contract_value);
    std::string visual_hash = compute_visual_contract_hash_value(contract_value);

    checks.require(witness.project_id == contract.project_id,
                   "PROJECT_MISMATCH", "Witness belongs to another project.");
    checks.require(witness.snapshot_revision == contract.revision,
                   "REVISION_MISMATCH", "Witness revision does not match the snapshot.");
    checks.require(witness.contract_hash == contract_hash,
                   "CONTRACT_HASH_MISMATCH", "The contract has changed.");
    checks.require(witness.visual_contract_hash.has_value() &&
                       *witness.visual_contract_hash == visual_hash,
                   "VISUAL_CONTRACT_HASH_MISMATCH", "The visual contract has changed.");
    checks.require(witness.artifact_hash == input.artifact_hash,
                   "ARTIFACT_HASH_MISMATCH", "Witness belongs to another artifact.");
    Json::Array assump_arr;
    for (const auto& a : contract.assumptions) assump_arr.push_back(kaiwu::contracts::to_json(a));
    std::string assump_rev = hash_canonical_value(Json(std::move(assump_arr)));
    checks.require(witness.assumption_rev == assump_rev,
                   "ASSUMPTION_REV_MISMATCH", "The assumption ledger has changed.");

    PolicyId policy_id = witness.policy_id.value_or(PolicyId::StandardV36);
    KaiwuPolicy policy = load_kaiwu_policy(policy_id);
    auto active = active_rule_ids(contract);
    std::string expected_rev = compute_rule_set_rev(active, policy);
    checks.require(
        (!input.expected_policy_id.has_value() || *input.expected_policy_id == policy_id) &&
            witness.rule_set_rev == expected_rev,
        "POLICY_MISMATCH",
        "Witness policy or rule-set revision differs.");

    AdjudicationTier tier = witness.adjudication_tier.value_or(AdjudicationTier::Tier2Full);
    bool reuse = (tier == AdjudicationTier::Tier0Readjudicate);
    const std::string* source_rev = witness.reused_observation_from_rev.ptr();
    bool source_is_current = source_rev != nullptr && *source_rev == contract.revision;
    bool valid_reuse = false;
    if (reuse) {
        valid_reuse = source_rev != nullptr && !source_rev->empty() &&
                      (!source_is_current ||
                       (input.observation != nullptr &&
                        input.observation->contract_hash == contract_hash &&
                        detail::matching_review(witness.visual_review.ptr(),
                                                input.artifact_hash, visual_hash) != nullptr));
    } else {
        valid_reuse = (source_rev == nullptr);
    }
    checks.require(
        valid_reuse,
        "REVISION_MISMATCH",
        "The source revision does not match the claimed full observation reuse.");

    bool observation_matches = verify_observation(input, contract_hash, visual_hash, checks);
    bool has_verified_observation = valid_reuse && observation_matches;

    const auto* signature = witness.witness_attestation.ptr();
    Json payload = detail::witness_signing_payload(witness);
    checks.require(
        witness.witness_id == hash_canonical_value(payload),
        "WITNESS_ID_MISMATCH",
        "Witness ID does not match the canonical witness.");

    bool signature_valid = false;
    if (signature) {
        try {
            verify_payload_signature(payload, signature->attestation, input.public_key_pem);
            signature_valid = true;
        } catch (const std::exception& e) {
            checks.require(false, "INVALID_WITNESS_SIGNATURE", e.what());
        }
    } else {
        checks.require(false, "INVALID_WITNESS_SIGNATURE", "Missing witness attestation.");
    }

    if (const auto* collector = witness.collector_attestation.ptr(); collector && signature) {
        checks.require(
            collector->attestation.key_id == signature->attestation.key_id,
            "INVALID_COLLECTOR_SIGNATURE",
            "The collector and witness attestations use different key IDs.");
    }

    std::vector<std::string> signed_rule_ids;
    signed_rule_ids.reserve(witness.rule_results.size());
    for (const auto& r : witness.rule_results) signed_rule_ids.push_back(r.rule_id);
    auto summary = detail::summarize_rule_results(witness.rule_results);
    bool consistent = (signed_rule_ids == active) &&
                      (summary == witness.summary) &&
                      detail::coverage_is_consistent(witness.coverage);
    checks.require(
        consistent,
        "SUMMARY_MISMATCH",
        "Rule totals, active rules, or coverage counts are inconsistent.");

    std::optional<RuntimeObservation> eval_view;
    if (input.observation && has_verified_observation) {
        eval_view = observation_for_eval_copy(*input.observation);
    }
    auto baseline_opt = protected_baseline_for_proof(witness.rule_results);
    std::optional<std::string_view> baseline_sv =
        baseline_opt.has_value() ? std::optional<std::string_view>(*baseline_opt) : std::nullopt;
    auto evaluated = evaluate_rules(
        contract,
        eval_view.has_value() ? &(*eval_view) : nullptr,
        policy,
        baseline_sv,
        "No runtime observation.");

    size_t count = std::min(evaluated.size(), witness.rule_results.size());
    for (size_t i = 0; i < count; ++i) {
        const auto& computed = evaluated[i];
        const auto& signed_res = witness.rule_results[i];
        bool matches = false;
        if (!has_verified_observation && computed.metric == "unverified" &&
            computed.verdict == RuleVerdict::Unknown) {
            RuleEvaluationResult recomputed = computed;
            recomputed.detail = signed_res.detail;
            matches = (recomputed == signed_res);
        } else {
            matches = (computed == signed_res);
        }
        checks.require(
            matches,
            "RULE_RESULT_MISMATCH",
            computed.rule_id + " recomputed as " + format_verdict_debug(computed.verdict) +
                " using " + format_thresholds(computed.thresholds_used) +
                ", witness declares " + format_verdict_debug(signed_res.verdict) +
                " using " + format_thresholds(signed_res.thresholds_used) + ".");
    }

    auto derived = detail::derive_verdicts_for(
        witness, evaluated, contract, policy, has_verified_observation, signature_valid);
    checks.require(
        witness.engineering == derived.engineering &&
            witness.visual == derived.visual &&
            witness.permissions.has_value() && *witness.permissions == derived.permissions &&
            witness.admission == derived.admission,
        "VERDICT_OR_PERMISSION_MISMATCH",
        "Verdicts, permissions, and admission must match the evidence and policy.");
}

} // namespace

VerifyWitnessReport verify_witness_offline(const VerifyWitnessInput& input) {
    Checks checks;
    if (!input.witness || !input.contract) {
        checks.require(false, "SCHEMA_INVALID", "Missing witness or contract.");
    } else {
        try {
            run_verify(input, checks);
        } catch (const std::exception& e) {
            checks.require(false, "SCHEMA_INVALID", e.what());
        }
    }
    bool ok = checks.errors.empty();
    return VerifyWitnessReport{
        ok,
        std::move(checks.errors),
        input.witness ? input.witness->witness_id : std::string(),
        compute_key_id(input.public_key_pem),
        ok && input.witness ? input.witness->admission : AdmissionStatus::Blocked,
        ok && input.witness && input.witness->permissions.has_value()
            ? *input.witness->permissions
            : detail::blocked_permissions(),
    };
}

// ===================== PRODUCTION STATEMENT (F03) =====================
namespace production {

using namespace kaiwu::contracts::v37;

Json to_json(const SignedOutput& v) {
    return Json::object({
        {"payload", v.payload},
        {"signature", kaiwu::contracts::to_json(v.signature)},
    });
}

Result<SignedOutput> signed_output_from_json(const Json& j) {
    if (!j.is_object() || j.size() != 2) return Result<SignedOutput>::err("INVALID_WIRE");
    const auto* p = j.get("payload");
    const auto* s = j.get("signature");
    if (!p || !s) return Result<SignedOutput>::err("INVALID_WIRE");
    try {
        return Result<SignedOutput>::ok(SignedOutput{
            *p,
            kaiwu::contracts::from_json<AttestationSignature>(*s),
        });
    } catch (...) {
        return Result<SignedOutput>::err("INVALID_WIRE");
    }
}

Id Statement::approval_id() const {
    return Id{kaiwu::contracts::hash_canonical_value(payload_)};
}

Result<void> Statement::require_approval(const Scope& scope) const {
    const auto* binding = payload_.get("binding");
    if (!binding || !binding->is_object()) return Result<void>::err("DENIED");
    auto pid = binding->get("projectId") ? binding->get("projectId")->try_string() : std::nullopt;
    if (!pid.has_value() || *pid != scope.project_id ||
        !scope.authorize || !scope.authorize(Purpose::Approval, approval_id().value)) {
        return Result<void>::err("DENIED");
    }
    auto rev = binding->get("revision") ? binding->get("revision")->try_uint64() : std::nullopt;
    if (!rev.has_value() || *rev != scope.revision) {
        return Result<void>::err("STALE_BASE");
    }
    if (kaiwu::base::unix_epoch_us() >= expires_utc_us_) {
        return Result<void>::err("RECHECK_REQUIRED");
    }
    return Result<void>::ok();
}

Result<void> Statement::verify(
    const Scope& scope,
    const SignedOutput& receipt,
    std::string_view public_key) const {
    auto signed_at = payload_.get("signedAt") ? payload_.get("signedAt")->try_string() : std::nullopt;
    if (receipt.payload != payload_ || !signed_at.has_value() ||
        *signed_at != receipt.signature.signed_at) {
        return Result<void>::err("RECHECK_REQUIRED");
    }
    try {
        kaiwu::contracts::verify_payload_signature(payload_, receipt.signature, public_key);
    } catch (...) {
        return Result<void>::err("RECHECK_REQUIRED");
    }
    return require_approval(scope);
}

Result<Statement> statement(
    const Scope& scope,
    const Project& project,
    const KnowledgePin& pin,
    Hash snapshot_hash,
    Nat epoch,
    const Output& output) {
    if (!output.plan) return Result<Statement>::err("INVALID_WIRE");
    const auto& b = output.plan->binding;
    if (project.identity.project_id.value != scope.project_id ||
        b.project_id != project.identity.project_id) {
        return Result<Statement>::err("DENIED");
    }
    if (project.identity.revision.value != scope.revision ||
        b.revision != project.identity.revision ||
        pin.project_rev != b.revision) {
        return Result<Statement>::err("STALE_BASE");
    }
    bool board_exists = std::any_of(
        project.boards.begin(), project.boards.end(),
        [&](const Board& board) { return board.id == b.board_id; });
    if (b.pin_hash != project.pin_hash ||
        pin.epoch != epoch || b.epoch != epoch ||
        pin.validator_hash != b.validator_hash || !board_exists) {
        return Result<Statement>::err("RECHECK_REQUIRED");
    }
    if (!project.unresolved.empty() || !output.bytes_ptr || output.bytes_len == 0) {
        return Result<Statement>::err("NEED_EVIDENCE");
    }
    if (kaiwu::contracts::sha256_hex(output.bytes_ptr, output.bytes_len) != b.output_hash.value) {
        return Result<Statement>::err("RECHECK_REQUIRED");
    }
    if (auto r = validate(snapshot_hash, scope); !r.is_ok()) return Result<Statement>::err(r.error());
    if (auto r = validate(output.variant, scope); !r.is_ok()) return Result<Statement>::err(r.error());
    if (auto r = validate(output.review, scope); !r.is_ok()) return Result<Statement>::err(r.error());
    if (auto r = validate(output.signed_at, scope); !r.is_ok()) return Result<Statement>::err(r.error());
    if (auto r = validate(output.expires_at, scope); !r.is_ok()) return Result<Statement>::err(r.error());

    auto signed_us = detail::parse_rfc3339_utc_us(output.signed_at.value);
    auto expires_us = detail::parse_rfc3339_utc_us(output.expires_at.value);
    if (!signed_us.has_value() || !expires_us.has_value()) {
        return Result<Statement>::err("INVALID_WIRE");
    }
    int64_t now_us = kaiwu::base::unix_epoch_us();
    if (*signed_us > now_us || *expires_us <= now_us) {
        return Result<Statement>::err("RECHECK_REQUIRED");
    }

    auto proof_res = graphic::verify_graphic(scope, *output.plan, output.observations);
    if (!proof_res.is_ok()) return Result<Statement>::err(proof_res.error());
    Proof proof = std::move(proof_res.value());
    if (proof.checks.size() != GRAPHIC_RULE_IDS.size()) {
        return Result<Statement>::err("NEED_EVIDENCE");
    }
    for (size_t i = 0; i < GRAPHIC_RULE_IDS.size(); ++i) {
        const auto& check = proof.checks[i];
        if (check.id.value != GRAPHIC_RULE_IDS[i]) {
            return Result<Statement>::err("RECHECK_REQUIRED");
        }
        if (check.verdict == Verdict::Fail) {
            return Result<Statement>::err(
                check.reason == "RECHECK_REQUIRED" ? "RECHECK_REQUIRED" : "DENIED");
        }
    }
    for (const auto& check : proof.checks) {
        if (check.verdict != Verdict::Pass) {
            return Result<Statement>::err("NEED_EVIDENCE");
        }
    }
    proof.review_ref = output.review;
    if (auto r = validate(proof, scope); !r.is_ok()) return Result<Statement>::err(r.error());

    auto plan_id = output.plan->decision_id();
    if (!plan_id.is_ok()) return Result<Statement>::err(plan_id.error());

    Json payload = Json::object({
        {"schema", "kaiwu.graphic.production/1"},
        {"binding", graphic::to_json(b)},
        {"snapshotHash", kaiwu::contracts::v37::to_json(snapshot_hash)},
        {"ruleSetHash", kaiwu::contracts::v37::to_json(pin.rule_set_hash)},
        {"plan", kaiwu::contracts::v37::to_json(plan_id.value())},
        {"variant", kaiwu::contracts::v37::to_json(output.variant)},
        {"proof", kaiwu::contracts::v37::to_json(proof)},
        {"productionExport", true},
        {"signedAt", kaiwu::contracts::v37::to_json(output.signed_at)},
        {"expiresAt", kaiwu::contracts::v37::to_json(output.expires_at)},
    });
    return Result<Statement>::ok(Statement(std::move(payload), *expires_us));
}

} // namespace production

} // namespace kaiwu::kernel
