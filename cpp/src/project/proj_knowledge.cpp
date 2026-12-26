#include "project/project_internal.hpp"

#include <algorithm>
#include <map>

namespace kaiwu::project {

v37::Result<kaiwu::base::Json> Service::query_knowledge(
    Actor actor,
    std::string_view id,
    const kaiwu::base::Json& body) const {
    using kaiwu::base::Json;
    if (!body.is_object() || body.as_object().size() != 3) {
        return v37::Result<Json>::err("INVALID_WIRE");
    }
    const auto& obj = body.as_object();
    const Json* jpid = obj.get("projectId");
    const Json* jbr = obj.get("baseRev");
    const Json* jqk = obj.get("queryKnowledge");
    if (!jpid || !jbr || !jqk) return v37::Result<Json>::err("INVALID_WIRE");

    auto project_id_r = v37::from_wire_json<v37::Id>(*jpid);
    auto base_rev_r = v37::from_wire_json<v37::Rev>(*jbr);
    auto q_r = kb::query::request_from_json(*jqk);
    if (!project_id_r.is_ok() || !base_rev_r.is_ok() || !q_r.is_ok()) {
        return v37::Result<Json>::err("INVALID_WIRE");
    }
    const auto& project_id = project_id_r.value();
    const auto base_rev = base_rev_r.value();
    const auto& q = q_r.value();

    if (project_id.value != id) return v37::Result<Json>::err("DENIED");

    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<Json>::err(opened.error());
    const auto& state = opened.value().second;
    auto acc_r = state.policy.access_for(actor);
    if (!acc_r.is_ok()) return v37::Result<Json>::err(acc_r.error());
    const Access& access = *acc_r.value();

    bool has_query = std::find(access.actions.begin(), access.actions.end(), v37::Action::QueryKnowledge) !=
                     access.actions.end();
    bool has_target = std::find(access.targets.begin(), access.targets.end(), q.object_id) !=
                      access.targets.end();
    if (!has_query || !has_target) return v37::Result<Json>::err("DENIED");

    if (!state.graphic.has_value()) return v37::Result<Json>::err("NEED_EVIDENCE");
    const auto& h = *state.graphic;
    auto hr = h.head(state);
    if (!hr.is_ok()) return v37::Result<Json>::err(hr.error());
    const auto& head = *hr.value();
    auto now_r = now();
    if (!now_r.is_ok()) return v37::Result<Json>::err(now_r.error());
    const auto& now_t = now_r.value();
    if (auto v = h.verify(state, access, head, now_t); !v.is_ok()) {
        return v37::Result<Json>::err(v.error());
    }
    if (head.document.project.identity.revision != base_rev) {
        return v37::Result<Json>::err("STALE_BASE");
    }

    const GraphicGrant* grant = nullptr;
    for (const auto& g : h.grants) {
        if (g.actor == actor && g.project_id == project_id && g.revision == base_rev) {
            grant = &g;
            break;
        }
    }
    if (!grant) return v37::Result<Json>::err("DENIED");

    v37::Scope scope{
        std::string(id),
        base_rev.value,
        [&](v37::Purpose purpose, std::string_view key) -> bool {
            switch (purpose) {
                case v37::Purpose::KnowledgeClaim:
                    return std::find(grant->claims.begin(), grant->claims.end(), key) != grant->claims.end();
                case v37::Purpose::KnowledgeUse:
                    return std::find(grant->uses.begin(), grant->uses.end(), key) != grant->uses.end();
                case v37::Purpose::KnowledgePin:
                    return grant->pin == key;
                case v37::Purpose::Review:
                    return std::any_of(grant->reviews.begin(), grant->reviews.end(),
                        [&](const v37::Id& r) { return r.value == key; });
                default:
                    return access.allows(purpose, key);
            }
        },
        &state.eu,
    };

    kb::query::Snapshot snap{
        &head.document.project,
        &head.catalog.pin,
        &head.claims,
    };
    v37::Id purpose{"design"};

    std::vector<kb::query::Entry> entries;
    for (const auto& claim : head.claims) {
        bool used = std::any_of(snap.pin->uses.begin(), snap.pin->uses.end(), [&](const auto& u) {
            return u.object_id == q.object_id && u.claim_id == claim.id && u.version == claim.version;
        });
        if (used) {
            entries.push_back(kb::query::Entry::from_claim(
                id,
                q.object_id.value,
                purpose.value,
                &claim,
                kb::query::Facts{},
                claim.domain.value,
                {}));
        }
    }

    std::map<uint64_t, std::optional<std::string>> verified;
    auto vis_r = state.incidents.visible(access, q.object_id, [&](const kb::ledger::Record& row) {
        const auto& e = row.incident;
        if (e.scope != id || e.project_rev > base_rev.value) return false;
        auto it = verified.find(e.project_rev);
        if (it == verified.end()) {
            std::optional<std::string> pin_opt;
            for (const auto& s : h.revisions) {
                if (s.document.project.identity.revision.value == e.project_rev) {
                    if (h.verify(state, access, s, now_t).is_ok()) {
                        pin_opt = s.document.project.pin_hash.value;
                    }
                    break;
                }
            }
            it = verified.emplace(e.project_rev, std::move(pin_opt)).first;
        }
        return it->second.has_value() && *it->second == e.pin_hash;
    });
    if (!vis_r.is_ok()) return v37::Result<Json>::err(vis_r.error());
    for (const auto* row : vis_r.value()) {
        entries.push_back(kb::query::Entry::from_incident(
            id,
            q.object_id.value,
            purpose.value,
            row,
            kb::query::Facts{},
            row->pattern.code,
            {}));
    }

    kb::query::Access allowed;
    allowed.scope = &scope;
    allowed.now = &now_t;
    allowed.epoch = state.policy.epoch;
    allowed.object = &q.object_id;
    allowed.purpose = &purpose;
    allowed.family = "3.7";
    allowed.permits = [&](const kb::query::Entry& e) {
        return e.project == id && e.target == q.object_id.value && e.purpose == purpose.value;
    };
    allowed.condition = [](const v37::Hash&) -> std::optional<bool> { return std::nullopt; };

    auto res = kb::query::search(snap, allowed, entries, q);
    if (!res.is_ok()) return v37::Result<Json>::err(res.error());
    Json::Array hits_j;
    for (const auto& hit : res.value().display(false)) {
        hits_j.push_back(kb::query::to_json(hit));
    }
    return v37::Result<Json>::ok(Json::object({
        {"projectId", Json(id)},
        {"revision", v37::to_json(base_rev)},
        {"hits", Json(std::move(hits_j))},
    }));
}

} // namespace kaiwu::project
