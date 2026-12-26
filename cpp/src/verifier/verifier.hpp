#pragma once

#include "contracts/contract.hpp"
#include "contracts/witness.hpp"
#include "verifier/artifact_server.hpp"
#include "verifier/chromium.hpp"
#include "verifier/error.hpp"
#include "verifier/static_audit.hpp"

#include <cstdint>
#include <filesystem>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::verifier {

inline constexpr std::string_view VERIFIER_REV = "kaiwu-verifier@3.6.0-p2";
inline constexpr uint64_t DEFAULT_TIMEOUT_MS = 45'000;

struct VerifyRunOptions {
    kaiwu::contracts::EUContractGraph contract;
    std::filesystem::path artifact_dir;
    std::optional<std::filesystem::path> source_dir;
    std::string artifact_hash;
    std::optional<std::filesystem::path> trust_root_dir;
    std::optional<uint64_t> timeout_ms;
    std::optional<std::filesystem::path> executable_path;
    bool include_kit_slider_extremes = false;
    std::optional<std::filesystem::path> shots_dir;
    std::optional<std::vector<std::string>> selected_probes;
    std::optional<kaiwu::contracts::RuntimeObservation> base_observation;
};

// Runs the complete isolated Chromium CDP verification pipeline:
// static AST audit -> loopback blackhole server -> isolated headless Chromium ->
// 3-viewport layout/composition/contrast/locked-geometry probes -> reuse check ->
// native mouse/keyboard interaction replay -> scroll/WebGL2/reduced-motion/motion-craft ->
// kit slider extremes -> 5-state PNG visual review -> Ed25519 collector attestation & offline self-check.
kaiwu::contracts::RuntimeObservation verify_run(const VerifyRunOptions& options);

// Helpers exposed for probes/reuse modules.
void mark_executed(kaiwu::contracts::RuntimeObservation& observation, std::string_view probe);
void mark_missing(
    kaiwu::contracts::RuntimeObservation& observation,
    std::string_view probe,
    std::string_view error_msg);

} // namespace kaiwu::verifier
