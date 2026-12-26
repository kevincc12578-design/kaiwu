#include "compiler/shell_styles.hpp"
#include "compiler/compiler_files.hpp"

#include <algorithm>
#include <array>
#include <cctype>
#include <set>

#include "base/fs_util.hpp"

namespace kaiwu::compiler::detail {

using namespace kaiwu::contracts;

namespace {

constexpr std::string_view RECIPE_EFFECTS_CSS = R"(.kw-root, .kw-root *, .kw-root *::before, .kw-root *::after {
  box-sizing: border-box;
}

.kw-root {
  font-family: var(--kw-font-sans);
  color: var(--kw-ink);
  background-color: var(--kw-bg);
  border-color: var(--kw-border);
  -webkit-font-smoothing: antialiased;
}

.kw-root :focus-visible {
  outline: 2px solid var(--kw-accent);
  outline-offset: 2px;
}

.kw-root [data-kaiwu-active="true"] {
  outline: 2px solid var(--kw-accent);
  outline-offset: 3px;
  box-shadow: 0 0 0 5px var(--kw-specular);
}

@keyframes kw-orbit-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@keyframes kw-orbit-pulse {
  0%, 100% { opacity: 0.36; transform: rotate(var(--kw-dot-angle, 0deg)) translateY(-21px) scale(0.84); }
  50% { opacity: 1; transform: rotate(var(--kw-dot-angle, 0deg)) translateY(-21px) scale(1.08); }
}

@keyframes kw-spark-burst {
  0% { opacity: 1; transform: translate(-50%, -50%) rotate(var(--kw-spark-angle, 0deg)) translateY(-8px) scaleY(0.7); }
  100% { opacity: 0; transform: translate(-50%, -50%) rotate(var(--kw-spark-angle, 0deg)) translateY(-30px) scaleY(1.25); }
}

@media (prefers-reduced-motion: reduce) {
  .kw-root, .kw-root *, .kw-root *::before, .kw-root *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
}

[data-kw-reduced-motion="true"], [data-kw-reduced-motion="true"] *, [data-kw-reduced-motion="true"] *::before, [data-kw-reduced-motion="true"] *::after {
  animation-duration: 0.001ms !important;
  animation-iteration-count: 1 !important;
  transition-duration: 0.001ms !important;
  scroll-behavior: auto !important;
})";

constexpr std::array<std::string_view, 20> RECIPE_TOKEN_ORDER = {
    "--kw-bg",
    "--kw-surface",
    "--kw-surface-elevated",
    "--kw-border",
    "--kw-ink",
    "--kw-ink-muted",
    "--kw-accent",
    "--kw-accent-ink",
    "--kw-pass",
    "--kw-warn",
    "--kw-fail",
    "--kw-specular",
    "--kw-radius-sm",
    "--kw-radius-md",
    "--kw-radius-lg",
    "--kw-font-sans",
    "--kw-font-mono",
    "--kw-shadow-sm",
    "--kw-shadow-md",
    "--kw-shadow-lg",
};

std::optional<std::string_view> parse_mode(std::string_view value) {
    if (value == "light") return "light";
    if (value == "dark") return "dark";
    return std::nullopt;
}

std::string format_number_plain(double v) {
    return kaiwu::base::format_ecmascript_number(v);
}

} // namespace

std::optional<ShellStyle> shell_style(const CatalogLoader& catalog, std::string_view id) {
    const auto* manifest = catalog.get_component(id);
    if (!manifest || !manifest->shell_meta.has_value()) return std::nullopt;
    auto css = catalog.get_shell_style(id);
    if (!css.has_value()) return std::nullopt;
    return ShellStyle{&(*manifest->shell_meta), *css};
}

std::vector<std::string> contract_component_ids(
    const CatalogLoader& catalog,
    const EUContractGraph& contract) {
    std::set<std::string> ids;
    for (const auto& node : contract.nodes) {
        if (node.component_ref.has_value() &&
            catalog.get_component(node.component_ref->registry_id) != nullptr) {
            ids.insert(node.component_ref->registry_id);
        }
    }
    return std::vector<std::string>(ids.begin(), ids.end());
}

const EUContractNode* contract_root(const EUContractGraph& contract) {
    for (const auto& node : contract.nodes) {
        if (node.id == contract.root_id) return &node;
    }
    return contract.nodes.empty() ? nullptr : &contract.nodes.front();
}

std::string_view recipe_default_mode(RecipeId recipe) {
    switch (recipe) {
        case RecipeId::ProWorkbench: return "light";
        case RecipeId::TactileEditorial: return "dark";
    }
    return "light";
}

std::string_view resolve_shell_mode(
    RecipeId recipe,
    const std::map<std::string, ParamValue>& params,
    const ShellStyle* shell) {
    if (auto it = params.find("theme");
        it != params.end() && it->second.kind == ParamValue::Kind::Text) {
        if (auto m = parse_mode(it->second.text_val); m.has_value()) {
            return *m;
        }
    }
    if (shell && shell->meta && shell->meta->html_attr_map.has_value() &&
        shell->meta->default_html_attrs.has_value()) {
        if (auto tit = shell->meta->html_attr_map->find("theme");
            tit != shell->meta->html_attr_map->end()) {
            if (auto dit = shell->meta->default_html_attrs->find(tit->second);
                dit != shell->meta->default_html_attrs->end()) {
                if (auto m = parse_mode(dit->second); m.has_value()) {
                    return *m;
                }
            }
        }
    }
    return recipe_default_mode(recipe);
}

std::string html_text(std::string_view text) {
    std::string out;
    out.reserve(text.size());
    for (char c : text) {
        switch (c) {
            case '&': out += "&amp;"; break;
            case '<': out += "&lt;"; break;
            case '>': out += "&gt;"; break;
            case '"': out += "&quot;"; break;
            default: out.push_back(c); break;
        }
    }
    return out;
}

std::string html_attr(std::string_view text) {
    std::string out;
    out.reserve(text.size());
    for (char c : text) {
        switch (c) {
            case '&': out += "&amp;"; break;
            case '<': out += "&lt;"; break;
            case '>': out += "&gt;"; break;
            case '"': out += "&quot;"; break;
            case '\'': out += "&#39;"; break;
            default: out.push_back(c); break;
        }
    }
    return out;
}

std::string html_open_tag(
    const ShellStyle* shell,
    const std::map<std::string, ParamValue>& params,
    std::string_view mode,
    bool include_mode) {
    std::string_view language =
        (shell && shell->meta && shell->meta->html_lang.has_value())
            ? std::string_view(*shell->meta->html_lang)
            : std::string_view("zh-CN");
    std::map<std::string, std::string> attrs;
    if (shell && shell->meta) {
        if (shell->meta->default_html_attrs.has_value()) {
            for (const auto& [name, val] : *shell->meta->default_html_attrs) {
                attrs[name] = val;
            }
        }
        if (shell->meta->html_attr_map.has_value()) {
            for (const auto& [param, attr] : *shell->meta->html_attr_map) {
                std::string_view val;
                if (param == "theme") {
                    val = mode;
                } else if (auto it = params.find(param);
                           it != params.end() && it->second.kind == ParamValue::Kind::Text) {
                    val = js_trim(it->second.text_val);
                } else {
                    continue;
                }
                if (!val.empty()) {
                    attrs[attr] = std::string(val);
                }
            }
        }
    }

    std::string html = "<html lang=\"" + html_attr(language) + "\"";
    for (std::string_view name : {"data-theme", "data-palette", "data-layout"}) {
        auto it = attrs.find(std::string(name));
        if (it != attrs.end()) {
            html += " " + std::string(name) + "=\"" + html_attr(it->second) + "\"";
            attrs.erase(it);
        }
    }
    if (include_mode) {
        attrs["data-kw-mode"] = std::string(mode);
    }
    for (const auto& [name, val] : attrs) {
        bool valid_attr = kaiwu::base::starts_with(name, "data-") &&
                          std::all_of(name.begin(), name.end(), [](unsigned char ch) {
                              return std::isalnum(ch) || ch == '-';
                          });
        if (valid_attr) {
            html += " " + name + "=\"" + html_attr(val) + "\"";
        }
    }
    html.push_back('>');
    return html;
}

std::string recipe_css(
    const ArtDirectionRecipe& recipe,
    std::string_view mode,
    bool layered) {
    std::string css;
    if (layered) {
        css = "@layer tokens {\n";
    } else {
        std::string_view id = (recipe.id == RecipeId::ProWorkbench)
                                  ? "pro-workbench"
                                  : "tactile-editorial";
        css = "/* Kaiwu v3.5 Art Direction Tokens · " + std::string(id) +
              " (" + std::string(mode) + ") */\n";
    }
    const auto& light = recipe.modes.light;
    const auto& dark = recipe.modes.dark;
    const auto& primary = (mode == "dark") ? dark : light;
    std::string_view indent = layered ? "  " : "";

    struct Block {
        std::string_view selector;
        const std::map<std::string, std::string>* tokens;
    };
    std::array<Block, 3> blocks = {{
        {":root", &primary},
        {"[data-kw-mode=\"light\"]", &light},
        {"[data-kw-mode=\"dark\"]", &dark},
    }};

    for (const auto& block : blocks) {
        css += std::string(indent) + std::string(block.selector) + " {\n";
        for (std::string_view key : RECIPE_TOKEN_ORDER) {
            auto it = block.tokens->find(std::string(key));
            if (it != block.tokens->end()) {
                css += std::string(indent) + "  " + it->first + ": " + it->second + ";\n";
            }
        }
        for (const auto& [key, val] : *block.tokens) {
            bool in_order = std::find(RECIPE_TOKEN_ORDER.begin(), RECIPE_TOKEN_ORDER.end(), key) !=
                            RECIPE_TOKEN_ORDER.end();
            if (!in_order) {
                css += std::string(indent) + "  " + key + ": " + val + ";\n";
            }
        }
        if (block.selector == ":root") {
            css += std::string(indent) + "  --kw-ease-standard: " + recipe.motion.easing_standard + ";\n";
            css += std::string(indent) + "  --kw-dur-fast: " + format_number_plain(recipe.motion.duration_fast_ms) + "ms;\n";
            css += std::string(indent) + "  --kw-dur-base: " + format_number_plain(recipe.motion.duration_base_ms) + "ms;\n";
        }
        css += std::string(indent) + "}\n";
        if (!layered) {
            css.push_back('\n');
        }
    }
    css += layered ? std::string_view("}") : RECIPE_EFFECTS_CSS;
    return css;
}

std::string contract_atom_css(
    const EUContractGraph& contract,
    bool layered,
    std::string_view reference_prefix) {
    const auto& atoms = contract.atoms;
    std::array<const std::map<std::string, AtomEntry>*, 6> sections = {
        &atoms.surface,
        &atoms.typography,
        &atoms.layout,
        &atoms.motion,
        &atoms.spatial3d,
        &atoms.narrative,
    };
    std::vector<std::pair<std::string_view, std::string>> declarations;
    for (const auto* section : sections) {
        std::vector<const AtomEntry*> entries;
        entries.reserve(section->size());
        for (const auto& [_, entry] : *section) entries.push_back(&entry);
        std::sort(entries.begin(), entries.end(), [](const AtomEntry* a, const AtomEntry* b) {
            return kaiwu::base::to_lower_ascii(a->atom_id) < kaiwu::base::to_lower_ascii(b->atom_id);
        });
        for (const auto* entry : entries) {
            if (!entry->css_var.has_value() || !kaiwu::base::starts_with(*entry->css_var, "--")) {
                continue;
            }
            if (entry->value.kind != AtomValue::Kind::Scalar) continue;
            std::string value;
            if (entry->value.scalar.kind == ParamValue::Kind::Number) {
                value = kaiwu::contracts::canonical_json(entry->value.scalar.number_val);
                if (entry->unit.has_value()) value += *entry->unit;
            } else if (entry->value.scalar.kind == ParamValue::Kind::Text) {
                value = entry->value.scalar.text_val;
            } else {
                continue;
            }
            declarations.emplace_back(*entry->css_var, std::move(value));
        }
    }
    if (declarations.empty()) return {};

    std::string_view indent = layered ? "  " : "";
    std::string css;
    if (layered) css += "@layer tokens {\n";
    css += std::string(indent) + ":root {\n";
    for (const auto& [var, val] : declarations) {
        css += std::string(indent) + "  " + std::string(var) + ": " + val + ";\n";
    }
    css += std::string(indent) + "}\n" + std::string(indent) + ".kw-contract-stage {\n";
    for (size_t idx = 0; idx < declarations.size(); ++idx) {
        css += std::string(indent) + "  " + std::string(reference_prefix) +
               std::to_string(idx) + ": var(" + std::string(declarations[idx].first) + ");\n";
    }
    css += std::string(indent) + "}";
    if (layered) css += "\n}";
    return css;
}

std::string safe_style(std::string_view css) {
    // Case-insensitive replace "</style" with "<\/style"
    std::string out;
    out.reserve(css.size());
    constexpr std::string_view needle = "</style";
    size_t i = 0;
    while (i < css.size()) {
        if (i + needle.size() <= css.size()) {
            bool match = true;
            for (size_t j = 0; j < needle.size(); ++j) {
                if (std::tolower(static_cast<unsigned char>(css[i + j])) != needle[j]) {
                    match = false;
                    break;
                }
            }
            if (match) {
                out += "<\\/style";
                i += needle.size();
                continue;
            }
        }
        out.push_back(css[i]);
        ++i;
    }
    return out;
}

} // namespace kaiwu::compiler::detail
