#pragma once

#include <cstddef>
#include <cstdint>
#include <initializer_list>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <utility>
#include <variant>
#include <vector>

namespace kaiwu::base {

struct JsonError : std::runtime_error {
    size_t offset = 0;
    explicit JsonError(const std::string& msg, size_t off = 0)
        : std::runtime_error(msg), offset(off) {}
};

class Json;

// Preserves insertion order while offering map-like lookup, mutation, and sorting.
class JsonObject {
public:
    using Entry = std::pair<std::string, Json>;
    using Storage = std::vector<Entry>;
    using iterator = Storage::iterator;
    using const_iterator = Storage::const_iterator;

    JsonObject() = default;
    JsonObject(std::initializer_list<Entry> init);

    iterator begin() noexcept { return entries_.begin(); }
    iterator end() noexcept { return entries_.end(); }
    const_iterator begin() const noexcept { return entries_.begin(); }
    const_iterator end() const noexcept { return entries_.end(); }
    const_iterator cbegin() const noexcept { return entries_.cbegin(); }
    const_iterator cend() const noexcept { return entries_.cend(); }

    size_t size() const noexcept { return entries_.size(); }
    bool empty() const noexcept { return entries_.empty(); }
    void reserve(size_t n) { entries_.reserve(n); }
    void clear() noexcept { entries_.clear(); }

    bool contains(std::string_view key) const noexcept;
    iterator find(std::string_view key) noexcept;
    const_iterator find(std::string_view key) const noexcept;

    Json* get(std::string_view key) noexcept;
    const Json* get(std::string_view key) const noexcept;

    Json& at(std::string_view key);
    const Json& at(std::string_view key) const;
    Json& operator[](std::string_view key);

    void insert_or_assign(std::string key, Json value);
    void emplace(std::string key, Json value);
    bool erase(std::string_view key);

    std::vector<std::string> keys() const;
    void sort_keys_utf16();
    void sort_keys_lex();

    const Storage& entries() const noexcept { return entries_; }
    Storage& entries() noexcept { return entries_; }

    // Order-independent JSON object equality.
    bool operator==(const JsonObject& other) const;
    bool operator!=(const JsonObject& other) const { return !(*this == other); }

private:
    Storage entries_;
};

class Json {
public:
    enum class Type : uint8_t {
        Null = 0,
        Bool,
        Int64,
        Uint64,
        Double,
        String,
        Array,
        Object,
    };

    using Array = std::vector<Json>;
    using Object = JsonObject;

    Json() noexcept : data_(std::monostate{}) {}
    Json(std::nullptr_t) noexcept : data_(std::monostate{}) {}
    Json(bool v) noexcept : data_(v) {}
    Json(int v) noexcept : data_(static_cast<int64_t>(v)) {}
    Json(long v) noexcept : data_(static_cast<int64_t>(v)) {}
    Json(int64_t v) noexcept : data_(v) {}
    Json(unsigned int v) noexcept : data_(static_cast<uint64_t>(v)) {}
    Json(unsigned long v) noexcept : data_(static_cast<uint64_t>(v)) {}
    Json(uint64_t v) noexcept : data_(v) {}
    Json(float v) noexcept : data_(static_cast<double>(v)) {}
    Json(double v) noexcept : data_(v) {}
    Json(const char* s) : data_(s ? std::string(s) : std::string()) {}
    Json(std::string_view s) : data_(std::string(s)) {}
    Json(std::string s) noexcept : data_(std::move(s)) {}
    Json(Array a) noexcept : data_(std::move(a)) {}
    Json(Object o) noexcept : data_(std::move(o)) {}

    static Json null() noexcept { return Json(); }
    static Json array(std::initializer_list<Json> items = {});
    static Json object(std::initializer_list<std::pair<std::string, Json>> entries = {});

    Type type() const noexcept;
    bool is_null() const noexcept { return type() == Type::Null; }
    bool is_bool() const noexcept { return type() == Type::Bool; }
    bool is_int64() const noexcept { return type() == Type::Int64; }
    bool is_uint64() const noexcept { return type() == Type::Uint64; }
    bool is_integer() const noexcept { return is_int64() || is_uint64(); }
    bool is_double() const noexcept { return type() == Type::Double; }
    bool is_number() const noexcept { return is_integer() || is_double(); }
    bool is_string() const noexcept { return type() == Type::String; }
    bool is_array() const noexcept { return type() == Type::Array; }
    bool is_object() const noexcept { return type() == Type::Object; }

    // Checked getters (throw JsonError on type mismatch).
    bool as_bool() const;
    int64_t as_int64() const;
    uint64_t as_uint64() const;
    double as_double() const;
    const std::string& as_string() const;
    std::string& as_string();
    const Array& as_array() const;
    Array& as_array();
    const Object& as_object() const;
    Object& as_object();

    // Non-throwing optional getters.
    std::optional<bool> try_bool() const noexcept;
    std::optional<int64_t> try_int64() const noexcept;
    std::optional<uint64_t> try_uint64() const noexcept;
    std::optional<double> try_double() const noexcept;
    std::optional<std::string_view> try_string() const noexcept;

    bool bool_or(bool fallback) const noexcept;
    int64_t int64_or(int64_t fallback) const noexcept;
    uint64_t uint64_or(uint64_t fallback) const noexcept;
    double double_or(double fallback) const noexcept;
    std::string string_or(std::string_view fallback) const;

    // Container access helpers.
    size_t size() const noexcept;
    bool empty() const noexcept;
    bool contains(std::string_view key) const noexcept;

    Json* get(std::string_view key) noexcept;
    const Json* get(std::string_view key) const noexcept;
    Json* get(size_t index) noexcept;
    const Json* get(size_t index) const noexcept;

    Json& at(std::string_view key);
    const Json& at(std::string_view key) const;
    Json& at(size_t index);
    const Json& at(size_t index) const;

    Json& operator[](std::string_view key);
    const Json& operator[](std::string_view key) const;
    Json& operator[](size_t index);
    const Json& operator[](size_t index) const;

    void push_back(Json value);
    bool erase(std::string_view key);

    bool operator==(const Json& other) const;
    bool operator!=(const Json& other) const { return !(*this == other); }

private:
    using Variant = std::variant<
        std::monostate,
        bool,
        int64_t,
        uint64_t,
        double,
        std::string,
        Array,
        Object>;
    Variant data_;
};

struct JsonParseOptions {
    bool canonical_numbers = false;
    bool allow_duplicate_keys = true;
    size_t max_depth = 256;
};

// Strict RFC 8259 JSON parsing. Throws JsonError on failure.
Json parse_json(std::string_view input, JsonParseOptions opts = {});

// Non-throwing variant; writes diagnostic to error_out if non-null.
std::optional<Json> try_parse_json(
    std::string_view input,
    std::string* error_out = nullptr,
    JsonParseOptions opts = {});

// Matches Rust kaiwu_contracts::parse_canonical_json (JavaScript binary64 rounding;
// exact integers kept as Int64/Uint64, out-of-range numbers like 1e400 become Null).
Json parse_canonical_json(std::string_view input);

// Compact (indent < 0) or pretty-printed (indent >= 0) JSON serialization.
std::string dump_json(const Json& value, int indent = -1);

// Same as dump_json but object keys sorted in UTF-16 code unit order.
std::string dump_json_sorted(const Json& value, int indent = -1);

// Byte-for-byte identical to Rust kaiwu_contracts::canonical_json / JS JSON.stringify
// with UTF-16 code unit key ordering and V8/ECMAScript shortest round-trip numbers.
std::string canonical_json(const Json& value);

// Returns "sha256:<64-lowercase-hex>" over canonical_json(value),
// byte-for-byte identical to Rust kaiwu_contracts::hash_canonical_value.
std::string hash_canonical(const Json& value);

// Returns raw 64-lowercase-hex SHA-256 over canonical_json(value) without "sha256:" prefix.
std::string hash_canonical_hex(const Json& value);

// UTF-16 code unit lexicographical comparison of two UTF-8 strings (<0, 0, >0).
int utf16_compare(std::string_view left, std::string_view right);

// Formats a finite IEEE-754 binary64 exactly like ECMAScript Number::toString / V8 JSON.stringify.
// Returns "null" for NaN/Infinity, "0" for +0.0/-0.0.
std::string format_ecmascript_number(double value);

// Escapes a UTF-8 string into a JSON string literal including surrounding quotes.
std::string escape_json_string(std::string_view value);

} // namespace kaiwu::base
