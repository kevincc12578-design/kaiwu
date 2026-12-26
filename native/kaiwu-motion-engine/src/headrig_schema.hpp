#pragma once
#include "wic_image.hpp"
#include <optional>
#include <string_view>

struct HeadRigParamState {
    double angleX{}, angleY{}, angleZ{};
    double eyeLOpen = .85, eyeROpen = .85, eyeLSmile{}, eyeRSmile{}, eyeBallX{}, eyeBallY{};
    double browLY{}, browRY{}, browLAngle{}, browRAngle{};
    double mouthOpen{}, mouthForm{}, mouthSkew{};
    double mouthFunnel{}, mouthPucker{}, bodyAngleX{}, bodyAngleY{}, bodyAngleZ{}, posX{}, posY{}, posZ{};
};

struct HeadRigPendulumConfig {
    bool enabled = true;
    double gravityGain = 1, stiffness = 38, damping = 4.6, headAccelGain = 1.15, maxAngleRad = .68;
    double irisJellyStiffness = 150, irisJellyDamping = 9.5, irisJellyGain = .12;
};

struct HeadRigStyleRecipe {
    int64_t seed{};
    std::string presetId, skinBaseHex, skinShadowHex, blushHex;
    double blushOpacity{};
    std::string irisPrimaryHex, irisSecondaryHex, pupilStyle, lashHex, browHex;
    double browThickness{};
    std::string lipHex, mouthInnerHex;
    bool fangsEnabled{};
    std::string earringStyle, earringHex, earringSide, hairStyle, hairHex;
    double chinSharpness{}, eyeScale{};
};

struct SkullSurfaceConfigV1 {
    bool enabled=true;
    double turnMaxRad=.66, turnSqueeze=.717, tiltUpWeight=.154, tiltDownWeight=.906;
    double minRowWidthRatio=.35, backRimMaxWidthPx=28, earInsetRatio=.22;
    bool lashConformBend=true, uniformLipStroke=true, noseProfileLine=true, jawNeckShadow=true;
    double translucentBrowAlpha=.68, translucentLashAlpha=.28, bangsShadowOpacity=.22;
};

enum class HeadTexture {
    Face, IrisL, IrisR, HairFront, HairBack,
    background, rearHair, body, faceBase, hairShadowPatch, browL, browR, eyeScleraL, eyeScleraR, eyeIrisL, eyeIrisR, eyeHighlightL, eyeHighlightR, eyeUpperLashL, eyeUpperLashR, eyeLowerLashL, eyeLowerLashR, hairFront, hairSideL, hairSideR, headwear, headwearL, headwearR, mouth, Count
};
inline constexpr std::array<std::string_view,24> nb3Names{
    "background", "rearHair", "body", "faceBase", "hairShadowPatch", "browL", "browR", "eyeScleraL", "eyeScleraR", "eyeIrisL", "eyeIrisR", "eyeHighlightL", "eyeHighlightR", "eyeUpperLashL", "eyeUpperLashR", "eyeLowerLashL", "eyeLowerLashR", "hairFront", "hairSideL", "hairSideR", "headwear", "headwearL", "headwearR", "mouth"
};
using Anchor = std::array<double,2>;
struct Nb3Registration {
    Anchor faceCenter{}, eyeLCenter{}, eyeRCenter{}, mouthCenter{};
};
enum class SurfaceEvidenceLevel { VERIFIED, LIMITED, AMBIGUOUS, REJECTED };
using CcsPivot = std::array<double,3>;
struct CcsAnchorsV1 {
    std::string schemaVersion="3.7.7-ccs-anchors";
    double ipdPx=206;
    Anchor eyeMidAsset{.5,390./720};
    double eyeAxisRad=0;
    CcsPivot pivotHeadCcs{0,-.15,-.82},pivotNeckCcs{0,-1.18,-.62};
    Anchor noseTipCcs{0,-.45*121/206},mouthCenterCcs{0,-121./206},chinBottomCcs{0,-235./206};
    double cheekHalfWidthCcs=1.32,jawHalfWidthCcs=.92;
    bool isTopBleed=false;
    SurfaceEvidenceLevel evidenceStatus=SurfaceEvidenceLevel::LIMITED;
    double yawMaxSafeDeg=28,pitchUpMaxSafeDeg=22,pitchDownMaxSafeDeg=24;
    bool operator==(const CcsAnchorsV1&) const = default;
};
struct CcsSurfaceConfigV1 {
    bool enabled=true;
    double superEllipsePower=2.35,skullDepthRz=.88,noseReliefMax=.11,eyeSocketDepth=-.05;
    double mouthProtrusion=.07,maxHeightGradient=.45,animeEyeDamping=.62,farEyeHeightCompress=.16;
    double noseShadowMaxOpacity=.12,topBleedSkirtIpd=.25;
    struct HairShellOffsets {
        double shadowPatch=.015,hairSide=.055,hairFront=.095,rearHair=-.42;
        bool operator==(const HairShellOffsets&) const = default;
    } hairShellOffsets;
    bool operator==(const CcsSurfaceConfigV1&) const = default;
};
struct Nb3LayeredPackRef : Nb3Registration {
    std::string manifestPath, lipHex;
    uint32_t canvasWidth{}, canvasHeight{};
    std::vector<double> lipSeam, jawSeam;
    double collarTopY{};
    struct Part {
        Anchor pivot{};
        double zBase{};
        bool isTopBleed{};
        std::array<double,4> bounds{};
        std::vector<Anchor> edges;
    };
    std::array<Part,size_t(HeadTexture::Count)> parts;
};
struct HeadRigProjectV1 {
    std::string schemaVersion = "3.7.5-headrig", projectId, title, backgroundHex;
    uint32_t width = 720, height = 720, fps = 60;
    double durationSec = 8;
    std::optional<CcsAnchorsV1> ccsAnchors;
    std::optional<CcsSurfaceConfigV1> ccsSurface;
    std::optional<SkullSurfaceConfigV1> skullSurface;
    std::optional<Nb3LayeredPackRef> layeredPack;
    HeadRigStyleRecipe recipe;
    HeadRigParamState defaultParams;
    HeadRigPendulumConfig pendulum;
    std::array<RgbaImage, size_t(HeadTexture::Count)> customTextures;
    struct Provenance {
        std::string mode, prompt, sourceImageSha256, generatedAt;
    } sourceProvenance;
};

KmResult LoadHeadRigJson(const std::string& json, const std::string& baseDir,
                         HeadRigProjectV1& out, std::string& error);
KmResult LoadHeadRigFile(const std::string& path, HeadRigProjectV1& out, std::string& error);
