#include "base/json.hpp"

#include <algorithm>
#include <charconv>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <limits>
#include <system_error>

#include "base/crypto.hpp"

namespace kaiwu::base {

namespace {

// Decodes next UTF-8 code point and returns UTF-16 code units (1 or 2).
struct Utf16Cursor {
    std::string_view s;
    size_t pos = 0;
    uint16_t pending_low = 0;
    bool has_pending = false;

    bool next(uint16_t& out) {
        if (has_pending) {
            out = pending_low;
            has_pending = false;
            return true;
        }
        if (pos >= s.size()) return false;
        unsigned char c = static_cast<unsigned char>(s[pos]);
        uint32_t cp = 0;
        if (c < 0x80) {
            cp = c;
            ++pos;
        } else if ((c & 0xE0) == 0xC0 && pos + 1 < s.size()) {
            cp = ((c & 0x1Fu) << 6) | (static_cast<unsigned char>(s[pos + 1]) & 0x3Fu);
            pos += 2;
        } else if ((c & 0xF0) == 0xE0 && pos + 2 < s.size()) {
            cp = ((c & 0x0Fu) << 12) |
                 ((static_cast<unsigned char>(s[pos + 1]) & 0x3Fu) << 6) |
                 (static_cast<unsigned char>(s[pos + 2]) & 0x3Fu);
            pos += 3;
        } else if ((c & 0xF8) == 0xF0 && pos + 3 < s.size()) {
            cp = ((c & 0x07u) << 18) |
                 ((static_cast<unsigned char>(s[pos + 1]) & 0x3Fu) << 12) |
                 ((static_cast<unsigned char>(s[pos + 2]) & 0x3Fu) << 6) |
                 (static_cast<unsigned char>(s[pos + 3]) & 0x3Fu);
            pos += 4;
        } else {
            cp = 0xFFFD;
            ++pos;
        }
        if (cp <= 0xFFFF) {
            out = static_cast<uint16_t>(cp);
        } else {
            cp -= 0x10000;
            out = static_cast<uint16_t>(0xD800 + (cp >> 10));
            pending_low = static_cast<uint16_t>(0xDC00 + (cp & 0x3FF));
            has_pending = true;
        }
        return true;
    }
};

void append_utf8_codepoint(std::string& out, uint32_t cp) {
    if (cp <= 0x7F) {
        out.push_back(static_cast<char>(cp));
    } else if (cp <= 0x7FF) {
        out.push_back(static_cast<char>(0xC0 | (cp >> 6)));
        out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    } else if (cp <= 0xFFFF) {
        out.push_back(static_cast<char>(0xE0 | (cp >> 12)));
        out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
        out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    } else {
        out.push_back(static_cast<char>(0xF0 | (cp >> 18)));
        out.push_back(static_cast<char>(0x80 | ((cp >> 12) & 0x3F)));
        out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
        out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    }
}

void write_escaped_string(std::string_view value, std::string& out) {
    static constexpr char kHex[] = "0123456789abcdef";
    out.push_back('"');
    for (unsigned char c : value) {
        switch (c) {
            case '"': out += "\\\""; break;
            case '\\': out += "\\\\"; break;
            case '\b': out += "\\b"; break;
            case '\f': out += "\\f"; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default:
                if (c < 0x20) {
                    out += "\\u00";
                    out.push_back(kHex[c >> 4]);
                    out.push_back(kHex[c & 0x0F]);
                } else {
                    out.push_back(static_cast<char>(c));
                }
                break;
        }
    }
    out.push_back('"');
}

void write_ecmascript_double(double value, std::string& out) {
    if (!std::isfinite(value)) {
        out += "null";
        return;
    }
    if (value == 0.0) {
        out.push_back('0');
        return;
    }
    if (std::signbit(value)) {
        out.push_back('-');
    }

    char buf[64]{};
    auto res = std::to_chars(buf, buf + sizeof(buf), std::abs(value), std::chars_format::scientific);
    if (res.ec != std::errc{}) {
        out += "null";
        return;
    }
    std::string_view sv(buf, static_cast<size_t>(res.ptr - buf));
    size_t epos = sv.find('e');
    std::string_view mantissa = (epos == std::string_view::npos) ? sv : sv.substr(0, epos);
    int exponent = 0;
    if (epos != std::string_view::npos) {
        std::string_view exp_sv = sv.substr(epos + 1);
        if (!exp_sv.empty() && exp_sv.front() == '+') exp_sv.remove_prefix(1);
        std::from_chars(exp_sv.data(), exp_sv.data() + exp_sv.size(), exponent);
    }

    std::string digits;
    digits.reserve(mantissa.size());
    size_t whole_len = 0;
    bool seen_dot = false;
    for (char c : mantissa) {
        if (c == '.') {
            seen_dot = true;
            continue;
        }
        if (!seen_dot) ++whole_len;
        digits.push_back(c);
    }

    // Strip leading zeros and adjust decimal position, matching Rust hash.rs::write_number.
    size_t first_nz = 0;
    while (first_nz < digits.size() && digits[first_nz] == '0') ++first_nz;
    size_t last_nz = digits.size();
    while (last_nz > first_nz && digits[last_nz - 1] == '0') --last_nz;
    std::string_view sig(digits.data() + first_nz, last_nz - first_nz);

    int decimal = static_cast<int>(whole_len) + exponent - static_cast<int>(first_nz);

    if (decimal >= 1 && decimal <= 21) {
        size_t dot = static_cast<size_t>(decimal);
        if (dot >= sig.size()) {
            out.append(sig);
            out.append(dot - sig.size(), '0');
        } else {
            out.append(sig.substr(0, dot));
            out.push_back('.');
            out.append(sig.substr(dot));
        }
    } else if (decimal >= -5 && decimal <= 0) {
        out += "0.";
        out.append(static_cast<size_t>(-decimal), '0');
        out.append(sig);
    } else {
        out.push_back(sig[0]);
        if (sig.size() > 1) {
            out.push_back('.');
            out.append(sig.substr(1));
        }
        int e = decimal - 1;
        out.push_back('e');
        if (e >= 0) {
            out.push_back('+');
            out += std::to_string(e);
        } else {
            out += std::to_string(e);
        }
    }
}

void write_canonical_value(const Json& value, std::string& out) {
    switch (value.type()) {
        case Json::Type::Null:
            out += "null";
            break;
        case Json::Type::Bool:
            out += value.as_bool() ? "true" : "false";
            break;
        case Json::Type::Int64:
            write_ecmascript_double(static_cast<double>(value.as_int64()), out);
            break;
        case Json::Type::Uint64:
            write_ecmascript_double(static_cast<double>(value.as_uint64()), out);
            break;
        case Json::Type::Double:
            write_ecmascript_double(value.as_double(), out);
            break;
        case Json::Type::String:
            write_escaped_string(value.as_string(), out);
            break;
        case Json::Type::Array: {
            const auto& arr = value.as_array();
            out.push_back('[');
            for (size_t i = 0; i < arr.size(); ++i) {
                if (i != 0) out.push_back(',');
                write_canonical_value(arr[i], out);
            }
            out.push_back(']');
            break;
        }
        case Json::Type::Object: {
            const auto& obj = value.as_object();
            std::vector<const JsonObject::Entry*> ptrs;
            ptrs.reserve(obj.size());
            for (const auto& kv : obj) ptrs.push_back(&kv);
            std::sort(ptrs.begin(), ptrs.end(), [](const auto* a, const auto* b) {
                return utf16_compare(a->first, b->first) < 0;
            });
            out.push_back('{');
            for (size_t i = 0; i < ptrs.size(); ++i) {
                if (i != 0) out.push_back(',');
                write_escaped_string(ptrs[i]->first, out);
                out.push_back(':');
                write_canonical_value(ptrs[i]->second, out);
            }
            out.push_back('}');
            break;
        }
    }
}

void write_dump_value(const Json& value, std::string& out, int indent, int depth, bool sorted) {
    auto write_indent = [&](int d) {
        if (indent >= 0) {
            out.push_back('\n');
            out.append(static_cast<size_t>(d * indent), ' ');
        }
    };

    switch (value.type()) {
        case Json::Type::Null:
            out += "null";
            break;
        case Json::Type::Bool:
            out += value.as_bool() ? "true" : "false";
            break;
        case Json::Type::Int64: {
            char buf[32]{};
            auto r = std::to_chars(buf, buf + sizeof(buf), value.as_int64());
            out.append(buf, static_cast<size_t>(r.ptr - buf));
            break;
        }
        case Json::Type::Uint64: {
            char buf[32]{};
            auto r = std::to_chars(buf, buf + sizeof(buf), value.as_uint64());
            out.append(buf, static_cast<size_t>(r.ptr - buf));
            break;
        }
        case Json::Type::Double:
            write_ecmascript_double(value.as_double(), out);
            break;
        case Json::Type::String:
            write_escaped_string(value.as_string(), out);
            break;
        case Json::Type::Array: {
            const auto& arr = value.as_array();
            if (arr.empty()) {
                out += "[]";
                break;
            }
            out.push_back('[');
            for (size_t i = 0; i < arr.size(); ++i) {
                if (i != 0) out.push_back(',');
                write_indent(depth + 1);
                write_dump_value(arr[i], out, indent, depth + 1, sorted);
            }
            write_indent(depth);
            out.push_back(']');
            break;
        }
        case Json::Type::Object: {
            const auto& obj = value.as_object();
            if (obj.empty()) {
                out += "{}";
                break;
            }
            std::vector<const JsonObject::Entry*> ptrs;
            ptrs.reserve(obj.size());
            for (const auto& kv : obj) ptrs.push_back(&kv);
            if (sorted) {
                std::sort(ptrs.begin(), ptrs.end(), [](const auto* a, const auto* b) {
                    return utf16_compare(a->first, b->first) < 0;
                });
            }
            out.push_back('{');
            for (size_t i = 0; i < ptrs.size(); ++i) {
                if (i != 0) out.push_back(',');
                write_indent(depth + 1);
                write_escaped_string(ptrs[i]->first, out);
                out.push_back(':');
                if (indent >= 0) out.push_back(' ');
                write_dump_value(ptrs[i]->second, out, indent, depth + 1, sorted);
            }
            write_indent(depth);
            out.push_back('}');
            break;
        }
    }
}

class JsonParser {
public:
    JsonParser(std::string_view input, JsonParseOptions opts)
        : input_(input), opts_(opts) {}

    Json parse() {
        // Strip optional UTF-8 BOM if present at byte 0? No: RFC 8259 forbids BOM, keep strict.
        skip_ws();
        Json v = parse_value(0);
        skip_ws();
        if (pos_ != input_.size()) {
            fail("Unexpected trailing characters after JSON value");
        }
        return v;
    }

private:
    std::string_view input_;
    JsonParseOptions opts_;
    size_t pos_ = 0;

    [[noreturn]] void fail(const std::string& msg) const {
        throw JsonError(msg + " at byte " + std::to_string(pos_), pos_);
    }

    void skip_ws() {
        while (pos_ < input_.size()) {
            char c = input_[pos_];
            if (c == ' ' || c == '\t' || c == '\r' || c == '\n') {
                ++pos_;
            } else {
                break;
            }
        }
    }

    Json parse_value(size_t depth) {
        if (depth > opts_.max_depth) {
            fail("JSON nesting depth exceeds maximum");
        }
        if (pos_ >= input_.size()) {
            fail("Unexpected end of JSON input");
        }
        char c = input_[pos_];
        switch (c) {
            case 'n': return parse_literal("null", Json::null());
            case 't': return parse_literal("true", Json(true));
            case 'f': return parse_literal("false", Json(false));
            case '"': return Json(parse_string());
            case '[': return parse_array(depth + 1);
            case '{': return parse_object(depth + 1);
            default:
                if (c == '-' || (c >= '0' && c <= '9')) {
                    return parse_number();
                }
                fail(std::string("Unexpected character '") + c + "'");
        }
    }

    Json parse_literal(std::string_view lit, Json value) {
        if (input_.substr(pos_, lit.size()) != lit) {
            fail("Invalid literal, expected '" + std::string(lit) + "'");
        }
        pos_ += lit.size();
        return value;
    }

    uint16_t parse_hex4() {
        if (pos_ + 4 > input_.size()) fail("Truncated \\uXXXX escape");
        uint16_t v = 0;
        for (int i = 0; i < 4; ++i) {
            char c = input_[pos_++];
            v <<= 4;
            if (c >= '0' && c <= '9') v |= static_cast<uint16_t>(c - '0');
            else if (c >= 'a' && c <= 'f') v |= static_cast<uint16_t>(10 + (c - 'a'));
            else if (c >= 'A' && c <= 'F') v |= static_cast<uint16_t>(10 + (c - 'A'));
            else fail("Invalid hex digit in \\uXXXX escape");
        }
        return v;
    }

    std::string parse_string() {
        if (pos_ >= input_.size() || input_[pos_] != '"') {
            fail("Expected '\"'");
        }
        ++pos_;
        std::string out;
        while (pos_ < input_.size()) {
            unsigned char c = static_cast<unsigned char>(input_[pos_++]);
            if (c == '"') {
                return out;
            }
            if (c < 0x20) {
                fail("Unescaped control character in JSON string");
            }
            if (c == '\\') {
                if (pos_ >= input_.size()) fail("Unterminated escape sequence");
                char esc = input_[pos_++];
                switch (esc) {
                    case '"': out.push_back('"'); break;
                    case '\\': out.push_back('\\'); break;
                    case '/': out.push_back('/'); break;
                    case 'b': out.push_back('\b'); break;
                    case 'f': out.push_back('\f'); break;
                    case 'n': out.push_back('\n'); break;
                    case 'r': out.push_back('\r'); break;
                    case 't': out.push_back('\t'); break;
                    case 'u': {
                        uint16_t u1 = parse_hex4();
                        if (u1 >= 0xD800 && u1 <= 0xDBFF) {
                            if (pos_ + 2 > input_.size() || input_[pos_] != '\\' || input_[pos_ + 1] != 'u') {
                                fail("Unpaired high surrogate in JSON string");
                            }
                            pos_ += 2;
                            uint16_t u2 = parse_hex4();
                            if (u2 < 0xDC00 || u2 > 0xDFFF) {
                                fail("Invalid low surrogate in JSON string");
                            }
                            uint32_t cp = 0x10000 + (((static_cast<uint32_t>(u1) - 0xD800) << 10) |
                                                     (static_cast<uint32_t>(u2) - 0xDC00));
                            append_utf8_codepoint(out, cp);
                        } else if (u1 >= 0xDC00 && u1 <= 0xDFFF) {
                            fail("Unpaired low surrogate in JSON string");
                        } else {
                            append_utf8_codepoint(out, u1);
                        }
                        break;
                    }
                    default:
                        fail(std::string("Invalid escape character '\\") + esc + "'");
                }
            } else {
                out.push_back(static_cast<char>(c));
            }
        }
        fail("Unterminated JSON string");
    }

    Json parse_number() {
        size_t start = pos_;
        bool negative = false;
        if (input_[pos_] == '-') {
            negative = true;
            ++pos_;
            if (pos_ >= input_.size()) fail("Invalid JSON number after '-'");
        }
        if (input_[pos_] == '0') {
            ++pos_;
            if (pos_ < input_.size() && input_[pos_] >= '0' && input_[pos_] <= '9') {
                fail("Leading zero is forbidden in JSON number");
            }
        } else if (input_[pos_] >= '1' && input_[pos_] <= '9') {
            while (pos_ < input_.size() && input_[pos_] >= '0' && input_[pos_] <= '9') {
                ++pos_;
            }
        } else {
            fail("Invalid digit in JSON number");
        }

        bool has_frac = false;
        if (pos_ < input_.size() && input_[pos_] == '.') {
            has_frac = true;
            ++pos_;
            if (pos_ >= input_.size() || input_[pos_] < '0' || input_[pos_] > '9') {
                fail("Missing fractional digits after '.'");
            }
            while (pos_ < input_.size() && input_[pos_] >= '0' && input_[pos_] <= '9') {
                ++pos_;
            }
        }

        bool has_exp = false;
        if (pos_ < input_.size() && (input_[pos_] == 'e' || input_[pos_] == 'E')) {
            has_exp = true;
            ++pos_;
            if (pos_ < input_.size() && (input_[pos_] == '+' || input_[pos_] == '-')) {
                ++pos_;
            }
            if (pos_ >= input_.size() || input_[pos_] < '0' || input_[pos_] > '9') {
                fail("Missing exponent digits");
            }
            while (pos_ < input_.size() && input_[pos_] >= '0' && input_[pos_] <= '9') {
                ++pos_;
            }
        }

        std::string_view token = input_.substr(start, pos_ - start);

        if (opts_.canonical_numbers) {
            double d = 0.0;
            auto r = std::from_chars(token.data(), token.data() + token.size(), d);
            if (r.ec == std::errc::result_out_of_range) {
                // Overflow to +/-inf (e.g., 1e400) -> null (matching Rust parse_canonical_json).
                if (d == 0.0) {
                    // Underflow to 0.0
                    return Json(static_cast<uint64_t>(0));
                }
                return Json::null();
            }
            if (r.ec != std::errc{} || r.ptr != token.data() + token.size()) {
                fail("Failed to parse binary64 JSON number");
            }
            if (!std::isfinite(d)) {
                return Json::null();
            }
            if (std::trunc(d) == d) {
                constexpr double kMaxU64 = static_cast<double>(std::numeric_limits<uint64_t>::max());
                constexpr double kMinI64 = static_cast<double>(std::numeric_limits<int64_t>::min());
                if (d >= 0.0 && d < kMaxU64) {
                    return Json(static_cast<uint64_t>(d));
                }
                if (d < 0.0 && d >= kMinI64) {
                    return Json(static_cast<int64_t>(d));
                }
            }
            return Json(d);
        }

        // Standard RFC 8259 mode: preserve exact Int64 / Uint64 when integer token fits.
        if (!has_frac && !has_exp) {
            if (negative) {
                if (token == "-0") {
                    return Json(static_cast<double>(-0.0));
                }
                int64_t iv = 0;
                auto r = std::from_chars(token.data(), token.data() + token.size(), iv);
                if (r.ec == std::errc{} && r.ptr == token.data() + token.size()) {
                    return Json(iv);
                }
            } else {
                uint64_t uv = 0;
                auto r = std::from_chars(token.data(), token.data() + token.size(), uv);
                if (r.ec == std::errc{} && r.ptr == token.data() + token.size()) {
                    if (uv <= static_cast<uint64_t>(std::numeric_limits<int64_t>::max())) {
                        return Json(static_cast<int64_t>(uv));
                    }
                    return Json(uv);
                }
            }
        }

        double d = 0.0;
        auto r = std::from_chars(token.data(), token.data() + token.size(), d);
        if (r.ec == std::errc::result_out_of_range) {
            if (d == 0.0) return Json(0.0);
            fail("JSON floating-point number out of range");
        }
        if (r.ec != std::errc{} || r.ptr != token.data() + token.size()) {
            fail("Failed to parse JSON floating-point number");
        }
        return Json(d);
    }

    Json parse_array(size_t depth) {
        ++pos_; // skip '['
        Json::Array arr;
        skip_ws();
        if (pos_ < input_.size() && input_[pos_] == ']') {
            ++pos_;
            return Json(std::move(arr));
        }
        while (true) {
            skip_ws();
            arr.push_back(parse_value(depth));
            skip_ws();
            if (pos_ >= input_.size()) fail("Unterminated JSON array");
            if (input_[pos_] == ']') {
                ++pos_;
                return Json(std::move(arr));
            }
            if (input_[pos_] != ',') {
                fail("Expected ',' or ']' in JSON array");
            }
            ++pos_;
        }
    }

    Json parse_object(size_t depth) {
        ++pos_; // skip '{'
        Json::Object obj;
        skip_ws();
        if (pos_ < input_.size() && input_[pos_] == '}') {
            ++pos_;
            return Json(std::move(obj));
        }
        while (true) {
            skip_ws();
            if (pos_ >= input_.size() || input_[pos_] != '"') {
                fail("Expected string key in JSON object");
            }
            std::string key = parse_string();
            skip_ws();
            if (pos_ >= input_.size() || input_[pos_] != ':') {
                fail("Expected ':' after JSON object key");
            }
            ++pos_;
            skip_ws();
            Json val = parse_value(depth);
            if (!opts_.allow_duplicate_keys && obj.contains(key)) {
                fail("Duplicate JSON object key: '" + key + "'");
            }
            obj.insert_or_assign(std::move(key), std::move(val));
            skip_ws();
            if (pos_ >= input_.size()) fail("Unterminated JSON object");
            if (input_[pos_] == '}') {
                ++pos_;
                return Json(std::move(obj));
            }
            if (input_[pos_] != ',') {
                fail("Expected ',' or '}' in JSON object");
            }
            ++pos_;
        }
    }
};

} // namespace

// --- JsonObject ---

JsonObject::JsonObject(std::initializer_list<Entry> init) {
    entries_.reserve(init.size());
    for (const auto& kv : init) {
        insert_or_assign(kv.first, kv.second);
    }
}

bool JsonObject::contains(std::string_view key) const noexcept {
    return find(key) != entries_.end();
}

JsonObject::iterator JsonObject::find(std::string_view key) noexcept {
    return std::find_if(entries_.begin(), entries_.end(), [&](const Entry& e) {
        return e.first == key;
    });
}

JsonObject::const_iterator JsonObject::find(std::string_view key) const noexcept {
    return std::find_if(entries_.begin(), entries_.end(), [&](const Entry& e) {
        return e.first == key;
    });
}

Json* JsonObject::get(std::string_view key) noexcept {
    auto it = find(key);
    return it == entries_.end() ? nullptr : &it->second;
}

const Json* JsonObject::get(std::string_view key) const noexcept {
    auto it = find(key);
    return it == entries_.end() ? nullptr : &it->second;
}

Json& JsonObject::at(std::string_view key) {
    auto it = find(key);
    if (it == entries_.end()) {
        throw JsonError("Missing JSON object key: " + std::string(key));
    }
    return it->second;
}

const Json& JsonObject::at(std::string_view key) const {
    auto it = find(key);
    if (it == entries_.end()) {
        throw JsonError("Missing JSON object key: " + std::string(key));
    }
    return it->second;
}

Json& JsonObject::operator[](std::string_view key) {
    auto it = find(key);
    if (it != entries_.end()) return it->second;
    entries_.emplace_back(std::string(key), Json::null());
    return entries_.back().second;
}

void JsonObject::insert_or_assign(std::string key, Json value) {
    auto it = find(key);
    if (it != entries_.end()) {
        it->second = std::move(value);
    } else {
        entries_.emplace_back(std::move(key), std::move(value));
    }
}

void JsonObject::emplace(std::string key, Json value) {
    insert_or_assign(std::move(key), std::move(value));
}

bool JsonObject::erase(std::string_view key) {
    auto it = find(key);
    if (it == entries_.end()) return false;
    entries_.erase(it);
    return true;
}

std::vector<std::string> JsonObject::keys() const {
    std::vector<std::string> out;
    out.reserve(entries_.size());
    for (const auto& e : entries_) out.push_back(e.first);
    return out;
}

void JsonObject::sort_keys_utf16() {
    std::sort(entries_.begin(), entries_.end(), [](const Entry& a, const Entry& b) {
        return utf16_compare(a.first, b.first) < 0;
    });
}

void JsonObject::sort_keys_lex() {
    std::sort(entries_.begin(), entries_.end(), [](const Entry& a, const Entry& b) {
        return a.first < b.first;
    });
}

bool JsonObject::operator==(const JsonObject& other) const {
    if (entries_.size() != other.entries_.size()) return false;
    for (const auto& kv : entries_) {
        const Json* rhs = other.get(kv.first);
        if (!rhs || !(*rhs == kv.second)) return false;
    }
    return true;
}

// --- Json ---

Json Json::array(std::initializer_list<Json> items) {
    return Json(Array(items));
}

Json Json::object(std::initializer_list<std::pair<std::string, Json>> entries) {
    return Json(Object(entries));
}

Json::Type Json::type() const noexcept {
    return static_cast<Type>(data_.index());
}

bool Json::as_bool() const {
    if (auto* p = std::get_if<bool>(&data_)) return *p;
    throw JsonError("JSON value is not a boolean");
}

int64_t Json::as_int64() const {
    if (auto* p = std::get_if<int64_t>(&data_)) return *p;
    if (auto* p = std::get_if<uint64_t>(&data_)) {
        if (*p <= static_cast<uint64_t>(std::numeric_limits<int64_t>::max())) {
            return static_cast<int64_t>(*p);
        }
    }
    throw JsonError("JSON value is not an int64");
}

uint64_t Json::as_uint64() const {
    if (auto* p = std::get_if<uint64_t>(&data_)) return *p;
    if (auto* p = std::get_if<int64_t>(&data_)) {
        if (*p >= 0) return static_cast<uint64_t>(*p);
    }
    throw JsonError("JSON value is not a uint64");
}

double Json::as_double() const {
    if (auto* p = std::get_if<double>(&data_)) return *p;
    if (auto* p = std::get_if<int64_t>(&data_)) return static_cast<double>(*p);
    if (auto* p = std::get_if<uint64_t>(&data_)) return static_cast<double>(*p);
    throw JsonError("JSON value is not a number");
}

const std::string& Json::as_string() const {
    if (auto* p = std::get_if<std::string>(&data_)) return *p;
    throw JsonError("JSON value is not a string");
}

std::string& Json::as_string() {
    if (auto* p = std::get_if<std::string>(&data_)) return *p;
    throw JsonError("JSON value is not a string");
}

const Json::Array& Json::as_array() const {
    if (auto* p = std::get_if<Array>(&data_)) return *p;
    throw JsonError("JSON value is not an array");
}

Json::Array& Json::as_array() {
    if (auto* p = std::get_if<Array>(&data_)) return *p;
    throw JsonError("JSON value is not an array");
}

const Json::Object& Json::as_object() const {
    if (auto* p = std::get_if<Object>(&data_)) return *p;
    throw JsonError("JSON value is not an object");
}

Json::Object& Json::as_object() {
    if (auto* p = std::get_if<Object>(&data_)) return *p;
    throw JsonError("JSON value is not an object");
}

std::optional<bool> Json::try_bool() const noexcept {
    if (auto* p = std::get_if<bool>(&data_)) return *p;
    return std::nullopt;
}

std::optional<int64_t> Json::try_int64() const noexcept {
    if (auto* p = std::get_if<int64_t>(&data_)) return *p;
    if (auto* p = std::get_if<uint64_t>(&data_)) {
        if (*p <= static_cast<uint64_t>(std::numeric_limits<int64_t>::max())) {
            return static_cast<int64_t>(*p);
        }
    }
    return std::nullopt;
}

std::optional<uint64_t> Json::try_uint64() const noexcept {
    if (auto* p = std::get_if<uint64_t>(&data_)) return *p;
    if (auto* p = std::get_if<int64_t>(&data_)) {
        if (*p >= 0) return static_cast<uint64_t>(*p);
    }
    return std::nullopt;
}

std::optional<double> Json::try_double() const noexcept {
    if (auto* p = std::get_if<double>(&data_)) return *p;
    if (auto* p = std::get_if<int64_t>(&data_)) return static_cast<double>(*p);
    if (auto* p = std::get_if<uint64_t>(&data_)) return static_cast<double>(*p);
    return std::nullopt;
}

std::optional<std::string_view> Json::try_string() const noexcept {
    if (auto* p = std::get_if<std::string>(&data_)) return std::string_view(*p);
    return std::nullopt;
}

bool Json::bool_or(bool fallback) const noexcept {
    return try_bool().value_or(fallback);
}

int64_t Json::int64_or(int64_t fallback) const noexcept {
    return try_int64().value_or(fallback);
}

uint64_t Json::uint64_or(uint64_t fallback) const noexcept {
    return try_uint64().value_or(fallback);
}

double Json::double_or(double fallback) const noexcept {
    return try_double().value_or(fallback);
}

std::string Json::string_or(std::string_view fallback) const {
    if (auto sv = try_string()) return std::string(*sv);
    return std::string(fallback);
}

size_t Json::size() const noexcept {
    if (auto* a = std::get_if<Array>(&data_)) return a->size();
    if (auto* o = std::get_if<Object>(&data_)) return o->size();
    if (auto* s = std::get_if<std::string>(&data_)) return s->size();
    return 0;
}

bool Json::empty() const noexcept {
    if (is_null()) return true;
    if (auto* a = std::get_if<Array>(&data_)) return a->empty();
    if (auto* o = std::get_if<Object>(&data_)) return o->empty();
    if (auto* s = std::get_if<std::string>(&data_)) return s->empty();
    return false;
}

bool Json::contains(std::string_view key) const noexcept {
    if (auto* o = std::get_if<Object>(&data_)) return o->contains(key);
    return false;
}

Json* Json::get(std::string_view key) noexcept {
    if (auto* o = std::get_if<Object>(&data_)) return o->get(key);
    return nullptr;
}

const Json* Json::get(std::string_view key) const noexcept {
    if (auto* o = std::get_if<Object>(&data_)) return o->get(key);
    return nullptr;
}

Json* Json::get(size_t index) noexcept {
    if (auto* a = std::get_if<Array>(&data_)) {
        return index < a->size() ? &(*a)[index] : nullptr;
    }
    return nullptr;
}

const Json* Json::get(size_t index) const noexcept {
    if (auto* a = std::get_if<Array>(&data_)) {
        return index < a->size() ? &(*a)[index] : nullptr;
    }
    return nullptr;
}

Json& Json::at(std::string_view key) {
    return as_object().at(key);
}

const Json& Json::at(std::string_view key) const {
    return as_object().at(key);
}

Json& Json::at(size_t index) {
    auto& arr = as_array();
    if (index >= arr.size()) throw JsonError("JSON array index out of bounds");
    return arr[index];
}

const Json& Json::at(size_t index) const {
    const auto& arr = as_array();
    if (index >= arr.size()) throw JsonError("JSON array index out of bounds");
    return arr[index];
}

Json& Json::operator[](std::string_view key) {
    if (is_null()) {
        data_ = Object{};
    }
    return as_object()[key];
}

const Json& Json::operator[](std::string_view key) const {
    return at(key);
}

Json& Json::operator[](size_t index) {
    return at(index);
}

const Json& Json::operator[](size_t index) const {
    return at(index);
}

void Json::push_back(Json value) {
    if (is_null()) {
        data_ = Array{};
    }
    as_array().push_back(std::move(value));
}

bool Json::erase(std::string_view key) {
    if (auto* o = std::get_if<Object>(&data_)) {
        return o->erase(key);
    }
    return false;
}

bool Json::operator==(const Json& other) const {
    if (type() == other.type()) {
        return data_ == other.data_;
    }
    // Cross-signedness integer equality (e.g., Int64(42) == Uint64(42)).
    if (is_int64() && other.is_uint64()) {
        int64_t a = as_int64();
        return a >= 0 && static_cast<uint64_t>(a) == other.as_uint64();
    }
    if (is_uint64() && other.is_int64()) {
        int64_t b = other.as_int64();
        return b >= 0 && as_uint64() == static_cast<uint64_t>(b);
    }
    return false;
}

// --- Free functions ---

int utf16_compare(std::string_view left, std::string_view right) {
    Utf16Cursor cl{left};
    Utf16Cursor cr{right};
    uint16_t a = 0;
    uint16_t b = 0;
    while (true) {
        bool ha = cl.next(a);
        bool hb = cr.next(b);
        if (!ha && !hb) return 0;
        if (!ha) return -1;
        if (!hb) return 1;
        if (a < b) return -1;
        if (a > b) return 1;
    }
}

std::string format_ecmascript_number(double value) {
    std::string out;
    write_ecmascript_double(value, out);
    return out;
}

std::string escape_json_string(std::string_view value) {
    std::string out;
    out.reserve(value.size() + 2);
    write_escaped_string(value, out);
    return out;
}

Json parse_json(std::string_view input, JsonParseOptions opts) {
    JsonParser parser(input, opts);
    return parser.parse();
}

std::optional<Json> try_parse_json(
    std::string_view input,
    std::string* error_out,
    JsonParseOptions opts) {
    try {
        return parse_json(input, opts);
    } catch (const JsonError& err) {
        if (error_out) *error_out = err.what();
        return std::nullopt;
    }
}

Json parse_canonical_json(std::string_view input) {
    JsonParseOptions opts;
    opts.canonical_numbers = true;
    return parse_json(input, opts);
}

std::string dump_json(const Json& value, int indent) {
    std::string out;
    write_dump_value(value, out, indent, 0, false);
    return out;
}

std::string dump_json_sorted(const Json& value, int indent) {
    std::string out;
    write_dump_value(value, out, indent, 0, true);
    return out;
}

std::string canonical_json(const Json& value) {
    std::string out;
    write_canonical_value(value, out);
    return out;
}

std::string hash_canonical_hex(const Json& value) {
    return sha256_hex(canonical_json(value));
}

std::string hash_canonical(const Json& value) {
    return "sha256:" + hash_canonical_hex(value);
}

} // namespace kaiwu::base
