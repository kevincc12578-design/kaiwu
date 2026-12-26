// Local delivery checks, reviewed rejections, K07 shadow forks and K08/I17 workflow.
// Reconstruct every ticket from approved history; never take incident text or verdicts from a client.
#include "project/authoring_internal.hpp"

#include "base/fs_util.hpp"
#include "base/json.hpp"
#include "contracts/hash.hpp"
#include "knowledge/knowledge.hpp"

#include <algorithm>
#include <array>
#include <cstdint>
#include <functional>
#include <limits>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::project {

using kaiwu::base::Json;

namespace {

using namespace detail::authoring;
namespace ledger = kb::ledger;
namespace triage = kb::triage;
namespace repro = kb::repro;
namespace replay = kb::replay;
namespace candidates = kb::candidates;
namespace query = kb::query;

v37::Result<std::string_view> poster_field(std::string_view key) {
    if (key == TITLE || key == DATE) {
        return v37::Result<std::string_view>::ok(key);
    }
    return v37::Result<std::string_view>::err("DENIED");
}

struct WorkflowOp {
    enum class Kind {
        Triage,
        Fix,
        Retest,
        Close,
        Reopen,
        Sample,
        Candidate,
        Card,
    };
    Kind kind = Kind::Fix;
    ledger::Cause cause = ledger::Cause::Unresolved;
    v37::Hash retest_hash;
    v37::Id reopen_id;
    candidates::Change candidate_change;
};

struct WorkflowReq {
    v37::Rev base_rev;
    v37::Id request_id;
    v37::Id event_id;
    WorkflowOp operation;
};

constexpr std::array<std::pair<WorkflowOp::Kind, std::string_view>, 4> kBareWorkflowOps{{
    {WorkflowOp::Kind::Fix, "fix"},
    {WorkflowOp::Kind::Close, "close"},
    {WorkflowOp::Kind::Sample, "sample"},
    {WorkflowOp::Kind::Card, "card"},
}};

Json workflow_op_to_json(const WorkflowOp& op) {
    for (const auto& [k, name] : kBareWorkflowOps) {
        if (op.kind == k) return Json(name);
    }
    switch (op.kind) {
        case WorkflowOp::Kind::Triage:
            return Json::object({{"triage", ledger::to_json(op.cause)}});
        case WorkflowOp::Kind::Retest:
            return Json::object({{"retest", v37::to_json(op.retest_hash)}});
        case WorkflowOp::Kind::Reopen:
            return Json::object({{"reopen", v37::to_json(op.reopen_id)}});
        case WorkflowOp::Kind::Candidate:
            return Json::object({{"candidate", candidates::to_json(op.candidate_change)}});
        default:
            return Json::null();
    }
}

Json workflow_req_to_json(const WorkflowReq& req) {
    return Json::object({
        {"baseRev", v37::to_json(req.base_rev)},
        {"requestId", v37::to_json(req.request_id)},
        {"eventId", v37::to_json(req.event_id)},
        {"operation", workflow_op_to_json(req.operation)},
    });
}

v37::Result<WorkflowOp> workflow_op_from_json(const Json& j) {
    WorkflowOp op;
    if (j.is_string()) {
        for (const auto& [k, name] : kBareWorkflowOps) {
            if (j.as_string() == name) {
                op.kind = k;
                return v37::Result<WorkflowOp>::ok(std::move(op));
            }
        }
        return v37::Result<WorkflowOp>::err("INVALID_WIRE");
    }
    if (j.is_object() && j.as_object().size() == 1) {
        const auto& [k, v] = *j.as_object().begin();
        if (k == "triage" && v.is_string()) {
            if (auto c = ledger::cause_from_string(v.as_string())) {
                op.kind = WorkflowOp::Kind::Triage;
                op.cause = *c;
                return v37::Result<WorkflowOp>::ok(std::move(op));
            }
        } else if (k == "retest" && v.is_string()) {
            op.kind = WorkflowOp::Kind::Retest;
            op.retest_hash = v37::Hash{v.as_string()};
            return v37::Result<WorkflowOp>::ok(std::move(op));
        } else if (k == "reopen" && v.is_string()) {
            op.kind = WorkflowOp::Kind::Reopen;
            op.reopen_id = v37::Id{v.as_string()};
            return v37::Result<WorkflowOp>::ok(std::move(op));
        } else if (k == "candidate") {
            if (auto ch = candidates::change_from_json(v)) {
                op.kind = WorkflowOp::Kind::Candidate;
                op.candidate_change = std::move(ch.value());
                return v37::Result<WorkflowOp>::ok(std::move(op));
            }
        }
    }
    return v37::Result<WorkflowOp>::err("INVALID_WIRE");
}

v37::Result<WorkflowReq> workflow_req_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::exact(j, 4);
    WorkflowReq req;
    r.wire("baseRev", req.base_rev);
    r.str("requestId", req.request_id.value);
    r.str("eventId", req.event_id.value);
    r.custom("operation", req.operation, workflow_op_from_json);
    return r.finish(std::move(req));
}

v37::Result<ledger::Record> previous_record(
    const std::vector<ledger::Record>& rows,
    size_t count,
    const ledger::Record& row) {
    if (!row.incident.previous_event_id.has_value()) {
        return v37::Result<ledger::Record>::err("CORRUPT_INDEX");
    }
    const std::string& key = *row.incident.previous_event_id;
    for (size_t i = 0; i < count; ++i) {
        if (rows[i].incident.event_id == key) {
            return v37::Result<ledger::Record>::ok(rows[i]);
        }
    }
    return v37::Result<ledger::Record>::err("CORRUPT_INDEX");
}

v37::Result<v37::Hash> close_binding(const ledger::Record& row, v37::Nat epoch) {
    return digest_json(Json::array({
        Json("kaiwu.independent.close.v1"),
        v37::to_json(epoch),
        ledger::to_json(row),
    }));
}

struct NotebookCtx {
    const detail::History* h = nullptr;
    const detail::State* state = nullptr;
    const Access* access = nullptr;
    const v37::Time* now = nullptr;

    v37::Scope make_scope(
        uint64_t revision,
        std::function<bool(v37::Purpose, std::string_view)> authorize) const {
        return detail::make_scope(state->policy.project_id.value, revision, state->eu, std::move(authorize));
    }

    v37::Result<const GraphicSnapshot*> at(uint64_t rev) const {
        return h->verified_at(*state, *access, rev, *now);
    }

    v37::Result<Json> origin(std::string_view key, uint64_t revision, bool reject) const {
        if (auto f = poster_field(key); !f) return v37::Result<Json>::err(f.error());
        auto s_res = at(revision);
        if (!s_res) return v37::Result<Json>::err(s_res.error());
        const GraphicSnapshot* s = s_res.value();

        std::string note = "note." + std::string(key);
        if (!contains_id(access->targets, key) || !access->allows(v37::Purpose::Evidence, note)) {
            return v37::Result<Json>::err("DENIED");
        }

        Json o = Json::object({
            {"projectId", v37::to_json(state->policy.project_id)},
            {"revision", Json(revision)},
            {"objectId", Json("event")},
            {"sourceIds", Json::array({Json("manual." + std::string(key))})},
            {"steps", Json::array({
                Json("定位 " + std::string(key)),
                Json("对照原始意见和当前修订的签字状态"),
            })},
            {"expected", Json("交稿字段经人工确认")},
            {"actual", Json("未确认")},
            {"kind", Json("ui")},
            {"verdict", Json("FAIL")},
            {"checkId", Json("confirmation." + std::string(key))},
            {"evidenceRef", Json(note)},
        });

        if (reject) {
            if (revision == std::numeric_limits<uint64_t>::max()) {
                return v37::Result<Json>::err("STALE_BASE");
            }
            auto next_res = at(revision + 1);
            if (!next_res) return v37::Result<Json>::err(next_res.error());
            const v37::Finding* finding = nullptr;
            for (const auto& f : next_res.value()->document.project.findings) {
                if (f.target.value == key && f.kind == v37::FindingKind::Conflict) {
                    finding = &f;
                    break;
                }
            }
            if (!finding || !finding->decision_ref.has_value()) {
                return v37::Result<Json>::err("NEED_EVIDENCE");
            }
            const v37::Id& decision = *finding->decision_ref;
            bool committed = std::any_of(
                state->events.begin(), state->events.end(),
                [&](const Event& ev) {
                    return ev.command.base_rev.value == revision &&
                           ev.command.action == v37::Action::Commit &&
                           ev.reply.status == v37::Status::Ok &&
                           ev.command.approval_ref == decision;
                });
            if (!access->allows(v37::Purpose::Evidence, decision.value) ||
                !access->allows(v37::Purpose::Decision, decision.value) ||
                !committed) {
                return v37::Result<Json>::err("DENIED");
            }
            if (!finding->value.has_value()) {
                return v37::Result<Json>::err("NEED_EVIDENCE");
            }
            auto cur_val = layer_value(*s, key);
            if (!cur_val) return v37::Result<Json>::err(cur_val.error());

            o.erase("verdict");
            o.erase("checkId");
            o["kind"] = Json("reject");
            o["decisionRef"] = v37::to_json(decision);
            o["decisionRevision"] = Json(revision + 1);
            o["target"] = Json(key);
            o["evidenceRef"] = v37::to_json(decision);
            o["actual"] = Json("人工驳回「" + std::string(cur_val.value()) + "」 · " + *finding->value);
        } else {
            bool has_conflict = std::any_of(
                s->document.project.findings.begin(), s->document.project.findings.end(),
                [&](const v37::Finding& f) {
                    return f.target.value == key && f.kind == v37::FindingKind::Conflict;
                });
            if (!contains_id(s->document.project.unresolved, key) || has_conflict) {
                return v37::Result<Json>::err("NEED_EVIDENCE");
            }
        }
        return v37::Result<Json>::ok(std::move(o));
    }

    v37::Result<Json> anchor(std::string_view key, uint64_t revision) const {
        if (auto f = poster_field(key); !f) return v37::Result<Json>::err(f.error());
        auto snap_res = at(revision);
        if (!snap_res) return v37::Result<Json>::err(snap_res.error());
        const GraphicSnapshot* snap = snap_res.value();

        auto text_res = find_layer(*snap, key);
        if (!text_res) return v37::Result<Json>::err(text_res.error());
        const v37::Layer* text = text_res.value();

        const v37::Board* board = nullptr;
        for (const auto& b : snap->document.project.boards) {
            if (b.id == text->board_id && b.unit == v37::Unit::Px) { board = &b; break; }
        }
        if (!board) return v37::Result<Json>::err("NEED_EVIDENCE");

        std::string note = "note." + std::string(key);
        if (!contains_id(access->targets, key) ||
            !access->allows(v37::Purpose::Evidence, note) ||
            text->kind != v37::LayerKind::Text ||
            !text->visible ||
            text->opacity <= 0.0 ||
            text->parent_id.has_value()) {
            return v37::Result<Json>::err("DENIED");
        }
        double x = text->matrix[4];
        double y = text->matrix[5];
        if (x >= 0.0 && x < board->width && y >= 0.0 && y < board->height) {
            return v37::Result<Json>::ok(Json::null());
        }
        return v37::Result<Json>::ok(Json::object({
            {"projectId", v37::to_json(state->policy.project_id)},
            {"revision", Json(revision)},
            {"objectId", Json(key)},
            {"sourceIds", Json::array({Json("manual." + std::string(key))})},
            {"steps", Json::array({Json("定位文字图层"), Json("核对文字锚点与画板边界")})},
            {"expected", Json("文字锚点位于画板内")},
            {"actual", Json("文字锚点越界")},
            {"kind", Json("ui")},
            {"verdict", Json("FAIL")},
            {"checkId", Json(repro::ANCHOR)},
            {"evidenceRef", Json(note)},
        }));
    }

    template <typename T>
    v37::Result<T> with_case(
        const std::vector<ledger::Record>& rows,
        size_t rows_len,
        bool use_prefix,
        const ledger::Record& origin_row,
        uint64_t revision,
        std::optional<std::string_view> approval,
        const std::function<v37::Result<T>(const replay::Case&)>& run) const {
        auto permit = [this](const ledger::Record& r) -> bool {
            return contains_id(access->targets, r.incident.object_ref) &&
                   access->allows(v37::Purpose::Evidence, r.incident.evidence_ref);
        };
        auto authorize = [this, approval](v37::Purpose p, std::string_view key) -> bool {
            if (p == v37::Purpose::Approval) {
                return approval.has_value() && *approval == key &&
                       access->allows(v37::Purpose::Decision, key);
            }
            return access->allows(p, key);
        };
        uint64_t rev = origin_row.incident.project_rev;
        if (rev == std::numeric_limits<uint64_t>::max()) {
            return v37::Result<T>::err("STALE_BASE");
        }
        v37::Scope src_scope = make_scope(rev, authorize);
        v37::Scope dec_scope = make_scope(rev + 1, authorize);
        v37::Scope head_scope = make_scope(revision, authorize);

        auto src_snap = at(rev);
        if (!src_snap) return v37::Result<T>::err(src_snap.error());
        auto head_snap = at(revision);
        if (!head_snap) return v37::Result<T>::err(head_snap.error());

        std::optional<replay::Snapshot> rej_snap;
        if (origin_row.pattern.code == "REVIEW_REJECTED") {
            auto dec_snap = at(dec_scope.revision);
            if (!dec_snap) return v37::Result<T>::err(dec_snap.error());
            rej_snap = replay::Snapshot{&dec_snap.value()->document.project, &dec_scope};
        }

        replay::Case c{
            &rows,
            rows_len,
            use_prefix,
            replay::Snapshot{&src_snap.value()->document.project, &src_scope},
            rej_snap,
            replay::Snapshot{&head_snap.value()->document.project, &head_scope},
            permit,
        };
        return run(c);
    }

    v37::Result<const detail::WorkflowSubmission*> submission(
        std::string_view triage_id,
        uint64_t revision) const {
        auto it = state->incidents.workflow.fixes.find(std::to_string(revision) + ":" + std::string(triage_id));
        if (it == state->incidents.workflow.fixes.end()) {
            return v37::Result<const detail::WorkflowSubmission*>::err("NEED_EVIDENCE");
        }
        const auto& fix = it->second;
        if (fix.revision.value != revision ||
            !access->allows(v37::Purpose::Evidence, fix.stamp.evidence)) {
            return v37::Result<const detail::WorkflowSubmission*>::err("DENIED");
        }
        return v37::Result<const detail::WorkflowSubmission*>::ok(&fix);
    }

    v37::Result<void> verify_transition(
        const ledger::Record& row,
        size_t index,
        const ledger::Record& origin_row) const {
        const auto& book = state->incidents;
        const auto& e = row.incident;
        replay::Stamp stamp{e.actor, e.at, e.evidence_ref};

        std::optional<ledger::Record> expected;
        switch (e.state) {
            case ledger::State::Open:
                return v37::Result<void>::ok();
            case ledger::State::Triaged: {
                auto prev = previous_record(book.rows, index, row);
                if (!prev) return v37::Result<void>::err(prev.error());
                std::vector<ledger::Record> prefix(book.rows.begin(), book.rows.begin() + static_cast<ptrdiff_t>(index));
                triage::Access tacc{
                    "workbench",
                    e.scope,
                    [this](std::string_view key) { return access->allows(v37::Purpose::Evidence, key); },
                };
                triage::Request treq{
                    e.event_id, prev.value().incident.event_id, e.at, e.cause_class, e.owner, e.evidence_ref};
                auto planned = triage::plan(prefix, tacc, treq);
                if (!planned) return v37::Result<void>::err(detail::incident_error(planned.error()));
                expected = std::move(planned.value());
                break;
            }
            case ledger::State::Reopened: {
                auto prev = previous_record(book.rows, index, row);
                if (!prev) return v37::Result<void>::err(prev.error());
                if (!e.replay_ref.has_value()) return v37::Result<void>::err("CORRUPT_INDEX");
                std::vector<ledger::Record> prefix(book.rows.begin(), book.rows.begin() + static_cast<ptrdiff_t>(index));
                auto reop = replay::reopen(
                    prefix,
                    prev.value().incident.event_id,
                    *e.replay_ref,
                    e.scope,
                    [this](const ledger::Record& r) {
                        return access->allows(v37::Purpose::Evidence, r.incident.evidence_ref);
                    });
                if (!reop) return v37::Result<void>::err(reop.error());
                expected = std::move(reop.value());
                break;
            }
            case ledger::State::Resolved: {
                auto prev = previous_record(book.rows, index, row);
                if (!prev) return v37::Result<void>::err(prev.error());
                std::string triage_id = prev.value().incident.event_id;
                auto fix_res = submission(triage_id, e.project_rev);
                if (!fix_res) return v37::Result<void>::err(fix_res.error());
                const auto* fix = fix_res.value();
                auto rep_it = book.workflow.reports.find(fix->key);
                if (rep_it == book.workflow.reports.end()) {
                    return v37::Result<void>::err("CORRUPT_INDEX");
                }
                const auto& report = rep_it->second;
                auto res = with_case<std::optional<ledger::Record>>(
                    book.rows, index, true, origin_row, e.project_rev, std::nullopt,
                    [&](const replay::Case& c) -> v37::Result<std::optional<ledger::Record>> {
                        replay::Journal rebuilt = book.journal;
                        auto sid = rebuilt.submit(c, triage_id, fix->stamp);
                        if (!sid) return v37::Result<std::optional<ledger::Record>>::err(sid.error());
                        if (sid.value() != fix->key) {
                            return v37::Result<std::optional<ledger::Record>>::err("CORRUPT_INDEX");
                        }
                        auto ret = rebuilt.retest(c, fix->key, stamp);
                        if (!ret) return v37::Result<std::optional<ledger::Record>>::err(ret.error());
                        auto d1 = digest_json(replay::to_json(rebuilt));
                        auto d2 = digest_json(replay::to_json(book.journal));
                        if (!d1 || !d2) return v37::Result<std::optional<ledger::Record>>::err("INVALID_WIRE");
                        if (!(ret.value().first == report) || !(d1.value() == d2.value())) {
                            return v37::Result<std::optional<ledger::Record>>::err("CORRUPT_INDEX");
                        }
                        return v37::Result<std::optional<ledger::Record>>::ok(std::move(ret.value().second));
                    });
                if (!res) return v37::Result<void>::err(res.error());
                expected = std::move(res.value());
                break;
            }
            case ledger::State::Closed: {
                auto prev = previous_record(book.rows, index, row);
                if (!prev) return v37::Result<void>::err(prev.error());
                auto sig_it = book.workflow.signatures.find(e.event_id);
                if (sig_it == book.workflow.signatures.end()) {
                    return v37::Result<void>::err("CORRUPT_INDEX");
                }
                const v37::Hash& signed_key = sig_it->second;
                auto key_res = close_binding(prev.value(), state->policy.epoch);
                if (!key_res) return v37::Result<void>::err(key_res.error());
                const v37::Hash& key = key_res.value();

                auto res = with_case<ledger::Record>(
                    book.rows, index, true, origin_row, e.project_rev, std::string_view(e.evidence_ref),
                    [&](const replay::Case& c) -> v37::Result<ledger::Record> {
                        return book.journal.close(
                            c, prev.value().incident.event_id, stamp,
                            [&](const ledger::Record& r, const replay::Stamp&) {
                                return r == prev.value() && signed_key == key;
                            });
                    });
                if (!res) return v37::Result<void>::err(res.error());
                expected = std::move(res.value());
                break;
            }
        }
        if (!expected.has_value() || !(*expected == row)) {
            return v37::Result<void>::err("CORRUPT_INDEX");
        }
        return v37::Result<void>::ok();
    }

    v37::Result<Json> checked(const ledger::Record& row) const {
        const auto& rows = state->incidents.rows;
        auto row_it = std::find(rows.begin(), rows.end(), row);
        if (row_it == rows.end()) return v37::Result<Json>::err("DENIED");
        size_t index = static_cast<size_t>(row_it - rows.begin());

        const auto& e = row.incident;
        auto snap_check = at(e.project_rev);
        bool valid_obj = (e.object_ref == "event" || e.object_ref == TITLE || e.object_ref == DATE);
        if (e.scope != state->policy.project_id.value ||
            !valid_obj ||
            !snap_check ||
            snap_check.value()->document.project.pin_hash.value != e.pin_hash) {
            if (!snap_check && e.scope == state->policy.project_id.value && valid_obj) {
                return v37::Result<Json>::err(snap_check.error());
            }
            return v37::Result<Json>::err("DENIED");
        }

        const ledger::Record* orig_rec = nullptr;
        for (size_t i = index + 1; i-- > 0;) {
            const auto& r = rows[i];
            if (r.incident.issue_id == e.issue_id &&
                (r.incident.state == ledger::State::Open ||
                 r.incident.state == ledger::State::Reopened)) {
                orig_rec = &r;
                break;
            }
        }
        if (!orig_rec) return v37::Result<Json>::err("CORRUPT_INDEX");
        if (orig_rec->incident.state == ledger::State::Reopened) {
            if (!orig_rec->incident.replay_ref.has_value()) {
                return v37::Result<Json>::err("CORRUPT_INDEX");
            }
            const std::string& link = *orig_rec->incident.replay_ref;
            const ledger::Record* src = nullptr;
            for (size_t i = 0; i < index; ++i) {
                if (rows[i].incident.event_id == link) { src = &rows[i]; break; }
            }
            if (!src) return v37::Result<Json>::err("CORRUPT_INDEX");
            orig_rec = nullptr;
            for (size_t i = 0; i < index; ++i) {
                if (rows[i].incident.issue_id == src->incident.issue_id &&
                    rows[i].incident.state == ledger::State::Open) {
                    orig_rec = &rows[i];
                    break;
                }
            }
            if (!orig_rec) return v37::Result<Json>::err("CORRUPT_INDEX");
        }

        if (auto vt = verify_transition(row, index, *orig_rec); !vt) {
            return v37::Result<Json>::err(vt.error());
        }

        const ledger::Record& rec = *orig_rec;
        const auto& oe = rec.incident;
        Json o;
        if (oe.assertion_id == repro::ANCHOR) {
            if (rec.pattern.code != repro::ANCHOR ||
                rec.pattern.unit != "px" ||
                rec.pattern.threshold != 0) {
                return v37::Result<Json>::err("NEED_EVIDENCE");
            }
            auto a_res = anchor(oe.object_ref, oe.project_rev);
            if (!a_res) return v37::Result<Json>::err(a_res.error());
            o = std::move(a_res.value());
        } else {
            if (!kaiwu::base::starts_with(oe.assertion_id, "confirmation.")) {
                return v37::Result<Json>::err("NEED_EVIDENCE");
            }
            std::string_view key = std::string_view(oe.assertion_id).substr(13);
            if (oe.object_ref != "event" ||
                (rec.pattern.code != "UNCONFIRMED_FIELD" && rec.pattern.code != "REVIEW_REJECTED") ||
                rec.pattern.unit != "count" ||
                rec.pattern.threshold != 1) {
                return v37::Result<Json>::err("NEED_EVIDENCE");
            }
            auto o_res = origin(key, oe.project_rev, rec.pattern.code == "REVIEW_REJECTED");
            if (!o_res) return v37::Result<Json>::err(o_res.error());
            o = std::move(o_res.value());
        }

        auto snap_res = at(oe.project_rev);
        if (!snap_res) return v37::Result<Json>::err(snap_res.error());
        const GraphicSnapshot* snap = snap_res.value();

        auto tag_res = digest_json(o);
        if (!tag_res) return v37::Result<Json>::err(tag_res.error());
        const std::string& tag = tag_res.value().value;

        auto env_res = digest_json(Json::array({
            Json(ROOT),
            v37::to_json(snap->document.project.identity.schema_version),
            v37::to_json(snap->catalog.pin.epoch),
        }));
        if (!env_res) return v37::Result<Json>::err(env_res.error());

        Json steps_j = detail::json_array_of(oe.steps, [](const std::string& s) { return Json(s); });
        const Json* o_ev = o.get("evidenceRef");
        const Json* o_act = o.get("actual");
        const Json* o_exp = o.get("expected");
        const Json* o_steps = o.get("steps");

        if (oe.event_id != "open-" + tag ||
            oe.actor != "workbench" ||
            oe.cause_class != ledger::Cause::Unresolved ||
            oe.domain != "graphic" ||
            oe.span_us.has_value() ||
            oe.previous_event_id.has_value() ||
            oe.fix_ref.has_value() ||
            oe.replay_ref.has_value() ||
            oe.rule_ref.has_value() ||
            rec.pattern.version_family != "3.7" ||
            oe.environment_hash != env_res.value().value ||
            !o_ev || *o_ev != Json(oe.evidence_ref) ||
            !o_act || *o_act != Json(oe.actual) ||
            !o_exp || *o_exp != Json(oe.expected) ||
            !o_steps || *o_steps != steps_j ||
            oe.issue_id != "issue-" + tag) {
            return v37::Result<Json>::err("NEED_EVIDENCE");
        }
        return v37::Result<Json>::ok(std::move(o));
    }

    v37::Result<void> describe(const ledger::Record& row, Json& v) const {
        const auto& e = row.incident;
        const auto& flow = state->incidents.workflow;
        const auto& rows = state->incidents.rows;
        v37::Rev rev = state->project.identity.revision;

        std::string triage_id;
        if (e.state == ledger::State::Triaged) {
            triage_id = e.event_id;
        } else if (e.state == ledger::State::Resolved) {
            auto prev = previous_record(rows, rows.size(), row);
            if (!prev) return v37::Result<void>::err(prev.error());
            triage_id = prev.value().incident.event_id;
        } else if (e.state == ledger::State::Closed) {
            auto p1 = previous_record(rows, rows.size(), row);
            if (!p1) return v37::Result<void>::err(p1.error());
            auto p2 = previous_record(rows, rows.size(), p1.value());
            if (!p2) return v37::Result<void>::err(p2.error());
            triage_id = p2.value().incident.event_id;
        } else {
            return v37::Result<void>::ok();
        }

        if (auto cit = flow.cards.find(triage_id); cit != flow.cards.end()) {
            v["card"] = Json::object({
                {"eventId", Json(triage_id)},
                {"withdrawn", Json(cit->second.receipt.withdrawn)},
            });
        }
        v["sequence"] = Json(flow.candidates.has_value() ? flow.candidates->sequence.value : static_cast<uint64_t>(0));
        v["epoch"] = v37::to_json(state->policy.epoch);

        uint64_t revision = (e.state == ledger::State::Triaged) ? rev.value : e.project_rev;
        if (flow.fixes.find(std::to_string(revision) + ":" + triage_id) == flow.fixes.end()) {
            return v37::Result<void>::ok();
        }
        auto fix_res = submission(triage_id, revision);
        if (!fix_res) return v37::Result<void>::err(fix_res.error());
        const auto* fix = fix_res.value();

        v["fix"] = Json::object({{"ref", Json(fix->key)}, {"revision", Json(revision)}});
        if (auto rit = flow.reports.find(fix->key); rit != flow.reports.end()) {
            const auto& report = rit->second;
            if (!access->allows(v37::Purpose::Evidence, report.stamp.evidence)) {
                return v37::Result<void>::err("DENIED");
            }
            if (e.state == ledger::State::Resolved && e.project_rev == rev.value) {
                v["trialEventId"] = Json(triage_id);
            }
            auto rep_id = report.id();
            if (!rep_id) return v37::Result<void>::err(rep_id.error());
            v["replay"] = Json::object({
                {"ref", Json(rep_id.value())},
                {"fixRef", Json(fix->key)},
                {"eventId", Json(e.event_id)},
                {"revision", Json(revision)},
                {"verdict", Json(e.state == ledger::State::Triaged ? "FAIL" : "PASS")},
            });
        }
        return v37::Result<void>::ok();
    }

    // K07 shadow fork (notebook/shadow.rs)
    v37::Result<std::optional<std::pair<candidates::Head, detail::WorkflowTrial>>> shadow(
        const detail::Transaction& tx,
        const WorkflowReq& req,
        const ledger::Record& row,
        Json& reply) const {
        using Ret = v37::Result<std::optional<std::pair<candidates::Head, detail::WorkflowTrial>>>;
        const auto& book = state->incidents;
        const auto& flow = book.workflow;
        const std::string& event = row.incident.event_id;

        auto head_res = h->head(*state);
        if (!head_res) return Ret::err(head_res.error());
        if (!detail::authoring_manual(*head_res.value()) && !contains_id(access->permissions, "knowledge.shadow")) {
            return Ret::err("DENIED");
        }
        auto source_res = at(row.incident.project_rev);
        if (!source_res) return Ret::err(source_res.error());
        const GraphicSnapshot* source = source_res.value();

        const GraphicGrant* grant = nullptr;
        for (const auto& g : h->grants) {
            if (g.revision.value == row.incident.project_rev &&
                g.project_id == state->policy.project_id &&
                g.actor == W) {
                grant = &g;
                break;
            }
        }
        if (!grant) return Ret::err("DENIED");

        auto base_auth = [this, grant](v37::Purpose p, std::string_view key) -> bool {
            switch (p) {
                case v37::Purpose::KnowledgeClaim:
                    return std::find(grant->claims.begin(), grant->claims.end(), key) != grant->claims.end();
                case v37::Purpose::KnowledgeUse:
                    return std::find(grant->uses.begin(), grant->uses.end(), key) != grant->uses.end();
                case v37::Purpose::KnowledgePin:
                    return grant->pin == key;
                case v37::Purpose::Review:
                    return contains_id(grant->reviews, key);
                default:
                    return access->allows(p, key);
            }
        };
        v37::Scope scope = make_scope(row.incident.project_rev, base_auth);

        auto permit = [this, &row](const ledger::Record& r) -> bool {
            return r.incident.issue_id == row.incident.issue_id &&
                   contains_id(access->targets, r.incident.object_ref) &&
                   access->allows(v37::Purpose::Evidence, r.incident.evidence_ref);
        };

        bool trial_request =
            (req.operation.kind == WorkflowOp::Kind::Sample) ||
            (req.operation.kind == WorkflowOp::Kind::Candidate &&
             req.operation.candidate_change.operation.kind == candidates::Operation::Kind::Trial);

        size_t rows_len = book.rows.size();
        bool use_prefix = false;
        bool historical = false;
        if (trial_request) {
            const ledger::Record* latest = nullptr;
            for (auto it = book.rows.rbegin(); it != book.rows.rend(); ++it) {
                if (it->incident.issue_id == row.incident.issue_id) { latest = &*it; break; }
            }
            if (!latest) return Ret::err("DENIED");
            if (!(*latest == row)) {
                if (latest->incident.state != ledger::State::Resolved ||
                    latest->incident.previous_event_id != event ||
                    latest->incident.project_rev != req.base_rev.value ||
                    row.incident.state != ledger::State::Triaged) {
                    return Ret::err("STALE_BASE");
                }
                if (!permit(*latest)) return Ret::err("DENIED");
                if (auto chk = checked(*latest); !chk) return Ret::err(chk.error());
                auto end_it = std::find_if(book.rows.begin(), book.rows.end(),
                                           [&](const ledger::Record& r) { return r.incident.event_id == event; });
                if (end_it == book.rows.end()) return Ret::err("DENIED");
                rows_len = static_cast<size_t>(end_it - book.rows.begin()) + 1;
                use_prefix = true;
                historical = true;
            }
        }

        v37::Id actor_id{"workbench"};
        candidates::Access cand_access;
        cand_access.actor = &actor_id;
        cand_access.scope = &scope;
        cand_access.epoch = state->policy.epoch;
        cand_access.now = now;
        cand_access.rows = &book.rows;
        cand_access.rows_len = rows_len;
        cand_access.use_prefix = use_prefix;
        cand_access.permit = [permit](candidates::Right, const ledger::Record& r) { return permit(r); };
        cand_access.snapshot = query::Snapshot{
            &source->document.project,
            &source->catalog.pin,
            &source->claims,
        };

        if (trial_request) {
            std::vector<ledger::Record> slice(
                book.rows.begin(),
                book.rows.begin() + static_cast<ptrdiff_t>(use_prefix ? rows_len : book.rows.size()));
            auto ext = repro::extract(scope, *cand_access.snapshot.project, slice, event, permit);
            if (!ext) {
                switch (ext.error()) {
                    case repro::Error::Denied: return Ret::err("DENIED");
                    case repro::Error::Stale: return Ret::err("STALE_BASE");
                    case repro::Error::Invalid: return Ret::err("CORRUPT_INDEX");
                    case repro::Error::NotReproduced: return Ret::err("NOT_REPRODUCED");
                    default: return Ret::err("PRIVATE_ONLY");
                }
            }
            const auto& bytes = ext.value();
            std::string_view sv = detail::bytes_to_sv(bytes);
            if (!is_valid_utf8(bytes.data(), bytes.size()) || !repro::replay(sv)) {
                return Ret::err("NOT_REPRODUCED");
            }
            if (req.operation.kind == WorkflowOp::Kind::Sample) {
                auto sample_j = kaiwu::base::try_parse_json(sv);
                if (!sample_j.has_value()) return Ret::err("INVALID_WIRE");
                reply["sample"] = std::move(*sample_j);
                return Ret::ok(std::nullopt);
            }
        }

        auto get_existing = [&]() -> v37::Result<const detail::WorkflowTrial*> {
            auto it = flow.cards.find(event);
            return (it == flow.cards.end())
                ? v37::Result<const detail::WorkflowTrial*>::err("NEED_EVIDENCE")
                : v37::Result<const detail::WorkflowTrial*>::ok(&it->second);
        };

        std::vector<std::string> keys;
        if (req.operation.kind == WorkflowOp::Kind::Candidate &&
            req.operation.candidate_change.operation.kind == candidates::Operation::Kind::Trial &&
            req.operation.candidate_change.operation.trial.event_id.value == event) {
            if (!historical && scope.revision != req.base_rev.value) {
                return Ret::err("STALE_BASE");
            }
            auto g = candidates::preview(cand_access, req.operation.candidate_change.operation.trial);
            if (!g) return Ret::err(g.error());
            keys = {
                g.value().claim,
                g.value().edge,
                g.value().pin,
                g.value().origin.value,
                g.value().evidence[0].value,
                g.value().evidence[1].value,
            };
        } else if ((req.operation.kind == WorkflowOp::Kind::Candidate &&
                    req.operation.candidate_change.operation.kind == candidates::Operation::Kind::Withdraw &&
                    req.operation.candidate_change.operation.withdraw_event.value == event) ||
                   req.operation.kind == WorkflowOp::Kind::Card) {
            auto ex = get_existing();
            if (!ex) return Ret::err(ex.error());
            keys = ex.value()->keys;
        } else {
            return Ret::err("INVALID_WIRE");
        }

        if (keys.size() != 6) return Ret::err("CORRUPT_INDEX");

        auto allow = [&](v37::Purpose p, std::string_view key) -> bool {
            if (base_auth(p, key)) return true;
            switch (p) {
                case v37::Purpose::KnowledgeClaim: return keys[0] == key;
                case v37::Purpose::KnowledgeUse: return keys[1] == key;
                case v37::Purpose::KnowledgePin: return keys[2] == key;
                case v37::Purpose::Origin: return keys[3] == key;
                case v37::Purpose::Evidence: return keys[4] == key || keys[5] == key;
                case v37::Purpose::Permission: return key == scope.project_id;
                default: return false;
            }
        };
        v37::Scope fork_scope = make_scope(historical ? scope.revision : req.base_rev.value, allow);
        candidates::Access trial_access = cand_access;
        trial_access.scope = &fork_scope;

        auto root_res = tx.incident_dir();
        if (!root_res) return Ret::err(root_res.error());
        const auto& root = root_res.value();

        candidates::Head next_head;
        candidates::Receipt receipt;
        if (req.operation.kind == WorkflowOp::Kind::Candidate) {
            auto pref = digest_json(candidates::to_json(req.operation.candidate_change));
            if (!pref) return Ret::err(pref.error());
            v37::Command cmd{
                state->policy.project_id,
                v37::Nat{fork_scope.revision},
                req.request_id,
                v37::Action::Propose,
                std::move(pref.value()),
                std::nullopt,
            };
            const candidates::Head* head_ptr = flow.candidates.has_value() ? &*flow.candidates : nullptr;
            auto staged = candidates::stage(
                root, head_ptr, trial_access, cmd, req.operation.candidate_change);
            if (!staged) return Ret::err(staged.error());
            next_head = std::move(staged.value().first);
            receipt = std::move(staged.value().second);
        } else {
            if (!flow.candidates.has_value()) return Ret::err("CORRUPT_INDEX");
            auto ex = get_existing();
            if (!ex) return Ret::err(ex.error());
            next_head = *flow.candidates;
            receipt = ex.value()->receipt;
        }

        auto view_res = candidates::read(root, next_head, trial_access, receipt.claim_id);
        if (!view_res) return Ret::err(view_res.error());
        const auto& view = view_res.value();

        reply["candidate"] = Json::object({
            {"claimId", v37::to_json(receipt.claim_id)},
            {"sequence", v37::to_json(next_head.sequence)},
            {"withdrawn", Json(view.withdrawn)},
            {"shadowHash", v37::to_json(view.card.shadow_hash)},
            {"rule", candidates::to_json(view.card.rule)},
            {"differences", detail::json_array_of(view.card.differences, [](const auto& d) { return candidates::to_json(d); })},
            {"edge", view.card.shadow_pin.uses.empty() ? Json::null() : v37::to_json(view.card.shadow_pin.uses.back())},
        });

        if (req.operation.kind == WorkflowOp::Kind::Candidate) {
            return Ret::ok(std::make_pair(
                std::move(next_head),
                detail::WorkflowTrial{std::move(receipt), std::move(keys)}));
        }
        return Ret::ok(std::nullopt);
    }
};

} // namespace

v37::Result<Json> Service::poster_notebook(
    Actor actor,
    std::string_view project,
    const Json& body) const {
    const Json* pid_j = body.get("projectId");
    if (actor != W || !pid_j || !pid_j->is_string() || pid_j->as_string() != project) {
        return v37::Result<Json>::err("DENIED");
    }
    const Json* base_j = body.get("baseRev");
    if (!base_j) return v37::Result<Json>::err("INVALID_WIRE");
    auto base_res = v37::from_wire_json<v37::Rev>(*base_j);
    if (!base_res || !body.is_object() || body.as_object().size() != 3) {
        return v37::Result<Json>::err("INVALID_WIRE");
    }
    v37::Rev base = base_res.value();
    const auto& object = body.as_object();

    auto opened = this->open(project);
    if (!opened) return v37::Result<Json>::err(opened.error());
    auto& [tx, state] = opened.value();

    auto now_res = this->now();
    if (!now_res) return v37::Result<Json>::err(now_res.error());
    const v37::Time& now = now_res.value();

    auto loc = check_local(state, base, now);
    if (!loc) return v37::Result<Json>::err(loc.error());
    const auto& [h, head] = loc.value();

    auto acc_res = state.policy.access_for(W);
    if (!acc_res) return v37::Result<Json>::err(acc_res.error());
    const Access* access = acc_res.value();

    if (!contains_action(access->actions, v37::Action::LogIncident) ||
        !contains_id(access->targets, "event")) {
        return v37::Result<Json>::err("DENIED");
    }

    NotebookCtx ctx{h, &state, access, &now};
    const auto& p = head->document.project;

    if (const Json* check = object.get("posterCheck")) {
        const Json* tgt_j = check->get("target");
        if (!tgt_j || !tgt_j->is_string()) {
            return v37::Result<Json>::err("INVALID_WIRE");
        }
        auto field_res = poster_field(tgt_j->as_string());
        if (!field_res) return v37::Result<Json>::err(field_res.error());
        std::string_view key = field_res.value();

        if (*check == Json::object({{"target", Json(key)}, {"anchor", Json(true)}})) {
            auto cand = ctx.anchor(key, base.value);
            if (!cand) return v37::Result<Json>::err(cand.error());
            return v37::Result<Json>::ok(Json::object({
                {"projectId", Json(project)},
                {"revision", v37::to_json(base)},
                {"candidate", std::move(cand.value())},
            }));
        }
        if (*check != Json::object({{"target", Json(key)}}) || !contains_id(access->targets, key)) {
            return v37::Result<Json>::err("DENIED");
        }

        const v37::Finding* conflict = nullptr;
        for (const auto& f : p.findings) {
            if (f.target.value == key && f.kind == v37::FindingKind::Conflict) { conflict = &f; break; }
        }
        Json candidate = Json::null();
        if (conflict) {
            if (!conflict->decision_ref.has_value()) {
                return v37::Result<Json>::err("NEED_EVIDENCE");
            }
            const v37::Id& review = *conflict->decision_ref;
            const Event* ev_match = nullptr;
            for (const auto& ev : state.events) {
                if (ev.command.approval_ref == review &&
                    ev.command.action == v37::Action::Commit &&
                    ev.reply.status == v37::Status::Ok) {
                    ev_match = &ev;
                    break;
                }
            }
            if (!ev_match) return v37::Result<Json>::err("NEED_EVIDENCE");
            auto o = ctx.origin(key, ev_match->command.base_rev.value, true);
            if (!o) return v37::Result<Json>::err(o.error());
            candidate = std::move(o.value());
        } else if (contains_id(p.unresolved, key)) {
            auto o = ctx.origin(key, base.value, false);
            if (!o) return v37::Result<Json>::err(o.error());
            candidate = std::move(o.value());
        }
        return v37::Result<Json>::ok(Json::object({
            {"projectId", Json(project)},
            {"revision", v37::to_json(base)},
            {"candidate", std::move(candidate)},
        }));
    }

    if (const Json* source = object.get("stageReport")) {
        const Json* sids_j = source->get("sourceIds");
        const Json* first_sid = (sids_j && sids_j->is_array()) ? sids_j->get(static_cast<size_t>(0)) : nullptr;
        if (!first_sid || !first_sid->is_string() ||
            !kaiwu::base::starts_with(first_sid->as_string(), "manual.")) {
            return v37::Result<Json>::err("INVALID_WIRE");
        }
        auto field_res = poster_field(std::string_view(first_sid->as_string()).substr(7));
        if (!field_res) return v37::Result<Json>::err(field_res.error());
        std::string_view key = field_res.value();

        const Json* rev_j = source->get("revision");
        auto rev_opt = rev_j ? rev_j->try_uint64() : std::nullopt;
        if (!rev_opt.has_value()) return v37::Result<Json>::err("INVALID_WIRE");
        uint64_t rev = *rev_opt;

        const Json* kind_j = source->get("kind");
        bool reject = (kind_j != nullptr && *kind_j == Json("reject"));
        const Json* cid_j = source->get("checkId");
        bool is_anchor = (cid_j != nullptr && *cid_j == Json(repro::ANCHOR));

        auto o_res = is_anchor ? ctx.anchor(key, rev) : ctx.origin(key, rev, reject);
        if (!o_res) return v37::Result<Json>::err(o_res.error());
        const Json& o = o_res.value();

        std::string_view target = is_anchor ? key : std::string_view("event");
        if (*source != o || (!reject && rev != base.value)) {
            return v37::Result<Json>::err("NEED_EVIDENCE");
        }
        auto tag_res = digest_json(o);
        if (!tag_res) return v37::Result<Json>::err(tag_res.error());
        const std::string& tag = tag_res.value().value;

        auto snap_res = ctx.at(rev);
        if (!snap_res) return v37::Result<Json>::err(snap_res.error());
        const GraphicSnapshot* snap = snap_res.value();

        auto env_res = digest_json(Json::array({
            Json(ROOT),
            v37::to_json(snap->document.project.identity.schema_version),
            v37::to_json(snap->catalog.pin.epoch),
        }));
        if (!env_res) return v37::Result<Json>::err(env_res.error());

        auto ordr = detail::ProjJsonReader::open(o);
        std::string ev_ref, expected_s, actual_s;
        std::vector<std::string> steps;
        ordr.str("evidenceRef", ev_ref);
        ordr.str("expected", expected_s);
        ordr.str("actual", actual_s);
        ordr.str_vec("steps", steps);
        if (!ordr.ok()) return v37::Result<Json>::err("INVALID_WIRE");

        ledger::Pattern pattern{
            is_anchor ? std::string(repro::ANCHOR)
                      : (reject ? std::string("REVIEW_REJECTED") : std::string("UNCONFIRMED_FIELD")),
            "3.7",
            is_anchor ? "px" : "count",
            is_anchor ? uint64_t{0} : uint64_t{1},
        };

        ledger::Incident inc;
        inc.event_id = "open-" + tag;
        inc.issue_id = "issue-" + tag;
        inc.at = now.value;
        inc.actor = "workbench";
        inc.project_rev = rev;
        inc.pin_hash = snap->document.project.pin_hash.value;
        inc.scope = std::string(project);
        inc.domain = "graphic";
        inc.object_ref = std::string(target);
        inc.environment_hash = env_res.value().value;
        inc.evidence_ref = ev_ref;
        inc.expected = std::move(expected_s);
        inc.actual = std::move(actual_s);
        inc.steps = std::move(steps);
        inc.assertion_id = is_anchor ? std::string(repro::ANCHOR) : ("confirmation." + std::string(key));
        inc.cause_class = ledger::Cause::Unresolved;
        inc.owner = "designer";
        inc.state = ledger::State::Open;
        inc.fingerprint = pattern.fingerprint(inc);

        auto payload = state.incidents.prepare_checked(
            *access, state.policy.epoch, base, ledger::Record{std::move(inc), std::move(pattern)});
        if (!payload) return v37::Result<Json>::err(payload.error());
        if (auto pub = tx->publish(state); !pub) return v37::Result<Json>::err(pub.error());

        return v37::Result<Json>::ok(Json::object({
            {"projectId", Json(project)},
            {"baseRev", v37::to_json(base)},
            {"requestId", Json("log-" + payload.value().value)},
            {"eventId", Json("open-" + tag)},
            {"evidenceRef", Json(std::move(ev_ref))},
            {"objectId", Json(target)},
            {"payloadRef", v37::to_json(payload.value())},
        }));
    }

    const Json* inspect = object.get("inspectIncident");
    std::string target;
    if (inspect) {
        const Json* eid_j = inspect->get("eventId");
        bool found = false;
        for (const auto& r : state.incidents.rows) {
            if (eid_j && *eid_j == Json(r.incident.event_id)) {
                target = r.incident.object_ref;
                found = true;
                break;
            }
        }
        if (!found) return v37::Result<Json>::err("DENIED");
    } else {
        const Json* list_j = object.get("incidentList");
        const Json* oid_j = list_j ? list_j->get("objectId") : nullptr;
        if (!oid_j || !oid_j->is_string()) return v37::Result<Json>::err("INVALID_WIRE");
        target = oid_j->as_string();
    }

    if ((target != "event" && target != TITLE && target != DATE) ||
        !contains_id(access->targets, target)) {
        return v37::Result<Json>::err("DENIED");
    }
    if (!inspect) {
        const Json* list_j = object.get("incidentList");
        if (!list_j || *list_j != Json::object({{"objectId", Json(target)}})) {
            return v37::Result<Json>::err("INVALID_WIRE");
        }
    }

    auto vis_res = state.incidents.visible(
        *access, make_id(target),
        [&](const ledger::Record& r) { return ctx.checked(r).is_ok(); });
    if (!vis_res) return v37::Result<Json>::err(vis_res.error());

    Json::Array issues;
    for (const ledger::Record* row : vis_res.value()) {
        const auto& e = row->incident;
        std::vector<const ledger::Record*> occurrences;
        for (const auto& r : state.incidents.rows) {
            if (r.incident.issue_id == e.issue_id &&
                (r.incident.state == ledger::State::Open ||
                 r.incident.state == ledger::State::Reopened)) {
                occurrences.push_back(&r);
            }
        }
        if (!occurrences.empty()) occurrences.pop_back();

        if (inspect) {
            const ledger::Record* selected = nullptr;
            if (*inspect == Json::object({{"eventId", Json(row->incident.event_id)}})) {
                selected = row;
            } else {
                for (const ledger::Record* occ : occurrences) {
                    if (*inspect == Json::object({{"eventId", Json(occ->incident.event_id)}})) {
                        selected = occ;
                        break;
                    }
                }
            }
            if (!selected) continue;

            const auto& se = selected->incident;
            auto o_res = ctx.checked(*selected);
            if (!o_res) return v37::Result<Json>::err(o_res.error());
            const Json& o = o_res.value();
            const Json* o_rev_j = o.get("revision");
            auto o_rev = o_rev_j ? o_rev_j->try_uint64() : std::nullopt;
            if (!o_rev.has_value()) return v37::Result<Json>::err("INVALID_WIRE");

            auto s_res = ctx.at(*o_rev);
            if (!s_res) return v37::Result<Json>::err(s_res.error());
            const GraphicSnapshot* s = s_res.value();

            std::string_view key;
            if (se.assertion_id == repro::ANCHOR) {
                key = target;
            } else {
                if (!kaiwu::base::starts_with(se.assertion_id, "confirmation.")) {
                    return v37::Result<Json>::err("DENIED");
                }
                auto fk = poster_field(std::string_view(se.assertion_id).substr(13));
                if (!fk) return v37::Result<Json>::err(fk.error());
                key = fk.value();
            }
            auto title = layer_value(*s, TITLE);
            auto date = layer_value(*s, DATE);
            auto color = layer_value(*s, SHAPE);
            auto current = layer_value(*head, key);
            if (!title) return v37::Result<Json>::err(title.error());
            if (!date) return v37::Result<Json>::err(date.error());
            if (!color) return v37::Result<Json>::err(color.error());
            if (!current) return v37::Result<Json>::err(current.error());

            return v37::Result<Json>::ok(Json::object({
                {"projectId", Json(project)},
                {"revision", v37::to_json(base)},
                {"eventId", Json(se.event_id)},
                {"target", Json(key)},
                {"origin", o},
                {"title", Json(title.value())},
                {"date", Json(date.value())},
                {"color", Json(color.value())},
                {"doc", v37::to_json(s->document)},
                {"current", Json(current.value())},
                {"confirmation", Json(contains_id(p.unresolved, key) ? "FAIL" : "PASS")},
            }));
        }

        auto o_res = ctx.checked(*row);
        if (!o_res) return v37::Result<Json>::err(o_res.error());
        auto st_res = state.incidents.status(*access, e.issue_id, project);
        if (!st_res) return v37::Result<Json>::err(st_res.error());
        const auto& status = st_res.value();

        Json issue = Json::object({
            {"issueId", Json(e.issue_id)},
            {"eventId", Json(e.event_id)},
            {"origin", std::move(o_res.value())},
            {"state", ledger::to_json(status.state)},
            {"route", triage::to_json(status.route)},
            {"ruleState", triage::to_json(status.rule_state)},
            {"cause", ledger::to_json(status.cause_class)},
        });
        if (!occurrences.empty()) {
            Json::Array prior_arr;
            for (const ledger::Record* occ : occurrences) {
                auto occ_o = ctx.checked(*occ);
                if (!occ_o) return v37::Result<Json>::err(occ_o.error());
                prior_arr.push_back(Json::object({
                    {"eventId", Json(occ->incident.event_id)},
                    {"origin", std::move(occ_o.value())},
                }));
            }
            issue["prior"] = Json(std::move(prior_arr));
        }
        if (auto desc = ctx.describe(*row, issue); !desc) {
            return v37::Result<Json>::err(desc.error());
        }
        issues.push_back(std::move(issue));
    }

    if (inspect) return v37::Result<Json>::err("DENIED");
    return v37::Result<Json>::ok(Json::object({
        {"projectId", Json(project)},
        {"revision", v37::to_json(base)},
        {"issues", Json(std::move(issues))},
    }));
}

v37::Result<Json> Service::knowledge(
    Actor actor,
    std::string_view project,
    const Json& body) const {
    return this->knowledge_with_reviewer(
        actor, project, body,
        [](const v37::Hash&) {
            return v37::Result<std::pair<v37::Id, v37::Id>>::err("NEED_EVIDENCE");
        });
}

v37::Result<Json> Service::knowledge_with_reviewer(
    Actor actor,
    std::string_view project,
    const Json& body,
    const std::function<v37::Result<std::pair<v37::Id, v37::Id>>(const v37::Hash&)>& verify) const {
    if (actor != W) return v37::Result<Json>::err("DENIED");

    auto req_res = workflow_req_from_json(body);
    if (!req_res) return v37::Result<Json>::err("INVALID_WIRE");
    WorkflowReq req = std::move(req_res.value());
    Json req_json = workflow_req_to_json(req);
    if (req_json != body) return v37::Result<Json>::err("INVALID_WIRE");

    auto opened = this->open(project);
    if (!opened) return v37::Result<Json>::err(opened.error());
    auto& [tx, state] = opened.value();

    auto now_res = this->now();
    if (!now_res) return v37::Result<Json>::err(now_res.error());
    const v37::Time& now = now_res.value();

    auto acc_res = state.policy.access_for(actor);
    if (!acc_res) return v37::Result<Json>::err(acc_res.error());
    const Access* access = acc_res.value();

    if (!contains_action(access->actions, v37::Action::LogIncident) ||
        !contains_action(access->actions, v37::Action::QueryKnowledge) ||
        !contains_action(access->actions, v37::Action::Propose)) {
        return v37::Result<Json>::err("DENIED");
    }

    if (!state.graphic.has_value()) return v37::Result<Json>::err("NEED_EVIDENCE");
    const detail::History* h = &*state.graphic;
    auto head_res = h->head(state);
    if (!head_res) return v37::Result<Json>::err(head_res.error());
    const GraphicSnapshot* head = head_res.value();

    if (auto hv = h->verify(state, *access, *head, now); !hv) {
        return v37::Result<Json>::err(hv.error());
    }
    if (req.base_rev != state.project.identity.revision) {
        return v37::Result<Json>::err("STALE_BASE");
    }

    NotebookCtx ctx{h, &state, access, &now};
    v37::Scope scope = detail::make_access_scope(state, *access, req.base_rev.value);
    if (auto v = detail::validate_many(scope, req.request_id, req.event_id); !v) {
        return v37::Result<Json>::err(v.error());
    }

    const auto& book_const = state.incidents;
    const ledger::Record* row = nullptr;
    for (const auto& r : book_const.rows) {
        if (r.incident.event_id == req.event_id.value) { row = &r; break; }
    }
    if (!row) return v37::Result<Json>::err("DENIED");
    const auto& e = row->incident;

    bool poster = detail::authoring_manual(*head);
    if (poster) {
        if (auto loc = check_local(state, req.base_rev, now); !loc) {
            return v37::Result<Json>::err(loc.error());
        }
        if (!contains_id(access->permissions, "local.edit")) {
            return v37::Result<Json>::err("DENIED");
        }
    } else if (!contains_id(access->permissions, "knowledge.shadow")) {
        return v37::Result<Json>::err("DENIED");
    }

    auto permit = [&](const ledger::Record& r) -> bool {
        if (poster) return ctx.checked(r).is_ok();
        if (r.incident.scope != project) return false;
        auto snap = ctx.at(r.incident.project_rev);
        return snap.is_ok() && snap.value()->document.project.pin_hash.value == r.incident.pin_hash;
    };

    auto latest_res = book_const.visible(*access, make_id(e.object_ref), permit);
    if (!latest_res) return v37::Result<Json>::err(latest_res.error());
    const auto& latest = latest_res.value();

    const ledger::Record* current = nullptr;
    for (const auto* r : latest) {
        if (r->incident.issue_id == e.issue_id) { current = r; break; }
    }
    if (!current) return v37::Result<Json>::err("DENIED");

    if (req.operation.kind == WorkflowOp::Kind::Reopen) {
        bool has_other = std::any_of(latest.begin(), latest.end(), [&](const ledger::Record* r) {
            return r->incident.event_id == req.operation.reopen_id.value;
        });
        if (!has_other) return v37::Result<Json>::err("DENIED");
    }

    auto hash_res = digest_json(Json::array({Json(project), v37::to_json(state.policy.epoch), req_json}));
    if (!hash_res) return v37::Result<Json>::err(hash_res.error());
    const v37::Hash hash = std::move(hash_res.value());

    auto req_id_digest = digest_json(v37::to_json(req.request_id));
    if (!req_id_digest) return v37::Result<Json>::err(req_id_digest.error());
    std::string request_key = "knowledge-" + req_id_digest.value().value;

    bool reused_event = std::any_of(
        state.events.begin(), state.events.end(),
        [&](const Event& ev) {
            return ev.command.request_id == req.request_id ||
                   ev.command.request_id.value == request_key;
        });
    if (reused_event) return v37::Result<Json>::err("ID_REUSE");

    if (auto old_it = book_const.workflow.requests.find(request_key);
        old_it != book_const.workflow.requests.end()) {
        if (old_it->second.digest != hash) return v37::Result<Json>::err("ID_REUSE");
        if (auto proj_res = book_const.project(*tx); !proj_res) {
            return v37::Result<Json>::err(proj_res.error());
        }
        return v37::Result<Json>::ok(old_it->second.reply);
    }

    bool allows_historical_row =
        (req.operation.kind == WorkflowOp::Kind::Sample ||
         req.operation.kind == WorkflowOp::Kind::Card ||
         req.operation.kind == WorkflowOp::Kind::Candidate);
    if (!(*current == *row) && !allows_historical_row) {
        return v37::Result<Json>::err("STALE_BASE");
    }

    Json reply = Json::object({
        {"projectId", Json(project)},
        {"revision", v37::to_json(req.base_rev)},
        {"requestId", v37::to_json(req.request_id)},
        {"eventId", v37::to_json(req.event_id)},
    });

    std::optional<ledger::Record> next;
    std::optional<v37::Hash> signature;
    std::optional<detail::WorkflowSubmission> submission_out;
    std::optional<replay::Report> result_out;
    std::optional<std::pair<candidates::Head, detail::WorkflowTrial>> candidate_out;

    replay::Stamp stamp{"workbench", now.value, e.evidence_ref};
    replay::Journal journal = book_const.journal;

    switch (req.operation.kind) {
        case WorkflowOp::Kind::Triage: {
            ledger::Cause cause = req.operation.cause;
            if (cause == ledger::Cause::Unresolved ||
                (e.state != ledger::State::Open &&
                 e.state != ledger::State::Reopened &&
                 e.state != ledger::State::Triaged)) {
                return v37::Result<Json>::err("INVALID_WIRE");
            }
            triage::Access tacc{
                "workbench",
                project,
                [access](std::string_view k) { return access->allows(v37::Purpose::Evidence, k); },
            };
            triage::Request treq{hash.value, e.event_id, now.value, cause, e.owner, e.evidence_ref};
            auto planned = triage::plan(book_const.rows, tacc, treq);
            if (!planned) return v37::Result<Json>::err(detail::incident_error(planned.error()));
            if (!planned.value().has_value()) return v37::Result<Json>::err("ID_REUSE");
            next = std::move(*planned.value());
            break;
        }
        case WorkflowOp::Kind::Sample:
        case WorkflowOp::Kind::Candidate:
        case WorkflowOp::Kind::Card: {
            auto sh = ctx.shadow(*tx, req, *row, reply);
            if (!sh) return v37::Result<Json>::err(sh.error());
            candidate_out = std::move(sh.value());
            if (!candidate_out.has_value()) return v37::Result<Json>::ok(std::move(reply));
            break;
        }
        case WorkflowOp::Kind::Fix: {
            if (!poster) return v37::Result<Json>::err("DENIED");
            auto key_res = ctx.with_case<std::string>(
                book_const.rows, 0, false, *row, req.base_rev.value, std::nullopt,
                [&](const replay::Case& c) { return journal.submit(c, e.event_id, stamp); });
            if (!key_res) return v37::Result<Json>::err(key_res.error());
            reply["fixRef"] = Json(key_res.value());
            reply["oldFailure"] = Json(row->pattern.code);
            submission_out = detail::WorkflowSubmission{req.base_rev, stamp, std::move(key_res.value())};
            break;
        }
        case WorkflowOp::Kind::Retest: {
            if (!poster) return v37::Result<Json>::err("DENIED");
            auto sub_res = ctx.submission(e.event_id, req.base_rev.value);
            if (!sub_res) return v37::Result<Json>::err(sub_res.error());
            if (sub_res.value()->key != req.operation.retest_hash.value) {
                return v37::Result<Json>::err("STALE_BASE");
            }
            auto ret = ctx.with_case<std::pair<replay::Report, std::optional<ledger::Record>>>(
                book_const.rows, 0, false, *row, req.base_rev.value, std::nullopt,
                [&](const replay::Case& c) {
                    return journal.retest(c, req.operation.retest_hash.value, stamp);
                });
            if (!ret) return v37::Result<Json>::err(ret.error());
            auto& report = ret.value().first;
            auto rep_id = report.id();
            if (!rep_id) return v37::Result<Json>::err(rep_id.error());
            reply["positivePassed"] = Json(report.positive_passed);
            reply["negativeFailure"] = Json(report.negative_failure);
            reply["reportRef"] = Json(rep_id.value());
            result_out = std::move(report);
            next = std::move(ret.value().second);
            break;
        }
        case WorkflowOp::Kind::Close: {
            if (!poster) return v37::Result<Json>::err("DENIED");
            if (e.state != ledger::State::Resolved || e.project_rev != req.base_rev.value) {
                return v37::Result<Json>::err("STALE_BASE");
            }
            auto key_res = close_binding(*row, state.policy.epoch);
            if (!key_res) return v37::Result<Json>::err(key_res.error());
            const v37::Hash& key = key_res.value();

            auto ver = verify(key);
            if (!ver) return v37::Result<Json>::err(ver.error());
            const auto& [person, reference] = ver.value();

            bool ref_used = std::any_of(
                state.events.begin(), state.events.end(),
                [&](const Event& ev) { return ev.command.approval_ref == reference; }) ||
                std::any_of(
                book_const.rows.begin(), book_const.rows.end(),
                [&](const ledger::Record& r) { return r.incident.evidence_ref == reference.value; });
            if (!contains_id(access->decisions, reference.value) ||
                !contains_id(access->evidence, reference.value) ||
                ref_used) {
                return v37::Result<Json>::err("DENIED");
            }
            replay::Stamp signer{person.value, now.value, reference.value};
            auto orig_res = previous_record(book_const.rows, book_const.rows.size(), *row);
            if (!orig_res) return v37::Result<Json>::err(orig_res.error());
            auto closed_res = ctx.with_case<ledger::Record>(
                book_const.rows, 0, false, orig_res.value(), e.project_rev,
                std::string_view(reference.value),
                [&](const replay::Case& c) {
                    return journal.close(
                        c, e.event_id, signer,
                        [&](const ledger::Record& r, const replay::Stamp& s) {
                            return r == *row && s == signer;
                        });
                });
            if (!closed_res) return v37::Result<Json>::err(closed_res.error());
            next = std::move(closed_res.value());
            signature = key;
            break;
        }
        case WorkflowOp::Kind::Reopen: {
            if (!poster) return v37::Result<Json>::err("DENIED");
            auto reop = replay::reopen(
                book_const.rows, e.event_id, req.operation.reopen_id.value, project, permit);
            if (!reop) return v37::Result<Json>::err(reop.error());
            if (!reop.value().has_value()) return v37::Result<Json>::err("ID_REUSE");
            next = std::move(*reop.value());
            break;
        }
    }

    std::string event_key = e.event_id;
    auto& book = state.incidents;
    book.journal = std::move(journal);
    auto& flow = book.workflow;
    if (submission_out.has_value()) {
        flow.fixes.insert_or_assign(
            std::to_string(req.base_rev.value) + ":" + event_key, std::move(*submission_out));
    }
    if (result_out.has_value()) {
        std::string fref = result_out->fix_ref;
        flow.reports.insert_or_assign(std::move(fref), std::move(*result_out));
    }
    if (candidate_out.has_value()) {
        flow.candidates = std::move(candidate_out->first);
        flow.cards.insert_or_assign(event_key, std::move(candidate_out->second));
    }
    if (next.has_value()) {
        if (signature.has_value()) {
            flow.signatures.insert_or_assign(next->incident.event_id, std::move(*signature));
        }
        reply["successor"] = Json(next->incident.event_id);
        reply["state"] = ledger::to_json(next->incident.state);
        book.rows.push_back(std::move(*next));
    }
    flow.requests.insert_or_assign(request_key, detail::WorkflowReceipt{hash, reply});
    state.outbox.push_back(v37::Id{request_key});
    if (auto pub = tx->publish(state); !pub) return v37::Result<Json>::err(pub.error());
    if (auto proj_res = state.incidents.project(*tx); !proj_res) {
        return v37::Result<Json>::err(proj_res.error());
    }
    return v37::Result<Json>::ok(std::move(reply));
}

} // namespace kaiwu::project
