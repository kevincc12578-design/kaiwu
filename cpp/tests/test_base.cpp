#include <winsock2.h>
#include <ws2tcpip.h>

#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <filesystem>
#include <iostream>
#include <limits>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/http_server.hpp"
#include "base/json.hpp"
#include "base/proc.hpp"
#include "base/ws_client.hpp"

using namespace kaiwu::base;

namespace {

int g_passed = 0;
int g_failed = 0;

void check(bool cond, const std::string& label, const std::string& detail = {}) {
    if (cond) {
        ++g_passed;
    } else {
        ++g_failed;
        std::cerr << "[FAIL] " << label;
        if (!detail.empty()) std::cerr << " :: " << detail;
        std::cerr << "\n";
    }
}

#define CHECK_EQ(actual, expected, label)                                              \
    do {                                                                               \
        auto _a = (actual);                                                            \
        auto _e = (expected);                                                          \
        if (_a == _e) {                                                                \
            ++g_passed;                                                                \
        } else {                                                                       \
            ++g_failed;                                                                \
            std::cerr << "[FAIL] " << (label) << "\n  actual:   " << _a                \
                      << "\n  expected: " << _e << "\n";                               \
        }                                                                              \
    } while (0)

void test_json_and_canonical_hash() {
    std::cout << "--- Test 1: JSON, RFC 8259 & Canonical Hash (V8/Rust parity) ---\n";

    // Exact boundary cases from rust/crates/kaiwu-contracts/src/hash.rs
    struct NumCase {
        Json val;
        const char* expected;
    };
    uint64_t min_subnormal_bits = 1;
    double min_subnormal = 0.0;
    std::memcpy(&min_subnormal, &min_subnormal_bits, sizeof(double));

    std::vector<NumCase> cases = {
        {Json(-0.0), "0"},
        {Json(1.0), "1"},
        {Json(1e-6), "0.000001"},
        {Json(1e-7), "1e-7"},
        {Json(1e20), "100000000000000000000"},
        {Json(1e21), "1e+21"},
        {Json(9.999999999999997e20), "999999999999999700000"},
        {Json(1000000000000000128.0), "1000000000000000100"},
        {Json(0.1 + 0.2), "0.30000000000000004"},
        {Json(min_subnormal), "5e-324"},
        {Json(std::numeric_limits<double>::max()), "1.7976931348623157e+308"},
        {Json(std::numeric_limits<uint64_t>::max()), "18446744073709552000"},
        {Json(static_cast<int64_t>(-9007199254740993LL)), "-9007199254740992"},
        {Json(std::numeric_limits<double>::quiet_NaN()), "null"},
        {Json(std::numeric_limits<double>::infinity()), "null"},
    };
    for (size_t i = 0; i < cases.size(); ++i) {
        CHECK_EQ(canonical_json(cases[i].val), std::string(cases[i].expected),
                 "canonical number boundary #" + std::to_string(i));
    }

    // 16,374 pseudo-random binary64 reference digest matching Node V8 & Rust hash.rs!
    uint64_t bits = 0x7eccaaef21062f01ULL;
    Json::Array numbers;
    numbers.reserve(16384);
    for (int i = 0; i < 16384; ++i) {
        bits ^= bits << 13;
        bits ^= bits >> 7;
        bits ^= bits << 17;
        double d = 0.0;
        std::memcpy(&d, &bits, sizeof(double));
        if (std::isfinite(d)) {
            numbers.emplace_back(d);
        }
    }
    CHECK_EQ(numbers.size(), static_cast<size_t>(16374), "finite binary64 count");
    CHECK_EQ(
        hash_canonical(Json(std::move(numbers))),
        std::string("sha256:5b16733c2bb0687624190c3fb48ed637616b5a62e290cb40c002fc97ca02ffd3"),
        "16,374 random binary64 V8/Rust golden digest");

    // UTF-16 object key ordering ("\uE000" > U+1F600 surrogate 0xD83D)
    Json utf16_obj = Json::object({
        {"\xEE\x80\x80", 2}, // U+E000
        {"\xF0\x9F\x98\x80", Json::array({true, nullptr, Json::object({{"\n", "\xE2\x80\xA8"}, {"a", -0.0}})})}, // 😀 + U+2028
    });
    CHECK_EQ(
        canonical_json(utf16_obj),
        std::string("{\"\xF0\x9F\x98\x80\":[true,null,{\"\\n\":\"\xE2\x80\xA8\",\"a\":0}],\"\xEE\x80\x80\":2}"),
        "UTF-16 key order canonical_json");

    // parse_canonical_json exact parity with Rust hash.rs
    std::string raw_in =
        R"({"ratio":0.11255924170616113,"a":"n123","b":"the \"number\" 1.1e4","c":[1.0,1e2,-0,1e400],"123":0,"\u0073":1})";
    std::string expected_out =
        R"({"123":0,"a":"n123","b":"the \"number\" 1.1e4","c":[1,100,0,null],"ratio":0.11255924170616113,"s":1})";
    CHECK_EQ(canonical_json(parse_canonical_json(raw_in)), expected_out, "parse_canonical_json parity");

    // Malformed RFC 8259 inputs must fail
    for (const char* bad : {"{1:true}", "[01]", "[1e]", "[1.]", "[-.1]", "[1true]", "\"unclosed", "{\"a\":1,}", "\"\x01\""}) {
        std::string err;
        auto parsed = try_parse_json(bad, &err);
        check(!parsed.has_value(), std::string("reject malformed JSON: ") + bad);
    }

    // Exact integer vs float type preservation in parse_json
    Json typed = parse_json(R"({"i":-42,"u":18446744073709551615,"f":1.0,"s":"开物v3.7"})");
    check(typed["i"].is_int64() && typed["i"].as_int64() == -42, "int64 preserved");
    check(typed["u"].is_uint64() && typed["u"].as_uint64() == 18446744073709551615ULL, "uint64 preserved");
    check(typed["f"].is_double() && typed["f"].as_double() == 1.0, "double preserved");
    CHECK_EQ(typed["s"].as_string(), std::string("开物v3.7"), "UTF-8 string preserved");

    // Live cross-language parity with Node.js!
    auto node_exe = find_executable_in_path("node");
    check(node_exe.has_value(), "node executable found in PATH");
    if (node_exe) {
        Json complex = Json::object({
            {"z_neg_zero", -0.0},
            {"a_sum", 0.1 + 0.2},
            {"big_int_border", 1e20},
            {"sci_border", 1e21},
            {"small_dec", 1e-6},
            {"small_sci", 1e-7},
            {"unicode_cn", "开物v3.7原生引擎"},
            {"\xEE\x80\x80", "pua"},
            {"\xF0\x9F\x9A\x80", Json::array({1, -9007199254740991LL, nullptr, false, true, Json::object({{"ctrl", "\t\n\r\"\\"}, {"sub", min_subnormal}})})},
        });
        std::string cpp_canon = canonical_json(complex);
        std::string cpp_hash = hash_canonical(complex);

        const std::string node_script = R"JS(
const crypto = require('node:crypto');
function canonicalize(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonicalize).join(',') + ']';
  const keys = Object.keys(v).sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + canonicalize(v[k])).join(',') + '}';
}
const input = JSON.parse(process.argv[1]);
const c = canonicalize(input);
const h = 'sha256:' + crypto.createHash('sha256').update(c, 'utf8').digest('hex');
process.stdout.write(JSON.stringify({ c, h }));
)JS";
        ProcessOptions po;
        po.executable = *node_exe;
        po.args = {"-e", node_script, dump_json(complex)};
        po.timeout_ms = 10000;
        auto pr = run_process(po);
        check(pr.ok(), "Node canonical_json cross-check process ok", pr.stderr_str + " " + pr.error);
        if (pr.ok()) {
            Json nr = parse_json(pr.stdout_str);
            CHECK_EQ(cpp_canon, nr["c"].as_string(), "C++ vs Node canonical_json exact match");
            CHECK_EQ(cpp_hash, nr["h"].as_string(), "C++ vs Node hash_canonical exact match");
        }
    }
}

void test_crypto_and_ed25519_cross_lang() {
    std::cout << "--- Test 2: Crypto, RFC 8032 Ed25519 & Node node:crypto Bidirectional Parity ---\n";

    // Golden vector from rust/crates/kaiwu-contracts/src/signing.rs
    const std::string kNodePubPem =
        "-----BEGIN PUBLIC KEY-----\n"
        "MCowBQYDK2VwAyEA6kpsY+KcUgq+9VB7Ey7F+ZVHdq6+vnuSQh7qaRRG0iw=\n"
        "-----END PUBLIC KEY-----\n";
    const std::string kNodeSig =
        "BcpJ2n1cJcuIXy3SFTZZDsU9UNH5aSBaAk3yT9I5hW-V3RpwfNu7bHjzqJUhpZR-Fkin2MiGjIplqr2zqjmQBQ";

    Ed25519Seed seed7{};
    seed7.fill(7);
    auto pub7 = ed25519_public_from_seed(seed7);
    std::string pub7_pem = ed25519_public_key_to_spki_pem(pub7);
    CHECK_EQ(pub7_pem, kNodePubPem, "Ed25519 seed [7;32] SPKI PEM matches Rust/Node");
    CHECK_EQ(compute_key_id(pub7_pem), std::string("5cc558a6d81dbb98"), "compute_key_id matches signing.rs");

    Json payload = Json::object({{"z", -0.0}, {"a", 1}});
    std::string payload_hash = hash_canonical(payload);
    CHECK_EQ(
        payload_hash,
        std::string("sha256:b55af27c4bd5f02ebeca8f901b84d2940b22e7bea7230e4d06f275d903bfdd72"),
        "signing.rs payload_hash exact match");

    auto sig7 = ed25519_sign(seed7, payload_hash);
    std::string sig7_b64u = base64url_encode(sig7.data(), sig7.size());
    CHECK_EQ(sig7_b64u, kNodeSig, "Ed25519 signature matches Rust/Node golden vector");
    check(ed25519_verify(pub7, payload_hash, sig7), "Ed25519 verify golden signature");

    // Tampered signature & non-canonical S >= L must fail
    auto bad_sig = sig7;
    bad_sig[0] ^= 0x01;
    check(!ed25519_verify(pub7, payload_hash, bad_sig), "Ed25519 rejects tampered R");
    auto malleable_sig = sig7;
    malleable_sig[63] |= 0x20; // forces S >= L
    check(!ed25519_verify(pub7, payload_hash, malleable_sig), "Ed25519 rejects S >= L");

    // PKCS#8 / SPKI PEM round-trip
    std::string priv7_pem = ed25519_private_key_to_pkcs8_pem(seed7);
    auto decoded_seed = ed25519_private_key_from_pkcs8_pem(priv7_pem);
    check(decoded_seed.has_value() && *decoded_seed == seed7, "PKCS#8 PEM round-trip");
    auto decoded_pub = ed25519_public_key_from_spki_pem(pub7_pem);
    check(decoded_pub.has_value() && *decoded_pub == pub7, "SPKI PEM round-trip");

    // Strict Base64URL canonical checks
    check(!base64url_decode(kNodeSig + "=", true).has_value(), "base64url rejects padding");
    check(!base64url_decode(kNodeSig.substr(0, 85) + "R", true).has_value(), "base64url strict rejects non-zero trailing bits");

    // Live bidirectional cross-language test with Node node:crypto!
    auto node_exe = find_executable_in_path("node");
    if (node_exe) {
        // Direction 1: C++ generates keypair + signs -> Node verifies AND re-signs to confirm byte identity
        auto kp = ed25519_generate();
        std::string cpp_priv_pem = ed25519_private_key_to_pkcs8_pem(kp.seed);
        std::string cpp_pub_pem = ed25519_public_key_to_spki_pem(kp.public_key);
        std::string msg = "kaiwu-v3.7-cpp20-ed25519-证伪双向对拍-" + uuid_v4();
        auto cpp_sig = ed25519_sign(kp.seed, msg);
        std::string cpp_sig_b64u = base64url_encode(cpp_sig.data(), cpp_sig.size());

        const std::string node_verify_script = R"JS(
const crypto = require('node:crypto');
const input = JSON.parse(process.argv[1]);
const pubObj = crypto.createPublicKey(input.pubPem);
const privObj = crypto.createPrivateKey(input.privPem);
const msgBuf = Buffer.from(input.msg, 'utf8');
const sigBuf = Buffer.from(input.sigB64u, 'base64url');
const verified = crypto.verify(null, msgBuf, pubObj, sigBuf);
const nodeSigB64u = crypto.sign(null, msgBuf, privObj).toString('base64url');

// Direction 2: Node generates a brand-new Ed25519 keypair and signs a message
const pair = crypto.generateKeyPairSync('ed25519');
const nPrivPem = pair.privateKey.export({ type: 'pkcs8', format: 'pem' });
const nPubPem = pair.publicKey.export({ type: 'spki', format: 'pem' });
const nMsg = 'node-generated-message-中文测试-2026';
const nSig = crypto.sign(null, Buffer.from(nMsg, 'utf8'), pair.privateKey).toString('base64url');
process.stdout.write(JSON.stringify({
  verified,
  nodeSigB64u,
  nPrivPem,
  nPubPem,
  nMsg,
  nSig
}));
)JS";

        Json req = Json::object({
            {"pubPem", cpp_pub_pem},
            {"privPem", cpp_priv_pem},
            {"msg", msg},
            {"sigB64u", cpp_sig_b64u},
        });
        ProcessOptions po;
        po.executable = *node_exe;
        po.args = {"-e", node_verify_script, dump_json(req)};
        po.timeout_ms = 10000;
        auto pr = run_process(po);
        check(pr.ok(), "Node Ed25519 bidirectional process ok", pr.stderr_str + " " + pr.error);
        if (pr.ok()) {
            Json nr = parse_json(pr.stdout_str);
            check(nr["verified"].as_bool(), "C++ -> Node Ed25519 verify PASSED");
            CHECK_EQ(nr["nodeSigB64u"].as_string(), cpp_sig_b64u, "C++ vs Node Ed25519 deterministic signature identical");

            // Direction 2: C++ loads Node's PEMs and verifies Node's signature
            std::string err;
            auto n_pub = ed25519_public_key_from_spki_pem(nr["nPubPem"].as_string(), &err);
            check(n_pub.has_value(), "C++ parsed Node SPKI PEM", err);
            auto n_seed = ed25519_private_key_from_pkcs8_pem(nr["nPrivPem"].as_string(), &err);
            check(n_seed.has_value(), "C++ parsed Node PKCS#8 PEM", err);
            if (n_pub && n_seed) {
                check(ed25519_public_from_seed(*n_seed) == *n_pub, "Node seed derives exact Node public key");
                auto n_sig_bytes = base64url_decode(nr["nSig"].as_string(), true);
                check(n_sig_bytes.has_value() && n_sig_bytes->size() == 64, "Decoded Node base64url sig");
                if (n_sig_bytes && n_sig_bytes->size() == 64) {
                    Ed25519Signature n_sig{};
                    std::memcpy(n_sig.data(), n_sig_bytes->data(), 64);
                    check(ed25519_verify(*n_pub, nr["nMsg"].as_string(), n_sig), "Node -> C++ Ed25519 verify PASSED");
                    check(!ed25519_verify(*n_pub, nr["nMsg"].as_string() + "!", n_sig), "Node -> C++ rejects modified msg");
                }
            }
        }
    }
}

void test_http_server_concurrency_and_large_body() {
    std::cout << "--- Test 3: HTTP/1.1 Server Concurrency, Params, Large Body & Chunked ---\n";

    auto tmp_dir = create_temp_dir("kaiwu-http-");
    auto sample_file = tmp_dir / path_from_utf8("hello.js");
    write_file_atomic(sample_file, "export const x = 42;\n");

    HttpServerOptions opts;
    opts.bind_host = "127.0.0.1";
    opts.port = 0; // ephemeral
    opts.max_body_bytes = 16 * 1024 * 1024;
    HttpServer server(opts);

    server.get("/api/items/:id", [](const HttpRequest& req) {
        return HttpResponse::json(200, Json::object({
            {"id", req.param("id").value_or("")},
            {"tag", req.query("tag").value_or("")},
        }));
    });
    server.post("/api/hash", [](const HttpRequest& req) {
        return HttpResponse::json(200, Json::object({
            {"size", static_cast<uint64_t>(req.body.size())},
            {"sha256", sha256_hex(req.body)},
        }));
    });
    server.get("/static/*file", [tmp_dir](const HttpRequest& req) {
        auto rel = req.param("file").value_or("");
        auto safe = resolve_safe_subpath(tmp_dir, rel);
        if (!safe) return HttpResponse::text(403, "Forbidden");
        return HttpResponse::file(*safe);
    });
    server.set_response_filter([](const HttpRequest&, HttpResponse& resp) {
        resp.with_header("X-Kaiwu-Test", "ok");
    });

    std::string err;
    check(server.start(&err), "HttpServer::start(:0)", err);
    check(server.port() > 0, "HttpServer bound ephemeral port");
    std::string base = server.base_url();

    // Route param + query + security headers
    auto r1 = http_get(base + "/api/items/proj%2D42?tag=v37");
    check(r1.ok() && r1.status == 200, "GET /api/items/:id status 200", r1.error);
    if (r1.ok()) {
        Json j = parse_json(r1.body);
        CHECK_EQ(j["id"].as_string(), std::string("proj-42"), "path param URL decoded");
        CHECK_EQ(j["tag"].as_string(), std::string("v37"), "query param parsed");
        CHECK_EQ(r1.header("X-Content-Type-Options").value_or(""), std::string("nosniff"), "default security header");
        CHECK_EQ(r1.header("X-Kaiwu-Test").value_or(""), std::string("ok"), "response filter header");
    }

    // Static file MIME & HEAD support
    auto r_static = http_get(base + "/static/hello.js");
    check(r_static.ok() && r_static.status == 200, "GET /static/hello.js");
    CHECK_EQ(r_static.header("Content-Type").value_or(""), std::string("application/javascript; charset=utf-8"), "MIME type for .js");
    auto r_head = http_request("HEAD", base + "/static/hello.js");
    check(r_head.ok() && r_head.status == 200 && r_head.body.empty(), "HEAD fallback works with empty body");

    // 4 MB large payload loopback
    std::string large_payload(4 * 1024 * 1024, '\0');
    for (size_t i = 0; i < large_payload.size(); ++i) {
        large_payload[i] = static_cast<char>((i * 31 + 17) & 0xFF);
    }
    std::string expected_sha = sha256_hex(large_payload);
    auto r_big = http_request("POST", base + "/api/hash", {{"Content-Type", "application/octet-stream"}}, large_payload);
    check(r_big.ok() && r_big.status == 200, "POST 4MB payload status 200", r_big.error);
    if (r_big.ok()) {
        Json j = parse_json(r_big.body);
        CHECK_EQ(j["size"].as_uint64(), static_cast<uint64_t>(large_payload.size()), "4MB payload size exact");
        CHECK_EQ(j["sha256"].as_string(), expected_sha, "4MB payload SHA-256 exact");
    }

    // Raw chunked transfer-encoding request loopback
    {
        SOCKET cs = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
        sockaddr_in addr{};
        addr.sin_family = AF_INET;
        addr.sin_port = htons(server.port());
        inet_pton(AF_INET, "127.0.0.1", &addr.sin_addr);
        bool conn_ok = (connect(cs, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) == 0);
        check(conn_ok, "raw socket connect for chunked test");
        if (conn_ok) {
            std::string raw_req =
                "POST /api/hash HTTP/1.1\r\n"
                "Host: 127.0.0.1\r\n"
                "Transfer-Encoding: chunked\r\n"
                "Connection: close\r\n\r\n"
                "5\r\nhello\r\n"
                "6\r\n world\r\n"
                "0\r\n\r\n";
            send(cs, raw_req.data(), static_cast<int>(raw_req.size()), 0);
            std::string raw_resp;
            char buf[4096];
            int n = 0;
            while ((n = recv(cs, buf, sizeof(buf), 0)) > 0) raw_resp.append(buf, static_cast<size_t>(n));
            size_t body_pos = raw_resp.find("\r\n\r\n");
            check(body_pos != std::string::npos, "chunked response received");
            if (body_pos != std::string::npos) {
                Json j = parse_json(raw_resp.substr(body_pos + 4));
                CHECK_EQ(j["sha256"].as_string(), sha256_hex("hello world"), "chunked request body SHA-256 exact");
            }
        }
        closesocket(cs);
    }

    // 24 concurrent threads hitting server simultaneously
    std::atomic<int> ok_count{0};
    std::vector<std::thread> threads;
    constexpr int kThreads = 24;
    constexpr int kIters = 4;
    for (int t = 0; t < kThreads; ++t) {
        threads.emplace_back([&, t]() {
            for (int k = 0; k < kIters; ++k) {
                std::string id = "t" + std::to_string(t) + "_" + std::to_string(k);
                auto r = http_get(base + "/api/items/" + id + "?tag=cc");
                if (r.ok() && r.status == 200) {
                    auto j = try_parse_json(r.body);
                    if (j && (*j)["id"].as_string() == id) {
                        ++ok_count;
                    }
                }
            }
        });
    }
    for (auto& th : threads) th.join();
    CHECK_EQ(ok_count.load(), kThreads * kIters, "24x4 concurrent HTTP requests all succeeded");

    server.stop();
    check(!server.is_running(), "HttpServer graceful stop");
    remove_all_safe(tmp_dir);
}

void send_ws_server_frame(SOCKET s, uint8_t first_byte, std::string_view payload) {
    std::vector<uint8_t> frame;
    frame.push_back(first_byte);
    size_t len = payload.size();
    if (len <= 125) {
        frame.push_back(static_cast<uint8_t>(len));
    } else if (len <= 65535) {
        frame.push_back(126);
        frame.push_back(static_cast<uint8_t>((len >> 8) & 0xFF));
        frame.push_back(static_cast<uint8_t>(len & 0xFF));
    } else {
        frame.push_back(127);
        uint64_t l64 = static_cast<uint64_t>(len);
        for (int shift = 56; shift >= 0; shift -= 8) {
            frame.push_back(static_cast<uint8_t>((l64 >> shift) & 0xFF));
        }
    }
    frame.insert(frame.end(), payload.begin(), payload.end());
    size_t sent = 0;
    while (sent < frame.size()) {
        int n = send(s, reinterpret_cast<const char*>(frame.data() + sent), static_cast<int>(frame.size() - sent), 0);
        if (n <= 0) break;
        sent += static_cast<size_t>(n);
    }
}

bool read_ws_client_frame(SOCKET s, uint8_t& opcode_out, std::string& payload_out) {
    auto recv_exact = [&](uint8_t* dst, size_t n) -> bool {
        size_t got = 0;
        while (got < n) {
            int r = recv(s, reinterpret_cast<char*>(dst + got), static_cast<int>(n - got), 0);
            if (r <= 0) return false;
            got += static_cast<size_t>(r);
        }
        return true;
    };
    uint8_t hdr[2]{};
    if (!recv_exact(hdr, 2)) return false;
    opcode_out = hdr[0] & 0x0Fu;
    bool masked = (hdr[1] & 0x80u) != 0;
    uint64_t len = hdr[1] & 0x7Fu;
    if (len == 126) {
        uint8_t ext[2]{};
        if (!recv_exact(ext, 2)) return false;
        len = (static_cast<uint64_t>(ext[0]) << 8) | ext[1];
    } else if (len == 127) {
        uint8_t ext[8]{};
        if (!recv_exact(ext, 8)) return false;
        len = 0;
        for (int i = 0; i < 8; ++i) len = (len << 8) | ext[i];
    }
    uint8_t mask[4]{};
    if (masked && !recv_exact(mask, 4)) return false;
    payload_out.resize(static_cast<size_t>(len));
    if (len > 0 && !recv_exact(reinterpret_cast<uint8_t*>(payload_out.data()), static_cast<size_t>(len))) {
        return false;
    }
    if (masked) {
        for (size_t i = 0; i < payload_out.size(); ++i) {
            payload_out[i] = static_cast<char>(static_cast<uint8_t>(payload_out[i]) ^ mask[i & 3]);
        }
    }
    return true;
}

void test_websocket_rfc6455_loopback() {
    std::cout << "--- Test 4: WebSocket RFC 6455 Loopback (Text, 128KB Binary, Ping/Pong, Fragmentation) ---\n";

    // RFC 6455 official accept key vector
    CHECK_EQ(
        ws_compute_accept_key("dGhlIHNhbXBsZSBub25jZQ=="),
        std::string("s3pPLMBiTxaQ9kYGzzhZRbK+xOo="),
        "RFC 6455 Sec-WebSocket-Accept golden vector");

    WSADATA wsa{};
    WSAStartup(MAKEWORD(2, 2), &wsa);

    SOCKET ls = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    sockaddr_in sin{};
    sin.sin_family = AF_INET;
    sin.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    sin.sin_port = 0;
    bind(ls, reinterpret_cast<sockaddr*>(&sin), sizeof(sin));
    int slen = sizeof(sin);
    getsockname(ls, reinterpret_cast<sockaddr*>(&sin), &slen);
    uint16_t port = ntohs(sin.sin_port);
    listen(ls, 4);

    std::atomic<bool> pong_matched{false};
    std::thread server_thread([&]() {
        SOCKET c = accept(ls, nullptr, nullptr);
        if (c == INVALID_SOCKET) return;
        std::string req;
        char buf[4096];
        while (req.find("\r\n\r\n") == std::string::npos) {
            int n = recv(c, buf, sizeof(buf), 0);
            if (n <= 0) { closesocket(c); return; }
            req.append(buf, static_cast<size_t>(n));
        }
        std::string key;
        for (const auto& line : split_string(req, '\n')) {
            std::string t = trim_ascii(line);
            size_t col = t.find(':');
            if (col != std::string::npos && to_lower_ascii(trim_ascii(t.substr(0, col))) == "sec-websocket-key") {
                key = trim_ascii(t.substr(col + 1));
            }
        }
        std::string accept_key = ws_compute_accept_key(key);
        std::string resp =
            "HTTP/1.1 101 Switching Protocols\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            "Sec-WebSocket-Accept: " + accept_key + "\r\n\r\n";
        send(c, resp.data(), static_cast<int>(resp.size()), 0);

        // 1) Read text frame and echo back
        uint8_t op = 0;
        std::string data;
        if (read_ws_client_frame(c, op, data) && op == 0x1) {
            send_ws_server_frame(c, 0x81, "echo:" + data);
        }

        // 2) Read 128KB binary frame and echo back
        if (read_ws_client_frame(c, op, data) && op == 0x2) {
            send_ws_server_frame(c, 0x82, data);
        }

        // 3) Send fragmented message with an interleaved Ping frame!
        send_ws_server_frame(c, 0x01, "part1-");   // Text, FIN=0
        send_ws_server_frame(c, 0x89, "ping42");   // Ping interleaved!
        // Read Pong sent automatically by client
        if (read_ws_client_frame(c, op, data) && op == 0xA && data == "ping42") {
            pong_matched.store(true);
        }
        send_ws_server_frame(c, 0x00, "part2-");   // Continuation, FIN=0
        send_ws_server_frame(c, 0x80, "part3");    // Continuation, FIN=1

        // 4) Wait for client close
        read_ws_client_frame(c, op, data);
        closesocket(c);
    });

    WsClient ws;
    std::string err;
    std::string url = "ws://127.0.0.1:" + std::to_string(port) + "/devtools/browser/test";
    check(ws.connect(url, {}, &err), "WsClient::connect", err);

    // 1) Text frame
    check(ws.send_text("hello-cdp-中文", &err), "WsClient::send_text", err);
    WsMessage m1;
    check(ws.receive(m1, 5000, &err), "WsClient::receive text", err);
    CHECK_EQ(m1.payload, std::string("echo:hello-cdp-中文"), "WS text echo exact");

    // 2) 128KB Binary frame (exercises 64-bit extended length)
    std::vector<uint8_t> big_bin(128 * 1024);
    for (size_t i = 0; i < big_bin.size(); ++i) big_bin[i] = static_cast<uint8_t>((i * 13 + 5) & 0xFF);
    check(ws.send_binary(big_bin.data(), big_bin.size(), &err), "WsClient::send_binary 128KB", err);
    WsMessage m2;
    check(ws.receive(m2, 5000, &err), "WsClient::receive 128KB binary", err);
    check(m2.opcode == WsOpcode::Binary && m2.payload.size() == big_bin.size() &&
              std::memcmp(m2.payload.data(), big_bin.data(), big_bin.size()) == 0,
          "WS 128KB binary echo byte-identical");

    // 3) Reassembled fragmented message + automatic Pong
    WsMessage m3;
    check(ws.receive(m3, 5000, &err), "WsClient::receive fragmented + auto-pong", err);
    CHECK_EQ(m3.payload, std::string("part1-part2-part3"), "WS fragmented message reassembled");

    ws.close(1000, "done");
    server_thread.join();
    closesocket(ls);
    check(pong_matched.load(), "WS client auto-replied Pong to interleaved Ping");
}

void test_proc_fs_lock_and_traversal() {
    std::cout << "--- Test 5: Process Safe Args, Atomic Write, FileLock, Path Traversal & Assets ---\n";

    // Safe argument quoting & zero shell injection via Node
    auto node_exe = find_executable_in_path("node");
    if (node_exe) {
        std::vector<std::string> tricky_args = {
            "plain",
            "with spaces and \"quotes\"",
            "trailing\\backslash\\",
            "meta & | > < %PATH% $(whoami)",
            "中文路径\\开物v3.7",
            ""
        };
        ProcessOptions po;
        po.executable = *node_exe;
        po.args = {"-e", "process.stdout.write(JSON.stringify({argv:process.argv.slice(1),env:process.env.KAIWU_TEST_ENV}))"};
        po.args.insert(po.args.end(), tricky_args.begin(), tricky_args.end());
        po.env_overrides["KAIWU_TEST_ENV"] = "中文环境变量_OK";
        po.timeout_ms = 10000;
        auto pr = run_process(po);
        check(pr.ok(), "run_process tricky args ok", pr.stderr_str + " " + pr.error);
        if (pr.ok()) {
            Json j = parse_json(pr.stdout_str);
            CHECK_EQ(j["env"].as_string(), std::string("中文环境变量_OK"), "UTF-8 env override preserved");
            const auto& arr = j["argv"].as_array();
            CHECK_EQ(arr.size(), tricky_args.size(), "argv count exact");
            for (size_t i = 0; i < tricky_args.size() && i < arr.size(); ++i) {
                CHECK_EQ(arr[i].as_string(), tricky_args[i], "argv[" + std::to_string(i) + "] exact no shell interpolation");
            }
        }

        // Timeout kills hung child process
        ProcessOptions to;
        to.executable = *node_exe;
        to.args = {"-e", "setTimeout(() => {}, 30000)"};
        to.timeout_ms = 300;
        auto tr = run_process(to);
        check(tr.spawned && tr.timed_out, "run_process enforces timeout & kills process tree");

        // ChildProcess interactive stdin/stdout line streaming
        ProcessOptions co;
        co.executable = *node_exe;
        co.args = {"-e", "const rl=require('readline').createInterface({input:process.stdin}); rl.on('line', l=>{console.log('L:'+l); if(l==='bye') process.exit(0);});"};
        std::string spawn_err;
        auto child = ChildProcess::spawn(co, true, true, true, &spawn_err);
        check(child.has_value(), "ChildProcess::spawn ok", spawn_err);
        if (child) {
            child->write_stdin("hello\nbye\n");
            std::string l1, l2;
            check(child->read_stdout_line(l1, 5000), "ChildProcess read line 1");
            check(child->read_stdout_line(l2, 5000), "ChildProcess read line 2");
            CHECK_EQ(l1, std::string("L:hello"), "ChildProcess line 1");
            CHECK_EQ(l2, std::string("L:bye"), "ChildProcess line 2");
            int exit_code = -1;
            check(child->wait(5000, &exit_code) && exit_code == 0, "ChildProcess clean exit 0");
        }
    }

    // Atomic write & Unicode directory + concurrent publish_file_exclusive
    auto tmp = create_temp_dir("kaiwu-fs-测试-");
    auto target_file = tmp / path_from_utf8("子目录") / path_from_utf8("config.json");
    std::string err;
    check(write_file_atomic(target_file, "{\"v\":1}", &err), "write_file_atomic create", err);
    check(write_file_atomic(target_file, "{\"v\":2}", &err), "write_file_atomic overwrite", err);
    CHECK_EQ(read_file_text(target_file).value_or(""), std::string("{\"v\":2}"), "atomic overwrite persisted");

    // Exclusive publish race across 4 threads
    auto pub_path = tmp / path_from_utf8("exclusive.key");
    std::vector<std::thread> pub_threads;
    std::atomic<int> created_count{0};
    for (int i = 0; i < 4; ++i) {
        pub_threads.emplace_back([&, i]() {
            bool existed = false;
            if (publish_file_exclusive(pub_path, "writer-" + std::to_string(i), &existed)) {
                if (!existed) ++created_count;
            }
        });
    }
    for (auto& t : pub_threads) t.join();
    CHECK_EQ(created_count.load(), 1, "publish_file_exclusive exactly 1 winner among 4 threads");

    // FileLock exclusivity
    auto lock_path = tmp / path_from_utf8("project.lock");
    auto lk1 = FileLock::acquire(lock_path, FileLock::Mode::Exclusive, 0, &err);
    check(lk1.has_value() && lk1->is_locked(), "FileLock::acquire #1", err);
    auto lk2 = FileLock::acquire(lock_path, FileLock::Mode::Exclusive, 0, &err);
    check(!lk2.has_value(), "FileLock non-blocking conflict rejected while held");
    lk1->release();
    auto lk3 = FileLock::acquire(lock_path, FileLock::Mode::Exclusive, 0, &err);
    check(lk3.has_value() && lk3->is_locked(), "FileLock re-acquired after release");
    lk3->release();

    // Path traversal protection
    check(resolve_safe_subpath(tmp, "a/b/../c.txt").has_value(), "resolve_safe_subpath allows safe relative");
    check(!resolve_safe_subpath(tmp, "../escape.txt").has_value(), "resolve_safe_subpath rejects ../escape");
    check(!resolve_safe_subpath(tmp, "a/b/../../../escape.txt").has_value(), "resolve_safe_subpath rejects deep escape");
    check(!resolve_safe_subpath(tmp, "/etc/passwd").has_value(), "resolve_safe_subpath rejects leading slash");
    check(!resolve_safe_subpath(tmp, "C:\\Windows\\win.ini").has_value(), "resolve_safe_subpath rejects drive prefix");
    check(!resolve_safe_subpath(tmp, std::string_view("ok\0bad", 6)).has_value(), "resolve_safe_subpath rejects NUL byte");

    // Timestamp & URL codec
    std::string now_iso = iso8601_utc_now(true);
    check(now_iso.size() == 24 && now_iso.back() == 'Z', "iso8601_utc_now format", now_iso);
    CHECK_EQ(url_decode(url_encode("开物 v3.7&a=b")).value_or(""), std::string("开物 v3.7&a=b"), "URL codec round-trip");

    // Assets directory discovery
    auto assets = find_assets_dir();
    check(assets.has_value(), "find_assets_dir locates cpp/assets");
    if (assets) {
        check(std::filesystem::is_regular_file(*assets / "browser-probe.js"), "cpp/assets/browser-probe.js present");
        check(std::filesystem::is_regular_file(*assets / "registry-catalog.json"), "cpp/assets/registry-catalog.json present");
    }

    remove_all_safe(tmp);
}

} // namespace

int main() {
    test_json_and_canonical_hash();
    test_crypto_and_ed25519_cross_lang();
    test_http_server_concurrency_and_large_body();
    test_websocket_rfc6455_loopback();
    test_proc_fs_lock_and_traversal();

    std::cout << "\n========================================\n";
    std::cout << "test_base summary: passed=" << g_passed << " failed=" << g_failed << "\n";
    std::cout << "========================================\n";
    return g_failed == 0 ? 0 : 1;
}
