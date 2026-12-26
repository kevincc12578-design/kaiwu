#pragma once

#include "base/json.hpp"
#include "contracts/v37.hpp"

#include <array>
#include <cstdint>
#include <filesystem>
#include <functional>
#include <map>
#include <optional>
#include <set>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::knowledge {

namespace v37 = kaiwu::contracts::v37;

// ============================================================================
// 1. ledger (K01): Append-only incident ledger with fingerprint clustering
// ============================================================================
namespace ledger {

enum class Error {
    Reuse,
    Evidence,
    Denied,
    Invalid,
    History,
    Io,
    Json,
};

const char* error_code(Error e) noexcept;

template <typename T = void>
class LedgerResult {
public:
    static LedgerResult ok(T val) {
        LedgerResult r;
        r.val_.emplace(std::move(val));
        return r;
    }
    static LedgerResult err(Error e) noexcept {
        LedgerResult r;
        r.err_ = e;
        return r;
    }
    bool is_ok() const noexcept { return val_.has_value(); }
    bool is_err() const noexcept { return !val_.has_value(); }
    explicit operator bool() const noexcept { return is_ok(); }
    T& value() { return *val_; }
    const T& value() const { return *val_; }
    Error error() const noexcept { return err_; }

private:
    std::optional<T> val_;
    Error err_ = Error::Invalid;
};

template <>
class LedgerResult<void> {
public:
    static LedgerResult ok() noexcept {
        LedgerResult r;
        r.ok_ = true;
        return r;
    }
    static LedgerResult err(Error e) noexcept {
        LedgerResult r;
        r.ok_ = false;
        r.err_ = e;
        return r;
    }
    bool is_ok() const noexcept { return ok_; }
    bool is_err() const noexcept { return !ok_; }
    explicit operator bool() const noexcept { return ok_; }
    Error error() const noexcept { return err_; }

private:
    bool ok_ = false;
    Error err_ = Error::Invalid;
};

enum class State {
    Open,
    Triaged,
    Resolved,
    Closed,
    Reopened,
};

enum class Cause {
    Unresolved,
    Code,
    Env,
    Conflict,
    Knowledge,
    Preference,
};

std::string_view to_string(State s);
std::string_view to_string(Cause c);
kaiwu::base::Json to_json(State s);
kaiwu::base::Json to_json(Cause c);
std::optional<State> state_from_string(std::string_view s);
std::optional<Cause> cause_from_string(std::string_view s);

struct Incident {
    std::string event_id;
    std::optional<std::string> previous_event_id;
    std::string issue_id;
    std::string at;
    std::string actor;
    uint64_t project_rev = 0;
    std::string pin_hash;
    std::string scope;
    std::string domain;
    std::string object_ref;
    std::optional<std::array<uint64_t, 2>> span_us;
    std::string environment_hash;
    std::string evidence_ref;
    std::string expected;
    std::string actual;
    std::vector<std::string> steps;
    std::string assertion_id;
    Cause cause_class = Cause::Unresolved;
    std::string owner;
    std::optional<std::string> fix_ref;
    std::optional<std::string> replay_ref;
    std::optional<std::string> rule_ref;
    std::string fingerprint;
    State state = State::Open;

    bool operator==(const Incident& other) const = default;
};

struct Pattern {
    std::string code;
    std::string version_family;
    std::string unit;
    uint64_t threshold = 0;

    std::string fingerprint(const Incident& e) const;
    bool operator==(const Pattern& other) const = default;
};

struct Redacted {
    State state = State::Open;
    Cause cause_class = Cause::Unresolved;

    bool operator==(const Redacted& other) const = default;
};

struct Record {
    Incident incident;
    Pattern pattern;

    Redacted redacted() const noexcept {
        return Redacted{incident.state, incident.cause_class};
    }
    LedgerResult<void> validate() const;
    bool operator==(const Record& other) const = default;
};

kaiwu::base::Json to_json(const Incident& v);
kaiwu::base::Json to_json(const Pattern& v);
kaiwu::base::Json to_json(const Redacted& v);
kaiwu::base::Json to_json(const Record& v);

LedgerResult<Incident> incident_from_json(const kaiwu::base::Json& j);
LedgerResult<Pattern> pattern_from_json(const kaiwu::base::Json& j);
LedgerResult<Record> record_from_json(const kaiwu::base::Json& j);

// Returns true if row should be appended, false if exact idempotent retry.
LedgerResult<bool> check_append(const std::vector<Record>& rows, const Record& row);

class Ledger {
public:
    static LedgerResult<Ledger> open(std::filesystem::path root);

    LedgerResult<std::vector<Record>> records() const;
    LedgerResult<std::vector<Record>> cluster(
        std::string_view scope,
        std::string_view fingerprint) const;
    LedgerResult<bool> append(const Record& row) const;

    std::filesystem::path entry_path(size_t n) const;
    const std::filesystem::path& root() const noexcept { return root_; }

private:
    explicit Ledger(std::filesystem::path root) : root_(std::move(root)) {}
    std::filesystem::path root_;
};

} // namespace ledger

// ============================================================================
// 2. triage (I17 / K03): Incident attribution and routing
// ============================================================================
namespace triage {

struct Access {
    std::string_view actor;
    std::string_view scope;
    std::function<bool(std::string_view)> allows_evidence;
};

struct Request {
    std::string event_id;
    std::string previous_event_id;
    std::string at;
    ledger::Cause cause_class = ledger::Cause::Unresolved;
    std::string owner;
    std::string evidence_ref;

    bool operator==(const Request& other) const = default;
};

enum class Route {
    AwaitAttribution,
    CodeRegression,
    EnvironmentRepair,
    HumanClarification,
    DeidentifySample,
    ScopedPreference,
};

enum class RuleState {
    Undetermined,
    NoPromotion,
    CodeFixRequired,
    KnowledgeGap,
};

struct Status {
    ledger::State state = ledger::State::Open;
    ledger::Cause cause_class = ledger::Cause::Unresolved;
    Route route = Route::AwaitAttribution;
    RuleState rule_state = RuleState::Undetermined;

    bool operator==(const Status& other) const = default;
};

std::string_view to_string(Route r);
std::string_view to_string(RuleState r);
kaiwu::base::Json to_json(Route r);
kaiwu::base::Json to_json(RuleState r);
kaiwu::base::Json to_json(const Request& r);
kaiwu::base::Json to_json(const Status& s);
ledger::LedgerResult<Request> request_from_json(const kaiwu::base::Json& j);

ledger::LedgerResult<std::optional<ledger::Record>> plan(
    const std::vector<ledger::Record>& history,
    const Access& access,
    const Request& request);

ledger::LedgerResult<Status> status(
    const std::vector<ledger::Record>& history,
    const Access& access,
    std::string_view issue_id);

} // namespace triage

// ============================================================================
// 3. repro (K06): De-identified minimal reproducer extraction & replay
// ============================================================================
namespace repro {

inline constexpr std::string_view ANCHOR = "TEXT_ANCHOR_ON_BOARD";
inline constexpr std::string_view ACCENT = "DATE_ACCENT_SYNC";

enum class Error {
    Denied,
    Stale,
    Invalid,
    PrivateOnly,
    NotReproduced,
    InvalidSample,
};

const char* error_code(Error e) noexcept;

enum class Failure {
    Left,
    Right,
    Above,
    Below,
    Early,
    Late,
};

std::string_view failure_assertion(Failure f) noexcept;
std::string_view failure_name(Failure f) noexcept;

template <typename T>
struct ReproResult {
    std::optional<T> val;
    Error err = Error::Invalid;

    static ReproResult ok(T v) { return ReproResult{std::move(v), Error::Invalid}; }
    static ReproResult fail(Error e) { return ReproResult{std::nullopt, e}; }
    bool is_ok() const noexcept { return val.has_value(); }
    bool is_err() const noexcept { return !val.has_value(); }
    explicit operator bool() const noexcept { return is_ok(); }
    T& value() { return *val; }
    const T& value() const { return *val; }
    Error error() const noexcept { return err; }
};

ReproResult<Failure> replay(std::string_view bytes);

ReproResult<std::vector<uint8_t>> extract(
    const v37::Scope& scope,
    const v37::Project& project,
    const std::vector<ledger::Record>& rows,
    std::string_view triaged_event,
    const std::function<bool(const ledger::Record&)>& permit_local_repro);

} // namespace repro

// ============================================================================
// 4. query (K04): Scoped read-only knowledge search with ephemeral index
// ============================================================================
namespace query {

struct Request {
    v37::Id object_id;
    std::string text;

    bool operator==(const Request& other) const = default;
};

v37::Result<void> validate_request(const Request& req, const v37::Scope& scope);
kaiwu::base::Json to_json(const Request& req);
v37::Result<Request> request_from_json(const kaiwu::base::Json& j);

struct Snapshot {
    const v37::Project* project = nullptr;
    const v37::KnowledgePin* pin = nullptr;
    const std::vector<v37::KnowledgeClaim>* claims = nullptr;
};

struct Facts {
    std::optional<std::string_view> font;
    std::optional<std::string_view> channel;
    std::optional<std::string_view> model;
};

struct Entry {
    enum class SourceKind { Claim, Incident };

    std::string_view project;
    std::string_view target;
    std::string_view purpose;
    SourceKind source_kind = SourceKind::Claim;
    const v37::KnowledgeClaim* claim = nullptr;
    const ledger::Record* incident = nullptr;
    Facts requires_facts;
    std::string_view text;
    std::vector<std::string_view> tags;

    static Entry from_claim(
        std::string_view project,
        std::string_view target,
        std::string_view purpose,
        const v37::KnowledgeClaim* claim,
        Facts requires_facts,
        std::string_view text,
        std::vector<std::string_view> tags = {}) {
        Entry e;
        e.project = project;
        e.target = target;
        e.purpose = purpose;
        e.source_kind = SourceKind::Claim;
        e.claim = claim;
        e.requires_facts = requires_facts;
        e.text = text;
        e.tags = std::move(tags);
        return e;
    }

    static Entry from_incident(
        std::string_view project,
        std::string_view target,
        std::string_view purpose,
        const ledger::Record* incident,
        Facts requires_facts,
        std::string_view text,
        std::vector<std::string_view> tags = {}) {
        Entry e;
        e.project = project;
        e.target = target;
        e.purpose = purpose;
        e.source_kind = SourceKind::Incident;
        e.incident = incident;
        e.requires_facts = requires_facts;
        e.text = text;
        e.tags = std::move(tags);
        return e;
    }
};

struct Access {
    const v37::Scope* scope = nullptr;
    const v37::Time* now = nullptr;
    v37::Nat epoch;
    const v37::Id* object = nullptr;
    const v37::Id* purpose = nullptr;
    std::string_view family;
    Facts facts;
    std::function<bool(const Entry&)> permits;
    std::function<std::optional<bool>(const v37::Hash&)> condition;
};

enum class Pending {
    Font,
    Channel,
    Model,
    Condition,
    Exception,
};

struct Citation {
    enum class Type { Claim, Incident };
    Type type = Type::Claim;

    // Claim fields
    v37::Id claim_id;
    v37::Nat version;
    v37::ClaimKind kind = v37::ClaimKind::Hint;
    v37::UseMode mode = v37::UseMode::Hint;

    // Incident fields
    std::string issue_id;
    std::string event_id;
    ledger::State state = ledger::State::Open;

    bool operator==(const Citation& other) const = default;
};

enum class Reason {
    Object,
    SimilarObject,
    Tag,
    FullText,
};

struct Hit {
    Citation citation;
    std::vector<Reason> reasons;
    std::vector<Pending> pending;

    bool operator==(const Hit& other) const = default;
};

struct Results {
    std::vector<Hit> ranked;
    std::vector<Hit> premises;

    std::vector<Hit> display(bool expanded) const {
        if (expanded || ranked.size() <= 3) {
            return ranked;
        }
        return std::vector<Hit>(ranked.begin(), ranked.begin() + 3);
    }
};

std::string_view to_string(Pending p);
std::string_view to_string(Reason r);
kaiwu::base::Json to_json(Pending p);
kaiwu::base::Json to_json(Reason r);
kaiwu::base::Json to_json(const Citation& c);
kaiwu::base::Json to_json(const Hit& h);

v37::Result<Results> search(
    const Snapshot& s,
    const Access& a,
    const std::vector<Entry>& entries,
    const Request& q);

} // namespace query

// ============================================================================
// 5. replay (K08): Red/green regression verification & human closure journal
// ============================================================================
namespace replay {

struct Snapshot {
    const v37::Project* project = nullptr;
    const v37::Scope* scope = nullptr;
};

struct Case {
    const std::vector<ledger::Record>* rows = nullptr;
    size_t rows_len = 0; // If 0 and rows != nullptr, use full rows->size() unless prefix_set is true
    bool use_prefix = false;
    Snapshot source;
    std::optional<Snapshot> rejection;
    Snapshot head;
    std::function<bool(const ledger::Record&)> permit;

    size_t count() const noexcept {
        if (!rows) return 0;
        return use_prefix ? rows_len : rows->size();
    }
};

struct Stamp {
    std::string actor;
    std::string at;
    std::string evidence;

    bool operator==(const Stamp& other) const = default;
};

struct Fix {
    std::string triage;
    Stamp stamp;
    uint64_t revision = 0;
    std::string source_hash;
    std::string head_hash;
    std::string old_failure;
    std::string sample_hash;

    v37::Result<std::string> id() const;
    bool operator==(const Fix& other) const = default;
};

struct Report {
    std::string fix_ref;
    Stamp stamp;
    bool positive_passed = false;
    std::string negative_failure;

    v37::Result<std::string> id() const;
    bool operator==(const Report& other) const = default;
};

struct Journal {
    std::vector<Fix> fixes;
    std::vector<Report> reports;

    v37::Result<std::string> submit(
        const Case& c,
        std::string_view triage,
        Stamp stamp);

    v37::Result<std::pair<Report, std::optional<ledger::Record>>> retest(
        const Case& c,
        std::string_view fix_id,
        Stamp stamp);

    v37::Result<ledger::Record> close(
        const Case& c,
        std::string_view resolved_event,
        Stamp signer,
        const std::function<bool(const ledger::Record&, const Stamp&)>& approved) const;

    bool operator==(const Journal& other) const = default;
};

kaiwu::base::Json to_json(const Stamp& s);
kaiwu::base::Json to_json(const Fix& f);
kaiwu::base::Json to_json(const Report& r);
kaiwu::base::Json to_json(const Journal& j);

v37::Result<Stamp> stamp_from_json(const kaiwu::base::Json& j);
v37::Result<Fix> fix_from_json(const kaiwu::base::Json& j);
v37::Result<Report> report_from_json(const kaiwu::base::Json& j);
v37::Result<Journal> journal_from_json(const kaiwu::base::Json& j);

v37::Result<std::optional<ledger::Record>> reopen(
    const std::vector<ledger::Record>& rows,
    std::string_view closed_event,
    std::string_view occurrence_event,
    std::string_view project,
    const std::function<bool(const ledger::Record&)>& permit);

} // namespace replay

// ============================================================================
// 6. candidates (K07): Shadow candidate cards, differential probes & store
// ============================================================================
namespace candidates {

struct Request {
    v37::Id event_id;
    v37::UseMode mode = v37::UseMode::Hint;

    bool operator==(const Request& other) const = default;
};

struct Operation {
    enum class Kind { Trial, Withdraw };
    Kind kind = Kind::Trial;
    Request trial;
    v37::Id withdraw_event;

    static Operation make_trial(Request r) {
        Operation o;
        o.kind = Kind::Trial;
        o.trial = std::move(r);
        return o;
    }
    static Operation make_withdraw(v37::Id event_id) {
        Operation o;
        o.kind = Kind::Withdraw;
        o.withdraw_event = std::move(event_id);
        return o;
    }
    bool operator==(const Operation& other) const = default;
};

struct Change {
    v37::Nat sequence;
    v37::Nat epoch;
    Operation operation;

    v37::Result<void> validate(const v37::Scope& scope) const;
    bool operator==(const Change& other) const = default;
};

struct Right {
    enum class Kind { Read, Trial, Withdraw };
    Kind kind = Kind::Read;
    v37::UseMode mode = v37::UseMode::Hint;

    static Right read() noexcept { return Right{Kind::Read, v37::UseMode::Hint}; }
    static Right trial(v37::UseMode m) noexcept { return Right{Kind::Trial, m}; }
    static Right withdraw() noexcept { return Right{Kind::Withdraw, v37::UseMode::Hint}; }

    bool operator==(const Right& other) const = default;
};

struct Access {
    const v37::Scope* scope = nullptr;
    const v37::Id* actor = nullptr;
    v37::Nat epoch;
    const v37::Time* now = nullptr;
    query::Snapshot snapshot;
    const std::vector<ledger::Record>* rows = nullptr;
    size_t rows_len = 0;
    bool use_prefix = false;
    std::function<bool(Right, const ledger::Record&)> permit;

    size_t row_count() const noexcept {
        if (!rows) return 0;
        return use_prefix ? rows_len : rows->size();
    }
};

struct Rule {
    std::string when;
    std::string assertion;
    std::string exception;

    bool operator==(const Rule& other) const = default;
};

struct Probe {
    enum class Kind { Text, Accent };
    Kind kind = Kind::Text;
    // Text fields
    std::array<int64_t, 2> board_px{0, 0};
    std::array<int64_t, 2> anchor_px{0, 0};
    bool visible = false;
    // Accent fields
    int64_t marker_us = 0;
    int64_t accent_us = 0;
    bool designated = false;

    static Probe make_text(std::array<int64_t, 2> board, std::array<int64_t, 2> anchor, bool vis) {
        Probe p;
        p.kind = Kind::Text;
        p.board_px = board;
        p.anchor_px = anchor;
        p.visible = vis;
        return p;
    }
    static Probe make_accent(int64_t marker, int64_t accent, bool des) {
        Probe p;
        p.kind = Kind::Accent;
        p.marker_us = marker;
        p.accent_us = accent;
        p.designated = des;
        return p;
    }

    bool operator==(const Probe& other) const = default;
};

enum class Case {
    Positive,
    Negative,
    Exception,
};

enum class Observation {
    Unbound,
    Exempt,
    Hint,
    Pass,
    Fail,
};

struct Delta {
    Case case_kind = Case::Positive;
    Probe probe;
    Observation before = Observation::Unbound;
    Observation after = Observation::Unbound;
    bool changed = false;

    bool operator==(const Delta& other) const = default;
};

struct Card {
    v37::KnowledgeClaim claim;
    Rule rule;
    std::string sample;
    v37::KnowledgePin shadow_pin;
    v37::Hash shadow_hash;
    std::array<Delta, 3> differences;

    bool operator==(const Card& other) const = default;
};

struct Head {
    v37::Nat sequence;
    v37::Hash sha256;

    bool operator==(const Head& other) const = default;
};

struct Receipt {
    v37::Nat sequence;
    v37::Id claim_id;
    bool withdrawn = false;

    bool operator==(const Receipt& other) const = default;
};

struct View {
    Card card;
    bool withdrawn = false;
};

struct GrantKeys {
    std::string claim;
    std::string edge;
    std::string pin;
    v37::Id origin;
    std::array<v37::Id, 2> evidence;
};

std::string_view to_string(Case c);
std::string_view to_string(Observation o);
kaiwu::base::Json to_json(Case c);
kaiwu::base::Json to_json(Observation o);
kaiwu::base::Json to_json(const Request& r);
kaiwu::base::Json to_json(const Operation& o);
kaiwu::base::Json to_json(const Change& c);
kaiwu::base::Json to_json(const Rule& r);
kaiwu::base::Json to_json(const Probe& p);
kaiwu::base::Json to_json(const Delta& d);
kaiwu::base::Json to_json(const Card& c);
kaiwu::base::Json to_json(const Head& h);
kaiwu::base::Json to_json(const Receipt& r);
kaiwu::base::Json to_json(const View& v);

v37::Result<Request> request_from_json(const kaiwu::base::Json& j);
v37::Result<Operation> operation_from_json(const kaiwu::base::Json& j);
v37::Result<Change> change_from_json(const kaiwu::base::Json& j);
v37::Result<Rule> rule_from_json(const kaiwu::base::Json& j);
v37::Result<Probe> probe_from_json(const kaiwu::base::Json& j);
v37::Result<Delta> delta_from_json(const kaiwu::base::Json& j);
v37::Result<Card> card_from_json(const kaiwu::base::Json& j);
v37::Result<Head> head_from_json(const kaiwu::base::Json& j);
v37::Result<Receipt> receipt_from_json(const kaiwu::base::Json& j);

v37::Result<GrantKeys> preview(const Access& a, const Request& r);
v37::Result<Card> trial(const Access& a, const Request& r);
v37::Result<std::pair<Head, Receipt>> stage(
    const std::filesystem::path& root,
    const Head* head,
    const Access& a,
    const v37::Command& cmd,
    const Change& change);
v37::Result<View> read(
    const std::filesystem::path& root,
    const Head& head,
    const Access& a,
    const v37::Id& claim_id);

// Shared shadow differential helpers also used by holdout (K09).
v37::Result<std::pair<Rule, std::array<Probe, 3>>> shadow_examples(std::string_view bytes);
v37::Result<std::array<Delta, 3>> shadow_compare(
    const v37::Id& object,
    const v37::KnowledgeClaim& claim,
    const std::array<Probe, 3>& probes,
    const v37::KnowledgePin& base_pin,
    const std::vector<v37::KnowledgeClaim>& base_claims,
    const v37::KnowledgePin& fork_pin,
    const std::vector<v37::KnowledgeClaim>& fork_claims);

} // namespace candidates

// ============================================================================
// 7. holdout (K09): Independent holdout study & evaluation
// ============================================================================
namespace holdout {

using Observation = candidates::Observation;
using Probe = candidates::Probe;

enum class Group {
    OldPositive,
    Original,
    Unseen,
    OtherChannel,
};

enum class Label {
    Allow,
    Block,
    Unreviewed,
};

struct Lineage {
    v37::Id project;
    v37::Id master;
    v37::Id customer;
    v37::Id character_family;
    v37::Id channel;

    bool operator==(const Lineage& other) const = default;
};

struct Sample {
    v37::Hash content;
    Lineage lineage;
    Group group = Group::Unseen;
    bool synthetic = false;
    Label label = Label::Unreviewed;
    Probe probe;

    bool operator==(const Sample& other) const = default;
};

struct Batch {
    std::vector<Lineage> development;
    std::vector<Sample> samples;
};

struct Counts {
    size_t positives = 0;
    size_t negatives = 0;
    size_t missed = 0;
    size_t false_blocks = 0;
    size_t unreviewed = 0;

    std::optional<double> miss_rate() const noexcept;
    std::optional<double> false_block_rate() const noexcept;
};

struct Comparison {
    Counts baseline;
    Counts candidate;
    size_t regressions = 0;
};

struct Summary {
    Comparison total;
    std::map<Group, Comparison> by_group;
    std::map<std::string, Comparison> by_master;
    std::map<std::string, Comparison> by_project;
    std::map<std::string, Comparison> by_channel;
    std::set<std::string> unseen_masters;
    size_t unseen_positives = 0;
    size_t unseen_negatives = 0;
};

struct Row {
    v37::Hash content;
    Lineage lineage;
    Group group = Group::Unseen;
    bool synthetic = false;
    Label label = Label::Unreviewed;
    Observation baseline = Observation::Unbound;
    Observation candidate = Observation::Unbound;
    bool regression = false;
};

struct Review {
    v37::Hash roster;
    v37::Hash baseline;
    v37::Hash candidate;
    v37::Id domain;
    v37::Hash engine;
    v37::Hash validator;
    std::string replay;
    Summary real;
    Summary synthetic;
    std::vector<Row> rows;
    std::vector<std::string> blockers;
};

struct Study {
    std::filesystem::path root;
    const candidates::Head* head = nullptr;
    const candidates::Access* access = nullptr;
    const v37::Id* claim = nullptr;
    const replay::Case* case_ref = nullptr;
    const replay::Stamp* fix_stamp = nullptr;
    const replay::Report* report = nullptr;
    const ledger::Record* resolution = nullptr;
    std::function<bool(const v37::Hash&)> authorize;

    v37::Result<v37::Hash> roster_key(const Batch& batch) const;
    v37::Result<Review> evaluate(const Batch& batch) const;
    v37::Result<Review> recheck(const Batch& batch, std::string_view saved) const;
};

std::string_view to_string(Group g);
std::string_view to_string(Label l);
kaiwu::base::Json to_json(Group g);
kaiwu::base::Json to_json(Label l);
kaiwu::base::Json to_json(const Lineage& l);
kaiwu::base::Json to_json(const Sample& s);
kaiwu::base::Json to_json(const Batch& b);
kaiwu::base::Json to_json(const Counts& c);
kaiwu::base::Json to_json(const Comparison& c);
kaiwu::base::Json to_json(const Summary& s);
kaiwu::base::Json to_json(const Row& r);
kaiwu::base::Json to_json(const Review& r);

} // namespace holdout

// ============================================================================
// 8. releases (I18 / K10): Reviewable release manifest entry evaluation
// ============================================================================
namespace releases {

struct Reviewer {
    v37::Id principal;
    v37::Id reference;

    v37::Result<void> check(
        const v37::Scope& scope,
        const std::vector<std::string_view>& contributors) const;

    bool operator==(const Reviewer& other) const = default;
};

struct Entry {
    v37::KnowledgeClaim claim;
    candidates::Rule rule;
    v37::Hash roster;
    v37::Hash baseline;
    v37::Hash shadow;
    v37::Hash report_hash;
    std::string replay;

    bool operator==(const Entry& other) const = default;
};

kaiwu::base::Json to_json(const Reviewer& r);
kaiwu::base::Json to_json(const Entry& e);
v37::Result<Reviewer> reviewer_from_json(const kaiwu::base::Json& j);
v37::Result<Entry> entry_from_json(const kaiwu::base::Json& j);

v37::Result<std::pair<Entry, std::vector<uint8_t>>> evaluate(
    const holdout::Study& study,
    const holdout::Batch& batch,
    std::optional<std::string_view> saved,
    const Reviewer& reviewer,
    const std::vector<v37::Id>& audience);

} // namespace releases

// ============================================================================
// 9. metrics (I18 / K11): Paired field & holdout cohort statistics
// ============================================================================
namespace metrics {

struct Task {
    std::optional<uint32_t> rank;
    std::optional<bool> presented;
    std::optional<bool> adopted;
};

struct Cluster {
    v37::Time closed;
    v37::Time through;
    std::optional<v37::Time> first_reopen;
};

template <typename T>
struct Pair {
    v37::Hash key;
    std::optional<T> baseline;
    std::optional<T> candidate;
};

struct Cohort {
    v37::Id project;
    v37::Hash binding;
    v37::Hash baseline;
    v37::Hash candidate;
    releases::Reviewer reviewer;
    std::vector<Pair<Task>> tasks;
    std::vector<Pair<Cluster>> clusters;
};

v37::Result<Cohort> cohort_from_json(const kaiwu::base::Json& j);
v37::Result<kaiwu::base::Json> field(
    const Cohort* cohort,
    const v37::Time& now,
    const v37::Scope& scope);
v37::Result<kaiwu::base::Json> holdout(
    const kaiwu::base::Json& report,
    const v37::Hash& binding);

} // namespace metrics

} // namespace kaiwu::knowledge
