use std::{
    collections::HashSet,
    path::{Path, PathBuf},
    sync::LazyLock,
};

use kaiwu_contracts::{
    BranchId, EUContractGraph, KAIWU_VERSION, SchemaVersion, TemplateFormat, TemplateManifest,
    TemplateManifestEntry, TemplateTier, is_valid_project_id, parse_canonical_json,
};
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};

use crate::{
    CompilerError,
    catalog::js_trim,
    files::{canonicalize, read_json, read_text},
};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TemplatesListOutput {
    pub version: String,
    pub total_count: usize,
    pub templates: Vec<TemplateManifestEntry>,
}

#[derive(Debug)]
pub struct TemplateLoader {
    root: PathBuf,
    manifest: TemplateManifest,
}

impl TemplateLoader {
    pub fn from_repo_root(repo_root: &Path) -> Result<Self, CompilerError> {
        let root = canonicalize(&repo_root.join("apps/workbench/templates/v34"))?;
        let mut manifest: TemplateManifest = read_json(&root.join("manifest.json"))?;
        if manifest.schema_version != SchemaVersion::V36
            || manifest.count != 32
            || manifest.count != manifest.templates.len()
        {
            return Err(CompilerError::TemplateManifest(
                "expected 32 entries for schema 3.6.0".into(),
            ));
        }
        let mut seen = HashSet::new();
        for entry in &manifest.templates {
            if !is_valid_project_id(&entry.project_id)
                || !seen.insert(&entry.project_id)
                || entry.sort_order == 0
                || [&entry.source_case, &entry.title, &entry.group]
                    .into_iter()
                    .any(String::is_empty)
            {
                return Err(CompilerError::TemplateManifest(format!(
                    "invalid or duplicate template {}",
                    entry.project_id
                )));
            }
        }
        manifest.templates.sort_by_key(|entry| entry.sort_order);
        Ok(Self { root, manifest })
    }

    pub fn list_templates(
        &self,
        format: Option<&str>,
        tier: Option<&str>,
        primary_branch: Option<&str>,
        query: Option<&str>,
    ) -> TemplatesListOutput {
        let format = format.filter(|value| !value.is_empty());
        let tier = tier.filter(|value| !value.is_empty());
        let primary_branch = primary_branch.filter(|value| !value.is_empty());
        let query = query.map_or_else(String::new, |value| js_trim(value).to_lowercase());
        let templates: Vec<_> = self
            .manifest
            .templates
            .iter()
            .filter(|entry| {
                format.is_none_or(|value| value == format_name(entry.format))
                    && tier.is_none_or(|value| value == tier_name(entry.tier))
                    && primary_branch.is_none_or(|value| value == branch_name(entry.primary_branch))
                    && (query.is_empty()
                        || [
                            &entry.project_id,
                            &entry.source_case,
                            &entry.title,
                            &entry.group,
                        ]
                        .iter()
                        .any(|value| value.to_lowercase().contains(&query)))
            })
            .cloned()
            .collect();
        TemplatesListOutput {
            version: KAIWU_VERSION.into(),
            total_count: templates.len(),
            templates,
        }
    }

    pub fn load_template_contract(
        &self,
        project_id: &str,
    ) -> Result<(TemplateManifestEntry, EUContractGraph, String), CompilerError> {
        let entry = self.entry(project_id)?;
        let raw = self.read_file(project_id, "contract.json")?;
        let graph: EUContractGraph = serde_json::from_value(parse_canonical_json(&raw)?)?;
        if graph.project_id != project_id {
            return Err(CompilerError::InvalidContract(format!(
                "template {project_id} declares project {}",
                graph.project_id
            )));
        }
        graph
            .validate()
            .map_err(|issues| CompilerError::InvalidContract(issues.join("\n")))?;
        Ok((entry.clone(), graph, raw))
    }

    pub fn load_template_html(&self, project_id: &str) -> Result<String, CompilerError> {
        self.read_file(project_id, "template.html")
    }

    pub fn load_template_witness_bundle(
        &self,
        project_id: &str,
    ) -> Result<Option<Value>, CompilerError> {
        let Some(name) = self
            .entry(project_id)?
            .witness_file
            .as_ref()
            .and_then(Option::as_deref)
            .filter(|name| !name.is_empty())
        else {
            return Ok(None);
        };
        static FILENAME: LazyLock<Regex> = LazyLock::new(|| {
            Regex::new(r"(?i)\A[a-z0-9_-][a-z0-9_.-]*\.json\z")
                .expect("valid witness filename pattern")
        });
        if !FILENAME.is_match(name) {
            return Err(CompilerError::UnsafePath(name.into()));
        }
        Ok(Some(parse_canonical_json(
            &self.read_file(project_id, name)?,
        )?))
    }

    pub fn compute_template_content_digest(
        &self,
        entry: &TemplateManifestEntry,
    ) -> Result<String, CompilerError> {
        let contract = self.read_file(&entry.project_id, "contract.json")?;
        let mut hash = Sha256::new();
        match entry.format {
            TemplateFormat::V36Dual => {
                hash.update(b"v36-dual\n");
                hash.update(contract);
            }
            TemplateFormat::LegacyHtml => {
                hash.update(contract);
                hash.update(b"\n");
                hash.update(self.load_template_html(&entry.project_id)?);
            }
        }
        Ok(format!("sha256:{}", hex::encode(hash.finalize())))
    }

    fn entry(&self, project_id: &str) -> Result<&TemplateManifestEntry, CompilerError> {
        if !is_valid_project_id(project_id) {
            return Err(CompilerError::UnsafePath(project_id.into()));
        }
        self.manifest
            .templates
            .iter()
            .find(|entry| entry.project_id == project_id)
            .ok_or_else(|| CompilerError::UnknownTemplate(project_id.into()))
    }

    fn read_file(&self, project_id: &str, name: &str) -> Result<String, CompilerError> {
        self.entry(project_id)?;
        let directory = self.root.join(project_id);
        let path = canonicalize(&directory.join(name))?;
        if !path.starts_with(&directory) {
            return Err(CompilerError::UnsafePath(path));
        }
        read_text(&path)
    }
}

fn format_name(format: TemplateFormat) -> &'static str {
    match format {
        TemplateFormat::LegacyHtml => "legacy-html",
        TemplateFormat::V36Dual => "v36-dual",
    }
}

fn tier_name(tier: TemplateTier) -> &'static str {
    match tier {
        TemplateTier::ChiefFlagship => "chief_flagship",
        TemplateTier::OriginalFlagship => "original_flagship",
        TemplateTier::ClassicFlagship => "classic_flagship",
        TemplateTier::Sample => "sample",
    }
}

fn branch_name(branch: BranchId) -> &'static str {
    match branch {
        BranchId::AppWorkbench => "APP_WORKBENCH",
        BranchId::NarrativeSite => "NARRATIVE_SITE",
        BranchId::Spatial3d => "SPATIAL_3D",
        BranchId::WidgetAsset => "WIDGET_ASSET",
    }
}
