use std::{
    collections::HashMap,
    env, fs, io,
    path::{Path, PathBuf},
    process::Command,
    sync::{Arc, LazyLock, Mutex, PoisonError},
};

use kaiwu_contracts::{ComponentManifest, SpatialTier, hash_canonical, sha256_hex};
use serde::Serialize;

use crate::{
    CatalogLoader, CompilerError,
    files::{
        ScratchDir, create_dir_all, io_error, read_source_tree, read_text, sorted_files,
        write_atomic,
    },
    source_collector::{collect_sources, component_name, declared_manifests},
};

const WEBGL_PATH: &str = "shared/webgl-singleton.ts";
const BUILD_ARGS: &[&str] = &[
    "entry.ts",
    "--bundle",
    "--format=iife",
    "--platform=browser",
    "--target=es2022",
    "--minify",
    "--jsx=automatic",
    "--define:process.env.NODE_ENV=\"production\"",
    "--alias:@kaiwu/registry=./registry-subset.ts",
    "--alias:@kaiwu/core-contracts=./core-contracts/src/index.ts",
];

type BundleSlot = Arc<Mutex<Option<Arc<str>>>>;

#[derive(Default)]
struct BundleCache {
    slots: Mutex<HashMap<(PathBuf, String), BundleSlot>>,
}

static BUNDLES: LazyLock<BundleCache> = LazyLock::new(BundleCache::default);

impl BundleCache {
    fn load(
        &self,
        directory: &Path,
        key: &str,
        build: impl FnOnce() -> Result<String, CompilerError>,
    ) -> Result<(Arc<str>, bool), CompilerError> {
        let directory =
            std::path::absolute(directory).map_err(|error| io_error(directory, error))?;
        let slot = self
            .slots
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .entry((directory.clone(), key.into()))
            .or_default()
            .clone();
        let mut cached = slot.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some(script) = cached.as_ref() {
            return Ok((Arc::clone(script), true));
        }

        let path = directory.join(format!("{key}.js"));
        let (script, from_cache) = match fs::read_to_string(&path) {
            Ok(script) if !script.trim().is_empty() => (script, true),
            Ok(_) => {
                return Err(CompilerError::Bundle(format!(
                    "empty bundle cache file {}",
                    path.display()
                )));
            }
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                let script = build()?;
                create_dir_all(&directory)?;
                write_atomic(&path, &script)?;
                (script, false)
            }
            Err(error) => return Err(io_error(&path, error)),
        };
        let script: Arc<str> = script.into();
        *cached = Some(Arc::clone(&script));
        Ok((script, from_cache))
    }
}

pub(crate) fn bundle(
    repo_root: &Path,
    catalog: &CatalogLoader,
    component_ids: &[String],
    cache_dir: Option<&Path>,
) -> Result<(Arc<str>, bool), CompilerError> {
    let files = bundle_sources(repo_root, catalog, component_ids)?;
    let lock_path = repo_root.join("pnpm-lock.yaml");
    let lock_digest = match fs::read(&lock_path) {
        Ok(bytes) => Some(sha256_hex(&bytes)),
        Err(error) if error.kind() == io::ErrorKind::NotFound => None,
        Err(error) => return Err(io_error(&lock_path, error)),
    };
    #[derive(Serialize)]
    struct BundleInputs<'a> {
        component_ids: &'a [String],
        build_args: &'a [&'a str],
        lock_digest: Option<String>,
        files: &'a [crate::ExportedFile],
    }
    let digest = hash_canonical(&BundleInputs {
        component_ids,
        build_args: BUILD_ARGS,
        lock_digest,
        files: &files,
    })?;
    let key = digest
        .strip_prefix("sha256:")
        .expect("canonical SHA-256 digest");
    let default = repo_root.join(".kaiwu-data/bundle-cache");
    BUNDLES.load(cache_dir.unwrap_or(&default), key, || {
        run_esbuild(repo_root, &files)
    })
}

fn bundle_sources(
    repo_root: &Path,
    catalog: &CatalogLoader,
    ids: &[String],
) -> Result<Vec<crate::ExportedFile>, CompilerError> {
    let manifests = declared_manifests(catalog, ids)?;
    let mut files = collect_sources(repo_root, catalog, &manifests)?.files;
    let webgl = files.contains_key(WEBGL_PATH)
        || manifests.iter().any(|entry| {
            matches!(
                entry.spatial_tier,
                SpatialTier::DomSynced3d | SpatialTier::ScrollStage3d
            )
        });
    if webgl && !files.contains_key(WEBGL_PATH) {
        files.insert(
            WEBGL_PATH.into(),
            read_text(&repo_root.join("packages/registry/src").join(WEBGL_PATH))?,
        );
    }
    files.insert(
        "registry-subset.ts".into(),
        registry_subset(catalog, &manifests, webgl)?,
    );

    let core = repo_root.join("packages/core-contracts");
    files.extend(read_source_tree(
        &core.join("src"),
        "core-contracts/src",
        |path| path.extension().is_some_and(|extension| extension == "ts"),
    )?);
    // Keep core-contracts' browser conditions for its private platform imports.
    files.insert(
        "core-contracts/package.json".into(),
        read_text(&core.join("package.json"))?,
    );
    files.insert(
        "core-contracts/policies/kaiwu-policies.json".into(),
        read_text(&core.join("policies/kaiwu-policies.json"))?,
    );

    let runtime = read_text(&repo_root.join("packages/compiler/src/runtime-entry.tsx"))?;
    let mount = "document.getElementById('kaiwu-app')";
    if !runtime.contains(mount) {
        return Err(CompilerError::Bundle(
            "runtime-entry.tsx no longer declares its kaiwu-app mount".into(),
        ));
    }
    files.insert(
        "runtime-entry.tsx".into(),
        runtime.replace(mount, "document.getElementById('root')"),
    );
    files.insert(
        "entry.ts".into(),
        "export * from './runtime-entry.js';\n".into(),
    );
    Ok(sorted_files(files))
}

fn registry_subset(
    catalog: &CatalogLoader,
    manifests: &[&ComponentManifest],
    webgl: bool,
) -> Result<String, CompilerError> {
    let mut imports = Vec::new();
    let mut entries = Vec::new();
    let mut shells = Vec::new();
    for manifest in manifests {
        let name = component_name(&manifest.slug);
        imports.push(format!(
            "import {{ {name} }} from './components/{}/{}';",
            manifest.slug, manifest.entry_file
        ));
        entries.push(format!(
            "  {}: {name},",
            serde_json::to_string(&manifest.id)?
        ));
        if catalog.is_self_contained_shell(&manifest.id) {
            shells.push(manifest.id.as_str());
        }
    }
    imports.push(
        if webgl {
            "export { getSharedWebGLManager } from './shared/webgl-singleton.ts';"
        } else {
            "export const getSharedWebGLManager = () => ({ getActiveContextCount: () => 0 });"
        }
        .into(),
    );
    Ok(format!(
        "{}\nexport const COMPONENT_EXPORTS = {{\n{}\n}};\nexport const SELF_CONTAINED_SHELL_IDS = new Set({});\n",
        imports.join("\n"),
        entries.join("\n"),
        serde_json::to_string(&shells)?
    ))
}

fn run_esbuild(repo_root: &Path, files: &[crate::ExportedFile]) -> Result<String, CompilerError> {
    let exe = find_esbuild(repo_root)?;
    let scratch = ScratchDir::new_in(&env::temp_dir())?;
    for file in files {
        let path = scratch.path().join(&file.path);
        create_dir_all(
            path.parent()
                .expect("bundle files are inside scratch directory"),
        )?;
        fs::write(&path, &file.content).map_err(|error| io_error(&path, error))?;
    }
    let modules = module_paths(repo_root)?;
    let mut command = Command::new(&exe);
    command
        .current_dir(scratch.path())
        .args(BUILD_ARGS)
        .env("NODE_PATH", &modules);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    let result = command.output().map_err(|error| io_error(&exe, error))?;
    if !result.status.success() {
        return Err(CompilerError::Bundle(format!(
            "{} exited with {}\n{}",
            exe.display(),
            result.status,
            String::from_utf8_lossy(&result.stderr).trim_end()
        )));
    }
    let output = String::from_utf8(result.stdout).map_err(|error| {
        CompilerError::Bundle(format!("esbuild emitted invalid UTF-8: {error}"))
    })?;
    if output.trim().is_empty() {
        return Err(CompilerError::Bundle(
            "esbuild emitted an empty IIFE".into(),
        ));
    }
    Ok(output)
}

fn module_paths(repo_root: &Path) -> Result<std::ffi::OsString, CompilerError> {
    let root = std::path::absolute(repo_root).map_err(|error| io_error(repo_root, error))?;
    let paths = dependency_roots(&root)
        .flat_map(|dir| {
            [
                dir.join("packages/compiler/node_modules"),
                dir.join("packages/registry/node_modules"),
                dir.join("packages/core-contracts/node_modules"),
                dir.join("node_modules"),
                dir.join("node_modules/.pnpm/node_modules"),
            ]
        })
        .filter(|path| path.is_dir());
    env::join_paths(paths).map_err(|error| {
        CompilerError::Bundle(format!("invalid native bundle module paths: {error}"))
    })
}

fn dependency_roots(repo_root: &Path) -> impl Iterator<Item = &Path> {
    std::iter::once(repo_root).chain(
        repo_root.ancestors().skip(1).filter(|path| {
            path.join("pnpm-lock.yaml").is_file() && path.join("node_modules").is_dir()
        }),
    )
}

fn find_esbuild(repo_root: &Path) -> Result<PathBuf, CompilerError> {
    if let Some(configured) = env::var_os("KAIWU_ESBUILD_PATH").filter(|path| !path.is_empty()) {
        let path = PathBuf::from(configured);
        if !path.is_file()
            || (cfg!(windows)
                && !path
                    .extension()
                    .is_some_and(|ext| ext.eq_ignore_ascii_case("exe")))
        {
            return Err(CompilerError::Bundle(format!(
                "KAIWU_ESBUILD_PATH must name a native executable: {}",
                path.display()
            )));
        }
        return crate::files::canonicalize(&path);
    }
    let exe = if cfg!(windows) {
        "esbuild.exe"
    } else {
        "esbuild"
    };
    for root in dependency_roots(repo_root) {
        let modules = root.join("node_modules");
        if let Some(path) = find_pnpm_esbuild(&modules, exe)? {
            return crate::files::canonicalize(&path);
        }
        if let Some(platform) = esbuild_platform() {
            let path = esbuild_package_binary(&modules, &platform, exe);
            if path.is_file() {
                return crate::files::canonicalize(&path);
            }
        }
    }
    if let Some(path) = env::var_os("PATH").and_then(|paths| {
        env::split_paths(&paths)
            .map(|dir| dir.join(exe))
            .find(|path| path.is_file())
    }) {
        return crate::files::canonicalize(&path);
    }
    Err(CompilerError::Bundle(format!(
        "native {exe} was not found in node_modules or PATH; set KAIWU_ESBUILD_PATH"
    )))
}

fn esbuild_platform() -> Option<String> {
    let os = match env::consts::OS {
        "windows" => "win32",
        "macos" => "darwin",
        "linux" => "linux",
        _ => return None,
    };
    let arch = match env::consts::ARCH {
        "x86_64" => "x64",
        "aarch64" => "arm64",
        "x86" => "ia32",
        _ => return None,
    };
    Some(format!("{os}-{arch}"))
}

fn esbuild_package_binary(modules: &Path, platform: &str, exe: &str) -> PathBuf {
    let package = modules.join("@esbuild").join(platform);
    if cfg!(windows) {
        package.join(exe)
    } else {
        package.join("bin").join(exe)
    }
}

fn find_pnpm_esbuild(modules: &Path, exe: &str) -> Result<Option<PathBuf>, CompilerError> {
    let Some(platform) = esbuild_platform() else {
        return Ok(None);
    };
    let store = modules.join(".pnpm");
    let entries = match fs::read_dir(&store) {
        Ok(entries) => entries,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(io_error(&store, error)),
    };
    let prefix = format!("@esbuild+{platform}@");
    let mut candidates = Vec::new();
    for entry in entries {
        let entry = entry.map_err(|error| io_error(&store, error))?;
        let name = entry.file_name();
        let Some(version) = name
            .to_str()
            .and_then(|name| name.strip_prefix(&prefix))
            .and_then(version_key)
        else {
            continue;
        };
        let path = esbuild_package_binary(&entry.path().join("node_modules"), &platform, exe);
        if path.is_file() {
            candidates.push((version, path));
        }
    }
    Ok(candidates.into_iter().max().map(|(_, path)| path))
}

fn version_key(version: &str) -> Option<([u32; 3], bool, String)> {
    let (prefix, suffix) = version.split_once('-').unwrap_or((version, ""));
    let mut numbers = prefix.split('.');
    let numeric = [
        numbers.next()?.parse().ok()?,
        numbers.next()?.parse().ok()?,
        numbers.next()?.parse().ok()?,
    ];
    Some((numeric, suffix.is_empty(), suffix.into()))
}

#[cfg(test)]
mod tests {
    use super::BundleCache;

    #[test]
    fn a_new_memory_cache_reads_the_existing_disk_bundle() {
        let directory = tempfile::tempdir().unwrap();
        let key = "fixture";
        let (cold, reused) = BundleCache::default()
            .load(directory.path(), key, || Ok("(()=>{})();".into()))
            .unwrap();
        assert!(!reused);
        let (disk, reused) = BundleCache::default()
            .load(directory.path(), key, || {
                panic!("disk hit should not build")
            })
            .unwrap();
        assert!(reused);
        assert_eq!(cold, disk);
    }
}
