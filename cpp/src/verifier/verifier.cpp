#include "verifier/verifier.hpp"
#include "verifier/cdp.hpp"
#include "verifier/probes.hpp"
#include "verifier/reuse.hpp"
#include "verifier/visual_review.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/json.hpp"
#include "contracts/hash.hpp"
#include "contracts/signing.hpp"
#include "contracts/witness.hpp"

#include <algorithm>
#include <chrono>
#include <climits>
#include <filesystem>
#include <set>
#include <string>
#include <vector>

namespace kaiwu::verifier {
namespace {

using kaiwu::base::Json;
using kaiwu::contracts::ExtensibleAttestation;
using kaiwu::contracts::OptionalNullable;
using kaiwu::contracts::RuntimeObservation;
using kaiwu::contracts::SchemaVersion;
using kaiwu::contracts::TrustRootMaterial;

std::filesystem::path canonical_destination(const std::filesystem::path& path) {
    std::error_code ec;
    auto absolute = std::filesystem::absolute(path, ec);
    if (ec) {
        throw VerifierError::path_io(path, ec.message());
    }
    std::filesystem::path ancestor = absolute;
    std::vector<std::filesystem::path> missing;
    std::filesystem::path canonical;
    for (;;) {
        std::error_code canon_ec;
        canonical = std::filesystem::canonical(ancestor, canon_ec);
        if (!canon_ec) {
            break;
        }
        if (std::filesystem::exists(ancestor, canon_ec)) {
            throw VerifierError::path_io(ancestor, "cannot canonicalize existing path");
        }
        auto parent = ancestor.parent_path();
        auto name = ancestor.filename();
        if (parent == ancestor || name.empty()) {
            throw VerifierError::path_io(ancestor, "no existing ancestor for path");
        }
        missing.push_back(std::move(name));
        ancestor = std::move(parent);
    }
    for (auto it = missing.rbegin(); it != missing.rend(); ++it) {
        canonical /= *it;
    }
    return canonical;
}

std::wstring lowercase_wpath(const std::filesystem::path& p) {
    std::wstring s = p.lexically_normal().wstring();
    for (wchar_t& ch : s) {
        if (ch == L'/') ch = L'\\';
        else if (ch >= L'A' && ch <= L'Z') ch = static_cast<wchar_t>(ch - L'A' + L'a');
    }
    while (s.size() > 3 && s.back() == L'\\') s.pop_back();
    return s;
}

bool wpath_prefix(const std::wstring& child, const std::wstring& root) {
    if (child.size() < root.size()) return false;
    if (child.compare(0, root.size(), root) != 0) return false;
    if (child.size() == root.size()) return true;
    return (!root.empty() && root.back() == L'\\') || child[root.size()] == L'\\';
}

bool overlaps(const std::filesystem::path& left, const std::filesystem::path& right) {
    std::wstring l = lowercase_wpath(left);
    std::wstring r = lowercase_wpath(right);
    return wpath_prefix(l, r) || wpath_prefix(r, l);
}

void deduplicate_preserve_order(std::vector<std::string>& items) {
    std::set<std::string> seen;
    std::vector<std::string> out;
    out.reserve(items.size());
    for (auto& item : items) {
        if (seen.insert(item).second) {
            out.push_back(std::move(item));
        }
    }
    items = std::move(out);
}

RuntimeObservation new_observation(
    const VerifyRunOptions& options,
    std::string_view visual_hash,
    std::string contract_hash) {
    RuntimeObservation obs;
    obs.schema_version = SchemaVersion::V36;
    obs.observation_id = options.contract.project_id + "/" + kaiwu::base::uuid_v4() + "@" + std::string(visual_hash);
    obs.observed_at = kaiwu::base::iso8601_utc_now(true);
    obs.contract_hash = std::move(contract_hash);
    obs.artifact_hash = options.artifact_hash;
    obs.verifier_rev = std::string(VERIFIER_REV);
    obs.env.platform = "win32";
    obs.env.headless = true;
    obs.ast_audit.passed = false;
    obs.ast_audit.has_reduced_motion_query = false;
    return obs;
}

void attest(
    RuntimeObservation& observation,
    std::string_view visual_hash,
    const TrustRootMaterial& trust) {
    Json obs_val = kaiwu::contracts::to_json(observation);
    std::string observation_hash = kaiwu::contracts::compute_observation_core_hash_value(obs_val);
    Json payload = Json::object({
        {"observationId", observation.observation_id},
        {"observationHash", observation_hash},
        {"visualContractHash", std::string(visual_hash)},
        {"artifactHash", observation.artifact_hash},
        {"verifierRev", observation.verifier_rev},
        {"observedAt", observation.observed_at},
    });
    auto sig = kaiwu::contracts::sign_payload_value(payload, trust, observation.observed_at);
    observation.observation_hash = OptionalNullable<std::string>::present(std::move(observation_hash));
    ExtensibleAttestation ext;
    ext.attestation = std::move(sig);
    observation.collector_attestation = OptionalNullable<ExtensibleAttestation>::present(std::move(ext));

    Json signed_val = kaiwu::contracts::to_json(observation);
    kaiwu::contracts::verify_collector_attestation_value(
        signed_val, visual_hash, observation.artifact_hash, trust.public_key_pem);
}

} // namespace

void mark_executed(RuntimeObservation& observation, std::string_view probe) {
    auto in_missing = std::find(observation.missing_probes.begin(), observation.missing_probes.end(), probe);
    auto in_exec = std::find(observation.executed_probes.begin(), observation.executed_probes.end(), probe);
    if (in_missing == observation.missing_probes.end() && in_exec == observation.executed_probes.end()) {
        observation.executed_probes.emplace_back(probe);
    }
}

void mark_missing(
    RuntimeObservation& observation,
    std::string_view probe,
    std::string_view error_msg) {
    observation.executed_probes.erase(
        std::remove(observation.executed_probes.begin(), observation.executed_probes.end(), probe),
        observation.executed_probes.end());
    if (std::find(observation.missing_probes.begin(), observation.missing_probes.end(), probe) ==
        observation.missing_probes.end()) {
        observation.missing_probes.emplace_back(probe);
    }
    observation.console_errors.push_back(std::string(probe) + ": " + std::string(error_msg));
}

RuntimeObservation verify_run(const VerifyRunOptions& options) {
    if (options.artifact_hash.empty()) {
        throw VerifierError::input("artifactHash is required");
    }
    auto issues = options.contract.validate();
    if (!issues.empty()) {
        std::string joined;
        for (size_t i = 0; i < issues.size(); ++i) {
            if (i > 0) joined += "\n";
            joined += issues[i];
        }
        throw VerifierError::input(joined);
    }
    uint64_t millis = options.timeout_ms.value_or(DEFAULT_TIMEOUT_MS);
    if (millis < 1 || millis > static_cast<uint64_t>(INT32_MAX)) {
        throw VerifierError::input("timeoutMs must be a positive timer duration in milliseconds");
    }

    auto deadline = std::chrono::steady_clock::now() + std::chrono::milliseconds(millis);

    Json contract_value = kaiwu::contracts::to_json(options.contract);
    std::string visual_hash = kaiwu::contracts::compute_visual_contract_hash_value(contract_value);
    std::string contract_hash = kaiwu::contracts::hash_canonical_value(contract_value);
    RuntimeObservation observation = new_observation(options, visual_hash, std::move(contract_hash));

    std::filesystem::path source = options.source_dir.value_or(options.artifact_dir);
    observation.ast_audit = run_static_ast_audit(source, options.artifact_dir);
    mark_executed(observation, "static-ast");

    std::filesystem::path root_path = kaiwu::contracts::resolve_trust_root_dir(options.trust_root_dir);
    std::filesystem::path artifact = canonical_destination(options.artifact_dir);
    std::filesystem::path trust_directory = canonical_destination(root_path);
    if (overlaps(artifact, trust_directory)) {
        throw VerifierError::input("The artifact directory overlaps the trust root");
    }
    TrustRootMaterial trust_root = kaiwu::contracts::load_or_create_trust_root(trust_directory);

    std::optional<std::filesystem::path> shots_dir;
    if (options.shots_dir.has_value()) {
        shots_dir = canonical_destination(*options.shots_dir);
        if (overlaps(*shots_dir, trust_directory)) {
            throw VerifierError::input("The screenshot directory overlaps the trust root");
        }
    }

    auto server = LoopbackArtifactServer::start(artifact);
    auto executable = discover_chromium_executable(options.executable_path);
    auto launch_ms = (std::min<uint64_t>)(millis, 8000);
    auto browser = BrowserProcess::launch(executable, server.origin(), server.host(), launch_ms);
    auto page = Cdp::connect(browser.endpoint(), server.origin(), server.host(), deadline);

    observation.env.chromium_version = page.chromium_version();
    auto plan = reuse::plan(options, trust_root.public_key_pem);
    probes::exercise(page, options, observation, plan ? &(*plan) : nullptr);

    if (shots_dir.has_value()) {
        observation.visual_shots = visual_review::capture(page, *shots_dir, observation, visual_hash);
    }

    for (auto& err : page.console_errors) {
        observation.console_errors.push_back(std::move(err));
    }
    deduplicate_preserve_order(observation.console_errors);

    for (const auto& url : page.external_requests_blocked) {
        observation.external_requests_blocked.push_back(url);
    }
    std::sort(observation.external_requests_blocked.begin(), observation.external_requests_blocked.end());
    observation.external_requests_blocked.erase(
        std::unique(observation.external_requests_blocked.begin(), observation.external_requests_blocked.end()),
        observation.external_requests_blocked.end());

    page.close();
    browser.shutdown(deadline);
    server.stop();

    if (std::chrono::steady_clock::now() > deadline) {
        throw VerifierError::timeout("verification (" + std::to_string(millis) + " ms)");
    }

    attest(observation, visual_hash, trust_root);
    return observation;
}

} // namespace kaiwu::verifier
