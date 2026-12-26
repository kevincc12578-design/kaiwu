#pragma once

#include "contracts/witness.hpp"

#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::verifier {
struct VerifyRunOptions;
} // namespace kaiwu::verifier

namespace kaiwu::verifier::reuse {

struct ReusePlan {
    const kaiwu::contracts::RuntimeObservation* base = nullptr;
    std::string hash;
    bool replay_interactions = false;
    const std::vector<std::string>* selected = nullptr;

    bool selects(std::string_view probe) const;
};

std::optional<ReusePlan> plan(
    const VerifyRunOptions& options,
    std::string_view public_key_pem);

std::optional<std::string> sentinel_digest(
    const kaiwu::contracts::LockedGeometrySnapshot& sample);

bool apply(
    kaiwu::contracts::RuntimeObservation& result,
    const ReusePlan& plan,
    const std::vector<std::string>& required_ids);

} // namespace kaiwu::verifier::reuse
