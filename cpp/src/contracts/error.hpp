#pragma once

#include "base/json.hpp"

#include <filesystem>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <utility>

namespace kaiwu::contracts {

using Extensions = kaiwu::base::JsonObject;

// Distinct three-state representation matching Rust's
// `#[serde(default, skip_serializing_if = "Option::is_none", deserialize_with = "present_nullable")] Option<Option<T>>`:
// - Absent: field omitted from JSON
// - Null: field present with explicit JSON null
// - Present(T): field present with non-null value
template <typename T>
class OptionalNullable {
public:
    enum class State : uint8_t {
        Absent = 0,
        Null,
        Present,
    };

    OptionalNullable() noexcept = default;

    static OptionalNullable absent() noexcept { return OptionalNullable(); }

    static OptionalNullable null_val() noexcept {
        OptionalNullable out;
        out.state_ = State::Null;
        return out;
    }

    static OptionalNullable present(T val) {
        OptionalNullable out;
        out.state_ = State::Present;
        out.value_.emplace(std::move(val));
        return out;
    }

    State state() const noexcept { return state_; }
    bool is_absent() const noexcept { return state_ == State::Absent; }
    bool is_null() const noexcept { return state_ == State::Null; }
    bool is_present() const noexcept { return state_ == State::Present; }
    bool has_value() const noexcept { return state_ == State::Present; }

    T& value() {
        if (state_ != State::Present || !value_.has_value()) {
            throw std::logic_error("OptionalNullable has no present value");
        }
        return *value_;
    }

    const T& value() const {
        if (state_ != State::Present || !value_.has_value()) {
            throw std::logic_error("OptionalNullable has no present value");
        }
        return *value_;
    }

    const T* ptr() const noexcept {
        return (state_ == State::Present && value_.has_value()) ? &(*value_) : nullptr;
    }

    T* ptr() noexcept {
        return (state_ == State::Present && value_.has_value()) ? &(*value_) : nullptr;
    }

    bool operator==(const OptionalNullable& other) const {
        if (state_ != other.state_) return false;
        if (state_ != State::Present) return true;
        return value_ == other.value_;
    }

    bool operator!=(const OptionalNullable& other) const { return !(*this == other); }

private:
    State state_ = State::Absent;
    std::optional<T> value_;
};

class ContractError : public std::runtime_error {
public:
    enum class Kind {
        Json,
        Io,
        TrustRoot,
        Random,
        Key,
        Signature,
        InvalidField,
        Proof,
    };

    Kind kind() const noexcept { return kind_; }
    const std::string& field() const noexcept { return field_; }
    const std::string& detail() const noexcept { return detail_; }
    const std::filesystem::path& path() const noexcept { return path_; }
    const std::string& part() const noexcept { return part_; }

    static ContractError json(std::string detail) {
        return ContractError(Kind::Json, "invalid JSON contract: " + detail, "", std::move(detail), {}, "");
    }

    static ContractError io(const std::filesystem::path& path, std::string detail) {
        std::string msg = path.u8string().empty() ? detail : (std::string(reinterpret_cast<const char*>(path.u8string().c_str())) + ": " + detail);
        return ContractError(Kind::Io, std::move(msg), "", std::move(detail), path, "");
    }

    static ContractError trust_root(const std::filesystem::path& path, std::string reason) {
        std::string msg = "trust root " + std::string(reinterpret_cast<const char*>(path.u8string().c_str())) + ": " + reason;
        return ContractError(Kind::TrustRoot, std::move(msg), "", std::move(reason), path, "");
    }

    static ContractError random(std::string detail) {
        return ContractError(Kind::Random, "could not generate trust-root randomness: " + detail, "", std::move(detail), {}, "");
    }

    static ContractError key(std::string detail) {
        return ContractError(Kind::Key, "invalid Ed25519 key material: " + detail, "", std::move(detail), {}, "");
    }

    static ContractError signature(std::string detail) {
        return ContractError(Kind::Signature, "invalid Ed25519 attestation: " + detail, "", std::move(detail), {}, "");
    }

    static ContractError invalid(std::string field, std::string detail) {
        std::string msg = field + ": " + detail;
        return ContractError(Kind::InvalidField, std::move(msg), std::move(field), std::move(detail), {}, "");
    }

    static ContractError proof(std::string part, const ContractError& source) {
        std::string msg = part + " proof: " + source.what();
        return ContractError(Kind::Proof, std::move(msg), source.field(), source.what(), source.path(), std::move(part));
    }

private:
    ContractError(
        Kind kind,
        std::string message,
        std::string field,
        std::string detail,
        std::filesystem::path path,
        std::string part)
        : std::runtime_error(std::move(message)),
          kind_(kind),
          field_(std::move(field)),
          detail_(std::move(detail)),
          path_(std::move(path)),
          part_(std::move(part)) {}

    Kind kind_;
    std::string field_;
    std::string detail_;
    std::filesystem::path path_;
    std::string part_;
};

// Primary serialization/deserialization customization point.
template <typename T>
T from_json(const kaiwu::base::Json& j);

} // namespace kaiwu::contracts
