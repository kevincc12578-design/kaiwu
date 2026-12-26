#pragma once

#include <filesystem>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "base/json.hpp"
#include "contracts/contracts.hpp"
#include "compiler/compiler_files.hpp"

namespace kaiwu::compiler {

struct RegistrySearchOutput {
    std::vector<kaiwu::contracts::ComponentManifest> components;
    std::vector<kaiwu::contracts::ArtDirectionRecipe> recipes;

    bool operator==(const RegistrySearchOutput& other) const = default;
    kaiwu::base::Json to_json() const;
};

class CatalogLoader {
public:
    static CatalogLoader from_repo_root(const std::filesystem::path& repo_root);

    RegistrySearchOutput search_registry(
        std::optional<std::string_view> category = std::nullopt,
        std::optional<std::string_view> spatial_tier = std::nullopt,
        std::optional<std::string_view> query = std::nullopt) const;

    const kaiwu::contracts::ComponentManifest* get_component(std::string_view id_or_slug) const;
    std::optional<std::string_view> get_shell_style(std::string_view id) const;
    bool is_self_contained_shell(std::string_view id) const;

    const kaiwu::contracts::ArtDirectionRecipe& recipe(kaiwu::contracts::RecipeId id) const;
    const kaiwu::contracts::RegistryCatalogSnapshot& snapshot() const noexcept { return snapshot_; }

private:
    explicit CatalogLoader(kaiwu::contracts::RegistryCatalogSnapshot snap)
        : snapshot_(std::move(snap)) {}

    kaiwu::contracts::RegistryCatalogSnapshot snapshot_;
};

} // namespace kaiwu::compiler
