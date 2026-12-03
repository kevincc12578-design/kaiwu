use std::{
    collections::{BTreeMap, BTreeSet},
    fmt::Write as _,
    sync::LazyLock,
};

use kaiwu_contracts::{
    ArtDirectionRecipe, AtomValue, EUContractGraph, EUContractNode, ParamValue, RecipeId,
    ShellMeta, canonical_json,
};
use regex::Regex;

use crate::{CatalogLoader, catalog::js_trim};

pub(crate) const RECIPE_EFFECTS_CSS: &str = r#".kw-root, .kw-root *, .kw-root *::before, .kw-root *::after {
  box-sizing: border-box;
}

.kw-root {
  font-family: var(--kw-font-sans);
  color: var(--kw-ink);
  background-color: var(--kw-bg);
  border-color: var(--kw-border);
  -webkit-font-smoothing: antialiased;
}

.kw-root :focus-visible {
  outline: 2px solid var(--kw-accent);
  outline-offset: 2px;
}

.kw-root [data-kaiwu-active="true"] {
  outline: 2px solid var(--kw-accent);
  outline-offset: 3px;
  box-shadow: 0 0 0 5px var(--kw-specular);
}

@keyframes kw-orbit-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@keyframes kw-orbit-pulse {
  0%, 100% { opacity: 0.36; transform: rotate(var(--kw-dot-angle, 0deg)) translateY(-21px) scale(0.84); }
  50% { opacity: 1; transform: rotate(var(--kw-dot-angle, 0deg)) translateY(-21px) scale(1.08); }
}

@keyframes kw-spark-burst {
  0% { opacity: 1; transform: translate(-50%, -50%) rotate(var(--kw-spark-angle, 0deg)) translateY(-8px) scaleY(0.7); }
  100% { opacity: 0; transform: translate(-50%, -50%) rotate(var(--kw-spark-angle, 0deg)) translateY(-30px) scaleY(1.25); }
}

@media (prefers-reduced-motion: reduce) {
  .kw-root, .kw-root *, .kw-root *::before, .kw-root *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
}

[data-kw-reduced-motion="true"], [data-kw-reduced-motion="true"] *, [data-kw-reduced-motion="true"] *::before, [data-kw-reduced-motion="true"] *::after {
  animation-duration: 0.001ms !important;
  animation-iteration-count: 1 !important;
  transition-duration: 0.001ms !important;
  scroll-behavior: auto !important;
}"#;

pub(crate) struct ShellStyle<'a> {
    pub meta: &'a ShellMeta,
    pub css: &'a str,
}

pub(crate) fn shell_style<'a>(catalog: &'a CatalogLoader, id: &str) -> Option<ShellStyle<'a>> {
    let meta = catalog.get_component(id)?.shell_meta.as_ref()?;
    Some(ShellStyle {
        meta,
        css: catalog.get_shell_style(id)?,
    })
}

pub(crate) fn contract_component_ids(
    catalog: &CatalogLoader,
    contract: &EUContractGraph,
) -> Vec<String> {
    contract
        .nodes
        .iter()
        .filter_map(|node| node.component_ref.as_ref())
        .filter(|reference| catalog.get_component(&reference.registry_id).is_some())
        .map(|reference| reference.registry_id.clone())
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect()
}

pub(crate) fn contract_root(contract: &EUContractGraph) -> Option<&EUContractNode> {
    contract
        .nodes
        .iter()
        .find(|node| node.id == contract.root_id)
        .or_else(|| contract.nodes.first())
}

pub(crate) fn recipe_default_mode(recipe: RecipeId) -> &'static str {
    match recipe {
        RecipeId::ProWorkbench => "light",
        RecipeId::TactileEditorial => "dark",
    }
}

pub(crate) fn resolve_shell_mode(
    recipe: RecipeId,
    params: &BTreeMap<String, ParamValue>,
    shell: Option<&ShellStyle<'_>>,
) -> &'static str {
    let theme = params.get("theme").and_then(|value| match value {
        ParamValue::Text(text) => Some(text.as_str()),
        _ => None,
    });
    if let Some(mode) = theme.and_then(parse_mode) {
        return mode;
    }
    let default = shell.and_then(|bundle| {
        let name = bundle.meta.html_attr_map.as_ref()?.get("theme")?;
        parse_mode(bundle.meta.default_html_attrs.as_ref()?.get(name)?)
    });
    default.unwrap_or_else(|| recipe_default_mode(recipe))
}

fn parse_mode(value: &str) -> Option<&'static str> {
    match value {
        "light" => Some("light"),
        "dark" => Some("dark"),
        _ => None,
    }
}

pub(crate) fn html_text(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

pub(crate) fn html_attr(text: &str) -> String {
    html_text(text).replace('\'', "&#39;")
}

pub(crate) fn html_open_tag(
    shell: Option<&ShellStyle<'_>>,
    params: &BTreeMap<String, ParamValue>,
    mode: &str,
    include_mode: bool,
) -> String {
    let language = shell
        .and_then(|bundle| bundle.meta.html_lang.as_deref())
        .unwrap_or("zh-CN");
    let mut attrs = BTreeMap::new();
    if let Some(bundle) = shell {
        if let Some(defaults) = &bundle.meta.default_html_attrs {
            attrs.extend(
                defaults
                    .iter()
                    .map(|(name, value)| (name.as_str(), value.as_str())),
            );
        }
        if let Some(map) = &bundle.meta.html_attr_map {
            for (param, attr) in map {
                let value = if param == "theme" {
                    mode
                } else if let Some(ParamValue::Text(value)) = params.get(param) {
                    js_trim(value)
                } else {
                    continue;
                };
                if !value.is_empty() {
                    attrs.insert(attr, value);
                }
            }
        }
    }
    let mut html = format!("<html lang=\"{}\"", html_attr(language));
    for name in ["data-theme", "data-palette", "data-layout"] {
        if let Some(value) = attrs.remove(name) {
            write!(html, " {name}=\"{}\"", html_attr(value)).expect("write into String");
        }
    }
    if include_mode {
        attrs.insert("data-kw-mode", mode);
    }
    for (name, value) in attrs {
        if name.starts_with("data-")
            && name
                .bytes()
                .all(|ch| ch.is_ascii_alphanumeric() || ch == b'-')
        {
            write!(html, " {name}=\"{}\"", html_attr(value)).expect("write into String");
        }
    }
    html.push('>');
    html
}

// The snapshot sorts object keys. Preserve the registry's token declaration order.
const RECIPE_TOKEN_ORDER: &[&str] = &[
    "--kw-bg",
    "--kw-surface",
    "--kw-surface-elevated",
    "--kw-border",
    "--kw-ink",
    "--kw-ink-muted",
    "--kw-accent",
    "--kw-accent-ink",
    "--kw-pass",
    "--kw-warn",
    "--kw-fail",
    "--kw-specular",
    "--kw-radius-sm",
    "--kw-radius-md",
    "--kw-radius-lg",
    "--kw-font-sans",
    "--kw-font-mono",
    "--kw-shadow-sm",
    "--kw-shadow-md",
    "--kw-shadow-lg",
];

pub(crate) fn recipe_css(recipe: &ArtDirectionRecipe, mode: &str, layered: bool) -> String {
    let mut css = if layered {
        "@layer tokens {\n".into()
    } else {
        let id = match recipe.id {
            RecipeId::ProWorkbench => "pro-workbench",
            RecipeId::TactileEditorial => "tactile-editorial",
        };
        format!("/* Kaiwu v3.5 Art Direction Tokens · {id} ({mode}) */\n")
    };
    let light = &recipe.modes.light;
    let dark = &recipe.modes.dark;
    let primary = if mode == "dark" { dark } else { light };
    let indent = if layered { "  " } else { "" };
    for (selector, tokens) in [
        (":root", primary),
        (r#"[data-kw-mode="light"]"#, light),
        (r#"[data-kw-mode="dark"]"#, dark),
    ] {
        writeln!(css, "{indent}{selector} {{").expect("write into String");
        for (key, value) in RECIPE_TOKEN_ORDER
            .iter()
            .filter_map(|&key| tokens.get(key).map(|value| (key, value)))
            .chain(
                tokens
                    .iter()
                    .filter(|(key, _)| !RECIPE_TOKEN_ORDER.contains(&key.as_str()))
                    .map(|(key, value)| (key.as_str(), value)),
            )
        {
            writeln!(css, "{indent}  {key}: {value};").expect("write into String");
        }
        if selector == ":root" {
            let motion = &recipe.motion;
            writeln!(
                css,
                "{indent}  --kw-ease-standard: {};",
                motion.easing_standard
            )
            .expect("write into String");
            writeln!(
                css,
                "{indent}  --kw-dur-fast: {}ms;",
                motion.duration_fast_ms
            )
            .expect("write into String");
            writeln!(
                css,
                "{indent}  --kw-dur-base: {}ms;",
                motion.duration_base_ms
            )
            .expect("write into String");
        }
        writeln!(css, "{indent}}}").expect("write into String");
        if !layered {
            css.push('\n');
        }
    }
    css.push_str(if layered { "}" } else { RECIPE_EFFECTS_CSS });
    css
}

pub(crate) fn contract_atom_css(
    contract: &EUContractGraph,
    layered: bool,
    reference_prefix: &str,
) -> String {
    let atoms = &contract.atoms;
    let mut declarations = Vec::new();
    for section in [
        &atoms.surface,
        &atoms.typography,
        &atoms.layout,
        &atoms.motion,
        &atoms.spatial3d,
        &atoms.narrative,
    ] {
        let mut entries: Vec<_> = section.values().collect();
        entries.sort_by_cached_key(|entry| entry.atom_id.to_lowercase());
        for entry in entries {
            let Some(var) = entry.css_var.as_deref().filter(|var| var.starts_with("--")) else {
                continue;
            };
            let value = match &entry.value {
                AtomValue::Scalar(ParamValue::Number(number)) => format!(
                    "{}{}",
                    canonical_json(&serde_json::Value::Number(number.clone())),
                    entry.unit.as_deref().unwrap_or_default()
                ),
                AtomValue::Scalar(ParamValue::Text(text)) => text.clone(),
                _ => continue,
            };
            declarations.push((var, value));
        }
    }
    if declarations.is_empty() {
        return String::new();
    }
    let indent = if layered { "  " } else { "" };
    let mut css = String::new();
    if layered {
        css.push_str("@layer tokens {\n");
    }
    writeln!(css, "{indent}:root {{").expect("write into String");
    for (var, value) in &declarations {
        writeln!(css, "{indent}  {var}: {value};").expect("write into String");
    }
    writeln!(css, "{indent}}}\n{indent}.kw-contract-stage {{").expect("write into String");
    for (index, (var, _)) in declarations.iter().enumerate() {
        writeln!(css, "{indent}  {reference_prefix}{index}: var({var});")
            .expect("write into String");
    }
    write!(css, "{indent}}}").expect("write into String");
    if layered {
        css.push_str("\n}");
    }
    css
}

pub(crate) fn safe_style(css: &str) -> std::borrow::Cow<'_, str> {
    static CLOSE: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"(?i)</style").expect("valid style end tag"));
    CLOSE.replace_all(css, r"<\/style")
}
