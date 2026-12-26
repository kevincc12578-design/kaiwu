#include "compiler/character_bundle.hpp"

#include <algorithm>
#include <cctype>
#include <unordered_set>

#include "base/fs_util.hpp"
#include "contracts/hash.hpp"

namespace kaiwu::compiler::character_bundle {

using namespace kaiwu::contracts::v37;
using kaiwu::base::Json;

std::string_view to_string(Channel c) {
    switch (c) {
        case Channel::LocalDemo: return "local-demo";
        case Channel::OfflineDelivery: return "offline-delivery";
    }
    return "local-demo";
}

std::string_view to_string(Route r) {
    switch (r) {
        case Route::Source: return "source";
        case Route::Static: return "static";
        case Route::Cubism: return "cubism";
    }
    return "source";
}

std::string_view to_string(Role r) {
    switch (r) {
        case Role::Source: return "source";
        case Role::Still: return "still";
        case Role::Captions: return "captions";
        case Role::Copy: return "copy";
        case Role::Performance: return "performance";
        case Role::Voice: return "voice";
        case Role::Material: return "material";
        case Role::Model: return "model";
        case Role::Texture: return "texture";
        case Role::Sound: return "sound";
        case Role::Sdk: return "sdk";
        case Role::Core: return "core";
    }
    return "source";
}

std::string_view role_usage(Role r) {
    switch (r) {
        case Role::Source: return "edit-export";
        case Role::Voice:
        case Role::Sound: return "play";
        case Role::Sdk:
        case Role::Core: return "run";
        case Role::Texture: return "render";
        default: return "display";
    }
}

std::optional<std::string_view> role_cubism_kind(Role r) {
    switch (r) {
        case Role::Model: return "model";
        case Role::Material: return "material";
        case Role::Texture: return "texture";
        case Role::Sound: return "voice";
        default: return std::nullopt;
    }
}

Json to_json(Channel c) { return Json(std::string(to_string(c))); }
Json to_json(Route r) { return Json(std::string(to_string(r))); }
Json to_json(Role r) { return Json(std::string(to_string(r))); }

Json to_json(const Item& v) {
    return Json::object({
        {"path", v.path},
        {"role", to_json(v.role)},
        {"sourceRef", kaiwu::contracts::v37::to_json(v.source_ref)},
        {"licenseRef", kaiwu::contracts::v37::to_json(v.license_ref)},
        {"sha256", kaiwu::contracts::v37::to_json(v.sha256)},
        {"bytes", kaiwu::contracts::v37::to_json(v.bytes)},
    });
}

Json to_json(const Manifest& v) {
    Json::Array arr;
    arr.reserve(v.files.size());
    for (const auto& f : v.files) arr.push_back(to_json(f));
    return Json::object({
        {"identity", kaiwu::contracts::v37::to_json(v.identity)},
        {"channel", to_json(v.channel)},
        {"recipient", kaiwu::contracts::v37::to_json(v.recipient)},
        {"route", to_json(v.route)},
        {"entry", v.entry},
        {"files", Json(std::move(arr))},
    });
}

namespace {

bool parse_channel(std::string_view s, Channel& out) {
    if (s == "local-demo") { out = Channel::LocalDemo; return true; }
    if (s == "offline-delivery") { out = Channel::OfflineDelivery; return true; }
    return false;
}

bool parse_route(std::string_view s, Route& out) {
    if (s == "source") { out = Route::Source; return true; }
    if (s == "static") { out = Route::Static; return true; }
    if (s == "cubism") { out = Route::Cubism; return true; }
    return false;
}

bool parse_role(std::string_view s, Role& out) {
    if (s == "source") { out = Role::Source; return true; }
    if (s == "still") { out = Role::Still; return true; }
    if (s == "captions") { out = Role::Captions; return true; }
    if (s == "copy") { out = Role::Copy; return true; }
    if (s == "performance") { out = Role::Performance; return true; }
    if (s == "voice") { out = Role::Voice; return true; }
    if (s == "material") { out = Role::Material; return true; }
    if (s == "model") { out = Role::Model; return true; }
    if (s == "texture") { out = Role::Texture; return true; }
    if (s == "sound") { out = Role::Sound; return true; }
    if (s == "sdk") { out = Role::Sdk; return true; }
    if (s == "core") { out = Role::Core; return true; }
    return false;
}

size_t utf8_char_count(std::string_view s) {
    size_t count = 0;
    for (unsigned char c : s) {
        if ((c & 0xC0) != 0x80) ++count;
    }
    return count;
}

bool has_control_cp(std::string_view s) {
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

bool valid_id(std::string_view s) {
    if (kaiwu::base::trim_ascii(s).empty()) return false;
    if (utf8_char_count(s) > 128) return false;
    if (s == "." || s == "..") return false;
    if (s.find('/') != std::string_view::npos ||
        s.find('\\') != std::string_view::npos ||
        s.find(':') != std::string_view::npos) {
        return false;
    }
    return !has_control_cp(s);
}

bool safe_path(std::string_view path) {
    if (path.size() > 240 || path.empty()) return false;
    size_t pos = 0;
    while (true) {
        auto slash = path.find('/', pos);
        std::string_view seg = (slash == std::string_view::npos)
                                   ? path.substr(pos)
                                   : path.substr(pos, slash - pos);
        if (seg.empty() || seg.back() == ' ' || seg.back() == '.') return false;
        auto dot = seg.find('.');
        std::string_view stem_raw = (dot == std::string_view::npos) ? seg : seg.substr(0, dot);
        std::string stem = kaiwu::base::trim_ascii(stem_raw);
        for (char& c : stem) c = static_cast<char>(std::toupper(static_cast<unsigned char>(c)));
        if (stem.empty()) return false;
        if (stem == "CON" || stem == "NUL" || stem == "PRN" || stem == "AUX") return false;
        for (std::string_view prefix : {"COM", "LPT"}) {
            if (kaiwu::base::starts_with(stem, prefix)) {
                std::string_view suf = std::string_view(stem).substr(prefix.size());
                if ((suf.size() == 1 && suf[0] >= '0' && suf[0] <= '9') ||
                    suf == "\xC2\xB9" || suf == "\xC2\xB2" || suf == "\xC2\xB3") {
                    return false;
                }
            }
        }
        // Check characters: ASCII alnum or " ._-" or non-ASCII UTF-8 letters/digits
        for (unsigned char c : seg) {
            if (c < 0x80) {
                if (!(std::isalnum(c) || c == ' ' || c == '.' || c == '_' || c == '-')) {
                    return false;
                }
            }
        }
        if (slash == std::string_view::npos) break;
        pos = slash + 1;
    }
    return true;
}

bool fits_route(Route route, const Item& item) {
    std::string_view p = item.path;
    if (route == Route::Source) {
        if (item.role != Role::Source || !kaiwu::base::starts_with(p, "source/")) return false;
        for (std::string_view ext : {".psd", ".cmo3", ".can3", ".svg", ".json"}) {
            if (kaiwu::base::ends_with(p, ext)) return true;
        }
        return false;
    }
    switch (item.role) {
        case Role::Still: return p == "standby.png";
        case Role::Captions: return p == "guide.vtt";
        case Role::Copy: return p == "product.txt";
        case Role::Performance: return p == "performance.json";
        case Role::Voice: return p == "guide.wav";
        case Role::Sdk: return route == Route::Cubism && p == "sdk/framework.js";
        case Role::Core: return route == Route::Cubism && p == "sdk/core.js";
        case Role::Source: return false;
        default: {
            if (route != Route::Cubism || !kaiwu::base::starts_with(p, "cast/")) return false;
            std::string lower = kaiwu::base::to_lower_ascii(p);
            return !kaiwu::base::ends_with(lower, ".psd") &&
                   !kaiwu::base::ends_with(lower, ".cmo3") &&
                   !kaiwu::base::ends_with(lower, ".can3");
        }
    }
}

Result<Item> item_from_json(const Json& j) {
    if (!j.is_object() || j.size() != 6) return Result<Item>::err("INVALID_WIRE");
    const auto* path = j.get("path");
    const auto* role = j.get("role");
    const auto* src = j.get("sourceRef");
    const auto* lic = j.get("licenseRef");
    const auto* sha = j.get("sha256");
    const auto* bytes = j.get("bytes");
    if (!path || !path->is_string() || !role || !role->is_string() ||
        !src || !lic || !sha || !bytes) {
        return Result<Item>::err("INVALID_WIRE");
    }
    Item item;
    item.path = path->as_string();
    if (!parse_role(role->as_string(), item.role)) return Result<Item>::err("INVALID_WIRE");
    auto r_src = from_wire_json<Id>(*src);
    auto r_lic = from_wire_json<Id>(*lic);
    auto r_sha = from_wire_json<Hash>(*sha);
    auto r_bytes = from_wire_json<Nat>(*bytes);
    if (!r_src.is_ok() || !r_lic.is_ok() || !r_sha.is_ok() || !r_bytes.is_ok()) {
        return Result<Item>::err("INVALID_WIRE");
    }
    item.source_ref = std::move(r_src.value());
    item.license_ref = std::move(r_lic.value());
    item.sha256 = std::move(r_sha.value());
    item.bytes = r_bytes.value();
    return Result<Item>::ok(std::move(item));
}

Result<Manifest> manifest_from_json(const Json& j) {
    if (!j.is_object() || j.size() != 6) return Result<Manifest>::err("INVALID_WIRE");
    const auto* id = j.get("identity");
    const auto* ch = j.get("channel");
    const auto* rec = j.get("recipient");
    const auto* rt = j.get("route");
    const auto* entry = j.get("entry");
    const auto* files = j.get("files");
    if (!id || !ch || !ch->is_string() || !rec || !rt || !rt->is_string() ||
        !entry || !entry->is_string() || !files || !files->is_array()) {
        return Result<Manifest>::err("INVALID_WIRE");
    }
    Manifest m;
    auto r_id = from_wire_json<Identity>(*id);
    auto r_rec = from_wire_json<Id>(*rec);
    if (!r_id.is_ok() || !r_rec.is_ok()) return Result<Manifest>::err("INVALID_WIRE");
    m.identity = std::move(r_id.value());
    m.recipient = std::move(r_rec.value());
    if (!parse_channel(ch->as_string(), m.channel) || !parse_route(rt->as_string(), m.route)) {
        return Result<Manifest>::err("INVALID_WIRE");
    }
    m.entry = entry->as_string();
    m.files.reserve(files->size());
    for (const auto& item_j : files->as_array()) {
        auto r_item = item_from_json(item_j);
        if (!r_item.is_ok()) return Result<Manifest>::err("INVALID_WIRE");
        m.files.push_back(std::move(r_item.value()));
    }
    return Result<Manifest>::ok(std::move(m));
}

} // namespace

Result<void> Review::permit(const Item& item) const {
    if (!resolve) return Result<void>::err("DENIED");
    auto grant_r = resolve(item.path);
    if (!grant_r.is_ok()) return Result<void>::err(grant_r.error());
    const auto& grant = grant_r.value();
    if (grant.item != item || grant.usage != role_usage(item.role) ||
        !valid_id(grant.review_ref.value)) {
        return Result<void>::err("DENIED");
    }
    auto now = std::chrono::system_clock::now();
    if (now < grant.valid_from || now >= grant.valid_to) {
        return Result<void>::err("RECHECK_REQUIRED");
    }
    return Result<void>::ok();
}

Result<Manifest> Manifest::verify(
    const uint8_t* raw,
    size_t raw_len,
    const Review& review,
    const Store& store) {
    if (!raw || raw_len > (2u << 20) ||
        kaiwu::contracts::sha256_hex(raw, raw_len) != review.manifest_sha256) {
        return Result<Manifest>::err("RECHECK_REQUIRED");
    }
    std::string_view raw_sv(reinterpret_cast<const char*>(raw), raw_len);
    auto parsed = kaiwu::base::try_parse_json(raw_sv);
    if (!parsed.has_value()) return Result<Manifest>::err("INVALID_WIRE");
    auto r_m = manifest_from_json(*parsed);
    if (!r_m.is_ok()) return Result<Manifest>::err("INVALID_WIRE");
    Manifest m = std::move(r_m.value());

    std::string canonical = kaiwu::contracts::canonical_json(to_json(m));
    bool hex_root = m.identity.input_root.value.size() == 64 &&
                    std::all_of(m.identity.input_root.value.begin(),
                                m.identity.input_root.value.end(),
                                [](char c) { return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'); });
    if (canonical != raw_sv ||
        !valid_id(m.identity.project_id.value) ||
        !valid_id(m.recipient.value) ||
        m.identity.revision.value > 9007199254740991ULL ||
        !hex_root ||
        m.files.empty() ||
        m.files.size() > 4096) {
        return Result<Manifest>::err("INVALID_WIRE");
    }
    if (!review.identity || m.identity != *review.identity) {
        return Result<Manifest>::err("STALE_BASE");
    }
    if (m.channel != review.channel || m.route != review.route ||
        m.recipient.value != review.recipient) {
        return Result<Manifest>::err("DENIED");
    }

    std::unordered_set<std::string> seen;
    size_t total_size = 0;
    for (const auto& f : m.files) {
        if (!safe_path(f.path) || !valid_id(f.source_ref.value) ||
            !valid_id(f.license_ref.value) || !fits_route(m.route, f)) {
            return Result<Manifest>::err("DENIED");
        }
        if (!seen.insert(kaiwu::base::to_lower_ascii(f.path)).second) {
            return Result<Manifest>::err("ID_REUSE");
        }
        if (auto p = review.permit(f); !p.is_ok()) {
            return Result<Manifest>::err(p.error());
        }
        auto dit = store.find(f.sha256.value);
        if (dit == store.end()) return Result<Manifest>::err("NEED_EVIDENCE");
        const auto& data = dit->second;
        if (std::numeric_limits<size_t>::max() - total_size < data.size()) {
            return Result<Manifest>::err("MEDIA_LIMIT");
        }
        total_size += data.size();
        if (total_size > (1u << 30)) return Result<Manifest>::err("MEDIA_LIMIT");
        if (data.empty() || static_cast<uint64_t>(data.size()) != f.bytes.value ||
            kaiwu::contracts::sha256_hex(data) != f.sha256.value) {
            return Result<Manifest>::err("NEED_EVIDENCE");
        }
    }

    auto has_role = [&](Role r) {
        return std::any_of(m.files.begin(), m.files.end(), [&](const Item& f) { return f.role == r; });
    };
    bool complete = false;
    switch (m.route) {
        case Route::Source:
            complete = std::any_of(m.files.begin(), m.files.end(), [&](const Item& f) {
                if (f.path != m.entry) return false;
                for (std::string_view ext : {".psd", ".cmo3", ".can3", ".svg"}) {
                    if (kaiwu::base::ends_with(f.path, ext)) return true;
                }
                return false;
            });
            break;
        case Route::Static:
            complete = (m.entry == "index.html");
            break;
        case Route::Cubism:
            complete = kaiwu::base::ends_with(m.entry, ".model3.json") &&
                       std::any_of(m.files.begin(), m.files.end(), [&](const Item& f) {
                           return f.path == m.entry && f.role == Role::Material;
                       }) &&
                       has_role(Role::Model) && has_role(Role::Texture) &&
                       has_role(Role::Sdk) && has_role(Role::Core);
            break;
    }
    if (!complete ||
        (m.route != Route::Source &&
         !(has_role(Role::Still) && has_role(Role::Captions) &&
           has_role(Role::Copy) && has_role(Role::Performance)))) {
        return Result<Manifest>::err("NEED_EVIDENCE");
    }
    return Result<Manifest>::ok(std::move(m));
}

} // namespace kaiwu::compiler::character_bundle
