use std::{
    env, fs, io,
    path::{Path, PathBuf},
};

use anyhow::{Context, Result};
use clap::Args;
use kaiwu_contracts::resolve_trust_root_dir;

const TEMPLATE_PATH: &str = "apps/workbench/templates/v34";

#[derive(Args, Default)]
pub struct Paths {
    #[arg(long, global = true)]
    pub repo_root: Option<PathBuf>,
    #[arg(long, global = true)]
    pub data_dir: Option<PathBuf>,
}

#[derive(Clone, Debug)]
pub struct EngineConfig {
    pub repo_root: PathBuf,
    pub templates_root: PathBuf,
    pub store_dir: PathBuf,
    pub trust_root_dir: PathBuf,
    pub bundle_cache_dir: PathBuf,
}

impl EngineConfig {
    pub fn resolve(paths: Paths, workbench: bool) -> Result<Self> {
        let repo_root = match paths.repo_root.or_else(|| env_path("KAIWU_REPO_ROOT")) {
            Some(path) => path,
            None => {
                let cwd = env::current_dir()?;
                cwd.ancestors()
                    .find(|path| path.join(TEMPLATE_PATH).is_dir())
                    .map_or(cwd.clone(), Path::to_path_buf)
            }
        };
        let repo_root = normalize_path(&repo_root).context("resolve repository root")?;
        let templates_root =
            env_path("KAIWU_TEMPLATES_ROOT").unwrap_or_else(|| repo_root.join(TEMPLATE_PATH));
        let data_override = paths.data_dir.or_else(|| env_path("KAIWU_DATA_DIR"));
        let store_dir = data_override.clone().unwrap_or_else(|| {
            repo_root.join(if workbench {
                ".kaiwu-data/workbench-store"
            } else {
                ".kaiwu-data/mcp-store"
            })
        });
        let store_dir = normalize_path(&store_dir).context("resolve data directory")?;
        let bundle_cache_dir = if data_override.is_some() && store_dir != shared_store(&repo_root)?
        {
            store_dir.join(".bundle-cache")
        } else {
            repo_root.join(".kaiwu-data/bundle-cache")
        };
        Ok(Self {
            repo_root,
            templates_root: normalize_path(&templates_root).context("resolve templates root")?,
            store_dir,
            trust_root_dir: normalize_path(&resolve_trust_root_dir(None))
                .context("resolve trust root")?,
            bundle_cache_dir,
        })
    }

    pub fn uses_shared_store(&self) -> Result<bool> {
        let is_temporary =
            normalize_path(&env::temp_dir()).is_ok_and(|temp| self.store_dir.starts_with(temp));
        Ok(!is_temporary && self.store_dir == shared_store(&self.repo_root)?)
    }
}

fn shared_store(repo_root: &Path) -> io::Result<PathBuf> {
    normalize_path(&repo_root.join(".kaiwu-data/mcp-store"))
}

pub fn env_path(name: &str) -> Option<PathBuf> {
    env::var_os(name)
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
}

pub fn env_port(override_port: Option<u16>, name: &str, default: u16) -> Result<u16> {
    if let Some(port) = override_port {
        return Ok(port);
    }
    match env::var(name) {
        Ok(value) if !value.is_empty() => value
            .parse()
            .with_context(|| format!("invalid port in {name}")),
        Ok(_) | Err(env::VarError::NotPresent) => Ok(default),
        Err(error) => Err(error).with_context(|| format!("invalid value for {name}")),
    }
}

fn normalize_path(path: &Path) -> io::Result<PathBuf> {
    let absolute = std::path::absolute(path)?;
    let mut ancestor = absolute.as_path();
    let mut suffix = Vec::new();
    let mut canonical = loop {
        match fs::canonicalize(ancestor) {
            Ok(path) => break path,
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                let (Some(parent), Some(name)) = (ancestor.parent(), ancestor.file_name()) else {
                    return Err(error);
                };
                suffix.push(name);
                ancestor = parent;
            }
            Err(error) => return Err(error),
        }
    };
    canonical.extend(suffix.into_iter().rev());
    #[cfg(windows)]
    if let Some(std::path::Component::Prefix(prefix)) = canonical.components().next()
        && matches!(prefix.kind(), std::path::Prefix::VerbatimDisk(_))
        && let Some(path) = canonical
            .to_str()
            .and_then(|path| path.strip_prefix(r"\\?\"))
    {
        return Ok(PathBuf::from(path));
    }
    Ok(canonical)
}
