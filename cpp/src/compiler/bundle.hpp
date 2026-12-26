#pragma once

#include <filesystem>
#include <functional>
#include <memory>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "compiler/catalog.hpp"
#include "compiler/compiler_files.hpp"

namespace kaiwu::compiler::detail {

struct BundleResult {
    std::shared_ptr<const std::string> script;
    bool from_cache = false;
};

BundleResult build_or_load_bundle(
    const std::filesystem::path& repo_root,
    const CatalogLoader& catalog,
    const std::vector<std::string>& component_ids,
    const std::filesystem::path* cache_dir);

// Exposed for unit testing disk cache behavior.
BundleResult load_bundle_cache_entry(
    const std::filesystem::path& directory,
    const std::string& key,
    const std::function<std::string()>& build);

} // namespace kaiwu::compiler::detail
