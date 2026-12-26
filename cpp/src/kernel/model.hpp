#pragma once

#include <array>
#include <map>
#include <optional>
#include <string>
#include <string_view>
#include <unordered_set>
#include <vector>

#include "contracts/contracts.hpp"
#include "kernel/error.hpp"

namespace kaiwu::kernel {

inline constexpr std::array<std::string_view, 7> TIER1_REUSABLE_PROBES = {
    "fsm-replay",
    "keyboard-focus",
    "scroll-monotonic",
    "webgl-budget",
    "webgl-context-loss",
    "reduced-motion",
    "motion-craft",
};

std::string visual_contract_hash(const kaiwu::contracts::EUContractGraph& contract);

namespace detail {

inline constexpr std::array<kaiwu::contracts::Viewport, 3> VIEWPORTS = {
    kaiwu::contracts::Viewport::Desktop,
    kaiwu::contracts::Viewport::Tablet,
    kaiwu::contracts::Viewport::Mobile,
};

template <typename T>
std::vector<T> unique_preserve(const std::vector<T>& items) {
    std::vector<T> out;
    out.reserve(items.size());
    std::unordered_set<T> seen;
    for (const auto& item : items) {
        if (seen.insert(item).second) {
            out.push_back(item);
        }
    }
    return out;
}

void utf16_sort(std::vector<std::string>& items);

std::optional<std::string_view> digest_hex(std::string_view digest);

std::string now_iso8601();

bool has_probe(const kaiwu::contracts::RuntimeObservation* observation, std::string_view probe);

bool observation_matches_tier(
    const kaiwu::contracts::RuntimeObservation& observation,
    kaiwu::contracts::AdjudicationTier tier);

const kaiwu::contracts::VisualReviewRecord* matching_review(
    const kaiwu::contracts::VisualReviewRecord* review,
    std::string_view artifact_hash,
    std::string_view visual_hash);

const std::vector<kaiwu::contracts::ViewportMeasurement>* sample_viewports(
    const kaiwu::contracts::RuntimeObservation* observation);

bool confirmed_at_revision(
    const kaiwu::contracts::AssumptionRecord& assumption,
    std::string_view revision);

std::array<std::pair<std::string_view, const std::map<std::string, kaiwu::contracts::AtomEntry>*>, 6>
atom_sections(const kaiwu::contracts::AtomRegistry& atoms);

std::map<std::string, kaiwu::contracts::AtomEntry>& atom_section_mut(
    kaiwu::contracts::AtomRegistry& atoms,
    kaiwu::contracts::AtomSection section);

// RFC 3339 timestamp parser to UTC nanoseconds/microseconds for ordering comparison.
std::optional<int64_t> parse_rfc3339_utc_us(std::string_view ts);

} // namespace detail

} // namespace kaiwu::kernel
