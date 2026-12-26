#include "kernel/operators.hpp"
#include "kernel/model.hpp"

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstring>
#include <set>
#include <unordered_map>
#include <unordered_set>

namespace kaiwu::kernel::brand_migrate {

using namespace kaiwu::contracts::v37;
using kaiwu::base::Json;

namespace {

bool is_hex_color(std::string_view s) {
    if (s.size() != 7 || s[0] != '#') return false;
    for (size_t i = 1; i < 7; ++i) {
        unsigned char c = static_cast<unsigned char>(s[i]);
        if (!std::isxdigit(c)) return false;
    }
    return true;
}

bool iequals_ascii(std::string_view a, std::string_view b) {
    if (a.size() != b.size()) return false;
    for (size_t i = 0; i < a.size(); ++i) {
        if (std::tolower(static_cast<unsigned char>(a[i])) !=
            std::tolower(static_cast<unsigned char>(b[i]))) {
            return false;
        }
    }
    return true;
}

size_t utf16_count(std::string_view s) {
    size_t n = 0;
    size_t i = 0;
    while (i < s.size()) {
        unsigned char c = static_cast<unsigned char>(s[i]);
        if (c < 0x80) { ++n; ++i; }
        else if ((c & 0xE0) == 0xC0) { ++n; i += 2; }
        else if ((c & 0xF0) == 0xE0) { ++n; i += 3; }
        else if ((c & 0xF8) == 0xF0) { n += 2; i += 4; }
        else { ++n; ++i; }
    }
    return n;
}

bool has_control_char(std::string_view s) {
    size_t i = 0;
    while (i < s.size()) {
        unsigned char b0 = static_cast<unsigned char>(s[i]);
        if (b0 < 0x80) {
            if (b0 <= 0x1F || b0 == 0x7F) return true;
            ++i;
        } else if ((b0 & 0xE0) == 0xC0 && i + 1 < s.size()) {
            uint32_t cp = ((b0 & 0x1Fu) << 6) | (static_cast<unsigned char>(s[i + 1]) & 0x3Fu);
            if (cp >= 0x80 && cp <= 0x9F) return true;
            i += 2;
        } else if ((b0 & 0xF0) == 0xE0 && i + 2 < s.size()) {
            i += 3;
        } else if ((b0 & 0xF8) == 0xF0 && i + 3 < s.size()) {
            i += 4;
        } else {
            ++i;
        }
    }
    return false;
}

bool is_trimmed(std::string_view s) {
    if (s.empty()) return true;
    unsigned char first = static_cast<unsigned char>(s.front());
    unsigned char last = static_cast<unsigned char>(s.back());
    return !std::isspace(first) && !std::isspace(last);
}

bool is_valid_utf8(const uint8_t* data, size_t len) {
    size_t i = 0;
    while (i < len) {
        uint8_t b0 = data[i];
        if (b0 < 0x80) {
            ++i;
        } else if ((b0 & 0xE0) == 0xC0) {
            if (i + 1 >= len || (data[i + 1] & 0xC0) != 0x80) return false;
            uint32_t cp = ((b0 & 0x1Fu) << 6) | (data[i + 1] & 0x3Fu);
            if (cp < 0x80) return false;
            i += 2;
        } else if ((b0 & 0xF0) == 0xE0) {
            if (i + 2 >= len || (data[i + 1] & 0xC0) != 0x80 || (data[i + 2] & 0xC0) != 0x80) return false;
            uint32_t cp = ((b0 & 0x0Fu) << 12) | ((data[i + 1] & 0x3Fu) << 6) | (data[i + 2] & 0x3Fu);
            if (cp < 0x800 || (cp >= 0xD800 && cp <= 0xDFFF)) return false;
            i += 3;
        } else if ((b0 & 0xF8) == 0xF0) {
            if (i + 3 >= len || (data[i + 1] & 0xC0) != 0x80 || (data[i + 2] & 0xC0) != 0x80 ||
                (data[i + 3] & 0xC0) != 0x80) return false;
            uint32_t cp = ((b0 & 0x07u) << 18) | ((data[i + 1] & 0x3Fu) << 12) |
                          ((data[i + 2] & 0x3Fu) << 6) | (data[i + 3] & 0x3Fu);
            if (cp < 0x10000 || cp > 0x10FFFF) return false;
            i += 4;
        } else {
            return false;
        }
    }
    return true;
}

uint32_t read_be32(const uint8_t* p) {
    return (static_cast<uint32_t>(p[0]) << 24) |
           (static_cast<uint32_t>(p[1]) << 16) |
           (static_cast<uint32_t>(p[2]) << 8) |
           static_cast<uint32_t>(p[3]);
}

Result<std::vector<uint8_t>> path_color(
    const std::vector<uint8_t>& bytes,
    std::optional<std::string_view> prior,
    std::string_view primary) {
    if (!is_valid_utf8(bytes.data(), bytes.size())) {
        return Result<std::vector<uint8_t>>::err("UNSUPPORTED_PAYLOAD");
    }
    std::string_view raw(reinterpret_cast<const char*>(bytes.data()), bytes.size());
    auto check = [&](std::string_view s) -> Result<void> {
        if (prior.has_value() && !iequals_ascii(s, *prior)) {
            return Result<void>::err("LOCAL_OVERRIDE");
        }
        return Result<void>::ok();
    };
    if (is_hex_color(raw)) {
        if (auto r = check(raw); !r.is_ok()) return Result<std::vector<uint8_t>>::err(r.error());
        return Result<std::vector<uint8_t>>::ok(
            std::vector<uint8_t>(primary.begin(), primary.end()));
    }
    Json path;
    try {
        path = kaiwu::contracts::parse_canonical_json(raw);
    } catch (...) {
        return Result<std::vector<uint8_t>>::err("UNSUPPORTED_PAYLOAD");
    }
    if (!path.is_object() ||
        kaiwu::contracts::canonical_json(path) != raw ||
        path.size() != 8) {
        return Result<std::vector<uint8_t>>::err("UNSUPPORTED_PAYLOAD");
    }
    const auto* ver = path.get("version");
    const auto* kind = path.get("kind");
    const auto* shape = path.get("shape");
    const auto* w = path.get("width");
    const auto* h = path.get("height");
    const auto* stroke = path.get("stroke");
    const auto* stroke_w = path.get("strokeWidth");
    const auto* fill = path.get("fill");
    if (!ver || !ver->is_number() || ver->double_or(-1.0) != 1.0 ||
        !kind || kind->try_string() != "path" ||
        !shape || !shape->is_string() ||
        (shape->as_string() != "rect" && shape->as_string() != "ellipse" &&
         shape->as_string() != "triangle") ||
        !w || !w->try_double().has_value() || *w->try_double() <= 0.0 ||
        !h || !h->try_double().has_value() || *h->try_double() <= 0.0 ||
        !stroke || !stroke->is_string() ||
        (stroke->as_string() != "none" && !is_hex_color(stroke->as_string())) ||
        !stroke_w || !stroke_w->try_double().has_value() || *stroke_w->try_double() < 0.0 ||
        !fill || !fill->is_string() || !is_hex_color(fill->as_string())) {
        return Result<std::vector<uint8_t>>::err("UNSUPPORTED_PAYLOAD");
    }
    if (auto r = check(fill->as_string()); !r.is_ok()) {
        return Result<std::vector<uint8_t>>::err(r.error());
    }
    path["fill"] = std::string(primary);
    std::string encoded = kaiwu::contracts::canonical_json(path);
    return Result<std::vector<uint8_t>>::ok(
        std::vector<uint8_t>(encoded.begin(), encoded.end()));
}

} // namespace

Result<void> BrandVersion::check(
    const Scope& scope,
    const Adoption& adoption,
    const uint8_t* png_bytes,
    size_t png_len,
    const Time& now_time) const {
    for (const Id* id_ptr : {&id, &project_id, &logo_id, &license_ref, &logo_license_ref,
                             &adoption.approval_ref, &adoption.selection.request_id}) {
        if (auto r = validate(*id_ptr, scope); !r.is_ok()) return r;
    }
    for (const std::string* text : {&name, &font, &usage}) {
        if (text->empty() || !is_trimmed(*text) || utf16_count(*text) > 256 ||
            has_control_char(*text)) {
            return Result<void>::err("INVALID_TEXT");
        }
    }
    if (auto r = validate(base_rev, scope); !r.is_ok()) return r;
    if (auto r = validate(version, scope); !r.is_ok()) return r;
    if (version.value == 0 || !is_hex_color(primary) ||
        !std::isfinite(min_width_px) || min_width_px <= 0.0 ||
        min_width_px > 9007199254740991.0 ||
        !std::isfinite(clear_space_px) || clear_space_px <= 0.0 ||
        clear_space_px > 9007199254740991.0) {
        return Result<void>::err("INVALID_BRAND");
    }
    if (auto r = validate(expires_at, scope); !r.is_ok()) return r;
    if (auto r = validate(now_time, scope); !r.is_ok()) return r;
    const Selection& s = adoption.selection;
    const Asset& a = s.asset;
    if (auto r = validate(a, scope); !r.is_ok()) return r;
    if (project_id.value != scope.project_id || s.project_id != project_id ||
        !scope.authorize || !scope.authorize(Purpose::License, license_ref.value) ||
        a.scope.empty()) {
        return Result<void>::err("DENIED");
    }
    for (const auto& sc : a.scope) {
        if (!scope.authorize(Purpose::Permission, sc.value)) {
            return Result<void>::err("DENIED");
        }
    }
    if (base_rev.value > scope.revision || s.base_rev > base_rev) {
        return Result<void>::err("STALE_BASE");
    }
    auto t = detail::parse_rfc3339_utc_us(now_time.value);
    auto exp = detail::parse_rfc3339_utc_us(expires_at.value);
    if (!t.has_value() || !exp.has_value()) {
        return Result<void>::err("INVALID_WIRE");
    }
    if (*t >= *exp) {
        return Result<void>::err("RECHECK_REQUIRED");
    }
    if (a.retention_until.has_value()) {
        auto until = detail::parse_rfc3339_utc_us(a.retention_until->value);
        if (!until.has_value()) return Result<void>::err("INVALID_WIRE");
        if (*t >= *until) return Result<void>::err("RECHECK_REQUIRED");
    }
    static constexpr uint8_t kPngIhdr[16] = {
        0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n',
        0x00, 0x00, 0x00, 0x0D, 'I', 'H', 'D', 'R',
    };
    std::string computed_asset_digest;
    try {
        computed_asset_digest = kaiwu::contracts::hash_canonical_value(kaiwu::contracts::v37::to_json(a));
    } catch (...) {
        return Result<void>::err("INVALID_WIRE");
    }
    if (a.id != logo_id ||
        a.license_ref != logo_license_ref ||
        a.mime != "image/png" ||
        a.sha256 != logo_hash ||
        a.bytes.value != static_cast<uint64_t>(png_len) ||
        kaiwu::contracts::sha256_hex(png_bytes, png_len) != a.sha256.value ||
        computed_asset_digest != ("sha256:" + asset_digest.value) ||
        logo_width.value != static_cast<uint64_t>(s.width) ||
        logo_height.value != static_cast<uint64_t>(s.height) ||
        s.width == 0 || s.height == 0 ||
        png_len < 24 ||
        std::memcmp(png_bytes, kPngIhdr, 16) != 0 ||
        read_be32(png_bytes + 16) != s.width ||
        read_be32(png_bytes + 20) != s.height) {
        return Result<void>::err("LOGO_CHANGED");
    }
    return Result<void>::ok();
}

Json to_json(const BrandVersion& v) {
    return Json::object({
        {"id", kaiwu::contracts::v37::to_json(v.id)},
        {"name", v.name},
        {"logoId", kaiwu::contracts::v37::to_json(v.logo_id)},
        {"logoHash", kaiwu::contracts::v37::to_json(v.logo_hash)},
        {"minWidthPx", v.min_width_px},
        {"clearSpacePx", v.clear_space_px},
        {"primary", v.primary},
        {"font", v.font},
        {"licenseRef", kaiwu::contracts::v37::to_json(v.license_ref)},
        {"usage", v.usage},
        {"expiresAt", kaiwu::contracts::v37::to_json(v.expires_at)},
        {"version", kaiwu::contracts::v37::to_json(v.version)},
        {"projectId", kaiwu::contracts::v37::to_json(v.project_id)},
        {"baseRev", kaiwu::contracts::v37::to_json(v.base_rev)},
        {"logoLicenseRef", kaiwu::contracts::v37::to_json(v.logo_license_ref)},
        {"logoWidth", kaiwu::contracts::v37::to_json(v.logo_width)},
        {"logoHeight", kaiwu::contracts::v37::to_json(v.logo_height)},
        {"assetDigest", kaiwu::contracts::v37::to_json(v.asset_digest)},
    });
}

Json to_json(const Selection& v) {
    Json obj = Json::object({
        {"projectId", kaiwu::contracts::v37::to_json(v.project_id)},
        {"baseRev", kaiwu::contracts::v37::to_json(v.base_rev)},
        {"requestId", kaiwu::contracts::v37::to_json(v.request_id)},
        {"asset", kaiwu::contracts::v37::to_json(v.asset)},
        {"width", static_cast<uint64_t>(v.width)},
        {"height", static_cast<uint64_t>(v.height)},
    });
    if (v.replaces.has_value()) {
        obj["replaces"] = kaiwu::contracts::v37::to_json(*v.replaces);
    }
    return obj;
}

Json to_json(const Adoption& v) {
    return Json::object({
        {"selection", to_json(v.selection)},
        {"approvalRef", kaiwu::contracts::v37::to_json(v.approval_ref)},
    });
}

Json to_json(const Impact& v) {
    return Json::object({
        {"boardId", kaiwu::contracts::v37::to_json(v.board_id)},
        {"layerId", kaiwu::contracts::v37::to_json(v.layer_id)},
        {"before", kaiwu::contracts::v37::to_json(v.before)},
        {"after", kaiwu::contracts::v37::to_json(v.after)},
        {"reason", v.reason},
    });
}

Result<BrandVersion> brand_version_from_json(const Json& j) {
    if (!j.is_object() || j.size() != 18) return Result<BrandVersion>::err("INVALID_WIRE");
    BrandVersion v;
    auto req_id = [&](std::string_view k, Id& out) -> bool {
        const auto* p = j.get(k);
        if (!p) return false;
        auto r = from_wire_json<Id>(*p);
        if (!r.is_ok()) return false;
        out = std::move(r.value());
        return true;
    };
    auto req_hash = [&](std::string_view k, Hash& out) -> bool {
        const auto* p = j.get(k);
        if (!p) return false;
        auto r = from_wire_json<Hash>(*p);
        if (!r.is_ok()) return false;
        out = std::move(r.value());
        return true;
    };
    auto req_nat = [&](std::string_view k, Nat& out) -> bool {
        const auto* p = j.get(k);
        if (!p) return false;
        auto r = from_wire_json<Nat>(*p);
        if (!r.is_ok()) return false;
        out = r.value();
        return true;
    };
    auto req_str = [&](std::string_view k, std::string& out) -> bool {
        const auto* p = j.get(k);
        if (!p || !p->is_string()) return false;
        out = p->as_string();
        return true;
    };
    auto req_dbl = [&](std::string_view k, double& out) -> bool {
        const auto* p = j.get(k);
        if (!p || !p->try_double().has_value()) return false;
        out = *p->try_double();
        return true;
    };
    if (!req_id("id", v.id) || !req_str("name", v.name) ||
        !req_id("logoId", v.logo_id) || !req_hash("logoHash", v.logo_hash) ||
        !req_dbl("minWidthPx", v.min_width_px) || !req_dbl("clearSpacePx", v.clear_space_px) ||
        !req_str("primary", v.primary) || !req_str("font", v.font) ||
        !req_id("licenseRef", v.license_ref) || !req_str("usage", v.usage) ||
        !req_nat("version", v.version) || !req_id("projectId", v.project_id) ||
        !req_nat("baseRev", v.base_rev) || !req_id("logoLicenseRef", v.logo_license_ref) ||
        !req_nat("logoWidth", v.logo_width) || !req_nat("logoHeight", v.logo_height) ||
        !req_hash("assetDigest", v.asset_digest)) {
        return Result<BrandVersion>::err("INVALID_WIRE");
    }
    const auto* exp = j.get("expiresAt");
    if (!exp) return Result<BrandVersion>::err("INVALID_WIRE");
    auto exp_r = from_wire_json<Time>(*exp);
    if (!exp_r.is_ok()) return Result<BrandVersion>::err("INVALID_WIRE");
    v.expires_at = std::move(exp_r.value());
    return Result<BrandVersion>::ok(std::move(v));
}

Result<Selection> selection_from_json(const Json& j) {
    if (!j.is_object()) return Result<Selection>::err("INVALID_WIRE");
    size_t expected = j.contains("replaces") ? 7 : 6;
    if (j.size() != expected) return Result<Selection>::err("INVALID_WIRE");
    Selection s;
    const auto* pid = j.get("projectId");
    const auto* brev = j.get("baseRev");
    const auto* req = j.get("requestId");
    const auto* ast = j.get("asset");
    const auto* w = j.get("width");
    const auto* h = j.get("height");
    if (!pid || !brev || !req || !ast || !w || !h) return Result<Selection>::err("INVALID_WIRE");
    auto r_pid = from_wire_json<Id>(*pid);
    auto r_brev = from_wire_json<Rev>(*brev);
    auto r_req = from_wire_json<Id>(*req);
    auto r_ast = from_wire_json<Asset>(*ast);
    auto wu = w->try_uint64();
    auto hu = h->try_uint64();
    if (!r_pid.is_ok() || !r_brev.is_ok() || !r_req.is_ok() || !r_ast.is_ok() ||
        !wu.has_value() || !hu.has_value() || *wu > UINT32_MAX || *hu > UINT32_MAX) {
        return Result<Selection>::err("INVALID_WIRE");
    }
    s.project_id = std::move(r_pid.value());
    s.base_rev = r_brev.value();
    s.request_id = std::move(r_req.value());
    s.asset = std::move(r_ast.value());
    s.width = static_cast<uint32_t>(*wu);
    s.height = static_cast<uint32_t>(*hu);
    if (const auto* rep = j.get("replaces"); rep && !rep->is_null()) {
        auto r_rep = from_wire_json<Id>(*rep);
        if (!r_rep.is_ok()) return Result<Selection>::err("INVALID_WIRE");
        s.replaces = std::move(r_rep.value());
    }
    return Result<Selection>::ok(std::move(s));
}

Result<Adoption> adoption_from_json(const Json& j) {
    if (!j.is_object() || j.size() != 2) return Result<Adoption>::err("INVALID_WIRE");
    const auto* sel = j.get("selection");
    const auto* app = j.get("approvalRef");
    if (!sel || !app) return Result<Adoption>::err("INVALID_WIRE");
    auto r_sel = selection_from_json(*sel);
    auto r_app = from_wire_json<Id>(*app);
    if (!r_sel.is_ok() || !r_app.is_ok()) return Result<Adoption>::err("INVALID_WIRE");
    return Result<Adoption>::ok(Adoption{std::move(r_sel.value()), std::move(r_app.value())});
}

Result<Impact> impact_from_json(const Json& j) {
    if (!j.is_object() || j.size() != 5) return Result<Impact>::err("INVALID_WIRE");
    const auto* bid = j.get("boardId");
    const auto* lid = j.get("layerId");
    const auto* bef = j.get("before");
    const auto* aft = j.get("after");
    const auto* rsn = j.get("reason");
    if (!bid || !lid || !bef || !aft || !rsn || !rsn->is_string()) {
        return Result<Impact>::err("INVALID_WIRE");
    }
    auto r_bid = from_wire_json<Id>(*bid);
    auto r_lid = from_wire_json<Id>(*lid);
    auto r_bef = from_wire_json<Hash>(*bef);
    auto r_aft = from_wire_json<Hash>(*aft);
    if (!r_bid.is_ok() || !r_lid.is_ok() || !r_bef.is_ok() || !r_aft.is_ok()) {
        return Result<Impact>::err("INVALID_WIRE");
    }
    return Result<Impact>::ok(Impact{
        std::move(r_bid.value()),
        std::move(r_lid.value()),
        std::move(r_bef.value()),
        std::move(r_aft.value()),
        rsn->as_string(),
    });
}

Result<std::vector<Impact>> migrate(
    Project& project,
    std::map<std::string, std::vector<uint8_t>>& payloads,
    const Scope& scope,
    const std::vector<Id>& bindings,
    std::optional<PriorBrand> prior,
    const BrandVersion& target) {
    if (auto r = validate(project, scope); !r.is_ok()) {
        return Result<std::vector<Impact>>::err(r.error());
    }
    if (!scope.eu) return Result<std::vector<Impact>>::err("INVALID_EU");

    const BrandVersion* previous = (prior.has_value()) ? prior->kit : nullptr;
    std::set<Id> overrides;
    if (prior.has_value() && prior->impacts) {
        for (const auto& imp : *prior->impacts) {
            if (imp.reason == "LOCAL_OVERRIDE") overrides.insert(imp.layer_id);
        }
    }
    std::map<Id, size_t> by_id;
    for (size_t i = 0; i < project.layers.size(); ++i) {
        by_id[project.layers[i].id] = i;
    }
    std::set<Id> unique_bindings(bindings.begin(), bindings.end());
    if (unique_bindings.size() != bindings.size()) {
        return Result<std::vector<Impact>>::err("INVALID_BINDING");
    }
    for (const auto& id : bindings) {
        if (by_id.find(id) == by_id.end()) {
            return Result<std::vector<Impact>>::err("INVALID_BINDING");
        }
    }

    std::unordered_map<std::string_view, const kaiwu::contracts::EUContractNode*> nodes;
    for (const auto& n : scope.eu->nodes) nodes[n.id] = &n;

    auto parent_idx = [&](size_t i) -> std::optional<size_t> {
        const auto& pid = project.layers[i].parent_id;
        if (!pid.has_value()) return std::nullopt;
        return by_id.at(*pid);
    };

    std::unordered_set<size_t> locked;
    std::unordered_set<size_t> protected_ancestors;
    for (size_t i = 0; i < project.layers.size(); ++i) {
        const auto& l = project.layers[i];
        const std::string* cursor = &l.eu_id.value;
        while (cursor) {
            auto nit = nodes.find(*cursor);
            if (nit == nodes.end()) return Result<std::vector<Impact>>::err("INVALID_EU");
            const auto* node = nit->second;
            if (node->mutable_policy == kaiwu::contracts::Mutability::Locked || l.locked) {
                locked.insert(i);
                auto up = parent_idx(i);
                while (up.has_value()) {
                    if (!protected_ancestors.insert(*up).second) break;
                    up = parent_idx(*up);
                }
                break;
            }
            cursor = node->parent_id.has_value() ? &(*node->parent_id) : nullptr;
        }
    }

    std::vector<Impact> impacts;
    struct PendingChange {
        size_t index;
        Hash key;
        std::vector<uint8_t> bytes;
    };
    std::vector<PendingChange> changes;

    for (size_t i = 0; i < project.layers.size(); ++i) {
        const auto& l = project.layers[i];
        bool fill = unique_bindings.find(l.id) != unique_bindings.end();
        bool logo = std::find(l.asset_ids.begin(), l.asset_ids.end(), target.logo_id) != l.asset_ids.end() ||
                    (previous && std::find(l.asset_ids.begin(), l.asset_ids.end(), previous->logo_id) !=
                                     l.asset_ids.end()) ||
                    l.id.value == "brand.mark";
        bool font = l.kind == LayerKind::Text && (!previous || previous->font != target.font);
        if (!fill && !logo && !font) continue;

        bool blocked = protected_ancestors.find(i) != protected_ancestors.end();
        std::optional<size_t> cursor = i;
        while (cursor.has_value()) {
            blocked = blocked || (locked.find(*cursor) != locked.end()) ||
                      !project.layers[*cursor].visible;
            cursor = parent_idx(*cursor);
        }
        Hash after = l.payload_ref;
        std::string reason;
        if (overrides.find(l.id) != overrides.end()) {
            reason = "LOCAL_OVERRIDE";
        } else if (blocked) {
            reason = "LOCKED_TARGET";
        } else if (logo) {
            reason = "PRESERVE_LOGO";
        } else if (font) {
            reason = "FONT_REVIEW";
        } else if (l.kind != LayerKind::Path || !l.asset_ids.empty() || !l.business_refs.empty()) {
            reason = "UNSUPPORTED_PAYLOAD";
        } else {
            auto pit = payloads.find(l.payload_ref.value);
            if (pit == payloads.end()) return Result<std::vector<Impact>>::err("NEED_EVIDENCE");
            const auto& bytes = pit->second;
            if (kaiwu::contracts::sha256_hex(bytes) != l.payload_ref.value) {
                return Result<std::vector<Impact>>::err("RECHECK_REQUIRED");
            }
            std::optional<std::string_view> prev_primary =
                previous ? std::optional<std::string_view>(previous->primary) : std::nullopt;
            auto res = path_color(bytes, prev_primary, target.primary);
            if (res.is_ok()) {
                if (res.value() == bytes) {
                    reason = "UNCHANGED";
                } else {
                    after = Hash{kaiwu::contracts::sha256_hex(res.value())};
                    changes.push_back(PendingChange{i, after, std::move(res.value())});
                    reason = "PRIMARY";
                }
            } else {
                reason = res.error();
            }
        }
        impacts.push_back(Impact{
            l.board_id,
            l.id,
            l.payload_ref,
            std::move(after),
            std::move(reason),
        });
    }

    for (auto& ch : changes) {
        payloads[ch.key.value] = std::move(ch.bytes);
        project.layers[ch.index].payload_ref = std::move(ch.key);
    }
    std::unordered_set<std::string_view> live_refs;
    for (const auto& l : project.layers) live_refs.insert(l.payload_ref.value);
    for (auto it = payloads.begin(); it != payloads.end(); ) {
        if (live_refs.find(it->first) == live_refs.end()) {
            it = payloads.erase(it);
        } else {
            ++it;
        }
    }
    return Result<std::vector<Impact>>::ok(std::move(impacts));
}

} // namespace kaiwu::kernel::brand_migrate
