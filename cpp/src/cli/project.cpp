#include "cli/engine.hpp"

#include <algorithm>
#include <chrono>
#include <set>
#include <system_error>
#include <unordered_map>

#include "base/crypto.hpp"
#include "cli/eu_assembly.hpp"
#include "base/fs_util.hpp"
#include "cli/ops/studio_ops.hpp"

namespace kaiwu::cli {

namespace {

size_t count_open_assumptions(const contracts::EUContractGraph& contract) {
    size_t count = 0;
    for (const auto& a : contract.assumptions) {
        bool confirmed_time_ok = a.confirmed_at.has_value() && !base::trim_ascii(*a.confirmed_at).empty();
        if (a.status != contracts::AssumptionStatus::Confirmed ||
            !confirmed_time_ok ||
            a.bound_snapshot_rev != contract.revision) {
            ++count;
        }
    }
    return count;
}

std::vector<std::string> collect_locked_ids(const contracts::EUContractGraph& contract, bool rendered_only) {
    std::vector<std::string> ids;
    for (const auto& node : contract.nodes) {
        if (node.mutable_policy == contracts::Mutability::Locked && (!rendered_only || node.rendered)) {
            ids.push_back(node.id);
        }
    }
    return ids;
}

base::JsonObject template_metadata_fields(const contracts::TemplateManifestEntry* entry) {
    base::JsonObject fields;
    fields.insert_or_assign("group", entry ? base::Json(entry->group) : base::Json("项目"));
    fields.insert_or_assign("tier", contracts::to_json(entry ? entry->tier : contracts::TemplateTier::Sample));
    fields.insert_or_assign(
        "sortOrder",
        base::Json(static_cast<uint64_t>(entry ? entry->sort_order : 9007199254740991ULL)));
    fields.insert_or_assign(
        "format",
        contracts::to_json(entry ? entry->format : contracts::TemplateFormat::V36Dual));
    return fields;
}

void extend_object(base::JsonObject& target, base::JsonObject&& extra) {
    for (auto& [k, v] : extra) {
        target.insert_or_assign(std::move(k), std::move(v));
    }
}

} // namespace

base::Json permissions_json(const contracts::ScopedProofWitness* witness) {
    if (witness && witness->permissions.has_value()) {
        return contracts::to_json(*witness->permissions);
    }
    return base::Json::object({
        {"preview", false},
        {"stagingShare", false},
        {"productionExport", false},
    });
}

base::JsonObject proof_fields_object(const contracts::ScopedProofWitness* witness) {
    base::JsonObject fields;
    fields.insert_or_assign(
        "admission",
        contracts::to_json(witness ? witness->admission : contracts::AdmissionStatus::Blocked));
    fields.insert_or_assign(
        "engineering",
        contracts::to_json(
            (witness && witness->engineering.has_value())
                ? *witness->engineering
                : contracts::EngineeringVerdict::Unknown));
    fields.insert_or_assign(
        "visual",
        contracts::to_json(
            (witness && witness->visual.has_value())
                ? *witness->visual
                : contracts::VisualReviewStatus::Pending));
    fields.insert_or_assign(
        "policyId",
        contracts::to_json(
            (witness && witness->policy_id.has_value())
                ? *witness->policy_id
                : contracts::PolicyId::StandardV36));
    fields.insert_or_assign("permissions", permissions_json(witness));
    fields.insert_or_assign("witnessVerifiedOffline", witness != nullptr);
    return fields;
}

ProjectVerifyOptions ProjectVerifyOptions::from_json(const base::Json& j) {
    require_object_arg(j);
    static const std::set<std::string_view> kAllowed = {"forceRebuild", "policyId", "shotsDir"};
    for (const auto& [k, _] : j.as_object()) {
        if (!kAllowed.contains(k)) {
            throw EngineError::invalid("Unknown project verify option: " + k);
        }
    }
    ProjectVerifyOptions opts;
    if (const auto* v = j.get("forceRebuild"); v && !v->is_null()) {
        if (!v->is_bool()) throw EngineError::invalid("forceRebuild must be boolean");
        opts.force_rebuild = v->as_bool();
    }
    if (const auto* v = j.get("policyId"); v && !v->is_null()) {
        try {
            opts.policy_id = contracts::from_json<contracts::PolicyId>(*v);
        } catch (const std::exception& ex) {
            throw EngineError::invalid(ex.what());
        }
    }
    if (const auto* v = j.get("shotsDir"); v && !v->is_null()) {
        if (!v->is_string()) throw EngineError::invalid("shotsDir must be string");
        opts.shots_dir = base::path_from_utf8(v->as_string());
    }
    return opts;
}

AssumptionRequest AssumptionRequest::from_json(const base::Json& j) {
    require_object_arg(j);
    static const std::set<std::string_view> kAllowed = {"action", "assumptionId", "expectedRevision"};
    for (const auto& [k, _] : j.as_object()) {
        if (!kAllowed.contains(k)) {
            throw EngineError::invalid("Unknown assumption field: " + k);
        }
    }
    if (!j.contains("action") || !j.at("action").is_string() ||
        !j.contains("expectedRevision") || !j.at("expectedRevision").is_string()) {
        throw EngineError::invalid("assumptions request requires action and expectedRevision.");
    }
    AssumptionRequest req;
    try {
        req.action = kernel::parse_assumption_action(j.at("action").as_string());
    } catch (const std::exception& ex) {
        throw EngineError::invalid(ex.what());
    }
    req.expected_revision = j.at("expectedRevision").as_string();
    if (const auto* v = j.get("assumptionId"); v && !v->is_null()) {
        if (!v->is_string()) throw EngineError::invalid("assumptionId must be string");
        req.assumption_id = v->as_string();
    }
    return req;
}

base::Json KaiwuEngine::studio_request(
    Surface surface,
    const std::string& id,
    const std::optional<base::Json>& body) {
    auto s = (surface == Surface::Workbench) ? ops::StudioSurface::Workbench : ops::StudioSurface::Mcp;
    try {
        return ops::handle_studio_request(
            studio_root(), s, id, body, studio_jobs_mutex_, studio_jobs_);
    } catch (const ops::StudioOpError& err) {
        throw EngineError::from_studio_code(err.code);
    }
}

Project KaiwuEngine::resolve_project(const std::string& id, Surface surface) {
    if (!contracts::is_valid_project_id(id)) {
        throw EngineError::invalid("Invalid project ID.");
    }
    std::optional<contracts::TemplateManifestEntry> entry;
    for (auto& e : templates().entries()) {
        if (e.project_id == id) {
            entry = std::move(e);
            break;
        }
    }
    std::vector<kernel::ProjectSummary> summaries;
    try {
        summaries = store().list_summaries();
    } catch (const kernel::KernelError& err) {
        throw translate_kernel_error(err);
    }
    const kernel::ProjectSummary* found_summary = nullptr;
    for (const auto& s : summaries) {
        if (s.project_id == id) {
            found_summary = &s;
            break;
        }
    }
    auto project = resolve_known(id, std::move(entry), found_summary, surface);
    if (!project.entry && is_eu_assembly_snapshot(project.contract())) {
        throw EngineError::make(422, "EU_ASSEMBLY_SOURCE_REQUIRED",
            "请恢复登记的装配单 eu-assemblies/" + id + ".eu3.json 后重新打开工程。");
    }
    return project;
}

Project KaiwuEngine::resolve_known(
    const std::string& id,
    std::optional<contracts::TemplateManifestEntry> entry,
    const kernel::ProjectSummary* summary,
    Surface surface) {
    const auto& st = store();
    std::optional<kernel::LatestRevision> latest_opt;
    try {
        latest_opt = st.get_latest(id);
    } catch (const kernel::KernelError& err) {
        throw translate_kernel_error(err);
    }

    if (latest_opt.has_value()) {
        auto latest = std::move(*latest_opt);
        std::optional<std::string> digest = summary ? summary->content_digest : std::nullopt;
        if (entry.has_value() && surface == Surface::Workbench) {
            auto [seed, next_digest] = templates().contract(*entry);
            if (!digest.has_value() || *digest != next_digest) {
                std::string base_rev = latest.contract.revision;
                seed.revision = base::hash_canonical(base::Json::object({
                    {"baseRevision", base_rev},
                    {"contentDigest", next_digest},
                }));
                for (auto& assumption : seed.assumptions) {
                    assumption.bound_snapshot_rev = seed.revision;
                }
                try {
                    st.save_contract_atomic(seed, std::string_view(base_rev));
                    st.save_content_digest(id, next_digest);
                    latest_opt = st.get_latest(id);
                } catch (const kernel::KernelError& err) {
                    throw translate_kernel_error(err);
                }
                if (!latest_opt.has_value()) {
                    throw project_not_found(id);
                }
                latest = std::move(*latest_opt);
                digest = std::move(next_digest);
                clear_circuit(id);
            }
        }
        return Project{std::move(latest), std::move(entry), std::move(digest), true};
    }

    if (!entry.has_value()) {
        throw project_not_found(id);
    }
    auto [contract, digest] = templates().contract(*entry);
    kernel::LatestRevision fresh;
    fresh.contract = std::move(contract);
    return Project{std::move(fresh), std::move(entry), std::move(digest), false};
}

Project KaiwuEngine::writable_project(const std::string& id, Surface surface) {
    Project project = resolve_project(id, surface);
    if (project.stored) {
        return project;
    }
    const auto& st = store();
    std::error_code ec;
    std::filesystem::create_directories(st.root(), ec);
    if (ec) {
        throw EngineError::internal("Failed creating store root: " + ec.message());
    }

    auto staging_dir = st.root() / (".mount-" + base::hex_encode(base::random_bytes(4)));
    std::filesystem::create_directories(staging_dir, ec);
    if (ec) {
        throw EngineError::internal("Failed creating staging dir: " + ec.message());
    }
    struct StagingCleanup {
        std::filesystem::path dir;
        ~StagingCleanup() { base::remove_all_safe(dir); }
    } cleanup{staging_dir};

    kernel::RevisionStore staged(staging_dir);
    try {
        staged.save_contract_atomic(project.contract(), std::nullopt);
        if (project.digest.has_value()) {
            staged.save_content_digest(id, *project.digest);
        }
        if (project.entry.has_value()) {
            if (auto proof = template_proof(*project.entry, project.contract()); proof.has_value()) {
                if (proof->observation.has_value()) {
                    staged.save_observation_atomic(id, *proof->observation);
                }
                staged.save_witness_atomic(proof->witness);
                if (proof->witness.visual_review.has_value()) {
                    project.latest.visual_review = proof->witness.visual_review.value();
                } else {
                    project.latest.visual_review = std::nullopt;
                }
                project.latest.witness = std::move(proof->witness);
            }
        }
    } catch (const kernel::KernelError& err) {
        throw translate_kernel_error(err);
    }

    auto src_proj = staging_dir / base::path_from_utf8(id);
    auto dst_proj = st.root() / base::path_from_utf8(id);
    std::filesystem::rename(src_proj, dst_proj, ec);
    if (ec) {
        try {
            if (st.get_latest(id).has_value()) {
                return resolve_project(id, surface);
            }
        } catch (const kernel::KernelError& err) {
            throw translate_kernel_error(err);
        }
        throw EngineError::internal("Failed publishing staged project: " + ec.message());
    }
    project.stored = true;
    return project;
}

base::Json KaiwuEngine::projects_list() {
    std::unordered_map<std::string, kernel::ProjectSummary> summaries;
    try {
        for (auto& s : store().list_summaries()) {
            summaries.emplace(s.project_id, std::move(s));
        }
    } catch (const kernel::KernelError& err) {
        throw translate_kernel_error(err);
    }

    auto entries = templates().entries();
    std::vector<base::Json> projects;
    projects.reserve(entries.size() + summaries.size());

    for (auto& entry : entries) {
        std::string id = entry.project_id;
        auto lock = project_writer(id);
        std::optional<kernel::ProjectSummary> summary;
        if (auto it = summaries.find(id); it != summaries.end()) {
            summary = std::move(it->second);
            summaries.erase(it);
        }
        Project project = resolve_known(
            id, std::move(entry), summary.has_value() ? &(*summary) : nullptr, Surface::Workbench);
        const kernel::ProjectSummary* prev =
            (summary.has_value() && summary->revision == project.contract().revision) ? &(*summary) : nullptr;
        projects.push_back(project_summary(project, prev));
    }

    // Only registered assemblies are served by the shared assembly compiler.
    // Leave the native template and legacy project path untouched.
    std::set<std::string> taken;
    for (const auto& row : projects) taken.insert(row.at("projectId").as_string());
    for (const auto& root : eu_assembly_roots(config_)) {
        auto items = call_eu_tool(config_.repo_root, root, config_.trust_root_dir, "workbench:list", base::Json::object());
        for (auto& item : items.as_array()) {
            const auto& id = item.at("projectId").as_string();
            // Dispatch must be able to reopen the exact file the list names.
            if (taken.contains(id) || find_eu_assembly(config_, id) != root) continue;
            taken.insert(id);
            summaries.erase(id);
            projects.push_back(std::move(item));
        }
    }

    for (auto& [id, summary] : summaries) {
        if (id == "kaiwu-pro-workbench" || id == "kaiwu-spatial-showcase") {
            continue;
        }
        if (summary.revision == "unavailable") {
            base::Json row = kernel::to_json(summary);
            extend_object(row.as_object(), template_metadata_fields(nullptr));
            row["witnessVerifiedOffline"] = false;
            projects.push_back(std::move(row));
        } else {
            auto lock = project_writer(id);
            Project project = resolve_known(id, std::nullopt, &summary, Surface::Workbench);
            if (is_eu_assembly_snapshot(project.contract())) {
                // A readable source was already consumed above. Do not present
                // cached permissions or a generic renderer for an orphan snapshot.
                auto row = kernel::to_json(summary);
                row["format"] = "eu3-assembly";
                row["group"] = "AI 装配工程";
                row["tier"] = "eu3_assembly";
                row["sortOrder"] = uint64_t{0};
                extend_object(row.as_object(), proof_fields_object(nullptr));
                projects.push_back(std::move(row));
            } else {
                projects.push_back(project_summary(project, &summary));
            }
        }
    }

    const auto works = library_works();
    for (auto item : works.as_array()) {
        if (taken.contains(item.at("projectId").as_string()) ||
            summaries.contains(item.at("projectId").as_string())) continue;
        item["tier"] = "sample";
        item["activeDomains"] = base::Json::array();
        item["updatedAt"] = "";
        item["openAssumptions"] = uint64_t{0};
        extend_object(item.as_object(), proof_fields_object(nullptr));
        item["permissions"]["preview"] = true;
        projects.push_back(std::move(item));
    }

    std::sort(projects.begin(), projects.end(), [](const base::Json& a, const base::Json& b) {
        uint64_t oa = a.contains("sortOrder") ? a.at("sortOrder").uint64_or(UINT64_MAX) : UINT64_MAX;
        uint64_t ob = b.contains("sortOrder") ? b.at("sortOrder").uint64_or(UINT64_MAX) : UINT64_MAX;
        if (oa != ob) return oa < ob;
        std::string_view ia = a.contains("projectId") ? a.at("projectId").try_string().value_or("") : "";
        std::string_view ib = b.contains("projectId") ? b.at("projectId").try_string().value_or("") : "";
        return ia < ib;
    });

    return base::Json(std::move(projects));
}

base::Json KaiwuEngine::project_summary(
    const Project& project,
    const kernel::ProjectSummary* summary) const {
    const auto& contract = project.contract();
    auto proof = project_proof(project, std::nullopt);
    const auto* witness = proof.has_value() ? &proof->witness : nullptr;

    base::Json domains = base::Json::array();
    for (auto d : contract.active_domains) {
        domains.push_back(contracts::to_json(d));
    }
    std::string updated_at = "1970-01-01T00:00:00.000Z";
    if (summary) {
        updated_at = summary->updated_at;
    } else if (witness) {
        updated_at = witness->issued_at;
    }

    base::Json output = base::Json::object({
        {"projectId", contract.project_id},
        {"title", contract.title},
        {"revision", contract.revision},
        {"primaryBranch", contracts::to_json(contract.primary_branch)},
        {"activeDomains", std::move(domains)},
        {"openAssumptions", static_cast<uint64_t>(count_open_assumptions(contract))},
        {"updatedAt", std::move(updated_at)},
    });
    if (project.digest.has_value()) {
        output["contentDigest"] = *project.digest;
    }
    extend_object(output.as_object(), template_metadata_fields(project.entry.has_value() ? &(*project.entry) : nullptr));
    extend_object(output.as_object(), proof_fields_object(witness));
    return output;
}

base::Json KaiwuEngine::inspect(const std::string& id) {
    if (auto item = find_library_work(id)) {
        const auto artifact = read_library_work(*item);
        const auto location = "/?projectId=" + id;
        return base::Json::object({
            {"version", std::string(contracts::KAIWU_VERSION)}, {"source", "work"},
            {"projectId", id}, {"title", item->at("title")}, {"format", "standalone-html"},
            {"primaryBranch", item->at("primaryBranch")}, {"revision", item->at("revision")},
            {"contentDigest", artifact.hash}, {"workbenchPath", location},
            {"checkedWorkbenchPath", location + "&contentDigest=sha256%3A" + artifact.hash.substr(7)},
            {"activeDomains", base::Json::array()}, {"lockedEuIds", base::Json::array()},
            {"euCount", uint64_t{0}}, {"openAssumptionsCount", uint64_t{0}},
            {"latestWitness", nullptr}, {"witnessVerifiedOffline", false},
            {"permissions", base::Json::object({{"preview", true}, {"stagingShare", false}, {"productionExport", false}})},
            {"capabilities", base::Json::object({
                {"totalRules", uint64_t{0}}, {"registryCount", static_cast<uint64_t>(registry_count())},
                {"supportsScopedCssPatch", false}, {"supportsVisualReviewSignoff", false},
            })},
        });
    }
    Project project = resolve_project(id, Surface::Mcp);
    const auto& contract = project.contract();
    auto proof = project_proof(project, std::nullopt);
    const auto* witness = proof.has_value() ? &proof->witness : nullptr;
    auto fmt = effective_format(project, contract);

    base::Json domains = base::Json::array();
    for (auto d : contract.active_domains) {
        domains.push_back(contracts::to_json(d));
    }
    base::Json locked = base::Json::array();
    for (const auto& lid : collect_locked_ids(contract, false)) {
        locked.push_back(lid);
    }

    auto sem = contracts::audit_contract_semantics(contract, fmt == contracts::TemplateFormat::V36Dual);

    base::Json result = base::Json::object({
        {"version", std::string(contracts::KAIWU_VERSION)},
        {"source", project.stored ? "stored" : "template"},
        {"projectId", id},
        {"revision", contract.revision},
        {"format", contracts::to_json(fmt)},
        {"title", contract.title},
        {"primaryBranch", contracts::to_json(contract.primary_branch)},
        {"activeDomains", std::move(domains)},
        {"lockedEuIds", std::move(locked)},
        {"euCount", static_cast<uint64_t>(contract.nodes.size())},
        {"openAssumptionsCount", static_cast<uint64_t>(count_open_assumptions(contract))},
        {"semanticHealth", contracts::to_json(sem)},
        {"latestWitness", witness ? contracts::to_json(*witness) : base::Json::null()},
        {"witnessVerifiedOffline", witness != nullptr},
        {"permissions", permissions_json(witness)},
        {"capabilities", base::Json::object({
            {"totalRules", static_cast<uint64_t>(kernel::all_rules().size())},
            {"registryCount", static_cast<uint64_t>(registry_count())},
            {"supportsScopedCssPatch", true},
            {"supportsVisualReviewSignoff", true},
        })},
    });
    if (project.digest.has_value()) {
        result["contentDigest"] = *project.digest;
    }
    return result;
}

void KaiwuEngine::clear_circuit(const std::string& id) {
    std::lock_guard<std::mutex> lk(circuits_mutex_);
    circuits_.erase(id);
}

ProjectPatch KaiwuEngine::apply_project_patch(
    const std::string& id,
    contracts::ChangeInputEU change,
    Surface surface) {
    if (change.project_id != id) {
        throw EngineError::make(400, "PROJECT_MISMATCH", "The patch projectId does not match the path.");
    }
    auto lock = project_writer(id);
    Project project = writable_project(id, surface);
    const auto& base = project.contract();
    change.actor_role = contracts::PatchActorRole::PatchAgent;

    kernel::PatchOutput patch;
    {
        std::lock_guard<std::mutex> lk(circuits_mutex_);
        auto it = circuits_.find(id);
        if (it == circuits_.end()) {
            it = circuits_.emplace(id, kernel::PatchCircuitBreaker::create(base)).first;
        }
        try {
            patch = kernel::apply_patch(base, change, it->second);
        } catch (const kernel::KernelError& err) {
            throw translate_kernel_error(err);
        }
    }

    bool dual_http = (surface == Surface::Workbench) && project.template_backed_dual();
    if (surface == Surface::Workbench && !dual_http && patch.scoped_patch_css.has_value()) {
        throw EngineError::make(422, "STYLE_PATCH_UNSUPPORTED", "Scoped CSS requires a dual-artifact project.");
    }

    std::optional<std::string> baseline_css;
    try {
        baseline_css = store().read_contract_scoped_css(base);
    } catch (const kernel::KernelError& err) {
        throw translate_kernel_error(err);
    }

    contracts::EUContractGraph next = patch.next_contract;
    std::optional<std::string> css;
    if (patch.scoped_patch_css.has_value()) {
        if (baseline_css.has_value()) {
            css = *baseline_css + "\n" + *patch.scoped_patch_css;
        } else {
            css = *patch.scoped_patch_css;
        }
    }

    std::optional<std::string> digest;
    if (css.has_value()) {
        digest = base::hash_canonical(base::Json(*css));
        contracts::EvidenceEntry ev;
        ev.atom_id = std::string(kernel::SCOPED_CSS_EVIDENCE_ID);
        ev.source_ref = std::string(kernel::SCOPED_CSS_SOURCE_REF);
        ev.kind = contracts::EvidenceKind::AstStatic;
        ev.digest = *digest;
        next.atoms.evidence[std::string(kernel::SCOPED_CSS_EVIDENCE_ID)] = std::move(ev);
    }

    auto ids = collect_locked_ids(base, true);
    bool check_geometry = !ids.empty() && (dual_http || css.has_value());
    bool changed = (next.revision != base.revision);
    std::optional<std::string_view> effective_css =
        css.has_value() ? std::optional<std::string_view>(*css)
                        : (baseline_css.has_value() ? std::optional<std::string_view>(*baseline_css) : std::nullopt);

    if (changed && (dual_http || check_geometry)) {
        auto candidate = standalone(project, next, effective_css);
        auto observation = observe(next, candidate, std::nullopt);
        auto baseline_artifact = standalone(
            project,
            base,
            baseline_css.has_value() ? std::optional<std::string_view>(*baseline_css) : std::nullopt);
        auto prior = project_proof(project, baseline_artifact.hash);

        std::optional<EngineError> issue;
        if (check_geometry) {
            contracts::RuntimeObservation baseline_obs;
            if (prior.has_value() && prior->observation.has_value() &&
                kernel::locked_geometry(&(*prior->observation), ids) != nullptr) {
                baseline_obs = *prior->observation;
            } else {
                baseline_obs = observe(base, baseline_artifact, std::nullopt);
            }
            try {
                kernel::compare_locked_geometry(
                    kernel::locked_geometry(&baseline_obs, ids),
                    kernel::locked_geometry(&observation, {}));
            } catch (const kernel::KernelError& err) {
                issue = translate_kernel_error(err);
            }
        }

        if (dual_http || issue.has_value()) {
            std::optional<contracts::PolicyId> policy =
                prior.has_value() ? prior->witness.policy_id : std::nullopt;
            auto witness = adjudicate(next, observation, candidate.hash, policy, nullptr);
            if (dual_http && witness.engineering != contracts::EngineeringVerdict::Pass) {
                if (!issue.has_value()) {
                    base::Json failed_rules = base::Json::array();
                    for (const auto& rule : witness.rule_results) {
                        if (rule.verdict == contracts::RuleVerdict::Fail ||
                            rule.verdict == contracts::RuleVerdict::Unknown) {
                            failed_rules.push_back(contracts::to_json(rule));
                        }
                    }
                    EngineError e(422, "PATCH_VERIFICATION_FAILED", "The patch failed engineering verification.");
                    e.with_details(std::move(failed_rules));
                    issue = std::move(e);
                }
            }
            if (issue.has_value()) {
                throw record_failed_patch(base, next, witness, std::move(*issue));
            }
        }
    }

    std::optional<Artifact> preview_art;
    if (surface == Surface::Workbench) {
        preview_art = preview_project(project, next, effective_css, control_origin(), std::nullopt);
    }
    if (dual_http) {
        (void)resolve_project(id, surface);
    }

    contracts::EUContractGraph saved;
    try {
        saved = store().save_patch_atomic(patch);
    } catch (const kernel::KernelError& err) {
        throw translate_kernel_error(err);
    }
    if (changed) {
        clear_circuit(id);
    }

    base::Json delta = contracts::to_json(patch.delta_ledger);
    if (digest.has_value()) {
        delta["scopedPatchDigest"] = *digest;
        if (check_geometry) {
            delta["lockedGeometryVerified"] = true;
        }
    }
    project.latest.contract = std::move(saved);
    return ProjectPatch{std::move(project), std::move(delta), std::move(preview_art)};
}

EngineError KaiwuEngine::record_failed_patch(
    const contracts::EUContractGraph& base,
    const contracts::EUContractGraph& next,
    const contracts::ScopedProofWitness& witness,
    EngineError error) {
    std::lock_guard<std::mutex> lk(circuits_mutex_);
    auto it = circuits_.find(base.project_id);
    if (it == circuits_.end()) {
        it = circuits_.emplace(base.project_id, kernel::PatchCircuitBreaker::create(base)).first;
    }
    auto& state = it->second;

    std::vector<std::string> codes = {error.code};
    if (error.details.has_value() && error.details->is_object()) {
        if (const auto* drifts = error.details->get("drifts"); drifts && drifts->is_array()) {
            for (const auto& d : drifts->as_array()) {
                std::string c = d.contains("code") ? base::dump_json(d.at("code")) : "null";
                std::string vp = d.contains("viewport") ? base::dump_json(d.at("viewport")) : "null";
                std::string eid = d.contains("euId") ? base::dump_json(d.at("euId")) : "null";
                codes.push_back(c + ":" + vp + ":" + eid);
            }
        }
    }
    try {
        state.record_verification_attempt(next, witness, codes);
    } catch (const kernel::KernelError& err) {
        throw translate_kernel_error(err);
    }

    if (state.halt_reason.has_value()) {
        EngineError halted(
            422,
            std::string(*state.halt_reason),
            "The patch circuit halted and retained the current revision.");
        halted.with_details(base::Json::object({
            {"failure", error.code},
            {"details", error.details.value_or(base::Json::null())},
            {"rollbackRevision", base.revision},
            {"circuitBreakerHalted", true},
        }));
        return halted;
    }
    return error;
}

ProjectVerification KaiwuEngine::verify_project_proof(
    const std::string& id,
    const ProjectVerifyOptions& input,
    Surface surface) {
    auto lock = project_writer(id);
    Project project = writable_project(id, surface);
    const auto& contract = project.contract();
    std::optional<std::string> css;
    try {
        css = store().read_contract_scoped_css(contract);
    } catch (const kernel::KernelError& err) {
        throw translate_kernel_error(err);
    }

    auto started = std::chrono::steady_clock::now();
    auto artifact = standalone(
        project, contract, css.has_value() ? std::optional<std::string_view>(*css) : std::nullopt);
    bool dual = (surface == Surface::Workbench) &&
                (effective_format(project, contract) == contracts::TemplateFormat::V36Dual);

    std::optional<compiler::ArtifactExportOutput> source_ok;
    std::optional<EngineError> source_err;
    if (dual) {
        try {
            source_ok = project_source(contract, css);
        } catch (const EngineError& err) {
            source_err = err;
        }
    }

    if (!input.force_rebuild && !input.shots_dir.has_value()) {
        auto cached = project_proof(project, artifact.hash);
        if (cached.has_value() &&
            cached->observation.has_value() &&
            cached->witness.policy_id == input.policy_id &&
            cached->witness.adjudication_tier != contracts::AdjudicationTier::Tier1Partial &&
            !source_err.has_value()) {
            bool react_cache_hit = true;
            std::optional<ReactVerificationOutcome> react_out;
            if (source_ok.has_value()) {
                try {
                    auto rp = check_react_export(contract, cached->witness, *source_ok);
                    react_out = ReactVerificationOutcome{std::move(rp), std::nullopt};
                } catch (...) {
                    react_cache_hit = false;
                }
            }
            if (react_cache_hit) {
                if (cached->witness.engineering == contracts::EngineeringVerdict::Pass) {
                    clear_circuit(id);
                }
                return ProjectVerification{std::move(*cached), std::move(react_out), 0};
            }
        }
    }

    auto observation = observe(contract, artifact, input.shots_dir);
    const contracts::VisualReviewRecord* review = nullptr;
    if (project.latest.visual_review.has_value() &&
        project.latest.visual_review->artifact_hash == artifact.hash) {
        review = &(*project.latest.visual_review);
    }

    auto witness = adjudicate(contract, observation, artifact.hash, input.policy_id, review);

    std::optional<ReactVerificationOutcome> react_outcome;
    if (dual) {
        if (source_ok.has_value()) {
            try {
                auto rp = verify_source(contract, witness, *source_ok);
                react_outcome = ReactVerificationOutcome{std::move(rp), std::nullopt};
            } catch (const EngineError& err) {
                react_outcome = ReactVerificationOutcome{std::nullopt, err};
            }
        } else if (source_err.has_value()) {
            react_outcome = ReactVerificationOutcome{std::nullopt, *source_err};
        }
    }

    if (surface == Surface::Workbench) {
        if (resolve_project(id, surface).contract() != contract) {
            throw EngineError::make(409, "RECHECK_REQUIRED", "验证期间项目已变化，请重新验证。");
        }
    }

    try {
        if (witness.observation_hash.has_value()) {
            store().save_observation_atomic(id, observation);
        }
        store().save_witness_atomic(witness);
    } catch (const kernel::KernelError& err) {
        throw translate_kernel_error(err);
    }

    if (witness.engineering == contracts::EngineeringVerdict::Pass) {
        clear_circuit(id);
    }

    uint64_t elapsed_ms = static_cast<uint64_t>(
        std::chrono::duration_cast<std::chrono::milliseconds>(
            std::chrono::steady_clock::now() - started)
            .count());

    return ProjectVerification{
        VerifiedProof{std::move(witness), std::move(observation)},
        std::move(react_outcome),
        elapsed_ms,
    };
}

kernel::LatestRevision KaiwuEngine::update_assumptions(
    const std::string& id,
    const AssumptionRequest& input,
    Surface surface) {
    if (input.action == kernel::AssumptionAction::Confirm && !input.assumption_id.has_value()) {
        throw EngineError::invalid("assumptionId is required for action confirm");
    }
    auto lock = project_writer(id);
    Project project = writable_project(id, surface);
    auto root = signing_root();
    kernel::LatestRevision updated;
    try {
        updated = kernel::manage_assumptions(
            store(),
            id,
            input.expected_revision,
            input.action,
            input.assumption_id.has_value() ? std::optional<std::string_view>(*input.assumption_id) : std::nullopt,
            root);
    } catch (const kernel::KernelError& err) {
        throw translate_kernel_error(err);
    }
    if (updated.contract.revision != project.contract().revision) {
        clear_circuit(id);
    }
    auto proof = stored_proof(updated, std::nullopt);
    if (proof.has_value()) {
        updated.witness = std::move(proof->witness);
    } else {
        updated.witness = std::nullopt;
    }
    return updated;
}

kernel::LatestRevision KaiwuEngine::review_project(
    const std::string& id,
    const ReviewRequest& input,
    Surface surface) {
    auto lock = project_writer(id);
    Project project = writable_project(id, surface);
    const std::string& current = project.contract().revision;
    const std::string& expected = input.expected_revision.has_value() ? *input.expected_revision : current;
    if (expected != current) {
        throw EngineError::make(409, "REVISION_CONFLICT", "The visual review revision is stale.");
    }

    auto requires_witness = [&]() {
        return EngineError::make(
            422,
            surface == Surface::Mcp ? "WITNESS_REQUIRED" : "VISUAL_REVIEW_REQUIRES_WITNESS",
            "Visual review requires the current verified full observation.");
    };

    if (surface == Surface::Workbench && project.template_backed_dual()) {
        std::optional<std::string> css;
        try {
            css = store().read_contract_scoped_css(project.contract());
        } catch (const kernel::KernelError& err) {
            throw translate_kernel_error(err);
        }
        auto artifact = standalone(
            project, project.contract(), css.has_value() ? std::optional<std::string_view>(*css) : std::nullopt);
        if (!project_proof(project, artifact.hash).has_value()) {
            throw requires_witness();
        }
    }

    auto root = signing_root();
    try {
        return kernel::signoff_visual_review(
            store(),
            id,
            expected,
            input.status,
            input.reviewer,
            input.notes.has_value() ? std::optional<std::string_view>(*input.notes) : std::nullopt,
            input.shots_checked,
            root);
    } catch (const kernel::KernelError& err) {
        if (err.code == "VISUAL_REVIEW_REQUIRES_WITNESS") {
            throw requires_witness();
        }
        throw translate_kernel_error(err);
    }
}

contracts::TemplateFormat KaiwuEngine::effective_format(
    const Project& project,
    const contracts::EUContractGraph& contract) const {
    if (project.format() != contracts::TemplateFormat::LegacyHtml ||
        (!project.stored && contract == project.contract())) {
        return project.format();
    }
    const auto& entry = *project.entry;
    auto [seed, _] = templates().contract(entry);

    auto markup_hash = [](contracts::EUContractGraph g) -> std::string {
        g.atoms.evidence.erase(std::string(kernel::SCOPED_CSS_EVIDENCE_ID));
        for (auto& node : g.nodes) {
            node.epistemic.validation = contracts::EpistemicValidation::Unknown;
        }
        try {
            return kernel::visual_contract_hash(g);
        } catch (const kernel::KernelError& err) {
            throw translate_kernel_error(err);
        }
    };

    if (markup_hash(std::move(seed)) == markup_hash(contract)) {
        return contracts::TemplateFormat::LegacyHtml;
    }
    return contracts::TemplateFormat::V36Dual;
}

} // namespace kaiwu::cli
