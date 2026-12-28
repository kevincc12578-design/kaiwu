#pragma once

#include "base/json.hpp"
#include "contracts/epistemic.hpp"
#include "contracts/error.hpp"

#include <cstdint>
#include <map>
#include <optional>
#include <string>
#include <string_view>
#include <variant>

namespace kaiwu::contracts {

inline constexpr std::string_view KAIWU_VERSION = "3.6.0";
inline constexpr std::string_view KAIWU_PROTOCOL_VERSION = "kaiwu-3.6";
inline constexpr uint16_t DEFAULT_CONTROL_PORT = 4360;
inline constexpr uint16_t DEFAULT_PREVIEW_PORT = 4361;
inline constexpr std::string_view SESSION_HEADER_NAME = "x-kaiwu-session";
inline constexpr std::string_view PROJECT_ID_REGEX = "^[a-z0-9][a-z0-9_-]{1,63}$";

bool is_valid_project_id(std::string_view id);

template <typename T>
struct ApiSuccess {
    bool ok = true;
    T data{};

    bool operator==(const ApiSuccess& other) const = default;
};

struct ApiErrorBody {
    std::string code;
    std::string message;
    std::optional<kaiwu::base::Json> details;

    bool operator==(const ApiErrorBody& other) const = default;
};

struct ApiFailure {
    bool ok = false;
    ApiErrorBody error;

    bool operator==(const ApiFailure& other) const = default;
};

template <typename T>
struct ApiResponse {
    bool ok = false;
    std::optional<ApiSuccess<T>> success;
    std::optional<ApiFailure> failure;

    static ApiResponse make_success(T data) {
        ApiResponse r;
        r.ok = true;
        r.success = ApiSuccess<T>{true, std::move(data)};
        return r;
    }

    static ApiResponse make_failure(ApiErrorBody err) {
        ApiResponse r;
        r.ok = false;
        r.failure = ApiFailure{false, std::move(err)};
        return r;
    }

    bool operator==(const ApiResponse& other) const = default;
};

kaiwu::base::Json to_json(const ApiErrorBody& v);
kaiwu::base::Json to_json(const ApiFailure& v);
template <> ApiErrorBody from_json<ApiErrorBody>(const kaiwu::base::Json& j);
template <> ApiFailure from_json<ApiFailure>(const kaiwu::base::Json& j);

inline kaiwu::base::Json make_api_success_json(kaiwu::base::Json data) {
    return kaiwu::base::Json::object({
        {"ok", kaiwu::base::Json(true)},
        {"data", std::move(data)},
    });
}

inline kaiwu::base::Json make_api_failure_json(
    std::string code,
    std::string message,
    std::optional<kaiwu::base::Json> details = std::nullopt) {
    ApiFailure f;
    f.ok = false;
    f.error.code = std::move(code);
    f.error.message = std::move(message);
    f.error.details = std::move(details);
    return to_json(f);
}

enum class ProtocolVersion {
    V36,
};

enum class PreviewTheme {
    Light,
    Dark,
};

std::string_view to_string(ProtocolVersion v);
std::string_view to_string(PreviewTheme v);
kaiwu::base::Json to_json(ProtocolVersion v);
kaiwu::base::Json to_json(PreviewTheme v);
template <> ProtocolVersion from_json<ProtocolVersion>(const kaiwu::base::Json& j);
template <> PreviewTheme from_json<PreviewTheme>(const kaiwu::base::Json& j);

struct ParentToPreviewMessage {
    enum class Type {
        HandshakeInit,
        HighlightEu,
        SetParams,
        SetSimulation,
    };

    Type type = Type::HandshakeInit;
    ProtocolVersion proto = ProtocolVersion::V36;
    std::string rev;
    std::optional<std::string> eu_id;
    std::map<std::string, ParamValue> params;
    PreviewTheme theme = PreviewTheme::Light;
    bool reduced_motion = false;
    bool low_gpu = false;

    bool operator==(const ParentToPreviewMessage& other) const = default;
};

struct PreviewToParentMessage {
    enum class Type {
        HandshakeAck,
        SelectEu,
        RuntimeTelemetry,
    };

    Type type = Type::HandshakeAck;
    ProtocolVersion proto = ProtocolVersion::V36;
    std::string rev;
    std::string eu_id;
    uint64_t active_webgl_contexts = 0;
    double scroll_progress = 0.0;
    std::optional<std::string> skin;
    std::optional<PreviewTheme> theme;

    bool operator==(const PreviewToParentMessage& other) const = default;
};

kaiwu::base::Json to_json(const ParentToPreviewMessage& v);
kaiwu::base::Json to_json(const PreviewToParentMessage& v);
template <> ParentToPreviewMessage from_json<ParentToPreviewMessage>(const kaiwu::base::Json& j);
template <> PreviewToParentMessage from_json<PreviewToParentMessage>(const kaiwu::base::Json& j);

} // namespace kaiwu::contracts
