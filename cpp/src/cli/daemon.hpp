#pragma once

#include <atomic>
#include <chrono>
#include <cstdint>
#include <filesystem>
#include <functional>
#include <optional>
#include <string>

#include "base/json.hpp"
#include "cli/config.hpp"

namespace kaiwu::cli {

struct DaemonIdentity {
    uint32_t pid = 0;
    std::string version;
    std::filesystem::path repo_root;
    std::filesystem::path templates_root;
    std::filesystem::path store_dir;
    std::filesystem::path trust_root_dir;

    static DaemonIdentity make(const EngineConfig& config, uint32_t process_id);
    bool operator==(const DaemonIdentity& other) const;
    base::Json to_json() const;
    static std::optional<DaemonIdentity> from_json(const base::Json& obj);
};

struct DaemonDescriptor {
    DaemonIdentity identity;
    uint16_t port = 0;
    std::string token;

    base::Json to_json() const;
    static std::optional<DaemonDescriptor> from_json(const base::Json& obj);
};

using DaemonToolDispatcher = std::function<base::Json(const std::string& name, base::Json arguments)>;

// Runs the shared loopback MCP daemon on 127.0.0.1:<port> (0 = ephemeral).
// Acquires <store_dir>/.daemon.lock exclusively and publishes <store_dir>/daemon.json atomically.
// Stops on Ctrl+C / shutdown flag or after idle_timeout without authenticated activity.
void serve_daemon(
    const EngineConfig& config,
    uint16_t port,
    std::optional<std::chrono::seconds> idle_timeout,
    DaemonToolDispatcher dispatcher,
    std::atomic<bool>* external_stop = nullptr);

// Installs Windows Ctrl+C / console close handler and returns the global shutdown flag.
std::atomic<bool>& install_shutdown_handler();

class DaemonClient {
public:
    explicit DaemonClient(DaemonDescriptor descriptor) : descriptor_(std::move(descriptor)) {}

    // Connects to an existing matching daemon, or spawns `kaiwu daemon` and waits up to 12s.
    static DaemonClient connect(const EngineConfig& config);

    // Forwards an MCP tool call over HTTP to the shared daemon (300s timeout).
    // Resolves caller-relative tool path arguments before forwarding.
    // Throws EngineError on daemon or tool error.
    base::Json call(const std::string& name, base::Json arguments) const;

    const DaemonDescriptor& descriptor() const noexcept { return descriptor_; }

private:
    static std::optional<DaemonClient> probe(
        const std::filesystem::path& descriptor_path,
        const EngineConfig& config,
        std::string* error_out);

    DaemonDescriptor descriptor_;
};

} // namespace kaiwu::cli
