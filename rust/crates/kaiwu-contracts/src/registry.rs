use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::{
    AdmissionStatus, BranchId, Extensions, ParamValue, RecipeId, SchemaVersion, SpatialTier,
    present_nullable,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ComponentCategory {
    Primitives,
    #[serde(rename = "tactile-3d")]
    Tactile3d,
    NarrativeBlocks,
    ShellPatterns,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum PhysicsPresetId {
    Snappy,
    HeavyGlass,
    Silk,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ParamSliderType {
    Range,
    Boolean,
    Select,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParamSliderSchema {
    pub key: String,
    pub label: String,
    #[serde(rename = "type")]
    pub slider_type: ParamSliderType,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub step: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub options: Option<Vec<String>>,
    pub default_value: ParamValue,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unit: Option<String>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShellMeta {
    pub self_contained: bool,
    pub style_id: String,
    pub style_filename: String,
    pub layered: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub html_lang: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub html_attr_map: Option<BTreeMap<String, String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default_html_attrs: Option<BTreeMap<String, String>>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ComponentDegradation {
    pub reduced_motion: String,
    pub low_gpu: String,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ComponentManifest {
    pub id: String,
    pub slug: String,
    pub name: String,
    pub version: String,
    pub category: ComponentCategory,
    pub spatial_tier: SpatialTier,
    pub description: String,
    pub entry_file: String,
    pub dependencies: Vec<String>,
    pub registry_dependencies: Vec<String>,
    pub tokens_required: Vec<String>,
    pub controls: Vec<ParamSliderSchema>,
    pub physics_presets: BTreeMap<PhysicsPresetId, BTreeMap<String, ParamValue>>,
    pub degradation: ComponentDegradation,
    pub assertions: Vec<String>,
    pub default_eu_role: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub shell_meta: Option<ShellMeta>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct RecipeModes {
    pub light: BTreeMap<String, String>,
    pub dark: BTreeMap<String, String>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecipeTypography {
    pub display_family: String,
    pub body_family: String,
    pub mono_family: String,
    pub scale_px: RecipeScale,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct RecipeScale {
    pub display: f64,
    pub h1: f64,
    pub h2: f64,
    pub body: f64,
    pub caption: f64,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct RecipeSpring {
    pub stiffness: f64,
    pub damping: f64,
    pub mass: f64,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecipeMotion {
    pub default_preset: PhysicsPresetId,
    pub spring: RecipeSpring,
    pub duration_fast_ms: f64,
    pub duration_base_ms: f64,
    pub easing_standard: String,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecipeGuardrails {
    pub min_contrast_body: f64,
    pub max_elevation_levels: u64,
    pub border_opacity_max: f64,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtDirectionRecipe {
    pub id: RecipeId,
    pub name: String,
    pub description: String,
    pub modes: RecipeModes,
    pub typography: RecipeTypography,
    pub motion: RecipeMotion,
    pub guardrails: RecipeGuardrails,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TemplateTier {
    ChiefFlagship,
    OriginalFlagship,
    ClassicFlagship,
    Sample,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum TemplateFormat {
    LegacyHtml,
    V36Dual,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TemplateManifestEntry {
    pub project_id: String,
    pub source_case: String,
    pub title: String,
    pub group: String,
    pub tier: TemplateTier,
    pub sort_order: u64,
    pub format: TemplateFormat,
    pub primary_branch: BranchId,
    pub recipe_id: RecipeId,
    pub admission: AdmissionStatus,
    pub passed_rules: u64,
    pub total_rules: u64,
    pub eu_count: u64,
    pub token_count: u64,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present_nullable"
    )]
    pub witness_file: Option<Option<String>>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TemplateManifest {
    pub schema_version: SchemaVersion,
    pub count: usize,
    pub templates: Vec<TemplateManifestEntry>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RegistryCatalogSnapshot {
    pub schema_version: SchemaVersion,
    pub kaiwu_version: String,
    pub component_count: usize,
    pub recipe_count: usize,
    pub shell_style_count: usize,
    pub components: Vec<ComponentManifest>,
    pub recipes: BTreeMap<RecipeId, ArtDirectionRecipe>,
    pub shell_style_bundles: BTreeMap<String, String>,
    pub self_contained_shell_ids: Vec<String>,
    #[serde(flatten)]
    pub extensions: Extensions,
}
