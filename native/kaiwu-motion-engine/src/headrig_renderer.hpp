#pragma once
#include "headrig_pendulum.hpp"
#include <memory>
#include <span>
#include <string_view>

namespace headrig {
inline constexpr std::array<std::string_view,5> vowels{"vowel-a","vowel-i","vowel-u","vowel-e","vowel-o"};
inline constexpr std::array<std::string_view,12> poses{
    "neutral","turn-l","turn-r","up","down","wink-l","wink-r",
    "smile","mouth-o","mouth-fang","mouth-skew","tilt-stop"
};

HeadRigParamState Pose(std::string_view name, const HeadRigParamState& base);
HeadRigParamState Performance(double seconds, const HeadRigParamState& base);
HeadRigPendulumState Snapshot(const HeadRigParamState&, const HeadRigPendulumConfig&, bool stop);

// Alternate passes use the same MSAA target and meshes as the color pass.
// They allow pixel-level comparison against the exact rasterized apertures.
enum class Pass { Color, Apertures, WithoutContents, Ears };

// Optional sampled secondary motion, in the same order and units as Physics3Snapshot.
struct HeadRigChains {
    std::span<const double> hairBackL{},hairBackR{},hairSideL{},hairSideR{},hairFront{},earringL{},earringR{};
};

class Renderer {
    struct State;
    std::unique_ptr<State> state;
public:
    Renderer(const HeadRigProjectV1& project, bool forceWarp, bool sheet = false);
    ~Renderer();
    const KmFrameTelemetry& Telemetry() const;
    void Render(const HeadRigParamState&, const HeadRigPendulumState&, std::vector<uint8_t>& pixels,
                Pass pass = Pass::Color, const HeadRigChains& chains = {});
    void AuditSheet(const std::string& out);
};
} // namespace headrig
