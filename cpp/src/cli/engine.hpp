#pragma once

#include <array>
#include <cstdint>
#include <filesystem>
#include <map>
#include <memory>
#include <mutex>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "base/json.hpp"
#include "cli/config.hpp"
#include "cli/error.hpp"
#include "cli/templates.hpp"
#include "compiler/compiler.hpp"
#include "contracts/contracts.hpp"
#include "fonts/fonts.hpp"
#include "kernel/kernel.hpp"
#include "server/backend.hpp"
#include "verifier/verifier.hpp"

namespace kaiwu::cli::ops {
class StudioLedger;
}

namespace kaiwu::cli {

inline constexpr std::array<contracts::DomainId, 6> kAllDomains = {
    contracts::DomainId::Uiux,
    contracts::DomainId::Web,
    contracts::DomainId::ThreeD,
    contracts::DomainId::Kit,
    contracts::DomainId::Visual,
    contracts::DomainId::Motion,
};

enum class Surface {
    Workbench,
    Mcp,
};

enum class ExportTarget {
    ReactSource,
    SingleFileHtml,
};

std::string_view to_string(ExportTarget target);
ExportTarget parse_export_target(std::string_view s);

EngineError export_blocked(ExportTarget target, std::string_view code, std::string_view reason, std::string_view message);
EngineError export_changed(ExportTarget target);
EngineError export_missing(ExportTarget target);
EngineError export_invalid(ExportTarget target);
void export_authorize(ExportTarget target, const contracts::ScopedProofWitness& witness);

enum class RenderMode {
    Csr,
    Prerender,
};

RenderMode parse_render_mode(std::string_view s);

struct Artifact {
    std::string html;
    std::string hash;

    compiler::ArtifactExportOutput into_export(std::string_view name) const;
    server::RenderedPreview into_preview(std::string revision) const;
};

struct ExportRequest {
    std::optional<std::string> project_id;
    std::optional<std::string> component_id;
    std::optional<std::map<std::string, contracts::ParamValue>> param_overrides;
    ExportTarget target = ExportTarget::SingleFileHtml;
    RenderMode render_mode = RenderMode::Csr;
    compiler::FontMode font_mode = compiler::FontMode::Inline;

    static ExportRequest from_json(const base::Json& j);
};

struct Project {
    kernel::LatestRevision latest;
    std::optional<contracts::TemplateManifestEntry> entry;
    std::optional<std::string> digest;
    bool stored = false;

    const contracts::EUContractGraph& contract() const noexcept { return latest.contract; }
    contracts::TemplateFormat format() const noexcept {
        return entry.has_value() ? entry->format : contracts::TemplateFormat::V36Dual;
    }
    bool template_backed_dual() const noexcept {
        return entry.has_value() && entry->format == contracts::TemplateFormat::V36Dual;
    }
};

struct ProjectVerifyOptions {
    bool force_rebuild = false;
    contracts::PolicyId policy_id = contracts::PolicyId::StandardV36;
    std::optional<std::filesystem::path> shots_dir;

    static ProjectVerifyOptions from_json(const base::Json& j);
};

struct AssumptionRequest {
    kernel::AssumptionAction action = kernel::AssumptionAction::Confirm;
    std::optional<std::string> assumption_id;
    std::string expected_revision;

    static AssumptionRequest from_json(const base::Json& j);
};

struct ReviewRequest {
    std::optional<std::string> expected_revision;
    contracts::VisualReviewStatus status = contracts::VisualReviewStatus::Pending;
    std::string reviewer;
    std::optional<std::string> notes;
    std::vector<std::string> shots_checked;
};

struct VerifiedProof {
    contracts::ScopedProofWitness witness;
    std::optional<contracts::RuntimeObservation> observation;
};

struct ReactProof {
    std::string source_hash;
    std::string dist_hash;
    contracts::ScopedProofWitness witness;
    contracts::RuntimeObservation observation;

    base::Json to_json() const;
    static ReactProof from_json(const base::Json& j);
};

struct ReactVerificationOutcome {
    std::optional<ReactProof> ok_proof;
    std::optional<EngineError> err;
};

struct ProjectVerification {
    VerifiedProof proof;
    std::optional<ReactVerificationOutcome> react;
    uint64_t duration_ms = 0;
};

struct ProjectPatch {
    Project project;
    base::Json delta;
    std::optional<Artifact> preview;
};

struct LocalVerifyOptions {
    contracts::EUContractGraph contract;
    std::filesystem::path artifact_dir;
    std::optional<std::string> artifact_hash;
    std::optional<std::filesystem::path> source_dir;
    std::optional<contracts::PolicyId> policy_id;
    std::optional<uint64_t> timeout_ms;
    bool include_kit_slider_extremes = false;
    std::optional<std::filesystem::path> shots_dir;

    static LocalVerifyOptions from_json(const base::Json& j);
};

// RAII per-project write mutex guard (mirrors Rust OwnedMutexGuard<()>).
class ProjectWriteLock {
public:
    ProjectWriteLock(std::shared_ptr<std::mutex> mu) : mu_(std::move(mu)), lock_(*mu_) {}
    ProjectWriteLock(const ProjectWriteLock&) = delete;
    ProjectWriteLock& operator=(const ProjectWriteLock&) = delete;
    ProjectWriteLock(ProjectWriteLock&&) noexcept = default;
    ProjectWriteLock& operator=(ProjectWriteLock&&) noexcept = default;

private:
    std::shared_ptr<std::mutex> mu_;
    std::unique_lock<std::mutex> lock_;
};

// Error translation helpers.
EngineError translate_kernel_error(const kernel::KernelError& err);
EngineError translate_verifier_error(const verifier::VerifierError& err);
EngineError translate_contract_trust_error(const contracts::ContractError& err);
server::ServerApiError to_server_error(const EngineError& err);

contracts::RecipeId component_recipe(const contracts::ComponentManifest& manifest);
EngineError project_not_found(std::string_view id);
base::Json permissions_json(const contracts::ScopedProofWitness* witness);
base::JsonObject proof_fields_object(const contracts::ScopedProofWitness* witness);

contracts::WitnessBundle witness_bundle_file(const std::filesystem::path& path);
void check_export_files(
    const contracts::EUContractGraph& contract,
    const compiler::ArtifactExportOutput& output,
    std::string_view expected_hash,
    ExportTarget target);

class KaiwuEngine : public server::WorkbenchBackend {
public:
    explicit KaiwuEngine(EngineConfig cfg);
    ~KaiwuEngine() override;

    KaiwuEngine(const KaiwuEngine&) = delete;
    KaiwuEngine& operator=(const KaiwuEngine&) = delete;

    const EngineConfig& config() const noexcept { return config_; }
    std::filesystem::path studio_root() const { return config_.studio_root(); }

    const compiler::CatalogLoader& catalog() const;
    std::shared_ptr<fonts::FontRegistry> fonts() const;
    const TemplateLibrary& templates() const;
    const kernel::RevisionStore& store() const;

    ProjectWriteLock project_writer(const std::string& id) const;

    void set_control_origin(std::string origin);
    std::string control_origin() const;

    compiler::RegistrySearchOutput registry(
        std::optional<std::string_view> category = std::nullopt,
        std::optional<std::string_view> tier = std::nullopt,
        std::optional<std::string_view> query = std::nullopt) const;

    const contracts::ComponentManifest& component(std::string_view id) const;
    contracts::ArtDirectionRecipe recipe(contracts::RecipeId id) const;
    size_t registry_count() const;
    // A whole HTML work is a source asset, never a synthetic editable EU contract.
    base::Json library_works(std::optional<std::string_view> query = std::nullopt) const;
    std::optional<base::Json> find_library_work(const std::string& id) const;
    Artifact read_library_work(const base::Json& item) const;
    compiler::ArtifactExportOutput install(const compiler::InstallOptions& options) const;

    // --- Studio request (v3.7) ---
    base::Json studio_request(Surface surface, const std::string& id, const std::optional<base::Json>& body);

    // --- Project lifecycle ---
    Project resolve_project(const std::string& id, Surface surface);
    base::Json projects_list();
    base::Json inspect(const std::string& id);
    ProjectPatch apply_project_patch(const std::string& id, contracts::ChangeInputEU change, Surface surface);
    ProjectVerification verify_project_proof(const std::string& id, const ProjectVerifyOptions& input, Surface surface);
    kernel::LatestRevision update_assumptions(const std::string& id, const AssumptionRequest& input, Surface surface);
    kernel::LatestRevision review_project(const std::string& id, const ReviewRequest& input, Surface surface);
    contracts::TemplateFormat effective_format(const Project& project, const contracts::EUContractGraph& contract) const;

    // --- Proof & Witness ---
    contracts::TrustRootMaterial signing_root() const;
    contracts::TrustRootMaterial public_root() const;
    std::optional<VerifiedProof> template_proof(
        const contracts::TemplateManifestEntry& entry,
        const contracts::EUContractGraph& contract) const;
    std::optional<VerifiedProof> stored_proof(
        const kernel::LatestRevision& latest,
        std::optional<std::string_view> expected_hash = std::nullopt) const;
    std::optional<VerifiedProof> project_proof(
        const Project& project,
        std::optional<std::string_view> expected_hash = std::nullopt) const;
    VerifiedProof export_proof(const Project& project, ExportTarget target) const;
    ReactProof check_react_export(
        const contracts::EUContractGraph& contract,
        const contracts::ScopedProofWitness& html,
        const compiler::ArtifactExportOutput& source) const;
    ReactProof verify_source(
        const contracts::EUContractGraph& contract,
        const contracts::ScopedProofWitness& html,
        const compiler::ArtifactExportOutput& source) const;
    contracts::ScopedProofWitness adjudicate(
        const contracts::EUContractGraph& contract,
        const contracts::RuntimeObservation& observation,
        std::string_view artifact_hash,
        std::optional<contracts::PolicyId> policy,
        const contracts::VisualReviewRecord* review) const;
    contracts::RuntimeObservation observe(
        const contracts::EUContractGraph& contract,
        const Artifact& artifact,
        const std::optional<std::filesystem::path>& shots_dir) const;
    contracts::ScopedProofWitness verify_local(const LocalVerifyOptions& input) const;
    kernel::VerifyWitnessReport verify_bundle(const contracts::WitnessBundle& bundle) const;
    std::optional<kernel::VerifyWitnessReport> verify_react_bundle(const contracts::WitnessBundle& bundle) const;

    // --- Artifact & Preview ---
    Artifact standalone(
        const Project& project,
        const contracts::EUContractGraph& contract,
        std::optional<std::string_view> css) const;
    Artifact preview_project(
        const Project& project,
        const contracts::EUContractGraph& contract,
        std::optional<std::string_view> css,
        std::string_view control_origin,
        std::optional<std::string_view> mode) const;
    server::RenderedPreview preview(
        const std::string& id,
        std::optional<std::string_view> mode,
        std::string_view control_origin);
    compiler::ArtifactExportOutput export_artifact(const ExportRequest& input, Surface surface);
    compiler::ArtifactExportOutput project_source(
        const contracts::EUContractGraph& contract,
        std::optional<std::string> css) const;

    // --- MCP Tool Dispatch ---
    base::Json call_tool(const std::string& name, base::Json input);

    // --- server::WorkbenchBackend overrides ---
    base::Json studio(const std::string& id, const std::optional<base::Json>& command) override;
    base::Json health(uint16_t control_port, const std::string& preview_origin) override;
    base::Json list_projects() override;
    base::Json get_project(const std::string& project_id, const std::string& preview_origin) override;
    base::Json patch_project(const std::string& project_id, const base::Json& body, const std::string& preview_origin) override;
    base::Json verify_project(const std::string& project_id, const base::Json& body) override;
    base::Json manage_assumptions(const std::string& project_id, const base::Json& body) override;
    base::Json signoff_visual_review(const std::string& project_id, const base::Json& body) override;
    base::Json search_registry(
        const std::optional<std::string>& category,
        const std::optional<std::string>& tier,
        const std::optional<std::string>& q) override;
    base::Json eu3_baseline() override;
    base::Json export_registry(const base::Json& body) override;
    server::RenderedPreview render_preview(
        const std::string& id,
        const std::optional<std::string>& mode,
        const std::optional<std::string>& rev,
        const std::string& control_origin,
        const std::optional<std::string>& skin = std::nullopt) override;

private:
    struct CatalogAssets {
        compiler::CatalogLoader loader;
        size_t count = 0;
        std::vector<contracts::ArtDirectionRecipe> recipes;
    };

    const CatalogAssets& catalog_assets() const;
    Project resolve_known(
        const std::string& id,
        std::optional<contracts::TemplateManifestEntry> entry,
        const kernel::ProjectSummary* summary,
        Surface surface);
    Project writable_project(const std::string& id, Surface surface);
    base::Json project_summary(const Project& project, const kernel::ProjectSummary* summary) const;
    void clear_circuit(const std::string& id);
    EngineError record_failed_patch(
        const contracts::EUContractGraph& base,
        const contracts::EUContractGraph& next,
        const contracts::ScopedProofWitness& witness,
        EngineError error);

    Artifact dual_html(
        const contracts::EUContractGraph& contract,
        std::optional<std::string_view> css,
        compiler::FontMode font_mode,
        std::optional<std::string_view> control_origin) const;
    Artifact standalone_with_fonts(
        const Project& project,
        const contracts::EUContractGraph& contract,
        std::optional<std::string_view> css,
        compiler::FontMode font_mode) const;

    std::filesystem::path react_path(const contracts::ScopedProofWitness& html) const;
    contracts::RuntimeObservation observe_directory(
        const contracts::EUContractGraph& contract,
        std::string_view hash,
        const std::filesystem::path& artifact_dir,
        const std::optional<std::filesystem::path>& source_dir,
        const std::optional<std::filesystem::path>& shots_dir) const;

    EngineConfig config_;
    std::mutex studio_jobs_mutex_;
    std::unique_ptr<ops::StudioLedger> studio_jobs_;

    mutable std::mutex asset_init_mutex_;
    mutable std::optional<CatalogAssets> catalog_;
    mutable std::shared_ptr<fonts::FontRegistry> fonts_;
    mutable std::optional<TemplateLibrary> templates_;
    mutable std::optional<kernel::RevisionStore> store_;

    mutable std::mutex writers_mutex_;
    mutable std::map<std::string, std::weak_ptr<std::mutex>> writers_;

    std::mutex circuits_mutex_;
    std::map<std::string, kernel::PatchCircuitBreaker> circuits_;

    mutable std::mutex origin_mutex_;
    std::optional<std::string> control_origin_;
};

} // namespace kaiwu::cli
