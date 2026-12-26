#pragma once

#include <cstddef>
#include <cstdint>
#include <filesystem>
#include <functional>
#include <map>
#include <memory>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "base/json.hpp"

namespace kaiwu::base {

using HttpHeaders = std::vector<std::pair<std::string, std::string>>;

std::optional<std::string> get_header(const HttpHeaders& headers, std::string_view name);
void set_header(HttpHeaders& headers, std::string name, std::string value);
void add_header(HttpHeaders& headers, std::string name, std::string value);
bool remove_header(HttpHeaders& headers, std::string_view name);

std::string http_status_reason(int status);
std::string mime_type_for_path(std::string_view path_or_ext);

struct HttpRequest {
    std::string method;
    std::string raw_target;
    std::string path;
    std::string query_string;
    std::map<std::string, std::string> query_params;
    std::map<std::string, std::string> path_params;
    HttpHeaders headers;
    std::string body;
    std::string remote_addr;

    std::optional<std::string> header(std::string_view name) const;
    std::optional<std::string> param(std::string_view name) const;
    std::optional<std::string> query(std::string_view name) const;
};

struct HttpResponse {
    int status = 200;
    std::string reason;
    HttpHeaders headers;
    std::string body;

    static HttpResponse text(
        int status,
        std::string body,
        std::string content_type = "text/plain; charset=utf-8");
    static HttpResponse json(int status, const Json& payload);
    static HttpResponse json_raw(int status, std::string json_str);
    static HttpResponse html(int status, std::string html_str);
    static HttpResponse bytes(int status, std::string data, std::string content_type);
    static HttpResponse empty(int status = 204);
    static HttpResponse file(
        const std::filesystem::path& file_path,
        std::string* error_out = nullptr);

    HttpResponse& with_header(std::string name, std::string value);
    HttpResponse& add_header_value(std::string name, std::string value);
};

using HttpHandler = std::function<HttpResponse(const HttpRequest&)>;
using HttpResponseFilter = std::function<void(const HttpRequest&, HttpResponse&)>;

struct HttpServerOptions {
    std::string bind_host = "127.0.0.1";
    uint16_t port = 0; // 0 binds an OS-assigned ephemeral port
    size_t max_body_bytes = 64 * 1024 * 1024;
    size_t max_header_bytes = 64 * 1024;
    int read_timeout_ms = 30000;
    int write_timeout_ms = 30000;
    bool add_default_security_headers = true;
};

// Multi-threaded Winsock2 HTTP/1.1 server supporting :0 ephemeral ports,
// parameterized routes (/api/items/:id, /assets/*rest), chunked & Content-Length bodies,
// static file serving, security headers, and graceful stop().
class HttpServer {
public:
    explicit HttpServer(HttpServerOptions options = {});
    ~HttpServer();

    HttpServer(const HttpServer&) = delete;
    HttpServer& operator=(const HttpServer&) = delete;
    HttpServer(HttpServer&&) noexcept;
    HttpServer& operator=(HttpServer&&) noexcept;

    // method: "GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD", or "*" for any.
    void route(std::string method, std::string pattern, HttpHandler handler);
    void get(std::string pattern, HttpHandler handler);
    void post(std::string pattern, HttpHandler handler);
    void put(std::string pattern, HttpHandler handler);
    void patch(std::string pattern, HttpHandler handler);
    void del(std::string pattern, HttpHandler handler);
    void options(std::string pattern, HttpHandler handler);

    void set_fallback(HttpHandler handler);
    void set_response_filter(HttpResponseFilter filter);

    bool start(std::string* error_out = nullptr);
    void stop();
    bool is_running() const noexcept;

    uint16_t port() const noexcept;
    std::string host() const;
    std::string base_url() const;

private:
    struct Impl;
    std::unique_ptr<Impl> impl_;
};

// --- Lightweight synchronous HTTP/1.1 client (for local CDP discovery / daemon IPC / tests) ---

struct HttpClientOptions {
    int connect_timeout_ms = 5000;
    int read_timeout_ms = 30000;
    int write_timeout_ms = 10000;
    size_t max_response_bytes = 64 * 1024 * 1024;
};

struct HttpClientResponse {
    int status = 0;
    std::string reason;
    HttpHeaders headers;
    std::string body;
    std::string error;

    bool ok() const noexcept { return error.empty() && status > 0; }
    std::optional<std::string> header(std::string_view name) const;
};

HttpClientResponse http_request(
    std::string_view method,
    std::string_view url,
    const HttpHeaders& headers = {},
    std::string_view body = {},
    HttpClientOptions opts = {});

HttpClientResponse http_get(
    std::string_view url,
    const HttpHeaders& headers = {},
    HttpClientOptions opts = {});

HttpClientResponse http_post_json(
    std::string_view url,
    const Json& payload,
    const HttpHeaders& headers = {},
    HttpClientOptions opts = {});

} // namespace kaiwu::base
