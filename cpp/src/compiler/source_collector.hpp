#pragma once

#include <filesystem>
#include <set>
#include <string>
#include <string_view>
#include <vector>

#include "contracts/contracts.hpp"
#include "compiler/catalog.hpp"
#include "compiler/compiler_files.hpp"

namespace kaiwu::compiler {

std::vector<ExportedFile> collect_component_source_files(
    const std::filesystem::path& repo_root,
    const CatalogLoader& catalog,
    std::string_view id_or_slug);

namespace detail {

struct CollectedSources {
    FileMap files;
    std::set<std::string> npm_dependencies;
};

const kaiwu::contracts::ComponentManifest& lookup_component(
    const CatalogLoader& catalog,
    std::string_view id_or_slug);

std::vector<const kaiwu::contracts::ComponentManifest*> declared_manifests(
    const CatalogLoader& catalog,
    const std::vector<std::string>& component_ids);

CollectedSources collect_sources(
    const std::filesystem::path& repo_root,
    const CatalogLoader& catalog,
    const std::vector<const kaiwu::contracts::ComponentManifest*>& roots);

void assert_no_workspace_imports(std::string_view path, std::string_view content);

std::string component_name(std::string_view slug);

} // namespace detail

} // namespace kaiwu::compiler
