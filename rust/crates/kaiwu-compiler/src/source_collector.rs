use std::{
    collections::{BTreeSet, HashSet, VecDeque, btree_map::Entry},
    path::Path,
    sync::LazyLock,
};

use kaiwu_contracts::ComponentManifest;
use regex::{Captures, Regex};

use crate::{
    CatalogLoader, CompilerError, ExportedFile,
    files::{FileMap, check_relative, read_source_tree, read_text, sorted_files},
};

static MODULE_IMPORT: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"(?P<prefix>\b(?:from|import|@import)\s*|\b(?:import|require)\s*\(\s*)(?P<open>['"])(?P<specifier>[^'"\r\n]+)(?P<close>['"])"#)
        .expect("valid module specifier pattern")
});

static SEMANTIC_IMPORT: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"(?m)(^[ \t]*import\s+(?:type\s+\{\s*|\{\s*type\s+)SemanticContentPayload(?:\s+as\s+[\w$]+)?\s*,?\s*\}\s+from\s*)(['"])@kaiwu/core-contracts(['"])"#)
        .expect("valid semantic payload import pattern")
});

const SEMANTIC_PATH: &str = "lib/semantic-content-payload.ts";
const WEBGL_PATH: &str = "shared/webgl-singleton.ts";

pub fn collect_component_source_files(
    repo_root: &Path,
    catalog: &CatalogLoader,
    id_or_slug: &str,
) -> Result<Vec<ExportedFile>, CompilerError> {
    let root = lookup(catalog, id_or_slug)?;
    Ok(sorted_files(
        collect_sources(repo_root, catalog, &[root])?.files,
    ))
}

pub(crate) struct CollectedSources {
    pub files: FileMap,
    pub npm_dependencies: BTreeSet<String>,
}

pub(crate) fn lookup<'a>(
    catalog: &'a CatalogLoader,
    id_or_slug: &str,
) -> Result<&'a ComponentManifest, CompilerError> {
    catalog
        .get_component(id_or_slug)
        .ok_or_else(|| CompilerError::UnknownComponent(id_or_slug.into()))
}

pub(crate) fn declared_manifests<'a>(
    catalog: &'a CatalogLoader,
    component_ids: &[String],
) -> Result<Vec<&'a ComponentManifest>, CompilerError> {
    fn visit<'a>(
        catalog: &'a CatalogLoader,
        manifest: &'a ComponentManifest,
        visited: &mut HashSet<&'a str>,
        resolved: &mut Vec<&'a ComponentManifest>,
    ) -> Result<(), CompilerError> {
        if visited.insert(&manifest.id) {
            for dependency in &manifest.registry_dependencies {
                visit(catalog, lookup(catalog, dependency)?, visited, resolved)?;
            }
            resolved.push(manifest);
        }
        Ok(())
    }

    let mut visited = HashSet::new();
    let mut resolved = Vec::new();
    for id in component_ids {
        visit(catalog, lookup(catalog, id)?, &mut visited, &mut resolved)?;
    }
    Ok(resolved)
}

pub(crate) fn collect_sources(
    repo_root: &Path,
    catalog: &CatalogLoader,
    roots: &[&ComponentManifest],
) -> Result<CollectedSources, CompilerError> {
    let packages = repo_root.join("packages");
    let registry = packages.join("registry/src");
    let mut files = FileMap::new();
    let mut npm_dependencies = BTreeSet::from(["react".into(), "react-dom".into()]);
    let mut visited = HashSet::new();
    let mut components: VecDeque<_> = roots.iter().copied().collect();
    while let Some(manifest) = components.pop_front() {
        if !visited.insert(manifest.slug.as_str()) {
            continue;
        }
        let prefix = format!("components/{}", manifest.slug);
        let sources = read_source_tree(&registry.join(&prefix), &prefix, |path| {
            path.file_name().is_some_and(|name| name != "manifest.ts")
                && matches!(
                    path.extension().and_then(|ext| ext.to_str()),
                    Some("ts" | "tsx" | "css")
                )
        })?;
        let entry_path = format!("{prefix}/{}", manifest.entry_file);
        if !sources.contains_key(&entry_path) {
            return Err(CompilerError::Catalog(format!(
                "component {} has no source entry {entry_path}",
                manifest.id
            )));
        }
        for dependency in &manifest.registry_dependencies {
            components.push_back(lookup(catalog, dependency)?);
        }
        for (path, content) in &sources {
            for specifier in module_specifiers(content) {
                if let Some(slug) = resolve_relative(path, specifier)
                    .as_deref()
                    .and_then(|path| path.strip_prefix("components/"))
                    .and_then(|path| path.split('/').next())
                {
                    if let Some(sibling) = catalog
                        .get_component(slug)
                        .filter(|entry| entry.slug == slug)
                    {
                        components.push_back(sibling);
                    }
                }
            }
        }
        files.extend(sources);
        npm_dependencies.extend(manifest.dependencies.iter().cloned());
    }

    if !roots.is_empty() {
        files.insert(
            "shared/hooks.ts".into(),
            read_text(&registry.join("shared/hooks.ts"))?,
        );
    }
    let mut internal: VecDeque<_> = files
        .iter()
        .flat_map(|(path, content)| internal_imports(path, content))
        .collect();
    while let Some(path) = internal.pop_front() {
        if let Entry::Vacant(entry) = files.entry(path) {
            let path = entry.key();
            check_relative(path)?;
            let content = read_text(&registry.join(path))?;
            internal.extend(internal_imports(path, &content));
            entry.insert(content);
        }
    }

    if files
        .values()
        .any(|content| content.contains("webgl-singleton"))
    {
        files.insert(WEBGL_PATH.into(), read_text(&registry.join(WEBGL_PATH))?);
    }

    let mut engines = BTreeSet::new();
    let mut semantic = false;
    for (path, content) in &mut files {
        let rewritten = SEMANTIC_IMPORT.replace_all(content, |captures: &Captures<'_>| {
            semantic = true;
            format!(
                "{}{}{}{}",
                &captures[1],
                &captures[2],
                relative_js_import(path, SEMANTIC_PATH),
                &captures[3]
            )
        });
        *content = MODULE_IMPORT
            .replace_all(&rewritten, |captures: &Captures<'_>| {
                let engine = match &captures["specifier"] {
                    "@kaiwu/theme-engine" => "theme-engine",
                    "@kaiwu/layout-engine" => "layout-engine",
                    _ => return captures[0].to_owned(),
                };
                engines.insert(engine);
                format!(
                    "{}{}{}{}",
                    &captures["prefix"],
                    &captures["open"],
                    relative_js_import(path, &format!("engines/{engine}.ts")),
                    &captures["close"]
                )
            })
            .into_owned();
    }
    for engine in engines {
        files.insert(
            format!("engines/{engine}.ts"),
            read_text(&packages.join(engine).join("src/index.ts"))?,
        );
    }
    if semantic {
        files.insert(
            SEMANTIC_PATH.into(),
            read_text(&packages.join("core-contracts/src/semantic-content-payload.ts"))?,
        );
    }
    for (path, content) in &files {
        assert_no_workspace_imports(path, content)?;
    }
    if let Some(dependency) = npm_dependencies
        .iter()
        .find(|dep| dep.starts_with("@kaiwu/"))
    {
        return Err(CompilerError::WorkspaceImport {
            path: "component dependencies".into(),
            specifier: dependency.clone(),
        });
    }
    Ok(CollectedSources {
        files,
        npm_dependencies,
    })
}

pub(crate) fn assert_no_workspace_imports(path: &str, content: &str) -> Result<(), CompilerError> {
    if let Some(specifier) =
        module_specifiers(content).find(|specifier| specifier.starts_with("@kaiwu/"))
    {
        return Err(CompilerError::WorkspaceImport {
            path: path.into(),
            specifier: specifier.into(),
        });
    }
    Ok(())
}

fn module_specifiers(content: &str) -> impl Iterator<Item = &str> {
    MODULE_IMPORT.captures_iter(content).map(|captures| {
        captures
            .name("specifier")
            .expect("required capture")
            .as_str()
    })
}

fn internal_imports(path: &str, content: &str) -> Vec<String> {
    module_specifiers(content)
        .filter_map(|specifier| resolve_relative(path, specifier))
        .filter(|relative| relative.starts_with("internal/"))
        .map(|relative| {
            if relative.ends_with(".ts") {
                return relative;
            }
            format!("{}.ts", relative.strip_suffix(".js").unwrap_or(&relative))
        })
        .collect()
}

fn resolve_relative(path: &str, specifier: &str) -> Option<String> {
    if !specifier.starts_with("./") && !specifier.starts_with("../") {
        return None;
    }
    let mut parts: Vec<_> = path.rsplit_once('/')?.0.split('/').collect();
    for part in specifier.split('/') {
        match part {
            "." => (),
            ".." => {
                parts.pop()?;
            }
            _ => parts.push(part),
        }
    }
    Some(parts.join("/"))
}

fn relative_js_import(from: &str, to: &str) -> String {
    let mut source = from.split('/').peekable();
    let mut target = to.split('/').peekable();
    while source.peek().is_some() && source.peek() == target.peek() {
        source.next();
        target.next();
    }
    let up = source.count().saturating_sub(1);
    let mut path = if up == 0 {
        "./".into()
    } else {
        "../".repeat(up)
    };
    let target = target.collect::<Vec<_>>().join("/");
    path.push_str(
        target
            .strip_suffix(".ts")
            .expect("inline targets are TypeScript"),
    );
    path.push_str(".js");
    path
}

pub(crate) fn component_name(slug: &str) -> String {
    slug.split('-')
        .filter(|part| !part.is_empty())
        .map(|part| {
            let mut chars = part.chars();
            let first = chars.next().expect("nonempty slug segment");
            format!("{}{}", first.to_ascii_uppercase(), chars.as_str())
        })
        .collect()
}
