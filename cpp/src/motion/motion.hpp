#pragma once

#include "base/json.hpp"
#include "contracts/v37.hpp"

#include <array>
#include <cstdint>
#include <map>
#include <optional>
#include <string>
#include <utility>
#include <vector>

namespace kaiwu::motion {

namespace v37 = kaiwu::contracts::v37;

inline constexpr uint64_t MAX_NAT = (uint64_t{1} << 53) - 1;
inline constexpr uint64_t STEP_US = 4000;
inline constexpr uint64_t CHECKPOINT_US = STEP_US * 64;

struct Spring {
    double mass = 0.0;
    double stiffness = 0.0;
    double damping = 0.0;

    bool operator==(const Spring& other) const = default;
};

using Springs = std::map<std::string, Spring>;

struct Sample {
    double value = 0.0;
    std::optional<double> velocity;
    std::optional<uint64_t> checkpoint_us;

    bool operator==(const Sample& other) const = default;
};

kaiwu::base::Json to_json(const Spring& s);
kaiwu::base::Json to_json(const Springs& springs);
kaiwu::base::Json to_json(const Sample& s);

v37::Result<Spring> spring_from_json(const kaiwu::base::Json& j);
v37::Result<Springs> springs_from_json(const kaiwu::base::Json& j);

class Motion {
public:
    static v37::Result<Motion> create(
        v37::Timeline timeline,
        Springs springs,
        const v37::Scope& scope);

    const v37::Timeline& timeline() const noexcept { return timeline_; }
    const Springs& springs() const noexcept { return springs_; }
    uint64_t frame_count() const noexcept { return frames_; }

    // Exact integer microsecond timestamp for frame n using 128-bit arithmetic.
    v37::Result<uint64_t> frame_us(uint64_t n) const;

    // Sample frame n respecting per-track half-open clip intervals [start, end).
    v37::Result<std::vector<std::optional<Sample>>> clipped_frame(
        uint64_t n,
        const std::map<std::string, std::array<uint64_t, 2>>& clips);

    // Random-access deterministic sampling at integer microsecond us (wire track order).
    v37::Result<std::vector<Sample>> sample(uint64_t us);

private:
    struct State {
        double x = 0.0;
        double v = 0.0;
    };

    v37::Timeline timeline_;
    uint64_t frames_ = 0;
    Springs springs_;
    std::map<std::string, std::vector<State>> checkpoints_;

    static v37::Result<State> advance_state(
        State state,
        const v37::Track& track,
        const Spring& s,
        uint64_t t,
        uint64_t end);
};

namespace sync {

struct Manual {
    uint64_t start_us = 0;
    uint64_t end_us = 0;
    double level = 0.0;

    bool operator==(const Manual& other) const = default;
};

enum class Writer {
    Rest,
    Manual,
    Audio,
};

class Mixer {
public:
    static v37::Result<Mixer> create(uint64_t duration_us, std::vector<Manual> patches);

    v37::Result<std::pair<Writer, double>> sample(
        uint64_t us,
        bool playing,
        double envelope) const;

private:
    uint64_t duration_us_ = 0;
    std::vector<Manual> patches_;
};

// MXT04 date accent offset check: returns (observed - expected, |diff| <= 80_000).
v37::Result<std::optional<std::pair<int64_t, bool>>> date_offset(
    uint64_t expected,
    std::optional<uint64_t> observed);

} // namespace sync

} // namespace kaiwu::motion
