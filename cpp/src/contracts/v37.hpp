#pragma once

#include "base/json.hpp"
#include "contracts/contract.hpp"
#include "contracts/error.hpp"
#include "contracts/hash.hpp"

#include <array>
#include <cstdint>
#include <functional>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::contracts::v37 {

// Result<T> carrying a static error code string (e.g. "INVALID_WIRE", "DENIED", "STALE_BASE").
template <typename T = void>
class Result {
public:
    static Result ok(T val) {
        Result r;
        r.value_.emplace(std::move(val));
        return r;
    }

    static Result err(const char* code) {
        Result r;
        r.error_ = code ? code : "INVALID_WIRE";
        return r;
    }

    bool is_ok() const noexcept { return value_.has_value(); }
    bool is_err() const noexcept { return !value_.has_value(); }
    explicit operator bool() const noexcept { return is_ok(); }

    T& value() {
        if (!value_) throw std::runtime_error(error_);
        return *value_;
    }
    const T& value() const {
        if (!value_) throw std::runtime_error(error_);
        return *value_;
    }

    const char* error() const noexcept { return error_; }

private:
    std::optional<T> value_;
    const char* error_ = "";
};

template <>
class Result<void> {
public:
    static Result ok() noexcept {
        Result r;
        r.ok_ = true;
        return r;
    }

    static Result err(const char* code) noexcept {
        Result r;
        r.ok_ = false;
        r.error_ = code ? code : "INVALID_WIRE";
        return r;
    }

    bool is_ok() const noexcept { return ok_; }
    bool is_err() const noexcept { return !ok_; }
    explicit operator bool() const noexcept { return ok_; }
    const char* error() const noexcept { return error_; }

private:
    bool ok_ = false;
    const char* error_ = "";
};

enum class Purpose {
    Origin,
    License,
    Permission,
    Decision,
    Evidence,
    Approval,
    Review,
    KnowledgeClaim,
    KnowledgeUse,
    KnowledgePin,
};

std::string_view purpose_name(Purpose p);

struct Scope {
    std::string project_id;
    uint64_t revision = 0;
    std::function<bool(Purpose, std::string_view)> authorize;
    const EUContractGraph* eu = nullptr;
};

// Strongly typed wire primitives

struct Id {
    std::string value;
    bool operator==(const Id& other) const = default;
    bool operator<(const Id& other) const { return value < other.value; }
};

struct Hash {
    std::string value;
    bool operator==(const Hash& other) const = default;
    bool operator<(const Hash& other) const { return value < other.value; }
};

struct Time {
    std::string value;
    bool operator==(const Time& other) const = default;
    bool operator<(const Time& other) const { return value < other.value; }
};

struct Nat {
    uint64_t value = 0;
    bool operator==(const Nat& other) const = default;
    bool operator<(const Nat& other) const { return value < other.value; }
    bool operator<=(const Nat& other) const { return value <= other.value; }
    bool operator>(const Nat& other) const { return value > other.value; }
    bool operator>=(const Nat& other) const { return value >= other.value; }
};

using Rev = Nat;

// Core v3.7 enumerations

enum class ClaimKind { Hint, Conditional, Refutes };
enum class ClaimStatus { Candidate, UnderReview, Published, Revoked };
enum class UseMode { Hint, Premise };
enum class Version { V37 };
enum class Branch { GraphicDesign };
enum class GraphicDomain { Graphic };
enum class Medium { Video, Audio, Image, Text };
enum class FindingKind { Observed, Inferred, Conflict, Confirmed };
enum class Unit { Px, Mm };
enum class LayerKind { Group, Text, Path, Bitmap, Mask, Character, Spatial };
enum class Clock { Audio, Monotonic, Offline };
enum class Interpolation { Step, Linear, Cubic, Spring, Smoothstep };
enum class OnReduce { Still, Hide, Essential };
enum class MarkerSource { Manual, Audio, Video };
enum class Action {
    Propose,
    Commit,
    Verify,
    RequestExport,
    MediaAnalyze,
    ImageGenerate,
    LogIncident,
    Replay,
    QueryKnowledge,
};
enum class Status { Ok, Pending, Rejected };
enum class JobState {
    Draft,
    Authorized,
    Queued,
    Sent,
    Reconcile,
    Received,
    Checked,
    Adopted,
    Quarantined,
    Cancelled,
    Failed,
};
enum class Verdict { Pass, Fail, Unknown, NotApplicable };

std::string_view to_string(ClaimKind v);
std::string_view to_string(ClaimStatus v);
std::string_view to_string(UseMode v);
std::string_view to_string(Version v);
std::string_view to_string(Branch v);
std::string_view to_string(GraphicDomain v);
std::string_view to_string(Medium v);
std::string_view to_string(FindingKind v);
std::string_view to_string(Unit v);
std::string_view to_string(LayerKind v);
std::string_view to_string(Clock v);
std::string_view to_string(Interpolation v);
std::string_view to_string(OnReduce v);
std::string_view to_string(MarkerSource v);
std::string_view to_string(Action v);
std::string_view to_string(Status v);
std::string_view to_string(JobState v);
std::string_view to_string(Verdict v);

// Core v3.7 strict records (all deny_unknown_fields on wire)

struct KnowledgeClaim {
    Id id;
    Nat version;
    Id domain;
    Id owner;
    Id scope;
    std::vector<Id> audience;
    Time valid_from;
    ClaimKind kind = ClaimKind::Hint;
    Hash when;
    Hash assertion;
    std::vector<Hash> exceptions;
    std::vector<Id> source_refs;
    std::vector<Id> positive_refs;
    std::vector<Id> negative_refs;
    ClaimStatus status = ClaimStatus::Candidate;
    std::optional<Time> valid_to;
    std::optional<Id> reviewed_by;
    std::optional<Id> review_ref;
    std::optional<Id> supersedes;
    std::optional<Time> revoked_at;

    bool operator==(const KnowledgeClaim& other) const = default;
};

struct KnowledgeUse {
    Id claim_id;
    Nat version;
    Id object_id;
    UseMode mode = UseMode::Hint;

    bool operator==(const KnowledgeUse& other) const = default;
};

struct KnowledgePin {
    Rev project_rev;
    Hash input_root;
    Hash kb_root;
    Hash rule_set_hash;
    Hash engine_hash;
    Hash validator_hash;
    Hash font_set_hash;
    Hash compiler_hash;
    Hash asset_root;
    Nat epoch;
    Hash manifest_hash;
    std::vector<KnowledgeUse> uses;
    std::optional<Hash> parent_pin;

    bool operator==(const KnowledgePin& other) const = default;
};

struct Identity {
    Id project_id;
    Rev revision;
    Version schema_version = Version::V37;
    Hash input_root;

    bool operator==(const Identity& other) const = default;
};

struct Asset {
    Id id;
    Hash sha256;
    Nat bytes;
    std::string mime;
    Id source_ref;
    Id license_ref;
    std::vector<Id> scope;
    std::optional<Time> retention_until;

    bool operator==(const Asset& other) const = default;
};

struct Source {
    Id id;
    Id asset_id;
    Medium track = Medium::Video;
    Id permission_ref;
    std::optional<std::array<Nat, 2>> span_us;
    std::optional<std::array<double, 4>> region;

    bool operator==(const Source& other) const = default;
};

struct Finding {
    Id id;
    Id target;
    std::vector<Id> source_ids;
    FindingKind kind = FindingKind::Observed;
    std::optional<std::string> value; // Required key, nullable
    std::optional<Id> decision_ref;

    bool operator==(const Finding& other) const = default;
};

struct Board {
    Id id;
    double width = 0.0;
    double height = 0.0;
    Unit unit = Unit::Px;
    double dpi = 0.0;
    std::array<double, 4> safe{0.0, 0.0, 0.0, 0.0};
    std::array<double, 4> bleed{0.0, 0.0, 0.0, 0.0};
    std::vector<Id> layer_ids;

    bool operator==(const Board& other) const = default;
};

struct Layer {
    Id id;
    Id eu_id;
    Id board_id;
    std::optional<Id> parent_id; // Required key, nullable
    Nat order;
    LayerKind kind = LayerKind::Group;
    std::array<double, 6> matrix{1.0, 0.0, 0.0, 1.0, 0.0, 0.0};
    double opacity = 1.0;
    bool visible = true;
    bool locked = false;
    Hash payload_ref;
    std::vector<Id> asset_ids;
    std::vector<Id> business_refs;

    bool operator==(const Layer& other) const = default;
};

struct Fps {
    Nat num;
    Nat den;

    bool operator==(const Fps& other) const = default;
};

struct Key {
    Nat t;
    double v = 0.0;
    std::optional<std::array<double, 2>> in_tangent;  // JSON key "in"
    std::optional<std::array<double, 2>> out_tangent; // JSON key "out"

    bool operator==(const Key& other) const = default;
};

struct Track {
    Id id;
    Id target;
    std::string property;
    std::vector<Key> keys;
    Id channel;
    Interpolation interpolation = Interpolation::Linear;
    OnReduce on_reduce = OnReduce::Still;
    Nat priority;

    bool operator==(const Track& other) const = default;
};

struct Marker {
    Id id;
    Nat at_us;
    MarkerSource source = MarkerSource::Manual;
    std::optional<Id> source_ref;

    bool operator==(const Marker& other) const = default;
};

struct Timeline {
    Id id;
    Nat duration_us;
    Fps fps;
    Clock clock = Clock::Offline;
    std::vector<Track> tracks;
    std::vector<Marker> markers;

    bool operator==(const Timeline& other) const = default;
};

struct Project {
    Identity identity;
    Branch branch = Branch::GraphicDesign;
    Id eu_root;
    std::vector<Asset> assets;
    std::vector<Source> sources;
    std::vector<Finding> findings;
    std::vector<Board> boards;
    std::vector<Layer> layers;
    std::vector<Timeline> timelines;
    Hash pin_hash;
    std::vector<Id> unresolved;

    bool operator==(const Project& other) const = default;
};

struct FieldBinding {
    Id id;
    Id object_id;
    Id eu_id;

    bool operator==(const FieldBinding& other) const = default;
};

namespace media_brief {
struct BriefCatalog;
} // namespace media_brief

struct GraphicProject {
    GraphicDomain rule_domain = GraphicDomain::Graphic;
    Project project;
    std::vector<FieldBinding> bindings;

    bool operator==(const GraphicProject& other) const = default;

    static Result<GraphicProject> reopen_brief(
        std::string_view raw,
        std::string_view original,
        const media_brief::BriefCatalog& catalog,
        const std::vector<FieldBinding>& bindings,
        const Scope& scope);
};

struct Command {
    Id project_id;
    Rev base_rev;
    Id request_id;
    Action action = Action::Propose;
    Hash payload_ref;
    std::optional<Id> approval_ref;

    bool operator==(const Command& other) const = default;
};

struct Operation {
    Id target;
    Hash from;
    Hash to;

    bool operator==(const Operation& other) const = default;
};

struct Draft {
    Id id;
    Id project_id;
    Rev base_rev;
    std::vector<Id> write_set;
    std::vector<Operation> ops;
    std::vector<Id> preserve;
    std::vector<Id> evidence_refs;
    std::vector<Id> open_questions;

    bool operator==(const Draft& other) const = default;
};

struct Reply {
    Id request_id;
    Rev revision;
    Status status = Status::Ok;
    std::string code;
    std::vector<Id> refs;

    bool operator==(const Reply& other) const = default;
};

struct Job {
    Id id;
    Id project_id;
    Rev base_rev;
    Id request_id;
    Hash input_hash;
    std::string provider;
    std::string model;
    Id scope_ref;
    Id budget_ref;
    JobState state = JobState::Draft;
    std::vector<Hash> output_hashes;
    std::optional<std::string> provider_id;
    std::optional<Id> usage_ref;

    bool operator==(const Job& other) const = default;
};

struct Check {
    Id id;
    Verdict verdict = Verdict::Unknown;
    std::vector<Id> evidence;
    std::string reason;

    bool operator==(const Check& other) const = default;
};

struct Proof {
    Rev revision;
    Hash pin_hash;
    Nat epoch;
    Hash output_hash;
    Hash validator_hash;
    std::vector<Check> checks;
    std::optional<Id> review_ref;

    bool operator==(const Proof& other) const = default;
};

// Serialization & strict deserialization

kaiwu::base::Json to_json(const Id& v);
kaiwu::base::Json to_json(const Hash& v);
kaiwu::base::Json to_json(const Time& v);
kaiwu::base::Json to_json(const Nat& v);
kaiwu::base::Json to_json(ClaimKind v);
kaiwu::base::Json to_json(ClaimStatus v);
kaiwu::base::Json to_json(UseMode v);
kaiwu::base::Json to_json(Version v);
kaiwu::base::Json to_json(Branch v);
kaiwu::base::Json to_json(GraphicDomain v);
kaiwu::base::Json to_json(Medium v);
kaiwu::base::Json to_json(FindingKind v);
kaiwu::base::Json to_json(Unit v);
kaiwu::base::Json to_json(LayerKind v);
kaiwu::base::Json to_json(Clock v);
kaiwu::base::Json to_json(Interpolation v);
kaiwu::base::Json to_json(OnReduce v);
kaiwu::base::Json to_json(MarkerSource v);
kaiwu::base::Json to_json(Action v);
kaiwu::base::Json to_json(Status v);
kaiwu::base::Json to_json(JobState v);
kaiwu::base::Json to_json(Verdict v);

kaiwu::base::Json to_json(const KnowledgeClaim& v);
kaiwu::base::Json to_json(const KnowledgeUse& v);
kaiwu::base::Json to_json(const KnowledgePin& v);
kaiwu::base::Json to_json(const Identity& v);
kaiwu::base::Json to_json(const Asset& v);
kaiwu::base::Json to_json(const Source& v);
kaiwu::base::Json to_json(const Finding& v);
kaiwu::base::Json to_json(const Board& v);
kaiwu::base::Json to_json(const Layer& v);
kaiwu::base::Json to_json(const Fps& v);
kaiwu::base::Json to_json(const Key& v);
kaiwu::base::Json to_json(const Track& v);
kaiwu::base::Json to_json(const Marker& v);
kaiwu::base::Json to_json(const Timeline& v);
kaiwu::base::Json to_json(const Project& v);
kaiwu::base::Json to_json(const FieldBinding& v);
kaiwu::base::Json to_json(const GraphicProject& v);
kaiwu::base::Json to_json(const Command& v);
kaiwu::base::Json to_json(const Operation& v);
kaiwu::base::Json to_json(const Draft& v);
kaiwu::base::Json to_json(const Reply& v);
kaiwu::base::Json to_json(const Job& v);
kaiwu::base::Json to_json(const Check& v);
kaiwu::base::Json to_json(const Proof& v);

template <typename T>
Result<T> from_wire_json(const kaiwu::base::Json& j);

template <typename T>
Result<void> validate(const T& v, const Scope& scope);

// Strict Studio 3.7 decode:
// 1) strict RFC 8259 JSON parse (rejecting exponent overflow like 1e400)
// 2) canonical JSON parse + canonical representation capture
// 3) strict deny_unknown_fields typed decode
// 4) re-serialize canonical equality check
// 5) semantic + authority scope validation
template <typename T>
Result<T> decode(std::string_view json, const Scope& scope) {
    std::string parse_err;
    auto strict_check = kaiwu::base::try_parse_json(json, &parse_err);
    if (!strict_check.has_value()) {
        return Result<T>::err("INVALID_WIRE");
    }
    kaiwu::base::Json raw;
    try {
        raw = kaiwu::contracts::parse_canonical_json(json);
    } catch (...) {
        return Result<T>::err("INVALID_WIRE");
    }
    std::string canonical = kaiwu::contracts::canonical_json(raw);
    auto decoded = from_wire_json<T>(raw);
    if (!decoded.is_ok()) {
        return Result<T>::err("INVALID_WIRE");
    }
    kaiwu::base::Json encoded = to_json(decoded.value());
    if (kaiwu::contracts::canonical_json(encoded) != canonical) {
        return Result<T>::err("INVALID_WIRE");
    }
    auto checked = validate(decoded.value(), scope);
    if (!checked.is_ok()) {
        return Result<T>::err(checked.error());
    }
    return decoded;
}

Result<void> successor(const Identity& previous, const Identity& next);

// Media brief (I04 / B04)
namespace media_brief {

enum class Tone { Statement, Negation, Correction, Uncertain };
enum class Decision { Pending };

std::string_view to_string(Tone v);
std::string_view to_string(Decision v);

struct BusinessField {
    Id id;
    Id object_id;
    std::optional<std::string> current;              // Required key, nullable
    std::optional<std::vector<std::string>> allowed_values; // Required key, nullable

    bool operator==(const BusinessField& other) const = default;
};

struct MediaContent {
    Id asset_id;
    Id source_id;
    Hash sha256;
    std::array<Nat, 2> span_us{Nat{0}, Nat{0}};
    Id target;
    std::string quote;
    std::optional<std::string> value; // Required key, nullable
    Tone tone = Tone::Statement;
    std::optional<std::vector<Nat>> indices;
    std::optional<std::array<double, 4>> region;

    bool operator==(const MediaContent& other) const = default;
};

struct Observation {
    Id id;
    MediaContent content;

    bool operator==(const Observation& other) const = default;
};

struct BriefRequest {
    Identity identity;
    std::vector<Observation> observations;

    bool operator==(const BriefRequest& other) const = default;
};

struct BriefReceipt {
    Id id;
    Id target;
    Id source_id;
    Id asset_id;
    Hash sha256;
    std::array<Nat, 2> span_us{Nat{0}, Nat{0}};
    bool can_suggest = false;
    std::vector<Nat> frame_pts_us;
    bool has_audio = false;
    std::optional<std::array<double, 4>> region;
    std::optional<MediaContent> opinion;

    bool operator==(const BriefReceipt& other) const = default;
};

struct BriefCatalog {
    Identity identity;
    KnowledgePin pin;
    std::vector<Asset> assets;
    std::vector<Source> sources;
    std::vector<BusinessField> fields;
    std::vector<BriefReceipt> receipts;

    bool operator==(const BriefCatalog& other) const = default;
};

struct Suggestion {
    Id id;
    Id object_id;
    std::vector<Id> source_ids;
    std::optional<std::string> current;   // Required key, nullable
    std::optional<std::string> candidate; // Required key, nullable
    Decision decision = Decision::Pending;

    bool operator==(const Suggestion& other) const = default;
};

struct MediaBrief {
    BriefRequest request;
    Hash pin_hash;
    std::vector<Source> sources;
    std::vector<Finding> findings;
    std::vector<Suggestion> suggestions;
    std::vector<Id> unresolved;

    bool operator==(const MediaBrief& other) const = default;
};

kaiwu::base::Json to_json(Tone v);
kaiwu::base::Json to_json(Decision v);
kaiwu::base::Json to_json(const BusinessField& v);
kaiwu::base::Json to_json(const MediaContent& v);
kaiwu::base::Json to_json(const Observation& v);
kaiwu::base::Json to_json(const BriefRequest& v);
kaiwu::base::Json to_json(const BriefReceipt& v);
kaiwu::base::Json to_json(const BriefCatalog& v);
kaiwu::base::Json to_json(const Suggestion& v);
kaiwu::base::Json to_json(const MediaBrief& v);

Result<MediaBrief> build(std::string_view raw, const BriefCatalog& catalog, const Scope& scope);
Result<MediaBrief> reopen(
    std::string_view saved,
    std::string_view original,
    const BriefCatalog& catalog,
    const Scope& scope);

} // namespace media_brief

// Explicit specializations of from_wire_json & validate for all 24 + 8 records and primitives
template <> Result<Id> from_wire_json<Id>(const kaiwu::base::Json& j);
template <> Result<Hash> from_wire_json<Hash>(const kaiwu::base::Json& j);
template <> Result<Time> from_wire_json<Time>(const kaiwu::base::Json& j);
template <> Result<Nat> from_wire_json<Nat>(const kaiwu::base::Json& j);
template <> Result<KnowledgeClaim> from_wire_json<KnowledgeClaim>(const kaiwu::base::Json& j);
template <> Result<KnowledgeUse> from_wire_json<KnowledgeUse>(const kaiwu::base::Json& j);
template <> Result<KnowledgePin> from_wire_json<KnowledgePin>(const kaiwu::base::Json& j);
template <> Result<Identity> from_wire_json<Identity>(const kaiwu::base::Json& j);
template <> Result<Asset> from_wire_json<Asset>(const kaiwu::base::Json& j);
template <> Result<Source> from_wire_json<Source>(const kaiwu::base::Json& j);
template <> Result<Finding> from_wire_json<Finding>(const kaiwu::base::Json& j);
template <> Result<Board> from_wire_json<Board>(const kaiwu::base::Json& j);
template <> Result<Layer> from_wire_json<Layer>(const kaiwu::base::Json& j);
template <> Result<Fps> from_wire_json<Fps>(const kaiwu::base::Json& j);
template <> Result<Key> from_wire_json<Key>(const kaiwu::base::Json& j);
template <> Result<Track> from_wire_json<Track>(const kaiwu::base::Json& j);
template <> Result<Marker> from_wire_json<Marker>(const kaiwu::base::Json& j);
template <> Result<Timeline> from_wire_json<Timeline>(const kaiwu::base::Json& j);
template <> Result<Project> from_wire_json<Project>(const kaiwu::base::Json& j);
template <> Result<FieldBinding> from_wire_json<FieldBinding>(const kaiwu::base::Json& j);
template <> Result<GraphicProject> from_wire_json<GraphicProject>(const kaiwu::base::Json& j);
template <> Result<Command> from_wire_json<Command>(const kaiwu::base::Json& j);
template <> Result<Operation> from_wire_json<Operation>(const kaiwu::base::Json& j);
template <> Result<Draft> from_wire_json<Draft>(const kaiwu::base::Json& j);
template <> Result<Reply> from_wire_json<Reply>(const kaiwu::base::Json& j);
template <> Result<Job> from_wire_json<Job>(const kaiwu::base::Json& j);
template <> Result<Check> from_wire_json<Check>(const kaiwu::base::Json& j);
template <> Result<Proof> from_wire_json<Proof>(const kaiwu::base::Json& j);

template <> Result<media_brief::BusinessField> from_wire_json<media_brief::BusinessField>(const kaiwu::base::Json& j);
template <> Result<media_brief::MediaContent> from_wire_json<media_brief::MediaContent>(const kaiwu::base::Json& j);
template <> Result<media_brief::Observation> from_wire_json<media_brief::Observation>(const kaiwu::base::Json& j);
template <> Result<media_brief::BriefRequest> from_wire_json<media_brief::BriefRequest>(const kaiwu::base::Json& j);
template <> Result<media_brief::BriefReceipt> from_wire_json<media_brief::BriefReceipt>(const kaiwu::base::Json& j);
template <> Result<media_brief::BriefCatalog> from_wire_json<media_brief::BriefCatalog>(const kaiwu::base::Json& j);
template <> Result<media_brief::Suggestion> from_wire_json<media_brief::Suggestion>(const kaiwu::base::Json& j);
template <> Result<media_brief::MediaBrief> from_wire_json<media_brief::MediaBrief>(const kaiwu::base::Json& j);

template <> Result<void> validate<Id>(const Id& v, const Scope& scope);
template <> Result<void> validate<Hash>(const Hash& v, const Scope& scope);
template <> Result<void> validate<Time>(const Time& v, const Scope& scope);
template <> Result<void> validate<Nat>(const Nat& v, const Scope& scope);
template <> Result<void> validate<KnowledgeClaim>(const KnowledgeClaim& v, const Scope& scope);
template <> Result<void> validate<KnowledgeUse>(const KnowledgeUse& v, const Scope& scope);
template <> Result<void> validate<KnowledgePin>(const KnowledgePin& v, const Scope& scope);
template <> Result<void> validate<Identity>(const Identity& v, const Scope& scope);
template <> Result<void> validate<Asset>(const Asset& v, const Scope& scope);
template <> Result<void> validate<Source>(const Source& v, const Scope& scope);
template <> Result<void> validate<Finding>(const Finding& v, const Scope& scope);
template <> Result<void> validate<Board>(const Board& v, const Scope& scope);
template <> Result<void> validate<Layer>(const Layer& v, const Scope& scope);
template <> Result<void> validate<Fps>(const Fps& v, const Scope& scope);
template <> Result<void> validate<Key>(const Key& v, const Scope& scope);
template <> Result<void> validate<Track>(const Track& v, const Scope& scope);
template <> Result<void> validate<Marker>(const Marker& v, const Scope& scope);
template <> Result<void> validate<Timeline>(const Timeline& v, const Scope& scope);
template <> Result<void> validate<Project>(const Project& v, const Scope& scope);
template <> Result<void> validate<FieldBinding>(const FieldBinding& v, const Scope& scope);
template <> Result<void> validate<GraphicProject>(const GraphicProject& v, const Scope& scope);
template <> Result<void> validate<Command>(const Command& v, const Scope& scope);
template <> Result<void> validate<Operation>(const Operation& v, const Scope& scope);
template <> Result<void> validate<Draft>(const Draft& v, const Scope& scope);
template <> Result<void> validate<Reply>(const Reply& v, const Scope& scope);
template <> Result<void> validate<Job>(const Job& v, const Scope& scope);
template <> Result<void> validate<Check>(const Check& v, const Scope& scope);
template <> Result<void> validate<Proof>(const Proof& v, const Scope& scope);

template <> Result<void> validate<media_brief::BusinessField>(const media_brief::BusinessField& v, const Scope& scope);
template <> Result<void> validate<media_brief::MediaContent>(const media_brief::MediaContent& v, const Scope& scope);
template <> Result<void> validate<media_brief::Observation>(const media_brief::Observation& v, const Scope& scope);
template <> Result<void> validate<media_brief::BriefRequest>(const media_brief::BriefRequest& v, const Scope& scope);
template <> Result<void> validate<media_brief::BriefReceipt>(const media_brief::BriefReceipt& v, const Scope& scope);
template <> Result<void> validate<media_brief::BriefCatalog>(const media_brief::BriefCatalog& v, const Scope& scope);
template <> Result<void> validate<media_brief::Suggestion>(const media_brief::Suggestion& v, const Scope& scope);
template <> Result<void> validate<media_brief::MediaBrief>(const media_brief::MediaBrief& v, const Scope& scope);

// Dynamic dispatch helper matching Rust test replay(kind, raw, scope).
Result<std::string> replay_wire_record(std::string_view kind, std::string_view raw, const Scope& scope);

} // namespace kaiwu::contracts::v37
