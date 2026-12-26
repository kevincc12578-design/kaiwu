#include "cli/eu_assembly.hpp"

#include <array>
#include <system_error>

#include "base/fs_util.hpp"
#include "base/proc.hpp"
#include "cli/error.hpp"

namespace kaiwu::cli {

namespace {

constexpr std::array<std::string_view, 4> kPathKeys = {
    "assemblyPath", "outDir", "shotsDir", "dataDir"
};

constexpr const char* kBridgeScript = R"JS(
import { readFileSync } from 'node:fs';
import {
  runEuArchetypesList,
  runEuAssemblyVerify,
  runEuAssemblyCompile,
} from './packages/mcp-server/src/eu-assembly-tools.ts';
import { KaiwuRuntimeError } from './packages/mcp-server/src/runtime.ts';

// Keep stdout strictly reserved for the structured JSON bridge payload.
console.log = (...args) => console.error(...args);

const raw = readFileSync(0, 'utf8');
const req = JSON.parse(raw);

try {
  let data;
  if (req.tool === 'kaiwu_eu_archetypes_list') {
    data = runEuArchetypesList(req.input ?? {});
  } else if (req.tool === 'kaiwu_eu_assembly_verify') {
    data = await runEuAssemblyVerify(req.input ?? {});
  } else if (req.tool === 'kaiwu_eu_assembly_compile') {
    data = await runEuAssemblyCompile(req.input ?? {}, req.context ?? {});
  } else {
    throw new KaiwuRuntimeError('UNKNOWN_TOOL', `Unknown EU tool: ${req.tool}`);
  }
  process.stdout.write(JSON.stringify({ ok: true, data }));
} catch (error) {
  if (error instanceof KaiwuRuntimeError) {
    process.stdout.write(JSON.stringify({
      ok: false,
      error: {
        code: error.code,
        message: error.message,
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
    }));
    process.exitCode = 1;
  } else if (error && typeof error === 'object' && error.name === 'ZodError') {
    process.stdout.write(JSON.stringify({
      ok: false,
      error: {
        code: 'INVALID_ARGUMENT',
        message: error.message || 'EU assembly tool argument validation failed.',
        ...(error.issues !== undefined ? { details: error.issues } : {}),
      },
    }));
    process.exitCode = 1;
  } else {
    process.stdout.write(JSON.stringify({
      ok: false,
      error: {
        code: 'EU_ASSEMBLY_BRIDGE_FAILED',
        message: error instanceof Error ? error.message : String(error),
      },
    }));
    process.exitCode = 1;
  }
}
)JS";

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
    if (code == "EU_ASSEMBLY_REJECTED") {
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
    opts.args = {"--import", "tsx", "--input-type=module", "-e", kBridgeScript};
    opts.cwd = repo_root;
    opts.env_overrides["KAIWU_REPO_ROOT"] = base::path_to_utf8(repo_root);
    opts.env_overrides["KAIWU_DATA_DIR"] = base::path_to_utf8(store_dir);
    opts.env_overrides["KAIWU_TRUST_ROOT_DIR"] = base::path_to_utf8(trust_root_dir);
    opts.stdin_data = base::dump_json(payload);
    opts.hide_window = true;
    opts.timeout_ms = 240000;

    base::ProcessResult proc = base::run_process(opts);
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
            EngineError err(map_error_status(code), code, msg);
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
