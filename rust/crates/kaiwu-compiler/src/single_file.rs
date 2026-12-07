use std::{
    fmt::Write as _,
    path::{Path, PathBuf},
    sync::LazyLock,
};

use kaiwu_contracts::{EUContractGraph, compute_visual_contract_hash_value, hash_canonical};
use kaiwu_fonts::{
    DEFAULT_FONT_STYLESHEET_PATH, FontRegistry, KAIWU_FONTS_ANCHOR, inject_fonts_link,
};
use regex::Regex;
use serde::{Deserialize, Serialize};

use crate::{
    CatalogLoader, CompilerError,
    bundle::bundle,
    catalog::js_trim,
    scaffold::control_origin,
    shell_styles::{
        contract_atom_css, contract_component_ids, contract_root, html_attr, html_open_tag,
        html_text, recipe_css, resolve_shell_mode, safe_style, shell_style,
    },
};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FontMode {
    #[default]
    Inline,
    Link,
    None,
}

#[derive(Debug, Clone, Default)]
pub struct SingleFileOptions {
    pub font_mode: FontMode,
    pub include_bridge: bool,
    pub control_origin: Option<String>,
    pub scoped_patch_css: Option<String>,
    pub bundle_cache_dir: Option<PathBuf>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SingleFileOutput {
    pub html: String,
    pub artifact_hash: String,
    pub component_ids: Vec<String>,
    pub from_cache: bool,
}

pub fn normalize_artifact_contract(
    contract: &EUContractGraph,
) -> Result<EUContractGraph, CompilerError> {
    let revision = compute_visual_contract_hash_value(&serde_json::to_value(contract)?)?;
    let mut normalized = contract.clone();
    normalized.revision = revision;
    normalized.assumptions.clear();
    Ok(normalized)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Bootstrap<'a> {
    contract: &'a EUContractGraph,
    param_overrides_by_eu_id: serde_json::Map<String, serde_json::Value>,
    mode: &'a str,
    low_gpu: bool,
    include_bridge: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    control_origin: Option<String>,
}

const PAGE_RESET: &str = "html, body {\n  margin: 0;\n  padding: 0;\n  width: 100%;\n  max-width: 100%;\n  overflow-x: clip;\n  background-color: var(--kw-bg);\n  color: var(--kw-ink);\n  font-family: var(--kw-font-sans);\n}\n";

pub fn build_single_file_html(
    repo_root: &Path,
    catalog: &CatalogLoader,
    fonts: &FontRegistry,
    contract: &EUContractGraph,
    options: SingleFileOptions,
) -> Result<SingleFileOutput, CompilerError> {
    contract
        .validate()
        .map_err(|issues| CompilerError::InvalidContract(issues.join("\n")))?;
    // The bridge must acknowledge the live revision. Standalone artifacts bind the visual revision.
    let normalized;
    let contract = if options.include_bridge {
        contract
    } else {
        normalized = normalize_artifact_contract(contract)?;
        &normalized
    };
    let ids = contract_component_ids(catalog, contract);
    let (script, from_cache) = bundle(
        repo_root,
        catalog,
        &ids,
        options.bundle_cache_dir.as_deref(),
    )?;

    let reference = contract_root(contract).and_then(|node| node.component_ref.as_ref());
    let root_style = reference.and_then(|reference| shell_style(catalog, &reference.registry_id));
    let empty = std::collections::BTreeMap::new();
    let root_params = reference.map_or(&empty, |reference| &reference.param_overrides);
    let mode = resolve_shell_mode(contract.recipe_id, root_params, root_style.as_ref());
    let html_tag = html_open_tag(root_style.as_ref(), root_params, mode, true);
    let mut html = format!(
        "<!doctype html>\n{html_tag}\n<head>\n  <meta charset=\"utf-8\" />\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" />\n  <title>{}</title>\n",
        html_text(&contract.title)
    );
    if options.font_mode != FontMode::None {
        writeln!(html, "  {KAIWU_FONTS_ANCHOR}").expect("write into String");
    }

    let mut layered = false;
    for shell in ids.iter().filter_map(|id| shell_style(catalog, id)) {
        layered |= shell.meta.layered;
        append_style(&mut html, &shell.meta.style_id, shell.css);
    }
    let recipe = recipe_css(catalog.recipe(contract.recipe_id), mode, layered);
    let atoms = contract_atom_css(contract, layered, "--kw-bound-atom-");
    let reset = if layered { "" } else { PAGE_RESET };
    let tokens = format!("{recipe}\n{atoms}\n{reset}");
    html.push_str("  <style id=\"kaiwu-tokens\">\n");
    html.push_str(&safe_style(&tokens));
    html.push_str("  </style>\n");
    if let Some(css) = options
        .scoped_patch_css
        .as_deref()
        .map(js_trim)
        .filter(|css| !css.is_empty())
    {
        append_style(&mut html, "kaiwu-patch-eu", css);
    }

    let payload = Bootstrap {
        contract,
        param_overrides_by_eu_id: Default::default(),
        mode,
        low_gpu: false,
        include_bridge: options.include_bridge,
        control_origin: options
            .control_origin
            .as_deref()
            .filter(|_| options.include_bridge)
            .map(|origin| control_origin(Some(origin))),
    };
    let payload = serde_json::to_string(&payload)?
        .replace('<', "\\u003c")
        .replace('>', "\\u003e")
        .replace('&', "\\u0026");
    static CLOSE_SCRIPT: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"(?i)</script").expect("valid script end tag"));
    let script = CLOSE_SCRIPT.replace_all(&script, r"<\/script");
    writeln!(html, "</head>\n<body>\n  <div id=\"root\"></div>\n  <script id=\"kaiwu-bootstrap\" type=\"application/json\">{payload}</script>\n  <script>{script}</script>\n</body>\n</html>").expect("write into String");

    let html = match options.font_mode {
        FontMode::Inline => fonts.inject_inline_fonts(&html, None)?.0,
        FontMode::Link => inject_fonts_link(&html, DEFAULT_FONT_STYLESHEET_PATH)?,
        FontMode::None => html,
    };
    #[derive(Serialize)]
    struct ArtifactHashInput<'a> {
        target: &'static str,
        html: &'a str,
    }
    let artifact_hash = hash_canonical(&ArtifactHashInput {
        target: "single-file-html",
        html: &html,
    })?;
    Ok(SingleFileOutput {
        html,
        artifact_hash,
        component_ids: ids,
        from_cache,
    })
}

fn append_style(html: &mut String, id: &str, css: &str) {
    writeln!(
        html,
        "  <style id=\"{}\">\n{}\n  </style>",
        html_attr(id),
        safe_style(css)
    )
    .expect("write into String");
}
