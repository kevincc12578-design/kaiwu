//! Kaiwu v3.6 preview HTML/CSS/MessageChannel bridge renderer and legacy template injector.

use std::borrow::Cow;

use serde_json::{Number, Value};

pub mod bridge;
pub mod legacy;
pub mod shell_renderer;
pub mod spatial_renderer;
pub mod token_css;

pub use bridge::{BridgeMode, build_sandbox_bridge_script};
pub use legacy::{PreviewError, render_legacy_template_html};
pub use shell_renderer::{
    render_component_preview_html, render_component_preview_html_with_revision,
    render_contract_preview_html,
};
pub use token_css::{build_recipe_css, build_token_css};

fn escape_html(text: &str, attribute: bool) -> String {
    let mut escaped = String::with_capacity(text.len());
    for ch in text.chars() {
        let entity = match ch {
            '&' => "&amp;",
            '<' => "&lt;",
            '>' => "&gt;",
            '"' if attribute => "&quot;",
            '\'' if attribute => "&#39;",
            _ => {
                escaped.push(ch);
                continue;
            }
        };
        escaped.push_str(entity);
    }
    escaped
}

fn escape_text(text: &str) -> String {
    escape_html(text, false)
}

fn escape_attr(text: &str) -> String {
    escape_html(text, true)
}

fn text(value: &Value) -> &str {
    value.as_str().unwrap_or_default()
}

fn number_string(number: &Number) -> String {
    if number.is_f64() {
        let value = number.as_f64().unwrap();
        return if value == 0.0 {
            "0".into()
        } else {
            value.to_string()
        };
    }
    number.to_string()
}

fn selected_mode<'a>(recipe: &Value, mode: &'a str) -> &'a str {
    match mode {
        "light" | "dark" => mode,
        _ if recipe["id"] == "tactile-editorial" => "dark",
        _ => "light",
    }
}

fn style_text(css: &str) -> Cow<'_, str> {
    let closing = b"</style";
    let matches = css
        .as_bytes()
        .windows(closing.len())
        .enumerate()
        .filter_map(|(offset, bytes)| bytes.eq_ignore_ascii_case(closing).then_some(offset));
    let mut result = String::new();
    let mut cursor = 0;
    for offset in matches {
        result.push_str(&css[cursor..offset]);
        result.push_str(r"\3c ");
        cursor = offset + 1;
    }
    if cursor == 0 {
        return Cow::Borrowed(css);
    }
    result.push_str(&css[cursor..]);
    Cow::Owned(result)
}

fn patch_style(scoped_patch_css: Option<&str>) -> String {
    let Some(css) = scoped_patch_css.filter(|css| !css.trim().is_empty()) else {
        return String::new();
    };
    format!("<style id=\"kaiwu-patch-eu\">{}</style>\n", style_text(css))
}
