#include "cli/http_client.hpp"

#include "base/http_server.hpp"

namespace kaiwu::cli {

LoopbackHttpResult loopback_http_request(
    uint16_t port,
    std::string_view method,
    std::string_view path,
    std::optional<std::string_view> bearer_token,
    std::string_view body,
    int timeout_ms) {
    std::string url = "http://127.0.0.1:" + std::to_string(port);
    if (path.empty() || path[0] != '/') {
        url.push_back('/');
    }
    url.append(path);

    base::HttpHeaders headers;
    headers.emplace_back("Content-Type", "application/json");
    if (bearer_token.has_value()) {
        headers.emplace_back("Authorization", "Bearer " + std::string(*bearer_token));
    }

    base::HttpClientOptions opts;
    opts.connect_timeout_ms = timeout_ms > 0 ? (timeout_ms < 5000 ? timeout_ms : 5000) : 5000;
    opts.read_timeout_ms = timeout_ms > 0 ? timeout_ms : 30000;
    opts.write_timeout_ms = timeout_ms > 0 ? (timeout_ms < 10000 ? timeout_ms : 10000) : 10000;
    opts.max_response_bytes = 64 * 1024 * 1024;

    auto resp = base::http_request(method, url, headers, body, opts);
    LoopbackHttpResult out;
    out.status = resp.status;
    out.body = std::move(resp.body);
    out.error = std::move(resp.error);
    return out;
}

} // namespace kaiwu::cli
