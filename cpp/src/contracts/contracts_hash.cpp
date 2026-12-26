#include "contracts/hash.hpp"

#include <stdexcept>

namespace kaiwu::contracts {

std::string sha256_hex(const uint8_t* bytes, size_t len) {
    return kaiwu::base::sha256_hex(bytes, len);
}

std::string sha256_hex(std::string_view bytes) {
    return kaiwu::base::sha256_hex(bytes);
}

std::string sha256_hex(const std::vector<uint8_t>& bytes) {
    return kaiwu::base::sha256_hex(bytes);
}

kaiwu::base::Json parse_canonical_json(std::string_view input) {
    try {
        return kaiwu::base::parse_canonical_json(input);
    } catch (const kaiwu::base::JsonError& err) {
        throw ContractError::json(err.what());
    } catch (const std::exception& err) {
        throw ContractError::json(err.what());
    }
}

std::string canonical_json(const kaiwu::base::Json& value) {
    return kaiwu::base::canonical_json(value);
}

std::string hash_canonical_value(const kaiwu::base::Json& value) {
    return kaiwu::base::hash_canonical(value);
}

int utf16_cmp(std::string_view left, std::string_view right) {
    return kaiwu::base::utf16_compare(left, right);
}

} // namespace kaiwu::contracts
