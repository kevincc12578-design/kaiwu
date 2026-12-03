use std::collections::{BTreeSet, VecDeque};
use std::sync::{LazyLock, PoisonError};

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD;
use regex::Regex;
use sha2::{Digest, Sha256};

use crate::{FontError, FontRegistry, KAIWU_FONT_CATALOG, KaiwuFontId};

pub const KAIWU_FONTS_ANCHOR: &str = "<!-- KAIWU_V35_FONTS -->";
const ENGINEERING_PUNCTUATION: &str = "±°×·—–…©®™≤≥≠→←↑↓⌘“”‘’、，。；：！？（）【】《》";
const JS_WHITESPACE: &str = r"[ \t\n\r\x0B\x0C\u{00A0}\u{1680}\u{2000}-\u{200A}\u{2028}\u{2029}\u{202F}\u{205F}\u{3000}\u{FEFF}]";
const CACHE_CAPACITY: usize = 32;

static FAMILY_PATTERNS: LazyLock<Vec<(KaiwuFontId, Regex)>> = LazyLock::new(|| {
    KAIWU_FONT_CATALOG
        .iter()
        .map(|font| {
            let pattern = font
                .family
                .split(' ')
                .map(|part| format!("(?i-u:{})", regex::escape(part)))
                .collect::<Vec<_>>()
                .join(&format!("{JS_WHITESPACE}+"));
            (font.id, Regex::new(&pattern).unwrap())
        })
        .collect()
});
static UNICODE_RANGE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i-u:\AU\+([0-9a-f?]{1,6})(?:-([0-9a-f]{1,6}))?\z)").unwrap());
static URL_SCHEME: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i-u:\A[a-z][a-z0-9+.-]*:)").unwrap());
static CLOSE_HEAD: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(&format!(r"(?i-u:</head){JS_WHITESPACE}*>")).unwrap());

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InlineFontsResult {
    pub css: String,
    pub style_tag: String,
    pub families: Vec<KaiwuFontId>,
    pub face_count: usize,
    pub total_bytes: usize,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CodePointRange {
    pub start: u32,
    pub end: u32,
}

#[derive(Debug, Default)]
pub(crate) struct InlineCache(VecDeque<([u8; 32], InlineFontsResult)>);

impl InlineCache {
    fn get(&mut self, key: [u8; 32]) -> Option<InlineFontsResult> {
        let position = self.0.iter().position(|(cached, _)| *cached == key)?;
        let entry = self.0.remove(position).unwrap();
        let result = entry.1.clone();
        self.0.push_back(entry);
        Some(result)
    }

    fn insert(&mut self, key: [u8; 32], result: InlineFontsResult) {
        self.0.retain(|(cached, _)| *cached != key);
        if self.0.len() == CACHE_CAPACITY {
            self.0.pop_front();
        }
        self.0.push_back((key, result));
    }
}

pub fn detect_referenced_font_ids(html: &str) -> Vec<KaiwuFontId> {
    let is_word = |ch: &u8| ch.is_ascii_alphanumeric() || b"_-".contains(ch);
    let bytes = html.as_bytes();
    let mut families: Vec<_> = FAMILY_PATTERNS
        .iter()
        .filter(|(_, pattern)| {
            pattern.find_iter(html).any(|found| {
                let before = found
                    .start()
                    .checked_sub(1)
                    .and_then(|index| bytes.get(index));
                !before.is_some_and(is_word) && !bytes.get(found.end()).is_some_and(is_word)
            })
        })
        .map(|(id, _)| *id)
        .collect();
    if families.is_empty() {
        families.extend([KaiwuFontId::Inter, KaiwuFontId::JetBrainsMono]);
    }
    if !families.contains(&KaiwuFontId::NotoSansSc)
        && !families.contains(&KaiwuFontId::NotoSerifSc)
        && html
            .chars()
            .any(|ch| ('\u{4e00}'..='\u{9fff}').contains(&ch))
    {
        families.push(KaiwuFontId::NotoSansSc);
    }
    families
}

fn collect_code_points(html: &str) -> Vec<u32> {
    (0x20..=0x7e)
        .chain(ENGINEERING_PUNCTUATION.chars().map(u32::from))
        .chain(html.chars().map(u32::from))
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect()
}

pub fn parse_unicode_ranges(value: &str) -> Result<Vec<CodePointRange>, FontError> {
    let mut ranges = Vec::new();
    for part in value.split(',') {
        let invalid = || FontError::InvalidUnicodeRange(part.into());
        let range = UNICODE_RANGE.captures(part.trim()).ok_or_else(invalid)?;
        let start = u32::from_str_radix(&range[1].replace('?', "0"), 16).map_err(|_| invalid())?;
        let end = match range.get(2) {
            Some(end) => u32::from_str_radix(end.as_str(), 16),
            None => u32::from_str_radix(&range[1].replace('?', "F"), 16),
        }
        .map_err(|_| invalid())?;
        ranges.push(CodePointRange { start, end });
    }
    ranges.sort_unstable_by_key(|range| range.start);
    Ok(ranges)
}

/// The code points are in ascending order, as collected from a page.
pub fn intersect_code_points(
    code_points: &[u32],
    unicode_range: Option<&str>,
) -> Result<Vec<u32>, FontError> {
    let Some(value) = unicode_range.filter(|range| !range.is_empty()) else {
        return Ok(code_points.to_vec());
    };
    let ranges = parse_unicode_ranges(value)?;
    let mut ranges = ranges.iter().peekable();
    let mut intersection = Vec::new();
    for &point in code_points {
        while ranges.next_if(|range| range.end < point).is_some() {}
        let Some(range) = ranges.peek() else { break };
        if point >= range.start {
            intersection.push(point);
        }
    }
    Ok(intersection)
}

fn cache_key(families: &[KaiwuFontId], code_points: &[u32]) -> [u8; 32] {
    let mut hasher = Sha256::new();
    for family in families {
        hasher.update(family.as_str());
        hasher.update([0]);
    }
    hasher.update([255]);
    for point in code_points {
        hasher.update(point.to_le_bytes());
    }
    hasher.finalize().into()
}

impl FontRegistry {
    pub fn build_inline_fonts_style_tag(
        &self,
        html: &str,
        families: Option<&[KaiwuFontId]>,
    ) -> Result<InlineFontsResult, FontError> {
        let families = match families {
            Some(requested) => {
                let mut unique = Vec::new();
                for &id in requested {
                    if !unique.contains(&id) {
                        unique.push(id);
                    }
                }
                unique
            }
            None => detect_referenced_font_ids(html),
        };
        let code_points = collect_code_points(html);
        let key = cache_key(&families, &code_points);
        if let Some(result) = self
            .inline_cache
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .get(key)
        {
            return Ok(result);
        }

        let mut css = String::new();
        let mut face_count = 0;
        let mut total_bytes = 0;
        for &id in &families {
            for face in self.get_font_faces(id)? {
                if intersect_code_points(&code_points, face.unicode_range.as_deref())?.is_empty() {
                    continue;
                }
                let path = format!("/fonts/{id}/{}", face.filename);
                let asset = self
                    .resolve_font_asset(&path)
                    .ok_or(FontError::MissingAsset(path))?;
                let data_url =
                    format!("data:font/woff2;base64,{}", STANDARD.encode(&asset.content));
                face.append_css(&mut css, &data_url);
                face_count += 1;
                total_bytes += asset.content.len();
            }
        }
        let result = InlineFontsResult {
            style_tag: format!("<style data-kaiwu-fonts=\"inline\">{css}</style>"),
            css,
            families,
            face_count,
            total_bytes,
        };
        self.inline_cache
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .insert(key, result.clone());
        Ok(result)
    }

    pub fn inject_inline_fonts(
        &self,
        html: &str,
        families: Option<&[KaiwuFontId]>,
    ) -> Result<(String, InlineFontsResult), FontError> {
        let result = self.build_inline_fonts_style_tag(html, families)?;
        Ok((insert_fonts_tag(html, &result.style_tag), result))
    }
}

pub fn inject_fonts_link(html: &str, href: &str) -> Result<String, FontError> {
    let trimmed = href.trim_matches(|ch: char| ch.is_whitespace() || ch == '\u{FEFF}');
    if URL_SCHEME.is_match(trimmed)
        || href.contains("//")
        || href.chars().any(|ch| ch == '\\' || ch.is_control())
    {
        return Err(FontError::InvalidHref);
    }
    let escaped = href
        .replace('&', "&amp;")
        .replace('"', "&quot;")
        .replace('<', "&lt;");
    let tag = format!("<link rel=\"stylesheet\" href=\"{escaped}\" data-kaiwu-fonts=\"link\">");
    Ok(insert_fonts_tag(html, &tag))
}

fn insert_fonts_tag(html: &str, tag: &str) -> String {
    if html.contains(KAIWU_FONTS_ANCHOR) {
        return html.replacen(KAIWU_FONTS_ANCHOR, tag, 1);
    }
    let mut result = html.to_owned();
    if let Some(closing_head) = CLOSE_HEAD.find(html) {
        result.insert_str(closing_head.start(), tag);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn intersects_unicode_wildcards_and_disjoint_ranges() {
        let points = [0x20, 0x21, 0x22, 0x301, 0x30f, 0x310, 0x4e00];
        let hit = intersect_code_points(&points, Some("U+4E00, u+30?, U+20-21")).unwrap();
        assert_eq!(hit, [0x20, 0x21, 0x301, 0x30f, 0x4e00]);
        assert!(parse_unicode_ranges("U+ZZZ").is_err());
    }

    #[test]
    fn inline_cache_evicts_least_recently_used_page() {
        let result = InlineFontsResult {
            css: String::new(),
            style_tag: String::new(),
            families: vec![KaiwuFontId::Inter],
            face_count: 1,
            total_bytes: 8,
        };
        let mut cache = InlineCache::default();
        for index in 0..32 {
            cache.insert([index; 32], result.clone());
        }
        assert_eq!(cache.get([0; 32]), Some(result.clone()));
        cache.insert([32; 32], result.clone());
        assert!(cache.get([1; 32]).is_none());
        assert_eq!(cache.get([0; 32]), Some(result));
    }
}
