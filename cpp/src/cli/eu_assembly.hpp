#pragma once

#include <filesystem>
#include <string_view>

#include "base/json.hpp"

namespace kaiwu::cli {

// Thin bridge to the single-source TypeScript EU 3.0 assembly kernel and compiler
// (packages/mcp-server/src/eu-assembly-tools.ts).
// Throws EngineError on failure with exact status/code/details mapping.
base::Json call_eu_tool(
    const std::filesystem::path& repo_root,
    const std::filesystem::path& store_dir,
    const std::filesystem::path& trust_root_dir,
    std::string_view tool_name,
    base::Json input);

} // namespace kaiwu::cli
