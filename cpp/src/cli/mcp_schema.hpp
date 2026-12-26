#pragma once

#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "base/json.hpp"

namespace kaiwu::cli {

struct ToolDefinition {
    std::string name;
    std::string description;
    base::Json input_schema;
    std::optional<base::Json> annotations;

    base::Json to_json() const;
};

// Builds the 22 full MCP tool definitions (matching Rust mcp_tools::definitions()).
// editorial_template_ids: JSON schema for templateId field in kaiwu_editorial_list.
// editorial_render_props: JSON object of properties for kaiwu_editorial_render.
std::vector<ToolDefinition> build_tool_definitions(
    const base::Json& editorial_template_ids,
    const base::Json& editorial_render_props);

// Returns {"tools": [...]} with exact 10 tools in legacy mode (and command stripped)
// or all 22 tools in full mode.
base::Json build_tool_discovery(
    bool legacy,
    const std::vector<ToolDefinition>& all_tools);

// Recursive JSON Schema validator matching Rust mcp_tools::validate().
// Throws EngineError(400, "INVALID_ARGUMENT", ...) on validation failure.
void validate_tool_schema(
    const base::Json& value,
    const base::Json& schema,
    std::string_view path = "arguments");

// Checks whether a tool name is blocked when running in Legacy (10-tool) mode.
bool is_legacy_blocked_tool(std::string_view name);

} // namespace kaiwu::cli
