#include "cli/engine.hpp"

#include <algorithm>
#include <cctype>
#include <cstdio>
#include <set>

#include "base/fs_util.hpp"
#include "cli/prerender.hpp"
#include "preview/preview.hpp"

namespace kaiwu::cli {

std::string_view to_string(ExportTarget target) {
    return target == ExportTarget::ReactSource ? "react-source" : "single-file-html";
}

ExportTarget parse_export_target(std::string_view s) {
    if (s == "react-source") return ExportTarget::ReactSource;
    if (s == "single-file-html") return ExportTarget::SingleFileHtml;
    throw EngineError::invalid("Unknown export target: " + std::string(s));
}

RenderMode parse_render_mode(std::string_view s) {
    if (s == "csr") return RenderMode::Csr;
    if (s == "prerender") return RenderMode::Prerender;
    throw EngineError::invalid("Unknown renderMode: " + std::string(s));
}

EngineError export_blocked(
    ExportTarget target,
    std::string_view code,
    std::string_view reason,
    std::string_view message) {
    EngineError err(403, "PRODUCTION_EXPORT_BLOCKED", std::string(message));
    err.with_details(base::Json::object({
        {"code", std::string(code)},
        {"reason", std::string(reason)},
        {"target", std::string(to_string(target))},
    }));
    return err;
}

EngineError export_changed(ExportTarget target) {
    return export_blocked(
        target,
        "RECHECK_REQUIRED",
        "ARTIFACT_CHANGED",
        "当前文件与签名不一致，请重新验证当前版本后再导出。");
}

EngineError export_missing(ExportTarget target) {
    return export_blocked(
        target,
        "NEED_EVIDENCE",
        "MISSING_WITNESS",
        "缺少该出口的验证凭证，请先验证当前版本。");
}

EngineError export_invalid(ExportTarget target) {
    return export_blocked(
        target,
        "RECHECK_REQUIRED",
        "INVALID_WITNESS",
        "凭证或观测记录已失效，请核对本机信任根后重新验证当前版本。");
}

void export_authorize(ExportTarget target, const contracts::ScopedProofWitness& witness) {
    if (witness.permissions.has_value() && witness.permissions->production_export) {
        return;
    }
    throw export_blocked(
        target,
        "DENIED",
        "NOT_AUTHORIZED",
        "当前凭证没有生产导出许可，请检查工程验证结果、待确认项及视觉审核状态。");
}

compiler::ArtifactExportOutput Artifact::into_export(std::string_view name) const {
    return compiler::ArtifactExportOutput{
        "single-file-html",
        {compiler::ExportedFile{std::string(name) + ".standalone.html", html}},
        hash,
    };
}

server::RenderedPreview Artifact::into_preview(std::string revision) const {
    return server::RenderedPreview{html, hash, std::move(revision)};
}

ExportRequest ExportRequest::from_json(const base::Json& j) {
    require_object_arg(j);
    static const std::set<std::string_view> kAllowed = {
        "projectId", "componentId", "paramOverrides", "target", "renderMode", "fontMode",
    };
    for (const auto& [k, _] : j.as_object()) {
        if (!kAllowed.contains(k)) {
            throw EngineError::invalid("Unknown export field: " + k);
        }
    }
    if (!j.contains("target") || !j.at("target").is_string()) {
        throw EngineError::invalid("export requires string target.");
    }
    ExportRequest req;
    req.target = parse_export_target(j.at("target").as_string());
    if (const auto* v = j.get("projectId"); v && !v->is_null()) {
        if (!v->is_string()) throw EngineError::invalid("projectId must be string");
        req.project_id = v->as_string();
    }
    if (const auto* v = j.get("componentId"); v && !v->is_null()) {
        if (!v->is_string()) throw EngineError::invalid("componentId must be string");
        req.component_id = v->as_string();
    }
    if (const auto* v = j.get("paramOverrides"); v && !v->is_null()) {
        if (!v->is_object()) throw EngineError::invalid("paramOverrides must be object");
        std::map<std::string, contracts::ParamValue> overrides;
        for (const auto& [k, pv] : v->as_object()) {
            try {
                overrides.emplace(k, contracts::from_json<contracts::ParamValue>(pv));
            } catch (const std::exception& ex) {
                throw EngineError::invalid(ex.what());
            }
        }
        req.param_overrides = std::move(overrides);
    }
    if (const auto* v = j.get("renderMode"); v && !v->is_null()) {
        if (!v->is_string()) throw EngineError::invalid("renderMode must be string");
        req.render_mode = parse_render_mode(v->as_string());
    }
    if (const auto* v = j.get("fontMode"); v && !v->is_null()) {
        if (!v->is_string()) throw EngineError::invalid("fontMode must be string");
        try {
            req.font_mode = compiler::parse_font_mode(v->as_string());
        } catch (const std::exception& ex) {
            throw EngineError::invalid(ex.what());
        }
    }
    return req;
}

namespace {

Artifact make_html_artifact(std::string html) {
    std::string hash = base::hash_canonical(base::Json::object({
        {"target", "single-file-html"},
        {"html", html},
    }));
    return Artifact{std::move(html), std::move(hash)};
}

Artifact finish_export(Artifact output, RenderMode mode) {
    if (mode == RenderMode::Csr) {
        return output;
    }
    try {
        return make_html_artifact(prerender::render(output.html));
    } catch (const std::exception& ex) {
        throw EngineError::make(422, "PRERENDER_FAILED", ex.what());
    }
}

std::string replace_all(std::string s, std::string_view from, std::string_view to) {
    if (from.empty()) return s;
    size_t pos = 0;
    while ((pos = s.find(from, pos)) != std::string::npos) {
        s.replace(pos, from.size(), to);
        pos += to.size();
    }
    return s;
}

void insert_before_closing_head(std::string& html, std::string_view fragment) {
    constexpr std::string_view needle = "</head>";
    if (html.size() < needle.size()) return;
    for (size_t i = 0; i + needle.size() <= html.size(); ++i) {
        bool match = true;
        for (size_t j = 0; j < needle.size(); ++j) {
            if (std::tolower(static_cast<unsigned char>(html[i + j])) != needle[j]) {
                match = false;
                break;
            }
        }
        if (match) {
            html.insert(i, fragment);
            return;
        }
    }
}

std::string escape_css_attr_ident(std::string_view id) {
    std::string out;
    size_t i = 0;
    while (i < id.size()) {
        unsigned char c = static_cast<unsigned char>(id[i]);
        if (std::isalnum(c) || c == '_' || c == '-' || c == '.') {
            out.push_back(static_cast<char>(c));
            ++i;
            continue;
        }
        // Decode UTF-8 codepoint for \x escape matching Rust's char as u32.
        uint32_t cp = c;
        size_t adv = 1;
        if ((c & 0xE0) == 0xC0 && i + 1 < id.size()) {
            cp = ((c & 0x1Fu) << 6) | (static_cast<unsigned char>(id[i + 1]) & 0x3Fu);
            adv = 2;
        } else if ((c & 0xF0) == 0xE0 && i + 2 < id.size()) {
            cp = ((c & 0x0Fu) << 12) |
                 ((static_cast<unsigned char>(id[i + 1]) & 0x3Fu) << 6) |
                 (static_cast<unsigned char>(id[i + 2]) & 0x3Fu);
            adv = 3;
        } else if ((c & 0xF8) == 0xF0 && i + 3 < id.size()) {
            cp = ((c & 0x07u) << 18) |
                 ((static_cast<unsigned char>(id[i + 1]) & 0x3Fu) << 12) |
                 ((static_cast<unsigned char>(id[i + 2]) & 0x3Fu) << 6) |
                 (static_cast<unsigned char>(id[i + 3]) & 0x3Fu);
            adv = 4;
        }
        char buf[16];
        std::snprintf(buf, sizeof(buf), "\\%x ", cp);
        out.append(buf);
        i += adv;
    }
    return out;
}

std::string legacy_scopes(std::string_view css, const contracts::EUContractGraph& contract) {
    std::string selectors;
    for (const auto& node : contract.nodes) {
        if (node.mutable_policy == contracts::Mutability::Locked) {
            selectors += ", [data-eu-id=\"";
            selectors += escape_css_attr_ident(node.id);
            selectors += "\"]";
        }
    }

    const std::string exclusion = "[data-eu-mutable=\"LOCKED\"]";
    const std::string needle = exclusion + ") {";
    const std::string repl = exclusion + selectors + ") {";
    const std::string delim = "@layer patch-eu {\n";

    std::string result;
    size_t pos = 0;
    bool first_out = true;
    while (pos <= css.size()) {
        size_t next = css.find(delim, pos);
        std::string_view fragment = (next == std::string_view::npos)
            ? css.substr(pos)
            : css.substr(pos, next - pos);
        if (!fragment.empty()) {
            // trim_end ASCII whitespace
            while (!fragment.empty() && std::isspace(static_cast<unsigned char>(fragment.back()))) {
                fragment.remove_suffix(1);
            }
            if (fragment.size() >= 2 && fragment.substr(fragment.size() - 2) == "\n}") {
                fragment.remove_suffix(2);
            }
            std::string rules(fragment);
            if (size_t idx = rules.find(needle); idx != std::string::npos) {
                rules.replace(idx, needle.size(), repl);
            }
            if (!first_out) result.push_back('\n');
            result.append(rules);
            first_out = false;
        }
        if (next == std::string_view::npos) break;
        pos = next + delim.size();
    }
    return result;
}

std::optional<contracts::EUContractGraph> themed_contract(
    const contracts::EUContractGraph& contract,
    std::string_view mode) {
    contracts::EUContractGraph copy = contract;
    for (auto& node : copy.nodes) {
        if (node.id == copy.root_id) {
            if (!node.component_ref.has_value()) return std::nullopt;
            node.component_ref->param_overrides["theme"] =
                contracts::ParamValue::from_text(std::string(mode));
            return copy;
        }
    }
    return std::nullopt;
}

// Only the registered primitive controls cross the wire. Event handlers and
// rich data stay typed React props in the host application.
void check_piece_params(const contracts::ComponentManifest& manifest,
                        const std::map<std::string, contracts::ParamValue>& params) {
    using Kind = contracts::ParamValue::Kind;
    using Type = contracts::ParamSliderType;
    for (const auto& [key, value] : params) {
        if (key == "title" && value.kind == Kind::Text) continue;
        auto it = std::find_if(manifest.controls.begin(), manifest.controls.end(),
                               [&](const auto& control) { return control.key == key; });
        if (it != manifest.controls.end()) {
            if (it->slider_type == Type::Boolean && value.kind == Kind::Boolean) continue;
            if (it->slider_type == Type::Select && value.kind == Kind::Text && it->options &&
                std::find(it->options->begin(), it->options->end(), value.text_val) != it->options->end()) continue;
            if (it->slider_type == Type::Range && value.kind == Kind::Number) {
                auto number = value.number_val.try_double();
                if (number && (!it->min || *number >= *it->min) && (!it->max || *number <= *it->max)) continue;
            }
        }
        throw EngineError::make(422, "INVALID_COMPONENT_PARAM", "组件参数无效，请检查类型和范围。");
    }
}

contracts::EUContractGraph component_contract(
    const contracts::ComponentManifest& manifest,
    const std::optional<std::map<std::string, contracts::ParamValue>>& overrides) {
    std::string root = "eu-comp-" + manifest.slug;
    base::Json params = base::Json::object();
    for (const auto& ctrl : manifest.controls) {
        params[ctrl.key] = contracts::to_json(ctrl.default_value);
    }
    if (overrides.has_value()) {
        for (const auto& [k, v] : *overrides) {
            params[k] = contracts::to_json(v);
        }
    }
    base::Json doc = base::Json::object({
        {"schemaVersion", "3.6.0"},
        {"projectId", manifest.slug},
        {"revision", manifest.version},
        {"title", manifest.name},
        {"activeDomains", base::Json::array({"uiux"})},
        {"primaryBranch", "WIDGET_ASSET"},
        {"recipeId", contracts::to_json(component_recipe(manifest))},
        {"rootId", root},
        {"nodes", base::Json::array({
            base::Json::object({
                {"id", root},
                {"name", manifest.name},
                {"level", "L0"},
                {"parentId", nullptr},
                {"childrenIds", base::Json::array()},
                {"role", manifest.default_eu_role},
                {"nodeKind", "component"},
                {"templateSlot", nullptr},
                {"rendered", true},
                {"mutable", "OPEN"},
                {"atomRefs", base::Json::array()},
                {"assertions", base::Json::array()},
                {"componentRef", base::Json::object({
                    {"registryId", manifest.id},
                    {"versionRange", manifest.version},
                    {"variant", "default"},
                    {"paramOverrides", std::move(params)},
                })},
                {"epistemic", base::Json::object({
                    {"origin", "observed"},
                    {"validation", "pending"},
                    {"lineage", base::Json::object({
                        {"sourceRefs", base::Json::array({manifest.id})},
                        {"parentRefs", base::Json::array()},
                        {"operatorRef", "kaiwu_artifact_export"},
                        {"ruleRevRefs", base::Json::array()},
                        {"baseSnapshotRev", manifest.version},
                    })},
                })},
            }),
        })},
        {"edges", base::Json::array()},
        {"atoms", base::Json::object({
            {"surface", base::Json::object()},
            {"typography", base::Json::object()},
            {"layout", base::Json::object()},
            {"motion", base::Json::object()},
            {"spatial3d", base::Json::object()},
            {"narrative", base::Json::object()},
            {"evidence", base::Json::object()},
        })},
        {"opaqueArtifactRefs", base::Json::array()},
        {"unresolvedRegions", base::Json::array()},
        {"assumptions", base::Json::array()},
    });
    try {
        return contracts::from_json<contracts::EUContractGraph>(doc);
    } catch (const std::exception& ex) {
        throw EngineError::internal(ex.what());
    }
}

} // namespace

void check_export_files(
    const contracts::EUContractGraph& contract,
    const compiler::ArtifactExportOutput& output,
    std::string_view expected_hash,
    ExportTarget target) {
    std::string digest;
    if (target == ExportTarget::SingleFileHtml) {
        if (output.files.size() != 1 ||
            output.target != "single-file-html" ||
            output.files[0].path != contract.project_id + ".standalone.html") {
            throw export_changed(target);
        }
        digest = base::hash_canonical(base::Json::object({
            {"target", output.target},
            {"html", output.files[0].content},
        }));
    } else {
        static constexpr std::array<std::string_view, 6> kRequiredReactFiles = {
            "index.html", "package.json", "src/main.tsx",
            "src/App.tsx", "vite.config.ts", "tsconfig.json",
        };
        if (output.target != "react-source") {
            throw export_changed(target);
        }
        for (std::string_view req : kRequiredReactFiles) {
            bool found = std::any_of(output.files.begin(), output.files.end(),
                [&](const compiler::ExportedFile& f) { return f.path == req; });
            if (!found) throw export_changed(target);
        }
        base::Json files_arr = base::Json::array();
        for (const auto& f : output.files) {
            files_arr.push_back(f.to_json());
        }
        digest = base::hash_canonical(base::Json::object({
            {"target", output.target},
            {"projectId", contract.project_id},
            {"revision", contract.revision},
            {"files", std::move(files_arr)},
        }));
    }
    if (digest != expected_hash || digest != output.artifact_hash) {
        throw export_changed(target);
    }
}

Artifact KaiwuEngine::dual_html(
    const contracts::EUContractGraph& contract,
    std::optional<std::string_view> css,
    compiler::FontMode font_mode,
    std::optional<std::string_view> control_origin_opt) const {
    compiler::SingleFileOptions opts;
    opts.font_mode = font_mode;
    opts.include_bridge = control_origin_opt.has_value();
    if (control_origin_opt.has_value()) {
        opts.control_origin = std::string(*control_origin_opt);
    }
    if (css.has_value()) {
        opts.scoped_patch_css = std::string(*css);
    }
    opts.bundle_cache_dir = config_.bundle_cache_dir;

    try {
        auto out = compiler::build_single_file_html(
            config_.repo_root, catalog(), *fonts(), contract, opts);
        return Artifact{std::move(out.html), std::move(out.artifact_hash)};
    } catch (const compiler::CompilerError& err) {
        throw EngineError::internal(err.what());
    }
}

Artifact KaiwuEngine::standalone(
    const Project& project,
    const contracts::EUContractGraph& contract,
    std::optional<std::string_view> css) const {
    return standalone_with_fonts(project, contract, css, compiler::FontMode::Inline);
}

Artifact KaiwuEngine::standalone_with_fonts(
    const Project& project,
    const contracts::EUContractGraph& contract,
    std::optional<std::string_view> css,
    compiler::FontMode font_mode) const {
    if (effective_format(project, contract) != contracts::TemplateFormat::LegacyHtml) {
        return dual_html(contract, css, font_mode, std::nullopt);
    }
    const auto& entry = *project.entry;
    std::string html = replace_all(templates().html(entry), "<!-- KAIWU_V35_BRIDGE_SCRIPT -->", "");
    if (css.has_value()) {
        std::string rules = replace_all(legacy_scopes(*css, contract), "<", "\\3c ");
        insert_before_closing_head(html, "<style id=\"kaiwu-patch-eu\">" + rules + "</style>\n");
    }
    try {
        if (font_mode == compiler::FontMode::None) {
            html = replace_all(std::move(html), fonts::KAIWU_FONTS_ANCHOR, "");
        } else if (font_mode == compiler::FontMode::Link) {
            html = fonts::inject_fonts_link(html, fonts::DEFAULT_FONT_STYLESHEET_PATH);
        } else {
            html = fonts()->inject_inline_fonts(html, std::nullopt).first;
        }
    } catch (const std::exception& ex) {
        throw EngineError::internal(ex.what());
    }
    std::string visual_rev;
    try {
        visual_rev = kernel::visual_contract_hash(contract);
    } catch (const kernel::KernelError& err) {
        throw translate_kernel_error(err);
    }
    std::string hash = base::hash_canonical(base::Json::object({
        {"html", html},
        {"projectId", contract.project_id},
        {"revision", std::move(visual_rev)},
        {"standalone", true},
    }));
    return Artifact{std::move(html), std::move(hash)};
}

Artifact KaiwuEngine::preview_project(
    const Project& project,
    const contracts::EUContractGraph& contract,
    std::optional<std::string_view> css,
    std::string_view ctrl_origin,
    std::optional<std::string_view> mode) const {
    if (project.entry.has_value()) {
        const auto& entry = *project.entry;
        if (entry.format == contracts::TemplateFormat::V36Dual) {
            std::optional<contracts::EUContractGraph> themed;
            if (mode.has_value()) {
                themed = themed_contract(contract, *mode);
            }
            return dual_html(
                themed.has_value() ? *themed : contract,
                css,
                compiler::FontMode::Link,
                ctrl_origin);
        }
        std::optional<std::string> scoped;
        if (css.has_value()) {
            scoped = legacy_scopes(*css, contract);
        }
        try {
            auto font_reg = fonts();
            std::string html = preview::render_legacy_template_html(
                templates().html(entry),
                contract.revision,
                ctrl_origin,
                scoped.has_value() ? std::optional<std::string_view>(*scoped) : std::nullopt,
                font_reg.get());
            return make_html_artifact(std::move(html));
        } catch (const std::exception& ex) {
            throw EngineError::internal(ex.what());
        }
    }
    std::string html = preview::render_contract_preview_html(
        contracts::to_json(contract),
        contracts::to_json(recipe(contract.recipe_id)),
        ctrl_origin,
        mode.value_or(""),
        css);
    return make_html_artifact(std::move(html));
}

server::RenderedPreview KaiwuEngine::preview(
    const std::string& id,
    std::optional<std::string_view> mode,
    std::string_view ctrl_origin) {
    std::optional<std::string_view> slug;
    if (base::starts_with(id, "comp-")) {
        slug = std::string_view(id).substr(5);
    } else if (base::starts_with(id, "component-")) {
        slug = std::string_view(id).substr(10);
    }
    if (slug.has_value()) {
        const auto& comp = component(*slug);
        if (comp.extensions.get("sourceWorkId")) {
            // Work-derived pieces use the same React runtime as offline exports.
            auto contract = component_contract(comp, std::nullopt);
            contract.revision = "comp-" + comp.version;
            auto themed = mode ? themed_contract(contract, *mode) : std::nullopt;
            return dual_html(themed ? *themed : contract, std::nullopt, compiler::FontMode::Link, ctrl_origin)
                .into_preview(contract.revision);
        }
        base::Json rec_json = contracts::to_json(recipe(component_recipe(comp)));
        std::string html = preview::render_component_preview_html(
            contracts::to_json(comp),
            rec_json,
            ctrl_origin,
            mode.value_or(""),
            nullptr);
        return make_html_artifact(std::move(html)).into_preview("comp-" + comp.version);
    }

    auto lock = project_writer(id);
    Project project = resolve_project(id, Surface::Workbench);
    const auto& contract = project.contract();
    std::optional<std::string> css;
    try {
        css = store().read_contract_scoped_css(contract);
    } catch (const kernel::KernelError& err) {
        throw translate_kernel_error(err);
    }
    return preview_project(
               project,
               contract,
               css.has_value() ? std::optional<std::string_view>(*css) : std::nullopt,
               ctrl_origin,
               mode)
        .into_preview(contract.revision);
}

compiler::ArtifactExportOutput KaiwuEngine::export_artifact(
    const ExportRequest& input,
    Surface surface) {
    if (input.component_id.has_value()) {
        const auto& manifest = component(*input.component_id);
        const bool is_piece = manifest.extensions.get("sourceWorkId") != nullptr;
        if (is_piece && input.param_overrides) check_piece_params(manifest, *input.param_overrides);
        auto rec = component_recipe(manifest);
        if (input.target == ExportTarget::ReactSource) {
            compiler::InstallOptions opts;
            opts.component_ids = {manifest.id};
            opts.recipe_id = rec;
            if (is_piece) opts.param_overrides = input.param_overrides;
            return install(opts);
        }
        if (surface == Surface::Workbench && !is_piece) {
            base::JsonObject params_obj;
            const base::JsonObject* params_ptr = nullptr;
            if (input.param_overrides.has_value()) {
                for (const auto& [k, v] : *input.param_overrides) {
                    params_obj.insert_or_assign(k, contracts::to_json(v));
                }
                params_ptr = &params_obj;
            }
            std::string html = preview::render_component_preview_html_with_revision(
                contracts::to_json(manifest),
                contracts::to_json(recipe(rec)),
                control_origin(),
                "",
                params_ptr,
                manifest.version);
            compiler::ExportedFile f{manifest.slug + ".standalone.html", std::move(html)};
            base::Json files_json = base::Json::array({f.to_json()});
            return compiler::ArtifactExportOutput{
                "single-file-html",
                {std::move(f)},
                base::hash_canonical(files_json),
            };
        }
        auto contract = component_contract(manifest, input.param_overrides);
        auto out = dual_html(contract, std::nullopt, input.font_mode, std::nullopt);
        return finish_export(std::move(out), input.render_mode).into_export(manifest.slug);
    }

    if (!input.project_id.has_value()) {
        if (surface == Surface::Workbench) {
            throw EngineError::make(400, "INVALID_EXPORT_INPUT", "Provide projectId or componentId.");
        }
        throw EngineError::invalid("Provide projectId or componentId.");
    }
    const std::string& id = *input.project_id;
    auto lock = project_writer(id);
    if (auto item = find_library_work(id)) {
        if (input.target != ExportTarget::SingleFileHtml || input.param_overrides.has_value()) {
            throw EngineError::make(422, "WORK_HTML_ONLY", "整页作品仅支持读取原版 HTML。");
        }
        return read_library_work(*item).into_export(id);
    }
    Project project;
    try {
        project = resolve_project(id, surface);
    } catch (const EngineError& err) {
        if (surface == Surface::Workbench && err.code == "CORRUPT_WITNESS") {
            throw export_invalid(input.target);
        }
        throw;
    }

    const auto& contract = project.contract();
    std::optional<std::string> css;
    try {
        css = store().read_contract_scoped_css(contract);
    } catch (const kernel::KernelError& err) {
        throw translate_kernel_error(err);
    }

    bool dual = effective_format(project, contract) == contracts::TemplateFormat::V36Dual;
    bool production = (surface == Surface::Workbench) && dual;
    std::optional<VerifiedProof> proof;
    if (production) {
        proof = export_proof(project, input.target);
    }

    auto wrap_build_err = [&](const EngineError& err) -> EngineError {
        if (production) {
            return export_blocked(
                input.target,
                "NEED_EVIDENCE",
                "BUILD_FAILED",
                "无法构建当前产物，请检查模板文件与本机依赖后重新验证。");
        }
        return err;
    };

    if (input.target == ExportTarget::ReactSource) {
        if (proof.has_value()) {
            Artifact html;
            try {
                html = standalone(project, contract, css.has_value() ? std::optional<std::string_view>(*css) : std::nullopt);
            } catch (const EngineError& err) {
                throw wrap_build_err(err);
            }
            if (html.hash != proof->witness.artifact_hash) {
                throw export_changed(input.target);
            }
            export_authorize(input.target, proof->witness);
        }
        compiler::ArtifactExportOutput source;
        try {
            source = project_source(contract, css);
        } catch (const EngineError& err) {
            throw wrap_build_err(err);
        }
        if (proof.has_value()) {
            check_react_export(contract, proof->witness, source);
        }
        return source;
    }

    if (production && (input.font_mode != compiler::FontMode::Inline || input.render_mode != RenderMode::Csr)) {
        throw export_blocked(
            input.target,
            "RECHECK_REQUIRED",
            "UNVERIFIED_VARIANT",
            "当前凭证只覆盖内联字体的 CSR 单文件，请使用默认导出选项。");
    }

    Artifact html;
    try {
        html = standalone_with_fonts(
            project,
            contract,
            css.has_value() ? std::optional<std::string_view>(*css) : std::nullopt,
            input.font_mode);
    } catch (const EngineError& err) {
        throw wrap_build_err(err);
    }

    if (dual) {
        html = finish_export(std::move(html), input.render_mode);
    }
    auto output = html.into_export(id);
    if (proof.has_value()) {
        check_export_files(contract, output, proof->witness.artifact_hash, input.target);
        export_authorize(input.target, proof->witness);
    }
    return output;
}

compiler::ArtifactExportOutput KaiwuEngine::project_source(
    const contracts::EUContractGraph& contract,
    std::optional<std::string> css) const {
    compiler::ScaffoldOptions opts;
    opts.scoped_patch_css = std::move(css);
    try {
        return compiler::compile_project_scaffold(config_.repo_root, catalog(), contract, opts);
    } catch (const compiler::CompilerError& err) {
        throw EngineError::internal(err.what());
    }
}

} // namespace kaiwu::cli
