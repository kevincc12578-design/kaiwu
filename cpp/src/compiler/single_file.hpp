#pragma once

#include <filesystem>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "base/json.hpp"
#include "contracts/contracts.hpp"
#include "fonts/fonts.hpp"
#include "compiler/catalog.hpp"
#include "compiler/compiler_files.hpp"

namespace kaiwu::compiler {

enum class FontMode {
    Inline,
    Link,
    None,
};

std::string_view to_string(FontMode mode);
FontMode parse_font_mode(std::string_view s);

struct SingleFileOptions {
    FontMode font_mode = FontMode::Inline;
    bool include_bridge = false;
    std::optional<std::string> control_origin;
    std::optional<std::string> scoped_patch_css;
    std::optional<std::filesystem::path> bundle_cache_dir;
};

struct SingleFileOutput {
    std::string html;
    std::string artifact_hash;
    std::vector<std::string> component_ids;
    bool from_cache = false;

    bool operator==(const SingleFileOutput& other) const = default;
    kaiwu::base::Json to_json() const;
};

kaiwu::contracts::EUContractGraph normalize_artifact_contract(
    const kaiwu::contracts::EUContractGraph& contract);

SingleFileOutput build_single_file_html(
    const std::filesystem::path& repo_root,
    const CatalogLoader& catalog,
    const kaiwu::fonts::FontRegistry& fonts,
    const kaiwu::contracts::EUContractGraph& contract,
    const SingleFileOptions& options = {});

} // namespace kaiwu::compiler
