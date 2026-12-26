#include "knowledge/knowledge.hpp"
#include "knowledge/time_util.hpp"

#include "base/fs_util.hpp"
#include "contracts/hash.hpp"

#include <algorithm>
#include <cstdio>
#include <filesystem>

namespace kaiwu::knowledge::ledger {

namespace {

using kaiwu::base::Json;
using namespace kaiwu::knowledge::detail;

constexpr uint64_t kMaxNat = (uint64_t{1} << 53) - 1;

std::string document_hash(const Json& value) {
    return kaiwu::contracts::sha256_hex(kaiwu::contracts::canonical_json(value));
}

bool valid_id_str(const std::string& s) {
    if (trim_unicode(s).empty()) return false;
    if (utf8_char_count(s) > 128) return false;
    if (s == "." || s == "..") return false;
    if (s.find('/') != std::string::npos || s.find('\\') != std::string::npos) return false;
    if (has_control_char(s)) return false;
    return true;
}

bool read_opt_present_string(
    const kaiwu::base::JsonObject& obj,
    std::string_view key,
    std::optional<std::string>& out,
    size_t& seen_keys) {
    const Json* v = obj.get(key);
    if (!v) {
        out = std::nullopt;
        return true;
    }
    ++seen_keys;
    // Matches serde `deserialize_with = "present"`: explicit null is rejected.
    auto sv = v->try_string();
    if (!sv) return false;
    out = std::string(*sv);
    return true;
}

LedgerResult<void> check_link(const std::vector<Record>& history, const Record& row) {
    const auto& e = row.incident;
    const Record* previous = nullptr;
    for (auto it = history.rbegin(); it != history.rend(); ++it) {
        if (it->incident.issue_id == e.issue_id) {
            previous = &(*it);
            break;
        }
    }
    if (!previous) {
        if (e.state == State::Open && !e.previous_event_id.has_value()) {
            return LedgerResult<void>::ok();
        }
        return LedgerResult<void>::err(Error::History);
    }

    const auto& old = previous->incident;
    if (e.state == State::Triaged) {
        if ((old.cause_class != Cause::Unresolved && e.cause_class != old.cause_class) ||
            row.pattern != previous->pattern ||
            e.domain != old.domain ||
            e.assertion_id != old.assertion_id ||
            e.object_ref != old.object_ref ||
            e.span_us != old.span_us ||
            e.actual != old.actual ||
            e.expected != old.expected ||
            e.steps != old.steps) {
            return LedgerResult<void>::err(Error::History);
        }
    }

    bool completing_legacy = (old.state == State::Triaged &&
                              old.cause_class == Cause::Unresolved &&
                              e.state == State::Triaged &&
                              e.cause_class != Cause::Unresolved);
    bool valid_transition = completing_legacy ||
        ((old.state == State::Open || old.state == State::Reopened) && e.state == State::Triaged) ||
        (old.state == State::Triaged && e.state == State::Resolved) ||
        (old.state == State::Resolved && e.state == State::Closed) ||
        (old.state == State::Closed && e.state == State::Reopened) ||
        (old.state == State::Open && e.state == State::Open) ||
        (old.state == State::Reopened && e.state == State::Reopened);

    if (old.scope != e.scope ||
        !e.previous_event_id.has_value() ||
        *e.previous_event_id != old.event_id ||
        e.project_rev < old.project_rev ||
        !valid_transition ||
        (e.state == State::Resolved && e.project_rev == old.project_rev) ||
        (e.state == State::Closed && e.fix_ref != old.fix_ref) ||
        (e.state != State::Triaged && e.fingerprint != old.fingerprint)) {
        return LedgerResult<void>::err(Error::History);
    }
    return LedgerResult<void>::ok();
}

} // namespace

const char* error_code(Error e) noexcept {
    switch (e) {
        case Error::Reuse: return "ID_REUSE";
        case Error::Evidence: return "NEED_EVIDENCE";
        case Error::Denied: return "DENIED";
        case Error::Invalid: return "INVALID_WIRE";
        case Error::History: return "STALE_BASE";
        case Error::Io: return "STORE_IO";
        case Error::Json: return "CORRUPT_INDEX";
    }
    return "INVALID_WIRE";
}

std::string_view to_string(State s) {
    switch (s) {
        case State::Open: return "OPEN";
        case State::Triaged: return "TRIAGED";
        case State::Resolved: return "RESOLVED";
        case State::Closed: return "CLOSED";
        case State::Reopened: return "REOPENED";
    }
    return "OPEN";
}

std::string_view to_string(Cause c) {
    switch (c) {
        case Cause::Unresolved: return "UNRESOLVED";
        case Cause::Code: return "CODE";
        case Cause::Env: return "ENV";
        case Cause::Conflict: return "CONFLICT";
        case Cause::Knowledge: return "KNOWLEDGE";
        case Cause::Preference: return "PREFERENCE";
    }
    return "UNRESOLVED";
}

Json to_json(State s) { return Json(to_string(s)); }
Json to_json(Cause c) { return Json(to_string(c)); }

std::optional<State> state_from_string(std::string_view s) {
    if (s == "OPEN") return State::Open;
    if (s == "TRIAGED") return State::Triaged;
    if (s == "RESOLVED") return State::Resolved;
    if (s == "CLOSED") return State::Closed;
    if (s == "REOPENED") return State::Reopened;
    return std::nullopt;
}

std::optional<Cause> cause_from_string(std::string_view s) {
    if (s == "UNRESOLVED") return Cause::Unresolved;
    if (s == "CODE") return Cause::Code;
    if (s == "ENV") return Cause::Env;
    if (s == "CONFLICT") return Cause::Conflict;
    if (s == "KNOWLEDGE") return Cause::Knowledge;
    if (s == "PREFERENCE") return Cause::Preference;
    return std::nullopt;
}

std::string Pattern::fingerprint(const Incident& e) const {
    return document_hash(Json::array({
        Json(e.domain),
        Json(code),
        to_json(e.cause_class),
        Json::array({Json(e.assertion_id), Json(threshold), Json(unit)}),
        Json(version_family),
    }));
}

LedgerResult<void> Record::validate() const {
    const auto& e = incident;
    const auto& p = pattern;

    bool steps_bad = e.steps.empty();
    for (const auto& st : e.steps) {
        if (trim_unicode(st).empty()) {
            steps_bad = true;
            break;
        }
    }
    if (!valid_id_str(e.evidence_ref) ||
        steps_bad ||
        trim_unicode(e.expected).empty() ||
        trim_unicode(e.actual).empty() ||
        ((e.state == State::Resolved || e.state == State::Closed) && !e.fix_ref.has_value()) ||
        (e.state == State::Closed && !e.replay_ref.has_value())) {
        return LedgerResult<void>::err(Error::Evidence);
    }

    const std::string* req_ids[] = {
        &e.event_id, &e.issue_id, &e.actor, &e.scope, &e.domain,
        &e.object_ref, &e.assertion_id, &e.owner,
        &p.code, &p.version_family, &p.unit,
    };
    for (const auto* s : req_ids) {
        if (!valid_id_str(*s)) return LedgerResult<void>::err(Error::Invalid);
    }
    const std::optional<std::string>* opt_ids[] = {
        &e.previous_event_id, &e.fix_ref, &e.replay_ref, &e.rule_ref,
    };
    for (const auto* opt : opt_ids) {
        if (opt->has_value() && !valid_id_str(**opt)) {
            return LedgerResult<void>::err(Error::Invalid);
        }
    }
    if (e.project_rev > kMaxNat || p.threshold > kMaxNat) {
        return LedgerResult<void>::err(Error::Invalid);
    }
    if (e.span_us.has_value()) {
        auto [a, b] = *e.span_us;
        if (a >= b || b > kMaxNat) {
            return LedgerResult<void>::err(Error::Invalid);
        }
    }
    if (!is_lower_hex64(e.pin_hash) || !is_lower_hex64(e.environment_hash)) {
        return LedgerResult<void>::err(Error::Invalid);
    }
    if (e.fingerprint != p.fingerprint(e)) {
        return LedgerResult<void>::err(Error::Invalid);
    }
    auto parsed_at = parse_rfc3339(e.at);
    if (!parsed_at.has_value() || parsed_at->offset_minutes != 0) {
        return LedgerResult<void>::err(Error::Invalid);
    }
    return LedgerResult<void>::ok();
}

Json to_json(const Incident& v) {
    Json::Object obj;
    obj.emplace("eventId", Json(v.event_id));
    if (v.previous_event_id.has_value()) {
        obj.emplace("previousEventId", Json(*v.previous_event_id));
    }
    obj.emplace("issueId", Json(v.issue_id));
    obj.emplace("at", Json(v.at));
    obj.emplace("actor", Json(v.actor));
    obj.emplace("projectRev", Json(v.project_rev));
    obj.emplace("pinHash", Json(v.pin_hash));
    obj.emplace("scope", Json(v.scope));
    obj.emplace("domain", Json(v.domain));
    obj.emplace("objectRef", Json(v.object_ref));
    if (v.span_us.has_value()) {
        obj.emplace("spanUs", Json::array({Json((*v.span_us)[0]), Json((*v.span_us)[1])}));
    }
    obj.emplace("environmentHash", Json(v.environment_hash));
    obj.emplace("evidenceRef", Json(v.evidence_ref));
    obj.emplace("expected", Json(v.expected));
    obj.emplace("actual", Json(v.actual));
    Json::Array steps;
    steps.reserve(v.steps.size());
    for (const auto& s : v.steps) steps.push_back(Json(s));
    obj.emplace("steps", Json(std::move(steps)));
    obj.emplace("assertionId", Json(v.assertion_id));
    obj.emplace("causeClass", to_json(v.cause_class));
    obj.emplace("owner", Json(v.owner));
    if (v.fix_ref.has_value()) obj.emplace("fixRef", Json(*v.fix_ref));
    if (v.replay_ref.has_value()) obj.emplace("replayRef", Json(*v.replay_ref));
    if (v.rule_ref.has_value()) obj.emplace("ruleRef", Json(*v.rule_ref));
    obj.emplace("fingerprint", Json(v.fingerprint));
    obj.emplace("state", to_json(v.state));
    return Json(std::move(obj));
}

Json to_json(const Pattern& v) {
    return Json::object({
        {"code", Json(v.code)},
        {"versionFamily", Json(v.version_family)},
        {"unit", Json(v.unit)},
        {"threshold", Json(v.threshold)},
    });
}

Json to_json(const Redacted& v) {
    return Json::object({
        {"state", to_json(v.state)},
        {"causeClass", to_json(v.cause_class)},
    });
}

Json to_json(const Record& v) {
    return Json::object({
        {"incident", to_json(v.incident)},
        {"pattern", to_json(v.pattern)},
    });
}

LedgerResult<Incident> incident_from_json(const Json& j) {
    if (!j.is_object()) return LedgerResult<Incident>::err(Error::Json);
    const auto& obj = j.as_object();
    Incident out;
    size_t seen = 0;

    auto req_str = [&](std::string_view key, std::string& dst) -> bool {
        const Json* v = obj.get(key);
        if (!v) return false;
        auto sv = v->try_string();
        if (!sv) return false;
        dst = std::string(*sv);
        ++seen;
        return true;
    };

    if (!req_str("eventId", out.event_id) ||
        !req_str("issueId", out.issue_id) ||
        !req_str("at", out.at) ||
        !req_str("actor", out.actor) ||
        !req_str("pinHash", out.pin_hash) ||
        !req_str("scope", out.scope) ||
        !req_str("domain", out.domain) ||
        !req_str("objectRef", out.object_ref) ||
        !req_str("environmentHash", out.environment_hash) ||
        !req_str("evidenceRef", out.evidence_ref) ||
        !req_str("expected", out.expected) ||
        !req_str("actual", out.actual) ||
        !req_str("assertionId", out.assertion_id) ||
        !req_str("owner", out.owner) ||
        !req_str("fingerprint", out.fingerprint)) {
        return LedgerResult<Incident>::err(Error::Json);
    }

    const Json* j_rev = obj.get("projectRev");
    if (!j_rev || !j_rev->try_uint64().has_value()) {
        return LedgerResult<Incident>::err(Error::Json);
    }
    out.project_rev = *j_rev->try_uint64();
    ++seen;

    const Json* j_steps = obj.get("steps");
    if (!j_steps || !j_steps->is_array()) {
        return LedgerResult<Incident>::err(Error::Json);
    }
    for (const auto& item : j_steps->as_array()) {
        auto sv = item.try_string();
        if (!sv) return LedgerResult<Incident>::err(Error::Json);
        out.steps.emplace_back(*sv);
    }
    ++seen;

    const Json* j_cause = obj.get("causeClass");
    const Json* j_state = obj.get("state");
    if (!j_cause || !j_state || !j_cause->is_string() || !j_state->is_string()) {
        return LedgerResult<Incident>::err(Error::Json);
    }
    auto cause = cause_from_string(j_cause->as_string());
    auto state = state_from_string(j_state->as_string());
    if (!cause || !state) return LedgerResult<Incident>::err(Error::Json);
    out.cause_class = *cause;
    out.state = *state;
    seen += 2;

    if (!read_opt_present_string(obj, "previousEventId", out.previous_event_id, seen) ||
        !read_opt_present_string(obj, "fixRef", out.fix_ref, seen) ||
        !read_opt_present_string(obj, "replayRef", out.replay_ref, seen) ||
        !read_opt_present_string(obj, "ruleRef", out.rule_ref, seen)) {
        return LedgerResult<Incident>::err(Error::Json);
    }

    if (const Json* j_span = obj.get("spanUs")) {
        ++seen;
        if (!j_span->is_array() || j_span->size() != 2) {
            return LedgerResult<Incident>::err(Error::Json);
        }
        auto a = (*j_span)[0].try_uint64();
        auto b = (*j_span)[1].try_uint64();
        if (!a || !b) return LedgerResult<Incident>::err(Error::Json);
        out.span_us = std::array<uint64_t, 2>{*a, *b};
    }

    if (seen != obj.size()) {
        return LedgerResult<Incident>::err(Error::Json);
    }
    return LedgerResult<Incident>::ok(std::move(out));
}

LedgerResult<Pattern> pattern_from_json(const Json& j) {
    if (!j.is_object()) return LedgerResult<Pattern>::err(Error::Json);
    const auto& obj = j.as_object();
    if (obj.size() != 4) return LedgerResult<Pattern>::err(Error::Json);
    const Json* jc = obj.get("code");
    const Json* jvf = obj.get("versionFamily");
    const Json* ju = obj.get("unit");
    const Json* jt = obj.get("threshold");
    if (!jc || !jvf || !ju || !jt) return LedgerResult<Pattern>::err(Error::Json);
    auto c = jc->try_string();
    auto vf = jvf->try_string();
    auto u = ju->try_string();
    auto t = jt->try_uint64();
    if (!c || !vf || !u || !t) return LedgerResult<Pattern>::err(Error::Json);
    return LedgerResult<Pattern>::ok(Pattern{std::string(*c), std::string(*vf), std::string(*u), *t});
}

LedgerResult<Record> record_from_json(const Json& j) {
    if (!j.is_object()) return LedgerResult<Record>::err(Error::Json);
    const auto& obj = j.as_object();
    if (obj.size() != 2) return LedgerResult<Record>::err(Error::Json);
    const Json* ji = obj.get("incident");
    const Json* jp = obj.get("pattern");
    if (!ji || !jp) return LedgerResult<Record>::err(Error::Json);
    auto inc = incident_from_json(*ji);
    if (!inc.is_ok()) return LedgerResult<Record>::err(inc.error());
    auto pat = pattern_from_json(*jp);
    if (!pat.is_ok()) return LedgerResult<Record>::err(pat.error());
    return LedgerResult<Record>::ok(Record{std::move(inc.value()), std::move(pat.value())});
}

LedgerResult<bool> check_append(const std::vector<Record>& rows, const Record& row) {
    if (auto v = row.validate(); !v.is_ok()) {
        return LedgerResult<bool>::err(v.error());
    }
    const auto& e = row.incident;
    for (const auto& old : rows) {
        if (old.incident.event_id == e.event_id) {
            if (old == row) {
                return LedgerResult<bool>::ok(false);
            }
            return LedgerResult<bool>::err(Error::Reuse);
        }
    }
    if (auto l = check_link(rows, row); !l.is_ok()) {
        return LedgerResult<bool>::err(l.error());
    }
    if (e.rule_ref.has_value()) {
        return LedgerResult<bool>::err(Error::Denied);
    }
    if ((e.state == State::Triaged || e.state == State::Resolved || e.state == State::Closed) &&
        e.cause_class == Cause::Unresolved) {
        return LedgerResult<bool>::err(Error::Evidence);
    }
    if (e.state == State::Triaged && (e.fix_ref.has_value() || e.replay_ref.has_value())) {
        return LedgerResult<bool>::err(Error::History);
    }
    return LedgerResult<bool>::ok(true);
}

LedgerResult<Ledger> Ledger::open(std::filesystem::path root) {
    std::error_code ec;
    std::filesystem::create_directories(root, ec);
    if (ec) {
        return LedgerResult<Ledger>::err(Error::Io);
    }
    return LedgerResult<Ledger>::ok(Ledger(std::move(root)));
}

std::filesystem::path Ledger::entry_path(size_t n) const {
    char buf[32];
    std::snprintf(buf, sizeof(buf), "%016zu.json", n);
    return root_ / buf;
}

LedgerResult<std::vector<Record>> Ledger::records() const {
    std::error_code ec;
    std::vector<std::filesystem::path> paths;
    for (const auto& entry : std::filesystem::directory_iterator(root_, ec)) {
        if (ec) return LedgerResult<std::vector<Record>>::err(Error::Io);
        if (entry.path().extension() == ".json") {
            auto st = entry.symlink_status(ec);
            if (ec) return LedgerResult<std::vector<Record>>::err(Error::Io);
            if (!std::filesystem::is_regular_file(st)) {
                return LedgerResult<std::vector<Record>>::err(Error::History);
            }
            paths.push_back(entry.path());
        }
    }
    if (ec) return LedgerResult<std::vector<Record>>::err(Error::Io);
    std::sort(paths.begin(), paths.end());

    std::vector<Record> rows;
    for (const auto& p : paths) {
        if (p != entry_path(rows.size())) {
            return LedgerResult<std::vector<Record>>::err(Error::History);
        }
        auto raw = kaiwu::base::read_file_text(p);
        if (!raw.has_value()) {
            return LedgerResult<std::vector<Record>>::err(Error::Io);
        }
        auto parsed = kaiwu::base::try_parse_json(*raw);
        if (!parsed.has_value()) {
            return LedgerResult<std::vector<Record>>::err(Error::Json);
        }
        auto rec = record_from_json(*parsed);
        if (!rec.is_ok()) {
            return LedgerResult<std::vector<Record>>::err(rec.error());
        }
        if (auto v = rec.value().validate(); !v.is_ok()) {
            return LedgerResult<std::vector<Record>>::err(v.error());
        }
        for (const auto& existing : rows) {
            if (existing.incident.event_id == rec.value().incident.event_id) {
                return LedgerResult<std::vector<Record>>::err(Error::History);
            }
        }
        if (auto l = check_link(rows, rec.value()); !l.is_ok()) {
            return LedgerResult<std::vector<Record>>::err(l.error());
        }
        rows.push_back(std::move(rec.value()));
    }
    return LedgerResult<std::vector<Record>>::ok(std::move(rows));
}

LedgerResult<std::vector<Record>> Ledger::cluster(
    std::string_view scope,
    std::string_view fingerprint) const {
    auto all = records();
    if (!all.is_ok()) return all;
    std::vector<Record> out;
    for (auto& r : all.value()) {
        if (r.incident.scope == scope && r.incident.fingerprint == fingerprint) {
            out.push_back(std::move(r));
        }
    }
    return LedgerResult<std::vector<Record>>::ok(std::move(out));
}

LedgerResult<bool> Ledger::append(const Record& row) const {
    if (auto v = row.validate(); !v.is_ok()) {
        return LedgerResult<bool>::err(v.error());
    }
    std::string data = kaiwu::base::dump_json(to_json(row));
    for (;;) {
        auto rows_res = records();
        if (!rows_res.is_ok()) return LedgerResult<bool>::err(rows_res.error());
        auto chk = check_append(rows_res.value(), row);
        if (!chk.is_ok()) return LedgerResult<bool>::err(chk.error());
        if (!chk.value()) return LedgerResult<bool>::ok(false);

        bool already_existed = false;
        std::string io_err;
        bool ok = kaiwu::base::publish_file_exclusive(
            entry_path(rows_res.value().size()),
            data,
            &already_existed,
            &io_err);
        if (already_existed) {
            continue;
        }
        if (ok) {
            return LedgerResult<bool>::ok(true);
        }
        return LedgerResult<bool>::err(Error::Io);
    }
}

} // namespace kaiwu::knowledge::ledger
