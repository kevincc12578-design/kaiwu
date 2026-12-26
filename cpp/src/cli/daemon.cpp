#include "cli/daemon.hpp"

#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>

#include <algorithm>
#include <array>
#include <cctype>
#include <mutex>
#include <stdexcept>
#include <system_error>
#include <thread>

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/http_server.hpp"
#include "base/proc.hpp"
#include "cli/error.hpp"
#include "cli/http_client.hpp"

namespace kaiwu::cli {

namespace {

constexpr const char* kDescriptorFile = "daemon.json";
constexpr int kHealthTimeoutMs = 600;
constexpr auto kStartTimeout = std::chrono::seconds(12);
constexpr int kCallTimeoutMs = 300000;

std::atomic<bool> g_shutdown_requested{false};
std::once_flag g_ctrl_handler_once;

BOOL WINAPI console_ctrl_handler(DWORD ctrl_type) {
    if (ctrl_type == CTRL_C_EVENT || ctrl_type == CTRL_BREAK_EVENT ||
        ctrl_type == CTRL_CLOSE_EVENT || ctrl_type == CTRL_SHUTDOWN_EVENT) {
        g_shutdown_requested.store(true, std::memory_order_release);
        return TRUE;
    }
    return FALSE;
}

bool constant_time_equal(std::string_view a, std::string_view b) {
    if (a.size() != b.size()) {
        return false;
    }
    unsigned char diff = 0;
    for (size_t i = 0; i < a.size(); ++i) {
        diff |= static_cast<unsigned char>(a[i]) ^ static_cast<unsigned char>(b[i]);
    }
    return diff == 0;
}

bool is_ascii_hex_64(std::string_view s) {
    if (s.size() != 64) return false;
    for (unsigned char c : s) {
        if (!std::isxdigit(c)) return false;
    }
    return true;
}

std::optional<DaemonDescriptor> read_descriptor_file(const std::filesystem::path& path, std::string* err_out = nullptr) {
    auto text = base::read_file_text(path, err_out);
    if (!text.has_value()) {
        return std::nullopt;
    }
    auto parsed = base::try_parse_json(*text, err_out);
    if (!parsed.has_value()) {
        return std::nullopt;
    }
    auto desc = DaemonDescriptor::from_json(*parsed);
    if (!desc.has_value() && err_out) {
        *err_out = "invalid daemon descriptor JSON";
    }
    return desc;
}

struct PublishedDescriptorGuard {
    std::filesystem::path path;
    std::string token;
    base::FileLock lock;

    ~PublishedDescriptorGuard() {
        auto current = read_descriptor_file(path);
        if (current.has_value() && current->token == token) {
            std::error_code ec;
            std::filesystem::remove(path, ec);
        }
    }
};

struct DaemonState {
    DaemonDescriptor descriptor;
    DaemonToolDispatcher dispatcher;
    std::atomic<size_t> pending{0};
    std::mutex activity_mutex;
    std::chrono::steady_clock::time_point last_activity = std::chrono::steady_clock::now();

    std::optional<EngineError> check_host(const base::HttpRequest& req) const {
        std::string expected = "127.0.0.1:" + std::to_string(descriptor.port);
        size_t count = 0;
        std::string first;
        for (const auto& [k, v] : req.headers) {
            if (base::to_lower_ascii(k) == "host") {
                if (count == 0) first = v;
                ++count;
            }
        }
        if (count == 1 && first == expected) {
            return std::nullopt;
        }
        return EngineError::make(403, "FORBIDDEN_HOST", "The daemon requires its loopback Host header.");
    }

    std::optional<EngineError> authorize(const base::HttpRequest& req) const {
        if (auto err = check_host(req)) {
            return err;
        }
        size_t count = 0;
        std::string first;
        for (const auto& [k, v] : req.headers) {
            if (base::to_lower_ascii(k) == "authorization") {
                if (count == 0) first = v;
                ++count;
            }
        }
        if (count != 1 || !base::starts_with(first, "Bearer ")) {
            return EngineError::make(401, "INVALID_DAEMON_TOKEN", "Invalid daemon token.");
        }
        std::string_view token_view(first.data() + 7, first.size() - 7);
        if (!constant_time_equal(token_view, descriptor.token)) {
            return EngineError::make(401, "INVALID_DAEMON_TOKEN", "Invalid daemon token.");
        }
        return std::nullopt;
    }
};

struct ActivityGuard {
    DaemonState& state;
    explicit ActivityGuard(DaemonState& s) : state(s) {
        state.pending.fetch_add(1, std::memory_order_acq_rel);
    }
    ~ActivityGuard() {
        {
            std::lock_guard<std::mutex> lk(state.activity_mutex);
            state.last_activity = std::chrono::steady_clock::now();
        }
        state.pending.fetch_sub(1, std::memory_order_acq_rel);
    }
};

base::HttpResponse error_response(const EngineError& err) {
    return base::HttpResponse::json(err.status, err.to_failure_json());
}

base::ChildProcess spawn_daemon_process(const EngineConfig& config) {
    base::ProcessOptions opts;
    opts.executable = base::current_executable_path();
    opts.args = {
        "daemon",
        "--repo-root", base::path_to_utf8(config.repo_root),
        "--data-dir", base::path_to_utf8(config.store_dir),
    };
    opts.env_overrides["KAIWU_TEMPLATES_ROOT"] = base::path_to_utf8(config.templates_root);
    opts.env_overrides["KAIWU_TRUST_ROOT_DIR"] = base::path_to_utf8(config.trust_root_dir);
    opts.hide_window = true;

    std::string err;
    auto child = base::ChildProcess::spawn(opts, false, false, false, &err);
    if (!child.has_value()) {
        throw std::runtime_error("could not start the shared Kaiwu daemon: " + err);
    }
    return std::move(*child);
}

} // namespace

std::atomic<bool>& install_shutdown_handler() {
    std::call_once(g_ctrl_handler_once, []() {
        SetConsoleCtrlHandler(console_ctrl_handler, TRUE);
    });
    return g_shutdown_requested;
}

DaemonIdentity DaemonIdentity::make(const EngineConfig& config, uint32_t process_id) {
    return DaemonIdentity{
        process_id,
        std::string(kKaiwuVersion),
        config.repo_root,
        config.templates_root,
        config.store_dir,
        config.trust_root_dir,
    };
}

bool DaemonIdentity::operator==(const DaemonIdentity& other) const {
    return pid == other.pid &&
           version == other.version &&
           repo_root == other.repo_root &&
           templates_root == other.templates_root &&
           store_dir == other.store_dir &&
           trust_root_dir == other.trust_root_dir;
}

base::Json DaemonIdentity::to_json() const {
    return base::Json::object({
        {"pid", static_cast<uint64_t>(pid)},
        {"version", version},
        {"repoRoot", base::path_to_utf8(repo_root)},
        {"templatesRoot", base::path_to_utf8(templates_root)},
        {"storeDir", base::path_to_utf8(store_dir)},
        {"trustRootDir", base::path_to_utf8(trust_root_dir)},
    });
}

std::optional<DaemonIdentity> DaemonIdentity::from_json(const base::Json& obj) {
    if (!obj.is_object()) return std::nullopt;
    const base::Json* pid = obj.get("pid");
    const base::Json* version = obj.get("version");
    const base::Json* repo = obj.get("repoRoot");
    const base::Json* templates = obj.get("templatesRoot");
    const base::Json* store = obj.get("storeDir");
    const base::Json* trust = obj.get("trustRootDir");
    if (!pid || !pid->is_integer() || !version || !version->is_string() ||
        !repo || !repo->is_string() || !templates || !templates->is_string() ||
        !store || !store->is_string() || !trust || !trust->is_string()) {
        return std::nullopt;
    }
    return DaemonIdentity{
        static_cast<uint32_t>(pid->uint64_or(0)),
        version->as_string(),
        base::path_from_utf8(repo->as_string()),
        base::path_from_utf8(templates->as_string()),
        base::path_from_utf8(store->as_string()),
        base::path_from_utf8(trust->as_string()),
    };
}

base::Json DaemonDescriptor::to_json() const {
    base::Json obj = identity.to_json();
    obj["port"] = static_cast<uint64_t>(port);
    obj["token"] = token;
    return obj;
}

std::optional<DaemonDescriptor> DaemonDescriptor::from_json(const base::Json& obj) {
    auto id = DaemonIdentity::from_json(obj);
    if (!id.has_value()) return std::nullopt;
    const base::Json* port = obj.get("port");
    const base::Json* token = obj.get("token");
    if (!port || !port->is_integer() || !token || !token->is_string()) {
        return std::nullopt;
    }
    uint64_t p = port->uint64_or(0);
    if (p == 0 || p > 65535) return std::nullopt;
    return DaemonDescriptor{std::move(*id), static_cast<uint16_t>(p), token->as_string()};
}

void serve_daemon(
    const EngineConfig& config,
    uint16_t port,
    std::optional<std::chrono::seconds> idle_timeout,
    DaemonToolDispatcher dispatcher,
    std::atomic<bool>* external_stop) {
    std::error_code ec;
    std::filesystem::create_directories(config.store_dir, ec);
    if (ec) {
        throw std::runtime_error("create daemon data directory: " + ec.message());
    }

    std::string lock_err;
    auto lock = base::FileLock::acquire(
        config.store_dir / ".daemon.lock",
        base::FileLock::Mode::Exclusive,
        0,
        &lock_err);
    if (!lock.has_value()) {
        throw std::runtime_error("another kaiwu daemon already holds the data directory lock");
    }

    base::HttpServerOptions srv_opts;
    srv_opts.bind_host = "127.0.0.1";
    srv_opts.port = port;
    srv_opts.max_body_bytes = 32 * 1024 * 1024;
    srv_opts.read_timeout_ms = 30000;
    srv_opts.write_timeout_ms = 30000;
    srv_opts.add_default_security_headers = false;

    base::HttpServer server(srv_opts);
    auto state = std::make_shared<DaemonState>();
    state->dispatcher = std::move(dispatcher);

    server.get("/health", [state](const base::HttpRequest& req) -> base::HttpResponse {
        bool has_auth = req.header("authorization").has_value();
        auto err = has_auth ? state->authorize(req) : state->check_host(req);
        if (err.has_value()) {
            return error_response(*err);
        }
        std::optional<ActivityGuard> act;
        if (has_auth) {
            act.emplace(*state);
        }
        base::Json body = state->descriptor.identity.to_json();
        body["ok"] = true;
        return base::HttpResponse::json(200, body);
    });

    auto call_handler = [state](const base::HttpRequest& req) -> base::HttpResponse {
        if (auto err = state->authorize(req)) {
            return error_response(*err);
        }
        ActivityGuard act(*state);

        base::Json body;
        try {
            body = base::parse_canonical_json(req.body);
        } catch (...) {
            return error_response(EngineError::invalid("Expected a daemon MCP call object."));
        }
        if (!body.is_object() || body.size() != 2 || !body.contains("name") || !body.contains("arguments") ||
            !body.at("name").is_string()) {
            return error_response(EngineError::invalid("Expected a daemon MCP call object."));
        }
        std::string tool_name = body.at("name").as_string();
        base::Json args = std::move(body["arguments"]);

        try {
            base::Json data = state->dispatcher(tool_name, std::move(args));
            return base::HttpResponse::json(200, base::Json::object({
                {"ok", true},
                {"data", std::move(data)},
            }));
        } catch (const EngineError& err) {
            return error_response(err);
        } catch (const std::exception& ex) {
            return error_response(EngineError::internal(ex.what()));
        }
    };

    server.post("/mcp/call", call_handler);
    server.post("/rpc", call_handler);

    std::string start_err;
    if (!server.start(&start_err)) {
        throw std::runtime_error("bind daemon loopback listener: " + start_err);
    }

    uint16_t bound_port = server.port();
    auto rand_bytes = base::random_bytes(32);
    std::string token = base::hex_encode(rand_bytes);
    uint32_t self_pid = static_cast<uint32_t>(GetCurrentProcessId());

    state->descriptor = DaemonDescriptor{
        DaemonIdentity::make(config, self_pid),
        bound_port,
        token,
    };

    std::filesystem::path desc_path = config.store_dir / kDescriptorFile;
    std::string write_err;
    if (!base::write_file_atomic(desc_path, base::dump_json(state->descriptor.to_json()), &write_err)) {
        server.stop();
        throw std::runtime_error("publish daemon descriptor: " + write_err);
    }

    PublishedDescriptorGuard published{desc_path, token, std::move(*lock)};
    auto& shutdown_flag = install_shutdown_handler();

    while (true) {
        if (shutdown_flag.load(std::memory_order_acquire) ||
            (external_stop && external_stop->load(std::memory_order_acquire))) {
            break;
        }
        if (idle_timeout.has_value()) {
            std::chrono::steady_clock::duration elapsed;
            {
                std::lock_guard<std::mutex> lk(state->activity_mutex);
                elapsed = std::chrono::steady_clock::now() - state->last_activity;
            }
            if (state->pending.load(std::memory_order_acquire) == 0 && elapsed >= *idle_timeout) {
                break;
            }
        }
        auto sleep_ms = idle_timeout.has_value()
            ? std::min<int64_t>(250, std::chrono::duration_cast<std::chrono::milliseconds>(*idle_timeout).count())
            : 100;
        if (sleep_ms < 25) sleep_ms = 25;
        std::this_thread::sleep_for(std::chrono::milliseconds(sleep_ms));
    }

    server.stop();
}

std::optional<DaemonClient> DaemonClient::probe(
    const std::filesystem::path& descriptor_path,
    const EngineConfig& config,
    std::string* error_out) {
    std::error_code ec;
    if (!std::filesystem::is_regular_file(descriptor_path, ec)) {
        return std::nullopt;
    }
    auto desc = read_descriptor_file(descriptor_path, error_out);
    if (!desc.has_value()) {
        return std::nullopt;
    }
    if (desc->port == 0 || !is_ascii_hex_64(desc->token)) {
        if (error_out) *error_out = "invalid daemon descriptor";
        return std::nullopt;
    }

    auto resp = loopback_http_request(desc->port, "GET", "/health", desc->token, "", kHealthTimeoutMs);
    if (!resp.ok()) {
        if (error_out) *error_out = resp.error;
        return std::nullopt;
    }
    if (!resp.is_success()) {
        if (error_out) *error_out = "daemon health returned " + std::to_string(resp.status);
        return std::nullopt;
    }
    auto parsed = base::try_parse_json(resp.body, error_out);
    if (!parsed.has_value() || !parsed->is_object()) {
        if (error_out) *error_out = "invalid daemon health JSON";
        return std::nullopt;
    }
    const base::Json* ok_val = parsed->get("ok");
    auto health_id = DaemonIdentity::from_json(*parsed);
    if (!ok_val || !ok_val->is_bool() || !ok_val->as_bool() || !health_id.has_value() ||
        !(*health_id == desc->identity) ||
        !(*health_id == DaemonIdentity::make(config, desc->identity.pid))) {
        if (error_out) {
            *error_out = "daemon identity mismatch for version, repository, templates, data directory, or trust root";
        }
        return std::nullopt;
    }

    return DaemonClient(std::move(*desc));
}

DaemonClient DaemonClient::connect(const EngineConfig& config) {
    auto desc_path = config.store_dir / kDescriptorFile;
    std::string last_error;
    if (auto existing = probe(desc_path, config, &last_error); existing.has_value()) {
        return std::move(*existing);
    }

    base::ChildProcess child = spawn_daemon_process(config);
    auto started = std::chrono::steady_clock::now();
    while (true) {
        std::string probe_err;
        if (auto client = probe(desc_path, config, &probe_err); client.has_value()) {
            if (client->descriptor_.identity.pid != child.pid() && child.is_running()) {
                child.terminate();
                child.wait(2000);
            } else {
                child.detach();
            }
            return std::move(*client);
        }
        if (!probe_err.empty()) {
            last_error = std::move(probe_err);
        }

        if (std::chrono::steady_clock::now() - started >= kStartTimeout) {
            int exit_code = -1;
            bool exited = !child.is_running();
            if (exited) {
                child.wait(0, &exit_code);
            }
            std::string details = last_error.empty() ? "no live matching descriptor" : last_error;
            std::string status_str = exited ? ("exit " + std::to_string(exit_code)) : "running";
            throw std::runtime_error(
                "Shared Kaiwu daemon did not become ready (" + details + ", child status " + status_str +
                "). Start `kaiwu daemon` to diagnose or pass `--standalone`.");
        }
        std::this_thread::sleep_for(std::chrono::milliseconds(60));
    }
}

base::Json DaemonClient::call(const std::string& name, base::Json arguments) const {
    static const std::array<std::string_view, 3> kVerifyPaths = {"artifactDir", "sourceDir", "shotsDir"};
    static const std::array<std::string_view, 1> kWitnessPaths = {"bundlePath"};
    static const std::array<std::string_view, 1> kEuVerifyPaths = {"assemblyPath"};
    static const std::array<std::string_view, 4> kEuCompilePaths = {"assemblyPath", "outDir", "shotsDir", "dataDir"};

    std::vector<std::string_view> path_keys;
    if (name == "kaiwu_verify_run") {
        path_keys.assign(kVerifyPaths.begin(), kVerifyPaths.end());
    } else if (name == "kaiwu_witness_verify") {
        path_keys.assign(kWitnessPaths.begin(), kWitnessPaths.end());
    } else if (name == "kaiwu_eu_assembly_verify") {
        path_keys.assign(kEuVerifyPaths.begin(), kEuVerifyPaths.end());
    } else if (name == "kaiwu_eu_assembly_compile") {
        path_keys.assign(kEuCompilePaths.begin(), kEuCompilePaths.end());
    }

    if (arguments.is_object()) {
        for (std::string_view key : path_keys) {
            base::Json* v = arguments.get(key);
            if (v && v->is_string() && !v->as_string().empty()) {
                std::error_code ec;
                auto abs = std::filesystem::absolute(base::path_from_utf8(v->as_string()), ec);
                if (ec) {
                    throw EngineError::internal("Failed to resolve path argument: " + ec.message());
                }
                arguments[key] = base::path_to_utf8(abs);
            }
        }
    }

    base::Json req_body = base::Json::object({
        {"name", name},
        {"arguments", std::move(arguments)},
    });
    std::string serialized = base::dump_json(req_body);

    auto resp = loopback_http_request(
        descriptor_.port, "POST", "/mcp/call", descriptor_.token, serialized, kCallTimeoutMs);
    if (!resp.ok()) {
        throw EngineError::make(502, "DAEMON_UNAVAILABLE", resp.error);
    }

    base::Json parsed;
    bool parsed_ok = false;
    try {
        parsed = base::parse_canonical_json(resp.body);
        parsed_ok = parsed.is_object();
    } catch (...) {
        parsed_ok = false;
    }

    if (parsed_ok) {
        const base::Json* ok_val = parsed.get("ok");
        if (ok_val && ok_val->is_bool()) {
            if (ok_val->as_bool() && resp.is_success()) {
                const base::Json* data = parsed.get("data");
                return data ? *data : base::Json::null();
            }
            if (!ok_val->as_bool()) {
                const base::Json* err = parsed.get("error");
                if (err && err->is_object()) {
                    std::string code = (err->contains("code") && err->at("code").is_string())
                        ? err->at("code").as_string()
                        : "DAEMON_ERROR";
                    std::string msg = (err->contains("message") && err->at("message").is_string())
                        ? err->at("message").as_string()
                        : "Daemon tool call failed.";
                    EngineError e(resp.status, std::move(code), std::move(msg));
                    if (const base::Json* d = err->get("details"); d && !d->is_null()) {
                        e.with_details(*d);
                    }
                    throw e;
                }
            }
        }
    }

    throw EngineError::make(
        resp.status > 0 ? resp.status : 502,
        "DAEMON_RESPONSE_INVALID",
        "Expected a Kaiwu daemon response, received " + std::to_string(resp.status) + ".");
}

} // namespace kaiwu::cli
