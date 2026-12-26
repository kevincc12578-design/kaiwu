#include "cli/engine.hpp"

#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>

#include <algorithm>
#include <fstream>
#include <set>
#include <system_error>

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/proc.hpp"

namespace kaiwu::cli {

namespace {

constexpr const char* kReactBuildScript = R"JS(
const fs = require('node:fs'), path = require('node:path');
const manifest = require('./source/package.json');
for (const name of Object.keys({...manifest.dependencies, ...manifest.devDependencies})) {
  if (!/^(?:@[\w-]+\/)?[\w.-]+$/.test(name) || name === '.' || name === '..') throw Error('Invalid dependency');
  const dep = ['', 'apps/workbench', 'packages/compiler', 'packages/registry']
    .map(dir => path.join(process.argv[1], dir, 'node_modules', name)).find(p => fs.existsSync(p));
  if (!dep) throw Error('Missing installed dependency ' + name);
  const link = path.resolve('node_modules', name);
  fs.mkdirSync(path.dirname(link), {recursive:true});
  fs.symlinkSync(fs.realpathSync.native(dep), link, process.platform === 'win32' ? 'junction' : 'dir');
}
require('node:child_process').execFileSync(process.execPath,
  ['node_modules/vite/bin/vite.js','build','source','--outDir',path.resolve('dist')],
  {windowsHide:true, timeout:90000, stdio:'pipe'});
)JS";

bool is_local_path(const std::filesystem::path& path) {
    std::wstring w = path.wstring();
    if (w.size() >= 2 && w[0] == L'\\' && w[1] == L'\\') {
        // Reject UNC (\\server\share), VerbatimUNC (\\?\UNC\...), and DeviceNS (\\.\...)
        if (w.size() >= 4 && w[2] == L'?' && w[3] == L'\\') {
            if (w.size() >= 8 &&
                (w[4] == L'U' || w[4] == L'u') &&
                (w[5] == L'N' || w[5] == L'n') &&
                (w[6] == L'C' || w[6] == L'c') &&
                w[7] == L'\\') {
                return false;
            }
            return true; // VerbatimDisk \\?\C:\...
        }
        return false;
    }
    return true;
}

bool is_non_symlink_regular_file(const std::filesystem::path& path) {
    DWORD attrs = GetFileAttributesW(path.c_str());
    if (attrs == INVALID_FILE_ATTRIBUTES) return false;
    if ((attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0) return false;
    if ((attrs & FILE_ATTRIBUTE_DIRECTORY) != 0) return false;
    return true;
}

bool is_non_symlink_directory(const std::filesystem::path& path) {
    DWORD attrs = GetFileAttributesW(path.c_str());
    if (attrs == INVALID_FILE_ATTRIBUTES) return false;
    if ((attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0) return false;
    if ((attrs & FILE_ATTRIBUTE_DIRECTORY) == 0) return false;
    return true;
}

std::filesystem::path local_directory(const std::filesystem::path& path) {
    auto invalid = [&]() {
        return EngineError::make(
            400,
            "INVALID_ARTIFACT",
            "Expected a local artifact directory: " + base::path_to_utf8(path));
    };
    if (!is_local_path(path) || !is_non_symlink_directory(path)) {
        throw invalid();
    }
    std::error_code ec;
    auto resolved = std::filesystem::canonical(path, ec);
    if (ec || !is_local_path(resolved)) {
        throw invalid();
    }
    return resolved;
}

struct ArtifactFileDigest {
    std::string path;
    std::string sha256;
};

std::string hash_file_list(std::vector<ArtifactFileDigest> files) {
    std::sort(files.begin(), files.end(), [](const ArtifactFileDigest& a, const ArtifactFileDigest& b) {
        return base::utf16_compare(a.path, b.path) < 0;
    });
    base::Json arr = base::Json::array();
    for (const auto& f : files) {
        arr.push_back(base::Json::object({
            {"path", f.path},
            {"sha256", f.sha256},
        }));
    }
    return base::hash_canonical(arr);
}

std::string hash_artifact_directory(const std::filesystem::path& root) {
    std::vector<ArtifactFileDigest> files;
    std::vector<std::filesystem::path> pending{root};
    while (!pending.empty()) {
        std::filesystem::path dir = std::move(pending.back());
        pending.pop_back();
        std::error_code ec;
        for (const auto& entry : std::filesystem::directory_iterator(dir, ec)) {
            if (ec) throw EngineError::internal("Failed reading artifact directory: " + ec.message());
            auto loc = entry.path();
            if (entry.is_directory(ec)) {
                pending.push_back(loc);
            } else if (entry.is_regular_file(ec)) {
                auto rel = std::filesystem::relative(loc, root, ec);
                if (ec) throw EngineError::internal("Failed computing relative artifact path: " + ec.message());
                std::string posix = base::normalize_posix_path(base::path_to_utf8(rel));
                std::string read_err;
                auto bytes = base::read_file_bytes(loc, &read_err);
                if (!bytes.has_value()) {
                    throw EngineError::internal("Failed reading artifact file: " + read_err);
                }
                files.push_back(ArtifactFileDigest{std::move(posix), base::sha256_hex(*bytes)});
            }
        }
        if (ec) throw EngineError::internal("Failed iterating artifact directory: " + ec.message());
    }
    return hash_file_list(std::move(files));
}

std::string react_identity(
    const contracts::ScopedProofWitness& html,
    std::string_view source_hash,
    std::string_view dist_hash) {
    base::Json obs_hash = html.observation_hash.has_value()
        ? base::Json(html.observation_hash.value())
        : base::Json::null();
    return base::hash_canonical(base::Json::object({
        {"target", "react-source"},
        {"sourceHash", std::string(source_hash)},
        {"distHash", std::string(dist_hash)},
        {"htmlObservationHash", std::move(obs_hash)},
        {"htmlHash", html.artifact_hash},
    }));
}

void build_source_project(const std::filesystem::path& root, const std::filesystem::path& repo_root) {
    auto unavailable = []() {
        return EngineError::make(
            422,
            "CAPABILITY_GAP",
            "React 源码构建失败，请核对 Node 与锁定依赖后复验。");
    };
    auto node_exe = base::find_executable_in_path("node");
    if (!node_exe.has_value()) {
        throw unavailable();
    }
    base::ProcessOptions opts;
    opts.executable = *node_exe;
    opts.args = {"-e", kReactBuildScript, base::path_to_utf8(repo_root)};
    opts.cwd = root;
    opts.timeout_ms = 100000;
    opts.hide_window = true;
    auto res = base::run_process(opts);
    if (!res.ok()) {
        throw unavailable();
    }
}

} // namespace

base::Json ReactProof::to_json() const {
    return base::Json::object({
        {"sourceHash", source_hash},
        {"distHash", dist_hash},
        {"witness", contracts::to_json(witness)},
        {"observation", contracts::to_json(observation)},
    });
}

ReactProof ReactProof::from_json(const base::Json& j) {
    if (!j.is_object()) throw EngineError::invalid("Invalid ReactProof JSON.");
    static const std::set<std::string_view> kAllowed = {"sourceHash", "distHash", "witness", "observation"};
    for (const auto& [k, _] : j.as_object()) {
        if (!kAllowed.contains(k)) throw EngineError::invalid("Unknown ReactProof field: " + k);
    }
    if (!j.contains("sourceHash") || !j.at("sourceHash").is_string() ||
        !j.contains("distHash") || !j.at("distHash").is_string() ||
        !j.contains("witness") || !j.contains("observation")) {
        throw EngineError::invalid("Incomplete ReactProof JSON.");
    }
    ReactProof out;
    out.source_hash = j.at("sourceHash").as_string();
    out.dist_hash = j.at("distHash").as_string();
    out.witness = contracts::from_json<contracts::ScopedProofWitness>(j.at("witness"));
    out.observation = contracts::from_json<contracts::RuntimeObservation>(j.at("observation"));
    return out;
}

LocalVerifyOptions LocalVerifyOptions::from_json(const base::Json& j) {
    require_object_arg(j);
    static const std::set<std::string_view> kAllowed = {
        "contract", "artifactDir", "artifactHash", "sourceDir",
        "policyId", "timeoutMs", "includeKitSliderExtremes", "shotsDir",
    };
    for (const auto& [k, _] : j.as_object()) {
        if (!kAllowed.contains(k)) {
            throw EngineError::invalid("Unknown verify field: " + k);
        }
    }
    if (!j.contains("contract") || !j.contains("artifactDir") || !j.at("artifactDir").is_string()) {
        throw EngineError::invalid("verify requires contract and artifactDir.");
    }
    LocalVerifyOptions opts;
    try {
        opts.contract = contracts::from_json<contracts::EUContractGraph>(j.at("contract"));
        opts.artifact_dir = base::path_from_utf8(j.at("artifactDir").as_string());
        if (const auto* v = j.get("artifactHash"); v && !v->is_null()) {
            if (!v->is_string()) throw EngineError::invalid("artifactHash must be string");
            opts.artifact_hash = v->as_string();
        }
        if (const auto* v = j.get("sourceDir"); v && !v->is_null()) {
            if (!v->is_string()) throw EngineError::invalid("sourceDir must be string");
            opts.source_dir = base::path_from_utf8(v->as_string());
        }
        if (const auto* v = j.get("policyId"); v && !v->is_null()) {
            opts.policy_id = contracts::from_json<contracts::PolicyId>(*v);
        }
        if (const auto* v = j.get("timeoutMs"); v && !v->is_null()) {
            if (!v->is_integer() || v->int64_or(0) <= 0) throw EngineError::invalid("timeoutMs must be positive integer");
            opts.timeout_ms = v->uint64_or(0);
        }
        if (const auto* v = j.get("includeKitSliderExtremes"); v && !v->is_null()) {
            if (!v->is_bool()) throw EngineError::invalid("includeKitSliderExtremes must be boolean");
            opts.include_kit_slider_extremes = v->as_bool();
        }
        if (const auto* v = j.get("shotsDir"); v && !v->is_null()) {
            if (!v->is_string()) throw EngineError::invalid("shotsDir must be string");
            opts.shots_dir = base::path_from_utf8(v->as_string());
        }
    } catch (const EngineError&) {
        throw;
    } catch (const std::exception& ex) {
        throw EngineError::invalid(ex.what());
    }
    return opts;
}

contracts::WitnessBundle witness_bundle_file(const std::filesystem::path& path) {
    auto make_err = [](std::string details) {
        EngineError e(400, "INVALID_WITNESS_BUNDLE", "Expected a local JSON file containing a Witness bundle.");
        e.with_details(base::Json(std::move(details)));
        return e;
    };
    if (!is_local_path(path) || !is_non_symlink_regular_file(path)) {
        throw make_err("Expected a regular local file.");
    }
    std::error_code ec;
    auto resolved = std::filesystem::canonical(path, ec);
    if (ec) {
        throw make_err(ec.message());
    }
    if (!is_local_path(resolved)) {
        throw make_err("Expected a local file.");
    }
    try {
        base::Json value = read_json_file(resolved);
        return contracts::from_json<contracts::WitnessBundle>(value);
    } catch (const std::exception& ex) {
        throw make_err(ex.what());
    }
}

contracts::TrustRootMaterial KaiwuEngine::signing_root() const {
    try {
        return contracts::load_or_create_trust_root(config_.trust_root_dir);
    } catch (const contracts::ContractError& err) {
        throw translate_contract_trust_error(err);
    }
}

contracts::TrustRootMaterial KaiwuEngine::public_root() const {
    try {
        return contracts::load_public_trust_root(config_.trust_root_dir);
    } catch (const contracts::ContractError& err) {
        throw translate_contract_trust_error(err);
    }
}

VerifiedProof KaiwuEngine::export_proof(const Project& project, ExportTarget target) const {
    if (project.stored) {
        if (!project.latest.witness.has_value()) {
            throw export_missing(target);
        }
    } else {
        if (!project.entry.has_value()) {
            throw export_missing(target);
        }
        const auto& entry = *project.entry;
        if (!entry.witness_file.has_value() || entry.witness_file.value().empty()) {
            throw export_missing(target);
        }
        const std::string& name = entry.witness_file.value();
        if (name.find_first_of("/\\:") == std::string::npos) {
            std::error_code ec;
            bool exists = std::filesystem::exists(
                config_.templates_root / base::path_from_utf8(entry.project_id) / base::path_from_utf8(name), ec);
            if (ec) throw export_invalid(target);
            if (!exists) throw export_missing(target);
        }
    }
    auto proof = project_proof(project, std::nullopt);
    if (!proof.has_value()) {
        throw export_invalid(target);
    }
    return std::move(*proof);
}

std::filesystem::path KaiwuEngine::react_path(const contracts::ScopedProofWitness& html) const {
    if (!html.observation_hash.has_value()) {
        throw export_invalid(ExportTarget::ReactSource);
    }
    std::string key = base::sha256_hex(html.observation_hash.value());
    return store().root() / base::path_from_utf8(html.project_id) / ("react-" + key + ".json");
}

ReactProof KaiwuEngine::check_react_export(
    const contracts::EUContractGraph& contract,
    const contracts::ScopedProofWitness& html,
    const compiler::ArtifactExportOutput& source) const {
    constexpr ExportTarget target = ExportTarget::ReactSource;
    auto path = react_path(html);
    std::error_code ec;
    if (!std::filesystem::exists(path, ec)) {
        throw export_missing(target);
    }
    std::string read_err;
    auto raw = base::read_file_text(path, &read_err);
    if (!raw.has_value()) {
        throw export_invalid(target);
    }
    ReactProof proof;
    try {
        base::Json parsed = contracts::parse_canonical_json(*raw);
        proof = ReactProof::from_json(parsed);
    } catch (...) {
        throw export_invalid(target);
    }
    contracts::TrustRootMaterial root;
    try {
        root = public_root();
    } catch (...) {
        throw export_invalid(target);
    }
    std::string expected_id = react_identity(html, proof.source_hash, proof.dist_hash);
    kernel::VerifyWitnessInput v_in;
    v_in.contract = &contract;
    v_in.witness = &proof.witness;
    v_in.artifact_hash = expected_id;
    v_in.public_key_pem = root.public_key_pem;
    v_in.expected_policy_id = html.policy_id;
    v_in.observation = &proof.observation;
    auto report = kernel::verify_witness_offline(v_in);
    if (!report.ok) {
        throw export_invalid(target);
    }
    check_export_files(contract, source, proof.source_hash, target);
    export_authorize(target, proof.witness);
    return proof;
}

ReactProof KaiwuEngine::verify_source(
    const contracts::EUContractGraph& contract,
    const contracts::ScopedProofWitness& html,
    const compiler::ArtifactExportOutput& source) const {
    check_export_files(contract, source, source.artifact_hash, ExportTarget::ReactSource);
    auto scratch = base::create_temp_dir("kaiwu-source-");
    struct TempCleanup {
        std::filesystem::path dir;
        ~TempCleanup() { base::remove_all_safe(dir); }
    } cleanup{scratch};

    auto src_dir = scratch / "source";
    std::vector<ArtifactFileDigest> digests;
    digests.reserve(source.files.size());
    for (const auto& file : source.files) {
        if (file.path.find_first_of("\\:") != std::string::npos) {
            throw EngineError::invalid("Invalid source export path.");
        }
        auto parts = base::split_string(file.path, '/');
        for (const auto& part : parts) {
            if (part.empty() || part == "." || part == "..") {
                throw EngineError::invalid("Invalid source export path.");
            }
        }
        auto full_path = src_dir / base::path_from_utf8(file.path);
        std::error_code ec;
        std::filesystem::create_directories(full_path.parent_path(), ec);
        if (ec) throw EngineError::internal("Failed creating source dir: " + ec.message());
        bool existed = false;
        std::string werr;
        if (!base::publish_file_exclusive(full_path, file.content, &existed, &werr) || existed) {
            throw EngineError::internal("Failed writing source export file: " + werr);
        }
        digests.push_back(ArtifactFileDigest{file.path, base::sha256_hex(file.content)});
    }

    std::string original = hash_file_list(std::move(digests));
    if (original != hash_artifact_directory(src_dir)) {
        throw export_changed(ExportTarget::ReactSource);
    }

    build_source_project(scratch, config_.repo_root);
    auto dist_dir = scratch / "dist";
    std::string dist_hash = hash_artifact_directory(dist_dir);
    std::string identity = react_identity(html, source.artifact_hash, dist_hash);
    auto observation = observe_directory(contract, identity, dist_dir, src_dir, std::nullopt);
    if (original != hash_artifact_directory(src_dir) || dist_hash != hash_artifact_directory(dist_dir)) {
        throw export_changed(ExportTarget::ReactSource);
    }
    auto witness = adjudicate(contract, observation, identity, html.policy_id, nullptr);
    ReactProof proof{source.artifact_hash, std::move(dist_hash), std::move(witness), std::move(observation)};

    auto dest = react_path(html);
    std::error_code ec;
    std::filesystem::create_directories(dest.parent_path(), ec);
    bool existed = false;
    std::string werr;
    if (!base::publish_file_exclusive(dest, base::dump_json(proof.to_json()), &existed, &werr)) {
        throw EngineError::internal("Failed persisting react proof: " + werr);
    }
    return proof;
}

std::optional<VerifiedProof> KaiwuEngine::template_proof(
    const contracts::TemplateManifestEntry& entry,
    const contracts::EUContractGraph& contract) const {
    try {
        auto bundle = templates().witness(entry);
        if (!bundle.has_value()) return std::nullopt;
        auto root = public_root();
        std::string_view art_hash = bundle->artifact_hash.has_value()
            ? std::string_view(*bundle->artifact_hash)
            : std::string_view(bundle->witness.artifact_hash);
        kernel::VerifyWitnessInput v_in;
        v_in.witness = &bundle->witness;
        v_in.contract = &contract;
        v_in.artifact_hash = art_hash;
        v_in.public_key_pem = root.public_key_pem;
        v_in.expected_policy_id = bundle->expected_policy_id;
        v_in.observation = bundle->observation.ptr();
        auto report = kernel::verify_witness_offline(v_in);
        if (!report.ok) return std::nullopt;
        std::optional<contracts::RuntimeObservation> obs;
        if (bundle->observation.has_value()) {
            obs = bundle->observation.value();
        }
        return VerifiedProof{std::move(bundle->witness), std::move(obs)};
    } catch (...) {
        return std::nullopt;
    }
}

std::optional<VerifiedProof> KaiwuEngine::stored_proof(
    const kernel::LatestRevision& latest,
    std::optional<std::string_view> expected_hash) const {
    if (!latest.witness.has_value()) return std::nullopt;
    const auto& witness = *latest.witness;
    if (!witness.witness_attestation.has_value()) return std::nullopt;

    std::optional<contracts::RuntimeObservation> obs;
    if (witness.observation_hash.has_value()) {
        try {
            obs = store().read_observation_by_hash(latest.contract.project_id, witness.observation_hash.value());
        } catch (...) {
            return std::nullopt;
        }
        if (!obs.has_value()) return std::nullopt;
    }

    contracts::TrustRootMaterial root;
    try {
        root = public_root();
    } catch (...) {
        return std::nullopt;
    }

    kernel::VerifyWitnessInput v_in;
    v_in.witness = &witness;
    v_in.contract = &latest.contract;
    v_in.artifact_hash = expected_hash.value_or(witness.artifact_hash);
    v_in.public_key_pem = root.public_key_pem;
    v_in.expected_policy_id = std::nullopt;
    v_in.observation = obs.has_value() ? &(*obs) : nullptr;
    auto report = kernel::verify_witness_offline(v_in);
    if (!report.ok) return std::nullopt;
    return VerifiedProof{witness, std::move(obs)};
}

std::optional<VerifiedProof> KaiwuEngine::project_proof(
    const Project& project,
    std::optional<std::string_view> expected_hash) const {
    if (project.stored) {
        return stored_proof(project.latest, expected_hash);
    }
    if (!project.entry.has_value()) return std::nullopt;
    auto proof = template_proof(*project.entry, project.contract());
    if (!proof.has_value()) return std::nullopt;
    if (expected_hash.has_value() && *expected_hash != proof->witness.artifact_hash) {
        return std::nullopt;
    }
    return proof;
}

contracts::ScopedProofWitness KaiwuEngine::adjudicate(
    const contracts::EUContractGraph& contract,
    const contracts::RuntimeObservation& observation,
    std::string_view artifact_hash,
    std::optional<contracts::PolicyId> policy,
    const contracts::VisualReviewRecord* review) const {
    auto root = signing_root();
    auto in = kernel::AdmitInput::create(contract, artifact_hash);
    in.observation = &observation;
    in.policy_id = policy;
    in.visual_review = review;
    in.trust_root = &root;
    contracts::ScopedProofWitness witness;
    try {
        witness = kernel::admit(in);
    } catch (const kernel::KernelError& err) {
        throw translate_kernel_error(err);
    }

    kernel::VerifyWitnessInput v_in;
    v_in.witness = &witness;
    v_in.contract = &contract;
    v_in.artifact_hash = artifact_hash;
    v_in.public_key_pem = root.public_key_pem;
    v_in.expected_policy_id = policy;
    v_in.observation = witness.observation_hash.has_value() ? &observation : nullptr;
    auto report = kernel::verify_witness_offline(v_in);
    if (!report.ok) {
        base::Json errs = base::Json::array();
        for (const auto& e : report.errors) {
            errs.push_back(kernel::to_json(e));
        }
        EngineError err(422, "WITNESS_VERIFICATION_FAILED", "Offline Witness verification failed.");
        err.with_details(std::move(errs));
        throw err;
    }
    return witness;
}

contracts::RuntimeObservation KaiwuEngine::observe(
    const contracts::EUContractGraph& contract,
    const Artifact& artifact,
    const std::optional<std::filesystem::path>& shots_dir) const {
    auto dir = base::create_temp_dir("kaiwu-verify-");
    struct TempCleanup {
        std::filesystem::path d;
        ~TempCleanup() { base::remove_all_safe(d); }
    } cleanup{dir};

    auto index_path = dir / "index.html";
    std::string werr;
    if (!base::write_file_atomic(index_path, artifact.html, &werr)) {
        throw EngineError::internal("Failed writing temporary artifact HTML: " + werr);
    }
    auto obs = observe_directory(contract, artifact.hash, dir, std::nullopt, shots_dir);
    auto read_back = base::read_file_text(index_path);
    if (!read_back.has_value() || *read_back != artifact.html) {
        throw export_changed(ExportTarget::SingleFileHtml);
    }
    return obs;
}

contracts::RuntimeObservation KaiwuEngine::observe_directory(
    const contracts::EUContractGraph& contract,
    std::string_view hash,
    const std::filesystem::path& artifact_dir,
    const std::optional<std::filesystem::path>& source_dir,
    const std::optional<std::filesystem::path>& shots_dir) const {
    verifier::VerifyRunOptions opts;
    opts.contract = contract;
    opts.artifact_dir = artifact_dir;
    opts.source_dir = source_dir;
    opts.artifact_hash = std::string(hash);
    opts.trust_root_dir = config_.trust_root_dir;
    opts.include_kit_slider_extremes =
        std::find(contract.active_domains.begin(), contract.active_domains.end(),
                  contracts::DomainId::Kit) != contract.active_domains.end();
    opts.shots_dir = shots_dir;
    try {
        return verifier::verify_run(opts);
    } catch (const verifier::VerifierError& err) {
        throw translate_verifier_error(err);
    }
}

contracts::ScopedProofWitness KaiwuEngine::verify_local(const LocalVerifyOptions& input) const {
    auto issues = input.contract.validate();
    if (!issues.empty()) {
        std::string joined;
        for (size_t i = 0; i < issues.size(); ++i) {
            if (i > 0) joined.push_back('\n');
            joined += issues[i];
        }
        throw EngineError::invalid(joined);
    }
    auto artifact_dir = local_directory(input.artifact_dir);
    std::string artifact_hash = input.artifact_hash.has_value()
        ? *input.artifact_hash
        : hash_artifact_directory(artifact_dir);
    std::optional<std::filesystem::path> src_dir;
    if (input.source_dir.has_value()) {
        src_dir = local_directory(*input.source_dir);
    }

    verifier::VerifyRunOptions opts;
    opts.contract = input.contract;
    opts.artifact_dir = artifact_dir;
    opts.source_dir = src_dir;
    opts.artifact_hash = artifact_hash;
    opts.trust_root_dir = config_.trust_root_dir;
    opts.timeout_ms = input.timeout_ms;
    opts.include_kit_slider_extremes = input.include_kit_slider_extremes;
    opts.shots_dir = input.shots_dir;

    contracts::RuntimeObservation obs;
    try {
        obs = verifier::verify_run(opts);
    } catch (const verifier::VerifierError& err) {
        throw translate_verifier_error(err);
    }
    return adjudicate(input.contract, obs, artifact_hash, input.policy_id, nullptr);
}

kernel::VerifyWitnessReport KaiwuEngine::verify_bundle(const contracts::WitnessBundle& bundle) const {
    auto root = public_root();
    std::string_view art_hash = bundle.artifact_hash.has_value()
        ? std::string_view(*bundle.artifact_hash)
        : std::string_view(bundle.witness.artifact_hash);
    kernel::VerifyWitnessInput v_in;
    v_in.witness = &bundle.witness;
    v_in.contract = &bundle.contract;
    v_in.artifact_hash = art_hash;
    v_in.public_key_pem = root.public_key_pem;
    v_in.expected_policy_id = bundle.expected_policy_id;
    v_in.observation = bundle.observation.ptr();
    return kernel::verify_witness_offline(v_in);
}

std::optional<kernel::VerifyWitnessReport> KaiwuEngine::verify_react_bundle(
    const contracts::WitnessBundle& bundle) const {
    const auto* react = bundle.react.ptr();
    if (!react) return std::nullopt;
    auto root = public_root();
    std::string_view art_hash = react->artifact_hash.has_value()
        ? std::string_view(*react->artifact_hash)
        : std::string_view(react->witness.artifact_hash);
    kernel::VerifyWitnessInput v_in;
    v_in.witness = &react->witness;
    v_in.contract = &bundle.contract;
    v_in.artifact_hash = art_hash;
    v_in.public_key_pem = root.public_key_pem;
    v_in.expected_policy_id = std::nullopt;
    v_in.observation = react->observation.ptr();
    return kernel::verify_witness_offline(v_in);
}

} // namespace kaiwu::cli
