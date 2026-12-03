use std::{collections::HashSet, fs, io, path::PathBuf};

use kaiwu_compiler::TemplatesListOutput;
use kaiwu_contracts::{
    EUContractGraph, KAIWU_VERSION, SchemaVersion, TemplateFormat, TemplateManifest,
    TemplateManifestEntry, WitnessBundle, is_valid_project_id, parse_canonical_json,
};
use serde::Serialize;
use sha2::{Digest, Sha256};

use crate::error::{EngineError, Result};

pub struct TemplateLibrary(PathBuf);

impl TemplateLibrary {
    pub fn new(root: PathBuf) -> Self {
        Self(root)
    }

    pub fn entries(&self) -> Result<Vec<TemplateManifestEntry>> {
        let raw = match fs::read_to_string(self.0.join("manifest.json")) {
            Ok(raw) => raw,
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(error) => return Err(error.into()),
        };
        let mut manifest: TemplateManifest = serde_json::from_value(parse_canonical_json(&raw)?)?;
        let mut ids = HashSet::new();
        if manifest.schema_version != SchemaVersion::V36
            || manifest.count != manifest.templates.len()
            || manifest.templates.iter().any(|entry| {
                !is_valid_project_id(&entry.project_id)
                    || !ids.insert(&entry.project_id)
                    || entry.sort_order == 0
                    || entry.title.is_empty()
                    || entry.group.is_empty()
                    || entry.source_case.is_empty()
            })
        {
            return Err(EngineError::internal("Inconsistent template manifest."));
        }
        manifest.templates.sort_by_key(|entry| entry.sort_order);
        Ok(manifest.templates)
    }

    pub fn list(
        &self,
        format: Option<&str>,
        tier: Option<&str>,
        branch: Option<&str>,
        query: Option<&str>,
    ) -> Result<TemplatesListOutput> {
        let query = query.map(|value| {
            value
                .trim_matches(|ch: char| ch == '\u{feff}' || (ch.is_whitespace() && ch != '\u{85}'))
                .to_lowercase()
        });
        let mut templates = self.entries()?;
        templates.retain(|entry| {
            matches_filter(format, entry.format)
                && matches_filter(tier, entry.tier)
                && matches_filter(branch, entry.primary_branch)
                && query.as_ref().is_none_or(|query| {
                    [
                        &entry.project_id,
                        &entry.title,
                        &entry.group,
                        &entry.source_case,
                    ]
                    .iter()
                    .any(|text| text.to_lowercase().contains(query))
                })
        });
        Ok(TemplatesListOutput {
            version: KAIWU_VERSION.into(),
            total_count: templates.len(),
            templates,
        })
    }

    pub fn contract(&self, entry: &TemplateManifestEntry) -> Result<(EUContractGraph, String)> {
        let raw = self.read(&entry.project_id, "contract.json")?;
        let contract: EUContractGraph = serde_json::from_value(parse_canonical_json(&raw)?)?;
        if contract.project_id != entry.project_id {
            return Err(EngineError::internal(format!(
                "Template {} declares project {}",
                entry.project_id, contract.project_id
            )));
        }
        contract
            .validate()
            .map_err(|issues| EngineError::internal(issues.join("\n")))?;
        let mut hash = Sha256::new();
        match entry.format {
            TemplateFormat::V36Dual => {
                hash.update(b"v36-dual\n");
                hash.update(raw);
            }
            TemplateFormat::LegacyHtml => {
                hash.update(raw);
                hash.update(b"\n");
                hash.update(self.html(entry)?);
            }
        }
        Ok((contract, format!("sha256:{}", hex::encode(hash.finalize()))))
    }

    pub fn html(&self, entry: &TemplateManifestEntry) -> Result<String> {
        self.read(&entry.project_id, "template.html")
    }

    pub fn witness(&self, entry: &TemplateManifestEntry) -> Result<Option<WitnessBundle>> {
        let Some(name) = entry.witness_file.as_ref().and_then(Option::as_deref) else {
            return Ok(None);
        };
        if name.is_empty() {
            return Ok(None);
        }
        if !name.to_ascii_lowercase().ends_with(".json")
            || !name.as_bytes()[0].is_ascii_alphanumeric()
                && !matches!(name.as_bytes()[0], b'_' | b'-')
            || !name
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.'))
        {
            return Err(EngineError::internal(
                "Expected a template-local Witness JSON filename.",
            ));
        }
        let raw = self.read(&entry.project_id, name)?;
        Ok(Some(serde_json::from_value(parse_canonical_json(&raw)?)?))
    }

    fn read(&self, id: &str, file: &str) -> Result<String> {
        let root = fs::canonicalize(&self.0)?;
        let project = root.join(id);
        let filename = fs::canonicalize(project.join(file))?;
        if !filename.starts_with(&project) || !filename.is_file() {
            return Err(EngineError::internal(format!(
                "Expected a regular file within the template: {}",
                filename.display()
            )));
        }
        Ok(fs::read_to_string(filename)?)
    }
}

fn matches_filter(filter: Option<&str>, value: impl Serialize) -> bool {
    filter.is_none_or(|expected| serde_json::to_value(value).is_ok_and(|value| value == expected))
}
