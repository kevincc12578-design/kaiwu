#include "cli/mcp_tools.hpp"

#include <system_error>

#include "base/fs_util.hpp"
#include "cli/editorial/editorial.hpp"
#include "cli/eu_assembly.hpp"

namespace kaiwu::cli {

namespace {

EngineError translate_editorial_error(const editorial::EditorialError& err) {
    return EngineError(err.status, err.code, err.message, err.details);
}

const ToolDefinition* find_tool_def(std::string_view name) {
    for (const auto& def : mcp_tool_definitions()) {
        if (def.name == name) {
            return &def;
        }
    }
    return nullptr;
}

std::optional<std::string_view> opt_string(const base::Json& obj, std::string_view key) {
    if (const auto* v = obj.get(key); v && v->is_string()) {
        return std::string_view(v->as_string());
    }
    return std::nullopt;
}

std::string take_project_id(base::Json& obj) {
    std::string id = obj.at("projectId").as_string();
    obj.erase("projectId");
    return id;
}

} // namespace

const std::vector<ToolDefinition>& mcp_tool_definitions() {
    static const std::vector<ToolDefinition> kTools =
        build_tool_definitions(editorial::v2_template_ids(), editorial::v2_render_properties());
    return kTools;
}

base::Json mcp_tool_discovery(bool legacy) {
    return build_tool_discovery(legacy, mcp_tool_definitions());
}

base::Json run_scene_motion_tool(const std::filesystem::path& repo_root, const base::Json& input) {
    const auto* def = find_tool_def("kaiwu_scene_motion_render");
    if (!def) {
        throw EngineError::internal("Missing kaiwu_scene_motion_render definition.");
    }
    validate_tool_schema(input, def->input_schema, "arguments");
    try {
        return editorial::v2_scene_motion(repo_root, input);
    } catch (const editorial::EditorialError& err) {
        throw translate_editorial_error(err);
    }
}

base::Json run_decompose_live2d_tool(const std::filesystem::path& repo_root, const base::Json& input) {
    const auto* def = find_tool_def("kaiwu_live2d_decompose");
    if (!def) {
        throw EngineError::internal("Missing kaiwu_live2d_decompose definition.");
    }
    validate_tool_schema(input, def->input_schema, "arguments");
    try {
        return editorial::v2_decompose_live2d(repo_root, input);
    } catch (const editorial::EditorialError& err) {
        throw translate_editorial_error(err);
    }
}

base::Json KaiwuEngine::call_tool(const std::string& name, base::Json input) {
    const auto* definition = find_tool_def(name);
    if (!definition) {
        throw EngineError::make(404, "UNKNOWN_TOOL", "Unknown tool: " + name);
    }

    if (name == "kaiwu_media_analyze" || name == "kaiwu_image_generate" || name == "kaiwu_job_inspect") {
        validate_tool_schema(input, definition->input_schema, "arguments");
        if (name != "kaiwu_job_inspect") {
            input["action"] = definition->input_schema.at("properties").at("action").at("const");
        }
        std::string id = input.at("projectId").as_string();
        return studio_request(Surface::Mcp, id, input);
    }

    const base::Json* props = definition->input_schema.get("properties");
    if (props && props->is_object() && props->contains("command")) {
        if (input.is_object() && input.contains("command")) {
            const base::Json& cmd = input.at("command");
            bool bad_shape = (input.size() != 1) || !cmd.is_object();
            bool bad_verify = (name == "kaiwu_verify_run") &&
                              (!cmd.contains("action") || cmd.at("action") != base::Json("VERIFY"));
            bool bad_export = (name == "kaiwu_artifact_export") &&
                              (!cmd.contains("action") || cmd.at("action") != base::Json("REQUEST_EXPORT"));
            if (bad_shape || bad_verify || bad_export) {
                throw EngineError::make(400, "INVALID_WIRE", "Mixed patch formats.");
            }
            const base::Json* pid = cmd.get("projectId");
            if (!pid || !pid->is_string() || !contracts::is_valid_project_id(pid->as_string())) {
                throw EngineError::make(400, "INVALID_WIRE", "Invalid studio project.");
            }
            return studio_request(Surface::Mcp, pid->as_string(), cmd);
        }
        validate_tool_schema(input, definition->input_schema.at("oneOf").at(0), "arguments");
    }

    if (name == "kaiwu_scene_motion_render") {
        return run_scene_motion_tool(config_.repo_root, input);
    }
    if (name == "kaiwu_live2d_decompose") {
        return run_decompose_live2d_tool(config_.repo_root, input);
    }
    if (name == "kaiwu_eu_archetypes_list" ||
        name == "kaiwu_eu_assembly_verify" ||
        name == "kaiwu_eu_assembly_compile") {
        validate_tool_schema(input, definition->input_schema, "arguments");
        return call_eu_tool(config_.repo_root, config_.store_dir, config_.trust_root_dir, name, std::move(input));
    }
    if (name == "kaiwu_editorial_render") {
        try {
            if (editorial::v2_is_pack(input)) {
                validate_tool_schema(input, definition->input_schema, "arguments");
                return editorial::v2_render_pack(config_.repo_root, input);
            }
            if (input.is_object()) {
                if (const auto* ip = input.get("includePacks"); ip && ip->is_bool() && !ip->as_bool()) {
                    input.erase("includePacks");
                }
            }
            return editorial::render_editorial(config_.repo_root, std::move(input));
        } catch (const editorial::EditorialError& err) {
            throw translate_editorial_error(err);
        }
    }

    validate_tool_schema(input, definition->input_schema, "arguments");

    if (is_eu_project_call(config_, name, input)) {
        return call_eu_tool(config_.repo_root, config_.store_dir, config_.trust_root_dir, name, std::move(input));
    }
    if (name == "kaiwu_style_analyze") {
        try {
            return editorial::v2_analyze(input.at("imagePath").as_string());
        } catch (const editorial::EditorialError& err) {
            throw translate_editorial_error(err);
        }
    }
    if (name == "kaiwu_style_create") {
        try {
            return editorial::v2_create(input);
        } catch (const editorial::EditorialError& err) {
            throw translate_editorial_error(err);
        }
    }
    if (name == "kaiwu_editorial_list") {
        try {
            return editorial::v2_list(input);
        } catch (const editorial::EditorialError& err) {
            throw translate_editorial_error(err);
        }
    }
    if (name == "kaiwu_registry_search") {
        auto result = registry(
                   opt_string(input, "category"),
                   opt_string(input, "spatialTier"),
                   opt_string(input, "query"))
            .to_json();
        if (!input.contains("category") && !input.contains("spatialTier"))
            result["works"] = library_works(opt_string(input, "query"));
        return result;
    }
    if (name == "kaiwu_templates_list") {
        auto result = templates().list(
            opt_string(input, "format"),
            opt_string(input, "tier"),
            opt_string(input, "primaryBranch"),
            opt_string(input, "query"));
        if (!input.contains("format") && !input.contains("tier") &&
            opt_string(input, "primaryBranch").value_or("APP_WORKBENCH") == "APP_WORKBENCH")
            result["works"] = library_works(opt_string(input, "query"));
        return result;
    }
    if (name == "kaiwu_project_inspect") {
        return inspect(input.at("projectId").as_string());
    }
    if (name == "kaiwu_contract_lift") {
        require_object_arg(input);
        contracts::SourceManifest manifest;
        contracts::EUContractGraph draft;
        try {
            manifest = contracts::from_json<contracts::SourceManifest>(input.at("manifest"));
            draft = contracts::from_json<contracts::EUContractGraph>(input.at("draftContract"));
        } catch (const std::exception& ex) {
            throw EngineError::invalid(ex.what());
        }
        auto issues = draft.validate();
        if (!issues.empty()) {
            std::string joined;
            for (size_t i = 0; i < issues.size(); ++i) {
                if (i > 0) joined.push_back('\n');
                joined += issues[i];
            }
            throw EngineError::invalid(joined);
        }
        try {
            return kernel::to_json(kernel::lift_contract(manifest, draft));
        } catch (const kernel::KernelError& err) {
            throw translate_kernel_error(err);
        }
    }
    if (name == "kaiwu_contract_patch") {
        require_object_arg(input);
        contracts::ChangeInputEU change;
        try {
            change = contracts::from_json<contracts::ChangeInputEU>(input);
        } catch (const std::exception& ex) {
            throw EngineError::invalid(ex.what());
        }
        std::string pid = change.project_id;
        return apply_project_patch(pid, std::move(change), Surface::Mcp).delta;
    }
    if (name == "kaiwu_artifact_export") {
        auto req = ExportRequest::from_json(input);
        return export_artifact(req, Surface::Mcp).to_json();
    }
    if (name == "kaiwu_assumptions_manage") {
        std::string id = take_project_id(input);
        auto req = AssumptionRequest::from_json(input);
        if (req.action == kernel::AssumptionAction::Confirm && !req.assumption_id.has_value()) {
            throw EngineError::invalid("assumptionId is required for action confirm");
        }
        auto updated = update_assumptions(id, req, Surface::Mcp);
        base::Json assumptions = base::Json::array();
        for (const auto& a : updated.contract.assumptions) {
            assumptions.push_back(contracts::to_json(a));
        }
        auto admission = updated.witness.has_value()
            ? updated.witness->admission
            : contracts::AdmissionStatus::Blocked;
        return base::Json::object({
            {"assumptions", std::move(assumptions)},
            {"admission", contracts::to_json(admission)},
            {"witness", updated.witness.has_value() ? contracts::to_json(*updated.witness) : base::Json::null()},
        });
    }
    if (name == "kaiwu_verify_run") {
        contracts::ScopedProofWitness witness;
        if (input.is_object() && input.contains("projectId")) {
            std::string id = take_project_id(input);
            auto opts = ProjectVerifyOptions::from_json(input);
            witness = verify_project_proof(id, opts, Surface::Mcp).proof.witness;
        } else {
            auto opts = LocalVerifyOptions::from_json(input);
            witness = verify_local(opts);
        }
        return contracts::to_json(witness);
    }
    if (name == "kaiwu_visual_review_signoff") {
        require_object_arg(input);
        std::string pid = input.at("projectId").as_string();
        std::string reviewer = input.at("reviewer").as_string();
        std::string decision_str = input.at("decision").as_string();
        contracts::VisualReviewStatus status = (decision_str == "approved")
            ? contracts::VisualReviewStatus::SignedOff
            : contracts::VisualReviewStatus::Rejected;
        std::optional<std::string> notes;
        if (const auto* n = input.get("notes"); n && n->is_string()) {
            notes = n->as_string();
        }
        std::vector<std::string> shots;
        base::Json shots_json = base::Json::array();
        for (const auto& s : input.at("shotsChecked").as_array()) {
            shots.push_back(s.as_string());
            shots_json.push_back(s.as_string());
        }

        ReviewRequest req;
        req.status = status;
        req.reviewer = std::move(reviewer);
        req.notes = std::move(notes);
        req.shots_checked = std::move(shots);

        auto result = review_project(pid, req, Surface::Mcp);
        if (!result.witness.has_value()) {
            throw EngineError::internal("Visual review did not produce a witness.");
        }
        const auto& witness = *result.witness;
        base::Json review = result.visual_review.has_value()
            ? contracts::to_json(*result.visual_review)
            : base::Json::object();
        review["decision"] = decision_str;
        review["shotsChecked"] = std::move(shots_json);

        return base::Json::object({
            {"visualReview", std::move(review)},
            {"admission", contracts::to_json(witness.admission)},
            {"witness", contracts::to_json(witness)},
            {"witnessVerifiedOffline", true},
            {"permissions", permissions_json(&witness)},
        });
    }
    if (name == "kaiwu_witness_verify") {
        contracts::WitnessBundle bundle;
        if (auto bpath = opt_string(input, "bundlePath"); bpath.has_value()) {
            if (input.size() != 1) {
                throw EngineError::invalid("Provide bundlePath or inline witness and contract evidence.");
            }
            bundle = witness_bundle_file(base::path_from_utf8(*bpath));
        } else {
            require_object_arg(input);
            try {
                bundle = contracts::from_json<contracts::WitnessBundle>(input);
            } catch (const std::exception& ex) {
                throw EngineError::invalid(ex.what());
            }
        }
        return kernel::to_json(verify_bundle(bundle));
    }

    throw EngineError::make(404, "UNKNOWN_TOOL", "Unknown tool: " + name);
}

bool LocalMcpBackend::is_legacy() const {
    if (legacy_) return true;
    auto env = base::get_env_utf8("KAIWU_V37_MCP");
    if (env.has_value() && *env == "1") {
        return false;
    }
    std::error_code ec;
    return !std::filesystem::is_directory(engine_->studio_root() / "projects-v37", ec);
}

base::Json LocalMcpBackend::list_tools() const {
    return mcp_tool_discovery(is_legacy());
}

base::Json LocalMcpBackend::call_tool(const std::string& name, base::Json arguments) {
    if (is_legacy() && (is_legacy_blocked_tool(name) || arguments.contains("command"))) {
        throw EngineError::make(404, "UNKNOWN_TOOL", name);
    }
    return engine_->call_tool(name, std::move(arguments));
}

base::Json DaemonMcpBackend::list_tools() const {
    return mcp_tool_discovery(is_legacy());
}

base::Json DaemonMcpBackend::call_tool(const std::string& name, base::Json arguments) {
    if (is_legacy() && (is_legacy_blocked_tool(name) || arguments.contains("command"))) {
        throw EngineError::make(404, "UNKNOWN_TOOL", name);
    }
    if (name == "kaiwu_live2d_decompose") {
        return run_decompose_live2d_tool(repo_root_, arguments);
    }
    if (name == "kaiwu_scene_motion_render") {
        return run_scene_motion_tool(repo_root_, arguments);
    }
    // Existing shared daemons may predate the EU project renderer. Route the
    // complete EU operation through this proxy's current kernel, just like motion.
    const auto& identity = client_.descriptor().identity;
    EngineConfig config;
    config.repo_root = repo_root_;
    config.templates_root = identity.templates_root;
    config.store_dir = identity.store_dir;
    config.trust_root_dir = identity.trust_root_dir;
    if (name == "kaiwu_eu_archetypes_list" || name == "kaiwu_eu_assembly_verify" ||
        name == "kaiwu_eu_assembly_compile" || is_eu_project_call(config, name, arguments)) {
        return KaiwuEngine(std::move(config)).call_tool(name, std::move(arguments));
    }
    // A long-running daemon can predate the currently installed catalogue.
    // Resolve catalogue reads and component exports against the same revision
    // as the proxy. All existing store operations keep their shared daemon.
    if (name == "kaiwu_registry_search" || name == "kaiwu_templates_list" ||
        (name == "kaiwu_artifact_export" && arguments.contains("componentId") &&
            !arguments.contains("projectId") && !arguments.contains("command"))) {
        config.bundle_cache_dir = config.store_dir / ".bundle-cache";
        return KaiwuEngine(std::move(config)).call_tool(name, std::move(arguments));
    }
    if (name == "kaiwu_project_inspect" || name == "kaiwu_artifact_export") {
        const auto id = opt_string(arguments, "projectId");
        if (id && contracts::is_valid_project_id(std::string(*id))) {
            KaiwuEngine local(config);
            if (local.find_library_work(std::string(*id))) return local.call_tool(name, std::move(arguments));
        }
    }
    return client_.call(name, std::move(arguments));
}

} // namespace kaiwu::cli
