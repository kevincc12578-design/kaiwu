#include "project/project_internal.hpp"

#include "contracts/hash.hpp"

#include <algorithm>
#include <array>
#include <set>

namespace kaiwu::project {

using kaiwu::base::Json;

namespace {

v37::Result<v37::Action> action_from_json(const Json& j) {
    static constexpr std::array<std::pair<v37::Action, std::string_view>, 9> kActions{{
        {v37::Action::Propose, "PROPOSE"},
        {v37::Action::Commit, "COMMIT"},
        {v37::Action::Verify, "VERIFY"},
        {v37::Action::RequestExport, "REQUEST_EXPORT"},
        {v37::Action::MediaAnalyze, "MEDIA_ANALYZE"},
        {v37::Action::ImageGenerate, "IMAGE_GENERATE"},
        {v37::Action::LogIncident, "LOG_INCIDENT"},
        {v37::Action::Replay, "REPLAY"},
        {v37::Action::QueryKnowledge, "QUERY_KNOWLEDGE"},
    }};
    if (!j.is_string()) return v37::Result<v37::Action>::err("INVALID_WIRE");
    for (const auto& [act, name] : kActions) {
        if (j.as_string() == name) return v37::Result<v37::Action>::ok(act);
    }
    return v37::Result<v37::Action>::err("INVALID_WIRE");
}

} // namespace

std::string_view to_string(Actor a) {
    return a == Actor::Workbench ? "Workbench" : "Mcp";
}

Json to_json(Actor a) { return Json(to_string(a)); }

v37::Result<Actor> actor_from_json(const Json& j) {
    if (!j.is_string()) return v37::Result<Actor>::err("INVALID_WIRE");
    if (j.as_string() == "Workbench") return v37::Result<Actor>::ok(Actor::Workbench);
    if (j.as_string() == "Mcp") return v37::Result<Actor>::ok(Actor::Mcp);
    return v37::Result<Actor>::err("INVALID_WIRE");
}

bool Access::allows(v37::Purpose purpose, std::string_view id) const {
    const std::vector<v37::Id>* refs = nullptr;
    switch (purpose) {
        case v37::Purpose::Origin: refs = &origins; break;
        case v37::Purpose::License: refs = &licenses; break;
        case v37::Purpose::Permission: refs = &permissions; break;
        case v37::Purpose::Decision: refs = &decisions; break;
        case v37::Purpose::Evidence: refs = &evidence; break;
        default: return false;
    }
    return detail::contains_id(*refs, id);
}

v37::Result<const Access*> Policy::access_for(Actor actor) const {
    const Access* found = nullptr;
    for (const auto& a : access) {
        if (a.actor == actor) {
            if (found != nullptr) return v37::Result<const Access*>::err("DENIED");
            found = &a;
        }
    }
    return found ? v37::Result<const Access*>::ok(found)
                 : v37::Result<const Access*>::err("DENIED");
}

v37::Result<v37::Hash> digest_json(const Json& value) {
    try {
        std::string h = kaiwu::contracts::hash_canonical_value(value);
        if (h.rfind("sha256:", 0) == 0) h.erase(0, 7);
        return v37::Result<v37::Hash>::ok(v37::Hash{std::move(h)});
    } catch (...) {
        return v37::Result<v37::Hash>::err("INVALID_WIRE");
    }
}

v37::Result<v37::Hash> manifest_digest(const v37::KnowledgePin& pin) {
    return digest_json(Json::array({
        Json("kaiwu.inputs.v1"),
        v37::to_json(pin.input_root),
        v37::to_json(pin.kb_root),
        v37::to_json(pin.rule_set_hash),
        v37::to_json(pin.engine_hash),
        v37::to_json(pin.validator_hash),
        v37::to_json(pin.font_set_hash),
        v37::to_json(pin.compiler_hash),
        v37::to_json(pin.asset_root),
    }));
}

Json to_json(const Access& a) {
    return Json::object({
        {"actor", to_json(a.actor)},
        {"actions", detail::v37_json_array(a.actions)},
        {"origins", detail::v37_json_array(a.origins)},
        {"licenses", detail::v37_json_array(a.licenses)},
        {"permissions", detail::v37_json_array(a.permissions)},
        {"decisions", detail::v37_json_array(a.decisions)},
        {"evidence", detail::v37_json_array(a.evidence)},
        {"targets", detail::v37_json_array(a.targets)},
    });
}

Json to_json(const Policy& p) {
    return Json::object({
        {"projectId", v37::to_json(p.project_id)},
        {"epoch", v37::to_json(p.epoch)},
        {"access", detail::proj_json_array(p.access)},
        {"approved", detail::v37_json_array(p.approved)},
    });
}

Json to_json(const Event& e) {
    return Json::object({
        {"actor", to_json(e.actor)},
        {"command", v37::to_json(e.command)},
        {"reply", v37::to_json(e.reply)},
        {"epoch", v37::to_json(e.epoch)},
        {"snapshot", v37::to_json(e.snapshot)},
        {"files", detail::v37_json_array(e.files)},
    });
}

v37::Result<Access> access_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::exact(j, 8);
    Access out;
    r.custom("actor", out.actor, actor_from_json);
    r.vec("actions", out.actions, action_from_json);
    r.wire_vec("origins", out.origins);
    r.wire_vec("licenses", out.licenses);
    r.wire_vec("permissions", out.permissions);
    r.wire_vec("decisions", out.decisions);
    r.wire_vec("evidence", out.evidence);
    r.wire_vec("targets", out.targets);
    return r.finish(std::move(out));
}

v37::Result<Policy> policy_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::exact(j, 4);
    Policy out;
    r.wire("projectId", out.project_id);
    r.wire("epoch", out.epoch);
    r.vec("access", out.access, access_from_json);
    r.wire_vec("approved", out.approved);
    return r.finish(std::move(out));
}

v37::Result<Event> event_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::exact(j, 6);
    Event out;
    r.custom("actor", out.actor, actor_from_json);
    r.wire("command", out.command);
    r.wire("reply", out.reply);
    r.wire("epoch", out.epoch);
    r.wire("snapshot", out.snapshot);
    r.wire_vec("files", out.files);
    return r.finish(std::move(out));
}

namespace detail {

namespace {

Json staged_to_json(const Staged& s) {
    return Json::object({
        {"draft", v37::to_json(s.draft)},
        {"epoch", v37::to_json(s.epoch)},
        {"proposed", Json(s.proposed)},
    });
}

v37::Result<Staged> staged_from_json(const Json& j) {
    auto r = ProjJsonReader::exact(j, 3, "CORRUPT_INDEX");
    Staged out;
    r.wire("draft", out.draft);
    r.wire("epoch", out.epoch);
    r.boolean("proposed", out.proposed);
    return r.finish(std::move(out));
}

Json upgrade_to_json(const Upgrade& u) {
    Json::Object obj;
    obj.emplace("snapshot", to_json(u.snapshot));
    obj.emplace("proposed", Json(u.proposed));
    if (u.scene.has_value()) obj.emplace("scene", to_json(*u.scene));
    if (u.controlled) obj.emplace("controlled", Json(true));
    return Json(std::move(obj));
}

v37::Result<Upgrade> upgrade_from_json(const Json& j) {
    auto r = ProjJsonReader::open(j, "CORRUPT_INDEX");
    Upgrade out;
    r.custom("snapshot", out.snapshot, graphic_snapshot_from_json);
    r.boolean("proposed", out.proposed);
    r.opt_custom("scene", out.scene, scene_record_from_json);
    r.opt_boolean("controlled", out.controlled);
    return r.finish(std::move(out));
}

Json history_to_json(const History& h) {
    Json::Object obj;
    if (!h.brands.empty()) {
        obj.emplace("brands", json_object_of(h.brands, [](const auto& v) { return brand::to_json(v); }));
    }
    obj.emplace("grants", proj_json_array(h.grants));
    if (!h.fields.empty()) {
        obj.emplace("fields", json_array_of(h.fields, [](const auto& f) { return to_json(f); }));
    }
    obj.emplace("revisions", proj_json_array(h.revisions));
    obj.emplace("pending", json_object_of(h.pending, upgrade_to_json));
    return Json(std::move(obj));
}

v37::Result<History> history_from_json(const Json& j) {
    auto r = ProjJsonReader::open(j, "CORRUPT_INDEX");
    History out;
    r.opt_map("brands", out.brands, brand::brand_record_from_json);
    r.vec("grants", out.grants, graphic_grant_from_json);
    r.opt_vec("fields", out.fields, field_grant_from_json);
    r.vec("revisions", out.revisions, graphic_snapshot_from_json);
    r.map("pending", out.pending, upgrade_from_json);
    return r.finish(std::move(out));
}

} // namespace

Json to_json(const State& s) {
    Json::Object obj;
    if (s.graphic.has_value()) obj.emplace("graphic", history_to_json(*s.graphic));
    obj.emplace("eu", kaiwu::contracts::to_json(s.eu));
    obj.emplace("policy", project::to_json(s.policy));
    obj.emplace("project", v37::to_json(s.project));
    obj.emplace("staged", json_object_of(s.staged, staged_to_json));
    obj.emplace("objects", json_object_of(s.objects, [](const auto& v) { return v; }));
    obj.emplace("incidents", to_json(s.incidents));
    obj.emplace("events", proj_json_array(s.events));
    obj.emplace("outbox", v37_json_array(s.outbox));
    return Json(std::move(obj));
}

v37::Result<State> state_from_json(const Json& j) {
    auto r = ProjJsonReader::open(j, "CORRUPT_INDEX");
    State out;
    r.opt_custom("graphic", out.graphic, history_from_json);
    const Json* jeu = r.get("eu");
    if (!jeu) {
        r.fail();
    } else {
        try {
            out.eu = kaiwu::contracts::from_json<kaiwu::contracts::EUContractGraph>(*jeu);
        } catch (...) {
            r.fail();
        }
    }
    r.custom("policy", out.policy, policy_from_json);
    r.wire("project", out.project);
    r.map("staged", out.staged, staged_from_json);
    r.map("objects", out.objects, [](const Json& v) { return v37::Result<Json>::ok(v); });
    r.opt_custom("incidents", out.incidents, incident_book_from_json);
    r.vec("events", out.events, event_from_json);
    r.wire_vec("outbox", out.outbox);
    return r.finish(std::move(out));
}

State State::initial(
    v37::Project project,
    kaiwu::contracts::EUContractGraph eu,
    Policy policy) {
    State s;
    s.eu = std::move(eu);
    s.project = std::move(project);
    s.policy = std::move(policy);
    return s;
}

v37::Result<void> State::validate_project(const v37::Project& proj, const Access& access) const {
    return v37::validate(proj, make_access_scope(*this, access, proj.identity.revision.value));
}

v37::Result<void> State::check_access(const v37::Draft& draft, const Access& access) const {
    for (const auto& id : draft.write_set) {
        if (!contains_id(access.targets, id.value)) return v37::Result<void>::err("DENIED");
    }
    for (const auto& id : draft.evidence_refs) {
        if (!contains_id(access.evidence, id.value)) return v37::Result<void>::err("DENIED");
    }
    return v37::Result<void>::ok();
}

v37::Result<std::pair<v37::Id, std::optional<v37::Project>>> State::evaluate(
    const v37::Command& cmd,
    const Access& access,
    const v37::Scope& scope) const {
    if (cmd.action != v37::Action::Propose && cmd.action != v37::Action::Commit) {
        return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::err("CAPABILITY_GAP");
    }
    auto it = staged.find(cmd.payload_ref.value);
    if (it == staged.end()) {
        return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::err("NEED_EVIDENCE");
    }
    const auto& st = it->second;
    if (st.epoch != policy.epoch) {
        return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::err("RECHECK_REQUIRED");
    }
    auto d = digest_json(v37::to_json(st.draft));
    if (!d.is_ok() || d.value() != cmd.payload_ref) {
        return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::err("CORRUPT_INDEX");
    }
    if (auto v = v37::validate(st.draft, scope); !v.is_ok()) {
        return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::err(v.error());
    }
    auto next = apply(st.draft, access);
    if (!next.is_ok()) {
        return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::err(next.error());
    }
    if (cmd.action == v37::Action::Propose) {
        return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::ok(
            {st.draft.id, std::nullopt});
    }
    if (!st.proposed || !st.draft.open_questions.empty() || st.draft.evidence_refs.empty()) {
        return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::err("NEED_EVIDENCE");
    }
    return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::ok(
        {st.draft.id, std::move(next.value())});
}

v37::Result<v37::Project> State::apply(const v37::Draft& draft, const Access& access) const {
    if (auto c = check_access(draft, access); !c.is_ok()) {
        return v37::Result<v37::Project>::err(c.error());
    }
    v37::Project next = project;
    std::set<v37::Id> touched;
    if (draft.ops.empty() || draft.ops.size() != draft.write_set.size()) {
        return v37::Result<v37::Project>::err("INVALID_WIRE");
    }
    for (const auto& op : draft.ops) {
        if (!touched.insert(op.target).second) {
            return v37::Result<v37::Project>::err("DUPLICATE_ID");
        }
        const v37::Id* cursor = &op.target;
        while (cursor != nullptr) {
            const v37::Layer* layer = nullptr;
            for (const auto& l : project.layers) {
                if (l.id == *cursor) { layer = &l; break; }
            }
            if (!layer) return v37::Result<v37::Project>::err("DANGLING_REF");
            bool eu_locked = std::any_of(eu.nodes.begin(), eu.nodes.end(), [&](const auto& n) {
                return n.id == layer->eu_id.value && n.mutable_policy == kaiwu::contracts::Mutability::Locked;
            });
            if (layer->locked || eu_locked) {
                return v37::Result<v37::Project>::err("LOCKED_TARGET");
            }
            cursor = layer->parent_id.has_value() ? &(*layer->parent_id) : nullptr;
        }
        v37::Layer* target_layer = nullptr;
        for (auto& l : next.layers) {
            if (l.id == op.target) { target_layer = &l; break; }
        }
        if (!target_layer) return v37::Result<v37::Project>::err("DANGLING_REF");
        if (target_layer->payload_ref != op.from) {
            return v37::Result<v37::Project>::err("STALE_BASE");
        }
        auto oit = objects.find(op.to.value);
        if (oit == objects.end()) return v37::Result<v37::Project>::err("NEED_EVIDENCE");
        auto oh = digest_json(oit->second);
        if (!oh.is_ok() || oh.value() != op.to) {
            return v37::Result<v37::Project>::err("CORRUPT_INDEX");
        }
        target_layer->payload_ref = op.to;
    }
    next.identity.revision.value += 1;
    if (auto s = v37::successor(project.identity, next.identity); !s.is_ok()) {
        return v37::Result<v37::Project>::err(s.error());
    }
    if (auto v = validate_project(next, access); !v.is_ok()) {
        return v37::Result<v37::Project>::err(v.error());
    }
    return v37::Result<v37::Project>::ok(std::move(next));
}

v37::Result<v37::Reply> State::publish_reply(
    Transaction& tx,
    Actor actor,
    v37::Command cmd,
    v37::Reply reply) {
    v37::Hash snap_hash;
    if (graphic.has_value()) {
        auto h = graphic->head(*this);
        if (!h.is_ok()) return v37::Result<v37::Reply>::err(h.error());
        auto d = digest_json(v37::to_json(h.value()->document));
        if (!d.is_ok()) return v37::Result<v37::Reply>::err(d.error());
        snap_hash = std::move(d.value());
    } else {
        auto d = digest_json(v37::to_json(project));
        if (!d.is_ok()) return v37::Result<v37::Reply>::err(d.error());
        snap_hash = std::move(d.value());
    }
    std::vector<v37::Hash> files;
    files.reserve(project.layers.size());
    for (const auto& l : project.layers) files.push_back(l.payload_ref);

    events.push_back(Event{
        actor, std::move(cmd), reply, policy.epoch, std::move(snap_hash), std::move(files),
    });
    if (auto pub = tx.publish(*this); !pub.is_ok()) {
        return v37::Result<v37::Reply>::err(pub.error());
    }
    if (reply.status == v37::Status::Ok &&
        !events.empty() &&
        events.back().command.action == v37::Action::LogIncident) {
        if (auto pr = incidents.project(tx); !pr.is_ok()) {
            return v37::Result<v37::Reply>::err(pr.error());
        }
    }
    return v37::Result<v37::Reply>::ok(std::move(reply));
}

} // namespace detail

Service::Service(const std::filesystem::path& private_root)
    : root_(private_root / "projects-v37") {}

Service Service::with_clock(ClockFn clock) const {
    Service copy = *this;
    copy.clock_ = std::move(clock);
    return copy;
}

v37::Result<v37::Time> Service::now() const {
    if (!clock_) return v37::Result<v37::Time>::err("DENIED");
    return v37::Result<v37::Time>::ok(clock_());
}

v37::Result<std::pair<std::unique_ptr<detail::Transaction>, detail::State>> Service::open(
    std::string_view id) const {
    auto tx_r = detail::Transaction::begin(root_, id);
    if (!tx_r.is_ok()) {
        return v37::Result<std::pair<std::unique_ptr<detail::Transaction>, detail::State>>::err(
            tx_r.error());
    }
    auto st_r = tx_r.value()->read(id);
    if (!st_r.is_ok()) {
        return v37::Result<std::pair<std::unique_ptr<detail::Transaction>, detail::State>>::err(
            st_r.error());
    }
    return v37::Result<std::pair<std::unique_ptr<detail::Transaction>, detail::State>>::ok(
        {std::move(tx_r.value()), std::move(st_r.value())});
}

v37::Result<void> Service::validate_head(const detail::State& state, const Access& access) const {
    if (state.graphic.has_value()) {
        auto h = state.graphic->head(state);
        if (!h.is_ok()) return v37::Result<void>::err(h.error());
        auto t = now();
        if (!t.is_ok()) return v37::Result<void>::err(t.error());
        return state.graphic->verify(state, access, *h.value(), t.value());
    }
    return state.validate_project(state.project, access);
}

v37::Result<void> Service::provision(
    v37::Project project,
    kaiwu::contracts::EUContractGraph eu,
    Policy policy) const {
    auto acc_r = policy.access_for(Actor::Workbench);
    if (!acc_r.is_ok()) return v37::Result<void>::err(acc_r.error());
    const Access& access = *acc_r.value();
    auto scope = detail::make_scope(
        policy.project_id.value,
        project.identity.revision.value,
        eu,
        [&](v37::Purpose p, std::string_view r) { return access.allows(p, r); });
    if (auto r = detail::validate_many(scope, policy.epoch, project); !r.is_ok()) return r;
    auto state = detail::State::initial(std::move(project), std::move(eu), std::move(policy));
    return detail::Transaction::create(root_, state);
}

v37::Result<void> Service::set_policy(Policy policy) const {
    auto opened = open(policy.project_id.value);
    if (!opened.is_ok()) return v37::Result<void>::err(opened.error());
    auto& [tx, state] = opened.value();
    if (policy.epoch < state.policy.epoch || policy.epoch.value > 9'007'199'254'740'991ULL) {
        return v37::Result<void>::err("RECHECK_REQUIRED");
    }
    state.policy = std::move(policy);
    return tx->publish(state);
}

v37::Result<v37::Hash> Service::stage(v37::Draft draft, std::vector<Json> objects) const {
    auto opened = open(draft.project_id.value);
    if (!opened.is_ok()) return v37::Result<v37::Hash>::err(opened.error());
    auto& [tx, state] = opened.value();
    if (state.graphic.has_value()) {
        return v37::Result<v37::Hash>::err("NEED_EVIDENCE");
    }
    auto acc_r = state.policy.access_for(Actor::Workbench);
    if (!acc_r.is_ok()) return v37::Result<v37::Hash>::err(acc_r.error());
    const Access& access = *acc_r.value();
    if (auto v = state.validate_project(state.project, access); !v.is_ok()) {
        return v37::Result<v37::Hash>::err(v.error());
    }
    auto scope = detail::make_access_scope(state, access, state.project.identity.revision.value);
    if (auto v = v37::validate(draft, scope); !v.is_ok()) {
        return v37::Result<v37::Hash>::err(v.error());
    }
    auto key_r = digest_json(v37::to_json(draft));
    if (!key_r.is_ok()) return key_r;
    const auto& key = key_r.value();
    if (state.staged.count(key.value) > 0) {
        return v37::Result<v37::Hash>::ok(key);
    }
    for (const auto& [_, st] : state.staged) {
        if (st.draft.id == draft.id) return v37::Result<v37::Hash>::err("ID_REUSE");
    }
    for (auto& object : objects) {
        auto h = digest_json(object);
        if (!h.is_ok()) return v37::Result<v37::Hash>::err(h.error());
        bool matched = std::any_of(draft.ops.begin(), draft.ops.end(), [&](const v37::Operation& op) {
            return op.to == h.value();
        });
        if (!matched) return v37::Result<v37::Hash>::err("DENIED");
        state.objects[h.value().value] = std::move(object);
    }
    if (auto a = state.apply(draft, access); !a.is_ok()) {
        return v37::Result<v37::Hash>::err(a.error());
    }
    state.staged.emplace(key.value, detail::Staged{std::move(draft), state.policy.epoch, false});
    if (auto pub = tx->publish(state); !pub.is_ok()) {
        return v37::Result<v37::Hash>::err(pub.error());
    }
    return v37::Result<v37::Hash>::ok(key);
}

v37::Result<v37::Project> Service::snapshot(Actor actor, std::string_view id) const {
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<v37::Project>::err(opened.error());
    auto& [_tx, state] = opened.value();
    auto acc_r = state.policy.access_for(actor);
    if (!acc_r.is_ok()) return v37::Result<v37::Project>::err(acc_r.error());
    if (auto v = validate_head(state, *acc_r.value()); !v.is_ok()) {
        return v37::Result<v37::Project>::err(v.error());
    }
    return v37::Result<v37::Project>::ok(std::move(state.project));
}

v37::Result<void> Service::with_provider_impl(
    Actor actor,
    std::string_view id,
    v37::Nat base,
    const std::function<v37::Result<void>(
        const v37::Scope&,
        const Access&,
        v37::Nat,
        const std::filesystem::path&)>& run) const {
    if (actor != Actor::Workbench) return v37::Result<void>::err("DENIED");
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<void>::err(opened.error());
    auto& [_tx, state] = opened.value();
    auto acc_r = state.policy.access_for(actor);
    if (!acc_r.is_ok()) return v37::Result<void>::err(acc_r.error());
    const Access& access = *acc_r.value();
    if (auto v = validate_head(state, access); !v.is_ok()) return v;
    if (state.project.identity.revision != base) {
        return v37::Result<void>::err("STALE_BASE");
    }
    auto scope = detail::make_scope(
        id, base.value, state.eu,
        [&](v37::Purpose p, std::string_view r) { return access.allows(p, r); });
    if (!root_.has_parent_path()) return v37::Result<void>::err("STORE_IO");
    return run(scope, access, state.policy.epoch, root_.parent_path());
}

v37::Result<Audit> Service::audit(std::string_view id) const {
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<Audit>::err(opened.error());
    auto& [tx, state] = opened.value();
    auto orph = tx->orphans();
    if (!orph.is_ok()) return v37::Result<Audit>::err(orph.error());
    return v37::Result<Audit>::ok(Audit{
        std::move(state.events),
        std::move(state.outbox),
        orph.value(),
    });
}

v37::Result<v37::Reply> Service::command(Actor actor, std::string_view id, const Json& body) const {
    return command_with_jobs(
        actor, id, body,
        [](const v37::Scope&, const v37::Command&, bool) {
            return v37::Result<v37::Id>::err("CAPABILITY_GAP");
        });
}

v37::Result<void> Service::inspect_job_impl(
    Actor actor,
    std::string_view id,
    const v37::Id& job,
    const std::function<v37::Result<void>(const v37::Scope&, const v37::Command&)>& read_fn) const {
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<void>::err(opened.error());
    auto& [_tx, state] = opened.value();
    auto acc_r = state.policy.access_for(actor);
    if (!acc_r.is_ok()) return v37::Result<void>::err(acc_r.error());
    const Access& access = *acc_r.value();
    if (auto v = validate_head(state, access); !v.is_ok()) return v;

    const Event* event = nullptr;
    for (const auto& e : state.events) {
        if ((e.command.action == v37::Action::MediaAnalyze ||
             e.command.action == v37::Action::ImageGenerate) &&
            !e.reply.refs.empty() && e.reply.refs[0] == job) {
            event = &e;
            break;
        }
    }
    if (!event ||
        !detail::contains_action(access.actions, event->command.action) ||
        event->epoch != state.policy.epoch) {
        return v37::Result<void>::err("DENIED");
    }
    auto scope = detail::make_scope(
        id, state.project.identity.revision.value, state.eu,
        [&](v37::Purpose p, std::string_view r) { return access.allows(p, r); });
    return read_fn(scope, event->command);
}

v37::Result<v37::Reply> Service::command_with_jobs(
    Actor actor,
    std::string_view id,
    const Json& body,
    const std::function<v37::Result<v37::Id>(
        const v37::Scope&,
        const v37::Command&,
        bool)>& gate) const {
    if (!body.is_object()) return v37::Result<v37::Reply>::err("INVALID_WIRE");
    auto cmd_r = v37::from_wire_json<v37::Command>(body);
    if (!cmd_r.is_ok() || v37::to_json(cmd_r.value()) != body) {
        return v37::Result<v37::Reply>::err("INVALID_WIRE");
    }
    v37::Command cmd = std::move(cmd_r.value());
    if (cmd.project_id.value != id) {
        return v37::Result<v37::Reply>::err("DENIED");
    }

    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<v37::Reply>::err(opened.error());
    auto& [tx, state] = opened.value();
    auto acc_r = state.policy.access_for(actor);
    if (!acc_r.is_ok()) return v37::Result<v37::Reply>::err(acc_r.error());
    const Access& access = *acc_r.value();

    if (!detail::contains_action(access.actions, cmd.action) ||
        (actor == Actor::Mcp &&
         (cmd.approval_ref.has_value() ||
          cmd.action == v37::Action::Commit ||
          cmd.action == v37::Action::RequestExport))) {
        return v37::Result<v37::Reply>::err("DENIED");
    }
    if (auto v = validate_head(state, access); !v.is_ok()) {
        return v37::Result<v37::Reply>::err(v.error());
    }

    bool is_job = (cmd.action == v37::Action::MediaAnalyze ||
                   cmd.action == v37::Action::ImageGenerate);
    auto local = detail::make_scope(
        id, state.project.identity.revision.value, state.eu,
        [&](v37::Purpose p, std::string_view r) { return access.allows(p, r); });
    if (is_job && cmd.approval_ref.has_value()) {
        return v37::Result<v37::Reply>::err("DENIED");
    }

    for (const auto& event : state.events) {
        if (event.command.request_id != cmd.request_id) continue;
        if (event.command != cmd) {
            return v37::Result<v37::Reply>::err("ID_REUSE");
        }
        if (is_job) {
            if (event.epoch != state.policy.epoch) {
                return v37::Result<v37::Reply>::err("DENIED");
            }
            if (!event.reply.refs.empty()) {
                auto g = gate(local, cmd, true);
                if (!g.is_ok()) return v37::Result<v37::Reply>::err(g.error());
                if (event.reply.refs[0] != g.value()) {
                    return v37::Result<v37::Reply>::err("DENIED");
                }
            }
        } else if (event.command.action == v37::Action::LogIncident) {
            if (event.actor != actor) return v37::Result<v37::Reply>::err("DENIED");
            if (auto a = state.incidents.authorize(cmd, access); !a.is_ok()) {
                return v37::Result<v37::Reply>::err(a.error());
            }
            if (event.reply.status == v37::Status::Ok) {
                if (auto pr = state.incidents.project(*tx); !pr.is_ok()) {
                    return v37::Result<v37::Reply>::err(pr.error());
                }
            }
        } else if (!event.reply.refs.empty()) {
            if (state.graphic.has_value()) {
                auto t = now();
                if (!t.is_ok()) return v37::Result<v37::Reply>::err(t.error());
                if (auto rt = state.graphic->retry(state, access, cmd, t.value()); !rt.is_ok()) {
                    return v37::Result<v37::Reply>::err(rt.error());
                }
            } else {
                auto it = state.staged.find(cmd.payload_ref.value);
                if (it == state.staged.end()) return v37::Result<v37::Reply>::err("DENIED");
                if (auto ca = state.check_access(it->second.draft, access); !ca.is_ok()) {
                    return v37::Result<v37::Reply>::err(ca.error());
                }
            }
        }
        return v37::Result<v37::Reply>::ok(event.reply);
    }

    auto cmd_approved = [&]() {
        return std::find(state.policy.approved.begin(), state.policy.approved.end(), cmd) !=
               state.policy.approved.end();
    };
    auto scope = detail::make_scope(
        id, state.project.identity.revision.value, state.eu,
        [&](v37::Purpose p, std::string_view r) -> bool {
            if (p == v37::Purpose::Approval) {
                return actor == Actor::Workbench &&
                       cmd_approved() &&
                       cmd.approval_ref.has_value() &&
                       cmd.approval_ref->value == r;
            }
            return access.allows(p, r);
        });

    using EvalResult = v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>;
    EvalResult result = EvalResult::err("INVALID_WIRE");

    auto cmd_valid = v37::validate(cmd, scope);
    if (cmd_valid.is_ok()) {
        if (is_job) {
            auto g = gate(local, cmd, false);
            result = g.is_ok()
                ? EvalResult::ok({std::move(g.value()), std::nullopt})
                : EvalResult::err(g.error());
        } else if (cmd.action == v37::Action::LogIncident) {
            result = state.incidents.evaluate(cmd, access, state.policy.epoch);
        } else if (state.graphic.has_value()) {
            auto t = now();
            if (!t.is_ok()) return v37::Result<v37::Reply>::err(t.error());
            result = state.graphic->evaluate(state, access, cmd, t.value());
        } else {
            result = state.evaluate(cmd, access, scope);
        }
    } else if (std::string_view(cmd_valid.error()) == "STALE_BASE") {
        if (cmd.approval_ref.has_value() && !cmd_approved()) {
            return v37::Result<v37::Reply>::err("DENIED");
        }
        if ((cmd.action == v37::Action::Commit || cmd.action == v37::Action::RequestExport) &&
            !cmd.approval_ref.has_value()) {
            return v37::Result<v37::Reply>::err("NEED_EVIDENCE");
        }
        result = EvalResult::err("STALE_BASE");
    } else {
        return v37::Result<v37::Reply>::err(cmd_valid.error());
    }

    v37::Status status = v37::Status::Rejected;
    std::string code;
    std::vector<v37::Id> refs;
    if (result.is_ok()) {
        auto& [draft_or_task, next_opt] = result.value();
        if (is_job) {
            status = v37::Status::Pending;
            code = "LOCAL_ONLY";
            refs.push_back(std::move(draft_or_task));
        } else {
            if (cmd.action == v37::Action::LogIncident) {
                if (auto c = state.incidents.commit(cmd); !c.is_ok()) {
                    return v37::Result<v37::Reply>::err(c.error());
                }
            } else if (state.graphic.has_value()) {
                if (auto a = state.graphic->accept(cmd); !a.is_ok()) {
                    return v37::Result<v37::Reply>::err(a.error());
                }
                if (next_opt.has_value()) state.project = std::move(*next_opt);
            } else if (next_opt.has_value()) {
                state.project = std::move(*next_opt);
            } else {
                auto it = state.staged.find(cmd.payload_ref.value);
                if (it == state.staged.end()) {
                    return v37::Result<v37::Reply>::err("CORRUPT_INDEX");
                }
                it->second.proposed = true;
            }
            state.outbox.push_back(cmd.request_id);
            status = v37::Status::Ok;
            code = "OK";
            refs.push_back(std::move(draft_or_task));
        }
    } else {
        if (std::string_view(result.error()) == "DENIED") {
            return v37::Result<v37::Reply>::err("DENIED");
        }
        status = v37::Status::Rejected;
        code = result.error();
    }

    v37::Reply reply{
        cmd.request_id,
        state.project.identity.revision,
        status,
        std::move(code),
        std::move(refs),
    };
    return state.publish_reply(*tx, actor, std::move(cmd), std::move(reply));
}

} // namespace kaiwu::project
