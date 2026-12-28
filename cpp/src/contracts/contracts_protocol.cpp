#include "contracts/protocol.hpp"
#include "contracts/json_helpers.hpp"

#include <algorithm>

namespace kaiwu::contracts {

using namespace detail;

namespace {

constexpr EnumPair<ProtocolVersion> kProtocolVersionTable[] = {
    {ProtocolVersion::V36, "kaiwu-3.6"},
};
constexpr EnumPair<PreviewTheme> kPreviewThemeTable[] = {
    {PreviewTheme::Light, "light"},
    {PreviewTheme::Dark, "dark"},
};

constexpr auto kApiErrorBodySchema = [](auto& io, auto& v) {
    io.req("code", v.code).req("message", v.message).opt("details", v.details);
};
constexpr auto kApiFailureSchema = [](auto& io, auto& v) {
    io.req("ok", v.ok).req("error", v.error);
};

} // namespace

bool is_valid_project_id(std::string_view id) {
    if (id.size() < 2 || id.size() > 64) return false;
    auto is_alnum_lower = [](unsigned char c) {
        return (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9');
    };
    return is_alnum_lower(static_cast<unsigned char>(id[0]))
        && std::all_of(id.begin() + 1, id.end(), [&](unsigned char c) {
            return is_alnum_lower(c) || c == '_' || c == '-';
        });
}

Json to_json(const ApiErrorBody& v) { return encode_plain(v, kApiErrorBodySchema); }
template <> ApiErrorBody from_json<ApiErrorBody>(const Json& j) { return decode_plain<ApiErrorBody>(j, "ApiErrorBody", kApiErrorBodySchema); }

Json to_json(const ApiFailure& v) { return encode_plain(v, kApiFailureSchema); }
template <> ApiFailure from_json<ApiFailure>(const Json& j) { return decode_plain<ApiFailure>(j, "ApiFailure", kApiFailureSchema); }

std::string_view to_string(ProtocolVersion v) { return enum_to_string(v, kProtocolVersionTable, "proto", "ProtocolVersion"); }
std::string_view to_string(PreviewTheme v) { return enum_to_string(v, kPreviewThemeTable, "theme", "PreviewTheme"); }

Json to_json(ProtocolVersion v) { return Json(to_string(v)); }
Json to_json(PreviewTheme v) { return Json(to_string(v)); }

template <> ProtocolVersion from_json<ProtocolVersion>(const Json& j) { return enum_from_json(j, kProtocolVersionTable, "ProtocolVersion"); }
template <> PreviewTheme from_json<PreviewTheme>(const Json& j) { return enum_from_json(j, kPreviewThemeTable, "PreviewTheme"); }

Json to_json(const ParentToPreviewMessage& v) {
    JsonObject obj;
    auto set_header = [&](std::string_view type_name) {
        obj.insert_or_assign("type", Json(type_name));
        obj.insert_or_assign("proto", to_json(v.proto));
        obj.insert_or_assign("rev", Json(v.rev));
    };
    switch (v.type) {
        case ParentToPreviewMessage::Type::HandshakeInit:
            set_header("HANDSHAKE_INIT");
            break;
        case ParentToPreviewMessage::Type::HighlightEu:
            set_header("HIGHLIGHT_EU");
            obj.insert_or_assign("euId", to_json_nullable_string(v.eu_id));
            break;
        case ParentToPreviewMessage::Type::SetParams:
            set_header("SET_PARAMS");
            obj.insert_or_assign("euId", Json(v.eu_id.value_or("")));
            obj.insert_or_assign("params", to_json_string_map(v.params));
            break;
        case ParentToPreviewMessage::Type::SetSimulation:
            set_header("SET_SIMULATION");
            obj.insert_or_assign("theme", to_json(v.theme));
            obj.insert_or_assign("reducedMotion", Json(v.reduced_motion));
            obj.insert_or_assign("lowGpu", Json(v.low_gpu));
            break;
    }
    return Json(std::move(obj));
}

template <>
ParentToPreviewMessage from_json<ParentToPreviewMessage>(const Json& j) {
    const auto& obj = require_object(j, "ParentToPreviewMessage");
    auto type = require_string(require_field(obj, "type"), "type");
    ParentToPreviewMessage out;
    out.proto = from_json<ProtocolVersion>(require_field(obj, "proto"));
    out.rev = require_string(require_field(obj, "rev"), "rev");
    if (type == "HANDSHAKE_INIT") {
        out.type = ParentToPreviewMessage::Type::HandshakeInit;
    } else if (type == "HIGHLIGHT_EU") {
        out.type = ParentToPreviewMessage::Type::HighlightEu;
        out.eu_id = require_nullable_string(obj, "euId");
    } else if (type == "SET_PARAMS") {
        out.type = ParentToPreviewMessage::Type::SetParams;
        out.eu_id = require_string(require_field(obj, "euId"), "euId");
        out.params = require_string_map<ParamValue>(require_field(obj, "params"), "params");
    } else if (type == "SET_SIMULATION") {
        out.type = ParentToPreviewMessage::Type::SetSimulation;
        out.theme = from_json<PreviewTheme>(require_field(obj, "theme"));
        out.reduced_motion = require_bool(require_field(obj, "reducedMotion"), "reducedMotion");
        out.low_gpu = require_bool(require_field(obj, "lowGpu"), "lowGpu");
    } else {
        throw ContractError::json("invalid ParentToPreviewMessage type: " + type);
    }
    return out;
}

Json to_json(const PreviewToParentMessage& v) {
    JsonObject obj;
    auto set_header = [&](std::string_view type_name) {
        obj.insert_or_assign("type", Json(type_name));
        obj.insert_or_assign("proto", to_json(v.proto));
        obj.insert_or_assign("rev", Json(v.rev));
    };
    switch (v.type) {
        case PreviewToParentMessage::Type::HandshakeAck:
            set_header("HANDSHAKE_ACK");
            break;
        case PreviewToParentMessage::Type::SelectEu:
            set_header("SELECT_EU");
            obj.insert_or_assign("euId", Json(v.eu_id));
            break;
        case PreviewToParentMessage::Type::RuntimeTelemetry:
            set_header("RUNTIME_TELEMETRY");
            obj.insert_or_assign("activeWebGLContexts", Json(v.active_webgl_contexts));
            obj.insert_or_assign("scrollProgress", Json(v.scroll_progress));
            if (v.skin) obj.insert_or_assign("skin", Json(*v.skin));
            if (v.theme) obj.insert_or_assign("theme", to_json(*v.theme));
            break;
    }
    return Json(std::move(obj));
}

template <>
PreviewToParentMessage from_json<PreviewToParentMessage>(const Json& j) {
    const auto& obj = require_object(j, "PreviewToParentMessage");
    auto type = require_string(require_field(obj, "type"), "type");
    PreviewToParentMessage out;
    out.proto = from_json<ProtocolVersion>(require_field(obj, "proto"));
    out.rev = require_string(require_field(obj, "rev"), "rev");
    if (type == "HANDSHAKE_ACK") {
        out.type = PreviewToParentMessage::Type::HandshakeAck;
    } else if (type == "SELECT_EU") {
        out.type = PreviewToParentMessage::Type::SelectEu;
        out.eu_id = require_string(require_field(obj, "euId"), "euId");
    } else if (type == "RUNTIME_TELEMETRY") {
        out.type = PreviewToParentMessage::Type::RuntimeTelemetry;
        out.active_webgl_contexts = require_u64(require_field(obj, "activeWebGLContexts"), "activeWebGLContexts");
        out.scroll_progress = require_f64(require_field(obj, "scrollProgress"), "scrollProgress");
        if (const auto* skin = obj.get("skin")) {
            auto id = require_string(*skin, "skin");
            if (id != "kaiwu-paper" && id != "linear-obsidian" && id != "daylight-ink")
                throw ContractError::json("unknown skin");
            out.skin = id;
        }
        if (const auto* theme = obj.get("theme")) out.theme = from_json<PreviewTheme>(*theme);
    } else {
        throw ContractError::json("invalid PreviewToParentMessage type: " + type);
    }
    return out;
}

} // namespace kaiwu::contracts
