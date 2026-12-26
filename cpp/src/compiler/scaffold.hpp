#pragma once

#include <filesystem>
#include <optional>
#include <string>
#include <string_view>

#include "contracts/contracts.hpp"
#include "compiler/catalog.hpp"
#include "compiler/compiler_files.hpp"

namespace kaiwu::compiler {

struct ScaffoldOptions {
    std::optional<std::string> scoped_patch_css;
    bool include_bridge = false;
    std::optional<std::string> control_origin;
};

ArtifactExportOutput compile_project_scaffold(
    const std::filesystem::path& repo_root,
    const CatalogLoader& catalog,
    const kaiwu::contracts::EUContractGraph& contract,
    const ScaffoldOptions& options = {});

namespace detail {
std::string resolve_control_origin(std::optional<std::string_view> origin);
} // namespace detail

} // namespace kaiwu::compiler
