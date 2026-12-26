#include "server/security.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"

#include <algorithm>
#include <array>
#include <cstdint>
#include <filesystem>
#include <limits>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>

namespace kaiwu::server {
namespace {

bool is_ascii_hex(char c) {
    return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
}

int hex_val(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

bool is_valid_utf8(std::string_view s) {
    size_t i = 0;
    const size_t n = s.size();
    while (i < n) {
        unsigned char c = static_cast<unsigned char>(s[i]);
        if (c < 0x80) {
            ++i;
        } else if ((c & 0xE0) == 0xC0) {
            if (i + 1 >= n) return false;
            unsigned char c1 = static_cast<unsigned char>(s[i + 1]);
            if ((c1 & 0xC0) != 0x80) return false;
            uint32_t cp = ((c & 0x1Fu) << 6) | (c1 & 0x3Fu);
            if (cp < 0x80) return false;
            i += 2;
        } else if ((c & 0xF0) == 0xE0) {
            if (i + 2 >= n) return false;
            unsigned char c1 = static_cast<unsigned char>(s[i + 1]);
            unsigned char c2 = static_cast<unsigned char>(s[i + 2]);
            if ((c1 & 0xC0) != 0x80 || (c2 & 0xC0) != 0x80) return false;
            uint32_t cp = ((c & 0x0Fu) << 12) | ((c1 & 0x3Fu) << 6) | (c2 & 0x3Fu);
            if (cp < 0x800 || (cp >= 0xD800 && cp <= 0xDFFF)) return false;
            i += 3;
        } else if ((c & 0xF8) == 0xF0) {
            if (i + 3 >= n) return false;
            unsigned char c1 = static_cast<unsigned char>(s[i + 1]);
            unsigned char c2 = static_cast<unsigned char>(s[i + 2]);
            unsigned char c3 = static_cast<unsigned char>(s[i + 3]);
            if ((c1 & 0xC0) != 0x80 || (c2 & 0xC0) != 0x80 || (c3 & 0xC0) != 0x80) return false;
            uint32_t cp = ((c & 0x07u) << 18) | ((c1 & 0x3Fu) << 12) | ((c2 & 0x3Fu) << 6) | (c3 & 0x3Fu);
            if (cp < 0x10000 || cp > 0x10FFFF) return false;
            i += 4;
        } else {
            return false;
        }
    }
    return true;
}

std::string inject_meta_single(std::string_view html, std::string_view name, std::string_view value) {
    std::string safe_value;
    safe_value.reserve(value.size());
    for (char c : value) {
        switch (c) {
            case '&': safe_value += "&amp;"; break;
            case '"': safe_value += "&quot;"; break;
            case '\'': safe_value += "&#39;"; break;
            case '<': safe_value += "&lt;"; break;
            case '>': safe_value += "&gt;"; break;
            default: safe_value.push_back(c); break;
        }
    }
    std::string tag = "<meta name=\"" + std::string(name) + "\" content=\"" + safe_value + "\" />";
    std::string lower = kaiwu::base::to_lower_ascii(html);
    std::string name_attr = "name=\"" + kaiwu::base::to_lower_ascii(name) + "\"";

    size_t pos = 0;
    while ((pos = lower.find("<meta", pos)) != std::string::npos) {
        size_t after = pos + 5;
        if (after < lower.size() &&
            (lower[after] == ' ' || lower[after] == '\t' || lower[after] == '\r' ||
             lower[after] == '\n' || lower[after] == '\f')) {
            size_t attr_start = after;
            while (attr_start < lower.size() &&
                   (lower[attr_start] == ' ' || lower[attr_start] == '\t' ||
                    lower[attr_start] == '\r' || lower[attr_start] == '\n' || lower[attr_start] == '\f')) {
                ++attr_start;
            }
            if (lower.compare(attr_start, name_attr.size(), name_attr) == 0) {
                size_t gt = lower.find('>', after);
                if (gt != std::string::npos) {
                    std::string next(html);
                    next.replace(pos, gt + 1 - pos, tag);
                    return next;
                }
            }
        }
        pos = after;
    }

    size_t end_head = lower.find("</head>");
    if (end_head != std::string::npos) {
        std::string out;
        out.reserve(html.size() + tag.size() + 4);
        out.append(html.substr(0, end_head));
        out += "  ";
        out += tag;
        out.push_back('\n');
        out.append(html.substr(end_head));
        return out;
    }
    return tag + "\n" + std::string(html);
}

bool wpath_is_within(const std::filesystem::path& root, const std::filesystem::path& candidate) {
    std::wstring r = root.lexically_normal().wstring();
    std::wstring c = candidate.lexically_normal().wstring();
    for (wchar_t& ch : r) {
        if (ch == L'/') ch = L'\\';
        else if (ch >= L'A' && ch <= L'Z') ch = static_cast<wchar_t>(ch - L'A' + L'a');
    }
    for (wchar_t& ch : c) {
        if (ch == L'/') ch = L'\\';
        else if (ch >= L'A' && ch <= L'Z') ch = static_cast<wchar_t>(ch - L'A' + L'a');
    }
    while (r.size() > 3 && r.back() == L'\\') r.pop_back();
    while (c.size() > 3 && c.back() == L'\\') c.pop_back();
    if (c.size() < r.size()) return false;
    if (c.compare(0, r.size(), r) != 0) return false;
    if (c.size() == r.size()) return true;
    return (!r.empty() && r.back() == L'\\') || c[r.size()] == L'\\';
}

} // namespace

std::string generate_session_token() {
    std::array<uint8_t, 32> bytes{};
    if (!kaiwu::base::random_bytes(bytes.data(), bytes.size())) {
        throw std::runtime_error("OS random source for workbench session token failed");
    }
    return kaiwu::base::hex_encode(bytes.data(), bytes.size());
}

bool constant_time_eq(const uint8_t* a, size_t a_len, const uint8_t* b, size_t b_len) noexcept {
    if (a_len != b_len) return false;
    volatile uint8_t diff = 0;
    for (size_t i = 0; i < a_len; ++i) {
        diff = static_cast<uint8_t>(diff | static_cast<uint8_t>(a[i] ^ b[i]));
    }
    return diff == 0;
}

bool constant_time_eq(std::string_view a, std::string_view b) noexcept {
    return constant_time_eq(
        reinterpret_cast<const uint8_t*>(a.data()),
        a.size(),
        reinterpret_cast<const uint8_t*>(b.data()),
        b.size());
}

bool is_allowed_control_host(std::string_view host, uint16_t control_port) {
    std::string trimmed = kaiwu::base::trim_ascii(host);
    size_t colon = trimmed.find(':');
    if (colon == std::string::npos) return false;
    std::string_view hostname = std::string_view(trimmed).substr(0, colon);
    std::string_view port = std::string_view(trimmed).substr(colon + 1);
    bool host_ok = (hostname == "127.0.0.1") || (kaiwu::base::to_lower_ascii(hostname) == "localhost");
    return host_ok && port == std::to_string(control_port);
}

bool is_allowed_origin(std::string_view origin, std::string_view control_origin) {
    return kaiwu::base::trim_ascii(origin) == control_origin;
}

std::string inject_index_meta(
    std::string_view html,
    std::string_view session_token,
    std::string_view preview_origin) {
    std::string with_session = inject_meta_single(html, "kaiwu-session", session_token);
    return inject_meta_single(with_session, "kaiwu-preview-origin", preview_origin);
}

std::optional<std::string> decode_safe_url_path(std::string_view path) {
    for (size_t i = 0; i < path.size(); ++i) {
        if (path[i] == '%') {
            if (i + 2 >= path.size() || !is_ascii_hex(path[i + 1]) || !is_ascii_hex(path[i + 2])) {
                return std::nullopt;
            }
        }
    }
    std::string decoded;
    decoded.reserve(path.size());
    for (size_t i = 0; i < path.size(); ++i) {
        if (path[i] == '%') {
            int hi = hex_val(path[i + 1]);
            int lo = hex_val(path[i + 2]);
            decoded.push_back(static_cast<char>((hi << 4) | lo));
            i += 2;
        } else {
            decoded.push_back(path[i]);
        }
    }
    if (!is_valid_utf8(decoded)) return std::nullopt;
    for (char c : decoded) {
        if (c == '\\' || c == '\0' || c == ':') return std::nullopt;
    }
    size_t pos = 0;
    while (pos <= decoded.size()) {
        size_t slash = decoded.find('/', pos);
        std::string_view part = (slash == std::string::npos)
            ? std::string_view(decoded).substr(pos)
            : std::string_view(decoded).substr(pos, slash - pos);
        if (part == "..") return std::nullopt;
        // Windows trims trailing spaces from path segments.
        while (!part.empty() && part.back() == ' ') part.remove_suffix(1);
        if (part == "..") return std::nullopt;
        if (slash == std::string::npos) break;
        pos = slash + 1;
    }
    return decoded;
}

std::optional<std::filesystem::path> resolve_safe_static_path(
    const std::filesystem::path& dist_dir,
    std::string_view req_path) {
    auto decoded = decode_safe_url_path(req_path);
    if (!decoded.has_value()) return std::nullopt;
    std::error_code ec;
    auto root = std::filesystem::canonical(dist_dir, ec);
    if (ec) return std::nullopt;
    std::string_view rel = *decoded;
    while (!rel.empty() && rel.front() == '/') rel.remove_prefix(1);
    auto candidate = std::filesystem::canonical(root / kaiwu::base::path_from_utf8(rel), ec);
    if (ec) return std::nullopt;
    if (!wpath_is_within(root, candidate)) return std::nullopt;
    return candidate;
}

namespace security {

using kaiwu::base::Json;
using kaiwu::contracts::v37::Action;
using kaiwu::contracts::v37::Asset;
using kaiwu::contracts::v37::Command;
using kaiwu::contracts::v37::Hash;
using kaiwu::contracts::v37::Id;
using kaiwu::contracts::v37::Nat;
using kaiwu::contracts::v37::Purpose;
using kaiwu::contracts::v37::Result;
using kaiwu::contracts::v37::Scope;
using kaiwu::contracts::v37::Time;

Result<void> Delivery::validate_input(
    const Scope& scope,
    Action action,
    const Asset* asset) const {
    if (kind == Kind::Clip && action == Action::MediaAnalyze && asset != nullptr) {
        if (auto r = kaiwu::contracts::v37::validate(span_us[0], scope); !r) return r;
        if (auto r = kaiwu::contracts::v37::validate(span_us[1], scope); !r) return r;
        if (auto r = kaiwu::contracts::v37::validate(quantity, scope); !r) return r;
        if (auto r = kaiwu::contracts::v37::validate(parameters_hash, scope); !r) return r;
        if (auto r = kaiwu::contracts::v37::validate(clip_hash, scope); !r) return r;
        if (span_us[0].value >= span_us[1].value) {
            return Result<void>::err("INVALID_SPAN");
        }
        bool media_mime = kaiwu::base::starts_with(asset->mime, "video/") ||
                          kaiwu::base::starts_with(asset->mime, "audio/");
        if (quantity.value == 0 ||
            source_hash != asset->sha256 ||
            clip_hash == source_hash ||
            !media_mime) {
            return Result<void>::err("DENIED");
        }
        return Result<void>::ok();
    }
    if (kind == Kind::Reference && action == Action::ImageGenerate && asset != nullptr) {
        if (asset->mime == "image/png" && source_hash == asset->sha256) {
            return Result<void>::ok();
        }
        return Result<void>::err("DENIED");
    }
    if (kind == Kind::Prompt && action == Action::ImageGenerate && asset == nullptr) {
        return Result<void>::ok();
    }
    return Result<void>::err("DENIED");
}

Result<void> OutboundTerms::validate_grant(
    const Scope& scope,
    const Command& command,
    const Id& scope_ref,
    const Asset* input) const {
    if (auto r = kaiwu::contracts::v37::validate(command, scope); !r) return r;
    if (auto r = kaiwu::contracts::v37::validate(scope_ref, scope); !r) return r;
    if (auto r = kaiwu::contracts::v37::validate(max_cost, scope); !r) return r;
    if (auto r = kaiwu::contracts::v37::validate(budget_limit, scope); !r) return r;
    if (auto r = kaiwu::contracts::v37::validate(retention_until, scope); !r) return r;
    if (!command.approval_ref.has_value() || !scope.authorize ||
        !scope.authorize(Purpose::Permission, scope_ref.value)) {
        return Result<void>::err("DENIED");
    }
    if (input != nullptr) {
        if (auto r = kaiwu::contracts::v37::validate(*input, scope); !r) return r;
        if (std::find(input->scope.begin(), input->scope.end(), scope_ref) == input->scope.end()) {
            return Result<void>::err("DENIED");
        }
    }
    return delivery.validate_input(scope, command.action, input);
}

Result<void> OutboundTerms::check_budget(uint64_t used, std::optional<Nat> quote) const {
    if (!quote.has_value() || quote->value > max_cost.value) {
        return Result<void>::err("BUDGET_REQUIRED");
    }
    return check_reservation(used);
}

Result<void> OutboundTerms::check_reservation(uint64_t used) const {
    if (used > (std::numeric_limits<uint64_t>::max)() - max_cost.value) {
        return Result<void>::err("BUDGET_REQUIRED");
    }
    if (used + max_cost.value > budget_limit.value) {
        return Result<void>::err("BUDGET_REQUIRED");
    }
    return Result<void>::ok();
}

Json to_json(const Delivery& d) {
    switch (d.kind) {
        case Delivery::Kind::Clip:
            return Json::object({
                {"kind", "CLIP"},
                {"sourceHash", kaiwu::contracts::v37::to_json(d.source_hash)},
                {"spanUs", Json::array({
                    kaiwu::contracts::v37::to_json(d.span_us[0]),
                    kaiwu::contracts::v37::to_json(d.span_us[1]),
                })},
                {"clipHash", kaiwu::contracts::v37::to_json(d.clip_hash)},
                {"quantity", kaiwu::contracts::v37::to_json(d.quantity)},
                {"parametersHash", kaiwu::contracts::v37::to_json(d.parameters_hash)},
            });
        case Delivery::Kind::Reference:
            return Json::object({
                {"kind", "REFERENCE"},
                {"sourceHash", kaiwu::contracts::v37::to_json(d.source_hash)},
            });
        case Delivery::Kind::Prompt:
            return Json::object({{"kind", "PROMPT"}});
    }
    return Json::object({{"kind", "PROMPT"}});
}

Json to_json(const OutboundTerms& t) {
    return Json::object({
        {"delivery", to_json(t.delivery)},
        {"retentionUntil", kaiwu::contracts::v37::to_json(t.retention_until)},
        {"maxCost", kaiwu::contracts::v37::to_json(t.max_cost)},
        {"budgetLimit", kaiwu::contracts::v37::to_json(t.budget_limit)},
    });
}

Result<Delivery> delivery_from_json(const Json& j) {
    if (!j.is_object()) return Result<Delivery>::err("INVALID_WIRE");
    const auto& obj = j.as_object();
    const Json* kind_val = obj.get("kind");
    if (!kind_val || !kind_val->is_string()) return Result<Delivery>::err("INVALID_WIRE");
    const std::string& kind = kind_val->as_string();

    if (kind == "PROMPT") {
        if (obj.size() != 1) return Result<Delivery>::err("INVALID_WIRE");
        return Result<Delivery>::ok(Delivery::make_prompt());
    }
    if (kind == "REFERENCE") {
        if (obj.size() != 2 || !obj.contains("sourceHash")) return Result<Delivery>::err("INVALID_WIRE");
        auto sh = kaiwu::contracts::v37::from_wire_json<Hash>(obj.at("sourceHash"));
        if (!sh) return Result<Delivery>::err("INVALID_WIRE");
        return Result<Delivery>::ok(Delivery::make_reference(std::move(sh.value())));
    }
    if (kind == "CLIP") {
        if (obj.size() != 6 ||
            !obj.contains("sourceHash") || !obj.contains("spanUs") ||
            !obj.contains("clipHash") || !obj.contains("quantity") ||
            !obj.contains("parametersHash")) {
            return Result<Delivery>::err("INVALID_WIRE");
        }
        auto sh = kaiwu::contracts::v37::from_wire_json<Hash>(obj.at("sourceHash"));
        auto ch = kaiwu::contracts::v37::from_wire_json<Hash>(obj.at("clipHash"));
        auto qty = kaiwu::contracts::v37::from_wire_json<Nat>(obj.at("quantity"));
        auto ph = kaiwu::contracts::v37::from_wire_json<Hash>(obj.at("parametersHash"));
        const Json& span = obj.at("spanUs");
        if (!sh || !ch || !qty || !ph || !span.is_array() || span.size() != 2) {
            return Result<Delivery>::err("INVALID_WIRE");
        }
        auto s0 = kaiwu::contracts::v37::from_wire_json<Nat>(span[0]);
        auto s1 = kaiwu::contracts::v37::from_wire_json<Nat>(span[1]);
        if (!s0 || !s1) return Result<Delivery>::err("INVALID_WIRE");
        return Result<Delivery>::ok(Delivery::make_clip(
            std::move(sh.value()),
            {s0.value(), s1.value()},
            std::move(ch.value()),
            qty.value(),
            std::move(ph.value())));
    }
    return Result<Delivery>::err("INVALID_WIRE");
}

Result<OutboundTerms> outbound_terms_from_json(const Json& j) {
    if (!j.is_object()) return Result<OutboundTerms>::err("INVALID_WIRE");
    const auto& obj = j.as_object();
    if (obj.size() != 4 ||
        !obj.contains("delivery") || !obj.contains("retentionUntil") ||
        !obj.contains("maxCost") || !obj.contains("budgetLimit")) {
        return Result<OutboundTerms>::err("INVALID_WIRE");
    }
    auto del = delivery_from_json(obj.at("delivery"));
    auto ret = kaiwu::contracts::v37::from_wire_json<Time>(obj.at("retentionUntil"));
    auto mc = kaiwu::contracts::v37::from_wire_json<Nat>(obj.at("maxCost"));
    auto bl = kaiwu::contracts::v37::from_wire_json<Nat>(obj.at("budgetLimit"));
    if (!del || !ret || !mc || !bl) return Result<OutboundTerms>::err("INVALID_WIRE");
    return Result<OutboundTerms>::ok(OutboundTerms{
        std::move(del.value()),
        std::move(ret.value()),
        mc.value(),
        bl.value(),
    });
}

} // namespace security
} // namespace kaiwu::server
