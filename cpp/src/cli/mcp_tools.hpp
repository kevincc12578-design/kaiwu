#pragma once

#include <filesystem>
#include <memory>
#include <string>
#include <vector>

#include "base/json.hpp"
#include "cli/daemon.hpp"
#include "cli/engine.hpp"
#include "cli/mcp_protocol.hpp"
#include "cli/mcp_schema.hpp"

namespace kaiwu::cli {

// Returns the singleton list of 22 MCP tool definitions (cached after first build).
const std::vector<ToolDefinition>& mcp_tool_definitions();

// Returns {"tools": [...]} with 10 tools in legacy mode or 22 tools in full mode.
base::Json mcp_tool_discovery(bool legacy);

// Validates and runs scene_motion (shared by CLI, Local MCP, and Daemon-proxied MCP).
base::Json run_scene_motion_tool(const std::filesystem::path& repo_root, const base::Json& input);

// Validates and runs decompose_live2d (shared by CLI, Local MCP, and Daemon-proxied MCP).
base::Json run_decompose_live2d_tool(const std::filesystem::path& repo_root, const base::Json& input);

// MCP backend running in-process against a local KaiwuEngine.
class LocalMcpBackend : public McpBackend {
public:
    explicit LocalMcpBackend(std::shared_ptr<KaiwuEngine> engine, bool legacy = false)
        : engine_(std::move(engine)), legacy_(legacy) {}

    bool is_legacy() const override;
    base::Json list_tools() const override;
    base::Json call_tool(const std::string& name, base::Json arguments) override;

private:
    std::shared_ptr<KaiwuEngine> engine_;
    bool legacy_;
};

// MCP backend forwarding most calls to a shared loopback daemon while keeping
// long local jobs (kaiwu_live2d_decompose, kaiwu_scene_motion_render) in-process.
class DaemonMcpBackend : public McpBackend {
public:
    DaemonMcpBackend(DaemonClient client, std::filesystem::path repo_root, bool legacy = false)
        : client_(std::move(client)), repo_root_(std::move(repo_root)), legacy_(legacy) {}

    bool is_legacy() const override { return legacy_; }
    base::Json list_tools() const override;
    base::Json call_tool(const std::string& name, base::Json arguments) override;

private:
    DaemonClient client_;
    std::filesystem::path repo_root_;
    bool legacy_;
};

} // namespace kaiwu::cli
