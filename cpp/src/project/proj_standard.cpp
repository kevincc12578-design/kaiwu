// Manual standard graphics. Only the local controller issues reviews. Never
// deserialize EU, policy, pins, command IDs or knowledge from an artwork file.
#include "project/project_internal.hpp"

#include "base/json.hpp"
#include "contracts/contract.hpp"
#include "contracts/hash.hpp"
#include "knowledge/time_util.hpp"

#include <algorithm>
#include <array>
#include <cstdint>
#include <map>
#include <set>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::project {

using kaiwu::base::Json;
using kaiwu::contracts::EUContractGraph;
using kaiwu::contracts::sha256_hex;

namespace {

constexpr std::string_view ROOT = "eu.manual.standard.v1";
constexpr Actor W = Actor::Workbench;

v37::Id make_id(std::string_view s) {
    return v37::Id{std::string(s)};
}

bool contains_action(const std::vector<v37::Action>& vec, v37::Action a) {
    return std::find(vec.begin(), vec.end(), a) != vec.end();
}

bool contains_id(const std::vector<v37::Id>& vec, std::string_view key) {
    return std::any_of(vec.begin(), vec.end(), [&](const v37::Id& item) {
        return item.value == key;
    });
}

int hex_nibble(unsigned char c) noexcept {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return 10 + (c - 'a');
    if (c >= 'A' && c <= 'F') return 10 + (c - 'A');
    return -1;
}

struct Resources {
    std::string license;
    v37::Hash font_hash;
    std::map<std::string, std::string> images;
    Json extension;
};

Json resources_to_json(const Resources& r) {
    Json::Object imgs;
    for (const auto& [k, v] : r.images) {
        imgs.insert_or_assign(k, Json(v));
    }
    return Json::object({
        {"license", Json(r.license)},
        {"fontHash", v37::to_json(r.font_hash)},
        {"images", Json(std::move(imgs))},
        {"extension", r.extension},
    });
}

v37::Result<Resources> resources_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 4) {
        return v37::Result<Resources>::err("INVALID_WIRE");
    }
    const auto& obj = j.as_object();
    const Json* lic_j = obj.get("license");
    const Json* fh_j = obj.get("fontHash");
    const Json* imgs_j = obj.get("images");
    const Json* ext_j = obj.get("extension");
    if (!lic_j || !lic_j->is_string() ||
        !fh_j || !fh_j->is_string() ||
        !imgs_j || !imgs_j->is_object() ||
        !ext_j) {
        return v37::Result<Resources>::err("INVALID_WIRE");
    }
    Resources out;
    out.license = lic_j->as_string();
    out.font_hash = v37::Hash{fh_j->as_string()};
    for (const auto& [k, v] : imgs_j->as_object()) {
        if (!v.is_string()) return v37::Result<Resources>::err("INVALID_WIRE");
        out.images.emplace(k, v.as_string());
    }
    out.extension = *ext_j;
    return v37::Result<Resources>::ok(std::move(out));
}

struct DraftInput {
    Resources resources;
    std::vector<v37::Board> boards;
    std::vector<v37::Layer> layers;
    std::vector<v37::Asset> assets;
    std::map<std::string, Json> payloads;
};

v37::Result<DraftInput> draft_input_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 5) {
        return v37::Result<DraftInput>::err("INVALID_WIRE");
    }
    const auto& obj = j.as_object();
    const Json* res_j = obj.get("resources");
    const Json* boards_j = obj.get("boards");
    const Json* layers_j = obj.get("layers");
    const Json* assets_j = obj.get("assets");
    const Json* payloads_j = obj.get("payloads");
    if (!res_j || !boards_j || !boards_j->is_array() ||
        !layers_j || !layers_j->is_array() ||
        !assets_j || !assets_j->is_array() ||
        !payloads_j || !payloads_j->is_object()) {
        return v37::Result<DraftInput>::err("INVALID_WIRE");
    }
    auto r = resources_from_json(*res_j);
    if (!r) return v37::Result<DraftInput>::err("INVALID_WIRE");

    DraftInput out;
    out.resources = std::move(r.value());
    for (const auto& b : boards_j->as_array()) {
        auto parsed = v37::from_wire_json<v37::Board>(b);
        if (!parsed) return v37::Result<DraftInput>::err("INVALID_WIRE");
        out.boards.push_back(std::move(parsed.value()));
    }
    for (const auto& l : layers_j->as_array()) {
        auto parsed = v37::from_wire_json<v37::Layer>(l);
        if (!parsed) return v37::Result<DraftInput>::err("INVALID_WIRE");
        out.layers.push_back(std::move(parsed.value()));
    }
    for (const auto& a : assets_j->as_array()) {
        auto parsed = v37::from_wire_json<v37::Asset>(a);
        if (!parsed) return v37::Result<DraftInput>::err("INVALID_WIRE");
        out.assets.push_back(std::move(parsed.value()));
    }
    for (const auto& [k, v] : payloads_j->as_object()) {
        out.payloads.emplace(k, v);
    }
    return v37::Result<DraftInput>::ok(std::move(out));
}

v37::Result<EUContractGraph> build_graph(std::string_view project) {
    Json raw = Json::object({
        {"schemaVersion", Json("3.6.0")},
        {"projectId", Json(project)},
        {"revision", Json("standard-1")},
        {"title", Json(project)},
        {"activeDomains", Json::array({Json("visual")})},
        {"primaryBranch", Json("WIDGET_ASSET")},
        {"recipeId", Json("tactile-editorial")},
        {"rootId", Json(ROOT)},
        {"nodes", Json::array({
            Json::object({
                {"id", Json(ROOT)},
                {"name", Json("Artwork")},
                {"level", Json("L0")},
                {"parentId", Json::null()},
                {"childrenIds", Json::array()},
                {"nodeKind", Json("visual.graphic")},
                {"role", Json("document")},
                {"templateSlot", Json::null()},
                {"rendered", Json(true)},
                {"mutable", Json("OPEN")},
                {"atomRefs", Json::array()},
                {"assertions", Json::array()},
                {"epistemic", Json::object({
                    {"origin", Json("observed")},
                    {"validation", Json("pending")},
                    {"lineage", Json::object({
                        {"sourceRefs", Json::array({Json("local.original")})},
                        {"parentRefs", Json::array()},
                        {"operatorRef", Json("local.workbench")},
                        {"ruleRevRefs", Json::array()},
                        {"baseSnapshotRev", Json("standard-1")},
                    })},
                })},
            }),
        })},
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

Policy build_policy(std::string_view project) {
    Access acc;
    acc.actor = W;
    acc.actions = {v37::Action::Propose, v37::Action::Commit};
    acc.origins = {make_id("local.original")};
    acc.licenses = {make_id("local.art"), make_id("local.font")};
    acc.permissions = {make_id("local.edit")};
    acc.targets = {make_id(ROOT)};

    Policy p;
    p.project_id = make_id(project);
    p.epoch = v37::Nat{1};
    p.access = {std::move(acc)};
    return p;
}

v37::Result<Resources> parse_resources(const GraphicSnapshot& s) {
    auto parsed = kaiwu::base::try_parse_json(s.original);
    if (!parsed.has_value()) return v37::Result<Resources>::err("INVALID_WIRE");
    return resources_from_json(*parsed);
}

v37::Result<void> check_image(const v37::Asset& a, std::string_view hex) {
    bool mime_ok = (a.mime == "image/png" || a.mime == "image/jpeg" || a.mime == "image/webp");
    bool is_ascii = std::all_of(hex.begin(), hex.end(), [](char ch) {
        return static_cast<unsigned char>(ch) < 0x80;
    });
    if (!mime_ok ||
        a.scope.size() != 1 || !(a.scope[0] == make_id("local.edit")) ||
        !(a.source_ref == make_id("local.original")) ||
        !(a.license_ref == make_id("local.art")) ||
        a.retention_until.has_value() ||
        static_cast<uint64_t>(hex.size()) != 2 * a.bytes.value ||
        !is_ascii ||
        hex.empty()) {
        return v37::Result<void>::err("DENIED");
    }

    std::vector<uint8_t> data;
    data.reserve(hex.size() / 2);
    for (size_t i = 0; i < hex.size(); i += 2) {
        int hi = hex_nibble(static_cast<unsigned char>(hex[i]));
        int lo = hex_nibble(static_cast<unsigned char>(hex[i + 1]));
        if (hi < 0 || lo < 0) return v37::Result<void>::err("INVALID_IMAGE");
        data.push_back(static_cast<uint8_t>((hi << 4) | lo));
    }

    bool header = false;
    if (a.mime == "image/png") {
        static constexpr uint8_t kPng[8] = {0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'};
        header = data.size() >= 8 && std::equal(std::begin(kPng), std::end(kPng), data.begin());
    } else if (a.mime == "image/jpeg") {
        header = data.size() >= 3 && data[0] == 0xff && data[1] == 0xd8 && data[2] == 0xff;
    } else if (a.mime == "image/webp") {
        header = data.size() >= 12 &&
                 data[0] == 'R' && data[1] == 'I' && data[2] == 'F' && data[3] == 'F' &&
                 data[8] == 'W' && data[9] == 'E' && data[10] == 'B' && data[11] == 'P';
    }
    if (!header) {
        return v37::Result<void>::err("INVALID_IMAGE");
    }
    if (sha256_hex(data) != a.sha256.value) {
        return v37::Result<void>::err("RECHECK_REQUIRED");
    }
    return v37::Result<void>::ok();
}

v37::Result<void> check_delta(const GraphicSnapshot& base, const GraphicSnapshot& next) {
    const auto& a = base.document.project;
    const auto& b = next.document.project;
    if (auto s = v37::successor(a.identity, b.identity); !s) return s;

    auto ra = parse_resources(base);
    if (!ra) return v37::Result<void>::err(ra.error());
    auto rb = parse_resources(next);
    if (!rb) return v37::Result<void>::err(rb.error());

    bool assets_prefix = (b.assets.size() >= a.assets.size()) &&
                         std::equal(a.assets.begin(), a.assets.end(), b.assets.begin());
    if (!detail::standard_matches(base) ||
        !detail::standard_matches(next) ||
        !next.catalog.pin.parent_pin.has_value() ||
        !(*next.catalog.pin.parent_pin == a.pin_hash) ||
        !assets_prefix ||
        ra.value().license != rb.value().license ||
        !(base.catalog.pin.font_set_hash == next.catalog.pin.font_set_hash)) {
        return v37::Result<void>::err("DENIED");
    }

    // Explicit unlock changes exactly one flag. Importer-marked readOnly layers cannot be unlocked.
    if (a.layers.size() == b.layers.size() &&
        a.boards == b.boards &&
        a.assets == b.assets &&
        base.original == next.original) {
        std::vector<size_t> changed;
        for (size_t i = 0; i < a.layers.size(); ++i) {
            if (!(a.layers[i] == b.layers[i])) {
                changed.push_back(i);
            }
        }
        if (changed.size() == 1) {
            const auto& old_l = a.layers[changed[0]];
            const auto& new_l = b.layers[changed[0]];
            v37::Layer unlocked = old_l;
            unlocked.locked = false;
            if (old_l.locked && unlocked == new_l) {
                std::string key = std::string("kw37.import.") + old_l.board_id.value;
                const Json* imp = ra.value().extension.get(key);
                const Json* notes = imp ? imp->get("notes") : nullptr;
                if (notes && notes->is_array()) {
                    for (const auto& note : notes->as_array()) {
                        const Json* lid = note.get("layerId");
                        const Json* ro = note.get("readOnly");
                        if (lid && *lid == Json(old_l.id.value) && ro && *ro == Json(true)) {
                            return v37::Result<void>::err("LOCKED_TARGET");
                        }
                    }
                }
                return v37::Result<void>::ok();
            }
        }
    }

    bool any_locked = std::any_of(a.layers.begin(), a.layers.end(),
                                  [](const v37::Layer& l) { return l.locked; });
    if (!any_locked) {
        return v37::Result<void>::ok();
    }

    std::map<std::string, const v37::Layer*> index;
    for (const auto& l : a.layers) {
        index.emplace(l.id.value, &l);
    }
    std::set<std::string> frozen;
    for (const auto& l : a.layers) {
        std::vector<std::string> chain;
        std::set<std::string> seen;
        chain.push_back(l.id.value);
        seen.insert(l.id.value);
        const v37::Layer* node = &l;
        while (node->parent_id.has_value()) {
            const std::string& pid = node->parent_id->value;
            auto it = index.find(pid);
            if (it == index.end() || !seen.insert(pid).second) {
                return v37::Result<void>::err("DANGLING_REF");
            }
            node = it->second;
            chain.push_back(pid);
        }
        bool chain_locked = std::any_of(chain.begin(), chain.end(), [&](const std::string& k) {
            auto it = index.find(k);
            return it != index.end() && it->second->locked;
        });
        if (chain_locked) {
            frozen.insert(chain.begin(), chain.end());
        }
    }

    for (const auto& l : a.layers) {
        if (frozen.count(l.id.value) != 0) {
            bool layer_preserved =
                std::find(b.layers.begin(), b.layers.end(), l) != b.layers.end();
            bool board_preserved = std::any_of(a.boards.begin(), a.boards.end(), [&](const v37::Board& brd) {
                return brd.id == l.board_id &&
                       std::find(b.boards.begin(), b.boards.end(), brd) != b.boards.end();
            });
            if (!layer_preserved || !board_preserved) {
                return v37::Result<void>::err("LOCKED_TARGET");
            }
        }
    }
    if (!frozen.empty() && ra.value().extension != rb.value().extension) {
        return v37::Result<void>::err("LOCKED_TARGET");
    }
    return v37::Result<void>::ok();
}

v37::Result<GraphicSnapshot> make_snapshot(
    std::string_view project,
    DraftInput d,
    const GraphicSnapshot* prev) {
    std::string original = kaiwu::contracts::canonical_json(resources_to_json(d.resources));
    v37::Rev revision;
    v37::Hash input_root;
    std::optional<v37::Hash> parent_pin;
    if (prev) {
        const auto& p = prev->document.project;
        revision = v37::Nat{p.identity.revision.value + 1};
        input_root = p.identity.input_root;
        parent_pin = p.pin_hash;
    } else {
        revision = v37::Nat{1};
        input_root = v37::Hash{sha256_hex(original)};
        parent_pin = std::nullopt;
    }

    v37::Identity identity;
    identity.project_id = make_id(project);
    identity.revision = revision;
    identity.schema_version = v37::Version::V37;
    identity.input_root = input_root;

    Json::Array assets_json;
    for (const auto& a : d.assets) assets_json.push_back(v37::to_json(a));
    auto kb_root = digest_json(Json::array());
    auto asset_root = digest_json(Json(std::move(assets_json)));
    auto engine_hash = digest_json(Json("kw37.graphic.1"));
    auto validator_hash = digest_json(Json("standard.v1"));
    auto rule_set_hash = digest_json(Json(ROOT));
    auto compiler_hash = digest_json(Json("C07"));
    if (!kb_root || !asset_root || !engine_hash || !validator_hash ||
        !rule_set_hash || !compiler_hash) {
        return v37::Result<GraphicSnapshot>::err("INVALID_WIRE");
    }

    v37::KnowledgePin pin;
    pin.project_rev = revision;
    pin.input_root = input_root;
    pin.parent_pin = parent_pin;
    pin.kb_root = std::move(kb_root.value());
    pin.asset_root = std::move(asset_root.value());
    pin.epoch = v37::Nat{1};
    pin.engine_hash = std::move(engine_hash.value());
    pin.validator_hash = std::move(validator_hash.value());
    pin.rule_set_hash = std::move(rule_set_hash.value());
    pin.font_set_hash = d.resources.font_hash;
    pin.compiler_hash = std::move(compiler_hash.value());
    auto md = manifest_digest(pin);
    if (!md) return v37::Result<GraphicSnapshot>::err(md.error());
    pin.manifest_hash = std::move(md.value());

    v37::media_brief::BriefCatalog catalog;
    catalog.identity = identity;
    catalog.pin = pin;
    catalog.assets = d.assets;

    auto pin_hash = digest_json(v37::to_json(pin));
    if (!pin_hash) return v37::Result<GraphicSnapshot>::err(pin_hash.error());

    v37::Project proj;
    proj.identity = std::move(identity);
    proj.branch = v37::Branch::GraphicDesign;
    proj.eu_root = make_id(ROOT);
    proj.assets = std::move(d.assets);
    proj.boards = std::move(d.boards);
    proj.layers = std::move(d.layers);
    proj.pin_hash = std::move(pin_hash.value());

    std::map<std::string, std::vector<uint8_t>> payloads;
    for (const auto& [k, v] : d.payloads) {
        std::string c = kaiwu::contracts::canonical_json(v);
        payloads.emplace(k, std::vector<uint8_t>(c.begin(), c.end()));
    }
    bool has_group = std::any_of(proj.layers.begin(), proj.layers.end(),
                                 [](const v37::Layer& l) { return l.kind == v37::LayerKind::Group; });
    if (has_group) {
        std::string_view grp = "kw37.group";
        payloads.insert_or_assign(
            sha256_hex(grp),
            std::vector<uint8_t>(grp.begin(), grp.end()));
    }

    GraphicSnapshot snap;
    snap.document.project = std::move(proj);
    snap.document.rule_domain = v37::GraphicDomain::Graphic;
    snap.original = std::move(original);
    snap.catalog = std::move(catalog);
    snap.payloads = std::move(payloads);

    if (prev) {
        if (auto cd = check_delta(*prev, snap); !cd) {
            return v37::Result<GraphicSnapshot>::err(cd.error());
        }
    }
    return v37::Result<GraphicSnapshot>::ok(std::move(snap));
}

v37::Result<const GraphicSnapshot*> standard_head(const detail::State& state, const v37::Time& now) {
    if (!state.graphic.has_value()) {
        return v37::Result<const GraphicSnapshot*>::err("DENIED");
    }
    const auto& h = *state.graphic;
    auto snap_res = h.head(state);
    if (!snap_res) return v37::Result<const GraphicSnapshot*>::err(snap_res.error());
    const GraphicSnapshot* snap = snap_res.value();

    auto acc_res = state.policy.access_for(W);
    if (!acc_res) return v37::Result<const GraphicSnapshot*>::err(acc_res.error());
    const Access* a = acc_res.value();

    if (!detail::standard_matches(*snap) ||
        !contains_action(a->actions, v37::Action::Commit) ||
        !contains_action(a->actions, v37::Action::Propose) ||
        !contains_id(a->targets, ROOT)) {
        return v37::Result<const GraphicSnapshot*>::err("DENIED");
    }
    if (auto hv = h.verify(state, *a, *snap, now); !hv) {
        return v37::Result<const GraphicSnapshot*>::err(hv.error());
    }
    return v37::Result<const GraphicSnapshot*>::ok(snap);
}

v37::Result<Json> build_view(const detail::State& state, const GraphicSnapshot& s) {
    auto acc_res = state.policy.access_for(W);
    if (!acc_res) return v37::Result<Json>::err(acc_res.error());
    const Access* a = acc_res.value();

    Json::Object payloads_obj;
    const std::vector<uint8_t> grp_bytes = {'k', 'w', '3', '7', '.', 'g', 'r', 'o', 'u', 'p'};
    for (const auto& [key, vec] : s.payloads) {
        if (vec == grp_bytes) continue;
        std::string_view sv(reinterpret_cast<const char*>(vec.data()), vec.size());
        auto parsed = kaiwu::base::try_parse_json(sv);
        if (!parsed.has_value()) return v37::Result<Json>::err("INVALID_WIRE");
        payloads_obj.insert_or_assign(key, std::move(*parsed));
    }

    auto res = parse_resources(s);
    if (!res) return v37::Result<Json>::err(res.error());
    auto digs = s.digests(state.eu);
    if (!digs) return v37::Result<Json>::err(digs.error());
    auto pref = digest_json(to_json(digs.value()));
    if (!pref) return v37::Result<Json>::err(pref.error());

    auto to_id_arr = [](const std::vector<v37::Id>& list) {
        Json::Array arr;
        for (const auto& item : list) arr.push_back(v37::to_json(item));
        return Json(std::move(arr));
    };

    return v37::Result<Json>::ok(Json::object({
        {"doc", v37::to_json(s.document)},
        {"resources", resources_to_json(res.value())},
        {"payloads", Json(std::move(payloads_obj))},
        {"eu", kaiwu::contracts::to_json(state.eu)},
        {"grants", Json::object({
            {"Origin", to_id_arr(a->origins)},
            {"Permission", to_id_arr(a->permissions)},
            {"License", to_id_arr(a->licenses)},
        })},
        {"epoch", v37::to_json(state.policy.epoch)},
        {"payloadRef", v37::to_json(pref.value())},
    }));
}

} // namespace

namespace detail {

bool standard_matches(const GraphicSnapshot& s) {
    return s.document.project.eu_root.value == ROOT;
}

v37::Result<void> standard_verify(const GraphicSnapshot& s, const v37::Scope& scope) {
    const auto& p = s.document.project;
    auto r_res = parse_resources(s);
    if (!r_res) return v37::Result<void>::err(r_res.error());
    const Resources& r = r_res.value();

    if (auto v = v37::validate(s.document, scope); !v) return v;
    if (auto v = v37::validate(r.font_hash, scope); !v) return v;

    auto pin_d = digest_json(v37::to_json(s.catalog.pin));
    if (!pin_d) return v37::Result<void>::err(pin_d.error());

    std::set<std::string> asset_hashes;
    for (const auto& a : p.assets) {
        asset_hashes.insert(a.sha256.value);
    }

    if (kb::detail::trim_unicode(r.license).empty() ||
        r.license.size() > 512 ||
        !r.extension.is_object() ||
        p.boards.empty() ||
        p.layers.empty() ||
        p.assets.empty() ||
        !(p.identity == s.catalog.identity) ||
        !(p.assets == s.catalog.assets) ||
        !p.sources.empty() ||
        !p.findings.empty() ||
        !p.timelines.empty() ||
        !s.claims.empty() ||
        !s.catalog.receipts.empty() ||
        !s.catalog.fields.empty() ||
        !s.catalog.sources.empty() ||
        !s.bindings.empty() ||
        !s.document.bindings.empty() ||
        !p.unresolved.empty() ||
        !(p.identity.input_root == s.catalog.pin.input_root) ||
        !(s.catalog.pin.font_set_hash == r.font_hash) ||
        !(pin_d.value() == p.pin_hash) ||
        asset_hashes.size() != r.images.size()) {
        return v37::Result<void>::err("RECHECK_REQUIRED");
    }

    for (std::string_view key : {"local.art", "local.font"}) {
        if (!scope.authorize || !scope.authorize(v37::Purpose::License, key)) {
            return v37::Result<void>::err("DENIED");
        }
    }
    if (!scope.authorize || !scope.authorize(v37::Purpose::Permission, "local.edit")) {
        return v37::Result<void>::err("DENIED");
    }

    for (const auto& a : p.assets) {
        auto it = r.images.find(a.sha256.value);
        if (it == r.images.end()) return v37::Result<void>::err("NEED_EVIDENCE");
        if (auto ci = check_image(a, it->second); !ci) return ci;
    }

    const std::vector<uint8_t> grp_bytes = {'k', 'w', '3', '7', '.', 'g', 'r', 'o', 'u', 'p'};
    for (const auto& l : p.layers) {
        auto pit = s.payloads.find(l.payload_ref.value);
        if (pit == s.payloads.end()) return v37::Result<void>::err("NEED_EVIDENCE");
        const auto& bytes = pit->second;
        if (l.kind == v37::LayerKind::Group && bytes == grp_bytes) {
            continue;
        }
        std::string_view sv(reinterpret_cast<const char*>(bytes.data()), bytes.size());
        auto parsed = kaiwu::base::try_parse_json(sv);
        if (!parsed.has_value()) return v37::Result<void>::err("INVALID_WIRE");
        const Json& v = *parsed;

        bool valid = false;
        switch (l.kind) {
            case v37::LayerKind::Text: {
                const Json* fmt = v.get("format");
                const Json* font = v.get("font");
                const Json* f_sha = font ? font->get("sha256") : nullptr;
                const Json* f_lic = font ? font->get("licenseRef") : nullptr;
                const Json* src = v.get("source");
                const Json* s_fh = src ? src->get("fontHash") : nullptr;
                const Json* s_txt = src ? src->get("text") : nullptr;
                valid = fmt && *fmt == Json("kw37.text.1") &&
                        f_sha && *f_sha == Json(r.font_hash.value) &&
                        f_lic && *f_lic == Json("local.font") &&
                        s_fh && *s_fh == Json(r.font_hash.value) &&
                        s_txt && s_txt->is_string();
                break;
            }
            case v37::LayerKind::Path: {
                const Json* kind = v.get("kind");
                const Json* ver = v.get("version");
                valid = kind && *kind == Json("path") && ver && *ver == Json(1);
                break;
            }
            case v37::LayerKind::Bitmap: {
                const Json* kind = v.get("kind");
                const Json* ver = v.get("version");
                const Json* aid = v.get("assetId");
                const Json* sha = v.get("sha256");
                valid = kind && *kind == Json("bitmap") &&
                        ver && *ver == Json(1) &&
                        aid && sha &&
                        std::any_of(p.assets.begin(), p.assets.end(), [&](const v37::Asset& a) {
                            return l.asset_ids.size() == 1 && l.asset_ids[0] == a.id &&
                                   *aid == Json(a.id.value) && *sha == Json(a.sha256.value);
                        });
                break;
            }
            default:
                valid = false;
                break;
        }
        if (!valid) return v37::Result<void>::err("INVALID_WIRE");
    }
    return v37::Result<void>::ok();
}

v37::Result<std::pair<v37::Id, std::optional<v37::Project>>> standard_evaluate(
    const History& h,
    const State& state,
    const Access& access,
    const v37::Command& cmd,
    const v37::Time& now) {
    using Ret = v37::Result<std::pair<v37::Id, std::optional<v37::Project>>>;
    auto pit = h.pending.find(cmd.payload_ref.value);
    if (pit == h.pending.end()) return Ret::err("NEED_EVIDENCE");
    const Upgrade& item = pit->second;

    auto digs = item.snapshot.digests(state.eu);
    if (!digs) return Ret::err(digs.error());
    auto key = digest_json(to_json(digs.value()));
    if (!key) return Ret::err(key.error());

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
            return e.actor == W &&
                   e.command.action == v37::Action::Propose &&
                   e.command.base_rev == cmd.base_rev &&
                   e.command.payload_ref == cmd.payload_ref &&
                   e.epoch == state.policy.epoch &&
                   e.reply.status == v37::Status::Ok;
        });

    if (access.actor != W ||
        !item.controlled ||
        item.scene.has_value() ||
        !(key.value() == cmd.payload_ref) ||
        !has_approved ||
        (cmd.action == v37::Action::Commit && !has_proposed)) {
        return Ret::err("DENIED");
    }

    auto head_res = h.head(state);
    if (!head_res) return Ret::err(head_res.error());
    if (auto cd = check_delta(*head_res.value(), item.snapshot); !cd) {
        return Ret::err(cd.error());
    }
    if (auto hv = h.verify(state, access, item.snapshot, now); !hv) {
        return Ret::err(hv.error());
    }
    return item.result(cmd);
}

} // namespace detail

v37::Result<void> Service::standard_export_impl(
    std::string_view project,
    v37::Nat rev,
    const v37::Hash& pin,
    v37::Nat epoch,
    const std::function<v37::Result<void>(const Json&)>& decide) const {
    auto opened = this->open(project);
    if (!opened) return v37::Result<void>::err(opened.error());
    const auto& state = opened.value().second;

    auto now_res = this->now();
    if (!now_res) return v37::Result<void>::err(now_res.error());
    auto snap_res = standard_head(state, now_res.value());
    if (!snap_res) return v37::Result<void>::err(snap_res.error());
    const GraphicSnapshot* snap = snap_res.value();

    if (state.policy.epoch != epoch ||
        snap->document.project.identity.revision != rev ||
        snap->document.project.pin_hash != pin) {
        return v37::Result<void>::err("RECHECK_REQUIRED");
    }
    auto v = build_view(state, *snap);
    if (!v) return v37::Result<void>::err(v.error());
    return decide(v.value());
}

v37::Result<Json> Service::standard_view(std::string_view project) const {
    auto opened = this->open(project);
    if (!opened) return v37::Result<Json>::err(opened.error());
    const auto& state = opened.value().second;

    auto now_res = this->now();
    if (!now_res) return v37::Result<Json>::err(now_res.error());
    auto snap_res = standard_head(state, now_res.value());
    if (!snap_res) return v37::Result<Json>::err(snap_res.error());
    const GraphicSnapshot* snap = snap_res.value();

    auto v = build_view(state, *snap);
    if (!v) return v37::Result<Json>::err(v.error());
    if (!state.graphic.has_value()) return v37::Result<Json>::err("DENIED");

    const GraphicGrant* grant = nullptr;
    for (const auto& g : state.graphic->grants) {
        if (g.actor == W && g.revision == snap->document.project.identity.revision) {
            grant = &g;
            break;
        }
    }
    if (!grant) return v37::Result<Json>::err("DENIED");
    v.value()["expires"] = v37::to_json(grant->expires);
    return v;
}

v37::Result<Json> Service::standard_plan(
    std::string_view project,
    v37::Nat base,
    const Json& draft_json,
    v37::Time expires_in,
    std::optional<std::pair<v37::Hash, std::string>> approval) const {
    auto now_res = this->now();
    if (!now_res) return v37::Result<Json>::err(now_res.error());
    const v37::Time& now = now_res.value();

    auto draft_res = draft_input_from_json(draft_json);
    if (!draft_res) return v37::Result<Json>::err("INVALID_WIRE");

    std::unique_ptr<detail::Transaction> tx;
    detail::State state;
    GraphicSnapshot s;
    v37::Time expires = std::move(expires_in);

    if (base.value == 0) {
        auto snap_res = make_snapshot(project, std::move(draft_res.value()), nullptr);
        if (!snap_res) return v37::Result<Json>::err(snap_res.error());
        s = std::move(snap_res.value());
        auto eu_res = build_graph(project);
        if (!eu_res) return v37::Result<Json>::err(eu_res.error());
        state = detail::State::initial(
            s.document.project, std::move(eu_res.value()), build_policy(project));
    } else {
        auto opened = this->open(project);
        if (!opened) return v37::Result<Json>::err(opened.error());
        tx = std::move(opened.value().first);
        state = std::move(opened.value().second);

        auto last_res = standard_head(state, now);
        if (!last_res) return v37::Result<Json>::err(last_res.error());
        const GraphicSnapshot* last = last_res.value();
        if (last->document.project.identity.revision != base) {
            return v37::Result<Json>::err("STALE_BASE");
        }
        if (!state.graphic.has_value()) return v37::Result<Json>::err("DENIED");
        const GraphicGrant* base_grant = nullptr;
        for (const auto& g : state.graphic->grants) {
            if (g.actor == W && g.revision == base) {
                base_grant = &g;
                break;
            }
        }
        if (!base_grant) return v37::Result<Json>::err("DENIED");
        expires = base_grant->expires;

        auto snap_res = make_snapshot(project, std::move(draft_res.value()), last);
        if (!snap_res) return v37::Result<Json>::err(snap_res.error());
        s = std::move(snap_res.value());
    }

    auto expected_res = s.digests(state.eu);
    if (!expected_res) return v37::Result<Json>::err(expected_res.error());
    GraphicGrant g;
    g.actor = W;
    g.project_id = make_id(project);
    g.revision = s.document.project.identity.revision;
    g.epoch = state.policy.epoch;
    g.expires = std::move(expires);
    g.expected = std::move(expected_res.value());
    g.pin = kaiwu::contracts::hash_canonical_value(
        Json::array({Json(state.eu.project_id), v37::to_json(s.catalog.pin)}));

    auto acc_res = state.policy.access_for(W);
    if (!acc_res) return v37::Result<Json>::err(acc_res.error());
    if (auto ver = detail::verify_graphic_snapshot(s, state, *acc_res.value(), g, now, v37::Nat{1}); !ver) {
        return v37::Result<Json>::err(ver.error());
    }

    auto res_view = build_view(state, s);
    if (!res_view) return v37::Result<Json>::err(res_view.error());
    Json result = std::move(res_view.value());
    result["expires"] = v37::to_json(g.expires);

    if (!approval.has_value()) {
        return v37::Result<Json>::ok(std::move(result));
    }
    const v37::Hash& payload = approval->first;
    const std::string& key = approval->second;
    auto exp_digest = digest_json(to_json(g.expected));
    if (!exp_digest) return v37::Result<Json>::err(exp_digest.error());
    if (exp_digest.value() != payload) {
        return v37::Result<Json>::err("RECHECK_REQUIRED");
    }

    if (tx) {
        v37::Command commit;
        commit.project_id = make_id(project);
        commit.action = v37::Action::Commit;
        commit.base_rev = base;
        commit.payload_ref = payload;
        commit.request_id = make_id(std::string("commit-") + key);
        commit.approval_ref = make_id(std::string("review-") + key);

        v37::Command propose = commit;
        propose.action = v37::Action::Propose;
        propose.approval_ref = std::nullopt;
        propose.request_id = make_id(std::string("propose-") + key);

        if (!state.graphic.has_value()) return v37::Result<Json>::err("DENIED");
        auto& h = *state.graphic;
        auto old_it = std::find_if(h.grants.begin(), h.grants.end(), [&](const GraphicGrant& old) {
            return old.actor == W && old.revision == g.revision;
        });
        if (old_it != h.grants.end()) {
            auto d1 = digest_json(to_json(*old_it));
            auto d2 = digest_json(to_json(g));
            if (!d1 || !d2) return v37::Result<Json>::err("INVALID_WIRE");
            if (d1.value() != d2.value()) {
                return v37::Result<Json>::err("RECHECK_REQUIRED");
            }
        } else {
            h.grants.push_back(std::move(g));
        }

        if (h.pending.find(payload.value) == h.pending.end()) {
            detail::Upgrade up;
            up.snapshot = std::move(s);
            up.proposed = false;
            up.controlled = true;
            up.scene = std::nullopt;
            h.pending.emplace(payload.value, std::move(up));
        }
        state.policy.approved.push_back(commit);
        if (auto pub = tx->publish(state); !pub) {
            return v37::Result<Json>::err(pub.error());
        }
        // Release project lock before issuing commands through Service::command.
        tx.reset();

        const std::array<v37::Command, 2> cmds = {propose, commit};
        for (const auto& cmd : cmds) {
            auto reply = this->command(W, project, v37::to_json(cmd));
            if (!reply) return v37::Result<Json>::err(reply.error());
            if (reply.value().status != v37::Status::Ok) {
                return v37::Result<Json>::err("RECHECK_REQUIRED");
            }
        }
    } else {
        auto prov = this->provision_graphic(
            std::move(s), std::move(state.eu), std::move(state.policy), {std::move(g)});
        if (!prov) return v37::Result<Json>::err(prov.error());
    }
    return v37::Result<Json>::ok(std::move(result));
}

} // namespace kaiwu::project
