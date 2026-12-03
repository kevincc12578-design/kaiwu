use std::{
    collections::{BTreeMap, BTreeSet},
    path::{Path, PathBuf},
};

use kaiwu_contracts::{ParamValue, RecipeId, hash_canonical};

use crate::{
    ArtifactExportOutput, CatalogLoader, CompilerError,
    files::{sorted_files, write_export},
    shell_styles::{recipe_css, recipe_default_mode},
    source_collector::{
        CollectedSources, collect_sources, component_name, declared_manifests, lookup,
    },
};

#[derive(Debug, Clone)]
pub struct InstallOptions {
    pub component_ids: Vec<String>,
    pub recipe_id: RecipeId,
    pub out_dir: Option<PathBuf>,
    /// Default props for the explicitly requested components in the generated barrel.
    pub param_overrides: Option<BTreeMap<String, ParamValue>>,
}

impl Default for InstallOptions {
    fn default() -> Self {
        Self {
            component_ids: Vec::new(),
            recipe_id: RecipeId::ProWorkbench,
            out_dir: None,
            param_overrides: None,
        }
    }
}

pub fn install_components(
    repo_root: &Path,
    catalog: &CatalogLoader,
    options: InstallOptions,
) -> Result<ArtifactExportOutput, CompilerError> {
    let mut installed = collect_installation(
        repo_root,
        catalog,
        &options.component_ids,
        options.param_overrides.as_ref(),
    )?;
    installed.files.insert(
        "styles/kaiwu-tokens.css".into(),
        recipe_css(
            catalog.recipe(options.recipe_id),
            recipe_default_mode(options.recipe_id),
            false,
        ),
    );
    let files = sorted_files(installed.files);
    let artifact_hash = hash_canonical(&files)?;
    if let Some(out_dir) = options.out_dir {
        write_export(&out_dir, &files)?;
    }
    Ok(ArtifactExportOutput {
        target: "react-source".into(),
        files,
        artifact_hash,
    })
}

pub(crate) fn collect_installation(
    repo_root: &Path,
    catalog: &CatalogLoader,
    component_ids: &[String],
    overrides: Option<&BTreeMap<String, ParamValue>>,
) -> Result<CollectedSources, CompilerError> {
    let manifests = declared_manifests(catalog, component_ids)?;
    let mut installed = collect_sources(repo_root, catalog, &manifests)?;
    let mut defaults = BTreeSet::new();
    let mut imports = Vec::new();
    let overrides = overrides
        .filter(|map| !map.is_empty())
        .map(serde_json::to_string)
        .transpose()?;
    if overrides.is_some() {
        for id in component_ids {
            defaults.insert(lookup(catalog, id)?.id.as_str());
        }
        if !defaults.is_empty() {
            imports.push("import { createElement, type ComponentProps } from 'react';".into());
        }
    }
    let mut exports = Vec::new();
    for manifest in manifests {
        let name = component_name(&manifest.slug);
        let source = format!("'./{}/index.js'", manifest.slug);
        if let Some(props) = overrides
            .as_ref()
            .filter(|_| defaults.contains(manifest.id.as_str()))
        {
            imports.push(format!(
                "import {{ {name} as {name}Source }} from {source};"
            ));
            exports.push(format!(
                "export function {name}(props: ComponentProps<typeof {name}Source>) {{\n  return createElement({name}Source, {{ ...({props}), ...props }});\n}}"
            ));
        } else {
            exports.push(format!("export {{ {name} }} from {source};"));
        }
    }
    exports.sort_unstable();
    imports.extend(exports);
    installed.files.insert(
        "components/index.ts".into(),
        format!("{}\n", imports.join("\n")),
    );
    Ok(installed)
}
