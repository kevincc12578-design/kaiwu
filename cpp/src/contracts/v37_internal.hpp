#pragma once

#include "contracts/v37.hpp"

#include <algorithm>
#include <cmath>
#include <initializer_list>
#include <limits>
#include <set>
#include <string>
#include <string_view>
#include <type_traits>
#include <utility>
#include <vector>

namespace kaiwu::contracts::v37::detail {

using kaiwu::base::Json;
using kaiwu::base::JsonObject;

inline Result<void> require(bool ok, const char* code) noexcept {
    return ok ? Result<void>::ok() : Result<void>::err(code);
}

inline Result<void> scope_grant(const Scope& s, Purpose p, const Id& id) {
    return require(s.authorize && s.authorize(p, id.value), "DENIED");
}

inline Result<void> scope_base(const Scope& s, const Id& id, Nat rev) {
    if (id.value != s.project_id) return Result<void>::err("DENIED");
    return require(rev.value == s.revision, "STALE_BASE");
}

// --- Declarative single-source-of-truth enum tables ---

template <typename E>
struct EnumEntry {
    E value;
    std::string_view name;
};

template <typename E>
struct EnumTable;

template <> struct EnumTable<Purpose> {
    static constexpr EnumEntry<Purpose> entries[] = {
        {Purpose::Origin, "Origin"},
        {Purpose::License, "License"},
        {Purpose::Permission, "Permission"},
        {Purpose::Decision, "Decision"},
        {Purpose::Evidence, "Evidence"},
        {Purpose::Approval, "Approval"},
        {Purpose::Review, "Review"},
        {Purpose::KnowledgeClaim, "KnowledgeClaim"},
        {Purpose::KnowledgeUse, "KnowledgeUse"},
        {Purpose::KnowledgePin, "KnowledgePin"},
    };
};

template <> struct EnumTable<ClaimKind> {
    static constexpr EnumEntry<ClaimKind> entries[] = {
        {ClaimKind::Hint, "HINT"},
        {ClaimKind::Conditional, "CONDITIONAL"},
        {ClaimKind::Refutes, "REFUTES"},
    };
};

template <> struct EnumTable<ClaimStatus> {
    static constexpr EnumEntry<ClaimStatus> entries[] = {
        {ClaimStatus::Candidate, "CANDIDATE"},
        {ClaimStatus::UnderReview, "UNDER_REVIEW"},
        {ClaimStatus::Published, "PUBLISHED"},
        {ClaimStatus::Revoked, "REVOKED"},
    };
};

template <> struct EnumTable<UseMode> {
    static constexpr EnumEntry<UseMode> entries[] = {
        {UseMode::Hint, "HINT"},
        {UseMode::Premise, "PREMISE"},
    };
};

template <> struct EnumTable<Version> {
    static constexpr EnumEntry<Version> entries[] = {
        {Version::V37, "3.7.0"},
    };
};

template <> struct EnumTable<Branch> {
    static constexpr EnumEntry<Branch> entries[] = {
        {Branch::GraphicDesign, "GRAPHIC_DESIGN"},
    };
};

template <> struct EnumTable<GraphicDomain> {
    static constexpr EnumEntry<GraphicDomain> entries[] = {
        {GraphicDomain::Graphic, "graphic"},
    };
};

template <> struct EnumTable<Medium> {
    static constexpr EnumEntry<Medium> entries[] = {
        {Medium::Video, "video"},
        {Medium::Audio, "audio"},
        {Medium::Image, "image"},
        {Medium::Text, "text"},
    };
};

template <> struct EnumTable<FindingKind> {
    static constexpr EnumEntry<FindingKind> entries[] = {
        {FindingKind::Observed, "observed"},
        {FindingKind::Inferred, "inferred"},
        {FindingKind::Conflict, "conflict"},
        {FindingKind::Confirmed, "confirmed"},
    };
};

template <> struct EnumTable<Unit> {
    static constexpr EnumEntry<Unit> entries[] = {
        {Unit::Px, "px"},
        {Unit::Mm, "mm"},
    };
};

template <> struct EnumTable<LayerKind> {
    static constexpr EnumEntry<LayerKind> entries[] = {
        {LayerKind::Group, "group"},
        {LayerKind::Text, "text"},
        {LayerKind::Path, "path"},
        {LayerKind::Bitmap, "bitmap"},
        {LayerKind::Mask, "mask"},
        {LayerKind::Character, "character"},
        {LayerKind::Spatial, "spatial"},
    };
};

template <> struct EnumTable<Clock> {
    static constexpr EnumEntry<Clock> entries[] = {
        {Clock::Audio, "audio"},
        {Clock::Monotonic, "monotonic"},
        {Clock::Offline, "offline"},
    };
};

template <> struct EnumTable<Interpolation> {
    static constexpr EnumEntry<Interpolation> entries[] = {
        {Interpolation::Step, "step"},
        {Interpolation::Linear, "linear"},
        {Interpolation::Cubic, "cubic"},
        {Interpolation::Spring, "spring"},
        {Interpolation::Smoothstep, "smoothstep"},
    };
};

template <> struct EnumTable<OnReduce> {
    static constexpr EnumEntry<OnReduce> entries[] = {
        {OnReduce::Still, "still"},
        {OnReduce::Hide, "hide"},
        {OnReduce::Essential, "essential"},
    };
};

template <> struct EnumTable<MarkerSource> {
    static constexpr EnumEntry<MarkerSource> entries[] = {
        {MarkerSource::Manual, "manual"},
        {MarkerSource::Audio, "audio"},
        {MarkerSource::Video, "video"},
    };
};

template <> struct EnumTable<Action> {
    static constexpr EnumEntry<Action> entries[] = {
        {Action::Propose, "PROPOSE"},
        {Action::Commit, "COMMIT"},
        {Action::Verify, "VERIFY"},
        {Action::RequestExport, "REQUEST_EXPORT"},
        {Action::MediaAnalyze, "MEDIA_ANALYZE"},
        {Action::ImageGenerate, "IMAGE_GENERATE"},
        {Action::LogIncident, "LOG_INCIDENT"},
        {Action::Replay, "REPLAY"},
        {Action::QueryKnowledge, "QUERY_KNOWLEDGE"},
    };
};

template <> struct EnumTable<Status> {
    static constexpr EnumEntry<Status> entries[] = {
        {Status::Ok, "OK"},
        {Status::Pending, "PENDING"},
        {Status::Rejected, "REJECTED"},
    };
};

template <> struct EnumTable<JobState> {
    static constexpr EnumEntry<JobState> entries[] = {
        {JobState::Draft, "DRAFT"},
        {JobState::Authorized, "AUTHORIZED"},
        {JobState::Queued, "QUEUED"},
        {JobState::Sent, "SENT"},
        {JobState::Reconcile, "RECONCILE"},
        {JobState::Received, "RECEIVED"},
        {JobState::Checked, "CHECKED"},
        {JobState::Adopted, "ADOPTED"},
        {JobState::Quarantined, "QUARANTINED"},
        {JobState::Cancelled, "CANCELLED"},
        {JobState::Failed, "FAILED"},
    };
};

template <> struct EnumTable<Verdict> {
    static constexpr EnumEntry<Verdict> entries[] = {
        {Verdict::Pass, "PASS"},
        {Verdict::Fail, "FAIL"},
        {Verdict::Unknown, "UNKNOWN"},
        {Verdict::NotApplicable, "NOT_APPLICABLE"},
    };
};

template <> struct EnumTable<media_brief::Tone> {
    static constexpr EnumEntry<media_brief::Tone> entries[] = {
        {media_brief::Tone::Statement, "statement"},
        {media_brief::Tone::Negation, "negation"},
        {media_brief::Tone::Correction, "correction"},
        {media_brief::Tone::Uncertain, "uncertain"},
    };
};

template <> struct EnumTable<media_brief::Decision> {
    static constexpr EnumEntry<media_brief::Decision> entries[] = {
        {media_brief::Decision::Pending, "needs_confirmation"},
    };
};

template <typename E>
constexpr std::string_view enum_str(E v) noexcept {
    for (const auto& [val, name] : EnumTable<E>::entries) {
        if (val == v) return name;
    }
    return "";
}

template <typename E>
Result<E> wire_enum(const Json& j) {
    if (!j.is_string()) return Result<E>::err("INVALID_WIRE");
    std::string_view s = j.as_string();
    for (const auto& [val, name] : EnumTable<E>::entries) {
        if (s == name) return Result<E>::ok(val);
    }
    return Result<E>::err("INVALID_WIRE");
}

// --- Primitive wire parsers & JSON array builders ---

inline Result<std::string> wire_string(const Json& j) {
    if (!j.is_string()) return Result<std::string>::err("INVALID_WIRE");
    return Result<std::string>::ok(j.as_string());
}

inline Result<bool> wire_bool(const Json& j) {
    if (!j.is_bool()) return Result<bool>::err("INVALID_WIRE");
    return Result<bool>::ok(j.as_bool());
}

inline Result<double> wire_f64(const Json& j) {
    if (j.is_double()) {
        double d = j.as_double();
        return std::isfinite(d) ? Result<double>::ok(d) : Result<double>::err("INVALID_WIRE");
    }
    if (j.is_int64()) return Result<double>::ok(static_cast<double>(j.as_int64()));
    if (j.is_uint64()) return Result<double>::ok(static_cast<double>(j.as_uint64()));
    return Result<double>::err("INVALID_WIRE");
}

template <typename T>
Result<std::vector<T>> wire_vec(const Json& j) {
    if (!j.is_array()) return Result<std::vector<T>>::err("INVALID_WIRE");
    std::vector<T> out;
    out.reserve(j.as_array().size());
    for (const auto& item : j.as_array()) {
        auto parsed = from_wire_json<T>(item);
        if (!parsed.is_ok()) return Result<std::vector<T>>::err("INVALID_WIRE");
        out.push_back(std::move(parsed.value()));
    }
    return Result<std::vector<T>>::ok(std::move(out));
}

inline Result<std::vector<std::string>> wire_string_vec(const Json& j) {
    if (!j.is_array()) return Result<std::vector<std::string>>::err("INVALID_WIRE");
    std::vector<std::string> out;
    out.reserve(j.as_array().size());
    for (const auto& item : j.as_array()) {
        if (!item.is_string()) return Result<std::vector<std::string>>::err("INVALID_WIRE");
        out.push_back(item.as_string());
    }
    return Result<std::vector<std::string>>::ok(std::move(out));
}

template <size_t N>
Result<std::array<Nat, N>> wire_nat_array(const Json& j) {
    if (!j.is_array() || j.as_array().size() != N) return Result<std::array<Nat, N>>::err("INVALID_WIRE");
    std::array<Nat, N> out{};
    for (size_t i = 0; i < N; ++i) {
        auto v = from_wire_json<Nat>(j.as_array()[i]);
        if (!v.is_ok()) return Result<std::array<Nat, N>>::err("INVALID_WIRE");
        out[i] = v.value();
    }
    return Result<std::array<Nat, N>>::ok(out);
}

template <size_t N>
Result<std::array<double, N>> wire_f64_array(const Json& j) {
    if (!j.is_array() || j.as_array().size() != N) return Result<std::array<double, N>>::err("INVALID_WIRE");
    std::array<double, N> out{};
    for (size_t i = 0; i < N; ++i) {
        auto v = wire_f64(j.as_array()[i]);
        if (!v.is_ok()) return Result<std::array<double, N>>::err("INVALID_WIRE");
        out[i] = v.value();
    }
    return Result<std::array<double, N>>::ok(out);
}

template <typename T>
Json vec_to_json(const std::vector<T>& v) {
    Json::Array arr;
    arr.reserve(v.size());
    for (const auto& item : v) arr.push_back(to_json(item));
    return Json(std::move(arr));
}

inline Json str_vec_to_json(const std::vector<std::string>& v) {
    Json::Array arr;
    arr.reserve(v.size());
    for (const auto& item : v) arr.emplace_back(item);
    return Json(std::move(arr));
}

template <size_t N>
Json nat_array_to_json(const std::array<Nat, N>& a) {
    Json::Array arr;
    arr.reserve(N);
    for (size_t i = 0; i < N; ++i) arr.push_back(to_json(a[i]));
    return Json(std::move(arr));
}

template <size_t N>
Json f64_array_to_json(const std::array<double, N>& a) {
    Json::Array arr;
    arr.reserve(N);
    for (size_t i = 0; i < N; ++i) arr.emplace_back(a[i]);
    return Json(std::move(arr));
}

// --- Symmetric WireWriter / WireReader (zero-macro C++20 record codec) ---

inline Json wire_val_to_json(const std::string& v) { return Json(v); }
inline Json wire_val_to_json(bool v) { return Json(v); }
inline Json wire_val_to_json(double v) { return Json(v); }
inline Json wire_val_to_json(const std::vector<std::string>& v) { return str_vec_to_json(v); }
template <typename T>
Json wire_val_to_json(const std::vector<T>& v) { return vec_to_json(v); }
template <size_t N>
Json wire_val_to_json(const std::array<Nat, N>& a) { return nat_array_to_json(a); }
template <size_t N>
Json wire_val_to_json(const std::array<double, N>& a) { return f64_array_to_json(a); }
template <typename T>
Json wire_val_to_json(const T& v) { return to_json(v); }

inline Result<void> wire_val_from_json(const Json& j, std::string& out) {
    auto r = wire_string(j);
    if (!r.is_ok()) return Result<void>::err(r.error());
    out = std::move(r.value());
    return Result<void>::ok();
}
inline Result<void> wire_val_from_json(const Json& j, bool& out) {
    auto r = wire_bool(j);
    if (!r.is_ok()) return Result<void>::err(r.error());
    out = r.value();
    return Result<void>::ok();
}
inline Result<void> wire_val_from_json(const Json& j, double& out) {
    auto r = wire_f64(j);
    if (!r.is_ok()) return Result<void>::err(r.error());
    out = r.value();
    return Result<void>::ok();
}
inline Result<void> wire_val_from_json(const Json& j, std::vector<std::string>& out) {
    auto r = wire_string_vec(j);
    if (!r.is_ok()) return Result<void>::err(r.error());
    out = std::move(r.value());
    return Result<void>::ok();
}
template <typename T>
Result<void> wire_val_from_json(const Json& j, std::vector<T>& out) {
    auto r = wire_vec<T>(j);
    if (!r.is_ok()) return Result<void>::err(r.error());
    out = std::move(r.value());
    return Result<void>::ok();
}
template <size_t N>
Result<void> wire_val_from_json(const Json& j, std::array<Nat, N>& out) {
    auto r = wire_nat_array<N>(j);
    if (!r.is_ok()) return Result<void>::err(r.error());
    out = r.value();
    return Result<void>::ok();
}
template <size_t N>
Result<void> wire_val_from_json(const Json& j, std::array<double, N>& out) {
    auto r = wire_f64_array<N>(j);
    if (!r.is_ok()) return Result<void>::err(r.error());
    out = r.value();
    return Result<void>::ok();
}
template <typename T>
Result<void> wire_val_from_json(const Json& j, T& out) {
    if constexpr (std::is_enum_v<T>) {
        auto r = wire_enum<T>(j);
        if (!r.is_ok()) return Result<void>::err(r.error());
        out = r.value();
        return Result<void>::ok();
    } else {
        auto r = from_wire_json<T>(j);
        if (!r.is_ok()) return Result<void>::err(r.error());
        out = std::move(r.value());
        return Result<void>::ok();
    }
}

class WireWriter {
public:
    template <typename T>
    WireWriter& req(std::string_view key, const T& val) {
        obj_.insert_or_assign(std::string(key), wire_val_to_json(val));
        return *this;
    }

    template <typename T>
    WireWriter& opt(std::string_view key, const std::optional<T>& val) {
        if (val.has_value()) {
            obj_.insert_or_assign(std::string(key), wire_val_to_json(*val));
        }
        return *this;
    }

    template <typename T>
    WireWriter& req_null(std::string_view key, const std::optional<T>& val) {
        obj_.insert_or_assign(
            std::string(key),
            val.has_value() ? wire_val_to_json(*val) : Json::null());
        return *this;
    }

    Json finish() { return Json(std::move(obj_)); }

private:
    JsonObject obj_;
};

class WireReader {
public:
    explicit WireReader(const Json& j) noexcept {
        if (!j.is_object()) err_ = "INVALID_WIRE";
        else obj_ = &j.as_object();
    }

    template <typename T>
    WireReader& req(std::string_view key, T& dst) {
        known_.push_back(key);
        if (err_) return *this;
        const Json* v = obj_->get(key);
        if (!v) {
            err_ = "INVALID_WIRE";
            return *this;
        }
        if (auto r = wire_val_from_json(*v, dst); !r.is_ok()) err_ = r.error();
        return *this;
    }

    template <typename T>
    WireReader& opt(std::string_view key, std::optional<T>& dst) {
        known_.push_back(key);
        if (err_) return *this;
        const Json* v = obj_->get(key);
        if (!v) {
            dst.reset();
            return *this;
        }
        if (v->is_null()) {
            err_ = "INVALID_WIRE";
            return *this;
        }
        T tmp{};
        if (auto r = wire_val_from_json(*v, tmp); !r.is_ok()) {
            err_ = r.error();
            return *this;
        }
        dst = std::move(tmp);
        return *this;
    }

    template <typename T>
    WireReader& req_null(std::string_view key, std::optional<T>& dst) {
        known_.push_back(key);
        if (err_) return *this;
        const Json* v = obj_->get(key);
        if (!v) {
            err_ = "INVALID_WIRE";
            return *this;
        }
        if (v->is_null()) {
            dst.reset();
            return *this;
        }
        T tmp{};
        if (auto r = wire_val_from_json(*v, tmp); !r.is_ok()) {
            err_ = r.error();
            return *this;
        }
        dst = std::move(tmp);
        return *this;
    }

    template <typename Out>
    Result<std::decay_t<Out>> finish(Out&& out) const {
        using R = Result<std::decay_t<Out>>;
        if (err_) return R::err(err_);
        for (const auto& [k, _] : *obj_) {
            if (std::find(known_.begin(), known_.end(), std::string_view(k)) == known_.end()) {
                return R::err("INVALID_WIRE");
            }
        }
        return R::ok(std::forward<Out>(out));
    }

private:
    const JsonObject* obj_ = nullptr;
    const char* err_ = nullptr;
    std::vector<std::string_view> known_;
};

template <typename T, typename SchemaFn>
Json encode_wire(const T& v, SchemaFn&& schema) {
    WireWriter w;
    schema(w, v);
    return w.finish();
}

template <typename T, typename SchemaFn>
Result<T> decode_wire(const Json& j, SchemaFn&& schema) {
    T out{};
    WireReader r(j);
    schema(r, out);
    return r.finish(std::move(out));
}

// --- Validation helpers ---

inline Result<void> validate_f64(double v) {
    return require(std::isfinite(v), "INVALID_WIRE");
}

template <size_t N>
Result<void> validate_f64_array(const std::array<double, N>& arr) {
    for (double d : arr) {
        if (auto r = validate_f64(d); !r.is_ok()) return r;
    }
    return Result<void>::ok();
}

template <size_t N>
Result<void> validate_nat_array(const std::array<Nat, N>& arr, const Scope& s) {
    for (const auto& n : arr) {
        if (auto r = validate(n, s); !r.is_ok()) return r;
    }
    return Result<void>::ok();
}

template <typename T>
Result<void> validate_opt(const std::optional<T>& opt, const Scope& s) {
    return opt.has_value() ? validate(*opt, s) : Result<void>::ok();
}

template <typename T>
Result<void> validate_vec_plain(const std::vector<T>& items, const Scope& s) {
    for (const auto& item : items) {
        if (auto r = validate(item, s); !r.is_ok()) return r;
    }
    return Result<void>::ok();
}

template <typename T, typename KeyFn>
Result<void> validate_vec_keyed(const std::vector<T>& items, const Scope& s, KeyFn&& key_fn) {
    std::set<std::string_view> seen;
    for (const auto& item : items) {
        if (auto r = validate(item, s); !r.is_ok()) return r;
        const Id& k = key_fn(item);
        if (!seen.insert(k.value).second) {
            return Result<void>::err("DUPLICATE_ID");
        }
    }
    return Result<void>::ok();
}

inline Result<void> validate_id_vec(const std::vector<Id>& items, const Scope& s) {
    return validate_vec_keyed(items, s, [](const Id& id) -> const Id& { return id; });
}

inline Result<void> validate_item(double v, const Scope&) { return validate_f64(v); }
template <size_t N>
Result<void> validate_item(const std::array<double, N>& arr, const Scope&) { return validate_f64_array(arr); }
template <size_t N>
Result<void> validate_item(const std::array<Nat, N>& arr, const Scope& s) { return validate_nat_array(arr, s); }
template <typename T>
Result<void> validate_item(const T& v, const Scope& s) { return validate(v, s); }
Result<void> validate_item(const std::vector<Id>&, const Scope&) = delete;
template <typename T>
Result<void> validate_item(const std::vector<T>& items, const Scope& s) {
    return validate_vec_plain(items, s);
}
template <typename T>
Result<void> validate_item(const std::optional<T>& opt, const Scope& s) {
    return opt.has_value() ? validate_item(*opt, s) : Result<void>::ok();
}

template <typename... Args>
Result<void> validate_fields(const Scope& s, const Args&... args) {
    Result<void> res = Result<void>::ok();
    (void)((res = validate_item(args, s), res.is_ok()) && ...);
    return res;
}

template <typename... Checks>
Result<void> check_all(Checks&&... checks) {
    Result<void> res = Result<void>::ok();
    (void)((res = checks(), res.is_ok()) && ...);
    return res;
}

} // namespace kaiwu::contracts::v37::detail
