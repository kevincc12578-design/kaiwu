#include "win32_host.hpp"
#include "headrig_renderer.hpp"
#include <windows.h>
#include <fcntl.h>
#include <io.h>
#include "d3d11_renderer.hpp"
#include "project_schema.hpp"
#include "wic_image.hpp"

#include <algorithm>
#include <charconv>
#include <chrono>
#include <cmath>
#include <filesystem>
#include <format>
#include <iostream>
#include <map>
#include <memory>
#include <numbers>
#include <set>
#include <string_view>
#include <vector>

namespace {
using namespace host;
namespace fs = std::filesystem;
using Clock = std::chrono::steady_clock;

[[noreturn]] void Invalid(const std::string& msg) { throw Error(KM_ERR_INVALID_ARG, msg); }

std::string Json(const std::string& text) {
    std::string out = "\"";
    for (unsigned char c : text) {
        if (c < 0x20) out += std::format("\\u{:04x}", c);
        else {
            if (c == '"' || c == '\\') out += '\\';
            out += static_cast<char>(c);
        }
    }
    return out + '"';
}

template<class T> T Number(std::string_view s, T lo, T hi, const std::string& name) {
    T value{};
    auto [end, error] = std::from_chars(s.data(), s.data() + s.size(), value);
    if (error != std::errc{} || end != s.data() + s.size() || !(value >= lo && value <= hi))
        Invalid(std::format("{} expects {} through {}, got '{}'", name, lo, hi, s));
    return value;
}

struct Options {
    std::map<std::string, std::string> values;
    Options(int argc, wchar_t** argv) {
        for (int i = 2; i < argc; ++i) {
            auto key = Utf8(argv[i]);
            if (!key.starts_with("--") || values.contains(key)) Invalid("unexpected or duplicate " + key);
            std::string value;
            if (key != "--force-warp" && key != "--physics-impulse" && key != "--pointer-orbit" && key != "--dry-run" && key != "--restore" && key != "--click-through") {
                if (++i == argc || (value = Utf8(argv[i])).empty() || value.starts_with("--"))
                    Invalid("missing value for " + key);
            }
            values.emplace(key, value);
        }
    }
    bool flag(const std::string& key) { return values.erase(key) != 0; }
    std::string take(const std::string& key, std::string fallback = {}) {
        auto node = values.extract(key);
        if (node) return node.mapped();
        if (fallback.empty()) Invalid("missing " + key);
        return fallback;
    }
    int integer(const std::string& key, int fallback, int lo, int hi) {
        return Number(take(key, std::to_string(fallback)), lo, hi, key);
    }
    void done() const {
        if (!values.empty()) Invalid("unsupported option " + values.begin()->first);
    }
};

std::string Stats(const KmFrameTelemetry& t) {
    return std::format(R"("width":{},"height":{},"adapterName":{},"isHardwareGpu":{},"frameMs":{})",
        t.width, t.height, Json(t.adapter_name), t.is_hardware_gpu, t.frame_ms);
}

struct Scene {
    SceneMotionProject project{};
    D3D11Renderer renderer;
    std::vector<uint8_t> pixels;
    KmFrameTelemetry tel{};

    Scene(const std::string& file, int width, int height, bool warp) {
        std::string error;
        Check(LoadProjectFile(file, project, error), error);
        auto result = renderer.Initialize(warp, width ? width : project.width,
                                          height ? height : project.height);
        Check(result, renderer.LastError());
        Check(renderer.LoadProject(project), renderer.LastError());
    }
    void render(double time, float x = 0, float y = 0) {
        Check(renderer.RenderToRgba(time, x, y, pixels, tel), renderer.LastError());
        if (!tel.width || !tel.height || pixels.size() != size_t(tel.width) * tel.height * 4)
            throw Error(KM_ERR_IO_FAILED, "renderer returned inconsistent RGBA dimensions");
    }
};

void Inspect(Scene& scene) {
    scene.render(0);
    const auto& t = scene.tel;
    std::cout << "{\"ok\":true," << Stats(t)
              << std::format(R"(,"title":{},"durationSec":{},"meshTriangleCount":{},"activePinCount":{},"particleCount":{})",
                    Json(scene.project.title), scene.project.durationSec, t.mesh_triangle_count,
                    t.active_pin_count, t.particle_count)
              << std::format(R"(,"maskRatios":{{"wind":{},"ripple":{},"breath":{},"glow":{}}})",
                    t.mask_ratio_wind, t.mask_ratio_ripple, t.mask_ratio_breath, t.mask_ratio_glow) << "}\n";
}

void Frames(Scene& scene, Options& args) {
    bool impulse = args.flag("--physics-impulse");
    auto dir = fs::path(Wide(args.take("--out-dir")));
    auto times = args.take("--times");
    auto x = Number(args.take("--pointer-x", "0"), -1.f, 1.f, "--pointer-x");
    auto y = Number(args.take("--pointer-y", "0"), -1.f, 1.f, "--pointer-y");
    const std::map<std::string, KmDebugView> modes{
        {"none", KM_DEBUG_NONE}, {"wind", KM_DEBUG_MASK_WIND}, {"ripple", KM_DEBUG_MASK_RIPPLE},
        {"breath", KM_DEBUG_MASK_BREATH}, {"glow", KM_DEBUG_MASK_GLOW}, {"depth", KM_DEBUG_DEPTH}};
    auto mode = modes.find(args.take("--debug-view", "none"));
    if (mode == modes.end()) Invalid("--debug-view expects none|wind|ripple|breath|glow|depth");
    args.done();
    scene.renderer.SetDebugView(mode->second);
    std::vector<std::pair<double, fs::path>> requests;
    std::set<std::string> names;
    std::string_view rest(times);
    for (;;) {
        auto comma = rest.find(',');
        double t = Number(rest.substr(0, comma), 0., 1.e9, "--times");
        auto name = std::format("frame_{:.2f}.png", t);
        if (!names.insert(name).second) Invalid("duplicate frame output " + name);
        requests.emplace_back(t, dir / name);
        if (comma == rest.npos) break;
        rest.remove_prefix(comma + 1);
    }
    std::string list;
    for (auto& [t, file] : requests) {
        if (impulse) scene.renderer.SetTestImpulse(t);
        scene.render(t, x, y);
        std::string path = Utf8(file.native()), error;
        const auto& tel = scene.tel;
        Check(EncodePngRgba(path, tel.width, tel.height, scene.pixels.data(), tel.width * 4, error), error);
        if (!list.empty()) list += ',';
        list += std::format(R"({{"timeSec":{},"path":{},{}}})", t, Json(path), Stats(tel));
    }
    std::cout << "{\"ok\":true,\"frames\":[" << list << "]}\n";
}

using Handle = std::unique_ptr<void, decltype(&CloseHandle)>;

struct Encoder {
    Handle process{nullptr, CloseHandle};
    int fd = -1;
    fs::path staging;

    void start(const fs::path& out, uint32_t w, uint32_t h, int fps, bool mp4) {
        if ((w | h) & 1) Invalid("yuv420p needs even width and height");
        fs::create_directories(out.parent_path());
        auto temporary = out.parent_path() / std::format(L".kaiwu-{}-{}{}",
            GetCurrentProcessId(), GetTickCount64(), out.extension().native());
        wchar_t exe[32768]{};
        wchar_t search[32768]{};
        DWORD length = GetEnvironmentVariableW(L"PATH", search, ARRAYSIZE(search));
        if (!length || length >= ARRAYSIZE(search)) throw Error(KM_ERR_FILE_NOT_FOUND, "invalid PATH");
        DWORD n = SearchPathW(search, L"ffmpeg.exe", nullptr, ARRAYSIZE(exe), exe, nullptr);
        if (!n || n >= ARRAYSIZE(exe)) throw Error(KM_ERR_FILE_NOT_FOUND, "ffmpeg.exe missing from PATH");
        auto codec = mp4 ? L"-c:v libx264 -pix_fmt yuv420p -crf 17 -movflags +faststart"
                         : L"-c:v libvpx-vp9 -pix_fmt yuv420p -crf 24 -b:v 0 -row-mt 1 -cpu-used 4";
        auto cmd = std::format(
            LR"("{}" -nostdin -hide_banner -loglevel error -n -f rawvideo -pix_fmt rgba -s {}x{} -r {} -i pipe:0 -an {} "{}")",
            exe, w, h, fps, codec, temporary.native());

        SECURITY_ATTRIBUTES sa{sizeof(sa), nullptr, TRUE};
        HANDLE input{}, output{};
        if (!CreatePipe(&input, &output, &sa, 1 << 20))
            throw Error(KM_ERR_IO_FAILED, "CreatePipe failed");
        Handle reader(input, CloseHandle), writer(output, CloseHandle);
        if (!SetHandleInformation(output, HANDLE_FLAG_INHERIT, 0))
            throw Error(KM_ERR_IO_FAILED, "cannot isolate ffmpeg pipe writer");
        fd = _open_osfhandle(reinterpret_cast<intptr_t>(output), _O_WRONLY | _O_BINARY);
        if (fd < 0) throw Error(KM_ERR_IO_FAILED, "cannot open ffmpeg stdin");
        writer.release(); // the CRT now owns the write handle
        if (_setmode(fd, _O_BINARY) == -1) throw Error(KM_ERR_IO_FAILED, "binary mode failed");

        STARTUPINFOW startup{sizeof(startup)};
        startup.dwFlags = STARTF_USESTDHANDLES;
        startup.hStdInput = input;
        startup.hStdError = startup.hStdOutput = GetStdHandle(STD_ERROR_HANDLE);
        PROCESS_INFORMATION pi{};
        if (!CreateProcessW(exe, cmd.data(), nullptr, nullptr, TRUE, CREATE_NO_WINDOW,
                            nullptr, nullptr, &startup, &pi))
            throw Error(KM_ERR_IO_FAILED, std::format("CreateProcessW(ffmpeg) failed: {}", GetLastError()));
        CloseHandle(pi.hThread);
        process.reset(pi.hProcess);
        staging = std::move(temporary);
    }

    void write(const std::vector<uint8_t>& bytes) {
        for (size_t pos = 0; pos < bytes.size();) {
            int count = _write(fd, bytes.data() + pos, static_cast<unsigned>(bytes.size() - pos));
            if (count <= 0) throw Error(KM_ERR_IO_FAILED, "ffmpeg pipe write failed");
            pos += count;
        }
    }

    void finish(const fs::path& out) {
        _close(fd);
        fd = -1;
        DWORD code = STILL_ACTIVE;
        if (WaitForSingleObject(process.get(), INFINITE) != WAIT_OBJECT_0 ||
            !GetExitCodeProcess(process.get(), &code) || code != 0)
            throw Error(KM_ERR_IO_FAILED, std::format("ffmpeg exit code {}", code));
        if (!fs::file_size(staging) || !MoveFileExW(staging.c_str(), out.c_str(), MOVEFILE_REPLACE_EXISTING))
            throw Error(KM_ERR_IO_FAILED, std::format("cannot publish encoded video: {}", GetLastError()));
        staging.clear();
    }

    ~Encoder() {
        if (fd >= 0) _close(fd);
        if (process && !staging.empty()) {
            if (WaitForSingleObject(process.get(), 3000) == WAIT_TIMEOUT) {
                TerminateProcess(process.get(), 1);
                WaitForSingleObject(process.get(), 3000);
            }
            DeleteFileW(staging.c_str());
        }
    }
};

void Video(Scene& scene, Options& args) {
    auto out = fs::absolute(Wide(args.take("--out")));
    bool mp4 = !_wcsicmp(out.extension().c_str(), L".mp4");
    if (!mp4 && _wcsicmp(out.extension().c_str(), L".webm")) Invalid("--out expects .mp4 or .webm");
    int fps = args.integer("--fps", 60, 1, 1000);
    int loops = args.integer("--loops", 1, 1, 1000000);
    bool impulse = args.flag("--physics-impulse");
    bool orbit = args.flag("--pointer-orbit");
    args.done();
    double duration = scene.project.durationSec;
    auto total = std::llround(duration * loops * fps);
    if (total <= 0) Invalid("duration is too short for requested fps");
    auto start = Clock::now();
    Encoder encoder;
    for (long long i = 0; i < total; ++i) {
        // Sample [0, loops) uniformly, including for non-integral frames per cycle.
        double cycles = double(i) * loops / total;
        double phase = (cycles - std::floor(cycles)) * (2.0 * std::numbers::pi);
        if (impulse) scene.renderer.SetTestImpulse(cycles * duration);
        scene.render(cycles * duration, orbit ? float(.35 * std::sin(phase)) : 0.f,
                                       orbit ? float(.35 * std::cos(phase)) : 0.f);
        if (!i) encoder.start(out, scene.tel.width, scene.tel.height, fps, mp4);
        encoder.write(scene.pixels);
    }
    encoder.finish(out);
    double seconds = std::chrono::duration<double>(Clock::now() - start).count();
    std::cout << "{\"ok\":true," << Stats(scene.tel)
              << std::format(R"(,"out":{},"frames":{},"fps":{},"pointerOrbit":{},"elapsedSec":{},"renderFps":{})",
                 Json(Utf8(out.native())), total, fps, orbit, seconds, total / seconds) << "}\n";
}

void HeadRig(const std::string& command, Options& args) {
    const auto start = Clock::now();
    const bool sheet = command=="headrig-audit-sheet";
    const bool frames = command=="headrig-render-frames";
    const bool video = command=="headrig-render-video";
    if (!sheet && !frames && !video && command!="headrig-inspect") Invalid("unknown command "+command);
    auto file = args.take("--project");
    bool warp = args.flag("--force-warp");
    std::string out, error;
    if (sheet || video || frames) {
        out = args.take(frames ? "--out-dir" : "--out");
        if (IsExternalUrl(out)) throw Error(KM_ERR_EXTERNAL_URL,"External output URL");
    }
    auto names = frames ? args.take("--poses") : "";
    int fps = video ? args.integer("--fps",60,1,1000) : 0;
    args.done();

    HeadRigProjectV1 project;
    Check(LoadHeadRigFile(file,project,error),error);
    headrig::Renderer renderer(project,warp,sheet);
    const auto& tel = renderer.Telemetry();
    std::vector<uint8_t> pixels;
    auto info = [&]() {
        return std::format(R"("schemaVersion":{},"adapterName":{},"isHardwareGpu":{},"frameMs":{},"width":{},"height":{})",
            Json(project.schemaVersion),Json(tel.adapter_name),bool(tel.is_hardware_gpu),tel.frame_ms,
            sheet ? 1600u : tel.width,sheet ? 900u : tel.height);
    };
    if (sheet) {
        renderer.AuditSheet(out);
        double ms = std::chrono::duration<double,std::milli>(Clock::now()-start).count();
        std::cout << "{\"ok\":true," << info()
                  << std::format(R"(,"out":{},"gridCols":4,"gridRows":3,"elapsedMs":{})",Json(out),ms) << "}\n";
    } else if (frames) {
        std::vector<std::pair<std::string,HeadRigParamState>> requests;
        std::set<std::string> seen;
        for (std::string_view rest(names);;) {
            auto comma = rest.find(',');
            std::string name(rest.substr(0,comma));
            if (!seen.insert(name).second) Invalid("duplicate pose "+name);
            requests.emplace_back(name,headrig::Pose(name,project.defaultParams));
            if (comma==rest.npos) break;
            rest.remove_prefix(comma+1);
        }
        std::string list;
        for (auto& [name,p] : requests) {
            auto path = Utf8((fs::path(Wide(out))/(name+".png")).native());
            renderer.Render(p,headrig::Snapshot(p,project.pendulum,name=="tilt-stop"),pixels);
            Check(EncodePngRgba(path,tel.width,tel.height,pixels.data(),tel.width*4,error),error);
            if (!list.empty()) list += ',';
            list += std::format(R"({{"pose":{},"path":{},"frameMs":{}}})",Json(name),Json(path),tel.frame_ms);
        }
        std::cout << "{\"ok\":true," << info() << ",\"frames\":[" << list << "]}\n";
    } else if (video) {
        auto path = fs::absolute(Wide(out));
        bool mp4 = !_wcsicmp(path.extension().c_str(),L".mp4");
        if (!mp4 && _wcsicmp(path.extension().c_str(),L".webm")) Invalid("--out expects .mp4 or .webm");
        Encoder encoder;
        encoder.start(path,tel.width,tel.height,fps,mp4);
        GravityPendulumSolver solver;
        const int total = fps*8;
        for (int i=0; i<total; ++i) {
            auto p = headrig::Performance(double(i)/fps,project.defaultParams);
            renderer.Render(p,solver.Step(1./fps,p,project.pendulum),pixels);
            encoder.write(pixels);
        }
        encoder.finish(path);
        std::cout << "{\"ok\":true," << info()
                  << std::format(R"(,"out":{},"frames":{},"fps":{},"durationSec":8)",Json(out),total,fps) << "}\n";
    } else {
        const auto& p = project.defaultParams;
        auto state = headrig::Snapshot(p,project.pendulum,false);
        renderer.Render(p,state,pixels); // compile driver state and allocate dynamic buffers
        renderer.Render(p,state,pixels);
        std::cout << "{\"ok\":true," << info()
                  << std::format(R"(,"presetId":{},"seed":{},"pendulumRestAngleDeg":{})",
                      Json(project.recipe.presetId),project.recipe.seed,-p.angleZ*22*project.pendulum.gravityGain)
                  << "}\n";
    }
}

void Run(int argc, wchar_t** argv) {
    if (argc < 2) Invalid("expected inspect|audit-sheet|render-frames|render-video|preview|wallpaper|pet|gen-depth");
    auto command = Utf8(argv[1]);
    Options args(argc, argv);
    if (command.starts_with("headrig-")) return HeadRig(command,args);
    if (command == "pet") {
        PetHostConfig cfg{};
        cfg.projectPath = args.take("--project");
        cfg.width = static_cast<uint32_t>(args.integer("--width", static_cast<int>(kPetDefaultWidth),
                                                       static_cast<int>(kPetMinDimension),
                                                       static_cast<int>(kPetMaxDimension)));
        cfg.height = static_cast<uint32_t>(args.integer("--height", static_cast<int>(kPetDefaultHeight),
                                                        static_cast<int>(kPetMinDimension),
                                                        static_cast<int>(kPetMaxDimension)));
        cfg.clickThrough = args.flag("--click-through");
        cfg.dryRun = args.flag("--dry-run");
        cfg.forceWarp = args.flag("--force-warp");
        args.done();
        RunDesktopPet(cfg);
        return;
    }
    if (command == "gen-depth") {
        auto src = args.take("--image"), dest = args.take("--out");
        args.done();
        Check(km_generate_heuristic_depth_png(src.c_str(), dest.c_str()), "generate depth PNG from " + src);
        std::cout << "{\"ok\":true,\"out\":" << Json(dest) << "}\n";
        return;
    }
    if (command == "wallpaper") {
        bool dry = args.flag("--dry-run");
        bool restore = args.flag("--restore");
        if (dry && restore) Invalid("--dry-run and --restore cannot be combined");
        if (restore) {
            args.take("--project", "(active session)");
            args.done();
            RestoreDesktopWallpaper();
        } else {
            auto file = args.take("--project", dry ? "(probe only)" : "");
            int index = args.integer("--monitor", 0, 0, INT_MAX);
            args.done();
            RunDesktopWallpaper(file, index, dry);
        }
        return;
    }
    if (command == "audit-sheet") {
        auto start = Clock::now();
        auto file = args.take("--project"), out = args.take("--out"), mode = args.take("--mode","all");
        bool warp = args.flag("--force-warp");
        args.done();
        Scene scene(file,400,300,warp);
        std::vector<std::string> labels;
        Check(scene.renderer.ExportAuditSheet(mode,out,labels,scene.tel),scene.renderer.LastError());
        double elapsed = std::chrono::duration<double,std::milli>(Clock::now()-start).count();
        std::cout << "{\"ok\":true," << Stats(scene.tel)
                  << std::format(R"(,"out":{},"mode":{},"elapsedMs":{},"gridCols":4,"gridRows":3,"panels":[)",
                                 Json(out),Json(mode),elapsed);
        for (size_t i=0; i<labels.size(); ++i) std::cout << (i ? "," : "") << Json(labels[i]);
        std::cout << "]}\n";
        return;
    }
    if (command != "inspect" && command != "render-frames" && command != "render-video" && command != "preview")
        Invalid("unknown command " + command);
    auto file = args.take("--project");
    bool warp = args.flag("--force-warp");
    bool preview = command == "preview";
    int w = 0, h = 0;
    if (command != "inspect") {
        w = args.integer("--width", preview ? 1280 : 0, preview ? 1 : 0, 16384);
        h = args.integer("--height", preview ? 720 : 0, preview ? 1 : 0, 16384);
    }
    if (preview) {
        args.done();
        RunPreviewWindow(file, w, h, warp);
        return;
    }
    Scene scene(file, w, h, warp);
    if (command == "render-frames") Frames(scene, args);
    else if (command == "render-video") Video(scene, args);
    else {
        args.done();
        Inspect(scene);
    }
}
} // namespace

int wmain(int argc, wchar_t** argv) {
    UINT previous = GetConsoleOutputCP();
    if (previous) SetConsoleOutputCP(CP_UTF8);
    HRESULT com = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
    int code = KM_OK;
    try {
        Run(argc, argv);
    } catch (const host::Error& e) {
        code = e.code;
        std::cerr << "kaiwu_motion error " << code << ": " << e.what() << '\n';
    } catch (const std::exception& e) {
        code = KM_ERR_IO_FAILED;
        std::cerr << "kaiwu_motion error " << code << ": " << e.what() << '\n';
    }
    std::cout.flush();
    if (SUCCEEDED(com)) CoUninitialize();
    if (code!=KM_OK && argc>1 && std::wstring_view(argv[1]).starts_with(L"headrig-")) {
        static constexpr const char* codes[] = {"KM_OK","KM_ERR_INVALID_ARG","KM_ERR_FILE_NOT_FOUND",
            "KM_ERR_INVALID_JSON","KM_ERR_INVALID_IMAGE","KM_ERR_INVALID_DEPTH_MAP","KM_ERR_EXTERNAL_URL",
            "KM_ERR_D3D11_INIT_FAILED","KM_ERR_SHADER_COMPILE_FAILED","KM_ERR_NO_PROJECT_LOADED","KM_ERR_IO_FAILED"};
        std::cout << "{\"ok\":false,\"error\":{\"code\":" << Json(codes[code]) << "}}\n";
    }
    if (previous) SetConsoleOutputCP(previous);
    return code;
}
