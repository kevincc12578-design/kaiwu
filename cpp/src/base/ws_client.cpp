#include "base/ws_client.hpp"

#include <winsock2.h>
#include <ws2tcpip.h>

#include <algorithm>
#include <chrono>
#include <cstring>

#include "base/crypto.hpp"
#include "base/fs_util.hpp"

namespace kaiwu::base {

namespace {

struct WsaInit {
    WsaInit() {
        WSADATA wsa{};
        WSAStartup(MAKEWORD(2, 2), &wsa);
    }
    ~WsaInit() { WSACleanup(); }
};

void ensure_wsa() {
    static WsaInit instance;
    (void)instance;
}

void set_err(std::string* out, std::string msg) {
    if (out) *out = std::move(msg);
}

struct ParsedWsUrl {
    std::string host;
    uint16_t port = 80;
    std::string target;
};

bool parse_ws_url(std::string_view url, ParsedWsUrl& out, std::string* error_out) {
    if (starts_with(url, "wss://")) {
        set_err(error_out, "wss:// TLS is not supported by native ws_client (use ws://)");
        return false;
    }
    if (!starts_with(url, "ws://")) {
        set_err(error_out, "WebSocket URL must start with ws://");
        return false;
    }
    std::string_view rest = url.substr(5);
    size_t slash = rest.find('/');
    std::string_view authority = (slash == std::string_view::npos) ? rest : rest.substr(0, slash);
    out.target = (slash == std::string_view::npos) ? "/" : std::string(rest.substr(slash));

    if (authority.empty()) {
        set_err(error_out, "Empty host in WebSocket URL");
        return false;
    }
    if (authority.front() == '[') {
        // IPv6 literal [::1]:port
        size_t close_br = authority.find(']');
        if (close_br == std::string_view::npos) {
            set_err(error_out, "Malformed IPv6 host in WebSocket URL");
            return false;
        }
        out.host = std::string(authority.substr(1, close_br - 1));
        if (close_br + 1 < authority.size() && authority[close_br + 1] == ':') {
            int p = std::atoi(std::string(authority.substr(close_br + 2)).c_str());
            if (p <= 0 || p > 65535) {
                set_err(error_out, "Invalid port in WebSocket URL");
                return false;
            }
            out.port = static_cast<uint16_t>(p);
        }
    } else {
        size_t colon = authority.rfind(':');
        if (colon != std::string_view::npos) {
            out.host = std::string(authority.substr(0, colon));
            int p = std::atoi(std::string(authority.substr(colon + 1)).c_str());
            if (p <= 0 || p > 65535) {
                set_err(error_out, "Invalid port in WebSocket URL");
                return false;
            }
            out.port = static_cast<uint16_t>(p);
        } else {
            out.host = std::string(authority);
        }
    }
    return true;
}

bool connect_tcp_with_timeout(
    const std::string& host,
    uint16_t port,
    int timeout_ms,
    SOCKET& out_sock,
    std::string* error_out) {
    ensure_wsa();
    addrinfo hints{};
    hints.ai_family = AF_UNSPEC;
    hints.ai_socktype = SOCK_STREAM;
    hints.ai_protocol = IPPROTO_TCP;

    addrinfo* result = nullptr;
    std::string port_str = std::to_string(port);
    int rc = getaddrinfo(host.c_str(), port_str.c_str(), &hints, &result);
    if (rc != 0 || result == nullptr) {
        set_err(error_out, "DNS/getaddrinfo failed for " + host + ":" + port_str);
        return false;
    }

    SOCKET sock = INVALID_SOCKET;
    int last_wsa = 0;
    for (addrinfo* ptr = result; ptr != nullptr; ptr = ptr->ai_next) {
        sock = socket(ptr->ai_family, ptr->ai_socktype, ptr->ai_protocol);
        if (sock == INVALID_SOCKET) {
            last_wsa = WSAGetLastError();
            continue;
        }
        int nodelay = 1;
        setsockopt(sock, IPPROTO_TCP, TCP_NODELAY, reinterpret_cast<const char*>(&nodelay), sizeof(nodelay));

        u_long nonblock = 1;
        ioctlsocket(sock, FIONBIO, &nonblock);

        int cr = connect(sock, ptr->ai_addr, static_cast<int>(ptr->ai_addrlen));
        bool connected = (cr == 0);
        if (!connected) {
            int err = WSAGetLastError();
            if (err == WSAEWOULDBLOCK || err == WSAEINPROGRESS) {
                fd_set wfds, efds;
                FD_ZERO(&wfds);
                FD_ZERO(&efds);
                FD_SET(sock, &wfds);
                FD_SET(sock, &efds);
                timeval tv{};
                int tms = timeout_ms > 0 ? timeout_ms : 10000;
                tv.tv_sec = tms / 1000;
                tv.tv_usec = (tms % 1000) * 1000;
                int sel = select(0, nullptr, &wfds, &efds, &tv);
                if (sel > 0 && FD_ISSET(sock, &wfds)) {
                    int so_err = 0;
                    int len = sizeof(so_err);
                    getsockopt(sock, SOL_SOCKET, SO_ERROR, reinterpret_cast<char*>(&so_err), &len);
                    if (so_err == 0) {
                        connected = true;
                    } else {
                        last_wsa = so_err;
                    }
                } else {
                    last_wsa = WSAETIMEDOUT;
                }
            } else {
                last_wsa = err;
            }
        }

        u_long blocking = 0;
        ioctlsocket(sock, FIONBIO, &blocking);

        if (connected) {
            break;
        }
        closesocket(sock);
        sock = INVALID_SOCKET;
    }
    freeaddrinfo(result);

    if (sock == INVALID_SOCKET) {
        set_err(error_out, "TCP connect failed to " + host + ":" + port_str + " (WSA " + std::to_string(last_wsa) + ")");
        return false;
    }
    out_sock = sock;
    return true;
}

} // namespace

std::string ws_compute_accept_key(std::string_view sec_websocket_key) {
    static constexpr std::string_view kGuid = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    std::string combined;
    combined.reserve(sec_websocket_key.size() + kGuid.size());
    combined.append(sec_websocket_key);
    combined.append(kGuid);
    auto digest = sha1(combined);
    return base64_encode(digest.data(), digest.size());
}

struct WsClient::Impl {
    SOCKET sock = INVALID_SOCKET;
    bool open = false;
    WsConnectOptions opts;
    std::string recv_buf;
    size_t recv_off = 0;

    void reset_socket() {
        open = false;
        if (sock != INVALID_SOCKET) {
            closesocket(sock);
            sock = INVALID_SOCKET;
        }
        recv_buf.clear();
        recv_off = 0;
    }

    ~Impl() { reset_socket(); }

    size_t buffered_size() const { return recv_buf.size() - recv_off; }

    void compact_buffer() {
        if (recv_off > 0) {
            if (recv_off == recv_buf.size()) {
                recv_buf.clear();
            } else if (recv_off >= 4096) {
                recv_buf.erase(0, recv_off);
            }
            if (recv_buf.empty() || recv_off >= 4096) recv_off = 0;
        }
    }

    bool send_all(const uint8_t* data, size_t len, std::string* error_out) {
        size_t sent = 0;
        while (sent < len) {
            int chunk = static_cast<int>(std::min<size_t>(len - sent, 65536));
            int n = send(sock, reinterpret_cast<const char*>(data + sent), chunk, 0);
            if (n <= 0) {
                open = false;
                set_err(error_out, "WebSocket send failed (WSA " + std::to_string(WSAGetLastError()) + ")");
                return false;
            }
            sent += static_cast<size_t>(n);
        }
        return true;
    }

    bool fill_more(std::chrono::steady_clock::time_point deadline, bool has_deadline, std::string* error_out) {
        fd_set rfds;
        FD_ZERO(&rfds);
        FD_SET(sock, &rfds);
        timeval tv{};
        timeval* tv_ptr = nullptr;
        if (has_deadline) {
            auto now = std::chrono::steady_clock::now();
            if (now >= deadline) {
                set_err(error_out, "WebSocket read timed out");
                return false;
            }
            auto rem_ms = std::chrono::duration_cast<std::chrono::milliseconds>(deadline - now).count();
            tv.tv_sec = static_cast<long>(rem_ms / 1000);
            tv.tv_usec = static_cast<long>((rem_ms % 1000) * 1000);
            tv_ptr = &tv;
        }
        int sel = select(0, &rfds, nullptr, nullptr, tv_ptr);
        if (sel == 0) {
            set_err(error_out, "WebSocket read timed out");
            return false;
        }
        if (sel < 0) {
            open = false;
            set_err(error_out, "WebSocket select failed (WSA " + std::to_string(WSAGetLastError()) + ")");
            return false;
        }
        char tmp[16384];
        int n = recv(sock, tmp, sizeof(tmp), 0);
        if (n <= 0) {
            open = false;
            set_err(error_out, n == 0 ? "WebSocket connection closed by peer"
                                      : "WebSocket recv failed (WSA " + std::to_string(WSAGetLastError()) + ")");
            return false;
        }
        recv_buf.append(tmp, static_cast<size_t>(n));
        return true;
    }

    bool read_exact(
        uint8_t* dst,
        size_t need,
        std::chrono::steady_clock::time_point deadline,
        bool has_deadline,
        std::string* error_out) {
        while (buffered_size() < need) {
            if (!fill_more(deadline, has_deadline, error_out)) return false;
        }
        std::memcpy(dst, recv_buf.data() + recv_off, need);
        recv_off += need;
        compact_buffer();
        return true;
    }

    bool send_frame(WsOpcode op, const uint8_t* payload, size_t len, std::string* error_out) {
        if (!open || sock == INVALID_SOCKET) {
            set_err(error_out, "WebSocket is not open");
            return false;
        }
        std::vector<uint8_t> frame;
        frame.reserve(len + 14);
        frame.push_back(static_cast<uint8_t>(0x80u | static_cast<uint8_t>(op)));

        if (len <= 125) {
            frame.push_back(static_cast<uint8_t>(0x80u | len));
        } else if (len <= 65535) {
            frame.push_back(0x80u | 126u);
            frame.push_back(static_cast<uint8_t>((len >> 8) & 0xFF));
            frame.push_back(static_cast<uint8_t>(len & 0xFF));
        } else {
            frame.push_back(0x80u | 127u);
            uint64_t l64 = static_cast<uint64_t>(len);
            for (int shift = 56; shift >= 0; shift -= 8) {
                frame.push_back(static_cast<uint8_t>((l64 >> shift) & 0xFF));
            }
        }

        uint8_t mask[4]{};
        random_bytes(mask, sizeof(mask));
        frame.insert(frame.end(), mask, mask + 4);

        size_t payload_start = frame.size();
        frame.resize(payload_start + len);
        for (size_t i = 0; i < len; ++i) {
            frame[payload_start + i] = static_cast<uint8_t>(payload[i] ^ mask[i & 3]);
        }
        return send_all(frame.data(), frame.size(), error_out);
    }

    struct RawFrame {
        bool fin = false;
        WsOpcode opcode = WsOpcode::Continuation;
        std::string payload;
    };

    bool read_frame(
        RawFrame& frame,
        std::chrono::steady_clock::time_point deadline,
        bool has_deadline,
        std::string* error_out) {
        uint8_t hdr[2]{};
        if (!read_exact(hdr, 2, deadline, has_deadline, error_out)) return false;

        frame.fin = (hdr[0] & 0x80u) != 0;
        frame.opcode = static_cast<WsOpcode>(hdr[0] & 0x0Fu);
        bool masked = (hdr[1] & 0x80u) != 0;
        uint64_t payload_len = hdr[1] & 0x7Fu;

        if (payload_len == 126) {
            uint8_t ext[2]{};
            if (!read_exact(ext, 2, deadline, has_deadline, error_out)) return false;
            payload_len = (static_cast<uint64_t>(ext[0]) << 8) | ext[1];
        } else if (payload_len == 127) {
            uint8_t ext[8]{};
            if (!read_exact(ext, 8, deadline, has_deadline, error_out)) return false;
            payload_len = 0;
            for (int i = 0; i < 8; ++i) {
                payload_len = (payload_len << 8) | ext[i];
            }
        }

        if (payload_len > opts.max_message_bytes) {
            open = false;
            set_err(error_out, "WebSocket frame exceeds max_message_bytes");
            return false;
        }

        uint8_t mask[4]{};
        if (masked) {
            if (!read_exact(mask, 4, deadline, has_deadline, error_out)) return false;
        }

        frame.payload.resize(static_cast<size_t>(payload_len));
        if (payload_len > 0) {
            if (!read_exact(
                    reinterpret_cast<uint8_t*>(frame.payload.data()),
                    static_cast<size_t>(payload_len),
                    deadline,
                    has_deadline,
                    error_out)) {
                return false;
            }
            if (masked) {
                for (size_t i = 0; i < frame.payload.size(); ++i) {
                    frame.payload[i] = static_cast<char>(static_cast<uint8_t>(frame.payload[i]) ^ mask[i & 3]);
                }
            }
        }
        return true;
    }
};

WsClient::WsClient() : impl_(std::make_unique<Impl>()) {}
WsClient::~WsClient() { close(); }
WsClient::WsClient(WsClient&&) noexcept = default;
WsClient& WsClient::operator=(WsClient&&) noexcept = default;

bool WsClient::connect(std::string_view ws_url, WsConnectOptions opts, std::string* error_out) {
    if (!impl_) impl_ = std::make_unique<Impl>();
    impl_->reset_socket();
    impl_->opts = std::move(opts);

    ParsedWsUrl parsed;
    if (!parse_ws_url(ws_url, parsed, error_out)) return false;

    SOCKET sock = INVALID_SOCKET;
    if (!connect_tcp_with_timeout(parsed.host, parsed.port, impl_->opts.connect_timeout_ms, sock, error_out)) {
        return false;
    }
    impl_->sock = sock;

    DWORD snd_to = static_cast<DWORD>(std::max(1000, impl_->opts.write_timeout_ms));
    setsockopt(sock, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&snd_to), sizeof(snd_to));

    auto key_bytes = random_bytes(16);
    std::string ws_key = base64_encode(key_bytes);
    std::string expected_accept = ws_compute_accept_key(ws_key);

    std::string host_hdr = parsed.host;
    if (parsed.port != 80) host_hdr += ":" + std::to_string(parsed.port);

    std::string req;
    req += "GET " + parsed.target + " HTTP/1.1\r\n";
    req += "Host: " + host_hdr + "\r\n";
    req += "Upgrade: websocket\r\n";
    req += "Connection: Upgrade\r\n";
    req += "Sec-WebSocket-Key: " + ws_key + "\r\n";
    req += "Sec-WebSocket-Version: 13\r\n";
    for (const auto& [k, v] : impl_->opts.extra_headers) {
        req += k + ": " + v + "\r\n";
    }
    req += "\r\n";

    if (!impl_->send_all(reinterpret_cast<const uint8_t*>(req.data()), req.size(), error_out)) {
        impl_->reset_socket();
        return false;
    }

    // Read HTTP 101 handshake response headers (preserving any pipelined WS bytes in recv_buf).
    auto deadline = std::chrono::steady_clock::now() +
                    std::chrono::milliseconds(std::max(1000, impl_->opts.connect_timeout_ms));
    size_t hdr_end = std::string::npos;
    while (true) {
        hdr_end = impl_->recv_buf.find("\r\n\r\n", impl_->recv_off);
        if (hdr_end != std::string::npos) break;
        if (impl_->buffered_size() > 65536) {
            set_err(error_out, "WebSocket handshake response headers too large");
            impl_->reset_socket();
            return false;
        }
        if (!impl_->fill_more(deadline, true, error_out)) {
            impl_->reset_socket();
            return false;
        }
    }

    std::string header_block = impl_->recv_buf.substr(impl_->recv_off, hdr_end - impl_->recv_off);
    impl_->recv_off = hdr_end + 4;
    impl_->compact_buffer();

    auto lines = split_string(header_block, '\n');
    if (lines.empty()) {
        set_err(error_out, "Empty WebSocket handshake response");
        impl_->reset_socket();
        return false;
    }
    std::string status_line = trim_ascii(lines[0]);
    if (status_line.find(" 101") == std::string::npos) {
        set_err(error_out, "WebSocket handshake rejected: " + status_line);
        impl_->reset_socket();
        return false;
    }

    std::string actual_accept;
    for (size_t i = 1; i < lines.size(); ++i) {
        std::string line = trim_ascii(lines[i]);
        size_t colon = line.find(':');
        if (colon == std::string::npos) continue;
        std::string k = to_lower_ascii(trim_ascii(line.substr(0, colon)));
        std::string v = trim_ascii(line.substr(colon + 1));
        if (k == "sec-websocket-accept") {
            actual_accept = std::move(v);
        }
    }
    if (actual_accept != expected_accept) {
        set_err(error_out, "WebSocket Sec-WebSocket-Accept mismatch");
        impl_->reset_socket();
        return false;
    }

    impl_->open = true;
    return true;
}

bool WsClient::is_open() const noexcept {
    return impl_ && impl_->open && impl_->sock != INVALID_SOCKET;
}

bool WsClient::send_text(std::string_view text, std::string* error_out) {
    if (!impl_) return false;
    return impl_->send_frame(
        WsOpcode::Text, reinterpret_cast<const uint8_t*>(text.data()), text.size(), error_out);
}

bool WsClient::send_binary(const uint8_t* data, size_t len, std::string* error_out) {
    if (!impl_) return false;
    return impl_->send_frame(WsOpcode::Binary, data, len, error_out);
}

bool WsClient::send_ping(std::string_view payload, std::string* error_out) {
    if (!impl_) return false;
    return impl_->send_frame(
        WsOpcode::Ping, reinterpret_cast<const uint8_t*>(payload.data()), payload.size(), error_out);
}

bool WsClient::send_pong(std::string_view payload, std::string* error_out) {
    if (!impl_) return false;
    return impl_->send_frame(
        WsOpcode::Pong, reinterpret_cast<const uint8_t*>(payload.data()), payload.size(), error_out);
}

bool WsClient::receive(WsMessage& out, int timeout_ms, std::string* error_out) {
    if (!is_open()) {
        set_err(error_out, "WebSocket is not open");
        return false;
    }
    int effective_ms = (timeout_ms < 0) ? impl_->opts.read_timeout_ms : timeout_ms;
    bool has_deadline = (effective_ms >= 0);
    auto deadline = std::chrono::steady_clock::now() + std::chrono::milliseconds(std::max(0, effective_ms));

    bool assembling = false;
    WsOpcode message_opcode = WsOpcode::Text;
    std::string assembled;

    while (true) {
        Impl::RawFrame frame;
        if (!impl_->read_frame(frame, deadline, has_deadline, error_out)) {
            return false;
        }

        if (frame.opcode == WsOpcode::Ping) {
            std::string pong_err;
            impl_->send_frame(
                WsOpcode::Pong,
                reinterpret_cast<const uint8_t*>(frame.payload.data()),
                frame.payload.size(),
                &pong_err);
            continue;
        }
        if (frame.opcode == WsOpcode::Pong) {
            continue;
        }
        if (frame.opcode == WsOpcode::Close) {
            out.opcode = WsOpcode::Close;
            out.close_code = 1005;
            if (frame.payload.size() >= 2) {
                out.close_code = static_cast<uint16_t>(
                    (static_cast<uint8_t>(frame.payload[0]) << 8) |
                    static_cast<uint8_t>(frame.payload[1]));
                out.payload = frame.payload.substr(2);
            } else {
                out.payload.clear();
            }
            // Reply with close frame and close socket.
            uint8_t close_body[2] = {
                static_cast<uint8_t>((out.close_code >> 8) & 0xFF),
                static_cast<uint8_t>(out.close_code & 0xFF)};
            std::string ignore_err;
            impl_->send_frame(WsOpcode::Close, close_body, 2, &ignore_err);
            impl_->reset_socket();
            return true;
        }

        if (frame.opcode == WsOpcode::Text || frame.opcode == WsOpcode::Binary) {
            if (assembling) {
                set_err(error_out, "Unexpected new WebSocket data frame while fragmented message is in progress");
                impl_->reset_socket();
                return false;
            }
            if (frame.fin) {
                out.opcode = frame.opcode;
                out.payload = std::move(frame.payload);
                out.close_code = 0;
                return true;
            }
            assembling = true;
            message_opcode = frame.opcode;
            assembled = std::move(frame.payload);
        } else if (frame.opcode == WsOpcode::Continuation) {
            if (!assembling) {
                set_err(error_out, "Unexpected WebSocket continuation frame");
                impl_->reset_socket();
                return false;
            }
            if (assembled.size() + frame.payload.size() > impl_->opts.max_message_bytes) {
                set_err(error_out, "Reassembled WebSocket message exceeds max_message_bytes");
                impl_->reset_socket();
                return false;
            }
            assembled += frame.payload;
            if (frame.fin) {
                out.opcode = message_opcode;
                out.payload = std::move(assembled);
                out.close_code = 0;
                return true;
            }
        } else {
            set_err(error_out, "Unsupported WebSocket opcode");
            impl_->reset_socket();
            return false;
        }
    }
}

void WsClient::close(uint16_t code, std::string_view reason) {
    if (!impl_) return;
    if (impl_->open && impl_->sock != INVALID_SOCKET) {
        std::vector<uint8_t> body;
        body.reserve(2 + reason.size());
        body.push_back(static_cast<uint8_t>((code >> 8) & 0xFF));
        body.push_back(static_cast<uint8_t>(code & 0xFF));
        body.insert(body.end(), reason.begin(), reason.end());
        std::string ignore_err;
        impl_->send_frame(WsOpcode::Close, body.data(), body.size(), &ignore_err);
    }
    impl_->reset_socket();
}

} // namespace kaiwu::base
