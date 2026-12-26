#pragma once
#include <charconv>
#include <map>
#include <stdexcept>
#include <string>
#include <string_view>
#include <variant>
#include <vector>

namespace kmjson {
struct Value {
    using Object = std::map<std::string, Value, std::less<>>;
    using Array = std::vector<Value>;
    std::variant<std::nullptr_t, bool, double, std::string, Object, Array> data;
};

class Parser {
    std::string_view text;
    size_t pos = 0;

    [[noreturn]] void fail(const char* reason) const {
        size_t line = 1, column = 1;
        for (size_t i = 0; i < pos; ++i) {
            if (text[i] == '\r' || text[i] == '\n') {
                if (!(text[i] == '\n' && i && text[i - 1] == '\r')) ++line;
                column = 1;
            } else if ((text[i] & 0xc0) != 0x80) ++column;
        }
        throw std::runtime_error("JSON line " + std::to_string(line) + ", column " +
                                 std::to_string(column) + ": " + reason);
    }

    char peek() const { return pos < text.size() ? text[pos] : '\0'; }
    bool take(char c) {
        if (peek() != c) return false;
        ++pos;
        return true;
    }
    void expect(char c) { if (!take(c)) fail("unexpected token"); }
    void skip() { while (take(' ') || take('\n') || take('\r') || take('\t')) {} }
    void literal(std::string_view s) { for (char c : s) expect(c); }

    unsigned hex4() {
        unsigned n = 0;
        for (int i = 0; i < 4; ++i) {
            char c = peek();
            n *= 16;
            if (c >= '0' && c <= '9') n += c - '0';
            else if (c >= 'a' && c <= 'f') n += c - 'a' + 10;
            else if (c >= 'A' && c <= 'F') n += c - 'A' + 10;
            else fail("expected hexadecimal digit");
            ++pos;
        }
        return n;
    }

    void escapedUnicode(std::string& out) {
        unsigned cp = hex4();
        if (cp >= 0xd800 && cp <= 0xdbff) {
            literal("\\u");
            unsigned lo = hex4();
            if (lo < 0xdc00 || lo > 0xdfff) fail("invalid low surrogate");
            cp = 0x10000 + ((cp - 0xd800) << 10) + lo - 0xdc00;
        } else if (cp >= 0xdc00 && cp <= 0xdfff) fail("unpaired surrogate");
        if (cp < 128) { out += char(cp); return; }
        int shift = cp < 0x800 ? 6 : cp < 0x10000 ? 12 : 18;
        out += char((shift == 6 ? 0xc0 : shift == 12 ? 0xe0 : 0xf0) | (cp >> shift));
        while (shift) {
            shift -= 6;
            out += char(0x80 | ((cp >> shift) & 63));
        }
    }

    std::string string() {
        expect('"');
        std::string s;
        while (!take('"')) {
            unsigned char c = peek();
            if (c < 32) fail("control character or unterminated string");
            if (take('\\')) {
                switch (peek()) {
                case '"': case '\\': case '/': s += peek(); break;
                case 'b': s += '\b'; break;
                case 'f': s += '\f'; break;
                case 'n': s += '\n'; break;
                case 'r': s += '\r'; break;
                case 't': s += '\t'; break;
                case 'u': ++pos; escapedUnicode(s); continue;
                default: fail("invalid escape");
                }
                ++pos;
            } else if (c < 128) s += text[pos++];
            else {
                if (c < 0xc2 || c > 0xf4) fail("invalid UTF-8");
                s += text[pos++];
                int n = c < 0xe0 ? 1 : c < 0xf0 ? 2 : 3;
                for (int i = 0; i < n; ++i) {
                    unsigned char d = peek();
                    if ((d & 0xc0) != 0x80 || (!i &&
                        ((c == 0xe0 && d < 0xa0) || (c == 0xed && d >= 0xa0) ||
                         (c == 0xf0 && d < 0x90) || (c == 0xf4 && d >= 0x90))))
                        fail("invalid UTF-8 continuation");
                    s += text[pos++];
                }
            }
        }
        return s;
    }

    void digits() {
        size_t start = pos;
        while (peek() >= '0' && peek() <= '9') ++pos;
        if (start == pos) fail("expected digit");
    }
    double number() {
        auto begin = text.data() + pos;
        take('-');
        if (!take('0')) digits();
        if (take('.')) digits();
        if (take('e') || take('E')) {
            if (!take('+')) take('-');
            digits();
        }
        double v{};
        auto result = std::from_chars(begin, text.data() + pos, v);
        if (result.ec != std::errc{} || result.ptr != text.data() + pos)
            fail("number outside double range");
        return v;
    }

    Value parseValue(unsigned depth) {
        if (depth > 128) fail("nesting limit exceeded");
        skip();
        switch (peek()) {
        case 'n': literal("null"); return {nullptr};
        case 'f': literal("false"); return {false};
        case 't': literal("true"); return {true};
        case '"': return {string()};
        case '{': {
            ++pos;
            Value::Object object;
            skip();
            if (!take('}')) {
                do {
                    skip();
                    auto key = string();
                    skip();
                    expect(':');
                    if (!object.emplace(std::move(key), parseValue(depth + 1)).second)
                        fail("duplicate object key");
                    skip();
                } while (take(','));
                expect('}');
            }
            return {std::move(object)};
        }
        case '[': {
            ++pos;
            Value::Array array;
            skip();
            if (!take(']')) {
                do {
                    array.push_back(parseValue(depth + 1));
                    skip();
                } while (take(','));
                expect(']');
            }
            return {std::move(array)};
        }
        default: return {number()};
        }
    }
public:
    explicit Parser(std::string_view input) : text(input) {
        if (text.starts_with("\xef\xbb\xbf")) text.remove_prefix(3);
    }
    Value parse() {
        auto v = parseValue(0);
        skip();
        if (pos != text.size()) fail("unexpected trailing input");
        return v;
    }
};
} // namespace kmjson
