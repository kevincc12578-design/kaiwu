use std::collections::BTreeMap;
use std::fmt::Write as _;

use serde_json::Value;

use crate::{number_string, selected_mode};

const ATOM_SECTIONS: &[&str] = &[
    "surface",
    "typography",
    "layout",
    "motion",
    "spatial3d",
    "narrative",
];
const DEFAULT_EASING: &str = "cubic-bezier(0.22, 1, 0.36, 1)";

pub fn build_token_css(contract: &Value, _mode: &str) -> String {
    // Contract atoms declare a single value. Recipe variables apply the theme overrides.
    let atoms = &contract["atoms"];
    let mut tokens = BTreeMap::new();
    for &section in ATOM_SECTIONS {
        if let Some(entries) = atoms[section].as_object() {
            for entry in entries.values() {
                add_atom(&mut tokens, entry);
            }
        }
    }
    if let Some(entries) = atoms.as_object() {
        for (key, entry) in entries {
            if key != "evidence" && !ATOM_SECTIONS.contains(&key.as_str()) {
                add_atom(&mut tokens, entry);
            }
        }
    } else if let Some(entries) = atoms.as_array() {
        for entry in entries {
            add_atom(&mut tokens, entry);
        }
    }
    css_block(":root", &tokens)
}

fn add_atom<'a>(tokens: &mut BTreeMap<&'a str, String>, entry: &'a Value) {
    let Some(key) = entry["cssVar"].as_str().filter(|key| custom_property(key)) else {
        return;
    };
    let value = &entry["value"];
    let formatted = match value {
        Value::Number(number) => {
            let unit = entry["unit"]
                .as_str()
                .filter(|unit| *unit != "spring")
                .unwrap_or_default();
            format!("{}{unit}", number_string(number))
        }
        Value::String(string) => string.clone(),
        Value::Bool(boolean) => u8::from(*boolean).to_string(),
        Value::Object(_) if value["damping"].is_number() => match value["stiffness"].as_f64() {
            Some(stiffness) if stiffness >= 320.0 => DEFAULT_EASING.into(),
            Some(_) => "cubic-bezier(0.18, 0.9, 0.28, 1)".into(),
            None => "initial".into(),
        },
        _ => "initial".into(),
    };
    tokens.insert(key, formatted);
}

pub fn build_recipe_css(recipe: &Value, mode: &str) -> String {
    let light = recipe_tokens(&recipe["modes"]["light"]);
    let dark = recipe_tokens(&recipe["modes"]["dark"]);
    let mut root = match selected_mode(recipe, mode) {
        "dark" => dark.clone(),
        _ => light.clone(),
    };
    let motion = &recipe["motion"];
    root.entry("--kw-ease-standard").or_insert_with(|| {
        motion["easingStandard"]
            .as_str()
            .filter(|value| !value.is_empty())
            .unwrap_or(DEFAULT_EASING)
            .to_owned()
    });
    root.entry("--kw-dur-fast")
        .or_insert_with(|| duration(&motion["durationFastMs"], 160));
    root.entry("--kw-dur-base")
        .or_insert_with(|| duration(&motion["durationBaseMs"], 220));

    [
        css_block(":root", &root),
        css_block(r#"[data-kw-mode="light"], [data-theme="light"]"#, &light),
        css_block(r#"[data-kw-mode="dark"], [data-theme="dark"]"#, &dark),
    ]
    .join("\n")
}

fn duration(value: &Value, default: u32) -> String {
    match value.as_number() {
        Some(number) => format!("{}ms", number_string(number)),
        None => format!("{default}ms"),
    }
}

fn recipe_tokens(mode: &Value) -> BTreeMap<&str, String> {
    mode.as_object()
        .into_iter()
        .flatten()
        .filter(|(key, _)| custom_property(key))
        .filter_map(|(key, value)| Some((key.as_str(), value.as_str()?.to_owned())))
        .collect()
}

fn custom_property(key: &str) -> bool {
    key.strip_prefix("--").is_some_and(|name| {
        !name.is_empty()
            && name
                .chars()
                .all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '-' | '_') || !ch.is_ascii())
    })
}

fn css_block(selector: &str, tokens: &BTreeMap<&str, String>) -> String {
    let mut css = format!("{selector} {{\n");
    for (key, value) in tokens {
        writeln!(css, "  {key}: {value};").unwrap();
    }
    css.push('}');
    css
}
