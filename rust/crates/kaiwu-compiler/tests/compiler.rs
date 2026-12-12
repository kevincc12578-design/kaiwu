use std::{collections::BTreeMap, fs, path::Path, sync::LazyLock};

use kaiwu_compiler::{
    CatalogLoader, FontMode, InstallOptions, ScaffoldOptions, SingleFileOptions, TemplateLoader,
    build_single_file_html, collect_component_source_files, compile_project_scaffold,
    install_components, normalize_artifact_contract,
};
use kaiwu_contracts::{ParamValue, RecipeId, TemplateFormat, hash_canonical};
use kaiwu_fonts::FontRegistry;
use regex::Regex;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};

fn repo_root() -> &'static Path {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .ancestors()
        .nth(3)
        .unwrap()
}

fn template_digest(bytes: &[u8]) -> String {
    format!("sha256:{:x}", Sha256::digest(bytes))
}

#[test]
fn searches_the_frozen_catalog_with_wire_filters() {
    let catalog = CatalogLoader::from_repo_root(repo_root()).unwrap();
    let all = catalog.search_registry(None, None, None);
    assert_eq!(all.components.len(), 68);
    assert_eq!(all.recipes.len(), 2);
    assert_eq!(all.recipes[0].id, RecipeId::ProWorkbench);
    assert_eq!(all.recipes[1].id, RecipeId::TactileEditorial);
    assert_eq!(
        all.components
            .iter()
            .filter(|entry| catalog.get_shell_style(&entry.id).is_some())
            .count(),
        31
    );
    let matches = catalog.search_registry(Some("primitives"), Some("2D"), Some("  EXACT GLYPH  "));
    assert_eq!(matches.components.len(), 1);
    assert_eq!(matches.components[0].id, "@kaiwu/exact-glyph-reel");
    assert!(
        catalog
            .search_registry(Some("Primitives"), None, None)
            .components
            .is_empty()
    );
    assert_eq!(
        catalog.get_component(" defined-aurora-stage ").unwrap().id,
        "@kaiwu/defined-aurora-stage"
    );
    assert!(catalog.is_self_contained_shell("defined-aurora-stage"));
}

#[test]
fn loads_all_template_sources_and_hashes_the_original_bytes() {
    let root = repo_root();
    let loader = TemplateLoader::from_repo_root(root).unwrap();
    let all = loader.list_templates(None, None, None, None);
    assert_eq!(all.total_count, 31);
    assert_eq!(all.templates[0].project_id, "v34-defined-aurora");
    assert!(
        all.templates
            .windows(2)
            .all(|pair| pair[0].sort_order < pair[1].sort_order)
    );
    let matches = loader.list_templates(
        Some("v36-dual"),
        Some("chief_flagship"),
        Some("NARRATIVE_SITE"),
        Some("  AURORA  "),
    );
    assert_eq!(matches.templates[0].project_id, "v34-defined-aurora");
    assert_eq!(matches.total_count, 1);
    assert!(loader.load_template_html("../v34-defined-aurora").is_err());
    assert!(loader.load_template_contract("missing-project").is_err());

    for entry in all.templates {
        let (_, graph, raw) = loader.load_template_contract(&entry.project_id).unwrap();
        assert_eq!(graph.project_id, entry.project_id);
        let directory = root
            .join("apps/workbench/templates/v34")
            .join(&entry.project_id);
        assert_eq!(
            raw.as_bytes(),
            fs::read(directory.join("contract.json")).unwrap()
        );
        let html = loader.load_template_html(&entry.project_id).unwrap();
        assert_eq!(
            html.as_bytes(),
            fs::read(directory.join("template.html")).unwrap()
        );
        assert_eq!(
            loader
                .load_template_witness_bundle(&entry.project_id)
                .unwrap()
                .unwrap()["contract"]["projectId"],
            entry.project_id
        );
        assert_eq!(
            loader.compute_template_content_digest(&entry).unwrap(),
            template_digest(format!("v36-dual\n{raw}").as_bytes())
        );

        // The frozen manifest is dual-track. Exercise the legacy byte formula against its real HTML.
        let legacy = kaiwu_contracts::TemplateManifestEntry {
            format: TemplateFormat::LegacyHtml,
            ..entry
        };
        assert_eq!(
            loader.compute_template_content_digest(&legacy).unwrap(),
            template_digest(format!("{raw}\n{html}").as_bytes())
        );
    }
}

#[test]
fn installs_the_primitive_with_overrides_and_hashes_the_files_written() {
    let root = repo_root();
    let catalog = CatalogLoader::from_repo_root(root).unwrap();
    let temp = tempfile::tempdir().unwrap();
    let result = install_components(
        root,
        &catalog,
        InstallOptions {
            component_ids: vec!["@kaiwu/exact-glyph-reel".into()],
            recipe_id: RecipeId::ProWorkbench,
            out_dir: Some(temp.path().to_owned()),
            param_overrides: Some(BTreeMap::from([(
                "value".into(),
                ParamValue::Text("KAIWU".into()),
            )])),
        },
    )
    .unwrap();
    assert_eq!(result.artifact_hash, hash_canonical(&result.files).unwrap());
    assert!(
        result
            .files
            .iter()
            .any(|file| file.path == "components/exact-glyph-reel/index.tsx")
    );
    assert!(
        result
            .files
            .iter()
            .any(|file| file.path == "components/index.ts"
                && file.content.contains(r#""value":"KAIWU""#))
    );
    for file in &result.files {
        assert_eq!(
            fs::read_to_string(temp.path().join(&file.path)).unwrap(),
            file.content
        );
    }
    assert_exportable(&result.files);
}

fn assert_exportable(files: &[kaiwu_compiler::ExportedFile]) {
    static WORKSPACE_IMPORT: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r#"(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)['"]@kaiwu/"#).unwrap());
    for file in files {
        assert!(!file.path.ends_with("/manifest.ts"), "{}", file.path);
        assert!(!WORKSPACE_IMPORT.is_match(&file.content), "{}", file.path);
    }
}

#[test]
fn closes_all_component_dependency_graphs_and_localizes_runtime_engines() {
    let root = repo_root();
    let catalog = CatalogLoader::from_repo_root(root).unwrap();
    for entry in catalog.search_registry(None, None, None).components {
        let files = collect_component_source_files(root, &catalog, &entry.id).unwrap();
        assert_exportable(&files);
        assert!(
            files
                .iter()
                .any(|file| file.path == format!("components/{}/{}", entry.slug, entry.entry_file))
        );
    }
    let files = collect_component_source_files(root, &catalog, "amie-collab-workspace").unwrap();
    for expected in [
        "components/refractive-glass-dock/index.tsx",
        "components/exact-glyph-reel/index.tsx",
        "shared/hooks.ts",
        "engines/layout-engine.ts",
        "engines/theme-engine.ts",
        "lib/semantic-content-payload.ts",
    ] {
        assert!(files.iter().any(|file| file.path == expected), "{expected}");
    }
    let index = files
        .iter()
        .find(|file| file.path == "components/amie-collab-workspace/index.tsx")
        .unwrap();
    assert!(
        index
            .content
            .contains("from '../../engines/layout-engine.js'")
    );
    assert!(
        index
            .content
            .contains("from '../../lib/semantic-content-payload.js'")
    );
}

#[test]
fn scaffolds_both_flagships_as_standalone_source_projects() {
    let root = repo_root();
    let catalog = CatalogLoader::from_repo_root(root).unwrap();
    let templates = TemplateLoader::from_repo_root(root).unwrap();
    for (id, css, shell) in [
        ("v34-defined-aurora", "aurora.css", "DefinedAuroraStage"),
        ("v34-amie-collab", "amie.css", "AmieCollabWorkspace"),
    ] {
        let (_, contract, _) = templates.load_template_contract(id).unwrap();
        let result = compile_project_scaffold(
            root,
            &catalog,
            &contract,
            ScaffoldOptions {
                scoped_patch_css: Some("@layer patch-eu { .kw-root { opacity: 1; } }".into()),
                include_bridge: true,
                control_origin: Some("http://127.0.0.1:4370".into()),
            },
        )
        .unwrap();
        assert_eq!(result.target, "react-source");
        assert_eq!(result.artifact_hash, hash_canonical(&json!({
            "target": "react-source", "projectId": id, "revision": contract.revision, "files": result.files,
        })).unwrap());
        let files: BTreeMap<_, _> = result
            .files
            .iter()
            .map(|file| (file.path.as_str(), file.content.as_str()))
            .collect();
        for path in [
            "package.json",
            "tsconfig.json",
            "vite.config.ts",
            "index.html",
            "src/main.tsx",
            "src/App.tsx",
            "src/styles/kaiwu-tokens.css",
            "src/styles/kaiwu-patch.css",
            "src/lib/preview-bridge.ts",
            "src/lib/semantic-content.ts",
            "src/lib/semantic-content-payload.ts",
        ] {
            assert!(files.contains_key(path), "{id}: {path}");
        }
        assert!(files.contains_key(format!("src/styles/{css}").as_str()));
        assert!(files["src/main.tsx"].contains(&format!("./styles/{css}")));
        assert!(files["src/App.tsx"].contains(&format!("<{shell} ")));
        assert!(files["src/lib/preview-bridge.ts"].contains("http://127.0.0.1:4370"));
        assert!(files["src/styles/kaiwu-tokens.css"].contains("@layer tokens"));
        assert_exportable(&result.files);
    }
}

fn bootstrap(html: &str) -> Value {
    let marker = "<script id=\"kaiwu-bootstrap\" type=\"application/json\">";
    let (_, rest) = html.split_once(marker).unwrap();
    serde_json::from_str(rest.split_once("</script>").unwrap().0).unwrap()
}

#[test]
fn native_bundles_support_all_font_modes_and_keep_tier_zero_hashes_stable() {
    let root = repo_root();
    let catalog = CatalogLoader::from_repo_root(root).unwrap();
    let templates = TemplateLoader::from_repo_root(root).unwrap();
    let fonts = root
        .ancestors()
        .find_map(|candidate| FontRegistry::from_repo_root(candidate).ok())
        .expect("install the repository's workspace fonts");
    let cache = tempfile::tempdir().unwrap();
    let opts = |font_mode| SingleFileOptions {
        font_mode,
        bundle_cache_dir: Some(cache.path().to_owned()),
        ..SingleFileOptions::default()
    };
    for (id, component, style, mode) in [
        (
            "v34-defined-aurora",
            "@kaiwu/defined-aurora-stage",
            "kaiwu-aurora-styles",
            "dark",
        ),
        (
            "v34-amie-collab",
            "@kaiwu/amie-collab-workspace",
            "kaiwu-amie-styles",
            "light",
        ),
    ] {
        let (_, mut contract, _) = templates.load_template_contract(id).unwrap();
        let first =
            build_single_file_html(root, &catalog, &fonts, &contract, opts(FontMode::Inline))
                .unwrap();
        assert!(!first.from_cache);
        assert_eq!(first.component_ids, [component]);
        assert!(first.html.contains("<div id=\"root\"></div>"));
        assert!(first.html.contains(&format!("<style id=\"{style}\">")));
        assert!(first.html.contains("data-kaiwu-fonts=\"inline\""));
        assert!(first.html.contains("data:font/woff2;base64,"));
        assert!(!first.html.contains("<script src="));
        assert!(!first.html.contains("<link rel="));
        assert_eq!(bootstrap(&first.html)["mode"], mode);
        assert_eq!(
            bootstrap(&first.html)["contract"]["revision"],
            normalize_artifact_contract(&contract).unwrap().revision
        );
        assert_eq!(
            first.artifact_hash,
            hash_canonical(&json!({"target": "single-file-html", "html": first.html})).unwrap()
        );

        contract.revision = "tier-zero-review".into();
        let assumption_eu = contract.root_id.clone();
        contract.assumptions.push(serde_json::from_value(json!({
            "assumptionId": "a-test", "euId": assumption_eu, "title": "Assumption", "category": "scope_boundary",
            "assumedValue": "In scope", "evidenceGap": "Needs review", "boundRuleId": "GN-01",
            "status": "open", "confirmedAt": null, "boundSnapshotRev": contract.revision,
        })).unwrap());
        let second =
            build_single_file_html(root, &catalog, &fonts, &contract, opts(FontMode::Inline))
                .unwrap();
        assert!(second.from_cache);
        assert_eq!(second.artifact_hash, first.artifact_hash);
        assert_eq!(second.html, first.html);

        let link = build_single_file_html(root, &catalog, &fonts, &contract, opts(FontMode::Link))
            .unwrap();
        assert!(link.from_cache);
        assert!(
            link.html
                .contains("href=\"/fonts/kaiwu-fonts.css\" data-kaiwu-fonts=\"link\"")
        );
        let none = build_single_file_html(
            root,
            &catalog,
            &fonts,
            &contract,
            SingleFileOptions {
                include_bridge: true,
                control_origin: Some("http://127.0.0.1:4370".into()),
                scoped_patch_css: Some("@layer patch-eu { .kw-root { opacity: 1; } }".into()),
                ..opts(FontMode::None)
            },
        )
        .unwrap();
        assert!(none.from_cache);
        assert!(none.html.contains("<style id=\"kaiwu-patch-eu\">"));
        assert!(!none.html.contains("data-kaiwu-fonts="));
        assert!(!none.html.contains("KAIWU_FONTS_ANCHOR"));
        assert_eq!(
            bootstrap(&none.html)["contract"]["revision"],
            "tier-zero-review"
        );
        assert_eq!(
            bootstrap(&none.html)["controlOrigin"],
            "http://127.0.0.1:4370"
        );
    }
    let disk_entries: Vec<_> = fs::read_dir(cache.path())
        .unwrap()
        .map(|file| file.unwrap())
        .collect();
    assert_eq!(disk_entries.len(), 2);
    for bundle in disk_entries {
        assert_eq!(bundle.path().extension().unwrap(), "js");
        assert!(bundle.metadata().unwrap().len() > 100_000);
    }
}
