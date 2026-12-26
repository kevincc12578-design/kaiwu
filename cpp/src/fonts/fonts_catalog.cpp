#include "fonts/fonts.hpp"
#include "base/fs_util.hpp"

namespace kaiwu::fonts {

std::string_view to_string(KaiwuFontId id) noexcept {
    switch (id) {
        case KaiwuFontId::Inter: return "inter";
        case KaiwuFontId::SpaceGrotesk: return "space-grotesk";
        case KaiwuFontId::InstrumentSerif: return "instrument-serif";
        case KaiwuFontId::JetBrainsMono: return "jetbrains-mono";
        case KaiwuFontId::NotoSansSc: return "noto-sans-sc";
        case KaiwuFontId::NotoSerifSc: return "noto-serif-sc";
    }
    return "";
}

std::optional<KaiwuFontId> parse_font_id(std::string_view id) noexcept {
    for (const auto& entry : kaiwu_font_catalog()) {
        if (to_string(entry.id) == id) {
            return entry.id;
        }
    }
    return std::nullopt;
}

kaiwu::base::Json to_json(KaiwuFontId id) {
    return kaiwu::base::Json(to_string(id));
}

FontError FontError::package_not_found(std::string_view package, const std::filesystem::path& repo_root) {
    return FontError(
        Kind::PackageNotFound,
        "font package " + std::string(package) + " was not found under " + kaiwu::base::path_to_utf8(repo_root));
}

FontError FontError::io(const std::filesystem::path& path, std::string_view detail) {
    return FontError(
        Kind::Io,
        "could not read " + kaiwu::base::path_to_utf8(path) + ": " + std::string(detail));
}

FontError FontError::unknown_font(std::string_view id) {
    return FontError(Kind::UnknownFont, "unknown font family ID: " + std::string(id));
}

FontError FontError::invalid_font_face(const std::filesystem::path& path) {
    return FontError(Kind::InvalidFontFace, "invalid font face in " + kaiwu::base::path_to_utf8(path));
}

FontError FontError::invalid_unicode_range(std::string_view value) {
    return FontError(Kind::InvalidUnicodeRange, "invalid font unicode-range: " + std::string(value));
}

FontError FontError::invalid_base_path() {
    return FontError(Kind::InvalidBasePath, "font CSS base path must be a local path");
}

FontError FontError::invalid_href() {
    return FontError(Kind::InvalidHref, "font stylesheet href must be a local path");
}

FontError FontError::missing_asset(std::string_view path) {
    return FontError(Kind::MissingAsset, "missing local font asset: " + std::string(path));
}

const std::vector<KaiwuFontEntry>& kaiwu_font_catalog() {
    static const std::vector<KaiwuFontEntry> catalog = {
        KaiwuFontEntry{
            KaiwuFontId::Inter,
            "Inter",
            "Inter",
            "@fontsource-variable/inter",
            "sans",
            "latin",
            "SIL OFL 1.1",
            "100–900",
            true,
            {"wght.css", "wght-italic.css"},
        },
        KaiwuFontEntry{
            KaiwuFontId::SpaceGrotesk,
            "Space Grotesk",
            "Space Grotesk",
            "@fontsource-variable/space-grotesk",
            "display",
            "latin",
            "SIL OFL 1.1",
            "300–700",
            true,
            {"wght.css"},
        },
        KaiwuFontEntry{
            KaiwuFontId::InstrumentSerif,
            "Instrument Serif",
            "Instrument Serif",
            "@fontsource/instrument-serif",
            "serif",
            "latin",
            "SIL OFL 1.1",
            "400",
            false,
            {"400.css", "400-italic.css"},
        },
        KaiwuFontEntry{
            KaiwuFontId::JetBrainsMono,
            "JetBrains Mono",
            "JetBrains Mono",
            "@fontsource-variable/jetbrains-mono",
            "mono",
            "latin",
            "SIL OFL 1.1",
            "100–800",
            true,
            {"wght.css", "wght-italic.css"},
        },
        KaiwuFontEntry{
            KaiwuFontId::NotoSansSc,
            "Noto Sans SC",
            "Noto Sans SC（思源黑体）",
            "@fontsource-variable/noto-sans-sc",
            "sans",
            "cjk",
            "SIL OFL 1.1",
            "100–900",
            true,
            {"wght.css"},
        },
        KaiwuFontEntry{
            KaiwuFontId::NotoSerifSc,
            "Noto Serif SC",
            "Noto Serif SC（思源宋体）",
            "@fontsource-variable/noto-serif-sc",
            "serif",
            "cjk",
            "SIL OFL 1.1",
            "200–900",
            true,
            {"wght.css"},
        },
    };
    return catalog;
}

kaiwu::base::Json to_json(const KaiwuFontEntry& entry) {
    kaiwu::base::Json::Array css_entries;
    for (auto s : entry.css_entries) css_entries.emplace_back(s);
    return kaiwu::base::Json::object({
        {"id", to_json(entry.id)},
        {"family", kaiwu::base::Json(entry.family)},
        {"displayName", kaiwu::base::Json(entry.display_name)},
        {"packageName", kaiwu::base::Json(entry.package_name)},
        {"category", kaiwu::base::Json(entry.category)},
        {"script", kaiwu::base::Json(entry.script)},
        {"license", kaiwu::base::Json(entry.license)},
        {"weights", kaiwu::base::Json(entry.weights)},
        {"variable", kaiwu::base::Json(entry.variable)},
        {"cssEntries", kaiwu::base::Json(std::move(css_entries))},
    });
}

} // namespace kaiwu::fonts
