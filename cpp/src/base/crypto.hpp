#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::base {

using Bytes = std::vector<uint8_t>;
using Sha1Digest = std::array<uint8_t, 20>;
using Sha256Digest = std::array<uint8_t, 32>;
using Sha512Digest = std::array<uint8_t, 64>;

using Ed25519Seed = std::array<uint8_t, 32>;
using Ed25519PublicKey = std::array<uint8_t, 32>;
using Ed25519Signature = std::array<uint8_t, 64>;

struct Ed25519KeyPair {
    Ed25519Seed seed{};
    Ed25519PublicKey public_key{};
};

// --- Win32 CNG (bcrypt.lib) Hashes & CSPRNG ---

Sha256Digest sha256(const uint8_t* data, size_t len);
Sha256Digest sha256(std::string_view data);
Sha256Digest sha256(const Bytes& data);

std::string sha256_hex(const uint8_t* data, size_t len);
std::string sha256_hex(std::string_view data);
std::string sha256_hex(const Bytes& data);
std::string sha256_prefixed(std::string_view data); // "sha256:<64-hex>"

Sha1Digest sha1(const uint8_t* data, size_t len);
Sha1Digest sha1(std::string_view data);
std::string sha1_hex(std::string_view data);

Sha512Digest sha512(const uint8_t* data, size_t len);
Sha512Digest sha512(std::string_view data);

bool random_bytes(uint8_t* out, size_t len);
Bytes random_bytes(size_t len);
std::string uuid_v4();

// --- Hex / Base64 / Base64URL ---

std::string hex_encode(const uint8_t* data, size_t len);
std::string hex_encode(const Bytes& data);
std::optional<Bytes> hex_decode(std::string_view hex);

std::string base64_encode(const uint8_t* data, size_t len);
std::string base64_encode(std::string_view data);
std::string base64_encode(const Bytes& data);
std::optional<Bytes> base64_decode(std::string_view b64, bool strict = false);

// Unpadded URL-safe base64 (RFC 4648 Section 5, matching Rust URL_SAFE_NO_PAD).
std::string base64url_encode(const uint8_t* data, size_t len);
std::string base64url_encode(std::string_view data);
std::string base64url_encode(const Bytes& data);
std::optional<Bytes> base64url_decode(std::string_view b64u, bool strict_canonical = false);

// --- RFC 8032 Ed25519 & RFC 8410 PEM (byte-for-byte compatible with ed25519-dalek & node:crypto) ---

Ed25519KeyPair ed25519_generate();
Ed25519PublicKey ed25519_public_from_seed(const Ed25519Seed& seed);

Ed25519Signature ed25519_sign(const Ed25519Seed& seed, const uint8_t* msg, size_t len);
Ed25519Signature ed25519_sign(const Ed25519Seed& seed, std::string_view msg);

bool ed25519_verify(
    const Ed25519PublicKey& pub,
    const uint8_t* msg,
    size_t len,
    const Ed25519Signature& sig);
bool ed25519_verify(
    const Ed25519PublicKey& pub,
    std::string_view msg,
    const Ed25519Signature& sig);

// Exports RFC 8410 PKCS#8 v0 PrivateKeyInfo PEM with LF line endings (no embedded public key).
std::string ed25519_private_key_to_pkcs8_pem(const Ed25519Seed& seed);
// Decodes RFC 8410 PKCS#8 v0 or v1 PEM.
std::optional<Ed25519Seed> ed25519_private_key_from_pkcs8_pem(
    std::string_view pem,
    std::string* error_out = nullptr);

// Exports RFC 8410 SubjectPublicKeyInfo PEM with LF line endings.
std::string ed25519_public_key_to_spki_pem(const Ed25519PublicKey& pub);
std::optional<Ed25519PublicKey> ed25519_public_key_from_spki_pem(
    std::string_view pem,
    std::string* error_out = nullptr);

// Matches Rust kaiwu_contracts::compute_key_id: first 16 lowercase hex chars of sha256(public_key_pem).
std::string compute_key_id(std::string_view public_key_pem);

} // namespace kaiwu::base
