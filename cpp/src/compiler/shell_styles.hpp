#pragma once

#include <map>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "contracts/contracts.hpp"
#include "compiler/catalog.hpp"

namespace kaiwu::compiler::detail {

struct ShellStyle {
    const kaiwu::contracts::ShellMeta* meta = nullptr;
    std::string_view css;
};

std::optional<ShellStyle> shell_style(const CatalogLoader& catalog, std::string_view id);

std::vector<std::string> contract_component_ids(
    const CatalogLoader& catalog,
    const kaiwu::contracts::EUContractGraph& contract);

const kaiwu::contracts::EUContractNode* contract_root(
    const kaiwu::contracts::EUContractGraph& contract);

std::string_view recipe_default_mode(kaiwu::contracts::RecipeId recipe);

std::string_view resolve_shell_mode(
    kaiwu::contracts::RecipeId recipe,
    const std::map<std::string, kaiwu::contracts::ParamValue>& params,
    const ShellStyle* shell);

std::string html_text(std::string_view text);
std::string html_attr(std::string_view text);

std::string html_open_tag(
    const ShellStyle* shell,
    const std::map<std::string, kaiwu::contracts::ParamValue>& params,
    std::string_view mode,
    bool include_mode);

std::string recipe_css(
    const kaiwu::contracts::ArtDirectionRecipe& recipe,
    std::string_view mode,
    bool layered);

std::string contract_atom_css(
    const kaiwu::contracts::EUContractGraph& contract,
    bool layered,
    std::string_view reference_prefix);

std::string safe_style(std::string_view css);

} // namespace kaiwu::compiler::detail
