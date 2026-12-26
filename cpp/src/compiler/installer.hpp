#pragma once

#include <filesystem>
#include <map>
#include <optional>
#include <string>
#include <vector>

#include "contracts/contracts.hpp"
#include "compiler/catalog.hpp"
#include "compiler/compiler_files.hpp"
#include "compiler/source_collector.hpp"

namespace kaiwu::compiler {

struct InstallOptions {
    std::vector<std::string> component_ids;
    kaiwu::contracts::RecipeId recipe_id = kaiwu::contracts::RecipeId::ProWorkbench;
    std::optional<std::filesystem::path> out_dir;
    std::optional<std::map<std::string, kaiwu::contracts::ParamValue>> param_overrides;
};

ArtifactExportOutput install_components(
    const std::filesystem::path& repo_root,
    const CatalogLoader& catalog,
    const InstallOptions& options);

namespace detail {

CollectedSources collect_installation(
    const std::filesystem::path& repo_root,
    const CatalogLoader& catalog,
    const std::vector<std::string>& component_ids,
    const std::map<std::string, kaiwu::contracts::ParamValue>* overrides);

} // namespace detail

} // namespace kaiwu::compiler
