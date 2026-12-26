#include "preview/preview.hpp"
#include "preview/preview_helpers.hpp"

#include <cctype>

namespace kaiwu::preview {

using namespace detail;

namespace {

constexpr std::string_view kBridgeAnchor = "<!-- KAIWU_V35_BRIDGE_SCRIPT -->";

void insert_before_close(std::string& html, std::string_view prefix, std::string_view markup) {
    if (markup.empty() || html.size() < prefix.size()) return;
    for (size_t i = 0; i + prefix.size() <= html.size(); ++i) {
        if (!iequals_ascii(std::string_view(html).substr(i, prefix.size()), prefix)) {
            continue;
        }
        size_t p = i + prefix.size();
        while (p < html.size() && std::isspace(static_cast<unsigned char>(html[p]))) {
            ++p;
        }
        if (p < html.size() && html[p] == '>') {
            html.insert(i, markup);
            return;
        }
    }
}

} // namespace

std::string render_legacy_template_html(
    std::string_view template_html,
    std::string_view revision,
    std::string_view control_origin,
    std::optional<std::string_view> scoped_patch_css,
    const kaiwu::fonts::FontRegistry* fonts) {
    std::string with_fonts;
    if (fonts != nullptr) {
        try {
            with_fonts = kaiwu::fonts::inject_fonts_link(template_html, kaiwu::fonts::DEFAULT_FONT_STYLESHEET_PATH);
        } catch (const kaiwu::fonts::FontError& err) {
            throw PreviewError(err);
        }
    } else {
        with_fonts = replace_first(template_html, kaiwu::fonts::KAIWU_FONTS_ANCHOR, "");
    }

    std::string script = build_sandbox_bridge_script(revision, control_origin, BridgeMode::Template);
    std::string html;
    if (with_fonts.find(kBridgeAnchor) != std::string::npos) {
        html = replace_first(with_fonts, kBridgeAnchor, script);
    } else {
        html = std::move(with_fonts);
        insert_before_close(html, "</body", script + "\n");
    }
    insert_before_close(html, "</head", patch_style(scoped_patch_css));
    return html;
}

} // namespace kaiwu::preview
