#pragma once

#include <filesystem>
#include <optional>
#include <string_view>
#include <vector>

#include "cli/config.hpp"

#include "base/json.hpp"

namespace kaiwu::contracts { struct EUContractGraph; }

namespace kaiwu::cli {

// The explicit data root is a hard isolation boundary. In the default
// workbench only, MCP registrations supplement the existing project store.
std::vector<std::filesystem::path> eu_assembly_roots(const EngineConfig& config);
bool is_eu_assembly_snapshot(const contracts::EUContractGraph& contract);
std::optional<std::filesystem::path> find_eu_assembly(
    const EngineConfig& config, std::string_view project_id);
bool is_eu_project_call(const EngineConfig& config, std::string_view name, const base::Json& args);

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
