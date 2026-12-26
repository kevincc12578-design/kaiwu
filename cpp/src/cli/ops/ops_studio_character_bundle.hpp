#pragma once

#include "cli/ops/ops_cubism_assets.hpp"
#include "cli/ops/ops_util.hpp"
#include "compiler/character_bundle.hpp"

#include <cstdint>
#include <filesystem>
#include <optional>
#include <string>

namespace kaiwu::cli::ops {

// Mirrors studio_character_bundle::Staged
struct StagedCharacterBundle {
    ScopedTempDir directory;
    std::optional<CubismPackage> package;
    std::optional<std::string> index_sha256;
};

// Mirrors studio_character_bundle::rebuild
StagedCharacterBundle rebuild_character_bundle(
    const std::filesystem::path& parent,
    const uint8_t* raw,
    size_t raw_len,
    const kaiwu::compiler::character_bundle::Review& review,
    const kaiwu::compiler::character_bundle::Store& store);

} // namespace kaiwu::cli::ops
