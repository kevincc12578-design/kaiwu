#include "verifier/reuse.hpp"
#include "verifier/cdp.hpp"
#include "verifier/verifier.hpp"

#include "base/fs_util.hpp"
#include "contracts/hash.hpp"
#include "contracts/witness.hpp"

#include <algorithm>
#include <array>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::verifier::reuse {
namespace {

using kaiwu::contracts::LockedGeometrySnapshot;
using kaiwu::contracts::RuntimeObservation;
using kaiwu::contracts::Viewport;

constexpr std::array<std::string_view, 2> kInteractions = {"fsm-replay", "keyboard-focus"};
constexpr std::array<std::string_view, 5> kScene = {
    "scroll-monotonic",
    "webgl-budget",
    "webgl-context-loss",
    "reduced-motion",
    "motion-craft",
};
constexpr std::array<std::string_view, 7> kAvailable = {
    "static-ast",
    "viewport-layout",
    "token-computed",
    "visual-composition",
    "visual-contrast",
    "locked-geometry",
    "kit-extremes",
};

template <size_t N>
bool array_contains(const std::array<std::string_view, N>& arr, std::string_view val) {
    return std::find(arr.begin(), arr.end(), val) != arr.end();
}

bool vec_contains(const std::vector<std::string>& vec, std::string_view val) {
    return std::find(vec.begin(), vec.end(), val) != vec.end();
}

bool executed(const RuntimeObservation& obs, std::string_view probe) {
    return vec_contains(obs.executed_probes, probe) && !vec_contains(obs.missing_probes, probe);
}

bool is_lower_hex64(std::string_view hex) {
    if (hex.size() != 64) return false;
    for (char c : hex) {
        if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return false;
    }
    return true;
}

std::optional<std::array<std::string, 3>> sentinel_digests(
    const std::optional<std::vector<LockedGeometrySnapshot>>& samples_opt,
    const std::vector<std::string>& required) {
    if (!samples_opt.has_value()) return std::nullopt;
    const auto& samples = *samples_opt;
    if (samples.size() != 3) return std::nullopt;

    auto digest_for = [&](Viewport vp) -> std::optional<std::string> {
        const LockedGeometrySnapshot* match = nullptr;
        for (const auto& snap : samples) {
            if (snap.viewport == vp) {
                if (match != nullptr) return std::nullopt;
                match = &snap;
            }
        }
        if (!match) return std::nullopt;
        auto recomputed = sentinel_digest(*match);
        if (!recomputed.has_value() || *recomputed != match->sentinel_digest) {
            return std::nullopt;
        }
        for (const auto& req_id : required) {
            bool found = false;
            for (const auto& node : match->locked_nodes) {
                if (node.eu_id == req_id) {
                    found = true;
                    break;
                }
            }
            if (!found) return std::nullopt;
        }
        return match->sentinel_digest;
    };

    auto d = digest_for(Viewport::Desktop);
    auto t = digest_for(Viewport::Tablet);
    auto m = digest_for(Viewport::Mobile);
    if (!d || !t || !m) return std::nullopt;
    return std::array<std::string, 3>{std::move(*d), std::move(*t), std::move(*m)};
}

} // namespace

bool ReusePlan::selects(std::string_view probe) const {
    return selected != nullptr && vec_contains(*selected, probe);
}

std::optional<ReusePlan> plan(
    const VerifyRunOptions& options,
    std::string_view public_key_pem) {
    if (!options.selected_probes.has_value() || !options.base_observation.has_value()) {
        return std::nullopt;
    }
    const auto& selected = *options.selected_probes;
    const auto& base = *options.base_observation;

    auto contains = [&](std::string_view p) { return vec_contains(selected, p); };
    bool replay_interactions = contains(kInteractions[0]) && contains(kInteractions[1]);
    bool any_interaction = contains(kInteractions[0]) || contains(kInteractions[1]);
    bool any_scene = false;
    for (std::string_view s : kScene) {
        if (contains(s)) { any_scene = true; break; }
    }
    bool invalid_selection = false;
    for (const auto& probe : selected) {
        if ((!array_contains(kAvailable, probe) && !array_contains(kInteractions, probe)) ||
            (probe == "kit-extremes" && !options.include_kit_slider_extremes)) {
            invalid_selection = true;
            break;
        }
    }

    if (!contains("locked-geometry") ||
        any_interaction != replay_interactions ||
        any_scene ||
        invalid_selection ||
        base.verifier_rev != VERIFIER_REV ||
        !executed(base, "locked-geometry")) {
        return std::nullopt;
    }

    std::string prefix = options.contract.project_id + "/";
    if (!kaiwu::base::starts_with(base.observation_id, prefix)) {
        return std::nullopt;
    }
    std::string_view rest = std::string_view(base.observation_id).substr(prefix.size());
    size_t at = rest.find('@');
    if (at == std::string_view::npos) return std::nullopt;
    std::string_view visual = rest.substr(at + 1);
    if (!kaiwu::base::starts_with(visual, "sha256:") || !is_lower_hex64(visual.substr(7))) {
        return std::nullopt;
    }

    if (!base.observation_hash.is_present()) {
        return std::nullopt;
    }
    const std::string& hash = base.observation_hash.value();
    try {
        auto val = kaiwu::contracts::to_json(base);
        if (kaiwu::contracts::compute_observation_core_hash_value(val) != hash) {
            return std::nullopt;
        }
        kaiwu::contracts::verify_collector_attestation_value(
            val, visual, base.artifact_hash, public_key_pem);
    } catch (...) {
        return std::nullopt;
    }

    ReusePlan out;
    out.base = &base;
    out.hash = hash;
    out.replay_interactions = replay_interactions;
    out.selected = &selected;
    return out;
}

std::optional<std::string> sentinel_digest(const LockedGeometrySnapshot& sample) {
    try {
        auto val = kaiwu::contracts::to_json(sample);
        if (!val.is_object()) return std::nullopt;
        val.erase("sentinelDigest");
        return kaiwu::contracts::hash_canonical_value(val);
    } catch (...) {
        return std::nullopt;
    }
}

bool apply(
    RuntimeObservation& result,
    const ReusePlan& plan,
    const std::vector<std::string>& required_ids) {
    const RuntimeObservation& base = *plan.base;
    if (result.env.chromium_version != base.env.chromium_version ||
        result.env.platform != base.env.platform ||
        result.env.headless != base.env.headless ||
        !executed(result, "locked-geometry")) {
        return false;
    }
    auto current = sentinel_digests(result.locked_geometry, required_ids);
    if (!current.has_value() || current != sentinel_digests(base.locked_geometry, required_ids)) {
        return false;
    }

    std::vector<std::string_view> skipped;
    for (std::string_view name : kInteractions) {
        if (!plan.selects(name)) skipped.push_back(name);
    }
    for (std::string_view name : kScene) {
        if (!plan.selects(name)) skipped.push_back(name);
    }

    std::vector<std::string> reused;
    for (std::string_view probe : skipped) {
        if (executed(base, probe)) reused.emplace_back(probe);
    }
    if (reused.empty()) {
        return false;
    }

    for (const auto& missing : base.missing_probes) {
        bool in_skipped = std::find(skipped.begin(), skipped.end(), std::string_view(missing)) != skipped.end();
        if ((in_skipped || missing == "webgl-projection") && !vec_contains(result.missing_probes, missing)) {
            result.missing_probes.push_back(missing);
        }
    }
    for (const auto& probe : reused) {
        mark_executed(result, probe);
    }
    if (!plan.replay_interactions) {
        result.interactions = base.interactions;
    }
    result.scroll = base.scroll;
    result.webgl = base.webgl;
    if (!base.motion_craft.is_absent()) {
        result.motion_craft = base.motion_craft;
    }
    result.env.webgl_renderer = base.env.webgl_renderer;
    result.console_errors.insert(
        result.console_errors.end(), base.console_errors.begin(), base.console_errors.end());
    result.external_requests_blocked.insert(
        result.external_requests_blocked.end(),
        base.external_requests_blocked.begin(),
        base.external_requests_blocked.end());
    result.reused_probes = std::move(reused);
    result.reused_from_observation_hash = kaiwu::contracts::OptionalNullable<std::string>::present(plan.hash);
    return true;
}

} // namespace kaiwu::verifier::reuse
