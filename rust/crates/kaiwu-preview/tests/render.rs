use std::fs;
use std::path::Path;

use kaiwu_fonts::{FontRegistry, KAIWU_FONTS_ANCHOR};
use kaiwu_preview::{
    BridgeMode, build_recipe_css, build_sandbox_bridge_script, build_token_css,
    render_component_preview_html, render_component_preview_html_with_revision,
    render_contract_preview_html, render_legacy_template_html,
};
use serde_json::{Value, json};

const ORIGIN: &str = "http://127.0.0.1:4360";
const BRIDGE_ANCHOR: &str = "<!-- KAIWU_V35_BRIDGE_SCRIPT -->";

fn repo_root() -> &'static Path {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .ancestors()
        .nth(3)
        .unwrap()
}

fn catalog() -> Value {
    serde_json::from_str(include_str!("../../../assets/registry-catalog.json")).unwrap()
}

#[test]
fn bridge_has_both_handshakes_and_escapes_inline_script_literals() {
    let wildcard = regex::Regex::new(r#"(?s)postMessage\(.*?,\s*['"]\*['"]"#).unwrap();
    for mode in [BridgeMode::Full, BridgeMode::Template] {
        let script = build_sandbox_bridge_script("rev-</script>", ORIGIN, mode);
        assert!(script.contains("var CURRENT_REV = \"rev-\\u003c/script>\";"));
        assert!(script.contains("var PROTO = \"kaiwu-3.6\";"));
        assert!(script.contains("event.origin !== CONTROL_ORIGIN"));
        assert!(script.contains("window.origin === 'null'"));
        assert!(script.contains("attempt < 5"));
        assert!(script.contains("channelPort.onmessage"));
        assert!(
            script
                .replace("\r\n", "\n")
                .contains("CONTROL_ORIGIN,\n        [ch.port2]")
        );
        for message in [
            "HANDSHAKE_INIT",
            "HANDSHAKE_ACK",
            "HIGHLIGHT_EU",
            "SET_SIMULATION",
            "SELECT_EU",
            "RUNTIME_TELEMETRY",
        ] {
            assert!(script.contains(message), "{message}");
        }
        assert!(!wildcard.is_match(&script));
        assert_eq!(script.matches("</script>").count(), 1);
        assert_eq!(
            script.contains("msg.type === 'SET_PARAMS'"),
            mode == BridgeMode::Full
        );
    }
    let script = build_sandbox_bridge_script("rev", "*", BridgeMode::Template);
    assert!(!script.contains("var CONTROL_ORIGIN = \"*\""));
}

#[test]
fn catalog_renders_all_50_component_previews() {
    let catalog = catalog();
    let components = catalog["components"].as_array().unwrap();
    let recipes = catalog["recipes"].as_object().unwrap();
    let styles = catalog["shellStyleBundles"].as_object().unwrap();
    let ids = catalog["selfContainedShellIds"].as_array().unwrap();
    assert_eq!(catalog["schemaVersion"], "3.6.0");
    assert_eq!(catalog["kaiwuVersion"], env!("CARGO_PKG_VERSION"));
    assert_eq!(catalog["componentCount"], 50);
    assert_eq!(catalog["recipeCount"], 2);
    assert_eq!(catalog["shellStyleCount"], 31);
    assert_eq!(
        (components.len(), recipes.len(), styles.len(), ids.len()),
        (50, 2, 31, 31)
    );
    for shell_id in ids {
        assert!(
            !styles[shell_id.as_str().unwrap()]
                .as_str()
                .unwrap()
                .is_empty()
        );
    }
    for manifest in components {
        let slug = manifest["slug"].as_str().unwrap();
        let version = manifest["version"].as_str().unwrap();
        let html = render_component_preview_html(
            manifest,
            &recipes["pro-workbench"],
            ORIGIN,
            "dark",
            None,
        );
        assert!(html.contains("data-theme=\"dark\""), "{slug}");
        assert!(
            html.contains(&format!("data-eu-id=\"eu-comp-{slug}\"")),
            "{slug}"
        );
        assert!(
            html.contains(&format!("var CURRENT_REV = \"comp-{version}\";")),
            "{slug}"
        );
        for control in manifest["controls"].as_array().unwrap() {
            assert!(
                html.contains(&format!(
                    "data-param-val=\"{}\"",
                    control["key"].as_str().unwrap()
                )),
                "{slug}"
            );
        }
    }
}

#[test]
fn component_applies_parameter_overrides_and_explicit_export_revision() {
    let catalog = catalog();
    let control = &catalog["components"][0];
    assert_eq!(control["slug"], "command-palette");
    let overrides = json!({"blurPx": 14, "showShortcuts": false, "unknown": "unused"});
    let html = render_component_preview_html_with_revision(
        control,
        &catalog["recipes"]["pro-workbench"],
        ORIGIN,
        "light",
        overrides.as_object(),
        "export-rev",
    );
    assert!(html.contains("--kw-cmd-blur:14px;"));
    assert!(html.contains("data-kaiwu-param=\"showShortcuts\"  aria-label="));
    assert!(html.contains("var CURRENT_REV = \"export-rev\";"));
    assert!(!html.contains("data-param-val=\"unknown\""));
}

#[test]
fn token_css_formats_units_and_uses_supplied_recipe_in_both_modes() {
    let contract = json!({"atoms": {
        "layout": {"cols": {"cssVar": "--kw-count", "value": 3, "unit": null}},
        "surface": {"radius": {"cssVar": "--kw-radius", "value": 8.0, "unit": "px"}},
        "motion": {"spring": {"cssVar": "--kw-curve", "value": {"stiffness": 370, "damping": 31}, "unit": "spring"}},
        "spatial3d": {"visible": {"cssVar": "--kw-visible", "value": true}},
        "evidence": {"no": {"cssVar": "--kw-evidence", "value": "none"}}
    }});
    let css = build_token_css(&contract, "light");
    for token in [
        "--kw-count: 3;",
        "--kw-radius: 8px;",
        "--kw-curve: cubic-bezier(0.22, 1, 0.36, 1);",
        "--kw-visible: 1;",
    ] {
        assert!(css.contains(token), "{token}");
    }
    assert!(!css.contains("--kw-evidence"));
    let recipe = json!({"modes": {"light": {"--kw-bg": "#123456"}, "dark": {"--kw-bg": "#010203"}},
        "motion": {"durationFastMs": 123, "easingStandard": "ease-out"}});
    let css = build_recipe_css(&recipe, "dark");
    assert!(css.starts_with(":root {\n  --kw-bg: #010203;"));
    assert!(css.contains("--kw-dur-fast: 123ms;"));
    assert!(css.contains("[data-kw-mode=\"light\"]"));
    assert!(css.contains("[data-theme=\"light\"]"));
    assert!(css.contains("--kw-bg: #123456;"));
}

#[test]
fn contract_keeps_unique_nested_nodes_with_orphans_cycles_and_escaped_text() {
    let contract = json!({"title": "<unsafe>", "revision": "rev-12", "rootId": "root", "nodes": [
        {"id": "grandchild", "parentId": "child"},
        {"id": "child", "name": "<label>", "parentId": "root"},
        {"id": "root", "parentId": null, "childrenIds": ["from-list", "child", "child"]},
        {"id": "from-list"},
        {"id": "orphan-child", "parentId": "orphan"},
        {"id": "orphan", "parentId": "missing"},
        {"id": "cycle-1", "parentId": "cycle-2"},
        {"id": "cycle-2", "parentId": "cycle-1"},
        {"id": "child", "name": "duplicate"}
    ]});
    let html = render_contract_preview_html(
        &contract,
        &json!({}),
        ORIGIN,
        "light",
        Some(".probe{color:teal}"),
    );
    for id in [
        "root",
        "child",
        "grandchild",
        "from-list",
        "orphan",
        "orphan-child",
        "cycle-1",
        "cycle-2",
    ] {
        assert_eq!(
            html.matches(&format!("data-eu-id=\"{id}\"")).count(),
            1,
            "{id}"
        );
    }
    let child = html.split_once("data-eu-id=\"child\"").unwrap().1;
    assert!(
        child
            .split_once("</article>")
            .unwrap()
            .0
            .contains("data-eu-id=\"grandchild\"")
    );
    let orphan = html.split_once("data-eu-id=\"orphan\"").unwrap().1;
    assert!(
        orphan
            .split_once("</article>")
            .unwrap()
            .0
            .contains("data-eu-id=\"orphan-child\"")
    );
    assert!(html.contains("&lt;label&gt;"));
    assert!(html.contains("<style id=\"kaiwu-patch-eu\">.probe{color:teal}</style>"));
    assert!(html.contains("var CURRENT_REV = \"rev-12\";"));
}

#[test]
fn spatial_contract_supplies_canvas_proxy_and_vector_fallback() {
    let contract =
        json!({"projectId": "kaiwu-spatial-showcase", "title": "棱镜", "revision": "sp-1"});
    let html = render_contract_preview_html(&contract, &json!({}), ORIGIN, "dark", None);
    assert!(html.contains("<canvas id=\"kw-prism-canvas\""));
    assert!(html.contains("data-eu-3d-proxy=\"eu-sp-prism-stage\""));
    assert!(html.contains("id=\"kw-prism-fallback\""));
}

#[test]
fn legacy_renderer_injects_into_real_template_without_touching_disk() {
    let root = repo_root();
    let path = root.join("apps/workbench/templates/v34/flagship-atelier-os/template.html");
    let before = fs::read_to_string(&path).unwrap();
    let fonts = FontRegistry::from_repo_root(root).unwrap();
    let html = render_legacy_template_html(
        &before,
        "template-1",
        ORIGIN,
        Some(".probe{color:red}"),
        Some(&fonts),
    )
    .unwrap();
    assert!(!html.contains(BRIDGE_ANCHOR));
    assert!(!html.contains(KAIWU_FONTS_ANCHOR));
    assert!(html.contains("href=\"/fonts/kaiwu-fonts.css\" data-kaiwu-fonts=\"link\""));
    assert!(html.contains("<style id=\"kaiwu-patch-eu\">.probe{color:red}</style>"));
    assert!(html.contains("var CURRENT_REV = \"template-1\";"));
    assert_eq!(before, fs::read_to_string(&path).unwrap());
}

#[test]
fn legacy_without_anchor_puts_bridge_before_body_close() {
    let original = "<HTML><HEAD></HEAD><BODY><p>art</p></BODY></HTML>";
    let html = render_legacy_template_html(original, "rev", ORIGIN, None, None).unwrap();
    assert!(html.contains("</script>\n</BODY>"));
    assert!(!html.contains("data-kaiwu-fonts="));
}
