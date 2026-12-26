#pragma once

#include "cli/ops/ops_util.hpp"
#include "contracts/signing.hpp"
#include "contracts/v37.hpp"
#include "contracts/witness.hpp"
#include "kernel/operators.hpp"
#include "project/project.hpp"

#include <cstddef>
#include <cstdint>
#include <functional>
#include <string>
#include <string_view>
#include <utility>

namespace kaiwu::cli::ops {

// Matches artifact::production_allowed
inline bool production_allowed(const kaiwu::contracts::KaiwuPermissions* permissions) noexcept {
    return permissions != nullptr && permissions->production_export;
}

// Control-plane adapter for F03 production signing & verification (mirrors studio_sign.rs::Production).
struct ProductionSigner {
    const kaiwu::project::Service* service = nullptr;
    kaiwu::project::Actor actor = kaiwu::project::Actor::Workbench;
    std::string project;
    kaiwu::contracts::v37::Nat revision{0};
    const kaiwu::contracts::KaiwuPermissions* permissions = nullptr;
    std::function<bool(kaiwu::contracts::v37::Purpose, std::string_view)> authorize;

    kaiwu::contracts::v37::Id approval_id(const kaiwu::kernel::production::Output& output) const;

    kaiwu::kernel::production::SignedOutput sign(
        const kaiwu::kernel::production::Output& output,
        const kaiwu::contracts::TrustRootMaterial& root) const;

    // Verifies signature and approval, returning pointer+len to the exact immutable bytes.
    std::pair<const uint8_t*, size_t> verify(
        const kaiwu::kernel::production::Output& output,
        const kaiwu::kernel::production::SignedOutput* receipt,
        std::string_view public_key) const;
};

} // namespace kaiwu::cli::ops
