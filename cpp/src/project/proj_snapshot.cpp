#include "project/project_internal.hpp"

#include "contracts/hash.hpp"
#include "knowledge/time_util.hpp"

#include <algorithm>
#include <set>

namespace kaiwu::project {

namespace {

using kaiwu::base::Json;
using kaiwu::knowledge::detail::normalize_utc_instant;

v37::Result<v37::Hash> brand_record_key(
    const brand::BrandRecord& record,
    const GraphicSnapshot& next,
    const kaiwu::contracts::EUContractGraph& eu) {
    auto d = next.digests(eu);
    if (!d.is_ok()) return v37::Result<v37::Hash>::err(d.error());
    return digest_json(Json::array({
        Json("kaiwu.brand.v1"),
        brand::to_json(record),
        to_json(d.value()),
    }));
}

} // namespace

Json to_json(const SnapshotDigests& d) {
    return Json::object({
        {"document", v37::to_json(d.document)},
        {"eu", v37::to_json(d.eu)},
        {"original", v37::to_json(d.original)},
        {"catalog", v37::to_json(d.catalog)},
        {"bindings", v37::to_json(d.bindings)},
    });
}

Json to_json(const GraphicSnapshot& s) {
    return Json::object({
        {"document", v37::to_json(s.document)},
        {"bindings", detail::v37_json_array(s.bindings)},
        {"original", Json(s.original)},
        {"catalog", v37::media_brief::to_json(s.catalog)},
        {"claims", detail::v37_json_array(s.claims)},
        {"payloads", detail::json_object_of(s.payloads, [](const auto& bytes) {
            return detail::json_array_of(bytes, [](uint8_t b) { return Json(static_cast<uint64_t>(b)); });
        })},
    });
}

Json to_json(const GraphicGrant& g) {
    auto str_arr = [](const std::vector<std::string>& v) {
        return detail::json_array_of(v, [](const std::string& s) { return Json(s); });
    };
    return Json::object({
        {"actor", to_json(g.actor)},
        {"projectId", v37::to_json(g.project_id)},
        {"revision", v37::to_json(g.revision)},
        {"epoch", v37::to_json(g.epoch)},
        {"expires", v37::to_json(g.expires)},
        {"expected", to_json(g.expected)},
        {"pin", Json(g.pin)},
        {"uses", str_arr(g.uses)},
        {"claims", str_arr(g.claims)},
        {"reviews", detail::v37_json_array(g.reviews)},
    });
}

Json to_json(const GraphicView& v) {
    return Json::object({
        {"snapshot", to_json(v.snapshot)},
        {"eu", kaiwu::contracts::to_json(v.eu)},
        {"digests", to_json(v.digests)},
    });
}

v37::Result<SnapshotDigests> snapshot_digests_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::exact(j, 5);
    SnapshotDigests out;
    r.wire("document", out.document);
    r.wire("eu", out.eu);
    r.wire("original", out.original);
    r.wire("catalog", out.catalog);
    r.wire("bindings", out.bindings);
    return r.finish(std::move(out));
}

v37::Result<GraphicSnapshot> graphic_snapshot_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::exact(j, 6);
    GraphicSnapshot out;
    r.wire("document", out.document);
    r.wire_vec("bindings", out.bindings);
    r.str("original", out.original);
    r.wire("catalog", out.catalog);
    r.wire_vec("claims", out.claims);
    r.map("payloads", out.payloads, [](const Json& v) -> v37::Result<std::vector<uint8_t>> {
        if (!v.is_array()) return v37::Result<std::vector<uint8_t>>::err("INVALID_WIRE");
        std::vector<uint8_t> bytes;
        bytes.reserve(v.size());
        for (const auto& b : v.as_array()) {
            auto n = b.try_uint64();
            if (!n || *n > 255) return v37::Result<std::vector<uint8_t>>::err("INVALID_WIRE");
            bytes.push_back(static_cast<uint8_t>(*n));
        }
        return v37::Result<std::vector<uint8_t>>::ok(std::move(bytes));
    });
    return r.finish(std::move(out));
}

v37::Result<GraphicGrant> graphic_grant_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::exact(j, 10);
    GraphicGrant out;
    r.custom("actor", out.actor, actor_from_json);
    r.wire("projectId", out.project_id);
    r.wire("revision", out.revision);
    r.wire("epoch", out.epoch);
    r.wire("expires", out.expires);
    r.custom("expected", out.expected, snapshot_digests_from_json);
    r.str("pin", out.pin);
    r.str_vec("uses", out.uses);
    r.str_vec("claims", out.claims);
    r.wire_vec("reviews", out.reviews);
    return r.finish(std::move(out));
}

v37::Result<SnapshotDigests> GraphicSnapshot::digests(
    const kaiwu::contracts::EUContractGraph& eu) const {
    auto d_doc = digest_json(v37::to_json(document));
    auto d_eu = digest_json(kaiwu::contracts::to_json(eu));
    auto d_cat = digest_json(v37::media_brief::to_json(catalog));
    auto d_bin = digest_json(detail::v37_json_array(bindings));
    if (!d_doc.is_ok() || !d_eu.is_ok() || !d_cat.is_ok() || !d_bin.is_ok()) {
        return v37::Result<SnapshotDigests>::err("INVALID_WIRE");
    }
    return v37::Result<SnapshotDigests>::ok(SnapshotDigests{
        std::move(d_doc.value()),
        std::move(d_eu.value()),
        v37::Hash{kaiwu::contracts::sha256_hex(original)},
        std::move(d_cat.value()),
        std::move(d_bin.value()),
    });
}

v37::Result<GraphicSnapshot> GraphicSnapshot::upgraded(
    v37::KnowledgePin pin,
    std::vector<v37::KnowledgeClaim> new_claims) const {
    GraphicSnapshot next = *this;
    auto& p = next.document.project;
    p.identity.revision = pin.project_rev;
    if (auto s = v37::successor(document.project.identity, p.identity); !s.is_ok()) {
        return v37::Result<GraphicSnapshot>::err(s.error());
    }
    if (!pin.parent_pin.has_value() || *pin.parent_pin != p.pin_hash ||
        pin.input_root != p.identity.input_root) {
        return v37::Result<GraphicSnapshot>::err("RECHECK_REQUIRED");
    }
    auto ph = digest_json(v37::to_json(pin));
    if (!ph.is_ok()) return v37::Result<GraphicSnapshot>::err(ph.error());
    p.pin_hash = std::move(ph.value());
    next.catalog.identity = p.identity;
    next.catalog.pin = std::move(pin);
    next.claims = std::move(new_claims);
    return v37::Result<GraphicSnapshot>::ok(std::move(next));
}

namespace detail {

v37::Result<void> verify_graphic_snapshot(
    const GraphicSnapshot& snap,
    const State& state,
    const Access& access,
    const GraphicGrant& grant,
    const v37::Time& now,
    v37::Rev first) {
    const auto& pin = snap.catalog.pin;
    v37::Scope scope = make_scope(
        state.policy.project_id.value,
        grant.revision.value,
        state.eu,
        [&](v37::Purpose purpose, std::string_view key) -> bool {
            switch (purpose) {
                case v37::Purpose::KnowledgeClaim:
                    return std::find(grant.claims.begin(), grant.claims.end(), key) != grant.claims.end();
                case v37::Purpose::KnowledgeUse:
                    return std::find(grant.uses.begin(), grant.uses.end(), key) != grant.uses.end();
                case v37::Purpose::KnowledgePin:
                    return grant.pin == key;
                case v37::Purpose::Review:
                    return contains_id(grant.reviews, key);
                default:
                    return access.allows(purpose, key);
            }
        });
    if (auto r = validate_many(scope, now, grant.expires); !r.is_ok()) return r;
    std::string now_s = normalize_utc_instant(now.value);
    if (now_s >= normalize_utc_instant(grant.expires.value) ||
        grant.epoch != state.policy.epoch ||
        pin.epoch != grant.epoch) {
        return v37::Result<void>::err("RECHECK_REQUIRED");
    }
    if (auto r = v37::validate(pin, scope); !r.is_ok()) return r;

    std::set<v37::Id> claim_keys;
    for (const auto& c : snap.claims) {
        if (auto r = v37::validate(c, scope); !r.is_ok()) return r;
        if (!claim_keys.insert(c.id).second) return v37::Result<void>::err("DUPLICATE_ID");
    }

    auto dig = snap.digests(state.eu);
    auto mdig = manifest_digest(pin);
    auto kbdig = digest_json(v37_json_array(snap.claims));
    auto adig = digest_json(v37_json_array(snap.catalog.assets));
    if (!dig.is_ok() || !mdig.is_ok() || !kbdig.is_ok() || !adig.is_ok()) {
        return v37::Result<void>::err("INVALID_WIRE");
    }
    if (dig.value() != grant.expected ||
        pin.manifest_hash != mdig.value() ||
        pin.kb_root != kbdig.value() ||
        pin.asset_root != adig.value()) {
        return v37::Result<void>::err("RECHECK_REQUIRED");
    }

    const auto& p = snap.document.project;
    for (const auto& a : p.assets) {
        if (a.retention_until.has_value() &&
            now_s >= normalize_utc_instant(a.retention_until->value)) {
            return v37::Result<void>::err("RECHECK_REQUIRED");
        }
    }
    for (const auto& c : snap.claims) {
        if (c.status != v37::ClaimStatus::Published ||
            now_s < normalize_utc_instant(c.valid_from.value) ||
            (c.valid_to.has_value() && now_s >= normalize_utc_instant(c.valid_to->value))) {
            return v37::Result<void>::err("RECHECK_REQUIRED");
        }
    }
    for (const auto& item : pin.uses) {
        const v37::KnowledgeClaim* claim = nullptr;
        for (const auto& c : snap.claims) {
            if (c.id == item.claim_id && c.version == item.version) {
                claim = &c;
                break;
            }
        }
        if (!claim) return v37::Result<void>::err("NEED_EVIDENCE");
        if (claim->kind == v37::ClaimKind::Hint && item.mode == v37::UseMode::Premise) {
            return v37::Result<void>::err("DENIED");
        }
        bool found_obj =
            std::any_of(p.layers.begin(), p.layers.end(), [&](const auto& l) { return l.id == item.object_id; }) ||
            std::any_of(p.boards.begin(), p.boards.end(), [&](const auto& b) { return b.id == item.object_id; }) ||
            std::any_of(snap.bindings.begin(), snap.bindings.end(), [&](const auto& b) { return b.object_id == item.object_id; }) ||
            std::any_of(state.eu.nodes.begin(), state.eu.nodes.end(), [&](const auto& n) { return n.id == item.object_id.value; });
        if (!found_obj) return v37::Result<void>::err("DANGLING_REF");
    }

    if (standard_matches(snap)) {
        if (auto r = standard_verify(snap, scope); !r.is_ok()) return r;
    } else if (authoring_manual(snap)) {
        if (auto r = authoring_verify(snap, scope); !r.is_ok()) return r;
    } else {
        v37::Scope first_scope = scope;
        first_scope.revision = first.value;
        auto req_r = v37::decode<v37::media_brief::BriefRequest>(snap.original, first_scope);
        if (!req_r.is_ok()) return v37::Result<void>::err(req_r.error());
        auto request = std::move(req_r.value());
        if (request.identity.input_root != pin.input_root) {
            return v37::Result<void>::err("RECHECK_REQUIRED");
        }
        request.identity.revision = grant.revision;
        std::string raw = kaiwu::base::dump_json(v37::to_json(snap.document));
        std::string rebased = kaiwu::base::dump_json(v37::media_brief::to_json(request));
        auto reopened = v37::GraphicProject::reopen_brief(
            raw, rebased, snap.catalog, snap.bindings, scope);
        if (!reopened.is_ok()) return v37::Result<void>::err(reopened.error());
    }

    std::set<std::string> refs;
    for (const auto& l : p.layers) refs.insert(l.payload_ref.value);
    for (const auto& key : refs) {
        auto it = snap.payloads.find(key);
        if (it == snap.payloads.end()) return v37::Result<void>::err("NEED_EVIDENCE");
        if (kaiwu::contracts::sha256_hex(it->second) != key) {
            return v37::Result<void>::err("RECHECK_REQUIRED");
        }
    }
    if (refs.size() != snap.payloads.size()) {
        return v37::Result<void>::err("DENIED");
    }
    return v37::Result<void>::ok();
}

v37::Result<v37::Hash> History::anchor(const State& state) const {
    if (revisions.empty()) return v37::Result<v37::Hash>::err("CORRUPT_INDEX");
    const auto& first_snap = revisions.front();

    std::vector<const Event*> commits;
    for (const auto& e : state.events) {
        if (e.command.action == v37::Action::Commit && e.reply.status == v37::Status::Ok) {
            commits.push_back(&e);
        }
    }
    if (commits.size() + 1 != revisions.size()) {
        return v37::Result<v37::Hash>::err("CORRUPT_INDEX");
    }
    const v37::Identity* previous = &first_snap.document.project.identity;
    for (size_t i = 1; i < revisions.size(); ++i) {
        const auto& next = revisions[i];
        const Event* event = commits[i - 1];
        const auto& identity = next.document.project.identity;
        const SceneRecord* record = nullptr;
        if (auto pit = pending.find(event->command.payload_ref.value);
            pit != pending.end() && pit->second.scene.has_value()) {
            record = &(*pit->second.scene);
        }
        auto bit = brands.find(event->command.payload_ref.value);
        auto key_r = (bit != brands.end())
            ? brand_record_key(bit->second, next, state.eu)
            : scene_key(next, state.eu, record);
        auto doc_dig = digest_json(v37::to_json(next.document));
        if (!key_r.is_ok() || !doc_dig.is_ok() ||
            !v37::successor(*previous, identity).is_ok() ||
            event->command.base_rev != previous->revision ||
            event->reply.revision != identity.revision ||
            event->snapshot != doc_dig.value() ||
            event->command.payload_ref != key_r.value()) {
            return v37::Result<v37::Hash>::err("CORRUPT_INDEX");
        }
        previous = &identity;
    }
    auto first_dig = first_snap.digests(state.eu);
    if (!first_dig.is_ok()) return v37::Result<v37::Hash>::err(first_dig.error());
    return digest_json(project::to_json(first_dig.value()));
}

v37::Result<v37::Rev> History::first() const {
    if (revisions.empty()) return v37::Result<v37::Rev>::err("CORRUPT_INDEX");
    return v37::Result<v37::Rev>::ok(revisions.front().document.project.identity.revision);
}

v37::Result<void> History::verify(
    const State& state,
    const Access& access,
    const GraphicSnapshot& snap,
    const v37::Time& now) const {
    v37::Rev rev = snap.document.project.identity.revision;
    const GraphicGrant* found = nullptr;
    for (const auto& g : grants) {
        if (g.actor == access.actor && g.project_id == state.policy.project_id && g.revision == rev) {
            if (found != nullptr) return v37::Result<void>::err("DENIED");
            found = &g;
        }
    }
    if (!found) return v37::Result<void>::err("DENIED");
    auto first_r = first();
    if (!first_r.is_ok()) return v37::Result<void>::err(first_r.error());
    return verify_graphic_snapshot(snap, state, access, *found, now, first_r.value());
}

v37::Result<const GraphicSnapshot*> History::verified_at(
    const State& state,
    const Access& access,
    uint64_t rev,
    const v37::Time& now) const {
    for (const auto& snap : revisions) {
        if (snap.document.project.identity.revision.value == rev) {
            if (auto v = verify(state, access, snap, now); !v.is_ok()) {
                return v37::Result<const GraphicSnapshot*>::err(v.error());
            }
            return v37::Result<const GraphicSnapshot*>::ok(&snap);
        }
    }
    return v37::Result<const GraphicSnapshot*>::err("STALE_BASE");
}

v37::Result<const GraphicSnapshot*> History::head(const State& state) const {
    if (revisions.empty()) return v37::Result<const GraphicSnapshot*>::err("CORRUPT_INDEX");
    const auto& current = revisions.back();
    if (current.document.project != state.project) {
        return v37::Result<const GraphicSnapshot*>::err("CORRUPT_INDEX");
    }
    const v37::Hash* parent = nullptr;
    for (const auto& snap : revisions) {
        bool parent_match = (parent == nullptr)
            ? !snap.catalog.pin.parent_pin.has_value()
            : (snap.catalog.pin.parent_pin.has_value() && *snap.catalog.pin.parent_pin == *parent);
        auto ph = digest_json(v37::to_json(snap.catalog.pin));
        if (!parent_match || !ph.is_ok() || ph.value() != snap.document.project.pin_hash) {
            return v37::Result<const GraphicSnapshot*>::err("CORRUPT_INDEX");
        }
        parent = &snap.document.project.pin_hash;
    }
    return v37::Result<const GraphicSnapshot*>::ok(&current);
}

v37::Result<std::pair<v37::Id, std::optional<v37::Project>>> Upgrade::result(
    const v37::Command& cmd) const {
    if (cmd.action == v37::Action::Commit) {
        if (!proposed) {
            return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::err("NEED_EVIDENCE");
        }
        return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::ok(
            {v37::Id{cmd.payload_ref.value}, snapshot.document.project});
    }
    return v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>::ok(
        {v37::Id{cmd.payload_ref.value}, std::nullopt});
}

v37::Result<std::pair<v37::Id, std::optional<v37::Project>>> History::evaluate(
    const State& state,
    const Access& access,
    const v37::Command& cmd,
    const v37::Time& now) const {
    using Ret = v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>;
    if (cmd.action != v37::Action::Propose && cmd.action != v37::Action::Commit) {
        return Ret::err("CAPABILITY_GAP");
    }
    auto it = pending.find(cmd.payload_ref.value);
    if (it == pending.end()) return Ret::err("NEED_EVIDENCE");
    const auto& upgrade = it->second;
    const auto& snap = upgrade.snapshot;

    if (upgrade.scene.has_value()) {
        const auto& record = *upgrade.scene;
        if (upgrade.controlled) {
            if (auto c = check_fields(state, access.actor, cmd.payload_ref, record); !c.is_ok()) {
                return Ret::err(c.error());
            }
        }
        auto h_r = head(state);
        if (!h_r.is_ok()) return Ret::err(h_r.error());
        auto hd = digest_json(v37::to_json(h_r.value()->document));
        if (!hd.is_ok() || record.base != hd.value()) return Ret::err("STALE_BASE");
        if (cmd.action == v37::Action::Commit) {
            bool has_propose = std::any_of(state.events.begin(), state.events.end(), [&](const Event& ev) {
                return ev.command.action == v37::Action::Propose &&
                       ev.command.payload_ref == cmd.payload_ref &&
                       ev.command.base_rev == cmd.base_rev &&
                       ev.reply.status == v37::Status::Ok &&
                       ev.epoch == state.policy.epoch;
            });
            if (!has_propose) return Ret::err("NEED_EVIDENCE");
        }
        auto p_r = plan(state, access, record.board_id, record.operation, now);
        if (!p_r.is_ok()) return Ret::err(p_r.error());
        auto d1 = snap.digests(state.eu);
        auto d2 = p_r.value().snapshot.digests(state.eu);
        if (!d1.is_ok() || !d2.is_ok() ||
            p_r.value().payload_ref != cmd.payload_ref ||
            !p_r.value().record || *p_r.value().record != record ||
            d1.value() != d2.value()) {
            return Ret::err("CORRUPT_INDEX");
        }
        if (auto v = verify(state, access, snap, now); !v.is_ok()) return Ret::err(v.error());
        return upgrade.result(cmd);
    }

    if (upgrade.controlled) {
        return standard_matches(snap)
            ? standard_evaluate(*this, state, access, cmd, now)
            : authoring_evaluate(*this, state, access, cmd, now);
    }

    auto h_r = head(state);
    if (!h_r.is_ok()) return Ret::err(h_r.error());
    auto exp_r = h_r.value()->upgraded(snap.catalog.pin, snap.claims);
    if (!exp_r.is_ok()) return Ret::err(exp_r.error());
    auto exp_keys = exp_r.value().digests(state.eu);
    auto snap_keys = snap.digests(state.eu);
    if (!exp_keys.is_ok() || !snap_keys.is_ok()) return Ret::err("INVALID_WIRE");
    auto exp_dig = digest_json(project::to_json(exp_keys.value()));
    if (!exp_dig.is_ok() || exp_dig.value() != cmd.payload_ref || snap_keys.value() != exp_keys.value()) {
        return Ret::err("CORRUPT_INDEX");
    }
    if (auto v = verify(state, access, snap, now); !v.is_ok()) return Ret::err(v.error());
    return upgrade.result(cmd);
}

v37::Result<void> History::accept(const v37::Command& cmd) {
    auto it = pending.find(cmd.payload_ref.value);
    if (it == pending.end()) return v37::Result<void>::err("CORRUPT_INDEX");
    if (cmd.action == v37::Action::Commit) {
        revisions.push_back(it->second.snapshot);
    } else {
        it->second.proposed = true;
    }
    return v37::Result<void>::ok();
}

v37::Result<void> History::retry(
    const State& state,
    const Access& access,
    const v37::Command& cmd,
    const v37::Time& now) const {
    if (auto bit = brands.find(cmd.payload_ref.value); bit != brands.end()) {
        return brand_retry(state, access, cmd, now, bit->second);
    }
    auto it = pending.find(cmd.payload_ref.value);
    if (it == pending.end()) return v37::Result<void>::err("DENIED");
    const auto& staged = it->second;
    if (staged.scene.has_value()) {
        if (auto a = staged.scene->authorize(access); !a.is_ok()) return a;
        if (staged.controlled) {
            if (auto c = check_fields(state, access.actor, cmd.payload_ref, *staged.scene); !c.is_ok()) {
                return c;
            }
        }
    }
    const SceneRecord* rec = staged.scene.has_value() ? &(*staged.scene) : nullptr;
    auto k = scene_key(staged.snapshot, state.eu, rec);
    if (!k.is_ok() || k.value() != cmd.payload_ref) {
        return v37::Result<void>::err("CORRUPT_INDEX");
    }
    return verify(state, access, staged.snapshot, now);
}

} // namespace detail

v37::Result<void> Service::provision_graphic(
    GraphicSnapshot snapshot,
    kaiwu::contracts::EUContractGraph eu,
    Policy policy,
    std::vector<GraphicGrant> grants) const {
    auto state = detail::State::initial(snapshot.document.project, std::move(eu), std::move(policy));
    detail::History h;
    h.grants = std::move(grants);
    h.revisions.push_back(std::move(snapshot));
    state.graphic = std::move(h);
    auto acc_r = state.policy.access_for(Actor::Workbench);
    if (!acc_r.is_ok()) return v37::Result<void>::err(acc_r.error());
    if (auto v = validate_head(state, *acc_r.value()); !v.is_ok()) return v;
    return detail::Transaction::create(root_, state);
}

v37::Result<void> Service::set_graphic_grants(
    std::string_view id,
    std::vector<GraphicGrant> grants) const {
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<void>::err(opened.error());
    auto& [tx, state] = opened.value();
    for (const auto& g : grants) {
        if (g.project_id.value != id || g.epoch != state.policy.epoch) {
            return v37::Result<void>::err("DENIED");
        }
    }
    if (!state.graphic.has_value()) return v37::Result<void>::err("NEED_EVIDENCE");
    state.graphic->grants = std::move(grants);
    return tx->publish(state);
}

v37::Result<GraphicView> Service::graphic_snapshot(
    Actor actor,
    std::string_view id,
    uint64_t revision) const {
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<GraphicView>::err(opened.error());
    auto& [_tx, state] = opened.value();
    auto acc_r = state.policy.access_for(actor);
    if (!acc_r.is_ok()) return v37::Result<GraphicView>::err(acc_r.error());
    if (!state.graphic.has_value()) return v37::Result<GraphicView>::err("NEED_EVIDENCE");
    const auto& h = *state.graphic;
    if (auto hr = h.head(state); !hr.is_ok()) return v37::Result<GraphicView>::err(hr.error());
    auto t = now();
    if (!t.is_ok()) return v37::Result<GraphicView>::err(t.error());
    auto snap = h.verified_at(state, *acc_r.value(), revision, t.value());
    if (!snap.is_ok()) return v37::Result<GraphicView>::err(snap.error());
    auto digs = snap.value()->digests(state.eu);
    if (!digs.is_ok()) return v37::Result<GraphicView>::err(digs.error());
    return v37::Result<GraphicView>::ok(GraphicView{*snap.value(), std::move(state.eu), std::move(digs.value())});
}

v37::Result<Json> Service::snapshot_value(Actor actor, std::string_view id) const {
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<Json>::err(opened.error());
    auto& [_tx, state] = opened.value();
    auto acc_r = state.policy.access_for(actor);
    if (!acc_r.is_ok()) return v37::Result<Json>::err(acc_r.error());
    if (auto v = validate_head(state, *acc_r.value()); !v.is_ok()) {
        return v37::Result<Json>::err(v.error());
    }
    if (state.graphic.has_value()) {
        auto h = state.graphic->head(state);
        if (!h.is_ok()) return v37::Result<Json>::err(h.error());
        return v37::Result<Json>::ok(v37::to_json(h.value()->document));
    }
    return v37::Result<Json>::ok(v37::to_json(state.project));
}

v37::Result<v37::Hash> Service::stage_upgrade(
    std::string_view id,
    v37::KnowledgePin pin,
    std::vector<v37::KnowledgeClaim> claims) const {
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<v37::Hash>::err(opened.error());
    auto& [tx, state] = opened.value();
    auto acc_r = state.policy.access_for(Actor::Workbench);
    if (!acc_r.is_ok()) return v37::Result<v37::Hash>::err(acc_r.error());
    const Access& access = *acc_r.value();
    if (auto v = validate_head(state, access); !v.is_ok()) {
        return v37::Result<v37::Hash>::err(v.error());
    }
    if (!state.graphic.has_value()) return v37::Result<v37::Hash>::err("NEED_EVIDENCE");
    const auto& h = *state.graphic;
    auto hr = h.head(state);
    if (!hr.is_ok()) return v37::Result<v37::Hash>::err(hr.error());
    auto next_r = hr.value()->upgraded(std::move(pin), std::move(claims));
    if (!next_r.is_ok()) return v37::Result<v37::Hash>::err(next_r.error());
    auto t = now();
    if (!t.is_ok()) return v37::Result<v37::Hash>::err(t.error());
    if (auto v = h.verify(state, access, next_r.value(), t.value()); !v.is_ok()) {
        return v37::Result<v37::Hash>::err(v.error());
    }
    auto digs = next_r.value().digests(state.eu);
    if (!digs.is_ok()) return v37::Result<v37::Hash>::err(digs.error());
    auto key_r = digest_json(to_json(digs.value()));
    if (!key_r.is_ok()) return key_r;
    if (state.graphic->pending.find(key_r.value().value) == state.graphic->pending.end()) {
        state.graphic->pending.emplace(
            key_r.value().value,
            detail::Upgrade{std::move(next_r.value()), false, std::nullopt, false});
    }
    if (auto pub = tx->publish(state); !pub.is_ok()) {
        return v37::Result<v37::Hash>::err(pub.error());
    }
    return key_r;
}

} // namespace kaiwu::project
