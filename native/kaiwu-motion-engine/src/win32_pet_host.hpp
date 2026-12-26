#pragma once

#include "kaiwu_motion.h"
#include <cstdint>
#include <string>
#include <vector>

namespace host {

constexpr uint32_t kPetMinDimension = 64;
constexpr uint32_t kPetMaxDimension = 4096;
constexpr uint32_t kPetDefaultWidth = 480;
constexpr uint32_t kPetDefaultHeight = 640;
constexpr float kPetMinZoom = 0.4f;
constexpr float kPetMaxZoom = 2.5f;

struct PetHostConfig {
    std::string projectPath;
    uint32_t width = kPetDefaultWidth;
    uint32_t height = kPetDefaultHeight;
    bool clickThrough = false;
    bool dryRun = false;
    bool forceWarp = false;
    uint8_t alphaHitThreshold = 16;
    float minZoom = kPetMinZoom;
    float maxZoom = kPetMaxZoom;
};

struct PetWindowFlags {
    uint32_t style = 0;
    uint32_t exStyle = 0;
    bool layered = false;
    bool topmost = false;
    bool noActivate = false;
    bool toolWindow = false;
    bool transparent = false;
};

struct PetInteractiveState {
    bool clickThrough = false;
    bool ctrlToggleLatched = false;
    float zoom = 1.0f;
    uint32_t baseWidth = kPetDefaultWidth;
    uint32_t baseHeight = kPetDefaultHeight;
    uint32_t currentWidth = kPetDefaultWidth;
    uint32_t currentHeight = kPetDefaultHeight;

    bool toggleOnCtrlLeftClick(bool ctrlDown, bool leftDown, bool insideHitRegion);
    void applyWheelDelta(int wheelDelta, float minZoom = kPetMinZoom, float maxZoom = kPetMaxZoom);
    void resetZoom();
};

struct PetDryRunReport {
    bool ok = false;
    bool dryRun = true;
    std::string mode = "pet";
    uint32_t abiVersion = KM_ABI_VERSION;
    std::string projectKind;
    std::string projectPath;
    uint32_t width = 0;
    uint32_t height = 0;
    bool clickThrough = false;
    bool ctrlClickToggle = true;
    float minZoom = kPetMinZoom;
    float maxZoom = kPetMaxZoom;
    bool premultipliedAlpha = false;
    bool directCompositionAvailable = false;
    PetWindowFlags windowStyles{};
    std::string adapterName;
    uint32_t isHardwareGpu = 0;
    float frameMs = 0.0f;
    uint64_t nonZeroAlphaPixels = 0;
    bool wallpaperTouched = false;
    bool windowCreated = false;
};

PetWindowFlags ComputePetWindowFlags(bool clickThrough);
KmResult ValidatePetHostConfig(const PetHostConfig& config, std::string& errorOut);
void PremultiplyRgbaToBgra(const uint8_t* rgba, uint8_t* bgra, size_t pixelCount);
bool HitTestPetAlpha(const uint8_t* rgba, uint32_t width, uint32_t height,
                     int x, int y, uint8_t alphaThreshold = 16);
bool ProbeDirectCompositionSupport();
PetDryRunReport ProbeDesktopPet(const PetHostConfig& config);
std::string FormatPetDryRunJson(const PetDryRunReport& report);
void RunDesktopPet(const PetHostConfig& config);

} // namespace host
