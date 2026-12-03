use std::error::Error;
use std::fmt;

use kaiwu_fonts::{
    DEFAULT_FONT_STYLESHEET_PATH, FontError, FontRegistry, KAIWU_FONTS_ANCHOR, inject_fonts_link,
};

use crate::{BridgeMode, build_sandbox_bridge_script, patch_style};

const BRIDGE_ANCHOR: &str = "<!-- KAIWU_V35_BRIDGE_SCRIPT -->";

#[derive(Debug)]
pub enum PreviewError {
    Font(FontError),
}

impl From<FontError> for PreviewError {
    fn from(error: FontError) -> Self {
        Self::Font(error)
    }
}

impl fmt::Display for PreviewError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Font(error) => write!(formatter, "could not inject preview fonts: {error}"),
        }
    }
}

impl Error for PreviewError {
    fn source(&self) -> Option<&(dyn Error + 'static)> {
        match self {
            Self::Font(error) => Some(error),
        }
    }
}

pub fn render_legacy_template_html(
    template_html: &str,
    revision: &str,
    control_origin: &str,
    scoped_patch_css: Option<&str>,
    fonts: Option<&FontRegistry>,
) -> Result<String, PreviewError> {
    let with_fonts = if fonts.is_some() {
        inject_fonts_link(template_html, DEFAULT_FONT_STYLESHEET_PATH)?
    } else {
        template_html.replacen(KAIWU_FONTS_ANCHOR, "", 1)
    };
    let script = build_sandbox_bridge_script(revision, control_origin, BridgeMode::Template);
    let mut html = if with_fonts.contains(BRIDGE_ANCHOR) {
        with_fonts.replacen(BRIDGE_ANCHOR, &script, 1)
    } else {
        let mut html = with_fonts;
        insert_before_close(&mut html, "</body", &format!("{script}\n"));
        html
    };
    insert_before_close(&mut html, "</head", &patch_style(scoped_patch_css));
    Ok(html)
}

fn insert_before_close(html: &mut String, prefix: &str, markup: &str) {
    if markup.is_empty() {
        return;
    }
    let index = html
        .as_bytes()
        .windows(prefix.len())
        .enumerate()
        .find_map(|(offset, bytes)| {
            if !bytes.eq_ignore_ascii_case(prefix.as_bytes()) {
                return None;
            }
            html[offset + prefix.len()..]
                .trim_start()
                .starts_with('>')
                .then_some(offset)
        });
    if let Some(index) = index {
        html.insert_str(index, markup);
    }
}
