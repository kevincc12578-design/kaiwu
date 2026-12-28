#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/json.hpp"
#include "contracts/contracts.hpp"
#include "fonts/fonts.hpp"
#include "server/server.hpp"
#include "verifier/cdp.hpp"
#include "verifier/interactions.hpp"
#include "verifier/reuse.hpp"
#include "verifier/verifier.hpp"
#include "verifier/visual_review.hpp"

#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <condition_variable>
#include <cstdint>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <map>
#include <memory>
#include <mutex>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <thread>
#include <utility>
#include <vector>

using kaiwu::base::Json;
using namespace kaiwu::contracts;
using namespace kaiwu::verifier;
using namespace kaiwu::server;

namespace {

int g_passed = 0;

#define CHECK(cond)                                                                      \
    do {                                                                                 \
        if (!(cond)) {                                                                   \
            throw std::runtime_error(                                                    \
                std::string("CHECK failed at line ") + std::to_string(__LINE__) + ": " + \
                #cond);                                                                  \
        }                                                                                \
    } while (0)

#define CHECK_EQ(a, b)                                                                    \
    do {                                                                                  \
        const auto& _va = (a);                                                            \
        const auto& _vb = (b);                                                            \
        if (!(_va == _vb)) {                                                              \
            throw std::runtime_error(                                                     \
                std::string("CHECK_EQ failed at line ") + std::to_string(__LINE__) + ": " \
                + #a " != " #b);                                                          \
        }                                                                                 \
    } while (0)

struct TempDirGuard {
    std::filesystem::path path;
    explicit TempDirGuard(std::string_view prefix = "kaiwu-test-")
        : path(kaiwu::base::create_temp_dir(prefix)) {}
    ~TempDirGuard() { kaiwu::base::remove_all_safe(path); }
};

void write_text(const std::filesystem::path& p, std::string_view content) {
    std::error_code ec;
    if (p.has_parent_path()) std::filesystem::create_directories(p.parent_path(), ec);
    std::ofstream ofs(p, std::ios::binary | std::ios::trunc);
    CHECK(ofs.good());
    ofs.write(content.data(), static_cast<std::streamsize>(content.size()));
    CHECK(ofs.good());
}

struct RawReply {
    int status = 0;
    std::map<std::string, std::string> headers;
    std::string body;

    std::optional<std::string> header(std::string_view lower_name) const {
        auto it = headers.find(std::string(lower_name));
        if (it == headers.end()) return std::nullopt;
        return it->second;
    }

    void check_security_headers(std::string_view cache_control) const {
        CHECK_EQ(header("x-content-type-options"), std::optional<std::string>("nosniff"));
        CHECK_EQ(header("referrer-policy"), std::optional<std::string>("no-referrer"));
        CHECK_EQ(header("cache-control"), std::optional<std::string>(std::string(cache_control)));
        CHECK(!header("access-control-allow-credentials").has_value());
    }

    void check_csp(std::string_view control_origin) const {
        std::string expected =
            "default-src 'self' 'unsafe-inline' blob: data:; connect-src 'none'; frame-ancestors " +
            std::string(control_origin) + ";";
        CHECK_EQ(header("content-security-policy"), std::optional<std::string>(expected));
    }

    Json expect_json(int expected_status) const {
        if (status != expected_status) {
            throw std::runtime_error(
                "HTTP status mismatch: got " + std::to_string(status) +
                " expected " + std::to_string(expected_status) + " body=" + body);
        }
        check_security_headers("no-store");
        CHECK_EQ(header("content-type"), std::optional<std::string>("application/json; charset=utf-8"));
        CHECK(!header("access-control-allow-origin").has_value());
        return kaiwu::base::parse_json(body);
    }

    Json expect_success() const {
        Json payload = expect_json(200);
        CHECK_EQ(payload["ok"].as_bool(), true);
        CHECK(payload.contains("data"));
        return payload["data"];
    }

    Json expect_error(int expected_status, std::string_view code) const {
        Json payload = expect_json(expected_status);
        CHECK_EQ(payload["ok"].as_bool(), false);
        CHECK_EQ(payload["error"]["code"].as_string(), std::string(code));
        CHECK(!payload["error"]["message"].as_string().empty());
        return payload["error"];
    }
};

std::string raw_tcp_exchange(uint16_t port, std::string_view wire_request) {
    SOCKET s = ::socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    CHECK(s != INVALID_SOCKET);
    DWORD timeout_ms = 10000;
    setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&timeout_ms), sizeof(timeout_ms));
    setsockopt(s, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&timeout_ms), sizeof(timeout_ms));

    sockaddr_in sin{};
    sin.sin_family = AF_INET;
    sin.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    sin.sin_port = htons(port);
    if (::connect(s, reinterpret_cast<sockaddr*>(&sin), sizeof(sin)) != 0) {
        closesocket(s);
        throw std::runtime_error("connect failed");
    }

    // Send in a background thread so server early-reject (413) can still be read cleanly.
    std::string req_copy(wire_request);
    std::thread sender([s, req = std::move(req_copy)]() {
        size_t sent = 0;
        while (sent < req.size()) {
            int n = ::send(s, req.data() + sent, static_cast<int>((std::min<size_t>)(req.size() - sent, 65536)), 0);
            if (n <= 0) break;
            sent += static_cast<size_t>(n);
        }
    });

    std::string resp;
    char buf[8192];
    for (;;) {
        int n = ::recv(s, buf, sizeof(buf), 0);
        if (n <= 0) break;
        resp.append(buf, static_cast<size_t>(n));
    }
    sender.join();
    closesocket(s);
    return resp;
}

bool can_connect(uint16_t port) {
    SOCKET s = ::socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (s == INVALID_SOCKET) return false;
    sockaddr_in sin{};
    sin.sin_family = AF_INET;
    sin.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    sin.sin_port = htons(port);
    bool ok = (::connect(s, reinterpret_cast<sockaddr*>(&sin), sizeof(sin)) == 0);
    closesocket(s);
    return ok;
}

RawReply raw_http_request(
    uint16_t port,
    std::string_view method,
    std::string_view path,
    const std::vector<std::pair<std::string, std::string>>& headers = {},
    std::string_view body = "") {
    std::string head = std::string(method) + " " + std::string(path) + " HTTP/1.1\r\nConnection: close\r\n";
    bool has_host = false;
    bool has_te = false;
    for (const auto& [k, _] : headers) {
        std::string lk = kaiwu::base::to_lower_ascii(k);
        if (lk == "host") has_host = true;
        if (lk == "transfer-encoding") has_te = true;
    }
    if (!has_host) head += "Host: 127.0.0.1:" + std::to_string(port) + "\r\n";
    for (const auto& [k, v] : headers) {
        head += k + ": " + v + "\r\n";
    }
    if (!has_te) {
        head += "Content-Length: " + std::to_string(body.size()) + "\r\n";
    }
    head += "\r\n";
    head.append(body);

    std::string raw = raw_tcp_exchange(port, head);
    size_t split = raw.find("\r\n\r\n");
    CHECK(split != std::string::npos);

    RawReply reply;
    std::string_view hpart(raw.data(), split);
    size_t first_eol = hpart.find("\r\n");
    std::string_view status_line = (first_eol == std::string_view::npos) ? hpart : hpart.substr(0, first_eol);
    size_t sp1 = status_line.find(' ');
    CHECK(sp1 != std::string_view::npos);
    reply.status = std::stoi(std::string(status_line.substr(sp1 + 1, 3)));

    if (first_eol != std::string_view::npos) {
        size_t pos = first_eol + 2;
        while (pos < hpart.size()) {
            size_t eol = hpart.find("\r\n", pos);
            std::string_view line = (eol == std::string_view::npos) ? hpart.substr(pos) : hpart.substr(pos, eol - pos);
            size_t colon = line.find(':');
            if (colon != std::string_view::npos) {
                std::string k = kaiwu::base::to_lower_ascii(kaiwu::base::trim_ascii(line.substr(0, colon)));
                std::string v = kaiwu::base::trim_ascii(line.substr(colon + 1));
                reply.headers[std::move(k)] = std::move(v);
            }
            if (eol == std::string_view::npos) break;
            pos = eol + 2;
        }
    }
    reply.body = raw.substr(split + 4);
    return reply;
}

// --- Test 1: Shift & chord key_events ---

void test_shift_key_events() {
    for (auto [chord, mask] : std::vector<std::pair<const char*, uint64_t>>{{"Shift+Tab", 8}, {"Tab", 0}}) {
        auto [down, up] = interactions::key_events(chord);
        CHECK_EQ(down, Json::object({
            {"type", "rawKeyDown"}, {"key", "Tab"}, {"code", "Tab"},
            {"windowsVirtualKeyCode", static_cast<uint64_t>(9)}, {"modifiers", mask},
        }));
        CHECK_EQ(up, Json::object({
            {"type", "keyUp"}, {"key", "Tab"}, {"code", "Tab"},
            {"windowsVirtualKeyCode", static_cast<uint64_t>(9)}, {"modifiers", mask},
        }));
    }

    for (auto [chord, expected] : std::vector<std::pair<const char*, const char*>>{
             {"Shift+Unknown", "Unsupported key: Unknown"},
             {"Unknown+Shift", "Unsupported key modifier: Unknown"},
             {"Shift+", "Unsupported key: "},
         }) {
        bool threw = false;
        try {
            interactions::key_events(chord);
        } catch (const VerifierError& ex) {
            threw = (ex.kind() == VerifierError::Kind::Probe && ex.detail() == expected);
        }
        CHECK(threw);
    }

    {
        auto [down, up] = interactions::key_events("Control+Shift");
        CHECK_EQ(down["modifiers"].as_uint64(), 10u);
        CHECK_EQ(up["modifiers"].as_uint64(), 2u);
    }
    {
        auto [down, up] = interactions::key_events("Shift+A");
        CHECK_EQ(down["type"].as_string(), "keyDown");
        CHECK_EQ(down["text"].as_string(), "A");
        CHECK_EQ(down["unmodifiedText"].as_string(), "A");
        CHECK(!up.contains("text"));
        CHECK(!up.contains("unmodifiedText"));
        auto [shortcut, _] = interactions::key_events("Control+Shift+A");
        CHECK_EQ(shortcut["type"].as_string(), "rawKeyDown");
        CHECK(!shortcut.contains("text"));
        CHECK(!shortcut.contains("unmodifiedText"));
    }
    {
        auto [down, up] = interactions::key_events("Shift");
        CHECK_EQ(down["type"].as_string(), "rawKeyDown");
        CHECK_EQ(down["modifiers"].as_uint64(), 8u);
        CHECK_EQ(up["type"].as_string(), "keyUp");
        CHECK_EQ(up["modifiers"].as_uint64(), 0u);
        for (const auto& ev : {down, up}) {
            CHECK_EQ(ev["key"].as_string(), "Shift");
            CHECK_EQ(ev["code"].as_string(), "ShiftLeft");
            CHECK_EQ(ev["location"].as_uint64(), 1u);
            CHECK_EQ(ev["windowsVirtualKeyCode"].as_uint64(), 16u);
            CHECK(!ev.contains("text"));
            CHECK(!ev.contains("unmodifiedText"));
        }
    }
    std::cout << "[PASS] test_shift_key_events\n";
    ++g_passed;
}

// --- Test 2: Static AST audit ---

void test_static_audit() {
    {
        TempDirGuard source("kaiwu-ast-src-");
        TempDirGuard artifact("kaiwu-ast-art-");
        write_text(source.path / "node_modules" / "dependency.js", "window.__KAIWU_PROBE__ = null");
        write_text(
            source.path / "main.tsx",
            R"JS(
            // window.__KAIWU_PROBE__ = null
            const message = "parent.postMessage({ value: 1 }, '*')";
            const pattern = /window\.__KAIWU_PROBE__ = null/;
            if (message && /window\.__KAIWU_PROBE__ = null/.test(message)) console.info(message);
            const current = window.__KAIWU_PROBE__.webglSnapshot();
            const props = {['data-eu-id']: 'object-trace'};
            button.setAttribute('data-eu-id', 'attribute-trace');
            button.dataset.euId = 'dataset-trace';
            button.dataset.euId = 'asi-trace'
            button.disabled = false;
            const node = <section data-eu-id={"jsx-trace"} />;
            )JS");
        write_text(
            artifact.path / "index.html",
            R"HTML(<!-- <div data-eu-id="comment"> -->
            <style>
              /* @media (prefers-reduced-motion: reduce) {} */
              @media not (prefers-reduced-motion: reduce) { p { color: red } }
              @media (width < 600px), (prefers-reduced-motion: reduce) { p { animation: none } }
            </style>
            <main DATA-EU-ID=html-trace></main>)HTML");

        auto audit = run_static_ast_audit(source.path, artifact.path);
        CHECK(audit.passed);
        CHECK(audit.has_reduced_motion_query);
        std::vector<std::string> expected = {
            "asi-trace", "attribute-trace", "dataset-trace", "html-trace", "jsx-trace", "object-trace"
        };
        CHECK_EQ(audit.static_trace_ids, expected);
    }

    {
        TempDirGuard dir("kaiwu-ast-bad-");
        write_text(
            dir.path / "main.js",
            "window['__KAIWU_PROBE__'].webglSnapshot ??= () => null;\n"
            "delete (window.__KAIWU_PROBE__.measureViewport);\n"
            "Object.defineProperty(window, \"\\u005f_KAIWU_PROBE__\", {});\n"
            "response.setHeader(\"access-control-allow-origin\", \" * \");\n"
            "parent[\"postMessage\"]({ nested: [\"ignored\", fn(0, 1)] }, '*');\n"
            "window.postMessage(payload, {targetOrigin: `*`});\n"
            "delete window?.['__KAIWU_PROBE__'];\n"
            "++ (window.__KAIWU_PROBE__.frame);\n"
            "headers['Access-Control-Allow-Origin'] = ('*')\n"
            "headers.get('Access-Control-Allow-Origin');\n");
        write_text(dir.path / "_headers", "/*\n  Access-Control-Allow-Origin: *\n");
        write_text(
            dir.path / "index.html",
            "<meta content='&#42;' http-equiv='Access-Control-Allow-Origin'>\n"
            "<style>@media not screen and (prefers-reduced-motion: reduce) { p {} }</style>");

        auto audit = run_static_ast_audit(dir.path, dir.path);
        CHECK(!audit.passed);
        CHECK(!audit.has_reduced_motion_query);
        for (const char* prefix : {
                 "main.js:1", "main.js:2", "main.js:3", "main.js:4", "main.js:5",
                 "main.js:6", "main.js:7", "main.js:8", "main.js:9", "_headers:2", "index.html:1",
             }) {
            bool found = false;
            for (const auto& f : audit.forbidden_patterns_found) {
                if (kaiwu::base::starts_with(f, prefix)) { found = true; break; }
            }
            if (!found) {
                throw std::runtime_error(std::string("Missing static audit finding: ") + prefix);
            }
        }
    }
    std::cout << "[PASS] test_static_audit\n";
    ++g_passed;
}

// --- Test 3: LoopbackArtifactServer ranges + blackhole proxy ---

void test_loopback_artifact_server() {
    TempDirGuard dir("kaiwu-art-srv-");
    write_text(dir.path / "index.html", "abcdef");
    auto server = LoopbackArtifactServer::start(dir.path);
    CHECK(kaiwu::base::starts_with(server.origin(), "http://127.0.0.1:"));

    auto send_line = [&](const std::string& line, const std::string& host, const std::string& extra) {
        std::string req = line + "\r\nHost: " + host + "\r\nConnection: close\r\n" + extra + "\r\n";
        return raw_tcp_exchange(server.port(), req);
    };

    std::string ranged = send_line("GET / HTTP/1.1", server.host(), "Range: bytes=1-3\r\n");
    CHECK(kaiwu::base::starts_with(ranged, "HTTP/1.1 206"));
    CHECK(kaiwu::base::ends_with(ranged, "\r\n\r\nbcd"));

    std::string head = send_line("HEAD / HTTP/1.1", server.host(), "");
    CHECK(kaiwu::base::starts_with(head, "HTTP/1.1 200"));
    CHECK(kaiwu::base::ends_with(head, "\r\n\r\n"));

    std::vector<std::tuple<std::string, std::string, std::string>> denied = {
        {"GET /%2e%2e/index.html HTTP/1.1", server.host(), ""},
        {"GET /%5c..%5cindex.html HTTP/1.1", server.host(), ""},
        {"GET /index.html HTTP/1.1", "elsewhere.test", ""},
        {"GET http://elsewhere.test/ HTTP/1.1", server.host(), ""},
        {"CONNECT elsewhere.test:443 HTTP/1.1", server.host(), ""},
        {"GET / HTTP/1.1", server.host(), "Upgrade: websocket\r\n"},
    };
    for (const auto& [line, host, extra] : denied) {
        std::string resp = send_line(line, host, extra);
        CHECK(kaiwu::base::starts_with(resp, "HTTP/1.1 403"));
    }
    CHECK_EQ(server.blocked_requests(), 6u);
    server.stop();
    std::cout << "[PASS] test_loopback_artifact_server\n";
    ++g_passed;
}

// --- Test 4: Real isolated Chromium CDP, 5-state screenshots, Ed25519 witness & reuse ---

Json make_node_json(
    const char* id,
    const char* level,
    std::optional<const char*> parent,
    const std::vector<const char*>& children,
    const char* mut) {
    Json ch = Json::array({});
    for (const char* c : children) ch.push_back(c);
    return Json::object({
        {"id", id}, {"name", id}, {"level", level},
        {"parentId", parent ? Json(*parent) : Json::null()},
        {"childrenIds", std::move(ch)},
        {"nodeKind", "element"}, {"role", "content"}, {"templateSlot", Json::null()},
        {"rendered", true}, {"mutable", mut},
        {"atomRefs", Json::array({})}, {"assertions", Json::array({})},
        {"epistemic", Json::object({
            {"origin", "observed"}, {"validation", "verified"},
            {"lineage", Json::object({
                {"sourceRefs", Json::array({})}, {"parentRefs", Json::array({})},
                {"operatorRef", "test"}, {"ruleRevRefs", Json::array({})}, {"baseSnapshotRev", "r1"},
            })},
        })},
    });
}

EUContractGraph make_cdp_contract() {
    Json toggle = make_node_json("toggle", "L1", "root", {}, "LOCKED");
    toggle["templateSlot"] = "header";
    toggle["atomRefs"] = Json::array({"accent"});

    Json canvas = make_node_json("scene", "L1", "root", {}, "OPEN");
    canvas["role"] = "3d_stage";
    canvas["spatial"] = Json::object({
        {"tier", "DOM_SYNCED_3D"}, {"a11yMirror", true},
        {"scrollAnchor", Json::object({
            {"chapterId", "intro"}, {"range", Json::array({0, 1})}, {"drive", "css-scroll"},
        })},
    });

    Json kit = make_node_json("kit", "L1", "root", {}, "OPEN");
    kit["componentRef"] = Json::object({
        {"registryId", "demo-kit"}, {"versionRange", "*"},
        {"variant", "default"}, {"paramOverrides", Json::object({})},
    });

    Json graph_json = Json::object({
        {"schemaVersion", "3.6.0"}, {"projectId", "native-cdp-test"}, {"revision", "r1"},
        {"title", "Native verifier"},
        {"activeDomains", Json::array({"uiux", "3d", "kit"})},
        {"primaryBranch", "APP_WORKBENCH"}, {"recipeId", "pro-workbench"},
        {"rootId", "root"},
        {"nodes", Json::array({
            make_node_json("root", "L0", std::nullopt, {"toggle", "target", "scene", "kit"}, "OPEN"),
            std::move(toggle),
            make_node_json("target", "L1", "root", {}, "OPEN"),
            std::move(canvas),
            std::move(kit),
        })},
        {"edges", Json::array({Json::object({
            {"edgeId", "change-state"}, {"edgeType", "TRIGGERS_STATE"},
            {"sourceEuId", "toggle"}, {"targetEuId", "target"},
            {"label", "Change state"}, {"evidenceRef", Json::null()},
            {"replayPlan", Json::object({
                {"steps", Json::array({Json::object({
                    {"action", "click"}, {"expectAttr", "data-state"},
                    {"expectAttrValue", "changed"}, {"expectTextDelta", true},
                })})},
            })},
        })})},
        {"atoms", Json::object({
            {"surface", Json::object({
                {"accent", Json::object({
                    {"atomId", "accent"}, {"name", "Accent"}, {"cssVar", "--accent"},
                    {"value", "navy"}, {"unit", Json::null()}, {"usedBy", Json::array({"toggle"})},
                    {"epistemic", Json::object({
                        {"origin", "observed"}, {"validation", "verified"},
                        {"lineage", Json::object({
                            {"sourceRefs", Json::array({})}, {"parentRefs", Json::array({})},
                            {"operatorRef", "test"}, {"ruleRevRefs", Json::array({})}, {"baseSnapshotRev", "r1"},
                        })},
                    })},
                })},
            })},
            {"typography", Json::object({})}, {"layout", Json::object({})},
            {"motion", Json::object({})}, {"spatial3d", Json::object({})},
            {"narrative", Json::object({})}, {"evidence", Json::object({})},
        })},
        {"opaqueArtifactRefs", Json::array({})},
        {"unresolvedRegions", Json::array({})},
        {"assumptions", Json::array({})},
    });
    return from_json<EUContractGraph>(graph_json);
}

constexpr const char* kCdpFixtureTemplate = R"HTML(<!doctype html>
<html lang="en" data-theme="dark" data-kw-mode="dark">
<head>
  <meta charset="utf-8">
  <style>
    :root { --accent: navy; }
    body { margin:0; color:#eee; background:#171725; font: 16px Arial; }
    html[data-theme=light][data-kw-mode=light] body[data-theme=light][data-kw-mode=light] { color:#121212; background:#f3f3e0; }
    main { min-height: 2400px; padding: 24px; }
    button { color:white; background:var(--accent); padding: 10px; margin-left: 0px; }
    #scene { display:block; width:120px; height:70px; }
    @media (prefers-reduced-motion: reduce) { * { animation:none; transition:none; } }
  </style>
</head>
<body data-theme="dark" data-kw-mode="dark">
  <main data-eu-id="root">
    <header><button id="toggle" data-eu-id="toggle" aria-expanded="false">Change state</button></header>
    <p id="target" data-eu-id="target" data-state="initial">Initial content</p>
    <canvas id="scene" data-eu-id="scene" data-eu-3d-proxy="scene" data-scroll-chapter="intro" width="120" height="70"></canvas>
    <p id="fallback" data-kaiwu-fallback hidden>Static fallback</p>
    <section data-eu-id="kit">
      <label>Scale <input type="range" min="2" max="8" value="4"></label>
    </section>
    <img src="__FOREIGN_ORIGIN__/blocked.png" alt="" hidden>
  </main>
  <script>
    const canvas = document.querySelector('#scene');
    const control = document.querySelector('#toggle');
    const target = document.querySelector('#target');
    const descriptor = Object.getOwnPropertyDescriptor(window, '__KAIWU_PROBE__');
    if (!descriptor || descriptor.writable || descriptor.configurable || !Object.isFrozen(descriptor.value)) {
      throw new Error('Init script did not securely install the probe before artifact scripts');
    }
    control.addEventListener('click', event => {
      if (!event.isTrusted) return;
      control.setAttribute('aria-expanded', 'true');
      target.dataset.state = 'changed';
      target.textContent = 'Changed content';
      console.error('fixture replay console');
      setTimeout(() => { throw new Error('fixture replay exception'); }, 0);
    });
    const gl = canvas.getContext('webgl2', {preserveDrawingBuffer:true});
    if (!gl) throw new Error('Fixture requires a real WebGL2 context');
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, '#version 300 es\nvoid main() { const vec2 p[3] = vec2[3](vec2(-1,-1), vec2(1,-1), vec2(0,1)); gl_Position=vec4(p[gl_VertexID],0,1); }'],
      [gl.FRAGMENT_SHADER, '#version 300 es\nprecision mediump float; out vec4 ink; void main() { ink=vec4(0.2,0.7,0.4,1); }'],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    canvas.addEventListener('webglcontextlost', () => { document.querySelector('#fallback').hidden = false; });
    const render = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.setAttribute('data-3d-projected-rect', JSON.stringify([rect.x, rect.y, rect.width, rect.height]));
      const root = document.scrollingElement;
      canvas.dataset.scrollProgress = String(scrollY / (root.scrollHeight - root.clientHeight));
      if (canvas.checkVisibility() && !gl.isContextLost()) gl.drawArrays(gl.TRIANGLES, 0, 3);
      requestAnimationFrame(render);
    };
    render();
    new Worker('/worker.js');
    new WebSocket('__FOREIGN_WEBSOCKET__/blocked-socket');
  </script>
</body>
</html>)HTML";

std::string replace_all(std::string s, std::string_view from, std::string_view to) {
    size_t pos = 0;
    while ((pos = s.find(from, pos)) != std::string::npos) {
        s.replace(pos, from.size(), to);
        pos += to.size();
    }
    return s;
}

uint32_t read_be32(const uint8_t* p) {
    return (static_cast<uint32_t>(p[0]) << 24) |
           (static_cast<uint32_t>(p[1]) << 16) |
           (static_cast<uint32_t>(p[2]) << 8) |
           static_cast<uint32_t>(p[3]);
}

void verify_signed_observation(const RuntimeObservation& obs, const VerifyRunOptions& opts) {
    std::string visual = compute_visual_contract_hash_value(to_json(opts.contract));
    auto root = load_public_trust_root(opts.trust_root_dir);
    std::string wire = kaiwu::base::dump_json(to_json(obs));
    Json value = parse_canonical_json(wire);
    CHECK_EQ(value["observationHash"].as_string(), compute_observation_core_hash_value(value));
    verify_collector_attestation_value(value, visual, opts.artifact_hash, root.public_key_pem);

    Json tampered = value;
    tampered["viewports"][0]["clientWidth"] = 1;
    bool rejected = false;
    try {
        verify_collector_attestation_value(tampered, visual, opts.artifact_hash, root.public_key_pem);
    } catch (...) {
        rejected = true;
    }
    CHECK(rejected);
}

void test_assembly_visual_interaction() {
    TempDirGuard dir("kaiwu-assembly-review-");
    const auto artifact = dir.path / "artifact";
    const auto shots = dir.path / "shots";
    std::filesystem::create_directories(artifact);
    write_text(artifact / "index.html", R"HTML(<!doctype html>
      <button id="skin" aria-pressed="true">Current skin</button>
      <button id="expand" aria-expanded="false">Expand</button>
      <main class="kwb-assembly-stage" data-assembly-id="fixture">
        <button id="record" class="kwb-board-card" aria-pressed="false">Card</button>
      </main>
      <aside data-eu-component="DetailDrawer" role="dialog" aria-hidden="true" hidden>Details</aside>
      <script>
        document.addEventListener('click', event => {
          if (!event.isTrusted) return;
          document.body.dataset.clicked = event.target.id;
          if (event.target.id === 'record' && !sessionStorage.getItem('broken')) {
            const drawer = document.querySelector('aside');
            drawer.hidden = false;
            drawer.setAttribute('aria-hidden','false');
          } else document.body.append('Changed outside drawer');
        });
      </script>)HTML");
    auto server = LoopbackArtifactServer::start(artifact);
    auto browser = BrowserProcess::launch(discover_chromium_executable(), server.origin(), server.host());
    auto page = Cdp::connect(browser.endpoint(), server.origin(), server.host(),
        std::chrono::steady_clock::now() + std::chrono::seconds(30));
    for (const bool broken : {false, true}) {
        if (broken) page.eval_js("sessionStorage.setItem('broken', 'true')");
        const auto evidence = visual_review::capture(page, shots, RuntimeObservation{}, "sha256:visual");
        CHECK(evidence.size() == 5 && evidence[0].sha256 != evidence[1].sha256);
        CHECK(page.eval_js("document.body.dataset.clicked").as_string() == "record");
        const auto report = kaiwu::base::read_file_text(shots / "visual-report.json");
        CHECK(report.has_value());
        CHECK(kaiwu::base::parse_json(*report)["controlActivated"].as_bool() == !broken);
    }
    page.close();
    browser.shutdown();
    server.stop();
    std::cout << "[PASS] test_assembly_visual_interaction\n";
    ++g_passed;
}

void test_real_chromium_cdp_full_pipeline() {
    auto executable = discover_chromium_executable(std::nullopt);
    TempDirGuard dir("kaiwu-cdp-full-");
    auto artifact = dir.path / "artifact";
    std::filesystem::create_directories(artifact);

    // Bind a non-blocking foreign loopback socket and verify Chromium NEVER touches it!
    SOCKET foreign = ::socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    CHECK(foreign != INVALID_SOCKET);
    u_long nonblock = 1;
    ioctlsocket(foreign, FIONBIO, &nonblock);
    sockaddr_in fsin{};
    fsin.sin_family = AF_INET;
    fsin.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    fsin.sin_port = 0;
    CHECK(::bind(foreign, reinterpret_cast<sockaddr*>(&fsin), sizeof(fsin)) == 0);
    CHECK(::listen(foreign, SOMAXCONN) == 0);
    sockaddr_in fbound{};
    int flen = sizeof(fbound);
    CHECK(::getsockname(foreign, reinterpret_cast<sockaddr*>(&fbound), &flen) == 0);
    std::string faddr = "127.0.0.1:" + std::to_string(ntohs(fbound.sin_port));

    std::string fixture = replace_all(kCdpFixtureTemplate, "__FOREIGN_ORIGIN__", "http://" + faddr);
    fixture = replace_all(fixture, "__FOREIGN_WEBSOCKET__", "ws://" + faddr);
    write_text(artifact / "index.html", fixture);
    write_text(artifact / "worker.js", "fetch('http://" + faddr + "/blocked-worker').catch(() => {});");

    auto shots = dir.path / "shots";
    auto trust_dir = dir.path / "trust-root";

    auto make_opts = [&](const std::string& html,
                         std::optional<std::filesystem::path> shots_dir,
                         std::optional<RuntimeObservation> parent) {
        VerifyRunOptions opts;
        opts.contract = make_cdp_contract();
        opts.artifact_dir = artifact;
        opts.artifact_hash = "sha256:" + sha256_hex(html);
        opts.trust_root_dir = trust_dir;
        opts.executable_path = executable;
        opts.include_kit_slider_extremes = true;
        opts.shots_dir = std::move(shots_dir);
        opts.selected_probes = std::vector<std::string>{"locked-geometry", "visual-composition"};
        opts.base_observation = std::move(parent);
        return opts;
    };

    auto req = make_opts(fixture, shots, std::nullopt);
    auto base = verify_run(req);
    CHECK(base.ast_audit.passed);
    CHECK(base.ast_audit.has_reduced_motion_query);
    CHECK(base.missing_probes.empty());
    CHECK_EQ(base.contract_hash, hash_canonical_value(to_json(req.contract)));
    CHECK_EQ(base.viewports.size(), 3u);
    CHECK_EQ(base.viewports[0].viewport, Viewport::Desktop);
    CHECK_EQ(base.viewports[1].viewport, Viewport::Tablet);
    CHECK_EQ(base.viewports[2].viewport, Viewport::Mobile);

    for (const auto& view : base.viewports) {
        CHECK(std::find(view.bound_eu_ids.begin(), view.bound_eu_ids.end(), "scene") != view.bound_eu_ids.end());
        auto it = view.computed_tokens.find("--accent");
        CHECK(it != view.computed_tokens.end());
        CHECK(it->second.declared && it->second.referenced);
        CHECK_EQ(it->second.resolved_value, "navy");
    }
    CHECK(base.visual_composition.has_value() && base.visual_composition->size() == 3);
    CHECK(base.visual_contrast.is_present() && base.visual_contrast.value().checked_nodes > 0);
    CHECK(base.locked_geometry.has_value() && base.locked_geometry->size() == 3);

    bool change_passed = false;
    bool kb_passed = false;
    for (const auto& e : base.interactions) {
        if (e.edge_id == "change-state" && e.passed) change_passed = true;
        if (e.edge_id == "keyboard-focus:toggle" && e.passed) kb_passed = true;
    }
    CHECK(change_passed);
    CHECK(kb_passed);

    bool has_console = false;
    bool has_exception = false;
    for (const auto& line : base.console_errors) {
        if (line == "fixture replay console") has_console = true;
        if (line.find("fixture replay exception") != std::string::npos) has_exception = true;
    }
    CHECK(has_console);
    CHECK(has_exception);

    for (const std::string& blocked_url : {
             "http://" + faddr + "/blocked.png",
             "http://" + faddr + "/blocked-worker",
             "ws://" + faddr + "/blocked-socket",
         }) {
        CHECK(std::find(
            base.external_requests_blocked.begin(),
            base.external_requests_blocked.end(),
            blocked_url) != base.external_requests_blocked.end());
    }
    // Foreign socket must have ZERO incoming connections!
    SOCKET accepted = ::accept(foreign, nullptr, nullptr);
    CHECK(accepted == INVALID_SOCKET && WSAGetLastError() == WSAEWOULDBLOCK);
    closesocket(foreign);

    CHECK(base.scroll.has_value());
    CHECK(base.scroll->monotonic && base.scroll->reached_end);
    CHECK_EQ(base.scroll->samples.size(), 5u);
    CHECK(base.scroll->samples[0].chapters.at("intro") == 0.0);
    CHECK(base.scroll->samples[4].chapters.at("intro") == 1.0);

    CHECK(base.webgl.has_value());
    CHECK(base.webgl->active_contexts >= 1);
    CHECK(base.webgl->max_draw_calls_per_frame >= 1);
    CHECK(base.webgl->max_triangles_per_frame >= 1);
    CHECK(base.webgl->paused_when_hidden && base.webgl->reduced_motion_zeroed);
    CHECK(base.webgl->max_dom_sync_drift_px == 0.0);
    CHECK(base.webgl->context_lost_fallback_visible);
    CHECK(base.webgl->context_lost_fallback_ms.has_value() && *base.webgl->context_lost_fallback_ms <= 300.0);

    CHECK_EQ(base.kit_probes.size(), 1u);
    CHECK_EQ(base.kit_probes[0].extremes_tested.size(), 3u);
    for (const auto& ex : base.kit_probes[0].extremes_tested) CHECK(ex.passed);

    // 5-state PNG verification
    CHECK(base.visual_shots.has_value());
    const auto& evidence = *base.visual_shots;
    struct ShotExpect { const char* label; uint32_t w; uint32_t h; };
    const ShotExpect expected[5] = {
        {"1440_default", 1440, 900},
        {"1440_interactive", 1440, 900},
        {"1440_alt_theme", 1440, 900},
        {"768_tablet", 768, 1024},
        {"390_mobile", 390, 844},
    };
    CHECK_EQ(evidence.size(), 5u);
    for (size_t i = 0; i < 5; ++i) {
        CHECK_EQ(evidence[i].label, std::string(expected[i].label));
        auto png = kaiwu::base::read_file_bytes(shots / evidence[i].file);
        CHECK(png.has_value() && png->size() >= 24);
        CHECK(std::memcmp(png->data(), "\x89PNG\r\n\x1a\n", 8) == 0);
        CHECK_EQ(sha256_hex(*png), evidence[i].sha256);
        CHECK_EQ(read_be32(png->data() + 16), expected[i].w);
        CHECK_EQ(read_be32(png->data() + 20), expected[i].h);
    }
    CHECK(evidence[0].sha256 != evidence[1].sha256);
    CHECK(evidence[0].sha256 != evidence[2].sha256);

    auto report_txt = kaiwu::base::read_file_text(shots / "visual-report.json");
    CHECK(report_txt.has_value());
    Json report = kaiwu::base::parse_json(*report_txt);
    CHECK_EQ(report["controlActivated"].as_bool(), true);
    CHECK_EQ(report["shots"].size(), 5u);

    verify_signed_observation(base, req);

    // Tier 1 observation reuse!
    auto reused = verify_run(make_opts(fixture, std::nullopt, base));
    CHECK_EQ(reused.reused_from_observation_hash, base.observation_hash);
    CHECK_EQ(reused.scroll, base.scroll);
    CHECK_EQ(reused.webgl, base.webgl);
    CHECK_EQ(reused.interactions, base.interactions);
    CHECK(reused.reused_probes.has_value() && reused.reused_probes->size() == 6);
    verify_signed_observation(reused, req);

    // Geometry drift invalidates reuse and forces full remeasurement!
    std::string shifted = replace_all(fixture, "margin-left: 0px", "margin-left: 8px");
    write_text(artifact / "index.html", shifted);
    auto measured = verify_run(make_opts(shifted, std::nullopt, base));
    CHECK(measured.reused_from_observation_hash.is_absent());
    CHECK(measured.scroll.has_value() && measured.scroll->reached_end);

    // Also test isolated decode_graphic with one of our real PNGs and a malicious SVG!
    auto first_png = kaiwu::base::read_file_bytes(shots / "1440_default.png");
    CHECK(first_png.has_value());
    Json decoded_png = decode_graphic(*first_png, "image/png", 1440, 900);
    CHECK_EQ(decoded_png["code"].as_string(), "OK");
    CHECK_EQ(decoded_png["width"].as_uint64(), 1440u);
    CHECK_EQ(decoded_png["height"].as_uint64(), 900u);
    CHECK_EQ(decoded_png["rgbaHash"].as_string().size(), 64u);

    std::string bad_svg = "<!DOCTYPE svg><svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>";
    std::vector<uint8_t> bad_svg_bytes(bad_svg.begin(), bad_svg.end());
    Json decoded_bad = decode_graphic(bad_svg_bytes, "image/svg+xml", 10, 10);
    CHECK_EQ(decoded_bad["code"].as_string(), "DENIED");

    std::cout << "[PASS] test_real_chromium_cdp_full_pipeline (Chromium "
              << measured.env.chromium_version << ", 3 viewports, 5 PNGs, Ed25519 verified, reuse + drift)\n";
    ++g_passed;
}

// --- Test 5: Dual-Origin Workbench HTTP Server (all routes, security, 2MiB chunked, fonts, CSP, drain) ---

constexpr const char* kProject = "workbench-demo";
constexpr const char* kProjectApi = "/api/v1/projects/workbench-demo";
constexpr const char* kVerifyPath = "/api/v1/projects/workbench-demo/verify";

struct PreviewPause {
    std::mutex mu;
    std::condition_variable cv;
    bool entered = false;
    bool finish = false;
};

class MockBackend : public WorkbenchBackend {
public:
    std::mutex calls_mu;
    std::vector<std::string> calls;
    std::optional<Json> last_patch_body;
    std::optional<Json> last_review_body;
    std::optional<Json> last_studio_cmd;
    std::shared_ptr<PreviewPause> preview_pause;

    void record(std::string c) {
        std::lock_guard<std::mutex> lk(calls_mu);
        calls.push_back(std::move(c));
    }

    std::vector<std::string> take_calls() {
        std::lock_guard<std::mutex> lk(calls_mu);
        std::vector<std::string> out;
        out.swap(calls);
        return out;
    }

    Json studio(const std::string& id, const std::optional<Json>& command) override {
        record("studio:" + id + ":" + (command ? "cmd" : "snap"));
        if (command) last_studio_cmd = *command;
        return Json::object({{"projectId", id}, {"hasCommand", command.has_value()}});
    }

    Json health(uint16_t control_port, const std::string& preview_origin) override {
        return Json::object({
            {"version", std::string(KAIWU_VERSION)},
            {"controlPort", static_cast<uint64_t>(control_port)},
            {"previewOrigin", preview_origin},
            {"activeDomains", Json::array({"uiux", "web", "3d", "kit", "visual", "motion"})},
            {"registeredRules", static_cast<uint64_t>(24)},
            {"registryCount", static_cast<uint64_t>(68)},
            {"policyIds", Json::array({"standard_v36", "flagship_strict_v36"})},
            {"trustRootKeyId", "test-key"},
        });
    }

    Json list_projects() override {
        record("list");
        return Json::array({Json::object({
            {"projectId", kProject}, {"title", "Workbench"}, {"revision", "rev-1"},
            {"primaryBranch", "APP_WORKBENCH"}, {"activeDomains", Json::array({"uiux", "web"})},
            {"admission", "BLOCKED"}, {"openAssumptions", static_cast<uint64_t>(0)},
            {"updatedAt", "2026-12-03T00:00:00Z"},
        })});
    }

    Json get_project(const std::string& project_id, const std::string& preview_origin) override {
        record("detail:" + project_id);
        if (project_id != kProject) {
            throw ServerApiError(404, "PROJECT_NOT_FOUND", "Project was not found.");
        }
        return Json::object({
            {"contract", Json::object({{"projectId", kProject}, {"revision", "rev-1"}})},
            {"latestWitness", Json::null()},
            {"previewUrl", preview_origin + "/preview/" + project_id},
            {"witnessVerifiedOffline", false},
            {"format", "v36-dual"},
            {"policyId", "standard_v36"},
        });
    }

    Json patch_project(
        const std::string& project_id,
        const Json& body,
        const std::string& preview_origin) override {
        record("patch:" + project_id);
        last_patch_body = body;
        return Json::object({
            {"contract", Json::object({{"projectId", kProject}, {"revision", "rev-2"}})},
            {"deltaLedger", Json::object({{"baseRevision", "rev-1"}, {"nextRevision", "rev-2"}})},
            {"previewUrl", preview_origin + "/preview/" + project_id + "?rev=rev-2"},
            {"artifactHash", "sha256:patched"},
        });
    }

    Json verify_project(const std::string& project_id, const Json& body) override {
        record("verify:" + project_id + ":" + kaiwu::base::dump_json(body));
        return Json::object({
            {"witness", Json::object({{"snapshotRevision", "rev-1"}})},
            {"witnessVerifiedOffline", false},
            {"observationSummary", Json::object({
                {"executedProbes", Json::array({"GN-01"})},
                {"durationMs", static_cast<uint64_t>(18)},
                {"consoleErrorCount", static_cast<uint64_t>(0)},
            })},
        });
    }

    Json manage_assumptions(const std::string& project_id, const Json& body) override {
        record("assumptions:" + project_id + ":" + body["action"].as_string());
        return Json::object({
            {"revision", "rev-2"}, {"assumptions", Json::array({})}, {"admission", "BLOCKED"},
            {"witness", Json::null()}, {"engineering", "UNKNOWN"}, {"visual", "PENDING"},
            {"witnessVerifiedOffline", false},
            {"permissions", Json::object({{"preview", false}, {"stagingShare", false}, {"productionExport", false}})},
        });
    }

    Json signoff_visual_review(const std::string& project_id, const Json& body) override {
        record("review:" + project_id);
        last_review_body = body;
        if (body["expectedRevision"].as_string() != "rev-2") {
            throw ServerApiError(
                422,
                "VISUAL_REVIEW_REQUIRES_WITNESS",
                "Visual review requires an existing witness.",
                Json::object({{"projectId", project_id}}));
        }
        return Json::object({
            {"contract", Json::object({{"projectId", kProject}, {"revision", "rev-2"}})},
            {"witness", Json::object({{"snapshotRevision", "rev-2"}, {"visual", body["status"]}})},
            {"revision", "rev-2"}, {"engineering", "PASS"}, {"visual", body["status"]},
            {"permissions", Json::object({{"preview", true}, {"stagingShare", true}, {"productionExport", false}})},
            {"witnessVerifiedOffline", true},
        });
    }

    Json search_registry(
        const std::optional<std::string>& category,
        const std::optional<std::string>& tier,
        const std::optional<std::string>& q) override {
        record("registry:" + category.value_or("-") + "|" + tier.value_or("-") + "|" + q.value_or("-"));
        return Json::object({{"components", Json::array({})}, {"recipes", Json::array({})}});
    }

    Json export_registry(const Json& body) override {
        record("export:" + body["target"].as_string());
        return Json::object({
            {"target", body["target"]},
            {"artifactHash", "sha256:exported"},
            {"files", Json::array({Json::object({{"path", "index.html"}, {"content", "<!doctype html>"}})})},
        });
    }

    RenderedPreview render_preview(
        const std::string& id,
        const std::optional<std::string>& mode,
        const std::optional<std::string>& rev,
        const std::string& control_origin,
        const std::optional<std::string>& skin) override {
        record("preview:" + id + "|" + mode.value_or("-") + "|" + rev.value_or("-") + "|" + control_origin +
               (skin ? "|" + *skin : ""));
        if (id == "missing-preview") {
            throw ServerApiError(404, "PREVIEW_NOT_FOUND", "Preview artifact not found");
        }
        if (id == "failed-preview") {
            throw ServerApiError(500, "PREVIEW_BUILD_FAILED", "Internal build information.");
        }
        if (preview_pause) {
            std::unique_lock<std::mutex> lk(preview_pause->mu);
            preview_pause->entered = true;
            preview_pause->cv.notify_all();
            preview_pause->cv.wait(lk, [&]() { return preview_pause->finish; });
        }
        return RenderedPreview{
            "<!doctype html><main>" + id + "</main>",
            "sha256:preview-artifact",
            rev.value_or("rev-1"),
        };
    }
};

std::shared_ptr<kaiwu::fonts::FontRegistry> load_repo_fonts() {
    std::filesystem::path cur = std::filesystem::current_path();
    for (int depth = 0; depth < 6; ++depth) {
        if (std::filesystem::is_regular_file(cur / "pnpm-workspace.yaml")) {
            return std::make_shared<kaiwu::fonts::FontRegistry>(
                kaiwu::fonts::FontRegistry::from_repo_root(cur));
        }
        if (!cur.has_parent_path() || cur.parent_path() == cur) break;
        cur = cur.parent_path();
    }
    throw std::runtime_error("Could not locate repo root with pnpm-workspace.yaml for FontRegistry");
}

void test_workbench_dual_origin_server() {
    auto fonts = load_repo_fonts();
    TempDirGuard root("kaiwu-srv-test-");
    auto dist = root.path / "dist";
    std::filesystem::create_directories(dist);

    auto backend = std::make_shared<MockBackend>();
    WorkbenchServerConfig cfg;
    cfg.control_port = 0;
    cfg.preview_port = 0;
    cfg.dist_dir = dist;
    auto handle = start_workbench_servers(cfg, backend, fonts);

    CHECK(handle.control_port != 0);
    CHECK(handle.preview_port != 0);
    CHECK(handle.control_port != handle.preview_port);
    CHECK_EQ(handle.session_token.size(), 64u);

    auto sess = std::make_pair(std::string("X-Kaiwu-Session"), handle.session_token);
    auto orig = std::make_pair(std::string("Origin"), handle.control_origin);
    auto get_ctrl = [&](std::string_view p) { return raw_http_request(handle.control_port, "GET", p); };
    auto get_api = [&](std::string_view p) { return raw_http_request(handle.control_port, "GET", p, {sess}); };
    auto post_api = [&](std::string_view p, std::string_view body) {
        return raw_http_request(
            handle.control_port, "POST", p, {sess, orig, {"Content-Type", "application/json"}}, body);
    };
    auto get_prev = [&](std::string_view m, std::string_view p) {
        return raw_http_request(handle.preview_port, m, p);
    };

    // 1. Health & Host checks
    Json h = get_ctrl("/api/v1/health").expect_success();
    CHECK_EQ(h["version"].as_string(), std::string(KAIWU_VERSION));
    CHECK_EQ(h["controlPort"].as_uint64(), static_cast<uint64_t>(handle.control_port));
    CHECK_EQ(h["previewOrigin"].as_string(), handle.preview_origin);
    raw_http_request(handle.control_port, "POST", "/api/v1/health").expect_error(405, "METHOD_NOT_ALLOWED");
    auto h_head = raw_http_request(handle.control_port, "HEAD", "/api/v1/health");
    CHECK_EQ(h_head.status, 405);
    CHECK(h_head.body.empty());
    h_head.check_security_headers("no-store");

    raw_http_request(
        handle.control_port, "GET", "/api/v1/health",
        {{"Host", "LOCALHOST:" + std::to_string(handle.control_port)}}).expect_success();
    for (const std::string& bad_host : {
             std::string("localhost"),
             "127.0.0.1:" + std::to_string(handle.preview_port),
             "example.invalid:" + std::to_string(handle.control_port),
         }) {
        raw_http_request(handle.control_port, "GET", "/api/v1/health", {{"Host", bad_host}})
            .expect_error(403, "FORBIDDEN_HOST");
    }

    // 2. Session & Origin guards
    for (const char* p : {"/api/v1/projects", "/api/v1/registry", "/api/v1/unknown"}) {
        get_ctrl(p).expect_error(401, "UNAUTHORIZED_SESSION");
    }
    raw_http_request(handle.control_port, "GET", kProjectApi, {sess, sess})
        .expect_error(401, "UNAUTHORIZED_SESSION");
    raw_http_request(handle.control_port, "POST", kVerifyPath, {sess}, "{")
        .expect_error(403, "FORBIDDEN_ORIGIN");
    raw_http_request(handle.control_port, "GET", kProjectApi, {sess, {"Origin", handle.preview_origin}})
        .expect_error(403, "FORBIDDEN_ORIGIN");
    raw_http_request(handle.control_port, "GET", kProjectApi, {sess, orig, orig})
        .expect_error(403, "FORBIDDEN_ORIGIN");
    raw_http_request(handle.control_port, "GET", kProjectApi, {sess, {"Origin", " \t" + handle.control_origin + " \t"}})
        .expect_success();
    get_api("/api/v1/unknown").expect_error(404, "API_NOT_FOUND");
    post_api("/api/v1/projects", "{").expect_error(404, "API_NOT_FOUND");
    backend->take_calls();

    // 3. Projects list & detail validation
    Json projects = get_api("/api/v1/projects").expect_success();
    CHECK_EQ(projects["projects"][0]["projectId"].as_string(), std::string(kProject));
    Json detail = get_api("/api/v1/projects/workbench%2Ddemo").expect_success();
    CHECK_EQ(detail["previewUrl"].as_string(), handle.preview_origin + "/preview/workbench-demo");
    for (const char* bad_id : {"x", "Workbench", "x%2Fy", "bad%FF"}) {
        get_api(std::string("/api/v1/projects/") + bad_id).expect_error(400, "INVALID_PROJECT_ID");
    }
    get_api("/api/v1/projects/missing-project").expect_error(404, "PROJECT_NOT_FOUND");

    // 4. Registry search, export, assumptions
    backend->take_calls();
    get_api("/api/v1/registry?category=tactile-3d&category=other&tier=&q=%E5%BC%80%E7%89%A9+%2B&extra=ignored")
        .expect_success();
    auto reg_calls = backend->take_calls();
    CHECK_EQ(reg_calls.size(), 1u);
    CHECK_EQ(reg_calls[0], std::string("registry:tactile-3d|-|\xE5\xBC\x80\xE7\x89\xA9 +"));

    post_api("/api/v1/registry/export", R"({"target":"single-file-html","componentId":"@kaiwu/chip","paramOverrides":{"width":24,"visible":true,"name":"Chip"}})")
        .expect_success();
    post_api("/api/v1/registry/export", R"({"target":"unknown"})").expect_error(400, "INVALID_EXPORT_INPUT");
    post_api(std::string(kProjectApi) + "/assumptions", R"({"action":"confirm","assumptionId":"a-1","expectedRevision":"rev-1"})")
        .expect_success();
    post_api(std::string(kProjectApi) + "/assumptions", R"({"action":"confirm","expectedRevision":"rev-1","assumptionId":null})")
        .expect_error(400, "INVALID_ASSUMPTION_BODY");

    // 5. Patch defaults, actorRole override, nested validation & ChangeInputEU decode
    std::string patch_path = std::string(kProjectApi) + "/patch";
    std::string nested_patch = R"({
        "projectId":"workbench-demo","expectedBaseRevision":"rev-1","writeSet":["eu-new"],
        "impactRefs":[],"advisoryReferences":[],"atomPatches":[],"actorRole":"gate_admin","unknownField":"discarded",
        "nodePatches":[{"op":"add","nodeId":"eu-new","node":{
            "id":"eu-new","name":"Node","level":"L1","parentId":"eu-parent","childrenIds":[],
            "nodeKind":"workbench.stage","role":"main","templateSlot":null,"rendered":true,
            "mutable":"OPEN","atomRefs":[],"assertions":[],
            "epistemic":{"origin":"observed","validation":"verified","lineage":{
                "sourceRefs":[],"parentRefs":[],"operatorRef":"patch","ruleRevRefs":[],"baseSnapshotRev":"rev-1"
            }},
            "spatial":{"tier":"2D","maxDrawCalls":4.0,"a11yMirror":true},
            "contentBrief":{"intent":"Describe the stage","unknownField":"discarded"}
        }}],
        "edgePatches":[{"op":"add","edgeId":"edge-new","edge":{
            "edgeId":"edge-new","edgeType":"TRIGGERS_STATE","sourceEuId":"eu-new",
            "targetEuId":"eu-parent","label":"Open panel","evidenceRef":null,
            "replayPlan":{"steps":[{"action":"click"}]}
        }}],
        "stylePatches":[{"targetEuId":"eu-new","css":"[data-eu-id=eu-new] {color: red}"}]
    })";
    post_api(patch_path, nested_patch).expect_success();
    CHECK(backend->last_patch_body.has_value());
    const Json& fwd = *backend->last_patch_body;
    CHECK_EQ(fwd["actorRole"].as_string(), "patch_agent");
    CHECK(!fwd.contains("unknownField"));
    CHECK_EQ(fwd["nodePatches"][0]["node"]["spatial"]["maxDrawCalls"].as_uint64(), 4u);
    CHECK_EQ(fwd["nodePatches"][0]["node"]["contentBrief"]["density"].as_string(), "editorial");
    auto change = from_json<ChangeInputEU>(fwd);
    CHECK(change.edge_patches.has_value() && change.edge_patches->size() == 1);
    CHECK(change.style_patches.has_value() && change.style_patches->size() == 1);
    post_api(patch_path, "{}").expect_error(400, "INVALID_PATCH_BODY");

    // 6. Verify empty bodies & 2 MiB limit (sized + chunked)
    post_api(kVerifyPath, "").expect_success();
    post_api(kVerifyPath, " \r\n\t").expect_success();
    post_api(kVerifyPath, R"({"rebuild":true})").expect_error(400, "INVALID_VERIFY_BODY");
    post_api(kVerifyPath, "{").expect_error(400, "INVALID_JSON");

    std::string at_limit = "{}" + std::string(MAX_BODY_BYTES - 2, ' ');
    post_api(kVerifyPath, at_limit).expect_success();
    std::string over = at_limit + " ";
    post_api(kVerifyPath, over).expect_error(413, "PAYLOAD_TOO_LARGE");

    size_t half = over.size() / 2;
    auto to_hex = [](size_t v) {
        char b[32];
        snprintf(b, sizeof(b), "%zx", v);
        return std::string(b);
    };
    std::string chunked =
        to_hex(half) + "\r\n" + over.substr(0, half) + "\r\n" +
        to_hex(over.size() - half) + "\r\n" + over.substr(half) + "\r\n0\r\n\r\n";
    raw_http_request(
        handle.control_port, "POST", kVerifyPath,
        {sess, orig, {"Transfer-Encoding", "chunked"}}, chunked)
        .expect_error(413, "PAYLOAD_TOO_LARGE");

    // 7. Visual review UTF-16 lengths & 422 details
    std::string vr_path = std::string(kProjectApi) + "/visual-review";
    std::string emoji33;
    for (int i = 0; i < 33; ++i) emoji33 += "\xF0\x9F\x99\x82"; // 🙂 (2 UTF-16 units -> 66 > 64)
    post_api(vr_path, R"({"expectedRevision":"rev-1","status":"SIGNED_OFF","reviewer":")" + emoji33 + R"("})")
        .expect_error(400, "INVALID_VISUAL_REVIEW_BODY");
    Json rej = post_api(vr_path, R"({"expectedRevision":"rev-1","status":"SIGNED_OFF","reviewer":"Reviewer"})")
                   .expect_error(422, "VISUAL_REVIEW_REQUIRES_WITNESS");
    CHECK_EQ(rej["details"]["projectId"].as_string(), std::string(kProject));
    std::string emoji31;
    for (int i = 0; i < 31; ++i) emoji31 += "\xF0\x9F\x99\x82"; // 62 <= 64
    Json vr_ok = post_api(
                     vr_path,
                     R"({"expectedRevision":"rev-2","status":"REJECTED","reviewer":")" + emoji31 + R"(","notes":"ok"})")
                     .expect_success();
    CHECK_EQ(vr_ok["visual"].as_string(), "REJECTED");

    // 8. Studio snapshot & commands
    Json snap = get_api("/api/v1/studio/projects/workbench-demo/snapshot").expect_success();
    CHECK_EQ(snap["hasCommand"].as_bool(), false);
    Json cmd = post_api("/api/v1/studio/projects/workbench-demo/commands", R"({"op":"status"})").expect_success();
    CHECK_EQ(cmd["hasCommand"].as_bool(), true);
    post_api("/api/v1/studio/projects/workbench-demo/commands", "{").expect_error(400, "INVALID_WIRE");

    // 9. Index meta injection, static MIME, favicon, traversal defense
    auto fallback = get_ctrl("/");
    CHECK_EQ(fallback.status, 200);
    CHECK(fallback.body.find(handle.session_token) != std::string::npos);
    CHECK(fallback.body.find(handle.preview_origin) != std::string::npos);

    write_text(
        dist / "index.html",
        "<!doctype html><html><head><meta name=\"kaiwu-session\" content=\"stale\" />"
        "<meta name=\"kaiwu-preview-origin\" content=\"http://stale\" /></head><body>built</body></html>");
    auto idx = get_ctrl("/index.html");
    CHECK_EQ(idx.status, 200);
    CHECK(idx.body.find("built") != std::string::npos);
    CHECK(idx.body.find("stale") == std::string::npos);
    CHECK(idx.body.find(handle.session_token) != std::string::npos);

    auto fav = get_ctrl("/favicon.ico");
    CHECK_EQ(fav.status, 204);
    CHECK(fav.body.empty());

    write_text(dist / "package.json", "inside");
    write_text(root.path / "package.json", "outside");
    for (const char* bad_static : {
             "/../package.json", "/assets/%2E%2e/package.json",
             "/assets%5c..%5cpackage.json", "/assets/abc%00.js", "/assets/%FF.js",
         }) {
        get_ctrl(bad_static).expect_error(404, "NOT_FOUND");
    }
    CHECK_EQ(get_ctrl("/package.json").body, "inside");

    // 10. Real FontRegistry on both ports
    const auto& inter_faces = fonts->get_font_faces(kaiwu::fonts::KaiwuFontId::Inter);
    CHECK(!inter_faces.empty());
    std::string font_url = "/fonts/inter/" + inter_faces[0].filename;
    for (uint16_t port : {handle.control_port, handle.preview_port}) {
        auto css_r = raw_http_request(port, "GET", "/fonts/kaiwu-fonts.css");
        CHECK_EQ(css_r.status, 200);
        CHECK_EQ(css_r.header("access-control-allow-origin"), std::optional<std::string>("*"));
        CHECK_EQ(css_r.header("cross-origin-resource-policy"), std::optional<std::string>("cross-origin"));
        css_r.check_security_headers("public, max-age=86400");
        if (port == handle.preview_port) css_r.check_csp(handle.control_origin);

        auto woff_r = raw_http_request(port, "GET", font_url);
        CHECK_EQ(woff_r.status, 200);
        CHECK(kaiwu::base::starts_with(woff_r.body, "wOF2"));
        woff_r.check_security_headers("public, max-age=31536000, immutable");

        auto trav = raw_http_request(port, "GET", "/fonts/inter/../package.json");
        CHECK_EQ(trav.status, 404);
        CHECK_EQ(trav.body, "Font asset not found");
    }

    // 11. Preview origin API block, CSP, headers, errors
    raw_http_request(handle.preview_port, "POST", "/api/v1/health", {sess, orig}, "{}")
        .expect_error(404, "PREVIEW_API_FORBIDDEN");
    auto p_post = get_prev("POST", "/preview/workbench-demo");
    CHECK_EQ(p_post.status, 405);
    p_post.check_csp(handle.control_origin);

    auto p_ok = get_prev("GET", "/preview/workbench-demo?mode=dark&rev=rev%2D2");
    CHECK_EQ(p_ok.status, 200);
    CHECK_EQ(p_ok.header("x-kaiwu-artifact-hash"), std::optional<std::string>("sha256:preview-artifact"));
    CHECK_EQ(p_ok.header("x-kaiwu-revision"), std::optional<std::string>("rev-2"));
    CHECK_EQ(p_ok.body, "<!doctype html><main>workbench-demo</main>");
    p_ok.check_csp(handle.control_origin);

    auto p_miss = get_prev("GET", "/preview/missing-preview");
    CHECK_EQ(p_miss.status, 404);
    CHECK_EQ(p_miss.body, "Preview artifact not found");
    auto p_fail = get_prev("GET", "/preview/failed-preview");
    CHECK_EQ(p_fail.status, 500);
    CHECK_EQ(p_fail.body, "Preview render error");

    // 12. Port conflict detection
    bool conflict_caught = false;
    try {
        WorkbenchServerConfig bad_cfg = cfg;
        bad_cfg.preview_port = handle.preview_port;
        auto unused = start_workbench_servers(bad_cfg, backend, fonts);
        unused.shutdown();
    } catch (const ServerStartError& err) {
        conflict_caught = (err.kind() == ServerStartError::Kind::Listener &&
                           err.server() == "preview" &&
                           err.port() == handle.preview_port);
    }
    CHECK(conflict_caught);

    // 13. Graceful shutdown drains in-flight preview request while closing listen socket immediately
    auto pause = std::make_shared<PreviewPause>();
    backend->preview_pause = pause;
    uint16_t ctrl_port = handle.control_port;
    uint16_t prev_port = handle.preview_port;

    RawReply pending_reply;
    std::thread req_thread([&]() {
        pending_reply = raw_http_request(prev_port, "GET", "/preview/workbench-demo");
    });

    {
        std::unique_lock<std::mutex> lk(pause->mu);
        CHECK(pause->cv.wait_for(lk, std::chrono::seconds(5), [&]() { return pause->entered; }));
    }

    std::atomic<bool> shutdown_done{false};
    std::thread shut_thread([&]() {
        handle.shutdown();
        shutdown_done.store(true);
    });

    auto wait_deadline = std::chrono::steady_clock::now() + std::chrono::seconds(5);
    while (can_connect(prev_port) && std::chrono::steady_clock::now() < wait_deadline) {
        std::this_thread::sleep_for(std::chrono::milliseconds(10));
    }
    CHECK(!can_connect(prev_port));
    CHECK(!shutdown_done.load());

    {
        std::lock_guard<std::mutex> lk(pause->mu);
        pause->finish = true;
    }
    pause->cv.notify_all();

    req_thread.join();
    shut_thread.join();
    CHECK_EQ(pending_reply.status, 200);
    CHECK_EQ(pending_reply.body, "<!doctype html><main>workbench-demo</main>");
    CHECK(!can_connect(ctrl_port));
    CHECK(!can_connect(prev_port));

    std::cout << "[PASS] test_workbench_dual_origin_server (control+preview+security+2MiB+fonts+CSP+drain)\n";
    ++g_passed;
}

// --- Test 6: Server OutboundOrigin / Delivery / OutboundTerms security plane ---

void test_outbound_terms_security() {
    CHECK(security::require_operator(security::OutboundOrigin::Operator).is_ok());
    CHECK(security::require_operator(security::OutboundOrigin::Model).is_err());

    auto terms = security::OutboundTerms{
        security::Delivery::make_prompt(),
        v37::Time{"2027-01-01T00:00:00Z"},
        v37::Nat{100},
        v37::Nat{500},
    };
    Json j = security::to_json(terms);
    auto rt = security::outbound_terms_from_json(j);
    CHECK(rt.is_ok());
    CHECK_EQ(rt.value(), terms);

    CHECK(terms.check_budget(400, v37::Nat{100}).is_ok());
    CHECK(terms.check_budget(401, v37::Nat{100}).is_err());
    CHECK(terms.check_budget(0, v37::Nat{101}).is_err());
    CHECK(terms.check_budget(0, std::nullopt).is_err());

    std::cout << "[PASS] test_outbound_terms_security\n";
    ++g_passed;
}

} // namespace

// --- Test 1b: Reuse sentinel digests ---

void test_reuse_sentinel_digests() {
    auto make_snap = [](Viewport vp) {
        LockedGeometrySnapshot snap;
        snap.viewport = vp;
        snap.doc_width = 1440.0;
        snap.doc_height = 900.0;
        auto d = reuse::sentinel_digest(snap);
        CHECK(d.has_value());
        snap.sentinel_digest = *d;
        return snap;
    };

    auto d = make_snap(Viewport::Desktop);
    auto t = make_snap(Viewport::Tablet);
    auto m = make_snap(Viewport::Mobile);
    CHECK(reuse::sentinel_digest(d) == std::optional<std::string>(d.sentinel_digest));
    auto tampered = t;
    tampered.doc_height += 1.0;
    CHECK(reuse::sentinel_digest(tampered) != std::optional<std::string>(tampered.sentinel_digest));
    std::cout << "[PASS] test_reuse_sentinel_digests\n";
    ++g_passed;
}

// --- Test 3b: BrowserProcess isolated profile & clean shutdown ---

void test_real_browser_isolated_cleanup() {
    TempDirGuard artifact("kaiwu-iso-art-");
    write_text(artifact.path / "index.html", "<!doctype html><p>Timeout fixture</p>");
    auto server = LoopbackArtifactServer::start(artifact.path);
    auto exe = discover_chromium_executable(std::nullopt);
    auto browser = BrowserProcess::launch(exe, server.origin(), server.host(), 8000);
    CHECK(browser.is_running());
    auto profile = browser.profile_dir();
    uint16_t debug_port = browser.endpoint().port;
    CHECK(std::filesystem::is_directory(profile));

    auto deadline = std::chrono::steady_clock::now() + std::chrono::seconds(8);
    auto page = Cdp::connect(browser.endpoint(), server.origin(), server.host(), deadline);
    page.reload();
    page.close();
    browser.shutdown();
    server.stop();

    CHECK(!std::filesystem::exists(profile));
    CHECK(!can_connect(debug_port));
    std::cout << "[PASS] test_real_browser_isolated_cleanup\n";
    ++g_passed;
}

// --- Test 4b: Repository flagship template real Chromium replay ---

void test_repository_flagship_replays_declared_edges() {
    std::filesystem::path cur = std::filesystem::current_path();
    std::filesystem::path repo;
    for (int i = 0; i < 6; ++i) {
        if (std::filesystem::is_regular_file(cur / "pnpm-workspace.yaml")) {
            repo = cur;
            break;
        }
        if (!cur.has_parent_path() || cur.parent_path() == cur) break;
        cur = cur.parent_path();
    }
    CHECK(!repo.empty());
    auto tpl = repo / "apps" / "workbench" / "templates" / "v34" / "flagship-veltrix-revenue";
    auto html_opt = kaiwu::base::read_file_text(tpl / "template.html");
    auto contract_txt = kaiwu::base::read_file_text(tpl / "contract.json");
    CHECK(html_opt.has_value() && contract_txt.has_value());

    TempDirGuard fixture("kaiwu-flagship-");
    auto artifact = fixture.path / "artifact";
    std::filesystem::create_directories(artifact);
    write_text(artifact / "index.html", *html_opt);

    auto contract = from_json<EUContractGraph>(parse_canonical_json(*contract_txt));
    VerifyRunOptions opts;
    opts.contract = contract;
    opts.artifact_dir = artifact;
    opts.source_dir = tpl;
    opts.artifact_hash = "sha256:" + sha256_hex(*html_opt);
    opts.trust_root_dir = fixture.path / "trust-root";

    auto obs = verify_run(opts);
    CHECK(obs.ast_audit.passed);
    CHECK(obs.external_requests_blocked.empty());
    CHECK_EQ(obs.viewports.size(), 3u);
    for (const auto& edge : contract.edges) {
        bool ok = false;
        for (const auto& r : obs.interactions) {
            if (r.edge_id == edge.edge_id && r.executed && r.passed) {
                ok = true;
                break;
            }
        }
        if (!ok) {
            throw std::runtime_error("Flagship edge failed replay: " + edge.edge_id);
        }
    }
    verify_signed_observation(obs, opts);
    std::cout << "[PASS] test_repository_flagship_replays_declared_edges ("
              << contract.project_id << ": " << contract.edges.size() << " edges replayed)\n";
    ++g_passed;
}

int main() {
    WSADATA wsa{};
    WSAStartup(MAKEWORD(2, 2), &wsa);
    try {
        test_shift_key_events();
        test_reuse_sentinel_digests();
        test_static_audit();
        test_loopback_artifact_server();
        test_outbound_terms_security();
        test_workbench_dual_origin_server();
        test_real_browser_isolated_cleanup();
        test_real_chromium_cdp_full_pipeline();
        test_assembly_visual_interaction();
        test_repository_flagship_replays_declared_edges();
        std::cout << "\nALL " << g_passed << " VERIFIER & SERVER TESTS PASSED.\n";
        WSACleanup();
        return 0;
    } catch (const std::exception& ex) {
        std::cerr << "\nTEST FAILURE: " << ex.what() << "\n";
        WSACleanup();
        return 1;
    }
}
