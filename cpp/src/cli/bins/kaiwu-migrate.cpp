#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>

#include <chrono>
#include <cstdint>
#include <filesystem>
#include <iostream>
#include <optional>
#include <stdexcept>
#include <string>
#include <vector>

#include "base/fs_util.hpp"
#include "base/json.hpp"
#include "cli/cli_args.hpp"
#include "cli/ops/ops_migrate.hpp"

namespace {

using namespace kaiwu;

constexpr const char* kUsage =
    "Offline rehearsal only. Use a stopped, isolated data copy and a new sibling directory.\n\n"
    "Usage: kaiwu-migrate <COMMAND>\n\n"
    "Commands:\n"
    "  backup <SOURCE> <RUN>                        Pin the returned backupSha256 outside the run directory\n"
    "  migrate <RUN> <PIN> [--interrupt]            Repeat with the same pin to recover after process exit\n"
    "  replay <RUN> <PIN> [--project <ID>]          Recheck permissions and reopen without dispatching jobs\n"
    "  rollback <RUN> <PIN> [--inbox <DIR>]         Permanently close trial access\n";

} // namespace

int main() {
    SetConsoleOutputCP(CP_UTF8);
    SetConsoleCP(CP_UTF8);

    try {
        auto raw_args = cli::get_process_utf8_args();
        if (raw_args.empty() || raw_args[0] == "-h" || raw_args[0] == "--help") {
            std::cout << kUsage << std::flush;
            return 0;
        }
        if (raw_args[0] == "-V" || raw_args[0] == "--version") {
            std::cout << "kaiwu-migrate 3.6.0\n" << std::flush;
            return 0;
        }

        // Reuse the exact `migrate` parser from kaiwu CLI by prepending "migrate".
        std::vector<std::string> prefixed;
        prefixed.reserve(raw_args.size() + 1);
        prefixed.push_back("migrate");
        prefixed.insert(prefixed.end(), raw_args.begin(), raw_args.end());

        auto parsed = cli::parse_cli_args(prefixed);
        const auto& mig = std::get<cli::CmdMigrate>(parsed.command);

        auto start = std::chrono::steady_clock::now();
        base::Json receipt;
        if (mig.action == "backup") {
            receipt = cli::ops::migrate_backup(mig.source, mig.run);
        } else if (mig.action == "migrate") {
            receipt = cli::ops::migrate_run(mig.run, mig.pin, mig.interrupt);
        } else if (mig.action == "replay") {
            receipt = cli::ops::migrate_replay(mig.run, mig.pin, mig.project);
        } else if (mig.action == "rollback") {
            receipt = cli::ops::migrate_rollback(mig.run, mig.pin, mig.inbox);
        } else {
            throw std::runtime_error("unknown subcommand: " + mig.action);
        }

        auto elapsed_us = std::chrono::duration_cast<std::chrono::microseconds>(
                              std::chrono::steady_clock::now() - start)
                              .count();
        receipt["elapsedUs"] = static_cast<uint64_t>(elapsed_us);
        std::cout << base::dump_json(receipt) << "\n" << std::flush;
        return 0;
    } catch (const std::exception& ex) {
        std::cerr << "kaiwu-migrate: " << ex.what() << "\n";
        return 1;
    }
}
