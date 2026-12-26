#pragma once

#include "base/json.hpp"
#include "fonts/fonts.hpp"

#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>

namespace kaiwu::preview {

enum class BridgeMode {
    Full,
    Template,
};

class PreviewError : public std::runtime_error {
public:
    explicit PreviewError(const std::string& msg) : std::runtime_error(msg) {}
    explicit PreviewError(const kaiwu::fonts::FontError& err)
        : std::runtime_error(std::string("could not inject preview fonts: ") + err.what()) {}
};

std::string build_sandbox_bridge_script(
    std::string_view revision,
    std::string_view control_origin,
    BridgeMode mode);

std::string build_token_css(
    const kaiwu::base::Json& contract,
    std::string_view mode);

std::string build_recipe_css(
    const kaiwu::base::Json& recipe,
    std::string_view mode);

std::string render_component_preview_html(
    const kaiwu::base::Json& component_manifest,
    const kaiwu::base::Json& recipe,
    std::string_view control_origin,
    std::string_view mode,
    const kaiwu::base::JsonObject* param_overrides = nullptr);

std::string render_component_preview_html_with_revision(
    const kaiwu::base::Json& component_manifest,
    const kaiwu::base::Json& recipe,
    std::string_view control_origin,
    std::string_view mode,
    const kaiwu::base::JsonObject* param_overrides,
    std::string_view revision);

std::string render_contract_preview_html(
    const kaiwu::base::Json& contract,
    const kaiwu::base::Json& recipe,
    std::string_view control_origin,
    std::string_view mode,
    std::optional<std::string_view> scoped_patch_css = std::nullopt);

std::string render_legacy_template_html(
    std::string_view template_html,
    std::string_view revision,
    std::string_view control_origin,
    std::optional<std::string_view> scoped_patch_css = std::nullopt,
    const kaiwu::fonts::FontRegistry* fonts = nullptr);

} // namespace kaiwu::preview
