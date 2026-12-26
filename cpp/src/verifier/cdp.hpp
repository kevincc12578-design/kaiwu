#pragma once

#include "base/json.hpp"
#include "base/ws_client.hpp"
#include "contracts/witness.hpp"
#include "verifier/chromium.hpp"

#include <chrono>
#include <cstdint>
#include <map>
#include <optional>
#include <set>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::verifier {

struct Breakpoint {
    kaiwu::contracts::Viewport name;
    uint32_t width;
    uint32_t height;
};

inline constexpr Breakpoint kViewports[3] = {
    {kaiwu::contracts::Viewport::Desktop, 1440, 900},
    {kaiwu::contracts::Viewport::Tablet, 768, 1024},
    {kaiwu::contracts::Viewport::Mobile, 390, 844},
};

// Returns the browser-probe.js source injected via Page.addScriptToEvaluateOnNewDocument.
// Loaded from embedded byte array (synchronized with cpp/assets/browser-probe.js).
const std::string& browser_probe_js();

class Cdp {
public:
    static Cdp connect(
        const DevToolsEndpoint& endpoint,
        std::string_view origin,
        std::string_view host,
        std::chrono::steady_clock::time_point deadline);

    Cdp(const Cdp&) = delete;
    Cdp& operator=(const Cdp&) = delete;
    Cdp(Cdp&&) noexcept = default;
    Cdp& operator=(Cdp&&) noexcept = default;
    ~Cdp() = default;

    std::string chromium_version();

    kaiwu::base::Json call(std::string_view method, const kaiwu::base::Json& params);
    kaiwu::base::Json eval_js(std::string_view expression, bool await_promise = true);
    kaiwu::base::Json js(std::string_view function_src, const kaiwu::base::Json& args_array);
    kaiwu::base::Json probe(std::string_view method, const kaiwu::base::Json& args_array);

    void resize(Breakpoint viewport);
    void reload();
    void frames(uint8_t count);
    void settle(uint32_t animation_budget_ms);
    void reduced_motion(bool enabled);
    std::vector<uint8_t> screenshot(const std::optional<kaiwu::base::Json>& clip = std::nullopt);

    void close();

    std::vector<std::string> console_errors;
    std::set<std::string> external_requests_blocked;

private:
    struct DocumentLoad {
        bool complete = false;
        std::optional<std::pair<std::string, uint64_t>> response;
    };

    Cdp() = default;

    int remaining_ms(
        std::chrono::steady_clock::time_point limit,
        std::string_view phase) const;

    kaiwu::base::Json call_on(
        const std::optional<std::string>& session,
        std::string_view method,
        const kaiwu::base::Json& params,
        std::chrono::steady_clock::time_point limit);

    uint64_t send_cmd(
        const std::optional<std::string>& session,
        std::string_view method,
        const kaiwu::base::Json& params);

    void send_internal(
        std::string_view session,
        std::string_view method,
        const kaiwu::base::Json& params);

    std::optional<kaiwu::base::Json> receive_one(
        std::chrono::steady_clock::time_point limit,
        std::string_view phase);

    void on_event(const kaiwu::base::Json& packet);
    void initialize_target(std::string_view session, std::string_view kind);
    void record_blocked(const kaiwu::base::Json* url_val, bool websocket);
    bool artifact_url(std::string_view url) const;
    bool allowed_request(std::string_view url) const;

    kaiwu::base::WsClient socket_;
    std::string page_session_;
    std::string origin_;
    std::string host_;
    std::chrono::steady_clock::time_point deadline_{};
    uint64_t next_id_ = 0;
    // targetId -> (sessionId, type)
    std::map<std::string, std::pair<std::string, std::string>> sessions_;
    // cmdId -> (method, sessionId)
    std::map<uint64_t, std::pair<std::string, std::string>> internal_;
    std::map<std::string, DocumentLoad> documents_;
};

} // namespace kaiwu::verifier
