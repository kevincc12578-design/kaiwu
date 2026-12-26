#pragma once

#include "base/json.hpp"
#include "contracts/error.hpp"

#include <filesystem>
#include <optional>
#include <string>
#include <string_view>

namespace kaiwu::contracts {

struct AttestationSignature {
    std::string key_id;
    std::string algorithm;
    std::string payload_hash;
    std::string signature;
    std::string signed_at;

    bool operator==(const AttestationSignature& other) const = default;
};

kaiwu::base::Json to_json(const AttestationSignature& v);
template <> AttestationSignature from_json<AttestationSignature>(const kaiwu::base::Json& j);

struct TrustRootMaterial {
    std::filesystem::path dir;
    std::string key_id;
    std::string public_key_pem;
    std::optional<std::string> private_key_pem;
};

std::filesystem::path resolve_trust_root_dir(
    const std::optional<std::filesystem::path>& override_dir = std::nullopt);

std::string compute_key_id(std::string_view public_key_pem);

TrustRootMaterial load_or_create_trust_root(
    const std::optional<std::filesystem::path>& override_dir = std::nullopt);

TrustRootMaterial load_public_trust_root(
    const std::optional<std::filesystem::path>& override_dir = std::nullopt);

AttestationSignature sign_payload_value(
    const kaiwu::base::Json& payload,
    const TrustRootMaterial& trust_root,
    std::string_view signed_at);

void verify_payload_signature(
    const kaiwu::base::Json& payload,
    const AttestationSignature& attestation,
    std::string_view public_key_pem);

} // namespace kaiwu::contracts
