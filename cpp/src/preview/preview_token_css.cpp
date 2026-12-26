#include "preview/preview.hpp"
#include "preview/preview_helpers.hpp"

#include <array>
#include <map>

namespace kaiwu::preview {

using namespace detail;

namespace {

constexpr std::array<std::string_view, 6> kAtomSections = {
    "surface",
    "typography",
    "layout",
    "motion",
    "spatial3d",
    "narrative",
};
constexpr std::string_view kDefaultEasing = "cubic-bezier(0.22, 1, 0.36, 1)";

bool is_custom_property(std::string_view key) {
    if (key.size() <= 2 || key[0] != '-' || key[1] != '-') return false;
    std::string_view name = key.substr(2);
    for (unsigned char c : name) {
        if (c >= 0x80) continue; // non-ASCII UTF-8 bytes allowed
        bool ok = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')
            || (c >= '0' && c <= '9') || c == '-' || c == '_';
        if (!ok) return false;
    }
    return true;
}

void add_atom(std::map<std::string, std::string>& tokens, const Json& entry) {
    if (!entry.is_object()) return;
    const Json* css_var = entry.get("cssVar");
    if (!css_var || !css_var->is_string() || !is_custom_property(css_var->as_string())) {
        return;
    }
    const Json* value = entry.get("value");
    std::string formatted = "initial";
    if (value) {
        if (value->is_number()) {
            std::string_view unit;
            if (const Json* u = entry.get("unit"); u && u->is_string() && u->as_string() != "spring") {
                unit = u->as_string();
            }
            formatted = number_string(*value) + std::string(unit);
        } else if (value->is_string()) {
            formatted = value->as_string();
        } else if (value->is_bool()) {
            formatted = value->as_bool() ? "1" : "0";
        } else if (value->is_object()) {
            const Json* damping = value->get("damping");
            if (damping && damping->is_number()) {
                const Json* stiffness = value->get("stiffness");
                if (stiffness && stiffness->is_number()) {
                    double st = stiffness->double_or(0.0);
                    formatted = (st >= 320.0)
                        ? std::string(kDefaultEasing)
                        : std::string("cubic-bezier(0.18, 0.9, 0.28, 1)");
                }
            }
        }
    }
    tokens[css_var->as_string()] = std::move(formatted);
}

std::map<std::string, std::string> recipe_tokens(const Json* mode_val) {
    std::map<std::string, std::string> out;
    if (!mode_val || !mode_val->is_object()) return out;
    for (const auto& [k, v] : mode_val->as_object()) {
        if (is_custom_property(k) && v.is_string()) {
            out.emplace(k, v.as_string());
        }
    }
    return out;
}

std::string css_block(std::string_view selector, const std::map<std::string, std::string>& tokens) {
    std::string css;
    css.reserve(selector.size() + tokens.size() * 32 + 8);
    css += selector;
    css += " {\n";
    for (const auto& [k, v] : tokens) {
        css += "  ";
        css += k;
        css += ": ";
        css += v;
        css += ";\n";
    }
    css.push_back('}');
    return css;
}

std::string format_duration(const Json* value, uint32_t fallback) {
    if (value && value->is_number()) {
        return number_string(*value) + "ms";
    }
    return std::to_string(fallback) + "ms";
}

} // namespace

std::string build_token_css(const Json& contract, std::string_view) {
    const Json* atoms = json_field(&contract, "atoms");
    std::map<std::string, std::string> tokens;
    if (atoms && atoms->is_object()) {
        for (auto sec : kAtomSections) {
            if (const Json* entries = atoms->get(sec); entries && entries->is_object()) {
                for (const auto& [_, entry] : entries->as_object()) {
                    add_atom(tokens, entry);
                }
            }
        }
        for (const auto& [k, entry] : atoms->as_object()) {
            if (k == "evidence") continue;
            bool is_std = false;
            for (auto sec : kAtomSections) {
                if (k == sec) { is_std = true; break; }
            }
            if (!is_std) {
                add_atom(tokens, entry);
            }
        }
    } else if (atoms && atoms->is_array()) {
        for (const auto& entry : atoms->as_array()) {
            add_atom(tokens, entry);
        }
    }
    return css_block(":root", tokens);
}

std::string build_recipe_css(const Json& recipe, std::string_view mode) {
    const Json* modes = json_field(&recipe, "modes");
    auto light = recipe_tokens(json_field(modes, "light"));
    auto dark = recipe_tokens(json_field(modes, "dark"));
    auto root = (selected_mode(recipe, mode) == "dark") ? dark : light;

    const Json* motion = json_field(&recipe, "motion");
    if (!root.count("--kw-ease-standard")) {
        std::string_view easing = json_text(json_field(motion, "easingStandard"));
        root.emplace("--kw-ease-standard", easing.empty() ? std::string(kDefaultEasing) : std::string(easing));
    }
    if (!root.count("--kw-dur-fast")) {
        root.emplace("--kw-dur-fast", format_duration(json_field(motion, "durationFastMs"), 160));
    }
    if (!root.count("--kw-dur-base")) {
        root.emplace("--kw-dur-base", format_duration(json_field(motion, "durationBaseMs"), 220));
    }

    return css_block(":root", root) + "\n"
        + css_block("[data-kw-mode=\"light\"], [data-theme=\"light\"]", light) + "\n"
        + css_block("[data-kw-mode=\"dark\"], [data-theme=\"dark\"]", dark);
}

} // namespace kaiwu::preview
