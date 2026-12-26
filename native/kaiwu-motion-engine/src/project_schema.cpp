#include "project_schema.hpp"
#include "json_minimal.hpp"
#include <algorithm>
#include <cmath>
#include <filesystem>
#include <fstream>

namespace fs = std::filesystem;
namespace {
using namespace kmjson;
using Object = Value::Object;
const Object emptyObject;

[[noreturn]] void invalid(const std::string& key) {
    throw std::runtime_error("Invalid SceneMotionProjectV1 field: " + key);
}

template<class T> const T& as(const Value& v, const char* key) {
    const T* x = std::get_if<T>(&v.data);
    if (!x) invalid(key);
    return *x;
}
const Object& section(const Object& o, const char* key) {
    auto it = o.find(key);
    return it == o.end() ? emptyObject : as<Object>(it->second,key);
}

template<class T> T field(const Object& o, const char* key, T fallback) {
    auto it = o.find(key);
    return it == o.end() ? fallback : as<T>(it->second, key);
}
std::string str(const Object& o, const char* key, std::string fallback = {}) {
    auto s = field(o, key, fallback);
    if (s.find('\0') != s.npos) invalid(key);
    return s;
}
float num(const Object& o, const char* key, float fallback, double lo = 0, double hi = 1) {
    double n = field<double>(o,key,fallback);
    if (n < lo || n > hi) invalid(key);
    return float(n);
}
uint32_t integer(const Object& o, const char* key, uint32_t fallback, uint32_t lo, uint32_t hi) {
    double n = field<double>(o,key,fallback);
    if (n < lo || n > hi || std::floor(n) != n) invalid(key);
    return uint32_t(n);
}
uint32_t cycles(const Object& o, const char* key, uint32_t fallback) {
    return uint32_t(std::clamp(std::round(field<double>(o,key,fallback)), 1., 16777216.));
}
Bounds bounds(const Object& parent, const char* key, Bounds b) {
    auto& o = section(parent,key);
    b.x = num(o,"x",b.x);
    b.y = num(o,"y",b.y);
    b.width = num(o,"width",b.width);
    b.height = num(o,"height",b.height);
    if (!b.width || !b.height || b.x+b.width > 1.000001f || b.y+b.height > 1.000001f) invalid(key);
    return b;
}
std::string utf8(const fs::path& path) {
    auto bytes = path.u8string();
    return {reinterpret_cast<const char*>(bytes.data()), bytes.size()};
}

void parseSettings(const Object& root, SceneMotionProject& p) {
    if (str(root,"schemaVersion",p.schemaVersion) != p.schemaVersion) invalid("schemaVersion");
    p.projectId = str(root,"projectId");
    p.title = str(root,"title");
    p.width = integer(root,"width",p.width,1,16384);
    p.height = integer(root,"height",p.height,1,16384);
    p.fps = integer(root,"fps",p.fps,1,1000);
    p.durationSec = field(root,"durationSec",p.durationSec);
    if (p.durationSec < .001 || p.durationSec > 86400) invalid("durationSec");
    p.depthSource = str(root,"depthSource",p.depthMapPath.empty() ? "heuristic-auto" : "external-upload");
    if (p.depthSource != "gflow-nano-pro" && p.depthSource != "colab-depth-anything" &&
        p.depthSource != "external-upload" && p.depthSource != "heuristic-auto") invalid("depthSource");
    if (p.depthMapPath.empty()) p.depthSource = "heuristic-auto";

    auto& d = p.depthParallax;
    auto& camera = section(root,"depthParallax");
    d.enabled = field(camera,"enabled",d.enabled);
    d.mouseFollow = field(camera,"mouseFollow",d.mouseFollow);
    d.dofEnabled = field(camera,"dofEnabled",d.dofEnabled);
    d.strength = num(camera,"strength",d.strength);
    d.cameraBreatheAmp = num(camera,"cameraBreatheAmp",d.cameraBreatheAmp);
    d.cameraSwayAmp = num(camera,"cameraSwayAmp",d.cameraSwayAmp);
    d.focusDepth = num(camera,"focusDepth",d.focusDepth);
    d.aperture = num(camera,"aperture",d.aperture,0,16);

    auto& l = p.localDynamics;
    auto& local = section(root,"localDynamics");
    l.windAmplitude = num(local,"windAmplitude",l.windAmplitude);
    l.windFrequency = num(local,"windFrequency",l.windFrequency,0,10000);
    l.windAngleDeg = num(local,"windAngleDeg",l.windAngleDeg,-36000,36000);
    l.windCyclesPerLoop = cycles(local,"windCyclesPerLoop",l.windCyclesPerLoop);
    l.rippleAmplitude = num(local,"rippleAmplitude",l.rippleAmplitude);
    l.rippleCyclesPerLoop = cycles(local,"rippleCyclesPerLoop",l.rippleCyclesPerLoop);
    l.breathAmplitude = num(local,"breathAmplitude",l.breathAmplitude);
    l.breathAnchorX = num(local,"breathAnchorX",l.breathAnchorX);
    l.breathAnchorY = num(local,"breathAnchorY",l.breathAnchorY);
    l.breathCyclesPerLoop = cycles(local,"breathCyclesPerLoop",l.breathCyclesPerLoop);
    l.glowIntensity = num(local,"glowIntensity",l.glowIntensity,0,100);
    l.godRaysIntensity = num(local,"godRaysIntensity",l.godRaysIntensity,0,100);
    l.godRaysOriginX = num(local,"godRaysOriginX",l.godRaysOriginX);
    l.godRaysOriginY = num(local,"godRaysOriginY",l.godRaysOriginY);

    if (auto it = root.find("puppetPins"); it != root.end()) {
        auto& pins = as<Value::Array>(it->second,"puppetPins");
        if (pins.size() > 16) invalid("puppetPins");
        for (auto& value : pins) {
            auto& o = as<Object>(value,"puppetPins[]");
            ProjectPin pin{};
            pin.id = str(o,"id");
            pin.label = str(o,"label");
            auto kind = str(o,"kind");
            if (kind != "fixed" && kind != "sway") invalid("kind");
            pin.kind = kind == "sway";
            pin.x = num(o,"x",.5f);
            pin.y = num(o,"y",.5f);
            pin.radius = num(o,"radius",.22f,.04,.45);
            pin.amp_x = num(o,"ampX",0,-.05,.05);
            pin.amp_y = num(o,"ampY",0,-.05,.05);
            pin.phase_rad = num(o,"phaseRad",0,-1e6f,1e6f);
            pin.cycles_per_loop = cycles(o,"cyclesPerLoop",1);
            p.puppetPins.push_back(std::move(pin));
        }
    }

    auto& e = p.microExpression;
    auto& expr = section(root,"microExpression");
    e.enabled = field(expr,"enabled",e.enabled);
    e.blinkBounds = bounds(expr,"blinkBounds",e.blinkBounds);
    e.mouthBounds = bounds(expr,"mouthBounds",e.mouthBounds);
    e.blinkDepth = num(expr,"blinkDepth",e.blinkDepth);
    e.mouthDepth = num(expr,"mouthDepth",e.mouthDepth);

    auto& s = p.physics;
    const auto& physics = section(root,"physics");
    s.enabled = field(physics,"enabled",s.enabled);
    s.preset = str(physics,"preset",s.preset);
    if (s.preset == "soft") { s.stiffness = 60; s.damping = 11; }
    else if (s.preset == "bouncy") { s.stiffness = 145; s.damping = 6.2f; }
    else if (s.preset != "standard") invalid("physics.preset");
    s.stiffness = num(physics,"stiffness",s.stiffness,20,220);
    s.damping = num(physics,"damping",s.damping,2,28);
    s.pointerInertiaGain = num(physics,"pointerInertiaGain",s.pointerInertiaGain,0,2);
    s.gazeLagSec = num(physics,"gazeLagSec",s.gazeLagSec,.02,.25);
    s.maxDisplacement = num(physics,"maxDisplacement",s.maxDisplacement,.005,.06);

    const auto& eyes = section(root,"eyeKit");
    auto& k = p.eyeKit;
    k.enabled = field(eyes,"enabled",true) && !k.scleraImagePath.empty() &&
        !k.irisImagePath.empty() && !k.upperLashImagePath.empty() && !k.lowerLashImagePath.empty();
    k.bounds = bounds(eyes,"bounds",e.blinkBounds);
    k.depth = num(eyes,"depth",e.blinkDepth);
    k.gazeRangeX = num(eyes,"gazeRangeX",k.gazeRangeX,0,.15);
    k.gazeRangeY = num(eyes,"gazeRangeY",k.gazeRangeY,0,.12);
    k.followPointer = field(eyes,"followPointer",k.followPointer);

    auto& a = p.atmosphere;
    auto& air = section(root,"atmosphere");
    a.particlePreset = str(air,"particlePreset",a.particlePreset);
    if (a.particlePreset != "none" && a.particlePreset != "amber-dust" &&
        a.particlePreset != "jelly-bokeh" && a.particlePreset != "petal-drift" &&
        a.particlePreset != "spark-ember") invalid("particlePreset");
    a.particleCount = integer(air,"particleCount",a.particleCount,0,128);
    a.particleSpeed = num(air,"particleSpeed",a.particleSpeed,0,100);
    a.particleColor = str(air,"particleColor",a.particleColor);
    if (a.particleColor.size() != 7 || a.particleColor[0] != '#' ||
        a.particleColor.find_first_not_of("0123456789abcdefABCDEF",1) != std::string::npos)
        invalid("particleColor");
    a.vignette = num(air,"vignette",a.vignette);
    a.filmGrain = num(air,"filmGrain",a.filmGrain);
    a.chromaticAberration = num(air,"chromaticAberration",a.chromaticAberration);
    a.exposure = num(air,"exposure",a.exposure,0,100);
}

// Convert external depth to the same scalar in all three channels. Ignore transparency.
bool usableDepth(RgbaImage& image) {
    double sum = 0, squares = 0;
    for (size_t i = 0; i < image.rgba.size(); i += 4) {
        auto px = image.rgba.data()+i;
        int luma = (54*px[0]+183*px[1]+19*px[2]+128) >> 8;
        sum += luma;
        squares += luma*luma;
        px[0] = px[1] = px[2] = uint8_t(luma);
        px[3] = 255;
    }
    double n = double(image.width)*image.height;
    return n > 0 && squares/n - (sum/n)*(sum/n) >= 1.;
}

KmResult images(SceneMotionProject& p, std::string& err) {
    auto result = DecodeImageRgba(p.baseImagePath,p.base,err);
    if (result != KM_OK) return result;
    auto w = p.base.width, h = p.base.height;
    if (p.depthMapPath.empty()) {
        p.depth = {w,h,GenerateHeuristicDepthRgba(p.base.rgba.data(),w,h)};
    } else {
        if (DecodeImageRgba(p.depthMapPath,p.depth,err) != KM_OK) return KM_ERR_INVALID_DEPTH_MAP;
        if (!usableDepth(p.depth)) { err = "Depth variance below 1"; return KM_ERR_INVALID_DEPTH_MAP; }
        if (p.depth.width != w || p.depth.height != h) {
            if (ResizeImageRgba(p.depth,w,h,err) != KM_OK) return KM_ERR_INVALID_DEPTH_MAP;
            if (!usableDepth(p.depth)) { err = "Flat resampled depth"; return KM_ERR_INVALID_DEPTH_MAP; }
        }
    }
    if (p.maskMapPath.empty()) p.mask = {w,h,std::vector<uint8_t>(p.base.rgba.size())};
    else {
        result = DecodeImageRgba(p.maskMapPath,p.mask,err);
        if (result != KM_OK) return result;
        result = ResizeImageRgba(p.mask,w,h,err);
        if (result != KM_OK) return result;
    }
    auto& e = p.microExpression;
    if (!e.blinkImagePath.empty()) {
        result = DecodeImageRgba(e.blinkImagePath,p.blink,err);
        if (result != KM_OK) return result;
    }
    auto& k = p.eyeKit;
    if (k.enabled) {
        for (auto [path, image] : {std::pair{&k.scleraImagePath,&p.sclera},
                                   std::pair{&k.irisImagePath,&p.iris},
                                   std::pair{&k.upperLashImagePath,&p.upperLash},
                                   std::pair{&k.lowerLashImagePath,&p.lowerLash}}) {
            result = DecodeImageRgba(*path,*image,err);
            if (result != KM_OK) return result;
        }
    }
    if (!e.mouthImagePath.empty()) return DecodeImageRgba(e.mouthImagePath,p.mouth,err);
    return KM_OK;
}
} // namespace

bool ValidPin(const KmPuppetPin& pin) {
    return pin.kind <= 1 && pin.x >= 0 && pin.x <= 1 && pin.y >= 0 && pin.y <= 1 &&
        pin.radius >= .04f && pin.radius <= .45f && std::abs(pin.amp_x) <= .05f &&
        std::abs(pin.amp_y) <= .05f && std::isfinite(pin.phase_rad);
}

KmResult LoadProjectJson(const std::string& json, const std::string& baseDir,
                         SceneMotionProject& out, std::string& err) {
    err.clear();
    SceneMotionProject p;
    try {
        auto doc = kmjson::Parser(json).parse();
        auto& root = as<Object>(doc,"root");
        auto& expr = section(root,"microExpression");
        p.baseImagePath = str(root,"baseImagePath");
        p.depthMapPath = str(root,"depthMapPath");
        p.maskMapPath = str(root,"maskMapPath");
        p.microExpression.blinkImagePath = str(expr,"blinkImagePath");
        p.microExpression.mouthImagePath = str(expr,"mouthImagePath");
        const auto& eyes = section(root,"eyeKit");
        auto& k = p.eyeKit;
        k.scleraImagePath = str(eyes,"scleraImagePath");
        k.irisImagePath = str(eyes,"irisImagePath");
        k.upperLashImagePath = str(eyes,"upperLashImagePath");
        k.lowerLashImagePath = str(eyes,"lowerLashImagePath");
        for (auto path : {&k.scleraImagePath,&k.irisImagePath,&k.upperLashImagePath,&k.lowerLashImagePath,
                          &p.baseImagePath,&p.depthMapPath,&p.maskMapPath,
                          &p.microExpression.blinkImagePath,&p.microExpression.mouthImagePath}) {
            if (IsExternalUrl(*path) || IsExternalUrl(baseDir)) {
                err = "External image URL";
                return KM_ERR_EXTERNAL_URL;
            }
            if (!path->empty()) {
                auto dir = WidePath(baseDir);
                if (dir.empty() && !baseDir.empty()) invalid("base directory");
                *path = utf8((fs::path(dir)/WidePath(*path)).lexically_normal());
            }
        }
        if (p.baseImagePath.empty()) { err = "Missing baseImagePath"; return KM_ERR_FILE_NOT_FOUND; }
        parseSettings(root,p);
    } catch (const std::runtime_error& e) {
        err = e.what();
        return KM_ERR_INVALID_JSON;
    }
    auto result = images(p,err);
    if (result == KM_OK) out = std::move(p);
    return result;
}

KmResult LoadProjectFile(const std::string& path, SceneMotionProject& out, std::string& err) {
    if (IsExternalUrl(path)) { err = "External project URL"; return KM_ERR_EXTERNAL_URL; }
    fs::path file(WidePath(path));
    std::ifstream stream(file,std::ios::binary);
    if (!stream) { err = "Cannot open project: " + path; return KM_ERR_FILE_NOT_FOUND; }
    std::string json(std::istreambuf_iterator<char>(stream), {});
    if (stream.bad()) { err = "Cannot read project: " + path; return KM_ERR_IO_FAILED; }
    return LoadProjectJson(json,utf8(file.parent_path()),out,err);
}
