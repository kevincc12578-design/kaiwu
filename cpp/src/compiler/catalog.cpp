#include "compiler/catalog.hpp"
#include "compiler/compiler_files.hpp"

#include <algorithm>
#include <unordered_set>

#include "base/fs_util.hpp"

namespace kaiwu::compiler {

using namespace kaiwu::contracts;
using kaiwu::base::Json;

Json RegistrySearchOutput::to_json() const {
    Json::Array comps;
    comps.reserve(components.size());
    for (const auto& c : components) comps.push_back(kaiwu::contracts::to_json(c));
    Json::Array recs;
    recs.reserve(recipes.size());
    for (const auto& r : recipes) recs.push_back(kaiwu::contracts::to_json(r));
    return Json::object({
        {"components", Json(std::move(comps))},
        {"recipes", Json(std::move(recs))},
    });
}

namespace {

std::filesystem::path locate_catalog_json(const std::filesystem::path& repo_root) {
    auto cpp_path = repo_root / L"cpp" / L"assets" / L"registry-catalog.json";
    std::error_code ec;
    if (std::filesystem::is_regular_file(cpp_path, ec)) {
        return cpp_path;
    }
    if (auto assets = kaiwu::base::find_assets_dir(repo_root); assets.has_value()) {
        auto candidate = *assets / L"registry-catalog.json";
        if (std::filesystem::is_regular_file(candidate, ec)) {
            return candidate;
        }
    }
    return cpp_path;
}

std::string_view category_wire_name(ComponentCategory cat) {
    switch (cat) {
        case ComponentCategory::Primitives: return "primitives";
        case ComponentCategory::Tactile3d: return "tactile-3d";
        case ComponentCategory::NarrativeBlocks: return "narrative-blocks";
        case ComponentCategory::ShellPatterns: return "shell-patterns";
    }
    return "primitives";
}

std::string_view spatial_tier_wire_name(SpatialTier tier) {
    switch (tier) {
        case SpatialTier::TwoD: return "2D";
        case SpatialTier::Css3d: return "CSS_3D";
        case SpatialTier::DomSynced3d: return "DOM_SYNCED_3D";
        case SpatialTier::ScrollStage3d: return "SCROLL_STAGE_3D";
    }
    return "2D";
}

} // namespace

CatalogLoader CatalogLoader::from_repo_root(const std::filesystem::path& repo_root) {
    auto path = locate_catalog_json(repo_root);
    Json raw = detail::read_json_file(path);
    RegistryCatalogSnapshot snapshot;
    try {
        snapshot = kaiwu::contracts::from_json<RegistryCatalogSnapshot>(raw);
    } catch (const std::exception& e) {
        throw CompilerError::json(path, e.what());
    }
    std::unordered_set<std::string_view> ids;
    std::unordered_set<std::string_view> slugs;
    for (const auto& entry : snapshot.components) {
        ids.insert(entry.id);
        slugs.insert(entry.slug);
    }
    if (snapshot.schema_version != SchemaVersion::V36 ||
        snapshot.component_count != 88 ||
        snapshot.recipe_count != 2 ||
        snapshot.shell_style_count != 31 ||
        snapshot.components.size() != snapshot.component_count ||
        ids.size() != snapshot.component_count ||
        slugs.size() != snapshot.component_count ||
        snapshot.recipes.size() != snapshot.recipe_count ||
        snapshot.shell_style_bundles.size() != snapshot.shell_style_count) {
        throw CompilerError::catalog(
            "expected schema 3.6.0 with 88 unique components, 2 recipes, and 31 shell styles");
    }
    for (RecipeId id : {RecipeId::ProWorkbench, RecipeId::TactileEditorial}) {
        auto it = snapshot.recipes.find(id);
        if (it == snapshot.recipes.end() || it->second.id != id) {
            throw CompilerError::catalog("missing recipe " + std::string(to_string(id)));
        }
    }
    return CatalogLoader(std::move(snapshot));
}

RegistrySearchOutput CatalogLoader::search_registry(
    std::optional<std::string_view> category,
    std::optional<std::string_view> spatial_tier,
    std::optional<std::string_view> query) const {
    if (category.has_value() && category->empty()) category = std::nullopt;
    if (spatial_tier.has_value() && spatial_tier->empty()) spatial_tier = std::nullopt;
    std::string q = query.has_value()
                        ? kaiwu::base::to_lower_ascii(detail::js_trim(*query))
                        : std::string();

    RegistrySearchOutput out;
    for (const auto& item : snapshot_.components) {
        std::string_view cat = category_wire_name(item.category);
        if (category.has_value() && *category != cat) continue;
        if (spatial_tier.has_value() && *spatial_tier != spatial_tier_wire_name(item.spatial_tier)) {
            continue;
        }
        if (!q.empty()) {
            std::string hay = kaiwu::base::to_lower_ascii(
                item.id + " " + item.slug + " " + item.name + " " +
                item.description + " " + std::string(cat) + " " + item.default_eu_role);
            if (hay.find(q) == std::string::npos) {
                const auto* origin = item.extensions.get("sourceWorkId");
                if (!origin || !origin->is_string()) continue;
                const auto compact = [](std::string value) {
                    std::erase_if(value, [](char c) { return c == '-' || c == ' '; });
                    return value;
                };
                if (compact(origin->as_string()).find(compact(q)) == std::string::npos) continue;
            }
        }
        out.components.push_back(item);
    }
    for (const auto& [_, rec] : snapshot_.recipes) {
        out.recipes.push_back(rec);
    }
    return out;
}

const ComponentManifest* CatalogLoader::get_component(std::string_view id_or_slug) const {
    std::string_view value = detail::js_trim(id_or_slug);
    for (const auto& entry : snapshot_.components) {
        if (entry.id == value || entry.slug == value) {
            return &entry;
        }
        constexpr std::string_view kScope = "@kaiwu/";
        if (entry.id.size() > kScope.size() &&
            std::string_view(entry.id).substr(0, kScope.size()) == kScope &&
            std::string_view(entry.id).substr(kScope.size()) == value) {
            return &entry;
        }
    }
    return nullptr;
}

std::optional<std::string_view> CatalogLoader::get_shell_style(std::string_view id) const {
    const auto* manifest = get_component(id);
    if (!manifest || !manifest->shell_meta.has_value()) return std::nullopt;
    auto it = snapshot_.shell_style_bundles.find(manifest->id);
    if (it == snapshot_.shell_style_bundles.end()) return std::nullopt;
    return std::string_view(it->second);
}

bool CatalogLoader::is_self_contained_shell(std::string_view id) const {
    const auto* manifest = get_component(id);
    if (!manifest) return false;
    return std::find(snapshot_.self_contained_shell_ids.begin(),
                     snapshot_.self_contained_shell_ids.end(),
                     manifest->id) != snapshot_.self_contained_shell_ids.end();
}

const ArtDirectionRecipe& CatalogLoader::recipe(RecipeId id) const {
    auto it = snapshot_.recipes.find(id);
    if (it == snapshot_.recipes.end()) {
        throw CompilerError::catalog("missing recipe " + std::string(to_string(id)));
    }
    return it->second;
}

} // namespace kaiwu::compiler
