#include "project/project_internal.hpp"

#include <algorithm>
#include <set>

namespace kaiwu::project {

namespace detail {

namespace {

using kaiwu::base::Json;

bool permitted(const Access& access, const kb::ledger::Record& record) {
    const auto& e = record.incident;
    if (!contains_id(access.targets, e.object_ref) ||
        !access.allows(v37::Purpose::Evidence, e.evidence_ref)) {
        return false;
    }
    if (record.pattern.code == "REVIEW_REJECTED" &&
        (e.state == kb::ledger::State::Open || e.state == kb::ledger::State::Reopened) &&
        !access.allows(v37::Purpose::Decision, e.evidence_ref)) {
        return false;
    }
    if (e.state == kb::ledger::State::Closed &&
        !access.allows(v37::Purpose::Decision, e.evidence_ref)) {
        return false;
    }
    constexpr std::string_view kPrefix = "confirmation.";
    if (e.assertion_id.rfind(kPrefix, 0) == 0) {
        std::string_view key(e.assertion_id.data() + kPrefix.size(), e.assertion_id.size() - kPrefix.size());
        if (!contains_id(access.targets, key) ||
            !access.allows(v37::Purpose::Evidence, "note." + std::string(key)) ||
            !access.allows(v37::Purpose::Origin, "manual." + std::string(key))) {
            return false;
        }
    }
    return true;
}

v37::Result<void> check_incident_access(const Access& access, const kb::ledger::Record& record) {
    if (!contains_action(access.actions, v37::Action::LogIncident) || !permitted(access, record)) {
        return v37::Result<void>::err("DENIED");
    }
    return v37::Result<void>::ok();
}

Json submission_to_json(const WorkflowSubmission& s) {
    return Json::object({
        {"revision", v37::to_json(s.revision)},
        {"stamp", kb::replay::to_json(s.stamp)},
        {"key", Json(s.key)},
    });
}

v37::Result<WorkflowSubmission> submission_from_json(const Json& j) {
    auto r = ProjJsonReader::exact(j, 3, "CORRUPT_INDEX");
    WorkflowSubmission out;
    r.wire("revision", out.revision);
    r.custom("stamp", out.stamp, kb::replay::stamp_from_json);
    r.str("key", out.key);
    return r.finish(std::move(out));
}

Json trial_to_json(const WorkflowTrial& t) {
    return Json::object({
        {"receipt", kb::candidates::to_json(t.receipt)},
        {"keys", json_array_of(t.keys, [](const std::string& k) { return Json(k); })},
    });
}

v37::Result<WorkflowTrial> trial_from_json(const Json& j) {
    auto r = ProjJsonReader::exact(j, 2, "CORRUPT_INDEX");
    WorkflowTrial out;
    r.custom("receipt", out.receipt, kb::candidates::receipt_from_json);
    r.str_vec("keys", out.keys);
    return r.finish(std::move(out));
}

Json receipt_to_json(const WorkflowReceipt& r) {
    return Json::object({{"digest", v37::to_json(r.digest)}, {"reply", r.reply}});
}

v37::Result<WorkflowReceipt> receipt_from_json_wf(const Json& j) {
    auto r = ProjJsonReader::exact(j, 2, "CORRUPT_INDEX");
    WorkflowReceipt out;
    r.wire("digest", out.digest);
    r.any("reply", out.reply);
    return r.finish(std::move(out));
}

Json workflow_to_json(const IncidentWorkflow& w) {
    return Json::object({
        {"fixes", json_object_of(w.fixes, submission_to_json)},
        {"reports", json_object_of(w.reports, [](const auto& v) { return kb::replay::to_json(v); })},
        {"signatures", json_object_of(w.signatures, [](const auto& v) { return v37::to_json(v); })},
        {"candidates", w.candidates.has_value() ? kb::candidates::to_json(*w.candidates) : Json::null()},
        {"cards", json_object_of(w.cards, trial_to_json)},
        {"requests", json_object_of(w.requests, receipt_to_json)},
    });
}

v37::Result<IncidentWorkflow> workflow_from_json(const Json& j) {
    auto r = ProjJsonReader::open(j, "CORRUPT_INDEX");
    IncidentWorkflow out;
    r.map_if_obj("fixes", out.fixes, submission_from_json);
    r.map_if_obj("reports", out.reports, kb::replay::report_from_json);
    r.map_if_obj("signatures", out.signatures, [](const Json& v) {
        return v37::from_wire_json<v37::Hash>(v);
    });
    r.opt_custom("candidates", out.candidates, kb::candidates::head_from_json);
    r.map_if_obj("cards", out.cards, trial_from_json);
    r.map_if_obj("requests", out.requests, receipt_from_json_wf);
    return r.finish(std::move(out));
}

v37::Result<IncidentPending> pending_from_json(const Json& j) {
    auto r = ProjJsonReader::exact(j, 4, "CORRUPT_INDEX");
    IncidentPending out;
    r.custom("actor", out.actor, actor_from_json);
    r.wire("epoch", out.epoch);
    r.wire("revision", out.revision);
    r.custom("record", out.record, kb::ledger::record_from_json);
    return r.finish(std::move(out));
}

v37::Result<v37::Hash> stage_incident_record(
    Transaction& tx,
    State& state,
    Actor actor,
    const Access& access,
    kb::ledger::Record record) {
    if (auto c = state.incidents.check_chain(record, access); !c.is_ok()) {
        return v37::Result<v37::Hash>::err(c.error());
    }
    auto chk = kb::ledger::check_append(state.incidents.rows, record);
    if (!chk.is_ok()) return v37::Result<v37::Hash>::err(incident_error(chk.error()));
    if (!chk.value()) return v37::Result<v37::Hash>::err("ID_REUSE");

    IncidentPending pending{actor, state.policy.epoch, state.project.identity.revision, std::move(record)};
    auto key_r = digest_json(to_json(pending));
    if (!key_r.is_ok()) return key_r;
    state.incidents.pending.emplace(key_r.value().value, std::move(pending));
    if (auto pub = tx.publish(state); !pub.is_ok()) {
        return v37::Result<v37::Hash>::err(pub.error());
    }
    return key_r;
}

} // namespace

const char* incident_error(kb::ledger::Error e) noexcept {
    return kb::ledger::error_code(e);
}

std::string_view actor_identity(Actor a) noexcept {
    return a == Actor::Workbench ? "workbench" : "mcp";
}

Json to_json(const IncidentPending& p) {
    return Json::object({
        {"actor", project::to_json(p.actor)},
        {"epoch", v37::to_json(p.epoch)},
        {"revision", v37::to_json(p.revision)},
        {"record", kb::ledger::to_json(p.record)},
    });
}

Json to_json(const IncidentBook& b) {
    return Json::object({
        {"pending", json_object_of(b.pending, [](const auto& v) { return to_json(v); })},
        {"rows", json_array_of(b.rows, [](const auto& r) { return kb::ledger::to_json(r); })},
        {"journal", kb::replay::to_json(b.journal)},
        {"workflow", workflow_to_json(b.workflow)},
    });
}

v37::Result<IncidentBook> incident_book_from_json(const Json& j) {
    auto r = ProjJsonReader::open(j, "CORRUPT_INDEX");
    IncidentBook out;
    r.map_if_obj("pending", out.pending, pending_from_json);
    r.vec_if_arr("rows", out.rows, kb::ledger::record_from_json);
    if (const Json* jj = r.get("journal"); jj && !jj->is_null()) {
        auto jr = kb::replay::journal_from_json(*jj);
        if (!jr.is_ok()) r.fail();
        else out.journal = std::move(jr.value());
    }
    if (const Json* jw = r.get("workflow"); jw && !jw->is_null()) {
        auto wr = workflow_from_json(*jw);
        if (!wr.is_ok()) r.fail();
        else out.workflow = std::move(wr.value());
    }
    return r.finish(std::move(out));
}

v37::Result<kb::triage::Status> IncidentBook::status(
    const Access& access,
    std::string_view issue,
    std::string_view project) const {
    kb::triage::Access ta{
        actor_identity(access.actor),
        project,
        [&](std::string_view key) { return access.allows(v37::Purpose::Evidence, key); },
    };
    auto res = kb::triage::status(rows, ta, issue);
    if (!res.is_ok()) return v37::Result<kb::triage::Status>::err(incident_error(res.error()));
    return v37::Result<kb::triage::Status>::ok(std::move(res.value()));
}

v37::Result<v37::Hash> IncidentBook::prepare_checked(
    const Access& access,
    v37::Nat epoch,
    v37::Nat revision,
    kb::ledger::Record record) {
    if (auto c = check_chain(record, access); !c.is_ok()) {
        return v37::Result<v37::Hash>::err(c.error());
    }
    for (const auto& [key, old] : pending) {
        if (old.actor == access.actor &&
            old.record.incident.event_id == record.incident.event_id &&
            old.epoch == epoch &&
            old.revision == revision) {
            record.incident.at = old.record.incident.at;
            auto d = digest_json(to_json(old));
            if (old.record != record || !d.is_ok() || d.value().value != key) {
                return v37::Result<v37::Hash>::err("ID_REUSE");
            }
            return v37::Result<v37::Hash>::ok(v37::Hash{key});
        }
    }
    auto chk = kb::ledger::check_append(rows, record);
    if (!chk.is_ok()) return v37::Result<v37::Hash>::err(incident_error(chk.error()));
    if (!chk.value()) return v37::Result<v37::Hash>::err("ID_REUSE");

    IncidentPending item{access.actor, epoch, revision, std::move(record)};
    auto key_r = digest_json(to_json(item));
    if (!key_r.is_ok()) return key_r;
    pending.emplace(key_r.value().value, std::move(item));
    return key_r;
}

v37::Result<const kb::ledger::Record*> IncidentBook::link(const kb::ledger::Record& row) const {
    if (!row.incident.replay_ref.has_value()) {
        return v37::Result<const kb::ledger::Record*>::err("CORRUPT_INDEX");
    }
    const std::string& ev = *row.incident.replay_ref;
    for (const auto& r : rows) {
        if (r.incident.event_id == ev && r.incident.state == kb::ledger::State::Triaged) {
            return v37::Result<const kb::ledger::Record*>::ok(&r);
        }
    }
    return v37::Result<const kb::ledger::Record*>::err("CORRUPT_INDEX");
}

v37::Result<std::vector<const kb::ledger::Record*>> IncidentBook::visible(
    const Access& access,
    const v37::Id& target,
    const std::function<bool(const kb::ledger::Record&)>& authorized) const {
    std::map<std::string, const kb::ledger::Record*> latest;
    std::set<std::string> hidden;
    std::vector<kb::ledger::Record> prefix;
    prefix.reserve(rows.size());
    for (const auto& row : rows) {
        const auto& e = row.incident;
        auto chk = kb::ledger::check_append(prefix, row);
        if (!chk.is_ok()) return v37::Result<std::vector<const kb::ledger::Record*>>::err(incident_error(chk.error()));
        if (!chk.value()) return v37::Result<std::vector<const kb::ledger::Record*>>::err("CORRUPT_INDEX");
        prefix.push_back(row);

        if (e.object_ref != target.value || !permitted(access, row) || !authorized(row)) {
            hidden.insert(e.issue_id);
        }
        latest[e.issue_id] = &row;
    }
    for (;;) {
        size_t before = hidden.size();
        for (const auto& row : rows) {
            const auto& e = row.incident;
            if (e.state == kb::ledger::State::Reopened) {
                auto other = link(row);
                if (!other.is_ok()) {
                    return v37::Result<std::vector<const kb::ledger::Record*>>::err(other.error());
                }
                if (hidden.count(other.value()->incident.issue_id) > 0) {
                    hidden.insert(e.issue_id);
                }
            }
        }
        if (hidden.size() == before) break;
    }
    std::vector<const kb::ledger::Record*> out;
    for (const auto& [k, v] : latest) {
        if (hidden.count(k) == 0) out.push_back(v);
    }
    return v37::Result<std::vector<const kb::ledger::Record*>>::ok(std::move(out));
}

v37::Result<void> IncidentBook::check_chain(const kb::ledger::Record& record, const Access& access) const {
    if (auto c = check_incident_access(access, record); !c.is_ok()) return c;
    std::vector<std::string> issues{record.incident.issue_id};
    std::set<std::string> seen;
    while (!issues.empty()) {
        std::string issue = std::move(issues.back());
        issues.pop_back();
        if (!seen.insert(issue).second) continue;
        for (const auto& row : rows) {
            if (row.incident.issue_id == issue) {
                if (auto c = check_incident_access(access, row); !c.is_ok()) return c;
                if (row.incident.state == kb::ledger::State::Reopened) {
                    auto other = link(row);
                    if (!other.is_ok()) return v37::Result<void>::err(other.error());
                    issues.push_back(other.value()->incident.issue_id);
                }
            }
        }
    }
    return v37::Result<void>::ok();
}

v37::Result<void> IncidentBook::authorize(const v37::Command& cmd, const Access& access) const {
    auto it = pending.find(cmd.payload_ref.value);
    if (it == pending.end()) return v37::Result<void>::err("DENIED");
    const auto& item = it->second;
    auto d = digest_json(to_json(item));
    if (!d.is_ok() || d.value() != cmd.payload_ref ||
        item.actor != access.actor || cmd.approval_ref.has_value()) {
        return v37::Result<void>::err("DENIED");
    }
    return check_chain(item.record, access);
}

v37::Result<std::pair<v37::Id, std::optional<v37::Project>>> IncidentBook::evaluate(
    const v37::Command& cmd,
    const Access& access,
    v37::Nat epoch) const {
    if (auto a = authorize(cmd, access); !a.is_ok()) {
        return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::err(a.error());
    }
    const auto& item = pending.at(cmd.payload_ref.value);
    if (item.epoch != epoch) {
        return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::err("RECHECK_REQUIRED");
    }
    if (item.revision != cmd.base_rev) {
        return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::err("STALE_BASE");
    }
    auto chk = kb::ledger::check_append(rows, item.record);
    if (!chk.is_ok()) {
        return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::err(incident_error(chk.error()));
    }
    if (!chk.value()) {
        return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::err("ID_REUSE");
    }
    return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::ok(
        {v37::Id{item.record.incident.event_id}, std::nullopt});
}

v37::Result<void> IncidentBook::commit(const v37::Command& cmd) {
    auto it = pending.find(cmd.payload_ref.value);
    if (it == pending.end()) return v37::Result<void>::err("CORRUPT_INDEX");
    rows.push_back(it->second.record);
    return v37::Result<void>::ok();
}

v37::Result<size_t> IncidentBook::project(const Transaction& tx) const {
    auto dir_r = tx.incident_dir();
    if (!dir_r.is_ok()) return v37::Result<size_t>::err(dir_r.error());
    auto led_r = kb::ledger::Ledger::open(dir_r.value());
    if (!led_r.is_ok()) return v37::Result<size_t>::err(incident_error(led_r.error()));
    auto existing_r = led_r.value().records();
    if (!existing_r.is_ok()) return v37::Result<size_t>::err("CORRUPT_INDEX");
    const auto& existing = existing_r.value();
    if (existing.size() > rows.size() ||
        !std::equal(existing.begin(), existing.end(), rows.begin())) {
        return v37::Result<size_t>::err("CORRUPT_INDEX");
    }
    for (size_t i = existing.size(); i < rows.size(); ++i) {
        auto app = led_r.value().append(rows[i]);
        if (!app.is_ok()) return v37::Result<size_t>::err(incident_error(app.error()));
    }
    return v37::Result<size_t>::ok(rows.size() - existing.size());
}

} // namespace detail

v37::Result<v37::Hash> Service::stage_report(
    Actor actor,
    std::string_view id,
    kb::ledger::Record record) const {
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<v37::Hash>::err(opened.error());
    auto& [tx, state] = opened.value();
    auto acc_r = state.policy.access_for(actor);
    if (!acc_r.is_ok()) return v37::Result<v37::Hash>::err(acc_r.error());
    const Access& access = *acc_r.value();
    if (auto v = validate_head(state, access); !v.is_ok()) {
        return v37::Result<v37::Hash>::err(v.error());
    }
    auto& e = record.incident;
    if (e.state != kb::ledger::State::Open ||
        e.cause_class != kb::ledger::Cause::Unresolved ||
        e.previous_event_id.has_value() ||
        e.rule_ref.has_value() ||
        e.fix_ref.has_value() ||
        e.replay_ref.has_value()) {
        return v37::Result<v37::Hash>::err("DENIED");
    }
    e.actor = std::string(detail::actor_identity(actor));
    e.scope = std::string(id);
    e.project_rev = state.project.identity.revision.value;
    e.pin_hash = state.project.pin_hash.value;
    e.fingerprint = record.pattern.fingerprint(e);
    return detail::stage_incident_record(*tx, state, actor, access, std::move(record));
}

v37::Result<v37::Hash> Service::stage_triage(
    Actor actor,
    std::string_view id,
    const kb::triage::Request& request) const {
    if (actor != Actor::Workbench) return v37::Result<v37::Hash>::err("DENIED");
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<v37::Hash>::err(opened.error());
    auto& [tx, state] = opened.value();
    auto acc_r = state.policy.access_for(actor);
    if (!acc_r.is_ok()) return v37::Result<v37::Hash>::err(acc_r.error());
    const Access& access = *acc_r.value();
    if (auto v = validate_head(state, access); !v.is_ok()) {
        return v37::Result<v37::Hash>::err(v.error());
    }
    kb::triage::Access grant{
        detail::actor_identity(actor),
        id,
        [&](std::string_view key) { return access.allows(v37::Purpose::Evidence, key); },
    };
    auto planned = kb::triage::plan(state.incidents.rows, grant, request);
    if (!planned.is_ok()) {
        return v37::Result<v37::Hash>::err(detail::incident_error(planned.error()));
    }
    if (!planned.value().has_value()) {
        return v37::Result<v37::Hash>::err("ID_REUSE");
    }
    return detail::stage_incident_record(*tx, state, actor, access, std::move(*planned.value()));
}

v37::Result<kb::triage::Status> Service::incident_status(
    Actor actor,
    std::string_view id,
    std::string_view issue) const {
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<kb::triage::Status>::err(opened.error());
    auto& [_tx, state] = opened.value();
    auto acc_r = state.policy.access_for(actor);
    if (!acc_r.is_ok()) return v37::Result<kb::triage::Status>::err(acc_r.error());
    const Access& access = *acc_r.value();
    if (auto v = validate_head(state, access); !v.is_ok()) {
        return v37::Result<kb::triage::Status>::err(v.error());
    }
    for (auto it = state.incidents.rows.rbegin(); it != state.incidents.rows.rend(); ++it) {
        if (it->incident.issue_id == issue) {
            if (auto c = state.incidents.check_chain(*it, access); !c.is_ok()) {
                return v37::Result<kb::triage::Status>::err(c.error());
            }
            return state.incidents.status(access, issue, id);
        }
    }
    return v37::Result<kb::triage::Status>::err("DENIED");
}

v37::Result<size_t> Service::project_incidents(std::string_view id) const {
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<size_t>::err(opened.error());
    auto& [tx, state] = opened.value();
    return state.incidents.project(*tx);
}

} // namespace kaiwu::project
