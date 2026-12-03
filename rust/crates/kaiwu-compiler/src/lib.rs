//! Kaiwu v3.6 registry assets, React source exports, and native single-file builds.

mod bundle;
pub mod catalog;
mod files;
pub mod installer;
pub mod scaffold;
mod shell_styles;
pub mod single_file;
pub mod source_collector;
pub mod templates;

use std::{io, path::PathBuf};

use serde::{Deserialize, Serialize};

pub use catalog::{CatalogLoader, RegistrySearchOutput};
pub use installer::{InstallOptions, install_components};
pub use scaffold::{ScaffoldOptions, compile_project_scaffold};
pub use single_file::{
    FontMode, SingleFileOptions, SingleFileOutput, build_single_file_html,
    normalize_artifact_contract,
};
pub use source_collector::collect_component_source_files;
pub use templates::{TemplateLoader, TemplatesListOutput};

#[derive(Debug, thiserror::Error)]
pub enum CompilerError {
    #[error("{path}: {source}")]
    Io {
        path: PathBuf,
        #[source]
        source: io::Error,
    },
    #[error("{path}: {source}")]
    Json {
        path: PathBuf,
        #[source]
        source: serde_json::Error,
    },
    #[error("invalid registry catalog: {0}")]
    Catalog(String),
    #[error("invalid template manifest: {0}")]
    TemplateManifest(String),
    #[error("unknown template project: {0}")]
    UnknownTemplate(String),
    #[error("unknown registry component: {0}")]
    UnknownComponent(String),
    #[error("unsafe compiler path: {0}")]
    UnsafePath(PathBuf),
    #[error("unresolved workspace import {specifier} in {path}")]
    WorkspaceImport { path: String, specifier: String },
    #[error("invalid contract: {0}")]
    InvalidContract(String),
    #[error("{0}")]
    Bundle(String),
    #[error(transparent)]
    Contract(#[from] kaiwu_contracts::ContractError),
    #[error(transparent)]
    Font(#[from] kaiwu_fonts::FontError),
    #[error(transparent)]
    Serialize(#[from] serde_json::Error),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ExportedFile {
    pub path: String,
    pub content: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtifactExportOutput {
    pub target: String,
    pub files: Vec<ExportedFile>,
    pub artifact_hash: String,
}
