#pragma once

#include "base/crypto.hpp"
#include "base/json.hpp"
#include "contracts/error.hpp"

#include <cstdint>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::contracts {

std::string sha256_hex(const uint8_t* bytes, size_t len);
std::string sha256_hex(std::string_view bytes);
std::string sha256_hex(const std::vector<uint8_t>& bytes);

// Parses JSON numbers with the same binary64 rounding as JavaScript JSON.parse
// and Rust kaiwu_contracts::parse_canonical_json.
kaiwu::base::Json parse_canonical_json(std::string_view input);

// Byte-for-byte identical canonical JSON (UTF-16 key order + ECMAScript V8 numbers).
std::string canonical_json(const kaiwu::base::Json& value);

// Returns "sha256:<64-lowercase-hex>" over canonical_json(value).
std::string hash_canonical_value(const kaiwu::base::Json& value);

// Compares two UTF-8 strings by UTF-16 code units (<0, 0, >0).
int utf16_cmp(std::string_view left, std::string_view right);

template <typename T>
std::string hash_canonical(const T& value) {
    return hash_canonical_value(to_json(value));
}

} // namespace kaiwu::contracts
