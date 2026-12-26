#include "base/http_server.hpp"

#include <winsock2.h>
#include <ws2tcpip.h>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <condition_variable>
#include <cstdlib>
#include <cstring>
#include <deque>
#include <mutex>
#include <set>
#include <sstream>
#include <thread>

#include "base/fs_util.hpp"

namespace kaiwu::base {

namespace {

struct WsaGuard {
    WsaGuard() {
        WSADATA wsa{};
        WSAStartup(MAKEWORD(2, 2), &wsa);
    }
    ~WsaGuard() { WSACleanup(); }
};

void ensure_wsa() {
    static WsaGuard guard;
    (void)guard;
}

bool iequals_ascii(std::string_view a, std::string_view b) {
    if (a.size() != b.size()) return false;
    for (size_t i = 0; i < a.size(); ++i) {
        char ca = a[i];
        char cb = b[i];
        if (ca >= 'A' && ca <= 'Z') ca = static_cast<char>(ca - 'A' + 'a');
        if (cb >= 'A' && cb <= 'Z') cb = static_cast<char>(cb - 'A' + 'a');
        if (ca != cb) return false;
    }
    return true;
}

bool send_all_sock(SOCKET s, const char* data, size_t len) {
    size_t sent = 0;
    while (sent < len) {
        int chunk = static_cast<int>(std::min<size_t>(len - sent, 65536));
        int n = send(s, data + sent, chunk, 0);
        if (n <= 0) return false;
        sent += static_cast<size_t>(n);
    }
    return true;
}

struct RouteSegment {
    enum class Kind { Literal, Param, Wildcard };
    Kind kind = Kind::Literal;
    std::string text;
};

struct CompiledRoute {
    std::string method;
    std::vector<RouteSegment> segments;
    HttpHandler handler;
    int specificity = 0; // higher = preferred
};

std::vector<std::string> split_path_segments(std::string_view path) {
    std::vector<std::string> segs;
    size_t i = 0;
    while (i < path.size()) {
        while (i < path.size() && path[i] == '/') ++i;
        size_t start = i;
        while (i < path.size() && path[i] != '/') ++i;
        if (i > start) {
            segs.emplace_back(path.substr(start, i - start));
        }
    }
    return segs;
}

CompiledRoute compile_route(std::string method, std::string pattern, HttpHandler handler) {
    CompiledRoute cr;
    cr.method = method;
    for (char& c : cr.method) {
        if (c >= 'a' && c <= 'z') c = static_cast<char>(c - 'a' + 'A');
    }
    cr.handler = std::move(handler);
    auto raw_segs = split_path_segments(pattern);
    int score = 0;
    for (const auto& s : raw_segs) {
        RouteSegment rs;
        if (!s.empty() && s[0] == ':') {
            rs.kind = RouteSegment::Kind::Param;
            rs.text = s.substr(1);
            score += 10;
        } else if (!s.empty() && s[0] == '*') {
            rs.kind = RouteSegment::Kind::Wildcard;
            rs.text = s.size() > 1 ? s.substr(1) : "wildcard";
            score += 1;
            cr.segments.push_back(std::move(rs));
            break;
        } else {
            rs.kind = RouteSegment::Kind::Literal;
            rs.text = s;
            score += 100;
        }
        cr.segments.push_back(std::move(rs));
    }
    cr.specificity = score;
    return cr;
}

bool match_route(
    const CompiledRoute& route,
    const std::vector<std::string>& req_segs,
    std::map<std::string, std::string>& params) {
    params.clear();
    for (size_t i = 0; i < route.segments.size(); ++i) {
        const auto& seg = route.segments[i];
        if (seg.kind == RouteSegment::Kind::Wildcard) {
            std::string rest;
            for (size_t j = i; j < req_segs.size(); ++j) {
                if (j > i) rest.push_back('/');
                auto dec = url_decode(req_segs[j], false);
                rest += dec.value_or(req_segs[j]);
            }
            params[seg.text] = std::move(rest);
            return true;
        }
        if (i >= req_segs.size()) return false;
        if (seg.kind == RouteSegment::Kind::Literal) {
            if (req_segs[i] != seg.text) return false;
        } else {
            auto dec = url_decode(req_segs[i], false);
            params[seg.text] = dec.value_or(req_segs[i]);
        }
    }
    return req_segs.size() == route.segments.size();
}

bool decode_chunked_stream(
    SOCKET sock,
    std::string& buf,
    size_t& off,
    size_t max_body_bytes,
    std::string& out_body,
    bool& payload_too_large) {
    payload_too_large = false;
    auto ensure_bytes = [&](size_t needed) -> bool {
        while (buf.size() - off < needed) {
            char tmp[8192];
            int n = recv(sock, tmp, sizeof(tmp), 0);
            if (n <= 0) return false;
            buf.append(tmp, static_cast<size_t>(n));
        }
        return true;
    };
    auto read_crlf_line = [&](std::string& line) -> bool {
        while (true) {
            size_t pos = buf.find("\r\n", off);
            if (pos != std::string::npos) {
                line = buf.substr(off, pos - off);
                off = pos + 2;
                return true;
            }
            if (buf.size() - off > 16384) return false;
            char tmp[4096];
            int n = recv(sock, tmp, sizeof(tmp), 0);
            if (n <= 0) return false;
            buf.append(tmp, static_cast<size_t>(n));
        }
    };

    out_body.clear();
    while (true) {
        std::string size_line;
        if (!read_crlf_line(size_line)) return false;
        size_t semi = size_line.find(';');
        if (semi != std::string::npos) size_line.resize(semi);
        size_line = trim_ascii(size_line);
        if (size_line.empty()) return false;

        char* endptr = nullptr;
        unsigned long long chunk_size = std::strtoull(size_line.c_str(), &endptr, 16);
        if (endptr != size_line.c_str() + size_line.size()) return false;

        if (chunk_size == 0) {
            // Consume optional trailers until empty line.
            std::string trailer;
            while (true) {
                if (!read_crlf_line(trailer)) return false;
                if (trailer.empty()) break;
            }
            return true;
        }
        if (out_body.size() + chunk_size > max_body_bytes) {
            payload_too_large = true;
            return false;
        }
        if (!ensure_bytes(static_cast<size_t>(chunk_size) + 2)) return false;
        out_body.append(buf.data() + off, static_cast<size_t>(chunk_size));
        off += static_cast<size_t>(chunk_size);
        if (buf[off] != '\r' || buf[off + 1] != '\n') return false;
        off += 2;
        if (off >= 8192) {
            buf.erase(0, off);
            off = 0;
        }
    }
}

std::string serialize_http_response(const HttpResponse& resp, bool is_head, bool keep_alive) {
    std::string reason = resp.reason.empty() ? http_status_reason(resp.status) : resp.reason;
    std::ostringstream oss;
    oss << "HTTP/1.1 " << resp.status << ' ' << reason << "\r\n";

    bool has_cl = false;
    bool has_conn = false;
    for (const auto& [k, v] : resp.headers) {
        if (iequals_ascii(k, "content-length")) has_cl = true;
        if (iequals_ascii(k, "connection")) has_conn = true;
        oss << k << ": " << v << "\r\n";
    }
    if (!has_cl) {
        oss << "Content-Length: " << resp.body.size() << "\r\n";
    }
    if (!has_conn) {
        oss << "Connection: " << (keep_alive ? "keep-alive" : "close") << "\r\n";
    }
    oss << "\r\n";
    std::string out = oss.str();
    if (!is_head && !resp.body.empty()) {
        out.append(resp.body);
    }
    return out;
}

} // namespace

// --- Header helpers ---

std::optional<std::string> get_header(const HttpHeaders& headers, std::string_view name) {
    for (const auto& [k, v] : headers) {
        if (iequals_ascii(k, name)) return v;
    }
    return std::nullopt;
}

void set_header(HttpHeaders& headers, std::string name, std::string value) {
    for (auto& [k, v] : headers) {
        if (iequals_ascii(k, name)) {
            k = std::move(name);
            v = std::move(value);
            return;
        }
    }
    headers.emplace_back(std::move(name), std::move(value));
}

void add_header(HttpHeaders& headers, std::string name, std::string value) {
    headers.emplace_back(std::move(name), std::move(value));
}

bool remove_header(HttpHeaders& headers, std::string_view name) {
    size_t before = headers.size();
    headers.erase(
        std::remove_if(headers.begin(), headers.end(), [&](const auto& kv) {
            return iequals_ascii(kv.first, name);
        }),
        headers.end());
    return headers.size() != before;
}

std::string http_status_reason(int status) {
    switch (status) {
        case 100: return "Continue";
        case 101: return "Switching Protocols";
        case 200: return "OK";
        case 201: return "Created";
        case 202: return "Accepted";
        case 204: return "No Content";
        case 206: return "Partial Content";
        case 301: return "Moved Permanently";
        case 302: return "Found";
        case 304: return "Not Modified";
        case 307: return "Temporary Redirect";
        case 308: return "Permanent Redirect";
        case 400: return "Bad Request";
        case 401: return "Unauthorized";
        case 403: return "Forbidden";
        case 404: return "Not Found";
        case 405: return "Method Not Allowed";
        case 409: return "Conflict";
        case 413: return "Payload Too Large";
        case 415: return "Unsupported Media Type";
        case 422: return "Unprocessable Entity";
        case 429: return "Too Many Requests";
        case 500: return "Internal Server Error";
        case 501: return "Not Implemented";
        case 502: return "Bad Gateway";
        case 503: return "Service Unavailable";
        case 504: return "Gateway Timeout";
        default: return "Unknown";
    }
}

std::string mime_type_for_path(std::string_view path_or_ext) {
    size_t dot = path_or_ext.rfind('.');
    std::string ext = (dot == std::string_view::npos)
                          ? to_lower_ascii(path_or_ext)
                          : to_lower_ascii(path_or_ext.substr(dot));
    if (ext == ".html" || ext == ".htm") return "text/html; charset=utf-8";
    if (ext == ".css") return "text/css; charset=utf-8";
    if (ext == ".js" || ext == ".mjs") return "application/javascript; charset=utf-8";
    if (ext == ".json") return "application/json; charset=utf-8";
    if (ext == ".svg") return "image/svg+xml";
    if (ext == ".png") return "image/png";
    if (ext == ".jpg" || ext == ".jpeg") return "image/jpeg";
    if (ext == ".webp") return "image/webp";
    if (ext == ".gif") return "image/gif";
    if (ext == ".ico") return "image/x-icon";
    if (ext == ".woff2") return "font/woff2";
    if (ext == ".woff") return "font/woff";
    if (ext == ".ttf") return "font/ttf";
    if (ext == ".otf") return "font/otf";
    if (ext == ".pdf") return "application/pdf";
    if (ext == ".wasm") return "application/wasm";
    if (ext == ".txt" || ext == ".md") return "text/plain; charset=utf-8";
    if (ext == ".xml") return "application/xml; charset=utf-8";
    if (ext == ".zip") return "application/zip";
    if (ext == ".mp4") return "video/mp4";
    if (ext == ".webm") return "video/webm";
    if (ext == ".mp3") return "audio/mpeg";
    if (ext == ".wav") return "audio/wav";
    return "application/octet-stream";
}

// --- HttpRequest & HttpResponse ---

std::optional<std::string> HttpRequest::header(std::string_view name) const {
    return get_header(headers, name);
}

std::optional<std::string> HttpRequest::param(std::string_view name) const {
    auto it = path_params.find(std::string(name));
    if (it == path_params.end()) return std::nullopt;
    return it->second;
}

std::optional<std::string> HttpRequest::query(std::string_view name) const {
    auto it = query_params.find(std::string(name));
    if (it == query_params.end()) return std::nullopt;
    return it->second;
}

HttpResponse HttpResponse::text(int status, std::string body, std::string content_type) {
    HttpResponse r;
    r.status = status;
    r.body = std::move(body);
    set_header(r.headers, "Content-Type", std::move(content_type));
    return r;
}

HttpResponse HttpResponse::json(int status, const Json& payload) {
    return json_raw(status, dump_json(payload));
}

HttpResponse HttpResponse::json_raw(int status, std::string json_str) {
    HttpResponse r;
    r.status = status;
    r.body = std::move(json_str);
    set_header(r.headers, "Content-Type", "application/json; charset=utf-8");
    return r;
}

HttpResponse HttpResponse::html(int status, std::string html_str) {
    HttpResponse r;
    r.status = status;
    r.body = std::move(html_str);
    set_header(r.headers, "Content-Type", "text/html; charset=utf-8");
    return r;
}

HttpResponse HttpResponse::bytes(int status, std::string data, std::string content_type) {
    HttpResponse r;
    r.status = status;
    r.body = std::move(data);
    set_header(r.headers, "Content-Type", std::move(content_type));
    return r;
}

HttpResponse HttpResponse::empty(int status) {
    HttpResponse r;
    r.status = status;
    return r;
}

HttpResponse HttpResponse::file(const std::filesystem::path& file_path, std::string* error_out) {
    auto content = read_file_text(file_path, error_out);
    if (!content) {
        return HttpResponse::text(404, "Not Found");
    }
    return HttpResponse::bytes(200, std::move(*content), mime_type_for_path(path_to_utf8(file_path)));
}

HttpResponse& HttpResponse::with_header(std::string name, std::string value) {
    set_header(headers, std::move(name), std::move(value));
    return *this;
}

HttpResponse& HttpResponse::add_header_value(std::string name, std::string value) {
    add_header(headers, std::move(name), std::move(value));
    return *this;
}

// --- HttpServer ---

struct HttpServer::Impl {
    HttpServerOptions opts;
    std::mutex config_mu;
    std::vector<CompiledRoute> routes;
    HttpHandler fallback;
    HttpResponseFilter response_filter;

    std::atomic<bool> running{false};
    SOCKET listen_sock = INVALID_SOCKET;
    uint16_t bound_port = 0;

    std::thread accept_thread;
    std::vector<std::thread> workers;

    std::mutex queue_mu;
    std::condition_variable queue_cv;
    std::deque<std::pair<SOCKET, std::string>> conn_queue;
    std::set<SOCKET> active_sockets;

    explicit Impl(HttpServerOptions o) : opts(std::move(o)) {}

    ~Impl() { stop(); }

    void register_active(SOCKET s) {
        std::lock_guard<std::mutex> lk(queue_mu);
        active_sockets.insert(s);
    }

    void unregister_active(SOCKET s) {
        std::lock_guard<std::mutex> lk(queue_mu);
        active_sockets.erase(s);
    }

    HttpResponse dispatch(HttpRequest& req) {
        std::vector<CompiledRoute> local_routes;
        HttpHandler local_fallback;
        HttpResponseFilter local_filter;
        {
            std::lock_guard<std::mutex> lk(config_mu);
            local_routes = routes;
            local_fallback = fallback;
            local_filter = response_filter;
        }

        auto req_segs = split_path_segments(req.path);
        const CompiledRoute* best = nullptr;
        std::map<std::string, std::string> best_params;
        bool path_matched_other_method = false;

        auto try_method = [&](const std::string& target_method) {
            for (const auto& r : local_routes) {
                std::map<std::string, std::string> params;
                if (!match_route(r, req_segs, params)) continue;
                if (r.method == target_method || r.method == "*") {
                    if (!best || r.specificity > best->specificity) {
                        best = &r;
                        best_params = std::move(params);
                    }
                } else {
                    path_matched_other_method = true;
                }
            }
        };

        try_method(req.method);
        if (!best && req.method == "HEAD") {
            try_method("GET");
        }

        HttpResponse resp;
        try {
            if (best) {
                req.path_params = std::move(best_params);
                resp = best->handler(req);
            } else if (local_fallback) {
                resp = local_fallback(req);
            } else if (path_matched_other_method) {
                resp = HttpResponse::text(405, "Method Not Allowed");
            } else {
                resp = HttpResponse::text(404, "Not Found");
            }
        } catch (const std::exception& ex) {
            resp = HttpResponse::json(
                500, Json::object({{"error", "internal_server_error"}, {"message", ex.what()}}));
        } catch (...) {
            resp = HttpResponse::text(500, "Internal Server Error");
        }

        if (opts.add_default_security_headers && !get_header(resp.headers, "X-Content-Type-Options")) {
            set_header(resp.headers, "X-Content-Type-Options", "nosniff");
        }
        if (local_filter) {
            local_filter(req, resp);
        }
        return resp;
    }

    void handle_connection(SOCKET client, const std::string& remote_addr) {
        register_active(client);
        DWORD rto = static_cast<DWORD>(std::max(1000, opts.read_timeout_ms));
        DWORD wto = static_cast<DWORD>(std::max(1000, opts.write_timeout_ms));
        setsockopt(client, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&rto), sizeof(rto));
        setsockopt(client, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&wto), sizeof(wto));
        int nodelay = 1;
        setsockopt(client, IPPROTO_TCP, TCP_NODELAY, reinterpret_cast<const char*>(&nodelay), sizeof(nodelay));

        std::string buf;
        size_t off = 0;

        for (int req_count = 0; req_count < 64 && running.load(); ++req_count) {
            // Read request headers up to \r\n\r\n
            size_t hdr_end = std::string::npos;
            bool recv_ok = true;
            while (running.load()) {
                hdr_end = buf.find("\r\n\r\n", off);
                if (hdr_end != std::string::npos) break;
                if (buf.size() - off > opts.max_header_bytes) {
                    auto err_wire = serialize_http_response(HttpResponse::text(431, "Request Header Fields Too Large"), false, false);
                    send_all_sock(client, err_wire.data(), err_wire.size());
                    recv_ok = false;
                    break;
                }
                char tmp[8192];
                int n = recv(client, tmp, sizeof(tmp), 0);
                if (n <= 0) {
                    recv_ok = false;
                    break;
                }
                buf.append(tmp, static_cast<size_t>(n));
            }
            if (!recv_ok || hdr_end == std::string::npos) break;

            std::string hdr_block = buf.substr(off, hdr_end - off);
            off = hdr_end + 4;

            auto lines = split_string(hdr_block, '\n');
            if (lines.empty()) break;
            std::string req_line = trim_ascii(lines[0]);
            size_t sp1 = req_line.find(' ');
            size_t sp2 = (sp1 == std::string::npos) ? std::string::npos : req_line.find(' ', sp1 + 1);
            if (sp1 == std::string::npos || sp2 == std::string::npos) {
                auto err_wire = serialize_http_response(HttpResponse::text(400, "Bad Request"), false, false);
                send_all_sock(client, err_wire.data(), err_wire.size());
                break;
            }

            HttpRequest req;
            req.method = req_line.substr(0, sp1);
            for (char& c : req.method) {
                if (c >= 'a' && c <= 'z') c = static_cast<char>(c - 'a' + 'A');
            }
            req.raw_target = req_line.substr(sp1 + 1, sp2 - sp1 - 1);
            std::string http_version = trim_ascii(req_line.substr(sp2 + 1));
            req.remote_addr = remote_addr;

            size_t qpos = req.raw_target.find('?');
            std::string raw_path = (qpos == std::string::npos) ? req.raw_target : req.raw_target.substr(0, qpos);
            if (qpos != std::string::npos) {
                req.query_string = req.raw_target.substr(qpos + 1);
                req.query_params = parse_query_string(req.query_string);
            }
            req.path = url_decode(raw_path, false).value_or(raw_path);

            for (size_t i = 1; i < lines.size(); ++i) {
                std::string line = trim_ascii(lines[i]);
                if (line.empty()) continue;
                size_t colon = line.find(':');
                if (colon == std::string::npos) continue;
                std::string k = trim_ascii(line.substr(0, colon));
                std::string v = trim_ascii(line.substr(colon + 1));
                req.headers.emplace_back(std::move(k), std::move(v));
            }

            if (auto expect = req.header("Expect"); expect && iequals_ascii(*expect, "100-continue")) {
                static constexpr char k100[] = "HTTP/1.1 100 Continue\r\n\r\n";
                send_all_sock(client, k100, sizeof(k100) - 1);
            }

            bool is_chunked = false;
            if (auto te = req.header("Transfer-Encoding")) {
                if (to_lower_ascii(*te).find("chunked") != std::string::npos) {
                    is_chunked = true;
                }
            }

            if (is_chunked) {
                bool too_large = false;
                if (!decode_chunked_stream(client, buf, off, opts.max_body_bytes, req.body, too_large)) {
                    int code = too_large ? 413 : 400;
                    auto err_wire = serialize_http_response(HttpResponse::text(code, http_status_reason(code)), false, false);
                    send_all_sock(client, err_wire.data(), err_wire.size());
                    break;
                }
            } else if (auto cl_hdr = req.header("Content-Length")) {
                char* endptr = nullptr;
                unsigned long long content_len = std::strtoull(cl_hdr->c_str(), &endptr, 10);
                if (endptr != cl_hdr->c_str() + cl_hdr->size()) {
                    auto err_wire = serialize_http_response(HttpResponse::text(400, "Invalid Content-Length"), false, false);
                    send_all_sock(client, err_wire.data(), err_wire.size());
                    break;
                }
                if (content_len > opts.max_body_bytes) {
                    auto err_wire = serialize_http_response(HttpResponse::text(413, "Payload Too Large"), false, false);
                    send_all_sock(client, err_wire.data(), err_wire.size());
                    break;
                }
                req.body.reserve(static_cast<size_t>(content_len));
                size_t avail = buf.size() - off;
                size_t take = std::min<size_t>(avail, static_cast<size_t>(content_len));
                if (take > 0) {
                    req.body.append(buf.data() + off, take);
                    off += take;
                }
                bool body_ok = true;
                while (req.body.size() < content_len) {
                    char tmp[16384];
                    size_t rem = static_cast<size_t>(content_len) - req.body.size();
                    int to_read = static_cast<int>(std::min<size_t>(rem, sizeof(tmp)));
                    int n = recv(client, tmp, to_read, 0);
                    if (n <= 0) {
                        body_ok = false;
                        break;
                    }
                    req.body.append(tmp, static_cast<size_t>(n));
                }
                if (!body_ok) break;
            }

            if (off > 0) {
                if (off == buf.size()) {
                    buf.clear();
                    off = 0;
                } else if (off >= 8192) {
                    buf.erase(0, off);
                    off = 0;
                }
            }

            bool keep_alive = (http_version == "HTTP/1.1");
            if (auto conn = req.header("Connection")) {
                std::string low = to_lower_ascii(*conn);
                if (low.find("close") != std::string::npos) keep_alive = false;
                else if (low.find("keep-alive") != std::string::npos) keep_alive = true;
            }

            HttpResponse resp = dispatch(req);
            if (auto rconn = get_header(resp.headers, "Connection")) {
                if (to_lower_ascii(*rconn).find("close") != std::string::npos) keep_alive = false;
            }

            std::string wire = serialize_http_response(resp, req.method == "HEAD", keep_alive);
            if (!send_all_sock(client, wire.data(), wire.size())) break;
            if (!keep_alive) break;
        }

        unregister_active(client);
        // RFC 7230 §6.6 lingering close: avoid TCP RST wiping unread response bytes on Windows.
        shutdown(client, SD_SEND);
        if (running.load()) {
            DWORD drain_rto = 100;
            setsockopt(client, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&drain_rto), sizeof(drain_rto));
            auto deadline = std::chrono::steady_clock::now() + std::chrono::milliseconds(250);
            char discard[16384];
            while (running.load() && std::chrono::steady_clock::now() < deadline) {
                int n = recv(client, discard, sizeof(discard), 0);
                if (n <= 0) break;
            }
        }
        closesocket(client);
    }

    void worker_loop() {
        while (true) {
            std::pair<SOCKET, std::string> item{INVALID_SOCKET, {}};
            {
                std::unique_lock<std::mutex> lk(queue_mu);
                queue_cv.wait(lk, [&]() { return !running.load() || !conn_queue.empty(); });
                if (!running.load() && conn_queue.empty()) return;
                item = std::move(conn_queue.front());
                conn_queue.pop_front();
            }
            if (item.first != INVALID_SOCKET) {
                handle_connection(item.first, item.second);
            }
        }
    }

    void accept_loop() {
        while (running.load()) {
            sockaddr_storage ss{};
            int slen = sizeof(ss);
            SOCKET c = accept(listen_sock, reinterpret_cast<sockaddr*>(&ss), &slen);
            if (c == INVALID_SOCKET) {
                if (!running.load()) break;
                std::this_thread::sleep_for(std::chrono::milliseconds(5));
                continue;
            }
            char addr_buf[INET6_ADDRSTRLEN]{};
            if (ss.ss_family == AF_INET) {
                auto* s4 = reinterpret_cast<sockaddr_in*>(&ss);
                inet_ntop(AF_INET, &s4->sin_addr, addr_buf, sizeof(addr_buf));
            } else if (ss.ss_family == AF_INET6) {
                auto* s6 = reinterpret_cast<sockaddr_in6*>(&ss);
                inet_ntop(AF_INET6, &s6->sin6_addr, addr_buf, sizeof(addr_buf));
            }
            {
                std::lock_guard<std::mutex> lk(queue_mu);
                conn_queue.emplace_back(c, std::string(addr_buf));
            }
            queue_cv.notify_one();
        }
    }

    bool start(std::string* error_out) {
        if (running.load()) return true;
        ensure_wsa();

        addrinfo hints{};
        hints.ai_family = AF_UNSPEC;
        hints.ai_socktype = SOCK_STREAM;
        hints.ai_protocol = IPPROTO_TCP;
        hints.ai_flags = AI_PASSIVE;

        addrinfo* res = nullptr;
        std::string port_str = std::to_string(opts.port);
        const char* host_cstr = opts.bind_host.empty() ? "127.0.0.1" : opts.bind_host.c_str();
        if (getaddrinfo(host_cstr, port_str.c_str(), &hints, &res) != 0 || res == nullptr) {
            if (error_out) *error_out = "getaddrinfo failed for bind host " + opts.bind_host;
            return false;
        }

        SOCKET s = INVALID_SOCKET;
        int last_err = 0;
        for (addrinfo* p = res; p != nullptr; p = p->ai_next) {
            s = socket(p->ai_family, p->ai_socktype, p->ai_protocol);
            if (s == INVALID_SOCKET) {
                last_err = WSAGetLastError();
                continue;
            }
            BOOL reuse = TRUE;
            setsockopt(s, SOL_SOCKET, SO_REUSEADDR, reinterpret_cast<const char*>(&reuse), sizeof(reuse));
            if (bind(s, p->ai_addr, static_cast<int>(p->ai_addrlen)) == 0 && listen(s, SOMAXCONN) == 0) {
                sockaddr_storage bound{};
                int blen = sizeof(bound);
                if (getsockname(s, reinterpret_cast<sockaddr*>(&bound), &blen) == 0) {
                    if (bound.ss_family == AF_INET) {
                        bound_port = ntohs(reinterpret_cast<sockaddr_in*>(&bound)->sin_port);
                    } else if (bound.ss_family == AF_INET6) {
                        bound_port = ntohs(reinterpret_cast<sockaddr_in6*>(&bound)->sin6_port);
                    }
                }
                break;
            }
            last_err = WSAGetLastError();
            closesocket(s);
            s = INVALID_SOCKET;
        }
        freeaddrinfo(res);

        if (s == INVALID_SOCKET) {
            if (error_out) {
                *error_out = "Failed to bind/listen on " + opts.bind_host + ":" + port_str +
                             " (WSA " + std::to_string(last_err) + ")";
            }
            return false;
        }

        listen_sock = s;
        running.store(true);

        unsigned hw = std::thread::hardware_concurrency();
        size_t n_workers = std::max<size_t>(16, hw > 0 ? static_cast<size_t>(hw) * 2 : 16);
        workers.reserve(n_workers);
        for (size_t i = 0; i < n_workers; ++i) {
            workers.emplace_back([this]() { worker_loop(); });
        }
        accept_thread = std::thread([this]() { accept_loop(); });
        return true;
    }

    void stop() {
        bool was_running = running.exchange(false);
        if (listen_sock != INVALID_SOCKET) {
            SOCKET ls = listen_sock;
            listen_sock = INVALID_SOCKET;
            closesocket(ls);
        }
        if (was_running) {
            {
                std::lock_guard<std::mutex> lk(queue_mu);
                for (SOCKET s : active_sockets) {
                    shutdown(s, SD_BOTH);
                }
                while (!conn_queue.empty()) {
                    closesocket(conn_queue.front().first);
                    conn_queue.pop_front();
                }
            }
            queue_cv.notify_all();
        }
        if (accept_thread.joinable()) accept_thread.join();
        for (auto& w : workers) {
            if (w.joinable()) w.join();
        }
        workers.clear();
        bound_port = 0;
    }
};

HttpServer::HttpServer(HttpServerOptions options)
    : impl_(std::make_unique<Impl>(std::move(options))) {}

HttpServer::~HttpServer() { stop(); }
HttpServer::HttpServer(HttpServer&&) noexcept = default;
HttpServer& HttpServer::operator=(HttpServer&&) noexcept = default;

void HttpServer::route(std::string method, std::string pattern, HttpHandler handler) {
    std::lock_guard<std::mutex> lk(impl_->config_mu);
    impl_->routes.push_back(compile_route(std::move(method), std::move(pattern), std::move(handler)));
}

void HttpServer::get(std::string pattern, HttpHandler handler) {
    route("GET", std::move(pattern), std::move(handler));
}

void HttpServer::post(std::string pattern, HttpHandler handler) {
    route("POST", std::move(pattern), std::move(handler));
}

void HttpServer::put(std::string pattern, HttpHandler handler) {
    route("PUT", std::move(pattern), std::move(handler));
}

void HttpServer::patch(std::string pattern, HttpHandler handler) {
    route("PATCH", std::move(pattern), std::move(handler));
}

void HttpServer::del(std::string pattern, HttpHandler handler) {
    route("DELETE", std::move(pattern), std::move(handler));
}

void HttpServer::options(std::string pattern, HttpHandler handler) {
    route("OPTIONS", std::move(pattern), std::move(handler));
}

void HttpServer::set_fallback(HttpHandler handler) {
    std::lock_guard<std::mutex> lk(impl_->config_mu);
    impl_->fallback = std::move(handler);
}

void HttpServer::set_response_filter(HttpResponseFilter filter) {
    std::lock_guard<std::mutex> lk(impl_->config_mu);
    impl_->response_filter = std::move(filter);
}

bool HttpServer::start(std::string* error_out) {
    return impl_ && impl_->start(error_out);
}

void HttpServer::stop() {
    if (impl_) impl_->stop();
}

bool HttpServer::is_running() const noexcept {
    return impl_ && impl_->running.load();
}

uint16_t HttpServer::port() const noexcept {
    return impl_ ? impl_->bound_port : 0;
}

std::string HttpServer::host() const {
    return impl_ ? impl_->opts.bind_host : std::string();
}

std::string HttpServer::base_url() const {
    if (!impl_) return {};
    return "http://" + impl_->opts.bind_host + ":" + std::to_string(impl_->bound_port);
}

// --- Lightweight synchronous HTTP/1.1 client ---

std::optional<std::string> HttpClientResponse::header(std::string_view name) const {
    return get_header(headers, name);
}

HttpClientResponse http_request(
    std::string_view method,
    std::string_view url,
    const HttpHeaders& headers,
    std::string_view body,
    HttpClientOptions opts) {
    HttpClientResponse resp;
    if (!starts_with(url, "http://")) {
        resp.error = "http_request only supports http:// URLs";
        return resp;
    }
    std::string_view rest = url.substr(7);
    size_t slash = rest.find('/');
    std::string_view authority = (slash == std::string_view::npos) ? rest : rest.substr(0, slash);
    std::string target = (slash == std::string_view::npos) ? "/" : std::string(rest.substr(slash));

    std::string host;
    uint16_t port = 80;
    if (!authority.empty() && authority.front() == '[') {
        size_t rb = authority.find(']');
        if (rb == std::string_view::npos) {
            resp.error = "Malformed IPv6 host in URL";
            return resp;
        }
        host = std::string(authority.substr(1, rb - 1));
        if (rb + 1 < authority.size() && authority[rb + 1] == ':') {
            port = static_cast<uint16_t>(std::atoi(std::string(authority.substr(rb + 2)).c_str()));
        }
    } else {
        size_t colon = authority.rfind(':');
        if (colon != std::string_view::npos) {
            host = std::string(authority.substr(0, colon));
            port = static_cast<uint16_t>(std::atoi(std::string(authority.substr(colon + 1)).c_str()));
        } else {
            host = std::string(authority);
        }
    }

    ensure_wsa();
    addrinfo hints{};
    hints.ai_family = AF_UNSPEC;
    hints.ai_socktype = SOCK_STREAM;
    hints.ai_protocol = IPPROTO_TCP;
    addrinfo* res = nullptr;
    std::string port_str = std::to_string(port);
    if (getaddrinfo(host.c_str(), port_str.c_str(), &hints, &res) != 0 || !res) {
        resp.error = "Failed to resolve host: " + host;
        return resp;
    }

    SOCKET sock = INVALID_SOCKET;
    for (addrinfo* p = res; p != nullptr; p = p->ai_next) {
        sock = socket(p->ai_family, p->ai_socktype, p->ai_protocol);
        if (sock == INVALID_SOCKET) continue;
        u_long nb = 1;
        ioctlsocket(sock, FIONBIO, &nb);
        int cr = connect(sock, p->ai_addr, static_cast<int>(p->ai_addrlen));
        bool ok = (cr == 0);
        if (!ok && (WSAGetLastError() == WSAEWOULDBLOCK || WSAGetLastError() == WSAEINPROGRESS)) {
            fd_set wfds;
            FD_ZERO(&wfds);
            FD_SET(sock, &wfds);
            timeval tv{};
            tv.tv_sec = opts.connect_timeout_ms / 1000;
            tv.tv_usec = (opts.connect_timeout_ms % 1000) * 1000;
            if (select(0, nullptr, &wfds, nullptr, &tv) > 0 && FD_ISSET(sock, &wfds)) {
                int so_err = 0;
                int slen = sizeof(so_err);
                getsockopt(sock, SOL_SOCKET, SO_ERROR, reinterpret_cast<char*>(&so_err), &slen);
                ok = (so_err == 0);
            }
        }
        u_long bl = 0;
        ioctlsocket(sock, FIONBIO, &bl);
        if (ok) break;
        closesocket(sock);
        sock = INVALID_SOCKET;
    }
    freeaddrinfo(res);

    if (sock == INVALID_SOCKET) {
        resp.error = "Failed to connect to " + host + ":" + port_str;
        return resp;
    }

    DWORD rto = static_cast<DWORD>(std::max(1000, opts.read_timeout_ms));
    DWORD wto = static_cast<DWORD>(std::max(1000, opts.write_timeout_ms));
    setsockopt(sock, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&rto), sizeof(rto));
    setsockopt(sock, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&wto), sizeof(wto));

    std::ostringstream oss;
    oss << method << ' ' << target << " HTTP/1.1\r\n";
    if (!get_header(headers, "Host")) {
        oss << "Host: " << host;
        if (port != 80) oss << ':' << port;
        oss << "\r\n";
    }
    bool has_cl = false;
    bool has_conn = false;
    for (const auto& [k, v] : headers) {
        if (iequals_ascii(k, "content-length")) has_cl = true;
        if (iequals_ascii(k, "connection")) has_conn = true;
        oss << k << ": " << v << "\r\n";
    }
    if (!has_cl && (!body.empty() || method == "POST" || method == "PUT" || method == "PATCH")) {
        oss << "Content-Length: " << body.size() << "\r\n";
    }
    if (!has_conn) {
        oss << "Connection: close\r\n";
    }
    oss << "\r\n";
    std::string wire = oss.str();
    wire.append(body);

    if (!send_all_sock(sock, wire.data(), wire.size())) {
        closesocket(sock);
        resp.error = "Failed to send HTTP request";
        return resp;
    }

    std::string buf;
    size_t off = 0;
    size_t hdr_end = std::string::npos;
    while (true) {
        hdr_end = buf.find("\r\n\r\n", off);
        if (hdr_end != std::string::npos) break;
        if (buf.size() > 65536) {
            closesocket(sock);
            resp.error = "HTTP response headers too large";
            return resp;
        }
        char tmp[8192];
        int n = recv(sock, tmp, sizeof(tmp), 0);
        if (n <= 0) {
            closesocket(sock);
            resp.error = "Connection closed while reading HTTP response headers";
            return resp;
        }
        buf.append(tmp, static_cast<size_t>(n));
    }

    std::string hdr_block = buf.substr(0, hdr_end);
    off = hdr_end + 4;
    auto lines = split_string(hdr_block, '\n');
    if (lines.empty()) {
        closesocket(sock);
        resp.error = "Empty HTTP response";
        return resp;
    }
    std::string status_line = trim_ascii(lines[0]);
    size_t sp1 = status_line.find(' ');
    if (sp1 == std::string::npos) {
        closesocket(sock);
        resp.error = "Malformed HTTP status line: " + status_line;
        return resp;
    }
    size_t sp2 = status_line.find(' ', sp1 + 1);
    std::string code_str = (sp2 == std::string::npos) ? status_line.substr(sp1 + 1)
                                                      : status_line.substr(sp1 + 1, sp2 - sp1 - 1);
    resp.status = std::atoi(code_str.c_str());
    resp.reason = (sp2 == std::string::npos) ? "" : trim_ascii(status_line.substr(sp2 + 1));

    for (size_t i = 1; i < lines.size(); ++i) {
        std::string line = trim_ascii(lines[i]);
        size_t colon = line.find(':');
        if (colon == std::string::npos) continue;
        resp.headers.emplace_back(trim_ascii(line.substr(0, colon)), trim_ascii(line.substr(colon + 1)));
    }

    if (method != "HEAD" && resp.status != 204 && resp.status != 304) {
        bool chunked = false;
        if (auto te = resp.header("Transfer-Encoding")) {
            if (to_lower_ascii(*te).find("chunked") != std::string::npos) chunked = true;
        }
        if (chunked) {
            bool too_large = false;
            if (!decode_chunked_stream(sock, buf, off, opts.max_response_bytes, resp.body, too_large)) {
                resp.error = too_large ? "HTTP chunked response exceeds max_response_bytes"
                                       : "Failed to decode chunked HTTP response";
            }
        } else if (auto cl = resp.header("Content-Length")) {
            size_t need = static_cast<size_t>(std::strtoull(cl->c_str(), nullptr, 10));
            if (need > opts.max_response_bytes) {
                resp.error = "HTTP response exceeds max_response_bytes";
            } else {
                resp.body.reserve(need);
                size_t avail = buf.size() - off;
                size_t take = std::min(avail, need);
                resp.body.append(buf.data() + off, take);
                while (resp.body.size() < need) {
                    char tmp[16384];
                    int to_read = static_cast<int>(std::min<size_t>(need - resp.body.size(), sizeof(tmp)));
                    int n = recv(sock, tmp, to_read, 0);
                    if (n <= 0) {
                        resp.error = "Truncated HTTP response body";
                        break;
                    }
                    resp.body.append(tmp, static_cast<size_t>(n));
                }
            }
        } else {
            resp.body.append(buf.data() + off, buf.size() - off);
            char tmp[16384];
            while (true) {
                int n = recv(sock, tmp, sizeof(tmp), 0);
                if (n <= 0) break;
                if (resp.body.size() + static_cast<size_t>(n) > opts.max_response_bytes) {
                    resp.error = "HTTP response exceeds max_response_bytes";
                    break;
                }
                resp.body.append(tmp, static_cast<size_t>(n));
            }
        }
    }

    closesocket(sock);
    return resp;
}

HttpClientResponse http_get(
    std::string_view url,
    const HttpHeaders& headers,
    HttpClientOptions opts) {
    return http_request("GET", url, headers, {}, opts);
}

HttpClientResponse http_post_json(
    std::string_view url,
    const Json& payload,
    const HttpHeaders& headers,
    HttpClientOptions opts) {
    HttpHeaders merged = headers;
    set_header(merged, "Content-Type", "application/json; charset=utf-8");
    return http_request("POST", url, merged, dump_json(payload), opts);
}

} // namespace kaiwu::base
