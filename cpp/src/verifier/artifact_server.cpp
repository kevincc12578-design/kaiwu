#include "verifier/artifact_server.hpp"
#include "verifier/error.hpp"

#include "base/fs_util.hpp"
#include "base/http_server.hpp"

#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>

#include <algorithm>
#include <atomic>
#include <charconv>
#include <condition_variable>
#include <cstdint>
#include <cstring>
#include <fstream>
#include <mutex>
#include <optional>
#include <string>
#include <string_view>
#include <thread>
#include <utility>
#include <vector>

namespace kaiwu::verifier {
namespace {

struct WsaInitGuard {
    WsaInitGuard() {
        WSADATA wsa{};
        WSAStartup(MAKEWORD(2, 2), &wsa);
    }
    ~WsaInitGuard() { WSACleanup(); }
};

void ensure_wsa() {
    static WsaInitGuard guard;
}

std::string win32_error_string(DWORD code) {
    wchar_t* buf = nullptr;
    DWORD len = FormatMessageW(
        FORMAT_MESSAGE_ALLOCATE_BUFFER | FORMAT_MESSAGE_FROM_SYSTEM | FORMAT_MESSAGE_IGNORE_INSERTS,
        nullptr,
        code,
        MAKELANGID(LANG_NEUTRAL, SUBLANG_DEFAULT),
        reinterpret_cast<LPWSTR>(&buf),
        0,
        nullptr);
    std::string out;
    if (len > 0 && buf != nullptr) {
        std::wstring ws(buf, len);
        while (!ws.empty() && (ws.back() == L'\r' || ws.back() == L'\n')) {
            ws.pop_back();
        }
        out = kaiwu::base::wide_to_utf8(ws);
    } else {
        out = "Win32 error " + std::to_string(code);
    }
    if (buf != nullptr) {
        LocalFree(buf);
    }
    return out;
}

std::wstring canonical_win32_path(const std::filesystem::path& path, int* status_out, std::string* err_out) {
    HANDLE h = CreateFileW(
        path.c_str(),
        0,
        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
        nullptr,
        OPEN_EXISTING,
        FILE_FLAG_BACKUP_SEMANTICS,
        nullptr);
    if (h == INVALID_HANDLE_VALUE) {
        DWORD err = GetLastError();
        if (err_out) *err_out = win32_error_string(err);
        if (status_out) {
            if (err == ERROR_FILE_NOT_FOUND || err == ERROR_PATH_NOT_FOUND || err == ERROR_DIRECTORY) {
                *status_out = 404;
            } else if (err == ERROR_ACCESS_DENIED) {
                *status_out = 403;
            } else {
                *status_out = 500;
            }
        }
        return {};
    }
    std::wstring buf(32768, L'\0');
    DWORD written = GetFinalPathNameByHandleW(h, buf.data(), static_cast<DWORD>(buf.size()), VOLUME_NAME_DOS);
    DWORD err = GetLastError();
    CloseHandle(h);
    if (written == 0 || written >= buf.size()) {
        if (err_out) *err_out = win32_error_string(err);
        if (status_out) *status_out = 500;
        return {};
    }
    buf.resize(written);
    return buf;
}

bool wpath_starts_with(const std::wstring& path, const std::wstring& root) {
    if (path.size() < root.size()) return false;
    for (size_t i = 0; i < root.size(); ++i) {
        wchar_t a = path[i];
        wchar_t b = root[i];
        if (a >= L'A' && a <= L'Z') a = static_cast<wchar_t>(a - L'A' + L'a');
        if (b >= L'A' && b <= L'Z') b = static_cast<wchar_t>(b - L'A' + L'a');
        if (a != b) return false;
    }
    if (path.size() == root.size()) return true;
    if (!root.empty() && (root.back() == L'\\' || root.back() == L'/')) return true;
    wchar_t sep = path[root.size()];
    return sep == L'\\' || sep == L'/';
}

bool is_reparse_point_attrs(DWORD attrs) {
    return (attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0;
}

struct StatInfo {
    bool exists = false;
    bool is_dir = false;
    bool is_file = false;
    bool is_link = false;
    int error_status = 404;
};

StatInfo lstat_win32(const std::filesystem::path& p) {
    StatInfo info;
    WIN32_FILE_ATTRIBUTE_DATA data{};
    if (!GetFileAttributesExW(p.c_str(), GetFileExInfoStandard, &data)) {
        DWORD err = GetLastError();
        if (err == ERROR_FILE_NOT_FOUND || err == ERROR_PATH_NOT_FOUND || err == ERROR_INVALID_NAME) {
            info.error_status = 404;
        } else if (err == ERROR_ACCESS_DENIED) {
            info.error_status = 403;
        } else {
            info.error_status = 500;
        }
        return info;
    }
    info.exists = true;
    info.is_link = is_reparse_point_attrs(data.dwFileAttributes);
    info.is_dir = (data.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) != 0;
    info.is_file = !info.is_dir;
    return info;
}

int hex_digit(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

bool is_valid_utf8(std::string_view s) {
    size_t i = 0;
    const size_t n = s.size();
    while (i < n) {
        unsigned char c = static_cast<unsigned char>(s[i]);
        if (c < 0x80) {
            ++i;
        } else if ((c & 0xE0) == 0xC0) {
            if (i + 1 >= n) return false;
            unsigned char c1 = static_cast<unsigned char>(s[i + 1]);
            if ((c1 & 0xC0) != 0x80) return false;
            uint32_t cp = ((c & 0x1Fu) << 6) | (c1 & 0x3Fu);
            if (cp < 0x80) return false;
            i += 2;
        } else if ((c & 0xF0) == 0xE0) {
            if (i + 2 >= n) return false;
            unsigned char c1 = static_cast<unsigned char>(s[i + 1]);
            unsigned char c2 = static_cast<unsigned char>(s[i + 2]);
            if ((c1 & 0xC0) != 0x80 || (c2 & 0xC0) != 0x80) return false;
            uint32_t cp = ((c & 0x0Fu) << 12) | ((c1 & 0x3Fu) << 6) | (c2 & 0x3Fu);
            if (cp < 0x800 || (cp >= 0xD800 && cp <= 0xDFFF)) return false;
            i += 3;
        } else if ((c & 0xF8) == 0xF0) {
            if (i + 3 >= n) return false;
            unsigned char c1 = static_cast<unsigned char>(s[i + 1]);
            unsigned char c2 = static_cast<unsigned char>(s[i + 2]);
            unsigned char c3 = static_cast<unsigned char>(s[i + 3]);
            if ((c1 & 0xC0) != 0x80 || (c2 & 0xC0) != 0x80 || (c3 & 0xC0) != 0x80) return false;
            uint32_t cp = ((c & 0x07u) << 18) | ((c1 & 0x3Fu) << 12) | ((c2 & 0x3Fu) << 6) | (c3 & 0x3Fu);
            if (cp < 0x10000 || cp > 0x10FFFF) return false;
            i += 4;
        } else {
            return false;
        }
    }
    return true;
}

std::optional<std::string> decode_path(std::string_view path) {
    std::string out;
    out.reserve(path.size());
    for (size_t i = 0; i < path.size(); ++i) {
        if (path[i] == '%') {
            if (i + 2 >= path.size()) return std::nullopt;
            int hi = hex_digit(path[i + 1]);
            int lo = hex_digit(path[i + 2]);
            if (hi < 0 || lo < 0) return std::nullopt;
            out.push_back(static_cast<char>((hi << 4) | lo));
            i += 2;
        } else {
            out.push_back(path[i]);
        }
    }
    if (!is_valid_utf8(out)) return std::nullopt;
    return out;
}

bool unsafe_segment(std::string_view segment) {
    if (segment == "." || segment == "..") return true;
    for (char ch : segment) {
        if (ch == '\\' || ch == '\0' || ch == ':') return true;
    }
    // Windows trailing spaces/dots and DOS device names.
    if (!segment.empty() && (segment.back() == ' ' || segment.back() == '.')) return true;
    size_t dot = segment.find('.');
    std::string_view stem = (dot == std::string_view::npos) ? segment : segment.substr(0, dot);
    while (!stem.empty() && stem.back() == ' ') {
        stem.remove_suffix(1);
    }
    std::string upper;
    upper.reserve(stem.size());
    for (char ch : stem) {
        if (ch >= 'a' && ch <= 'z') {
            upper.push_back(static_cast<char>(ch - 'a' + 'A'));
        } else {
            upper.push_back(ch);
        }
    }
    if (upper == "CON" || upper == "PRN" || upper == "AUX" || upper == "NUL" ||
        upper == "CONIN$" || upper == "CONOUT$") {
        return true;
    }
    auto check_numbered = [&](std::string_view prefix) -> bool {
        if (upper.size() <= prefix.size() || upper.compare(0, prefix.size(), prefix) != 0) return false;
        std::string_view suffix = std::string_view(upper).substr(prefix.size());
        if (suffix.size() == 1 && suffix[0] >= '0' && suffix[0] <= '9') return true;
        // UTF-8 superscripts ¹ (C2 B9), ² (C2 B2), ³ (C2 B3)
        if (suffix == "\xC2\xB9" || suffix == "\xC2\xB2" || suffix == "\xC2\xB3") return true;
        return false;
    };
    if (check_numbered("COM") || check_numbered("LPT")) return true;
    return false;
}

int locate_file(
    const std::filesystem::path& root_path,
    const std::wstring& canonical_root,
    std::string_view req_path,
    std::filesystem::path& out_path) {
    auto decoded_opt = decode_path(req_path);
    if (!decoded_opt) return 400;
    const std::string& decoded = *decoded_opt;
    if (decoded.size() >= 2 && decoded[0] == '/' && decoded[1] == '/') return 403;

    std::vector<std::string_view> segments;
    size_t pos = 0;
    while (pos < decoded.size()) {
        size_t slash = decoded.find('/', pos);
        std::string_view seg = (slash == std::string::npos)
            ? std::string_view(decoded).substr(pos)
            : std::string_view(decoded).substr(pos, slash - pos);
        if (!seg.empty()) {
            if (unsafe_segment(seg)) return 403;
            segments.push_back(seg);
        }
        if (slash == std::string::npos) break;
        pos = slash + 1;
    }

    std::filesystem::path file = root_path;
    for (std::string_view seg : segments) {
        file /= kaiwu::base::path_from_utf8(seg);
        StatInfo st = lstat_win32(file);
        if (!st.exists) return st.error_status;
        if (st.is_link) return 403;
    }

    StatInfo meta = lstat_win32(file);
    if (!meta.exists) return meta.error_status;
    if (meta.is_dir) {
        file /= L"index.html";
        meta = lstat_win32(file);
        if (!meta.exists) return meta.error_status;
    }
    if (meta.is_link) return 403;
    if (!meta.is_file) return 404;

    int canon_status = 500;
    std::wstring canonical = canonical_win32_path(file, &canon_status, nullptr);
    if (canonical.empty()) return canon_status;
    if (!wpath_starts_with(canonical, canonical_root)) return 403;

    out_path = std::filesystem::path(canonical);
    return 200;
}

std::string artifact_content_type(const std::filesystem::path& path) {
    auto ext_w = path.extension().wstring();
    std::string ext = kaiwu::base::to_lower_ascii(kaiwu::base::wide_to_utf8(ext_w));
    if (!ext.empty() && ext[0] == '.') ext.erase(ext.begin());
    if (ext == "html" || ext == "htm") return "text/html; charset=utf-8";
    if (ext == "js" || ext == "mjs" || ext == "cjs") return "text/javascript; charset=utf-8";
    if (ext == "css") return "text/css; charset=utf-8";
    if (ext == "json" || ext == "map") return "application/json";
    if (ext == "svg") return "image/svg+xml";
    if (ext == "png") return "image/png";
    if (ext == "jpg" || ext == "jpeg") return "image/jpeg";
    if (ext == "gif") return "image/gif";
    if (ext == "webp") return "image/webp";
    if (ext == "avif") return "image/avif";
    if (ext == "ico") return "image/x-icon";
    if (ext == "mp4") return "video/mp4";
    if (ext == "webm") return "video/webm";
    if (ext == "mp3") return "audio/mpeg";
    if (ext == "ogg") return "audio/ogg";
    if (ext == "wav") return "audio/wav";
    if (ext == "woff") return "font/woff";
    if (ext == "woff2") return "font/woff2";
    if (ext == "ttf") return "font/ttf";
    if (ext == "otf") return "font/otf";
    if (ext == "wasm") return "application/wasm";
    if (ext == "txt") return "text/plain; charset=utf-8";
    return "application/octet-stream";
}

std::optional<uint64_t> parse_u64(std::string_view sv) {
    if (sv.empty()) return std::nullopt;
    uint64_t val = 0;
    auto [ptr, ec] = std::from_chars(sv.data(), sv.data() + sv.size(), val);
    if (ec != std::errc{} || ptr != sv.data() + sv.size()) return std::nullopt;
    return val;
}

std::optional<std::pair<uint64_t, uint64_t>> parse_byte_range(std::string_view header, uint64_t size) {
    if (size == 0) return std::nullopt;
    uint64_t last = size - 1;
    if (!kaiwu::base::starts_with(header, "bytes=")) return std::nullopt;
    std::string_view spec = header.substr(6);
    size_t dash = spec.find('-');
    if (dash == std::string_view::npos) return std::nullopt;
    std::string_view first = spec.substr(0, dash);
    std::string_view end_s = spec.substr(dash + 1);
    uint64_t start = 0;
    uint64_t end = last;
    if (first.empty()) {
        auto suffix = parse_u64(end_s);
        if (!suffix) return std::nullopt;
        start = (*suffix >= size) ? 0 : (size - *suffix);
        end = last;
    } else {
        auto s = parse_u64(first);
        if (!s) return std::nullopt;
        start = *s;
        if (!end_s.empty()) {
            auto e = parse_u64(end_s);
            if (!e) return std::nullopt;
            end = (std::min)(last, *e);
        }
    }
    if (start > end) return std::nullopt;
    return std::make_pair(start, end);
}

bool send_all(SOCKET sock, const char* data, size_t len) {
    size_t sent = 0;
    while (sent < len) {
        int n = ::send(sock, data + sent, static_cast<int>((std::min<size_t>)(len - sent, 65536)), 0);
        if (n <= 0) return false;
        sent += static_cast<size_t>(n);
    }
    return true;
}

bool send_all(SOCKET sock, std::string_view sv) {
    return send_all(sock, sv.data(), sv.size());
}

void send_simple_status(SOCKET sock, int status, const std::vector<std::pair<std::string, std::string>>& headers = {}) {
    std::string resp = "HTTP/1.1 " + std::to_string(status) + " " +
        kaiwu::base::http_status_reason(status) + "\r\n";
    bool has_cl = false;
    bool has_conn = false;
    for (const auto& [k, v] : headers) {
        std::string lk = kaiwu::base::to_lower_ascii(k);
        if (lk == "content-length") has_cl = true;
        if (lk == "connection") has_conn = true;
        resp += k + ": " + v + "\r\n";
    }
    if (!has_cl) resp += "Content-Length: 0\r\n";
    if (!has_conn) resp += "Connection: close\r\n";
    resp += "\r\n";
    send_all(sock, resp);
}

} // namespace

struct LoopbackArtifactServer::Impl {
    std::filesystem::path root_path;
    std::wstring canonical_root;
    std::string host;
    std::string origin;
    uint16_t port = 0;
    std::atomic<uint64_t> blocked{0};
    std::atomic<bool> stopping{false};
    SOCKET listen_sock = INVALID_SOCKET;
    std::thread accept_thread;
    std::mutex threads_mutex;
    std::condition_variable threads_cv;
    size_t in_flight = 0;

    void handle_client(SOCKET client) {
        DWORD timeout_ms = 10000;
        setsockopt(client, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&timeout_ms), sizeof(timeout_ms));
        setsockopt(client, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&timeout_ms), sizeof(timeout_ms));

        std::string buf;
        buf.reserve(4096);
        char chunk[4096];
        size_t header_end = std::string::npos;
        while (buf.size() < 65536) {
            int n = ::recv(client, chunk, sizeof(chunk), 0);
            if (n <= 0) break;
            buf.append(chunk, static_cast<size_t>(n));
            header_end = buf.find("\r\n\r\n");
            if (header_end != std::string::npos) break;
        }
        if (header_end == std::string::npos) {
            closesocket(client);
            return;
        }

        std::string_view head(buf.data(), header_end);
        size_t first_eol = head.find("\r\n");
        std::string_view req_line = (first_eol == std::string_view::npos) ? head : head.substr(0, first_eol);
        size_t sp1 = req_line.find(' ');
        size_t sp2 = (sp1 == std::string_view::npos) ? std::string_view::npos : req_line.find(' ', sp1 + 1);
        if (sp1 == std::string_view::npos || sp2 == std::string_view::npos) {
            send_simple_status(client, 400);
            closesocket(client);
            return;
        }
        std::string method(req_line.substr(0, sp1));
        std::string raw_target(req_line.substr(sp1 + 1, sp2 - sp1 - 1));

        std::vector<std::pair<std::string, std::string>> headers;
        if (first_eol != std::string_view::npos) {
            size_t pos = first_eol + 2;
            while (pos < head.size()) {
                size_t eol = head.find("\r\n", pos);
                std::string_view line = (eol == std::string_view::npos) ? head.substr(pos) : head.substr(pos, eol - pos);
                size_t colon = line.find(':');
                if (colon != std::string_view::npos) {
                    std::string k = kaiwu::base::to_lower_ascii(kaiwu::base::trim_ascii(line.substr(0, colon)));
                    std::string v = kaiwu::base::trim_ascii(line.substr(colon + 1));
                    headers.emplace_back(std::move(k), std::move(v));
                }
                if (eol == std::string_view::npos) break;
                pos = eol + 2;
            }
        }

        auto reject_forbidden = [&]() {
            blocked.fetch_add(1, std::memory_order_relaxed);
            send_simple_status(client, 403, {{"Connection", "close"}});
            closesocket(client);
        };

        // Host header: must appear exactly once and match exact local host:port.
        int host_count = 0;
        std::string host_val;
        bool upgrade = false;
        std::optional<std::string> range_hdr;
        for (const auto& [k, v] : headers) {
            if (k == "host") {
                ++host_count;
                host_val = v;
            } else if (k == "upgrade") {
                upgrade = true;
            } else if (k == "connection") {
                auto parts = kaiwu::base::split_string(v, ',');
                for (const auto& part : parts) {
                    if (kaiwu::base::to_lower_ascii(kaiwu::base::trim_ascii(part)) == "upgrade") {
                        upgrade = true;
                    }
                }
            } else if (k == "range" && !range_hdr.has_value()) {
                range_hdr = v;
            }
        }

        bool local_host = (host_count == 1 && host_val == host);
        bool has_scheme_or_authority = raw_target.find("://") != std::string::npos ||
            (!raw_target.empty() && raw_target[0] != '/');
        std::string_view target_path = raw_target;
        size_t qpos = target_path.find('?');
        if (qpos != std::string_view::npos) {
            target_path = target_path.substr(0, qpos);
        }

        if (!local_host ||
            method == "CONNECT" ||
            upgrade ||
            has_scheme_or_authority ||
            target_path.empty() ||
            target_path[0] != '/' ||
            (target_path.size() >= 2 && target_path[1] == '/')) {
            reject_forbidden();
            return;
        }

        if (method != "GET" && method != "HEAD") {
            send_simple_status(client, 405, {{"Allow", "GET, HEAD"}});
            closesocket(client);
            return;
        }

        std::filesystem::path resolved;
        int loc_status = locate_file(root_path, canonical_root, target_path, resolved);
        if (loc_status == 403) {
            reject_forbidden();
            return;
        }
        if (loc_status != 200) {
            send_simple_status(client, loc_status);
            closesocket(client);
            return;
        }

        // Open file handle and verify final path on the live handle to prevent TOCTOU symlink swaps.
        HANDLE hFile = CreateFileW(
            resolved.c_str(),
            GENERIC_READ,
            FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
            nullptr,
            OPEN_EXISTING,
            FILE_ATTRIBUTE_NORMAL,
            nullptr);
        if (hFile == INVALID_HANDLE_VALUE) {
            DWORD err = GetLastError();
            if (err == ERROR_ACCESS_DENIED) {
                reject_forbidden();
            } else if (err == ERROR_FILE_NOT_FOUND || err == ERROR_PATH_NOT_FOUND) {
                send_simple_status(client, 404);
                closesocket(client);
            } else {
                send_simple_status(client, 500);
                closesocket(client);
            }
            return;
        }

        std::wstring final_name(32768, L'\0');
        DWORD written = GetFinalPathNameByHandleW(
            hFile, final_name.data(), static_cast<DWORD>(final_name.size()), VOLUME_NAME_DOS);
        if (written == 0 || written >= final_name.size()) {
            CloseHandle(hFile);
            reject_forbidden();
            return;
        }
        final_name.resize(written);
        if (!wpath_starts_with(final_name, canonical_root)) {
            CloseHandle(hFile);
            reject_forbidden();
            return;
        }

        BY_HANDLE_FILE_INFORMATION fi{};
        if (!GetFileInformationByHandle(hFile, &fi) || (fi.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) != 0) {
            CloseHandle(hFile);
            send_simple_status(client, 404);
            closesocket(client);
            return;
        }
        uint64_t size = (static_cast<uint64_t>(fi.nFileSizeHigh) << 32) | fi.nFileSizeLow;

        int status = 200;
        uint64_t start = 0;
        uint64_t length = size;
        if (range_hdr.has_value()) {
            auto parsed_range = parse_byte_range(*range_hdr, size);
            if (!parsed_range) {
                CloseHandle(hFile);
                send_simple_status(client, 416, {{"Content-Range", "bytes */" + std::to_string(size)}});
                closesocket(client);
                return;
            }
            status = 206;
            start = parsed_range->first;
            length = parsed_range->second - parsed_range->first + 1;
        }

        std::string resp = "HTTP/1.1 " + std::to_string(status) + " " +
            kaiwu::base::http_status_reason(status) + "\r\n";
        resp += "Content-Type: " + artifact_content_type(resolved) + "\r\n";
        resp += "Content-Length: " + std::to_string(length) + "\r\n";
        resp += "Cache-Control: no-store\r\n";
        resp += "X-Content-Type-Options: nosniff\r\n";
        resp += "Accept-Ranges: bytes\r\n";
        if (status == 206) {
            resp += "Content-Range: bytes " + std::to_string(start) + "-" +
                std::to_string(start + length - 1) + "/" + std::to_string(size) + "\r\n";
        }
        resp += "Connection: close\r\n\r\n";

        bool ok = send_all(client, resp);
        if (ok && method != "HEAD" && length > 0) {
            LARGE_INTEGER li{};
            li.QuadPart = static_cast<LONGLONG>(start);
            if (SetFilePointerEx(hFile, li, nullptr, FILE_BEGIN)) {
                uint64_t remaining = length;
                std::vector<char> io_buf(65536);
                while (remaining > 0) {
                    DWORD to_read = static_cast<DWORD>((std::min<uint64_t>)(remaining, io_buf.size()));
                    DWORD got = 0;
                    if (!ReadFile(hFile, io_buf.data(), to_read, &got, nullptr) || got == 0) {
                        break;
                    }
                    if (!send_all(client, io_buf.data(), got)) break;
                    remaining -= got;
                }
            }
        }
        CloseHandle(hFile);
        closesocket(client);
    }

    void accept_loop() {
        while (!stopping.load(std::memory_order_acquire)) {
            sockaddr_in addr{};
            int addrlen = sizeof(addr);
            SOCKET client = ::accept(listen_sock, reinterpret_cast<sockaddr*>(&addr), &addrlen);
            if (client == INVALID_SOCKET) {
                if (stopping.load(std::memory_order_acquire)) break;
                continue;
            }
            {
                std::lock_guard<std::mutex> lock(threads_mutex);
                if (stopping.load(std::memory_order_acquire)) {
                    closesocket(client);
                    break;
                }
                ++in_flight;
            }
            std::thread([this, client]() {
                struct InFlightGuard {
                    Impl* self;
                    ~InFlightGuard() {
                        std::lock_guard<std::mutex> lock(self->threads_mutex);
                        if (--self->in_flight == 0) {
                            self->threads_cv.notify_all();
                        }
                    }
                } guard{this};
                handle_client(client);
            }).detach();
        }
    }

    void stop() {
        {
            std::lock_guard<std::mutex> lock(threads_mutex);
            if (stopping.exchange(true, std::memory_order_acq_rel)) {
                return;
            }
            if (listen_sock != INVALID_SOCKET) {
                closesocket(listen_sock);
                listen_sock = INVALID_SOCKET;
            }
        }
        if (accept_thread.joinable()) {
            accept_thread.join();
        }
        std::unique_lock<std::mutex> lock(threads_mutex);
        threads_cv.wait(lock, [this]() { return in_flight == 0; });
    }

    ~Impl() { stop(); }
};

LoopbackArtifactServer::LoopbackArtifactServer(std::unique_ptr<Impl> impl)
    : impl_(std::move(impl)) {}

LoopbackArtifactServer::~LoopbackArtifactServer() = default;
LoopbackArtifactServer::LoopbackArtifactServer(LoopbackArtifactServer&&) noexcept = default;
LoopbackArtifactServer& LoopbackArtifactServer::operator=(LoopbackArtifactServer&&) noexcept = default;

LoopbackArtifactServer LoopbackArtifactServer::start(const std::filesystem::path& artifact_dir) {
    ensure_wsa();

    int canon_status = 500;
    std::string canon_err;
    std::wstring canonical_root = canonical_win32_path(artifact_dir, &canon_status, &canon_err);
    if (canonical_root.empty()) {
        throw VerifierError::path_io(artifact_dir, canon_err.empty() ? "cannot canonicalize artifact dir" : canon_err);
    }
    std::filesystem::path root_path(canonical_root);
    std::filesystem::path index_resolved;
    int idx_status = locate_file(root_path, canonical_root, "/index.html", index_resolved);
    if (idx_status != 200) {
        auto idx_u8 = kaiwu::base::path_to_utf8(root_path / L"index.html");
        throw VerifierError::artifact("Cannot serve " + idx_u8 + " (" + std::to_string(idx_status) + ")");
    }

    SOCKET s = ::socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (s == INVALID_SOCKET) {
        throw VerifierError::io("socket() failed: " + std::to_string(WSAGetLastError()));
    }
    BOOL reuse = TRUE;
    setsockopt(s, SOL_SOCKET, SO_REUSEADDR, reinterpret_cast<const char*>(&reuse), sizeof(reuse));

    sockaddr_in sin{};
    sin.sin_family = AF_INET;
    sin.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    sin.sin_port = 0;
    if (::bind(s, reinterpret_cast<sockaddr*>(&sin), sizeof(sin)) != 0) {
        int err = WSAGetLastError();
        closesocket(s);
        throw VerifierError::io("bind() failed: " + std::to_string(err));
    }
    if (::listen(s, SOMAXCONN) != 0) {
        int err = WSAGetLastError();
        closesocket(s);
        throw VerifierError::io("listen() failed: " + std::to_string(err));
    }
    sockaddr_in bound{};
    int bound_len = sizeof(bound);
    if (::getsockname(s, reinterpret_cast<sockaddr*>(&bound), &bound_len) != 0) {
        int err = WSAGetLastError();
        closesocket(s);
        throw VerifierError::io("getsockname() failed: " + std::to_string(err));
    }
    uint16_t port = ntohs(bound.sin_port);

    auto impl = std::make_unique<Impl>();
    impl->root_path = std::move(root_path);
    impl->canonical_root = std::move(canonical_root);
    impl->port = port;
    impl->host = "127.0.0.1:" + std::to_string(port);
    impl->origin = "http://" + impl->host;
    impl->listen_sock = s;
    impl->accept_thread = std::thread([ptr = impl.get()]() { ptr->accept_loop(); });
    return LoopbackArtifactServer(std::move(impl));
}

const std::string& LoopbackArtifactServer::origin() const noexcept {
    return impl_->origin;
}

const std::string& LoopbackArtifactServer::host() const noexcept {
    return impl_->host;
}

uint16_t LoopbackArtifactServer::port() const noexcept {
    return impl_->port;
}

uint64_t LoopbackArtifactServer::blocked_requests() const noexcept {
    return impl_->blocked.load(std::memory_order_relaxed);
}

void LoopbackArtifactServer::stop() {
    if (impl_) impl_->stop();
}

} // namespace kaiwu::verifier
