#pragma once

#include "editorial.hpp"

#include <array>
#include <cctype>
#include <cmath>
#include <cstdint>
#include <filesystem>
#include <initializer_list>
#include <limits>
#include <optional>
#include <string>
#include <string_view>
#include <tuple>
#include <utility>
#include <vector>

namespace kaiwu::cli::editorial::detail {

using kaiwu::base::Json;

// --- Shared JSON accessors ---

inline const Json* get_field(const Json& obj, std::string_view key) noexcept {
    return obj.is_object() ? obj.get(key) : nullptr;
}

inline bool is_null_or_missing(const Json& obj, std::string_view key) noexcept {
    const Json* v = get_field(obj, key);
    return v == nullptr || v->is_null();
}

inline std::optional<std::string_view> get_str(const Json& obj, std::string_view key) noexcept {
    const Json* v = get_field(obj, key);
    return v ? v->try_string() : std::nullopt;
}

inline std::optional<double> get_double(const Json& obj, std::string_view key) noexcept {
    const Json* v = get_field(obj, key);
    return v ? v->try_double() : std::nullopt;
}

inline bool is_true(const Json& obj, std::string_view key) noexcept {
    const Json* v = get_field(obj, key);
    return v != nullptr && v->is_bool() && v->as_bool();
}

inline bool is_false(const Json& obj, std::string_view key) noexcept {
    const Json* v = get_field(obj, key);
    return v != nullptr && v->is_bool() && !v->as_bool();
}

inline bool get_bool_or(const Json& obj, std::string_view key, bool fallback) noexcept {
    const Json* v = get_field(obj, key);
    return v ? v->bool_or(fallback) : fallback;
}

inline std::optional<std::uint64_t> try_u64(const Json& v) noexcept {
    if (v.is_uint64()) return v.try_uint64();
    if (auto iv = v.try_int64(); iv && *iv >= 0) return static_cast<std::uint64_t>(*iv);
    return std::nullopt;
}

inline std::optional<std::int64_t> try_i64(const Json& v) noexcept {
    if (v.is_int64()) return v.try_int64();
    if (auto uv = v.try_uint64();
        uv && *uv <= static_cast<std::uint64_t>(std::numeric_limits<std::int64_t>::max())) {
        return static_cast<std::int64_t>(*uv);
    }
    return std::nullopt;
}

inline std::optional<std::uint64_t> get_u64(const Json& obj, std::string_view key) noexcept {
    const Json* v = get_field(obj, key);
    return v ? try_u64(*v) : std::nullopt;
}

inline std::optional<std::int64_t> get_i64(const Json& obj, std::string_view key) noexcept {
    const Json* v = get_field(obj, key);
    return v ? try_i64(*v) : std::nullopt;
}

// --- Shared numeric, color & aspect utilities ---

inline std::uint8_t round_clamp_u8(double v) noexcept {
    if (!(v > 0.0)) return 0;
    const double r = std::round(v);
    return (r >= 255.0) ? 255 : static_cast<std::uint8_t>(r);
}

inline bool is_hex_digit(char c) noexcept {
    return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
}

inline bool is_valid_hex_color(std::string_view hex) noexcept {
    if (hex.size() != 7 || hex[0] != '#') return false;
    for (std::size_t i = 1; i < 7; ++i) {
        if (!is_hex_digit(hex[i])) return false;
    }
    return true;
}

inline bool valid_color(const Json* c) noexcept {
    auto s = c ? c->try_string() : std::nullopt;
    return s.has_value() && is_valid_hex_color(*s);
}

inline std::optional<std::pair<std::uint32_t, std::uint32_t>> aspect_dimensions(
    std::string_view aspect,
    bool allow_ultrawide) noexcept {
    struct Entry {
        std::string_view name;
        std::uint32_t w;
        std::uint32_t h;
        bool ultrawide;
    };
    static constexpr std::array<Entry, 5> kTable = {{
        {"3:4", 900, 1200, false},
        {"1:1", 1080, 1080, false},
        {"16:9", 1280, 720, false},
        {"9:16", 900, 1600, false},
        {"21:9", 1680, 720, true},
    }};
    for (const auto& e : kTable) {
        if (e.name == aspect && (!e.ultrawide || allow_ultrawide)) {
            return std::make_pair(e.w, e.h);
        }
    }
    return std::nullopt;
}

// --- Shared UTF-8, XML, file & process helpers ---

bool decode_next_utf8(
    std::string_view s,
    std::size_t& pos,
    char32_t& cp,
    std::size_t& char_len) noexcept;

std::string xml_escape_basic(std::string_view input);
std::string xml_escape_no_colon(std::string_view input);
std::size_t utf8_codepoint_count(std::string_view input);
std::size_t utf16_codeunit_count(std::string_view input);
bool has_invalid_xml_char(std::string_view input);

std::filesystem::path resolve_local_path_checked(
    std::string_view raw,
    std::string_view symlink_error_message);

enum class BoundedReadStatus {
    Ok,
    Unavailable,
    NotRegularOrTooLarge,
    ExceededDuringRead,
    IoFailed,
};

BoundedReadStatus read_file_bounded_bytes(
    const std::filesystem::path& path,
    std::uint64_t limit,
    std::vector<std::uint8_t>& out);

[[noreturn]] void throw_process_json_error(
    std::string_view stderr_str,
    std::string_view default_code,
    std::string_view default_msg,
    std::initializer_list<std::pair<std::string_view, int>> status_map,
    bool include_details);

Json write_output_bundle_noclobber(
    const std::filesystem::path& dir,
    const std::vector<std::tuple<std::string, std::string, std::string>>& files,
    std::string_view overwrite_error_message);

std::string fmt_num(double v);
std::string fmt_fixed(double v, int decimals);

} // namespace kaiwu::cli::editorial::detail
