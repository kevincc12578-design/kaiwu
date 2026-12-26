#include "knowledge/knowledge.hpp"
#include "knowledge/time_util.hpp"

#include <algorithm>
#include <cmath>
#include <limits>

namespace kaiwu::knowledge {

// ============================================================================
// triage (I17 / K03)
// ============================================================================
namespace triage {

namespace {

using kaiwu::base::Json;

ledger::LedgerResult<void> authorize_row(const Access& access, const ledger::Record& row) {
    if (row.incident.scope != access.scope ||
        !access.allows_evidence ||
        !access.allows_evidence(row.incident.evidence_ref)) {
        return ledger::LedgerResult<void>::err(ledger::Error::Denied);
    }
    return ledger::LedgerResult<void>::ok();
}

} // namespace

std::string_view to_string(Route r) {
    switch (r) {
        case Route::AwaitAttribution: return "AWAIT_ATTRIBUTION";
        case Route::CodeRegression: return "CODE_REGRESSION";
        case Route::EnvironmentRepair: return "ENVIRONMENT_REPAIR";
        case Route::HumanClarification: return "HUMAN_CLARIFICATION";
        case Route::DeidentifySample: return "DEIDENTIFY_SAMPLE";
        case Route::ScopedPreference: return "SCOPED_PREFERENCE";
    }
    return "AWAIT_ATTRIBUTION";
}

std::string_view to_string(RuleState r) {
    switch (r) {
        case RuleState::Undetermined: return "UNDETERMINED";
        case RuleState::NoPromotion: return "NO_PROMOTION";
        case RuleState::CodeFixRequired: return "CODE_FIX_REQUIRED";
        case RuleState::KnowledgeGap: return "KNOWLEDGE_GAP";
    }
    return "UNDETERMINED";
}

Json to_json(Route r) { return Json(to_string(r)); }
Json to_json(RuleState r) { return Json(to_string(r)); }

Json to_json(const Request& r) {
    return Json::object({
        {"eventId", Json(r.event_id)},
        {"previousEventId", Json(r.previous_event_id)},
        {"at", Json(r.at)},
        {"causeClass", ledger::to_json(r.cause_class)},
        {"owner", Json(r.owner)},
        {"evidenceRef", Json(r.evidence_ref)},
    });
}

Json to_json(const Status& s) {
    return Json::object({
        {"state", ledger::to_json(s.state)},
        {"causeClass", ledger::to_json(s.cause_class)},
        {"route", to_json(s.route)},
        {"ruleState", to_json(s.rule_state)},
    });
}

ledger::LedgerResult<Request> request_from_json(const Json& j) {
    if (!j.is_object()) return ledger::LedgerResult<Request>::err(ledger::Error::Json);
    const auto& obj = j.as_object();
    if (obj.size() != 6) return ledger::LedgerResult<Request>::err(ledger::Error::Json);
    const Json* je = obj.get("eventId");
    const Json* jp = obj.get("previousEventId");
    const Json* ja = obj.get("at");
    const Json* jc = obj.get("causeClass");
    const Json* jo = obj.get("owner");
    const Json* jev = obj.get("evidenceRef");
    if (!je || !jp || !ja || !jc || !jo || !jev) {
        return ledger::LedgerResult<Request>::err(ledger::Error::Json);
    }
    auto e = je->try_string();
    auto p = jp->try_string();
    auto a = ja->try_string();
    auto c_str = jc->try_string();
    auto o = jo->try_string();
    auto ev = jev->try_string();
    if (!e || !p || !a || !c_str || !o || !ev) {
        return ledger::LedgerResult<Request>::err(ledger::Error::Json);
    }
    auto cause = ledger::cause_from_string(*c_str);
    if (!cause) return ledger::LedgerResult<Request>::err(ledger::Error::Json);
    return ledger::LedgerResult<Request>::ok(Request{
        std::string(*e),
        std::string(*p),
        std::string(*a),
        *cause,
        std::string(*o),
        std::string(*ev),
    });
}

ledger::LedgerResult<std::optional<ledger::Record>> plan(
    const std::vector<ledger::Record>& history,
    const Access& access,
    const Request& request) {
    const ledger::Record* previous = nullptr;
    for (const auto& r : history) {
        if (r.incident.event_id == request.previous_event_id) {
            previous = &r;
            break;
        }
    }
    if (!previous) {
        return ledger::LedgerResult<std::optional<ledger::Record>>::err(ledger::Error::Denied);
    }
    if (auto a = authorize_row(access, *previous); !a.is_ok()) {
        return ledger::LedgerResult<std::optional<ledger::Record>>::err(a.error());
    }
    ledger::Record next = *previous;
    auto& e = next.incident;
    e.previous_event_id = request.previous_event_id;
    e.event_id = request.event_id;
    e.at = request.at;
    e.actor = std::string(access.actor);
    e.owner = request.owner;
    e.evidence_ref = request.evidence_ref;
    e.cause_class = request.cause_class;
    e.state = ledger::State::Triaged;
    e.rule_ref = std::nullopt;
    e.replay_ref = std::nullopt;
    e.fix_ref = std::nullopt;
    e.fingerprint = next.pattern.fingerprint(e);
    if (auto v = next.validate(); !v.is_ok()) {
        return ledger::LedgerResult<std::optional<ledger::Record>>::err(v.error());
    }
    if (auto a = authorize_row(access, next); !a.is_ok()) {
        return ledger::LedgerResult<std::optional<ledger::Record>>::err(a.error());
    }
    auto chk = ledger::check_append(history, next);
    if (!chk.is_ok()) {
        return ledger::LedgerResult<std::optional<ledger::Record>>::err(chk.error());
    }
    if (chk.value()) {
        return ledger::LedgerResult<std::optional<ledger::Record>>::ok(std::move(next));
    }
    return ledger::LedgerResult<std::optional<ledger::Record>>::ok(std::nullopt);
}

ledger::LedgerResult<Status> status(
    const std::vector<ledger::Record>& history,
    const Access& access,
    std::string_view issue_id) {
    const ledger::Record* row = nullptr;
    for (auto it = history.rbegin(); it != history.rend(); ++it) {
        if (it->incident.issue_id == issue_id) {
            row = &(*it);
            break;
        }
    }
    if (!row) {
        return ledger::LedgerResult<Status>::err(ledger::Error::Denied);
    }
    if (auto a = authorize_row(access, *row); !a.is_ok()) {
        return ledger::LedgerResult<Status>::err(a.error());
    }
    const auto& e = row->incident;
    Route route = Route::AwaitAttribution;
    RuleState rule_state = RuleState::Undetermined;
    switch (e.cause_class) {
        case ledger::Cause::Unresolved:
            route = Route::AwaitAttribution;
            rule_state = RuleState::Undetermined;
            break;
        case ledger::Cause::Code:
            route = Route::CodeRegression;
            rule_state = RuleState::CodeFixRequired;
            break;
        case ledger::Cause::Env:
            route = Route::EnvironmentRepair;
            rule_state = RuleState::NoPromotion;
            break;
        case ledger::Cause::Conflict:
            route = Route::HumanClarification;
            rule_state = RuleState::NoPromotion;
            break;
        case ledger::Cause::Knowledge:
            route = Route::DeidentifySample;
            rule_state = RuleState::KnowledgeGap;
            break;
        case ledger::Cause::Preference:
            route = Route::ScopedPreference;
            rule_state = RuleState::NoPromotion;
            break;
    }
    return ledger::LedgerResult<Status>::ok(Status{e.state, e.cause_class, route, rule_state});
}

} // namespace triage

// ============================================================================
// repro (K06)
// ============================================================================
namespace repro {

namespace {

using kaiwu::base::Json;

constexpr uint64_t kLimitMs = 80;

ReproResult<Failure> check_anchor(std::array<double, 2> board, std::array<double, 2> pt) {
    double w = board[0], h = board[1];
    double x = pt[0], y = pt[1];
    bool left = x < 0.0;
    bool right = x >= w;
    bool above = y < 0.0;
    bool below = y >= h;
    int count = (left ? 1 : 0) + (right ? 1 : 0) + (above ? 1 : 0) + (below ? 1 : 0);
    if (count == 0) return ReproResult<Failure>::fail(Error::NotReproduced);
    if (count > 1) return ReproResult<Failure>::fail(Error::PrivateOnly);
    if (left) return ReproResult<Failure>::ok(Failure::Left);
    if (right) return ReproResult<Failure>::ok(Failure::Right);
    if (above) return ReproResult<Failure>::ok(Failure::Above);
    return ReproResult<Failure>::ok(Failure::Below);
}

ReproResult<Failure> check_accent(int64_t offset_us) {
    uint64_t abs_us = offset_us < 0
        ? static_cast<uint64_t>(-(offset_us + 1)) + 1ULL
        : static_cast<uint64_t>(offset_us);
    if (abs_us <= kLimitMs * 1000ULL) {
        return ReproResult<Failure>::fail(Error::NotReproduced);
    }
    return ReproResult<Failure>::ok(offset_us < 0 ? Failure::Early : Failure::Late);
}

struct Timing {
    uint32_t marker_us = 0;
    uint32_t accent_us = 0;
    uint64_t tolerance_ms = 0;
};

struct Sample {
    uint8_t version = 1;
    std::string date;
    std::string font;
    std::array<uint16_t, 2> board_px{0, 0};
    std::array<int16_t, 2> anchor_px{0, 0};
    std::string assertion;
    std::optional<Timing> timing;

    static Sample synthetic(Failure failure, int64_t offset_us) {
        Sample s;
        s.version = 1;
        s.date = "2000-01-01";
        s.font = "sans-serif";
        s.board_px = {320, 180};
        s.anchor_px = {80, 90};
        s.assertion = std::string(failure_assertion(failure));
        switch (failure) {
            case Failure::Left: s.anchor_px[0] = -1; break;
            case Failure::Right: s.anchor_px[0] = 320; break;
            case Failure::Above: s.anchor_px[1] = -1; break;
            case Failure::Below: s.anchor_px[1] = 180; break;
            case Failure::Early:
            case Failure::Late: {
                int64_t bucket = std::clamp<int64_t>(offset_us / 80'000, -3, 3);
                s.timing = Timing{
                    1'000'000U,
                    static_cast<uint32_t>(1'000'000 + bucket * 80'000),
                    kLimitMs,
                };
                break;
            }
        }
        return s;
    }

    std::string to_bytes() const {
        Json::Object obj;
        obj.emplace("version", Json(static_cast<uint64_t>(version)));
        obj.emplace("date", Json(date));
        obj.emplace("font", Json(font));
        obj.emplace("boardPx", Json::array({
            Json(static_cast<uint64_t>(board_px[0])),
            Json(static_cast<uint64_t>(board_px[1])),
        }));
        obj.emplace("anchorPx", Json::array({
            Json(static_cast<int64_t>(anchor_px[0])),
            Json(static_cast<int64_t>(anchor_px[1])),
        }));
        obj.emplace("assertion", Json(assertion));
        if (timing.has_value()) {
            obj.emplace("timing", Json::object({
                {"markerUs", Json(static_cast<uint64_t>(timing->marker_us))},
                {"accentUs", Json(static_cast<uint64_t>(timing->accent_us))},
                {"toleranceMs", Json(timing->tolerance_ms)},
            }));
        }
        return kaiwu::base::dump_json(Json(std::move(obj)));
    }
};

std::optional<Sample> parse_sample(const Json& j) {
    if (!j.is_object()) return std::nullopt;
    const auto& obj = j.as_object();
    bool has_timing = obj.contains("timing");
    if (obj.size() != (has_timing ? 7U : 6U)) return std::nullopt;
    const Json* jver = obj.get("version");
    const Json* jdate = obj.get("date");
    const Json* jfont = obj.get("font");
    const Json* jbp = obj.get("boardPx");
    const Json* jap = obj.get("anchorPx");
    const Json* jass = obj.get("assertion");
    if (!jver || !jdate || !jfont || !jbp || !jap || !jass) return std::nullopt;
    auto ver = jver->try_uint64();
    auto date = jdate->try_string();
    auto font = jfont->try_string();
    auto ass = jass->try_string();
    if (!ver || *ver > 255 || !date || !font || !ass) return std::nullopt;
    if (!jbp->is_array() || jbp->size() != 2 || !jap->is_array() || jap->size() != 2) {
        return std::nullopt;
    }
    auto b0 = (*jbp)[0].try_uint64();
    auto b1 = (*jbp)[1].try_uint64();
    auto a0 = (*jap)[0].try_int64();
    auto a1 = (*jap)[1].try_int64();
    if (!b0 || !b1 || *b0 > 65535 || *b1 > 65535 ||
        !a0 || !a1 || *a0 < -32768 || *a0 > 32767 || *a1 < -32768 || *a1 > 32767) {
        return std::nullopt;
    }
    Sample s;
    s.version = static_cast<uint8_t>(*ver);
    s.date = std::string(*date);
    s.font = std::string(*font);
    s.board_px = {static_cast<uint16_t>(*b0), static_cast<uint16_t>(*b1)};
    s.anchor_px = {static_cast<int16_t>(*a0), static_cast<int16_t>(*a1)};
    s.assertion = std::string(*ass);
    if (has_timing) {
        const Json* jt = obj.get("timing");
        if (!jt || !jt->is_object() || jt->as_object().size() != 3) return std::nullopt;
        const auto& to = jt->as_object();
        const Json* jm = to.get("markerUs");
        const Json* ja = to.get("accentUs");
        const Json* jtol = to.get("toleranceMs");
        if (!jm || !ja || !jtol) return std::nullopt;
        auto m = jm->try_uint64();
        auto a = ja->try_uint64();
        auto tol = jtol->try_uint64();
        if (!m || !a || !tol || *m > 0xFFFFFFFFULL || *a > 0xFFFFFFFFULL) return std::nullopt;
        s.timing = Timing{static_cast<uint32_t>(*m), static_cast<uint32_t>(*a), *tol};
    }
    return s;
}

ReproResult<std::pair<Failure, int64_t>> observe(
    const v37::Project& project,
    const ledger::Record& row) {
    const auto& e = row.incident;
    const auto& p = row.pattern;
    const v37::Layer* layer = nullptr;
    for (const auto& l : project.layers) {
        if (l.id.value == e.object_ref) {
            layer = &l;
            break;
        }
    }
    if (!layer ||
        layer->kind != v37::LayerKind::Text ||
        !layer->visible ||
        layer->opacity <= 0.0 ||
        layer->parent_id.has_value() ||
        p.version_family != "3.7" ||
        p.code != e.assertion_id) {
        return ReproResult<std::pair<Failure, int64_t>>::fail(Error::PrivateOnly);
    }

    if (e.assertion_id == ANCHOR && p.unit == "px" && p.threshold == 0 &&
        e.domain == "graphic" && !e.span_us.has_value()) {
        const v37::Board* board = nullptr;
        for (const auto& b : project.boards) {
            if (b.id == layer->board_id && b.unit == v37::Unit::Px) {
                board = &b;
                break;
            }
        }
        if (!board) return ReproResult<std::pair<Failure, int64_t>>::fail(Error::PrivateOnly);
        auto res = check_anchor({board->width, board->height}, {layer->matrix[4], layer->matrix[5]});
        if (!res.is_ok()) return ReproResult<std::pair<Failure, int64_t>>::fail(res.error());
        return ReproResult<std::pair<Failure, int64_t>>::ok({res.value(), 0});
    }

    if (e.assertion_id == ACCENT && p.unit == "ms" && p.threshold == kLimitMs &&
        e.domain == "motion" && layer->id.value == "date") {
        if (project.timelines.size() != 1) {
            return ReproResult<std::pair<Failure, int64_t>>::fail(Error::PrivateOnly);
        }
        const auto& timeline = project.timelines[0];
        const v37::Marker* marker = nullptr;
        for (const auto& m : timeline.markers) {
            if (m.id.value == "date") {
                marker = &m;
                break;
            }
        }
        if (!marker) return ReproResult<std::pair<Failure, int64_t>>::fail(Error::PrivateOnly);
        bool marker_ok = false;
        if (marker->source == v37::MarkerSource::Manual) {
            marker_ok = true;
        } else if (marker->source == v37::MarkerSource::Audio && marker->source_ref.has_value()) {
            for (const auto& src : project.sources) {
                if (src.id == *marker->source_ref && src.track == v37::Medium::Audio) {
                    marker_ok = true;
                    break;
                }
            }
        }
        if (!marker_ok) return ReproResult<std::pair<Failure, int64_t>>::fail(Error::PrivateOnly);

        const v37::Track* track = nullptr;
        for (const auto& t : timeline.tracks) {
            if (t.target == layer->id && t.property == "accent") {
                if (track != nullptr) {
                    return ReproResult<std::pair<Failure, int64_t>>::fail(Error::PrivateOnly);
                }
                track = &t;
            }
        }
        if (!track || track->keys.size() != 3) {
            return ReproResult<std::pair<Failure, int64_t>>::fail(Error::PrivateOnly);
        }
        const auto& start = track->keys[0];
        const auto& on = track->keys[1];
        const auto& off = track->keys[2];
        bool span_bad = false;
        if (e.span_us.has_value()) {
            auto [a, b] = *e.span_us;
            bool m_in = (marker->at_us.value >= a && marker->at_us.value < b);
            bool o_in = (on.t.value >= a && on.t.value < b);
            if (b > timeline.duration_us.value || (!m_in && !o_in)) {
                span_bad = true;
            }
        }
        if (track->interpolation != v37::Interpolation::Step ||
            track->channel.value != "visual" ||
            start.t.value != 0 ||
            start.v != 0.0 || on.v != 1.0 || off.v != 0.0 ||
            marker->at_us >= timeline.duration_us ||
            span_bad) {
            return ReproResult<std::pair<Failure, int64_t>>::fail(Error::PrivateOnly);
        }
        int64_t offset = static_cast<int64_t>(on.t.value) - static_cast<int64_t>(marker->at_us.value);
        auto res = check_accent(offset);
        if (!res.is_ok()) return ReproResult<std::pair<Failure, int64_t>>::fail(res.error());
        return ReproResult<std::pair<Failure, int64_t>>::ok({res.value(), offset});
    }

    return ReproResult<std::pair<Failure, int64_t>>::fail(Error::PrivateOnly);
}

} // namespace

const char* error_code(Error e) noexcept {
    switch (e) {
        case Error::Denied: return "DENIED";
        case Error::Stale: return "STALE_BASE";
        case Error::Invalid: return "CORRUPT_INDEX";
        case Error::PrivateOnly: return "PRIVATE_ONLY";
        case Error::NotReproduced: return "NOT_REPRODUCED";
        case Error::InvalidSample: return "INVALID_WIRE";
    }
    return "INVALID_WIRE";
}

std::string_view failure_assertion(Failure f) noexcept {
    if (f == Failure::Early || f == Failure::Late) return ACCENT;
    return ANCHOR;
}

std::string_view failure_name(Failure f) noexcept {
    switch (f) {
        case Failure::Left: return "Left";
        case Failure::Right: return "Right";
        case Failure::Above: return "Above";
        case Failure::Below: return "Below";
        case Failure::Early: return "Early";
        case Failure::Late: return "Late";
    }
    return "Left";
}

ReproResult<Failure> replay(std::string_view bytes) {
    if (bytes.size() > 512) {
        return ReproResult<Failure>::fail(Error::InvalidSample);
    }
    kaiwu::base::JsonParseOptions opts;
    opts.allow_duplicate_keys = false;
    auto parsed = kaiwu::base::try_parse_json(bytes, nullptr, opts);
    if (!parsed.has_value()) {
        return ReproResult<Failure>::fail(Error::InvalidSample);
    }
    auto sample_opt = parse_sample(*parsed);
    if (!sample_opt.has_value()) {
        return ReproResult<Failure>::fail(Error::InvalidSample);
    }
    const auto& s = *sample_opt;
    Failure failure = Failure::Left;
    int64_t offset = 0;
    if (s.assertion == ANCHOR && !s.timing.has_value()) {
        auto r = check_anchor(
            {static_cast<double>(s.board_px[0]), static_cast<double>(s.board_px[1])},
            {static_cast<double>(s.anchor_px[0]), static_cast<double>(s.anchor_px[1])});
        if (!r.is_ok()) return ReproResult<Failure>::fail(r.error());
        failure = r.value();
        offset = 0;
    } else if (s.assertion == ACCENT && s.timing.has_value()) {
        offset = static_cast<int64_t>(s.timing->accent_us) - static_cast<int64_t>(s.timing->marker_us);
        auto r = check_accent(offset);
        if (!r.is_ok()) return ReproResult<Failure>::fail(r.error());
        failure = r.value();
    } else {
        return ReproResult<Failure>::fail(Error::InvalidSample);
    }
    if (Sample::synthetic(failure, offset).to_bytes() != bytes) {
        return ReproResult<Failure>::fail(Error::InvalidSample);
    }
    return ReproResult<Failure>::ok(failure);
}

ReproResult<std::vector<uint8_t>> extract(
    const v37::Scope& scope,
    const v37::Project& project,
    const std::vector<ledger::Record>& rows,
    std::string_view triaged_event,
    const std::function<bool(const ledger::Record&)>& permit_local_repro) {
    const ledger::Record* row = nullptr;
    for (const auto& r : rows) {
        if (r.incident.event_id == triaged_event) {
            row = &r;
            break;
        }
    }
    if (!row) return ReproResult<std::vector<uint8_t>>::fail(Error::Denied);
    const auto& e = row->incident;

    auto evidence = [&](std::string_view id) -> bool {
        return scope.authorize && scope.authorize(v37::Purpose::Evidence, id);
    };

    const ledger::Record* last_in_chain = nullptr;
    const ledger::Record* original = nullptr;
    for (const auto& r : rows) {
        if (r.incident.issue_id == e.issue_id) {
            const auto& item = r.incident;
            if (item.scope != scope.project_id ||
                !permit_local_repro ||
                !permit_local_repro(r) ||
                !evidence(item.evidence_ref)) {
                return ReproResult<std::vector<uint8_t>>::fail(Error::Denied);
            }
            last_in_chain = &r;
            if (r.incident.state != ledger::State::Triaged) {
                original = &r;
            }
        }
    }
    std::vector<ledger::Record> prefix;
    prefix.reserve(rows.size());
    for (const auto& r : rows) {
        auto chk = ledger::check_append(prefix, r);
        if (!chk.is_ok() || !chk.value()) {
            return ReproResult<std::vector<uint8_t>>::fail(Error::Invalid);
        }
        prefix.push_back(r);
    }
    if (last_in_chain != row) {
        return ReproResult<std::vector<uint8_t>>::fail(Error::Stale);
    }
    triage::Access access{e.actor, scope.project_id, evidence};
    auto st = triage::status(rows, access, e.issue_id);
    if (!st.is_ok()) {
        return ReproResult<std::vector<uint8_t>>::fail(Error::Denied);
    }
    if (e.state != ledger::State::Triaged || st.value().route != triage::Route::DeidentifySample) {
        return ReproResult<std::vector<uint8_t>>::fail(Error::PrivateOnly);
    }
    if (!original) {
        return ReproResult<std::vector<uint8_t>>::fail(Error::Invalid);
    }
    if (e.project_rev != scope.revision ||
        e.pin_hash != project.pin_hash.value ||
        original->incident.project_rev != e.project_rev ||
        original->incident.pin_hash != e.pin_hash) {
        return ReproResult<std::vector<uint8_t>>::fail(Error::Stale);
    }
    if (auto pv = v37::validate(project, scope); !pv.is_ok()) {
        std::string_view err = pv.error();
        if (err == "DENIED") return ReproResult<std::vector<uint8_t>>::fail(Error::Denied);
        if (err == "STALE_BASE") return ReproResult<std::vector<uint8_t>>::fail(Error::Stale);
        return ReproResult<std::vector<uint8_t>>::fail(Error::Invalid);
    }
    auto obs = observe(project, *row);
    if (!obs.is_ok()) return ReproResult<std::vector<uint8_t>>::fail(obs.error());
    auto [failure, offset] = obs.value();
    std::string raw = Sample::synthetic(failure, offset).to_bytes();
    auto rep = replay(raw);
    if (!rep.is_ok()) return ReproResult<std::vector<uint8_t>>::fail(rep.error());
    if (rep.value() != failure) {
        return ReproResult<std::vector<uint8_t>>::fail(Error::NotReproduced);
    }
    std::vector<uint8_t> out(raw.begin(), raw.end());
    return ReproResult<std::vector<uint8_t>>::ok(std::move(out));
}

} // namespace repro

} // namespace kaiwu::knowledge
