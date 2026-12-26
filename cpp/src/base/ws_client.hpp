#pragma once

#include <cstddef>
#include <cstdint>
#include <memory>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::base {

enum class WsOpcode : uint8_t {
    Continuation = 0x0,
    Text = 0x1,
    Binary = 0x2,
    Close = 0x8,
    Ping = 0x9,
    Pong = 0xA,
};

struct WsMessage {
    WsOpcode opcode = WsOpcode::Text;
    std::string payload;
    uint16_t close_code = 0;
};

struct WsConnectOptions {
    int connect_timeout_ms = 10000;
    int read_timeout_ms = 30000;
    int write_timeout_ms = 10000;
    size_t max_message_bytes = 64 * 1024 * 1024;
    std::vector<std::pair<std::string, std::string>> extra_headers;
};

// RFC 6455 Sec-WebSocket-Accept derivation: Base64(SHA-1(key + GUID)).
std::string ws_compute_accept_key(std::string_view sec_websocket_key);

// Native Winsock2 RFC 6455 WebSocket client (ws://) with masked frames,
// automatic Ping->Pong replies, fragmented message reassembly, and timeouts.
class WsClient {
public:
    WsClient();
    ~WsClient();

    WsClient(const WsClient&) = delete;
    WsClient& operator=(const WsClient&) = delete;
    WsClient(WsClient&&) noexcept;
    WsClient& operator=(WsClient&&) noexcept;

    bool connect(
        std::string_view ws_url,
        WsConnectOptions opts = {},
        std::string* error_out = nullptr);
    bool is_open() const noexcept;

    bool send_text(std::string_view text, std::string* error_out = nullptr);
    bool send_binary(const uint8_t* data, size_t len, std::string* error_out = nullptr);
    bool send_ping(std::string_view payload = {}, std::string* error_out = nullptr);
    bool send_pong(std::string_view payload = {}, std::string* error_out = nullptr);

    // Receives next complete Text, Binary, or Close message (Ping frames are answered automatically).
    // timeout_ms < 0 uses the default read_timeout_ms from WsConnectOptions; 0 polls immediately.
    bool receive(WsMessage& out, int timeout_ms = -1, std::string* error_out = nullptr);

    void close(uint16_t code = 1000, std::string_view reason = {});

private:
    struct Impl;
    std::unique_ptr<Impl> impl_;
};

} // namespace kaiwu::base
