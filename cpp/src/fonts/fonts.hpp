#pragma once

#include "base/json.hpp"

#include <array>
#include <cstddef>
#include <cstdint>
#include <filesystem>
#include <memory>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::fonts {

inline constexpr std::string_view DEFAULT_FONT_STYLESHEET_PATH = "/fonts/kaiwu-fonts.css";
inline constexpr std::string_view KAIWU_FONTS_ANCHOR = "<!-- KAIWU_V35_FONTS -->";

enum class KaiwuFontId : uint8_t {
    Inter = 0,
    SpaceGrotesk,
    InstrumentSerif,
    JetBrainsMono,
    NotoSansSc,
    NotoSerifSc,
};

std::string_view to_string(KaiwuFontId id) noexcept;
std::optional<KaiwuFontId> parse_font_id(std::string_view id) noexcept;
kaiwu::base::Json to_json(KaiwuFontId id);

class FontError : public std::runtime_error {
public:
    enum class Kind {
        PackageNotFound,
        Io,
        UnknownFont,
        InvalidFontFace,
        InvalidUnicodeRange,
        InvalidBasePath,
        InvalidHref,
        MissingAsset,
    };

    Kind kind() const noexcept { return kind_; }

    static FontError package_not_found(std::string_view package, const std::filesystem::path& repo_root);
    static FontError io(const std::filesystem::path& path, std::string_view detail);
    static FontError unknown_font(std::string_view id);
    static FontError invalid_font_face(const std::filesystem::path& path);
    static FontError invalid_unicode_range(std::string_view value);
    static FontError invalid_base_path();
    static FontError invalid_href();
    static FontError missing_asset(std::string_view path);

private:
    FontError(Kind kind, std::string msg)
        : std::runtime_error(std::move(msg)), kind_(kind) {}

    Kind kind_;
};

struct KaiwuFontEntry {
    KaiwuFontId id;
    std::string_view family;
    std::string_view display_name;
    std::string_view package_name;
    std::string_view category;
    std::string_view script;
    std::string_view license;
    std::string_view weights;
    bool variable;
    std::vector<std::string_view> css_entries;
};

const std::vector<KaiwuFontEntry>& kaiwu_font_catalog();
kaiwu::base::Json to_json(const KaiwuFontEntry& entry);

struct FontFace {
    std::string_view family;
    std::string_view script;
    std::string filename;
    std::string format;
    std::string style;
    std::string weight;
    std::optional<std::string> unicode_range;

    bool operator==(const FontFace& other) const = default;
};

struct ResolvedFontAsset {
    std::vector<uint8_t> content;
    std::string_view content_type;
    std::string_view cache_control;

    bool operator==(const ResolvedFontAsset& other) const = default;
};

struct CodePointRange {
    uint32_t start = 0;
    uint32_t end = 0;

    bool operator==(const CodePointRange& other) const = default;
};

struct InlineFontsResult {
    std::string css;
    std::string style_tag;
    std::vector<KaiwuFontId> families;
    size_t face_count = 0;
    size_t total_bytes = 0;

    bool operator==(const InlineFontsResult& other) const = default;
};

class FontRegistry {
public:
    ~FontRegistry();
    FontRegistry(FontRegistry&&) noexcept;
    FontRegistry& operator=(FontRegistry&&) noexcept;

    FontRegistry(const FontRegistry&) = delete;
    FontRegistry& operator=(const FontRegistry&) = delete;

    static FontRegistry from_repo_root(const std::filesystem::path& repo_root);

    const std::vector<FontFace>& get_font_faces(KaiwuFontId font_id) const;
    std::string get_fonts_css(std::string_view base_path) const;
    std::optional<ResolvedFontAsset> resolve_font_asset(std::string_view request_pathname) const;

    InlineFontsResult build_inline_fonts_style_tag(
        std::string_view html,
        const std::optional<std::vector<KaiwuFontId>>& families = std::nullopt) const;

    std::pair<std::string, InlineFontsResult> inject_inline_fonts(
        std::string_view html,
        const std::optional<std::vector<KaiwuFontId>>& families = std::nullopt) const;

private:
    struct Impl;
    explicit FontRegistry(std::unique_ptr<Impl> impl);
    std::unique_ptr<Impl> impl_;
};

std::vector<KaiwuFontId> detect_referenced_font_ids(std::string_view html);
std::vector<CodePointRange> parse_unicode_ranges(std::string_view value);
std::vector<uint32_t> intersect_code_points(
    const std::vector<uint32_t>& code_points,
    std::optional<std::string_view> unicode_range);
std::string inject_fonts_link(std::string_view html, std::string_view href);

} // namespace kaiwu::fonts
