#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <io.h>
#include <iostream>
#include <memory>
#include <optional>
#include <stdexcept>
#include <string>
#include <system_error>
#include <thread>
#include <variant>

#include "base/fs_util.hpp"
#include "base/json.hpp"
#include "base/proc.hpp"
#include "cli/cli_args.hpp"
#include "cli/config.hpp"
#include "cli/cubism_editor.hpp"
#include "cli/daemon.hpp"
#include "cli/editorial/editorial.hpp"
#include "cli/engine.hpp"
#include "cli/error.hpp"
#include "cli/eu_assembly.hpp"
#include "cli/mcp_protocol.hpp"
#include "cli/mcp_tools.hpp"
#include "cli/ops/studio_ops.hpp"
#include "cli/templates.hpp"
#include "contracts/contracts.hpp"
#include "server/server.hpp"

namespace {

using namespace kaiwu;
using namespace kaiwu::cli;

void print_json(const base::Json& value, bool compact = false) {
    std::string out = compact ? base::dump_json(value) : base::dump_json(value, 2);
    std::cout << out << "\n" << std::flush;
}

bool is_valid_component_slug(std::string_view bare) {
    if (bare.empty()) return false;
    auto parts = base::split_string(bare, '-');
    for (const auto& part : parts) {
        if (part.empty()) return false;
        for (unsigned char c : part) {
            if (!((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9'))) {
                return false;
            }
        }
    }
    return true;
}

std::optional<contracts::PolicyId> parse_policy_opt(const std::optional<std::string>& p) {
    if (!p.has_value()) return std::nullopt;
    if (*p == "standard_v36") return contracts::PolicyId::StandardV36;
    if (*p == "flagship_strict_v36") return contracts::PolicyId::FlagshipStrictV36;
    throw std::runtime_error("expected standard_v36 or flagship_strict_v36");
}

int run_cli(const ParsedCli& cli) {
    if (std::holds_alternative<CmdHelp>(cli.command)) {
        std::cout << std::get<CmdHelp>(cli.command).text << std::flush;
        return 0;
    }
    if (std::holds_alternative<CmdVersion>(cli.command)) {
        std::cout << "kaiwu " << contracts::KAIWU_VERSION << "\n" << std::flush;
        return 0;
    }

    // Offline rehearsal migrate command never resolves default host roots.
    if (const auto* mig = std::get_if<CmdMigrate>(&cli.command)) {
        auto start = std::chrono::steady_clock::now();
        base::Json receipt;
        if (mig->action == "backup") {
            receipt = ops::migrate_backup(mig->source, mig->run);
        } else if (mig->action == "migrate") {
            receipt = ops::migrate_run(mig->run, mig->pin, mig->interrupt);
        } else if (mig->action == "replay") {
            receipt = ops::migrate_replay(mig->run, mig->pin, mig->project);
        } else if (mig->action == "rollback") {
            receipt = ops::migrate_rollback(mig->run, mig->pin, mig->inbox);
        } else {
            throw std::runtime_error("unknown migrate action: " + mig->action);
        }
        auto elapsed_us = std::chrono::duration_cast<std::chrono::microseconds>(
                              std::chrono::steady_clock::now() - start)
                              .count();
        receipt["elapsedUs"] = static_cast<uint64_t>(elapsed_us);
        print_json(receipt, true);
        return 0;
    }

    const bool is_workbench = std::holds_alternative<CmdWorkbench>(cli.command);
    EngineConfig config = EngineConfig::resolve(cli.paths, is_workbench);

    if (cli.desktop_default) {
        auto index = config.repo_root / "apps" / "workbench" / "dist" / "index.html";
        std::error_code ec;
        if (!std::filesystem::is_regular_file(index, ec)) {
            throw std::runtime_error(
                "找不到工作台页面 " + base::path_to_utf8(index) +
                "。请在项目根目录执行 pnpm --filter @kaiwu/workbench build，或直接双击「开物v3.7-平面母版工作室.html」。");
        }
    }

    // Direct commands handled before trial lease / local engine creation.
    if (const auto* sm = std::get_if<CmdSceneMotion>(&cli.command)) {
        try {
            base::Json value = run_scene_motion_tool(config.repo_root, sm->to_tool_input());
            print_json(value, sm->json_compact);
            return 0;
        } catch (const EngineError& err) {
            throw std::runtime_error(base::dump_json(err.to_failure_json()));
        }
    }

    if (const auto* eu = std::get_if<CmdEu>(&cli.command)) {
        std::string tool_name;
        base::Json input = base::Json::object();
        if (const auto* arch = std::get_if<EuArchetypes>(&eu->action)) {
            tool_name = "kaiwu_eu_archetypes_list";
            if (arch->meta_slot.has_value()) input["metaSlot"] = *arch->meta_slot;
            if (arch->media_family.has_value()) input["mediaFamily"] = *arch->media_family;
        } else if (const auto* ver = std::get_if<EuVerify>(&eu->action)) {
            tool_name = "kaiwu_eu_assembly_verify";
            input["assemblyPath"] = base::path_to_utf8(ver->file);
        } else if (const auto* comp = std::get_if<EuCompile>(&eu->action)) {
            tool_name = "kaiwu_eu_assembly_compile";
            input["assemblyPath"] = base::path_to_utf8(comp->file);
            input["target"] = comp->target;
            input["fontMode"] = comp->font_mode;
            input["renderMode"] = comp->render_mode;
            if (comp->out.has_value()) input["outDir"] = base::path_to_utf8(*comp->out);
            if (comp->skin.has_value()) input["skin"] = *comp->skin;
            if (comp->theme.has_value()) input["theme"] = *comp->theme;
            if (comp->reg_in_workbench) input["registerInWorkbench"] = true;
            if (comp->expected_base_revision) input["expectedBaseRevision"] = *comp->expected_base_revision;
            if (comp->expected_content_digest) input["expectedContentDigest"] = *comp->expected_content_digest;
            if (comp->control_origin) input["controlOrigin"] = *comp->control_origin;
            if (comp->data_dir.has_value()) input["dataDir"] = base::path_to_utf8(*comp->data_dir);
            if (comp->run_verify) input["runVerify"] = true;
            if (comp->shots_dir.has_value()) input["shotsDir"] = base::path_to_utf8(*comp->shots_dir);
        }
        try {
            base::Json value = call_eu_tool(
                config.repo_root, config.store_dir, config.trust_root_dir, tool_name, std::move(input));
            print_json(value, false);
            return 0;
        } catch (const EngineError& err) {
            throw std::runtime_error(base::dump_json(err.to_failure_json()));
        }
    }

    if (const auto* ed = std::get_if<CmdEditorial>(&cli.command)) {
        try {
            base::Json value;
            bool compact = false;
            if (const auto* dec = std::get_if<EditorialDecomposeLive2d>(&ed->action)) {
                compact = dec->json_compact;
                base::Json input = base::Json::object({
                    {"imagePath", dec->image},
                    {"outDir", dec->out_dir},
                    {"gpu", dec->gpu},
                    {"dryRun", dec->dry_run},
                    {"depthProvider", dec->depth_provider},
                    {"includeDepthMap", dec->include_depth},
                    {"depthOnly", dec->depth_only},
                });
                value = editorial::v2_decompose_live2d(config.repo_root, input);
            } else if (const auto* ana = std::get_if<EditorialAnalyzeStyle>(&ed->action)) {
                compact = ana->json_compact;
                value = editorial::v2_analyze(ana->image);
            } else if (const auto* cre = std::get_if<EditorialCreateFromStyle>(&ed->action)) {
                compact = cre->json_compact;
                base::Json input = base::Json::object({
                    {"referenceImagePath", cre->reference},
                    {"title", cre->title},
                    {"outDir", cre->out_dir},
                    {"seed", cre->seed},
                });
                if (cre->subject.has_value()) {
                    input["subjectImagePath"] = *cre->subject;
                }
                value = editorial::v2_create(input);
            } else if (const auto* lst = std::get_if<EditorialList>(&ed->action)) {
                compact = lst->json_compact;
                value = editorial::list_templates(lst->template_id);
                const auto* templates = value.get("templates");
                if (!templates || !templates->is_array() || templates->empty() || !(*templates)[0].is_object()) {
                    throw std::runtime_error("Unknown editorial template");
                }
            } else if (const auto* rnd = std::get_if<EditorialRender>(&ed->action)) {
                compact = rnd->json_compact;
                if ((rnd->halftone_density.has_value() && !std::isfinite(*rnd->halftone_density)) ||
                    (rnd->glitch_intensity.has_value() && !std::isfinite(*rnd->glitch_intensity))) {
                    throw std::runtime_error("Invalid slider value");
                }
                value = editorial::render_editorial(config.repo_root, rnd->to_input_json());
            }
            print_json(value, compact);
            return 0;
        } catch (const editorial::EditorialError& err) {
            EngineError e(err.status, err.code, err.message, err.details);
            throw std::runtime_error(base::dump_json(e.to_failure_json()));
        }
    }

    // Hold rehearsal trial lease across all servers and store operations.
    auto trial_pin = base::get_env_utf8("KAIWU_TRIAL_PIN");
    if (trial_pin.has_value() && trial_pin->empty()) {
        trial_pin.reset();
    }
    auto trial_lease = ops::hold_trial(config.store_dir, trial_pin);

    if (const auto* cub = std::get_if<CmdCubismPreview>(&cli.command)) {
        auto err = cubism_editor::console::run(cub->port);
        if (err.has_value()) {
            throw std::runtime_error(*err);
        }
        return 0;
    }

    if (const auto* dmn = std::get_if<CmdDaemon>(&cli.command)) {
        std::optional<uint64_t> idle_secs = dmn->idle_timeout;
        if (!idle_secs.has_value()) {
            auto env_idle = base::get_env_utf8("KAIWU_DAEMON_IDLE_TIMEOUT");
            if (env_idle.has_value() && !env_idle->empty()) {
                size_t pos = 0;
                unsigned long long parsed = 0;
                try {
                    parsed = std::stoull(*env_idle, &pos, 10);
                } catch (...) {
                    throw std::runtime_error("invalid KAIWU_DAEMON_IDLE_TIMEOUT");
                }
                if (pos != env_idle->size() || parsed == 0) {
                    throw std::runtime_error("KAIWU_DAEMON_IDLE_TIMEOUT must be a positive number of seconds");
                }
                idle_secs = static_cast<uint64_t>(parsed);
            }
        }
        uint16_t port = env_port(dmn->port, "KAIWU_DAEMON_PORT", 0);
        auto engine = std::make_shared<KaiwuEngine>(config);
        std::optional<std::chrono::seconds> idle_dur;
        if (idle_secs.has_value()) {
            idle_dur = std::chrono::seconds(*idle_secs);
        }
        serve_daemon(
            config,
            port,
            idle_dur,
            [engine](const std::string& name, base::Json args) {
                return engine->call_tool(name, std::move(args));
            });
        return 0;
    }

    if (const auto* mcp = std::get_if<CmdMcp>(&cli.command)) {
        std::string env_standalone = base::get_env_utf8("KAIWU_MCP_STANDALONE").value_or("");
        bool force_standalone = mcp->standalone ||
                                env_standalone == "1" ||
                                base::to_lower_ascii(env_standalone) == "true";
        bool use_proxy = !force_standalone && (mcp->use_daemon || config.uses_shared_store());
        const bool legacy = mcp->legacy || base::get_env_utf8("KAIWU_LEGACY_MCP").value_or("") == "1";
        if (use_proxy) {
            auto client = DaemonClient::connect(config);
            DaemonMcpBackend backend(std::move(client), config.repo_root, legacy);
            serve_mcp_stdio(backend);
            return 0;
        }
        auto engine = std::make_shared<KaiwuEngine>(config);
        LocalMcpBackend backend(std::move(engine), legacy);
        serve_mcp_stdio(backend);
        return 0;
    }

    auto engine = std::make_shared<KaiwuEngine>(config);

    if (const auto* wb = std::get_if<CmdWorkbench>(&cli.command)) {
        server::WorkbenchServerConfig srv_cfg;
        srv_cfg.control_port = env_port(wb->control_port, "KAIWU_CONTROL_PORT", contracts::DEFAULT_CONTROL_PORT);
        srv_cfg.preview_port = env_port(wb->preview_port, "KAIWU_PREVIEW_PORT", contracts::DEFAULT_PREVIEW_PORT);
        srv_cfg.dist_dir = engine->config().repo_root / "apps" / "workbench" / "dist";

        auto fonts = engine->fonts();
        std::optional<server::WorkbenchServerHandle> handle;
        try {
            handle.emplace(server::start_workbench_servers(srv_cfg, engine, fonts));
        } catch (const server::ServerStartError& err) {
            if (cli.desktop_default && err.kind() == server::ServerStartError::Kind::Listener) {
                std::cerr << "默认端口不可用，自动选择空闲端口。\n";
                srv_cfg.control_port = 0;
                srv_cfg.preview_port = 0;
                handle.emplace(server::start_workbench_servers(srv_cfg, engine, fonts));
            } else {
                throw;
            }
        }

        std::cout << std::flush;
        engine->set_control_origin(handle->control_origin);
        if (cli.desktop_default) {
            std::string url = handle->control_origin + "/?editorial=ark-chronos";
            std::cout << "开物平面母版工作台已就绪，请访问 " << url << "\n" << std::flush;
            if (base::get_env_utf8("KAIWU_NO_BROWSER").value_or("") != "1") {
                base::ProcessOptions popts;
                popts.executable = "explorer.exe";
                popts.args = {url};
                popts.hide_window = false;
                auto child = base::ChildProcess::spawn(popts, false, false, false);
                if (child.has_value()) {
                    child->detach();
                } else {
                    std::cerr << "无法打开默认浏览器，请手动访问上述地址。\n";
                }
            }
        }

        auto& shutdown_flag = install_shutdown_handler();
        while (!shutdown_flag.load(std::memory_order_acquire)) {
            std::this_thread::sleep_for(std::chrono::milliseconds(100));
        }
        handle->shutdown();
        return 0;
    }

    if (std::holds_alternative<CmdRegistryList>(cli.command)) {
        print_json(engine->call_tool("kaiwu_registry_search", base::Json::object()));
        return 0;
    }

    if (std::holds_alternative<CmdTemplatesList>(cli.command)) {
        print_json(engine->call_tool("kaiwu_templates_list", base::Json::object()));
        return 0;
    }

    if (const auto* add = std::get_if<CmdAdd>(&cli.command)) {
        std::string_view bare = add->slug;
        if (base::starts_with(bare, "@kaiwu/")) {
            bare = bare.substr(7);
        }
        if (!is_valid_component_slug(bare)) {
            throw std::runtime_error("invalid component slug: " + add->slug);
        }
        compiler::InstallOptions opts;
        opts.component_ids = {"@kaiwu/" + std::string(bare)};
        opts.out_dir = add->out;
        print_json(engine->install(opts).to_json());
        return 0;
    }

    if (const auto* ver = std::get_if<CmdVerify>(&cli.command)) {
        base::Json contract_json = read_json_file(ver->contract);
        contracts::EUContractGraph contract;
        try {
            contract = contracts::from_json<contracts::EUContractGraph>(contract_json);
        } catch (const std::exception& ex) {
            throw std::runtime_error(std::string("invalid EU contract: ") + ex.what());
        }
        LocalVerifyOptions opts;
        opts.contract = std::move(contract);
        opts.artifact_dir = ver->artifact;
        opts.source_dir = ver->source;
        opts.policy_id = parse_policy_opt(ver->policy);
        opts.shots_dir = ver->shots_dir;
        print_json(contracts::to_json(engine->verify_local(opts)));
        return 0;
    }

    if (const auto* aud = std::get_if<CmdAuditSemantics>(&cli.command)) {
        base::Json projects = base::Json::array();
        size_t passed = 0;
        for (const auto& entry : engine->templates().entries()) {
            if (entry.format != contracts::TemplateFormat::V36Dual) {
                continue;
            }
            auto [contract, _] = engine->templates().contract(entry);
            auto audit = contracts::audit_contract_semantics(contract, aud->strict);
            if (audit.ok && audit.score == 100) {
                ++passed;
            }
            base::Json result = contracts::to_json(audit);
            result["projectId"] = entry.project_id;
            projects.push_back(std::move(result));
        }
        bool ok = !projects.empty() && projects.size() == passed;
        base::Json report = base::Json::object({
            {"version", std::string(contracts::KAIWU_VERSION)},
            {"strict", aud->strict},
            {"totalCount", static_cast<uint64_t>(projects.size())},
            {"passedCount", static_cast<uint64_t>(passed)},
            {"projects", std::move(projects)},
            {"ok", ok},
        });
        print_json(report);
        if (!ok) {
            throw std::runtime_error("strict semantic health did not reach 100/100 on all templates");
        }
        return 0;
    }

    if (const auto* vw = std::get_if<CmdVerifyWitness>(&cli.command)) {
        auto bundle = witness_bundle_file(vw->bundle_path);
        auto primary = engine->verify_bundle(bundle);
        auto alternate = engine->verify_react_bundle(bundle);
        bool ok = primary.ok && (!alternate.has_value() || alternate->ok);
        base::Json result = kernel::to_json(primary);
        if (alternate.has_value()) {
            result["react"] = kernel::to_json(*alternate);
        }
        result["ok"] = ok;
        print_json(result);
        if (!ok) {
            throw std::runtime_error("offline Witness verification failed");
        }
        return 0;
    }

    return 0;
}

} // namespace

int main() {
    SetConsoleOutputCP(CP_UTF8);
    SetConsoleCP(CP_UTF8);

    bool desktop = false;
    try {
        auto args = kaiwu::cli::get_process_utf8_args();
        auto parsed = kaiwu::cli::parse_cli_args(args);
        desktop = parsed.desktop_default;
        return run_cli(parsed);
    } catch (const std::exception& ex) {
        std::cerr << "kaiwu: " << ex.what() << "\n";
        if (desktop && _isatty(_fileno(stdin))) {
            std::cerr << "工作台启动失败，按回车键退出。\n";
            std::string dummy;
            std::getline(std::cin, dummy);
        }
        return 1;
    }
}
