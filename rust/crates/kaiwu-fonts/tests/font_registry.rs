use std::path::Path;
use std::sync::OnceLock;

use base64::Engine;
use kaiwu_fonts::{
    FontRegistry, KAIWU_FONT_CATALOG, KAIWU_FONTS_ANCHOR, KaiwuFontId, detect_referenced_font_ids,
    inject_fonts_link,
};

fn registry() -> &'static FontRegistry {
    static REGISTRY: OnceLock<FontRegistry> = OnceLock::new();
    REGISTRY.get_or_init(|| {
        let root = Path::new(env!("CARGO_MANIFEST_DIR"))
            .ancestors()
            .nth(3)
            .unwrap();
        FontRegistry::from_repo_root(root).expect("resolve the repo's six installed font packages")
    })
}

#[test]
fn serves_stylesheet_and_real_woff2_for_all_six_families() {
    let registry = registry();
    let stylesheet = registry
        .resolve_font_asset("/fonts/kaiwu-fonts.css")
        .unwrap();
    let css = std::str::from_utf8(&stylesheet.content).unwrap();
    assert_eq!(stylesheet.content_type, "text/css; charset=utf-8");
    assert_eq!(stylesheet.cache_control, "public, max-age=86400");
    assert_eq!(KAIWU_FONT_CATALOG.len(), 6);
    for font in KAIWU_FONT_CATALOG {
        assert!(css.contains(&format!("font-family: '{}';", font.family)));
        let face = &registry.get_font_faces(font.id).unwrap()[0];
        let path = format!("/fonts/{}/{}", font.id.as_str(), face.filename);
        assert!(css.contains(&format!("url({path})")));
        let asset = registry
            .resolve_font_asset(&path)
            .expect("installed font file");
        assert_eq!(asset.content_type, "font/woff2");
        assert_eq!(asset.cache_control, "public, max-age=31536000, immutable");
        assert!(asset.content.starts_with(b"wOF2"), "{path}");
    }
}

#[test]
fn stylesheet_base_path_and_asset_resolution_enforce_local_paths() {
    let registry = registry();
    for path in [
        "//elsewhere",
        "https://elsewhere",
        "/fonts?q=1",
        "/font assets",
        "/é",
    ] {
        assert!(registry.get_fonts_css(path).is_err(), "{path}");
    }
    let css = registry.get_fonts_css("/assets/a.%20_b~c-///").unwrap();
    assert!(css.contains("url(/assets/a.%20_b~c-/inter/"));
    for path in [
        "/fonts/inter/../../package.json",
        "/fonts/inter/%2e%2e.woff2",
        "/fonts/inter/..anything.woff2",
        "/fonts/inter/no-such-font.woff2",
        "/fonts/inter/package.json",
        "/fonts/not-a-font/a.woff2",
    ] {
        assert!(registry.resolve_font_asset(path).is_none(), "{path}");
    }
}

#[test]
fn detects_font_families_in_catalog_order_and_selects_cjk_fallback() {
    use KaiwuFontId::*;
    assert_eq!(
        detect_referenced_font_ids("internals x-Inter JetBrains Mono-more"),
        [Inter, JetBrainsMono]
    );
    assert_eq!(
        detect_referenced_font_ids("<p>开物</p>"),
        [Inter, JetBrainsMono, NotoSansSc]
    );
    assert_eq!(
        detect_referenced_font_ids(
            "<p>Noto\u{feff}Serif\tSC / space  GROTESK / Instrument Serif / 汉字</p>"
        ),
        [SpaceGrotesk, InstrumentSerif, NotoSerifSc],
    );
    assert_eq!(
        detect_referenced_font_ids("排版Inter文字"),
        [Inter, NotoSansSc]
    );
}

#[test]
fn inlines_only_intersecting_font_shards_with_original_woff2_bytes() {
    let registry = registry();
    let html = format!("<html><head>{KAIWU_FONTS_ANCHOR}</head><body>开物 + 42</body></html>");
    let families = [KaiwuFontId::NotoSansSc, KaiwuFontId::NotoSansSc];
    let (inlined, stats) = registry
        .inject_inline_fonts(&html, Some(&families))
        .unwrap();
    assert_eq!(stats.families, [KaiwuFontId::NotoSansSc]);
    assert!(inlined.contains("<style data-kaiwu-fonts=\"inline\">"));
    assert!(!inlined.contains(KAIWU_FONTS_ANCHOR));
    let all_faces = registry.get_font_faces(KaiwuFontId::NotoSansSc).unwrap();
    assert!((2..all_faces.len()).contains(&stats.face_count));
    let blocks: Vec<_> = stats.css.split("@font-face {").skip(1).collect();
    assert_eq!(blocks.len(), stats.face_count);
    let mut total = 0;
    for block in blocks {
        let data = block.split_once("data:font/woff2;base64,").unwrap().1;
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(data.split_once(')').unwrap().0)
            .unwrap();
        let range = block
            .lines()
            .find_map(|line| line.trim().strip_prefix("unicode-range: "))
            .and_then(|line| line.strip_suffix(';'))
            .unwrap();
        let face = all_faces
            .iter()
            .find(|face| face.unicode_range.as_deref() == Some(range))
            .unwrap();
        let asset = registry
            .resolve_font_asset(&format!("/fonts/noto-sans-sc/{}", face.filename))
            .unwrap();
        assert_eq!(bytes, asset.content);
        total += bytes.len();
    }
    assert_eq!(total, stats.total_bytes);
    assert_eq!(
        stats,
        registry
            .build_inline_fonts_style_tag(&html, Some(&families))
            .unwrap()
    );
}

#[test]
fn link_injection_escapes_href_and_rejects_nonlocal_input() {
    let html = "<HTML><HEAD></HEAD ></HTML>";
    let output = inject_fonts_link(html, "/fonts/local.css?x=1&y=\"<").unwrap();
    assert_eq!(
        output,
        "<HTML><HEAD><link rel=\"stylesheet\" href=\"/fonts/local.css?x=1&amp;y=&quot;&lt;\" data-kaiwu-fonts=\"link\"></HEAD ></HTML>"
    );
    for href in [
        "https://other",
        " javascript:alert(1)",
        "  //other",
        "/local\\x",
        "/local\n",
        "/local\u{7f}",
    ] {
        assert!(inject_fonts_link(html, href).is_err(), "{href:?}");
    }
}
