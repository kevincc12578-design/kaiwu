#include "kaiwu_motion.h" // SceneMotion checks still exercise the DLL through ABI v1.
#include "headrig_mesh.hpp"
#include "ccs_surface.hpp"
#include "win32_pet_host.hpp"
#include <bit>
#include <set>
#include <windows.h>
#include <wincodec.h>
#include <wrl/client.h>
#include <algorithm>
#include <array>
#include <cmath>
#include <filesystem>
#include <format>
#include <fstream>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <vector>

namespace {
namespace fs = std::filesystem;
using Microsoft::WRL::ComPtr;
using Engine = std::unique_ptr<KmEngine, decltype(&km_engine_destroy)>;
using Pixels = std::vector<uint8_t>;
constexpr UINT W = 1280, H = 720; // Wave 0 cherry-kiss fixture
constexpr UINT stride = W * 4;

std::string Path(const fs::path& path) {
    auto s = path.generic_u8string();
    return {reinterpret_cast<const char*>(s.data()), s.size()};
}

void Require(bool pass, const std::string& message) {
    if (!pass) throw std::runtime_error(message);
}

void Expect(KmResult actual, KmResult wanted, const char* label, KmEngine* engine = nullptr) {
    if (actual == wanted) return;
    auto detail = engine ? km_engine_get_last_error(engine) : nullptr;
    throw std::runtime_error(std::format("{} returned {}, expected {}. {}",
        label, int(actual), int(wanted), detail ? detail : ""));
}

struct Scratch {
    fs::path dir = fs::temp_directory_path() /
        std::format(L"kw37-motion-test-{}-{}", GetCurrentProcessId(), GetTickCount64());
    Scratch() { Require(fs::create_directory(dir), "cannot create test directory"); }
    ~Scratch() {
        std::error_code ec;
        for (auto name : {"noise.png", "black.bmp", "depth.png", "base.png", "sheet.png", "headrig-sheet.png",
                          "face.png", "sclera.png", "iris.png", "body.png", "bangs.png"})
            fs::remove(dir / name, ec);
        fs::remove(dir, ec);
    }
};

Engine Create(bool warp) {
    KmCreateDesc desc{KM_ABI_VERSION, uint32_t(warp), W, H};
    KmEngine* raw{};
    KmResult result = km_engine_create(&desc, &raw);
    Engine engine(raw, km_engine_destroy);
    Expect(result, KM_OK, "create");
    Require(raw != nullptr, "create returned null");
    return engine;
}

struct Frame {
    Pixels pixels = Pixels(stride * H);
    KmFrameTelemetry tel{};
    Frame(KmEngine* engine, double time, float x = 0) {
        Expect(km_engine_render_rgba(engine, time, x, 0, pixels.data(), stride, &tel),
               KM_OK, "render", engine);
        Require(tel.width == W && tel.height == H, "unexpected frame size");
    }

    uint64_t hash() const {
        uint64_t value = 14695981039346656037ULL;
        for (uint8_t byte : pixels) value = (value ^ byte) * 1099511628211ULL;
        return value;
    }
};

// 8-bit RGB units; alpha is constant and would dilute the measured change.
double Difference(const Frame& a, const Frame& b) {
    uint64_t sum = 0;
    for (size_t i = 0; i < a.pixels.size(); i += 4)
        for (size_t c = i; c < i + 3; ++c) sum += std::abs(int(a.pixels[c]) - int(b.pixels[c]));
    return double(sum) / (W * H * 3);
}

Pixels ReadPng(const fs::path& png, UINT width, UINT height) {
    ComPtr<IWICImagingFactory> factory;
    ComPtr<IWICBitmapDecoder> decoder;
    ComPtr<IWICBitmapFrameDecode> frame;
    ComPtr<IWICFormatConverter> converter;
    GUID container{};
    UINT w{}, h{};
    Require(SUCCEEDED(CoCreateInstance(CLSID_WICImagingFactory, nullptr, CLSCTX_INPROC_SERVER,
                  IID_PPV_ARGS(factory.GetAddressOf()))) &&
            SUCCEEDED(factory->CreateDecoderFromFilename(png.c_str(), nullptr, GENERIC_READ,
                  WICDecodeMetadataCacheOnLoad, &decoder)) &&
            SUCCEEDED(decoder->GetContainerFormat(&container)) && container == GUID_ContainerFormatPng &&
            SUCCEEDED(decoder->GetFrame(0, &frame)) && SUCCEEDED(frame->GetSize(&w, &h)) &&
            w == width && h == height && SUCCEEDED(factory->CreateFormatConverter(&converter)) &&
            SUCCEEDED(converter->Initialize(frame.Get(), GUID_WICPixelFormat32bppRGBA,
                WICBitmapDitherTypeNone, nullptr, 0, WICBitmapPaletteTypeCustom)), "invalid PNG or unexpected size");
    Pixels data(w*h*4);
    Require(SUCCEEDED(converter->CopyPixels(nullptr, w*4, w*h*4, data.data())), "PNG read failed");
    return data;
}

double DepthDeviation(const fs::path& png) {
    auto data = ReadPng(png,W,H);
    double sum = 0, squares = 0;
    for (size_t i = 0; i < data.size(); i += 4) {
        Require(data[i] == data[i+1] && data[i] == data[i+2], "depth PNG must be grayscale");
        sum += data[i];
        squares += data[i] * data[i];
    }
    double mean = sum / (W * H);
    return std::sqrt(squares / (W * H) - mean * mean);
}

void BlackBitmap(const fs::path& file) {
    // 1280 x 720 24-bit DIB, rows already aligned to four bytes.
    BITMAPINFOHEADER dib{};
    dib.biSize = sizeof(dib);
    dib.biWidth = W;
    dib.biHeight = H;
    dib.biPlanes = 1;
    dib.biBitCount = 24;
    dib.biSizeImage = W * H * 3;
    BITMAPFILEHEADER header{};
    header.bfType = 0x4d42;
    header.bfOffBits = sizeof(header) + sizeof(dib);
    header.bfSize = header.bfOffBits + dib.biSizeImage;
    std::ofstream out(file, std::ios::binary);
    out.exceptions(std::ios::badbit | std::ios::failbit);
    out.write(reinterpret_cast<const char*>(&header), sizeof(header));
    out.write(reinterpret_cast<const char*>(&dib), sizeof(dib));
    out.write(std::string(dib.biSizeImage, '\0').data(), dib.biSizeImage);
    out.close();
}

void NegativeCases(KmEngine* engine, const fs::path& dir, const fs::path& base) {
    std::string root = Path(dir);
    auto load = [&](const char* source) {
        return km_engine_load_project_json(engine, source, root.c_str());
    };
    Expect(load("{bad"), KM_ERR_INVALID_JSON, "broken JSON");
    Expect(km_engine_load_project_file(engine, Path(dir / "missing.json").c_str()),
           KM_ERR_FILE_NOT_FOUND, "missing file");
    std::ofstream(dir / "noise.png", std::ios::binary).write("\x93\xfe\x22\x00\x81\x71", 6);
    Expect(load(R"({"baseImagePath":"noise.png"})"), KM_ERR_INVALID_IMAGE, "invalid image");
    fs::copy_file(base, dir / "base.png");
    BlackBitmap(dir / "black.bmp");
    Expect(load(R"({"baseImagePath":"base.png","depthMapPath":"black.bmp"})"),
           KM_ERR_INVALID_DEPTH_MAP, "flat depth");
    Expect(load(R"({"baseImagePath":"base.png","depthMapPath":"noise.png"})"),
           KM_ERR_INVALID_DEPTH_MAP, "corrupt depth");
    Expect(load(R"({"baseImagePath":"https://example.invalid/test.png"})"),
           KM_ERR_EXTERNAL_URL, "remote URL");
    Expect(load(R"({"baseImagePath":"base.png","eyeKit":{"irisImagePath":"https://example.invalid/x"}})"),
           KM_ERR_EXTERNAL_URL, "remote iris");
    Expect(load(R"({"baseImagePath":"base.png","physics":{"preset":"unknown"}})"),
           KM_ERR_INVALID_JSON, "invalid preset");
    Expect(load(R"({"baseImagePath":"base.png","physics":{"gazeLagSec":0}})"),
           KM_ERR_INVALID_JSON, "invalid lag");
    Expect(load(R"({"baseImagePath":"base.png","eyeKit":{"gazeRangeX":0.16}})"),
           KM_ERR_INVALID_JSON, "invalid gaze range");
    KmCreateDesc invalid{999, 0, W, H};
    KmEngine* handle{};
    auto status = km_engine_create(&invalid, &handle);
    Engine guard(handle, km_engine_destroy);
    Expect(status, KM_ERR_INVALID_ARG, "ABI version 999");
    Require(!handle, "invalid ABI allocated an engine");
}

std::array<float,3> Physics(KmEngine* engine, const Frame& first, const fs::path& dir) {
    KmPhysicsState s{};
    auto step = [&](float x) {
        Expect(km_engine_step_physics(engine,1./60,x,0,&s),KM_OK,"step",engine);
        Require(std::abs(s.impulse_x)<=.028f && s.impulse_y==0,"spring outside bounds");
    };
    step(-.8f);
    Require(std::abs(s.gaze_x+.8*(1-std::exp(-1./60/.075)))<1e-6,"gaze lag");
    step(.8f);
    std::array<float,3> samples{};
    for (int i=1; i<=120; ++i) {
        step(0);
        if (i==3) samples[0] = s.impulse_x;
        if (i==9) samples[1] = s.impulse_x;
        if (i==18) samples[2] = s.impulse_x;
    }
    Require(samples[0]>samples[1] && samples[1]>0 && samples[2]<0 &&
            std::abs(samples[2])<samples[1] && std::abs(s.impulse_x)<.001f,"failed stop/decay");
    Expect(km_engine_reset_physics(engine),KM_OK,"reset");
    step(-.8f);
    step(.8f);
    for (int i=0; i<9; ++i) step(.8f);
    Frame moving(engine,0);
    Require(std::abs(s.impulse_x)>.005f && Difference(moving,first)>.1,"no visible sway");
    auto path = Path(dir/"sheet.png");
    Expect(km_engine_export_audit_sheet(engine,"bad",path.c_str()),KM_ERR_INVALID_ARG,"invalid mode");
    Expect(km_engine_export_audit_sheet(engine,"all",path.c_str()),KM_OK,"sheet",engine);
    ReadPng(dir/"sheet.png",1600,900);
    Require(Frame(engine,0).pixels==moving.pixels,"sheet changed live state");
    // Compare the same pose, parallax and gaze with and without both modes.
    const Frame deformed(engine,0,s.gaze_x);
    Expect(km_engine_reset_physics(engine),KM_OK,"reset");
    const Frame rigid(engine,0,s.gaze_x);
    Require(Difference(deformed,rigid)>.5,"spring not visible without gaze change");
    for (UINT y=0; y<H; ++y) for (UINT x=0; x<W; ++x) {
        const bool edge = x<4 || x>=W-4 || y<4 || y>=H-4;
        const bool face = x>=465 && x<807 && y>=180 && y<410;
        const bool crown = x>=436 && x<830 && y<60;
        if (!edge && !face && !crown) continue;
        auto i = (y*W+x)*4;
        for (UINT j=i; j<i+3; ++j)
            Require(deformed.pixels[j]==rigid.pixels[j],
                    edge ? "spring moved border" : crown ? "spring moved roots" : "spring moved face");
    }
    Require(Frame(engine,0).pixels==first.pixels,"reset did not restore stateless rendering");
    return samples;
}

void Presets(KmEngine* engine, const fs::path& assets) {
    auto sample = [&](const std::string& extension) {
        auto json = R"({"baseImagePath":"eye-sclera.png")" + extension + "}";
        Expect(km_engine_load_project_json(engine,json.c_str(),Path(assets).c_str()),KM_OK,"physics preset",engine);
        KmPhysicsState s{};
        Expect(km_engine_step_physics(engine,1./60,0,0,&s),KM_OK,"first step");
        Require(!s.gaze_x && !s.pointer_x && !s.vel_x && !s.impulse_x,"project retained spring state");
        Expect(km_engine_step_physics(engine,1./60,.3f,0,&s),KM_OK,"preset step");
        return s;
    };
    auto legacy = sample("");
    auto standard = sample(R"(,"physics":{"preset":"standard"})");
    auto soft = sample(R"(,"physics":{"preset":"soft"})");
    auto bouncy = sample(R"(,"physics":{"preset":"bouncy"})");
    auto off = sample(R"(,"physics":{"enabled":false})");
    Require(legacy.vel_x==standard.vel_x && soft.vel_x<standard.vel_x && standard.vel_x<bouncy.vel_x,
            "invalid physics preset defaults");
    Require(!off.impulse_x && !off.vel_x && off.pointer_x==.3f,"disabled physics");
}

int Gaze(KmEngine* engine, const fs::path& assets) {
    // No parallax, sway, mask or particles. Only iris texture coordinates vary.
    auto json = R"({
        "baseImagePath":"cherry-kiss-master.png",
        "depthParallax":{"enabled":false,"cameraSwayAmp":0},
        "eyeKit":{"bounds":{"x":0.34375,"y":0.211111,"width":0.314844,"height":0.218056},
            "scleraImagePath":"eye-sclera.png","irisImagePath":"eye-iris.png",
            "upperLashImagePath":"eye-upper-lash.png","lowerLashImagePath":"eye-lower-lash.png"},
        "atmosphere":{"particleCount":0}
    })";
    Expect(km_engine_load_project_json(engine,json,Path(assets).c_str()),KM_OK,"gaze fixture",engine);
    auto sclera = ReadPng(assets/"eye-sclera.png",403,157);
    Frame left(engine,0,-.9f), mid(engine,0), right(engine,0,.9f);
    std::array<uint64_t,3> hashes{};
    int inside = 0, outsideMax = 0;
    for (int y=0; y<int(H); ++y) for (int x=0; x<int(W); ++x) {
        // Reconstruct the bilinear footprint of tSclera in the t=0 camera.
        int u = int(std::floor(((.5+((x+.5)/W-.5)/1.045-.34375)/.314844)*403-.5));
        int v = int(std::floor(((.5+((y+.5)/H-.5)/1.045-.211111)/.218056)*157-.5));
        bool aperture = false;
        for (int j=v; j<=v+1; ++j) for (int i=u; i<=u+1; ++i)
            if (i>=0 && i<403 && j>=0 && j<157 && sclera[(403*j+i)*4+3]) aperture = true;
        size_t pos = (y*W+x)*4;
        if (aperture) {
            ++inside;
            size_t k=0;
            for (auto frame : {&left,&mid,&right}) {
                for (int c=0; c<3; ++c) hashes[k]=(hashes[k]^frame->pixels[pos+c])*1099511628211ULL;
                ++k;
            }
        } else {
            for (int c=0; c<3; ++c) {
                int center = mid.pixels[pos+c];
                outsideMax = std::max({outsideMax,std::abs(left.pixels[pos+c]-center),
                                       std::abs(right.pixels[pos+c]-center)});
            }
        }
    }
    Require(inside>1000 && hashes[0]!=hashes[1] && hashes[1]!=hashes[2] &&
            hashes[0]!=hashes[2],"left/center/right gaze not distinct");
    Require(outsideMax==0,std::format("iris escaped sclera by {}/255",outsideMax));
    return outsideMax;
}

constexpr char HeadFixture[] = R"json({
    "schemaVersion":"3.7.5-headrig","projectId":"engine-test","title":"HeadRig",
    "width":720,"height":720,"fps":60,"durationSec":8,"backgroundHex":"#E1E3F3",
    "recipe":{
        "seed":23,"presetId":"bald-studio","skinBaseHex":"#FFF4EE","skinShadowHex":"#E7A8A8",
        "blushHex":"#FF9DB2","blushOpacity":0.6,"irisPrimaryHex":"#8E74D8","irisSecondaryHex":"#DFC8FF",
        "pupilStyle":"round","lashHex":"#52516F","browHex":"#8F93A8","browThickness":1,
        "lipHex":"#B35466","mouthInnerHex":"#9D3B46","fangsEnabled":true,
        "earringStyle":"silver-drop","earringHex":"#6E7385","earringSide":"right",
        "hairStyle":"bald","hairHex":"#70687D","chinSharpness":0.5,"eyeScale":1
    },
    "defaultParams":{
        "angleX":0,"angleY":0,"angleZ":0,"eyeLOpen":0.85,"eyeROpen":0.85,"eyeLSmile":0,
        "eyeRSmile":0,"eyeBallX":0,"eyeBallY":0,"browLY":0,"browRY":0,"browLAngle":0,"browRAngle":0,
        "mouthOpen":0,"mouthForm":0,"mouthSkew":0
    },
    "pendulum":{
        "enabled":true,"gravityGain":1,"stiffness":38,"damping":4.6,"headAccelGain":1.15,
        "maxAngleRad":0.68,"irisJellyStiffness":150,"irisJellyDamping":9.5,"irisJellyGain":0.12
    }
})json";

double PendulumChecks() {
    // Seven-frame samples from createHeadRigPendulumSolver, in schema order.
    struct Reference { int hz; std::array<double,8> state; };
    constexpr Reference samples[]{
        {30,{.415209711,3.52786660,-.0212161448,.00362550258,.679241240,-.0318932869,-.00169731129,-.0443224944}},
        {60,{.0793537050,6.63124466,-.0388783589,-.0114063239,-.117814921,.343421042,-.00680644391,-.0709507912}},
        {90,{-.00674089231,6.17988682,-.0254868083,-.0233088899,-.670039773,.270154119,-.00890246406,-.0751080364}},
        {120,{-.0258124378,5.72595930,-.0162895527,-.0265671667,-.889838398,.0802924484,-.00914005004,-.0730293617}},
        {144,{-.0283828396,5.46282434,-.0117428107,-.0266656857,-.972167730,-.0633985475,-.00877365097,-.0701302215}}
    };
    double maxError = 0;
    for (const auto& [hz,reference] : samples) {
        GravityPendulumSolver solver;
        HeadRigParamState p;
        HeadRigPendulumConfig cfg;
        HeadRigPendulumState state{};
        auto step = [&] { state = solver.Step(1./hz,p,cfg); };
        for (int i=0; i<7; ++i) {
            p.angleX = i<3 ? -.73 : .56;
            p.angleZ = i<5 ? .9 : -.08;
            p.eyeLOpen = i<2 ? .38 : .82;
            p.eyeROpen = i<5 ? .1 : .94;
            step();
        }
        auto result = std::bit_cast<std::array<float,8>>(state);
        for (size_t j=0; j<result.size(); ++j)
            maxError = std::max(maxError,std::abs(double(result[j])-float(reference[j])));
        p = {};
        for (double z : {-1.,1.}) {
            solver.Reset();
            p.angleZ = z;
            for (int i=0; i<hz*2; ++i) step();
            Require(std::abs(z*22+state.earringAngleRad*180./std::numbers::pi)<.5,"earring not vertical");
        }
        solver.Reset();
        p = {};
        p.angleX = -.8;
        for (int i=0; i<hz*2; ++i) step();
        p.angleX = .8;
        int beats = 0;
        double previous = 0, velocity = 0, peak = 1;
        for (int i=0; i<2*hz; ++i) {
            step();
            double angle = state.earringAngleRad;
            if (state.earringVelRad*velocity<0 && std::abs(previous)>std::numbers::pi/180) {
                Require(previous*peak>0 && std::abs(previous)<std::abs(peak),"undamped swing");
                ++beats;
                peak = -previous;
            }
            previous = angle;
            velocity = state.earringVelRad;
            if (2*i>=3*hz) Require(std::abs(angle)<std::numbers::pi/360,"stop took longer than 1.5 s");
        }
        Require(beats>=2 && beats<=3,"expected two or three visible alternating swings");
    }
    Require(maxError<1e-6,"HeadRig solver drifted from TypeScript");
    return maxError;
}

// Measure the submitted stencil geometry, independently of the projection functions.
std::array<double,2> PitchChecks(const HeadRigProjectV1& project) {
    auto depth=[&](double pitch) {
        headrig::Mesh m;
        auto p=project.defaultParams;
        p.angleY=pitch/30;
        m.Build(project,p,{},720,720,headrig::Pass::Color);
        double chin=-1e9,top=1e9,bottom=-1e9;
        for (const auto& b:m.batches) if (b.stencil==headrig::Stencil::Write)
            for (size_t i=b.start;i<b.start+b.count;i++) {
                double y=m.vertices[i].y;
                if (b.ref==4) chin=std::max(chin,y);
                if (b.ref==1 || b.ref==2) {
                    top=std::min(top,y);
                    bottom=std::max(bottom,y);
                }
            }
        Require(chin>bottom && bottom>top,"missing pitch landmarks");
        return chin-(top+bottom)/2;
    };
    double up=depth(23),front=depth(0),stretch=up/depth(-23),ratio=up/front;
    Require(stretch>=.78 && stretch<=1.15 && ratio<=1.05 && depth(30)<=front,"pitch chin stretch");
    return {stretch,ratio};
}

// The dual Vitest harness supplies the offline WebGL2 PNG and exact input of
// every pose. No reference colours or coordinates are derived from D3D11.
int CompareWebGL(const fs::path& dir) {
    using namespace headrig;
    std::unique_ptr<Renderer> renderer;
    HeadRigProjectV1 project;
    double worst=0,total=0;
    std::string error;
    for (int i=0;i<50;i++) {
        HeadRigProjectV1 input;
        Expect(LoadHeadRigFile(Path(dir/std::format("{}.json",i)),input,error),KM_OK,"WebGL pose");
        const auto p=input.defaultParams;
        if (!renderer || input.projectId!=project.projectId) {
            renderer.reset();
            project=std::move(input);
            renderer=std::make_unique<Renderer>(project,false);
        }
        Pixels actual;
        renderer->Render(p,Snapshot(p,project.pendulum,false),actual);
        auto expected=ReadPng(dir/std::format("{}.png",i),720,720);
        Require(renderer->Telemetry().is_hardware_gpu && actual.size()==expected.size(),"D3D11 parity target");
        uint64_t sum=0;
        for (size_t j=0;j<actual.size();j+=4) for (int c=0;c<3;c++)
            sum+=std::abs(int(actual[j+c])-expected[j+c]);
        double mad=sum/(720.*720*3);
        Require(mad<.5,std::format("pose {} RGB MAD {}/255",i,mad));
        worst=std::max(worst,mad);
        total+=mad;
    }
    std::cout<<std::format(R"({{"poses":50,"maxMad8":{},"meanMad8":{}}})",worst,total/50)<<'\n';
    return 0;
}

void CcsSchemaChecks() {
    using namespace headrig;
    std::string error;
    HeadRigProjectV1 model;
    auto json=std::string(HeadFixture);
    Expect(LoadHeadRigJson(json,"",model,error),KM_OK,"legacy registration");
    Require(!model.ccsAnchors && !model.ccsSurface,"missing optional CCS fields");
    json.insert(json.rfind('}'),R"json(,
        "ccsAnchors":{"schemaVersion":"3.7.7-ccs-anchors","ipdPx":191,"eyeMidAsset":[0.51,0.52],
        "eyeAxisRad":0.13,"pivotHeadCcs":[0.02,-0.2,-0.73],"pivotNeckCcs":[0.04,-1.1,-0.57],
        "noseTipCcs":[0.01,-0.32],"mouthCenterCcs":[0.03,-0.61],"chinBottomCcs":[0.02,-1.17],
        "cheekHalfWidthCcs":1.24,"jawHalfWidthCcs":0.84,"isTopBleed":true,"evidenceStatus":"VERIFIED",
        "yawMaxSafeDeg":26,"pitchUpMaxSafeDeg":20,"pitchDownMaxSafeDeg":21},
        "ccsSurface":{"enabled":true,"superEllipsePower":2.5,"skullDepthRz":0.78,"noseReliefMax":0.09,
        "eyeSocketDepth":-0.04,"mouthProtrusion":0.06,"maxHeightGradient":0.4,"animeEyeDamping":0.64,
        "farEyeHeightCompress":0.19,"noseShadowMaxOpacity":0.13,"topBleedSkirtIpd":0.31,
        "hairShellOffsets":{"shadowPatch":0.02,"hairSide":0.07,"hairFront":0.1,"rearHair":-0.5}})json");
    Expect(LoadHeadRigJson(json,"",model,error),KM_OK,"complete CCS registration");
    const auto& a=model.ccsAnchors.value();
    const auto& cfg=model.ccsSurface.value();
    Require(a.ipdPx==191 && a.eyeAxisRad==.13 && a.evidenceStatus==SurfaceEvidenceLevel::VERIFIED &&
        cfg.hairShellOffsets.rearHair==-.5 && cfg.noseShadowMaxOpacity==.13,"CCS registration lost");
    Mesh mesh;
    auto pose=model.defaultParams;
    pose.angleX=.6; pose.angleY=.25;
    mesh.Build(model,pose,{},720,720,Pass::Color);
    const auto original=mesh.vertices;
    auto change=cfg;
    change.noseReliefMax=0;
    model.ccsSurface=change;
    mesh.Build(model,pose,{},720,720,Pass::Color);
    Require(mesh.vertices.size()==original.size() &&
        !std::equal(original.begin(),original.end(),mesh.vertices.begin(),[](auto u,auto v){
            return u.x==v.x && u.y==v.y;
        }),"CCS height cache reused after change");
    auto reject=[&](std::string from,std::string to) {
        auto bad=json;
        bad.replace(bad.find(from),from.size(),to);
        Expect(LoadHeadRigJson(bad,"",model,error),KM_ERR_INVALID_JSON,"invalid CCS registration");
    };
    reject("3.7.7-ccs-anchors","3.7.6-nb3-pack");
    reject("191","0"); reject("0.51,0.52","1.2,0.52"); reject("VERIFIED","verified");
    reject("0.02,-0.2,-0.73","0.02,-0.2"); reject("2.5","2.61");
    reject("0.4,\"animeEyeDamping","0.46,\"animeEyeDamping");
    reject("0.13,\"topBleedSkirtIpd","0.15,\"topBleedSkirtIpd");
    reject("0.64","0.69"); reject("0.19","0.23"); reject("-0.5}","0.5}");
    reject("yawMaxSafeDeg","yawMaxDeg"); reject("26,","29,");
}

// Emit samples from the actual submitted stencil triangles for TS comparison.
int CcsChecks(bool dump) {
    using namespace headrig;
    HeadRigProjectV1 model;
    std::string error;
    Expect(LoadHeadRigJson(std::string(HeadFixture),"",model,error),KM_OK,"CCS fixture");
    Mesh mesh;
    double prior[2]={},prevHeight[2]={};
    if (dump) std::cout<<"[";
    for(int j=-70;j<=70;j++) {
        auto p=model.defaultParams;
        p.angleX=j/70.;
        CcsSurface ccs(j*.5);
        for(int a=-10;a<=10;++a) for(int b=-12;b<=10;++b) {
            const double x=a*.1,y=b*.1,h=1e-5;
            auto q=ccs.project(x,y),r=ccs.project(x+h,y),s=ccs.project(x,y+h);
            if (!j) Require(q[0]==x && q[1]==y,"nonzero CCS rest displacement");
            double xx=(r[0]-q[0])/h,xy=(s[0]-q[0])/h,yx=(r[1]-q[1])/h,yy=(s[1]-q[1])/h;
            double det=xx*yy-xy*yx,trace=xx*xx+xy*xy+yx*yx+yy*yy;
            Require(det>0 && trace/det<=2.2+1/2.2,"CCS condition number or fold");
        }
        mesh.Build(model,p,{},720,720,Pass::Color);
        unsigned ref=j<0?1:2;
        double lo=1e9,hi=-1e9,top=1e9,bottom=-1e9;
        if (dump) std::cout<<(j==-70?"[":",[");
        for(const auto& batch:mesh.batches) if(batch.stencil==Stencil::Write && batch.ref==ref) {
            for(size_t i=0;i<batch.count;++i) {
                const auto& v=mesh.vertices[batch.start+i];
                lo=std::min(lo,double(v.x)); hi=std::max(hi,double(v.x));
                top=std::min(top,double(v.y)); bottom=std::max(bottom,double(v.y));
                if(dump && i%6<2) std::cout<<std::format("{},{},",v.x/206.,v.y/206.);
            }
            if(dump) {
                const auto& a=mesh.vertices[batch.start+batch.count-2];
                const auto& b=mesh.vertices[batch.start+batch.count-1];
                std::cout<<std::format("{},{},{},{}",a.x/206.,a.y/206.,b.x/206.,b.y/206.);
            }
        }
        if(dump) std::cout<<"]";
        Require(hi>lo && bottom>top,"missing CCS eye aperture");
        if(j>0 || (j<0 && j>-70)) {
            const int side=j<0?0:1;
            Require((prior[side]-(hi-lo))*j>0 && (prevHeight[side]-(bottom-top))*j>0,"CCS eye plateau");
        }
        prior[j<0?0:1]=hi-lo; prevHeight[j<0?0:1]=bottom-top;
    }
    if (dump) std::cout<<"]\n";
    return 0;
}

int CcsSheet(const fs::path& web,const fs::path& file) {
    using namespace headrig;
    HeadRigProjectV1 project;
    std::string error;
    Expect(LoadHeadRigFile(Path(file),project,error),KM_OK,"CCS sheet project");
    Scratch scratch;
    Renderer renderer(project,false,true);
    Require(renderer.Telemetry().is_hardware_gpu,"CCS sheet requires D3D11 hardware");
    renderer.AuditSheet(Path(scratch.dir/"native.png"));
    const auto native=ReadPng(scratch.dir/"native.png",1600,900),browser=ReadPng(web,1600,900);
    std::cout<<"[";
    for(int i=0;i<12;i++) {
        uint64_t sum=0;
        for(int y=27;y<299;++y) for(int x=1;x<399;++x) {
            int offset=4*((300*(i/4)+y)*1600+400*(i%4)+x);
            for(int c=0;c<3;++c) sum+=std::abs(int(browser[offset+c])-native[offset+c]);
        }
        double mad=sum/(398.*272*3);
        std::cout<<(i?",":"")<<mad;
        Require(mad<1,std::format("CCS panel {} RGB MAD {}/255",i,mad));
    }
    std::cout<<"]\n";
    return 0;
}

std::string HeadRigChecks(const fs::path& dir) {
    CcsSchemaChecks();
    CcsChecks(false);
    using namespace headrig;
    static_assert(KM_ABI_VERSION==1);
    double solverError = PendulumChecks();
    HeadRigProjectV1 project;
    std::string error;
    auto load = [&](const std::string& extra) {
        auto json = std::string(HeadFixture);
        json.insert(json.rfind('}'),extra);
        return LoadHeadRigJson(json,Path(dir),project,error);
    };
    Expect(load(R"(,"customTextures":{"irisLeftPath":"hTTps://example.invalid/a.png"})"),
           KM_ERR_EXTERNAL_URL,"external HeadRig texture");
    Expect(load(R"(,"customTextures":{"hairBackDataUri":"http:\u002f\u002fexample.invalid"})"),
           KM_ERR_EXTERNAL_URL,"escaped texture URL");
    Expect(load(R"(,"customTextures":{"hairBackPath":"../bad.png"})"),KM_ERR_INVALID_JSON,"path traversal");
    Expect(load(R"(,"customTextures":{"irisRightPath":"noise.png"})"),KM_ERR_INVALID_IMAGE,"corrupt iris");
    Expect(load(R"(,"customTextures":{"irisLeftPath":"black.bmp"})"),KM_OK,"relative iris");
    Require(project.customTextures[size_t(HeadTexture::IrisL)].valid(),"missing iris bytes");
    {
        Renderer warp(project,true);
        Pixels image;
        warp.Render(project.defaultParams,{},image);
        Require(!warp.Telemetry().is_hardware_gpu,"HeadRig WARP reported hardware");
        const size_t left = (392*720+257)*4, right = (392*720+463)*4;
        Require(image[left]==0 && image[left+1]==0 && image[left+2]==0 && image[right]!=0,
                "custom iris not applied to left eye only");
    }
    // Registered, full-canvas PNGs. The iris extends beyond the sclera and
    // behind a transparent notch, exercising alpha discard before stencil.
    auto layer=[&](const char* file,int l,int t,int r,int b,std::array<uint8_t,4> color) {
        Pixels buf(144*144*4);
        for (int y=t;y<b;y++) for (int x=l;x<r;x++) {
            if (std::string_view(file)=="sclera.png" && x<48 && y<69) continue;
            std::copy(color.begin(),color.end(),buf.begin()+(y*144+x)*4);
        }
        if (std::string_view(file)=="body.png")
            for (int i=135*144;i<144*144;i++) std::copy(color.begin(),color.end(),buf.begin()+4*i);
        Expect(EncodePngRgba(Path(dir/file),144,144,buf.data(),144*4,error),KM_OK,"NB3 PNG");
    };
    layer("face.png",30,8,114,122,{248,219,209,255});
    layer("sclera.png",40,64,64,76,{255,255,255,255});
    layer("iris.png",42,58,59,82,{32,72,172,255});
    layer("body.png",59,108,85,144,{100,170,190,255});
    layer("bangs.png",25,10,119,46,{74,48,80,255});
    const std::string pack=R"(,"layeredPack":{
        "schemaVersion":"3.7.6-nb3-pack","canvasWidth":144,"canvasHeight":144,
        "faceCenter":[0.5,0.5],"eyeLCenter":[0.36,0.486],"eyeRCenter":[0.64,0.486],
        "mouthCenter":[0.5,0.69],"collarTopY":0.875,"parts":{
        "faceBase":{"path":"face.png","pivot":[0.5,0.5],"zBase":10},
        "eyeScleraL":{"path":"sclera.png","pivot":[0.36,0.486],"zBase":15},
        "eyeIrisL":{"path":"iris.png","pivot":[0.36,0.486],"zBase":16},
        "body":{"path":"body.png","pivot":[0.5,0.875],"zBase":3},
        "hairFront":{"path":"bangs.png","pivot":[0.5,0.1],"zBase":24}}})";
    auto traversal=pack;
    traversal.insert(traversal.find("face.png"),"../");
    Expect(load(traversal),KM_ERR_INVALID_JSON,"NB3 unsafe path");
    Expect(load(pack),KM_OK,"NB3 PNG pack");
    auto packRatios=PitchChecks(project);
    int bodyRollBottomGapPx=0;
    {
        Renderer skin(project,false);
        Pixels img,turned,wink,mask,empty;
        auto p=project.defaultParams;
        skin.Render(p,{},img);
        auto sample=[&](int x,int y,int c=0) {return img[(y*720+x)*4+c];};
        Require(sample(260,350,2)==172 && sample(225,330,2)==209 && sample(360,100)==74 &&
                sample(360,695)==100 && sample(360,290)==248,"NB3 sampled wrong texel or stencil hole");
        skin.Render(Pose("wink-l",p),{},wink);
        Require(wink!=img,"NB3 wink invisible");
        for (size_t i=0;i<img.size();i++) if (i/4%720>=360) Require(img[i]==wink[i],"NB3 wink cross-talk");
        for (double sign:{-1.,1.}) {
            auto tilt=p;
            tilt.angleZ=tilt.bodyAngleZ=tilt.posX=tilt.posY=sign;
            skin.Render(tilt,{},turned);
            for (size_t j=719*720*4;j<turned.size();j+=4)
                bodyRollBottomGapPx+=turned[j]!=100 || turned[j+1]!=170 || turned[j+2]!=190;
        }
        Require(bodyRollBottomGapPx==0,"body exposed the bottom row at 22 degrees");
        p.angleX=.5; p.eyeBallX=1;
        skin.Render(p,{},turned);
        skin.Render(p,{},mask,Pass::Apertures);
        skin.Render(p,{},empty,Pass::WithoutContents);
        Require(turned!=img && turned!=empty,"NB3 skin did not move");
        for (size_t i=0;i<mask.size();i+=4) if (!mask[i])
            for (size_t c=i;c<i+3;c++) Require(turned[c]==empty[c],"NB3 stencil leak");
    }
    Expect(load(""),KM_OK,"HeadRig project");
    auto ratios=PitchChecks(project);
    Renderer renderer(project,false);
    auto render = [&](HeadRigParamState p, Pass pass = Pass::Color) {
        Pixels out;
        renderer.Render(p,Snapshot(p,project.pendulum,false),out,pass);
        return out;
    };
    auto base = project.defaultParams;
    base.eyeLOpen = base.eyeROpen = 1;
    auto neutral = render(base);
    const auto& tel = renderer.Telemetry();
    Require(tel.is_hardware_gpu && tel.width==720 && tel.height==720,"HeadRig hardware or size");
    for (bool left : {true,false}) {
        auto p = Pose(left ? "wink-l" : "wink-r",base);
        GravityPendulumSolver solver;
        solver.Step(1./60,base,{.enabled=false});
        Pixels wink;
        renderer.Render(p,solver.Step(1./60,p,{}),wink);
        int changed = 0;
        for (size_t i=0; i<neutral.size(); ++i) if (neutral[i]!=wink[i]) {
            Require((i/4%720<360)==left,"wink changed the other side");
            ++changed;
        }
        Require(changed>3000,"wink had no visible effect");
    }
    const float warm = tel.frame_ms;
    Mesh mesh;
    auto geometry=[&](HeadRigParamState pose) {
        mesh.Build(project,pose,{},720,720,Pass::Color);
    };
    geometry(base);
    const double width0=mesh.eyeWidths[1];
    auto side=base;
    side.angleX=15./35;
    geometry(side);
    const double farEyeWidthRatio=mesh.eyeWidths[1]/width0;
    Require(farEyeWidthRatio>.85 && farEyeWidthRatio<1,"far eye perspective");
    geometry(Pose("turn-r",base));
    const double rimWidth=mesh.rimWidthPx;
    Require(rimWidth==0,"external back rim");
    // The inner shadow is a stencil-tested strip, never an unmasked fan.
    Require(std::any_of(mesh.batches.begin(),mesh.batches.end(),[&](const auto& b) {
        return b.stencil==Stencil::Test && b.ref==4 && mesh.vertices[b.start].effect==5;
    }),"profile shade is not clipped to face");
    // Follow the center of the submitted neck strip, through jaw overlap to
    // the collar. Count background pixels along every rasterized segment.
    int neckSeamCrackPx=0;
    for (double sign:{-1.,1.}) {
        auto pose=base;
        pose.angleX=sign; pose.angleY=-sign; pose.angleZ=-sign;
        pose.bodyAngleX=-sign; pose.bodyAngleY=sign; pose.bodyAngleZ=sign;
        pose.posX=sign; pose.posY=-sign; pose.posZ=sign;
        geometry(pose);
        auto img=render(pose);
        auto neck=std::find_if(mesh.batches.begin(),mesh.batches.end(),[](auto& b){return b.ref==5 && b.stencil==Stencil::Write;});
        Require(neck!=mesh.batches.end() && neck->count==32*6,"neck strip missing");
        auto center=[&](size_t i) {
            const auto& a=mesh.vertices[i]; const auto& b=mesh.vertices[i+1];
            double x=(a.x+b.x)/2, y=(a.y+b.y)/2;
            return Anchor{360+360*(mesh.transform[0]*x+mesh.transform[1]*y),
                          360-360*(mesh.transform[4]*x+mesh.transform[5]*y)};
        };
        auto last=center(neck->start);
        for (size_t i=neck->start;i<neck->start+neck->count;i+=6) {
            auto next=center(i+4);
            for (int j=0;j<=24;j++) {
                int x=int(std::lerp(last[0],next[0],j/24.)), y=int(std::lerp(last[1],next[1],j/24.));
                Require(x>=0 && x<720 && y>=0 && y<720,"neck left artboard");
                auto pixel=&img[(y*720+x)*4];
                neckSeamCrackPx+=pixel[0]==225 && pixel[1]==227 && pixel[2]==243;
            }
            last=next;
        }
    }
    Require(neckSeamCrackPx==0,"neck seam contains background");
    std::set<uint64_t> vowelsSeen;
    for (auto name:vowels) {
        auto img=render(Pose(name,base));
        uint64_t hash=14695981039346656037ULL;
        for (int y=465;y<585;y++) for (int x=260;x<460;x++)
            hash=(hash^img[(y*720+x)*4])*1099511628211ULL;
        vowelsSeen.insert(hash);
    }
    Require(vowelsSeen.size()==5,"AIUEO mouth collision");
    std::array<std::array<int,2>,3> ears{};
    for (int i=0; i<3; ++i) {
        auto p = base;
        p.angleX = i-1;
        auto pixels = render(p,Pass::Ears);
        for (size_t j=0; j<pixels.size(); j+=4) {
            ears[i][0] += pixels[j]>0;
            ears[i][1] += pixels[j+1]>0;
        }
    }
    Require(ears[0][0]<ears[1][0] && ears[1][0]<ears[2][0] &&
            ears[2][1]<ears[1][1] && ears[1][1]<ears[0][1],"ear occlusion failed to reverse");

    // Read actual 4x MSAA coverage in RGB (left/right/mouth). Any pixel with
    // no covered sample must be bit-identical with all clipped children absent.
    std::set<uint64_t> mouths;
    int outsideMax = 0;
    for (auto name : {"neutral","pout","mouth-o","mouth-fang","mouth-skew","smile","turn-r","turn-l"}) {
        auto p = Pose(name,base);
        p.eyeBallX = p.angleX<0 ? -1 : 1;
        p.eyeBallY = -1;
        auto pixels = render(p), mask = render(p,Pass::Apertures), empty = render(p,Pass::WithoutContents);
        uint64_t hash = 14695981039346656037ULL;
        int inside[3]{};
        for (size_t j=0; j<pixels.size(); j+=4) {
            int delta = 0;
            for (size_t c=j; c<j+3; ++c) delta = std::max(delta,std::abs(int(pixels[c])-empty[c]));
            if (!(mask[j] || mask[j+1] || mask[j+2])) outsideMax = std::max(outsideMax,delta);
            else if (delta) for (int c=0; c<3; ++c) inside[c] += mask[j+c]>0;
            auto x = j/4%720, y = j/4/720;
            if (x>=260 && x<460 && y>=465 && y<585)
                for (size_t c=j; c<j+3; ++c) hash = (hash^pixels[c])*1099511628211ULL;
        }
        if (!p.eyeLSmile) Require(inside[0]>100 && inside[1]>100,"missing iris");
        Require(p.mouthOpen ? inside[2]>50 : !inside[2],"incorrect tooth/tongue visibility");
        if (!p.angleX && std::string_view(name)!="smile") mouths.insert(hash);
    }
    Require(mouths.size()==5 && outsideMax==0,"mouth duplicate or stencil leakage");
    auto down = Pose("mouth-fang",base);
    down.angleY = -1;
    auto mask = render(down,Pass::Apertures);
    // Check the mouth even against the original conservative y=620 limit.
    for (size_t j=620*720*4+2; j<mask.size(); j+=4)
        if (mask[j]) throw std::runtime_error("mouth crossed the chin looking down");
    Renderer sheet(project,false,true);
    auto output = dir/"headrig-sheet.png";
    sheet.AuditSheet(Path(output));
    auto png = ReadPng(output,1600,900);
    std::set<uint64_t> panels;
    for (int i=0; i<12; ++i) {
        uint64_t hash = 14695981039346656037ULL;
        for (int y=28; y<299; ++y) for (int x=1; x<399; ++x) {
            int index = ((i/4*300+y)*1600+i%4*400+x)*4;
            for (int c=0; c<3; ++c) hash = (hash^png[index+c])*1099511628211ULL;
        }
        panels.insert(hash);
    }
    Require(panels.size()==12,"duplicate HeadRig panel");
    return std::format(R"({{"adapter":"{}","frameMs":{},"solverMaxError":{},"clipOutsideMax8":{},"mouths":{},"panels":{},"farEyeWidthRatio":{},"rimWidthPx":{},"neckSeamCrackPx":{},"pitchChinStretchRatio":{},"upChinRatio":{},"packStretch":{},"packUp":{},"bodyRollBottomGapPx":{},"vowels":{}}})",
                       tel.adapter_name,warm,solverError,outsideMax,mouths.size(),panels.size(),
                       farEyeWidthRatio,rimWidth,neckSeamCrackPx,ratios[0],ratios[1],
                       packRatios[0],packRatios[1],bodyRollBottomGapPx,vowelsSeen.size());
}

void CyberChecks(const fs::path& path) {
    using namespace headrig;
    HeadRigProjectV1 model;
    std::string error;
    Expect(LoadHeadRigFile(Path(path),model,error),KM_OK,"cyber NB3");
    for (auto key : {HeadTexture::mouth,HeadTexture::headwearL,HeadTexture::headwearR})
        Require(model.customTextures[size_t(key)].valid(),"missing painted detail");
    Require(model.layeredPack && !model.layeredPack->jawSeam.empty(),"no jaw/neck separation");
    // All source vertices of the character must be bit-identical before
    // framing. Verify directions against undeformed UVs, including the back.
    const auto& pack=*model.layeredPack;
    const double ipd=model.ccsAnchors ? model.ccsAnchors->ipdPx :
        std::hypot((pack.eyeRCenter[0]-pack.eyeLCenter[0])*pack.canvasWidth,
                   (pack.eyeRCenter[1]-pack.eyeLCenter[1])*pack.canvasHeight);
    const double unit=ipd/206;
    for(double side:{-1.,1.}) {
        auto pose=model.defaultParams;
        pose.angleX=side;
        std::vector<Anchor> reference;
        for(auto [w,h]:std::array<std::pair<unsigned,unsigned>,5>{{
            {1280,720},{1279,720},{1281,720},{1024,1024},{720,1280}}}) {
            Mesh mesh;
            mesh.Build(model,pose,{},w,h,Pass::Color);
            std::vector<Anchor> points;
            double rear=0,iris=0;
            for(const auto& batch:mesh.batches) {
                if(batch.texture==HeadTexture::background || batch.texture==HeadTexture::Count) continue;
                for(size_t k=batch.start;k<batch.start+batch.count;k++) {
                    auto& v=mesh.vertices[k];
                    points.push_back({v.x,v.y});
                    double dx=v.x-(v.u-pack.faceCenter[0])*pack.canvasWidth/unit;
                    if(batch.texture==HeadTexture::rearHair) rear+=dx;
                    if(batch.texture==(side<0?HeadTexture::eyeIrisL:HeadTexture::eyeIrisR)) iris+=dx;
                }
            }
            Require(rear*side<0 && iris*side>0,"CCS rear/iris motion");
            if(reference.empty()) reference=points;
            Require(reference==points,"CCS changed before framing");
            double fit=std::min(double(w)/pack.canvasWidth,double(h)/pack.canvasHeight);
            Require(std::abs(mesh.transform[0]*w/2-fit*unit)<1e-5,"CCS character fit");
        }
    }
    Renderer stage(model,false);
    Require(stage.Telemetry().is_hardware_gpu,"cyber hardware expected");
    auto render=[&](const HeadRigParamState& p,Pass pass=Pass::Color) {
        Pixels img;
        stage.Render(p,Snapshot(p,model.pendulum,false),img,pass);
        return img;
    };
    auto neutral=render(model.defaultParams);
    for (double side : {-1.,1.}) {
        auto wink=render(Pose(side<0?"wink-l":"wink-r",model.defaultParams));
        Require(wink!=neutral,"inactive wink");
        for (size_t i=0;i<wink.size();i+=4) {
            if ((i/4%model.width>=model.width/2)==(side<0))
                for (size_t c=i;c<i+3;++c) Require(wink[c]==neutral[c],"cyber wink cross-talk");
        }
        auto pose=Pose("vowel-a",model.defaultParams);
        pose.angleX=side*.55; pose.eyeBallX=-side; pose.eyeBallY=-.5;
        auto full=render(pose), empty=render(pose,Pass::WithoutContents), mask=render(pose,Pass::Apertures);
        std::array<bool,3> visible{};
        for (size_t i=0;i<mask.size();i+=4) {
            bool changed=false;
            for (size_t c=i;c<i+3;++c) changed|=full[c]!=empty[c];
            if (!changed) continue;
            Require(mask[i] || mask[i+1] || mask[i+2],"cyber stencil leak");
            for (size_t j=0;j<3;++j) visible[j]|=mask[i+j]!=0;
        }
        Require(visible[0] && visible[1] && visible[2],"empty eye or mouth");
        auto tilt=model.defaultParams;
        tilt.angleZ=side;
        auto rolled=render(tilt);
        const auto start=neutral.size()-model.width*4;
        Require(std::equal(neutral.begin()+start,neutral.end(),rolled.begin()+start),"cyber bottom seam");
    }
}

std::string PetHostChecks(const fs::path& sceneProject, const fs::path& headrigProject, const fs::path& dir) {
    static_assert(KM_ABI_VERSION == 1u);
    auto normal = host::ComputePetWindowFlags(false);
    Require(normal.layered && normal.topmost && normal.noActivate && !normal.transparent &&
            (normal.exStyle & (WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_NOACTIVATE)) ==
                (WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_NOACTIVATE) &&
            (normal.exStyle & WS_EX_TRANSPARENT) == 0,
            "pet normal window flags mismatch");
    auto pass = host::ComputePetWindowFlags(true);
    Require(pass.layered && pass.topmost && pass.noActivate && pass.transparent &&
            (pass.exStyle & WS_EX_TRANSPARENT) == WS_EX_TRANSPARENT,
            "pet click-through window flags mismatch");

    // Verify premultiplied alpha conversion and pixel hit-testing.
    const std::array<uint8_t, 12> rgba{
        200, 100, 50, 0,
        200, 100, 50, 128,
        200, 100, 50, 255
    };
    std::array<uint8_t, 12> bgra{};
    host::PremultiplyRgbaToBgra(rgba.data(), bgra.data(), 3);
    Require(bgra[0] == 0 && bgra[1] == 0 && bgra[2] == 0 && bgra[3] == 0, "zero alpha premul failed");
    Require(bgra[4] == 25 && bgra[5] == 50 && bgra[6] == 100 && bgra[7] == 128, "half alpha premul failed");
    Require(bgra[8] == 50 && bgra[9] == 100 && bgra[10] == 200 && bgra[11] == 255, "opaque premul failed");
    Require(!host::HitTestPetAlpha(rgba.data(), 3, 1, 0, 0, 16) &&
            host::HitTestPetAlpha(rgba.data(), 3, 1, 1, 0, 16) &&
            host::HitTestPetAlpha(rgba.data(), 3, 1, 2, 0, 16) &&
            !host::HitTestPetAlpha(rgba.data(), 3, 1, -1, 0, 16) &&
            !host::HitTestPetAlpha(rgba.data(), 3, 1, 3, 0, 16),
            "pet alpha hit-test failed");

    // Verify Ctrl+LeftClick toggle latching and wheel zoom bounds.
    host::PetInteractiveState state{};
    Require(!state.toggleOnCtrlLeftClick(true, true, false), "ctrl-click outside hit toggled");
    Require(state.toggleOnCtrlLeftClick(true, true, true) && state.clickThrough, "ctrl-click enable failed");
    Require(!state.toggleOnCtrlLeftClick(true, true, true) && state.clickThrough, "ctrl-click latch bounced");
    Require(!state.toggleOnCtrlLeftClick(false, false, true), "ctrl-click release should not toggle");
    Require(state.toggleOnCtrlLeftClick(true, true, true) && !state.clickThrough, "ctrl-click disable failed");
    state.applyWheelDelta(240);
    Require(state.currentWidth > 480 && state.currentHeight > 640 && state.zoom > 1.15f, "wheel zoom-in failed");
    state.applyWheelDelta(120 * 40);
    Require(state.zoom <= host::kPetMaxZoom + 1e-4f && state.currentWidth <= host::kPetMaxDimension, "wheel zoom max clamp failed");
    state.applyWheelDelta(-120 * 60);
    Require(state.zoom >= host::kPetMinZoom - 1e-4f && state.currentWidth >= host::kPetMinDimension, "wheel zoom min clamp failed");
    state.resetZoom();
    Require(state.currentWidth == 480 && state.currentHeight == 640 && state.zoom == 1.0f, "zoom reset failed");

    // Parameter validation negative checks.
    std::string err;
    host::PetHostConfig bad{};
    Expect(host::ValidatePetHostConfig(bad, err), KM_ERR_INVALID_ARG, "pet empty project");
    bad.projectPath = "https://example.invalid/pet.json";
    Expect(host::ValidatePetHostConfig(bad, err), KM_ERR_EXTERNAL_URL, "pet external url");
    bad.projectPath = Path(dir / "does-not-exist-pet.json");
    Expect(host::ValidatePetHostConfig(bad, err), KM_ERR_FILE_NOT_FOUND, "pet missing project");
    bad.projectPath = Path(sceneProject);
    bad.width = 0;
    Expect(host::ValidatePetHostConfig(bad, err), KM_ERR_INVALID_ARG, "pet zero width");
    bad.width = 32;
    Expect(host::ValidatePetHostConfig(bad, err), KM_ERR_INVALID_ARG, "pet small width");
    bad.width = 5000;
    Expect(host::ValidatePetHostConfig(bad, err), KM_ERR_INVALID_ARG, "pet huge width");
    bad.width = 480;
    bad.height = 10;
    Expect(host::ValidatePetHostConfig(bad, err), KM_ERR_INVALID_ARG, "pet small height");

    // Live hardware dry-run probes (no visible window, no desktop wallpaper changes).
    host::PetHostConfig sceneCfg{};
    sceneCfg.projectPath = Path(sceneProject);
    sceneCfg.width = 480;
    sceneCfg.height = 640;
    sceneCfg.clickThrough = true;
    sceneCfg.dryRun = true;
    auto sceneReport = host::ProbeDesktopPet(sceneCfg);
    Require(sceneReport.ok && sceneReport.dryRun && sceneReport.mode == "pet" &&
            sceneReport.abiVersion == KM_ABI_VERSION && sceneReport.projectKind == "scene-motion" &&
            sceneReport.width == 480 && sceneReport.height == 640 && sceneReport.clickThrough &&
            sceneReport.premultipliedAlpha && sceneReport.windowStyles.layered &&
            sceneReport.windowStyles.topmost && sceneReport.windowStyles.noActivate &&
            sceneReport.windowStyles.transparent && !sceneReport.wallpaperTouched &&
            !sceneReport.windowCreated && sceneReport.nonZeroAlphaPixels > 0,
            "scene pet dry-run report invalid");
    auto jsonText = host::FormatPetDryRunJson(sceneReport);
    Require(jsonText.find("\"ok\":true") != std::string::npos &&
            jsonText.find("\"dryRun\":true") != std::string::npos &&
            jsonText.find("\"mode\":\"pet\"") != std::string::npos,
            "pet dry-run json missing required fields");

    host::PetHostConfig headCfg{};
    headCfg.projectPath = Path(headrigProject);
    headCfg.width = 360;
    headCfg.height = 360;
    headCfg.clickThrough = false;
    headCfg.dryRun = true;
    auto headReport = host::ProbeDesktopPet(headCfg);
    Require(headReport.ok && headReport.dryRun && headReport.projectKind == "headrig" &&
            headReport.width == 360 && headReport.height == 360 && !headReport.windowStyles.transparent &&
            headReport.premultipliedAlpha && headReport.nonZeroAlphaPixels > 0,
            "headrig pet dry-run report invalid");

    return std::format(
        R"({{"ok":true,"abiVersion":{},"sceneDryRun":true,"headrigDryRun":true,"directComposition":{},"negativeCases":7}})",
        KM_ABI_VERSION, sceneReport.directCompositionAvailable);
}

int Test(const fs::path& file, double duration) {
    Scratch temp;
    auto path = Path(file);
    auto base = file.parent_path() / "cherry-kiss-master.png";
    auto hw = Create(false);
    auto engine = hw.get();
    auto load = [&](KmEngine* e) {
        Expect(km_engine_load_project_file(e, path.c_str()), KM_OK, "load project", e);
    };
    load(engine);
    Frame first(engine, 0); // cold frame
    Require(first.tel.is_hardware_gpu == 1 && first.tel.adapter_name[0] &&
            first.tel.mesh_triangle_count >= 2048, "expected named hardware GPU and >=2048 triangles");
    {
        auto warp = Create(true);
        load(warp.get());
        Frame software(warp.get(), 0);
        Require(software.tel.is_hardware_gpu == 0, "WARP reported as hardware");
    }
    Frame left(engine, 0, -.8f), right(engine, 0, .8f);
    double parallax = Difference(left, right);
    Require(parallax >= 4., std::format("parallax MAD {}/255 below 4/255", parallax));

    Frame middle(engine, 1.5), third(engine, 3.), end(engine, duration);
    double seam = Difference(first, end);
    Require(first.pixels != middle.pixels && first.pixels != third.pixels && middle.pixels != third.pixels,
            "duplicate intermediate frames");
    Require(first.pixels == end.pixels, std::format("loop MAD {}/255 must be zero", seam));
    auto spring = Physics(engine,first,temp.dir);
    Require(first.tel.active_pin_count > 0, "no puppet pins loaded");
    KmPuppetPin pin{1, .35f, .4f, .22f, .04f, .02f, 0, 1};
    Expect(km_engine_set_pins(engine, &pin, 1), KM_OK, "set pins", engine);
    Frame deformed(engine, 1.5);
    Require(deformed.tel.active_pin_count == 1 && deformed.pixels != middle.pixels,
            "pin override had no effect");
    load(engine);

    Frame before(engine, 1.5);
    const auto beforeHash = before.hash();
    for (auto channel : {KM_MASK_WIND, KM_MASK_GLOW}) {
        KmMaskStroke stroke{channel, .49f, .48f, 265.f, 1.f, .75f, 0};
        Expect(km_engine_paint_mask(engine, &stroke), KM_OK, "paint mask", engine);
    }
    Frame after(engine, 1.5);
    double painted = Difference(before, after);
    Require(after.tel.mask_ratio_wind > before.tel.mask_ratio_wind &&
            after.tel.mask_ratio_glow > before.tel.mask_ratio_glow, "paint did not increase both mask ratios");
    Require(after.hash() != beforeHash && painted > .01, "paint had no significant effect");

    auto depth = temp.dir / "depth.png";
    Expect(km_generate_heuristic_depth_png(Path(base).c_str(), Path(depth).c_str()), KM_OK, "depth");
    double deviation = DepthDeviation(depth);
    Require(deviation >= 6., std::format("depth standard deviation {} below 6", deviation));
    Presets(engine,file.parent_path());
    int outside = Gaze(engine,file.parent_path());
    NegativeCases(engine, temp.dir, base);
    auto headRig = HeadRigChecks(temp.dir);
    auto cyberPath = file.parent_path().parent_path()/"headrig-cyber"/"headrig-project.json";
    CyberChecks(cyberPath);
    auto petHost = PetHostChecks(file, cyberPath, temp.dir);
    // Use a documented, fixed warm frame; do not pick the best of repeated attempts.
    Require(middle.tel.frame_ms > 0 && middle.tel.frame_ms <= 8.f,
            std::format("warm hardware frame {} ms outside (0,8]", middle.tel.frame_ms));
    std::cout << std::format(
        R"({{"ok":true,"hardware":1,"warpHardware":0,"warmFrameMs":{},"parallaxMad8":{},"loopMad8":{},"paintMad8":{},"depthStdDev":{},"gazeOutsideMax8":{},"impulseAt50_150_300ms":[{},{},{}],"negativeCases":12,"headRig":{},"petHost":{}}})",
        middle.tel.frame_ms, parallax, seam, painted, deviation, outside, spring[0], spring[1], spring[2],headRig,petHost) << '\n';
    return 0;
}
} // namespace

int wmain(int argc, wchar_t** argv) {
    auto hr = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
    int status = 1;
    try {
        wchar_t exe[32768]{};
        GetModuleFileNameW(nullptr, exe, ARRAYSIZE(exe));
        auto file = argc > 1 ? fs::absolute(argv[1]) : fs::path(exe).parent_path() /
            L"../../../assets/v37/editorial/scene-motion/cherry-kiss-project.json";
        status = argc==2 && std::wstring_view(argv[1])==L"--ccs-vertices" ? CcsChecks(true) :
            (argc==3 || argc==4) && std::wstring_view(argv[1])==L"--ccs-sheet" ?
                CcsSheet(fs::absolute(argv[2]),argc==4?fs::absolute(argv[3]):
                    fs::absolute("assets/v37/editorial/headrig-cyber/headrig-project.json")) :
            argc==3 && std::wstring_view(argv[1])==L"--webgl-50"
            ? CompareWebGL(fs::absolute(argv[2])) : Test(file, argc > 2 ? std::stod(argv[2]) : 6.);
    } catch (const std::exception& e) {
        std::cerr << "engine_tests failed: " << e.what() << '\n';
    }
    if (SUCCEEDED(hr)) CoUninitialize();
    return status;
}
