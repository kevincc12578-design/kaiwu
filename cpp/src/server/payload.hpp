#pragma once

#include "base/json.hpp"

#include <string_view>

namespace kaiwu::server::payload {

// Parses and strictly validates HTTP JSON request payloads for control-origin endpoints.
// Throws ServerApiError (400 INVALID_JSON / 400 INVALID_*_BODY) on failure.
kaiwu::base::Json parse_verify_body(std::string_view raw_body);
kaiwu::base::Json parse_visual_review_body(std::string_view raw_body);
kaiwu::base::Json parse_assumptions_body(std::string_view raw_body);
kaiwu::base::Json parse_export_body(std::string_view raw_body);
kaiwu::base::Json parse_patch_body(std::string_view raw_body);

} // namespace kaiwu::server::payload
