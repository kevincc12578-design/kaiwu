#pragma once

#include "base/json.hpp"
#include "contracts/error.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <initializer_list>
#include <limits>
#include <map>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::contracts::detail {

using kaiwu::base::Json;
using kaiwu::base::JsonObject;

inline const JsonObject& require_object(const Json& j, std::string_view ctx = "value") {
    if (!j.is_object()) {
        throw ContractError::json(std::string(ctx) + ": expected JSON object");
    }
    return j.as_object();
}

inline const Json& require_field(const JsonObject& obj, std::string_view key) {
    const Json* v = obj.get(key);
    if (!v) {
        throw ContractError::json("missing required field: " + std::string(key));
    }
    return *v;
}

inline std::string require_string(const Json& j, std::string_view ctx = "string") {
    if (!j.is_string()) {
        throw ContractError::json(std::string(ctx) + ": expected string");
    }
    return j.as_string();
}

inline bool require_bool(const Json& j, std::string_view ctx = "bool") {
    if (!j.is_bool()) {
        throw ContractError::json(std::string(ctx) + ": expected boolean");
    }
    return j.as_bool();
}

inline uint64_t require_u64(const Json& j, std::string_view ctx = "u64") {
    if (j.is_uint64()) return j.as_uint64();
    if (j.is_int64() && j.as_int64() >= 0) return static_cast<uint64_t>(j.as_int64());
    throw ContractError::json(std::string(ctx) + ": expected non-negative integer");
}

inline int64_t require_i64(const Json& j, std::string_view ctx = "i64") {
    if (j.is_int64()) return j.as_int64();
    if (j.is_uint64() && j.as_uint64() <= static_cast<uint64_t>(std::numeric_limits<int64_t>::max())) {
        return static_cast<int64_t>(j.as_uint64());
    }
    throw ContractError::json(std::string(ctx) + ": expected signed integer");
}

inline double require_f64(const Json& j, std::string_view ctx = "f64") {
    if (j.is_double()) {
        double d = j.as_double();
        if (!std::isfinite(d)) throw ContractError::json(std::string(ctx) + ": expected finite number");
        return d;
    }
    if (j.is_int64()) return static_cast<double>(j.as_int64());
    if (j.is_uint64()) return static_cast<double>(j.as_uint64());
    throw ContractError::json(std::string(ctx) + ": expected number");
}

inline std::vector<std::string> require_string_vec(const Json& j, std::string_view ctx = "string[]") {
    if (!j.is_array()) throw ContractError::json(std::string(ctx) + ": expected array");
    std::vector<std::string> out;
    out.reserve(j.as_array().size());
    for (const auto& item : j.as_array()) out.push_back(require_string(item, ctx));
    return out;
}

template <typename T>
std::vector<T> require_vec(const Json& j, std::string_view ctx = "array") {
    if (!j.is_array()) throw ContractError::json(std::string(ctx) + ": expected array");
    std::vector<T> out;
    out.reserve(j.as_array().size());
    for (const auto& item : j.as_array()) out.push_back(from_json<T>(item));
    return out;
}

template <typename T>
std::map<std::string, T> require_string_map(const Json& j, std::string_view ctx = "map") {
    const auto& obj = require_object(j, ctx);
    std::map<std::string, T> out;
    for (const auto& [k, v] : obj) out.emplace(k, from_json<T>(v));
    return out;
}

inline std::map<std::string, std::string> require_string_string_map(
    const Json& j,
    std::string_view ctx = "map<string,string>") {
    const auto& obj = require_object(j, ctx);
    std::map<std::string, std::string> out;
    for (const auto& [k, v] : obj) out.emplace(k, require_string(v, k));
    return out;
}

inline std::optional<std::string> require_nullable_string(const JsonObject& obj, std::string_view key) {
    const Json& v = require_field(obj, key);
    return v.is_null() ? std::nullopt : std::optional<std::string>(require_string(v, key));
}

inline std::optional<double> require_nullable_f64(const JsonObject& obj, std::string_view key) {
    const Json& v = require_field(obj, key);
    return v.is_null() ? std::nullopt : std::optional<double>(require_f64(v, key));
}

template <typename T>
std::optional<T> require_nullable(const JsonObject& obj, std::string_view key) {
    const Json& v = require_field(obj, key);
    return v.is_null() ? std::nullopt : std::optional<T>(from_json<T>(v));
}

inline std::optional<std::string> optional_string(const JsonObject& obj, std::string_view key) {
    const Json* v = obj.get(key);
    return (!v || v->is_null()) ? std::nullopt : std::optional<std::string>(require_string(*v, key));
}

inline std::optional<bool> optional_bool(const JsonObject& obj, std::string_view key) {
    const Json* v = obj.get(key);
    return (!v || v->is_null()) ? std::nullopt : std::optional<bool>(require_bool(*v, key));
}

inline std::optional<uint64_t> optional_u64(const JsonObject& obj, std::string_view key) {
    const Json* v = obj.get(key);
    return (!v || v->is_null()) ? std::nullopt : std::optional<uint64_t>(require_u64(*v, key));
}

inline std::optional<double> optional_f64(const JsonObject& obj, std::string_view key) {
    const Json* v = obj.get(key);
    return (!v || v->is_null()) ? std::nullopt : std::optional<double>(require_f64(*v, key));
}

inline std::optional<std::vector<std::string>> optional_string_vec(const JsonObject& obj, std::string_view key) {
    const Json* v = obj.get(key);
    return (!v || v->is_null()) ? std::nullopt : std::optional<std::vector<std::string>>(require_string_vec(*v, key));
}

template <typename T>
std::optional<T> optional_field(const JsonObject& obj, std::string_view key) {
    const Json* v = obj.get(key);
    return (!v || v->is_null()) ? std::nullopt : std::optional<T>(from_json<T>(*v));
}

template <typename T>
std::optional<std::vector<T>> optional_vec(const JsonObject& obj, std::string_view key) {
    const Json* v = obj.get(key);
    return (!v || v->is_null()) ? std::nullopt : std::optional<std::vector<T>>(require_vec<T>(*v, key));
}

inline OptionalNullable<std::string> present_nullable_string(const JsonObject& obj, std::string_view key) {
    const Json* v = obj.get(key);
    if (!v) return OptionalNullable<std::string>::absent();
    return v->is_null()
        ? OptionalNullable<std::string>::null_val()
        : OptionalNullable<std::string>::present(require_string(*v, key));
}

template <typename T>
OptionalNullable<T> present_nullable_field(const JsonObject& obj, std::string_view key) {
    const Json* v = obj.get(key);
    if (!v) return OptionalNullable<T>::absent();
    return v->is_null()
        ? OptionalNullable<T>::null_val()
        : OptionalNullable<T>::present(from_json<T>(*v));
}

inline Extensions collect_extensions(const JsonObject& obj, std::initializer_list<std::string_view> known) {
    Extensions ext;
    for (const auto& [k, v] : obj) {
        if (std::find(known.begin(), known.end(), std::string_view(k)) == known.end()) {
            ext.insert_or_assign(k, v);
        }
    }
    return ext;
}

inline void deny_unknown_keys(const JsonObject& obj, std::initializer_list<std::string_view> known) {
    for (const auto& [k, _] : obj) {
        if (std::find(known.begin(), known.end(), std::string_view(k)) == known.end()) {
            throw ContractError::json("unknown field: " + k);
        }
    }
}

inline void append_extensions(JsonObject& obj, const Extensions& ext) {
    for (const auto& [k, v] : ext) {
        if (!obj.contains(k)) obj.insert_or_assign(k, v);
    }
}

inline Json to_json_string_vec(const std::vector<std::string>& vec) {
    Json::Array arr;
    arr.reserve(vec.size());
    for (const auto& s : vec) arr.emplace_back(s);
    return Json(std::move(arr));
}

template <typename T>
Json to_json_vec(const std::vector<T>& vec) {
    Json::Array arr;
    arr.reserve(vec.size());
    for (const auto& item : vec) arr.push_back(to_json(item));
    return Json(std::move(arr));
}

template <typename T>
Json to_json_string_map(const std::map<std::string, T>& m) {
    JsonObject obj;
    obj.reserve(m.size());
    for (const auto& [k, v] : m) obj.insert_or_assign(k, to_json(v));
    return Json(std::move(obj));
}

inline Json to_json_string_string_map(const std::map<std::string, std::string>& m) {
    JsonObject obj;
    obj.reserve(m.size());
    for (const auto& [k, v] : m) obj.insert_or_assign(k, Json(v));
    return Json(std::move(obj));
}

inline Json to_json_nullable_string(const std::optional<std::string>& opt) {
    return opt.has_value() ? Json(*opt) : Json::null();
}

inline Json to_json_nullable_f64(const std::optional<double>& opt) {
    return opt.has_value() ? Json(*opt) : Json::null();
}

template <typename T>
Json to_json_nullable(const std::optional<T>& opt) {
    return opt.has_value() ? to_json(*opt) : Json::null();
}

inline void set_opt_nullable_string(JsonObject& obj, std::string key, const OptionalNullable<std::string>& opt) {
    if (opt.is_absent()) return;
    obj.insert_or_assign(std::move(key), opt.is_null() ? Json::null() : Json(opt.value()));
}

template <typename T>
void set_opt_nullable(JsonObject& obj, std::string key, const OptionalNullable<T>& opt) {
    if (opt.is_absent()) return;
    obj.insert_or_assign(std::move(key), opt.is_null() ? Json::null() : to_json(opt.value()));
}

// --- Declarative bidirectional enum tables ---

template <typename E>
struct EnumPair {
    E value;
    std::string_view name;
};

template <typename E, size_t N>
std::string_view enum_to_string(
    E v,
    const EnumPair<E> (&table)[N],
    std::string_view field_name,
    std::string_view type_name) {
    for (const auto& [val, name] : table) {
        if (val == v) return name;
    }
    throw ContractError::invalid(std::string(field_name), "invalid " + std::string(type_name));
}

template <typename E, size_t N>
E enum_from_string(
    std::string_view s,
    const EnumPair<E> (&table)[N],
    std::string_view type_name) {
    for (const auto& [val, name] : table) {
        if (s == name) return val;
    }
    throw ContractError::json("invalid " + std::string(type_name) + ": " + std::string(s));
}

template <typename E, size_t N>
E enum_from_json(
    const Json& j,
    const EnumPair<E> (&table)[N],
    std::string_view type_name) {
    return enum_from_string(require_string(j, type_name), table, type_name);
}

// --- Symmetric C++20 Object Codec (eliminates duplicated field lists & extension keys) ---

template <typename T>
Json json_val_encode(const T& v);
template <typename T>
void json_val_decode(const Json& j, T& out, std::string_view ctx);

inline Json json_val_encode(const Json& v) { return v; }
inline Json json_val_encode(const std::string& v) { return Json(v); }
inline Json json_val_encode(bool v) { return Json(v); }
inline Json json_val_encode(uint64_t v) { return Json(v); }
inline Json json_val_encode(int64_t v) { return Json(v); }
inline Json json_val_encode(uint8_t v) { return Json(static_cast<uint64_t>(v)); }
inline Json json_val_encode(double v) { return Json(v); }
inline Json json_val_encode(const std::array<double, 2>& a) { return Json::array({Json(a[0]), Json(a[1])}); }
inline Json json_val_encode(const std::vector<std::string>& v) { return to_json_string_vec(v); }
template <typename T>
Json json_val_encode(const std::vector<T>& v) { return to_json_vec(v); }
template <typename V>
Json json_val_encode(const std::map<std::string, V>& m) {
    JsonObject obj;
    obj.reserve(m.size());
    for (const auto& [k, v] : m) obj.insert_or_assign(k, json_val_encode(v));
    return Json(std::move(obj));
}
template <typename T>
Json json_val_encode(const T& v) { return to_json(v); }

inline void json_val_decode(const Json& j, Json& out, std::string_view) { out = j; }
inline void json_val_decode(const Json& j, std::string& out, std::string_view ctx) { out = require_string(j, ctx); }
inline void json_val_decode(const Json& j, bool& out, std::string_view ctx) { out = require_bool(j, ctx); }
inline void json_val_decode(const Json& j, uint64_t& out, std::string_view ctx) { out = require_u64(j, ctx); }
inline void json_val_decode(const Json& j, int64_t& out, std::string_view ctx) { out = require_i64(j, ctx); }
inline void json_val_decode(const Json& j, uint8_t& out, std::string_view ctx) {
    out = static_cast<uint8_t>(require_u64(j, ctx));
}
inline void json_val_decode(const Json& j, double& out, std::string_view ctx) { out = require_f64(j, ctx); }
inline void json_val_decode(const Json& j, std::array<double, 2>& out, std::string_view ctx) {
    if (!j.is_array() || j.as_array().size() != 2) {
        throw ContractError::json(std::string(ctx) + ": expected 2-element array");
    }
    out = {require_f64(j.as_array()[0], "range[0]"), require_f64(j.as_array()[1], "range[1]")};
}
inline void json_val_decode(const Json& j, std::vector<std::string>& out, std::string_view ctx) {
    out = require_string_vec(j, ctx);
}
template <typename T>
void json_val_decode(const Json& j, std::vector<T>& out, std::string_view ctx) {
    out = require_vec<T>(j, ctx);
}
template <typename V>
void json_val_decode(const Json& j, std::map<std::string, V>& out, std::string_view ctx) {
    const auto& obj = require_object(j, ctx);
    out.clear();
    for (const auto& [k, v] : obj) {
        V val{};
        json_val_decode(v, val, k);
        out.emplace(k, std::move(val));
    }
}
template <typename T>
void json_val_decode(const Json& j, T& out, std::string_view) {
    out = from_json<T>(j);
}

class ObjCodecWriter {
public:
    static constexpr bool is_writer = true;

    template <typename T>
    ObjCodecWriter& req(std::string_view key, const T& val) {
        obj_.insert_or_assign(std::string(key), json_val_encode(val));
        return *this;
    }

    template <typename T>
    ObjCodecWriter& req_or_default(std::string_view key, const T& val) {
        return req(key, val);
    }

    template <typename T>
    ObjCodecWriter& opt(std::string_view key, const std::optional<T>& val) {
        if (val.has_value()) obj_.insert_or_assign(std::string(key), json_val_encode(*val));
        return *this;
    }

    template <typename T>
    ObjCodecWriter& req_null(std::string_view key, const std::optional<T>& val) {
        obj_.insert_or_assign(
            std::string(key),
            val.has_value() ? json_val_encode(*val) : Json::null());
        return *this;
    }

    template <typename T>
    ObjCodecWriter& opt_null(std::string_view key, const OptionalNullable<T>& val) {
        if (!val.is_absent()) {
            obj_.insert_or_assign(
                std::string(key),
                val.is_null() ? Json::null() : json_val_encode(val.value()));
        }
        return *this;
    }

    JsonObject& raw() noexcept { return obj_; }
    void append_ext(const Extensions& ext) { append_extensions(obj_, ext); }
    Json finish() { return Json(std::move(obj_)); }

private:
    JsonObject obj_;
};

class ObjCodecReader {
public:
    static constexpr bool is_writer = false;

    explicit ObjCodecReader(const Json& j, std::string_view ctx)
        : obj_(require_object(j, ctx)) {}

    template <typename T>
    ObjCodecReader& req(std::string_view key, T& dst) {
        known_.push_back(key);
        json_val_decode(require_field(obj_, key), dst, key);
        return *this;
    }

    template <typename T>
    ObjCodecReader& req_or_default(std::string_view key, T& dst) {
        known_.push_back(key);
        if (const Json* v = obj_.get(key)) json_val_decode(*v, dst, key);
        return *this;
    }

    template <typename T>
    ObjCodecReader& opt(std::string_view key, std::optional<T>& dst) {
        known_.push_back(key);
        const Json* v = obj_.get(key);
        if (!v || v->is_null()) {
            dst.reset();
        } else {
            T tmp{};
            json_val_decode(*v, tmp, key);
            dst = std::move(tmp);
        }
        return *this;
    }

    template <typename T>
    ObjCodecReader& req_null(std::string_view key, std::optional<T>& dst) {
        known_.push_back(key);
        const Json& v = require_field(obj_, key);
        if (v.is_null()) {
            dst.reset();
        } else {
            T tmp{};
            json_val_decode(v, tmp, key);
            dst = std::move(tmp);
        }
        return *this;
    }

    template <typename T>
    ObjCodecReader& opt_null(std::string_view key, OptionalNullable<T>& dst) {
        known_.push_back(key);
        const Json* v = obj_.get(key);
        if (!v) {
            dst = OptionalNullable<T>::absent();
        } else if (v->is_null()) {
            dst = OptionalNullable<T>::null_val();
        } else {
            T tmp{};
            json_val_decode(*v, tmp, key);
            dst = OptionalNullable<T>::present(std::move(tmp));
        }
        return *this;
    }

    void mark_known(std::string_view key) { known_.push_back(key); }
    const JsonObject& raw() const noexcept { return obj_; }

    Extensions collect_ext() const {
        Extensions ext;
        for (const auto& [k, v] : obj_) {
            if (std::find(known_.begin(), known_.end(), std::string_view(k)) == known_.end()) {
                ext.insert_or_assign(k, v);
            }
        }
        return ext;
    }

    void check_no_unknown() const {
        for (const auto& [k, _] : obj_) {
            if (std::find(known_.begin(), known_.end(), std::string_view(k)) == known_.end()) {
                throw ContractError::json("unknown field: " + k);
            }
        }
    }

private:
    const JsonObject& obj_;
    std::vector<std::string_view> known_;
};

template <typename T, typename SchemaFn>
Json encode_ext(const T& v, SchemaFn&& schema) {
    ObjCodecWriter w;
    schema(w, v);
    w.append_ext(v.extensions);
    return w.finish();
}

template <typename T, typename SchemaFn>
T decode_ext(const Json& j, std::string_view ctx, SchemaFn&& schema) {
    T out{};
    ObjCodecReader r(j, ctx);
    schema(r, out);
    out.extensions = r.collect_ext();
    return out;
}

template <typename T, typename SchemaFn>
Json encode_plain(const T& v, SchemaFn&& schema) {
    ObjCodecWriter w;
    schema(w, v);
    return w.finish();
}

template <typename T, typename SchemaFn>
T decode_plain(const Json& j, std::string_view ctx, SchemaFn&& schema) {
    T out{};
    ObjCodecReader r(j, ctx);
    schema(r, out);
    return out;
}

template <typename T, typename SchemaFn>
T decode_strict_plain(const Json& j, std::string_view ctx, SchemaFn&& schema) {
    T out{};
    ObjCodecReader r(j, ctx);
    schema(r, out);
    r.check_no_unknown();
    return out;
}

} // namespace kaiwu::contracts::detail
