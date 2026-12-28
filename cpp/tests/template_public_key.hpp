#pragma once

#include "base/fs_util.hpp"
#include "contracts/signing.hpp"

#include <filesystem>
#include <stdexcept>
#include <string>

namespace kaiwu::tests {

// The published key ID hashes LF-normalized PEM bytes, including the final newline.
inline contracts::TrustRootMaterial template_public_key(const std::filesystem::path& repo) {
    const auto fixture = repo / "packages" / "mcp-server" / "tests" / "fixtures" / "template-verifier-public.pem";
    auto pem = base::read_file_text(fixture);
    if (!pem) throw std::runtime_error("Missing template public key: " + base::path_to_utf8(fixture));
    for (auto pos = pem->find("\r\n"); pos != std::string::npos; pos = pem->find("\r\n", pos)) {
        pem->erase(pos, 1);
    }
    return {fixture.parent_path(), contracts::compute_key_id(*pem), *pem, std::nullopt};
}

} // namespace kaiwu::tests
