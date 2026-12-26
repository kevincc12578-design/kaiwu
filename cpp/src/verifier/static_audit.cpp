#include "verifier/static_audit.hpp"
#include "verifier/error.hpp"

#include "base/fs_util.hpp"

#include <windows.h>

#include <algorithm>
#include <cctype>
#include <charconv>
#include <cstdint>
#include <filesystem>
#include <map>
#include <optional>
#include <set>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::verifier {
namespace {

constexpr std::string_view kProbe = "__KAIWU_PROBE__";
constexpr std::string_view kCors = "access-control-allow-origin";
constexpr std::string_view kWildcardCors = "Wildcard Access-Control-Allow-Origin";
constexpr std::string_view kWildcardMessage = "Wildcard postMessage target origin";
constexpr std::string_view kProbeReplacement = "Probe replacement";

struct Audit {
    std::set<std::string> traces;
    std::set<std::string> findings;
    bool reduced_motion = false;

    void trace(std::string_view value) {
        if (!value.empty()) {
            traces.emplace(value);
        }
    }

    void finding(std::string_view path, size_t line, std::string_view message) {
        findings.insert(std::string(path) + ":" + std::to_string(line) + " " + std::string(message));
    }
};

bool eq_ignore_ascii_case(std::string_view a, std::string_view b) {
    if (a.size() != b.size()) return false;
    for (size_t i = 0; i < a.size(); ++i) {
        unsigned char ca = static_cast<unsigned char>(a[i]);
        unsigned char cb = static_cast<unsigned char>(b[i]);
        if (ca >= 'A' && ca <= 'Z') ca = static_cast<unsigned char>(ca - 'A' + 'a');
        if (cb >= 'A' && cb <= 'Z') cb = static_cast<unsigned char>(cb - 'A' + 'a');
        if (ca != cb) return false;
    }
    return true;
}

bool is_ascii_ws(char c) {
    return c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == '\f' || c == '\v';
}

bool is_ascii_alpha(char c) {
    return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');
}

bool is_ascii_alnum(char c) {
    return is_ascii_alpha(c) || (c >= '0' && c <= '9');
}

bool is_ascii_hex(char c) {
    return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
}

void append_utf8(std::string& out, uint32_t cp) {
    if (cp == 0 || cp > 0x10FFFF || (cp >= 0xD800 && cp <= 0xDFFF)) {
        cp = 0xFFFD;
    }
    if (cp < 0x80) {
        out.push_back(static_cast<char>(cp));
    } else if (cp < 0x800) {
        out.push_back(static_cast<char>(0xC0 | (cp >> 6)));
        out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    } else if (cp < 0x10000) {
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

bool wildcard_header(std::string_view line) {
    size_t colon = line.find(':');
    if (colon == std::string_view::npos) return false;
    std::string name = kaiwu::base::trim_ascii(line.substr(0, colon));
    std::string value = kaiwu::base::trim_ascii(line.substr(colon + 1));
    return eq_ignore_ascii_case(name, kCors) && value == "*";
}

void scan_headers(std::string_view text, std::string_view path, Audit& audit) {
    size_t pos = 0;
    size_t line_no = 1;
    while (pos <= text.size()) {
        size_t nl = text.find('\n', pos);
        std::string_view line = (nl == std::string_view::npos)
            ? text.substr(pos)
            : text.substr(pos, nl - pos);
        if (!line.empty() && line.back() == '\r') line.remove_suffix(1);
        if (wildcard_header(line)) {
            audit.finding(path, line_no, kWildcardCors);
        }
        if (nl == std::string_view::npos) break;
        pos = nl + 1;
        ++line_no;
    }
}

bool reduced_motion(std::string_view css) {
    std::vector<std::string_view> prelude;
    size_t depth = 0;
    size_t i = 0;
    const size_t n = css.size();

    auto is_word_char = [](unsigned char c) {
        return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
            (c >= '0' && c <= '9') || c == '_' || c == '-' || c == '@' || c >= 0x80;
    };

    while (i < n) {
        char c = css[i];
        if (is_ascii_ws(c)) {
            ++i;
            continue;
        }
        if (c == '/' && i + 1 < n && css[i + 1] == '*') {
            size_t end = css.find("*/", i + 2);
            i = (end == std::string_view::npos) ? n : (end + 2);
            continue;
        }
        std::string_view token;
        if (c == '"' || c == '\'') {
            size_t start = i++;
            while (i < n && css[i] != c) {
                if (css[i] == '\\' && i + 1 < n) i += 2;
                else ++i;
            }
            if (i < n) ++i;
            token = css.substr(start, i - start);
        } else if (is_word_char(static_cast<unsigned char>(c))) {
            size_t start = i++;
            while (i < n && is_word_char(static_cast<unsigned char>(css[i]))) ++i;
            token = css.substr(start, i - start);
        } else {
            token = css.substr(i, 1);
            ++i;
        }

        if (depth == 0 && (token == "{" || token == "}" || token == ";")) {
            if (token == "{" && !prelude.empty() && eq_ignore_ascii_case(prelude[0], "@media")) {
                static constexpr std::string_view kPositive[5] = {
                    "(", "prefers-reduced-motion", ":", "reduce", ")"
                };
                bool negated = false;
                size_t query_depth = 0;
                for (size_t idx = 1; idx < prelude.size(); ++idx) {
                    std::string_view tok = prelude[idx];
                    if (tok == "," && query_depth == 0) {
                        negated = false;
                    } else if (tok == "(") {
                        ++query_depth;
                    } else if (tok == ")") {
                        if (query_depth > 0) --query_depth;
                    } else if (eq_ignore_ascii_case(tok, "not")) {
                        negated = true;
                    }
                    if (!negated && idx + 5 <= prelude.size()) {
                        bool all_match = true;
                        for (size_t k = 0; k < 5; ++k) {
                            if (!eq_ignore_ascii_case(prelude[idx + k], kPositive[k])) {
                                all_match = false;
                                break;
                            }
                        }
                        if (all_match) return true;
                    }
                }
            }
            prelude.clear();
        } else {
            if (token == "(") ++depth;
            else if (token == ")" && depth > 0) --depth;
            prelude.push_back(token);
        }
    }
    return false;
}

std::string decode_html(std::string_view value) {
    if (value.find('&') == std::string_view::npos) return std::string(value);
    std::string out;
    out.reserve(value.size());
    size_t i = 0;
    const size_t n = value.size();
    while (i < n) {
        if (value[i] != '&') {
            out.push_back(value[i++]);
            continue;
        }
        size_t semi = value.find(';', i + 1);
        if (semi == std::string_view::npos || semi - i > 16) {
            out.push_back(value[i++]);
            continue;
        }
        std::string_view ent = value.substr(i + 1, semi - i - 1);
        std::string lower = kaiwu::base::to_lower_ascii(ent);
        bool matched = true;
        if (lower == "amp") {
            out.push_back('&');
        } else if (lower == "quot") {
            out.push_back('"');
        } else if (lower == "apos") {
            out.push_back('\'');
        } else if (lower == "lt") {
            out.push_back('<');
        } else if (lower == "gt") {
            out.push_back('>');
        } else if (lower.size() >= 3 && lower[0] == '#' && lower[1] == 'x') {
            uint32_t cp = 0;
            bool ok = true;
            for (size_t k = 2; k < lower.size(); ++k) {
                if (!is_ascii_hex(lower[k])) { ok = false; break; }
            }
            if (ok) {
                auto [ptr, ec] = std::from_chars(lower.data() + 2, lower.data() + lower.size(), cp, 16);
                if (ec == std::errc{} && ptr == lower.data() + lower.size()) {
                    append_utf8(out, cp == 0 ? 0xFFFDu : cp);
                } else {
                    append_utf8(out, 0xFFFDu);
                }
            } else {
                matched = false;
            }
        } else if (lower.size() >= 2 && lower[0] == '#') {
            uint32_t cp = 0;
            bool ok = true;
            for (size_t k = 1; k < lower.size(); ++k) {
                if (lower[k] < '0' || lower[k] > '9') { ok = false; break; }
            }
            if (ok) {
                auto [ptr, ec] = std::from_chars(lower.data() + 1, lower.data() + lower.size(), cp, 10);
                if (ec == std::errc{} && ptr == lower.data() + lower.size()) {
                    append_utf8(out, cp == 0 ? 0xFFFDu : cp);
                } else {
                    append_utf8(out, 0xFFFDu);
                }
            } else {
                matched = false;
            }
        } else {
            matched = false;
        }
        if (matched) {
            i = semi + 1;
        } else {
            out.push_back(value[i++]);
        }
    }
    return out;
}

// Forward declaration for HTML inline event / script scanning.
void scan_script(std::string_view text, std::string_view path, size_t first_line, Audit& audit);

size_t count_newlines(std::string_view sv) {
    size_t count = 0;
    for (char c : sv) {
        if (c == '\n') ++count;
    }
    return count;
}

void scan_html(std::string_view html, std::string_view path, Audit& audit) {
    std::string lower = kaiwu::base::to_lower_ascii(html);
    size_t cursor = 0;
    size_t line = 1;
    const size_t n = html.size();

    while (cursor < n) {
        size_t lt = html.find('<', cursor);
        if (lt == std::string_view::npos) break;
        line += count_newlines(html.substr(cursor, lt - cursor));

        size_t end = lt + 1;
        std::string_view tail = html.substr(lt);
        if (kaiwu::base::starts_with(tail, "<!--")) {
            size_t close_comment = tail.find("-->");
            end = (close_comment == std::string_view::npos) ? n : (lt + close_comment + 3);
        } else if (lt + 1 < n && is_ascii_alpha(html[lt + 1])) {
            size_t name_start = lt + 1;
            size_t p = name_start + 1;
            while (p < n && (is_ascii_alnum(html[p]) || html[p] == ':' || html[p] == '-')) ++p;
            std::string tag_name = kaiwu::base::to_lower_ascii(html.substr(name_start, p - name_start));

            // Scan attributes up to '>' respecting single/double quotes (and aborting on unquoted '<').
            size_t attrs_start = p;
            bool valid_tag = false;
            while (p < n) {
                char c = html[p];
                if (c == '>') {
                    valid_tag = true;
                    break;
                }
                if (c == '<') {
                    break;
                }
                if (c == '"' || c == '\'') {
                    size_t close_q = html.find(c, p + 1);
                    if (close_q == std::string_view::npos) break;
                    p = close_q + 1;
                    continue;
                }
                ++p;
            }

            if (valid_tag) {
                std::string_view attrs = html.substr(attrs_start, p - attrs_start);
                std::map<std::string, std::string> attributes;
                size_t ai = 0;
                while (ai < attrs.size()) {
                    while (ai < attrs.size() && (is_ascii_ws(attrs[ai]) || attrs[ai] == '/' || attrs[ai] == '=')) ++ai;
                    if (ai >= attrs.size()) break;
                    size_t kstart = ai;
                    while (ai < attrs.size() && !is_ascii_ws(attrs[ai]) && attrs[ai] != '=' && attrs[ai] != '/' && attrs[ai] != '>') {
                        ++ai;
                    }
                    std::string key = kaiwu::base::to_lower_ascii(attrs.substr(kstart, ai - kstart));
                    size_t look = ai;
                    while (look < attrs.size() && is_ascii_ws(attrs[look])) ++look;
                    std::string_view raw_val;
                    if (look < attrs.size() && attrs[look] == '=') {
                        ++look;
                        while (look < attrs.size() && is_ascii_ws(attrs[look])) ++look;
                        if (look < attrs.size() && (attrs[look] == '"' || attrs[look] == '\'')) {
                            char q = attrs[look++];
                            size_t vstart = look;
                            while (look < attrs.size() && attrs[look] != q) ++look;
                            raw_val = attrs.substr(vstart, look - vstart);
                            if (look < attrs.size()) ++look;
                        } else {
                            size_t vstart = look;
                            while (look < attrs.size() && !is_ascii_ws(attrs[look]) && attrs[look] != '>') ++look;
                            raw_val = attrs.substr(vstart, look - vstart);
                        }
                        ai = look;
                    }
                    if (!key.empty() && attributes.find(key) == attributes.end()) {
                        attributes.emplace(std::move(key), decode_html(raw_val));
                    }
                }

                if (auto it = attributes.find("data-eu-id"); it != attributes.end()) {
                    audit.trace(it->second);
                }
                if (tag_name == "meta") {
                    auto he = attributes.find("http-equiv");
                    auto ct = attributes.find("content");
                    if (he != attributes.end() && eq_ignore_ascii_case(he->second, kCors) &&
                        ct != attributes.end() && kaiwu::base::trim_ascii(ct->second) == "*") {
                        audit.finding(path, line, kWildcardCors);
                    }
                }
                for (const auto& [ak, av] : attributes) {
                    if (ak.size() > 2 && ak[0] == 'o' && ak[1] == 'n') {
                        scan_script(av, path, line, audit);
                    }
                }

                size_t tag_end = p + 1;
                bool is_raw_text =
                    tag_name == "script" || tag_name == "style" || tag_name == "textarea" ||
                    tag_name == "title" || tag_name == "xmp" || tag_name == "iframe" ||
                    tag_name == "noembed" || tag_name == "noframes" || tag_name == "noscript";
                if (is_raw_text) {
                    std::string closing = "</" + tag_name;
                    size_t search = tag_end;
                    size_t close_pos = std::string::npos;
                    while ((search = lower.find(closing, search)) != std::string::npos) {
                        size_t after = search + closing.size();
                        if (after < lower.size() &&
                            (is_ascii_ws(lower[after]) || lower[after] == '/' || lower[after] == '>')) {
                            close_pos = search;
                            break;
                        }
                        search += closing.size();
                    }
                    size_t raw_end = (close_pos == std::string::npos) ? n : close_pos;
                    std::string_view raw = html.substr(tag_end, raw_end - tag_end);
                    if (tag_name == "style") {
                        audit.reduced_motion |= reduced_motion(raw);
                    }
                    if (tag_name == "script" && attributes.find("src") == attributes.end()) {
                        bool is_js = true;
                        if (auto it = attributes.find("type"); it != attributes.end()) {
                            std::string t = kaiwu::base::to_lower_ascii(kaiwu::base::trim_ascii(it->second));
                            is_js = t.empty() || t == "module" || t == "text/javascript" ||
                                t == "application/javascript" || t == "text/ecmascript" ||
                                t == "application/ecmascript";
                        }
                        if (is_js) {
                            size_t first_line = line + count_newlines(html.substr(lt, tag_end - lt));
                            scan_script(raw, path, first_line, audit);
                        }
                    }
                    end = (close_pos == std::string::npos) ? raw_end : (close_pos + closing.size());
                } else {
                    end = tag_end;
                }
            }
        }

        line += count_newlines(html.substr(lt, end - lt));
        cursor = end;
    }
}

enum class TokKind {
    Word,
    Quoted,
    Punctuation,
    Opaque,
};

struct Token {
    std::string text;
    TokKind kind = TokKind::Punctuation;
    size_t offset = 0;
    size_t end = 0;
};

std::string decode_js_string(std::string_view input) {
    if (input.find('\\') == std::string_view::npos) {
        return std::string(input);
    }
    std::string decoded;
    decoded.reserve(input.size());
    size_t i = 0;
    const size_t n = input.size();
    while (i < n) {
        if (input[i] != '\\') {
            decoded.push_back(input[i++]);
            continue;
        }
        ++i;
        if (i >= n) break;
        char esc = input[i++];
        switch (esc) {
            case '\r':
                if (i < n && input[i] == '\n') ++i;
                break;
            case '\n':
                break;
            case 'n': decoded.push_back('\n'); break;
            case 'r': decoded.push_back('\r'); break;
            case 't': decoded.push_back('\t'); break;
            case 'b': decoded.push_back('\x08'); break;
            case 'f': decoded.push_back('\x0c'); break;
            case 'v': decoded.push_back('\x0b'); break;
            case 'u':
            case 'x': {
                std::string digits;
                if (esc == 'u' && i < n && input[i] == '{') {
                    ++i;
                    while (i < n && input[i] != '}') {
                        digits.push_back(input[i++]);
                    }
                    if (i < n && input[i] == '}') ++i;
                } else {
                    size_t take = (esc == 'u') ? 4 : 2;
                    for (size_t k = 0; k < take && i < n; ++k) {
                        digits.push_back(input[i++]);
                    }
                }
                uint32_t cp = 0;
                auto [ptr, ec] = std::from_chars(digits.data(), digits.data() + digits.size(), cp, 16);
                if (ec == std::errc{} && ptr == digits.data() + digits.size() && !digits.empty()) {
                    append_utf8(decoded, cp);
                } else {
                    append_utf8(decoded, 0xFFFDu);
                }
                break;
            }
            default:
                if (esc >= '0' && esc <= '7') {
                    uint32_t val = static_cast<uint32_t>(esc - '0');
                    int extra = (val < 4) ? 2 : 1;
                    for (int k = 0; k < extra && i < n && input[i] >= '0' && input[i] <= '7'; ++k) {
                        val = val * 8 + static_cast<uint32_t>(input[i++] - '0');
                    }
                    append_utf8(decoded, val);
                } else {
                    decoded.push_back(esc);
                }
                break;
        }
    }
    return decoded;
}

bool can_start_regex(const Token* previous) {
    if (!previous) return true;
    if (previous->kind == TokKind::Quoted) return false;
    std::string_view t = previous->text;
    return t == "=" || t == "(" || t == "[" || t == "{" || t == "," ||
        t == ";" || t == ":" || t == "?" || t == "!" || t == "&&" ||
        t == "||" || t == "=>" || t == "return" || t == "yield" || t == "throw";
}

std::optional<size_t> regex_end(std::string_view script) {
    size_t cursor = 1;
    bool char_class = false;
    while (cursor < script.size()) {
        char ch = script[cursor];
        if (ch == '\\') {
            cursor += 2;
            continue;
        }
        if (ch == '\n' || ch == '\r') return std::nullopt;
        if (ch == '[') {
            char_class = true;
        } else if (ch == ']') {
            char_class = false;
        } else if (ch == '/' && !char_class) {
            ++cursor;
            while (cursor < script.size() && is_ascii_alpha(script[cursor])) ++cursor;
            return cursor;
        }
        ++cursor;
    }
    return std::nullopt;
}

size_t utf8_char_len(unsigned char lead) {
    if (lead < 0x80) return 1;
    if ((lead & 0xE0) == 0xC0) return 2;
    if ((lead & 0xF0) == 0xE0) return 3;
    if ((lead & 0xF8) == 0xF0) return 4;
    return 1;
}

// Matches JS identifier segment or unicode escape \uXXXX / \u{...}
std::optional<size_t> match_js_word(std::string_view rest) {
    size_t pos = 0;
    const size_t n = rest.size();

    auto match_unicode_escape = [&](size_t at) -> size_t {
        if (at + 1 >= n || rest[at] != '\\' || rest[at + 1] != 'u') return 0;
        if (at + 2 < n && rest[at + 2] == '{') {
            size_t p = at + 3;
            while (p < n && is_ascii_hex(rest[p])) ++p;
            if (p > at + 3 && p < n && rest[p] == '}') return p + 1 - at;
            return 0;
        }
        if (at + 6 <= n &&
            is_ascii_hex(rest[at + 2]) && is_ascii_hex(rest[at + 3]) &&
            is_ascii_hex(rest[at + 4]) && is_ascii_hex(rest[at + 5])) {
            return 6;
        }
        return 0;
    };

    auto is_start = [&](size_t at, size_t& step) -> bool {
        if (size_t esc = match_unicode_escape(at); esc > 0) {
            step = esc;
            return true;
        }
        unsigned char c = static_cast<unsigned char>(rest[at]);
        if (c == '$' || c == '_' || is_ascii_alpha(static_cast<char>(c))) {
            step = 1;
            return true;
        }
        if (c >= 0x80) {
            // Non-ASCII UTF-8 sequence (exclude BOM EF BB BF and line/paragraph sep E2 80 A8/A9 and NBSP C2 A0)
            if (at + 3 <= n && c == 0xEF &&
                static_cast<unsigned char>(rest[at + 1]) == 0xBB &&
                static_cast<unsigned char>(rest[at + 2]) == 0xBF) {
                return false;
            }
            if (at + 3 <= n && c == 0xE2 &&
                static_cast<unsigned char>(rest[at + 1]) == 0x80 &&
                (static_cast<unsigned char>(rest[at + 2]) == 0xA8 ||
                 static_cast<unsigned char>(rest[at + 2]) == 0xA9)) {
                return false;
            }
            step = (std::min)(utf8_char_len(c), n - at);
            return true;
        }
        return false;
    };

    auto is_continue = [&](size_t at, size_t& step) -> bool {
        if (is_start(at, step)) return true;
        unsigned char c = static_cast<unsigned char>(rest[at]);
        if (c >= '0' && c <= '9') {
            step = 1;
            return true;
        }
        return false;
    };

    size_t step = 0;
    if (!is_start(0, step)) return std::nullopt;
    pos += step;
    while (pos < n && is_continue(pos, step)) {
        pos += step;
    }
    return pos;
}

std::vector<Token> script_tokens(std::string_view input) {
    static constexpr std::string_view kOperators[] = {
        ">>>=", "===", "!==", "**=", "&&=", "||=", "??=", ">>=", "<<=",
        "==", "!=", "=>", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=",
        "++", "--", "?.", "<=", ">=", "&&", "||", "??",
    };

    std::vector<Token> tokens;
    size_t cursor = 0;
    const size_t n = input.size();
    size_t braces = 0;
    std::vector<size_t> template_braces;
    bool template_tail = false;

    while (cursor < n) {
        size_t start = cursor;
        char byte = input[cursor];

        if (template_tail || byte == '\'' || byte == '"' || byte == '`') {
            char quote = template_tail ? '`' : byte;
            bool tail = template_tail;
            template_tail = false;
            size_t content = start + (tail ? 0 : 1);
            cursor = content;
            while (cursor < n) {
                char next = input[cursor];
                if (next == quote || (quote == '`' && cursor + 1 < n && next == '$' && input[cursor + 1] == '{')) {
                    break;
                }
                cursor = (std::min)(cursor + (next == '\\' ? 2u : 1u), n);
            }
            if (cursor < n && input[cursor] == quote && !tail) {
                tokens.push_back(Token{
                    decode_js_string(input.substr(content, cursor - content)),
                    TokKind::Quoted,
                    start,
                    cursor + 1,
                });
            } else {
                tokens.push_back(Token{"", TokKind::Opaque, start, cursor});
            }
            if (cursor < n && input[cursor] == '$') {
                ++braces;
                template_braces.push_back(braces);
                tokens.push_back(Token{"{", TokKind::Punctuation, cursor + 1, cursor + 2});
                cursor += 2;
            } else {
                cursor = (std::min)(cursor + 1, n);
            }
            continue;
        }

        std::string_view rest = input.substr(cursor);
        if (is_ascii_ws(byte)) {
            ++cursor;
        } else if (rest.size() >= 3 &&
                   static_cast<unsigned char>(rest[0]) == 0xEF &&
                   static_cast<unsigned char>(rest[1]) == 0xBB &&
                   static_cast<unsigned char>(rest[2]) == 0xBF) {
            cursor += 3;
        } else if (kaiwu::base::starts_with(rest, "//") || (cursor == 0 && kaiwu::base::starts_with(rest, "#!"))) {
            size_t nl = rest.find('\n');
            cursor += (nl == std::string_view::npos) ? rest.size() : nl;
        } else if (kaiwu::base::starts_with(rest, "/*")) {
            size_t end_c = rest.find("*/", 2);
            cursor += (end_c == std::string_view::npos) ? rest.size() : (end_c + 2);
        } else if (byte == '/' && can_start_regex(tokens.empty() ? nullptr : &tokens.back())) {
            if (auto r_end = regex_end(rest)) {
                cursor += *r_end;
                tokens.push_back(Token{std::string(input.substr(start, cursor - start)), TokKind::Opaque, start, cursor});
            } else {
                // Fall through as operator '/' or '/='
                size_t len = (rest.size() >= 2 && rest[1] == '=') ? 2 : 1;
                cursor += len;
                tokens.push_back(Token{std::string(input.substr(start, len)), TokKind::Punctuation, start, cursor});
            }
        } else if (auto wlen = match_js_word(rest)) {
            cursor += *wlen;
            tokens.push_back(Token{
                decode_js_string(input.substr(start, cursor - start)),
                TokKind::Word,
                start,
                cursor,
            });
        } else {
            size_t step = 0;
            for (std::string_view op : kOperators) {
                if (kaiwu::base::starts_with(rest, op)) {
                    step = op.size();
                    break;
                }
            }
            if (step == 0) {
                step = (std::min)(utf8_char_len(static_cast<unsigned char>(byte)), n - cursor);
            }
            cursor += step;
            if (byte == '{') {
                ++braces;
            } else if (byte == '}') {
                if (!template_braces.empty() && template_braces.back() == braces) {
                    template_braces.pop_back();
                    template_tail = true;
                }
                if (braces > 0) --braces;
            }
            tokens.push_back(Token{std::string(input.substr(start, cursor - start)), TokKind::Punctuation, start, cursor});
        }
    }
    return tokens;
}

struct Script {
    std::vector<Token> tokens;
    std::vector<std::optional<size_t>> partners;

    explicit Script(std::string_view input) : tokens(script_tokens(input)), partners(tokens.size()) {
        std::vector<size_t> stack;
        for (size_t i = 0; i < tokens.size(); ++i) {
            if (tokens[i].kind != TokKind::Punctuation) continue;
            std::string_view t = tokens[i].text;
            if (t == "(" || t == "[" || t == "{") {
                stack.push_back(i);
            } else if (t == ")" || t == "]" || t == "}") {
                if (!stack.empty()) {
                    size_t open = stack.back();
                    stack.pop_back();
                    partners[open] = i;
                    partners[i] = open;
                }
            }
        }
    }

    std::string_view syntax(size_t index) const {
        if (index >= tokens.size()) return "";
        if (tokens[index].kind == TokKind::Word || tokens[index].kind == TokKind::Punctuation) {
            return tokens[index].text;
        }
        return "";
    }

    size_t range_end(size_t start, size_t end, std::string_view delim) const {
        size_t index = start;
        while (index < end && syntax(index) != delim) {
            if (partners[index].has_value() && *partners[index] > index) {
                index = *partners[index] + 1;
            } else {
                ++index;
            }
        }
        return index;
    }

    std::optional<std::string_view> literal(size_t start, size_t end) const {
        while (start < end && syntax(start) == "(" && partners[start].has_value() && *partners[start] + 1 == end) {
            ++start;
            --end;
        }
        if (end == start + 3 && syntax(start + 1) == "as" && syntax(start + 2) == "const") {
            end -= 2;
        }
        if (end == start + 1 && start < tokens.size() && tokens[start].kind == TokKind::Quoted) {
            return tokens[start].text;
        }
        return std::nullopt;
    }

    std::optional<std::pair<std::string_view, size_t>> name(size_t index) const {
        if (index >= tokens.size()) return std::nullopt;
        const Token& current = tokens[index];
        if (current.kind != TokKind::Word && current.kind != TokKind::Quoted) return std::nullopt;
        size_t start = index;
        size_t end = index + 1;
        while (start > 0 && syntax(start - 1) == "(" && partners[start - 1] == end) {
            --start;
            ++end;
        }
        bool computed = start > 0 && syntax(start - 1) == "[" && partners[start - 1] == end;
        return std::make_pair(std::string_view(current.text), computed ? (end + 1) : (index + 1));
    }

    std::optional<std::string_view> property_value(std::string_view source, size_t start) const {
        size_t end = 0;
        if (syntax(start) == "(") {
            if (!partners[start].has_value()) return std::nullopt;
            end = *partners[start] + 1;
        } else {
            end = start + 1;
        }
        if (syntax(end) == "as" && syntax(end + 1) == "const") {
            end += 2;
        }
        auto val = literal(start, end);
        if (!val.has_value()) return std::nullopt;
        std::string_view next_syn = syntax(end);
        bool continues =
            next_syn == "(" || next_syn == "[" || next_syn == "." || next_syn == "?." ||
            next_syn == "?" || next_syn == "+" || next_syn == "-" || next_syn == "*" ||
            next_syn == "/" || next_syn == "%" || next_syn == "|" || next_syn == "&" ||
            next_syn == "^" || next_syn == "&&" || next_syn == "||" || next_syn == "??" ||
            next_syn == "==" || next_syn == "===" || next_syn == "!=" || next_syn == "!==" ||
            next_syn == "<" || next_syn == ">" || next_syn == "<=" || next_syn == ">=" ||
            next_syn == "as" || next_syn == "in" || next_syn == "instanceof";
        if (end >= tokens.size() || next_syn == "," || next_syn == "}" || next_syn == ";") {
            return val;
        }
        if (end == 0) return std::nullopt;
        const Token& prev = tokens[end - 1];
        const Token& next = tokens[end];
        if (!continues && prev.end <= next.offset && next.offset <= source.size()) {
            std::string_view gap = source.substr(prev.end, next.offset - prev.end);
            bool has_line_break = gap.find('\n') != std::string_view::npos ||
                gap.find('\r') != std::string_view::npos ||
                gap.find("\xE2\x80\xA8") != std::string_view::npos ||
                gap.find("\xE2\x80\xA9") != std::string_view::npos;
            if (has_line_break) return val;
        }
        return std::nullopt;
    }

    bool object_matches(size_t start, size_t end, std::string_view property, std::string_view expected) const {
        while (start < end && syntax(start) == "(" && partners[start].has_value() && *partners[start] + 1 == end) {
            ++start;
            --end;
        }
        if (start >= end || syntax(start) != "{" || !partners[start].has_value() || *partners[start] + 1 != end) {
            return false;
        }
        size_t idx = start + 1;
        while (idx + 2 < end) {
            size_t value_end = range_end(idx, end - 1, ",");
            size_t key_index = idx + (syntax(idx) == "[" ? 1 : 0);
            if (auto nm = name(key_index)) {
                auto [kname, after] = *nm;
                if (kname == property && syntax(after) == ":") {
                    if (auto lit = literal(after + 1, value_end)) {
                        if (kaiwu::base::trim_ascii(*lit) == expected) {
                            return true;
                        }
                    }
                }
            }
            idx = value_end + 1;
        }
        return false;
    }

    size_t reference_end(size_t index) const {
        for (;;) {
            std::string_view s = syntax(index);
            if ((s == "." || s == "?.") && index + 1 < tokens.size() && tokens[index + 1].kind == TokKind::Word) {
                index += 2;
            } else if (s == "?." && syntax(index + 1) == "[") {
                index += 1;
            } else if (s == "[" && partners[index].has_value()) {
                index = *partners[index] + 1;
            } else {
                return index;
            }
        }
    }
};

bool is_assignment(std::string_view op) {
    return op == "=" || op == "+=" || op == "-=" || op == "*=" || op == "/=" ||
        op == "%=" || op == "**=" || op == "|=" || op == "^=" || op == "&=" ||
        op == "&&=" || op == "||=" || op == "??=" || op == "<<=" || op == ">>=" ||
        op == ">>>=" || op == "++" || op == "--";
}

void scan_call(
    const Script& script,
    std::string_view name,
    size_t open,
    size_t close,
    std::string_view path,
    size_t line,
    Audit& audit) {
    size_t first = script.range_end(open + 1, close, ",");
    if (first == close) return;
    size_t second = script.range_end(first + 1, close, ",");
    auto left = script.literal(open + 1, first);
    auto right = script.literal(first + 1, second);
    size_t third = script.range_end((std::min)(second + 1, close), close, ",");

    if (name == "setAttribute" && left == "data-eu-id" && right.has_value()) {
        audit.trace(*right);
    }
    if ((name == "set" || name == "append" || name == "header" || name == "setHeader" || name == "appendHeader") &&
        left.has_value() && eq_ignore_ascii_case(*left, kCors) &&
        right.has_value() && kaiwu::base::trim_ascii(*right) == "*") {
        audit.finding(path, line, kWildcardCors);
    }
    if (name == "defineProperty" || name == "defineProperties" || name == "set" || name == "deleteProperty") {
        bool target_mentions_probe = false;
        for (size_t i = open + 1; i < first && i < script.tokens.size(); ++i) {
            if (script.tokens[i].text == kProbe) {
                target_mentions_probe = true;
                break;
            }
        }
        if (right == kProbe || target_mentions_probe) {
            audit.finding(path, line, kProbeReplacement);
        }
    }
    if (name == "defineProperty" &&
        right.has_value() && eq_ignore_ascii_case(*right, kCors) &&
        script.object_matches(second + 1, third, "value", "*")) {
        audit.finding(path, line, kWildcardCors);
    }
    if (name == "postMessage" &&
        (right == "*" || script.object_matches(first + 1, second, "targetOrigin", "*"))) {
        audit.finding(path, line, kWildcardMessage);
    }
}

void scan_script(std::string_view text, std::string_view path, size_t first_line, Audit& audit) {
    Script script(text);
    size_t line = first_line;
    size_t prev_offset = 0;

    for (size_t index = 0; index < script.tokens.size(); ++index) {
        const Token& tok = script.tokens[index];
        if (tok.offset >= prev_offset && tok.offset <= text.size()) {
            line += count_newlines(text.substr(prev_offset, tok.offset - prev_offset));
            prev_offset = tok.offset;
        }
        if (tok.kind == TokKind::Quoted) {
            size_t p = 0;
            while (p <= tok.text.size()) {
                size_t nl = tok.text.find('\n', p);
                std::string_view ln = (nl == std::string::npos)
                    ? std::string_view(tok.text).substr(p)
                    : std::string_view(tok.text).substr(p, nl - p);
                if (!ln.empty() && ln.back() == '\r') ln.remove_suffix(1);
                if (wildcard_header(ln)) {
                    audit.finding(path, line, kWildcardCors);
                    break;
                }
                if (nl == std::string::npos) break;
                p = nl + 1;
            }
        }

        std::string_view syn = script.syntax(index);
        if (syn == "delete" || syn == "++" || syn == "--") {
            size_t operand = index + 1;
            while (script.syntax(operand) == "(") ++operand;
            size_t end = script.reference_end(operand + 1);
            bool has_probe = false;
            for (size_t k = operand; k < end && k < script.tokens.size(); ++k) {
                if (script.tokens[k].text == kProbe) {
                    has_probe = true;
                    break;
                }
            }
            if (has_probe) {
                audit.finding(path, line, syn == "delete" ? "Probe deletion" : kProbeReplacement);
            }
        }

        auto nm = script.name(index);
        if (!nm.has_value()) continue;
        auto [name, after] = *nm;

        if (name == kProbe) {
            size_t end = script.reference_end(after);
            while (script.syntax(end) == ")") {
                end = script.reference_end(end + 1);
            }
            std::string_view previous = (index > 0) ? script.syntax(index - 1) : "";
            bool defines_method = script.syntax(after) == "(" &&
                after < script.partners.size() && script.partners[after].has_value() &&
                script.syntax(*script.partners[after] + 1) == "{";
            if (script.syntax(after) == ":" ||
                is_assignment(script.syntax(end)) ||
                defines_method ||
                previous == "let" || previous == "const" || previous == "var" ||
                previous == "function" || previous == "class") {
                audit.finding(path, line, kProbeReplacement);
            }
        }

        // JSX: data-eu-id="..." or data-eu-id={"..."}
        if (name == "data" &&
            script.syntax(after) == "-" &&
            script.syntax(after + 1) == "eu" &&
            script.syntax(after + 2) == "-" &&
            script.syntax(after + 3) == "id" &&
            script.syntax(after + 4) == "=") {
            size_t val = after + 5;
            if (script.syntax(val) == "{") {
                if (val < script.partners.size() && script.partners[val].has_value()) {
                    if (auto id = script.literal(val + 1, *script.partners[val])) {
                        audit.trace(*id);
                    }
                }
            } else if (auto id = script.literal(val, val + 1)) {
                audit.trace(decode_html(*id));
            }
        }

        if ((name == "data-eu-id" && script.syntax(after) == ":") ||
            (name == "euId" && script.syntax(after) == "=" && index >= 2 && script.syntax(index - 2) == "dataset")) {
            if (auto id = script.property_value(text, after + 1)) {
                audit.trace(*id);
            }
        }

        if (eq_ignore_ascii_case(name, kCors) &&
            (script.syntax(after) == ":" || is_assignment(script.syntax(after)))) {
            if (auto val = script.property_value(text, after + 1)) {
                if (kaiwu::base::trim_ascii(*val) == "*") {
                    audit.finding(path, line, kWildcardCors);
                }
            }
        }

        if (name == "setAttribute" || name == "set" || name == "append" ||
            name == "header" || name == "setHeader" || name == "appendHeader" ||
            name == "defineProperty" || name == "defineProperties" ||
            name == "deleteProperty" || name == "postMessage") {
            size_t open = after + (script.syntax(after) == "?." ? 1 : 0);
            if (script.syntax(open) == "(" && open < script.partners.size() && script.partners[open].has_value()) {
                scan_call(script, name, open, *script.partners[open], path, line, audit);
            }
        }
    }
}

bool is_reparse_point(const std::filesystem::path& p) {
    DWORD attrs = GetFileAttributesW(p.c_str());
    return attrs != INVALID_FILE_ATTRIBUTES && (attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0;
}

void walk_dir_no_symlinks(
    const std::filesystem::path& root,
    const std::filesystem::path& dir,
    Audit& audit,
    size_t& scanned) {
    std::error_code ec;
    for (std::filesystem::directory_iterator it(dir, ec), end; !ec && it != end; it.increment(ec)) {
        const auto& p = it->path();
        if (is_reparse_point(p)) continue;

        std::string fname = kaiwu::base::wide_to_utf8(p.filename().wstring());
        std::error_code st_ec;
        auto status = std::filesystem::symlink_status(p, st_ec);
        if (st_ec) continue;
        if (std::filesystem::is_symlink(status)) continue;

        if (std::filesystem::is_directory(status)) {
            if (fname == ".git" || fname == "node_modules") continue;
            walk_dir_no_symlinks(root, p, audit, scanned);
            continue;
        }
        if (!std::filesystem::is_regular_file(status)) continue;

        std::filesystem::path rel = std::filesystem::relative(p, root, st_ec);
        std::string relative = kaiwu::base::path_to_utf8(st_ec ? p : rel);
        std::replace(relative.begin(), relative.end(), '\\', '/');

        std::string ext = kaiwu::base::to_lower_ascii(kaiwu::base::wide_to_utf8(p.extension().wstring()));
        if (!ext.empty() && ext[0] == '.') ext.erase(ext.begin());

        auto read_text = [&]() -> std::string {
            std::string err;
            auto content = kaiwu::base::read_file_text(p, &err);
            if (!content.has_value()) {
                throw VerifierError::path_io(p, err);
            }
            return std::move(*content);
        };

        if (ext == "js" || ext == "jsx" || ext == "ts" || ext == "tsx" ||
            ext == "mjs" || ext == "cjs" || ext == "mts" || ext == "cts") {
            scan_script(read_text(), relative, 1, audit);
        } else if (ext == "css") {
            audit.reduced_motion |= reduced_motion(read_text());
        } else if (ext == "html" || ext == "htm") {
            scan_html(read_text(), relative, audit);
        } else if (ext == "headers" || fname == "_headers") {
            scan_headers(read_text(), relative, audit);
        } else {
            continue;
        }
        ++scanned;
    }
    if (ec) {
        throw VerifierError::audit(ec.message());
    }
}

void scan_tree(const std::filesystem::path& root, Audit& audit) {
    std::error_code ec;
    if (!std::filesystem::is_directory(root, ec) || ec) {
        throw VerifierError::audit("Expected a source directory at " + kaiwu::base::path_to_utf8(root));
    }
    size_t scanned = 0;
    walk_dir_no_symlinks(root, root, audit, scanned);
    if (scanned == 0) {
        throw VerifierError::audit("No supported static inputs in " + kaiwu::base::path_to_utf8(root));
    }
}

} // namespace

AstAuditResult run_static_ast_audit(
    const std::filesystem::path& source_dir,
    const std::filesystem::path& artifact_dir) {
    Audit audit;
    std::set<std::wstring> roots;
    for (const auto* dir : {&source_dir, &artifact_dir}) {
        std::error_code ec;
        auto root = std::filesystem::canonical(*dir, ec);
        if (ec) {
            throw VerifierError::path_io(*dir, ec.message());
        }
        std::wstring key = root.wstring();
        for (wchar_t& ch : key) {
            if (ch >= L'A' && ch <= L'Z') ch = static_cast<wchar_t>(ch - L'A' + L'a');
        }
        if (roots.insert(std::move(key)).second) {
            scan_tree(root, audit);
        }
    }

    AstAuditResult res;
    res.passed = audit.findings.empty();
    res.static_trace_ids.assign(audit.traces.begin(), audit.traces.end());
    res.forbidden_patterns_found.assign(audit.findings.begin(), audit.findings.end());
    res.has_reduced_motion_query = audit.reduced_motion;
    return res;
}

} // namespace kaiwu::verifier
