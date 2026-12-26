#pragma once

#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <unordered_set>
#include <utility>
#include <vector>

#include "base/json.hpp"

namespace kaiwu::kernel {

inline constexpr std::string_view REVISION_CONFLICT = "REVISION_CONFLICT";
inline constexpr std::string_view WRITE_LOCK_TIMEOUT = "WRITE_LOCK_TIMEOUT";
inline constexpr std::string_view LOCKED_NODE_VIOLATION = "LOCKED_NODE_VIOLATION";
inline constexpr std::string_view OPAQUE_REGION_VIOLATION = "OPAQUE_REGION_VIOLATION";
inline constexpr std::string_view WRITE_SET_OUT_OF_BOUNDS = "WRITE_SET_OUT_OF_BOUNDS";
inline constexpr std::string_view ASSERTION_TAMPER_FORBIDDEN = "ASSERTION_TAMPER_FORBIDDEN";
inline constexpr std::string_view STYLE_PATCH_FORBIDDEN = "STYLE_PATCH_FORBIDDEN";
inline constexpr std::string_view CIRCUIT_BREAKER_REPEATED_SIGNATURE =
    "CIRCUIT_BREAKER_REPEATED_SIGNATURE";
inline constexpr std::string_view CIRCUIT_BREAKER_MAX_ROUNDS = "CIRCUIT_BREAKER_MAX_ROUNDS";
inline constexpr std::string_view ASSUMPTION_REQUIRED = "ASSUMPTION_REQUIRED";
inline constexpr std::string_view ASSUMPTION_NOT_FOUND = "ASSUMPTION_NOT_FOUND";
inline constexpr std::string_view VISUAL_REVIEW_REQUIRES_WITNESS = "VISUAL_REVIEW_REQUIRES_WITNESS";
inline constexpr std::string_view VISUAL_REVIEW_SCOPE_MISMATCH = "VISUAL_REVIEW_SCOPE_MISMATCH";
inline constexpr std::string_view WITNESS_VERIFICATION_FAILED = "WITNESS_VERIFICATION_FAILED";
inline constexpr std::string_view SCOPED_CSS_DIGEST_MISMATCH = "SCOPED_CSS_DIGEST_MISMATCH";
inline constexpr std::string_view LOCKED_GEOMETRY_UNVERIFIED = "LOCKED_GEOMETRY_UNVERIFIED";
inline constexpr std::string_view LOCKED_GEOMETRY_DRIFT = "LOCKED_GEOMETRY_DRIFT";

struct KernelError : std::runtime_error {
    std::string code;
    std::string message;
    std::optional<kaiwu::base::Json> details;

    KernelError(std::string_view code_in, std::string message_in,
                std::optional<kaiwu::base::Json> details_in = std::nullopt)
        : std::runtime_error(std::string(code_in) + ": " + message_in),
          code(code_in),
          message(std::move(message_in)),
          details(std::move(details_in)) {}

    KernelError with_details(kaiwu::base::Json d) && {
        details = std::move(d);
        return std::move(*this);
    }

    KernelError with_ids(const std::vector<std::string>& ids) && {
        kaiwu::base::Json::Array arr;
        std::unordered_set<std::string> seen;
        for (const auto& id : ids) {
            if (seen.insert(id).second) {
                arr.emplace_back(id);
            }
        }
        details = kaiwu::base::Json::object({{"violatedIds", kaiwu::base::Json(std::move(arr))}});
        return std::move(*this);
    }

    kaiwu::base::Json to_json() const {
        kaiwu::base::Json obj = kaiwu::base::Json::object({
            {"code", code},
            {"message", message},
        });
        if (details.has_value()) {
            obj["details"] = *details;
        }
        return obj;
    }

    bool operator==(const KernelError& other) const {
        return code == other.code && message == other.message && details == other.details;
    }
};

} // namespace kaiwu::kernel
