#pragma once

#include "base/json.hpp"
#include "contracts/error.hpp"

#include <array>
#include <optional>
#include <string>
#include <string_view>
#include <variant>
#include <vector>

namespace kaiwu::contracts {

inline constexpr std::array<std::string_view, 12> FORBIDDEN_DEFENSIVE_MICROCOPY = {
    "不会丢失",
    "不会丢",
    "仍可用",
    "仍然可用",
    "仅供演示",
    "仅供参考",
    "仅作示意",
    "请放心",
    "无需担心",
    "温馨提示",
    "本页面仅",
    "以下内容仅",
};

// Shared scalar/atom primitives used across protocol, semantics, contract, registry, and witness.

enum class Mutability {
    Locked,
    SlotOnly,
    Open,
};

std::string_view to_string(Mutability v);
Mutability parse_mutability(std::string_view s);
kaiwu::base::Json to_json(Mutability v);
template <> Mutability from_json<Mutability>(const kaiwu::base::Json& j);

// Untagged JSON scalar: Number (stored as Json Int64/Uint64/Double), Text, or Boolean.
struct ParamValue {
    enum class Kind {
        Number,
        Text,
        Boolean,
    };

    Kind kind = Kind::Text;
    kaiwu::base::Json number_val; // valid when kind == Number (Int64, Uint64, or Double)
    std::string text_val;         // valid when kind == Text
    bool bool_val = false;        // valid when kind == Boolean

    static ParamValue from_int(int64_t v) {
        ParamValue p;
        p.kind = Kind::Number;
        p.number_val = kaiwu::base::Json(v);
        return p;
    }
    static ParamValue from_uint(uint64_t v) {
        ParamValue p;
        p.kind = Kind::Number;
        p.number_val = kaiwu::base::Json(v);
        return p;
    }
    static ParamValue from_double(double v) {
        ParamValue p;
        p.kind = Kind::Number;
        p.number_val = kaiwu::base::Json(v);
        return p;
    }
    static ParamValue from_number(kaiwu::base::Json n) {
        ParamValue p;
        p.kind = Kind::Number;
        p.number_val = std::move(n);
        return p;
    }
    static ParamValue from_text(std::string s) {
        ParamValue p;
        p.kind = Kind::Text;
        p.text_val = std::move(s);
        return p;
    }
    static ParamValue from_bool(bool b) {
        ParamValue p;
        p.kind = Kind::Boolean;
        p.bool_val = b;
        return p;
    }

    bool operator==(const ParamValue& other) const {
        if (kind != other.kind) return false;
        switch (kind) {
            case Kind::Number: return number_val == other.number_val;
            case Kind::Text: return text_val == other.text_val;
            case Kind::Boolean: return bool_val == other.bool_val;
        }
        return false;
    }
    bool operator!=(const ParamValue& other) const { return !(*this == other); }
};

kaiwu::base::Json to_json(const ParamValue& v);
template <> ParamValue from_json<ParamValue>(const kaiwu::base::Json& j);

struct AtomValue {
    enum class Kind {
        Scalar,
        Object,
    };

    Kind kind = Kind::Scalar;
    ParamValue scalar;
    Extensions object;

    static AtomValue from_scalar(ParamValue s) {
        AtomValue v;
        v.kind = Kind::Scalar;
        v.scalar = std::move(s);
        return v;
    }
    static AtomValue from_object(Extensions obj) {
        AtomValue v;
        v.kind = Kind::Object;
        v.object = std::move(obj);
        return v;
    }

    bool operator==(const AtomValue& other) const {
        if (kind != other.kind) return false;
        return kind == Kind::Scalar ? (scalar == other.scalar) : (object == other.object);
    }
    bool operator!=(const AtomValue& other) const { return !(*this == other); }
};

kaiwu::base::Json to_json(const AtomValue& v);
template <> AtomValue from_json<AtomValue>(const kaiwu::base::Json& j);

// Epistemic types

enum class EpistemicOrigin {
    Observed,
    Inferred,
    Hypothesis,
    Unknown,
};

enum class EpistemicValidation {
    Unknown,
    Pending,
    Verified,
    Falsified,
};

enum class RuleVerdict {
    Pass,
    Fail,
    Unknown,
    NotApplicable,
};

enum class AdmissionStatus {
    Blocked,
    Provisional,
    ReleaseReady,
};

enum class FalsificationTarget {
    ImplementationConformance,
    RuleApplicability,
    EmpiricalRuleClaim,
    EvaluatorBehavior,
    InputAssumption,
};

enum class AssumptionCategory {
    UnobservedInteractionPayload,
    InferredTokenValue,
    PlaceholderAsset,
    ScopeBoundary,
    DegradationFallback,
};

enum class AssumptionStatus {
    Open,
    Confirmed,
};

std::string_view to_string(EpistemicOrigin v);
std::string_view to_string(EpistemicValidation v);
std::string_view to_string(RuleVerdict v);
std::string_view to_string(AdmissionStatus v);
std::string_view to_string(FalsificationTarget v);
std::string_view to_string(AssumptionCategory v);
std::string_view to_string(AssumptionStatus v);

kaiwu::base::Json to_json(EpistemicOrigin v);
kaiwu::base::Json to_json(EpistemicValidation v);
kaiwu::base::Json to_json(RuleVerdict v);
kaiwu::base::Json to_json(AdmissionStatus v);
kaiwu::base::Json to_json(FalsificationTarget v);
kaiwu::base::Json to_json(AssumptionCategory v);
kaiwu::base::Json to_json(AssumptionStatus v);

template <> EpistemicOrigin from_json<EpistemicOrigin>(const kaiwu::base::Json& j);
template <> EpistemicValidation from_json<EpistemicValidation>(const kaiwu::base::Json& j);
template <> RuleVerdict from_json<RuleVerdict>(const kaiwu::base::Json& j);
template <> AdmissionStatus from_json<AdmissionStatus>(const kaiwu::base::Json& j);
template <> FalsificationTarget from_json<FalsificationTarget>(const kaiwu::base::Json& j);
template <> AssumptionCategory from_json<AssumptionCategory>(const kaiwu::base::Json& j);
template <> AssumptionStatus from_json<AssumptionStatus>(const kaiwu::base::Json& j);

struct EpistemicLineage {
    std::vector<std::string> source_refs;
    std::vector<std::string> parent_refs;
    std::string operator_ref;
    std::vector<std::string> rule_rev_refs;
    std::string base_snapshot_rev;
    Extensions extensions;

    bool operator==(const EpistemicLineage& other) const = default;
};

struct EpistemicState {
    EpistemicOrigin origin = EpistemicOrigin::Unknown;
    EpistemicValidation validation = EpistemicValidation::Unknown;
    EpistemicLineage lineage;
    Extensions extensions;

    bool operator==(const EpistemicState& other) const = default;
};

struct AssumptionRecord {
    std::string assumption_id;
    std::string eu_id;
    std::string title;
    AssumptionCategory category = AssumptionCategory::ScopeBoundary;
    std::string assumed_value;
    std::string evidence_gap;
    std::string bound_rule_id;
    AssumptionStatus status = AssumptionStatus::Open;
    std::optional<std::string> confirmed_at; // Required key in JSON, nullable
    std::string bound_snapshot_rev;
    Extensions extensions;

    bool operator==(const AssumptionRecord& other) const = default;
};

kaiwu::base::Json to_json(const EpistemicLineage& v);
kaiwu::base::Json to_json(const EpistemicState& v);
kaiwu::base::Json to_json(const AssumptionRecord& v);

template <> EpistemicLineage from_json<EpistemicLineage>(const kaiwu::base::Json& j);
template <> EpistemicState from_json<EpistemicState>(const kaiwu::base::Json& j);
template <> AssumptionRecord from_json<AssumptionRecord>(const kaiwu::base::Json& j);

} // namespace kaiwu::contracts
