#pragma once

#include "base/json.hpp"
#include "cli/ops/ops_asset_store.hpp"
#include "cli/ops/ops_asset_tray.hpp"
#include "cli/ops/ops_batch.hpp"
#include "cli/ops/ops_cubism_assets.hpp"
#include "cli/ops/ops_feature_flags.hpp"
#include "cli/ops/ops_gflow.hpp"
#include "cli/ops/ops_gflow_layers.hpp"
#include "cli/ops/ops_jobs.hpp"
#include "cli/ops/ops_migrate.hpp"
#include "cli/ops/ops_native_media.hpp"
#include "cli/ops/ops_studio_character_bundle.hpp"
#include "cli/ops/ops_studio_release.hpp"
#include "cli/ops/ops_studio_sign.hpp"
#include "cli/ops/ops_util.hpp"

#include <filesystem>
#include <memory>
#include <mutex>
#include <optional>
#include <string>

namespace kaiwu::cli::ops {

// Mirrors engine::Surface for studio routing.
enum class StudioSurface {
    Workbench,
    Mcp,
};

// Maps a StudioOpError::code to the exact HTTP status code matching project.rs::studio_error.
int studio_error_http_status(std::string_view code) noexcept;

// Resolves studio data root (shares .kaiwu-data/studio for default workbench-store/mcp-store).
std::filesystem::path resolve_studio_root(
    const std::filesystem::path& repo_root,
    const std::filesystem::path& store_dir);

// Complete studio request router (100% matching KaiwuEngine::studio_request + scene_request in project.rs):
// covers graphicVerify, stage, standard, knowledge, authoring, poster_notebook
// (stageReport/incidentList/posterCheck/inspectIncident), queryKnowledge,
// provider, batch, sceneChange, jobId, command_with_jobs, and snapshot_value.
kaiwu::base::Json handle_studio_request(
    const std::filesystem::path& studio_root,
    StudioSurface surface,
    const std::string& project_id,
    const std::optional<kaiwu::base::Json>& body,
    std::mutex& ledger_mutex,
    std::unique_ptr<StudioLedger>& ledger_slot);

} // namespace kaiwu::cli::ops
