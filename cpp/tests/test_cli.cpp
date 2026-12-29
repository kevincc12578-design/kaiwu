#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdlib>
#include <filesystem>
#include <iostream>
#include <set>
#include <sstream>
#include <stdexcept>
#include <string>
#include <thread>
#include <vector>

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/http_server.hpp"
#include "base/json.hpp"
#include "base/proc.hpp"
#include "cli/cli_args.hpp"
#include "cli/config.hpp"
#include "cli/cubism_assets.hpp"
#include "cli/daemon.hpp"
#include "cli/editorial/editorial.hpp"
#include "cli/engine.hpp"
#include "cli/error.hpp"
#include "cli/eu_assembly.hpp"
#include "cli/http_client.hpp"
#include "cli/mcp_protocol.hpp"
#include "cli/mcp_schema.hpp"
#include "cli/mcp_tools.hpp"
#include "cli/templates.hpp"

using namespace kaiwu;
using namespace kaiwu::cli;

namespace {

int g_passed = 0;
int g_failed = 0;

#define CHECK(cond)                                                                             \
    do {                                                                                        \
        if (!(cond)) {                                                                          \
            throw std::runtime_error(                                                           \
                std::string("CHECK failed at line ") + std::to_string(__LINE__) + ": " #cond);  \
        }                                                                                       \
    } while (0)

#define CHECK_EQ(a, b)                                                                          \
    do {                                                                                        \
        auto _va = (a);                                                                         \
        auto _vb = (b);                                                                         \
        if (!(_va == _vb)) {                                                                    \
            std::ostringstream _oss;                                                            \
            _oss << "CHECK_EQ failed at line " << __LINE__ << ": " #a " != " #b;                \
            throw std::runtime_error(_oss.str());                                               \
        }                                                                                       \
    } while (0)

void run_test(const char* name, const std::function<void()>& fn) {
    try {
        fn();
        ++g_passed;
        std::cout << "[PASS] " << name << "\n" << std::flush;
    } catch (const std::exception& ex) {
        ++g_failed;
        std::cerr << "[FAIL] " << name << ": " << ex.what() << "\n" << std::flush;
    }
}

struct TempDir {
    std::filesystem::path path;
    explicit TempDir(std::string_view prefix = "kaiwu-test-cli-")
        : path(base::create_temp_dir(prefix)) {}
    ~TempDir() { base::remove_all_safe(path); }
};

std::filesystem::path find_repo_root() {
    if (auto env = base::get_env_utf8("KAIWU_REPO_ROOT"); env.has_value() && !env->empty()) {
        return base::path_from_utf8(*env);
    }
    auto cur = std::filesystem::current_path();
    while (true) {
        if (std::filesystem::is_directory(cur / "apps" / "workbench" / "templates" / "v34")) {
            return cur;
        }
        auto p = cur.parent_path();
        if (p.empty() || p == cur) break;
        cur = p;
    }
    auto exe_dir = base::current_executable_path().parent_path();
    auto cand = exe_dir.parent_path().parent_path();
    if (std::filesystem::is_directory(cand / "apps" / "workbench" / "templates" / "v34")) {
        return cand;
    }
    throw std::runtime_error("Cannot locate Kaiwu repository root");
}

std::filesystem::path find_kaiwu_exe(const std::filesystem::path& repo_root) {
    if (auto env = base::get_env_utf8("KAIWU_EXE_PATH"); env.has_value() && !env->empty()) {
        return base::path_from_utf8(*env);
    }
    auto sibling = base::current_executable_path().parent_path() / "kaiwu.exe";
    if (std::filesystem::is_regular_file(sibling)) return sibling;
    auto bin_path = repo_root / "cpp" / "bin" / "kaiwu.exe";
    if (std::filesystem::is_regular_file(bin_path)) return bin_path;
    throw std::runtime_error("Cannot locate cpp/bin/kaiwu.exe");
}

base::ProcessOptions base_kaiwu_opts(
    const std::filesystem::path& exe,
    const std::filesystem::path& repo,
    std::vector<std::string> args) {
    base::ProcessOptions opts;
    opts.executable = exe;
    opts.args = std::move(args);
    opts.cwd = repo;
    opts.env_overrides["KAIWU_REPO_ROOT"] = base::path_to_utf8(repo);
    opts.env_remove = {
        "KAIWU_TEMPLATES_ROOT",
        "KAIWU_DATA_DIR",
        "KAIWU_MCP_STANDALONE",
        "KAIWU_TRUST_ROOT_DIR",
        "KAIWU_DAEMON_PORT",
        "KAIWU_DAEMON_IDLE_TIMEOUT",
        "KAIWU_V37_MCP",
        "KAIWU_LEGACY_MCP",
        "KAIWU_TRIAL_PIN",
        "KAIWU_RUNTIME_MODULE",
    };
    opts.timeout_ms = 60000;
    opts.hide_window = true;
    return opts;
}

base::Json run_kaiwu_json(const base::ProcessOptions& opts) {
    auto res = base::run_process(opts);
    if (!res.ok()) {
        throw std::runtime_error(
            "kaiwu exited " + std::to_string(res.exit_code) + " stderr=" + res.stderr_str + " err=" + res.error);
    }
    return base::parse_json(res.stdout_str);
}

std::filesystem::path make_public_trust(const std::filesystem::path& repo, const std::filesystem::path& dir) {
    std::filesystem::create_directories(dir);
    auto pub = base::read_file_text(
        repo / "packages" / "mcp-server" / "tests" / "fixtures" / "template-verifier-public.pem");
    CHECK(pub.has_value());
    std::string normalized;
    for (size_t i = 0; i < pub->size(); ++i) {
        if ((*pub)[i] == '\r' && i + 1 < pub->size() && (*pub)[i + 1] == '\n') continue;
        normalized.push_back((*pub)[i]);
    }
    CHECK(base::write_file_atomic(dir / "verifier-public.pem", normalized));
    return dir;
}

struct McpSession {
    base::ChildProcess child;
    uint64_t next_id = 0;

    static McpSession start(const base::ProcessOptions& opts) {
        std::string err;
        auto proc = base::ChildProcess::spawn(opts, true, true, true, &err);
        if (!proc.has_value()) {
            throw std::runtime_error("Failed to spawn MCP process: " + err);
        }
        return McpSession{std::move(*proc), 0};
    }

    void send(const base::Json& msg) {
        std::string line = base::dump_json(msg) + "\n";
        CHECK(child.write_stdin(line));
    }

    base::Json request(std::string_view method, base::Json params = base::Json::object()) {
        ++next_id;
        uint64_t id = next_id;
        send(base::Json::object({
            {"jsonrpc", "2.0"},
            {"id", id},
            {"method", std::string(method)},
            {"params", std::move(params)},
        }));
        std::string line;
        CHECK(child.read_stdout_line(line, 30000));
        auto reply = base::parse_json(line);
        CHECK_EQ(reply.at("jsonrpc").as_string(), std::string("2.0"));
        CHECK_EQ(reply.at("id").uint64_or(0), id);
        CHECK(!reply.contains("error"));
        return reply.at("result");
    }

    void initialize() {
        auto res = request("initialize", base::Json::object({
            {"protocolVersion", "2025-03-26"},
            {"capabilities", base::Json::object()},
            {"clientInfo", base::Json::object({{"name", "cpp-cli-test"}, {"version", "1"}})},
        }));
        CHECK_EQ(res.at("protocolVersion").as_string(), std::string("2025-03-26"));
        CHECK_EQ(res.at("serverInfo").at("name").as_string(), std::string("kaiwu"));
        CHECK_EQ(res.at("serverInfo").at("version").as_string(), std::string(contracts::KAIWU_VERSION));
        send(base::Json::object({{"jsonrpc", "2.0"}, {"method", "notifications/initialized"}}));
        send(base::Json::object({
            {"jsonrpc", "2.0"},
            {"method", "notifications/cancelled"},
            {"params", base::Json::object({{"requestId", -1}})},
        }));
        auto ping = request("ping");
        CHECK(ping.is_object() && ping.empty());
    }

    base::Json call(std::string_view tool, base::Json arguments) {
        auto res = request("tools/call", base::Json::object({
            {"name", std::string(tool)},
            {"arguments", std::move(arguments)},
        }));
        if (res.contains("isError") && res.at("isError").bool_or(false)) {
            throw std::runtime_error("MCP tool error: " + base::dump_json(res));
        }
        CHECK_EQ(res.at("content").at(0).at("type").as_string(), std::string("text"));
        auto structured = res.at("structuredContent");
        CHECK(structured.is_object());
        auto encoded = base::parse_json(res.at("content").at(0).at("text").as_string());
        CHECK(encoded == structured);
        return structured;
    }

    base::Json call_error(std::string_view tool, base::Json arguments) {
        auto res = request("tools/call", base::Json::object({
            {"name", std::string(tool)},
            {"arguments", std::move(arguments)},
        }));
        CHECK(res.contains("isError") && res.at("isError").bool_or(false));
        return base::parse_json(res.at("content").at(0).at("text").as_string());
    }

    void close() {
        child.close_stdin();
        int code = -1;
        CHECK(child.wait(15000, &code));
        CHECK_EQ(code, 0);
    }
};

} // namespace

int main() {
    const auto repo = find_repo_root();
    const auto exe = find_kaiwu_exe(repo);
    const auto templates_dir = repo / "apps" / "workbench" / "templates" / "v34";
    const std::string aurora = "v34-defined-aurora";
    const std::string talmo = "flagship-talmo-studio";

    std::cout << "Running test_cli with repo=" << base::path_to_utf8(repo)
              << " exe=" << base::path_to_utf8(exe) << "\n" << std::flush;

    run_test("workbench_projects_and_templates_take_precedence_over_discovered_mcp_sources", []() {
        TempDir tmp;
        EngineConfig config;
        config.store_dir = tmp.path / "workbench-store";
        config.templates_root = tmp.path / "templates";
        const auto fallback = tmp.path / "mcp-store";
        config.mcp_assembly_store = fallback;
        const std::string id = "same-name";
        const auto file = std::filesystem::path("eu-assemblies") / (id + ".eu3.json");
        std::filesystem::create_directories(fallback / "eu-assemblies");
        CHECK(base::write_file_atomic(fallback / file, "{}"));
        CHECK(find_eu_assembly(config, id) == fallback);
        std::filesystem::create_directories(config.store_dir / id);
        CHECK(base::write_file_atomic(config.store_dir / id / "index.json", "{}"));
        CHECK(!find_eu_assembly(config, id));
        std::filesystem::create_directories(config.store_dir / "eu-assemblies");
        CHECK(base::write_file_atomic(config.store_dir / file, "{}"));
        CHECK(find_eu_assembly(config, id) == config.store_dir);
        std::filesystem::create_directories(config.templates_root / id);
        CHECK(base::write_file_atomic(config.templates_root / id / "contract.json", "{}"));
        CHECK(!find_eu_assembly(config, id));
    });

    // 1. Unit: CLI argument parsing & schema discovery (Legacy=10 vs Full=22)
    run_test("unit_cli_args_and_mcp_schema_discovery", []() {
        auto p1 = parse_cli_args({"audit-semantics", "--strict"});
        CHECK(std::holds_alternative<CmdAuditSemantics>(p1.command));
        CHECK(std::get<CmdAuditSemantics>(p1.command).strict);

        auto p2 = parse_cli_args({"scene-motion", "pet-dry-run", "--project", "a.json", "--width", "512", "--click-through"});
        CHECK(std::holds_alternative<CmdSceneMotion>(p2.command));
        auto in = std::get<CmdSceneMotion>(p2.command).to_tool_input();
        CHECK_EQ(in.at("action").as_string(), std::string("pet-dry-run"));
        CHECK_EQ(in.at("width").uint64_or(0), 512ULL);
        CHECK_EQ(in.at("clickThrough").bool_or(false), true);

        bool threw_conflict = false;
        try {
            (void)parse_cli_args({"mcp", "--standalone", "--use-daemon"});
        } catch (...) {
            threw_conflict = true;
        }
        CHECK(threw_conflict);

        auto legacy_cli = parse_cli_args({"mcp", "--legacy"});
        CHECK(std::get<CmdMcp>(legacy_cli.command).legacy);
        auto legacy = mcp_tool_discovery(true);
        auto full = mcp_tool_discovery(false);
        CHECK_EQ(legacy.at("tools").size(), 10ULL);
        CHECK_EQ(full.at("tools").size(), 22ULL);

        std::set<std::string> legacy_names, full_names;
        for (const auto& t : legacy.at("tools").as_array()) {
            legacy_names.insert(t.at("name").as_string());
            CHECK(!t.at("inputSchema").at("properties").contains("command"));
        }
        for (const auto& t : full.at("tools").as_array()) {
            full_names.insert(t.at("name").as_string());
        }
        CHECK_EQ(legacy_names.size(), 10ULL);
        CHECK_EQ(full_names.size(), 22ULL);
        for (const char* eu_tool : {
                 "kaiwu_eu_archetypes_list",
                 "kaiwu_eu_assembly_verify",
                 "kaiwu_eu_assembly_compile",
                 "kaiwu_scene_motion_render",
                 "kaiwu_editorial_list",
                 "kaiwu_editorial_render",
                 "kaiwu_style_analyze",
                 "kaiwu_style_create",
             }) {
            CHECK(!legacy_names.contains(eu_tool));
            CHECK(full_names.contains(eu_tool));
        }
    });

    // 2. Unit: MCP stdio protocol Content-Length & Line & Batch framing in-process
    run_test("unit_mcp_protocol_framing", []() {
        struct EchoBackend : McpBackend {
            bool is_legacy() const override { return true; }
            base::Json list_tools() const override { return mcp_tool_discovery(true); }
            base::Json call_tool(const std::string& name, base::Json args) override {
                return base::Json::object({{"echo", name}, {"args", std::move(args)}});
            }
        } backend;

        std::string req = R"({"jsonrpc":"2.0","id":"cl-1","method":"ping"})";
        std::string framed = "Content-Length: " + std::to_string(req.size()) + "\r\n\r\n" + req;
        std::istringstream in(framed);
        std::ostringstream out;
        serve_mcp_streams(backend, in, out);
        std::string reply = out.str();
        auto sep = reply.find("\r\n\r\n");
        CHECK(sep != std::string::npos);
        std::string body = reply.substr(sep + 4);
        CHECK_EQ(reply.substr(0, sep), "Content-Length: " + std::to_string(body.size()));
        auto parsed = base::parse_json(body);
        CHECK_EQ(parsed.at("id").as_string(), std::string("cl-1"));
        CHECK(parsed.at("result").is_object());
    });

    // 3. E2E CLI: --version, registry list, templates list, audit-semantics --strict (31/31 100/100)
    run_test("e2e_cli_registry_templates_and_audit_semantics_strict", [&]() {
        auto ver = base::run_process(base_kaiwu_opts(exe, repo, {"--version"}));
        CHECK(ver.ok());
        CHECK(ver.stdout_str.find("3.6.0") != std::string::npos);

        auto reg = run_kaiwu_json(base_kaiwu_opts(exe, repo, {"registry", "list"}));
        CHECK_EQ(reg.at("components").size(), 88ULL);
        CHECK_EQ(reg.at("recipes").size(), 2ULL);
        CHECK_EQ(reg.at("works").size(), 3ULL);

        auto tpl = run_kaiwu_json(base_kaiwu_opts(exe, repo, {"templates", "list"}));
        CHECK_EQ(tpl.at("version").as_string(), std::string(contracts::KAIWU_VERSION));
        CHECK_EQ(tpl.at("totalCount").uint64_or(0), 31ULL);
        CHECK_EQ(tpl.at("works").size(), 3ULL);

        auto audit = run_kaiwu_json(base_kaiwu_opts(exe, repo, {"audit-semantics", "--strict"}));
        CHECK_EQ(audit.at("ok").bool_or(false), true);
        CHECK_EQ(audit.at("totalCount").uint64_or(0), 31ULL);
        CHECK_EQ(audit.at("passedCount").uint64_or(0), 31ULL);
        for (const auto& proj : audit.at("projects").as_array()) {
            CHECK_EQ(proj.at("score").uint64_or(0), 100ULL);
        }
    });

    // 4. E2E CLI: add component + reject unsafe slug
    run_test("e2e_cli_add_component", [&]() {
        TempDir tmp("kaiwu-add-");
        auto report = run_kaiwu_json(base_kaiwu_opts(
            exe, repo, {"add", "data-metric-card", "--out", base::path_to_utf8(tmp.path)}));
        CHECK_EQ(report.at("target").as_string(), std::string("react-source"));
        CHECK(base::starts_with(report.at("artifactHash").as_string(), "sha256:"));
        for (const auto& entry : report.at("files").as_array()) {
            auto fpath = tmp.path / base::path_from_utf8(entry.at("path").as_string());
            auto content = base::read_file_text(fpath);
            CHECK(content.has_value());
            CHECK_EQ(*content, entry.at("content").as_string());
        }

        auto bad = base::run_process(base_kaiwu_opts(
            exe, repo, {"add", "../data-metric-card", "--out", base::path_to_utf8(tmp.path)}));
        CHECK(!bad.ok());
        CHECK(bad.stderr_str.find("invalid component slug") != std::string::npos);
    });

    // 5. E2E CLI: verify-witness checks primary + react Ed25519 proofs
    run_test("e2e_cli_verify_witness", [&]() {
        TempDir tmp("kaiwu-trust-");
        auto trust = make_public_trust(repo, tmp.path / "trust");
        auto opts = base_kaiwu_opts(
            exe, repo, {"verify-witness", base::path_to_utf8(templates_dir / aurora / "witness.json")});
        opts.env_overrides["KAIWU_TRUST_ROOT_DIR"] = base::path_to_utf8(trust);
        auto report = run_kaiwu_json(opts);
        CHECK_EQ(report.at("ok").bool_or(false), true);
        CHECK_EQ(report.at("react").at("ok").bool_or(false), true);
        CHECK_EQ(report.at("trustRootKeyId").as_string(), std::string("80da72038b31e779"));
    });

    // 6. E2E MCP standalone Legacy (10 tools) + UNKNOWN_TOOL reject + Content-Length framing
    run_test("e2e_mcp_standalone_legacy_10_tools", [&]() {
        TempDir tmp("kaiwu-mcp-legacy-");
        auto trust = make_public_trust(repo, tmp.path / "trust");
        auto opts = base_kaiwu_opts(exe, repo, {"mcp", "--standalone"});
        opts.env_overrides["KAIWU_TRUST_ROOT_DIR"] = base::path_to_utf8(trust);
        opts.env_overrides["KAIWU_DATA_DIR"] = base::path_to_utf8(tmp.path / "data");
        opts.env_overrides["KAIWU_V37_MCP"] = "0";

        auto mcp = McpSession::start(opts);
        mcp.initialize();
        auto list = mcp.request("tools/list");
        CHECK_EQ(list.at("tools").size(), 10ULL);

        // Legacy mode must reject EU & Motion tools with UNKNOWN_TOOL
        auto eu_err = mcp.call_error("kaiwu_eu_archetypes_list", base::Json::object());
        CHECK_EQ(eu_err.at("error").at("code").as_string(), std::string("UNKNOWN_TOOL"));
        auto motion_err = mcp.call_error("kaiwu_scene_motion_render", base::Json::object({{"action", "pet-dry-run"}}));
        CHECK_EQ(motion_err.at("error").at("code").as_string(), std::string("UNKNOWN_TOOL"));

        auto reg = mcp.call("kaiwu_registry_search", base::Json::object({{"category", "primitives"}}));
        CHECK(!reg.at("components").empty());

        auto originals = mcp.call("kaiwu_templates_list", base::Json::object({{"query", "MoCRM"}}));
        CHECK_EQ(originals.at("works").size(), 1ULL);
        CHECK_EQ(originals.at("works").at(0).at("projectId").as_string(), std::string("mo-crm-dashboard"));
        auto inspect = mcp.call("kaiwu_project_inspect", base::Json::object({{"projectId", talmo}}));
        CHECK_EQ(inspect.at("source").as_string(), std::string("template"));
        CHECK_EQ(inspect.at("witnessVerifiedOffline").bool_or(false), true);

        auto bundle_path = templates_dir / talmo / "witness.json";
        auto verified = mcp.call("kaiwu_witness_verify", base::Json::object({{"bundlePath", base::path_to_utf8(bundle_path)}}));
        CHECK_EQ(verified.at("ok").bool_or(false), true);

        auto comp_exp = mcp.call("kaiwu_artifact_export", base::Json::object({
            {"componentId", "@kaiwu/data-metric-card"},
            {"target", "single-file-html"},
            {"renderMode", "csr"},
            {"fontMode", "none"},
            {"paramOverrides", base::Json::object({{"label", "Offline C++ CLI fixture"}})},
        }));
        CHECK_EQ(comp_exp.at("files").at(0).at("path").as_string(), std::string("data-metric-card.standalone.html"));
        CHECK(comp_exp.at("files").at(0).at("content").as_string().find("Offline C++ CLI fixture") != std::string::npos);

        mcp.close();
        CHECK(!std::filesystem::exists(tmp.path / "data" / "daemon.json"));

        // Explicit compatibility mode takes priority over a full environment.
        opts.env_overrides["KAIWU_V37_MCP"] = "1";
        for (bool via_env : {false, true}) {
            auto forced = opts;
            if (via_env) forced.env_overrides["KAIWU_LEGACY_MCP"] = "1";
            else forced.args.push_back("--legacy");
            auto restricted = McpSession::start(forced);
            restricted.initialize();
            CHECK_EQ(restricted.request("tools/list").at("tools").size(), 10ULL);
            auto hidden = restricted.call_error("kaiwu_editorial_list", base::Json::object());
            CHECK_EQ(hidden.at("error").at("code").as_string(), std::string("UNKNOWN_TOOL"));
            restricted.close();
        }

        // Content-Length framing over real stdio pipe
        auto cl_opts = opts;
        std::string req = R"({"jsonrpc":"2.0","method":"ping","id":"cl-stdio"})";
        cl_opts.stdin_data = "Content-Length: " + std::to_string(req.size()) + "\r\n\r\n" + req;
        auto cl_res = base::run_process(cl_opts);
        CHECK(cl_res.ok());
        auto sep = cl_res.stdout_str.find("\r\n\r\n");
        CHECK(sep != std::string::npos);
        std::string body = cl_res.stdout_str.substr(sep + 4);
        CHECK_EQ(cl_res.stdout_str.substr(0, sep), "Content-Length: " + std::to_string(body.size()));
        auto cl_json = base::parse_json(body);
        CHECK_EQ(cl_json.at("id").as_string(), std::string("cl-stdio"));
    });

    // 7. E2E MCP standalone Full (22 tools): EU + Editorial + Style + Motion pet-dry-run
    run_test("e2e_mcp_standalone_full_22_tools", [&]() {
        TempDir tmp("kaiwu-mcp-full-");
        auto opts = base_kaiwu_opts(exe, repo, {"mcp", "--standalone"});
        opts.env_overrides["KAIWU_DATA_DIR"] = base::path_to_utf8(tmp.path / "data");
        opts.env_overrides["KAIWU_TRUST_ROOT_DIR"] = base::path_to_utf8(tmp.path / "trust");
        opts.env_overrides["KAIWU_V37_MCP"] = "1";

        auto mcp = McpSession::start(opts);
        mcp.initialize();
        auto list = mcp.request("tools/list");
        CHECK_EQ(list.at("tools").size(), 22ULL);

        // EU archetypes + verify
        auto arch = mcp.call("kaiwu_eu_archetypes_list", base::Json::object({
            {"mediaFamily", "APP_WORKBENCH"},
            {"includeSkinCatalog", true},
            {"includeLimits", true},
        }));
        CHECK_EQ(arch.at("totalArchetypes").uint64_or(0), 16ULL);
        CHECK_EQ(arch.at("skins").size(), 3ULL);

        auto fixture = repo / "tests" / "fixtures" / "eu3-assemblies" / "supply-chain-ops.eu3.json";
        auto eu_ver = mcp.call("kaiwu_eu_assembly_verify", base::Json::object({
            {"assemblyPath", base::path_to_utf8(fixture)},
        }));
        CHECK_EQ(eu_ver.at("ok").bool_or(false), true);
        CHECK_EQ(eu_ver.at("verdict").as_string(), std::string("verified"));

        auto eu = mcp.call("kaiwu_eu_assembly_compile", base::Json::object({
            {"assemblyPath", base::path_to_utf8(fixture)}, {"target", "single-file-html"},
            {"registerInWorkbench", true}, {"controlOrigin", "http://127.0.0.1:50861"},
        }));
        CHECK_EQ(eu.at("workbenchRegistration").at("workbenchPath").as_string(), std::string("/?projectId=supply-chain-ops"));
        auto info = mcp.call("kaiwu_project_inspect", base::Json::object({{"projectId", "supply-chain-ops"}}));
        CHECK_EQ(info.at("format").as_string(), std::string("eu3-assembly"));
        CHECK_EQ(info.at("revision"), eu.at("revision"));
        auto conflict = mcp.call_error("kaiwu_eu_assembly_compile", base::Json::object({
            {"assemblyPath", base::path_to_utf8(fixture)}, {"registerInWorkbench", true},
            {"expectedBaseRevision", "old"}, {"target", "single-file-html"},
        }));
        CHECK_EQ(conflict.at("error").at("code").as_string(), std::string("REVISION_CONFLICT"));

        // Keep the registered snapshot but remove its editable source directory.
        // A namesake in the discovery root must never replace it.
        const auto data = tmp.path / "data";
        const auto sources = data / "eu-assemblies";
        const auto backup = data / "moved";
        const std::string id = "supply-chain-ops";
        const auto source = sources / (id + ".eu3.json");
        CHECK(std::filesystem::is_regular_file(source));
        std::filesystem::rename(sources, backup);
        EngineConfig config;
        config.store_dir = data;
        config.templates_root = templates_dir;
        config.mcp_assembly_store = tmp.path / "other";
        std::filesystem::create_directories(*config.mcp_assembly_store / "eu-assemblies");
        std::filesystem::copy_file(fixture, *config.mcp_assembly_store / "eu-assemblies" / source.filename());
        CHECK(find_eu_assembly(config, id) == data);
        auto missing = mcp.call_error("kaiwu_project_inspect", base::Json::object({{"projectId", id}}));
        CHECK_EQ(missing.at("error").at("code").as_string(), std::string("INPUT_NOT_FOUND"));
        auto denied = mcp.call_error("kaiwu_artifact_export", base::Json::object({
            {"projectId", id}, {"target", "react-source"},
        }));
        CHECK_EQ(denied.at("error").at("code").as_string(), std::string("INPUT_NOT_FOUND"));
        std::filesystem::rename(backup, sources);
        auto restored = mcp.call("kaiwu_project_inspect", base::Json::object({{"projectId", id}}));
        CHECK_EQ(restored.at("revision"), info.at("revision"));

        // Editorial list (3 flagship templates + 16 packs) + render
        auto ed_list = mcp.call("kaiwu_editorial_list", base::Json::object({{"includePacks", true}}));
        CHECK_EQ(ed_list.at("templates").size(), 3ULL);
        CHECK_EQ(ed_list.at("packs").size(), 16ULL);

        auto ed_out = tmp.path / "editorial-out";
        auto ed_render = mcp.call("kaiwu_editorial_render", base::Json::object({
            {"templateId", "ark-chronos"},
            {"primaryTitle", "C++20 实测"},
            {"outDir", base::path_to_utf8(ed_out)},
        }));
        CHECK(ed_render.contains("svgSha256"));
        CHECK(std::filesystem::is_regular_file(ed_out / "poster.svg"));
        CHECK(std::filesystem::is_regular_file(ed_out / "poster.html"));

        auto pack_out = tmp.path / "editorial-pack-out";
        auto pack_render = mcp.call("kaiwu_editorial_render", base::Json::object({
            {"templateId", "ark-seashell"},
            {"primaryTitle", "拾贝 C++20"},
            {"outDir", base::path_to_utf8(pack_out)},
        }));
        CHECK(pack_render.contains("svgSha256"));
        CHECK(std::filesystem::is_regular_file(pack_out / "poster.html"));

        // Style analyze + style create using repo showcase PNG
        auto sample_png = repo / "assets" / "v37" / "showcase" / "industrial-hero.png";
        CHECK(std::filesystem::is_regular_file(sample_png));
        auto dna = mcp.call("kaiwu_style_analyze", base::Json::object({
            {"imagePath", base::path_to_utf8(sample_png)},
        }));
        CHECK(dna.contains("dnaId"));
        CHECK(dna.contains("palette"));
        CHECK(dna.contains("composition"));
        CHECK(dna.contains("texture"));
        CHECK_EQ(dna.at("synthesis").at("topMatches").size(), 3ULL);

        auto style_out = tmp.path / "style-out";
        auto created = mcp.call("kaiwu_style_create", base::Json::object({
            {"referenceImagePath", base::path_to_utf8(sample_png)},
            {"title", "DNA 离线工坊"},
            {"outDir", base::path_to_utf8(style_out)},
            {"seed", 1},
        }));
        CHECK(std::filesystem::is_regular_file(style_out / "doc.json"));
        CHECK(std::filesystem::is_regular_file(style_out / "poster.svg"));
        CHECK(std::filesystem::is_regular_file(style_out / "poster.html"));

        // Always test invalid pet options rejection when action != pet-dry-run
        auto bad_pet = mcp.call_error("kaiwu_scene_motion_render", base::Json::object({
            {"action", "inspect"},
            {"projectPath", base::path_to_utf8(sample_png)},
            {"width", 320},
        }));
        CHECK_EQ(bad_pet.at("error").at("code").as_string(), std::string("INVALID_ARGUMENT"));

        // Mandatory live pet-dry-run against real native kaiwu_motion.exe & headrig-cyber project
        auto motion_bin = repo / "native" / "kaiwu-motion-engine" / "bin" / "kaiwu_motion.exe";
        auto pet_proj = repo / "assets" / "v37" / "editorial" / "headrig-cyber" / "headrig-project.json";
        CHECK(std::filesystem::is_regular_file(motion_bin));
        CHECK(std::filesystem::is_regular_file(pet_proj));
        auto pet_res = mcp.call("kaiwu_scene_motion_render", base::Json::object({
            {"action", "pet-dry-run"},
            {"projectPath", base::path_to_utf8(pet_proj)},
            {"width", 420},
            {"height", 420},
            {"clickThrough", true},
        }));
        CHECK_EQ(pet_res.at("ok").bool_or(false), true);
        CHECK_EQ(pet_res.at("dryRun").bool_or(false), true);
        CHECK_EQ(pet_res.at("mode").as_string(), std::string("pet"));
        CHECK_EQ(pet_res.at("windowCreated").bool_or(true), false);

        mcp.close();
    });

    // 8. E2E CLI: editorial & eu direct subcommands
    run_test("e2e_cli_editorial_and_eu_subcommands", [&]() {
        TempDir tmp("kaiwu-cli-ed-eu-");
        auto ed_list = run_kaiwu_json(base_kaiwu_opts(exe, repo, {"editorial", "list", "--json"}));
        CHECK_EQ(ed_list.at("templates").size(), 3ULL);

        auto ed_out = tmp.path / "poster";
        auto ed_ren = run_kaiwu_json(base_kaiwu_opts(exe, repo, {
            "editorial", "render", "--template", "kinetic-collage",
            "--aspect", "1:1", "--polarity", "inverted", "--out-dir", base::path_to_utf8(ed_out), "--json",
        }));
        CHECK(ed_ren.contains("htmlSha256"));
        CHECK(std::filesystem::is_regular_file(ed_out / "poster.html"));

        auto sample_png = repo / "assets" / "v37" / "showcase" / "industrial-hero.png";
        auto style_ana = run_kaiwu_json(base_kaiwu_opts(exe, repo, {
            "editorial", "analyze-style", "--image", base::path_to_utf8(sample_png), "--json",
        }));
        CHECK(style_ana.contains("dnaId"));
        CHECK_EQ(style_ana.at("synthesis").at("topMatches").size(), 3ULL);

        auto style_cli_out = tmp.path / "style-cli-out";
        auto style_cre = run_kaiwu_json(base_kaiwu_opts(exe, repo, {
            "editorial", "create-from-style",
            "--reference", base::path_to_utf8(sample_png),
            "--title", "命令行风格再创造",
            "--out-dir", base::path_to_utf8(style_cli_out),
            "--json",
        }));
        CHECK(std::filesystem::is_regular_file(style_cli_out / "doc.json"));
        CHECK(std::filesystem::is_regular_file(style_cli_out / "poster.svg"));
        CHECK(std::filesystem::is_regular_file(style_cli_out / "poster.html"));

        auto eu_arch = run_kaiwu_json(base_kaiwu_opts(exe, repo, {"eu", "archetypes", "--meta-slot", "subject"}));
        CHECK_EQ(eu_arch.at("totalArchetypes").uint64_or(0), 3ULL);

        auto fixture = repo / "tests" / "fixtures" / "eu3-assemblies" / "supply-chain-ops.eu3.json";
        auto eu_ver = run_kaiwu_json(base_kaiwu_opts(exe, repo, {"eu", "verify", "--file", base::path_to_utf8(fixture)}));
        CHECK_EQ(eu_ver.at("ok").bool_or(false), true);

        auto eu_out = tmp.path / "eu-compiled";
        auto eu_comp = run_kaiwu_json(base_kaiwu_opts(exe, repo, {
            "eu", "compile", "--file", base::path_to_utf8(fixture),
            "--target", "dual", "--out", base::path_to_utf8(eu_out),
            "--font-mode", "none", "--render-mode", "prerender",
        }));
        CHECK_EQ(eu_comp.at("ok").bool_or(false), true);
        CHECK(std::filesystem::is_regular_file(eu_out / "single-file-html" / "supply-chain-ops.standalone.html"));
    });

    // 9. E2E Daemon: shared proxy, 8 concurrent MCP stdio clients, auth guard, idle shutdown & descriptor cleanup
    run_test("e2e_daemon_shared_proxy_and_concurrency", [&]() {
        TempDir tmp("kaiwu-daemon-");
        auto trust = make_public_trust(repo, tmp.path / "trust");
        auto store = tmp.path / "store";
        std::filesystem::create_directories(store);
        std::filesystem::copy_file(templates_dir / aurora / "witness.json", store / "aurora.json");

        auto d_opts = base_kaiwu_opts(exe, repo, {
            "daemon", "--port", "0", "--idle-timeout", "3", "--data-dir", base::path_to_utf8(store),
        });
        d_opts.env_overrides["KAIWU_TRUST_ROOT_DIR"] = base::path_to_utf8(trust);
        std::string err;
        auto daemon_proc = base::ChildProcess::spawn(d_opts, false, false, true, &err);
        CHECK(daemon_proc.has_value());

        auto desc_path = store / "daemon.json";
        base::Json desc;
        auto start = std::chrono::steady_clock::now();
        while (true) {
            if (auto txt = base::read_file_text(desc_path); txt.has_value()) {
                if (auto p = base::try_parse_json(*txt); p.has_value() && p->is_object() && p->contains("port")) {
                    desc = std::move(*p);
                    break;
                }
            }
            CHECK(std::chrono::steady_clock::now() - start < std::chrono::seconds(10));
            std::this_thread::sleep_for(std::chrono::milliseconds(40));
        }

        CHECK_EQ(desc.at("pid").uint64_or(0), static_cast<uint64_t>(daemon_proc->pid()));
        CHECK_EQ(desc.at("token").as_string().size(), 64ULL);
        uint16_t port = static_cast<uint16_t>(desc.at("port").uint64_or(0));

        // GET /health without token succeeds (with loopback Host)
        auto health = loopback_http_request(port, "GET", "/health", std::nullopt, "", 5000);
        CHECK_EQ(health.status, 200);
        auto hjson = base::parse_json(health.body);
        CHECK_EQ(hjson.at("ok").bool_or(false), true);
        CHECK_EQ(hjson.at("pid").uint64_or(0), static_cast<uint64_t>(daemon_proc->pid()));

        // POST /mcp/call without token returns 401
        auto unauth = loopback_http_request(
            port, "POST", "/mcp/call", std::nullopt,
            R"({"name":"kaiwu_templates_list","arguments":{}})", 5000);
        CHECK_EQ(unauth.status, 401);

        // Duplicate daemon refuses lock
        auto dup = base::run_process(d_opts);
        CHECK(!dup.ok());

        // 8 concurrent MCP stdio proxy clients sharing the single daemon
        std::vector<std::thread> workers;
        std::atomic<int> failures{0};
        for (int i = 0; i < 8; ++i) {
            workers.emplace_back([&, i]() {
                try {
                    auto p_opts = base_kaiwu_opts(exe, repo, {
                        "mcp", "--use-daemon", "--data-dir", base::path_to_utf8(store),
                    });
                    p_opts.cwd = store;
                    p_opts.env_overrides["KAIWU_TRUST_ROOT_DIR"] = base::path_to_utf8(trust);
                    auto proxy = McpSession::start(p_opts);
                    proxy.initialize();
                    auto reg = proxy.call("kaiwu_registry_search", base::Json::object());
                    CHECK_EQ(reg.at("components").size(), 88ULL);
                    CHECK_EQ(reg.at("works").size(), 3ULL);
                    if (i == 0) {
                        auto original = proxy.call("kaiwu_project_inspect", base::Json::object({
                            {"projectId", "glassmorphic-studio-menu"}}));
                        CHECK_EQ(original.at("source").as_string(), std::string("work"));
                        CHECK_EQ(original.at("format").as_string(), std::string("standalone-html"));
                        CHECK(!original.at("capabilities").at("supportsVisualReviewSignoff").bool_or(true));
                        auto vw = proxy.call("kaiwu_witness_verify", base::Json::object({{"bundlePath", "aurora.json"}}));
                        CHECK_EQ(vw.at("ok").bool_or(false), true);
                    }
                    proxy.close();
                } catch (...) {
                    failures.fetch_add(1);
                }
            });
        }
        for (auto& w : workers) w.join();
        CHECK_EQ(failures.load(), 0);

        // Daemon exits after idle timeout and cleans up daemon.json
        int exit_code = -1;
        CHECK(daemon_proc->wait(12000, &exit_code));
        CHECK_EQ(exit_code, 0);
        CHECK(!std::filesystem::exists(desc_path));
    });

    // 10. E2E Workbench: dual-origin servers, health, projects, preview, production export gate
    run_test("e2e_workbench_dual_origin_servers", [&]() {
        TempDir tmp("kaiwu-wb-");
        auto opts = base_kaiwu_opts(exe, repo, {
            "workbench", "--control-port", "0", "--preview-port", "0",
            "--data-dir", base::path_to_utf8(tmp.path / "store"),
        });
        opts.env_overrides["KAIWU_TRUST_ROOT_DIR"] = base::path_to_utf8(tmp.path / "trust");
        std::string err;
        auto server = base::ChildProcess::spawn(opts, false, true, true, &err);
        CHECK(server.has_value());
        struct KillGuard {
            base::ChildProcess& p;
            ~KillGuard() {
                p.terminate();
                p.wait(5000);
            }
        } guard{*server};

        auto parse_port_line = [&](std::string_view prefix) -> uint16_t {
            std::string line;
            CHECK(server->read_stdout_line(line, 15000));
            CHECK(base::starts_with(line, prefix));
            auto colon = line.rfind(':');
            CHECK(colon != std::string::npos);
            return static_cast<uint16_t>(std::stoul(line.substr(colon + 1)));
        };

        uint16_t control_port = parse_port_line("[kaiwu-workbench] Control Server: ");
        uint16_t preview_port = parse_port_line("[kaiwu-workbench] Preview Origin: ");
        CHECK(control_port != preview_port);

        auto health = base::http_get("http://127.0.0.1:" + std::to_string(control_port) + "/api/v1/health");
        CHECK_EQ(health.status, 200);
        auto hjson = base::parse_json(health.body);
        CHECK_EQ(hjson.at("data").at("registryCount").uint64_or(0), 88ULL);
        CHECK_EQ(hjson.at("data").at("registeredRules").uint64_or(0), 24ULL);

        auto idx = base::http_get("http://127.0.0.1:" + std::to_string(control_port) + "/");
        CHECK_EQ(idx.status, 200);
        std::string marker = "name=\"kaiwu-session\" content=\"";
        auto pos = idx.body.find(marker);
        CHECK(pos != std::string::npos);
        pos += marker.size();
        auto end = idx.body.find('"', pos);
        CHECK(end != std::string::npos);
        std::string session = idx.body.substr(pos, end - pos);

        base::HttpHeaders auth_hdr = {{"X-Kaiwu-Session", session}};
        auto plist = base::http_get("http://127.0.0.1:" + std::to_string(control_port) + "/api/v1/projects", auth_hdr);
        CHECK_EQ(plist.status, 200);
        auto pjson = base::parse_json(plist.body);
        const auto& items = pjson.at("data").at("projects").as_array();
        CHECK_EQ(items.size(), 34ULL);
        std::set<std::string> remaining{"mo-crm-dashboard", "financial-strength-dashboard", "glassmorphic-studio-menu"};
        size_t dual_count = 0;
        for (const auto& item : items) {
            if (item.at("format").as_string() == "v36-dual") { ++dual_count; continue; }
            const auto& id = item.at("projectId").as_string();
            CHECK_EQ(remaining.erase(id), 1ULL);
            CHECK_EQ(item.at("format").as_string(), std::string("standalone-html"));
            CHECK(item.at("permissions").at("preview").bool_or(false));
            CHECK(!item.at("permissions").at("productionExport").bool_or(true));
            auto detail = base::http_get("http://127.0.0.1:" + std::to_string(control_port) + "/api/v1/projects/" + id, auth_hdr);
            CHECK_EQ(detail.status, 200);
            auto data = base::parse_json(detail.body).at("data");
            CHECK(!data.contains("contract"));
            CHECK_EQ(data.at("work").at("projectId").as_string(), id);
            auto page = base::http_get(data.at("previewUrl").as_string());
            CHECK_EQ(page.status, 200);
            CHECK_EQ(item.at("contentDigest").as_string(), std::string("sha256:") + base::sha256_hex(page.body));
        }
        CHECK_EQ(dual_count, 31ULL);
        CHECK(remaining.empty());

        auto prev = base::http_get("http://127.0.0.1:" + std::to_string(preview_port) + "/preview/" + aurora);
        CHECK_EQ(prev.status, 200);
        CHECK(prev.body.find("kaiwu-bootstrap") != std::string::npos);

        base::HttpHeaders exp_hdr = {
            {"X-Kaiwu-Session", session},
            {"Origin", "http://127.0.0.1:" + std::to_string(control_port)},
            {"Content-Type", "application/json"},
        };
        auto original = base::http_request("POST",
            "http://127.0.0.1:" + std::to_string(control_port) + "/api/v1/registry/export", exp_hdr,
            R"({"projectId":"mo-crm-dashboard","target":"single-file-html"})");
        CHECK_EQ(original.status, 200);
        auto output = base::parse_json(original.body).at("data");
        CHECK_EQ(output.at("files").size(), 1ULL);
        CHECK_EQ(output.at("artifactHash").as_string(), std::string("sha256:") +
            base::sha256_hex(output.at("files").at(0).at("content").as_string()));
        auto unsupported = base::http_request("POST",
            "http://127.0.0.1:" + std::to_string(control_port) + "/api/v1/registry/export", exp_hdr,
            R"({"projectId":"mo-crm-dashboard","target":"react-source"})");
        CHECK_EQ(unsupported.status, 422);
        auto blocked = base::http_request(
            "POST",
            "http://127.0.0.1:" + std::to_string(control_port) + "/api/v1/registry/export",
            exp_hdr,
            base::dump_json(base::Json::object({{"projectId", aurora}, {"target", "single-file-html"}})));
        CHECK_EQ(blocked.status, 403);
        auto bjson = base::parse_json(blocked.body);
        CHECK_EQ(bjson.at("error").at("code").as_string(), std::string("PRODUCTION_EXPORT_BLOCKED"));
    });

    // 11. E2E CLI: verify signs a fresh isolated Chromium CDP observation for an offline artifact
    run_test("e2e_cli_verify_local_chromium_cdp", [&]() {
        TempDir tmp("kaiwu-verify-e2e-");
        auto trust = tmp.path / "trust";
        auto out_dir = tmp.path / "artifact";
        std::filesystem::create_directories(out_dir);

        auto mcp_opts = base_kaiwu_opts(exe, repo, {"mcp", "--standalone"});
        mcp_opts.env_overrides["KAIWU_DATA_DIR"] = base::path_to_utf8(tmp.path / "mcp-store");
        auto mcp = McpSession::start(mcp_opts);
        mcp.initialize();
        auto exp = mcp.call("kaiwu_artifact_export", base::Json::object({
            {"projectId", aurora},
            {"target", "single-file-html"},
            {"fontMode", "inline"},
        }));
        CHECK(base::write_file_atomic(out_dir / "index.html", exp.at("files").at(0).at("content").as_string()));
        mcp.close();

        auto ver_opts = base_kaiwu_opts(exe, repo, {
            "verify",
            "--contract", base::path_to_utf8(templates_dir / aurora / "contract.json"),
            "--artifact", base::path_to_utf8(out_dir),
            "--source", base::path_to_utf8(out_dir),
            "--policy", "standard_v36",
        });
        ver_opts.env_overrides["KAIWU_TRUST_ROOT_DIR"] = base::path_to_utf8(trust);
        ver_opts.timeout_ms = 90000;
        auto report = run_kaiwu_json(ver_opts);
        CHECK_EQ(report.at("projectId").as_string(), aurora);
        CHECK_EQ(report.at("engineering").as_string(), std::string("PASS"));
        CHECK_EQ(report.at("adjudicationTier").as_string(), std::string("tier2_full"));
        CHECK_EQ(report.at("witnessAttestation").at("algorithm").as_string(), std::string("Ed25519"));
        CHECK(base::starts_with(report.at("observationHash").as_string(), "sha256:"));
    });

    // 12. E2E Auxiliary Binaries: kaiwu-migrate.exe, kaiwu-recover.exe, kaiwu-readback.exe
    run_test("e2e_auxiliary_binaries_migrate_recover_readback", [&]() {
        const auto bin_dir = exe.parent_path();
        const auto migrate_exe = bin_dir / "kaiwu-migrate.exe";
        const auto recover_exe = bin_dir / "kaiwu-recover.exe";
        const auto readback_exe = bin_dir / "kaiwu-readback.exe";
        CHECK(std::filesystem::is_regular_file(migrate_exe));
        CHECK(std::filesystem::is_regular_file(recover_exe));
        CHECK(std::filesystem::is_regular_file(readback_exe));

        // 12a. kaiwu-migrate.exe: backup -> migrate -> replay -> rollback on a real RevisionStore project
        {
            TempDir tmp("kwm-");
            auto src_dir = tmp.path / "s";
            auto run_dir = tmp.path / "r";
            std::filesystem::create_directories(src_dir);
            auto contract_json = read_json_file(templates_dir / aurora / "contract.json");
            auto contract = contracts::from_json<contracts::EUContractGraph>(contract_json);
            kernel::RevisionStore store(src_dir);
            store.save_contract_atomic(contract, std::nullopt);

            auto run_mig = [&](std::vector<std::string> args) {
                base::ProcessOptions opts;
                opts.executable = migrate_exe;
                opts.args = std::move(args);
                opts.cwd = tmp.path;
                opts.timeout_ms = 30000;
                opts.hide_window = true;
                auto res = base::run_process(opts);
                if (!res.ok()) {
                    throw std::runtime_error("kaiwu-migrate failed: " + res.stderr_str + " " + res.error);
                }
                return base::parse_json(res.stdout_str);
            };

            auto bk = run_mig({"backup", base::path_to_utf8(src_dir), base::path_to_utf8(run_dir)});
            CHECK(bk.contains("backupSha256"));
            CHECK(bk.contains("elapsedUs"));
            std::string pin = bk.at("backupSha256").as_string();
            CHECK_EQ(pin.size(), 64ULL);

            auto mig = run_mig({"migrate", base::path_to_utf8(run_dir), pin});
            CHECK(mig.contains("elapsedUs"));

            auto rep = run_mig({"replay", base::path_to_utf8(run_dir), pin});
            CHECK(rep.contains("elapsedUs"));

            auto rb = run_mig({"rollback", base::path_to_utf8(run_dir), pin});
            CHECK(rb.contains("elapsedUs"));

            // Clear read-only attributes set by rollback before TempDir cleanup.
            std::error_code perm_ec;
            for (const auto& entry : std::filesystem::recursive_directory_iterator(run_dir, perm_ec)) {
                std::filesystem::permissions(
                    entry.path(),
                    std::filesystem::perms::owner_write,
                    std::filesystem::perm_options::add,
                    perm_ec);
            }
        }

        // 12b. kaiwu-recover.exe: help + strict denied usage guard
        {
            base::ProcessOptions help_opts;
            help_opts.executable = recover_exe;
            help_opts.args = {"--help"};
            help_opts.timeout_ms = 10000;
            help_opts.hide_window = true;
            auto hres = base::run_process(help_opts);
            CHECK(hres.ok());
            CHECK(hres.stdout_str.find("kaiwu-recover index") != std::string::npos);

            base::ProcessOptions bad_opts;
            bad_opts.executable = recover_exe;
            bad_opts.args = {"invalid-op"};
            bad_opts.timeout_ms = 10000;
            bad_opts.hide_window = true;
            auto bres = base::run_process(bad_opts);
            CHECK(!bres.ok());
            CHECK(bres.stderr_str.find("DENIED:") != std::string::npos);
        }

        // 12c. kaiwu-readback.exe: real PNG Chromium readback OK + tampered hash RECHECK_REQUIRED + traversal DENIED
        {
            TempDir tmp("kaiwu-rb-e2e-");
            auto sample_png = repo / "assets" / "v37" / "showcase" / "industrial-hero.png";
            auto dst_png = tmp.path / "hero.png";
            std::filesystem::copy_file(sample_png, dst_png);
            auto raw_bytes = base::read_file_bytes(dst_png);
            CHECK(raw_bytes.has_value());
            std::string sha = base::sha256_hex(*raw_bytes);

            auto run_rb = [&](const base::Json& req) {
                base::ProcessOptions opts;
                opts.executable = readback_exe;
                opts.args = {base::path_to_utf8(tmp.path)};
                opts.stdin_data = base::dump_json(req);
                opts.timeout_ms = 45000;
                opts.hide_window = true;
                return base::run_process(opts);
            };

            auto ok_res = run_rb(base::Json::object({
                {"file", "hero.png"},
                {"mime", "image/png"},
                {"width", 440},
                {"height", 330},
                {"outputHash", sha},
            }));
            CHECK(ok_res.ok());
            auto ok_json = base::parse_json(ok_res.stdout_str);
            CHECK_EQ(ok_json.at("code").as_string(), std::string("OK"));
            CHECK_EQ(ok_json.at("outputHash").as_string(), sha);
            CHECK_EQ(ok_json.at("mime").as_string(), std::string("image/png"));

            std::string wrong_sha = sha;
            wrong_sha[0] = (wrong_sha[0] == 'a') ? 'b' : 'a';
            auto tamper_res = run_rb(base::Json::object({
                {"file", "hero.png"},
                {"mime", "image/png"},
                {"width", 440},
                {"height", 330},
                {"outputHash", wrong_sha},
            }));
            CHECK(!tamper_res.ok());
            CHECK_EQ(base::parse_json(tamper_res.stdout_str).at("code").as_string(), std::string("RECHECK_REQUIRED"));

            auto trav_res = run_rb(base::Json::object({
                {"file", "../hero.png"},
                {"mime", "image/png"},
                {"width", 440},
                {"height", 330},
                {"outputHash", sha},
            }));
            CHECK(!trav_res.ok());
            CHECK_EQ(base::parse_json(trav_res.stdout_str).at("code").as_string(), std::string("DENIED"));
        }
    });

    std::cout << "\n=== test_cli summary: " << g_passed << " passed, " << g_failed << " failed ===\n";
    return g_failed == 0 ? 0 : 1;
}
