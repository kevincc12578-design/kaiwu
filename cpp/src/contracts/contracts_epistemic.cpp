#include "contracts/epistemic.hpp"
#include "contracts/json_helpers.hpp"

namespace kaiwu::contracts {

using namespace detail;

namespace {

constexpr EnumPair<Mutability> kMutabilityTable[] = {
    {Mutability::Locked, "LOCKED"},
    {Mutability::SlotOnly, "SLOT_ONLY"},
    {Mutability::Open, "OPEN"},
};
constexpr EnumPair<EpistemicOrigin> kEpistemicOriginTable[] = {
    {EpistemicOrigin::Observed, "observed"},
    {EpistemicOrigin::Inferred, "inferred"},
    {EpistemicOrigin::Hypothesis, "hypothesis"},
    {EpistemicOrigin::Unknown, "unknown"},
};
constexpr EnumPair<EpistemicValidation> kEpistemicValidationTable[] = {
    {EpistemicValidation::Unknown, "unknown"},
    {EpistemicValidation::Pending, "pending"},
    {EpistemicValidation::Verified, "verified"},
    {EpistemicValidation::Falsified, "falsified"},
};
constexpr EnumPair<RuleVerdict> kRuleVerdictTable[] = {
    {RuleVerdict::Pass, "PASS"},
    {RuleVerdict::Fail, "FAIL"},
    {RuleVerdict::Unknown, "UNKNOWN"},
    {RuleVerdict::NotApplicable, "NOT_APPLICABLE"},
};
constexpr EnumPair<AdmissionStatus> kAdmissionStatusTable[] = {
    {AdmissionStatus::Blocked, "BLOCKED"},
    {AdmissionStatus::Provisional, "PROVISIONAL"},
    {AdmissionStatus::ReleaseReady, "RELEASE_READY"},
};
constexpr EnumPair<FalsificationTarget> kFalsificationTargetTable[] = {
    {FalsificationTarget::ImplementationConformance, "implementation_conformance"},
    {FalsificationTarget::RuleApplicability, "rule_applicability"},
    {FalsificationTarget::EmpiricalRuleClaim, "empirical_rule_claim"},
    {FalsificationTarget::EvaluatorBehavior, "evaluator_behavior"},
    {FalsificationTarget::InputAssumption, "input_assumption"},
};
constexpr EnumPair<AssumptionCategory> kAssumptionCategoryTable[] = {
    {AssumptionCategory::UnobservedInteractionPayload, "unobserved_interaction_payload"},
    {AssumptionCategory::InferredTokenValue, "inferred_token_value"},
    {AssumptionCategory::PlaceholderAsset, "placeholder_asset"},
    {AssumptionCategory::ScopeBoundary, "scope_boundary"},
    {AssumptionCategory::DegradationFallback, "degradation_fallback"},
};
constexpr EnumPair<AssumptionStatus> kAssumptionStatusTable[] = {
    {AssumptionStatus::Open, "open"},
    {AssumptionStatus::Confirmed, "confirmed"},
};

constexpr auto kEpistemicLineageSchema = [](auto& io, auto& v) {
    io.req("sourceRefs", v.source_refs)
      .req("parentRefs", v.parent_refs)
      .req("operatorRef", v.operator_ref)
      .req("ruleRevRefs", v.rule_rev_refs)
      .req("baseSnapshotRev", v.base_snapshot_rev);
};
constexpr auto kEpistemicStateSchema = [](auto& io, auto& v) {
    io.req("origin", v.origin)
      .req("validation", v.validation)
      .req("lineage", v.lineage);
};
constexpr auto kAssumptionRecordSchema = [](auto& io, auto& v) {
    io.req("assumptionId", v.assumption_id)
      .req("euId", v.eu_id)
      .req("title", v.title)
      .req("category", v.category)
      .req("assumedValue", v.assumed_value)
      .req("evidenceGap", v.evidence_gap)
      .req("boundRuleId", v.bound_rule_id)
      .req("status", v.status)
      .req_null("confirmedAt", v.confirmed_at)
      .req("boundSnapshotRev", v.bound_snapshot_rev);
};

} // namespace

std::string_view to_string(Mutability v) { return enum_to_string(v, kMutabilityTable, "mutable", "Mutability"); }
Mutability parse_mutability(std::string_view s) { return enum_from_string(s, kMutabilityTable, "Mutability"); }
Json to_json(Mutability v) { return Json(to_string(v)); }
template <> Mutability from_json<Mutability>(const Json& j) { return enum_from_json(j, kMutabilityTable, "Mutability"); }

Json to_json(const ParamValue& v) {
    switch (v.kind) {
        case ParamValue::Kind::Number: return v.number_val;
        case ParamValue::Kind::Text: return Json(v.text_val);
        case ParamValue::Kind::Boolean: return Json(v.bool_val);
    }
    return Json::null();
}

template <>
ParamValue from_json<ParamValue>(const Json& j) {
    if (j.is_number()) return ParamValue::from_number(j);
    if (j.is_string()) return ParamValue::from_text(j.as_string());
    if (j.is_bool()) return ParamValue::from_bool(j.as_bool());
    throw ContractError::json("ParamValue: expected number, string, or boolean");
}

Json to_json(const AtomValue& v) {
    return (v.kind == AtomValue::Kind::Scalar) ? to_json(v.scalar) : Json(v.object);
}

template <>
AtomValue from_json<AtomValue>(const Json& j) {
    return j.is_object()
        ? AtomValue::from_object(j.as_object())
        : AtomValue::from_scalar(from_json<ParamValue>(j));
}

std::string_view to_string(EpistemicOrigin v) { return enum_to_string(v, kEpistemicOriginTable, "origin", "EpistemicOrigin"); }
std::string_view to_string(EpistemicValidation v) { return enum_to_string(v, kEpistemicValidationTable, "validation", "EpistemicValidation"); }
std::string_view to_string(RuleVerdict v) { return enum_to_string(v, kRuleVerdictTable, "verdict", "RuleVerdict"); }
std::string_view to_string(AdmissionStatus v) { return enum_to_string(v, kAdmissionStatusTable, "admission", "AdmissionStatus"); }
std::string_view to_string(FalsificationTarget v) { return enum_to_string(v, kFalsificationTargetTable, "falsificationTarget", "FalsificationTarget"); }
std::string_view to_string(AssumptionCategory v) { return enum_to_string(v, kAssumptionCategoryTable, "category", "AssumptionCategory"); }
std::string_view to_string(AssumptionStatus v) { return enum_to_string(v, kAssumptionStatusTable, "status", "AssumptionStatus"); }

Json to_json(EpistemicOrigin v) { return Json(to_string(v)); }
Json to_json(EpistemicValidation v) { return Json(to_string(v)); }
Json to_json(RuleVerdict v) { return Json(to_string(v)); }
Json to_json(AdmissionStatus v) { return Json(to_string(v)); }
Json to_json(FalsificationTarget v) { return Json(to_string(v)); }
Json to_json(AssumptionCategory v) { return Json(to_string(v)); }
Json to_json(AssumptionStatus v) { return Json(to_string(v)); }

template <> EpistemicOrigin from_json<EpistemicOrigin>(const Json& j) { return enum_from_json(j, kEpistemicOriginTable, "EpistemicOrigin"); }
template <> EpistemicValidation from_json<EpistemicValidation>(const Json& j) { return enum_from_json(j, kEpistemicValidationTable, "EpistemicValidation"); }
template <> RuleVerdict from_json<RuleVerdict>(const Json& j) { return enum_from_json(j, kRuleVerdictTable, "RuleVerdict"); }
template <> AdmissionStatus from_json<AdmissionStatus>(const Json& j) { return enum_from_json(j, kAdmissionStatusTable, "AdmissionStatus"); }
template <> FalsificationTarget from_json<FalsificationTarget>(const Json& j) { return enum_from_json(j, kFalsificationTargetTable, "FalsificationTarget"); }
template <> AssumptionCategory from_json<AssumptionCategory>(const Json& j) { return enum_from_json(j, kAssumptionCategoryTable, "AssumptionCategory"); }
template <> AssumptionStatus from_json<AssumptionStatus>(const Json& j) { return enum_from_json(j, kAssumptionStatusTable, "AssumptionStatus"); }

Json to_json(const EpistemicLineage& v) { return encode_ext(v, kEpistemicLineageSchema); }
template <> EpistemicLineage from_json<EpistemicLineage>(const Json& j) { return decode_ext<EpistemicLineage>(j, "EpistemicLineage", kEpistemicLineageSchema); }

Json to_json(const EpistemicState& v) { return encode_ext(v, kEpistemicStateSchema); }
template <> EpistemicState from_json<EpistemicState>(const Json& j) { return decode_ext<EpistemicState>(j, "EpistemicState", kEpistemicStateSchema); }

Json to_json(const AssumptionRecord& v) { return encode_ext(v, kAssumptionRecordSchema); }
template <> AssumptionRecord from_json<AssumptionRecord>(const Json& j) { return decode_ext<AssumptionRecord>(j, "AssumptionRecord", kAssumptionRecordSchema); }

} // namespace kaiwu::contracts
