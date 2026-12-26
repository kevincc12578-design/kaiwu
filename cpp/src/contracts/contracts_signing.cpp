#include "contracts/signing.hpp"
#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "contracts/hash.hpp"
#include "contracts/json_helpers.hpp"

#include <algorithm>
#include <system_error>

namespace kaiwu::contracts {

using namespace detail;

namespace {

constexpr const char* kPrivateKeyFile = "verifier-private.pem";
constexpr const char* kPublicKeyFile = "verifier-public.pem";

std::optional<std::string> read_key_file(const std::filesystem::path& path) {
    std::error_code ec;
    auto st = std::filesystem::symlink_status(path, ec);
    if (ec) {
        if (ec == std::errc::no_such_file_or_directory) {
            return std::nullopt;
        }
        throw ContractError::io(path, ec.message());
    }
    if (st.type() == std::filesystem::file_type::not_found) {
        return std::nullopt;
    }
    if (st.type() != std::filesystem::file_type::regular) {
        throw ContractError::trust_root(path, "expected a regular key file");
    }
    std::string err;
    auto content = kaiwu::base::read_file_text(path, &err);
    if (!content.has_value()) {
        throw ContractError::io(path, err);
    }
    return content;
}

} // namespace

Json to_json(const AttestationSignature& v) {
    JsonObject obj;
    obj.insert_or_assign("keyId", Json(v.key_id));
    obj.insert_or_assign("algorithm", Json(v.algorithm));
    obj.insert_or_assign("payloadHash", Json(v.payload_hash));
    obj.insert_or_assign("signature", Json(v.signature));
    obj.insert_or_assign("signedAt", Json(v.signed_at));
    return Json(std::move(obj));
}

template <>
AttestationSignature from_json<AttestationSignature>(const Json& j) {
    const auto& obj = require_object(j, "AttestationSignature");
    AttestationSignature out;
    out.key_id = require_string(require_field(obj, "keyId"), "keyId");
    out.algorithm = require_string(require_field(obj, "algorithm"), "algorithm");
    out.payload_hash = require_string(require_field(obj, "payloadHash"), "payloadHash");
    out.signature = require_string(require_field(obj, "signature"), "signature");
    out.signed_at = require_string(require_field(obj, "signedAt"), "signedAt");
    return out;
}

std::filesystem::path resolve_trust_root_dir(
    const std::optional<std::filesystem::path>& override_dir) {
    if (override_dir.has_value()) {
        return *override_dir;
    }
    if (auto env_dir = kaiwu::base::get_env_utf8("KAIWU_TRUST_ROOT_DIR"); env_dir.has_value()) {
        return kaiwu::base::path_from_utf8(*env_dir);
    }
    std::optional<std::string> home = kaiwu::base::get_env_utf8("USERPROFILE");
    if (!home.has_value() || home->empty()) {
        home = kaiwu::base::get_env_utf8("HOME");
    }
    std::filesystem::path base = home.has_value() ? kaiwu::base::path_from_utf8(*home) : std::filesystem::path();
    return base / ".kaiwu-trust-root" / "v36";
}

std::string compute_key_id(std::string_view public_key_pem) {
    return kaiwu::base::compute_key_id(public_key_pem);
}

TrustRootMaterial load_public_trust_root(
    const std::optional<std::filesystem::path>& override_dir) {
    auto dir = resolve_trust_root_dir(override_dir);
    auto path = dir / kPublicKeyFile;
    auto pem = read_key_file(path);
    if (!pem.has_value()) {
        throw ContractError::trust_root(path, "missing public key");
    }
    std::string key_err;
    if (!kaiwu::base::ed25519_public_key_from_spki_pem(*pem, &key_err).has_value()) {
        throw ContractError::key(key_err.empty() ? "invalid SPKI public key PEM" : key_err);
    }
    TrustRootMaterial mat;
    mat.dir = std::move(dir);
    mat.key_id = compute_key_id(*pem);
    mat.public_key_pem = std::move(*pem);
    mat.private_key_pem = std::nullopt;
    return mat;
}

TrustRootMaterial load_or_create_trust_root(
    const std::optional<std::filesystem::path>& override_dir) {
    auto dir = resolve_trust_root_dir(override_dir);
    std::error_code ec;
    std::filesystem::create_directories(dir, ec);
    if (ec) {
        throw ContractError::io(dir, ec.message());
    }
    auto st = std::filesystem::symlink_status(dir, ec);
    if (ec) {
        throw ContractError::io(dir, ec.message());
    }
    if (st.type() != std::filesystem::file_type::directory) {
        throw ContractError::trust_root(dir, "expected a real directory");
    }

    auto private_path = dir / kPrivateKeyFile;
    auto public_path = dir / kPublicKeyFile;

    auto private_pem = read_key_file(private_path);
    if (!private_pem.has_value()) {
        if (!read_key_file(public_path).has_value()) {
            kaiwu::base::Ed25519Seed seed{};
            if (!kaiwu::base::random_bytes(seed.data(), seed.size())) {
                throw ContractError::random("CSPRNG failed");
            }
            std::string pem = kaiwu::base::ed25519_private_key_to_pkcs8_pem(seed);
            bool existed = false;
            std::string pub_err;
            if (!kaiwu::base::publish_file_exclusive(private_path, pem, &existed, &pub_err)) {
                throw ContractError::io(private_path, pub_err);
            }
        }
        private_pem = read_key_file(private_path);
        if (!private_pem.has_value()) {
            throw ContractError::trust_root(dir, "the public key exists without its private key");
        }
    }

    std::string key_err;
    auto seed = kaiwu::base::ed25519_private_key_from_pkcs8_pem(*private_pem, &key_err);
    if (!seed.has_value()) {
        throw ContractError::key(key_err.empty() ? "invalid PKCS#8 private key PEM" : key_err);
    }
    auto expected_public = kaiwu::base::ed25519_public_from_seed(*seed);

    if (!read_key_file(public_path).has_value()) {
        std::string pub_pem = kaiwu::base::ed25519_public_key_to_spki_pem(expected_public);
        bool existed = false;
        std::string pub_err;
        if (!kaiwu::base::publish_file_exclusive(public_path, pub_pem, &existed, &pub_err)) {
            throw ContractError::io(public_path, pub_err);
        }
    }

    TrustRootMaterial material = load_public_trust_root(dir);
    auto actual_public = kaiwu::base::ed25519_public_key_from_spki_pem(material.public_key_pem, &key_err);
    if (!actual_public.has_value()) {
        throw ContractError::key(key_err.empty() ? "invalid SPKI public key PEM" : key_err);
    }
    if (*actual_public != expected_public) {
        throw ContractError::trust_root(dir, "the public and private keys do not match");
    }
    material.private_key_pem = std::move(*private_pem);
    return material;
}

AttestationSignature sign_payload_value(
    const Json& payload,
    const TrustRootMaterial& trust_root,
    std::string_view signed_at) {
    if (signed_at.empty()) {
        throw ContractError::signature("signedAt must be nonempty");
    }
    if (!trust_root.private_key_pem.has_value()) {
        throw ContractError::trust_root(trust_root.dir, "missing private key");
    }
    std::string key_err;
    auto seed = kaiwu::base::ed25519_private_key_from_pkcs8_pem(*trust_root.private_key_pem, &key_err);
    if (!seed.has_value()) {
        throw ContractError::key(key_err.empty() ? "invalid private key PEM" : key_err);
    }
    auto pub = kaiwu::base::ed25519_public_key_from_spki_pem(trust_root.public_key_pem, &key_err);
    if (!pub.has_value()) {
        throw ContractError::key(key_err.empty() ? "invalid public key PEM" : key_err);
    }
    if (kaiwu::base::ed25519_public_from_seed(*seed) != *pub
        || compute_key_id(trust_root.public_key_pem) != trust_root.key_id) {
        throw ContractError::trust_root(trust_root.dir, "inconsistent signing material");
    }
    std::string payload_hash = hash_canonical_value(payload);
    auto sig = kaiwu::base::ed25519_sign(*seed, payload_hash);

    AttestationSignature out;
    out.key_id = trust_root.key_id;
    out.algorithm = "Ed25519";
    out.payload_hash = std::move(payload_hash);
    out.signature = kaiwu::base::base64url_encode(sig.data(), sig.size());
    out.signed_at = std::string(signed_at);
    return out;
}

void verify_payload_signature(
    const Json& payload,
    const AttestationSignature& attestation,
    std::string_view public_key_pem) {
    if (attestation.algorithm != "Ed25519") {
        throw ContractError::signature("algorithm must be Ed25519");
    }
    if (attestation.signed_at.empty()) {
        throw ContractError::signature("signedAt must be nonempty");
    }
    if (attestation.key_id != compute_key_id(public_key_pem)) {
        throw ContractError::signature("keyId differs from the supplied trust root");
    }
    if (attestation.payload_hash != hash_canonical_value(payload)) {
        throw ContractError::signature("payloadHash differs from the canonical payload");
    }
    auto decoded = kaiwu::base::base64url_decode(attestation.signature, true);
    if (!decoded.has_value() || decoded->size() != 64) {
        throw ContractError::signature("expected a canonical unpadded base64url signature");
    }
    if (kaiwu::base::base64url_encode(decoded->data(), decoded->size()) != attestation.signature) {
        throw ContractError::signature("expected a canonical unpadded base64url signature");
    }
    std::string key_err;
    auto pub = kaiwu::base::ed25519_public_key_from_spki_pem(public_key_pem, &key_err);
    if (!pub.has_value()) {
        throw ContractError::key(key_err.empty() ? "invalid public key PEM" : key_err);
    }
    kaiwu::base::Ed25519Signature sig{};
    std::copy(decoded->begin(), decoded->end(), sig.begin());
    if (!kaiwu::base::ed25519_verify(*pub, attestation.payload_hash, sig)) {
        throw ContractError::signature("signature did not verify");
    }
}

} // namespace kaiwu::contracts
