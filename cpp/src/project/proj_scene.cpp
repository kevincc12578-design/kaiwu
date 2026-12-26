#include "project/project_internal.hpp"

#include "contracts/hash.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <map>
#include <set>

namespace kaiwu::project {

namespace {

using kaiwu::base::Json;

constexpr std::array<std::pair<SceneField, std::string_view>, 6> kSceneFieldTable{{
    {SceneField::Matrix, "matrix"},
    {SceneField::ParentId, "parentId"},
    {SceneField::Order, "order"},
    {SceneField::Locked, "locked"},
    {SceneField::LayerIds, "layerIds"},
    {SceneField::Group, "group"},
}};

bool json_eq_canonical(const Json& a, const Json& b) {
    return kaiwu::contracts::canonical_json(a) == kaiwu::contracts::canonical_json(b);
}

} // namespace

std::string_view to_string(SceneField f) {
    for (const auto& [val, name] : kSceneFieldTable) {
        if (val == f) return name;
    }
    return "matrix";
}

Json to_json(SceneField f) { return Json(to_string(f)); }

Json to_json(const SceneWrite& w) {
    return Json::object({{"target", v37::to_json(w.target)}, {"field", to_json(w.field)}});
}

v37::Result<SceneField> scene_field_from_json(const Json& j) {
    if (!j.is_string()) return v37::Result<SceneField>::err("INVALID_WIRE");
    for (const auto& [val, name] : kSceneFieldTable) {
        if (j.as_string() == name) return v37::Result<SceneField>::ok(val);
    }
    return v37::Result<SceneField>::err("INVALID_WIRE");
}

v37::Result<SceneWrite> scene_write_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::exact(j, 2);
    SceneWrite out;
    r.wire("target", out.target);
    r.custom("field", out.field, scene_field_from_json);
    return r.finish(std::move(out));
}

namespace detail {

Json to_json(const SceneEdit& e) {
    switch (e.type) {
        case SceneEdit::Type::Move:
            return Json::object({
                {"type", Json("move")},
                {"ids", v37_json_array(e.ids)},
                {"dx", Json(e.dx)},
                {"dy", Json(e.dy)},
            });
        case SceneEdit::Type::Group:
            return Json::object({
                {"type", Json("group")},
                {"ids", v37_json_array(e.ids)},
                {"id", v37::to_json(e.id)},
                {"payloadRef", v37::to_json(e.payload_ref)},
            });
        case SceneEdit::Type::Lock:
            return Json::object({{"type", Json("lock")}, {"id", v37::to_json(e.id)}});
        case SceneEdit::Type::Raise:
            return Json::object({{"type", Json("raise")}, {"id", v37::to_json(e.id)}});
        case SceneEdit::Type::Lower:
            return Json::object({{"type", Json("lower")}, {"id", v37::to_json(e.id)}});
        case SceneEdit::Type::Undo:
            return Json::object({{"type", Json("undo")}, {"revision", v37::to_json(e.revision)}});
    }
    return Json::null();
}

Json to_json(const SceneRecord& r) {
    Json::Object obj;
    obj.emplace("boardId", v37::to_json(r.board_id));
    obj.emplace("operation", to_json(r.operation));
    obj.emplace("base", v37::to_json(r.base));
    obj.emplace("writes", proj_json_array(r.writes));
    if (r.restored_from.has_value()) {
        obj.emplace("restoredFrom", v37::to_json(*r.restored_from));
    }
    return Json(std::move(obj));
}

Json to_json(const FieldGrant& g) {
    return Json::object({
        {"actor", project::to_json(g.actor)},
        {"epoch", v37::to_json(g.epoch)},
        {"payload", v37::to_json(g.payload)},
        {"allowed", proj_json_array(g.allowed)},
    });
}

v37::Result<SceneEdit> scene_edit_from_json(const Json& j) {
    auto r = ProjJsonReader::open(j);
    std::string t;
    r.str("type", t);
    if (!r.ok()) return v37::Result<SceneEdit>::err("INVALID_WIRE");

    SceneEdit out;
    const size_t sz = r.raw()->size();
    if (t == "move") {
        r.require(sz == 4);
        out.type = SceneEdit::Type::Move;
        r.wire_vec("ids", out.ids);
        r.f64("dx", out.dx);
        r.f64("dy", out.dy);
    } else if (t == "group") {
        r.require(sz == 4);
        out.type = SceneEdit::Type::Group;
        r.wire_vec("ids", out.ids);
        r.wire("id", out.id);
        r.wire("payloadRef", out.payload_ref);
    } else if (t == "lock" || t == "raise" || t == "lower") {
        r.require(sz == 2);
        out.type = (t == "lock") ? SceneEdit::Type::Lock
                 : (t == "raise" ? SceneEdit::Type::Raise : SceneEdit::Type::Lower);
        r.wire("id", out.id);
    } else if (t == "undo") {
        r.require(sz == 2);
        out.type = SceneEdit::Type::Undo;
        r.wire("revision", out.revision);
    } else {
        r.fail();
    }
    return r.finish(std::move(out));
}

v37::Result<SceneRecord> scene_record_from_json(const Json& j) {
    auto r = ProjJsonReader::open(j);
    if (!r.ok()) return v37::Result<SceneRecord>::err("INVALID_WIRE");
    bool has_rf = r.raw()->contains("restoredFrom");
    r.require(r.raw()->size() == (has_rf ? 5U : 4U));

    SceneRecord out;
    r.wire("boardId", out.board_id);
    r.custom("operation", out.operation, scene_edit_from_json);
    r.wire("base", out.base);
    r.vec("writes", out.writes, scene_write_from_json);
    if (has_rf) {
        r.opt_wire_strict_key("restoredFrom", out.restored_from);
    }
    return r.finish(std::move(out));
}

v37::Result<FieldGrant> field_grant_from_json(const Json& j) {
    auto r = ProjJsonReader::exact(j, 4, "CORRUPT_INDEX");
    FieldGrant out;
    r.custom("actor", out.actor, actor_from_json);
    r.wire("epoch", out.epoch);
    r.wire("payload", out.payload);
    r.vec("allowed", out.allowed, scene_write_from_json);
    return r.finish(std::move(out));
}

v37::Result<void> SceneRecord::authorize(const Access& access) const {
    for (const auto& w : writes) {
        if (std::find(access.targets.begin(), access.targets.end(), w.target) ==
            access.targets.end()) {
            return v37::Result<void>::err("DENIED");
        }
    }
    return v37::Result<void>::ok();
}

v37::Result<v37::Hash> scene_key(
    const GraphicSnapshot& snap,
    const kaiwu::contracts::EUContractGraph& eu,
    const SceneRecord* record) {
    auto keys = snap.digests(eu);
    if (!keys.is_ok()) return v37::Result<v37::Hash>::err(keys.error());
    if (record) {
        return digest_json(Json::array({
            Json("kaiwu.scene.v1"),
            to_json(*record),
            project::to_json(keys.value()),
        }));
    }
    return digest_json(project::to_json(keys.value()));
}

namespace {

struct BoardIndex {
    const std::vector<v37::Layer>* layers = nullptr;
    std::map<v37::Id, size_t> by_id;
    std::set<size_t> locked;
    std::set<size_t> protected_nodes;

    static v37::Result<BoardIndex> create(
        const v37::Project& p,
        const kaiwu::contracts::EUContractGraph& eu,
        const v37::Id& board) {
        bool has_board = std::any_of(p.boards.begin(), p.boards.end(),
            [&](const auto& b) { return b.id == board; });
        if (!has_board) return v37::Result<BoardIndex>::err("DANGLING_REF");

        BoardIndex idx;
        idx.layers = &p.layers;
        for (size_t i = 0; i < p.layers.size(); ++i) {
            if (p.layers[i].board_id == board) idx.by_id[p.layers[i].id] = i;
        }
        std::map<std::string_view, const kaiwu::contracts::EUContractNode*> nodes;
        for (const auto& n : eu.nodes) nodes[n.id] = &n;

        for (const auto& [_, i] : idx.by_id) {
            const auto& layer = p.layers[i];
            std::optional<std::string_view> cursor = layer.eu_id.value;
            while (cursor.has_value()) {
                auto nit = nodes.find(*cursor);
                if (nit == nodes.end()) return v37::Result<BoardIndex>::err("INVALID_EU");
                if (nit->second->mutable_policy == kaiwu::contracts::Mutability::Locked) {
                    idx.locked.insert(i);
                    break;
                }
                cursor = nit->second->parent_id.has_value()
                    ? std::optional<std::string_view>(*nit->second->parent_id)
                    : std::nullopt;
            }
            if (layer.locked || idx.locked.count(i) > 0) {
                for (auto parent = idx.parent(i); parent.has_value(); parent = idx.parent(*parent)) {
                    if (!idx.protected_nodes.insert(*parent).second) break;
                }
            }
        }
        return v37::Result<BoardIndex>::ok(std::move(idx));
    }

    std::optional<size_t> parent(size_t i) const {
        const auto& l = (*layers)[i];
        if (!l.parent_id.has_value()) return std::nullopt;
        auto it = by_id.find(*l.parent_id);
        return (it == by_id.end()) ? std::nullopt : std::optional<size_t>(it->second);
    }

    v37::Result<std::vector<size_t>> selection(const std::vector<v37::Id>& ids, bool toggle) const {
        std::set<v37::Id> selected(ids.begin(), ids.end());
        if (selected.size() != ids.size() || ids.empty()) {
            return v37::Result<std::vector<size_t>>::err("INVALID_WIRE");
        }
        std::vector<size_t> result;
        for (const auto& id : ids) {
            auto it = by_id.find(id);
            if (it == by_id.end()) return v37::Result<std::vector<size_t>>::err("DANGLING_REF");
            size_t i = it->second;
            for (std::optional<size_t> cursor = i; cursor.has_value(); cursor = parent(*cursor)) {
                size_t j = *cursor;
                const auto& l = (*layers)[j];
                if (locked.count(j) > 0 ||
                    (l.locked && !(toggle && j == i)) ||
                    (!toggle && (!l.visible || protected_nodes.count(i) > 0))) {
                    return v37::Result<std::vector<size_t>>::err("LOCKED_TARGET");
                }
                if (j != i && selected.count(l.id) > 0) {
                    return v37::Result<std::vector<size_t>>::err("INVALID_WIRE");
                }
            }
            result.push_back(i);
        }
        std::sort(result.begin(), result.end(), [&](size_t a, size_t b) {
            return (*layers)[a].order < (*layers)[b].order;
        });
        return v37::Result<std::vector<size_t>>::ok(std::move(result));
    }

    v37::Result<std::array<double, 6>> translate(size_t i, double dx, double dy) const {
        std::vector<size_t> path;
        for (auto cursor = parent(i); cursor.has_value(); cursor = parent(*cursor)) {
            path.push_back(*cursor);
        }
        std::array<double, 4> basis{1.0, 0.0, 0.0, 1.0};
        for (auto it = path.rbegin(); it != path.rend(); ++it) {
            auto [a, b, c, d] = basis;
            const auto& m = (*layers)[*it].matrix;
            basis = {a * m[0] + c * m[1], b * m[0] + d * m[1], a * m[2] + c * m[3], b * m[2] + d * m[3]};
        }
        auto [a, b, c, d] = basis;
        double det = a * d - b * c;
        auto m = (*layers)[i].matrix;
        m[4] += (d * dx - c * dy) / det;
        m[5] += (a * dy - b * dx) / det;
        bool all_fin = std::isfinite(det);
        for (double v : m) all_fin &= std::isfinite(v);
        if (!all_fin || m == (*layers)[i].matrix) {
            return v37::Result<std::array<double, 6>>::err("INVALID_TRANSFORM");
        }
        return v37::Result<std::array<double, 6>>::ok(m);
    }

    v37::Result<std::vector<SceneWrite>> apply(GraphicSnapshot& next, const SceneEdit& op) const {
        std::vector<v37::Id> ids;
        if (op.type == SceneEdit::Type::Move || op.type == SceneEdit::Type::Group) {
            ids = op.ids;
        } else if (op.type == SceneEdit::Type::Raise ||
                   op.type == SceneEdit::Type::Lower ||
                   op.type == SceneEdit::Type::Lock) {
            ids = {op.id};
        } else {
            return v37::Result<std::vector<SceneWrite>>::err("INVALID_WIRE");
        }
        auto items_r = selection(ids, op.type == SceneEdit::Type::Lock);
        if (!items_r.is_ok()) return v37::Result<std::vector<SceneWrite>>::err(items_r.error());
        const auto& items = items_r.value();
        size_t first = items[0];
        const auto& layer = (*layers)[first];
        auto& p = next.document.project;

        std::vector<SceneWrite> writes;
        auto add_write = [&](const v37::Id& id, SceneField f) {
            writes.push_back(SceneWrite{id, f});
        };

        if (op.type == SceneEdit::Type::Move) {
            for (size_t i : items) {
                auto mat = translate(i, op.dx, op.dy);
                if (!mat.is_ok()) return v37::Result<std::vector<SceneWrite>>::err(mat.error());
                p.layers[i].matrix = mat.value();
                add_write((*layers)[i].id, SceneField::Matrix);
            }
        } else if (op.type == SceneEdit::Type::Lock) {
            p.layers[first].locked = !layer.locked;
            add_write(op.id, SceneField::Locked);
        } else {
            std::vector<size_t> siblings;
            for (const auto& [_, j] : by_id) {
                if ((*layers)[j].parent_id == layer.parent_id) siblings.push_back(j);
            }
            std::sort(siblings.begin(), siblings.end(), [&](size_t a, size_t b) {
                return (*layers)[a].order < (*layers)[b].order;
            });
            auto pos_it = std::find(siblings.begin(), siblings.end(), first);
            if (pos_it == siblings.end()) {
                return v37::Result<std::vector<SceneWrite>>::err("CORRUPT_INDEX");
            }
            size_t pos = static_cast<size_t>(pos_it - siblings.begin());

            if (op.type == SceneEdit::Type::Group) {
                bool contiguous = (items.size() >= 2) &&
                    (pos + items.size() <= siblings.size()) &&
                    std::equal(items.begin(), items.end(), siblings.begin() + static_cast<std::ptrdiff_t>(pos));
                bool dup_id = std::any_of(p.layers.begin(), p.layers.end(),
                    [&](const auto& l) { return l.id == op.id; });
                if (!contiguous || dup_id) {
                    return v37::Result<std::vector<SceneWrite>>::err("INVALID_WIRE");
                }
                if (op.payload_ref.value != kaiwu::contracts::sha256_hex("{}")) {
                    return v37::Result<std::vector<SceneWrite>>::err("RECHECK_REQUIRED");
                }
                next.payloads[op.payload_ref.value] = {'{', '}'};
                v37::Board* board = nullptr;
                for (auto& b : p.boards) {
                    if (b.id == layer.board_id) { board = &b; break; }
                }
                if (!board) return v37::Result<std::vector<SceneWrite>>::err("CORRUPT_INDEX");
                board->layer_ids.push_back(op.id);
                add_write(board->id, SceneField::LayerIds);
                for (size_t i : items) {
                    p.layers[i].parent_id = op.id;
                    add_write((*layers)[i].id, SceneField::ParentId);
                }
                v37::Layer grp;
                grp.id = op.id;
                grp.eu_id = p.eu_root;
                grp.board_id = layer.board_id;
                grp.parent_id = layer.parent_id;
                grp.order = layer.order;
                grp.kind = v37::LayerKind::Group;
                grp.matrix = {1.0, 0.0, 0.0, 1.0, 0.0, 0.0};
                grp.opacity = 1.0;
                grp.visible = true;
                grp.locked = false;
                grp.payload_ref = op.payload_ref;
                p.layers.push_back(std::move(grp));
                add_write(op.id, SceneField::Group);
            } else {
                if ((op.type == SceneEdit::Type::Raise && pos + 1 >= siblings.size()) ||
                    (op.type == SceneEdit::Type::Lower && pos == 0)) {
                    return v37::Result<std::vector<SceneWrite>>::err("INVALID_WIRE");
                }
                size_t other = siblings[op.type == SceneEdit::Type::Raise ? (pos + 1) : (pos - 1)];
                const auto& neighbor = (*layers)[other];
                if (neighbor.locked || locked.count(other) > 0 || protected_nodes.count(other) > 0) {
                    return v37::Result<std::vector<SceneWrite>>::err("LOCKED_TARGET");
                }
                p.layers[first].order = neighbor.order;
                p.layers[other].order = layer.order;
                add_write(layer.id, SceneField::Order);
                add_write(neighbor.id, SceneField::Order);
            }
        }
        return v37::Result<std::vector<SceneWrite>>::ok(std::move(writes));
    }
};

} // namespace

v37::Result<std::pair<const GraphicSnapshot*, const SceneRecord*>> History::undo_source(
    const State& state,
    const v37::Id& board) const {
    using Ret = v37::Result<std::pair<const GraphicSnapshot*, const SceneRecord*>>;
    size_t skipped = 0;
    std::vector<const Event*> commits;
    for (auto it = state.events.rbegin(); it != state.events.rend(); ++it) {
        if (it->command.action == v37::Action::Commit && it->reply.status == v37::Status::Ok) {
            commits.push_back(&(*it));
        }
    }
    size_t rev_idx = revisions.size();
    for (const Event* event : commits) {
        if (rev_idx <= 1) break;
        --rev_idx;
        auto pit = pending.find(event->command.payload_ref.value);
        if (pit == pending.end() || !pit->second.scene.has_value()) {
            return Ret::err("STALE_BASE");
        }
        const SceneRecord& record = *pit->second.scene;
        if (record.operation.type == SceneEdit::Type::Undo) {
            ++skipped;
        } else if (skipped > 0) {
            --skipped;
        } else {
            const auto& head_p = state.project;
            const auto& after_p = revisions[rev_idx].document.project;
            if (record.board_id != board ||
                after_p.layers != head_p.layers ||
                after_p.boards != head_p.boards) {
                return Ret::err("STALE_BASE");
            }
            return Ret::ok({&revisions[rev_idx - 1], &record});
        }
    }
    return Ret::err("STALE_BASE");
}

v37::Result<ScenePlan> History::plan(
    const State& state,
    const Access& access,
    const v37::Id& board,
    const SceneEdit& op,
    const v37::Time& now) const {
    auto head_r = head(state);
    if (!head_r.is_ok()) return v37::Result<ScenePlan>::err(head_r.error());
    const auto& head_s = *head_r.value();
    const auto& p = head_s.document.project;

    auto pin = head_s.catalog.pin;
    pin.project_rev.value += 1;
    pin.parent_pin = p.pin_hash;
    auto snap_r = head_s.upgraded(std::move(pin), head_s.claims);
    if (!snap_r.is_ok()) return v37::Result<ScenePlan>::err(snap_r.error());
    GraphicSnapshot snapshot = std::move(snap_r.value());

    std::optional<v37::Rev> restored_from;
    std::vector<SceneWrite> writes;
    if (op.type == SceneEdit::Type::Undo) {
        if (op.revision != p.identity.revision) {
            return v37::Result<ScenePlan>::err("STALE_BASE");
        }
        auto us = undo_source(state, board);
        if (!us.is_ok()) return v37::Result<ScenePlan>::err(us.error());
        const auto& [old_snap, old_rec] = us.value();
        if (auto v = verify(state, access, *old_snap, now); !v.is_ok()) {
            return v37::Result<ScenePlan>::err(v.error());
        }
        const auto& src = old_snap->document.project;
        snapshot.document.project.layers = src.layers;
        snapshot.document.project.boards = src.boards;
        snapshot.payloads = old_snap->payloads;
        restored_from = src.identity.revision;
        writes = old_rec->writes;
    } else {
        auto idx_r = BoardIndex::create(p, state.eu, board);
        if (!idx_r.is_ok()) return v37::Result<ScenePlan>::err(idx_r.error());
        auto w_r = idx_r.value().apply(snapshot, op);
        if (!w_r.is_ok()) return v37::Result<ScenePlan>::err(w_r.error());
        writes = std::move(w_r.value());
    }

    auto base_dig = digest_json(v37::to_json(head_s.document));
    if (!base_dig.is_ok()) return v37::Result<ScenePlan>::err(base_dig.error());
    auto rec = std::make_shared<SceneRecord>(SceneRecord{
        board, op, std::move(base_dig.value()), writes, restored_from,
    });
    if (auto a = rec->authorize(access); !a.is_ok()) {
        return v37::Result<ScenePlan>::err(a.error());
    }
    auto scope = make_access_scope(state, access, snapshot.catalog.pin.project_rev.value);
    if (auto v = v37::validate(snapshot.document, scope); !v.is_ok()) {
        return v37::Result<ScenePlan>::err(v.error());
    }
    auto pref = scene_key(snapshot, state.eu, rec.get());
    if (!pref.is_ok()) return v37::Result<ScenePlan>::err(pref.error());
    return v37::Result<ScenePlan>::ok(ScenePlan{
        std::move(snapshot), std::move(pref.value()), std::move(writes), std::move(rec),
    });
}

v37::Result<ScenePlan> History::preview(
    const State& state,
    const Access& access,
    const Json& body,
    const v37::Time& now) const {
    if (!contains_action(access.actions, v37::Action::Propose)) {
        return v37::Result<ScenePlan>::err("DENIED");
    }
    auto head_r = head(state);
    if (!head_r.is_ok()) return v37::Result<ScenePlan>::err(head_r.error());
    const auto& head_s = *head_r.value();
    if (auto v = verify(state, access, head_s, now); !v.is_ok()) {
        return v37::Result<ScenePlan>::err(v.error());
    }

    auto r = ProjJsonReader::exact(body, 4);
    v37::GraphicProject base_doc;
    v37::GraphicProject candidate;
    v37::Id board_id;
    SceneEdit op;
    r.wire("base", base_doc);
    r.wire("candidate", candidate);
    r.wire("boardId", board_id);
    r.custom("operation", op, scene_edit_from_json);
    if (!r.ok()) return v37::Result<ScenePlan>::err("INVALID_WIRE");

    Json reencoded = Json::object({
        {"base", v37::to_json(base_doc)},
        {"candidate", v37::to_json(candidate)},
        {"boardId", v37::to_json(board_id)},
        {"operation", to_json(op)},
    });
    if (!json_eq_canonical(reencoded, body)) {
        return v37::Result<ScenePlan>::err("INVALID_WIRE");
    }
    if (base_doc != head_s.document ||
        candidate.project.identity != head_s.document.project.identity) {
        return v37::Result<ScenePlan>::err("STALE_BASE");
    }
    auto plan_r = plan(state, access, board_id, op, now);
    if (!plan_r.is_ok()) return plan_r;

    candidate.project.identity = plan_r.value().snapshot.document.project.identity;
    if (candidate.project.pin_hash != head_s.document.project.pin_hash) {
        return v37::Result<ScenePlan>::err("RECHECK_REQUIRED");
    }
    candidate.project.pin_hash = plan_r.value().snapshot.document.project.pin_hash;
    if (candidate != plan_r.value().snapshot.document) {
        return v37::Result<ScenePlan>::err("DENIED");
    }
    return plan_r;
}

v37::Result<void> History::check_fields(
    const State& state,
    Actor actor,
    const v37::Hash& payload,
    const SceneRecord& record) const {
    const FieldGrant* grant = nullptr;
    for (const auto& g : fields) {
        if (g.actor == actor && g.epoch == state.policy.epoch && g.payload == payload) {
            grant = &g;
            break;
        }
    }
    if (!grant || grant->allowed.size() != record.writes.size()) {
        return v37::Result<void>::err("DENIED");
    }
    for (const auto& w : record.writes) {
        if (std::find(grant->allowed.begin(), grant->allowed.end(), w) == grant->allowed.end()) {
            return v37::Result<void>::err("DENIED");
        }
    }
    return v37::Result<void>::ok();
}

} // namespace detail

v37::Result<void> Service::approve_scene_edit(
    v37::Nat epoch,
    v37::Command commit,
    v37::Id board,
    const Json& operation,
    std::vector<SceneWrite> allowed) const {
    const std::string& id = commit.project_id.value;
    constexpr Actor actor = Actor::Workbench;
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<void>::err(opened.error());
    auto& [tx, state] = opened.value();
    auto acc_r = state.policy.access_for(actor);
    if (!acc_r.is_ok()) return v37::Result<void>::err(acc_r.error());
    const Access& access = *acc_r.value();

    if (state.policy.epoch != epoch ||
        commit.action != v37::Action::Commit ||
        !detail::contains_action(access.actions, v37::Action::Commit) ||
        !detail::contains_action(access.actions, v37::Action::Propose) ||
        !commit.approval_ref.has_value()) {
        return v37::Result<void>::err("DENIED");
    }

    auto scope = detail::make_scope(
        id,
        state.project.identity.revision.value,
        state.eu,
        [&](v37::Purpose p, std::string_view r) {
            if (p == v37::Purpose::Approval) {
                return commit.approval_ref.has_value() && commit.approval_ref->value == r;
            }
            return access.allows(p, r);
        });
    if (auto v = v37::validate(commit, scope); !v.is_ok()) return v;

    bool reused = std::any_of(state.events.begin(), state.events.end(), [&](const Event& e) {
        return e.command.request_id == commit.request_id;
    }) || std::any_of(state.policy.approved.begin(), state.policy.approved.end(), [&](const v37::Command& c) {
        return c != commit && (c.request_id == commit.request_id || c.approval_ref == commit.approval_ref);
    });
    if (reused) return v37::Result<void>::err("ID_REUSE");

    auto edit_r = detail::scene_edit_from_json(operation);
    if (!edit_r.is_ok() || !json_eq_canonical(detail::to_json(edit_r.value()), operation)) {
        return v37::Result<void>::err("INVALID_WIRE");
    }
    if (!state.graphic.has_value()) return v37::Result<void>::err("NEED_EVIDENCE");
    const auto& h = *state.graphic;
    auto t = now();
    if (!t.is_ok()) return v37::Result<void>::err(t.error());
    auto hr = h.head(state);
    if (!hr.is_ok()) return v37::Result<void>::err(hr.error());
    if (auto v = h.verify(state, access, *hr.value(), t.value()); !v.is_ok()) return v;

    auto plan_r = h.plan(state, access, board, edit_r.value(), t.value());
    if (!plan_r.is_ok()) return v37::Result<void>::err(plan_r.error());
    const auto& plan = plan_r.value();
    if (plan.payload_ref != commit.payload_ref) {
        return v37::Result<void>::err("RECHECK_REQUIRED");
    }
    std::set<SceneWrite> allowed_set(allowed.begin(), allowed.end());
    std::set<SceneWrite> writes_set(plan.writes().begin(), plan.writes().end());
    if (allowed.size() != plan.writes().size() || allowed_set != writes_set) {
        return v37::Result<void>::err("DENIED");
    }

    const GraphicGrant* base_grant = nullptr;
    for (const auto& g : h.grants) {
        if (g.actor == actor && g.project_id == commit.project_id && g.revision == commit.base_rev) {
            base_grant = &g;
            break;
        }
    }
    if (!base_grant) return v37::Result<void>::err("DENIED");
    GraphicGrant grant = *base_grant;
    grant.revision = plan.snapshot.document.project.identity.revision;
    auto digs = plan.snapshot.digests(state.eu);
    if (!digs.is_ok()) return v37::Result<void>::err(digs.error());
    grant.expected = std::move(digs.value());
    grant.pin = kaiwu::contracts::hash_canonical_value(
        Json::array({Json(id), v37::to_json(plan.snapshot.catalog.pin)}));

    auto first_r = h.first();
    if (!first_r.is_ok()) return v37::Result<void>::err(first_r.error());
    if (auto v = detail::verify_graphic_snapshot(
            plan.snapshot, state, access, grant, t.value(), first_r.value()); !v.is_ok()) {
        return v;
    }

    auto& h_mut = *state.graphic;
    const GraphicGrant* prior = nullptr;
    for (const auto& g : h_mut.grants) {
        if (g.actor == actor && g.revision == grant.revision) { prior = &g; break; }
    }
    if (prior) {
        auto d1 = digest_json(to_json(*prior));
        auto d2 = digest_json(to_json(grant));
        if (!d1.is_ok() || !d2.is_ok() || d1.value() != d2.value()) {
            return v37::Result<void>::err("RECHECK_REQUIRED");
        }
    } else {
        h_mut.grants.push_back(std::move(grant));
    }

    h_mut.fields.erase(
        std::remove_if(h_mut.fields.begin(), h_mut.fields.end(), [&](const detail::FieldGrant& g) {
            return g.actor == actor && g.payload == commit.payload_ref;
        }),
        h_mut.fields.end());
    h_mut.fields.push_back(detail::FieldGrant{actor, epoch, commit.payload_ref, std::move(allowed)});
    if (std::find(state.policy.approved.begin(), state.policy.approved.end(), commit) ==
        state.policy.approved.end()) {
        state.policy.approved.push_back(std::move(commit));
    }
    return tx->publish(state);
}

v37::Result<void> Service::set_scene_fields(
    Actor actor,
    std::string_view id,
    v37::Nat epoch,
    v37::Hash payload,
    std::vector<SceneWrite> allowed) const {
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<void>::err(opened.error());
    auto& [tx, state] = opened.value();
    std::set<SceneWrite> uniq(allowed.begin(), allowed.end());
    if (state.policy.epoch != epoch || uniq.size() != allowed.size()) {
        return v37::Result<void>::err("DENIED");
    }
    if (!state.graphic.has_value()) return v37::Result<void>::err("NEED_EVIDENCE");
    auto& fields = state.graphic->fields;
    fields.erase(
        std::remove_if(fields.begin(), fields.end(), [&](const detail::FieldGrant& g) {
            return g.actor == actor && g.payload == payload;
        }),
        fields.end());
    if (!allowed.empty()) {
        fields.push_back(detail::FieldGrant{actor, epoch, std::move(payload), std::move(allowed)});
    }
    return tx->publish(state);
}

v37::Result<v37::Hash> Service::stage_reviewed_scene(
    Actor actor,
    std::string_view id,
    const Json& body,
    const v37::Hash& expected) const {
    return stage_checked(actor, id, body, nullptr, &expected);
}

v37::Result<ScenePlan> Service::preview_scene(
    Actor actor,
    std::string_view id,
    const Json& body) const {
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<ScenePlan>::err(opened.error());
    auto& [_tx, state] = opened.value();
    auto acc_r = state.policy.access_for(actor);
    if (!acc_r.is_ok()) return v37::Result<ScenePlan>::err(acc_r.error());
    if (!state.graphic.has_value()) return v37::Result<ScenePlan>::err("NEED_EVIDENCE");
    auto t = now();
    if (!t.is_ok()) return v37::Result<ScenePlan>::err(t.error());
    return state.graphic->preview(state, *acc_r.value(), body, t.value());
}

v37::Result<v37::Hash> Service::stage_scene(
    Actor actor,
    std::string_view id,
    const Json& body,
    const std::vector<SceneWrite>& allowed) const {
    return stage_checked(actor, id, body, &allowed, nullptr);
}

v37::Result<v37::Hash> Service::stage_checked(
    Actor actor,
    std::string_view id,
    const Json& body,
    const std::vector<SceneWrite>* allowed,
    const v37::Hash* expected) const {
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<v37::Hash>::err(opened.error());
    auto& [tx, state] = opened.value();
    auto acc_r = state.policy.access_for(actor);
    if (!acc_r.is_ok()) return v37::Result<v37::Hash>::err(acc_r.error());
    const Access& access = *acc_r.value();
    if (!state.graphic.has_value()) return v37::Result<v37::Hash>::err("NEED_EVIDENCE");
    const auto& h = *state.graphic;
    auto t = now();
    if (!t.is_ok()) return v37::Result<v37::Hash>::err(t.error());

    auto plan_r = h.preview(state, access, body, t.value());
    if (!plan_r.is_ok()) return v37::Result<v37::Hash>::err(plan_r.error());
    auto plan = std::move(plan_r.value());

    if (allowed != nullptr) {
        std::set<SceneWrite> fset(allowed->begin(), allowed->end());
        std::set<SceneWrite> wset(plan.writes().begin(), plan.writes().end());
        if (fset.size() != allowed->size() || fset != wset) {
            return v37::Result<v37::Hash>::err("DENIED");
        }
    } else {
        if (!expected || *expected != plan.payload_ref) {
            return v37::Result<v37::Hash>::err("RECHECK_REQUIRED");
        }
        if (!plan.record) return v37::Result<v37::Hash>::err("CORRUPT_INDEX");
        if (auto c = h.check_fields(state, actor, plan.payload_ref, *plan.record); !c.is_ok()) {
            return v37::Result<v37::Hash>::err(c.error());
        }
    }

    if (auto v = h.verify(state, access, plan.snapshot, t.value()); !v.is_ok()) {
        return v37::Result<v37::Hash>::err(v.error());
    }
    v37::Hash key = plan.payload_ref;
    auto& pending = state.graphic->pending;
    auto it = pending.find(key.value);
    if (it != pending.end()) {
        it->second.controlled = it->second.controlled || (allowed == nullptr);
    } else {
        pending.emplace(
            key.value,
            detail::Upgrade{
                std::move(plan.snapshot),
                false,
                plan.record ? std::optional<detail::SceneRecord>(*plan.record) : std::nullopt,
                allowed == nullptr,
            });
    }
    if (auto pub = tx->publish(state); !pub.is_ok()) {
        return v37::Result<v37::Hash>::err(pub.error());
    }
    return v37::Result<v37::Hash>::ok(std::move(key));
}

} // namespace kaiwu::project
