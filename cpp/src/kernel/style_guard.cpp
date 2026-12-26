#include "kernel/operators.hpp"
#include "kernel/model.hpp"

#include <algorithm>
#include <cctype>
#include <cstdio>
#include <string>
#include <string_view>
#include <unordered_map>
#include <vector>

#include "base/fs_util.hpp"
#include "base/json.hpp"

namespace kaiwu::kernel {

using namespace kaiwu::contracts;

namespace {

KernelError style_violation(std::string_view code, std::string_view detail) {
    return KernelError(STYLE_PATCH_FORBIDDEN, std::string(code) + " " + std::string(detail));
}

KernelError style_invalid() {
    return style_violation("FORBIDDEN_AT_RULE", "Unsupported or invalid stylesheet syntax.");
}

size_t utf16_length(std::string_view s) {
    size_t count = 0;
    size_t i = 0;
    while (i < s.size()) {
        unsigned char c = static_cast<unsigned char>(s[i]);
        if (c < 0x80) {
            ++count;
            ++i;
        } else if ((c & 0xE0) == 0xC0) {
            ++count;
            i += 2;
        } else if ((c & 0xF0) == 0xE0) {
            ++count;
            i += 3;
        } else if ((c & 0xF8) == 0xF0) {
            count += 2;
            i += 4;
        } else {
            ++count;
            ++i;
        }
    }
    return count;
}

bool decode_utf8(std::string_view s, uint32_t& cp, size_t& len) {
    if (s.empty()) return false;
    unsigned char b0 = static_cast<unsigned char>(s[0]);
    if (b0 < 0x80) {
        cp = b0;
        len = 1;
        return true;
    }
    if ((b0 & 0xE0) == 0xC0 && s.size() >= 2) {
        cp = ((b0 & 0x1Fu) << 6) | (static_cast<unsigned char>(s[1]) & 0x3Fu);
        len = 2;
        return true;
    }
    if ((b0 & 0xF0) == 0xE0 && s.size() >= 3) {
        cp = ((b0 & 0x0Fu) << 12) |
             ((static_cast<unsigned char>(s[1]) & 0x3Fu) << 6) |
             (static_cast<unsigned char>(s[2]) & 0x3Fu);
        len = 3;
        return true;
    }
    if ((b0 & 0xF8) == 0xF0 && s.size() >= 4) {
        cp = ((b0 & 0x07u) << 18) |
             ((static_cast<unsigned char>(s[1]) & 0x3Fu) << 12) |
             ((static_cast<unsigned char>(s[2]) & 0x3Fu) << 6) |
             (static_cast<unsigned char>(s[3]) & 0x3Fu);
        len = 4;
        return true;
    }
    cp = 0xFFFD;
    len = 1;
    return true;
}

void append_utf8(std::string& out, uint32_t cp) {
    if (cp > 0x10FFFF || (cp >= 0xD800 && cp <= 0xDFFF)) {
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

bool is_control_cp(uint32_t cp) {
    return (cp <= 0x1F) || (cp >= 0x7F && cp <= 0x9F);
}

bool is_css_space(uint32_t cp) {
    return cp == ' ' || cp == '\t' || cp == '\r' || cp == '\n' || cp == '\f';
}

bool is_word_cp(uint32_t cp) {
    if (cp >= 0x80) return true;
    return (cp >= '0' && cp <= '9') || (cp >= 'A' && cp <= 'Z') ||
           (cp >= 'a' && cp <= 'z') || cp == '-' || cp == '_';
}

bool is_ascii_hex(uint32_t cp) {
    return (cp >= '0' && cp <= '9') || (cp >= 'a' && cp <= 'f') || (cp >= 'A' && cp <= 'F');
}

uint32_t hex_digit(uint32_t cp) {
    if (cp >= '0' && cp <= '9') return cp - '0';
    if (cp >= 'a' && cp <= 'f') return cp - 'a' + 10;
    return cp - 'A' + 10;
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

bool peek_cp(std::string_view input, uint32_t& cp, size_t& len) {
    return decode_utf8(input, cp, len);
}

std::optional<uint32_t> take_cp(std::string_view& input) {
    uint32_t cp = 0;
    size_t len = 0;
    if (!decode_utf8(input, cp, len)) return std::nullopt;
    input.remove_prefix(len);
    return cp;
}

enum class TokenKind {
    Word,
    String,
    Mark,
};

struct Token {
    std::string_view raw;
    std::string decoded;
    TokenKind kind = TokenKind::Mark;
    char mark_char = 0;
    bool space_before = false;

    bool word(std::string_view value) const {
        return kind == TokenKind::Word && iequals_ascii(decoded, value);
    }

    bool mark(char m) const {
        return kind == TokenKind::Mark && mark_char == m;
    }

    std::optional<std::string_view> name() const {
        if (kind == TokenKind::Word || kind == TokenKind::String) {
            return std::string_view(decoded);
        }
        return std::nullopt;
    }
};

std::optional<uint32_t> parse_escape(std::string_view& input, bool quoted) {
    uint32_t first = 0;
    size_t len = 0;
    if (!peek_cp(input, first, len)) {
        throw style_invalid();
    }
    if (is_ascii_hex(first)) {
        int digits = 0;
        uint32_t value = 0;
        while (digits < 6) {
            uint32_t ch = 0;
            size_t clen = 0;
            if (!peek_cp(input, ch, clen) || !is_ascii_hex(ch)) break;
            input.remove_prefix(clen);
            ++digits;
            value = value * 16 + hex_digit(ch);
        }
        uint32_t next = 0;
        size_t nlen = 0;
        if (peek_cp(input, next, nlen) && is_css_space(next)) {
            input.remove_prefix(nlen);
            if (next == '\r' && !input.empty() && input[0] == '\n') {
                input.remove_prefix(1);
            }
        }
        if (value == 0 || value > 0x10FFFF || (value >= 0xD800 && value <= 0xDFFF)) {
            return 0xFFFDu;
        }
        return value;
    }
    input.remove_prefix(len);
    if (first == '\r' || first == '\n' || first == '\f') {
        if (!quoted) throw style_invalid();
        if (first == '\r' && !input.empty() && input[0] == '\n') {
            input.remove_prefix(1);
        }
        return std::nullopt;
    }
    return (first == 0) ? 0xFFFDu : first;
}

std::vector<Token> tokenize(std::string_view css) {
    std::string_view input = css;
    std::vector<Token> tokens;
    bool space_before = false;
    while (!input.empty()) {
        uint32_t cp = 0;
        size_t clen = 0;
        peek_cp(input, cp, clen);
        if (is_css_space(cp)) {
            input.remove_prefix(clen);
            space_before = true;
            continue;
        }
        if (input.size() >= 2 && input[0] == '/' && input[1] == '*') {
            auto end = input.find("*/", 2);
            if (end == std::string_view::npos) throw style_invalid();
            input.remove_prefix(end + 2);
            space_before = true;
            continue;
        }
        std::string_view start = input;
        std::string decoded;
        TokenKind kind = TokenKind::Mark;
        char mark_ch = 0;
        if (cp == '"' || cp == '\'') {
            uint32_t quote = cp;
            input.remove_prefix(clen);
            for (;;) {
                auto val = take_cp(input);
                if (!val.has_value()) throw style_invalid();
                if (*val == quote) break;
                if (*val == '\\') {
                    if (auto esc = parse_escape(input, true); esc.has_value()) {
                        append_utf8(decoded, *esc);
                    }
                } else if (*val == '\r' || *val == '\n' || *val == '\f' || *val == 0) {
                    throw style_invalid();
                } else {
                    append_utf8(decoded, *val);
                }
            }
            kind = TokenKind::String;
        } else if (cp == '\\' || is_word_cp(cp)) {
            while (!input.empty()) {
                uint32_t front = 0;
                size_t flen = 0;
                peek_cp(input, front, flen);
                if (front == '\\') {
                    input.remove_prefix(flen);
                    if (auto esc = parse_escape(input, false); esc.has_value()) {
                        append_utf8(decoded, *esc);
                    }
                } else if (is_word_cp(front)) {
                    input.remove_prefix(flen);
                    append_utf8(decoded, front);
                } else {
                    break;
                }
            }
            kind = TokenKind::Word;
        } else {
            if (is_control_cp(cp)) throw style_invalid();
            input.remove_prefix(clen);
            append_utf8(decoded, cp);
            kind = TokenKind::Mark;
            mark_ch = (cp < 0x80) ? static_cast<char>(cp) : 0;
        }
        std::string_view raw = start.substr(0, start.size() - input.size());
        tokens.push_back(Token{raw, std::move(decoded), kind, mark_ch, space_before});
        space_before = false;
    }
    return tokens;
}

std::string css_string(std::string_view text) {
    std::string out = "\"";
    std::string_view rest = text;
    while (!rest.empty()) {
        uint32_t cp = *take_cp(rest);
        if (cp == '"' || cp == '\\') {
            out.push_back('\\');
            out.push_back(static_cast<char>(cp));
        } else if (is_control_cp(cp) || cp == '<') {
            char buf[16];
            std::snprintf(buf, sizeof(buf), "\\%x ", cp);
            out += buf;
        } else {
            append_utf8(out, cp);
        }
    }
    out.push_back('"');
    return out;
}

std::string css_identifier(std::string_view text) {
    std::string out;
    std::string_view rest = text;
    size_t pos = 0;
    while (!rest.empty()) {
        uint32_t cp = *take_cp(rest);
        if (is_word_cp(cp) && (pos > 0 || !(cp >= '0' && cp <= '9'))) {
            append_utf8(out, cp);
        } else {
            char buf[16];
            std::snprintf(buf, sizeof(buf), "\\%x ", cp);
            out += buf;
        }
        ++pos;
    }
    return out;
}

template <typename ReplFn>
std::string render_with(
    const Token* tokens,
    size_t count,
    bool selector,
    ReplFn&& replacement) {
    std::string out;
    const Token* previous = nullptr;
    for (size_t i = 0; i < count; ++i) {
        const Token& token = tokens[i];
        if (previous) {
            auto compact = [selector](const Token& t) {
                return t.mark(',') || t.mark('=') ||
                       (selector && (t.mark('>') || t.mark('+') || t.mark('~'))) ||
                       (!selector && t.mark(':'));
            };
            if (token.space_before && !compact(*previous) && !compact(token) &&
                !previous->mark('(') && !previous->mark('[') &&
                !token.mark(')') && !token.mark(']')) {
                out.push_back(' ');
            }
        }
        if (auto repl = replacement(i, token); repl.has_value()) {
            out += *repl;
        } else {
            out += token.raw;
        }
        previous = &token;
    }
    return out;
}

std::string render_tokens(const Token* tokens, size_t count, bool selector) {
    return render_with(tokens, count, selector, [](size_t, const Token&) -> std::optional<std::string> {
        return std::nullopt;
    });
}

void check_script_syntax(std::string_view lower_text) {
    for (std::string_view term : {"<script", "</style", "javascript:", "expression("}) {
        if (lower_text.find(term) != std::string_view::npos) {
            throw style_violation("FORBIDDEN_SCRIPT_INJECTION", "Script or HTML syntax in stylesheet.");
        }
    }
}

void check_url(std::string_view value) {
    std::string normalized;
    auto trimmed = kaiwu::base::trim_ascii(value);
    normalized.reserve(trimmed.size());
    for (unsigned char c : trimmed) {
        if (c == '\t' || c == '\r' || c == '\n') continue;
        normalized.push_back(static_cast<char>(std::tolower(c)));
    }
    check_script_syntax(normalized);
    if (kaiwu::base::starts_with(normalized, "http:") ||
        kaiwu::base::starts_with(normalized, "https:") ||
        kaiwu::base::starts_with(normalized, "//")) {
        throw style_violation("FORBIDDEN_EXTERNAL_URL", value);
    }
}

void check_values(const Token* tokens, size_t count) {
    std::vector<std::string_view> functions;
    for (size_t i = 0; i < count; ++i) {
        const Token& token = tokens[i];
        if (token.kind == TokenKind::String) {
            auto normalized = kaiwu::base::to_lower_ascii(token.decoded);
            check_script_syntax(normalized);
            bool in_url_fn = std::any_of(functions.begin(), functions.end(), [](std::string_view fn) {
                return fn == "url" || fn == "image-set" || fn == "-webkit-image-set";
            });
            if (in_url_fn) {
                check_url(token.decoded);
            }
        }
        if (token.mark('(')) {
            const Token* name = nullptr;
            if (i > 0 && tokens[i - 1].kind == TokenKind::Word && !token.space_before) {
                name = &tokens[i - 1];
            }
            if (name && name->word("expression")) {
                throw style_violation("FORBIDDEN_SCRIPT_INJECTION", "expression");
            }
            if (name && name->word("url")) {
                std::string val;
                for (size_t j = i + 1; j < count && !tokens[j].mark(')'); ++j) {
                    val += tokens[j].decoded;
                }
                check_url(val);
            }
            std::string_view fn_name;
            if (name) {
                for (std::string_view candidate : {"url", "image-set", "-webkit-image-set"}) {
                    if (name->word(candidate)) {
                        fn_name = candidate;
                        break;
                    }
                }
            }
            functions.push_back(fn_name);
        }
        if (token.mark(')')) {
            if (!functions.empty()) functions.pop_back();
        }
    }
}

void audit_selector(const Token* tokens, size_t count, std::string_view target) {
    if (count == 0 || tokens[0].mark(',')) throw style_invalid();
    const Token& last = tokens[count - 1];
    if (last.mark(',') || last.mark('>') || last.mark('+') || last.mark('~') || last.mark('|')) {
        throw style_invalid();
    }
    size_t index = 0;
    while (index < count) {
        const Token& token = tokens[index];
        const Token* previous = (index > 0) ? &tokens[index - 1] : nullptr;
        if (token.mark('[')) {
            size_t ending = count;
            for (size_t j = index + 1; j < count; ++j) {
                if (tokens[j].mark(']')) {
                    ending = j;
                    break;
                }
            }
            if (ending == count) throw style_invalid();
            const Token* attr = tokens + index + 1;
            size_t attr_len = ending - (index + 1);
            bool has_eu_id = false;
            bool has_eu_mutable = false;
            for (size_t j = 0; j < attr_len; ++j) {
                if (attr[j].word("data-eu-id")) has_eu_id = true;
                if (attr[j].word("data-eu-mutable")) has_eu_mutable = true;
            }
            if (has_eu_id) {
                bool valid_self = (attr_len == 3 && attr[0].word("data-eu-id") &&
                                   attr[1].mark('=') && attr[2].name() == target);
                if (!valid_self) {
                    throw style_violation(
                        "FORBIDDEN_GLOBAL_SELECTOR",
                        "EU selector differs from the scoped target.");
                }
            }
            if (has_eu_mutable) {
                throw style_violation("LOCKED_TARGET", "Selectors cannot target mutability markers.");
            }
            index = ending + 1;
            continue;
        }
        const Token* qualifier = (previous && !token.space_before) ? previous : nullptr;
        if (token.mark('.') || token.mark('#') || token.mark(':')) {
            bool valid_next = (index + 1 < count) && !tokens[index + 1].space_before &&
                              (tokens[index + 1].kind == TokenKind::Word ||
                               (token.mark(':') && tokens[index + 1].mark(':')));
            if (!valid_next) throw style_invalid();
        }
        bool is_class_id_or_pseudo =
            qualifier && (qualifier->mark('.') || qualifier->mark('#') || qualifier->mark(':'));
        if (((token.word("html") || token.word("body")) && !is_class_id_or_pseudo) ||
            (token.word("root") && qualifier && qualifier->mark(':'))) {
            throw style_violation("FORBIDDEN_GLOBAL_SELECTOR", token.raw);
        }
        if (token.mark('@')) throw style_invalid();
        ++index;
    }
}

bool is_keyframes_token(const Token& t) {
    return t.word("keyframes") || t.word("-webkit-keyframes");
}

enum class BlockKind {
    Stylesheet,
    Style,
    Keyframes,
    Frame,
};

struct StylesheetParser {
    const std::vector<Token>& tokens;
    size_t next = 0;
    std::string_view target;
    std::unordered_map<std::string, std::string> names;

    std::pair<std::pair<size_t, size_t>, std::optional<char>> fragment() {
        size_t start = next;
        std::vector<char> delimiters;
        while (next < tokens.size()) {
            size_t idx = next++;
            const Token& tok = tokens[idx];
            if (tok.mark('(')) {
                delimiters.push_back(')');
            } else if (tok.mark('[')) {
                delimiters.push_back(']');
            } else if (tok.mark(')') || tok.mark(']')) {
                if (delimiters.empty() || delimiters.back() != tok.mark_char) {
                    throw style_invalid();
                }
                delimiters.pop_back();
            } else if ((tok.mark('{') || tok.mark('}') || tok.mark(';')) && delimiters.empty()) {
                return {{start, idx - start}, tok.mark_char};
            } else if (tok.mark('{') || tok.mark('}')) {
                throw style_invalid();
            }
        }
        if (!delimiters.empty()) throw style_invalid();
        return {{start, tokens.size() - start}, std::nullopt};
    }

    std::string block(BlockKind kind, size_t depth) {
        if (depth > 64) throw style_invalid();
        std::string out;
        for (;;) {
            auto [span, sep] = fragment();
            const Token* frag = tokens.data() + span.first;
            size_t frag_len = span.second;
            if (sep == '{') {
                auto [head, inner] = parse_rule(frag, frag_len, kind);
                out += head;
                out.push_back('{');
                out += block(inner, depth + 1);
                out.push_back('}');
            } else if (sep == ';' && frag_len == 0) {
                // ignore empty semicolon
            } else if (sep == ';' && (kind == BlockKind::Style || kind == BlockKind::Frame)) {
                out += parse_declaration(frag, frag_len);
                out.push_back(';');
            } else if (sep == '}' && depth > 0) {
                if (frag_len > 0) {
                    if (kind != BlockKind::Style && kind != BlockKind::Frame) {
                        throw style_invalid();
                    }
                    out += parse_declaration(frag, frag_len);
                } else if (!out.empty() && out.back() == ';') {
                    out.pop_back();
                }
                return out;
            } else if (!sep.has_value() && depth == 0 && frag_len == 0) {
                return out;
            } else {
                throw style_invalid();
            }
        }
    }

    std::pair<std::string, BlockKind> parse_rule(const Token* head, size_t len, BlockKind parent) {
        if (len == 0) throw style_invalid();
        if (parent == BlockKind::Frame) throw style_invalid();
        if (parent == BlockKind::Keyframes) {
            for (size_t i = 0; i < len; ++i) {
                const Token& t = head[i];
                bool all_digits = !t.decoded.empty() &&
                                  std::all_of(t.decoded.begin(), t.decoded.end(),
                                              [](unsigned char c) { return c >= '0' && c <= '9'; });
                if (!(t.word("from") || t.word("to") || t.mark(',') || t.mark('%') ||
                      t.mark('.') || all_digits)) {
                    throw style_invalid();
                }
            }
            return {render_tokens(head, len, false), BlockKind::Frame};
        }
        if (head[0].mark('@')) {
            if (len < 2 || head[1].kind != TokenKind::Word || head[1].space_before) {
                throw style_invalid();
            }
            const Token& name = head[1];
            if (is_keyframes_token(name)) {
                if (len != 3) throw style_invalid();
                auto key_name = head[2].name();
                if (!key_name.has_value()) throw style_invalid();
                auto it = names.find(std::string(*key_name));
                if (it == names.end()) throw style_invalid();
                std::string key = (head[2].kind == TokenKind::String)
                                      ? css_string(it->second)
                                      : css_identifier(it->second);
                return {"@" + std::string(name.raw) + " " + key, BlockKind::Keyframes};
            }
            bool allowed_at = name.word("media") || name.word("supports") ||
                              name.word("container") || name.word("starting-style");
            if (allowed_at) {
                if (name.word("starting-style") != (len == 2)) {
                    throw style_invalid();
                }
                check_values(head + 2, len - 2);
                return {render_tokens(head, len, false), parent};
            }
            throw style_violation("FORBIDDEN_AT_RULE", "@" + name.decoded);
        }
        audit_selector(head, len, target);
        return {render_tokens(head, len, true), BlockKind::Style};
    }

    std::string parse_declaration(const Token* frag, size_t len) {
        if (len == 0) throw style_invalid();
        if (frag[0].kind != TokenKind::Word) {
            if (frag[0].mark('@')) {
                throw style_violation("FORBIDDEN_AT_RULE", render_tokens(frag, len, false));
            }
            throw style_invalid();
        }
        if (len < 2 || !frag[1].mark(':')) {
            throw style_invalid();
        }
        std::string prop_lower = kaiwu::base::to_lower_ascii(frag[0].decoded);
        if (kaiwu::base::starts_with(prop_lower, "--kw-") ||
            kaiwu::base::starts_with(prop_lower, "--vx-")) {
            throw style_violation("FORBIDDEN_SHARED_TOKEN_OVERRIDE", frag[0].raw);
        }
        const Token* value = frag + 2;
        size_t val_len = len - 2;
        for (size_t i = 0; i + 1 < val_len; ++i) {
            if (value[i].mark('!') && value[i + 1].word("important")) {
                throw style_violation("FORBIDDEN_IMPORTANT", frag[0].raw);
            }
        }
        check_values(value, val_len);
        std::string_view anim_prop = prop_lower;
        if (kaiwu::base::starts_with(anim_prop, "-webkit-")) {
            anim_prop.remove_prefix(8);
        }
        std::string lowered;
        if (anim_prop == "animation" || anim_prop == "animation-name") {
            lowered = animation_value(value, val_len, anim_prop == "animation");
        } else {
            lowered = render_tokens(value, val_len, false);
        }
        return std::string(frag[0].raw) + std::string(frag[1].raw) + lowered;
    }

    std::string animation_value(const Token* value, size_t len, bool shorthand) const {
        static constexpr std::array<std::string_view, 24> kKeywords = {
            "none", "normal", "reverse", "alternate", "alternate-reverse",
            "forwards", "backwards", "both", "infinite", "running", "paused",
            "linear", "ease", "ease-in", "ease-out", "ease-in-out",
            "step-start", "step-end", "auto", "initial", "inherit", "unset",
            "revert", "revert-layer",
        };
        std::vector<std::string> used_keywords;
        int depth = 0;
        return render_with(value, len, false, [&](size_t idx, const Token& tok) -> std::optional<std::string> {
            if (tok.mark('(') || tok.mark('[')) ++depth;
            if (tok.mark(')') || tok.mark(']')) --depth;
            if (tok.mark(',') && depth == 0) used_keywords.clear();
            if (depth != 0 || (idx + 1 < len && value[idx + 1].mark('(') && !value[idx + 1].space_before)) {
                return std::nullopt;
            }
            auto name = tok.name();
            if (!name.has_value()) return std::nullopt;
            if (shorthand && tok.kind == TokenKind::Word) {
                std::string lower = kaiwu::base::to_lower_ascii(*name);
                bool is_kw = std::find(kKeywords.begin(), kKeywords.end(), lower) != kKeywords.end();
                if (is_kw && std::find(used_keywords.begin(), used_keywords.end(), lower) == used_keywords.end()) {
                    used_keywords.push_back(std::move(lower));
                    return std::nullopt;
                }
            }
            auto it = names.find(std::string(*name));
            if (it == names.end()) return std::nullopt;
            if (tok.kind == TokenKind::String) {
                return css_string(it->second);
            }
            return css_identifier(it->second);
        });
    }
};

std::string rewrite_css(std::string_view target, std::string_view css) {
    auto tokens = tokenize(css);
    std::string text = kaiwu::base::to_lower_ascii(render_tokens(tokens.data(), tokens.size(), false));
    check_script_syntax(text);
    for (size_t i = 0; i + 2 < tokens.size(); ++i) {
        if (tokens[i].word("css") && tokens[i + 1].mark('.') && tokens[i + 2].word("registerproperty")) {
            throw style_violation("FORBIDDEN_AT_RULE", "CSS.registerProperty");
        }
    }
    std::string key = kaiwu::base::dump_json(kaiwu::base::Json::array({
        kaiwu::base::Json(std::string(target)),
        kaiwu::base::Json(std::string(css)),
    }));
    std::string digest = sha256_hex(key);
    std::string suffix = digest.substr(0, 12);
    std::unordered_map<std::string, std::string> names;
    for (size_t i = 0; i + 2 < tokens.size(); ++i) {
        if (tokens[i].mark('@') && is_keyframes_token(tokens[i + 1])) {
            if (auto nm = tokens[i + 2].name(); nm.has_value()) {
                names[std::string(*nm)] = std::string(*nm) + "_" + suffix;
            }
        }
    }
    StylesheetParser parser{tokens, 0, target, std::move(names)};
    return parser.block(BlockKind::Stylesheet, 0);
}

} // namespace

std::string audit_and_scope_style_patch(
    const EUContractGraph& contract,
    std::string_view target,
    std::string_view css) {
    bool valid_target = std::any_of(
        contract.nodes.begin(), contract.nodes.end(),
        [&](const EUContractNode& node) {
            return node.id == target && node.mutable_policy != Mutability::Locked;
        });
    if (!valid_target) {
        throw style_violation("LOCKED_TARGET", target).with_ids({std::string(target)});
    }
    if (target.empty() || css.empty() || utf16_length(css) > 32768) {
        throw style_violation("FORBIDDEN_AT_RULE", "Invalid stylesheet size.")
            .with_ids({std::string(target)});
    }
    try {
        std::string result = rewrite_css(target, css);
        std::string scope = css_string(target);
        return "@layer patch-eu {\n@scope ([data-eu-id=" + scope +
               "]) to ([data-eu-mutable=\"LOCKED\"]) {\n" + result + "\n}\n}";
    } catch (KernelError& err) {
        throw std::move(err).with_ids({std::string(target)});
    }
}

} // namespace kaiwu::kernel
