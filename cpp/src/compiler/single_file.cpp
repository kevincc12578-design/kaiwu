#include "compiler/single_file.hpp"
#include "compiler/bundle.hpp"
#include "compiler/scaffold.hpp"
#include "compiler/shell_styles.hpp"

#include <cctype>
#include <map>

#include "base/json.hpp"

namespace kaiwu::compiler {

using namespace kaiwu::contracts;
using kaiwu::base::Json;

namespace {

constexpr std::string_view PAGE_RESET =
    "html, body {\n"
    "  margin: 0;\n"
    "  padding: 0;\n"
    "  width: 100%;\n"
    "  max-width: 100%;\n"
    "  overflow-x: clip;\n"
    "  background-color: var(--kw-bg);\n"
    "  color: var(--kw-ink);\n"
    "  font-family: var(--kw-font-sans);\n"
    "}\n";

std::string escape_json_for_script(std::string_view json) {
    std::string out;
    out.reserve(json.size());
    for (char c : json) {
        if (c == '<') out += "\\u003c";
        else if (c == '>') out += "\\u003e";
        else if (c == '&') out += "\\u0026";
        else out.push_back(c);
    }
    return out;
}

std::string safe_script(std::string_view js) {
    // Case-insensitive replace "</script" with "<\/script"
    std::string out;
    out.reserve(js.size());
    constexpr std::string_view needle = "</script";
    size_t i = 0;
    while (i < js.size()) {
        if (i + needle.size() <= js.size()) {
            bool match = true;
            for (size_t j = 0; j < needle.size(); ++j) {
                if (std::tolower(static_cast<unsigned char>(js[i + j])) != needle[j]) {
                    match = false;
                    break;
                }
            }
            if (match) {
                out += "<\\/script";
                i += needle.size();
                continue;
            }
        }
        out.push_back(js[i]);
        ++i;
    }
    return out;
}

void append_style(std::string& html, std::string_view id, std::string_view css) {
    html += "  <style id=\"" + detail::html_attr(id) + "\">\n";
    html += detail::safe_style(css);
    html += "\n  </style>\n";
}

} // namespace

std::string_view to_string(FontMode mode) {
    switch (mode) {
        case FontMode::Inline: return "inline";
        case FontMode::Link: return "link";
        case FontMode::None: return "none";
    }
    return "inline";
}

FontMode parse_font_mode(std::string_view s) {
    if (s == "inline") return FontMode::Inline;
    if (s == "link") return FontMode::Link;
    if (s == "none") return FontMode::None;
    throw CompilerError::serialize("unknown font mode: " + std::string(s));
}

Json SingleFileOutput::to_json() const {
    Json::Array ids;
    for (const auto& id : component_ids) ids.emplace_back(id);
    return Json::object({
        {"html", html},
        {"artifactHash", artifact_hash},
        {"componentIds", Json(std::move(ids))},
        {"fromCache", from_cache},
    });
}

EUContractGraph normalize_artifact_contract(const EUContractGraph& contract) {
    std::string revision = compute_visual_contract_hash_value(to_json(contract));
    EUContractGraph normalized = contract;
    normalized.revision = std::move(revision);
    normalized.assumptions.clear();
    return normalized;
}

SingleFileOutput build_single_file_html(
    const std::filesystem::path& repo_root,
    const CatalogLoader& catalog,
    const kaiwu::fonts::FontRegistry& fonts,
    const EUContractGraph& contract_in,
    const SingleFileOptions& options) {
    auto issues = contract_in.validate();
    if (!issues.empty()) {
        std::string joined;
        for (size_t i = 0; i < issues.size(); ++i) {
            if (i > 0) joined.push_back('\n');
            joined += issues[i];
        }
        throw CompilerError::invalid_contract(std::move(joined));
    }

    EUContractGraph normalized_holder;
    const EUContractGraph* contract = &contract_in;
    if (!options.include_bridge) {
        normalized_holder = normalize_artifact_contract(contract_in);
        contract = &normalized_holder;
    }

    auto ids = detail::contract_component_ids(catalog, *contract);
    const std::filesystem::path* cache_ptr =
        options.bundle_cache_dir.has_value() ? &(*options.bundle_cache_dir) : nullptr;
    auto bundled = detail::build_or_load_bundle(repo_root, catalog, ids, cache_ptr);

    const auto* root_node = detail::contract_root(*contract);
    const ComponentRefContract* reference =
        (root_node && root_node->component_ref.has_value()) ? &(*root_node->component_ref) : nullptr;
    auto root_style =
        reference ? detail::shell_style(catalog, reference->registry_id) : std::nullopt;
    const detail::ShellStyle* root_style_ptr = root_style.has_value() ? &(*root_style) : nullptr;
    static const std::map<std::string, ParamValue> kEmptyParams;
    const auto& root_params = reference ? reference->param_overrides : kEmptyParams;

    std::string_view mode = detail::resolve_shell_mode(contract->recipe_id, root_params, root_style_ptr);
    std::string html_tag = detail::html_open_tag(root_style_ptr, root_params, mode, true);

    std::string html =
        "<!doctype html>\n" + html_tag + "\n<head>\n"
        "  <meta charset=\"utf-8\" />\n"
        "  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" />\n"
        "  <title>" + detail::html_text(contract->title) + "</title>\n";
    if (options.font_mode != FontMode::None) {
        html += "  " + std::string(kaiwu::fonts::KAIWU_FONTS_ANCHOR) + "\n";
    }

    bool layered = false;
    for (const auto& id : ids) {
        if (auto sh = detail::shell_style(catalog, id); sh.has_value()) {
            layered = layered || sh->meta->layered;
            append_style(html, sh->meta->style_id, sh->css);
        }
    }

    std::string recipe = detail::recipe_css(catalog.recipe(contract->recipe_id), mode, layered);
    std::string atoms = detail::contract_atom_css(*contract, layered, "--kw-bound-atom-");
    std::string_view reset = layered ? std::string_view{} : PAGE_RESET;
    std::string tokens = recipe + "\n" + atoms + "\n" + std::string(reset);
    html += "  <style id=\"kaiwu-tokens\">\n";
    html += detail::safe_style(tokens);
    html += "  </style>\n";

    if (options.scoped_patch_css.has_value()) {
        std::string_view trimmed = detail::js_trim(*options.scoped_patch_css);
        if (!trimmed.empty()) {
            append_style(html, "kaiwu-patch-eu", trimmed);
        }
    }

    Json payload_obj = Json::object({
        {"contract", to_json(*contract)},
        {"paramOverridesByEuId", Json::object()},
        {"mode", std::string(mode)},
        {"lowGpu", false},
        {"includeBridge", options.include_bridge},
    });
    if (options.include_bridge && options.control_origin.has_value()) {
        payload_obj["controlOrigin"] = detail::resolve_control_origin(*options.control_origin);
    }
    std::string payload = escape_json_for_script(kaiwu::base::dump_json(payload_obj));
    std::string script_safe = safe_script(*bundled.script);

    html += "</head>\n<body>\n"
            "  <div id=\"root\"></div>\n"
            "  <script id=\"kaiwu-bootstrap\" type=\"application/json\">" + payload + "</script>\n"
            "  <script>" + script_safe + "</script>\n"
            "</body>\n</html>\n";

    try {
        switch (options.font_mode) {
            case FontMode::Inline:
                html = fonts.inject_inline_fonts(html, std::nullopt).first;
                break;
            case FontMode::Link:
                html = kaiwu::fonts::inject_fonts_link(html, kaiwu::fonts::DEFAULT_FONT_STYLESHEET_PATH);
                break;
            case FontMode::None:
                break;
        }
    } catch (const kaiwu::fonts::FontError& e) {
        throw CompilerError::font(e.what());
    }

    std::string artifact_hash = hash_canonical_value(Json::object({
        {"target", "single-file-html"},
        {"html", html},
    }));

    return SingleFileOutput{
        std::move(html),
        std::move(artifact_hash),
        std::move(ids),
        bundled.from_cache,
    };
}

} // namespace kaiwu::compiler
