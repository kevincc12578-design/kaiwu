#pragma once
#include "wic_image.hpp"
#include "physics_spring.hpp"

struct DepthParallax {
    bool enabled = true, mouseFollow = true, dofEnabled = true;
    float strength = .024f, cameraBreatheAmp = .018f, cameraSwayAmp = .008f;
    float focusDepth = .68f, aperture = .32f;
};
struct LocalDynamics {
    float windAmplitude = .011f, windFrequency = 3, windAngleDeg = -18;
    float rippleAmplitude = .006f, breathAmplitude = .016f;
    float breathAnchorX = .5f, breathAnchorY = .64f;
    float glowIntensity = .85f, godRaysIntensity = .38f, godRaysOriginX = .5f, godRaysOriginY = .62f;
    uint32_t windCyclesPerLoop = 2, rippleCyclesPerLoop = 3, breathCyclesPerLoop = 2;
};
struct Bounds { float x, y, width, height; };
struct MicroExpression {
    bool enabled = true;
    std::string blinkImagePath, mouthImagePath;
    Bounds blinkBounds{.36f,.24f,.28f,.16f}, mouthBounds{.44f,.40f,.12f,.10f};
    float blinkDepth = .68f, mouthDepth = .68f;
};
struct EyeKit {
    bool enabled = false, followPointer = true;
    Bounds bounds{};
    float depth = .68f, gazeRangeX = .032f, gazeRangeY = .036f;
    std::string scleraImagePath, irisImagePath, upperLashImagePath, lowerLashImagePath;
};
struct Atmosphere {
    std::string particlePreset = "amber-dust", particleColor = "#FFD2A6";
    uint32_t particleCount = 48;
    float particleSpeed = 1, vignette = .28f, filmGrain = .025f;
    float chromaticAberration = .0012f, exposure = 1.04f;
};
struct ProjectPin : KmPuppetPin {
    std::string id, label;
};
struct SceneMotionProject {
    std::string schemaVersion = "3.7.4", projectId, title;
    uint32_t width = 1280, height = 720, fps = 60;
    double durationSec = 6;
    std::string baseImagePath, depthMapPath, depthSource, maskMapPath;
    DepthParallax depthParallax;
    LocalDynamics localDynamics;
    std::vector<ProjectPin> puppetPins;
    MicroExpression microExpression;
    PhysicsConfig physics;
    EyeKit eyeKit;
    RgbaImage sclera, iris, upperLash, lowerLash;
    Atmosphere atmosphere;
    RgbaImage base, depth, mask, blink, mouth;
};

bool ValidPin(const KmPuppetPin& pin);
KmResult LoadProjectFile(const std::string& path, SceneMotionProject& out, std::string& err);
KmResult LoadProjectJson(const std::string& json, const std::string& baseDir,
                         SceneMotionProject& out, std::string& err);
