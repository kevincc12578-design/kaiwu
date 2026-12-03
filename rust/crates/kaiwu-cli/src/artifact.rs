use std::collections::BTreeMap;

use http::StatusCode;
use kaiwu_compiler::{
    ArtifactExportOutput, ExportedFile, FontMode, InstallOptions, ScaffoldOptions,
    SingleFileOptions, build_single_file_html, compile_project_scaffold,
};
use kaiwu_contracts::{
    ComponentManifest, EUContractGraph, Mutability, ParamValue, TemplateFormat, hash_canonical,
    hash_canonical_value,
};
use kaiwu_fonts::{DEFAULT_FONT_STYLESHEET_PATH, KAIWU_FONTS_ANCHOR, inject_fonts_link};
use kaiwu_preview::{
    render_component_preview_html, render_component_preview_html_with_revision,
    render_contract_preview_html, render_legacy_template_html,
};
use kaiwu_server::RenderedPreview;
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::{
    engine::{KaiwuEngine, Surface, component_recipe},
    error::{EngineError, Result},
    prerender,
    project::Project,
};

pub struct Artifact {
    pub html: String,
    pub hash: String,
}

impl Artifact {
    fn into_export(self, name: &str) -> ArtifactExportOutput {
        ArtifactExportOutput {
            target: "single-file-html".into(),
            files: vec![ExportedFile {
                path: format!("{name}.standalone.html"),
                content: self.html,
            }],
            artifact_hash: self.hash,
        }
    }

    fn into_preview(self, revision: String) -> RenderedPreview {
        RenderedPreview {
            html: self.html,
            artifact_hash: self.hash,
            revision,
        }
    }
}

#[derive(Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
enum ExportTarget {
    ReactSource,
    SingleFileHtml,
}

#[derive(Clone, Copy, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum RenderMode {
    #[default]
    Csr,
    Prerender,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ExportRequest {
    project_id: Option<String>,
    component_id: Option<String>,
    param_overrides: Option<BTreeMap<String, ParamValue>>,
    target: ExportTarget,
    #[serde(default)]
    render_mode: RenderMode,
    #[serde(default)]
    font_mode: FontMode,
}

impl KaiwuEngine {
    fn dual_html(
        &self,
        contract: &EUContractGraph,
        css: Option<&str>,
        font_mode: FontMode,
        control_origin: Option<&str>,
    ) -> Result<Artifact> {
        // The compiler normalizes unbridged contracts for stable visual artifact identity.
        let artifact = build_single_file_html(
            &self.config.repo_root,
            self.catalog()?,
            self.fonts()?,
            contract,
            SingleFileOptions {
                font_mode,
                include_bridge: control_origin.is_some(),
                control_origin: control_origin.map(str::to_owned),
                scoped_patch_css: css.map(str::to_owned),
                bundle_cache_dir: Some(self.config.bundle_cache_dir.clone()),
            },
        )?;
        Ok(Artifact {
            html: artifact.html,
            hash: artifact.artifact_hash,
        })
    }

    pub fn standalone(
        &self,
        project: &Project,
        contract: &EUContractGraph,
        css: Option<&str>,
    ) -> Result<Artifact> {
        self.standalone_with_fonts(project, contract, css, FontMode::Inline)
    }

    fn standalone_with_fonts(
        &self,
        project: &Project,
        contract: &EUContractGraph,
        css: Option<&str>,
        font_mode: FontMode,
    ) -> Result<Artifact> {
        if self.effective_format(project, contract)? != TemplateFormat::LegacyHtml {
            return self.dual_html(contract, css, font_mode, None);
        }
        let entry = project.entry.as_ref().expect("legacy template entry");
        let mut html = self
            .templates()
            .html(entry)?
            .replace("<!-- KAIWU_V35_BRIDGE_SCRIPT -->", "");
        if let Some(css) = css {
            let rules = legacy_scopes(css, contract).replace('<', "\\3c ");
            insert_head(
                &mut html,
                &format!("<style id=\"kaiwu-patch-eu\">{rules}</style>\n"),
            );
        }
        html = match font_mode {
            FontMode::None => html.replace(KAIWU_FONTS_ANCHOR, ""),
            FontMode::Link => inject_fonts_link(&html, DEFAULT_FONT_STYLESHEET_PATH)
                .map_err(EngineError::internal)?,
            FontMode::Inline => {
                self.fonts()?
                    .inject_inline_fonts(&html, None)
                    .map_err(EngineError::internal)?
                    .0
            }
        };
        let hash = hash_canonical_value(&json!({"html": html, "projectId": contract.project_id,
            "revision": kaiwu_kernel::visual_contract_hash(contract)?, "standalone": true}));
        Ok(Artifact { html, hash })
    }

    pub fn preview_project(
        &self,
        project: &Project,
        contract: &EUContractGraph,
        css: Option<&str>,
        control_origin: &str,
        mode: Option<&str>,
    ) -> Result<Artifact> {
        let html = if let Some(entry) = &project.entry {
            match entry.format {
                TemplateFormat::V36Dual => {
                    let themed = mode.and_then(|mode| themed_contract(contract, mode));
                    return self.dual_html(
                        themed.as_ref().unwrap_or(contract),
                        css,
                        FontMode::Link,
                        Some(control_origin),
                    );
                }
                TemplateFormat::LegacyHtml => {
                    let css = css.map(|css| legacy_scopes(css, contract));
                    render_legacy_template_html(
                        &self.templates().html(entry)?,
                        &contract.revision,
                        control_origin,
                        css.as_deref(),
                        Some(self.fonts()?),
                    )
                    .map_err(EngineError::internal)?
                }
            }
        } else {
            render_contract_preview_html(
                &serde_json::to_value(contract)?,
                &serde_json::to_value(self.recipe(contract.recipe_id)?)?,
                control_origin,
                mode.unwrap_or(""),
                css,
            )
        };
        artifact(html)
    }

    pub async fn preview(
        &self,
        id: &str,
        mode: Option<&str>,
        control_origin: &str,
    ) -> Result<RenderedPreview> {
        if let Some(slug) = id
            .strip_prefix("comp-")
            .or_else(|| id.strip_prefix("component-"))
        {
            let component = self.component(slug)?;
            let recipe = serde_json::to_value(self.recipe(component_recipe(component))?)?;
            let html = render_component_preview_html(
                &serde_json::to_value(component)?,
                &recipe,
                control_origin,
                mode.unwrap_or(""),
                None,
            );
            return Ok(artifact(html)?.into_preview(format!("comp-{}", component.version)));
        }
        let _writer = self.project_writer(id).await;
        let project = self.resolve_project(id, Surface::Workbench)?;
        let contract = project.contract();
        let css = self.store().read_contract_scoped_css(contract)?;
        Ok(self
            .preview_project(&project, contract, css.as_deref(), control_origin, mode)?
            .into_preview(contract.revision.clone()))
    }

    pub async fn export(
        &self,
        input: ExportRequest,
        surface: Surface,
    ) -> Result<ArtifactExportOutput> {
        if let Some(id) = &input.component_id {
            let manifest = self.component(id)?;
            let recipe = component_recipe(manifest);
            return match input.target {
                ExportTarget::ReactSource => self.install(InstallOptions {
                    component_ids: vec![manifest.id.clone()],
                    recipe_id: recipe,
                    ..Default::default()
                }),
                ExportTarget::SingleFileHtml if surface == Surface::Workbench => {
                    let params = input
                        .param_overrides
                        .map(serde_json::to_value)
                        .transpose()?;
                    let html = render_component_preview_html_with_revision(
                        &serde_json::to_value(manifest)?,
                        &serde_json::to_value(self.recipe(recipe)?)?,
                        self.control_origin(),
                        "",
                        params.as_ref().and_then(serde_json::Value::as_object),
                        &manifest.version,
                    );
                    let files = vec![ExportedFile {
                        path: format!("{}.standalone.html", manifest.slug),
                        content: html,
                    }];
                    Ok(ArtifactExportOutput {
                        target: "single-file-html".into(),
                        artifact_hash: hash_canonical(&files)?,
                        files,
                    })
                }
                ExportTarget::SingleFileHtml => {
                    let contract = component_contract(manifest, input.param_overrides)?;
                    let output = self.dual_html(&contract, None, input.font_mode, None)?;
                    Ok(finish_export(output, input.render_mode)
                        .await?
                        .into_export(&manifest.slug))
                }
            };
        }
        let id = input.project_id.ok_or_else(|| {
            if surface == Surface::Workbench {
                EngineError::new(
                    StatusCode::BAD_REQUEST,
                    "INVALID_EXPORT_INPUT",
                    "Provide projectId or componentId.",
                )
            } else {
                EngineError::invalid("Provide projectId or componentId.")
            }
        })?;
        let _writer = self.project_writer(&id).await;
        let project = self.resolve_project(&id, surface)?;
        let contract = project.contract();
        let css = self.store().read_contract_scoped_css(contract)?;
        let dual = self.effective_format(&project, contract)? == TemplateFormat::V36Dual;
        let mut standalone = None;
        if surface == Surface::Workbench && dual {
            let blocked = || {
                EngineError::new(
                    StatusCode::FORBIDDEN,
                    "PRODUCTION_EXPORT_BLOCKED",
                    "The current artifact lacks verified production export permission.",
                )
            };
            let verified = self
                .project_proof(&project, None)
                .filter(|proof| {
                    proof
                        .witness
                        .permissions
                        .as_ref()
                        .is_some_and(|permissions| permissions.production_export)
                })
                .ok_or_else(blocked)?;
            let artifact = self.standalone(&project, contract, css.as_deref()).map_err(|error| {
                tracing::warn!(%error, "could not build the artifact for the production export check");
                blocked()
            })?;
            if verified.witness.artifact_hash != artifact.hash {
                return Err(blocked());
            }
            standalone = Some(artifact);
        }
        if input.target == ExportTarget::ReactSource {
            return Ok(compile_project_scaffold(
                &self.config.repo_root,
                self.catalog()?,
                contract,
                ScaffoldOptions {
                    scoped_patch_css: css,
                    ..Default::default()
                },
            )?);
        }
        let standalone = match standalone {
            Some(artifact) => artifact,
            None => {
                self.standalone_with_fonts(&project, contract, css.as_deref(), input.font_mode)?
            }
        };
        let standalone = if dual {
            finish_export(standalone, input.render_mode).await?
        } else {
            standalone
        };
        Ok(standalone.into_export(&id))
    }
}

async fn finish_export(output: Artifact, render_mode: RenderMode) -> Result<Artifact> {
    if render_mode == RenderMode::Csr {
        return Ok(output);
    }
    artifact(prerender::render(&output.html).await.map_err(|error| {
        EngineError::new(
            StatusCode::UNPROCESSABLE_ENTITY,
            "PRERENDER_FAILED",
            format!("{error:#}"),
        )
    })?)
}

fn artifact(html: String) -> Result<Artifact> {
    #[derive(Serialize)]
    struct DigestInput<'a> {
        target: &'static str,
        html: &'a str,
    }
    let hash = hash_canonical(&DigestInput {
        target: "single-file-html",
        html: &html,
    })?;
    Ok(Artifact { html, hash })
}

fn themed_contract(contract: &EUContractGraph, mode: &str) -> Option<EUContractGraph> {
    let mut contract = contract.clone();
    let component = contract
        .nodes
        .iter_mut()
        .find(|node| node.id == contract.root_id)?
        .component_ref
        .as_mut()?;
    component
        .param_overrides
        .insert("theme".into(), ParamValue::Text(mode.into()));
    Some(contract)
}

fn component_contract(
    manifest: &ComponentManifest,
    overrides: Option<BTreeMap<String, ParamValue>>,
) -> Result<EUContractGraph> {
    let root = format!("eu-comp-{}", manifest.slug);
    let mut params: BTreeMap<_, _> = manifest
        .controls
        .iter()
        .map(|control| (control.key.clone(), control.default_value.clone()))
        .collect();
    params.extend(overrides.unwrap_or_default());
    Ok(serde_json::from_value(json!({
        "schemaVersion": "3.6.0", "projectId": manifest.slug, "revision": manifest.version, "title": manifest.name,
        "activeDomains": ["uiux"], "primaryBranch": "WIDGET_ASSET", "recipeId": component_recipe(manifest), "rootId": root,
        "nodes": [{ "id": root, "name": manifest.name, "level": "L0", "parentId": null, "childrenIds": [],
            "role": manifest.default_eu_role, "nodeKind": "component", "templateSlot": null, "rendered": true, "mutable": "OPEN",
            "atomRefs": [], "assertions": [], "componentRef": { "registryId": manifest.id, "versionRange": manifest.version, "variant": "default", "paramOverrides": params },
            "epistemic": { "origin": "observed", "validation": "pending", "lineage": { "sourceRefs": [manifest.id], "parentRefs": [],
                "operatorRef": "kaiwu_artifact_export", "ruleRevRefs": [], "baseSnapshotRev": manifest.version } } }],
        "edges": [], "atoms": { "surface": {}, "typography": {}, "layout": {}, "motion": {}, "spatial3d": {}, "narrative": {}, "evidence": {} },
        "opaqueArtifactRefs": [], "unresolvedRegions": [], "assumptions": []
    }))?)
}

fn legacy_scopes(css: &str, contract: &EUContractGraph) -> String {
    let locked: Vec<_> = contract
        .nodes
        .iter()
        .filter(|node| node.mutable == Mutability::Locked)
        .map(|node| {
            let selector: String = node
                .id
                .chars()
                .map(|ch| {
                    if ch.is_ascii_alphanumeric() || matches!(ch, '_' | '-' | '.') {
                        ch.to_string()
                    } else {
                        format!("\\{:x} ", ch as u32)
                    }
                })
                .collect();
            format!("[data-eu-id=\"{selector}\"]")
        })
        .collect();
    let selectors = if locked.is_empty() {
        String::new()
    } else {
        format!(", {}", locked.join(", "))
    };
    let exclusion = "[data-eu-mutable=\"LOCKED\"]";
    css.split("@layer patch-eu {\n")
        .filter(|fragment| !fragment.is_empty())
        .map(|fragment| {
            let rules = fragment.trim_end().strip_suffix("\n}").unwrap_or(fragment);
            rules.replacen(
                &format!("{exclusion}) {{"),
                &format!("{exclusion}{selectors}) {{"),
                1,
            )
        })
        .collect::<Vec<_>>()
        .join("\n")
}

fn insert_head(html: &mut String, value: &str) {
    if let Some(index) = html
        .as_bytes()
        .windows(7)
        .position(|bytes| bytes.eq_ignore_ascii_case(b"</head>"))
    {
        html.insert_str(index, value);
    }
}
