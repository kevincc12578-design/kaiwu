#include "kernel/model.hpp"

#include <algorithm>
#include <cctype>
#include <cmath>
#include <ctime>
#include <limits>
#include <unordered_set>

#include "base/fs_util.hpp"

namespace kaiwu::kernel {

using namespace kaiwu::contracts;

std::string visual_contract_hash(const EUContractGraph& contract) {
    try {
        return compute_visual_contract_hash_value(to_json(contract));
    } catch (const ContractError& e) {
        throw KernelError("INVALID_CONTRACT", e.what());
    }
}

namespace detail {

void utf16_sort(std::vector<std::string>& items) {
    std::sort(items.begin(), items.end(), [](const std::string& a, const std::string& b) {
        return kaiwu::base::utf16_compare(a, b) < 0;
    });
}

std::optional<std::string_view> digest_hex(std::string_view digest) {
    constexpr std::string_view kPrefix = "sha256:";
    if (digest.size() != kPrefix.size() + 64 || digest.substr(0, kPrefix.size()) != kPrefix) {
        return std::nullopt;
    }
    std::string_view hex = digest.substr(kPrefix.size());
    for (char c : hex) {
        if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) {
            return std::nullopt;
        }
    }
    return hex;
}

std::string now_iso8601() {
    return kaiwu::base::iso8601_utc_now(true);
}

bool has_probe(const RuntimeObservation* observation, std::string_view probe) {
    if (!observation) return false;
    bool executed = std::any_of(
        observation->executed_probes.begin(),
        observation->executed_probes.end(),
        [&](const std::string& item) { return item == probe; });
    if (!executed) return false;
    bool missing = std::any_of(
        observation->missing_probes.begin(),
        observation->missing_probes.end(),
        [&](const std::string& item) { return item == probe; });
    return !missing;
}

bool observation_matches_tier(
    const RuntimeObservation& observation,
    AdjudicationTier tier) {
    const std::vector<std::string> empty_probes;
    const auto& probes = observation.reused_probes.has_value()
                             ? *observation.reused_probes
                             : empty_probes;
    const std::string* parent = observation.reused_from_observation_hash.ptr();
    if (tier != AdjudicationTier::Tier1Partial) {
        return probes.empty() && parent == nullptr;
    }
    if (!parent || !digest_hex(*parent).has_value()) {
        return false;
    }
    const std::string* obs_hash = observation.observation_hash.ptr();
    if (obs_hash && *obs_hash == *parent) {
        return false;
    }
    if (unique_preserve(probes).size() != probes.size()) {
        return false;
    }
    for (const auto& probe : probes) {
        bool allowed = std::any_of(
            TIER1_REUSABLE_PROBES.begin(),
            TIER1_REUSABLE_PROBES.end(),
            [&](std::string_view p) { return p == probe; });
        bool missing = std::any_of(
            observation.missing_probes.begin(),
            observation.missing_probes.end(),
            [&](const std::string& m) { return m == probe; });
        if (!allowed || missing) {
            return false;
        }
    }
    return true;
}

const VisualReviewRecord* matching_review(
    const VisualReviewRecord* review,
    std::string_view artifact_hash,
    std::string_view visual_hash) {
    if (!review) return nullptr;
    if (review->artifact_hash == artifact_hash && review->visual_contract_hash == visual_hash) {
        return review;
    }
    return nullptr;
}

const std::vector<ViewportMeasurement>* sample_viewports(
    const RuntimeObservation* observation) {
    if (!observation) return nullptr;
    const auto& views = observation->viewports;
    if (views.size() != VIEWPORTS.size()) return nullptr;
    for (Viewport vp : VIEWPORTS) {
        bool found = std::any_of(views.begin(), views.end(), [&](const ViewportMeasurement& v) {
            return v.viewport == vp;
        });
        if (!found) return nullptr;
    }
    return &views;
}

bool confirmed_at_revision(const AssumptionRecord& assumption, std::string_view revision) {
    if (assumption.status != AssumptionStatus::Confirmed) return false;
    if (assumption.bound_snapshot_rev != revision) return false;
    if (!assumption.confirmed_at.has_value()) return false;
    const std::string& at = *assumption.confirmed_at;
    return std::any_of(at.begin(), at.end(), [](unsigned char c) { return !std::isspace(c); });
}

std::array<std::pair<std::string_view, const std::map<std::string, AtomEntry>*>, 6>
atom_sections(const AtomRegistry& atoms) {
    return {{
        {"surface", &atoms.surface},
        {"typography", &atoms.typography},
        {"layout", &atoms.layout},
        {"motion", &atoms.motion},
        {"spatial3d", &atoms.spatial3d},
        {"narrative", &atoms.narrative},
    }};
}

std::map<std::string, AtomEntry>& atom_section_mut(AtomRegistry& atoms, AtomSection section) {
    switch (section) {
        case AtomSection::Surface: return atoms.surface;
        case AtomSection::Typography: return atoms.typography;
        case AtomSection::Layout: return atoms.layout;
        case AtomSection::Motion: return atoms.motion;
        case AtomSection::Spatial3d: return atoms.spatial3d;
        case AtomSection::Narrative: return atoms.narrative;
    }
    return atoms.surface;
}

namespace {

bool parse_digits(std::string_view s, size_t pos, size_t count, int& out) {
    if (pos + count > s.size()) return false;
    int v = 0;
    for (size_t i = 0; i < count; ++i) {
        char c = s[pos + i];
        if (c < '0' || c > '9') return false;
        v = v * 10 + (c - '0');
    }
    out = v;
    return true;
}

// Howard Hinnant civil-from-days / days-from-civil algorithm (exact proleptic Gregorian).
int64_t days_from_civil(int64_t y, unsigned m, unsigned d) {
    y -= (m <= 2) ? 1 : 0;
    const int64_t era = (y >= 0 ? y : y - 399) / 400;
    const unsigned yoe = static_cast<unsigned>(y - era * 400);
    const unsigned doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1;
    const unsigned doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    return era * 146097 + static_cast<int64_t>(doe) - 719468;
}

bool is_leap_year(int y) {
    return (y % 4 == 0 && y % 100 != 0) || (y % 400 == 0);
}

int days_in_month(int y, int m) {
    static constexpr int kDays[12] = {31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31};
    if (m < 1 || m > 12) return 0;
    if (m == 2 && is_leap_year(y)) return 29;
    return kDays[m - 1];
}

} // namespace

std::optional<int64_t> parse_rfc3339_utc_us(std::string_view ts) {
    // Format: YYYY-MM-DD[T|t| ]HH:MM:SS[.frac](Z|z|+HH:MM|-HH:MM)
    if (ts.size() < 20) return std::nullopt;
    int year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0;
    if (!parse_digits(ts, 0, 4, year) || ts[4] != '-' ||
        !parse_digits(ts, 5, 2, month) || ts[7] != '-' ||
        !parse_digits(ts, 8, 2, day)) {
        return std::nullopt;
    }
    char sep = ts[10];
    if (sep != 'T' && sep != 't' && sep != ' ') return std::nullopt;
    if (!parse_digits(ts, 11, 2, hour) || ts[13] != ':' ||
        !parse_digits(ts, 14, 2, minute) || ts[16] != ':' ||
        !parse_digits(ts, 17, 2, second)) {
        return std::nullopt;
    }
    if (month < 1 || month > 12 || day < 1 || day > days_in_month(year, month) ||
        hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 60) {
        return std::nullopt;
    }
    size_t pos = 19;
    int64_t micros = 0;
    if (pos < ts.size() && ts[pos] == '.') {
        ++pos;
        size_t frac_start = pos;
        int64_t scale = 100000;
        while (pos < ts.size() && ts[pos] >= '0' && ts[pos] <= '9') {
            if (scale > 0) {
                micros += static_cast<int64_t>(ts[pos] - '0') * scale;
                scale /= 10;
            }
            ++pos;
        }
        if (pos == frac_start) return std::nullopt;
    }
    if (pos >= ts.size()) return std::nullopt;
    int64_t tz_offset_sec = 0;
    if (ts[pos] == 'Z' || ts[pos] == 'z') {
        if (pos + 1 != ts.size()) return std::nullopt;
    } else if (ts[pos] == '+' || ts[pos] == '-') {
        int sign = (ts[pos] == '+') ? 1 : -1;
        int tzh = 0, tzm = 0;
        if (pos + 6 != ts.size() || ts[pos + 3] != ':' ||
            !parse_digits(ts, pos + 1, 2, tzh) || !parse_digits(ts, pos + 4, 2, tzm)) {
            return std::nullopt;
        }
        if (tzh < 0 || tzh > 23 || tzm < 0 || tzm > 59) return std::nullopt;
        tz_offset_sec = sign * (static_cast<int64_t>(tzh) * 3600 + static_cast<int64_t>(tzm) * 60);
    } else {
        return std::nullopt;
    }

    int64_t days = days_from_civil(year, static_cast<unsigned>(month), static_cast<unsigned>(day));
    int64_t secs = days * 86400LL + static_cast<int64_t>(hour) * 3600LL +
                   static_cast<int64_t>(minute) * 60LL + static_cast<int64_t>(second) - tz_offset_sec;
    return secs * 1000000LL + micros;
}

} // namespace detail

} // namespace kaiwu::kernel
