#include "cli/engine.hpp"

#include <cstdio>
#include <set>

#include "base/fs_util.hpp"
#include "cli/eu_assembly.hpp"

namespace kaiwu::cli {

namespace {

std::optional<base::Json> dispatch_assembly(
    const EngineConfig& config, const std::string& id, std::string_view action,
    const std::string& control_origin, base::Json body = base::Json::object(),
    const std::string& preview_origin = "", const std::optional<std::string>& mode = std::nullopt,
    const std::optional<std::string>& skin = std::nullopt) {
    auto root = find_eu_assembly(config, id);
    if (!root) return std::nullopt;
    auto request = base::Json::object({
        {"projectId", id}, {"controlOrigin", control_origin},
        {"previewOrigin", preview_origin}, {"body", std::move(body)},
    });
    if (mode) request["mode"] = *mode;
    if (skin) request["skin"] = *skin;
    return call_eu_tool(config.repo_root, *root, config.trust_root_dir, action, std::move(request));
}

std::string query_escape(std::string_view text) {
    std::string escaped;
    escaped.reserve(text.size());
    for (unsigned char byte : text) {
        if (std::isalnum(byte) || byte == '-' || byte == '_' || byte == '.' || byte == '~') {
            escaped.push_back(static_cast<char>(byte));
        } else {
            char buf[4];
            std::snprintf(buf, sizeof(buf), "%%%02X", byte);
            escaped.append(buf);
        }
    }
    return escaped;
}

template <typename Fn>
auto wrap_api(Fn&& fn) -> decltype(fn()) {
    try {
        return fn();
    } catch (const EngineError& err) {
        throw to_server_error(err);
    } catch (const server::ServerApiError&) {
        throw;
    } catch (const std::exception& ex) {
        throw server::ServerApiError(500, "INTERNAL_ERROR", ex.what());
    }
}

} // namespace

base::Json KaiwuEngine::studio(const std::string& id, const std::optional<base::Json>& command) {
    return wrap_api([&]() {
        return studio_request(Surface::Workbench, id, command);
    });
}

base::Json KaiwuEngine::health(uint16_t control_port, const std::string& preview_origin) {
    return wrap_api([&]() {
        base::Json domains = base::Json::array();
        for (auto d : kAllDomains) {
            domains.push_back(contracts::to_json(d));
        }
        return base::Json::object({
            {"version", std::string(contracts::KAIWU_VERSION)},
            {"controlPort", static_cast<uint64_t>(control_port)},
            {"previewOrigin", preview_origin},
            {"activeDomains", std::move(domains)},
            {"registeredRules", static_cast<uint64_t>(kernel::all_rules().size())},
            {"registryCount", static_cast<uint64_t>(registry_count())},
            {"policyIds", base::Json::array({
                contracts::to_json(contracts::PolicyId::StandardV36),
                contracts::to_json(contracts::PolicyId::FlagshipStrictV36),
            })},
            {"trustRootKeyId", signing_root().key_id},
        });
    });
}

base::Json KaiwuEngine::list_projects() {
    return wrap_api([&]() {
        return projects_list();
    });
}

base::Json KaiwuEngine::get_project(const std::string& project_id, const std::string& preview_origin) {
    return wrap_api([&]() {
        auto lock = project_writer(project_id);
        if (auto eu = dispatch_assembly(config_, project_id, "workbench:detail", control_origin(),
                                        base::Json::object(), preview_origin)) return std::move(*eu);
        if (auto item = find_library_work(project_id)) {
            const auto artifact = read_library_work(*item);
            return base::Json::object({
                {"work", *item}, {"format", "standalone-html"}, {"previewUrl", preview_origin + "/preview/" + project_id},
                {"revision", item->at("revision")}, {"contentDigest", artifact.hash},
                {"latestWitness", nullptr}, {"witnessVerifiedOffline", false},
            });
        }
        Project project = resolve_project(project_id, Surface::Workbench);
        auto proof = project_proof(project, std::nullopt);
        const auto* witness = proof.has_value() ? &proof->witness : nullptr;
        auto policy = (witness && witness->policy_id.has_value())
            ? *witness->policy_id
            : contracts::PolicyId::StandardV36;
        return base::Json::object({
            {"contract", contracts::to_json(project.contract())},
            {"latestWitness", witness ? contracts::to_json(*witness) : base::Json::null()},
            {"previewUrl", preview_origin + "/preview/" + project_id},
            {"witnessVerifiedOffline", witness != nullptr},
            {"format", contracts::to_json(project.format())},
            {"policyId", contracts::to_json(policy)},
        });
    });
}

base::Json KaiwuEngine::patch_project(
    const std::string& project_id,
    const base::Json& body,
    const std::string& preview_origin) {
    return wrap_api([&]() {
        require_object_arg(body);
        if (find_eu_assembly(config_, project_id)) {
            throw EngineError::make(422, "EU_ASSEMBLY_SOURCE_REQUIRED", "请修改装配单并重新登记，避免派生契约与原稿分离。");
        }
        contracts::ChangeInputEU change;
        try {
            change = contracts::from_json<contracts::ChangeInputEU>(body);
        } catch (const std::exception& ex) {
            throw EngineError::invalid(ex.what());
        }
        auto patched = apply_project_patch(project_id, std::move(change), Surface::Workbench);
        if (!patched.preview.has_value()) {
            throw EngineError::internal("Patch preview was not rendered.");
        }
        std::string rev = query_escape(patched.project.contract().revision);
        return base::Json::object({
            {"contract", contracts::to_json(patched.project.contract())},
            {"deltaLedger", std::move(patched.delta)},
            {"previewUrl", preview_origin + "/preview/" + project_id + "?rev=" + rev},
            {"artifactHash", patched.preview->hash},
        });
    });
}

base::Json KaiwuEngine::verify_project(const std::string& project_id, const base::Json& body) {
    return wrap_api([&]() {
        auto opts = ProjectVerifyOptions::from_json(body);
        if (auto eu = dispatch_assembly(config_, project_id, "workbench:verify", control_origin(), body))
            return std::move(*eu);
        auto verified = verify_project_proof(project_id, opts, Surface::Workbench);

        base::Json react_val = base::Json::null();
        if (verified.react.has_value()) {
            if (verified.react->ok_proof.has_value()) {
                const auto& rp = *verified.react->ok_proof;
                react_val = base::Json::object({
                    {"sourceHash", rp.source_hash},
                    {"distHash", rp.dist_hash},
                    {"witness", contracts::to_json(rp.witness)},
                    {"witnessVerifiedOffline", true},
                });
            } else if (verified.react->err.has_value()) {
                react_val = base::Json::object({
                    {"error", verified.react->err->to_error_body_json()},
                    {"witnessVerifiedOffline", false},
                });
            }
        }

        base::Json executed_probes = base::Json::array();
        uint64_t console_errors = 0;
        if (verified.proof.observation.has_value()) {
            for (const auto& p : verified.proof.observation->executed_probes) {
                executed_probes.push_back(p);
            }
            console_errors = static_cast<uint64_t>(verified.proof.observation->console_errors.size());
        }

        return base::Json::object({
            {"reactVerification", std::move(react_val)},
            {"witness", contracts::to_json(verified.proof.witness)},
            {"witnessVerifiedOffline", true},
            {"observationSummary", base::Json::object({
                {"executedProbes", std::move(executed_probes)},
                {"durationMs", verified.duration_ms},
                {"consoleErrorCount", console_errors},
            })},
        });
    });
}

base::Json KaiwuEngine::manage_assumptions(const std::string& project_id, const base::Json& body) {
    return wrap_api([&]() {
        auto req = AssumptionRequest::from_json(body);
        if (auto eu = dispatch_assembly(config_, project_id, "workbench:assumptions", control_origin(), body))
            return std::move(*eu);
        auto updated = update_assumptions(project_id, req, Surface::Workbench);
        auto fields = proof_fields_object(updated.witness.has_value() ? &(*updated.witness) : nullptr);
        fields.erase("policyId");

        base::Json assumptions_arr = base::Json::array();
        for (const auto& a : updated.contract.assumptions) {
            assumptions_arr.push_back(contracts::to_json(a));
        }
        fields.insert_or_assign("revision", updated.contract.revision);
        fields.insert_or_assign("assumptions", std::move(assumptions_arr));
        fields.insert_or_assign(
            "witness",
            updated.witness.has_value() ? contracts::to_json(*updated.witness) : base::Json::null());
        return base::Json(std::move(fields));
    });
}

base::Json KaiwuEngine::signoff_visual_review(const std::string& project_id, const base::Json& body) {
    return wrap_api([&]() {
        require_object_arg(body);
        if (!body.contains("expectedRevision") || !body.at("expectedRevision").is_string() ||
            !body.contains("status") || !body.contains("reviewer") || !body.at("reviewer").is_string()) {
            throw EngineError::invalid("Invalid visual review body.");
        }
        ReviewRequest req;
        req.expected_revision = body.at("expectedRevision").as_string();
        try {
            req.status = contracts::from_json<contracts::VisualReviewStatus>(body.at("status"));
        } catch (const std::exception& ex) {
            throw EngineError::invalid(ex.what());
        }
        req.reviewer = body.at("reviewer").as_string();
        if (const auto* n = body.get("notes"); n && !n->is_null()) {
            if (!n->is_string()) throw EngineError::invalid("notes must be string");
            req.notes = n->as_string();
        }

        if (auto eu = dispatch_assembly(config_, project_id, "workbench:review", control_origin(), body))
            return std::move(*eu);
        auto updated = review_project(project_id, req, Surface::Workbench);
        if (!updated.witness.has_value()) {
            throw EngineError::internal("Visual review did not produce a witness.");
        }
        const auto& witness = *updated.witness;
        return base::Json::object({
            {"contract", contracts::to_json(updated.contract)},
            {"witness", contracts::to_json(witness)},
            {"permissions", witness.permissions.has_value()
                                ? contracts::to_json(*witness.permissions)
                                : base::Json::null()},
            {"witnessVerifiedOffline", true},
            {"revision", updated.contract.revision},
            {"engineering", witness.engineering.has_value()
                                ? contracts::to_json(*witness.engineering)
                                : base::Json::null()},
            {"visual", witness.visual.has_value()
                           ? contracts::to_json(*witness.visual)
                           : base::Json::null()},
        });
    });
}

base::Json KaiwuEngine::search_registry(
    const std::optional<std::string>& category,
    const std::optional<std::string>& tier,
    const std::optional<std::string>& q) {
    return wrap_api([&]() {
        auto result = registry(
                   category.has_value() ? std::optional<std::string_view>(*category) : std::nullopt,
                   tier.has_value() ? std::optional<std::string_view>(*tier) : std::nullopt,
                   q.has_value() ? std::optional<std::string_view>(*q) : std::nullopt)
            .to_json();
        if (!category && !tier) result["works"] = library_works(q);
        if (const auto* baseline = catalog().snapshot().extensions.get("eu3Baseline")) {
            result["eu3Baseline"] = baseline->at("components");
            result["frozenSkins"] = baseline->at("skins");
        }
        return result;
    });
}

base::Json KaiwuEngine::eu3_baseline() {
    return wrap_api([&]() -> base::Json {
        if (const auto* baseline = catalog().snapshot().extensions.get("eu3Baseline")) return *baseline;
        throw EngineError::make(503, "CAPABILITY_GAP", "Regenerate the native catalog with pnpm export:cpp-assets.");
    });
}

base::Json KaiwuEngine::export_registry(const base::Json& body) {
    return wrap_api([&]() {
        auto req = ExportRequest::from_json(body);
        if (req.project_id && !req.component_id) {
            if (auto eu = dispatch_assembly(config_, *req.project_id, "workbench:export", control_origin(), body))
                return std::move(*eu);
        }
        return export_artifact(req, Surface::Workbench).to_json();
    });
}

server::RenderedPreview KaiwuEngine::render_preview(
    const std::string& id,
    const std::optional<std::string>& mode,
    const std::optional<std::string>& /*rev*/,
    const std::string& ctrl_origin,
    const std::optional<std::string>& skin) {
    return wrap_api([&]() {
        if (auto eu = dispatch_assembly(config_, id, "workbench:preview", ctrl_origin, base::Json::object(), "", mode, skin)) {
            return server::RenderedPreview{
                eu->at("html").as_string(), eu->at("artifactHash").as_string(), eu->at("revision").as_string()
            };
        }
        if (auto item = find_library_work(id)) {
            return read_library_work(*item).into_preview(item->at("revision").as_string());
        }
        return preview(
            id,
            mode.has_value() ? std::optional<std::string_view>(*mode) : std::nullopt,
            ctrl_origin);
    });
}

} // namespace kaiwu::cli
