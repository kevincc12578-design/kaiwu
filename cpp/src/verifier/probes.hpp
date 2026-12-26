#pragma once

#include "contracts/witness.hpp"
#include "verifier/cdp.hpp"
#include "verifier/reuse.hpp"

namespace kaiwu::verifier {
struct VerifyRunOptions;
} // namespace kaiwu::verifier

namespace kaiwu::verifier::probes {

void exercise(
    Cdp& page,
    const VerifyRunOptions& options,
    kaiwu::contracts::RuntimeObservation& observation,
    const reuse::ReusePlan* plan);

} // namespace kaiwu::verifier::probes
