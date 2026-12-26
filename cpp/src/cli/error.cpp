#include "cli/error.hpp"

namespace kaiwu::cli {

EngineError EngineError::from_studio_code(std::string_view studio_code, std::string err_message) {
    int http_status = 400;
    if (studio_code == "DENIED") {
        http_status = 403;
    } else if (studio_code == "ID_REUSE" || studio_code == "STALE_BASE") {
        http_status = 409;
    } else if (studio_code == "STORE_IO" || studio_code == "CORRUPT_INDEX" ||
               studio_code == "LEDGER_UNAVAILABLE") {
        http_status = 503;
    }
    return EngineError(http_status, std::string(studio_code), std::move(err_message));
}

base::Json EngineError::to_error_body_json() const {
    base::Json obj = base::Json::object({
        {"code", code},
        {"message", message},
    });
    if (details.has_value() && !details->is_null()) {
        obj["details"] = *details;
    }
    return obj;
}

base::Json EngineError::to_failure_json() const {
    return base::Json::object({
        {"ok", false},
        {"error", to_error_body_json()},
    });
}

const base::Json& require_object_arg(const base::Json& value) {
    if (!value.is_object()) {
        throw EngineError::invalid("Tool arguments must be an object.");
    }
    return value;
}

size_t utf16_code_unit_length(std::string_view utf8) {
    size_t units = 0;
    size_t i = 0;
    while (i < utf8.size()) {
        unsigned char c = static_cast<unsigned char>(utf8[i]);
        if (c < 0x80) {
            units += 1;
            i += 1;
        } else if ((c & 0xE0) == 0xC0 && i + 1 < utf8.size()) {
            units += 1;
            i += 2;
        } else if ((c & 0xF0) == 0xE0 && i + 2 < utf8.size()) {
            units += 1;
            i += 3;
        } else if ((c & 0xF8) == 0xF0 && i + 3 < utf8.size()) {
            units += 2; // surrogate pair
            i += 4;
        } else {
            units += 1;
            i += 1;
        }
    }
    return units;
}

bool is_valid_project_id_local(std::string_view id) {
    if (id.size() < 2 || id.size() > 64) {
        return false;
    }
    auto is_alnum_lower = [](char c) {
        return (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9');
    };
    if (!is_alnum_lower(id[0])) {
        return false;
    }
    for (size_t i = 1; i < id.size(); ++i) {
        char c = id[i];
        if (!is_alnum_lower(c) && c != '_' && c != '-') {
            return false;
        }
    }
    return true;
}

} // namespace kaiwu::cli
