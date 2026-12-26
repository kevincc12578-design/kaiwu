#pragma once

#include <functional>
#include <istream>
#include <optional>
#include <ostream>
#include <string>

#include "base/json.hpp"

namespace kaiwu::cli {

class McpBackend {
public:
    virtual ~McpBackend() = default;
    virtual bool is_legacy() const = 0;
    virtual base::Json list_tools() const = 0;
    // Throws EngineError on tool failure.
    virtual base::Json call_tool(const std::string& name, base::Json arguments) = 0;
};

// Runs the MCP JSON-RPC 2.0 loop over stdin/stdout (sets binary mode on Windows).
// Supports both newline-delimited JSON and Content-Length framed messages, batch arrays,
// and up to 32 concurrent in-flight requests.
void serve_mcp_stdio(McpBackend& backend);

// Stream-based entry point for deterministic in-process unit testing.
void serve_mcp_streams(McpBackend& backend, std::istream& input, std::ostream& output);

} // namespace kaiwu::cli
