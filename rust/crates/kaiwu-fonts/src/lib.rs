//! Kaiwu v3.6 local font catalog, HTTP asset resolver, and inline font CSS generator.

use std::path::PathBuf;

pub mod catalog;
pub mod css;
pub mod inline;

pub use catalog::{KAIWU_FONT_CATALOG, KaiwuFontEntry, KaiwuFontId};
pub use css::{DEFAULT_FONT_STYLESHEET_PATH, FontFace, FontRegistry, ResolvedFontAsset};
pub use inline::{
    CodePointRange, InlineFontsResult, KAIWU_FONTS_ANCHOR, detect_referenced_font_ids,
    inject_fonts_link, intersect_code_points, parse_unicode_ranges,
};

#[derive(Debug, thiserror::Error)]
pub enum FontError {
    #[error("font package {package} was not found under {repo_root}")]
    PackageNotFound {
        package: &'static str,
        repo_root: PathBuf,
    },
    #[error("could not read {path}: {source}")]
    Io {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("unknown font family ID: {0}")]
    UnknownFont(String),
    #[error("invalid font face in {0}")]
    InvalidFontFace(PathBuf),
    #[error("invalid font unicode-range: {0}")]
    InvalidUnicodeRange(String),
    #[error("font CSS base path must be a local path")]
    InvalidBasePath,
    #[error("font stylesheet href must be a local path")]
    InvalidHref,
    #[error("missing local font asset: {0}")]
    MissingAsset(String),
}
