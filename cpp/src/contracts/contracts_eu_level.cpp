#include "contracts/eu_level.hpp"
#include "contracts/contract.hpp"
#include "contracts/json_helpers.hpp"

#include <array>
#include <unordered_map>

namespace kaiwu::contracts {

using namespace detail;

namespace {

constexpr std::array<EULevel, 6> kLevels = {
    EULevel::L0, EULevel::L1, EULevel::L2, EULevel::L3, EULevel::L4, EULevel::L5,
};

constexpr EnumPair<EULevel> kEULevelTable[] = {
    {EULevel::L0, "L0"},
    {EULevel::L1, "L1"},
    {EULevel::L2, "L2"},
    {EULevel::L3, "L3"},
    {EULevel::L4, "L4"},
    {EULevel::L5, "L5"},
};

constexpr auto kEuLevelViolationSchema = [](auto& io, auto& v) {
    io.req("nodeId", v.node_id)
      .req("actualLevel", v.actual_level)
      .req("expectedLevel", v.expected_level)
      .req_null("parentId", v.parent_id)
      .req("reason", v.reason);
};

constexpr auto kRawEuNameViolationSchema = [](auto& io, auto& v) {
    io.req("euId", v.eu_id).req("name", v.name).req("message", v.message);
};

EuLevelViolation make_violation(
    const EUContractNode& node,
    std::optional<EULevel> expected_level,
    std::string reason) {
    return EuLevelViolation{
        node.id,
        node.level,
        expected_level.has_value() ? std::string(to_string(*expected_level)) : std::string("OVERFLOW"),
        node.parent_id,
        std::move(reason),
    };
}

uint32_t decode_utf8(std::string_view s, size_t& pos) noexcept {
    unsigned char b0 = static_cast<unsigned char>(s[pos]);
    if (b0 < 0x80) { ++pos; return b0; }
    if ((b0 & 0xE0) == 0xC0 && pos + 1 < s.size()) {
        uint32_t cp = ((b0 & 0x1Fu) << 6) | (static_cast<unsigned char>(s[pos + 1]) & 0x3Fu);
        pos += 2;
        return cp;
    }
    if ((b0 & 0xF0) == 0xE0 && pos + 2 < s.size()) {
        uint32_t cp = ((b0 & 0x0Fu) << 12)
            | ((static_cast<unsigned char>(s[pos + 1]) & 0x3Fu) << 6)
            | (static_cast<unsigned char>(s[pos + 2]) & 0x3Fu);
        pos += 3;
        return cp;
    }
    if ((b0 & 0xF8) == 0xF0 && pos + 3 < s.size()) {
        uint32_t cp = ((b0 & 0x07u) << 18)
            | ((static_cast<unsigned char>(s[pos + 1]) & 0x3Fu) << 12)
            | ((static_cast<unsigned char>(s[pos + 2]) & 0x3Fu) << 6)
            | (static_cast<unsigned char>(s[pos + 3]) & 0x3Fu);
        pos += 4;
        return cp;
    }
    ++pos;
    return 0xFFFD;
}

bool is_js_whitespace(uint32_t cp) noexcept {
    return (cp >= 0x0009 && cp <= 0x000D) || cp == 0x0020 || cp == 0x00A0 || cp == 0x1680
        || (cp >= 0x2000 && cp <= 0x200A) || cp == 0x2028 || cp == 0x2029 || cp == 0x202F
        || cp == 0x205F || cp == 0x3000 || cp == 0xFEFF;
}

std::string_view trim_js_whitespace(std::string_view s) noexcept {
    size_t start = 0;
    while (start < s.size()) {
        size_t next = start;
        if (!is_js_whitespace(decode_utf8(s, next))) break;
        start = next;
    }
    size_t end = start;
    for (size_t pos = start; pos < s.size();) {
        size_t next = pos;
        if (!is_js_whitespace(decode_utf8(s, next))) end = next;
        pos = next;
    }
    return s.substr(start, end - start);
}

bool is_ascii_word(unsigned char c) noexcept {
    return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_';
}

bool matches_raw_eu_id_pattern(std::string_view s) noexcept {
    for (size_t i = 0; i + 6 <= s.size(); ++i) {
        if (s.compare(i, 4, "eu_L") != 0) continue;
        if (i > 0 && is_ascii_word(static_cast<unsigned char>(s[i - 1]))) continue;
        size_t p = i + 4;
        size_t digits_start = p;
        while (p < s.size() && s[p] >= '0' && s[p] <= '9') ++p;
        if (p == digits_start || p >= s.size() || s[p] != '_') continue;
        if (p + 1 < s.size() && is_ascii_word(static_cast<unsigned char>(s[p + 1]))) return true;
    }
    return false;
}

} // namespace

std::string_view to_string(EULevel level) { return enum_to_string(level, kEULevelTable, "level", "EULevel"); }
EULevel parse_eu_level(std::string_view s) { return enum_from_string(s, kEULevelTable, "EULevel"); }
Json to_json(EULevel level) { return Json(to_string(level)); }
template <> EULevel from_json<EULevel>(const Json& j) { return enum_from_json(j, kEULevelTable, "EULevel"); }

Json to_json(const EuLevelViolation& v) { return encode_plain(v, kEuLevelViolationSchema); }
template <> EuLevelViolation from_json<EuLevelViolation>(const Json& j) { return decode_plain<EuLevelViolation>(j, "EuLevelViolation", kEuLevelViolationSchema); }

Json to_json(const RawEuNameViolation& v) { return encode_plain(v, kRawEuNameViolationSchema); }
template <> RawEuNameViolation from_json<RawEuNameViolation>(const Json& j) { return decode_plain<RawEuNameViolation>(j, "RawEuNameViolation", kRawEuNameViolationSchema); }

std::vector<std::pair<size_t, EuLevelViolation>> eu_level_violations_by_index(
    const EUContractGraph& contract) {
    const auto& nodes = contract.nodes;
    std::unordered_map<std::string_view, size_t> indices;
    indices.reserve(nodes.size());
    for (size_t i = 0; i < nodes.size(); ++i) indices[nodes[i].id] = i;

    std::optional<size_t> root;
    if (auto it = indices.find(contract.root_id); it != indices.end()) root = it->second;

    std::vector<std::pair<size_t, EuLevelViolation>> violations;
    std::vector<bool> reported(nodes.size(), false);

    if (root.has_value() && nodes[*root].level != EULevel::L0) {
        reported[*root] = true;
        violations.emplace_back(
            *root,
            make_violation(nodes[*root], EULevel::L0, "The root EU must have level L0."));
    }

    for (size_t i = 0; i < nodes.size(); ++i) {
        const auto& node = nodes[i];
        if (node.id == contract.root_id || !node.parent_id.has_value()) continue;
        auto pit = indices.find(*node.parent_id);
        if (pit == indices.end()) continue;
        const auto& parent = nodes[pit->second];
        size_t expected_index = eu_level_index(parent.level) + 1;
        std::optional<EULevel> expected =
            (expected_index < kLevels.size()) ? std::optional<EULevel>(kLevels[expected_index]) : std::nullopt;
        if (!expected.has_value() || node.level != *expected) {
            reported[i] = true;
            std::string reason = "EU " + node.id + " has level " + std::string(to_string(node.level))
                + ", expected L" + std::to_string(expected_index)
                + " under parent " + parent.id + " (" + std::string(to_string(parent.level)) + ").";
            violations.emplace_back(i, make_violation(node, expected, std::move(reason)));
        }
    }

    std::vector<bool> visited(nodes.size(), false);
    std::vector<std::pair<size_t, size_t>> pending;
    if (root.has_value()) pending.emplace_back(*root, 0);

    while (!pending.empty()) {
        auto [index, depth] = pending.back();
        pending.pop_back();
        const auto& node = nodes[index];
        std::optional<EULevel> expected =
            (depth < kLevels.size()) ? std::optional<EULevel>(kLevels[depth]) : std::nullopt;
        if (!reported[index] && (!expected.has_value() || node.level != *expected)) {
            reported[index] = true;
            std::string reason = expected.has_value()
                ? ("EU " + node.id + " has level " + std::string(to_string(node.level))
                    + ", expected " + std::string(to_string(*expected))
                    + " at tree depth " + std::to_string(depth) + ".")
                : ("EU " + node.id + " has level " + std::string(to_string(node.level))
                    + " at tree depth " + std::to_string(depth) + ", exceeding L5.");
            violations.emplace_back(index, make_violation(node, expected, std::move(reason)));
        }
        if (visited[index]) continue;
        visited[index] = true;
        for (const auto& child_id : node.children_ids) {
            if (auto cit = indices.find(child_id); cit != indices.end()) {
                pending.emplace_back(cit->second, depth + 1);
            }
        }
    }
    return violations;
}

std::vector<EuLevelViolation> find_eu_level_violations(const EUContractGraph& contract) {
    auto indexed = eu_level_violations_by_index(contract);
    std::vector<EuLevelViolation> out;
    out.reserve(indexed.size());
    for (auto& [_, v] : indexed) out.push_back(std::move(v));
    return out;
}

std::vector<RawEuNameViolation> find_raw_eu_display_name_violations(const EUContractGraph& contract) {
    std::vector<RawEuNameViolation> out;
    for (const auto& node : contract.nodes) {
        auto trimmed = trim_js_whitespace(node.name);
        if (trimmed.empty()) {
            out.push_back({node.id, node.name, "EU \"" + node.id + "\" display name must not be empty"});
        } else if (matches_raw_eu_id_pattern(trimmed)) {
            out.push_back({
                node.id,
                node.name,
                "EU \"" + node.id + "\" display name \"" + node.name
                    + "\" must be human-readable instead of a raw eu_L* identifier",
            });
        }
    }
    return out;
}

} // namespace kaiwu::contracts
