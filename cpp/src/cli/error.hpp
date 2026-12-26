#pragma once

#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>

#include "base/json.hpp"

namespace kaiwu::cli {

struct EngineError : std::runtime_error {
    int status = 500;
    std::string code;
    std::string message;
    std::optional<base::Json> details;

    EngineError(int http_status, std::string err_code, std::string err_message,
                std::optional<base::Json> err_details = std::nullopt)
        : std::runtime_error(err_code + ": " + err_message),
          status(http_status),
          code(std::move(err_code)),
          message(std::move(err_message)),
          details(std::move(err_details)) {}

    static EngineError make(int http_status, std::string err_code, std::string err_message) {
        return EngineError(http_status, std::move(err_code), std::move(err_message));
    }

    static EngineError invalid(std::string err_message) {
        return EngineError(400, "INVALID_ARGUMENT", std::move(err_message));
    }

    static EngineError internal(std::string err_message) {
        return EngineError(500, "INTERNAL_ERROR", std::move(err_message));
    }

    static EngineError from_studio_code(std::string_view studio_code,
                                        std::string err_message = "Studio request refused.");

    EngineError& with_details(base::Json d) {
        details = std::move(d);
        return *this;
    }

    base::Json to_error_body_json() const;
    base::Json to_failure_json() const;
};

// Ensures arguments is a JSON object before caller deserializes it.
const base::Json& require_object_arg(const base::Json& value);

// Shared UTF-16 code unit length helper (mirrors JS/Rust encode_utf16().count()).
size_t utf16_code_unit_length(std::string_view utf8);

// Validates project IDs against ^[a-z0-9][a-z0-9_-]{1,63}$ without needing contracts header.
bool is_valid_project_id_local(std::string_view id);

} // namespace kaiwu::cli
