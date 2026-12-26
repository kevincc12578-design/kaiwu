#pragma once

#include "base/json.hpp"
#include "contracts/error.hpp"

#include <cstddef>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::contracts {

struct EUContractGraph;

inline constexpr std::string_view EU_LEVEL_HIERARCHY_INVALID = "EU_LEVEL_HIERARCHY_INVALID";
inline constexpr std::string_view RAW_EU_ID_NAME_PATTERN = R"((?-u:\beu_L\d+_[a-zA-Z0-9_]+))";

enum class EULevel : uint8_t {
    L0 = 0,
    L1 = 1,
    L2 = 2,
    L3 = 3,
    L4 = 4,
    L5 = 5,
};

constexpr size_t eu_level_index(EULevel level) noexcept {
    return static_cast<size_t>(level);
}

std::string_view to_string(EULevel level);
EULevel parse_eu_level(std::string_view s);
kaiwu::base::Json to_json(EULevel level);
template <> EULevel from_json<EULevel>(const kaiwu::base::Json& j);

struct EuLevelViolation {
    std::string node_id;
    EULevel actual_level = EULevel::L0;
    std::string expected_level;
    std::optional<std::string> parent_id;
    std::string reason;

    bool operator==(const EuLevelViolation& other) const = default;
};

kaiwu::base::Json to_json(const EuLevelViolation& v);
template <> EuLevelViolation from_json<EuLevelViolation>(const kaiwu::base::Json& j);

struct RawEuNameViolation {
    std::string eu_id;
    std::string name;
    std::string message;

    bool operator==(const RawEuNameViolation& other) const = default;
};

kaiwu::base::Json to_json(const RawEuNameViolation& v);
template <> RawEuNameViolation from_json<RawEuNameViolation>(const kaiwu::base::Json& j);

std::vector<EuLevelViolation> find_eu_level_violations(const EUContractGraph& contract);
std::vector<std::pair<size_t, EuLevelViolation>> eu_level_violations_by_index(const EUContractGraph& contract);
std::vector<RawEuNameViolation> find_raw_eu_display_name_violations(const EUContractGraph& contract);

} // namespace kaiwu::contracts
