#pragma once

#include <cstdint>
#include <filesystem>
#include <memory>
#include <string>

namespace kaiwu::verifier {

// Isolated loopback-only HTTP/1.1 static artifact server that also acts as a
// blackhole proxy for Chromium: rejects foreign hosts, CONNECT, Upgrade,
// absolute URIs, symlink/reparse escapes, and counts blocked requests.
class LoopbackArtifactServer {
public:
    static LoopbackArtifactServer start(const std::filesystem::path& artifact_dir);

    ~LoopbackArtifactServer();
    LoopbackArtifactServer(const LoopbackArtifactServer&) = delete;
    LoopbackArtifactServer& operator=(const LoopbackArtifactServer&) = delete;
    LoopbackArtifactServer(LoopbackArtifactServer&&) noexcept;
    LoopbackArtifactServer& operator=(LoopbackArtifactServer&&) noexcept;

    const std::string& origin() const noexcept;
    const std::string& host() const noexcept;
    uint16_t port() const noexcept;
    uint64_t blocked_requests() const noexcept;

    void stop();

private:
    struct Impl;
    explicit LoopbackArtifactServer(std::unique_ptr<Impl> impl);
    std::unique_ptr<Impl> impl_;
};

} // namespace kaiwu::verifier
