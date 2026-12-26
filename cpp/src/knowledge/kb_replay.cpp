#include "knowledge/knowledge.hpp"
#include "knowledge/time_util.hpp"

#include "contracts/hash.hpp"

#include <algorithm>

namespace kaiwu::knowledge::replay {

namespace {

using kaiwu::base::Json;
using namespace kaiwu::knowledge::detail;

std::string json_sha256(const Json& v) {
    return kaiwu::contracts::sha256_hex(kaiwu::base::dump_json(v));
}

v37::Result<void> req(bool ok, const char* err) {
    return ok ? v37::Result<void>::ok() : v37::Result<void>::err(err);
}

ledger::Record make_successor(const ledger::Record& row, const Stamp& stamp, ledger::State state) {
    ledger::Record next = row;
    auto& e = next.incident;
    e.previous_event_id = e.event_id;
    e.actor = stamp.actor;
    e.at = stamp.at;
    e.evidence_ref = stamp.evidence;
    e.state = state;
    return next;
}

v37::Result<ledger::Record> append_record(
    const std::vector<ledger::Record>& rows,
    ledger::Record next) {
    next.incident.event_id = json_sha256(Json::array({Json("replay-v1"), ledger::to_json(next)}));
    auto chk = ledger::check_append(rows, next);
    if (!chk.is_ok()) return v37::Result<ledger::Record>::err("STALE_BASE");
    if (!chk.value()) return v37::Result<ledger::Record>::err("ID_REUSE");
    return v37::Result<ledger::Record>::ok(std::move(next));
}

std::vector<ledger::Record> case_rows_vec(const Case& c) {
    if (!c.rows) return {};
    size_t n = std::min(c.count(), c.rows->size());
    return std::vector<ledger::Record>(c.rows->begin(), c.rows->begin() + static_cast<std::ptrdiff_t>(n));
}

v37::Result<const ledger::Record*> case_latest(const Case& c, std::string_view event) {
    if (!c.rows || !c.head.scope || !c.head.project || !c.source.scope || !c.source.project) {
        return v37::Result<const ledger::Record*>::err("DENIED");
    }
    size_t n = std::min(c.count(), c.rows->size());
    const ledger::Record* row = nullptr;
    for (size_t i = 0; i < n; ++i) {
        if ((*c.rows)[i].incident.event_id == event) {
            row = &(*c.rows)[i];
            break;
        }
    }
    if (!row) return v37::Result<const ledger::Record*>::err("DENIED");

    const std::string& project = c.head.scope->project_id;
    std::vector<ledger::Record> prefix;
    prefix.reserve(n);
    const ledger::Record* last_for_issue = nullptr;
    for (size_t i = 0; i < n; ++i) {
        const auto& r = (*c.rows)[i];
        if (r.incident.scope != project) {
            return v37::Result<const ledger::Record*>::err("DENIED");
        }
        if (r.incident.issue_id == row->incident.issue_id) {
            if (!c.permit || !c.permit(r)) {
                return v37::Result<const ledger::Record*>::err("DENIED");
            }
            last_for_issue = &r;
        }
        auto chk = ledger::check_append(prefix, r);
        if (!chk.is_ok() || !chk.value()) {
            return v37::Result<const ledger::Record*>::err("CORRUPT_INDEX");
        }
        prefix.push_back(r);
    }
    if (last_for_issue != row) {
        return v37::Result<const ledger::Record*>::err("STALE_BASE");
    }
    return v37::Result<const ledger::Record*>::ok(row);
}

v37::Result<void> case_check_stamp(const Case& c, const ledger::Record& row, const Stamp& stamp) {
    if (!c.head.scope->authorize ||
        !c.head.scope->authorize(v37::Purpose::Evidence, stamp.evidence)) {
        return v37::Result<void>::err("DENIED");
    }
    if (!make_successor(row, stamp, row.incident.state).validate().is_ok()) {
        return v37::Result<void>::err("INVALID_WIRE");
    }
    auto t_stamp = parse_rfc3339(stamp.at);
    auto t_row = parse_rfc3339(row.incident.at);
    if (!t_stamp || !t_row || *t_stamp < *t_row) {
        return v37::Result<void>::err("STALE_BASE");
    }
    return v37::Result<void>::ok();
}

// --- checks.rs helpers ---
v37::Result<std::string_view> confirmation_field(const ledger::Record& row) {
    const auto& e = row.incident;
    const auto& p = row.pattern;
    constexpr std::string_view kPrefix = "confirmation.";
    if (e.assertion_id.rfind(kPrefix, 0) != 0) {
        return v37::Result<std::string_view>::err("PRIVATE_ONLY");
    }
    std::string_view key(e.assertion_id.data() + kPrefix.size(), e.assertion_id.size() - kPrefix.size());
    bool ok = (key == "event.title" || key == "event.date") &&
              e.domain == "graphic" &&
              e.object_ref == "event" &&
              !e.span_us.has_value() &&
              p.version_family == "3.7" &&
              p.unit == "count" &&
              p.threshold == 1 &&
              (p.code == "UNCONFIRMED_FIELD" || p.code == "REVIEW_REJECTED");
    if (!ok) return v37::Result<std::string_view>::err("PRIVATE_ONLY");
    return v37::Result<std::string_view>::ok(key);
}

v37::Result<const char*> check_confirmation(const v37::Project& p, std::string_view key) {
    const v37::Layer* layer = nullptr;
    for (const auto& l : p.layers) {
        if (l.id.value == key && l.kind == v37::LayerKind::Text) {
            layer = &l;
            break;
        }
    }
    if (!layer) return v37::Result<const char*>::err("NEED_EVIDENCE");

    std::string note_id = "note." + std::string(key);
    std::string manual_id = "manual." + std::string(key);
    auto has_bref = [&](const v37::Id& id) {
        return std::find(layer->business_refs.begin(), layer->business_refs.end(), id) !=
               layer->business_refs.end();
    };

    const v37::Finding* note = nullptr;
    for (const auto& f : p.findings) {
        if (f.id.value == note_id && f.target.value == key &&
            f.kind == v37::FindingKind::Observed && has_bref(f.id)) {
            note = &f;
            break;
        }
    }
    if (!note || note->source_ids.size() != 1 || note->source_ids[0].value != manual_id) {
        return v37::Result<const char*>::err("NEED_EVIDENCE");
    }

    const v37::Finding* decision = nullptr;
    for (const auto& f : p.findings) {
        if (f.target.value == key &&
            (f.kind == v37::FindingKind::Confirmed || f.kind == v37::FindingKind::Conflict)) {
            if (decision != nullptr) return v37::Result<const char*>::err("NEED_EVIDENCE");
            decision = &f;
        }
    }
    if (decision) {
        if (decision->source_ids != note->source_ids ||
            !decision->decision_ref.has_value() ||
            !has_bref(decision->id)) {
            return v37::Result<const char*>::err("NEED_EVIDENCE");
        }
    }
    bool is_unresolved = std::any_of(
        p.unresolved.begin(), p.unresolved.end(),
        [&](const v37::Id& id) { return id.value == key; });
    if (is_unresolved) {
        if (decision && decision->kind == v37::FindingKind::Conflict) {
            return v37::Result<const char*>::ok("REVIEW_REJECTED");
        }
        return v37::Result<const char*>::ok("UNCONFIRMED_FIELD");
    }
    if (!decision || decision->kind != v37::FindingKind::Confirmed ||
        !decision->value.has_value() ||
        kaiwu::contracts::sha256_hex(*decision->value) != layer->payload_ref.value) {
        return v37::Result<const char*>::err("NEED_EVIDENCE");
    }
    return v37::Result<const char*>::ok("PASS");
}

v37::Result<std::pair<std::string, std::string>> case_red(
    const Case& c,
    const ledger::Record& row,
    const ledger::Record& origin) {
    if (row.incident.assertion_id.rfind("confirmation.", 0) == 0) {
        auto key_r = confirmation_field(row);
        if (!key_r.is_ok()) return v37::Result<std::pair<std::string, std::string>>::err(key_r.error());
        std::string_view key = key_r.value();
        const v37::Project* proj = nullptr;
        if (!c.rejection.has_value() && row.pattern.code == "UNCONFIRMED_FIELD") {
            if (origin.incident.evidence_ref != ("note." + std::string(key))) {
                return v37::Result<std::pair<std::string, std::string>>::err("NEED_EVIDENCE");
            }
            proj = c.source.project;
        } else if (c.rejection.has_value() && row.pattern.code == "REVIEW_REJECTED") {
            const auto& rej = *c.rejection;
            if (!rej.scope || !rej.project ||
                rej.scope->project_id != c.source.scope->project_id ||
                rej.scope->revision != c.source.scope->revision + 1) {
                return v37::Result<std::pair<std::string, std::string>>::err("STALE_BASE");
            }
            if (auto v = v37::validate(*rej.project, *rej.scope); !v.is_ok()) {
                return v37::Result<std::pair<std::string, std::string>>::err(v.error());
            }
            bool found_conflict = std::any_of(
                rej.project->findings.begin(), rej.project->findings.end(),
                [&](const v37::Finding& f) {
                    return f.kind == v37::FindingKind::Conflict &&
                           f.target.value == key &&
                           f.decision_ref.has_value() &&
                           f.decision_ref->value == origin.incident.evidence_ref;
                });
            if (!found_conflict) {
                return v37::Result<std::pair<std::string, std::string>>::err("NEED_EVIDENCE");
            }
            proj = rej.project;
        } else {
            return v37::Result<std::pair<std::string, std::string>>::err("NEED_EVIDENCE");
        }
        auto actual_r = check_confirmation(*proj, key);
        if (!actual_r.is_ok()) {
            return v37::Result<std::pair<std::string, std::string>>::err(actual_r.error());
        }
        if (std::string_view(actual_r.value()) != row.pattern.code) {
            return v37::Result<std::pair<std::string, std::string>>::err("NOT_REPRODUCED");
        }
        std::string sample_h = json_sha256(Json::array({Json(key), v37::to_json(*proj)}));
        return v37::Result<std::pair<std::string, std::string>>::ok(
            {std::string(actual_r.value()), std::move(sample_h)});
    }

    if (c.rejection.has_value()) {
        return v37::Result<std::pair<std::string, std::string>>::err("INVALID_WIRE");
    }
    auto rows_vec = case_rows_vec(c);
    auto ext = repro::extract(
        *c.source.scope,
        *c.source.project,
        rows_vec,
        row.incident.event_id,
        c.permit);
    if (!ext.is_ok()) {
        const char* code = "PRIVATE_ONLY";
        if (ext.error() == repro::Error::Denied) code = "DENIED";
        else if (ext.error() == repro::Error::NotReproduced) code = "NOT_REPRODUCED";
        return v37::Result<std::pair<std::string, std::string>>::err(code);
    }
    std::string_view sv(reinterpret_cast<const char*>(ext.value().data()), ext.value().size());
    auto rep = repro::replay(sv);
    if (!rep.is_ok()) {
        return v37::Result<std::pair<std::string, std::string>>::err("NOT_REPRODUCED");
    }
    return v37::Result<std::pair<std::string, std::string>>::ok({
        std::string(repro::failure_name(rep.value())),
        kaiwu::contracts::sha256_hex(ext.value()),
    });
}

v37::Result<std::pair<bool, std::string>> case_controls(
    const Case& c,
    const ledger::Record& row,
    const Fix& fix) {
    const auto& p = *c.head.project;
    if (row.incident.assertion_id.rfind("confirmation.", 0) == 0) {
        auto key_r = confirmation_field(row);
        if (!key_r.is_ok()) return v37::Result<std::pair<bool, std::string>>::err(key_r.error());
        std::string_view key = key_r.value();
        auto actual_r = check_confirmation(p, key);
        if (!actual_r.is_ok()) {
            return v37::Result<std::pair<bool, std::string>>::err(actual_r.error());
        }
        const auto& old = c.rejection.has_value() ? *c.rejection->project : *c.source.project;
        v37::Project negative = p;
        v37::Layer* layer = nullptr;
        for (auto& l : negative.layers) {
            if (l.id.value == key) {
                layer = &l;
                break;
            }
        }
        if (!layer) return v37::Result<std::pair<bool, std::string>>::err("NEED_EVIDENCE");
        layer->business_refs.erase(
            std::remove_if(
                layer->business_refs.begin(), layer->business_refs.end(),
                [&](const v37::Id& id) {
                    return std::any_of(p.findings.begin(), p.findings.end(), [&](const v37::Finding& f) {
                        return f.id == id && f.target.value == key && f.kind != v37::FindingKind::Observed;
                    });
                }),
            layer->business_refs.end());
        for (const auto& f : old.findings) {
            if (f.target.value == key && f.kind == v37::FindingKind::Conflict) {
                layer->business_refs.push_back(f.id);
            }
        }
        negative.findings.erase(
            std::remove_if(
                negative.findings.begin(), negative.findings.end(),
                [&](const v37::Finding& f) {
                    return f.target.value == key && f.kind != v37::FindingKind::Observed;
                }),
            negative.findings.end());
        for (const auto& f : old.findings) {
            if (f.target.value == key && f.kind == v37::FindingKind::Conflict) {
                negative.findings.push_back(f);
            }
        }
        if (!std::any_of(
                negative.unresolved.begin(), negative.unresolved.end(),
                [&](const v37::Id& id) { return id.value == key; })) {
            negative.unresolved.push_back(v37::Id{std::string(key)});
        }
        auto neg_r = check_confirmation(negative, key);
        if (!neg_r.is_ok()) return v37::Result<std::pair<bool, std::string>>::err(neg_r.error());
        return v37::Result<std::pair<bool, std::string>>::ok({
            std::string_view(actual_r.value()) == "PASS",
            std::string(neg_r.value()),
        });
    }

    const v37::Layer* layer = nullptr;
    for (const auto& l : p.layers) {
        if (l.id.value == row.incident.object_ref &&
            l.kind == v37::LayerKind::Text &&
            l.visible &&
            l.opacity > 0.0 &&
            !l.parent_id.has_value()) {
            layer = &l;
            break;
        }
    }
    if (!layer) return v37::Result<std::pair<bool, std::string>>::err("NEED_EVIDENCE");

    if (row.incident.assertion_id == repro::ANCHOR) {
        const v37::Board* board = nullptr;
        for (const auto& b : p.boards) {
            if (b.id == layer->board_id && b.unit == v37::Unit::Px) {
                board = &b;
                break;
            }
        }
        if (!board) return v37::Result<std::pair<bool, std::string>>::err("NEED_EVIDENCE");
        double w = board->width, h = board->height;
        auto check = [&](double x, double y) -> std::optional<repro::Failure> {
            if (x < 0.0) return repro::Failure::Left;
            if (x >= w) return repro::Failure::Right;
            if (y < 0.0) return repro::Failure::Above;
            if (y >= h) return repro::Failure::Below;
            return std::nullopt;
        };
        std::optional<repro::Failure> probe;
        if (fix.old_failure == "Left") probe = check(-1.0, 0.0);
        else if (fix.old_failure == "Right") probe = check(w, 0.0);
        else if (fix.old_failure == "Above") probe = check(0.0, -1.0);
        else if (fix.old_failure == "Below") probe = check(0.0, h);
        if (!probe.has_value()) {
            return v37::Result<std::pair<bool, std::string>>::err("NOT_REPRODUCED");
        }
        bool pos_ok = !check(layer->matrix[4], layer->matrix[5]).has_value();
        return v37::Result<std::pair<bool, std::string>>::ok({
            pos_ok,
            std::string(repro::failure_name(*probe)),
        });
    }

    if (p.timelines.size() != 1) {
        return v37::Result<std::pair<bool, std::string>>::err("NEED_EVIDENCE");
    }
    const auto& timeline = p.timelines[0];
    const v37::Marker* marker = nullptr;
    for (const auto& m : timeline.markers) {
        if (m.id.value == "date") {
            marker = &m;
            break;
        }
    }
    if (!marker) return v37::Result<std::pair<bool, std::string>>::err("NEED_EVIDENCE");
    const v37::Track* track = nullptr;
    for (const auto& t : timeline.tracks) {
        if (t.target == layer->id && t.property == "accent") {
            if (track != nullptr) return v37::Result<std::pair<bool, std::string>>::err("NEED_EVIDENCE");
            track = &t;
        }
    }
    if (!track || track->keys.size() != 3) {
        return v37::Result<std::pair<bool, std::string>>::err("NEED_EVIDENCE");
    }
    const auto& start = track->keys[0];
    const auto& on = track->keys[1];
    const auto& off = track->keys[2];
    bool marker_src_ok = marker->source == v37::MarkerSource::Manual ||
        (marker->source == v37::MarkerSource::Audio &&
         marker->source_ref.has_value() &&
         std::any_of(p.sources.begin(), p.sources.end(), [&](const v37::Source& s) {
             return s.id == *marker->source_ref && s.track == v37::Medium::Audio;
         }));
    if (track->interpolation != v37::Interpolation::Step ||
        track->channel.value != "visual" ||
        start.t.value != 0 ||
        start.v != 0.0 || on.v != 1.0 || off.v != 0.0 ||
        marker->at_us >= timeline.duration_us ||
        !marker_src_ok) {
        return v37::Result<std::pair<bool, std::string>>::err("NEED_EVIDENCE");
    }
    auto check_delta = [](int64_t delta) -> std::optional<repro::Failure> {
        if (delta < -80'000) return repro::Failure::Early;
        if (delta > 80'000) return repro::Failure::Late;
        return std::nullopt;
    };
    auto probe = check_delta(fix.old_failure == "Early" ? -80'001 : 80'001);
    if (!probe.has_value()) {
        return v37::Result<std::pair<bool, std::string>>::err("NOT_REPRODUCED");
    }
    int64_t actual_delta = static_cast<int64_t>(on.t.value) - static_cast<int64_t>(marker->at_us.value);
    return v37::Result<std::pair<bool, std::string>>::ok({
        !check_delta(actual_delta).has_value(),
        std::string(repro::failure_name(*probe)),
    });
}

v37::Result<Fix> case_fix(const Case& c, std::string_view triage, Stamp stamp) {
    auto row_r = case_latest(c, triage);
    if (!row_r.is_ok()) return v37::Result<Fix>::err(row_r.error());
    const auto& row = *row_r.value();
    const auto& e = row.incident;
    if (e.state != ledger::State::Triaged ||
        c.source.scope->project_id != e.scope ||
        c.source.scope->revision != e.project_rev ||
        c.source.project->pin_hash.value != e.pin_hash) {
        return v37::Result<Fix>::err("STALE_BASE");
    }
    size_t n = std::min(c.count(), c.rows->size());
    const ledger::Record* origin = nullptr;
    for (size_t i = n; i > 0; --i) {
        const auto& r = (*c.rows)[i - 1];
        if (r.incident.issue_id == e.issue_id &&
            (r.incident.state == ledger::State::Open || r.incident.state == ledger::State::Reopened)) {
            origin = &r;
            break;
        }
    }
    if (!origin) return v37::Result<Fix>::err("CORRUPT_INDEX");
    if (origin->incident.project_rev != e.project_rev ||
        origin->incident.pin_hash != e.pin_hash ||
        origin->incident.environment_hash != e.environment_hash) {
        return v37::Result<Fix>::err("CORRUPT_INDEX");
    }
    if (auto s = case_check_stamp(c, row, stamp); !s.is_ok()) {
        return v37::Result<Fix>::err(s.error());
    }
    if (auto v = v37::validate(*c.source.project, *c.source.scope); !v.is_ok()) {
        return v37::Result<Fix>::err(v.error());
    }
    auto red_r = case_red(c, row, *origin);
    if (!red_r.is_ok()) return v37::Result<Fix>::err(red_r.error());
    auto [old_failure, sample_hash] = red_r.value();

    uint64_t revision = c.head.scope->revision;
    uint64_t min_rev = c.rejection.has_value() ? c.rejection->scope->revision : c.source.scope->revision;
    if (revision <= min_rev) return v37::Result<Fix>::err("STALE_BASE");
    if (auto v = v37::validate(*c.head.project, *c.head.scope); !v.is_ok()) {
        return v37::Result<Fix>::err(v.error());
    }
    Json rej_json = c.rejection.has_value() ? v37::to_json(*c.rejection->project) : Json::null();
    std::string source_hash = json_sha256(Json::array({
        ledger::to_json(row),
        ledger::to_json(*origin),
        v37::to_json(*c.source.project),
        std::move(rej_json),
    }));
    std::string head_hash = json_sha256(v37::to_json(*c.head.project));
    return v37::Result<Fix>::ok(Fix{
        std::string(triage),
        std::move(stamp),
        revision,
        std::move(source_hash),
        std::move(head_hash),
        std::move(old_failure),
        std::move(sample_hash),
    });
}

v37::Result<std::pair<Report, std::optional<ledger::Record>>> case_retest(
    const Case& c,
    const Fix& fix,
    Stamp stamp) {
    auto recomputed = case_fix(c, fix.triage, fix.stamp);
    if (!recomputed.is_ok()) {
        return v37::Result<std::pair<Report, std::optional<ledger::Record>>>::err(recomputed.error());
    }
    if (recomputed.value() != fix) {
        return v37::Result<std::pair<Report, std::optional<ledger::Record>>>::err("STALE_BASE");
    }
    auto row_r = case_latest(c, fix.triage);
    if (!row_r.is_ok()) {
        return v37::Result<std::pair<Report, std::optional<ledger::Record>>>::err(row_r.error());
    }
    const auto& row = *row_r.value();
    if (auto s = case_check_stamp(c, row, stamp); !s.is_ok()) {
        return v37::Result<std::pair<Report, std::optional<ledger::Record>>>::err(s.error());
    }
    auto t_s = parse_rfc3339(stamp.at);
    auto t_f = parse_rfc3339(fix.stamp.at);
    if (!t_s || !t_f || *t_s < *t_f) {
        return v37::Result<std::pair<Report, std::optional<ledger::Record>>>::err("STALE_BASE");
    }
    auto ctrl_r = case_controls(c, row, fix);
    if (!ctrl_r.is_ok()) {
        return v37::Result<std::pair<Report, std::optional<ledger::Record>>>::err(ctrl_r.error());
    }
    auto fix_id_r = fix.id();
    if (!fix_id_r.is_ok()) {
        return v37::Result<std::pair<Report, std::optional<ledger::Record>>>::err(fix_id_r.error());
    }
    Report report{
        fix_id_r.value(),
        std::move(stamp),
        ctrl_r.value().first,
        std::move(ctrl_r.value().second),
    };
    if (!report.positive_passed || report.negative_failure != fix.old_failure) {
        return v37::Result<std::pair<Report, std::optional<ledger::Record>>>::ok(
            {std::move(report), std::nullopt});
    }
    auto rep_id_r = report.id();
    if (!rep_id_r.is_ok()) {
        return v37::Result<std::pair<Report, std::optional<ledger::Record>>>::err(rep_id_r.error());
    }
    ledger::Record resolved = make_successor(row, report.stamp, ledger::State::Resolved);
    resolved.incident.project_rev = fix.revision;
    resolved.incident.pin_hash = c.head.project->pin_hash.value;
    resolved.incident.fix_ref = report.fix_ref;
    resolved.incident.replay_ref = rep_id_r.value();
    resolved.incident.actual = "PASS";

    auto rows_vec = case_rows_vec(c);
    auto app_r = append_record(rows_vec, std::move(resolved));
    if (!app_r.is_ok()) {
        return v37::Result<std::pair<Report, std::optional<ledger::Record>>>::err(app_r.error());
    }
    return v37::Result<std::pair<Report, std::optional<ledger::Record>>>::ok(
        {std::move(report), std::move(app_r.value())});
}

v37::Result<ledger::Record> case_close(
    const Case& c,
    std::string_view resolved_event,
    const Fix& fix,
    const Report& report,
    Stamp signer,
    const std::function<bool(const ledger::Record&, const Stamp&)>& approved) {
    auto row_r = case_latest(c, resolved_event);
    if (!row_r.is_ok()) return v37::Result<ledger::Record>::err(row_r.error());
    const auto& row = *row_r.value();
    if (row.incident.state != ledger::State::Resolved) {
        return v37::Result<ledger::Record>::err("STALE_BASE");
    }
    if (auto s = case_check_stamp(c, row, signer); !s.is_ok()) {
        return v37::Result<ledger::Record>::err(s.error());
    }
    bool forbidden_actor = signer.actor == "mcp" ||
                           signer.actor == "workbench" ||
                           signer.actor == fix.stamp.actor ||
                           signer.actor == report.stamp.actor ||
                           signer.actor == row.incident.owner;
    if (forbidden_actor ||
        !c.head.scope->authorize ||
        !c.head.scope->authorize(v37::Purpose::Approval, signer.evidence)) {
        return v37::Result<ledger::Record>::err("DENIED");
    }

    size_t n = std::min(c.count(), c.rows->size());
    size_t index = n;
    for (size_t i = 0; i < n; ++i) {
        if ((*c.rows)[i] == row) {
            index = i;
            break;
        }
    }
    if (index == n) return v37::Result<ledger::Record>::err("CORRUPT_INDEX");

    Case before = c;
    before.use_prefix = true;
    before.rows_len = index;
    auto ret_r = case_retest(before, fix, report.stamp);
    if (!ret_r.is_ok()) return v37::Result<ledger::Record>::err(ret_r.error());
    const auto& [verified, expected] = ret_r.value();
    if (verified != report || !expected.has_value() || *expected != row) {
        return v37::Result<ledger::Record>::err("CORRUPT_INDEX");
    }
    if (!approved || !approved(row, signer)) {
        return v37::Result<ledger::Record>::err("DENIED");
    }
    auto rows_vec = case_rows_vec(c);
    return append_record(rows_vec, make_successor(row, signer, ledger::State::Closed));
}

} // namespace

v37::Result<std::string> Fix::id() const {
    return v37::Result<std::string>::ok(json_sha256(Json::array({Json("fix-v1"), to_json(*this)})));
}

v37::Result<std::string> Report::id() const {
    return v37::Result<std::string>::ok(json_sha256(Json::array({Json("retest-v1"), to_json(*this)})));
}

Json to_json(const Stamp& s) {
    return Json::object({
        {"actor", Json(s.actor)},
        {"at", Json(s.at)},
        {"evidence", Json(s.evidence)},
    });
}

Json to_json(const Fix& f) {
    return Json::object({
        {"triage", Json(f.triage)},
        {"stamp", to_json(f.stamp)},
        {"revision", Json(f.revision)},
        {"sourceHash", Json(f.source_hash)},
        {"headHash", Json(f.head_hash)},
        {"oldFailure", Json(f.old_failure)},
        {"sampleHash", Json(f.sample_hash)},
    });
}

Json to_json(const Report& r) {
    return Json::object({
        {"fixRef", Json(r.fix_ref)},
        {"stamp", to_json(r.stamp)},
        {"positivePassed", Json(r.positive_passed)},
        {"negativeFailure", Json(r.negative_failure)},
    });
}

Json to_json(const Journal& j) {
    Json::Array fixes;
    fixes.reserve(j.fixes.size());
    for (const auto& f : j.fixes) fixes.push_back(to_json(f));
    Json::Array reports;
    reports.reserve(j.reports.size());
    for (const auto& r : j.reports) reports.push_back(to_json(r));
    return Json::object({
        {"fixes", Json(std::move(fixes))},
        {"reports", Json(std::move(reports))},
    });
}

v37::Result<Stamp> stamp_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 3) {
        return v37::Result<Stamp>::err("INVALID_WIRE");
    }
    const auto& obj = j.as_object();
    const Json* ja = obj.get("actor");
    const Json* jat = obj.get("at");
    const Json* je = obj.get("evidence");
    if (!ja || !jat || !je) return v37::Result<Stamp>::err("INVALID_WIRE");
    auto a = ja->try_string();
    auto at = jat->try_string();
    auto ev = je->try_string();
    if (!a || !at || !ev) return v37::Result<Stamp>::err("INVALID_WIRE");
    return v37::Result<Stamp>::ok(Stamp{std::string(*a), std::string(*at), std::string(*ev)});
}

v37::Result<Fix> fix_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 7) {
        return v37::Result<Fix>::err("INVALID_WIRE");
    }
    const auto& obj = j.as_object();
    const Json* jt = obj.get("triage");
    const Json* js = obj.get("stamp");
    const Json* jr = obj.get("revision");
    const Json* jsh = obj.get("sourceHash");
    const Json* jhh = obj.get("headHash");
    const Json* jof = obj.get("oldFailure");
    const Json* jsmp = obj.get("sampleHash");
    if (!jt || !js || !jr || !jsh || !jhh || !jof || !jsmp) {
        return v37::Result<Fix>::err("INVALID_WIRE");
    }
    auto t = jt->try_string();
    auto st = stamp_from_json(*js);
    auto rev = jr->try_uint64();
    auto sh = jsh->try_string();
    auto hh = jhh->try_string();
    auto of = jof->try_string();
    auto smp = jsmp->try_string();
    if (!t || !st.is_ok() || !rev || !sh || !hh || !of || !smp) {
        return v37::Result<Fix>::err("INVALID_WIRE");
    }
    return v37::Result<Fix>::ok(Fix{
        std::string(*t),
        std::move(st.value()),
        *rev,
        std::string(*sh),
        std::string(*hh),
        std::string(*of),
        std::string(*smp),
    });
}

v37::Result<Report> report_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 4) {
        return v37::Result<Report>::err("INVALID_WIRE");
    }
    const auto& obj = j.as_object();
    const Json* jf = obj.get("fixRef");
    const Json* js = obj.get("stamp");
    const Json* jp = obj.get("positivePassed");
    const Json* jn = obj.get("negativeFailure");
    if (!jf || !js || !jp || !jn) return v37::Result<Report>::err("INVALID_WIRE");
    auto f = jf->try_string();
    auto st = stamp_from_json(*js);
    auto p = jp->try_bool();
    auto n = jn->try_string();
    if (!f || !st.is_ok() || !p || !n) return v37::Result<Report>::err("INVALID_WIRE");
    return v37::Result<Report>::ok(Report{
        std::string(*f),
        std::move(st.value()),
        *p,
        std::string(*n),
    });
}

v37::Result<Journal> journal_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 2) {
        return v37::Result<Journal>::err("INVALID_WIRE");
    }
    const auto& obj = j.as_object();
    const Json* jf = obj.get("fixes");
    const Json* jr = obj.get("reports");
    if (!jf || !jr || !jf->is_array() || !jr->is_array()) {
        return v37::Result<Journal>::err("INVALID_WIRE");
    }
    Journal out;
    for (const auto& item : jf->as_array()) {
        auto f = fix_from_json(item);
        if (!f.is_ok()) return v37::Result<Journal>::err(f.error());
        out.fixes.push_back(std::move(f.value()));
    }
    for (const auto& item : jr->as_array()) {
        auto r = report_from_json(item);
        if (!r.is_ok()) return v37::Result<Journal>::err(r.error());
        out.reports.push_back(std::move(r.value()));
    }
    return v37::Result<Journal>::ok(std::move(out));
}

v37::Result<std::string> Journal::submit(const Case& c, std::string_view triage, Stamp stamp) {
    auto fix_r = case_fix(c, triage, std::move(stamp));
    if (!fix_r.is_ok()) return v37::Result<std::string>::err(fix_r.error());
    Fix fix = std::move(fix_r.value());
    auto id_r = fix.id();
    if (!id_r.is_ok()) return id_r;
    for (const auto& old : fixes) {
        if (old.triage == triage && old.revision >= fix.revision) {
            if (old != fix) return v37::Result<std::string>::err("STALE_BASE");
            return id_r;
        }
    }
    fixes.push_back(std::move(fix));
    return id_r;
}

v37::Result<std::pair<Report, std::optional<ledger::Record>>> Journal::retest(
    const Case& c,
    std::string_view fix_id,
    Stamp stamp) {
    const Fix* found = nullptr;
    for (const auto& f : fixes) {
        auto fid = f.id();
        if (fid.is_ok() && fid.value() == fix_id) {
            found = &f;
            break;
        }
    }
    if (!found) {
        return v37::Result<std::pair<Report, std::optional<ledger::Record>>>::err("NEED_EVIDENCE");
    }
    auto res = case_retest(c, *found, std::move(stamp));
    if (!res.is_ok()) return res;
    const auto& rep = res.value().first;
    auto it = std::find_if(reports.begin(), reports.end(), [&](const Report& r) {
        return r.fix_ref == fix_id;
    });
    if (it != reports.end()) {
        if (*it != rep) {
            return v37::Result<std::pair<Report, std::optional<ledger::Record>>>::err("STALE_BASE");
        }
    } else {
        reports.push_back(rep);
    }
    return res;
}

v37::Result<ledger::Record> Journal::close(
    const Case& c,
    std::string_view resolved_event,
    Stamp signer,
    const std::function<bool(const ledger::Record&, const Stamp&)>& approved) const {
    auto row_r = case_latest(c, resolved_event);
    if (!row_r.is_ok()) return v37::Result<ledger::Record>::err(row_r.error());
    const auto& e = row_r.value()->incident;
    if (!e.fix_ref.has_value() || !e.replay_ref.has_value()) {
        return v37::Result<ledger::Record>::err("NEED_EVIDENCE");
    }
    const Fix* fix = nullptr;
    for (const auto& f : fixes) {
        auto fid = f.id();
        if (fid.is_ok() && fid.value() == *e.fix_ref) {
            fix = &f;
            break;
        }
    }
    if (!fix) return v37::Result<ledger::Record>::err("NEED_EVIDENCE");
    const Report* rep = nullptr;
    for (const auto& r : reports) {
        auto rid = r.id();
        if (rid.is_ok() && rid.value() == *e.replay_ref) {
            rep = &r;
            break;
        }
    }
    if (!rep) return v37::Result<ledger::Record>::err("NEED_EVIDENCE");
    return case_close(c, resolved_event, *fix, *rep, std::move(signer), approved);
}

v37::Result<std::optional<ledger::Record>> reopen(
    const std::vector<ledger::Record>& rows,
    std::string_view closed_event,
    std::string_view occurrence_event,
    std::string_view project,
    const std::function<bool(const ledger::Record&)>& permit) {
    auto find_event = [&](std::string_view id) -> const ledger::Record* {
        for (const auto& r : rows) {
            if (r.incident.event_id == id) return &r;
        }
        return nullptr;
    };
    const ledger::Record* old_r = find_event(closed_event);
    const ledger::Record* new_r = find_event(occurrence_event);
    if (!old_r || !new_r) {
        return v37::Result<std::optional<ledger::Record>>::err("DENIED");
    }
    const auto& a = old_r->incident;
    const auto& b = new_r->incident;

    std::vector<ledger::Record> prefix;
    prefix.reserve(rows.size());
    for (const auto& r : rows) {
        if (r.incident.scope != project) {
            return v37::Result<std::optional<ledger::Record>>::err("DENIED");
        }
        if (r.incident.issue_id == a.issue_id || r.incident.issue_id == b.issue_id) {
            if (!permit || !permit(r)) {
                return v37::Result<std::optional<ledger::Record>>::err("DENIED");
            }
        }
        auto chk = ledger::check_append(prefix, r);
        if (!chk.is_ok() || !chk.value()) {
            return v37::Result<std::optional<ledger::Record>>::err("CORRUPT_INDEX");
        }
        prefix.push_back(r);
    }

    if (a.state != ledger::State::Closed ||
        b.state != ledger::State::Triaged ||
        a.issue_id == b.issue_id ||
        a.fingerprint != b.fingerprint ||
        b.project_rev <= a.project_rev) {
        return v37::Result<std::optional<ledger::Record>>::err("STALE_BASE");
    }

    const ledger::Record* original = nullptr;
    for (auto it = rows.rbegin(); it != rows.rend(); ++it) {
        if (it->incident.issue_id == b.issue_id && it->incident.state == ledger::State::Open) {
            original = &(*it);
            break;
        }
    }
    if (!original) return v37::Result<std::optional<ledger::Record>>::err("CORRUPT_INDEX");
    if (original->incident.project_rev != b.project_rev ||
        original->incident.pin_hash != b.pin_hash ||
        original->incident.environment_hash != b.environment_hash) {
        return v37::Result<std::optional<ledger::Record>>::err("CORRUPT_INDEX");
    }

    ledger::Record next = *new_r;
    next.incident.evidence_ref = original->incident.evidence_ref;
    next.incident.issue_id = a.issue_id;
    next.incident.previous_event_id = std::string(closed_event);
    next.incident.state = ledger::State::Reopened;
    next.incident.replay_ref = std::string(occurrence_event);
    next.incident.event_id = json_sha256(Json::array({
        Json("recurrence-v1"),
        Json(closed_event),
        Json(occurrence_event),
    }));

    auto chk = ledger::check_append(rows, next);
    if (!chk.is_ok()) return v37::Result<std::optional<ledger::Record>>::err("STALE_BASE");
    if (!chk.value()) return v37::Result<std::optional<ledger::Record>>::ok(std::nullopt);

    for (const auto& r : rows) {
        if (r.incident.state == ledger::State::Reopened &&
            r.incident.replay_ref.has_value() &&
            *r.incident.replay_ref == occurrence_event) {
            return v37::Result<std::optional<ledger::Record>>::err("ID_REUSE");
        }
    }

    size_t pos_old = static_cast<size_t>(old_r - rows.data());
    size_t pos_orig = static_cast<size_t>(original - rows.data());
    if (pos_old >= pos_orig) {
        return v37::Result<std::optional<ledger::Record>>::err("STALE_BASE");
    }

    const ledger::Record* last_b = nullptr;
    for (auto it = rows.rbegin(); it != rows.rend(); ++it) {
        if (it->incident.issue_id == b.issue_id) {
            last_b = &(*it);
            break;
        }
    }
    if (last_b != new_r) {
        return v37::Result<std::optional<ledger::Record>>::err("STALE_BASE");
    }

    return v37::Result<std::optional<ledger::Record>>::ok(std::move(next));
}

} // namespace kaiwu::knowledge::replay
