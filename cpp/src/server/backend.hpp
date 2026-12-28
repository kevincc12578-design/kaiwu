#pragma once

#include "base/json.hpp"

#include <cstdint>
#include <optional>
#include <stdexcept>
#include <string>
#include <utility>

namespace kaiwu::server {

class ServerApiError : public std::runtime_error {
public:
    int status = 500;
    std::string code;
    std::string message;
    std::optional<kaiwu::base::Json> details;

    ServerApiError(
        int status_code,
        std::string err_code,
        std::string err_message,
        std::optional<kaiwu::base::Json> err_details = std::nullopt)
        : std::runtime_error(err_code + ": " + err_message),
          status(status_code),
          code(std::move(err_code)),
          message(std::move(err_message)),
          details(std::move(err_details)) {}

    kaiwu::base::Json to_wire_json() const {
        kaiwu::base::Json err = kaiwu::base::Json::object({
            {"code", code},
            {"message", message},
        });
        if (details.has_value()) {
            err["details"] = *details;
        }
        return kaiwu::base::Json::object({
            {"ok", false},
            {"error", std::move(err)},
        });
    }
};

struct RenderedPreview {
    std::string html;
    std::string artifact_hash;
    std::string revision;

    bool operator==(const RenderedPreview& other) const = default;
};

// The engine behind the dual-origin workbench HTTP routes.
// Each JSON success value contains the data consumed by the workbench client;
// the server wraps it as {"ok": true, "data": ...}.
// list_projects() may return a JSON array directly, which the server wraps under data.projects.
// Methods signal API errors by throwing ServerApiError.
class WorkbenchBackend {
public:
    virtual ~WorkbenchBackend() = default;

    // command == nullopt reads the current snapshot; command != nullopt submits a strict studio command.
    virtual kaiwu::base::Json studio(
        const std::string& /*id*/,
        const std::optional<kaiwu::base::Json>& /*command*/) {
        throw ServerApiError(501, "CAPABILITY_GAP", "Studio is unavailable.");
    }

    virtual kaiwu::base::Json health(
        uint16_t control_port,
        const std::string& preview_origin) = 0;

    virtual kaiwu::base::Json list_projects() = 0;

    virtual kaiwu::base::Json get_project(
        const std::string& project_id,
        const std::string& preview_origin) = 0;

    virtual kaiwu::base::Json patch_project(
        const std::string& project_id,
        const kaiwu::base::Json& body,
        const std::string& preview_origin) = 0;

    virtual kaiwu::base::Json verify_project(
        const std::string& project_id,
        const kaiwu::base::Json& body) = 0;

    virtual kaiwu::base::Json manage_assumptions(
        const std::string& project_id,
        const kaiwu::base::Json& body) = 0;

    virtual kaiwu::base::Json signoff_visual_review(
        const std::string& project_id,
        const kaiwu::base::Json& body) = 0;

    virtual kaiwu::base::Json search_registry(
        const std::optional<std::string>& category,
        const std::optional<std::string>& tier,
        const std::optional<std::string>& q) = 0;

    virtual kaiwu::base::Json eu3_baseline() {
        throw ServerApiError(501, "CAPABILITY_GAP", "EU baseline catalog is unavailable.");
    }
    virtual kaiwu::base::Json export_registry(const kaiwu::base::Json& body) = 0;

    virtual RenderedPreview render_preview(
        const std::string& id,
        const std::optional<std::string>& mode,
        const std::optional<std::string>& rev,
        const std::string& control_origin,
        const std::optional<std::string>& skin = std::nullopt) = 0;
};

} // namespace kaiwu::server
