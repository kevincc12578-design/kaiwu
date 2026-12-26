#pragma once

#include "base/fs_util.hpp"
#include "knowledge/time_util.hpp"
#include "project/project.hpp"

#include <algorithm>
#include <array>
#include <cstdint>
#include <filesystem>
#include <functional>
#include <initializer_list>
#include <map>
#include <optional>
#include <set>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::project::detail {

// ============================================================================
// Filesystem check (reject symlink/reparse point on Windows)
// ============================================================================
v37::Result<void> check_plain_path(const std::filesystem::path& path, bool is_directory);

// ============================================================================
// Internal scene structures (C04)
// ============================================================================
struct SceneEdit {
    enum class Type { Move, Group, Lock, Raise, Lower, Undo };
    Type type = Type::Move;
    std::vector<v37::Id> ids;
    double dx = 0.0;
    double dy = 0.0;
    v37::Id id;
    v37::Hash payload_ref;
    v37::Rev revision;

    bool operator==(const SceneEdit& other) const = default;
};

struct SceneRecord {
    v37::Id board_id;
    SceneEdit operation;
    v37::Hash base;
    std::vector<SceneWrite> writes;
    std::optional<v37::Rev> restored_from;

    v37::Result<void> authorize(const Access& access) const;
    bool operator==(const SceneRecord& other) const = default;
};

struct FieldGrant {
    Actor actor = Actor::Workbench;
    v37::Nat epoch;
    v37::Hash payload;
    std::vector<SceneWrite> allowed;

    bool operator==(const FieldGrant& other) const = default;
};

kaiwu::base::Json to_json(const SceneEdit& e);
kaiwu::base::Json to_json(const SceneRecord& r);
kaiwu::base::Json to_json(const FieldGrant& g);
v37::Result<SceneEdit> scene_edit_from_json(const kaiwu::base::Json& j);
v37::Result<SceneRecord> scene_record_from_json(const kaiwu::base::Json& j);
v37::Result<FieldGrant> field_grant_from_json(const kaiwu::base::Json& j);

v37::Result<v37::Hash> scene_key(
    const GraphicSnapshot& snap,
    const kaiwu::contracts::EUContractGraph& eu,
    const SceneRecord* record);

// ============================================================================
// Internal incidents book (I17 / K08 / K07 workflow sidecar)
// ============================================================================
struct IncidentPending {
    Actor actor = Actor::Workbench;
    v37::Nat epoch;
    v37::Nat revision;
    kb::ledger::Record record;
};

struct WorkflowReceipt {
    v37::Hash digest;
    kaiwu::base::Json reply;
};

struct WorkflowTrial {
    kb::candidates::Receipt receipt;
    std::vector<std::string> keys;
};

struct WorkflowSubmission {
    v37::Rev revision;
    kb::replay::Stamp stamp;
    std::string key;
};

struct IncidentWorkflow {
    std::map<std::string, WorkflowSubmission> fixes;
    std::map<std::string, kb::replay::Report> reports;
    std::map<std::string, v37::Hash> signatures;
    std::optional<kb::candidates::Head> candidates;
    std::map<std::string, WorkflowTrial> cards;
    std::map<std::string, WorkflowReceipt> requests;
};

class Transaction;

struct IncidentBook {
    std::map<std::string, IncidentPending> pending;
    std::vector<kb::ledger::Record> rows;
    kb::replay::Journal journal;
    IncidentWorkflow workflow;

    v37::Result<kb::triage::Status> status(
        const Access& access,
        std::string_view issue,
        std::string_view project) const;

    v37::Result<v37::Hash> prepare_checked(
        const Access& access,
        v37::Nat epoch,
        v37::Nat revision,
        kb::ledger::Record record);

    v37::Result<std::vector<const kb::ledger::Record*>> visible(
        const Access& access,
        const v37::Id& target,
        const std::function<bool(const kb::ledger::Record&)>& authorized) const;

    v37::Result<const kb::ledger::Record*> link(const kb::ledger::Record& row) const;
    v37::Result<void> check_chain(const kb::ledger::Record& record, const Access& access) const;
    v37::Result<void> authorize(const v37::Command& cmd, const Access& access) const;
    v37::Result<std::pair<v37::Id, std::optional<v37::Project>>> evaluate(
        const v37::Command& cmd,
        const Access& access,
        v37::Nat epoch) const;
    v37::Result<void> commit(const v37::Command& cmd);
    v37::Result<size_t> project(const Transaction& tx) const;
};

const char* incident_error(kb::ledger::Error e) noexcept;
std::string_view actor_identity(Actor a) noexcept;

kaiwu::base::Json to_json(const IncidentPending& p);
kaiwu::base::Json to_json(const IncidentBook& b);
v37::Result<IncidentBook> incident_book_from_json(const kaiwu::base::Json& j);

// ============================================================================
// Internal Graphic History & Upgrade (R03)
// ============================================================================
struct Upgrade {
    GraphicSnapshot snapshot;
    bool proposed = false;
    std::optional<SceneRecord> scene;
    bool controlled = false;

    v37::Result<std::pair<v37::Id, std::optional<v37::Project>>> result(
        const v37::Command& cmd) const;
};

struct State;

struct History {
    std::map<std::string, brand::BrandRecord> brands;
    std::vector<GraphicGrant> grants;
    std::vector<FieldGrant> fields;
    std::vector<GraphicSnapshot> revisions;
    std::map<std::string, Upgrade> pending;

    v37::Result<v37::Hash> anchor(const State& state) const;
    v37::Result<v37::Rev> first() const;
    v37::Result<void> verify(
        const State& state,
        const Access& access,
        const GraphicSnapshot& snap,
        const v37::Time& now) const;
    v37::Result<const GraphicSnapshot*> verified_at(
        const State& state,
        const Access& access,
        uint64_t rev,
        const v37::Time& now) const;
    v37::Result<const GraphicSnapshot*> head(const State& state) const;
    v37::Result<std::pair<v37::Id, std::optional<v37::Project>>> evaluate(
        const State& state,
        const Access& access,
        const v37::Command& cmd,
        const v37::Time& now) const;
    v37::Result<void> accept(const v37::Command& cmd);
    v37::Result<void> retry(
        const State& state,
        const Access& access,
        const v37::Command& cmd,
        const v37::Time& now) const;

    // Scene helpers
    v37::Result<std::pair<const GraphicSnapshot*, const SceneRecord*>> undo_source(
        const State& state,
        const v37::Id& board) const;
    v37::Result<ScenePlan> plan(
        const State& state,
        const Access& access,
        const v37::Id& board,
        const SceneEdit& op,
        const v37::Time& now) const;
    v37::Result<ScenePlan> preview(
        const State& state,
        const Access& access,
        const kaiwu::base::Json& body,
        const v37::Time& now) const;
    v37::Result<void> check_fields(
        const State& state,
        Actor actor,
        const v37::Hash& payload,
        const SceneRecord& record) const;

    // Brand helpers
    std::vector<const brand::BrandRecord*> brands_at(const State& state, v37::Rev rev) const;
    v37::Result<void> brand_retry(
        const State& state,
        const Access& access,
        const v37::Command& cmd,
        const v37::Time& now,
        const brand::BrandRecord& record) const;
};

struct Staged {
    v37::Draft draft;
    v37::Nat epoch;
    bool proposed = false;
};

struct State {
    std::optional<History> graphic;
    kaiwu::contracts::EUContractGraph eu;
    Policy policy;
    v37::Project project;
    std::map<std::string, Staged> staged;
    std::map<std::string, kaiwu::base::Json> objects;
    IncidentBook incidents;
    std::vector<Event> events;
    std::vector<v37::Id> outbox;

    static State initial(
        v37::Project project,
        kaiwu::contracts::EUContractGraph eu,
        Policy policy);

    v37::Result<void> validate_project(const v37::Project& proj, const Access& access) const;
    v37::Result<void> check_access(const v37::Draft& draft, const Access& access) const;
    v37::Result<std::pair<v37::Id, std::optional<v37::Project>>> evaluate(
        const v37::Command& cmd,
        const Access& access,
        const v37::Scope& scope) const;
    v37::Result<v37::Project> apply(const v37::Draft& draft, const Access& access) const;
    v37::Result<v37::Reply> publish_reply(
        Transaction& tx,
        Actor actor,
        v37::Command cmd,
        v37::Reply reply);
};

kaiwu::base::Json to_json(const State& s);
v37::Result<State> state_from_json(const kaiwu::base::Json& j);

// ============================================================================
// Atomic Transaction Store (store.rs)
// ============================================================================
class Transaction {
public:
    static v37::Result<void> create(const std::filesystem::path& root, const State& state);
    static v37::Result<std::unique_ptr<Transaction>> begin(
        const std::filesystem::path& root,
        std::string_view project);

    v37::Result<std::filesystem::path> incident_dir() const;
    v37::Result<State> read(std::string_view project) const;
    v37::Result<void> publish(const State& state) const;
    v37::Result<size_t> orphans() const;

    const std::filesystem::path& dir() const noexcept { return dir_; }

private:
    Transaction(std::filesystem::path dir, kaiwu::base::FileLock lock)
        : dir_(std::move(dir)), lock_(std::move(lock)) {}

    std::filesystem::path dir_;
    kaiwu::base::FileLock lock_;
};

// ============================================================================
// Snapshot internal hooks (standard / authoring / incremental)
// ============================================================================
v37::Result<void> verify_graphic_snapshot(
    const GraphicSnapshot& snap,
    const State& state,
    const Access& access,
    const GraphicGrant& grant,
    const v37::Time& now,
    v37::Rev first);

bool standard_matches(const GraphicSnapshot& s);
v37::Result<void> standard_verify(const GraphicSnapshot& s, const v37::Scope& scope);
v37::Result<std::pair<v37::Id, std::optional<v37::Project>>> standard_evaluate(
    const History& h,
    const State& state,
    const Access& access,
    const v37::Command& cmd,
    const v37::Time& now);

bool authoring_manual(const GraphicSnapshot& s);
v37::Result<void> authoring_verify(const GraphicSnapshot& s, const v37::Scope& scope);
v37::Result<std::pair<v37::Id, std::optional<v37::Project>>> authoring_evaluate(
    const History& h,
    const State& state,
    const Access& access,
    const v37::Command& cmd,
    const v37::Time& now);

v37::Result<std::pair<const GraphicSnapshot*, incremental::Graph>> incremental_checked(
    const State& state,
    Actor actor,
    v37::Rev rev,
    const v37::Time& now,
    bool history);

struct ServiceAccess {
    static v37::Result<v37::Time> now(const Service& s) { return s.now(); }
    static v37::Result<std::pair<std::unique_ptr<Transaction>, State>> open(
        const Service& s,
        std::string_view id) {
        return s.open(id);
    }
    static v37::Result<void> validate_head(
        const Service& s,
        const State& state,
        const Access& access) {
        return s.validate_head(state, access);
    }
};

// ============================================================================
// Shared C++20 Internal Helpers (UTF-8, Scope, Validation & Declarative JSON)
// ============================================================================

inline v37::Id make_id(std::string_view v) {
    return v37::Id{std::string(v)};
}

inline std::vector<v37::Id> make_ids(std::initializer_list<std::string_view> list) {
    std::vector<v37::Id> out;
    out.reserve(list.size());
    for (auto s : list) out.push_back(make_id(s));
    return out;
}

inline bool contains_id(const std::vector<v37::Id>& vec, std::string_view key) {
    return std::any_of(vec.begin(), vec.end(), [&](const v37::Id& item) {
        return item.value == key;
    });
}

inline bool contains_action(const std::vector<v37::Action>& vec, v37::Action a) {
    return std::find(vec.begin(), vec.end(), a) != vec.end();
}

inline std::vector<uint8_t> str_to_bytes(std::string_view s) {
    return std::vector<uint8_t>(
        reinterpret_cast<const uint8_t*>(s.data()),
        reinterpret_cast<const uint8_t*>(s.data()) + s.size());
}

inline std::string_view bytes_to_sv(const std::vector<uint8_t>& b) noexcept {
    return std::string_view(reinterpret_cast<const char*>(b.data()), b.size());
}

inline bool is_hex_color7(std::string_view s) noexcept {
    if (s.size() != 7 || s[0] != '#') return false;
    for (size_t i = 1; i < 7; ++i) {
        char c = s[i];
        if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F'))) {
            return false;
        }
    }
    return true;
}

inline bool is_valid_utf8(const uint8_t* data, size_t len) noexcept {
    size_t i = 0;
    while (i < len) {
        uint8_t c0 = data[i];
        if (c0 < 0x80) {
            ++i;
        } else if ((c0 & 0xE0) == 0xC0) {
            if (i + 1 >= len) return false;
            uint8_t c1 = data[i + 1];
            if ((c1 & 0xC0) != 0x80) return false;
            uint32_t cp = ((c0 & 0x1Fu) << 6) | (c1 & 0x3Fu);
            if (cp < 0x80) return false;
            i += 2;
        } else if ((c0 & 0xF0) == 0xE0) {
            if (i + 2 >= len) return false;
            uint8_t c1 = data[i + 1];
            uint8_t c2 = data[i + 2];
            if ((c1 & 0xC0) != 0x80 || (c2 & 0xC0) != 0x80) return false;
            uint32_t cp = ((c0 & 0x0Fu) << 12) | ((c1 & 0x3Fu) << 6) | (c2 & 0x3Fu);
            if (cp < 0x800 || (cp >= 0xD800 && cp <= 0xDFFF)) return false;
            i += 3;
        } else if ((c0 & 0xF8) == 0xF0) {
            if (i + 3 >= len) return false;
            uint8_t c1 = data[i + 1];
            uint8_t c2 = data[i + 2];
            uint8_t c3 = data[i + 3];
            if ((c1 & 0xC0) != 0x80 || (c2 & 0xC0) != 0x80 || (c3 & 0xC0) != 0x80) return false;
            uint32_t cp = ((c0 & 0x07u) << 18) | ((c1 & 0x3Fu) << 12) |
                          ((c2 & 0x3Fu) << 6) | (c3 & 0x3Fu);
            if (cp < 0x10000 || cp > 0x10FFFF) return false;
            i += 4;
        } else {
            return false;
        }
    }
    return true;
}

inline bool is_valid_utf8(std::string_view s) noexcept {
    return is_valid_utf8(reinterpret_cast<const uint8_t*>(s.data()), s.size());
}

inline v37::Scope make_scope(
    std::string_view project_id,
    uint64_t revision,
    const kaiwu::contracts::EUContractGraph& eu,
    std::function<bool(v37::Purpose, std::string_view)> authorize) {
    return v37::Scope{std::string(project_id), revision, std::move(authorize), &eu};
}

inline v37::Scope make_access_scope(
    const State& state,
    const Access& access,
    uint64_t revision) {
    return make_scope(
        state.policy.project_id.value,
        revision,
        state.eu,
        [&access](v37::Purpose p, std::string_view r) { return access.allows(p, r); });
}

inline v37::Scope make_empty_scope(const State& state) {
    return make_scope(
        state.policy.project_id.value,
        state.project.identity.revision.value,
        state.eu,
        [](v37::Purpose, std::string_view) { return false; });
}

inline v37::Result<void> validate_many(const v37::Scope&) {
    return v37::Result<void>::ok();
}

template <typename First, typename... Rest>
inline v37::Result<void> validate_many(
    const v37::Scope& scope,
    const First& first,
    const Rest&... rest) {
    if (auto r = v37::validate(first, scope); !r.is_ok()) return r;
    return validate_many(scope, rest...);
}

template <typename Range, typename Fn>
inline kaiwu::base::Json json_array_of(const Range& items, Fn&& fn) {
    kaiwu::base::Json::Array arr;
    arr.reserve(items.size());
    for (const auto& item : items) arr.push_back(fn(item));
    return kaiwu::base::Json(std::move(arr));
}

template <typename Range>
inline kaiwu::base::Json v37_json_array(const Range& items) {
    return json_array_of(items, [](const auto& item) { return v37::to_json(item); });
}

template <typename Range>
inline kaiwu::base::Json proj_json_array(const Range& items) {
    return json_array_of(items, [](const auto& item) {
        using kaiwu::project::to_json;
        return to_json(item);
    });
}

template <typename Map, typename Fn>
inline kaiwu::base::Json json_object_of(const Map& m, Fn&& fn) {
    kaiwu::base::Json::Object obj;
    for (const auto& [k, v] : m) obj.emplace(k, fn(v));
    return kaiwu::base::Json(std::move(obj));
}

class ProjJsonReader {
public:
    static ProjJsonReader open(const kaiwu::base::Json& j, const char* err_code = "INVALID_WIRE") noexcept {
        if (!j.is_object()) return ProjJsonReader(nullptr, err_code, true);
        return ProjJsonReader(&j.as_object(), err_code, false);
    }

    static ProjJsonReader exact(
        const kaiwu::base::Json& j,
        size_t expected_size,
        const char* err_code = "INVALID_WIRE") noexcept {
        if (!j.is_object() || j.as_object().size() != expected_size) {
            return ProjJsonReader(nullptr, err_code, true);
        }
        return ProjJsonReader(&j.as_object(), err_code, false);
    }

    bool ok() const noexcept { return !failed_; }
    const char* error() const noexcept { return err_; }
    const kaiwu::base::Json::Object* raw() const noexcept { return obj_; }

    void fail() noexcept { failed_ = true; }

    void require(bool cond) noexcept {
        if (!cond) failed_ = true;
    }

    const kaiwu::base::Json* get(std::string_view key) const noexcept {
        return (!failed_ && obj_) ? obj_->get(key) : nullptr;
    }

    void str(std::string_view key, std::string& dst) {
        const auto* v = get(key);
        if (!v || !v->is_string()) { fail(); return; }
        dst = v->as_string();
    }

    void boolean(std::string_view key, bool& dst) {
        const auto* v = get(key);
        if (!v || !v->is_bool()) { fail(); return; }
        dst = v->as_bool();
    }

    void opt_boolean(std::string_view key, bool& dst) {
        if (failed_) return;
        const auto* v = obj_->get(key);
        if (!v || v->is_null()) return;
        if (!v->is_bool()) { fail(); return; }
        dst = v->as_bool();
    }

    void u64(std::string_view key, uint64_t& dst) {
        const auto* v = get(key);
        if (!v) { fail(); return; }
        auto n = v->try_uint64();
        if (!n.has_value()) { fail(); return; }
        dst = *n;
    }

    void size(std::string_view key, size_t& dst) {
        uint64_t n = 0;
        u64(key, n);
        if (!failed_) dst = static_cast<size_t>(n);
    }

    void u32(std::string_view key, uint32_t& dst) {
        uint64_t n = 0;
        u64(key, n);
        if (failed_) return;
        if (n > 0xFFFFFFFFULL) { fail(); return; }
        dst = static_cast<uint32_t>(n);
    }

    void f64(std::string_view key, double& dst) {
        const auto* v = get(key);
        if (!v) { fail(); return; }
        auto d = v->try_double();
        if (!d.has_value()) { fail(); return; }
        dst = *d;
    }

    void any(std::string_view key, kaiwu::base::Json& dst) {
        const auto* v = get(key);
        if (!v) { fail(); return; }
        dst = *v;
    }

    template <typename T>
    void wire(std::string_view key, T& dst) {
        const auto* v = get(key);
        if (!v) { fail(); return; }
        auto r = v37::from_wire_json<T>(*v);
        if (!r.is_ok()) { fail(); return; }
        dst = std::move(r.value());
    }

    template <typename T>
    void opt_wire_strict_key(std::string_view key, std::optional<T>& dst) {
        const auto* v = get(key);
        if (!v) { fail(); return; }
        if (v->is_null()) { dst.reset(); return; }
        auto r = v37::from_wire_json<T>(*v);
        if (!r.is_ok()) { fail(); return; }
        dst = std::move(r.value());
    }

    template <typename T>
    void opt_wire(std::string_view key, std::optional<T>& dst) {
        if (failed_) return;
        const auto* v = obj_->get(key);
        if (!v || v->is_null()) return;
        auto r = v37::from_wire_json<T>(*v);
        if (!r.is_ok()) { fail(); return; }
        dst = std::move(r.value());
    }

    template <typename T>
    void wire_vec(std::string_view key, std::vector<T>& dst) {
        const auto* v = get(key);
        if (!v || !v->is_array()) { fail(); return; }
        dst.clear();
        dst.reserve(v->size());
        for (const auto& item : v->as_array()) {
            auto r = v37::from_wire_json<T>(item);
            if (!r.is_ok()) { fail(); return; }
            dst.push_back(std::move(r.value()));
        }
    }

    void str_vec(std::string_view key, std::vector<std::string>& dst) {
        const auto* v = get(key);
        if (!v || !v->is_array()) { fail(); return; }
        dst.clear();
        dst.reserve(v->size());
        for (const auto& item : v->as_array()) {
            if (!item.is_string()) { fail(); return; }
            dst.push_back(item.as_string());
        }
    }

    void raw_id_vec(std::string_view key, std::vector<v37::Id>& dst) {
        const auto* v = get(key);
        if (!v || !v->is_array()) { fail(); return; }
        dst.clear();
        dst.reserve(v->size());
        for (const auto& item : v->as_array()) {
            if (!item.is_string()) { fail(); return; }
            dst.push_back(v37::Id{item.as_string()});
        }
    }

    void raw_nat_vec(std::string_view key, std::vector<v37::Nat>& dst) {
        const auto* v = get(key);
        if (!v || !v->is_array()) { fail(); return; }
        dst.clear();
        dst.reserve(v->size());
        for (const auto& item : v->as_array()) {
            auto n = item.try_uint64();
            if (!n.has_value()) { fail(); return; }
            dst.push_back(v37::Nat{*n});
        }
    }

    template <typename T, typename Fn>
    void custom(std::string_view key, T& dst, Fn&& fn) {
        const auto* v = get(key);
        if (!v) { fail(); return; }
        auto r = fn(*v);
        if (!r) { fail(); return; }
        dst = std::move(r.value());
    }

    template <typename T, typename Fn>
    void opt_custom(std::string_view key, std::optional<T>& dst, Fn&& fn) {
        if (failed_) return;
        const auto* v = obj_->get(key);
        if (!v || v->is_null()) return;
        auto r = fn(*v);
        if (!r) { fail(); return; }
        dst = std::move(r.value());
    }

    template <typename T, typename Fn>
    void opt_custom(std::string_view key, T& dst, Fn&& fn) {
        if (failed_) return;
        const auto* v = obj_->get(key);
        if (!v || v->is_null()) return;
        auto r = fn(*v);
        if (!r) { fail(); return; }
        dst = std::move(r.value());
    }

    template <typename T, typename Fn>
    void vec(std::string_view key, std::vector<T>& dst, Fn&& fn) {
        const auto* v = get(key);
        if (!v || !v->is_array()) { fail(); return; }
        dst.clear();
        dst.reserve(v->size());
        for (const auto& item : v->as_array()) {
            auto r = fn(item);
            if (!r) { fail(); return; }
            dst.push_back(std::move(r.value()));
        }
    }

    template <typename T, typename Fn>
    void opt_vec(std::string_view key, std::vector<T>& dst, Fn&& fn) {
        if (failed_) return;
        const auto* v = obj_->get(key);
        if (!v || v->is_null()) return;
        if (!v->is_array()) { fail(); return; }
        dst.clear();
        dst.reserve(v->size());
        for (const auto& item : v->as_array()) {
            auto r = fn(item);
            if (!r) { fail(); return; }
            dst.push_back(std::move(r.value()));
        }
    }

    template <typename T, typename Fn>
    void vec_if_arr(std::string_view key, std::vector<T>& dst, Fn&& fn) {
        if (failed_) return;
        const auto* v = obj_->get(key);
        if (!v || !v->is_array()) return;
        dst.clear();
        dst.reserve(v->size());
        for (const auto& item : v->as_array()) {
            auto r = fn(item);
            if (!r) { fail(); return; }
            dst.push_back(std::move(r.value()));
        }
    }

    template <typename T, typename Fn>
    void map(std::string_view key, std::map<std::string, T>& dst, Fn&& fn) {
        const auto* v = get(key);
        if (!v || !v->is_object()) { fail(); return; }
        dst.clear();
        for (const auto& [k, val] : v->as_object()) {
            auto r = fn(val);
            if (!r) { fail(); return; }
            dst.emplace(k, std::move(r.value()));
        }
    }

    template <typename T, typename Fn>
    void opt_map(std::string_view key, std::map<std::string, T>& dst, Fn&& fn) {
        if (failed_) return;
        const auto* v = obj_->get(key);
        if (!v || v->is_null()) return;
        if (!v->is_object()) { fail(); return; }
        dst.clear();
        for (const auto& [k, val] : v->as_object()) {
            auto r = fn(val);
            if (!r) { fail(); return; }
            dst.emplace(k, std::move(r.value()));
        }
    }

    template <typename T, typename Fn>
    void map_if_obj(std::string_view key, std::map<std::string, T>& dst, Fn&& fn) {
        if (failed_) return;
        const auto* v = obj_->get(key);
        if (!v || !v->is_object()) return;
        dst.clear();
        for (const auto& [k, val] : v->as_object()) {
            auto r = fn(val);
            if (!r) { fail(); return; }
            dst.emplace(k, std::move(r.value()));
        }
    }

    template <typename T>
    v37::Result<T> finish(T value) const {
        if (failed_) return v37::Result<T>::err(err_);
        return v37::Result<T>::ok(std::move(value));
    }

private:
    ProjJsonReader(const kaiwu::base::Json::Object* obj, const char* err, bool failed) noexcept
        : obj_(obj), err_(err), failed_(failed) {}

    const kaiwu::base::Json::Object* obj_ = nullptr;
    const char* err_ = "INVALID_WIRE";
    bool failed_ = false;
};

} // namespace kaiwu::project::detail
