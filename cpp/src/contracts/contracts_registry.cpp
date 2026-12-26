#include "contracts/registry.hpp"
#include "contracts/json_helpers.hpp"

#include <type_traits>

namespace kaiwu::contracts {

using namespace detail;

namespace {

constexpr EnumPair<ComponentCategory> kComponentCategoryTable[] = {
    {ComponentCategory::Primitives, "primitives"},
    {ComponentCategory::Tactile3d, "tactile-3d"},
    {ComponentCategory::NarrativeBlocks, "narrative-blocks"},
    {ComponentCategory::ShellPatterns, "shell-patterns"},
};
constexpr EnumPair<PhysicsPresetId> kPhysicsPresetIdTable[] = {
    {PhysicsPresetId::Snappy, "snappy"},
    {PhysicsPresetId::HeavyGlass, "heavy-glass"},
    {PhysicsPresetId::Silk, "silk"},
};
constexpr EnumPair<ParamSliderType> kParamSliderTypeTable[] = {
    {ParamSliderType::Range, "range"},
    {ParamSliderType::Boolean, "boolean"},
    {ParamSliderType::Select, "select"},
};
constexpr EnumPair<TemplateTier> kTemplateTierTable[] = {
    {TemplateTier::ChiefFlagship, "chief_flagship"},
    {TemplateTier::OriginalFlagship, "original_flagship"},
    {TemplateTier::ClassicFlagship, "classic_flagship"},
    {TemplateTier::Sample, "sample"},
};
constexpr EnumPair<TemplateFormat> kTemplateFormatTable[] = {
    {TemplateFormat::LegacyHtml, "legacy-html"},
    {TemplateFormat::V36Dual, "v36-dual"},
};

constexpr auto kParamSliderSchema = [](auto& io, auto& v) {
    io.req("key", v.key)
      .req("label", v.label)
      .req("type", v.slider_type)
      .opt("min", v.min)
      .opt("max", v.max)
      .opt("step", v.step)
      .opt("options", v.options)
      .req("defaultValue", v.default_value)
      .opt("unit", v.unit);
};
constexpr auto kShellMetaSchema = [](auto& io, auto& v) {
    io.req("selfContained", v.self_contained)
      .req("styleId", v.style_id)
      .req("styleFilename", v.style_filename)
      .req("layered", v.layered)
      .opt("htmlLang", v.html_lang)
      .opt("htmlAttrMap", v.html_attr_map)
      .opt("defaultHtmlAttrs", v.default_html_attrs);
};
constexpr auto kComponentDegradationSchema = [](auto& io, auto& v) {
    io.req("reducedMotion", v.reduced_motion).req("lowGpu", v.low_gpu);
};
constexpr auto kComponentManifestSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("slug", v.slug)
      .req("name", v.name)
      .req("version", v.version)
      .req("category", v.category)
      .req("spatialTier", v.spatial_tier)
      .req("description", v.description)
      .req("entryFile", v.entry_file)
      .req("dependencies", v.dependencies)
      .req("registryDependencies", v.registry_dependencies)
      .req("tokensRequired", v.tokens_required)
      .req("controls", v.controls);
    if constexpr (std::decay_t<decltype(io)>::is_writer) {
        JsonObject presets_obj;
        for (const auto& [preset, params] : v.physics_presets) {
            presets_obj.insert_or_assign(std::string(to_string(preset)), to_json_string_map(params));
        }
        io.raw().insert_or_assign("physicsPresets", Json(std::move(presets_obj)));
    } else {
        io.mark_known("physicsPresets");
        const auto& presets = require_object(require_field(io.raw(), "physicsPresets"), "physicsPresets");
        for (const auto& [k, val] : presets) {
            v.physics_presets.emplace(from_json<PhysicsPresetId>(Json(k)), require_string_map<ParamValue>(val, k));
        }
    }
    io.req("degradation", v.degradation)
      .req("assertions", v.assertions)
      .req("defaultEuRole", v.default_eu_role)
      .opt("shellMeta", v.shell_meta);
};
constexpr auto kRecipeModesSchema = [](auto& io, auto& v) {
    io.req("light", v.light).req("dark", v.dark);
};
constexpr auto kRecipeScaleSchema = [](auto& io, auto& v) {
    io.req("display", v.display)
      .req("h1", v.h1)
      .req("h2", v.h2)
      .req("body", v.body)
      .req("caption", v.caption);
};
constexpr auto kRecipeTypographySchema = [](auto& io, auto& v) {
    io.req("displayFamily", v.display_family)
      .req("bodyFamily", v.body_family)
      .req("monoFamily", v.mono_family)
      .req("scalePx", v.scale_px);
};
constexpr auto kRecipeSpringSchema = [](auto& io, auto& v) {
    io.req("stiffness", v.stiffness).req("damping", v.damping).req("mass", v.mass);
};
constexpr auto kRecipeMotionSchema = [](auto& io, auto& v) {
    io.req("defaultPreset", v.default_preset)
      .req("spring", v.spring)
      .req("durationFastMs", v.duration_fast_ms)
      .req("durationBaseMs", v.duration_base_ms)
      .req("easingStandard", v.easing_standard);
};
constexpr auto kRecipeGuardrailsSchema = [](auto& io, auto& v) {
    io.req("minContrastBody", v.min_contrast_body)
      .req("maxElevationLevels", v.max_elevation_levels)
      .req("borderOpacityMax", v.border_opacity_max);
};
constexpr auto kArtDirectionRecipeSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("name", v.name)
      .req("description", v.description)
      .req("modes", v.modes)
      .req("typography", v.typography)
      .req("motion", v.motion)
      .req("guardrails", v.guardrails);
};
constexpr auto kTemplateManifestEntrySchema = [](auto& io, auto& v) {
    io.req("projectId", v.project_id)
      .req("sourceCase", v.source_case)
      .req("title", v.title)
      .req("group", v.group)
      .req("tier", v.tier)
      .req("sortOrder", v.sort_order)
      .req("format", v.format)
      .req("primaryBranch", v.primary_branch)
      .req("recipeId", v.recipe_id)
      .req("admission", v.admission)
      .req("passedRules", v.passed_rules)
      .req("totalRules", v.total_rules)
      .req("euCount", v.eu_count)
      .req("tokenCount", v.token_count)
      .opt_null("witnessFile", v.witness_file);
};
constexpr auto kTemplateManifestSchema = [](auto& io, auto& v) {
    io.req("schemaVersion", v.schema_version)
      .req("count", v.count)
      .req("templates", v.templates);
};
constexpr auto kRegistryCatalogSnapshotSchema = [](auto& io, auto& v) {
    io.req("schemaVersion", v.schema_version)
      .req("kaiwuVersion", v.kaiwu_version)
      .req("componentCount", v.component_count)
      .req("recipeCount", v.recipe_count)
      .req("shellStyleCount", v.shell_style_count)
      .req("components", v.components);
    if constexpr (std::decay_t<decltype(io)>::is_writer) {
        JsonObject recipes_obj;
        for (const auto& [rid, r] : v.recipes) {
            recipes_obj.insert_or_assign(std::string(to_string(rid)), to_json(r));
        }
        io.raw().insert_or_assign("recipes", Json(std::move(recipes_obj)));
    } else {
        io.mark_known("recipes");
        const auto& recipes = require_object(require_field(io.raw(), "recipes"), "recipes");
        for (const auto& [k, val] : recipes) {
            v.recipes.emplace(from_json<RecipeId>(Json(k)), from_json<ArtDirectionRecipe>(val));
        }
    }
    io.req("shellStyleBundles", v.shell_style_bundles)
      .req("selfContainedShellIds", v.self_contained_shell_ids);
};

} // namespace

std::string_view to_string(ComponentCategory v) { return enum_to_string(v, kComponentCategoryTable, "category", "ComponentCategory"); }
std::string_view to_string(PhysicsPresetId v) { return enum_to_string(v, kPhysicsPresetIdTable, "physicsPreset", "PhysicsPresetId"); }
std::string_view to_string(ParamSliderType v) { return enum_to_string(v, kParamSliderTypeTable, "type", "ParamSliderType"); }
std::string_view to_string(TemplateTier v) { return enum_to_string(v, kTemplateTierTable, "tier", "TemplateTier"); }
std::string_view to_string(TemplateFormat v) { return enum_to_string(v, kTemplateFormatTable, "format", "TemplateFormat"); }

Json to_json(ComponentCategory v) { return Json(to_string(v)); }
Json to_json(PhysicsPresetId v) { return Json(to_string(v)); }
Json to_json(ParamSliderType v) { return Json(to_string(v)); }
Json to_json(TemplateTier v) { return Json(to_string(v)); }
Json to_json(TemplateFormat v) { return Json(to_string(v)); }

template <> ComponentCategory from_json<ComponentCategory>(const Json& j) { return enum_from_json(j, kComponentCategoryTable, "ComponentCategory"); }
template <> PhysicsPresetId from_json<PhysicsPresetId>(const Json& j) { return enum_from_json(j, kPhysicsPresetIdTable, "PhysicsPresetId"); }
template <> ParamSliderType from_json<ParamSliderType>(const Json& j) { return enum_from_json(j, kParamSliderTypeTable, "ParamSliderType"); }
template <> TemplateTier from_json<TemplateTier>(const Json& j) { return enum_from_json(j, kTemplateTierTable, "TemplateTier"); }
template <> TemplateFormat from_json<TemplateFormat>(const Json& j) { return enum_from_json(j, kTemplateFormatTable, "TemplateFormat"); }

Json to_json(const ParamSliderSchema& v) { return encode_ext(v, kParamSliderSchema); }
template <> ParamSliderSchema from_json<ParamSliderSchema>(const Json& j) { return decode_ext<ParamSliderSchema>(j, "ParamSliderSchema", kParamSliderSchema); }

Json to_json(const ShellMeta& v) { return encode_ext(v, kShellMetaSchema); }
template <> ShellMeta from_json<ShellMeta>(const Json& j) { return decode_ext<ShellMeta>(j, "ShellMeta", kShellMetaSchema); }

Json to_json(const ComponentDegradation& v) { return encode_ext(v, kComponentDegradationSchema); }
template <> ComponentDegradation from_json<ComponentDegradation>(const Json& j) { return decode_ext<ComponentDegradation>(j, "ComponentDegradation", kComponentDegradationSchema); }

Json to_json(const ComponentManifest& v) { return encode_ext(v, kComponentManifestSchema); }
template <> ComponentManifest from_json<ComponentManifest>(const Json& j) { return decode_ext<ComponentManifest>(j, "ComponentManifest", kComponentManifestSchema); }

Json to_json(const RecipeModes& v) { return encode_ext(v, kRecipeModesSchema); }
template <> RecipeModes from_json<RecipeModes>(const Json& j) { return decode_ext<RecipeModes>(j, "RecipeModes", kRecipeModesSchema); }

Json to_json(const RecipeScale& v) { return encode_ext(v, kRecipeScaleSchema); }
template <> RecipeScale from_json<RecipeScale>(const Json& j) { return decode_ext<RecipeScale>(j, "RecipeScale", kRecipeScaleSchema); }

Json to_json(const RecipeTypography& v) { return encode_ext(v, kRecipeTypographySchema); }
template <> RecipeTypography from_json<RecipeTypography>(const Json& j) { return decode_ext<RecipeTypography>(j, "RecipeTypography", kRecipeTypographySchema); }

Json to_json(const RecipeSpring& v) { return encode_ext(v, kRecipeSpringSchema); }
template <> RecipeSpring from_json<RecipeSpring>(const Json& j) { return decode_ext<RecipeSpring>(j, "RecipeSpring", kRecipeSpringSchema); }

Json to_json(const RecipeMotion& v) { return encode_ext(v, kRecipeMotionSchema); }
template <> RecipeMotion from_json<RecipeMotion>(const Json& j) { return decode_ext<RecipeMotion>(j, "RecipeMotion", kRecipeMotionSchema); }

Json to_json(const RecipeGuardrails& v) { return encode_ext(v, kRecipeGuardrailsSchema); }
template <> RecipeGuardrails from_json<RecipeGuardrails>(const Json& j) { return decode_ext<RecipeGuardrails>(j, "RecipeGuardrails", kRecipeGuardrailsSchema); }

Json to_json(const ArtDirectionRecipe& v) { return encode_ext(v, kArtDirectionRecipeSchema); }
template <> ArtDirectionRecipe from_json<ArtDirectionRecipe>(const Json& j) { return decode_ext<ArtDirectionRecipe>(j, "ArtDirectionRecipe", kArtDirectionRecipeSchema); }

Json to_json(const TemplateManifestEntry& v) { return encode_ext(v, kTemplateManifestEntrySchema); }
template <> TemplateManifestEntry from_json<TemplateManifestEntry>(const Json& j) { return decode_ext<TemplateManifestEntry>(j, "TemplateManifestEntry", kTemplateManifestEntrySchema); }

Json to_json(const TemplateManifest& v) { return encode_ext(v, kTemplateManifestSchema); }
template <> TemplateManifest from_json<TemplateManifest>(const Json& j) { return decode_ext<TemplateManifest>(j, "TemplateManifest", kTemplateManifestSchema); }

Json to_json(const RegistryCatalogSnapshot& v) { return encode_ext(v, kRegistryCatalogSnapshotSchema); }
template <> RegistryCatalogSnapshot from_json<RegistryCatalogSnapshot>(const Json& j) { return decode_ext<RegistryCatalogSnapshot>(j, "RegistryCatalogSnapshot", kRegistryCatalogSnapshotSchema); }

} // namespace kaiwu::contracts
