use std::{collections::HashSet, path::Path};

use kaiwu_contracts::{
    ArtDirectionRecipe, ComponentCategory, ComponentManifest, RecipeId, RegistryCatalogSnapshot,
    SchemaVersion, SpatialTier,
};
use serde::{Deserialize, Serialize};

use crate::{CompilerError, files::read_json};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct RegistrySearchOutput {
    pub components: Vec<ComponentManifest>,
    pub recipes: Vec<ArtDirectionRecipe>,
}

#[derive(Debug)]
pub struct CatalogLoader {
    snapshot: RegistryCatalogSnapshot,
}

impl CatalogLoader {
    pub fn from_repo_root(repo_root: &Path) -> Result<Self, CompilerError> {
        let snapshot: RegistryCatalogSnapshot =
            read_json(&repo_root.join("rust/assets/registry-catalog.json"))?;
        let ids: HashSet<_> = snapshot.components.iter().map(|entry| &entry.id).collect();
        let slugs: HashSet<_> = snapshot
            .components
            .iter()
            .map(|entry| &entry.slug)
            .collect();
        if snapshot.schema_version != SchemaVersion::V36
            || snapshot.component_count != 68
            || snapshot.recipe_count != 2
            || snapshot.shell_style_count != 31
            || snapshot.components.len() != snapshot.component_count
            || ids.len() != snapshot.component_count
            || slugs.len() != snapshot.component_count
            || snapshot.recipes.len() != snapshot.recipe_count
            || snapshot.shell_style_bundles.len() != snapshot.shell_style_count
        {
            return Err(CompilerError::Catalog(
                "expected schema 3.6.0 with 68 unique components, 2 recipes, and 31 shell styles"
                    .into(),
            ));
        }
        for id in [RecipeId::ProWorkbench, RecipeId::TactileEditorial] {
            if snapshot
                .recipes
                .get(&id)
                .is_none_or(|recipe| recipe.id != id)
            {
                return Err(CompilerError::Catalog(format!("missing recipe {id:?}")));
            }
        }
        Ok(Self { snapshot })
    }

    pub fn search_registry(
        &self,
        category: Option<&str>,
        spatial_tier: Option<&str>,
        query: Option<&str>,
    ) -> RegistrySearchOutput {
        let category = category.filter(|value| !value.is_empty());
        let spatial_tier = spatial_tier.filter(|value| !value.is_empty());
        let query = query.map_or_else(String::new, |value| js_trim(value).to_lowercase());
        let components = self
            .snapshot
            .components
            .iter()
            .filter(|item| {
                let category_name = category_name(item.category);
                category.is_none_or(|value| value == category_name)
                    && spatial_tier
                        .is_none_or(|value| value == spatial_tier_name(item.spatial_tier))
                    && (query.is_empty()
                        || format!(
                            "{} {} {} {} {} {}",
                            item.id,
                            item.slug,
                            item.name,
                            item.description,
                            category_name,
                            item.default_eu_role
                        )
                        .to_lowercase()
                        .contains(&query))
            })
            .cloned()
            .collect();
        RegistrySearchOutput {
            components,
            recipes: self.snapshot.recipes.values().cloned().collect(),
        }
    }

    pub fn get_component(&self, id_or_slug: &str) -> Option<&ComponentManifest> {
        let value = js_trim(id_or_slug);
        self.snapshot.components.iter().find(|entry| {
            entry.id == value
                || entry.slug == value
                || entry.id.strip_prefix("@kaiwu/") == Some(value)
        })
    }

    pub fn get_shell_style(&self, id: &str) -> Option<&str> {
        let manifest = self.get_component(id)?;
        manifest.shell_meta.as_ref()?;
        self.snapshot
            .shell_style_bundles
            .get(&manifest.id)
            .map(String::as_str)
    }

    pub fn is_self_contained_shell(&self, id: &str) -> bool {
        self.get_component(id)
            .is_some_and(|entry| self.snapshot.self_contained_shell_ids.contains(&entry.id))
    }

    pub(crate) fn recipe(&self, id: RecipeId) -> &ArtDirectionRecipe {
        &self.snapshot.recipes[&id]
    }
}

// ECMAScript's trim set is WhiteSpace plus LineTerminator.
pub(crate) fn js_trim(value: &str) -> &str {
    value.trim_matches(|ch| {
        matches!(ch, '\u{0009}'..='\u{000d}' | ' ' | '\u{00a0}' | '\u{1680}'
            | '\u{2000}'..='\u{200a}' | '\u{2028}' | '\u{2029}' | '\u{202f}'
            | '\u{205f}' | '\u{3000}' | '\u{feff}')
    })
}

fn category_name(category: ComponentCategory) -> &'static str {
    match category {
        ComponentCategory::Primitives => "primitives",
        ComponentCategory::Tactile3d => "tactile-3d",
        ComponentCategory::NarrativeBlocks => "narrative-blocks",
        ComponentCategory::ShellPatterns => "shell-patterns",
    }
}

fn spatial_tier_name(tier: SpatialTier) -> &'static str {
    match tier {
        SpatialTier::TwoD => "2D",
        SpatialTier::Css3d => "CSS_3D",
        SpatialTier::DomSynced3d => "DOM_SYNCED_3D",
        SpatialTier::ScrollStage3d => "SCROLL_STAGE_3D",
    }
}
