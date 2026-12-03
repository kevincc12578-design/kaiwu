use std::collections::HashMap;
use std::fmt::Write as _;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex, OnceLock};

use regex::Regex;

use crate::inline::InlineCache;
use crate::{FontError, KAIWU_FONT_CATALOG, KaiwuFontEntry, KaiwuFontId};

const DEFAULT_BASE_PATH: &str = "/fonts";
pub const DEFAULT_FONT_STYLESHEET_PATH: &str = "/fonts/kaiwu-fonts.css";

static FONT_FACE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)@font-face\s*\{([^}]*)\}").unwrap());
static DECLARATION: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"([a-zA-Z0-9_-]+)\s*:\s*([^;]+);").unwrap());
static WOFF2_SOURCE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"(?i)url\(\s*['"]?\./files/([a-z0-9._-]+\.woff2)['"]?\s*\)\s*format\(\s*['"](woff2(?:-variations)?)['"]\s*\)"#).unwrap()
});
static FONT_ASSET: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\A/fonts/([a-z0-9-]+)/([a-z0-9._-]+\.woff2)\z").unwrap());

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FontFace {
    pub family: &'static str,
    pub script: &'static str,
    pub filename: String,
    pub format: String,
    pub style: String,
    pub weight: String,
    pub unicode_range: Option<String>,
}

#[derive(Debug, PartialEq, Eq)]
pub struct ResolvedFontAsset {
    pub content: Vec<u8>,
    pub content_type: &'static str,
    pub cache_control: &'static str,
}

#[derive(Debug)]
struct InstalledFont {
    directory: PathBuf,
    faces: Vec<FontFace>,
}

#[derive(Debug)]
pub struct FontRegistry {
    fonts: HashMap<KaiwuFontId, InstalledFont>,
    default_css: OnceLock<String>,
    pub(crate) inline_cache: Mutex<InlineCache>,
}

impl FontRegistry {
    pub fn from_repo_root(repo_root: &Path) -> Result<Self, FontError> {
        let mut fonts = HashMap::with_capacity(KAIWU_FONT_CATALOG.len());
        for source in KAIWU_FONT_CATALOG {
            let directory = locate_font_package(repo_root, source.package_name)?;
            let mut faces = Vec::new();
            for entry in source.css_entries {
                faces.extend(read_font_faces(source, &directory.join(entry))?);
            }
            fonts.insert(source.id, InstalledFont { directory, faces });
        }
        Ok(Self {
            fonts,
            default_css: OnceLock::new(),
            inline_cache: Mutex::default(),
        })
    }

    pub fn get_font_faces(&self, font_id: KaiwuFontId) -> Result<&[FontFace], FontError> {
        self.fonts
            .get(&font_id)
            .map(|font| font.faces.as_slice())
            .ok_or_else(|| FontError::UnknownFont(font_id.to_string()))
    }

    pub fn get_fonts_css(&self, base_path: &str) -> Result<String, FontError> {
        if base_path.starts_with("//")
            || !base_path
                .bytes()
                .all(|ch| ch.is_ascii_alphanumeric() || b"._/%~-".contains(&ch))
        {
            return Err(FontError::InvalidBasePath);
        }
        let base = base_path.trim_end_matches('/');
        if base == DEFAULT_BASE_PATH {
            return Ok(self
                .default_css
                .get_or_init(|| self.build_css(base))
                .clone());
        }
        Ok(self.build_css(base))
    }

    pub fn resolve_font_asset(&self, request_pathname: &str) -> Option<ResolvedFontAsset> {
        if request_pathname == DEFAULT_FONT_STYLESHEET_PATH {
            return Some(ResolvedFontAsset {
                content: self
                    .default_css
                    .get_or_init(|| self.build_css(DEFAULT_BASE_PATH))
                    .as_bytes()
                    .to_vec(),
                content_type: "text/css; charset=utf-8",
                cache_control: "public, max-age=86400",
            });
        }
        let captures = FONT_ASSET.captures(request_pathname)?;
        let font = self.fonts.get(&captures[1].parse().ok()?)?;
        let content = read_font_file(&font.directory, &captures[2])?;
        Some(ResolvedFontAsset {
            content,
            content_type: "font/woff2",
            cache_control: "public, max-age=31536000, immutable",
        })
    }

    fn build_css(&self, base: &str) -> String {
        let mut css = String::new();
        for source in KAIWU_FONT_CATALOG {
            for face in &self.fonts[&source.id].faces {
                face.append_css(&mut css, &format!("{base}/{}/{}", source.id, face.filename));
            }
        }
        css
    }
}

impl FontFace {
    pub(crate) fn append_css(&self, css: &mut String, url: &str) {
        if !css.is_empty() {
            css.push('\n');
        }
        write!(css,
            "@font-face {{\n  font-family: '{}';\n  font-style: {};\n  font-weight: {};\n  font-display: swap;\n  src: url({}) format('{}');",
            self.family, self.style, self.weight, url, self.format,
        ).unwrap();
        if let Some(range) = self
            .unicode_range
            .as_deref()
            .filter(|range| !range.is_empty())
        {
            write!(css, "\n  unicode-range: {range};").unwrap();
        }
        css.push_str("\n}");
    }
}

fn locate_font_package(repo_root: &Path, name: &'static str) -> Result<PathBuf, FontError> {
    let module_roots = [
        repo_root.join("packages/fonts/node_modules"),
        repo_root.join("node_modules"),
    ];
    for root in &module_roots {
        let direct = root.join(name);
        if direct.join("package.json").is_file() {
            return fs::canonicalize(&direct).map_err(|source| FontError::Io {
                path: direct,
                source,
            });
        }
    }

    let virtual_prefix = format!("{}@", name.replace('/', "+"));
    for root in &module_roots {
        let virtual_store = root.join(".pnpm");
        let entries = match fs::read_dir(&virtual_store) {
            Ok(entries) => entries,
            Err(error) if error.kind() == io::ErrorKind::NotFound => continue,
            Err(source) => {
                return Err(FontError::Io {
                    path: virtual_store,
                    source,
                });
            }
        };
        let mut candidates = Vec::new();
        for entry in entries {
            let entry = entry.map_err(|source| FontError::Io {
                path: virtual_store.clone(),
                source,
            })?;
            if entry
                .file_name()
                .to_string_lossy()
                .starts_with(&virtual_prefix)
            {
                let package = entry.path().join("node_modules").join(name);
                if package.join("package.json").is_file() {
                    candidates.push(package);
                }
            }
        }
        if let Some(path) = candidates.into_iter().min() {
            return fs::canonicalize(&path).map_err(|source| FontError::Io { path, source });
        }
    }
    Err(FontError::PackageNotFound {
        package: name,
        repo_root: repo_root.to_owned(),
    })
}

fn read_font_faces(source: &KaiwuFontEntry, path: &Path) -> Result<Vec<FontFace>, FontError> {
    let css = fs::read_to_string(path).map_err(|source| FontError::Io {
        path: path.to_owned(),
        source,
    })?;
    let invalid = || FontError::InvalidFontFace(path.to_owned());
    let mut faces = Vec::new();
    for face in FONT_FACE.captures_iter(&css) {
        let declarations: HashMap<_, _> = DECLARATION
            .captures_iter(face.get(1).unwrap().as_str())
            .map(|capture| {
                (
                    capture[1].to_ascii_lowercase(),
                    capture.get(2).unwrap().as_str().trim(),
                )
            })
            .collect();
        let prop = |key| {
            declarations
                .get(key)
                .copied()
                .filter(|value| !value.is_empty())
        };
        let woff2 = prop("src")
            .and_then(|src| WOFF2_SOURCE.captures(src))
            .ok_or_else(invalid)?;
        faces.push(FontFace {
            family: source.family,
            script: source.script,
            filename: woff2[1].into(),
            format: woff2[2].into(),
            style: prop("font-style").ok_or_else(invalid)?.into(),
            weight: prop("font-weight").ok_or_else(invalid)?.into(),
            unicode_range: prop("unicode-range").map(str::to_owned),
        });
    }
    if faces.is_empty() {
        return Err(invalid());
    }
    Ok(faces)
}

fn read_font_file(package_directory: &Path, filename: &str) -> Option<Vec<u8>> {
    if filename.contains("..") {
        return None;
    }
    let expected_dir = package_directory.join("files");
    let files_dir = fs::canonicalize(&expected_dir).ok()?;
    // A package link is supported, but its files directory must stay in the resolved package.
    if files_dir != expected_dir || !files_dir.is_dir() {
        return None;
    }
    let file = fs::canonicalize(files_dir.join(filename)).ok()?;
    if !file.starts_with(&files_dir)
        || !file.extension()?.eq_ignore_ascii_case("woff2")
        || !file.is_file()
    {
        return None;
    }
    fs::read(file).ok()
}
