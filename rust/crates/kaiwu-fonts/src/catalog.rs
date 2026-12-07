use std::fmt;
use std::str::FromStr;

use crate::FontError;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum KaiwuFontId {
    Inter,
    SpaceGrotesk,
    InstrumentSerif,
    #[serde(rename = "jetbrains-mono")]
    JetBrainsMono,
    NotoSansSc,
    NotoSerifSc,
}

impl KaiwuFontId {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Inter => "inter",
            Self::SpaceGrotesk => "space-grotesk",
            Self::InstrumentSerif => "instrument-serif",
            Self::JetBrainsMono => "jetbrains-mono",
            Self::NotoSansSc => "noto-sans-sc",
            Self::NotoSerifSc => "noto-serif-sc",
        }
    }
}

impl fmt::Display for KaiwuFontId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

impl FromStr for KaiwuFontId {
    type Err = FontError;

    fn from_str(id: &str) -> Result<Self, Self::Err> {
        KAIWU_FONT_CATALOG
            .iter()
            .map(|font| font.id)
            .find(|font| font.as_str() == id)
            .ok_or_else(|| FontError::UnknownFont(id.into()))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KaiwuFontEntry {
    pub id: KaiwuFontId,
    pub family: &'static str,
    pub display_name: &'static str,
    pub package_name: &'static str,
    pub category: &'static str,
    pub script: &'static str,
    pub license: &'static str,
    pub weights: &'static str,
    pub variable: bool,
    pub css_entries: &'static [&'static str],
}

const LICENSE: &str = "SIL OFL 1.1";
const VARIABLE_NORMAL: &[&str] = &["wght.css"];
const VARIABLE_NORMAL_AND_ITALIC: &[&str] = &["wght.css", "wght-italic.css"];

pub const KAIWU_FONT_CATALOG: &[KaiwuFontEntry] = &[
    KaiwuFontEntry {
        id: KaiwuFontId::Inter,
        family: "Inter",
        display_name: "Inter",
        package_name: "@fontsource-variable/inter",
        category: "sans",
        script: "latin",
        license: LICENSE,
        weights: "100–900",
        variable: true,
        css_entries: VARIABLE_NORMAL_AND_ITALIC,
    },
    KaiwuFontEntry {
        id: KaiwuFontId::SpaceGrotesk,
        family: "Space Grotesk",
        display_name: "Space Grotesk",
        package_name: "@fontsource-variable/space-grotesk",
        category: "display",
        script: "latin",
        license: LICENSE,
        weights: "300–700",
        variable: true,
        css_entries: VARIABLE_NORMAL,
    },
    KaiwuFontEntry {
        id: KaiwuFontId::InstrumentSerif,
        family: "Instrument Serif",
        display_name: "Instrument Serif",
        package_name: "@fontsource/instrument-serif",
        category: "serif",
        script: "latin",
        license: LICENSE,
        weights: "400",
        variable: false,
        css_entries: &["400.css", "400-italic.css"],
    },
    KaiwuFontEntry {
        id: KaiwuFontId::JetBrainsMono,
        family: "JetBrains Mono",
        display_name: "JetBrains Mono",
        package_name: "@fontsource-variable/jetbrains-mono",
        category: "mono",
        script: "latin",
        license: LICENSE,
        weights: "100–800",
        variable: true,
        css_entries: VARIABLE_NORMAL_AND_ITALIC,
    },
    KaiwuFontEntry {
        id: KaiwuFontId::NotoSansSc,
        family: "Noto Sans SC",
        display_name: "Noto Sans SC（思源黑体）",
        package_name: "@fontsource-variable/noto-sans-sc",
        category: "sans",
        script: "cjk",
        license: LICENSE,
        weights: "100–900",
        variable: true,
        css_entries: VARIABLE_NORMAL,
    },
    KaiwuFontEntry {
        id: KaiwuFontId::NotoSerifSc,
        family: "Noto Serif SC",
        display_name: "Noto Serif SC（思源宋体）",
        package_name: "@fontsource-variable/noto-serif-sc",
        category: "serif",
        script: "cjk",
        license: LICENSE,
        weights: "200–900",
        variable: true,
        css_entries: VARIABLE_NORMAL,
    },
];
