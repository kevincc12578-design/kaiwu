// Local manual artwork. The authenticated controller supplies the PNG and review.
// No client can supply a document, policy, grant, decision ID or successor pin.
#include "project/authoring_internal.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/json.hpp"
#include "contracts/contract.hpp"
#include "contracts/hash.hpp"
#include "contracts/protocol.hpp"
#include "knowledge/time_util.hpp"

#include <algorithm>
#include <array>
#include <cctype>
#include <cmath>
#include <set>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::project {

using kaiwu::base::Json;
using kaiwu::contracts::EUContractGraph;
using kaiwu::contracts::sha256_hex;

namespace detail::authoring {

v37::Result<void> validate_text(std::string_view s, size_t max_chars) {
    if (kb::detail::trim_unicode(s).empty() ||
        kb::detail::utf8_char_count(s) > max_chars ||
        kb::detail::has_control_char(s)) {
        return v37::Result<void>::err("INVALID_WIRE");
    }
    return v37::Result<void>::ok();
}

v37::Result<const v37::Layer*> find_layer(const GraphicSnapshot& s, std::string_view key) {
    for (const auto& l : s.document.project.layers) {
        if (l.id.value == key) return v37::Result<const v37::Layer*>::ok(&l);
    }
    return v37::Result<const v37::Layer*>::err("DANGLING_REF");
}

v37::Result<const std::vector<uint8_t>*> layer_bytes(const GraphicSnapshot& s, std::string_view key) {
    auto l = find_layer(s, key);
    if (!l) return v37::Result<const std::vector<uint8_t>*>::err(l.error());
    auto it = s.payloads.find(l.value()->payload_ref.value);
    if (it == s.payloads.end()) {
        return v37::Result<const std::vector<uint8_t>*>::err("NEED_EVIDENCE");
    }
    return v37::Result<const std::vector<uint8_t>*>::ok(&it->second);
}

v37::Result<std::string_view> layer_value(const GraphicSnapshot& s, std::string_view key) {
    auto b = layer_bytes(s, key);
    if (!b) return v37::Result<std::string_view>::err(b.error());
    const auto* vec = b.value();
    if (!is_valid_utf8(vec->data(), vec->size())) {
        return v37::Result<std::string_view>::err("INVALID_WIRE");
    }
    return v37::Result<std::string_view>::ok(detail::bytes_to_sv(*vec));
}

v37::Result<std::pair<const History*, const GraphicSnapshot*>> check_local(
    const State& state,
    v37::Rev base,
    const v37::Time& now) {
    using Ret = v37::Result<std::pair<const History*, const GraphicSnapshot*>>;
    if (!state.graphic.has_value()) return Ret::err("NEED_EVIDENCE");
    const History* h = &*state.graphic;
    auto head_res = h->head(state);
    if (!head_res) return Ret::err(head_res.error());
    const GraphicSnapshot* head = head_res.value();
    auto access_res = state.policy.access_for(W);
    if (!access_res) return Ret::err(access_res.error());
    const Access* access = access_res.value();
    if (auto v = h->verify(state, *access, *head, now); !v) return Ret::err(v.error());
    if (!authoring_manual(*head) ||
        !contains_action(access->actions, v37::Action::Commit) ||
        !contains_action(access->actions, v37::Action::Propose)) {
        return Ret::err("DENIED");
    }
    if (base != state.project.identity.revision) return Ret::err("STALE_BASE");
    return Ret::ok({h, head});
}

} // namespace detail::authoring

namespace {

using namespace detail::authoring;
using detail::is_hex_color7;
using detail::str_to_bytes;

struct Intake {
    std::string mark;
    std::string booth;
    std::string title;
    std::string date;
    std::string title_note;
    std::string date_note;
    std::string license;
};

Json intake_to_json(const Intake& f) {
    return Json::object({
        {"booth", Json(f.booth)},
        {"date", Json(f.date)},
        {"dateNote", Json(f.date_note)},
        {"license", Json(f.license)},
        {"mark", Json(f.mark)},
        {"title", Json(f.title)},
        {"titleNote", Json(f.title_note)},
    });
}

v37::Result<Intake> intake_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::exact(j, 7);
    Intake out;
    r.str("mark", out.mark);
    r.str("booth", out.booth);
    r.str("title", out.title);
    r.str("date", out.date);
    r.str("titleNote", out.title_note);
    r.str("dateNote", out.date_note);
    r.str("license", out.license);
    return r.finish(std::move(out));
}

struct PosterChange {
    enum class Kind { Reject, Revise, Undo };
    Kind kind = Kind::Undo;
    v37::Id target;
    std::string reason;
    std::string title;
    std::string date;
    std::string color;
    std::vector<v37::Id> confirm;
};

v37::Result<PosterChange> change_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::open(j);
    std::string tag;
    r.str("type", tag);
    if (!r.ok()) return v37::Result<PosterChange>::err("INVALID_WIRE");

    PosterChange out;
    const size_t sz = r.raw()->size();
    if (tag == "reject") {
        r.require(sz == 3);
        out.kind = PosterChange::Kind::Reject;
        r.str("target", out.target.value);
        r.str("reason", out.reason);
    } else if (tag == "revise") {
        r.require(sz == 5);
        out.kind = PosterChange::Kind::Revise;
        r.str("title", out.title);
        r.str("date", out.date);
        r.str("color", out.color);
        r.raw_id_vec("confirm", out.confirm);
    } else if (tag == "undo") {
        r.require(sz == 1);
        out.kind = PosterChange::Kind::Undo;
    } else {
        r.fail();
    }
    return r.finish(std::move(out));
}

v37::Result<EUContractGraph> build_graph(std::string_view project) {
    const std::array<std::string_view, 6> names = {SHAPE, TITLE, DATE, PRODUCT, MARK, BOOTH};
    Json child_ids = detail::json_array_of(names, [](std::string_view n) {
        return Json("eu." + std::string(n));
    });

    Json::Array nodes;
    auto push_node = [&](std::string_view key, bool is_root) {
        std::string node_id = is_root ? std::string(ROOT) : ("eu." + std::string(key));
        bool is_locked = (key == PRODUCT || key == MARK || key == BOOTH);
        nodes.push_back(Json::object({
            {"id", Json(node_id)},
            {"name", Json(key)},
            {"level", Json(is_root ? "L0" : "L1")},
            {"parentId", is_root ? Json::null() : Json(ROOT)},
            {"childrenIds", is_root ? child_ids : Json::array()},
            {"nodeKind", Json("visual.poster")},
            {"role", Json(is_root ? "document" : "img")},
            {"templateSlot", Json::null()},
            {"rendered", Json(true)},
            {"mutable", Json(is_locked ? "LOCKED" : "OPEN")},
            {"atomRefs", Json::array()},
            {"assertions", Json::array()},
            {"epistemic", Json::object({
                {"origin", Json("observed")},
                {"validation", Json("pending")},
                {"lineage", Json::object({
                    {"sourceRefs", Json::array({Json("manual.intake")})},
                    {"parentRefs", Json::array()},
                    {"operatorRef", Json("local.workbench")},
                    {"ruleRevRefs", Json::array()},
                    {"baseSnapshotRev", Json("manual-1")},
                })},
            })},
        }));
    };
    push_node(ROOT, true);
    for (auto n : names) push_node(n, false);

    Json raw = Json::object({
        {"schemaVersion", Json("3.6.0")},
        {"projectId", Json(project)},
        {"revision", Json("manual-1")},
        {"title", Json(project)},
        {"activeDomains", Json::array({Json("visual")})},
        {"primaryBranch", Json("WIDGET_ASSET")},
        {"recipeId", Json("tactile-editorial")},
        {"rootId", Json(ROOT)},
        {"nodes", Json(std::move(nodes))},
        {"edges", Json::array()},
        {"opaqueArtifactRefs", Json::array()},
        {"unresolvedRegions", Json::array()},
        {"assumptions", Json::array()},
        {"atoms", Json::object({
            {"surface", Json::object()},
            {"typography", Json::object()},
            {"layout", Json::object()},
            {"motion", Json::object()},
            {"spatial3d", Json::object()},
            {"narrative", Json::object()},
            {"evidence", Json::object()},
        })},
    });
    try {
        return v37::Result<EUContractGraph>::ok(kaiwu::contracts::from_json<EUContractGraph>(raw));
    } catch (...) {
        return v37::Result<EUContractGraph>::err("INVALID_WIRE");
    }
}

v37::Result<GraphicGrant> make_grant(
    const GraphicSnapshot& s,
    const EUContractGraph& eu,
    v37::Time expires) {
    const auto& p = s.document.project;
    auto expected = s.digests(eu);
    if (!expected) return v37::Result<GraphicGrant>::err(expected.error());
    std::string pin_key = kaiwu::contracts::hash_canonical_value(
        Json::array({Json(eu.project_id), v37::to_json(s.catalog.pin)}));
    GraphicGrant g;
    g.actor = W;
    g.project_id = p.identity.project_id;
    g.revision = p.identity.revision;
    g.epoch = s.catalog.pin.epoch;
    g.expires = std::move(expires);
    g.expected = std::move(expected.value());
    g.pin = std::move(pin_key);
    return v37::Result<GraphicGrant>::ok(std::move(g));
}

int hex_nibble(unsigned char c) noexcept {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return 10 + (c - 'a');
    if (c >= 'A' && c <= 'F') return 10 + (c - 'A');
    return -1;
}

void clear_field(GraphicSnapshot& s, std::string_view key) {
    auto& p = s.document.project;
    p.findings.erase(
        std::remove_if(p.findings.begin(), p.findings.end(), [&](const v37::Finding& f) {
            return f.target.value == key && f.kind != v37::FindingKind::Observed;
        }),
        p.findings.end());
    if (!contains_id(p.unresolved, key)) {
        p.unresolved.push_back(make_id(key));
    }
    for (auto& l : p.layers) {
        if (l.id.value == key) {
            l.business_refs = {v37::Id{"note." + std::string(key)}};
        }
    }
}

v37::Result<void> check_delta(
    const detail::State& state,
    const GraphicSnapshot& base,
    const GraphicSnapshot& next) {
    auto access_res = state.policy.access_for(W);
    if (!access_res) return v37::Result<void>::err(access_res.error());
    const Access* access = access_res.value();

    auto exp_res = base.upgraded(next.catalog.pin, base.claims);
    if (!exp_res) return v37::Result<void>::err(exp_res.error());
    GraphicSnapshot expected = std::move(exp_res.value());

    for (std::string_view key : {SHAPE, TITLE, DATE}) {
        auto old_res = find_layer(base, key);
        if (!old_res) return v37::Result<void>::err(old_res.error());
        auto new_res = find_layer(next, key);
        if (!new_res) return v37::Result<void>::err(new_res.error());
        const v37::Layer& old_l = *old_res.value();
        const v37::Layer& new_l = *new_res.value();
        if (!(old_l == new_l) && (old_l.locked || !contains_id(access->targets, old_l.id.value))) {
            return v37::Result<void>::err("LOCKED_TARGET");
        }
        auto it = std::find_if(
            expected.document.project.layers.begin(),
            expected.document.project.layers.end(),
            [&](const v37::Layer& l) { return l.id == old_l.id; });
        if (it == expected.document.project.layers.end()) {
            return v37::Result<void>::err("DANGLING_REF");
        }
        it->payload_ref = new_l.payload_ref;
        it->business_refs = new_l.business_refs;
        auto restored = old_l.matrix;
        restored[4] = 54.0;
        if (key == SHAPE || (key == TITLE && old_l.matrix[4] < 0.0 && new_l.matrix == restored)) {
            it->matrix = new_l.matrix;
        }
    }
    expected.document.project.findings = next.document.project.findings;
    expected.document.project.unresolved = next.document.project.unresolved;

    auto d_exp = expected.digests(state.eu);
    if (!d_exp) return v37::Result<void>::err(d_exp.error());
    auto d_next = next.digests(state.eu);
    if (!d_next) return v37::Result<void>::err(d_next.error());
    if (!(d_exp.value() == d_next.value())) {
        return v37::Result<void>::err("DENIED");
    }
    return v37::Result<void>::ok();
}

v37::Result<std::pair<GraphicSnapshot, Json>> prepare_poster(
    const detail::State& state,
    v37::Rev base,
    const Json& change,
    const v37::Id& review,
    const v37::Time& now) {
    using Ret = v37::Result<std::pair<GraphicSnapshot, Json>>;
    auto loc = check_local(state, base, now);
    if (!loc) return Ret::err(loc.error());
    const auto& [h, head] = loc.value();

    auto op_res = change_from_json(change);
    if (!op_res) return Ret::err(op_res.error());
    PosterChange op = std::move(op_res.value());

    v37::KnowledgePin pin = head->catalog.pin;
    pin.parent_pin = state.project.pin_hash;
    pin.project_rev.value += 1;
    auto next_res = head->upgraded(std::move(pin), head->claims);
    if (!next_res) return Ret::err(next_res.error());
    GraphicSnapshot next = std::move(next_res.value());

    Json::Array diff;
    switch (op.kind) {
        case PosterChange::Kind::Reject: {
            if (auto tv = validate_text(op.reason, 180); !tv) return Ret::err(tv.error());
            const std::string& key = op.target.value;
            auto acc_res = state.policy.access_for(W);
            if (!acc_res) return Ret::err(acc_res.error());
            if ((key != TITLE && key != DATE) || !contains_id(acc_res.value()->targets, key)) {
                return Ret::err("DENIED");
            }
            clear_field(next, key);
            auto& p = next.document.project;
            v37::Id rec_id{"rejected." + key};
            p.findings.push_back(v37::Finding{
                rec_id,
                op.target,
                {v37::Id{"manual." + key}},
                v37::FindingKind::Conflict,
                op.reason,
                review,
            });
            auto lit = std::find_if(p.layers.begin(), p.layers.end(),
                                    [&](const v37::Layer& l) { return l.id == op.target; });
            if (lit == p.layers.end()) return Ret::err("DANGLING_REF");
            lit->business_refs.push_back(std::move(rec_id));

            auto before_val = layer_value(*head, key);
            if (!before_val) return Ret::err(before_val.error());
            diff.push_back(Json::object({
                {"target", Json(key)},
                {"before", Json(before_val.value())},
                {"after", Json::object({{"reject", Json(op.reason)}, {"pending", Json(true)}})},
            }));
            break;
        }
        case PosterChange::Kind::Undo: {
            size_t skip = 0;
            const GraphicSnapshot* source = nullptr;
            size_t commit_idx = 0;
            for (auto it = state.events.rbegin(); it != state.events.rend(); ++it) {
                const auto& ev = *it;
                if (ev.command.action != v37::Action::Commit || ev.reply.status != v37::Status::Ok) {
                    continue;
                }
                auto pit = h->pending.find(ev.command.payload_ref.value);
                if (pit == h->pending.end() || !pit->second.controlled) {
                    return Ret::err("STALE_BASE");
                }
                if (ev.command.approval_ref.has_value() &&
                    kaiwu::base::starts_with(ev.command.approval_ref->value, "undo-")) {
                    ++skip;
                } else if (skip > 0) {
                    --skip;
                } else {
                    if (commit_idx + 1 < h->revisions.size()) {
                        source = &h->revisions[h->revisions.size() - 1 - (commit_idx + 1)];
                    }
                    break;
                }
                ++commit_idx;
            }
            if (!source) return Ret::err("STALE_BASE");
            auto acc_res = state.policy.access_for(W);
            if (!acc_res) return Ret::err(acc_res.error());
            if (auto hv = h->verify(state, *acc_res.value(), *source, now); !hv) {
                return Ret::err(hv.error());
            }

            next.document.project.layers = source->document.project.layers;
            next.payloads = source->payloads;
            auto find_decided = [](const std::vector<v37::Finding>& fs, std::string_view key) -> const v37::Finding* {
                for (const auto& f : fs) {
                    if (f.target.value == key && f.decision_ref.has_value()) return &f;
                }
                return nullptr;
            };
            for (std::string_view key : {TITLE, DATE}) {
                const v37::Finding* prev = find_decided(state.project.findings, key);
                const v37::Finding* prior = find_decided(source->document.project.findings, key);
                auto old_v = layer_value(*source, key);
                if (!old_v) return Ret::err(old_v.error());
                auto head_v = layer_value(*head, key);
                if (!head_v) return Ret::err(head_v.error());
                bool findings_equal = (prev == nullptr && prior == nullptr) ||
                                      (prev != nullptr && prior != nullptr && *prev == *prior);
                if (!findings_equal || old_v.value() != head_v.value()) {
                    clear_field(next, key);
                }
            }
            break;
        }
        case PosterChange::Kind::Revise: {
            if (auto r = validate_text(op.title, 20); !r) return Ret::err(r.error());
            if (auto r = validate_text(op.date, 20); !r) return Ret::err(r.error());
            std::set<std::string> confirm_set;
            bool bad_confirm = std::any_of(op.confirm.begin(), op.confirm.end(), [&](const v37::Id& cid) {
                return (cid.value != TITLE && cid.value != DATE) || !confirm_set.insert(cid.value).second;
            });
            if (!is_hex_color7(op.color) || bad_confirm) {
                return Ret::err("INVALID_WIRE");
            }
            const std::array<std::pair<std::string_view, std::string>, 3> updates = {{
                {TITLE, op.title},
                {DATE, op.date},
                {SHAPE, op.color},
            }};
            for (const auto& [key, val] : updates) {
                auto head_val = layer_value(*head, key);
                if (!head_val) return Ret::err(head_val.error());
                bool changed = (head_val.value() != val);
                bool confirmed = contains_id(op.confirm, key);
                if (!changed && (!confirmed || !contains_id(state.project.unresolved, key))) {
                    continue;
                }
                if (key != SHAPE) clear_field(next, key);
                std::string hash = sha256_hex(val);
                next.payloads[hash] = str_to_bytes(val);
                auto& p = next.document.project;
                auto lit = std::find_if(p.layers.begin(), p.layers.end(),
                                        [&](const v37::Layer& l) { return l.id.value == key; });
                if (lit == p.layers.end()) return Ret::err("DANGLING_REF");
                lit->payload_ref = v37::Hash{hash};
                if (confirmed) {
                    v37::Id rec_id{"confirmed." + std::string(key)};
                    p.findings.push_back(v37::Finding{
                        rec_id,
                        make_id(key),
                        {v37::Id{"manual." + std::string(key)}},
                        v37::FindingKind::Confirmed,
                        val,
                        review,
                    });
                    p.unresolved.erase(
                        std::remove_if(p.unresolved.begin(), p.unresolved.end(),
                                       [&](const v37::Id& u) { return u.value == key; }),
                        p.unresolved.end());
                    lit->business_refs.push_back(std::move(rec_id));
                }
            }
            break;
        }
    }

    auto read_slot = [](const GraphicSnapshot& snap, std::string_view key) -> v37::Result<Json> {
        auto val = layer_value(snap, key);
        if (!val) return v37::Result<Json>::err(val.error());
        auto lay = find_layer(snap, key);
        if (!lay) return v37::Result<Json>::err(lay.error());
        Json rejection = Json::null();
        for (const auto& f : snap.document.project.findings) {
            if (f.target.value == key && f.kind == v37::FindingKind::Conflict) {
                if (f.value.has_value()) rejection = Json(*f.value);
                break;
            }
        }
        return v37::Result<Json>::ok(Json::object({
            {"value", Json(val.value())},
            {"matrix", detail::json_array_of(lay.value()->matrix, [](double m) { return Json(m); })},
            {"rejection", std::move(rejection)},
            {"pending", Json(contains_id(snap.document.project.unresolved, key))},
        }));
    };

    for (std::string_view key : {TITLE, DATE, SHAPE}) {
        auto before = read_slot(*head, key);
        if (!before) return Ret::err(before.error());
        auto after = read_slot(next, key);
        if (!after) return Ret::err(after.error());
        if (before.value() != after.value()) {
            diff.push_back(Json::object({
                {"target", Json(key)},
                {"before", std::move(before.value())},
                {"after", std::move(after.value())},
            }));
        }
    }
    if (diff.empty()) return Ret::err("NO_CHANGE");

    for (auto it = next.payloads.begin(); it != next.payloads.end();) {
        bool referenced = std::any_of(
            next.document.project.layers.begin(),
            next.document.project.layers.end(),
            [&](const v37::Layer& l) { return l.payload_ref.value == it->first; });
        it = referenced ? std::next(it) : next.payloads.erase(it);
    }

    if (auto cd = check_delta(state, *head, next); !cd) return Ret::err(cd.error());
    return Ret::ok({std::move(next), Json(std::move(diff))});
}

std::vector<const v37::Command*> outstanding_commits(const detail::State& state) {
    std::vector<const v37::Command*> out;
    for (const auto& c : state.policy.approved) {
        if (c.action == v37::Action::Commit &&
            c.base_rev == state.project.identity.revision &&
            kaiwu::base::starts_with(c.request_id.value, "commit-") &&
            c.approval_ref.has_value() &&
            (kaiwu::base::starts_with(c.approval_ref->value, "review-") ||
             kaiwu::base::starts_with(c.approval_ref->value, "undo-"))) {
            out.push_back(&c);
        }
    }
    return out;
}

} // namespace

namespace detail {

bool authoring_manual(const GraphicSnapshot& s) {
    return s.document.project.eu_root.value == authoring::ROOT;
}

v37::Result<void> authoring_verify(const GraphicSnapshot& s, const v37::Scope& scope) {
    if (auto v = v37::validate(s.document, scope); !v) return v;
    const auto& p = s.document.project;

    auto parsed = kaiwu::base::try_parse_json(s.original);
    if (!parsed.has_value()) return v37::Result<void>::err("INVALID_WIRE");
    const Json& orig = *parsed;
    const Json* input_j = orig.get("input");
    auto form_res = intake_from_json(input_j ? *input_j : Json::null());
    if (!form_res) return v37::Result<void>::err(form_res.error());
    const Intake& form = form_res.value();

    auto pin_d = digest_json(v37::to_json(s.catalog.pin));
    if (!pin_d) return v37::Result<void>::err(pin_d.error());

    auto prod_val = authoring::layer_value(s, authoring::PRODUCT);
    if (!prod_val) return v37::Result<void>::err(prod_val.error());
    auto mark_val = authoring::layer_value(s, authoring::MARK);
    if (!mark_val) return v37::Result<void>::err(mark_val.error());
    auto booth_val = authoring::layer_value(s, authoring::BOOTH);
    if (!booth_val) return v37::Result<void>::err(booth_val.error());

    const Json* mp_j = orig.get("manualPoster");
    bool mp_ok = mp_j != nullptr && *mp_j == Json(1);
    const Json* img_j = orig.get("image");
    bool img_ok = img_j != nullptr && img_j->is_string() && img_j->as_string() == prod_val.value();
    bool asset_ok = img_ok && std::any_of(p.assets.begin(), p.assets.end(), [&](const v37::Asset& a) {
        return a.id.value == "asset.product.hero" && a.sha256.value == img_j->as_string();
    });

    if (!mp_ok ||
        sha256_hex(s.original) != p.identity.input_root.value ||
        !(s.catalog.identity == p.identity) ||
        !(s.catalog.pin.input_root == p.identity.input_root) ||
        !(s.catalog.assets == p.assets) ||
        !(s.catalog.sources == p.sources) ||
        !(s.bindings == s.document.bindings) ||
        !(p.pin_hash == pin_d.value()) ||
        !s.catalog.receipts.empty() ||
        !s.catalog.fields.empty() ||
        !s.claims.empty() ||
        p.layers.size() != 6 ||
        p.assets.size() != 3 ||
        p.sources.size() != 3 ||
        !img_ok ||
        !asset_ok ||
        mark_val.value() != form.mark ||
        booth_val.value() != form.booth) {
        return v37::Result<void>::err("RECHECK_REQUIRED");
    }

    for (std::string_view key : {authoring::MARK, authoring::PRODUCT, authoring::BOOTH}) {
        auto l = authoring::find_layer(s, key);
        if (!l) return v37::Result<void>::err(l.error());
        if (!l.value()->locked) return v37::Result<void>::err("LOCKED_TARGET");
    }

    const std::array<std::pair<std::string_view, std::string>, 2> notes = {{
        {authoring::TITLE, form.title_note},
        {authoring::DATE, form.date_note},
    }};
    for (const auto& [key, note] : notes) {
        v37::Id src_id{"manual." + std::string(key)};
        std::string note_id = "note." + std::string(key);
        const v37::Finding* row = nullptr;
        for (const auto& f : p.findings) {
            if (f.id.value == note_id) { row = &f; break; }
        }
        if (!row) return v37::Result<void>::err("NEED_EVIDENCE");

        auto current_res = authoring::layer_value(s, key);
        if (!current_res) return v37::Result<void>::err(current_res.error());
        std::string_view current = current_res.value();

        const v37::Finding* decision = nullptr;
        for (const auto& f : p.findings) {
            if (f.target.value == key && f.kind == v37::FindingKind::Confirmed) {
                decision = &f;
                break;
            }
        }
        bool has_decision = (decision != nullptr);
        bool is_unresolved = authoring::contains_id(p.unresolved, key);
        bool bad_decision = has_decision &&
            (!decision->value.has_value() || *decision->value != current ||
             decision->source_ids != row->source_ids);
        if (row->kind != v37::FindingKind::Observed ||
            !row->value.has_value() || *row->value != note ||
            row->source_ids.size() != 1 || !(row->source_ids[0] == src_id) ||
            has_decision == is_unresolved ||
            bad_decision) {
            return v37::Result<void>::err("RECHECK_REQUIRED");
        }
    }
    return v37::Result<void>::ok();
}

v37::Result<std::pair<v37::Id, std::optional<v37::Project>>> authoring_evaluate(
    const History& h,
    const State& state,
    const Access& access,
    const v37::Command& cmd,
    const v37::Time& now) {
    using Ret = v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>;
    auto pit = h.pending.find(cmd.payload_ref.value);
    if (pit == h.pending.end()) return Ret::err("NEED_EVIDENCE");
    const Upgrade& item = pit->second;
    const GraphicSnapshot& s = item.snapshot;
    auto head_res = h.head(state);
    if (!head_res) return Ret::err(head_res.error());
    const GraphicSnapshot* head = head_res.value();

    auto s_dig = s.digests(state.eu);
    if (!s_dig) return Ret::err(s_dig.error());
    auto s_key = digest_json(to_json(s_dig.value()));
    if (!s_key) return Ret::err(s_key.error());

    bool has_approved = std::any_of(
        state.policy.approved.begin(), state.policy.approved.end(),
        [&](const v37::Command& c) {
            return c.action == v37::Action::Commit &&
                   c.base_rev == cmd.base_rev &&
                   c.payload_ref == cmd.payload_ref;
        });
    bool has_proposed = std::any_of(
        state.events.begin(), state.events.end(),
        [&](const Event& e) {
            return e.actor == authoring::W &&
                   e.command.action == v37::Action::Propose &&
                   e.command.payload_ref == cmd.payload_ref &&
                   e.command.base_rev == cmd.base_rev &&
                   e.epoch == state.policy.epoch &&
                   e.reply.status == v37::Status::Ok;
        });

    if (!authoring_manual(*head) ||
        access.actor != authoring::W ||
        !item.controlled ||
        item.scene.has_value() ||
        !(s_key.value() == cmd.payload_ref) ||
        !has_approved ||
        (cmd.action == v37::Action::Commit && !has_proposed)) {
        return Ret::err("DENIED");
    }

    if (auto cd = check_delta(state, *head, s); !cd) return Ret::err(cd.error());
    if (auto hv = h.verify(state, access, s, now); !hv) return Ret::err(hv.error());
    return item.result(cmd);
}

} // namespace detail

v37::Result<std::vector<uint8_t>> GraphicSnapshot::poster_png() const {
    if (!detail::authoring_manual(*this)) {
        return v37::Result<std::vector<uint8_t>>::err("DENIED");
    }
    auto parsed = kaiwu::base::try_parse_json(this->original);
    if (!parsed.has_value()) {
        return v37::Result<std::vector<uint8_t>>::err("INVALID_WIRE");
    }
    const Json* hex_j = parsed->get("pngHex");
    if (!hex_j || !hex_j->is_string()) {
        return v37::Result<std::vector<uint8_t>>::err("NEED_EVIDENCE");
    }
    const std::string& hex = hex_j->as_string();
    if (hex.size() > 2000000 || (hex.size() % 2) != 0) {
        return v37::Result<std::vector<uint8_t>>::err("INVALID_IMAGE");
    }
    std::vector<uint8_t> data;
    data.reserve(hex.size() / 2);
    for (size_t i = 0; i < hex.size(); i += 2) {
        unsigned char c0 = static_cast<unsigned char>(hex[i]);
        unsigned char c1 = static_cast<unsigned char>(hex[i + 1]);
        int hi = (c0 < 0x80) ? hex_nibble(c0) : -1;
        int lo = (c1 < 0x80) ? hex_nibble(c1) : -1;
        if (hi < 0 || lo < 0) {
            return v37::Result<std::vector<uint8_t>>::err("INVALID_IMAGE");
        }
        data.push_back(static_cast<uint8_t>((hi << 4) | lo));
    }

    const v37::Asset* asset = nullptr;
    for (const auto& a : this->document.project.assets) {
        if (a.id.value == "asset.product.hero") { asset = &a; break; }
    }
    if (!asset) return v37::Result<std::vector<uint8_t>>::err("NEED_EVIDENCE");
    auto prod_val = detail::authoring::layer_value(*this, detail::authoring::PRODUCT);
    if (!prod_val) return v37::Result<std::vector<uint8_t>>::err(prod_val.error());
    if (asset->bytes.value != static_cast<uint64_t>(data.size()) ||
        asset->sha256.value != sha256_hex(data) ||
        asset->sha256.value != prod_val.value()) {
        return v37::Result<std::vector<uint8_t>>::err("RECHECK_REQUIRED");
    }
    return v37::Result<std::vector<uint8_t>>::ok(std::move(data));
}

v37::Result<void> Service::create_poster(
    std::string_view project,
    const Json& input,
    std::vector<uint8_t> png,
    v37::Time expires) const {
    if (!kaiwu::contracts::is_valid_project_id(project) || !input.is_object()) {
        return v37::Result<void>::err("INVALID_WIRE");
    }
    auto form_res = intake_from_json(input);
    if (!form_res) return v37::Result<void>::err(form_res.error());
    Intake form = std::move(form_res.value());

    const std::array<std::pair<std::string_view, size_t>, 7> checks = {{
        {form.mark, 18},
        {form.booth, 18},
        {form.title, 20},
        {form.date, 20},
        {form.title_note, 300},
        {form.date_note, 300},
        {form.license, 100},
    }};
    for (const auto& [sv, n] : checks) {
        if (auto tv = validate_text(sv, n); !tv) return tv;
    }

    auto eu_res = build_graph(project);
    if (!eu_res) return v37::Result<void>::err(eu_res.error());
    EUContractGraph eu = std::move(eu_res.value());

    std::string image = sha256_hex(png);
    std::string original = kaiwu::base::dump_json(Json::object({
        {"image", Json(image)},
        {"input", intake_to_json(form)},
        {"manualPoster", Json(1)},
        {"pngHex", Json(kaiwu::base::hex_encode(png))},
    }));

    v37::Identity identity;
    identity.project_id = make_id(project);
    identity.revision = v37::Nat{1};
    identity.schema_version = v37::Version::V37;
    identity.input_root = v37::Hash{sha256_hex(original)};

    std::vector<v37::Asset> assets;
    std::vector<v37::Source> sources;
    std::vector<v37::Finding> findings;
    std::vector<v37::FieldBinding> bindings;

    struct InputItem {
        std::string_view key;
        const uint8_t* ptr;
        size_t len;
        std::string_view mime;
        v37::Medium track;
    };
    const std::array<InputItem, 3> items = {{
        {PRODUCT, png.data(), png.size(), "image/png", v37::Medium::Image},
        {TITLE, reinterpret_cast<const uint8_t*>(form.title_note.data()), form.title_note.size(),
         "text/plain", v37::Medium::Text},
        {DATE, reinterpret_cast<const uint8_t*>(form.date_note.data()), form.date_note.size(),
         "text/plain", v37::Medium::Text},
    }};
    for (const auto& item : items) {
        v37::Id asset_id{"asset." + std::string(item.key)};
        v37::Id source_id{"manual." + std::string(item.key)};
        assets.push_back(v37::Asset{
            asset_id,
            v37::Hash{sha256_hex(item.ptr, item.len)},
            v37::Nat{static_cast<uint64_t>(item.len)},
            std::string(item.mime),
            source_id,
            make_id("local.use"),
            make_ids({"local"}),
            std::nullopt,
        });

        v37::Source source;
        source.id = source_id;
        source.asset_id = asset_id;
        source.track = item.track;
        source.permission_ref = make_id("local.edit");
        sources.push_back(std::move(source));

        if (item.key != PRODUCT) {
            v37::FieldBinding fb;
            fb.id = make_id(item.key);
            fb.object_id = make_id("event");
            fb.eu_id = v37::Id{"eu." + std::string(item.key)};
            bindings.push_back(std::move(fb));

            if (!is_valid_utf8(item.ptr, item.len)) {
                return v37::Result<void>::err("INVALID_WIRE");
            }
            findings.push_back(v37::Finding{
                v37::Id{"note." + std::string(item.key)},
                make_id(item.key),
                {source_id},
                v37::FindingKind::Observed,
                std::string(reinterpret_cast<const char*>(item.ptr), item.len),
                std::nullopt,
            });
        }
    }

    std::vector<v37::Layer> layers;
    std::map<std::string, std::vector<uint8_t>> payloads;
    struct LayerSpec {
        std::string_view key;
        v37::LayerKind kind;
        double x;
        double y;
        std::vector<uint8_t> bytes;
    };
    std::array<LayerSpec, 6> specs = {{
        {SHAPE, v37::LayerKind::Path, 54.0, 134.0, str_to_bytes("#1358b3")},
        {TITLE, v37::LayerKind::Text, 54.0, 184.0, str_to_bytes(form.title)},
        {DATE, v37::LayerKind::Text, 54.0, 305.0, str_to_bytes(form.date)},
        {PRODUCT, v37::LayerKind::Bitmap, 650.0, 64.0, str_to_bytes(image)},
        {MARK, v37::LayerKind::Text, 54.0, 48.0, str_to_bytes(form.mark)},
        {BOOTH, v37::LayerKind::Text, 54.0, 492.0, str_to_bytes(form.booth)},
    }};
    for (auto& spec : specs) {
        std::string hash = sha256_hex(spec.bytes);
        payloads.insert_or_assign(hash, std::move(spec.bytes));

        v37::Layer l;
        l.id = make_id(spec.key);
        l.eu_id = v37::Id{"eu." + std::string(spec.key)};
        l.board_id = make_id("poster");
        l.parent_id = std::nullopt;
        l.order = v37::Nat{static_cast<uint64_t>(layers.size())};
        l.kind = spec.kind;
        l.matrix = {1.0, 0.0, 0.0, 1.0, spec.x, spec.y};
        l.opacity = 1.0;
        l.visible = true;
        l.locked = (spec.key == MARK || spec.key == BOOTH || spec.key == PRODUCT);
        l.payload_ref = v37::Hash{hash};
        if (spec.key == PRODUCT) l.asset_ids = make_ids({"asset.product.hero"});
        for (const auto& f : findings) {
            if (f.target.value == spec.key) l.business_refs.push_back(f.id);
        }
        layers.push_back(std::move(l));
    }

    v37::Board board;
    board.id = make_id("poster");
    board.width = 1080.0;
    board.height = 600.0;
    board.unit = v37::Unit::Px;
    board.dpi = 96.0;
    board.safe = {24.0, 24.0, 24.0, 24.0};
    board.bleed = {0.0, 0.0, 0.0, 0.0};
    for (const auto& l : layers) board.layer_ids.push_back(l.id);

    auto kb_root = digest_json(Json::array());
    auto asset_root = digest_json(detail::v37_json_array(assets));
    auto engine_hash = digest_json(Json("local.poster.v1"));
    auto validator_hash = digest_json(Json("manual.validation.v1"));
    auto rule_set_hash = digest_json(Json::array({Json(TITLE), Json(DATE), Json(SHAPE)}));
    auto font_set_hash = digest_json(Json("system-ui"));
    auto compiler_hash = digest_json(Json("svg.local.v1"));
    if (!kb_root || !asset_root || !engine_hash || !validator_hash ||
        !rule_set_hash || !font_set_hash || !compiler_hash) {
        return v37::Result<void>::err("INVALID_WIRE");
    }

    v37::KnowledgePin pin;
    pin.project_rev = identity.revision;
    pin.input_root = identity.input_root;
    pin.kb_root = std::move(kb_root.value());
    pin.asset_root = std::move(asset_root.value());
    pin.epoch = v37::Nat{1};
    pin.engine_hash = std::move(engine_hash.value());
    pin.validator_hash = std::move(validator_hash.value());
    pin.rule_set_hash = std::move(rule_set_hash.value());
    pin.font_set_hash = std::move(font_set_hash.value());
    pin.compiler_hash = std::move(compiler_hash.value());
    auto md = manifest_digest(pin);
    if (!md) return v37::Result<void>::err(md.error());
    pin.manifest_hash = std::move(md.value());

    v37::media_brief::BriefCatalog catalog;
    catalog.identity = identity;
    catalog.pin = pin;
    catalog.assets = assets;
    catalog.sources = sources;

    auto pin_hash = digest_json(v37::to_json(pin));
    if (!pin_hash) return v37::Result<void>::err(pin_hash.error());

    v37::Project proj;
    proj.identity = std::move(identity);
    proj.branch = v37::Branch::GraphicDesign;
    proj.eu_root = make_id(ROOT);
    proj.assets = std::move(assets);
    proj.sources = std::move(sources);
    proj.findings = std::move(findings);
    proj.boards = {std::move(board)};
    proj.layers = std::move(layers);
    proj.pin_hash = std::move(pin_hash.value());
    proj.unresolved = make_ids({TITLE, DATE});

    v37::GraphicProject doc;
    doc.project = std::move(proj);
    doc.bindings = bindings;
    doc.rule_domain = v37::GraphicDomain::Graphic;

    GraphicSnapshot snap;
    snap.document = std::move(doc);
    snap.bindings = std::move(bindings);
    snap.original = std::move(original);
    snap.catalog = std::move(catalog);
    snap.payloads = std::move(payloads);

    Access access;
    access.actor = W;
    access.actions = {
        v37::Action::Propose,
        v37::Action::Commit,
        v37::Action::LogIncident,
        v37::Action::QueryKnowledge,
    };
    access.origins = make_ids({"manual.event.title", "manual.event.date", "manual.product.hero"});
    access.licenses = make_ids({"local.use"});
    access.permissions = make_ids({"local.edit"});
    access.evidence = make_ids({"note.event.title", "note.event.date", "manual.product.hero"});
    access.targets = make_ids({SHAPE, TITLE, DATE, "event"});

    Policy policy;
    policy.project_id = make_id(project);
    policy.epoch = snap.catalog.pin.epoch;
    policy.access = {std::move(access)};

    auto g_res = make_grant(snap, eu, std::move(expires));
    if (!g_res) return v37::Result<void>::err(g_res.error());
    return this->provision_graphic(
        std::move(snap), std::move(eu), std::move(policy), {std::move(g_res.value())});
}

v37::Result<std::pair<Json, std::vector<uint8_t>>> Service::poster_view(
    std::string_view project,
    v37::Rev base) const {
    using Ret = v37::Result<std::pair<Json, std::vector<uint8_t>>>;
    auto opened = this->open(project);
    if (!opened) return Ret::err(opened.error());
    const auto& state = opened.value().second;
    auto now_res = this->now();
    if (!now_res) return Ret::err(now_res.error());
    auto loc = check_local(state, base, now_res.value());
    if (!loc) return Ret::err(loc.error());
    const GraphicSnapshot* s = loc.value().second;

    auto pending = outstanding_commits(state);
    auto acc_res = state.policy.access_for(W);
    if (!acc_res) return Ret::err(acc_res.error());
    const Access* a = acc_res.value();

    Json::Array decisions;
    for (const auto& f : s->document.project.findings) {
        if (f.decision_ref.has_value()) decisions.push_back(v37::to_json(*f.decision_ref));
    }

    auto title = layer_value(*s, TITLE);
    auto date = layer_value(*s, DATE);
    auto color = layer_value(*s, SHAPE);
    auto mark = layer_value(*s, MARK);
    auto booth = layer_value(*s, BOOTH);
    if (!title) return Ret::err(title.error());
    if (!date) return Ret::err(date.error());
    if (!color) return Ret::err(color.error());
    if (!mark) return Ret::err(mark.error());
    if (!booth) return Ret::err(booth.error());

    auto png = s->poster_png();
    if (!png) return Ret::err(png.error());

    Json body = Json::object({
        {"projectId", Json(project)},
        {"baseRev", v37::to_json(base)},
        {"title", Json(title.value())},
        {"date", Json(date.value())},
        {"color", Json(color.value())},
        {"mark", Json(mark.value())},
        {"booth", Json(booth.value())},
        {"eu", kaiwu::contracts::to_json(state.eu)},
        {"grants", Json::object({
            {"Origin", detail::v37_json_array(a->origins)},
            {"License", detail::v37_json_array(a->licenses)},
            {"Permission", detail::v37_json_array(a->permissions)},
            {"Decision", Json(std::move(decisions))},
        })},
        {"pending", detail::json_array_of(pending, [](const v37::Command* c) { return v37::to_json(c->payload_ref); })},
    });
    return Ret::ok({std::move(body), std::move(png.value())});
}

v37::Result<void> Service::with_reviewed_graphic_impl(
    Actor actor,
    std::string_view project,
    v37::Rev base,
    const std::function<v37::Result<void>(
        const v37::Scope&,
        const GraphicSnapshot&,
        v37::Nat)>& run) const {
    if (actor != W) return v37::Result<void>::err("DENIED");
    auto opened = this->open(project);
    if (!opened) return v37::Result<void>::err(opened.error());
    const auto& state = opened.value().second;
    auto acc_res = state.policy.access_for(actor);
    if (!acc_res) return v37::Result<void>::err(acc_res.error());
    const Access* access = acc_res.value();

    if (state.project.identity.revision != base) {
        return v37::Result<void>::err("STALE_BASE");
    }
    if (!contains_action(access->actions, v37::Action::RequestExport)) {
        return v37::Result<void>::err("DENIED");
    }
    if (!state.graphic.has_value()) {
        return v37::Result<void>::err("NEED_EVIDENCE");
    }
    const auto& history = *state.graphic;
    auto head_res = history.head(state);
    if (!head_res) return v37::Result<void>::err(head_res.error());
    const GraphicSnapshot* head = head_res.value();

    auto now_res = this->now();
    if (!now_res) return v37::Result<void>::err(now_res.error());

    if (detail::authoring_manual(*head)) {
        if (auto loc = check_local(state, base, now_res.value()); !loc) {
            return v37::Result<void>::err(loc.error());
        }
        if (!outstanding_commits(state).empty()) {
            return v37::Result<void>::err("RECHECK_REQUIRED");
        }
        if (!head->document.project.unresolved.empty()) {
            return v37::Result<void>::err("NEED_EVIDENCE");
        }
    } else if (auto hv = history.verify(state, *access, *head, now_res.value()); !hv) {
        return v37::Result<void>::err(hv.error());
    }

    auto scope = detail::make_scope(
        project, base.value, state.eu,
        [access](v37::Purpose p, std::string_view k) { return access->allows(p, k); });
    return run(scope, *head, state.policy.epoch);
}

v37::Result<Json> Service::poster_download(
    std::string_view project,
    v37::Rev base,
    const v37::Hash& pin,
    std::string_view format,
    const v37::Hash& output) const {
    auto opened = this->open(project);
    if (!opened) return v37::Result<Json>::err(opened.error());
    const auto& state = opened.value().second;
    auto now_res = this->now();
    if (!now_res) return v37::Result<Json>::err(now_res.error());
    auto loc = check_local(state, base, now_res.value());
    if (!loc) return v37::Result<Json>::err(loc.error());
    const GraphicSnapshot* s = loc.value().second;

    bool valid_fmt = (format == "png" || format == "jpg" || format == "svg" || format == "zip");
    if (!valid_fmt || !kb::detail::is_lower_hex64(output.value)) {
        return v37::Result<Json>::err("INVALID_WIRE");
    }
    if (s->document.project.pin_hash != pin || !outstanding_commits(state).empty()) {
        return v37::Result<Json>::err("RECHECK_REQUIRED");
    }
    if (format != "zip" && !s->document.project.unresolved.empty()) {
        return v37::Result<Json>::err("NEED_EVIDENCE");
    }
    return v37::Result<Json>::ok(Json::object({
        {"projectId", Json(project)},
        {"revision", v37::to_json(base)},
        {"pinHash", v37::to_json(pin)},
        {"outputHash", v37::to_json(output)},
        {"format", Json(format)},
    }));
}

v37::Result<Json> Service::preview_poster(
    std::string_view project,
    v37::Rev base,
    const Json& op,
    const v37::Id& review) const {
    auto opened = this->open(project);
    if (!opened) return v37::Result<Json>::err(opened.error());
    const auto& state = opened.value().second;
    auto now_res = this->now();
    if (!now_res) return v37::Result<Json>::err(now_res.error());

    auto prep = prepare_poster(state, base, op, review, now_res.value());
    if (!prep) return v37::Result<Json>::err(prep.error());
    auto digs = prep.value().first.digests(state.eu);
    if (!digs) return v37::Result<Json>::err(digs.error());
    auto payload_ref = digest_json(to_json(digs.value()));
    if (!payload_ref) return v37::Result<Json>::err(payload_ref.error());

    return v37::Result<Json>::ok(Json::object({
        {"projectId", Json(project)},
        {"baseRev", v37::to_json(base)},
        {"payloadRef", v37::to_json(payload_ref.value())},
        {"epoch", v37::to_json(state.policy.epoch)},
        {"diff", std::move(prep.value().second)},
        {"staged", Json(false)},
    }));
}

v37::Result<void> Service::approve_poster(
    v37::Nat epoch,
    v37::Command commit,
    const Json& op) const {
    auto opened = this->open(commit.project_id.value);
    if (!opened) return v37::Result<void>::err(opened.error());
    auto& [tx, state] = opened.value();

    auto now_res = this->now();
    if (!now_res) return v37::Result<void>::err(now_res.error());
    const v37::Time& now = now_res.value();

    if (!commit.approval_ref.has_value() ||
        state.policy.epoch != epoch ||
        commit.action != v37::Action::Commit) {
        return v37::Result<void>::err("DENIED");
    }
    const v37::Id review = *commit.approval_ref;

    auto prep = prepare_poster(state, commit.base_rev, op, review, now);
    if (!prep) return v37::Result<void>::err(prep.error());
    GraphicSnapshot next = std::move(prep.value().first);

    auto digs = next.digests(state.eu);
    if (!digs) return v37::Result<void>::err(digs.error());
    auto key = digest_json(to_json(digs.value()));
    if (!key) return v37::Result<void>::err(key.error());
    if (key.value() != commit.payload_ref) {
        return v37::Result<void>::err("RECHECK_REQUIRED");
    }

    bool reused = std::any_of(
        state.policy.approved.begin(), state.policy.approved.end(),
        [&](const v37::Command& c) {
            return !(c == commit) &&
                   (c.request_id == commit.request_id || c.approval_ref == commit.approval_ref);
        }) ||
        std::any_of(
        state.events.begin(), state.events.end(),
        [&](const Event& e) { return e.command.request_id == commit.request_id; });
    if (reused) return v37::Result<void>::err("ID_REUSE");

    auto acc_it = std::find_if(
        state.policy.access.begin(), state.policy.access.end(),
        [](const Access& a) { return a.actor == W; });
    if (acc_it == state.policy.access.end()) return v37::Result<void>::err("DENIED");
    if (!contains_id(acc_it->decisions, review.value)) acc_it->decisions.push_back(review);

    bool is_conflict = std::any_of(
        next.document.project.findings.begin(), next.document.project.findings.end(),
        [&](const v37::Finding& f) {
            return f.kind == v37::FindingKind::Conflict && f.decision_ref == review;
        });
    if (is_conflict && !contains_id(acc_it->evidence, review.value)) {
        acc_it->evidence.push_back(review);
    }

    if (!state.graphic.has_value()) return v37::Result<void>::err("NEED_EVIDENCE");
    const auto& h_const = *state.graphic;
    auto git = std::find_if(
        h_const.grants.begin(), h_const.grants.end(),
        [&](const GraphicGrant& g) { return g.actor == W && g.revision == commit.base_rev; });
    if (git == h_const.grants.end()) return v37::Result<void>::err("DENIED");

    auto g_res = make_grant(next, state.eu, git->expires);
    if (!g_res) return v37::Result<void>::err(g_res.error());
    GraphicGrant g = std::move(g_res.value());

    auto w_acc = state.policy.access_for(W);
    if (!w_acc) return v37::Result<void>::err(w_acc.error());
    auto first_rev = h_const.first();
    if (!first_rev) return v37::Result<void>::err(first_rev.error());
    if (auto ver = detail::verify_graphic_snapshot(next, state, *w_acc.value(), g, now, first_rev.value()); !ver) {
        return v37::Result<void>::err(ver.error());
    }

    auto& h = *state.graphic;
    auto existing_it = std::find_if(
        h.grants.begin(), h.grants.end(),
        [&](const GraphicGrant& a) { return a.actor == W && a.revision == g.revision; });
    if (existing_it != h.grants.end()) {
        auto d1 = digest_json(to_json(*existing_it));
        auto d2 = digest_json(to_json(g));
        if (!d1 || !d2) return v37::Result<void>::err("INVALID_WIRE");
        if (d1.value() != d2.value()) return v37::Result<void>::err("RECHECK_REQUIRED");
    } else {
        h.grants.push_back(std::move(g));
    }

    if (h.pending.find(commit.payload_ref.value) == h.pending.end()) {
        h.pending.emplace(commit.payload_ref.value, detail::Upgrade{std::move(next), false, std::nullopt, true});
    }
    if (std::find(state.policy.approved.begin(), state.policy.approved.end(), commit) ==
        state.policy.approved.end()) {
        state.policy.approved.push_back(std::move(commit));
    }
    return tx->publish(state);
}

v37::Result<v37::Nat> Service::poster_scene_epoch(
    std::string_view project,
    v37::Rev base,
    const Json& change) const {
    auto res = this->poster_scene_target(project, base, change);
    if (!res) return v37::Result<v37::Nat>::err(res.error());
    return v37::Result<v37::Nat>::ok(res.value().first);
}

v37::Result<std::pair<v37::Nat, v37::Id>> Service::poster_scene_target(
    std::string_view project,
    v37::Rev base,
    const Json& change) const {
    using Ret = v37::Result<std::pair<v37::Nat, v37::Id>>;
    auto plan_res = this->preview_scene(W, project, change);
    if (!plan_res) return Ret::err(plan_res.error());
    const ScenePlan& plan = plan_res.value();

    auto opened = this->open(project);
    if (!opened) return Ret::err(opened.error());
    const auto& state = opened.value().second;
    auto now_res = this->now();
    if (!now_res) return Ret::err(now_res.error());
    auto loc = check_local(state, base, now_res.value());
    if (!loc) return Ret::err(loc.error());
    const GraphicSnapshot* head = loc.value().second;

    const auto& writes = plan.writes();
    if (writes.size() == 1 && writes[0] == SceneWrite{make_id(TITLE), SceneField::Matrix}) {
        auto head_title = find_layer(*head, TITLE);
        if (!head_title) return Ret::err(head_title.error());
        auto restored = head_title.value()->matrix;
        if (restored[4] >= 0.0) return Ret::err("LOCKED_TARGET");
        restored[4] = 54.0;
        auto plan_title = find_layer(plan.snapshot, TITLE);
        if (!plan_title) return Ret::err(plan_title.error());
        if (plan_title.value()->matrix != restored) return Ret::err("LOCKED_TARGET");
        if (auto cd = check_delta(state, *head, plan.snapshot); !cd) return Ret::err(cd.error());
        return Ret::ok({state.policy.epoch, make_id(TITLE)});
    }

    auto plan_shape = find_layer(plan.snapshot, SHAPE);
    if (!plan_shape) return Ret::err(plan_shape.error());
    const auto& l = *plan_shape.value();
    bool x_ok = (l.matrix[4] >= 24.0 && l.matrix[4] <= 440.0);
    bool y_ok = (l.matrix[5] >= 108.0 && l.matrix[5] <= 161.0);
    if (writes.size() != 1 || !(writes[0] == SceneWrite{make_id(SHAPE), SceneField::Matrix}) ||
        !x_ok || !y_ok) {
        return Ret::err("LOCKED_TARGET");
    }
    if (auto cd = check_delta(state, *head, plan.snapshot); !cd) return Ret::err(cd.error());
    return Ret::ok({state.policy.epoch, make_id(SHAPE)});
}

v37::Result<Json> Service::discard_poster_review(
    std::string_view project,
    v37::Rev base,
    std::optional<std::pair<v37::Nat, v37::Hash>> approve) const {
    auto opened = this->open(project);
    if (!opened) return v37::Result<Json>::err(opened.error());
    auto& [tx, state] = opened.value();

    auto now_res = this->now();
    if (!now_res) return v37::Result<Json>::err(now_res.error());
    if (auto loc = check_local(state, base, now_res.value()); !loc) {
        return v37::Result<Json>::err(loc.error());
    }

    auto pending_ptrs = outstanding_commits(state);
    if (pending_ptrs.empty()) return v37::Result<Json>::err("NO_CHANGE");

    std::vector<v37::Command> pending;
    pending.reserve(pending_ptrs.size());
    for (const auto* c : pending_ptrs) pending.push_back(*c);

    v37::Nat epoch = state.policy.epoch;
    auto key_res = digest_json(Json::array({
        Json("discard"),
        Json(project),
        v37::to_json(base),
        v37::to_json(epoch),
        detail::v37_json_array(pending),
    }));
    if (!key_res) return v37::Result<Json>::err(key_res.error());
    const v37::Hash& key = key_res.value();

    if (approve.has_value()) {
        if (approve->first != epoch || approve->second != key) {
            return v37::Result<Json>::err("RECHECK_REQUIRED");
        }
        if (!state.graphic.has_value()) return v37::Result<Json>::err("NEED_EVIDENCE");
        auto& h = *state.graphic;
        for (const auto& cmd : pending) h.pending.erase(cmd.payload_ref.value);
        h.grants.erase(
            std::remove_if(h.grants.begin(), h.grants.end(), [&](const GraphicGrant& g) {
                return g.actor == W && g.revision.value == base.value + 1;
            }),
            h.grants.end());
        state.policy.approved.erase(
            std::remove_if(state.policy.approved.begin(), state.policy.approved.end(),
                           [&](const v37::Command& c) {
                               return std::find(pending.begin(), pending.end(), c) != pending.end();
                           }),
            state.policy.approved.end());
        for (auto& access : state.policy.access) {
            if (access.actor != W) continue;
            auto is_pending_approval = [&](const v37::Id& d) {
                return std::any_of(pending.begin(), pending.end(), [&](const v37::Command& c) {
                    return c.approval_ref == d;
                });
            };
            access.decisions.erase(
                std::remove_if(access.decisions.begin(), access.decisions.end(), is_pending_approval),
                access.decisions.end());
            access.evidence.erase(
                std::remove_if(access.evidence.begin(), access.evidence.end(), is_pending_approval),
                access.evidence.end());
        }
        if (auto pub = tx->publish(state); !pub) return v37::Result<Json>::err(pub.error());
        return v37::Result<Json>::ok(Json::object({
            {"projectId", Json(project)},
            {"revision", v37::to_json(base)},
        }));
    }

    return v37::Result<Json>::ok(Json::object({
        {"projectId", Json(project)},
        {"epoch", v37::to_json(epoch)},
        {"baseRev", v37::to_json(base)},
        {"payloadRef", v37::to_json(key)},
        {"staged", Json(false)},
        {"diff", Json::array({
            Json::object({
                {"target", Json("撤回未提交核准")},
                {"before", detail::json_array_of(pending, [](const v37::Command& c) { return v37::to_json(c.payload_ref); })},
                {"after", Json::array()},
            }),
        })},
    }));
}

} // namespace kaiwu::project
