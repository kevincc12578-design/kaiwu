#include "compiler/installer.hpp"
#include "compiler/shell_styles.hpp"

#include <algorithm>
#include <set>

#include "base/json.hpp"

namespace kaiwu::compiler {

using namespace kaiwu::contracts;
using kaiwu::base::Json;

namespace detail {

CollectedSources collect_installation(
    const std::filesystem::path& repo_root,
    const CatalogLoader& catalog,
    const std::vector<std::string>& component_ids,
    const std::map<std::string, ParamValue>* overrides) {
    auto manifests = declared_manifests(catalog, component_ids);
    auto installed = collect_sources(repo_root, catalog, manifests);

    std::set<std::string_view> defaults;
    std::vector<std::string> imports;
    std::optional<std::string> overrides_json;
    if (overrides && !overrides->empty()) {
        Json::Object obj;
        for (const auto& [k, v] : *overrides) {
            obj.insert_or_assign(k, to_json(v));
        }
        overrides_json = kaiwu::base::dump_json(Json(std::move(obj)));
        for (const auto& id : component_ids) {
            defaults.insert(lookup_component(catalog, id).id);
        }
        if (!defaults.empty()) {
            imports.push_back("import { createElement, type ComponentProps } from 'react';");
        }
    }

    std::vector<std::string> exports;
    for (const auto* manifest : manifests) {
        std::string name = component_name(manifest->slug);
        std::string source = "'./" + manifest->slug + "/index.js'";
        if (overrides_json.has_value() && defaults.find(manifest->id) != defaults.end()) {
            imports.push_back("import { " + name + " as " + name + "Source } from " + source + ";");
            exports.push_back(
                "export function " + name + "(props: ComponentProps<typeof " + name + "Source>) {\n"
                "  return createElement(" + name + "Source, { ...(" + *overrides_json + "), ...props });\n"
                "}");
        } else {
            exports.push_back("export { " + name + " } from " + source + ";");
        }
    }
    std::sort(exports.begin(), exports.end());
    for (auto& e : exports) imports.push_back(std::move(e));

    std::string index_ts;
    for (size_t i = 0; i < imports.size(); ++i) {
        if (i > 0) index_ts.push_back('\n');
        index_ts += imports[i];
    }
    index_ts.push_back('\n');
    installed.files["components/index.ts"] = std::move(index_ts);
    return installed;
}

} // namespace detail

ArtifactExportOutput install_components(
    const std::filesystem::path& repo_root,
    const CatalogLoader& catalog,
    const InstallOptions& options) {
    const auto* overrides =
        options.param_overrides.has_value() ? &(*options.param_overrides) : nullptr;
    auto installed = detail::collect_installation(
        repo_root, catalog, options.component_ids, overrides);
    installed.files["styles/kaiwu-tokens.css"] = detail::recipe_css(
        catalog.recipe(options.recipe_id),
        detail::recipe_default_mode(options.recipe_id),
        false);
    auto files = detail::sorted_files(std::move(installed.files));
    Json::Array files_arr;
    files_arr.reserve(files.size());
    for (const auto& f : files) files_arr.push_back(f.to_json());
    std::string artifact_hash = hash_canonical_value(Json(std::move(files_arr)));
    if (options.out_dir.has_value()) {
        detail::write_export(*options.out_dir, files);
    }
    return ArtifactExportOutput{
        "react-source",
        std::move(files),
        std::move(artifact_hash),
    };
}

} // namespace kaiwu::compiler
