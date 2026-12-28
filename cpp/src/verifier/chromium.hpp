#pragma once

#include "base/json.hpp"

#include <chrono>
#include <cstdint>
#include <filesystem>
#include <memory>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::verifier {

struct DevToolsEndpoint {
    std::string url;
    std::string host;
    uint16_t port = 0;
    std::string path;
};

// Discovers a local Chromium / Edge executable without modifying user browser settings.
// Search order: override_path -> PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ->
// PLAYWRIGHT_BROWSERS_PATH / %LOCALAPPDATA%/ms-playwright -> system Chrome / Edge / Chromium.
std::filesystem::path discover_chromium_executable(
    const std::optional<std::filesystem::path>& override_path = std::nullopt);

// Launches an isolated headless Chromium bound to the loopback artifact server proxy,
// owned by a Win32 Job Object (KILL_ON_JOB_CLOSE) with an ephemeral profile directory.
class BrowserProcess {
public:
    static BrowserProcess launch(
        const std::filesystem::path& executable,
        std::string_view artifact_origin,
        std::string_view artifact_host,
        uint64_t deadline_ms = 8000);

    ~BrowserProcess();
    BrowserProcess(const BrowserProcess&) = delete;
    BrowserProcess& operator=(const BrowserProcess&) = delete;
    BrowserProcess(BrowserProcess&&) noexcept;
    BrowserProcess& operator=(BrowserProcess&&) noexcept;

    const DevToolsEndpoint& endpoint() const noexcept;
    const std::filesystem::path& profile_dir() const noexcept;
    bool is_running() const;

    // Terminates the entire Chromium process tree and removes the temporary profile directory.
    // The supplied time point is the caller's existing absolute deadline.
    void shutdown(std::optional<std::chrono::steady_clock::time_point> deadline = std::nullopt);

private:
    struct Impl;
    explicit BrowserProcess(std::unique_ptr<Impl> impl);
    std::unique_ptr<Impl> impl_;
};

// Decode an inert image (PNG/JPEG/SVG) in a fresh isolated headless browser without exposing
// the export directory, a project session, or any signing material to the document.
kaiwu::base::Json decode_graphic(
    const std::vector<uint8_t>& bytes,
    std::string_view mime,
    uint32_t width,
    uint32_t height);

} // namespace kaiwu::verifier
