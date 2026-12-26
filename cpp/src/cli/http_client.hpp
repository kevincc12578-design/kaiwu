#pragma once

#include <cstdint>
#include <optional>
#include <string>
#include <string_view>

namespace kaiwu::cli {

struct LoopbackHttpResult {
    int status = 0;
    std::string body;
    std::string error;

    bool ok() const noexcept { return error.empty() && status > 0; }
    bool is_success() const noexcept { return ok() && status >= 200 && status < 300; }
};

// Sends an HTTP/1.1 request to 127.0.0.1:<port> with exact loopback Host header,
// optional Bearer token, JSON Content-Type, and strict 64 MiB response cap.
LoopbackHttpResult loopback_http_request(
    uint16_t port,
    std::string_view method,
    std::string_view path,
    std::optional<std::string_view> bearer_token,
    std::string_view body,
    int timeout_ms = 30000);

} // namespace kaiwu::cli
