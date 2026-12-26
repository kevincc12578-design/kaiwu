#include "project/project_internal.hpp"

#include "contracts/hash.hpp"
#include "knowledge/time_util.hpp"

#include <algorithm>
#include <cmath>
#include <cstring>
#include <map>
#include <set>

namespace kaiwu::project {

namespace brand {

namespace {

using kaiwu::base::Json;
using namespace kaiwu::knowledge::detail;

bool eq_ascii_ci(std::string_view a, std::string_view b) noexcept {
    if (a.size() != b.size()) return false;
    for (size_t i = 0; i < a.size(); ++i) {
        char ca = a[i], cb = b[i];
        if (ca >= 'A' && ca <= 'Z') ca += ('a' - 'A');
        if (cb >= 'A' && cb <= 'Z') cb += ('a' - 'A');
        if (ca != cb) return false;
    }
    return true;
}

v37::Result<std::vector<uint8_t>> path_color(
    const std::vector<uint8_t>& bytes,
    std::optional<std::string_view> prior,
    std::string_view primary) {
    std::string_view raw = detail::bytes_to_sv(bytes);
    auto check_override = [&](std::string_view s) -> v37::Result<void> {
        if (prior.has_value() && !eq_ascii_ci(s, *prior)) {
            return v37::Result<void>::err("LOCAL_OVERRIDE");
        }
        return v37::Result<void>::ok();
    };
    if (detail::is_hex_color7(raw)) {
        if (auto r = check_override(raw); !r.is_ok()) {
            return v37::Result<std::vector<uint8_t>>::err(r.error());
        }
        return v37::Result<std::vector<uint8_t>>::ok(detail::str_to_bytes(primary));
    }

    Json path;
    try {
        path = kaiwu::contracts::parse_canonical_json(raw);
    } catch (...) {
        return v37::Result<std::vector<uint8_t>>::err("UNSUPPORTED_PAYLOAD");
    }
    if (kaiwu::contracts::canonical_json(path) != raw) {
        return v37::Result<std::vector<uint8_t>>::err("UNSUPPORTED_PAYLOAD");
    }
    auto r = detail::ProjJsonReader::exact(path, 8, "UNSUPPORTED_PAYLOAD");
    const Json* jver = r.get("version");
    std::string kind, shape, st, fill;
    double w = 0.0, h = 0.0, sw = 0.0;
    r.str("kind", kind);
    r.str("shape", shape);
    r.f64("width", w);
    r.f64("height", h);
    r.str("stroke", st);
    r.f64("strokeWidth", sw);
    r.str("fill", fill);
    auto ver = jver ? jver->try_int64() : std::nullopt;
    if (!r.ok() || !ver || *ver != 1 || kind != "path" ||
        !(shape == "rect" || shape == "ellipse" || shape == "triangle") ||
        !(w > 0.0) || !(h > 0.0) ||
        !(st == "none" || detail::is_hex_color7(st)) ||
        !(sw >= 0.0) || !detail::is_hex_color7(fill)) {
        return v37::Result<std::vector<uint8_t>>::err("UNSUPPORTED_PAYLOAD");
    }
    if (auto ov = check_override(fill); !ov.is_ok()) {
        return v37::Result<std::vector<uint8_t>>::err(ov.error());
    }
    path["fill"] = Json(primary);
    return v37::Result<std::vector<uint8_t>>::ok(
        detail::str_to_bytes(kaiwu::contracts::canonical_json(path)));
}

v37::Result<v37::Hash> brand_key(
    const BrandRecord& rec,
    const GraphicSnapshot& next,
    const kaiwu::contracts::EUContractGraph& eu) {
    auto d = next.digests(eu);
    if (!d.is_ok()) return v37::Result<v37::Hash>::err(d.error());
    return digest_json(Json::array({
        Json("kaiwu.brand.v1"),
        to_json(rec),
        project::to_json(d.value()),
    }));
}

v37::Result<void> authorize_record(const BrandRecord& rec, const Access& access) {
    if (access.actor != Actor::Workbench) return v37::Result<void>::err("DENIED");
    for (const auto& i : rec.impacts) {
        if (i.before != i.after &&
            std::find(access.targets.begin(), access.targets.end(), i.layer_id) ==
                access.targets.end()) {
            return v37::Result<void>::err("DENIED");
        }
    }
    return v37::Result<void>::ok();
}

bool record_matches(const BrandRecord& rec, const BrandChange& change) {
    switch (change.type) {
        case BrandChange::Type::Install:
            return !rec.from.has_value() && change.kit == rec.kit && change.fills == rec.fills;
        case BrandChange::Type::Upgrade:
            return rec.from.has_value() && !rec.restored && change.kit == rec.kit;
        case BrandChange::Type::Restore:
            return rec.restored && change.restore_id == rec.kit.id &&
                   change.restore_version == rec.kit.version;
    }
    return false;
}

} // namespace

v37::Result<void> BrandVersion::check(
    const v37::Scope& scope,
    const Adoption& adoption,
    const std::vector<uint8_t>& png,
    const v37::Time& now) const {
    if (auto r = detail::validate_many(
            scope,
            id, project_id, logo_id, license_ref, logo_license_ref,
            adoption.approval_ref, adoption.selection.request_id);
        !r.is_ok()) {
        return r;
    }
    for (const auto* t : {&name, &font, &usage}) {
        if (trim_unicode(*t) != *t || t->empty() ||
            utf16_unit_count(*t) > 256 || has_control_char(*t)) {
            return v37::Result<void>::err("INVALID_TEXT");
        }
    }
    if (auto r = detail::validate_many(scope, base_rev, version); !r.is_ok()) return r;
    if (version.value == 0 ||
        !detail::is_hex_color7(primary) ||
        !std::isfinite(min_width_px) || min_width_px <= 0.0 || min_width_px > 9'007'199'254'740'991.0 ||
        !std::isfinite(clear_space_px) || clear_space_px <= 0.0 || clear_space_px > 9'007'199'254'740'991.0) {
        return v37::Result<void>::err("INVALID_BRAND");
    }
    if (auto r = detail::validate_many(scope, expires_at, now, adoption.selection.asset); !r.is_ok()) {
        return r;
    }

    const auto& s = adoption.selection;
    const auto& a = s.asset;
    bool scope_denied = a.scope.empty() || std::any_of(
        a.scope.begin(), a.scope.end(),
        [&](const v37::Id& perm) { return !scope.authorize || !scope.authorize(v37::Purpose::Permission, perm.value); });
    if (project_id.value != scope.project_id ||
        s.project_id != project_id ||
        !scope.authorize ||
        !scope.authorize(v37::Purpose::License, license_ref.value) ||
        scope_denied) {
        return v37::Result<void>::err("DENIED");
    }
    if (base_rev.value > scope.revision || s.base_rev > base_rev) {
        return v37::Result<void>::err("STALE_BASE");
    }
    auto t_now = parse_rfc3339(now.value);
    auto t_exp = parse_rfc3339(expires_at.value);
    if (!t_now || !t_exp) return v37::Result<void>::err("INVALID_WIRE");
    if (*t_now >= *t_exp) return v37::Result<void>::err("RECHECK_REQUIRED");
    if (a.retention_until.has_value()) {
        auto t_ret = parse_rfc3339(a.retention_until->value);
        if (!t_ret) return v37::Result<void>::err("INVALID_WIRE");
        if (*t_now >= *t_ret) return v37::Result<void>::err("RECHECK_REQUIRED");
    }

    static constexpr uint8_t kPngIhdr[16] = {
        0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n',
        0x00, 0x00, 0x00, 0x0D, 'I', 'H', 'D', 'R',
    };
    auto be32 = [](const uint8_t* p) -> uint32_t {
        return (static_cast<uint32_t>(p[0]) << 24) |
               (static_cast<uint32_t>(p[1]) << 16) |
               (static_cast<uint32_t>(p[2]) << 8) |
               static_cast<uint32_t>(p[3]);
    };
    if (a.id != logo_id ||
        a.license_ref != logo_license_ref ||
        a.mime != "image/png" ||
        a.sha256 != logo_hash ||
        a.bytes.value != static_cast<uint64_t>(png.size()) ||
        kaiwu::contracts::sha256_hex(png) != a.sha256.value ||
        kaiwu::contracts::hash_canonical_value(v37::to_json(a)) != ("sha256:" + asset_digest.value) ||
        logo_width.value != static_cast<uint64_t>(s.width) ||
        logo_height.value != static_cast<uint64_t>(s.height) ||
        s.width == 0 || s.height == 0 ||
        png.size() < 24 ||
        std::memcmp(png.data(), kPngIhdr, 16) != 0 ||
        be32(png.data() + 16) != s.width ||
        be32(png.data() + 20) != s.height) {
        return v37::Result<void>::err("LOGO_CHANGED");
    }
    return v37::Result<void>::ok();
}

v37::Result<std::vector<Impact>> migrate(
    v37::Project& project,
    std::map<std::string, std::vector<uint8_t>>& payloads,
    const v37::Scope& scope,
    const std::vector<v37::Id>& bindings,
    std::optional<std::pair<const BrandVersion*, const std::vector<Impact>*>> prior,
    const BrandVersion& target) {
    if (auto v = v37::validate(project, scope); !v.is_ok()) {
        return v37::Result<std::vector<Impact>>::err(v.error());
    }
    const BrandVersion* previous = prior.has_value() ? prior->first : nullptr;
    std::set<v37::Id> overrides;
    if (prior.has_value() && prior->second != nullptr) {
        for (const auto& imp : *prior->second) {
            if (imp.reason == "LOCAL_OVERRIDE") overrides.insert(imp.layer_id);
        }
    }
    std::map<v37::Id, size_t> by_id;
    for (size_t i = 0; i < project.layers.size(); ++i) {
        by_id[project.layers[i].id] = i;
    }
    std::set<v37::Id> binding_set(bindings.begin(), bindings.end());
    if (binding_set.size() != bindings.size() ||
        std::any_of(bindings.begin(), bindings.end(), [&](const v37::Id& id) { return by_id.find(id) == by_id.end(); })) {
        return v37::Result<std::vector<Impact>>::err("INVALID_BINDING");
    }

    std::map<std::string_view, const kaiwu::contracts::EUContractNode*> nodes;
    if (scope.eu) {
        for (const auto& n : scope.eu->nodes) nodes[n.id] = &n;
    }
    auto parent_of = [&](size_t i) -> std::optional<size_t> {
        if (!project.layers[i].parent_id.has_value()) return std::nullopt;
        auto it = by_id.find(*project.layers[i].parent_id);
        return (it == by_id.end()) ? std::nullopt : std::optional<size_t>(it->second);
    };
    std::set<size_t> locked;
    std::set<size_t> protected_nodes;
    for (size_t i = 0; i < project.layers.size(); ++i) {
        const auto& l = project.layers[i];
        std::optional<std::string_view> cursor = l.eu_id.value;
        while (cursor.has_value()) {
            auto nit = nodes.find(*cursor);
            if (nit == nodes.end()) return v37::Result<std::vector<Impact>>::err("INVALID_EU");
            if (nit->second->mutable_policy == kaiwu::contracts::Mutability::Locked || l.locked) {
                locked.insert(i);
                for (auto up = parent_of(i); up.has_value(); up = parent_of(*up)) {
                    if (!protected_nodes.insert(*up).second) break;
                }
                break;
            }
            cursor = nit->second->parent_id.has_value()
                ? std::optional<std::string_view>(*nit->second->parent_id)
                : std::nullopt;
        }
    }

    std::vector<Impact> impacts;
    struct ChangeRec {
        size_t idx;
        v37::Hash key;
        std::vector<uint8_t> bytes;
    };
    std::vector<ChangeRec> changes;

    for (size_t i = 0; i < project.layers.size(); ++i) {
        const auto& l = project.layers[i];
        bool fill = binding_set.count(l.id) > 0;
        bool has_target_logo = std::find(l.asset_ids.begin(), l.asset_ids.end(), target.logo_id) != l.asset_ids.end();
        bool has_prev_logo = previous != nullptr &&
                             std::find(l.asset_ids.begin(), l.asset_ids.end(), previous->logo_id) != l.asset_ids.end();
        bool logo = has_target_logo || has_prev_logo || l.id.value == "brand.mark";
        bool font = (l.kind == v37::LayerKind::Text) && (previous == nullptr || previous->font != target.font);
        if (!fill && !logo && !font) continue;

        bool blocked = protected_nodes.count(i) > 0;
        for (std::optional<size_t> cursor = i; cursor.has_value(); cursor = parent_of(*cursor)) {
            size_t j = *cursor;
            if (locked.count(j) > 0 || !project.layers[j].visible) blocked = true;
        }

        v37::Hash after = l.payload_ref;
        std::string reason;
        if (overrides.count(l.id) > 0) {
            reason = "LOCAL_OVERRIDE";
        } else if (blocked) {
            reason = "LOCKED_TARGET";
        } else if (logo) {
            reason = "PRESERVE_LOGO";
        } else if (font) {
            reason = "FONT_REVIEW";
        } else if (l.kind != v37::LayerKind::Path || !l.asset_ids.empty() || !l.business_refs.empty()) {
            reason = "UNSUPPORTED_PAYLOAD";
        } else {
            auto pit = payloads.find(l.payload_ref.value);
            if (pit == payloads.end()) return v37::Result<std::vector<Impact>>::err("NEED_EVIDENCE");
            if (kaiwu::contracts::sha256_hex(pit->second) != l.payload_ref.value) {
                return v37::Result<std::vector<Impact>>::err("RECHECK_REQUIRED");
            }
            std::optional<std::string_view> prev_primary = previous
                ? std::optional<std::string_view>(previous->primary)
                : std::nullopt;
            auto pc = path_color(pit->second, prev_primary, target.primary);
            if (pc.is_ok()) {
                if (pc.value() == pit->second) {
                    reason = "UNCHANGED";
                } else {
                    after = v37::Hash{kaiwu::contracts::sha256_hex(pc.value())};
                    changes.push_back(ChangeRec{i, after, std::move(pc.value())});
                    reason = "PRIMARY";
                }
            } else {
                reason = pc.error();
            }
        }
        impacts.push_back(Impact{l.board_id, l.id, l.payload_ref, std::move(after), std::move(reason)});
    }

    for (auto& ch : changes) {
        payloads[ch.key.value] = std::move(ch.bytes);
        project.layers[ch.idx].payload_ref = std::move(ch.key);
    }
    std::set<std::string> refs;
    for (const auto& l : project.layers) refs.insert(l.payload_ref.value);
    for (auto it = payloads.begin(); it != payloads.end();) {
        if (refs.count(it->first) == 0) it = payloads.erase(it);
        else ++it;
    }
    return v37::Result<std::vector<Impact>>::ok(std::move(impacts));
}

v37::Result<std::pair<Adoption, std::vector<uint8_t>>> resolve_logo(
    const v37::Scope& scope,
    const v37::Id& id,
    const std::vector<Json>& versions,
    const std::function<v37::Result<std::vector<uint8_t>>(const v37::Id&)>& read_fn) {
    using Ret = v37::Result<std::pair<Adoption, std::vector<uint8_t>>>;
    std::optional<Adoption> found;
    for (const auto& version : versions) {
        auto row_r = adoption_from_json(version);
        if (!row_r.is_ok()) return Ret::err("INVALID_WIRE");
        if (row_r.value().selection.project_id.value != scope.project_id) return Ret::err("DENIED");
        if (row_r.value().selection.asset.id == id) {
            if (found.has_value()) return Ret::err("LOGO_CHANGED");
            found = std::move(row_r.value());
        }
    }
    if (!found.has_value()) return Ret::err("NEED_EVIDENCE");
    auto bytes = read_fn(id);
    if (!bytes.is_ok()) return Ret::err(bytes.error());
    return Ret::ok({std::move(*found), std::move(bytes.value())});
}

Json to_json(const BrandVersion& v) {
    return Json::object({
        {"id", v37::to_json(v.id)},
        {"name", Json(v.name)},
        {"logoId", v37::to_json(v.logo_id)},
        {"logoHash", v37::to_json(v.logo_hash)},
        {"minWidthPx", Json(v.min_width_px)},
        {"clearSpacePx", Json(v.clear_space_px)},
        {"primary", Json(v.primary)},
        {"font", Json(v.font)},
        {"licenseRef", v37::to_json(v.license_ref)},
        {"usage", Json(v.usage)},
        {"expiresAt", v37::to_json(v.expires_at)},
        {"version", v37::to_json(v.version)},
        {"projectId", v37::to_json(v.project_id)},
        {"baseRev", v37::to_json(v.base_rev)},
        {"logoLicenseRef", v37::to_json(v.logo_license_ref)},
        {"logoWidth", v37::to_json(v.logo_width)},
        {"logoHeight", v37::to_json(v.logo_height)},
        {"assetDigest", v37::to_json(v.asset_digest)},
    });
}

Json to_json(const Selection& s) {
    Json::Object obj;
    obj.emplace("projectId", v37::to_json(s.project_id));
    obj.emplace("baseRev", v37::to_json(s.base_rev));
    obj.emplace("requestId", v37::to_json(s.request_id));
    obj.emplace("asset", v37::to_json(s.asset));
    obj.emplace("width", Json(static_cast<uint64_t>(s.width)));
    obj.emplace("height", Json(static_cast<uint64_t>(s.height)));
    if (s.replaces.has_value()) obj.emplace("replaces", v37::to_json(*s.replaces));
    return Json(std::move(obj));
}

Json to_json(const Adoption& a) {
    return Json::object({{"selection", to_json(a.selection)}, {"approvalRef", v37::to_json(a.approval_ref)}});
}

Json to_json(const Impact& i) {
    return Json::object({
        {"boardId", v37::to_json(i.board_id)},
        {"layerId", v37::to_json(i.layer_id)},
        {"before", v37::to_json(i.before)},
        {"after", v37::to_json(i.after)},
        {"reason", Json(i.reason)},
    });
}

Json to_json(const BrandChange& c) {
    switch (c.type) {
        case BrandChange::Type::Install:
            return Json::object({
                {"type", Json("install")},
                {"kit", to_json(c.kit)},
                {"fills", detail::v37_json_array(c.fills)},
            });
        case BrandChange::Type::Upgrade:
            return Json::object({{"type", Json("upgrade")}, {"kit", to_json(c.kit)}});
        case BrandChange::Type::Restore:
            return Json::object({
                {"type", Json("restore")},
                {"id", v37::to_json(c.restore_id)},
                {"version", v37::to_json(c.restore_version)},
            });
    }
    return Json::null();
}

Json to_json(const BrandRecord& r) {
    return Json::object({
        {"baseRev", v37::to_json(r.base_rev)},
        {"epoch", v37::to_json(r.epoch)},
        {"base", project::to_json(r.base)},
        {"from", r.from.has_value() ? v37::to_json(*r.from) : Json::null()},
        {"restored", Json(r.restored)},
        {"kit", to_json(r.kit)},
        {"adoption", to_json(r.adoption)},
        {"fills", detail::v37_json_array(r.fills)},
        {"impacts", detail::json_array_of(r.impacts, [](const Impact& i) { return to_json(i); })},
    });
}

Json to_json(const BrandPreview& p) {
    return Json::object({{"record", to_json(p.record)}, {"payloadRef", v37::to_json(p.payload_ref)}});
}

v37::Result<BrandVersion> brand_version_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::exact(j, 18);
    BrandVersion bv;
    r.wire("id", bv.id);
    r.str("name", bv.name);
    r.wire("logoId", bv.logo_id);
    r.wire("logoHash", bv.logo_hash);
    r.f64("minWidthPx", bv.min_width_px);
    r.f64("clearSpacePx", bv.clear_space_px);
    r.str("primary", bv.primary);
    r.str("font", bv.font);
    r.wire("licenseRef", bv.license_ref);
    r.str("usage", bv.usage);
    r.wire("expiresAt", bv.expires_at);
    r.wire("version", bv.version);
    r.wire("projectId", bv.project_id);
    r.wire("baseRev", bv.base_rev);
    r.wire("logoLicenseRef", bv.logo_license_ref);
    r.wire("logoWidth", bv.logo_width);
    r.wire("logoHeight", bv.logo_height);
    r.wire("assetDigest", bv.asset_digest);
    return r.finish(std::move(bv));
}

v37::Result<Selection> selection_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::open(j);
    if (!r.ok()) return v37::Result<Selection>::err("INVALID_WIRE");
    bool has_rep = r.raw()->contains("replaces");
    r.require(r.raw()->size() == (has_rep ? 7U : 6U));

    Selection s;
    r.wire("projectId", s.project_id);
    r.wire("baseRev", s.base_rev);
    r.wire("requestId", s.request_id);
    r.wire("asset", s.asset);
    r.u32("width", s.width);
    r.u32("height", s.height);
    if (has_rep) r.opt_wire_strict_key("replaces", s.replaces);
    return r.finish(std::move(s));
}

v37::Result<Adoption> adoption_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::exact(j, 2);
    Adoption out;
    r.custom("selection", out.selection, selection_from_json);
    r.wire("approvalRef", out.approval_ref);
    return r.finish(std::move(out));
}

v37::Result<Impact> impact_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::exact(j, 5);
    Impact out;
    r.wire("boardId", out.board_id);
    r.wire("layerId", out.layer_id);
    r.wire("before", out.before);
    r.wire("after", out.after);
    r.str("reason", out.reason);
    return r.finish(std::move(out));
}

v37::Result<BrandChange> brand_change_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::open(j);
    std::string t;
    r.str("type", t);
    if (!r.ok()) return v37::Result<BrandChange>::err("INVALID_WIRE");

    const size_t sz = r.raw()->size();
    if (t == "install") {
        r.require(sz == 3);
        BrandVersion kit;
        std::vector<v37::Id> fills;
        r.custom("kit", kit, brand_version_from_json);
        r.wire_vec("fills", fills);
        if (!r.ok()) return v37::Result<BrandChange>::err("INVALID_WIRE");
        return v37::Result<BrandChange>::ok(BrandChange::make_install(std::move(kit), std::move(fills)));
    }
    if (t == "upgrade") {
        r.require(sz == 2);
        BrandVersion kit;
        r.custom("kit", kit, brand_version_from_json);
        if (!r.ok()) return v37::Result<BrandChange>::err("INVALID_WIRE");
        return v37::Result<BrandChange>::ok(BrandChange::make_upgrade(std::move(kit)));
    }
    if (t == "restore") {
        r.require(sz == 3);
        v37::Id id;
        v37::Nat ver;
        r.wire("id", id);
        r.wire("version", ver);
        if (!r.ok()) return v37::Result<BrandChange>::err("INVALID_WIRE");
        return v37::Result<BrandChange>::ok(BrandChange::make_restore(std::move(id), ver));
    }
    return v37::Result<BrandChange>::err("INVALID_WIRE");
}

v37::Result<BrandRecord> brand_record_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::exact(j, 9);
    BrandRecord out;
    r.wire("baseRev", out.base_rev);
    r.wire("epoch", out.epoch);
    r.custom("base", out.base, snapshot_digests_from_json);
    r.opt_wire_strict_key("from", out.from);
    r.boolean("restored", out.restored);
    r.custom("kit", out.kit, brand_version_from_json);
    r.custom("adoption", out.adoption, adoption_from_json);
    r.wire_vec("fills", out.fills);
    r.vec("impacts", out.impacts, impact_from_json);
    return r.finish(std::move(out));
}

} // namespace brand

namespace detail {

std::vector<const brand::BrandRecord*> History::brands_at(const State& state, v37::Rev rev) const {
    std::vector<const brand::BrandRecord*> out;
    for (auto it = state.events.rbegin(); it != state.events.rend(); ++it) {
        if (it->command.action == v37::Action::Commit &&
            it->reply.status == v37::Status::Ok &&
            it->reply.revision <= rev) {
            auto bit = brands.find(it->command.payload_ref.value);
            if (bit != brands.end()) out.push_back(&bit->second);
        }
    }
    return out;
}

v37::Result<void> History::brand_retry(
    const State& state,
    const Access& access,
    const v37::Command& cmd,
    const v37::Time& now,
    const brand::BrandRecord& record) const {
    if (auto a = brand::authorize_record(record, access); !a.is_ok()) return a;
    if (record.epoch != state.policy.epoch ||
        cmd.base_rev != record.base_rev ||
        cmd.action != v37::Action::Commit) {
        return v37::Result<void>::err("DENIED");
    }
    for (const auto& s : revisions) {
        if (s.catalog.pin.project_rev.value == cmd.base_rev.value + 1) {
            return verify(state, access, s, now);
        }
    }
    return v37::Result<void>::err("CORRUPT_INDEX");
}

} // namespace detail

v37::Result<std::optional<brand::BrandRecord>> Service::brand_at(
    Actor actor,
    std::string_view id,
    v37::Rev revision) const {
    if (actor != Actor::Workbench) {
        return v37::Result<std::optional<brand::BrandRecord>>::err("DENIED");
    }
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<std::optional<brand::BrandRecord>>::err(opened.error());
    auto& [_tx, state] = opened.value();
    if (!state.graphic.has_value()) {
        return v37::Result<std::optional<brand::BrandRecord>>::err("NEED_EVIDENCE");
    }
    const auto& h = *state.graphic;
    const GraphicSnapshot* snap = nullptr;
    for (const auto& s : h.revisions) {
        if (s.catalog.pin.project_rev == revision) { snap = &s; break; }
    }
    if (!snap) return v37::Result<std::optional<brand::BrandRecord>>::err("STALE_BASE");
    auto acc_r = state.policy.access_for(actor);
    if (!acc_r.is_ok()) return v37::Result<std::optional<brand::BrandRecord>>::err(acc_r.error());
    auto t = now();
    if (!t.is_ok()) return v37::Result<std::optional<brand::BrandRecord>>::err(t.error());
    if (auto v = h.verify(state, *acc_r.value(), *snap, t.value()); !v.is_ok()) {
        return v37::Result<std::optional<brand::BrandRecord>>::err(v.error());
    }
    auto list = h.brands_at(state, revision);
    if (list.empty()) return v37::Result<std::optional<brand::BrandRecord>>::ok(std::nullopt);
    return v37::Result<std::optional<brand::BrandRecord>>::ok(*list.front());
}

v37::Result<std::tuple<brand::BrandPreview, GraphicSnapshot, GraphicGrant>> Service::brand_plan(
    const detail::State& state,
    v37::Rev base,
    const brand::BrandChange& change,
    const brand::BrandAuthority& authority) const {
    using Ret = v37::Result<std::tuple<brand::BrandPreview, GraphicSnapshot, GraphicGrant>>;
    auto acc_r = state.policy.access_for(Actor::Workbench);
    if (!acc_r.is_ok()) return Ret::err(acc_r.error());
    const Access& access = *acc_r.value();
    if (!detail::contains_action(access.actions, v37::Action::Propose)) {
        return Ret::err("DENIED");
    }
    if (base != state.project.identity.revision) return Ret::err("STALE_BASE");
    if (!state.graphic.has_value()) return Ret::err("NEED_EVIDENCE");
    const auto& h = *state.graphic;
    auto hr = h.head(state);
    if (!hr.is_ok()) return Ret::err(hr.error());
    const auto& head = *hr.value();
    auto t = now();
    if (!t.is_ok()) return Ret::err(t.error());
    if (auto v = h.verify(state, access, head, t.value()); !v.is_ok()) return Ret::err(v.error());

    auto history_brands = h.brands_at(state, base);
    const brand::BrandRecord* prior = history_brands.empty() ? nullptr : history_brands.front();
    const brand::BrandVersion* kit = nullptr;
    const std::vector<v37::Id>* fills = nullptr;

    if (prior == nullptr && change.type == brand::BrandChange::Type::Install) {
        kit = &change.kit;
        fills = &change.fills;
    } else if (prior != nullptr && change.type == brand::BrandChange::Type::Upgrade &&
               change.kit.id == prior->kit.id && change.kit.version > prior->kit.version) {
        for (const auto* r : history_brands) {
            if (r->kit.version == change.kit.version && r->kit != change.kit) {
                return Ret::err("ID_REUSE");
            }
        }
        kit = &change.kit;
        fills = &prior->fills;
    } else if (prior != nullptr && change.type == brand::BrandChange::Type::Restore &&
               change.restore_id == prior->kit.id && change.restore_version != prior->kit.version) {
        const brand::BrandRecord* saved = nullptr;
        for (const auto* r : history_brands) {
            if (r->kit.version == change.restore_version) { saved = r; break; }
        }
        if (!saved) return Ret::err("NEED_EVIDENCE");
        kit = &saved->kit;
        fills = &prior->fills;
    } else {
        return Ret::err("STALE_BASE");
    }

    auto scope = detail::make_access_scope(state, access, base.value);
    if (auto v = v37::validate(kit->logo_id, scope); !v.is_ok()) return Ret::err(v.error());
    if (kit->project_id != state.policy.project_id) return Ret::err("DENIED");

    auto logo_r = authority.logo(scope, kit->logo_id);
    if (!logo_r.is_ok()) return Ret::err(logo_r.error());
    auto [adoption, png] = std::move(logo_r.value());
    if (auto c = kit->check(scope, adoption, png, t.value()); !c.is_ok()) return Ret::err(c.error());
    if (!authority.permits(scope, *kit, adoption)) return Ret::err("DENIED");

    bool logo_drift = std::any_of(state.project.assets.begin(), state.project.assets.end(),
        [&](const auto& a) { return a.id == kit->logo_id && a != adoption.selection.asset; }) ||
        std::any_of(history_brands.begin(), history_brands.end(),
        [&](const brand::BrandRecord* r) { return r->kit.logo_id == kit->logo_id && r->adoption != adoption; });
    if (logo_drift) return Ret::err("LOGO_CHANGED");

    auto pin = head.catalog.pin;
    pin.project_rev.value += 1;
    pin.parent_pin = state.project.pin_hash;
    auto next_r = head.upgraded(std::move(pin), head.claims);
    if (!next_r.is_ok()) return Ret::err(next_r.error());
    GraphicSnapshot next = std::move(next_r.value());

    v37::Scope next_scope = scope;
    next_scope.revision = base.value + 1;
    std::optional<std::pair<const brand::BrandVersion*, const std::vector<brand::Impact>*>> prior_pair;
    if (prior) prior_pair = {&prior->kit, &prior->impacts};
    auto imp_r = brand::migrate(
        next.document.project, next.payloads, next_scope, *fills, prior_pair, *kit);
    if (!imp_r.is_ok()) return Ret::err(imp_r.error());
    if (prior == nullptr && imp_r.value().empty()) return Ret::err("INVALID_BINDING");

    auto base_dig = head.digests(state.eu);
    if (!base_dig.is_ok()) return Ret::err(base_dig.error());
    brand::BrandRecord record{
        base,
        state.policy.epoch,
        std::move(base_dig.value()),
        prior ? std::optional<v37::Nat>(prior->kit.version) : std::nullopt,
        change.type == brand::BrandChange::Type::Restore,
        *kit,
        std::move(adoption),
        *fills,
        std::move(imp_r.value()),
    };
    if (auto a = brand::authorize_record(record, access); !a.is_ok()) return Ret::err(a.error());

    const GraphicGrant* base_grant = nullptr;
    for (const auto& g : h.grants) {
        if (g.actor == Actor::Workbench && g.project_id == state.policy.project_id && g.revision == base) {
            base_grant = &g;
            break;
        }
    }
    if (!base_grant) return Ret::err("DENIED");
    GraphicGrant grant = *base_grant;
    grant.revision = next.catalog.pin.project_rev;
    auto next_dig = next.digests(state.eu);
    if (!next_dig.is_ok()) return Ret::err(next_dig.error());
    grant.expected = std::move(next_dig.value());
    grant.pin = kaiwu::contracts::hash_canonical_value(
        kaiwu::base::Json::array({v37::to_json(state.policy.project_id), v37::to_json(next.catalog.pin)}));

    auto first_r = h.first();
    if (!first_r.is_ok()) return Ret::err(first_r.error());
    if (auto v = detail::verify_graphic_snapshot(
            next, state, access, grant, t.value(), first_r.value()); !v.is_ok()) {
        return Ret::err(v.error());
    }
    auto pref = brand::brand_key(record, next, state.eu);
    if (!pref.is_ok()) return Ret::err(pref.error());
    return Ret::ok(std::make_tuple(
        brand::BrandPreview{std::move(record), std::move(pref.value())},
        std::move(next),
        std::move(grant)));
}

v37::Result<brand::BrandPreview> Service::preview_brand(
    Actor actor,
    std::string_view id,
    v37::Rev base,
    const brand::BrandChange& change,
    const brand::BrandAuthority& authority) const {
    if (actor != Actor::Workbench) return v37::Result<brand::BrandPreview>::err("DENIED");
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<brand::BrandPreview>::err(opened.error());
    auto plan = brand_plan(opened.value().second, base, change, authority);
    if (!plan.is_ok()) return v37::Result<brand::BrandPreview>::err(plan.error());
    return v37::Result<brand::BrandPreview>::ok(std::move(std::get<0>(plan.value())));
}

v37::Result<v37::Reply> Service::install_brand(
    Actor actor,
    v37::Command cmd,
    const brand::BrandChange& change,
    const brand::BrandAuthority& authority) const {
    if (actor != Actor::Workbench ||
        cmd.action != v37::Action::Commit ||
        !cmd.approval_ref.has_value()) {
        return v37::Result<v37::Reply>::err("DENIED");
    }
    auto opened = open(cmd.project_id.value);
    if (!opened.is_ok()) return v37::Result<v37::Reply>::err(opened.error());
    auto& [tx, state] = opened.value();
    auto acc_r = state.policy.access_for(actor);
    if (!acc_r.is_ok()) return v37::Result<v37::Reply>::err(acc_r.error());
    const Access& access = *acc_r.value();
    if (!detail::contains_action(access.actions, v37::Action::Commit)) {
        return v37::Result<v37::Reply>::err("DENIED");
    }
    if (auto v = validate_head(state, access); !v.is_ok()) {
        return v37::Result<v37::Reply>::err(v.error());
    }

    for (const auto& ev : state.events) {
        if (ev.command.request_id == cmd.request_id) {
            if (!state.graphic.has_value()) return v37::Result<v37::Reply>::err("NEED_EVIDENCE");
            const auto& h = *state.graphic;
            auto bit = h.brands.find(cmd.payload_ref.value);
            if (ev.command != cmd || bit == h.brands.end() || !brand::record_matches(bit->second, change)) {
                return v37::Result<v37::Reply>::err("ID_REUSE");
            }
            auto t = now();
            if (!t.is_ok()) return v37::Result<v37::Reply>::err(t.error());
            if (auto r = h.retry(state, access, cmd, t.value()); !r.is_ok()) {
                return v37::Result<v37::Reply>::err(r.error());
            }
            return v37::Result<v37::Reply>::ok(ev.reply);
        }
    }

    bool id_reused = std::any_of(state.policy.approved.begin(), state.policy.approved.end(),
        [&](const v37::Command& c) {
            return c.request_id == cmd.request_id || c.approval_ref == cmd.approval_ref;
        }) || std::any_of(state.events.begin(), state.events.end(),
        [&](const Event& e) {
            return e.command.request_id == cmd.request_id || e.command.approval_ref == cmd.approval_ref;
        });
    if (id_reused) return v37::Result<v37::Reply>::err("ID_REUSE");

    auto plan_r = brand_plan(state, cmd.base_rev, change, authority);
    if (!plan_r.is_ok()) return v37::Result<v37::Reply>::err(plan_r.error());
    auto [preview, next, grant] = std::move(plan_r.value());
    if (preview.payload_ref != cmd.payload_ref) {
        return v37::Result<v37::Reply>::err("RECHECK_REQUIRED");
    }

    auto app_scope = detail::make_scope(
        state.policy.project_id.value,
        state.project.identity.revision.value,
        state.eu,
        [&](v37::Purpose p, std::string_view key) {
            return p == v37::Purpose::Approval &&
                   cmd.approval_ref.has_value() &&
                   cmd.approval_ref->value == key &&
                   authority.approved(cmd, preview);
        });
    if (auto v = v37::validate(cmd, app_scope); !v.is_ok()) {
        return v37::Result<v37::Reply>::err(v.error());
    }

    auto t_now = now();
    if (!t_now.is_ok()) return v37::Result<v37::Reply>::err(t_now.error());
    auto scope = detail::make_access_scope(state, access, cmd.base_rev.value);
    if (auto v = v37::validate(t_now.value(), scope); !v.is_ok()) {
        return v37::Result<v37::Reply>::err(v.error());
    }
    const auto& kit = preview.record.kit;
    std::string now_s = kaiwu::knowledge::detail::normalize_utc_instant(t_now.value().value);
    const auto& ret = preview.record.adoption.selection.asset.retention_until;
    if (now_s >= kaiwu::knowledge::detail::normalize_utc_instant(kit.expires_at.value) ||
        (ret.has_value() && now_s >= kaiwu::knowledge::detail::normalize_utc_instant(ret->value)) ||
        !authority.permits(scope, kit, preview.record.adoption)) {
        return v37::Result<v37::Reply>::err("RECHECK_REQUIRED");
    }

    if (!state.graphic.has_value()) return v37::Result<v37::Reply>::err("NEED_EVIDENCE");
    auto first_r = state.graphic->first();
    if (!first_r.is_ok()) return v37::Result<v37::Reply>::err(first_r.error());
    if (auto v = detail::verify_graphic_snapshot(
            next, state, access, grant, t_now.value(), first_r.value()); !v.is_ok()) {
        return v37::Result<v37::Reply>::err(v.error());
    }

    auto& h = *state.graphic;
    bool conflict = std::any_of(h.grants.begin(), h.grants.end(), [&](const GraphicGrant& g) {
        return g.actor == actor && g.revision == grant.revision;
    }) || h.pending.count(cmd.payload_ref.value) > 0;
    if (conflict) return v37::Result<v37::Reply>::err("RECHECK_REQUIRED");

    h.grants.push_back(std::move(grant));
    h.brands.emplace(cmd.payload_ref.value, std::move(preview.record));
    state.project = next.document.project;
    h.revisions.push_back(std::move(next));
    state.policy.approved.push_back(cmd);
    state.outbox.push_back(cmd.request_id);

    v37::Reply reply{
        cmd.request_id,
        state.project.identity.revision,
        v37::Status::Ok,
        "OK",
        {v37::Id{cmd.payload_ref.value}},
    };
    return state.publish_reply(*tx, actor, std::move(cmd), std::move(reply));
}

} // namespace kaiwu::project
