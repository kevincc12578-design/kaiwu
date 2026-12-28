#include "verifier/cdp.hpp"
#include "verifier/artifact_server.hpp"
#include "verifier/error.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/json.hpp"

#include <algorithm>
#include <chrono>
#include <cstring>
#include <filesystem>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::verifier {
namespace {

using kaiwu::base::Json;

constexpr auto kStartupLimit = std::chrono::seconds(8);

std::string required_text(const Json& obj, std::string_view key) {
    if (!obj.is_object()) {
        throw VerifierError::cdp("Missing CDP field " + std::string(key));
    }
    const Json* v = obj.get(key);
    if (!v || !v->is_string() || v->as_string().empty()) {
        throw VerifierError::cdp("Missing CDP field " + std::string(key));
    }
    return v->as_string();
}

std::string exception_detail(const Json& details) {
    if (details.is_object()) {
        if (const Json* ex = details.get("exception"); ex && ex->is_object()) {
            if (const Json* desc = ex->get("description"); desc && desc->is_string()) {
                return desc->as_string();
            }
            if (const Json* val = ex->get("value"); val && val->is_string()) {
                return val->as_string();
            }
        }
        if (const Json* txt = details.get("text"); txt && txt->is_string()) {
            return txt->as_string();
        }
    }
    return "JavaScript exception";
}

Json auto_attach_params(Json filter_array) {
    filter_array.push_back(Json::object({{"exclude", true}}));
    return Json::object({
        {"autoAttach", true},
        {"waitForDebuggerOnStart", true},
        {"flatten", true},
        {"filter", std::move(filter_array)},
    });
}

constexpr const char* kDecodeGraphicJs = R"JS(async (encoded, mime, width, height) => {
  const bytes = Uint8Array.fromBase64(encoded);
  if (mime === 'image/svg+xml') {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text)) return { code: 'DENIED' };
    const doc = new DOMParser().parseFromString(text, mime);
    const svg = doc.documentElement;
    if (svg.localName !== 'svg' || doc.querySelector('parsererror')) return { code: 'INVALID_IMAGE' };
    const basic = new Set(['svg', 'g', 'defs', 'clipPath', 'mask', 'rect', 'circle', 'ellipse',
      'line', 'path', 'polygon', 'polyline', 'text', 'tspan', 'title', 'desc', 'image',
      'linearGradient', 'radialGradient', 'stop']);
    for (const el of doc.querySelectorAll('*')) {
      if (el.namespaceURI !== 'http://www.w3.org/2000/svg' || !basic.has(el.localName))
        return { code: 'DENIED' };
      for (const { localName: key, value } of el.attributes) {
        if (/^(on|base$|src$)/i.test(key) || /@import|\\|\/\*/i.test(value) ||
            /url\s*\(/i.test(value.replace(/url\(#[\w.-]+\)/gi, ''))) return { code: 'DENIED' };
        if (key === 'href' && !(el.localName === 'image' && /^data:image\/(png|jpeg);base64,/i.test(value)))
          return { code: 'DENIED' };
      }
      if (el.localName === 'image') {
        const href = el.href.baseVal;
        if (!/^data:image\/(png;base64,iVBORw0KGgo|jpeg;base64,\/9j\/)/i.test(href))
          return { code: 'INVALID_IMAGE' };
        const nested = new Image();
        nested.src = href;
        try { await nested.decode(); } catch { return { code: 'INVALID_IMAGE' }; }
      }
    }
  }
  const image = new Image();
  image.src = URL.createObjectURL(new Blob([bytes], { type: mime }));
  try {
    await image.decode();
    const w = image.naturalWidth, h = image.naturalHeight;
    if (width !== w || height !== h) return { code: 'SIZE_MISMATCH', width: w, height: h };
    const ctx = new OffscreenCanvas(w, h).getContext('2d');
    ctx.drawImage(image, 0, 0);
    const rgba = ctx.getImageData(0, 0, w, h).data;
    const digest = await crypto.subtle.digest('SHA-256', rgba);
    return { code: 'OK', width: w, height: h, rgbaHash: new Uint8Array(digest).toHex() };
  } catch {
    return { code: 'INVALID_IMAGE' };
  } finally {
    URL.revokeObjectURL(image.src);
  }
})JS";

} // namespace

Cdp Cdp::connect(
    const DevToolsEndpoint& endpoint,
    std::string_view origin,
    std::string_view host,
    std::chrono::steady_clock::time_point deadline) {
    Cdp conn;
    conn.origin_ = std::string(origin);
    conn.host_ = std::string(host);
    conn.deadline_ = deadline;

    auto now = std::chrono::steady_clock::now();
    auto startup_limit = (std::min)(now + kStartupLimit, deadline);
    int handshake_ms = conn.remaining_ms(startup_limit, "CDP WebSocket handshake");

    kaiwu::base::WsConnectOptions opts;
    opts.connect_timeout_ms = handshake_ms;
    opts.read_timeout_ms = handshake_ms;
    opts.write_timeout_ms = handshake_ms;
    opts.max_message_bytes = 64 * 1024 * 1024;

    std::string ws_err;
    if (!conn.socket_.connect(endpoint.url, opts, &ws_err)) {
        if (std::chrono::steady_clock::now() >= startup_limit) {
            throw VerifierError::timeout("CDP WebSocket handshake");
        }
        throw VerifierError::websocket(ws_err.empty() ? "CDP WebSocket handshake failed" : ws_err);
    }

    conn.call_on(
        std::nullopt,
        "Browser.setDownloadBehavior",
        Json::object({{"behavior", "deny"}}),
        deadline);

    conn.call_on(
        std::nullopt,
        "Target.setAutoAttach",
        auto_attach_params(Json::array({Json::object({{"type", "page"}})})),
        deadline);

    Json created = conn.call_on(
        std::nullopt,
        "Target.createTarget",
        Json::object({{"url", "about:blank"}}),
        deadline);
    std::string target_id = required_text(created, "targetId");

    auto attach_limit = (std::min)(std::chrono::steady_clock::now() + kStartupLimit, deadline);
    for (;;) {
        auto it = conn.sessions_.find(target_id);
        if (it != conn.sessions_.end()) {
            conn.page_session_ = it->second.first;
            break;
        }
        conn.receive_one(attach_limit, "CDP page attachment");
    }

    conn.call("Page.enable", Json::object({}));
    conn.call("Page.setLifecycleEventsEnabled", Json::object({{"enabled", true}}));
    conn.resize(kViewports[0]);
    return conn;
}

int Cdp::remaining_ms(
    std::chrono::steady_clock::time_point limit,
    std::string_view phase) const {
    auto now = std::chrono::steady_clock::now();
    if (now >= limit) {
        throw VerifierError::timeout(std::string(phase));
    }
    auto diff = std::chrono::duration_cast<std::chrono::milliseconds>(limit - now).count();
    if (diff <= 0) diff = 1;
    if (diff > 2147483647LL) diff = 2147483647LL;
    return static_cast<int>(diff);
}

std::string Cdp::chromium_version() {
    Json ver = call_on(std::nullopt, "Browser.getVersion", Json::object({}), deadline_);
    std::string product = required_text(ver, "product");
    size_t slash = product.find('/');
    return (slash == std::string::npos) ? product : product.substr(slash + 1);
}

Json Cdp::call(std::string_view method, const Json& params) {
    return call_on(page_session_, method, params, deadline_);
}

Json Cdp::call_on(
    const std::optional<std::string>& session,
    std::string_view method,
    const Json& params,
    std::chrono::steady_clock::time_point limit) {
    uint64_t id = send_cmd(session, method, params);
    for (;;) {
        auto resp = receive_one(limit, method);
        if (resp.has_value()) {
            const Json* rid = resp->get("id");
            if (rid && rid->try_uint64() == id) {
                if (const Json* err = resp->get("error")) {
                    throw VerifierError::cdp(
                        std::string(method) + ": " + kaiwu::base::dump_json(*err));
                }
                if (const Json* res = resp->get("result")) {
                    return *res;
                }
                return Json::object({});
            }
        }
    }
}

uint64_t Cdp::send_cmd(
    const std::optional<std::string>& session,
    std::string_view method,
    const Json& params) {
    ++next_id_;
    Json msg = Json::object({
        {"id", next_id_},
        {"method", std::string(method)},
        {"params", params},
    });
    if (session.has_value()) {
        msg["sessionId"] = *session;
    }
    std::string text = kaiwu::base::dump_json(msg);
    std::string err;
    if (!socket_.send_text(text, &err)) {
        throw VerifierError::websocket(err.empty() ? "CDP WebSocket send failed" : err);
    }
    return next_id_;
}

void Cdp::send_internal(
    std::string_view session,
    std::string_view method,
    const Json& params) {
    uint64_t id = send_cmd(std::string(session), method, params);
    internal_.emplace(id, std::make_pair(std::string(method), std::string(session)));
}

std::optional<Json> Cdp::receive_one(
    std::chrono::steady_clock::time_point limit,
    std::string_view phase) {
    int timeout_ms = remaining_ms(limit, phase);
    kaiwu::base::WsMessage msg;
    std::string err;
    if (!socket_.receive(msg, timeout_ms, &err)) {
        if (std::chrono::steady_clock::now() >= limit) {
            throw VerifierError::timeout(std::string(phase));
        }
        throw VerifierError::cdp(
            err.empty() ? "Chromium closed its DevTools WebSocket" : err);
    }
    if (msg.opcode == kaiwu::base::WsOpcode::Close) {
        throw VerifierError::cdp("Chromium closed its DevTools WebSocket");
    }
    if (msg.opcode != kaiwu::base::WsOpcode::Text) {
        return std::nullopt;
    }
    Json packet;
    try {
        packet = kaiwu::base::parse_canonical_json(msg.payload);
    } catch (const std::exception& ex) {
        throw VerifierError::json(ex.what());
    }
    if (const Json* id_val = packet.get("id"); id_val && id_val->try_uint64().has_value()) {
        uint64_t id = *id_val->try_uint64();
        auto it = internal_.find(id);
        if (it != internal_.end()) {
            std::string method = it->second.first;
            std::string session = it->second.second;
            internal_.erase(it);
            if (const Json* err_obj = packet.get("error")) {
                std::string message;
                if (const Json* m = err_obj->get("message"); m && m->is_string()) {
                    message = m->as_string();
                }
                std::string kind;
                bool active_session = false;
                for (const auto& [tid, pair] : sessions_) {
                    if (pair.first == session) {
                        active_session = true;
                        kind = pair.second;
                        break;
                    }
                }
                if (active_session &&
                    method != "Fetch.continueRequest" &&
                    method != "Fetch.failRequest" &&
                    message.find("Session with given id not found") == std::string::npos) {
                    throw VerifierError::cdp(
                        method + " on " + kind + " target: " + kaiwu::base::dump_json(*err_obj));
                }
            }
            return std::nullopt;
        }
        return packet;
    }
    on_event(packet);
    return std::nullopt;
}

void Cdp::on_event(const Json& packet) {
    const Json* params_ptr = packet.get("params");
    static const Json kEmptyObj = Json::object({});
    const Json& params = (params_ptr && params_ptr->is_object()) ? *params_ptr : kEmptyObj;
    std::string session = packet.contains("sessionId") ? packet.at("sessionId").string_or("") : "";
    std::string method = packet.contains("method") ? packet.at("method").string_or("") : "";

    if (method == "Target.attachedToTarget") {
        std::string new_session = required_text(params, "sessionId");
        const Json* target = params.get("targetInfo");
        if (!target || !target->is_object()) {
            throw VerifierError::cdp("Missing CDP field targetInfo");
        }
        std::string kind = required_text(*target, "type");
        std::string target_id = required_text(*target, "targetId");
        sessions_[target_id] = std::make_pair(new_session, kind);
        initialize_target(new_session, kind);
    } else if (method == "Target.detachedFromTarget") {
        std::string detached = required_text(params, "sessionId");
        for (auto it = sessions_.begin(); it != sessions_.end(); ) {
            if (it->second.first == detached) {
                it = sessions_.erase(it);
            } else {
                ++it;
            }
        }
    } else if (method == "Fetch.requestPaused") {
        const Json* req = params.get("request");
        if (!req || !req->is_object()) {
            throw VerifierError::cdp("Missing CDP field request");
        }
        std::string url = required_text(*req, "url");
        std::string request_id = required_text(params, "requestId");
        if (allowed_request(url)) {
            send_internal(session, "Fetch.continueRequest", Json::object({{"requestId", request_id}}));
        } else {
            external_requests_blocked.insert(url);
            send_internal(
                session,
                "Fetch.failRequest",
                Json::object({{"requestId", request_id}, {"errorReason", "BlockedByClient"}}));
        }
    } else if (method == "Network.requestWillBeSent") {
        if (const Json* req = params.get("request"); req && req->is_object()) {
            record_blocked(req->get("url"), false);
        }
    } else if (method == "Network.webSocketCreated") {
        record_blocked(params.get("url"), true);
    } else if (method == "Network.responseReceived" && session == page_session_) {
        const Json* type = params.get("type");
        if (type && type->is_string() && type->as_string() == "Document") {
            const Json* resp = params.get("response");
            const Json* loader = params.get("loaderId");
            if (resp && resp->is_object() && loader && loader->is_string()) {
                const Json* url = resp->get("url");
                const Json* status = resp->get("status");
                if (url && url->is_string() && status && status->try_uint64().has_value()) {
                    documents_[loader->as_string()].response =
                        std::make_pair(url->as_string(), *status->try_uint64());
                }
            }
        }
    } else if (method == "Page.lifecycleEvent" && session == page_session_) {
        const Json* name = params.get("name");
        const Json* loader = params.get("loaderId");
        if (name && name->is_string() && name->as_string() == "load" && loader && loader->is_string()) {
            documents_[loader->as_string()].complete = true;
        }
    } else if (method == "Runtime.consoleAPICalled") {
        const Json* type = params.get("type");
        if (type && type->is_string() && type->as_string() == "error") {
            std::string joined;
            if (const Json* args = params.get("args"); args && args->is_array()) {
                for (size_t i = 0; i < args->size(); ++i) {
                    if (i > 0) joined.push_back(' ');
                    const Json& arg = (*args)[i];
                    const Json* val = arg.get("value");
                    const Json* desc = arg.get("description");
                    if (val && val->is_string()) {
                        joined += val->as_string();
                    } else if (desc && desc->is_string()) {
                        joined += desc->as_string();
                    } else if (val) {
                        joined += kaiwu::base::dump_json(*val);
                    } else {
                        joined += "null";
                    }
                }
            }
            console_errors.push_back(std::move(joined));
        }
    } else if (method == "Runtime.exceptionThrown") {
        if (const Json* ex = params.get("exceptionDetails")) {
            console_errors.push_back(exception_detail(*ex));
        } else {
            console_errors.push_back("JavaScript exception");
        }
    }
}

void Cdp::initialize_target(std::string_view session, std::string_view kind) {
    send_internal(session, "Runtime.enable", Json::object({}));
    send_internal(session, "Network.enable", Json::object({}));
    if (kind == "page" || kind == "iframe") {
        send_internal(
            session,
            "Fetch.enable",
            Json::object({
                {"patterns", Json::array({Json::object({
                    {"urlPattern", "*"},
                    {"requestStage", "Request"},
                })})},
            }));
        send_internal(session, "Network.setCacheDisabled", Json::object({{"cacheDisabled", true}}));
        send_internal(session, "Network.setBypassServiceWorker", Json::object({{"bypass", true}}));
        send_internal(
            session,
            "Page.addScriptToEvaluateOnNewDocument",
            Json::object({{"source", browser_probe_js()}}));
    }
    send_internal(
        session,
        "Target.setAutoAttach",
        auto_attach_params(Json::array({
            Json::object({{"type", "iframe"}}),
            Json::object({{"type", "worker"}}),
            Json::object({{"type", "shared_worker"}}),
            Json::object({{"type", "service_worker"}}),
        })));
    send_internal(session, "Runtime.runIfWaitingForDebugger", Json::object({}));
}

void Cdp::record_blocked(const Json* url_val, bool websocket) {
    if (!url_val || !url_val->is_string()) return;
    const std::string& url = url_val->as_string();
    if (websocket || !allowed_request(url)) {
        external_requests_blocked.insert(url);
    }
}

bool Cdp::artifact_url(std::string_view url) const {
    if (!kaiwu::base::starts_with(url, "http://")) return false;
    std::string_view rest = url.substr(7);
    size_t end = rest.find_first_of("/?#");
    std::string_view authority = (end == std::string_view::npos) ? rest : rest.substr(0, end);
    return authority == host_;
}

bool Cdp::allowed_request(std::string_view url) const {
    return artifact_url(url) ||
        kaiwu::base::starts_with(url, "data:") ||
        kaiwu::base::starts_with(url, "blob:") ||
        kaiwu::base::starts_with(url, "about:");
}

Json Cdp::eval_js(std::string_view expression, bool await_promise) {
    Json result = call(
        "Runtime.evaluate",
        Json::object({
            {"expression", std::string(expression)},
            {"awaitPromise", await_promise},
            {"returnByValue", true},
        }));
    if (const Json* ex = result.get("exceptionDetails")) {
        throw VerifierError::probe(exception_detail(*ex));
    }
    if (const Json* r = result.get("result"); r && r->is_object()) {
        if (const Json* val = r->get("value")) {
            return *val;
        }
    }
    return Json::null();
}

Json Cdp::js(std::string_view function_src, const Json& args_array) {
    std::string expr = "(";
    expr.append(function_src);
    expr += ")(...";
    expr += kaiwu::base::dump_json(args_array);
    expr += ")";
    return eval_js(expr, true);
}

Json Cdp::probe(std::string_view method, const Json& args_array) {
    std::string expr = "window.__KAIWU_PROBE__.";
    expr.append(method);
    expr += "(...";
    expr += kaiwu::base::dump_json(args_array);
    expr += ")";
    return eval_js(expr, true);
}

void Cdp::resize(Breakpoint viewport) {
    call(
        "Emulation.setDeviceMetricsOverride",
        Json::object({
            {"width", static_cast<uint64_t>(viewport.width)},
            {"height", static_cast<uint64_t>(viewport.height)},
            {"deviceScaleFactor", static_cast<uint64_t>(1)},
            {"mobile", false},
        }));
}

void Cdp::reload() {
    documents_.clear();
    std::string url = origin_ + "/";
    auto stop = (std::min)(std::chrono::steady_clock::now() + kStartupLimit, deadline_);
    Json response = call_on(page_session_, "Page.navigate", Json::object({{"url", url}}), stop);
    if (const Json* err = response.get("errorText"); err && err->is_string() && !err->as_string().empty()) {
        throw VerifierError::artifact(
            "Could not navigate to artifact index.html: " + err->as_string());
    }
    std::string loader = required_text(response, "loaderId");
    for (;;) {
        auto it = documents_.find(loader);
        if (it != documents_.end() && it->second.response.has_value()) {
            const auto& [resp_url, status] = *it->second.response;
            if (!artifact_url(resp_url) || status < 200 || status >= 300) {
                throw VerifierError::artifact(
                    "Artifact index.html returned HTTP " + std::to_string(status) + " at " + resp_url);
            }
            if (it->second.complete) {
                break;
            }
        }
        receive_one(stop, "artifact document load");
    }
    eval_js("document.fonts.ready.then(() => undefined)", true);
    settle(850);
}

void Cdp::frames(uint8_t count) {
    js("async count => { for (let i = 0; i < count; i++) await new Promise(requestAnimationFrame); }",
       Json::array({static_cast<uint64_t>(count)}));
}

void Cdp::settle(uint32_t animation_budget_ms) {
    frames(4);
    js(R"JS(async budget => {
        const running = document.getAnimations().filter(animation =>
            animation.playState === 'running' && Number.isFinite(animation.effect?.getComputedTiming().activeDuration));
        if (running.length) await Promise.race([
            Promise.all(running.map(animation => animation.finished.catch(() => undefined))),
            new Promise(resolve => setTimeout(resolve, budget)),
        ]);
    })JS",
       Json::array({static_cast<uint64_t>(animation_budget_ms)}));
    frames(2);
}

void Cdp::reduced_motion(bool enabled) {
    call(
        "Emulation.setEmulatedMedia",
        Json::object({
            {"features", Json::array({Json::object({
                {"name", "prefers-reduced-motion"},
                {"value", enabled ? "reduce" : "no-preference"},
            })})},
        }));
}

std::vector<uint8_t> Cdp::screenshot(const std::optional<Json>& clip) {
    Json params = Json::object({
        {"format", "png"},
        {"fromSurface", true},
        {"captureBeyondViewport", clip.has_value()},
    });
    if (clip.has_value()) {
        params["clip"] = *clip;
    }
    Json shot = call("Page.captureScreenshot", params);
    std::string data = required_text(shot, "data");
    auto decoded = kaiwu::base::base64_decode(data, false);
    if (!decoded) {
        throw VerifierError::cdp("Invalid screenshot encoding");
    }
    static constexpr uint8_t kPngMagic[8] = {0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};
    if (decoded->size() < 8 || std::memcmp(decoded->data(), kPngMagic, 8) != 0) {
        throw VerifierError::cdp("Screenshot response is not a PNG");
    }
    return *decoded;
}

void Cdp::close() {
    socket_.close();
}

Json decode_graphic(
    const std::vector<uint8_t>& bytes,
    std::string_view mime,
    uint32_t width,
    uint32_t height) {
    auto deadline = std::chrono::steady_clock::now() + std::chrono::seconds(30);
    auto temp_root = kaiwu::base::create_temp_dir("kaiwu-decode-");
    struct TempCleanup {
        std::filesystem::path dir;
        ~TempCleanup() { kaiwu::base::remove_all_safe(dir); }
    } cleanup{temp_root};

    std::string err;
    constexpr std::string_view kIndexHtml =
        "<!doctype html><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src blob: data:\">";
    if (!kaiwu::base::write_file_atomic(temp_root / L"index.html", kIndexHtml, &err)) {
        throw VerifierError::path_io(temp_root / L"index.html", err);
    }

    auto server = LoopbackArtifactServer::start(temp_root);
    auto exe = discover_chromium_executable(std::nullopt);
    auto browser = BrowserProcess::launch(exe, server.origin(), server.host(), 30000);
    auto page = Cdp::connect(browser.endpoint(), server.origin(), server.host(), deadline);
    page.reload();
    std::string b64 = kaiwu::base::base64_encode(bytes);
    Json result = page.js(
        kDecodeGraphicJs,
        Json::array({
            std::move(b64),
            std::string(mime),
            static_cast<uint64_t>(width),
            static_cast<uint64_t>(height),
        }));
    if (!page.external_requests_blocked.empty()) {
        page.close();
        browser.shutdown(deadline);
        throw VerifierError::artifact("unexpected request");
    }
    page.close();
    browser.shutdown(deadline);
    return result;
}

} // namespace kaiwu::verifier
