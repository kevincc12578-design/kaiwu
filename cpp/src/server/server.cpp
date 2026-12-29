#include "server/server.hpp"
#include "server/backend.hpp"
#include "server/payload.hpp"
#include "server/security.hpp"

#include "base/fs_util.hpp"
#include "base/http_server.hpp"
#include "base/json.hpp"
#include "contracts/hash.hpp"
#include "contracts/protocol.hpp"

#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>

#include <algorithm>
#include <atomic>
#include <charconv>
#include <chrono>
#include <condition_variable>
#include <cstdint>
#include <filesystem>
#include <iostream>
#include <memory>
#include <mutex>
#include <optional>
#include <string>
#include <string_view>
#include <thread>
#include <utility>
#include <vector>

namespace kaiwu::server {
namespace {

using kaiwu::base::Json;

constexpr std::string_view kHealthPath = "/api/v1/health";
constexpr std::string_view kFallbackShellHtml = R"(<!doctype html>
<html lang="zh-CN" data-theme="light">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>开物 v3.7 · 平面与空间设计工程工作台</title>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>)";

struct WsaGuard {
    WsaGuard() {
        WSADATA wsa{};
        WSAStartup(MAKEWORD(2, 2), &wsa);
    }
    ~WsaGuard() { WSACleanup(); }
};

void ensure_wsa() {
    static WsaGuard guard;
}

std::string wsa_err_string(int code) {
    return "WSA error " + std::to_string(code);
}

struct ParsedRequest {
    std::string method;
    std::string raw_target;
    std::string path;
    std::string query;
    // Lowercased header names, preserving duplicates!
    std::vector<std::pair<std::string, std::string>> headers;
    std::string body;
    bool body_too_large = false;
    bool bad_body = false;
};

struct RawResponse {
    int status = 200;
    std::vector<std::pair<std::string, std::string>> headers;
    std::string body;

    void set_header(std::string_view name, std::string value) {
        std::string low = kaiwu::base::to_lower_ascii(name);
        for (auto& [k, v] : headers) {
            if (kaiwu::base::to_lower_ascii(k) == low) {
                v = std::move(value);
                return;
            }
        }
        headers.emplace_back(std::string(name), std::move(value));
    }

    bool has_header(std::string_view name) const {
        std::string low = kaiwu::base::to_lower_ascii(name);
        for (const auto& [k, _] : headers) {
            if (kaiwu::base::to_lower_ascii(k) == low) return true;
        }
        return false;
    }

    void remove_header(std::string_view name) {
        std::string low = kaiwu::base::to_lower_ascii(name);
        headers.erase(
            std::remove_if(headers.begin(), headers.end(), [&](const auto& kv) {
                return kaiwu::base::to_lower_ascii(kv.first) == low;
            }),
            headers.end());
    }
};

void apply_security_headers(RawResponse& resp) {
    resp.set_header("X-Content-Type-Options", "nosniff");
    resp.set_header("Referrer-Policy", "no-referrer");
    if (!resp.has_header("Cache-Control")) {
        resp.set_header("Cache-Control", "no-store");
    }
    resp.remove_header("Access-Control-Allow-Credentials");
}

RawResponse typed_response(int status, std::string_view content_type, std::string body) {
    RawResponse r;
    r.status = status;
    r.set_header("Content-Type", std::string(content_type));
    r.body = std::move(body);
    return r;
}

RawResponse json_response(int status, const Json& payload) {
    return typed_response(status, JSON_CONTENT_TYPE, kaiwu::base::dump_json(payload));
}

RawResponse json_success(const Json& data) {
    return json_response(200, Json::object({{"ok", true}, {"data", data}}));
}

RawResponse error_response(const ServerApiError& err) {
    RawResponse r = json_response(err.status, err.to_wire_json());
    apply_security_headers(r);
    return r;
}

std::optional<std::string_view> single_header(
    const std::vector<std::pair<std::string, std::string>>& headers,
    std::string_view lower_name) {
    std::optional<std::string_view> found;
    for (const auto& [k, v] : headers) {
        if (k == lower_name) {
            if (found.has_value()) return std::nullopt;
            found = v;
        }
    }
    return found;
}

bool has_any_header(
    const std::vector<std::pair<std::string, std::string>>& headers,
    std::string_view lower_name) {
    for (const auto& [k, _] : headers) {
        if (k == lower_name) return true;
    }
    return false;
}

bool is_read_method(std::string_view method) {
    return method == "GET" || method == "HEAD";
}

bool is_write_method(std::string_view method) {
    return method == "POST" || method == "PUT" || method == "PATCH" || method == "DELETE";
}

bool is_api_path(std::string_view path) {
    return kaiwu::base::starts_with(path, "/api/v1/");
}

bool is_valid_header_value(std::string_view v) {
    for (unsigned char c : v) {
        if (c == '\r' || c == '\n' || c == '\0') return false;
    }
    return true;
}

int hex_digit(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

std::string decode_query_part(std::string_view part) {
    std::string out;
    out.reserve(part.size());
    for (size_t i = 0; i < part.size(); ++i) {
        if (part[i] == '+') {
            out.push_back(' ');
        } else if (part[i] == '%' && i + 2 < part.size()) {
            int hi = hex_digit(part[i + 1]);
            int lo = hex_digit(part[i + 2]);
            if (hi >= 0 && lo >= 0) {
                out.push_back(static_cast<char>((hi << 4) | lo));
                i += 2;
            } else {
                out.push_back(part[i]);
            }
        } else {
            out.push_back(part[i]);
        }
    }
    return out;
}

std::optional<std::string> query_value(std::string_view query, std::string_view key) {
    if (query.empty()) return std::nullopt;
    size_t pos = 0;
    while (pos <= query.size()) {
        size_t amp = query.find('&', pos);
        std::string_view pair = (amp == std::string_view::npos)
            ? query.substr(pos)
            : query.substr(pos, amp - pos);
        size_t eq = pair.find('=');
        std::string_view raw_name = (eq == std::string_view::npos) ? pair : pair.substr(0, eq);
        std::string_view raw_val = (eq == std::string_view::npos) ? std::string_view{} : pair.substr(eq + 1);
        if (decode_query_part(raw_name) == key) {
            return decode_query_part(raw_val);
        }
        if (amp == std::string_view::npos) break;
        pos = amp + 1;
    }
    return std::nullopt;
}

// Decodes a single percent-encoded path segment strictly as UTF-8 (matching Axum Path<String>).
std::optional<std::string> decode_path_segment(std::string_view seg) {
    std::string out;
    out.reserve(seg.size());
    for (size_t i = 0; i < seg.size(); ++i) {
        if (seg[i] == '%') {
            if (i + 2 >= seg.size()) return std::nullopt;
            int hi = hex_digit(seg[i + 1]);
            int lo = hex_digit(seg[i + 2]);
            if (hi < 0 || lo < 0) return std::nullopt;
            out.push_back(static_cast<char>((hi << 4) | lo));
            i += 2;
        } else {
            out.push_back(seg[i]);
        }
    }
    // Validate UTF-8.
    size_t i = 0;
    const size_t n = out.size();
    while (i < n) {
        unsigned char c = static_cast<unsigned char>(out[i]);
        if (c < 0x80) { ++i; }
        else if ((c & 0xE0) == 0xC0) {
            if (i + 1 >= n || (static_cast<unsigned char>(out[i + 1]) & 0xC0) != 0x80) return std::nullopt;
            uint32_t cp = ((c & 0x1Fu) << 6) | (static_cast<unsigned char>(out[i + 1]) & 0x3Fu);
            if (cp < 0x80) return std::nullopt;
            i += 2;
        } else if ((c & 0xF0) == 0xE0) {
            if (i + 2 >= n ||
                (static_cast<unsigned char>(out[i + 1]) & 0xC0) != 0x80 ||
                (static_cast<unsigned char>(out[i + 2]) & 0xC0) != 0x80) return std::nullopt;
            uint32_t cp = ((c & 0x0Fu) << 12) |
                ((static_cast<unsigned char>(out[i + 1]) & 0x3Fu) << 6) |
                (static_cast<unsigned char>(out[i + 2]) & 0x3Fu);
            if (cp < 0x800 || (cp >= 0xD800 && cp <= 0xDFFF)) return std::nullopt;
            i += 3;
        } else if ((c & 0xF8) == 0xF0) {
            if (i + 3 >= n ||
                (static_cast<unsigned char>(out[i + 1]) & 0xC0) != 0x80 ||
                (static_cast<unsigned char>(out[i + 2]) & 0xC0) != 0x80 ||
                (static_cast<unsigned char>(out[i + 3]) & 0xC0) != 0x80) return std::nullopt;
            uint32_t cp = ((c & 0x07u) << 18) |
                ((static_cast<unsigned char>(out[i + 1]) & 0x3Fu) << 12) |
                ((static_cast<unsigned char>(out[i + 2]) & 0x3Fu) << 6) |
                (static_cast<unsigned char>(out[i + 3]) & 0x3Fu);
            if (cp < 0x10000 || cp > 0x10FFFF) return std::nullopt;
            i += 4;
        } else {
            return std::nullopt;
        }
    }
    return out;
}

std::string_view static_content_type(const std::filesystem::path& path) {
    std::string ext = kaiwu::base::to_lower_ascii(kaiwu::base::wide_to_utf8(path.extension().wstring()));
    if (!ext.empty() && ext[0] == '.') ext.erase(ext.begin());
    if (ext == "html") return "text/html; charset=utf-8";
    if (ext == "js" || ext == "mjs") return "application/javascript; charset=utf-8";
    if (ext == "css") return "text/css; charset=utf-8";
    if (ext == "json") return "application/json; charset=utf-8";
    if (ext == "svg") return "image/svg+xml";
    if (ext == "png") return "image/png";
    if (ext == "jpg" || ext == "jpeg") return "image/jpeg";
    if (ext == "ico") return "image/x-icon";
    if (ext == "woff2") return "font/woff2";
    return "application/octet-stream";
}

struct ServerState {
    uint16_t control_port = 0;
    std::string control_origin;
    std::string preview_origin;
    std::filesystem::path dist_dir;
    std::string session_token;
    std::shared_ptr<WorkbenchBackend> backend;
    std::shared_ptr<kaiwu::fonts::FontRegistry> fonts;
};

RawResponse serve_font(const ServerState& state, std::string_view path) {
    if (state.fonts && decode_safe_url_path(path).has_value()) {
        if (auto asset = state.fonts->resolve_font_asset(path)) {
            std::string body(
                reinterpret_cast<const char*>(asset->content.data()),
                asset->content.size());
            RawResponse r = typed_response(200, asset->content_type, std::move(body));
            r.set_header("Cache-Control", std::string(asset->cache_control));
            r.set_header("Access-Control-Allow-Origin", "*");
            r.set_header("Cross-Origin-Resource-Policy", "cross-origin");
            return r;
        }
    }
    return typed_response(404, TEXT_CONTENT_TYPE, "Font asset not found");
}

std::optional<std::pair<std::string, std::string_view>> read_static(
    const ServerState& state,
    std::string_view request_path) {
    auto resolved = resolve_safe_static_path(state.dist_dir, request_path);
    if (!resolved.has_value()) return std::nullopt;
    std::error_code ec;
    if (!std::filesystem::is_regular_file(*resolved, ec) || ec) return std::nullopt;
    auto bytes = kaiwu::base::read_file_bytes(*resolved);
    if (!bytes.has_value()) return std::nullopt;
    std::string body(reinterpret_cast<const char*>(bytes->data()), bytes->size());
    return std::make_pair(std::move(body), static_content_type(*resolved));
}

// --- Control Origin ---

void authorize_control(const ServerState& state, const ParsedRequest& req) {
    auto host = single_header(req.headers, "host");
    if (!host.has_value() || !is_allowed_control_host(*host, state.control_port)) {
        throw ServerApiError(403, "FORBIDDEN_HOST", "Host header is not permitted by Control Server.");
    }
    if (!is_api_path(req.path)) {
        if (!is_read_method(req.method)) {
            throw ServerApiError(405, "METHOD_NOT_ALLOWED", "Only GET is allowed for static UI routes.");
        }
        return;
    }
    if (req.path == kHealthPath) {
        return;
    }

    auto session = single_header(req.headers, kaiwu::contracts::SESSION_HEADER_NAME);
    bool valid_session = session.has_value() && !session->empty() &&
        constant_time_eq(*session, state.session_token);
    if (!valid_session) {
        throw ServerApiError(401, "UNAUTHORIZED_SESSION", "Missing or invalid X-Kaiwu-Session header.");
    }

    if (has_any_header(req.headers, "origin") || is_write_method(req.method)) {
        auto origin = single_header(req.headers, "origin");
        if (!origin.has_value() || !is_allowed_origin(*origin, state.control_origin)) {
            throw ServerApiError(403, "FORBIDDEN_ORIGIN", "Origin header does not match Control Server origin.");
        }
    }
}

void require_api_method(std::string_view actual, std::string_view expected) {
    if (actual != expected) {
        throw ServerApiError(404, "API_NOT_FOUND", "Requested API endpoint does not exist.");
    }
}

void check_body_status(const ParsedRequest& req) {
    if (req.body_too_large) {
        throw ServerApiError(
            413,
            "PAYLOAD_TOO_LARGE",
            "Request payload exceeds the " + std::to_string(MAX_BODY_BYTES) + " byte limit.");
    }
    if (req.bad_body) {
        throw ServerApiError(400, "BAD_REQUEST", "Failed to read request body.");
    }
}

std::string require_project_id(std::string_view raw_segment) {
    auto decoded = decode_path_segment(raw_segment);
    if (!decoded.has_value() || !kaiwu::contracts::is_valid_project_id(*decoded)) {
        throw ServerApiError(400, "INVALID_PROJECT_ID", "Project identifier violates naming rules.");
    }
    return *decoded;
}

RawResponse handle_control(const ServerState& state, const ParsedRequest& req) {
    RawResponse resp;
    try {
        authorize_control(state, req);

        std::string_view p = req.path;
        if (p == kHealthPath) {
            if (req.method != "GET") {
                throw ServerApiError(405, "METHOD_NOT_ALLOWED", "Only GET is allowed for health check.");
            }
            resp = json_success(state.backend->health(state.control_port, state.preview_origin));
        } else if (p == "/api/v1/projects") {
            require_api_method(req.method, "GET");
            Json data = state.backend->list_projects();
            if (data.is_array()) {
                data = Json::object({{"projects", std::move(data)}});
            }
            resp = json_success(data);
        } else if (p == "/api/v1/eu3-baseline") {
            require_api_method(req.method, "GET");
            resp = json_success(state.backend->eu3_baseline());
        } else if (p == "/api/v1/registry") {
            require_api_method(req.method, "GET");
            auto non_empty_q = [&](std::string_view k) -> std::optional<std::string> {
                auto v = query_value(req.query, k);
                if (v.has_value() && v->empty()) return std::nullopt;
                return v;
            };
            resp = json_success(state.backend->search_registry(
                non_empty_q("category"), non_empty_q("tier"), non_empty_q("q")));
        } else if (p == "/api/v1/registry/export") {
            require_api_method(req.method, "POST");
            check_body_status(req);
            Json body = payload::parse_export_body(req.body);
            resp = json_success(state.backend->export_registry(body));
        } else if (kaiwu::base::starts_with(p, "/api/v1/studio/projects/")) {
            std::string_view rest = p.substr(std::string_view("/api/v1/studio/projects/").size());
            size_t slash = rest.find('/');
            if (slash == std::string_view::npos) {
                throw ServerApiError(404, "API_NOT_FOUND", "Requested API endpoint does not exist.");
            }
            std::string_view id_seg = rest.substr(0, slash);
            std::string_view action = rest.substr(slash + 1);
            if (action == "snapshot") {
                std::string id = require_project_id(id_seg);
                require_api_method(req.method, "GET");
                resp = json_success(state.backend->studio(id, std::nullopt));
            } else if (action == "commands") {
                std::string id = require_project_id(id_seg);
                require_api_method(req.method, "POST");
                if (req.body_too_large) {
                    throw ServerApiError(413, "BAD_REQUEST", "Cannot read studio command.");
                }
                if (req.bad_body) {
                    throw ServerApiError(400, "BAD_REQUEST", "Cannot read studio command.");
                }
                Json body;
                try {
                    body = kaiwu::contracts::parse_canonical_json(req.body);
                } catch (...) {
                    throw ServerApiError(400, "INVALID_WIRE", "Expected a studio command.");
                }
                resp = json_success(state.backend->studio(id, body));
            } else {
                throw ServerApiError(404, "API_NOT_FOUND", "Requested API endpoint does not exist.");
            }
        } else if (kaiwu::base::starts_with(p, "/api/v1/projects/")) {
            std::string_view rest = p.substr(std::string_view("/api/v1/projects/").size());
            size_t slash = rest.find('/');
            if (slash == std::string_view::npos) {
                if (rest.empty()) {
                    throw ServerApiError(404, "API_NOT_FOUND", "Requested API endpoint does not exist.");
                }
                std::string id = require_project_id(rest);
                require_api_method(req.method, "GET");
                resp = json_success(state.backend->get_project(id, state.preview_origin));
            } else {
                std::string_view id_seg = rest.substr(0, slash);
                std::string_view sub = rest.substr(slash + 1);
                if (sub == "patch") {
                    std::string id = require_project_id(id_seg);
                    require_api_method(req.method, "POST");
                    check_body_status(req);
                    Json body = payload::parse_patch_body(req.body);
                    body["actorRole"] = "patch_agent";
                    resp = json_success(state.backend->patch_project(id, body, state.preview_origin));
                } else if (sub == "verify") {
                    std::string id = require_project_id(id_seg);
                    require_api_method(req.method, "POST");
                    check_body_status(req);
                    Json body = payload::parse_verify_body(req.body);
                    resp = json_success(state.backend->verify_project(id, body));
                } else if (sub == "assumptions") {
                    std::string id = require_project_id(id_seg);
                    require_api_method(req.method, "POST");
                    check_body_status(req);
                    Json body = payload::parse_assumptions_body(req.body);
                    resp = json_success(state.backend->manage_assumptions(id, body));
                } else if (sub == "visual-review") {
                    std::string id = require_project_id(id_seg);
                    require_api_method(req.method, "POST");
                    check_body_status(req);
                    Json body = payload::parse_visual_review_body(req.body);
                    resp = json_success(state.backend->signoff_visual_review(id, body));
                } else {
                    throw ServerApiError(404, "API_NOT_FOUND", "Requested API endpoint does not exist.");
                }
            }
        } else if (is_api_path(p)) {
            throw ServerApiError(404, "API_NOT_FOUND", "Requested API endpoint does not exist.");
        } else if (p == "/" || p == "/index.html") {
            auto idx = read_static(state, "index.html");
            std::string_view html_src = idx.has_value() ? std::string_view(idx->first) : kFallbackShellHtml;
            std::string injected = inject_index_meta(html_src, state.session_token, state.preview_origin);
            resp = typed_response(200, HTML_CONTENT_TYPE, std::move(injected));
        } else if (p == "/favicon.ico") {
            resp.status = 204;
        } else if (p == "/fonts/" || kaiwu::base::starts_with(p, "/fonts/")) {
            resp = serve_font(state, p);
        } else {
            auto asset = read_static(state, p);
            if (!asset.has_value()) {
                throw ServerApiError(404, "NOT_FOUND", "Requested resource was not found.");
            }
            resp = typed_response(200, asset->second, std::move(asset->first));
        }
    } catch (const ServerApiError& err) {
        resp = error_response(err);
    } catch (const std::exception&) {
        resp = error_response(ServerApiError(500, "INTERNAL_ERROR", "Internal workbench server error."));
    }
    apply_security_headers(resp);
    return resp;
}

// --- Preview Origin ---

RawResponse handle_preview(const ServerState& state, const ParsedRequest& req) {
    const std::string csp =
        "default-src 'self' 'unsafe-inline' blob: data:; connect-src 'none'; frame-ancestors " +
        state.control_origin + ";";

    RawResponse resp;
    std::string_view p = req.path;
    bool is_preview_api = (p == "/api" || kaiwu::base::starts_with(p, "/api/"));

    if (is_preview_api) {
        resp = error_response(ServerApiError(
            404, "PREVIEW_API_FORBIDDEN", "Preview origin does not serve API routes."));
    } else if (!is_read_method(req.method)) {
        resp = typed_response(405, TEXT_CONTENT_TYPE, "Method Not Allowed");
    } else if (p == "/fonts/" || kaiwu::base::starts_with(p, "/fonts/")) {
        resp = serve_font(state, p);
    } else if (kaiwu::base::starts_with(p, "/preview/")) {
        std::string_view id = p.substr(std::string_view("/preview/").size());
        bool valid_id = id.find('/') == std::string_view::npos &&
            (kaiwu::base::starts_with(id, "comp-") ||
             kaiwu::base::starts_with(id, "component-") ||
             kaiwu::contracts::is_valid_project_id(id));
        if (!valid_id) {
            resp = typed_response(404, TEXT_CONTENT_TYPE, "Preview artifact not found");
        } else {
            auto mode = query_value(req.query, "mode");
            if (mode.has_value() && *mode != "light" && *mode != "dark") {
                mode = std::nullopt;
            }
            auto rev = query_value(req.query, "rev");
            try {
                RenderedPreview rendered =
                    state.backend->render_preview(std::string(id), mode, rev, state.control_origin, query_value(req.query, "skin"));
                if (!is_valid_header_value(rendered.artifact_hash) ||
                    !is_valid_header_value(rendered.revision)) {
                    resp = typed_response(500, TEXT_CONTENT_TYPE, "Preview render error");
                } else {
                    resp = typed_response(200, HTML_CONTENT_TYPE, std::move(rendered.html));
                    resp.set_header("x-kaiwu-artifact-hash", std::move(rendered.artifact_hash));
                    resp.set_header("x-kaiwu-revision", std::move(rendered.revision));
                }
            } catch (const ServerApiError& err) {
                if (err.status == 404) {
                    resp = typed_response(404, TEXT_CONTENT_TYPE, "Preview artifact not found");
                } else {
                    resp = typed_response(500, TEXT_CONTENT_TYPE, "Preview render error");
                }
            } catch (const std::exception&) {
                resp = typed_response(500, TEXT_CONTENT_TYPE, "Preview render error");
            }
        }
    } else {
        resp = typed_response(404, TEXT_CONTENT_TYPE, "Preview artifact not found");
    }

    apply_security_headers(resp);
    resp.set_header("Content-Security-Policy", csp);
    return resp;
}

// --- Winsock2 HTTP/1.1 connection parser & responder ---

bool send_all(SOCKET sock, const char* data, size_t len) {
    size_t sent = 0;
    while (sent < len) {
        int n = ::send(sock, data + sent, static_cast<int>((std::min<size_t>)(len - sent, 65536)), 0);
        if (n <= 0) return false;
        sent += static_cast<size_t>(n);
    }
    return true;
}

bool read_http_request(SOCKET client, ParsedRequest& req) {
    std::string raw;
    raw.reserve(4096);
    char buf[8192];
    size_t header_end = std::string::npos;
    while (raw.size() < 65536) {
        int n = ::recv(client, buf, sizeof(buf), 0);
        if (n <= 0) break;
        raw.append(buf, static_cast<size_t>(n));
        header_end = raw.find("\r\n\r\n");
        if (header_end != std::string::npos) break;
    }
    if (header_end == std::string::npos) return false;

    std::string_view head(raw.data(), header_end);
    size_t first_eol = head.find("\r\n");
    std::string_view req_line = (first_eol == std::string_view::npos) ? head : head.substr(0, first_eol);
    size_t sp1 = req_line.find(' ');
    size_t sp2 = (sp1 == std::string_view::npos) ? std::string_view::npos : req_line.find(' ', sp1 + 1);
    if (sp1 == std::string_view::npos || sp2 == std::string_view::npos) return false;

    req.method = std::string(req_line.substr(0, sp1));
    req.raw_target = std::string(req_line.substr(sp1 + 1, sp2 - sp1 - 1));
    size_t qpos = req.raw_target.find('?');
    if (qpos == std::string::npos) {
        req.path = req.raw_target;
    } else {
        req.path = req.raw_target.substr(0, qpos);
        req.query = req.raw_target.substr(qpos + 1);
    }

    bool chunked = false;
    std::optional<size_t> content_length;

    if (first_eol != std::string_view::npos) {
        size_t pos = first_eol + 2;
        while (pos < head.size()) {
            size_t eol = head.find("\r\n", pos);
            std::string_view line = (eol == std::string_view::npos) ? head.substr(pos) : head.substr(pos, eol - pos);
            size_t colon = line.find(':');
            if (colon != std::string_view::npos) {
                std::string k = kaiwu::base::to_lower_ascii(kaiwu::base::trim_ascii(line.substr(0, colon)));
                std::string v = kaiwu::base::trim_ascii(line.substr(colon + 1));
                if (k == "transfer-encoding") {
                    if (kaiwu::base::to_lower_ascii(v).find("chunked") != std::string::npos) {
                        chunked = true;
                    }
                } else if (k == "content-length") {
                    size_t cl = 0;
                    auto [ptr, ec] = std::from_chars(v.data(), v.data() + v.size(), cl);
                    if (ec == std::errc{} && ptr == v.data() + v.size()) {
                        content_length = cl;
                    } else {
                        req.bad_body = true;
                    }
                }
                req.headers.emplace_back(std::move(k), std::move(v));
            }
            if (eol == std::string_view::npos) break;
            pos = eol + 2;
        }
    }

    std::string leftover = raw.substr(header_end + 4);
    if (chunked) {
        std::string wire = std::move(leftover);
        size_t cursor = 0;
        auto fill = [&](size_t need) -> bool {
            while (wire.size() - cursor < need) {
                int n = ::recv(client, buf, sizeof(buf), 0);
                if (n <= 0) return false;
                wire.append(buf, static_cast<size_t>(n));
            }
            return true;
        };
        for (;;) {
            size_t crlf = wire.find("\r\n", cursor);
            while (crlf == std::string::npos) {
                int n = ::recv(client, buf, sizeof(buf), 0);
                if (n <= 0) {
                    req.bad_body = true;
                    return true;
                }
                wire.append(buf, static_cast<size_t>(n));
                crlf = wire.find("\r\n", cursor);
            }
            std::string_view size_line(wire.data() + cursor, crlf - cursor);
            size_t semi = size_line.find(';');
            if (semi != std::string_view::npos) size_line = size_line.substr(0, semi);
            std::string trimmed = kaiwu::base::trim_ascii(size_line);
            size_t chunk_len = 0;
            auto [ptr, ec] = std::from_chars(trimmed.data(), trimmed.data() + trimmed.size(), chunk_len, 16);
            if (ec != std::errc{} || ptr != trimmed.data() + trimmed.size()) {
                req.bad_body = true;
                return true;
            }
            cursor = crlf + 2;
            if (chunk_len == 0) {
                // Consume trailing CRLF if present.
                break;
            }
            if (chunk_len > MAX_BODY_BYTES || req.body.size() + chunk_len > MAX_BODY_BYTES) {
                req.body_too_large = true;
                return true;
            }
            if (!fill(chunk_len + 2)) {
                req.bad_body = true;
                return true;
            }
            req.body.append(wire.data() + cursor, chunk_len);
            cursor += chunk_len + 2;
            if (cursor > 65536) {
                wire.erase(0, cursor);
                cursor = 0;
            }
        }
    } else if (content_length.has_value()) {
        size_t need = *content_length;
        if (need > MAX_BODY_BYTES) {
            req.body_too_large = true;
            return true;
        }
        req.body = std::move(leftover);
        if (req.body.size() > need) {
            req.body.resize(need);
        }
        req.body.reserve(need);
        while (req.body.size() < need) {
            size_t rem = need - req.body.size();
            int n = ::recv(client, buf, static_cast<int>((std::min)(rem, sizeof(buf))), 0);
            if (n <= 0) {
                req.bad_body = true;
                return true;
            }
            req.body.append(buf, static_cast<size_t>(n));
        }
    }
    return true;
}

void write_http_response(SOCKET client, std::string_view method, const RawResponse& resp) {
    bool suppress_body = (method == "HEAD" || resp.status == 204 || resp.status == 304);
    std::string head = "HTTP/1.1 " + std::to_string(resp.status) + " " +
        kaiwu::base::http_status_reason(resp.status) + "\r\n";
    bool has_cl = false;
    bool has_conn = false;
    for (const auto& [k, v] : resp.headers) {
        std::string low = kaiwu::base::to_lower_ascii(k);
        if (low == "content-length") has_cl = true;
        if (low == "connection") has_conn = true;
        head += k + ": " + v + "\r\n";
    }
    if (!has_cl && resp.status != 204 && resp.status != 304) {
        head += "Content-Length: " + std::to_string(resp.body.size()) + "\r\n";
    }
    if (!has_conn) {
        head += "Connection: close\r\n";
    }
    head += "\r\n";
    if (suppress_body || resp.body.empty()) {
        send_all(client, head.data(), head.size());
    } else if (resp.body.size() <= 256 * 1024) {
        head.append(resp.body);
        send_all(client, head.data(), head.size());
    } else {
        send_all(client, head.data(), head.size());
        send_all(client, resp.body.data(), resp.body.size());
    }
}

void graceful_close_socket(SOCKET client, bool early_reject) {
    // RFC 7230 §6.6 lingering close: send FIN first, then briefly drain unread
    // client bytes so Windows TCP does not emit RST while the peer is still
    // reading an early response (e.g., 413 PAYLOAD_TOO_LARGE).
    ::shutdown(client, SD_SEND);
    DWORD drain_timeout_ms = 100;
    setsockopt(client, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&drain_timeout_ms), sizeof(drain_timeout_ms));
    const auto deadline = std::chrono::steady_clock::now() +
        std::chrono::milliseconds(early_reject ? 500 : 250);
    char discard[16384];
    while (std::chrono::steady_clock::now() < deadline) {
        int n = ::recv(client, discard, sizeof(discard), 0);
        if (n <= 0) {
            break;
        }
    }
    closesocket(client);
}

struct ListenerLoop {
    SOCKET sock = INVALID_SOCKET;
    std::atomic<bool> stopping{false};
    std::thread accept_thread;
    std::mutex workers_mu;
    std::condition_variable workers_cv;
    size_t in_flight = 0;

    void start(
        SOCKET bound_sock,
        std::shared_ptr<ServerState> state,
        bool is_preview) {
        sock = bound_sock;
        accept_thread = std::thread([this, state = std::move(state), is_preview]() {
            while (!stopping.load(std::memory_order_acquire)) {
                sockaddr_in addr{};
                int addrlen = sizeof(addr);
                SOCKET client = ::accept(sock, reinterpret_cast<sockaddr*>(&addr), &addrlen);
                if (client == INVALID_SOCKET) {
                    if (stopping.load(std::memory_order_acquire)) break;
                    continue;
                }
                {
                    std::lock_guard<std::mutex> lk(workers_mu);
                    if (stopping.load(std::memory_order_acquire)) {
                        closesocket(client);
                        break;
                    }
                    ++in_flight;
                }
                std::thread([this, client, state, is_preview]() {
                    struct InFlightGuard {
                        ListenerLoop* self;
                        ~InFlightGuard() {
                            std::lock_guard<std::mutex> lk(self->workers_mu);
                            if (--self->in_flight == 0) {
                                self->workers_cv.notify_all();
                            }
                        }
                    } guard{this};
                    DWORD timeout_ms = 30000;
                    setsockopt(client, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&timeout_ms), sizeof(timeout_ms));
                    setsockopt(client, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&timeout_ms), sizeof(timeout_ms));
                    int nodelay = 1;
                    setsockopt(client, IPPROTO_TCP, TCP_NODELAY, reinterpret_cast<const char*>(&nodelay), sizeof(nodelay));
                    ParsedRequest req;
                    if (read_http_request(client, req)) {
                        RawResponse resp = is_preview
                            ? handle_preview(*state, req)
                            : handle_control(*state, req);
                        write_http_response(client, req.method, resp);
                    }
                    graceful_close_socket(client, req.body_too_large || req.bad_body);
                }).detach();
            }
        });
    }

    void stop_accepting() {
        std::lock_guard<std::mutex> lk(workers_mu);
        stopping.store(true, std::memory_order_release);
        if (sock != INVALID_SOCKET) {
            closesocket(sock);
            sock = INVALID_SOCKET;
        }
    }

    void join_all() {
        stop_accepting();
        if (accept_thread.joinable()) {
            accept_thread.join();
        }
        std::unique_lock<std::mutex> lk(workers_mu);
        workers_cv.wait(lk, [this]() { return in_flight == 0; });
    }

    ~ListenerLoop() { join_all(); }
};

std::pair<SOCKET, uint16_t> bind_loopback(const char* server_name, uint16_t port) {
    SOCKET s = ::socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (s == INVALID_SOCKET) {
        throw ServerStartError(server_name, port, wsa_err_string(WSAGetLastError()));
    }
    // Enforce exclusive address binding on Windows so occupied ports reliably fail.
    BOOL excl = TRUE;
    setsockopt(s, SOL_SOCKET, SO_EXCLUSIVEADDRUSE, reinterpret_cast<const char*>(&excl), sizeof(excl));

    sockaddr_in sin{};
    sin.sin_family = AF_INET;
    sin.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    sin.sin_port = htons(port);
    if (::bind(s, reinterpret_cast<sockaddr*>(&sin), sizeof(sin)) != 0) {
        int err = WSAGetLastError();
        closesocket(s);
        throw ServerStartError(server_name, port, wsa_err_string(err));
    }
    if (::listen(s, SOMAXCONN) != 0) {
        int err = WSAGetLastError();
        closesocket(s);
        throw ServerStartError(server_name, port, wsa_err_string(err));
    }
    sockaddr_in bound{};
    int len = sizeof(bound);
    if (::getsockname(s, reinterpret_cast<sockaddr*>(&bound), &len) != 0) {
        int err = WSAGetLastError();
        closesocket(s);
        throw ServerStartError(server_name, port, wsa_err_string(err));
    }
    return {s, ntohs(bound.sin_port)};
}

} // namespace

struct WorkbenchServerHandle::Impl {
    ListenerLoop control;
    ListenerLoop preview;
    bool stopped = false;

    void shutdown() {
        if (stopped) return;
        stopped = true;
        // Close both listening sockets immediately before draining in-flight workers.
        control.stop_accepting();
        preview.stop_accepting();
        control.join_all();
        preview.join_all();
    }

    ~Impl() { shutdown(); }
};

WorkbenchServerHandle::WorkbenchServerHandle(std::unique_ptr<Impl> impl)
    : impl_(std::move(impl)) {}

WorkbenchServerHandle::~WorkbenchServerHandle() = default;
WorkbenchServerHandle::WorkbenchServerHandle(WorkbenchServerHandle&&) noexcept = default;
WorkbenchServerHandle& WorkbenchServerHandle::operator=(WorkbenchServerHandle&&) noexcept = default;

void WorkbenchServerHandle::shutdown() {
    if (impl_) impl_->shutdown();
}

WorkbenchServerHandle start_workbench_servers(
    const WorkbenchServerConfig& config,
    std::shared_ptr<WorkbenchBackend> backend,
    std::shared_ptr<kaiwu::fonts::FontRegistry> fonts) {
    ensure_wsa();

    std::string token;
    if (config.session_token.has_value()) {
        token = *config.session_token;
    } else {
        try {
            token = generate_session_token();
        } catch (const std::exception& ex) {
            throw ServerStartError(ex.what());
        }
    }

    auto [control_sock, control_port] = bind_loopback("control", config.control_port);
    SOCKET preview_sock = INVALID_SOCKET;
    uint16_t preview_port = 0;
    try {
        auto bound = bind_loopback("preview", config.preview_port);
        preview_sock = bound.first;
        preview_port = bound.second;
    } catch (...) {
        closesocket(control_sock);
        throw;
    }

    std::string control_origin = "http://127.0.0.1:" + std::to_string(control_port);
    std::string preview_origin = "http://127.0.0.1:" + std::to_string(preview_port);

    auto state = std::make_shared<ServerState>();
    state->control_port = control_port;
    state->control_origin = control_origin;
    state->preview_origin = preview_origin;
    state->dist_dir = config.dist_dir;
    state->session_token = token;
    state->backend = std::move(backend);
    state->fonts = std::move(fonts);

    auto impl = std::make_unique<WorkbenchServerHandle::Impl>();
    impl->control.start(control_sock, state, false);
    impl->preview.start(preview_sock, state, true);

    std::cout << "[kaiwu-workbench] Control Server: " << control_origin << "\n";
    std::cout << "[kaiwu-workbench] Preview Origin: " << preview_origin << "\n";

    WorkbenchServerHandle handle(std::move(impl));
    handle.control_port = control_port;
    handle.preview_port = preview_port;
    handle.control_origin = std::move(control_origin);
    handle.preview_origin = std::move(preview_origin);
    handle.session_token = std::move(token);
    return handle;
}

} // namespace kaiwu::server
