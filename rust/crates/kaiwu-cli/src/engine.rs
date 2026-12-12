use std::{
    collections::HashMap,
    fs,
    sync::{Arc, Mutex, OnceLock, Weak},
};

use kaiwu_compiler::{
    ArtifactExportOutput, CatalogLoader, InstallOptions, RegistrySearchOutput, install_components,
};
use kaiwu_contracts::{ArtDirectionRecipe, ComponentManifest, DomainId, RecipeId, SpatialTier};
use kaiwu_fonts::FontRegistry;
use kaiwu_kernel::{PatchCircuitBreaker, RevisionStore};
use tokio::sync::{Mutex as AsyncMutex, OwnedMutexGuard};

use crate::{
    config::EngineConfig,
    error::{EngineError, Result},
    templates::TemplateLibrary,
};

pub const DOMAINS: [DomainId; 6] = [
    DomainId::Uiux,
    DomainId::Web,
    DomainId::ThreeD,
    DomainId::Kit,
    DomainId::Visual,
    DomainId::Motion,
];

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Surface {
    Workbench,
    Mcp,
}

pub struct KaiwuEngine {
    pub config: EngineConfig,
    catalog: OnceLock<CatalogAssets>,
    fonts: OnceLock<Arc<FontRegistry>>,
    asset_init: Mutex<()>,
    templates: OnceLock<TemplateLibrary>,
    store: OnceLock<RevisionStore>,
    writers: Mutex<HashMap<String, Weak<AsyncMutex<()>>>>,
    pub circuits: Mutex<HashMap<String, PatchCircuitBreaker>>,
    control_origin: OnceLock<String>,
}

struct CatalogAssets {
    loader: CatalogLoader,
    count: usize,
    recipes: Vec<ArtDirectionRecipe>,
}

impl KaiwuEngine {
    pub fn new(config: EngineConfig) -> Self {
        Self {
            config,
            catalog: OnceLock::new(),
            fonts: OnceLock::new(),
            asset_init: Mutex::default(),
            templates: OnceLock::new(),
            store: OnceLock::new(),
            writers: Mutex::default(),
            circuits: Mutex::default(),
            control_origin: OnceLock::new(),
        }
    }

    pub fn catalog(&self) -> Result<&CatalogLoader> {
        Ok(&self.catalog_assets()?.loader)
    }

    fn catalog_assets(&self) -> Result<&CatalogAssets> {
        self.load_asset(&self.catalog, || {
            let loader = CatalogLoader::from_repo_root(&self.config.repo_root)?;
            let catalog = loader.search_registry(None, None, None);
            Ok(CatalogAssets {
                loader,
                count: catalog.components.len(),
                recipes: catalog.recipes,
            })
        })
    }

    pub fn fonts(&self) -> Result<&Arc<FontRegistry>> {
        self.load_asset(&self.fonts, || {
            let repo = &self.config.repo_root;
            let result = match FontRegistry::from_repo_root(repo) {
                Err(error @ kaiwu_fonts::FontError::PackageNotFound { .. }) => {
                    // Nested worktrees may share the dependency installation from the same lockfile.
                    let lock = fs::read(repo.join("pnpm-lock.yaml")).ok();
                    match repo.ancestors().skip(1).find(|root| {
                        root.join("node_modules").is_dir()
                            && lock.as_ref().is_some_and(|lock| {
                                fs::read(root.join("pnpm-lock.yaml"))
                                    .is_ok_and(|candidate| candidate == *lock)
                            })
                    }) {
                        Some(shared) => FontRegistry::from_repo_root(shared),
                        None => Err(error),
                    }
                }
                result => result,
            };
            result.map(Arc::new).map_err(EngineError::internal)
        })
    }

    fn load_asset<'a, T>(
        &self,
        slot: &'a OnceLock<T>,
        load: impl FnOnce() -> Result<T>,
    ) -> Result<&'a T> {
        if let Some(asset) = slot.get() {
            return Ok(asset);
        }
        let _init = self.asset_init.lock().expect("asset initialization mutex");
        if let Some(asset) = slot.get() {
            return Ok(asset);
        }
        let asset = load()?;
        Ok(slot.get_or_init(|| asset))
    }

    pub fn templates(&self) -> &TemplateLibrary {
        self.templates
            .get_or_init(|| TemplateLibrary::new(self.config.templates_root.clone()))
    }

    pub fn store(&self) -> &RevisionStore {
        self.store
            .get_or_init(|| RevisionStore::new(self.config.store_dir.clone()))
    }

    pub async fn project_writer(&self, id: &str) -> OwnedMutexGuard<()> {
        let mutex = {
            let mut writers = self
                .writers
                .lock()
                .unwrap_or_else(std::sync::PoisonError::into_inner);
            writers.retain(|_, weak| weak.strong_count() != 0);
            writers.get(id).and_then(Weak::upgrade).unwrap_or_else(|| {
                let mutex = Arc::new(AsyncMutex::new(()));
                writers.insert(id.into(), Arc::downgrade(&mutex));
                mutex
            })
        };
        mutex.lock_owned().await
    }

    pub fn set_control_origin(&self, origin: String) {
        let _ = self.control_origin.set(origin);
    }

    pub fn control_origin(&self) -> &str {
        self.control_origin
            .get()
            .map_or("http://127.0.0.1:4360", String::as_str)
    }

    pub fn registry(
        &self,
        category: Option<&str>,
        tier: Option<&str>,
        query: Option<&str>,
    ) -> Result<RegistrySearchOutput> {
        Ok(self.catalog()?.search_registry(category, tier, query))
    }

    pub fn component(&self, id: &str) -> Result<&ComponentManifest> {
        self.catalog()?.get_component(id).ok_or_else(|| {
            EngineError::new(
                http::StatusCode::NOT_FOUND,
                "COMPONENT_NOT_FOUND",
                format!("Component not found: {id}"),
            )
        })
    }

    pub fn recipe(&self, id: RecipeId) -> Result<ArtDirectionRecipe> {
        self.catalog_assets()?
            .recipes
            .iter()
            .find(|recipe| recipe.id == id)
            .cloned()
            .ok_or_else(|| EngineError::internal(format!("Missing recipe {id:?}")))
    }

    pub fn registry_count(&self) -> Result<usize> {
        Ok(self.catalog_assets()?.count)
    }

    pub fn install(&self, options: InstallOptions) -> Result<ArtifactExportOutput> {
        Ok(install_components(
            &self.config.repo_root,
            self.catalog()?,
            options,
        )?)
    }
}

pub fn component_recipe(manifest: &ComponentManifest) -> RecipeId {
    if manifest.spatial_tier == SpatialTier::DomSynced3d {
        RecipeId::TactileEditorial
    } else {
        RecipeId::ProWorkbench
    }
}
