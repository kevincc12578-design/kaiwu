#include "cli/prerender.hpp"

#include <chrono>
#include <condition_variable>
#include <mutex>
#include <optional>
#include <stdexcept>

#include "base/crypto.hpp"
#include "base/http_server.hpp"
#include "cli/http_client.hpp"
#include "verifier/chromium.hpp"

namespace kaiwu::cli::prerender {

namespace {

constexpr auto kDeadline = std::chrono::seconds(20);
constexpr std::string_view kRootMount = "<div id=\"root\"></div>";

struct CaptureState {
    std::string html;
    std::string host;
    std::mutex mu;
    std::condition_variable cv;
    std::optional<std::string> markup;
};

bool check_local_host(const base::HttpRequest& req, std::string_view expected_host) {
    auto h = req.header("host");
    return h.has_value() && *h == expected_host;
}

} // namespace

std::string render(std::string_view html) {
    auto mount_pos = html.find(kRootMount);
    if (mount_pos == std::string_view::npos) {
        throw std::runtime_error("compiler output is missing its prerender mount");
    }
    std::string_view before = html.substr(0, mount_pos);
    std::string_view after = html.substr(mount_pos + kRootMount.size());

    auto body_end = html.rfind("</body>");
    if (body_end == std::string_view::npos) {
        throw std::runtime_error("compiler output is missing its closing body tag");
    }

    auto executable = verifier::discover_chromium_executable(std::nullopt);

    base::HttpServerOptions srv_opts;
    srv_opts.bind_host = "127.0.0.1";
    srv_opts.port = 0;
    srv_opts.max_body_bytes = 16 * 1024 * 1024;
    srv_opts.add_default_security_headers = false;

    base::HttpServer server(srv_opts);
    std::string key = base::uuid_v4();
    std::string capture_path = "/capture/" + key;

    std::string script =
        "<script>\n"
        "  (() => {\n"
        "    const root = document.getElementById('root');\n"
        "    const collect = () => {\n"
        "      if (!root || !root.firstElementChild) return;\n"
        "      observer.disconnect();\n"
        "      setTimeout(() => fetch('" + capture_path + "', { method: 'POST', body: root.innerHTML }), 0);\n"
        "    };\n"
        "    const observer = new MutationObserver(collect);\n"
        "    observer.observe(root, { childList: true });\n"
        "    collect();\n"
        "  })();\n"
        "</script>";

    std::string doc_html(html);
    doc_html.insert(body_end, script);

    auto state = std::make_shared<CaptureState>();
    state->html = std::move(doc_html);

    server.get("/", [state](const base::HttpRequest& req) -> base::HttpResponse {
        if (!check_local_host(req, state->host)) {
            return base::HttpResponse::empty(403);
        }
        return base::HttpResponse::html(200, state->html);
    });

    server.post(capture_path, [state](const base::HttpRequest& req) -> base::HttpResponse {
        if (!check_local_host(req, state->host)) {
            return base::HttpResponse::empty(403);
        }
        if (req.body.empty()) {
            return base::HttpResponse::empty(400);
        }
        {
            std::lock_guard<std::mutex> lk(state->mu);
            if (!state->markup.has_value()) {
                state->markup = req.body;
            }
        }
        state->cv.notify_all();
        return base::HttpResponse::empty(204);
    });

    std::string start_err;
    if (!server.start(&start_err)) {
        throw std::runtime_error("Could not start prerender server: " + start_err);
    }

    state->host = "127.0.0.1:" + std::to_string(server.port());
    std::string origin = "http://" + state->host;

    struct ServerStopGuard {
        base::HttpServer& srv;
        ~ServerStopGuard() { srv.stop(); }
    } stop_guard{server};

    auto browser = verifier::BrowserProcess::launch(executable, origin, state->host, 8000);
    uint16_t debug_port = browser.endpoint().port;
    if (debug_port == 0) {
        browser.shutdown();
        throw std::runtime_error("Chromium omitted its DevTools port");
    }

    auto open_resp = loopback_http_request(
        debug_port, "PUT", "/json/new?" + origin + "/", std::nullopt, "", 8000);
    if (!open_resp.is_success()) {
        browser.shutdown();
        throw std::runtime_error(
            "Chromium could not open the prerender page: " +
            std::to_string(open_resp.status) + " " + open_resp.body + " " + open_resp.error);
    }

    std::optional<std::string> captured;
    {
        std::unique_lock<std::mutex> lk(state->mu);
        state->cv.wait_for(lk, kDeadline, [&]() { return state->markup.has_value(); });
        captured = state->markup;
    }

    browser.shutdown();

    if (!captured.has_value()) {
        throw std::runtime_error("Chromium prerender timed out");
    }

    std::string result;
    result.reserve(before.size() + 21 + captured->size() + kRootMount.size() + after.size());
    result.append(before);
    result.append("<noscript>");
    result.append(*captured);
    result.append("</noscript>");
    result.append(kRootMount);
    result.append(after);
    return result;
}

} // namespace kaiwu::cli::prerender
