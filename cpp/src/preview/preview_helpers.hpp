#pragma once

#include "base/json.hpp"

#include <cctype>
#include <cmath>
#include <cstdio>
#include <optional>
#include <string>
#include <string_view>

namespace kaiwu::preview::detail {

using kaiwu::base::Json;

inline std::string escape_html(std::string_view text, bool attribute) {
    std::string escaped;
    escaped.reserve(text.size());
    for (char ch : text) {
        switch (ch) {
            case '&': escaped += "&amp;"; break;
            case '<': escaped += "&lt;"; break;
            case '>': escaped += "&gt;"; break;
            case '"':
                if (attribute) escaped += "&quot;";
                else escaped.push_back(ch);
                break;
            case '\'':
                if (attribute) escaped += "&#39;";
                else escaped.push_back(ch);
                break;
            default:
                escaped.push_back(ch);
                break;
        }
    }
    return escaped;
}

inline std::string escape_text(std::string_view text) {
    return escape_html(text, false);
}

inline std::string escape_attr(std::string_view text) {
    return escape_html(text, true);
}

inline std::string_view json_text(const Json* value) {
    if (value && value->is_string()) return value->as_string();
    return {};
}

inline const Json* json_field(const Json* obj, std::string_view key) {
    if (!obj || !obj->is_object()) return nullptr;
    return obj->get(key);
}

inline std::string format_f64_clean(double v) {
    if (!std::isfinite(v) || v == 0.0) return "0";
    return kaiwu::base::format_ecmascript_number(v);
}

inline std::string format_f64_fixed(double v, int precision) {
    char buf[64];
    std::snprintf(buf, sizeof(buf), "%.*f", precision, v);
    return std::string(buf);
}

inline std::string number_string(const Json& j) {
    if (j.is_int64()) return std::to_string(j.as_int64());
    if (j.is_uint64()) return std::to_string(j.as_uint64());
    if (j.is_double()) {
        double v = j.as_double();
        return v == 0.0 ? std::string("0") : format_f64_clean(v);
    }
    return kaiwu::base::dump_json(j);
}

inline std::string_view selected_mode(const Json& recipe, std::string_view mode) {
    if (mode == "light" || mode == "dark") return mode;
    if (const Json* id = json_field(&recipe, "id"); id && id->is_string() && id->as_string() == "tactile-editorial") {
        return "dark";
    }
    return "light";
}

inline bool iequals_ascii(std::string_view a, std::string_view b) {
    if (a.size() != b.size()) return false;
    for (size_t i = 0; i < a.size(); ++i) {
        if (std::tolower(static_cast<unsigned char>(a[i]))
            != std::tolower(static_cast<unsigned char>(b[i]))) {
            return false;
        }
    }
    return true;
}

inline std::string style_text(std::string_view css) {
    constexpr std::string_view closing = "</style";
    std::string result;
    size_t cursor = 0;
    for (size_t i = 0; i + closing.size() <= css.size(); ++i) {
        if (iequals_ascii(css.substr(i, closing.size()), closing)) {
            result.append(css.substr(cursor, i - cursor));
            result.append("\\3c ");
            cursor = i + 1;
        }
    }
    if (cursor == 0) return std::string(css);
    result.append(css.substr(cursor));
    return result;
}

inline bool is_all_whitespace(std::string_view s) {
    for (unsigned char c : s) {
        if (!std::isspace(c)) return false;
    }
    return true;
}

inline std::string patch_style(std::optional<std::string_view> scoped_patch_css) {
    if (!scoped_patch_css.has_value() || is_all_whitespace(*scoped_patch_css)) {
        return {};
    }
    return "<style id=\"kaiwu-patch-eu\">" + style_text(*scoped_patch_css) + "</style>\n";
}

inline std::string replace_all(std::string_view text, std::string_view needle, std::string_view replacement) {
    if (needle.empty()) return std::string(text);
    std::string out;
    out.reserve(text.size());
    size_t pos = 0;
    while (true) {
        size_t found = text.find(needle, pos);
        if (found == std::string_view::npos) {
            out.append(text.substr(pos));
            break;
        }
        out.append(text.substr(pos, found - pos));
        out.append(replacement);
        pos = found + needle.size();
    }
    return out;
}

inline std::string replace_first(std::string_view text, std::string_view needle, std::string_view replacement) {
    if (needle.empty()) return std::string(text);
    size_t found = text.find(needle);
    if (found == std::string_view::npos) return std::string(text);
    std::string out;
    out.reserve(text.size() - needle.size() + replacement.size());
    out.append(text.substr(0, found));
    out.append(replacement);
    out.append(text.substr(found + needle.size()));
    return out;
}

} // namespace kaiwu::preview::detail
