#include "cli/eu_assembly.hpp"

#include <array>
#include <mutex>
#include <system_error>

#include "base/fs_util.hpp"
#include "base/proc.hpp"
#include "cli/error.hpp"
#include "kernel/store.hpp"

namespace kaiwu::cli {

namespace {

constexpr std::array<std::string_view, 4> kPathKeys = {
    "assemblyPath", "outDir", "shotsDir", "dataDir"
};

// One lazily loaded compiler per workbench process. Never reuse a reader
// across data/trust roots, and do not replay writes after a partial response.
base::ProcessResult read_workbench(base::ProcessOptions opts) {
    static std::mutex mutex;
    static std::optional<base::ChildProcess> reader;
    static std::map<std::string, std::string> environment;
    std::lock_guard<std::mutex> lock(mutex);
    if (opts.env_overrides != environment) reader.reset();
    opts.args.push_back("--workbench-reader");
    base::ProcessResult result;
    if (!reader || !reader->is_running()) {
        reader = base::ChildProcess::spawn(opts, true, true, true, &result.error);
        if (!reader) return result;
        environment = opts.env_overrides;
    }
    result.spawned = true;
    if (reader->write_stdin(opts.stdin_data + "\n") &&
        reader->read_stdout_line(result.stdout_str, opts.timeout_ms)) {
        result.exit_code = 0;
        reader->drain_stderr();
        return result;
    }
    result.stderr_str = reader->drain_stderr();
    if (result.stderr_str.empty()) result.stderr_str = "EU reader stopped. Reopen the project to retry.";
    reader.reset();
    return result;
}

EngineError unavailable(std::string message) {
    return EngineError::make(503, "CAPABILITY_GAP", std::move(message));
}

int map_error_status(std::string_view code) {
    if (code == "INVALID_ARGUMENT" || code == "INVALID_ASSEMBLY_JSON") {
        return 400;
    }
    if (code == "INPUT_NOT_FOUND" || code == "UNKNOWN_TOOL") {
        return 404;
    }
    if (code == "REVISION_CONFLICT" || code == "PROJECT_ID_CONFLICT" || code == "VISUAL_REVIEW_SCOPE_MISMATCH") {
        return 409;
    }
    if (code == "EU_ASSEMBLY_REJECTED" || code == "EU_ASSEMBLY_SOURCE_REQUIRED" ||
        code == "EU_VERIFICATION_FAILED" || code == "WITNESS_REQUIRED") {
        return 422;
    }
    if (code == "CAPABILITY_GAP") {
        return 503;
    }
    return 502;
}

base::Json normalize_input_paths(base::Json input) {
    if (!input.is_object()) {
        return input;
    }
    auto& obj = input.as_object();
    for (std::string_view key : kPathKeys) {
        base::Json* val = obj.get(key);
        if (val && val->is_string()) {
            const std::string& raw = val->as_string();
            std::string trimmed = base::trim_ascii(raw);
            if (!trimmed.empty() && !base::starts_with(trimmed, "--") &&
                trimmed.find('\0') == std::string::npos) {
                std::error_code ec;
                auto abs = std::filesystem::absolute(base::path_from_utf8(trimmed), ec);
                if (ec) {
                    throw EngineError::internal("Failed to resolve path '" + trimmed + "': " + ec.message());
                }
                obj.insert_or_assign(std::string(key), base::Json(base::path_to_utf8(abs)));
            }
        }
    }
    return input;
}

} // namespace

std::vector<std::filesystem::path> eu_assembly_roots(const EngineConfig& config) {
    std::vector<std::filesystem::path> roots;
    for (const auto* dir : {&config.store_dir, config.mcp_assembly_store ? &*config.mcp_assembly_store : nullptr}) {
        std::error_code ec;
        if (dir && std::filesystem::is_directory(std::filesystem::symlink_status(*dir / "eu-assemblies", ec))) {
            roots.push_back(*dir);
        }
    }
    return roots;
}

bool is_eu_assembly_snapshot(const contracts::EUContractGraph& contract) {
    for (const auto& node : contract.nodes) {
        if (!node.component_ref) continue;
        const auto& params = node.component_ref->param_overrides;
        const auto mode = params.find("rendererMode");
        if (mode != params.end() && mode->second.text_val == "eu3-assembly") return true;
    }
    return false;
}

std::optional<std::filesystem::path> find_eu_assembly(
    const EngineConfig& config, std::string_view project_id) {
    if (!is_valid_project_id_local(project_id)) return std::nullopt;
    const auto id = base::path_from_utf8(project_id);
    std::error_code ec;
    // A registration discovered in the fallback store must never shadow a
    // workbench project. Apply the same precedence for list, read and write.
    if (!config.templates_root.empty() &&
        std::filesystem::is_regular_file(config.templates_root / id / "contract.json", ec)) {
        return std::nullopt;
    }
    // The source, or even the eu-assemblies directory, may have been moved.
    // Keep dispatching a registered snapshot to the source-aware backend.
    for (const auto* root : {&config.store_dir, config.mcp_assembly_store ? &*config.mcp_assembly_store : nullptr}) {
        if (!root) continue;
        const auto sources = *root / "eu-assemblies";
        if (std::filesystem::is_directory(std::filesystem::symlink_status(sources, ec)) &&
            std::filesystem::is_regular_file(std::filesystem::symlink_status(
                sources / (std::string(project_id) + ".eu3.json"), ec))) return *root;
        const auto index = std::filesystem::symlink_status(*root / id / "index.json", ec);
        if (index.type() == std::filesystem::file_type::not_found) continue;
        try {
            const auto latest = kernel::RevisionStore(*root).get_latest(project_id);
            if (latest && is_eu_assembly_snapshot(latest->contract)) return *root;
        } catch (const kernel::KernelError&) {
            // Leave invalid indexes to the regular store diagnostics.
        }
        return std::nullopt; // A local index always wins over a fallback source.
    }
    return std::nullopt;
}

bool is_eu_project_call(const EngineConfig& config, std::string_view name, const base::Json& args) {
    if (name != "kaiwu_project_inspect" && name != "kaiwu_artifact_export" &&
        name != "kaiwu_verify_run" && name != "kaiwu_contract_patch" &&
        name != "kaiwu_assumptions_manage" && name != "kaiwu_visual_review_signoff") return false;
    const auto* id = args.get("projectId");
    return id && id->is_string() && !args.contains("componentId") && !args.contains("command") &&
        find_eu_assembly(config, id->as_string()).has_value();
}

base::Json call_eu_tool(
    const std::filesystem::path& repo_root,
    const std::filesystem::path& store_dir,
    const std::filesystem::path& trust_root_dir,
    std::string_view tool_name,
    base::Json input) {
    std::error_code ec;
    auto kernel_file = repo_root / "packages" / "mcp-server" / "src" / "eu-assembly-tools.ts";
    if (!std::filesystem::is_regular_file(kernel_file, ec)) {
        throw unavailable(
            "EU 3.0 assembly kernel (packages/mcp-server/src/eu-assembly-tools.ts) is unavailable in this repository.");
    }

    auto node_exe = base::find_executable_in_path("node");
    if (!node_exe.has_value()) {
        throw unavailable("Node.js + tsx runtime is required for EU 3.0 assembly tools: node not found in PATH");
    }

    base::Json normalized_input = normalize_input_paths(std::move(input));
    base::Json payload = base::Json::object({
        {"tool", std::string(tool_name)},
        {"input", std::move(normalized_input)},
        {"context", base::Json::object({
            {"dataDir", base::path_to_utf8(store_dir)},
            {"trustRootDir", base::path_to_utf8(trust_root_dir)},
        })},
    });

    base::ProcessOptions opts;
    opts.executable = *node_exe;
    opts.args = {"--import", "tsx", "scripts/v37/eu-assembly-bridge.mjs"};
    opts.cwd = repo_root;
    opts.env_overrides["KAIWU_REPO_ROOT"] = base::path_to_utf8(repo_root);
    opts.env_overrides["KAIWU_DATA_DIR"] = base::path_to_utf8(store_dir);
    opts.env_overrides["KAIWU_TRUST_ROOT_DIR"] = base::path_to_utf8(trust_root_dir);
    opts.stdin_data = base::dump_json(payload);
    opts.hide_window = true;
    opts.timeout_ms = 240000;

    const bool reader = tool_name == "workbench:list" || tool_name == "workbench:detail" ||
                        tool_name == "workbench:preview";
    base::ProcessResult proc = reader ? read_workbench(std::move(opts)) : base::run_process(opts);
    if (!proc.spawned) {
        throw unavailable("Node.js + tsx runtime is required for EU 3.0 assembly tools: " + proc.error);
    }

    auto reply = base::try_parse_json(proc.stdout_str);
    if (reply.has_value() && reply->is_object()) {
        const base::Json* ok_val = reply->get("ok");
        if (proc.exit_code == 0 && ok_val && ok_val->is_bool() && ok_val->as_bool()) {
            const base::Json* data = reply->get("data");
            return data ? *data : base::Json::null();
        }
        const base::Json* err_val = reply->get("error");
        if (ok_val && ok_val->is_bool() && !ok_val->as_bool() && err_val && err_val->is_object()) {
            std::string code = err_val->contains("code") && err_val->at("code").is_string()
                ? err_val->at("code").as_string()
                : "EU_ASSEMBLY_BRIDGE_FAILED";
            std::string msg = err_val->contains("message") && err_val->at("message").is_string()
                ? err_val->at("message").as_string()
                : "EU 3.0 assembly tool execution failed.";
            const auto* status = err_val->get("status");
            const auto http_status = status ? status->uint64_or(0) : 0;
            EngineError err(http_status >= 400 && http_status <= 599
                                ? static_cast<int>(http_status) : map_error_status(code), code, msg);
            if (const base::Json* details = err_val->get("details"); details && !details->is_null()) {
                err.with_details(*details);
            }
            throw err;
        }
    }

    std::string detail = base::trim_ascii(proc.stderr_str);
    if (detail.empty()) {
        detail = "EU 3.0 assembly bridge exited with status " + std::to_string(proc.exit_code);
    }
    throw EngineError::make(502, "EU_ASSEMBLY_BRIDGE_FAILED", std::move(detail));
}

} // namespace kaiwu::cli
