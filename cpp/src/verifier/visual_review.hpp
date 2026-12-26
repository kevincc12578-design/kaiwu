#pragma once

#include "contracts/witness.hpp"
#include "verifier/cdp.hpp"

#include <filesystem>
#include <string_view>
#include <vector>

namespace kaiwu::verifier::visual_review {

std::vector<kaiwu::contracts::VisualShot> capture(
    Cdp& page,
    const std::filesystem::path& dir,
    const kaiwu::contracts::RuntimeObservation& observation,
    std::string_view visual_hash);

} // namespace kaiwu::verifier::visual_review
