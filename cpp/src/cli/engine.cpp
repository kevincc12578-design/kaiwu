#include "cli/engine.hpp"

#include <system_error>

#include "base/fs_util.hpp"
#include "cli/ops/studio_ops.hpp"

namespace kaiwu::cli {

EngineError translate_kernel_error(const kernel::KernelError& err) {
    int status = 422;
    if (err.code == "REVISION_CONFLICT" || err.code == "VISUAL_REVIEW_SCOPE_MISMATCH") {
        status = 409;
    } else if (err.code == "PROJECT_NOT_FOUND" || err.code == "ASSUMPTION_NOT_FOUND") {
        status = 404;
    } else if (err.code == "INVALID_PROJECT_ID") {
        status = 400;
    } else if (err.code == "STORE_IO" || err.code == "CORRUPT_INDEX" || err.code == "CORRUPT_OBSERVATION") {
        status = 500;
    }
    return EngineError(status, err.code, err.message, err.details);
}

EngineError translate_verifier_error(const verifier::VerifierError& err) {
    int status = 422;
    std::string code = "VERIFICATION_FAILED";
    if (err.kind() == verifier::VerifierError::Kind::Input) {
        status = 400;
        code = "INVALID_ARGUMENT";
    } else if (err.kind() == verifier::VerifierError::Kind::Timeout) {
        status = 504;
        code = "VERIFICATION_TIMEOUT";
    }
    return EngineError(status, std::move(code), err.what());
}

EngineError translate_contract_trust_error(const contracts::ContractError& err) {
    EngineError out(422, "TRUST_ROOT_UNAVAILABLE", "The local Ed25519 trust root is unavailable.");
    out.with_details(base::Json(std::string(err.what())));
    return out;
}

server::ServerApiError to_server_error(const EngineError& err) {
    return server::ServerApiError(err.status, err.code, err.message, err.details);
}

contracts::RecipeId component_recipe(const contracts::ComponentManifest& manifest) {
    if (manifest.spatial_tier == contracts::SpatialTier::DomSynced3d) {
        return contracts::RecipeId::TactileEditorial;
    }
    return contracts::RecipeId::ProWorkbench;
}

EngineError project_not_found(std::string_view id) {
    return EngineError::make(404, "PROJECT_NOT_FOUND", "Project not found: " + std::string(id));
}

KaiwuEngine::KaiwuEngine(EngineConfig cfg) : config_(std::move(cfg)) {}
KaiwuEngine::~KaiwuEngine() = default;

const KaiwuEngine::CatalogAssets& KaiwuEngine::catalog_assets() const {
    std::lock_guard<std::mutex> lk(asset_init_mutex_);
    if (!catalog_.has_value()) {
        try {
            auto loader = compiler::CatalogLoader::from_repo_root(config_.repo_root);
            auto search = loader.search_registry(std::nullopt, std::nullopt, std::nullopt);
            size_t count = search.components.size();
            catalog_.emplace(CatalogAssets{std::move(loader), count, std::move(search.recipes)});
        } catch (const compiler::CompilerError& err) {
            throw EngineError::internal(err.what());
        }
    }
    return *catalog_;
}

const compiler::CatalogLoader& KaiwuEngine::catalog() const {
    return catalog_assets().loader;
}

std::shared_ptr<fonts::FontRegistry> KaiwuEngine::fonts() const {
    std::lock_guard<std::mutex> lk(asset_init_mutex_);
    if (fonts_) {
        return fonts_;
    }
    try {
        fonts_ = std::make_shared<fonts::FontRegistry>(fonts::FontRegistry::from_repo_root(config_.repo_root));
        return fonts_;
    } catch (const fonts::FontError& err) {
        if (err.kind() == fonts::FontError::Kind::PackageNotFound) {
            auto lock = base::read_file_bytes(config_.repo_root / "pnpm-lock.yaml");
            std::filesystem::path probe = config_.repo_root.parent_path();
            while (!probe.empty()) {
                std::error_code ec;
                if (std::filesystem::is_directory(probe / "node_modules", ec) && lock.has_value()) {
                    auto cand = base::read_file_bytes(probe / "pnpm-lock.yaml");
                    if (cand.has_value() && *cand == *lock) {
                        try {
                            fonts_ = std::make_shared<fonts::FontRegistry>(fonts::FontRegistry::from_repo_root(probe));
                            return fonts_;
                        } catch (const fonts::FontError& retry_err) {
                            throw EngineError::internal(retry_err.what());
                        }
                    }
                }
                auto parent = probe.parent_path();
                if (parent == probe) break;
                probe = std::move(parent);
            }
        }
        throw EngineError::internal(err.what());
    }
}

const TemplateLibrary& KaiwuEngine::templates() const {
    std::lock_guard<std::mutex> lk(asset_init_mutex_);
    if (!templates_.has_value()) {
        templates_.emplace(config_.templates_root);
    }
    return *templates_;
}

const kernel::RevisionStore& KaiwuEngine::store() const {
    std::lock_guard<std::mutex> lk(asset_init_mutex_);
    if (!store_.has_value()) {
        store_.emplace(config_.store_dir);
    }
    return *store_;
}

ProjectWriteLock KaiwuEngine::project_writer(const std::string& id) const {
    std::shared_ptr<std::mutex> mu;
    {
        std::lock_guard<std::mutex> lk(writers_mutex_);
        for (auto it = writers_.begin(); it != writers_.end();) {
            if (it->second.expired()) {
                it = writers_.erase(it);
            } else {
                ++it;
            }
        }
        auto it = writers_.find(id);
        if (it != writers_.end()) {
            mu = it->second.lock();
        }
        if (!mu) {
            mu = std::make_shared<std::mutex>();
            writers_[id] = mu;
        }
    }
    return ProjectWriteLock(std::move(mu));
}

void KaiwuEngine::set_control_origin(std::string origin) {
    std::lock_guard<std::mutex> lk(origin_mutex_);
    if (!control_origin_.has_value()) {
        control_origin_ = std::move(origin);
    }
}

std::string KaiwuEngine::control_origin() const {
    std::lock_guard<std::mutex> lk(origin_mutex_);
    return control_origin_.value_or("http://127.0.0.1:4360");
}

compiler::RegistrySearchOutput KaiwuEngine::registry(
    std::optional<std::string_view> category,
    std::optional<std::string_view> tier,
    std::optional<std::string_view> query) const {
    return catalog().search_registry(category, tier, query);
}

const contracts::ComponentManifest& KaiwuEngine::component(std::string_view id) const {
    const auto* c = catalog().get_component(id);
    if (!c) {
        throw EngineError::make(404, "COMPONENT_NOT_FOUND", "Component not found: " + std::string(id));
    }
    return *c;
}

contracts::ArtDirectionRecipe KaiwuEngine::recipe(contracts::RecipeId id) const {
    for (const auto& r : catalog_assets().recipes) {
        if (r.id == id) {
            return r;
        }
    }
    throw EngineError::internal("Missing recipe " + std::string(contracts::to_string(id)));
}

size_t KaiwuEngine::registry_count() const {
    return catalog_assets().count;
}

compiler::ArtifactExportOutput KaiwuEngine::install(const compiler::InstallOptions& options) const {
    try {
        return compiler::install_components(config_.repo_root, catalog(), options);
    } catch (const compiler::CompilerError& err) {
        throw EngineError::internal(err.what());
    }
}

} // namespace kaiwu::cli
