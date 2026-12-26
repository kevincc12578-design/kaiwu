#pragma once

#include "base/json.hpp"
#include "cli/ops/ops_feature_flags.hpp"

#include <filesystem>
#include <optional>
#include <string>

namespace kaiwu::cli::ops {

// Rehearsal control-plane interlock: hold the returned TrialLease through server lifetime.
std::optional<TrialLease> hold_trial(
    const std::filesystem::path& store_dir,
    const std::optional<std::string>& pin);

// Offline migration/rehearsal subcommands (100% matching kaiwu-migrate.rs & migrate.rs).
kaiwu::base::Json migrate_backup(
    const std::filesystem::path& source,
    const std::filesystem::path& run);

kaiwu::base::Json migrate_run(
    const std::filesystem::path& run,
    const std::string& pin,
    bool interrupt = false);

kaiwu::base::Json migrate_rollback(
    const std::filesystem::path& run,
    const std::string& pin,
    const std::optional<std::filesystem::path>& inbox = std::nullopt);

kaiwu::base::Json migrate_replay(
    const std::filesystem::path& run,
    const std::string& pin,
    const std::optional<std::string>& project_key = std::nullopt);

} // namespace kaiwu::cli::ops
