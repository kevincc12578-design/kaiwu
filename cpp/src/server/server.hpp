#pragma once

#include "contracts/protocol.hpp"
#include "fonts/fonts.hpp"
#include "server/backend.hpp"
#include "server/security.hpp"

#include <cstdint>
#include <filesystem>
#include <memory>
#include <optional>
#include <stdexcept>
#include <string>

namespace kaiwu::server {

struct WorkbenchServerConfig {
    uint16_t control_port = kaiwu::contracts::DEFAULT_CONTROL_PORT;
    uint16_t preview_port = kaiwu::contracts::DEFAULT_PREVIEW_PORT;
    std::filesystem::path dist_dir = std::filesystem::path("apps/workbench/dist");
    std::optional<std::string> session_token;
};

class ServerStartError : public std::runtime_error {
public:
    enum class Kind {
        Listener,
        SessionToken,
    };

    ServerStartError(std::string server_name, uint16_t bind_port, std::string os_detail)
        : std::runtime_error(
              "could not open the " + server_name + " listener on 127.0.0.1:" +
              std::to_string(bind_port) + ": " + os_detail),
          kind_(Kind::Listener),
          server_(std::move(server_name)),
          port_(bind_port),
          detail_(std::move(os_detail)) {}

    explicit ServerStartError(std::string token_detail)
        : std::runtime_error("could not generate the workbench session token: " + token_detail),
          kind_(Kind::SessionToken),
          detail_(std::move(token_detail)) {}

    Kind kind() const noexcept { return kind_; }
    const std::string& server() const noexcept { return server_; }
    uint16_t port() const noexcept { return port_; }
    const std::string& detail() const noexcept { return detail_; }

private:
    Kind kind_;
    std::string server_;
    uint16_t port_ = 0;
    std::string detail_;
};

class WorkbenchServerHandle {
public:
    uint16_t control_port = 0;
    uint16_t preview_port = 0;
    std::string control_origin;
    std::string preview_origin;
    std::string session_token;

    ~WorkbenchServerHandle();
    WorkbenchServerHandle(const WorkbenchServerHandle&) = delete;
    WorkbenchServerHandle& operator=(const WorkbenchServerHandle&) = delete;
    WorkbenchServerHandle(WorkbenchServerHandle&&) noexcept;
    WorkbenchServerHandle& operator=(WorkbenchServerHandle&&) noexcept;

    // Stops accepting connections on both ports and waits for in-flight requests to finish.
    void shutdown();

private:
    struct Impl;
    friend WorkbenchServerHandle start_workbench_servers(
        const WorkbenchServerConfig& config,
        std::shared_ptr<WorkbenchBackend> backend,
        std::shared_ptr<kaiwu::fonts::FontRegistry> fonts);
    explicit WorkbenchServerHandle(std::unique_ptr<Impl> impl);
    std::unique_ptr<Impl> impl_;
};

WorkbenchServerHandle start_workbench_servers(
    const WorkbenchServerConfig& config,
    std::shared_ptr<WorkbenchBackend> backend,
    std::shared_ptr<kaiwu::fonts::FontRegistry> fonts);

} // namespace kaiwu::server
