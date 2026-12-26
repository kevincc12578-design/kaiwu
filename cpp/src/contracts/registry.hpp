#pragma once

#include "base/json.hpp"
#include "contracts/contract.hpp"
#include "contracts/epistemic.hpp"
#include "contracts/error.hpp"

#include <cstdint>
#include <map>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::contracts {

enum class ComponentCategory {
    Primitives,
    Tactile3d,
    NarrativeBlocks,
    ShellPatterns,
};

enum class PhysicsPresetId {
    Snappy,
    HeavyGlass,
    Silk,
};

enum class ParamSliderType {
    Range,
    Boolean,
    Select,
};

enum class TemplateTier {
    ChiefFlagship,
    OriginalFlagship,
    ClassicFlagship,
    Sample,
};

enum class TemplateFormat {
    LegacyHtml,
    V36Dual,
};

std::string_view to_string(ComponentCategory v);
std::string_view to_string(PhysicsPresetId v);
std::string_view to_string(ParamSliderType v);
std::string_view to_string(TemplateTier v);
std::string_view to_string(TemplateFormat v);

kaiwu::base::Json to_json(ComponentCategory v);
kaiwu::base::Json to_json(PhysicsPresetId v);
kaiwu::base::Json to_json(ParamSliderType v);
kaiwu::base::Json to_json(TemplateTier v);
kaiwu::base::Json to_json(TemplateFormat v);

template <> ComponentCategory from_json<ComponentCategory>(const kaiwu::base::Json& j);
template <> PhysicsPresetId from_json<PhysicsPresetId>(const kaiwu::base::Json& j);
template <> ParamSliderType from_json<ParamSliderType>(const kaiwu::base::Json& j);
template <> TemplateTier from_json<TemplateTier>(const kaiwu::base::Json& j);
template <> TemplateFormat from_json<TemplateFormat>(const kaiwu::base::Json& j);

struct ParamSliderSchema {
    std::string key;
    std::string label;
    ParamSliderType slider_type = ParamSliderType::Range;
    std::optional<double> min;
    std::optional<double> max;
    std::optional<double> step;
    std::optional<std::vector<std::string>> options;
    ParamValue default_value;
    std::optional<std::string> unit;
    Extensions extensions;

    bool operator==(const ParamSliderSchema& other) const = default;
};

struct ShellMeta {
    bool self_contained = false;
    std::string style_id;
    std::string style_filename;
    bool layered = false;
    std::optional<std::string> html_lang;
    std::optional<std::map<std::string, std::string>> html_attr_map;
    std::optional<std::map<std::string, std::string>> default_html_attrs;
    Extensions extensions;

    bool operator==(const ShellMeta& other) const = default;
};

struct ComponentDegradation {
    std::string reduced_motion;
    std::string low_gpu;
    Extensions extensions;

    bool operator==(const ComponentDegradation& other) const = default;
};

struct ComponentManifest {
    std::string id;
    std::string slug;
    std::string name;
    std::string version;
    ComponentCategory category = ComponentCategory::Primitives;
    SpatialTier spatial_tier = SpatialTier::TwoD;
    std::string description;
    std::string entry_file;
    std::vector<std::string> dependencies;
    std::vector<std::string> registry_dependencies;
    std::vector<std::string> tokens_required;
    std::vector<ParamSliderSchema> controls;
    std::map<PhysicsPresetId, std::map<std::string, ParamValue>> physics_presets;
    ComponentDegradation degradation;
    std::vector<std::string> assertions;
    std::string default_eu_role;
    std::optional<ShellMeta> shell_meta;
    Extensions extensions;

    bool operator==(const ComponentManifest& other) const = default;
};

struct RecipeModes {
    std::map<std::string, std::string> light;
    std::map<std::string, std::string> dark;
    Extensions extensions;

    bool operator==(const RecipeModes& other) const = default;
};

struct RecipeScale {
    double display = 0.0;
    double h1 = 0.0;
    double h2 = 0.0;
    double body = 0.0;
    double caption = 0.0;
    Extensions extensions;

    bool operator==(const RecipeScale& other) const = default;
};

struct RecipeTypography {
    std::string display_family;
    std::string body_family;
    std::string mono_family;
    RecipeScale scale_px;
    Extensions extensions;

    bool operator==(const RecipeTypography& other) const = default;
};

struct RecipeSpring {
    double stiffness = 0.0;
    double damping = 0.0;
    double mass = 0.0;
    Extensions extensions;

    bool operator==(const RecipeSpring& other) const = default;
};

struct RecipeMotion {
    PhysicsPresetId default_preset = PhysicsPresetId::Snappy;
    RecipeSpring spring;
    double duration_fast_ms = 0.0;
    double duration_base_ms = 0.0;
    std::string easing_standard;
    Extensions extensions;

    bool operator==(const RecipeMotion& other) const = default;
};

struct RecipeGuardrails {
    double min_contrast_body = 0.0;
    uint64_t max_elevation_levels = 0;
    double border_opacity_max = 0.0;
    Extensions extensions;

    bool operator==(const RecipeGuardrails& other) const = default;
};

struct ArtDirectionRecipe {
    RecipeId id = RecipeId::ProWorkbench;
    std::string name;
    std::string description;
    RecipeModes modes;
    RecipeTypography typography;
    RecipeMotion motion;
    RecipeGuardrails guardrails;
    Extensions extensions;

    bool operator==(const ArtDirectionRecipe& other) const = default;
};

struct TemplateManifestEntry {
    std::string project_id;
    std::string source_case;
    std::string title;
    std::string group;
    TemplateTier tier = TemplateTier::Sample;
    uint64_t sort_order = 0;
    TemplateFormat format = TemplateFormat::LegacyHtml;
    BranchId primary_branch = BranchId::AppWorkbench;
    RecipeId recipe_id = RecipeId::ProWorkbench;
    AdmissionStatus admission = AdmissionStatus::Blocked;
    uint64_t passed_rules = 0;
    uint64_t total_rules = 0;
    uint64_t eu_count = 0;
    uint64_t token_count = 0;
    OptionalNullable<std::string> witness_file;
    Extensions extensions;

    bool operator==(const TemplateManifestEntry& other) const = default;
};

struct TemplateManifest {
    SchemaVersion schema_version = SchemaVersion::V36;
    size_t count = 0;
    std::vector<TemplateManifestEntry> templates;
    Extensions extensions;

    bool operator==(const TemplateManifest& other) const = default;
};

struct RegistryCatalogSnapshot {
    SchemaVersion schema_version = SchemaVersion::V36;
    std::string kaiwu_version;
    size_t component_count = 0;
    size_t recipe_count = 0;
    size_t shell_style_count = 0;
    std::vector<ComponentManifest> components;
    std::map<RecipeId, ArtDirectionRecipe> recipes;
    std::map<std::string, std::string> shell_style_bundles;
    std::vector<std::string> self_contained_shell_ids;
    Extensions extensions;

    bool operator==(const RegistryCatalogSnapshot& other) const = default;
};

kaiwu::base::Json to_json(const ParamSliderSchema& v);
kaiwu::base::Json to_json(const ShellMeta& v);
kaiwu::base::Json to_json(const ComponentDegradation& v);
kaiwu::base::Json to_json(const ComponentManifest& v);
kaiwu::base::Json to_json(const RecipeModes& v);
kaiwu::base::Json to_json(const RecipeScale& v);
kaiwu::base::Json to_json(const RecipeTypography& v);
kaiwu::base::Json to_json(const RecipeSpring& v);
kaiwu::base::Json to_json(const RecipeMotion& v);
kaiwu::base::Json to_json(const RecipeGuardrails& v);
kaiwu::base::Json to_json(const ArtDirectionRecipe& v);
kaiwu::base::Json to_json(const TemplateManifestEntry& v);
kaiwu::base::Json to_json(const TemplateManifest& v);
kaiwu::base::Json to_json(const RegistryCatalogSnapshot& v);

template <> ParamSliderSchema from_json<ParamSliderSchema>(const kaiwu::base::Json& j);
template <> ShellMeta from_json<ShellMeta>(const kaiwu::base::Json& j);
template <> ComponentDegradation from_json<ComponentDegradation>(const kaiwu::base::Json& j);
template <> ComponentManifest from_json<ComponentManifest>(const kaiwu::base::Json& j);
template <> RecipeModes from_json<RecipeModes>(const kaiwu::base::Json& j);
template <> RecipeScale from_json<RecipeScale>(const kaiwu::base::Json& j);
template <> RecipeTypography from_json<RecipeTypography>(const kaiwu::base::Json& j);
template <> RecipeSpring from_json<RecipeSpring>(const kaiwu::base::Json& j);
template <> RecipeMotion from_json<RecipeMotion>(const kaiwu::base::Json& j);
template <> RecipeGuardrails from_json<RecipeGuardrails>(const kaiwu::base::Json& j);
template <> ArtDirectionRecipe from_json<ArtDirectionRecipe>(const kaiwu::base::Json& j);
template <> TemplateManifestEntry from_json<TemplateManifestEntry>(const kaiwu::base::Json& j);
template <> TemplateManifest from_json<TemplateManifest>(const kaiwu::base::Json& j);
template <> RegistryCatalogSnapshot from_json<RegistryCatalogSnapshot>(const kaiwu::base::Json& j);

} // namespace kaiwu::contracts
