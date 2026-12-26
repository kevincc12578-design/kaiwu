#include "fonts/fonts.hpp"
#include "base/crypto.hpp"
#include "base/fs_util.hpp"

#include <algorithm>
#include <array>
#include <cctype>
#include <deque>
#include <map>
#include <mutex>
#include <set>
#include <system_error>

namespace kaiwu::fonts {

namespace {

constexpr std::string_view kDefaultBasePath = "/fonts";
constexpr std::string_view kEngineeringPunctuation =
    "±°×·—–…©®™≤≥≠→←↑↓⌘“”‘’、，。；：！？（）【】《》";
constexpr size_t kCacheCapacity = 32;

uint32_t decode_utf8(std::string_view s, size_t& pos) {
    unsigned char b0 = static_cast<unsigned char>(s[pos]);
    if (b0 < 0x80) {
        ++pos;
        return b0;
    }
    if ((b0 & 0xE0) == 0xC0 && pos + 1 < s.size()) {
        uint32_t cp = ((b0 & 0x1Fu) << 6) | (static_cast<unsigned char>(s[pos + 1]) & 0x3Fu);
        pos += 2;
        return cp;
    }
    if ((b0 & 0xF0) == 0xE0 && pos + 2 < s.size()) {
        uint32_t cp = ((b0 & 0x0Fu) << 12)
            | ((static_cast<unsigned char>(s[pos + 1]) & 0x3Fu) << 6)
            | (static_cast<unsigned char>(s[pos + 2]) & 0x3Fu);
        pos += 3;
        return cp;
    }
    if ((b0 & 0xF8) == 0xF0 && pos + 3 < s.size()) {
        uint32_t cp = ((b0 & 0x07u) << 18)
            | ((static_cast<unsigned char>(s[pos + 1]) & 0x3Fu) << 12)
            | ((static_cast<unsigned char>(s[pos + 2]) & 0x3Fu) << 6)
            | (static_cast<unsigned char>(s[pos + 3]) & 0x3Fu);
        pos += 4;
        return cp;
    }
    ++pos;
    return 0xFFFD;
}

bool is_js_whitespace(uint32_t cp) {
    return (cp >= 0x0009 && cp <= 0x000D)
        || cp == 0x0020
        || cp == 0x00A0
        || cp == 0x1680
        || (cp >= 0x2000 && cp <= 0x200A)
        || cp == 0x2028
        || cp == 0x2029
        || cp == 0x202F
        || cp == 0x205F
        || cp == 0x3000
        || cp == 0xFEFF;
}

bool is_unicode_whitespace_or_bom(uint32_t cp) {
    return is_js_whitespace(cp) || cp == 0x0085;
}

bool is_unicode_control(uint32_t cp) {
    return cp <= 0x001F || (cp >= 0x007F && cp <= 0x009F);
}

bool iequals_ascii(std::string_view a, std::string_view b) {
    if (a.size() != b.size()) return false;
    for (size_t i = 0; i < a.size(); ++i) {
        if (std::tolower(static_cast<unsigned char>(a[i]))
            != std::tolower(static_cast<unsigned char>(b[i]))) {
            return false;
        }
    }
    return true;
}

bool is_ascii_word_dash(unsigned char c) {
    return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')
        || (c >= '0' && c <= '9') || c == '_' || c == '-';
}

void append_face_css(const FontFace& face, std::string& css, std::string_view url) {
    if (!css.empty()) {
        css.push_back('\n');
    }
    css += "@font-face {\n  font-family: '";
    css += face.family;
    css += "';\n  font-style: ";
    css += face.style;
    css += ";\n  font-weight: ";
    css += face.weight;
    css += ";\n  font-display: swap;\n  src: url(";
    css += url;
    css += ") format('";
    css += face.format;
    css += "');";
    if (face.unicode_range.has_value() && !face.unicode_range->empty()) {
        css += "\n  unicode-range: ";
        css += *face.unicode_range;
        css += ";";
    }
    css += "\n}";
}

std::filesystem::path locate_font_package(const std::filesystem::path& repo_root, std::string_view name) {
    std::array<std::filesystem::path, 2> module_roots = {
        repo_root / "packages" / "fonts" / "node_modules",
        repo_root / "node_modules",
    };

    std::filesystem::path pkg_rel;
    for (const auto& part : kaiwu::base::split_string(name, '/')) {
        pkg_rel /= part;
    }

    std::error_code ec;
    for (const auto& root : module_roots) {
        auto direct = root / pkg_rel;
        if (std::filesystem::is_regular_file(direct / "package.json", ec)) {
            auto canon = std::filesystem::canonical(direct, ec);
            if (ec) throw FontError::io(direct, ec.message());
            return canon;
        }
    }

    std::string virtual_prefix(name);
    std::replace(virtual_prefix.begin(), virtual_prefix.end(), '/', '+');
    virtual_prefix.push_back('@');

    for (const auto& root : module_roots) {
        auto virtual_store = root / ".pnpm";
        if (!std::filesystem::exists(virtual_store, ec)) {
            continue;
        }
        std::vector<std::filesystem::path> candidates;
        std::filesystem::directory_iterator it(virtual_store, ec);
        if (ec) throw FontError::io(virtual_store, ec.message());
        for (const auto& entry : it) {
            std::string fname = kaiwu::base::path_to_utf8(entry.path().filename());
            if (kaiwu::base::starts_with(fname, virtual_prefix)) {
                auto pkg = entry.path() / "node_modules" / pkg_rel;
                if (std::filesystem::is_regular_file(pkg / "package.json", ec)) {
                    candidates.push_back(pkg);
                }
            }
        }
        if (!candidates.empty()) {
            std::sort(candidates.begin(), candidates.end());
            auto canon = std::filesystem::canonical(candidates.front(), ec);
            if (ec) throw FontError::io(candidates.front(), ec.message());
            return canon;
        }
    }

    throw FontError::package_not_found(name, repo_root);
}

// Parses `url(['"]?./files/([a-z0-9._-]+\.woff2)['"]?) format(['"](woff2(?:-variations)?)['"])`
bool parse_woff2_source(std::string_view src, std::string& filename_out, std::string& format_out) {
    auto is_lower_fname_char = [](unsigned char c) {
        return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')
            || (c >= '0' && c <= '9') || c == '.' || c == '_' || c == '-';
    };
    size_t pos = 0;
    while (pos < src.size()) {
        // Find case-insensitive "url("
        size_t found = std::string_view::npos;
        for (size_t i = pos; i + 4 <= src.size(); ++i) {
            if (iequals_ascii(src.substr(i, 4), "url(")) {
                found = i;
                break;
            }
        }
        if (found == std::string_view::npos) return false;
        size_t p = found + 4;
        while (p < src.size() && std::isspace(static_cast<unsigned char>(src[p]))) ++p;
        if (p < src.size() && (src[p] == '\'' || src[p] == '"')) ++p;
        if (p + 8 <= src.size() && iequals_ascii(src.substr(p, 8), "./files/")) {
            p += 8;
            size_t fname_start = p;
            while (p < src.size() && is_lower_fname_char(static_cast<unsigned char>(src[p]))) ++p;
            std::string_view fname = src.substr(fname_start, p - fname_start);
            if (fname.size() > 6 && iequals_ascii(fname.substr(fname.size() - 6), ".woff2")) {
                if (p < src.size() && (src[p] == '\'' || src[p] == '"')) ++p;
                while (p < src.size() && std::isspace(static_cast<unsigned char>(src[p]))) ++p;
                if (p < src.size() && src[p] == ')') {
                    ++p;
                    while (p < src.size() && std::isspace(static_cast<unsigned char>(src[p]))) ++p;
                    if (p + 7 <= src.size() && iequals_ascii(src.substr(p, 7), "format(")) {
                        p += 7;
                        while (p < src.size() && std::isspace(static_cast<unsigned char>(src[p]))) ++p;
                        if (p < src.size() && (src[p] == '\'' || src[p] == '"')) {
                            char q = src[p++];
                            size_t fmt_start = p;
                            while (p < src.size() && src[p] != q) ++p;
                            if (p < src.size() && src[p] == q) {
                                std::string_view fmt = src.substr(fmt_start, p - fmt_start);
                                ++p;
                                while (p < src.size() && std::isspace(static_cast<unsigned char>(src[p]))) ++p;
                                if (p < src.size() && src[p] == ')'
                                    && (iequals_ascii(fmt, "woff2") || iequals_ascii(fmt, "woff2-variations"))) {
                                    filename_out = std::string(fname);
                                    format_out = std::string(fmt);
                                    return true;
                                }
                            }
                        }
                    }
                }
            }
        }
        pos = found + 4;
    }
    return false;
}

std::vector<FontFace> read_font_faces(const KaiwuFontEntry& source, const std::filesystem::path& path) {
    std::string io_err;
    auto css_opt = kaiwu::base::read_file_text(path, &io_err);
    if (!css_opt.has_value()) {
        throw FontError::io(path, io_err);
    }
    const std::string& css = *css_opt;
    std::vector<FontFace> faces;

    size_t pos = 0;
    while (pos < css.size()) {
        // Find case-insensitive "@font-face"
        size_t at = std::string_view::npos;
        for (size_t i = pos; i + 10 <= css.size(); ++i) {
            if (iequals_ascii(std::string_view(css).substr(i, 10), "@font-face")) {
                at = i;
                break;
            }
        }
        if (at == std::string_view::npos) break;
        size_t p = at + 10;
        while (p < css.size() && std::isspace(static_cast<unsigned char>(css[p]))) ++p;
        if (p >= css.size() || css[p] != '{') {
            pos = at + 10;
            continue;
        }
        size_t body_start = p + 1;
        size_t body_end = css.find('}', body_start);
        if (body_end == std::string::npos) break;
        pos = body_end + 1;

        std::string_view body(css.data() + body_start, body_end - body_start);
        std::map<std::string, std::string> decls;
        size_t dpos = 0;
        while (dpos < body.size()) {
            size_t semi = body.find(';', dpos);
            if (semi == std::string_view::npos) break;
            std::string_view stmt = body.substr(dpos, semi - dpos);
            dpos = semi + 1;
            size_t colon = stmt.find(':');
            if (colon == std::string_view::npos) continue;
            std::string_view raw_key = stmt.substr(0, colon);
            std::string_view raw_val = stmt.substr(colon + 1);
            // Extract valid identifier suffix of key (matching [a-zA-Z0-9_-]+)
            std::string key = kaiwu::base::trim_ascii(raw_key);
            std::string val = kaiwu::base::trim_ascii(raw_val);
            // Strip any CSS comment preceding key if present
            if (auto cend = key.rfind("*/"); cend != std::string::npos) {
                key = kaiwu::base::trim_ascii(std::string_view(key).substr(cend + 2));
            }
            if (!key.empty() && !val.empty()) {
                decls[kaiwu::base::to_lower_ascii(key)] = std::move(val);
            }
        }

        auto get_prop = [&](const char* k) -> std::optional<std::string> {
            auto it = decls.find(k);
            if (it == decls.end() || it->second.empty()) return std::nullopt;
            return it->second;
        };

        auto src_prop = get_prop("src");
        auto style_prop = get_prop("font-style");
        auto weight_prop = get_prop("font-weight");
        if (!src_prop || !style_prop || !weight_prop) {
            throw FontError::invalid_font_face(path);
        }
        std::string filename, format;
        if (!parse_woff2_source(*src_prop, filename, format)) {
            throw FontError::invalid_font_face(path);
        }

        faces.push_back(FontFace{
            source.family,
            source.script,
            std::move(filename),
            std::move(format),
            std::move(*style_prop),
            std::move(*weight_prop),
            get_prop("unicode-range"),
        });
    }

    if (faces.empty()) {
        throw FontError::invalid_font_face(path);
    }
    return faces;
}

std::optional<std::vector<uint8_t>> read_font_file(
    const std::filesystem::path& package_directory,
    std::string_view filename) {
    if (filename.find("..") != std::string_view::npos) {
        return std::nullopt;
    }
    std::error_code ec;
    auto expected_dir = package_directory / "files";
    auto files_dir = std::filesystem::canonical(expected_dir, ec);
    if (ec || files_dir != expected_dir || !std::filesystem::is_directory(files_dir, ec)) {
        return std::nullopt;
    }
    auto file = std::filesystem::canonical(files_dir / std::string(filename), ec);
    if (ec || !kaiwu::base::is_path_within(files_dir, file)) {
        return std::nullopt;
    }
    auto ext = kaiwu::base::path_to_utf8(file.extension());
    if (!iequals_ascii(ext, ".woff2") || !std::filesystem::is_regular_file(file, ec)) {
        return std::nullopt;
    }
    return kaiwu::base::read_file_bytes(file);
}

// Matches `\A/fonts/([a-z0-9-]+)/([a-z0-9._-]+\.woff2)\z`
bool parse_font_asset_path(
    std::string_view path,
    std::string_view& font_id_out,
    std::string_view& filename_out) {
    if (!kaiwu::base::starts_with(path, "/fonts/")) return false;
    std::string_view rest = path.substr(7);
    size_t slash = rest.find('/');
    if (slash == std::string_view::npos || slash == 0) return false;
    std::string_view fid = rest.substr(0, slash);
    std::string_view fname = rest.substr(slash + 1);
    if (fname.size() <= 6 || fname.find('/') != std::string_view::npos) return false;
    for (unsigned char c : fid) {
        if (!((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '-')) return false;
    }
    for (unsigned char c : fname) {
        if (!((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '.' || c == '_' || c == '-')) {
            return false;
        }
    }
    if (!kaiwu::base::ends_with(fname, ".woff2")) return false;
    font_id_out = fid;
    filename_out = fname;
    return true;
}

bool match_family_in_html(std::string_view html, std::string_view family) {
    auto parts = kaiwu::base::split_string(family, ' ');
    if (parts.empty()) return false;
    const std::string& first = parts[0];

    for (size_t i = 0; i + first.size() <= html.size(); ++i) {
        if (!iequals_ascii(html.substr(i, first.size()), first)) continue;
        // Boundary before start
        if (i > 0 && is_ascii_word_dash(static_cast<unsigned char>(html[i - 1]))) {
            continue;
        }
        size_t p = i + first.size();
        bool matched_all = true;
        for (size_t k = 1; k < parts.size(); ++k) {
            size_t ws_start = p;
            while (p < html.size()) {
                size_t next = p;
                uint32_t cp = decode_utf8(html, next);
                if (!is_js_whitespace(cp)) break;
                p = next;
            }
            if (p == ws_start) {
                matched_all = false;
                break;
            }
            const std::string& part = parts[k];
            if (p + part.size() > html.size() || !iequals_ascii(html.substr(p, part.size()), part)) {
                matched_all = false;
                break;
            }
            p += part.size();
        }
        if (!matched_all) continue;
        // Boundary after end
        if (p < html.size() && is_ascii_word_dash(static_cast<unsigned char>(html[p]))) {
            continue;
        }
        return true;
    }
    return false;
}

std::vector<uint32_t> collect_code_points(std::string_view html) {
    std::set<uint32_t> pts;
    for (uint32_t cp = 0x20; cp <= 0x7E; ++cp) pts.insert(cp);
    size_t pos = 0;
    while (pos < kEngineeringPunctuation.size()) {
        pts.insert(decode_utf8(kEngineeringPunctuation, pos));
    }
    pos = 0;
    while (pos < html.size()) {
        pts.insert(decode_utf8(html, pos));
    }
    return std::vector<uint32_t>(pts.begin(), pts.end());
}

kaiwu::base::Sha256Digest compute_inline_cache_key(
    const std::vector<KaiwuFontId>& families,
    const std::vector<uint32_t>& code_points) {
    std::vector<uint8_t> buf;
    buf.reserve(families.size() * 16 + 1 + code_points.size() * 4);
    for (auto id : families) {
        auto s = to_string(id);
        buf.insert(buf.end(), s.begin(), s.end());
        buf.push_back(0);
    }
    buf.push_back(255);
    for (uint32_t cp : code_points) {
        buf.push_back(static_cast<uint8_t>(cp & 0xFFu));
        buf.push_back(static_cast<uint8_t>((cp >> 8) & 0xFFu));
        buf.push_back(static_cast<uint8_t>((cp >> 16) & 0xFFu));
        buf.push_back(static_cast<uint8_t>((cp >> 24) & 0xFFu));
    }
    return kaiwu::base::sha256(buf);
}

size_t find_close_head(std::string_view html) {
    for (size_t i = 0; i + 7 <= html.size(); ++i) {
        if (!iequals_ascii(html.substr(i, 6), "</head")) continue;
        size_t p = i + 6;
        while (p < html.size()) {
            size_t next = p;
            uint32_t cp = decode_utf8(html, next);
            if (!is_js_whitespace(cp)) break;
            p = next;
        }
        if (p < html.size() && html[p] == '>') {
            return i;
        }
    }
    return std::string_view::npos;
}

std::string insert_fonts_tag(std::string_view html, std::string_view tag) {
    if (size_t pos = html.find(KAIWU_FONTS_ANCHOR); pos != std::string_view::npos) {
        std::string out;
        out.reserve(html.size() - KAIWU_FONTS_ANCHOR.size() + tag.size());
        out.append(html.substr(0, pos));
        out.append(tag);
        out.append(html.substr(pos + KAIWU_FONTS_ANCHOR.size()));
        return out;
    }
    std::string out(html);
    if (size_t close_head = find_close_head(html); close_head != std::string_view::npos) {
        out.insert(close_head, tag);
    }
    return out;
}

bool has_url_scheme(std::string_view s) {
    if (s.empty()) return false;
    unsigned char c0 = static_cast<unsigned char>(s[0]);
    if (!((c0 >= 'a' && c0 <= 'z') || (c0 >= 'A' && c0 <= 'Z'))) return false;
    for (size_t i = 1; i < s.size(); ++i) {
        unsigned char c = static_cast<unsigned char>(s[i]);
        if (c == ':') return true;
        if (!((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')
            || (c >= '0' && c <= '9') || c == '+' || c == '.' || c == '-')) {
            return false;
        }
    }
    return false;
}

struct InstalledFont {
    std::filesystem::path directory;
    std::vector<FontFace> faces;
};

struct InlineCache {
    std::deque<std::pair<kaiwu::base::Sha256Digest, InlineFontsResult>> entries;

    std::optional<InlineFontsResult> get(const kaiwu::base::Sha256Digest& key) {
        for (auto it = entries.begin(); it != entries.end(); ++it) {
            if (it->first == key) {
                auto entry = std::move(*it);
                entries.erase(it);
                InlineFontsResult copy = entry.second;
                entries.push_back(std::move(entry));
                return copy;
            }
        }
        return std::nullopt;
    }

    void insert(const kaiwu::base::Sha256Digest& key, InlineFontsResult result) {
        entries.erase(
            std::remove_if(entries.begin(), entries.end(), [&](const auto& e) { return e.first == key; }),
            entries.end());
        if (entries.size() == kCacheCapacity) {
            entries.pop_front();
        }
        entries.emplace_back(key, std::move(result));
    }
};

} // namespace

struct FontRegistry::Impl {
    std::map<KaiwuFontId, InstalledFont> fonts;
    mutable std::mutex default_css_mutex;
    mutable std::optional<std::string> default_css;
    mutable std::mutex inline_cache_mutex;
    mutable InlineCache inline_cache;

    std::string build_css(std::string_view base) const {
        std::string css;
        for (const auto& source : kaiwu_font_catalog()) {
            const auto& installed = fonts.at(source.id);
            for (const auto& face : installed.faces) {
                std::string url = std::string(base) + "/" + std::string(to_string(source.id)) + "/" + face.filename;
                append_face_css(face, css, url);
            }
        }
        return css;
    }

    const std::string& get_or_init_default_css() const {
        std::lock_guard<std::mutex> lock(default_css_mutex);
        if (!default_css.has_value()) {
            default_css = build_css(kDefaultBasePath);
        }
        return *default_css;
    }
};

FontRegistry::FontRegistry(std::unique_ptr<Impl> impl) : impl_(std::move(impl)) {}
FontRegistry::~FontRegistry() = default;
FontRegistry::FontRegistry(FontRegistry&&) noexcept = default;
FontRegistry& FontRegistry::operator=(FontRegistry&&) noexcept = default;

FontRegistry FontRegistry::from_repo_root(const std::filesystem::path& repo_root) {
    auto impl = std::make_unique<Impl>();
    for (const auto& source : kaiwu_font_catalog()) {
        auto dir = locate_font_package(repo_root, source.package_name);
        std::vector<FontFace> faces;
        for (auto entry : source.css_entries) {
            auto parsed = read_font_faces(source, dir / std::string(entry));
            faces.insert(faces.end(), std::make_move_iterator(parsed.begin()), std::make_move_iterator(parsed.end()));
        }
        impl->fonts.emplace(source.id, InstalledFont{std::move(dir), std::move(faces)});
    }
    return FontRegistry(std::move(impl));
}

const std::vector<FontFace>& FontRegistry::get_font_faces(KaiwuFontId font_id) const {
    auto it = impl_->fonts.find(font_id);
    if (it == impl_->fonts.end()) {
        throw FontError::unknown_font(to_string(font_id));
    }
    return it->second.faces;
}

std::string FontRegistry::get_fonts_css(std::string_view base_path) const {
    if (kaiwu::base::starts_with(base_path, "//")) {
        throw FontError::invalid_base_path();
    }
    for (unsigned char c : base_path) {
        bool ok = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')
            || (c >= '0' && c <= '9')
            || c == '.' || c == '_' || c == '/' || c == '%' || c == '~' || c == '-';
        if (!ok) {
            throw FontError::invalid_base_path();
        }
    }
    std::string_view base = base_path;
    while (!base.empty() && base.back() == '/') {
        base.remove_suffix(1);
    }
    if (base == kDefaultBasePath) {
        return impl_->get_or_init_default_css();
    }
    return impl_->build_css(base);
}

std::optional<ResolvedFontAsset> FontRegistry::resolve_font_asset(std::string_view request_pathname) const {
    if (request_pathname == DEFAULT_FONT_STYLESHEET_PATH) {
        const std::string& css = impl_->get_or_init_default_css();
        return ResolvedFontAsset{
            std::vector<uint8_t>(css.begin(), css.end()),
            "text/css; charset=utf-8",
            "public, max-age=86400",
        };
    }
    std::string_view fid_str, filename;
    if (!parse_font_asset_path(request_pathname, fid_str, filename)) {
        return std::nullopt;
    }
    auto fid = parse_font_id(fid_str);
    if (!fid.has_value()) return std::nullopt;
    auto it = impl_->fonts.find(*fid);
    if (it == impl_->fonts.end()) return std::nullopt;
    auto content = read_font_file(it->second.directory, filename);
    if (!content.has_value()) return std::nullopt;
    return ResolvedFontAsset{
        std::move(*content),
        "font/woff2",
        "public, max-age=31536000, immutable",
    };
}

std::vector<KaiwuFontId> detect_referenced_font_ids(std::string_view html) {
    std::vector<KaiwuFontId> families;
    for (const auto& entry : kaiwu_font_catalog()) {
        if (match_family_in_html(html, entry.family)) {
            families.push_back(entry.id);
        }
    }
    if (families.empty()) {
        families.push_back(KaiwuFontId::Inter);
        families.push_back(KaiwuFontId::JetBrainsMono);
    }
    bool has_cjk_font = std::find(families.begin(), families.end(), KaiwuFontId::NotoSansSc) != families.end()
        || std::find(families.begin(), families.end(), KaiwuFontId::NotoSerifSc) != families.end();
    if (!has_cjk_font) {
        size_t pos = 0;
        while (pos < html.size()) {
            uint32_t cp = decode_utf8(html, pos);
            if (cp >= 0x4E00 && cp <= 0x9FFF) {
                families.push_back(KaiwuFontId::NotoSansSc);
                break;
            }
        }
    }
    return families;
}

std::vector<CodePointRange> parse_unicode_ranges(std::string_view value) {
    std::vector<CodePointRange> ranges;
    size_t pos = 0;
    while (pos <= value.size()) {
        size_t comma = value.find(',', pos);
        std::string_view part = (comma == std::string_view::npos)
            ? value.substr(pos)
            : value.substr(pos, comma - pos);
        std::string trimmed = kaiwu::base::trim_ascii(part);

        auto fail = [&]() -> std::vector<CodePointRange> {
            throw FontError::invalid_unicode_range(part);
        };
        if (trimmed.size() < 3 || !iequals_ascii(std::string_view(trimmed).substr(0, 2), "U+")) {
            return fail();
        }
        std::string_view body = std::string_view(trimmed).substr(2);
        size_t dash = body.find('-');
        std::string_view left = (dash == std::string_view::npos) ? body : body.substr(0, dash);
        std::optional<std::string_view> right;
        if (dash != std::string_view::npos) {
            right = body.substr(dash + 1);
        }

        auto is_hex = [](char c) {
            return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
        };
        if (left.empty() || left.size() > 6) return fail();
        for (char c : left) {
            if (!is_hex(c) && c != '?') return fail();
        }
        if (right.has_value()) {
            if (right->empty() || right->size() > 6) return fail();
            for (char c : *right) {
                if (!is_hex(c)) return fail();
            }
        }

        std::string start_hex(left);
        std::replace(start_hex.begin(), start_hex.end(), '?', '0');
        uint32_t start = static_cast<uint32_t>(std::stoul(start_hex, nullptr, 16));

        uint32_t end = 0;
        if (right.has_value()) {
            end = static_cast<uint32_t>(std::stoul(std::string(*right), nullptr, 16));
        } else {
            std::string end_hex(left);
            std::replace(end_hex.begin(), end_hex.end(), '?', 'F');
            end = static_cast<uint32_t>(std::stoul(end_hex, nullptr, 16));
        }
        ranges.push_back(CodePointRange{start, end});

        if (comma == std::string_view::npos) break;
        pos = comma + 1;
    }

    std::sort(ranges.begin(), ranges.end(), [](const CodePointRange& a, const CodePointRange& b) {
        return a.start < b.start;
    });
    return ranges;
}

std::vector<uint32_t> intersect_code_points(
    const std::vector<uint32_t>& code_points,
    std::optional<std::string_view> unicode_range) {
    if (!unicode_range.has_value() || unicode_range->empty()) {
        return code_points;
    }
    auto ranges = parse_unicode_ranges(*unicode_range);
    size_t r_idx = 0;
    std::vector<uint32_t> out;
    for (uint32_t point : code_points) {
        while (r_idx < ranges.size() && ranges[r_idx].end < point) {
            ++r_idx;
        }
        if (r_idx >= ranges.size()) break;
        if (point >= ranges[r_idx].start) {
            out.push_back(point);
        }
    }
    return out;
}

InlineFontsResult FontRegistry::build_inline_fonts_style_tag(
    std::string_view html,
    const std::optional<std::vector<KaiwuFontId>>& families_opt) const {
    std::vector<KaiwuFontId> families;
    if (families_opt.has_value()) {
        for (auto id : *families_opt) {
            if (std::find(families.begin(), families.end(), id) == families.end()) {
                families.push_back(id);
            }
        }
    } else {
        families = detect_referenced_font_ids(html);
    }

    auto code_points = collect_code_points(html);
    auto key = compute_inline_cache_key(families, code_points);
    {
        std::lock_guard<std::mutex> lock(impl_->inline_cache_mutex);
        if (auto cached = impl_->inline_cache.get(key); cached.has_value()) {
            return *cached;
        }
    }

    std::string css;
    size_t face_count = 0;
    size_t total_bytes = 0;
    for (auto id : families) {
        for (const auto& face : get_font_faces(id)) {
            std::optional<std::string_view> ur;
            if (face.unicode_range.has_value()) ur = *face.unicode_range;
            if (intersect_code_points(code_points, ur).empty()) {
                continue;
            }
            std::string path = "/fonts/" + std::string(to_string(id)) + "/" + face.filename;
            auto asset = resolve_font_asset(path);
            if (!asset.has_value()) {
                throw FontError::missing_asset(path);
            }
            std::string data_url = "data:font/woff2;base64," + kaiwu::base::base64_encode(asset->content);
            append_face_css(face, css, data_url);
            ++face_count;
            total_bytes += asset->content.size();
        }
    }

    InlineFontsResult result;
    result.style_tag = "<style data-kaiwu-fonts=\"inline\">" + css + "</style>";
    result.css = std::move(css);
    result.families = std::move(families);
    result.face_count = face_count;
    result.total_bytes = total_bytes;

    {
        std::lock_guard<std::mutex> lock(impl_->inline_cache_mutex);
        impl_->inline_cache.insert(key, result);
    }
    return result;
}

std::pair<std::string, InlineFontsResult> FontRegistry::inject_inline_fonts(
    std::string_view html,
    const std::optional<std::vector<KaiwuFontId>>& families) const {
    auto result = build_inline_fonts_style_tag(html, families);
    std::string injected = insert_fonts_tag(html, result.style_tag);
    return {std::move(injected), std::move(result)};
}

std::string inject_fonts_link(std::string_view html, std::string_view href) {
    // Trim unicode whitespace + BOM from both ends for scheme check.
    size_t start = 0;
    while (start < href.size()) {
        size_t next = start;
        uint32_t cp = decode_utf8(href, next);
        if (!is_unicode_whitespace_or_bom(cp)) break;
        start = next;
    }
    size_t end = start;
    size_t scan = start;
    while (scan < href.size()) {
        size_t next = scan;
        uint32_t cp = decode_utf8(href, next);
        if (!is_unicode_whitespace_or_bom(cp)) end = next;
        scan = next;
    }
    std::string_view trimmed = href.substr(start, end - start);

    if (has_url_scheme(trimmed) || href.find("//") != std::string_view::npos) {
        throw FontError::invalid_href();
    }
    size_t pos = 0;
    while (pos < href.size()) {
        uint32_t cp = decode_utf8(href, pos);
        if (cp == '\\' || is_unicode_control(cp)) {
            throw FontError::invalid_href();
        }
    }

    std::string escaped;
    escaped.reserve(href.size());
    for (char c : href) {
        switch (c) {
            case '&': escaped += "&amp;"; break;
            case '"': escaped += "&quot;"; break;
            case '<': escaped += "&lt;"; break;
            default: escaped.push_back(c); break;
        }
    }
    std::string tag = "<link rel=\"stylesheet\" href=\"" + escaped + "\" data-kaiwu-fonts=\"link\">";
    return insert_fonts_tag(html, tag);
}

} // namespace kaiwu::fonts
