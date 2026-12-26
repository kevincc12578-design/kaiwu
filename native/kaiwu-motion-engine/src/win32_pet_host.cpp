#include "win32_pet_host.hpp"
#include "win32_host.hpp"
#include "d3d11_renderer.hpp"
#include "headrig_renderer.hpp"
#include "headrig_schema.hpp"
#include "project_schema.hpp"
#include "wic_image.hpp"

#include <windows.h>
#include <windowsx.h>
#include <shellapi.h>

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstring>
#include <filesystem>
#include <format>
#include <fstream>
#include <iostream>
#include <memory>

namespace host {
namespace {
namespace fs = std::filesystem;
using Clock = std::chrono::steady_clock;

constexpr auto kPetWindowClass = L"Kaiwu.Motion.PetHost.1";
constexpr UINT kTrayCallbackMsg = WM_APP + 41;
constexpr UINT kTrayIconId = 0x4B57u;
constexpr int kPetHotkeyId = 0x4B50;
constexpr UINT kCmdToggleClickThrough = 1001;
constexpr UINT kCmdResetZoom = 1002;
constexpr UINT kCmdExit = 1003;

[[noreturn]] void FailPetWin32(const char* what, DWORD err = GetLastError()) {
    throw Error(KM_ERR_IO_FAILED, std::format("{} (Win32 {})", what, err));
}

std::string JsonString(const std::string& text) {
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

bool DetectHeadRigProject(const std::string& path) {
    std::ifstream in(Wide(path), std::ios::binary);
    if (!in) return false;
    std::string head(4096, '\0');
    in.read(head.data(), static_cast<std::streamsize>(head.size()));
    head.resize(static_cast<size_t>(in.gcount()));
    return head.find("3.7.5-headrig") != std::string::npos;
}

struct PetEngineSession {
    std::string projectKind;
    std::string title;
    bool isHeadRig = false;
    SceneMotionProject sceneProject{};
    std::unique_ptr<D3D11Renderer> sceneRenderer;
    HeadRigProjectV1 headRigProject{};
    std::unique_ptr<headrig::Renderer> headRigRenderer;
    GravityPendulumSolver headRigPendulum{};
    uint32_t width = kPetDefaultWidth;
    uint32_t height = kPetDefaultHeight;
    KmFrameTelemetry telemetry{};

    void load(const PetHostConfig& config) {
        width = config.width;
        height = config.height;
        isHeadRig = DetectHeadRigProject(config.projectPath);
        std::string detail;
        if (isHeadRig) {
            Check(LoadHeadRigFile(config.projectPath, headRigProject, detail), detail);
            headRigRenderer = std::make_unique<headrig::Renderer>(headRigProject, config.forceWarp, false);
            projectKind = "headrig";
            title = headRigProject.title.empty() ? "Kaiwu Pet" : headRigProject.title;
            telemetry = headRigRenderer->Telemetry();
        } else {
            Check(LoadProjectFile(config.projectPath, sceneProject, detail), detail);
            sceneRenderer = std::make_unique<D3D11Renderer>();
            Check(sceneRenderer->Initialize(config.forceWarp, width, height, nullptr),
                  sceneRenderer->LastError());
            Check(sceneRenderer->LoadProject(sceneProject), sceneRenderer->LastError());
            projectKind = "scene-motion";
            title = sceneProject.title.empty() ? "Kaiwu Pet" : sceneProject.title;
        }
    }

    void resize(uint32_t w, uint32_t h) {
        width = std::clamp(w, kPetMinDimension, kPetMaxDimension);
        height = std::clamp(h, kPetMinDimension, kPetMaxDimension);
        if (!isHeadRig && sceneRenderer) {
            Check(sceneRenderer->Resize(width, height), sceneRenderer->LastError());
        }
    }

    void renderRgba(double elapsedSec, double dtSec, float targetX, float targetY,
                    std::vector<uint8_t>& outRgba) {
        if (isHeadRig) {
            auto params = headRigProject.defaultParams;
            params.angleX = std::clamp(double(targetX), -1.0, 1.0);
            params.angleY = std::clamp(double(-targetY), -1.0, 1.0);
            params.eyeBallX = std::clamp(double(targetX) * 0.6, -1.0, 1.0);
            params.eyeBallY = std::clamp(double(-targetY) * 0.6, -1.0, 1.0);
            auto pend = dtSec > 0.0
                ? headRigPendulum.Step(dtSec, params, headRigProject.pendulum)
                : headrig::Snapshot(params, headRigProject.pendulum, false);
            std::vector<uint8_t> raw;
            headRigRenderer->Render(params, pend, raw);
            telemetry = headRigRenderer->Telemetry();
            if (telemetry.width == width && telemetry.height == height) {
                outRgba = std::move(raw);
            } else {
                RgbaImage img{telemetry.width, telemetry.height, std::move(raw)};
                std::string err;
                Check(ResizeImageRgba(img, width, height, err), err);
                outRgba = std::move(img.rgba);
            }
            telemetry.width = width;
            telemetry.height = height;
            return;
        }

        KmPhysicsState phys{};
        if (dtSec > 0.0) {
            Check(sceneRenderer->StepPhysics(dtSec, targetX, targetY, phys),
                  sceneRenderer->LastError());
        } else {
            phys.pointer_x = targetX;
            phys.pointer_y = targetY;
        }
        Check(sceneRenderer->RenderToRgba(elapsedSec, phys.pointer_x, phys.pointer_y, outRgba, telemetry),
              sceneRenderer->LastError());
    }
};

struct LayeredSurface {
    HDC memDc = nullptr;
    HBITMAP bitmap = nullptr;
    HGDIOBJ prevObj = nullptr;
    uint8_t* bits = nullptr;
    uint32_t width = 0;
    uint32_t height = 0;

    LayeredSurface() = default;
    LayeredSurface(const LayeredSurface&) = delete;
    LayeredSurface& operator=(const LayeredSurface&) = delete;

    void reset() {
        if (memDc && prevObj) {
            SelectObject(memDc, prevObj);
            prevObj = nullptr;
        }
        if (bitmap) {
            DeleteObject(bitmap);
            bitmap = nullptr;
        }
        if (memDc) {
            DeleteDC(memDc);
            memDc = nullptr;
        }
        bits = nullptr;
        width = 0;
        height = 0;
    }

    ~LayeredSurface() { reset(); }

    void ensureSize(uint32_t w, uint32_t h) {
        if (memDc && bitmap && width == w && height == h) return;
        reset();
        HDC screen = GetDC(nullptr);
        memDc = CreateCompatibleDC(screen);
        ReleaseDC(nullptr, screen);
        if (!memDc) FailPetWin32("CreateCompatibleDC");

        BITMAPINFO bmi{};
        bmi.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
        bmi.bmiHeader.biWidth = static_cast<LONG>(w);
        bmi.bmiHeader.biHeight = -static_cast<LONG>(h); // top-down DIB
        bmi.bmiHeader.biPlanes = 1;
        bmi.bmiHeader.biBitCount = 32;
        bmi.bmiHeader.biCompression = BI_RGB;

        void* rawBits = nullptr;
        bitmap = CreateDIBSection(memDc, &bmi, DIB_RGB_COLORS, &rawBits, nullptr, 0);
        if (!bitmap || !rawBits) FailPetWin32("CreateDIBSection");
        prevObj = SelectObject(memDc, bitmap);
        bits = static_cast<uint8_t*>(rawBits);
        width = w;
        height = h;
    }
};

struct TrayGuard {
    NOTIFYICONDATAW nid{};
    bool installed = false;

    void install(HWND hwnd, const std::wstring& tip) {
        nid.cbSize = sizeof(nid);
        nid.hWnd = hwnd;
        nid.uID = kTrayIconId;
        nid.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP;
        nid.uCallbackMessage = kTrayCallbackMsg;
        nid.hIcon = LoadIconW(nullptr, IDI_APPLICATION);
        wcsncpy_s(nid.szTip, tip.c_str(), _TRUNCATE);
        installed = Shell_NotifyIconW(NIM_ADD, &nid) != FALSE;
    }

    ~TrayGuard() {
        if (installed) {
            Shell_NotifyIconW(NIM_DELETE, &nid);
            installed = false;
        }
    }
};

struct HotkeyGuard {
    HWND hwnd = nullptr;
    int id = 0;
    bool registered = false;

    void install(HWND target, int hotkeyId) {
        hwnd = target;
        id = hotkeyId;
        registered = RegisterHotKey(hwnd, id, MOD_CONTROL | MOD_ALT, 'P') != FALSE;
    }

    ~HotkeyGuard() {
        if (registered && hwnd) {
            UnregisterHotKey(hwnd, id);
            registered = false;
        }
    }
};

struct LivePetContext {
    PetHostConfig config{};
    PetInteractiveState state{};
    bool closed = false;
    bool dragging = false;
    bool resizePending = false;
    POINT dragOffset{};
    POINT windowPos{120, 120};
    std::vector<uint8_t> lastRgba;
};

void ApplyClickThroughExStyle(HWND hwnd, bool clickThrough) {
    auto flags = ComputePetWindowFlags(clickThrough);
    SetWindowLongPtrW(hwnd, GWL_EXSTYLE, static_cast<LONG_PTR>(flags.exStyle));
    SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0,
                 SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED);
}

void ShowPetContextMenu(HWND hwnd, LivePetContext& ctx) {
    HMENU menu = CreatePopupMenu();
    if (!menu) return;
    AppendMenuW(menu, MF_STRING | (ctx.state.clickThrough ? MF_CHECKED : 0),
                kCmdToggleClickThrough, L"点击穿透 (Ctrl+左键 / Ctrl+Alt+P)");
    AppendMenuW(menu, MF_STRING, kCmdResetZoom, L"重置缩放 (100%)");
    AppendMenuW(menu, MF_SEPARATOR, 0, nullptr);
    AppendMenuW(menu, MF_STRING, kCmdExit, L"退出开物桌宠");
    POINT pt{};
    GetCursorPos(&pt);
    SetForegroundWindow(hwnd);
    UINT cmd = TrackPopupMenuEx(menu, TPM_RIGHTBUTTON | TPM_RETURNCMD | TPM_NONOTIFY,
                                pt.x, pt.y, hwnd, nullptr);
    DestroyMenu(menu);
    if (cmd == kCmdToggleClickThrough) {
        ctx.state.clickThrough = !ctx.state.clickThrough;
        ApplyClickThroughExStyle(hwnd, ctx.state.clickThrough);
    } else if (cmd == kCmdResetZoom) {
        ctx.state.resetZoom();
        ctx.resizePending = true;
    } else if (cmd == kCmdExit) {
        ctx.closed = true;
    }
}

LRESULT CALLBACK PetWindowProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
    if (msg == WM_NCCREATE) {
        auto* cs = reinterpret_cast<CREATESTRUCTW*>(lp);
        SetWindowLongPtrW(hwnd, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(cs->lpCreateParams));
    }
    auto* ctx = reinterpret_cast<LivePetContext*>(GetWindowLongPtrW(hwnd, GWLP_USERDATA));
    if (!ctx) return DefWindowProcW(hwnd, msg, wp, lp);

    switch (msg) {
    case WM_MOUSEACTIVATE:
        return MA_NOACTIVATE;
    case WM_CLOSE:
    case WM_DESTROY:
        ctx->closed = true;
        return 0;
    case WM_HOTKEY:
        if (wp == static_cast<WPARAM>(kPetHotkeyId)) {
            ctx->state.clickThrough = !ctx->state.clickThrough;
            ApplyClickThroughExStyle(hwnd, ctx->state.clickThrough);
        }
        return 0;
    case kTrayCallbackMsg:
        if (LOWORD(lp) == WM_RBUTTONUP || LOWORD(lp) == WM_CONTEXTMENU) {
            ShowPetContextMenu(hwnd, *ctx);
        } else if (LOWORD(lp) == WM_LBUTTONDBLCLK) {
            ctx->state.clickThrough = !ctx->state.clickThrough;
            ApplyClickThroughExStyle(hwnd, ctx->state.clickThrough);
        }
        return 0;
    case WM_LBUTTONDOWN: {
        int x = GET_X_LPARAM(lp);
        int y = GET_Y_LPARAM(lp);
        bool ctrlDown = (wp & MK_CONTROL) != 0 || (GetKeyState(VK_CONTROL) & 0x8000) != 0;
        bool hit = ctx->lastRgba.empty() ||
            HitTestPetAlpha(ctx->lastRgba.data(), ctx->state.currentWidth, ctx->state.currentHeight,
                            x, y, ctx->config.alphaHitThreshold);
        if (ctrlDown) {
            if (ctx->state.toggleOnCtrlLeftClick(true, true, hit)) {
                ApplyClickThroughExStyle(hwnd, ctx->state.clickThrough);
            }
            return 0;
        }
        if (!ctx->state.clickThrough && hit) {
            POINT cursor{};
            GetCursorPos(&cursor);
            ctx->dragging = true;
            ctx->dragOffset.x = cursor.x - ctx->windowPos.x;
            ctx->dragOffset.y = cursor.y - ctx->windowPos.y;
            SetCapture(hwnd);
        }
        return 0;
    }
    case WM_MOUSEMOVE:
        if (ctx->dragging) {
            POINT cursor{};
            GetCursorPos(&cursor);
            ctx->windowPos.x = cursor.x - ctx->dragOffset.x;
            ctx->windowPos.y = cursor.y - ctx->dragOffset.y;
            SetWindowPos(hwnd, HWND_TOPMOST, ctx->windowPos.x, ctx->windowPos.y, 0, 0,
                         SWP_NOSIZE | SWP_NOACTIVATE);
        }
        return 0;
    case WM_LBUTTONUP:
        if (ctx->dragging) {
            ctx->dragging = false;
            ReleaseCapture();
        }
        return 0;
    case WM_CAPTURECHANGED:
        ctx->dragging = false;
        return 0;
    case WM_MOUSEWHEEL:
        if (!ctx->state.clickThrough) {
            ctx->state.applyWheelDelta(GET_WHEEL_DELTA_WPARAM(wp), ctx->config.minZoom, ctx->config.maxZoom);
            ctx->resizePending = true;
        }
        return 0;
    case WM_RBUTTONUP:
        if (!ctx->state.clickThrough) ShowPetContextMenu(hwnd, *ctx);
        return 0;
    case WM_KEYDOWN:
        if (wp == VK_ESCAPE) ctx->closed = true;
        return 0;
    default:
        break;
    }
    return DefWindowProcW(hwnd, msg, wp, lp);
}
} // namespace

bool PetInteractiveState::toggleOnCtrlLeftClick(bool ctrlDown, bool leftDown, bool insideHitRegion) {
    bool chord = ctrlDown && leftDown;
    if (!chord) {
        ctrlToggleLatched = false;
        return false;
    }
    if (ctrlToggleLatched || !insideHitRegion) return false;
    ctrlToggleLatched = true;
    clickThrough = !clickThrough;
    return true;
}

void PetInteractiveState::applyWheelDelta(int wheelDelta, float minZoom, float maxZoom) {
    if (wheelDelta == 0) return;
    float steps = static_cast<float>(wheelDelta) / 120.0f;
    float factor = std::pow(1.1f, steps);
    zoom = std::clamp(zoom * factor, minZoom, maxZoom);
    uint32_t nextW = static_cast<uint32_t>(std::lround(double(baseWidth) * zoom));
    uint32_t nextH = static_cast<uint32_t>(std::lround(double(baseHeight) * zoom));
    currentWidth = std::clamp(nextW, kPetMinDimension, kPetMaxDimension);
    currentHeight = std::clamp(nextH, kPetMinDimension, kPetMaxDimension);
}

void PetInteractiveState::resetZoom() {
    zoom = 1.0f;
    currentWidth = std::clamp(baseWidth, kPetMinDimension, kPetMaxDimension);
    currentHeight = std::clamp(baseHeight, kPetMinDimension, kPetMaxDimension);
}

PetWindowFlags ComputePetWindowFlags(bool clickThrough) {
    PetWindowFlags flags{};
    flags.style = WS_POPUP;
    flags.exStyle = WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW;
    if (clickThrough) flags.exStyle |= WS_EX_TRANSPARENT;
    flags.layered = (flags.exStyle & WS_EX_LAYERED) != 0;
    flags.topmost = (flags.exStyle & WS_EX_TOPMOST) != 0;
    flags.noActivate = (flags.exStyle & WS_EX_NOACTIVATE) != 0;
    flags.toolWindow = (flags.exStyle & WS_EX_TOOLWINDOW) != 0;
    flags.transparent = (flags.exStyle & WS_EX_TRANSPARENT) != 0;
    return flags;
}

KmResult ValidatePetHostConfig(const PetHostConfig& config, std::string& errorOut) {
    if (config.projectPath.empty()) {
        errorOut = "pet requires --project";
        return KM_ERR_INVALID_ARG;
    }
    if (IsExternalUrl(config.projectPath)) {
        errorOut = "external URL forbidden for pet --project";
        return KM_ERR_EXTERNAL_URL;
    }
    if (config.width < kPetMinDimension || config.width > kPetMaxDimension ||
        config.height < kPetMinDimension || config.height > kPetMaxDimension) {
        errorOut = std::format("pet dimensions {}x{} outside [{}..{}]",
                               config.width, config.height, kPetMinDimension, kPetMaxDimension);
        return KM_ERR_INVALID_ARG;
    }
    if (!(config.minZoom >= 0.2f && config.maxZoom <= 4.0f && config.minZoom <= config.maxZoom)) {
        errorOut = "invalid pet zoom bounds";
        return KM_ERR_INVALID_ARG;
    }
    std::error_code ec;
    if (!fs::is_regular_file(Wide(config.projectPath), ec) || ec) {
        errorOut = "pet project file not found: " + config.projectPath;
        return KM_ERR_FILE_NOT_FOUND;
    }
    errorOut.clear();
    return KM_OK;
}

void PremultiplyRgbaToBgra(const uint8_t* rgba, uint8_t* bgra, size_t pixelCount) {
    if (!rgba || !bgra) return;
    for (size_t i = 0; i < pixelCount; ++i) {
        size_t o = i * 4;
        uint32_t r = rgba[o + 0];
        uint32_t g = rgba[o + 1];
        uint32_t b = rgba[o + 2];
        uint32_t a = rgba[o + 3];
        bgra[o + 0] = static_cast<uint8_t>((b * a + 127u) / 255u);
        bgra[o + 1] = static_cast<uint8_t>((g * a + 127u) / 255u);
        bgra[o + 2] = static_cast<uint8_t>((r * a + 127u) / 255u);
        bgra[o + 3] = static_cast<uint8_t>(a);
    }
}

bool HitTestPetAlpha(const uint8_t* rgba, uint32_t width, uint32_t height,
                     int x, int y, uint8_t alphaThreshold) {
    if (!rgba || x < 0 || y < 0 ||
        static_cast<uint32_t>(x) >= width || static_cast<uint32_t>(y) >= height) {
        return false;
    }
    size_t idx = (size_t(y) * width + size_t(x)) * 4 + 3;
    return rgba[idx] >= alphaThreshold;
}

bool ProbeDirectCompositionSupport() {
    HMODULE mod = LoadLibraryW(L"dcomp.dll");
    if (!mod) return false;
    bool hasEntry = GetProcAddress(mod, "DCompositionCreateDevice") != nullptr;
    FreeLibrary(mod);
    return hasEntry;
}

PetDryRunReport ProbeDesktopPet(const PetHostConfig& config) {
    std::string detail;
    Check(ValidatePetHostConfig(config, detail), detail);

    PetEngineSession session;
    session.load(config);
    std::vector<uint8_t> rgba;
    session.renderRgba(0.0, 0.0, 0.0f, 0.0f, rgba);

    const size_t pixelCount = size_t(config.width) * size_t(config.height);
    if (rgba.size() != pixelCount * 4) {
        throw Error(KM_ERR_IO_FAILED, "pet offscreen render produced inconsistent RGBA buffer");
    }

    std::vector<uint8_t> premul(rgba.size());
    PremultiplyRgbaToBgra(rgba.data(), premul.data(), pixelCount);

    uint64_t nonZeroAlpha = 0;
    bool premulValid = true;
    for (size_t i = 0; i < pixelCount; ++i) {
        size_t o = i * 4;
        uint8_t a = premul[o + 3];
        if (a > 0) ++nonZeroAlpha;
        if (premul[o + 0] > a || premul[o + 1] > a || premul[o + 2] > a) {
            premulValid = false;
            break;
        }
    }
    if (!premulValid) {
        throw Error(KM_ERR_IO_FAILED, "premultiplied alpha invariant violated");
    }

    auto flags = ComputePetWindowFlags(config.clickThrough);
    if (!flags.layered || !flags.topmost || !flags.noActivate ||
        flags.transparent != config.clickThrough) {
        throw Error(KM_ERR_INVALID_ARG, "pet window style flags validation failed");
    }

    PetDryRunReport report{};
    report.ok = true;
    report.dryRun = true;
    report.mode = "pet";
    report.abiVersion = KM_ABI_VERSION;
    report.projectKind = session.projectKind;
    report.projectPath = config.projectPath;
    report.width = config.width;
    report.height = config.height;
    report.clickThrough = config.clickThrough;
    report.ctrlClickToggle = true;
    report.minZoom = config.minZoom;
    report.maxZoom = config.maxZoom;
    report.premultipliedAlpha = premulValid;
    report.directCompositionAvailable = ProbeDirectCompositionSupport();
    report.windowStyles = flags;
    report.adapterName = session.telemetry.adapter_name;
    report.isHardwareGpu = session.telemetry.is_hardware_gpu;
    report.frameMs = session.telemetry.frame_ms;
    report.nonZeroAlphaPixels = nonZeroAlpha;
    report.wallpaperTouched = false;
    report.windowCreated = false;
    return report;
}

std::string FormatPetDryRunJson(const PetDryRunReport& r) {
    return std::format(
        R"({{"ok":{},"dryRun":{},"mode":{},"abiVersion":{},"projectKind":{},"projectPath":{},"width":{},"height":{},"clickThrough":{},"ctrlClickToggle":{},"wheelZoomRange":[{},{}],"premultipliedAlpha":{},"directCompositionAvailable":{},"windowStyles":{{"style":{},"exStyle":{},"layered":{},"topmost":{},"noActivate":{},"toolWindow":{},"transparent":{}}},"adapterName":{},"isHardwareGpu":{},"frameMs":{},"nonZeroAlphaPixels":{},"wallpaperTouched":{},"windowCreated":{}}})",
        r.ok, r.dryRun, JsonString(r.mode), r.abiVersion, JsonString(r.projectKind),
        JsonString(r.projectPath), r.width, r.height, r.clickThrough, r.ctrlClickToggle,
        r.minZoom, r.maxZoom, r.premultipliedAlpha, r.directCompositionAvailable,
        r.windowStyles.style, r.windowStyles.exStyle, r.windowStyles.layered, r.windowStyles.topmost,
        r.windowStyles.noActivate, r.windowStyles.toolWindow, r.windowStyles.transparent,
        JsonString(r.adapterName), r.isHardwareGpu, r.frameMs, r.nonZeroAlphaPixels,
        r.wallpaperTouched, r.windowCreated);
}

void RunDesktopPet(const PetHostConfig& config) {
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    if (config.dryRun) {
        auto report = ProbeDesktopPet(config);
        std::cout << FormatPetDryRunJson(report) << '\n';
        return;
    }

    std::string detail;
    Check(ValidatePetHostConfig(config, detail), detail);
    PetEngineSession session;
    session.load(config);

    WNDCLASSW wc{};
    wc.hInstance = GetModuleHandleW(nullptr);
    wc.lpfnWndProc = PetWindowProc;
    wc.lpszClassName = kPetWindowClass;
    wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    if (!RegisterClassW(&wc) && GetLastError() != ERROR_CLASS_ALREADY_EXISTS) {
        FailPetWin32("register pet host window class");
    }

    LivePetContext ctx{};
    ctx.config = config;
    ctx.state.clickThrough = config.clickThrough;
    ctx.state.baseWidth = config.width;
    ctx.state.baseHeight = config.height;
    ctx.state.currentWidth = config.width;
    ctx.state.currentHeight = config.height;

    RECT workArea{};
    if (SystemParametersInfoW(SPI_GETWORKAREA, 0, &workArea, 0)) {
        ctx.windowPos.x = std::max(workArea.left, workArea.right - static_cast<LONG>(config.width) - 32);
        ctx.windowPos.y = std::max(workArea.top, workArea.bottom - static_cast<LONG>(config.height) - 32);
    }

    auto flags = ComputePetWindowFlags(config.clickThrough);
    HWND hwnd = CreateWindowExW(
        flags.exStyle, kPetWindowClass, L"开物透明桌宠", flags.style,
        ctx.windowPos.x, ctx.windowPos.y,
        static_cast<int>(config.width), static_cast<int>(config.height),
        nullptr, nullptr, wc.hInstance, &ctx);
    if (!hwnd) FailPetWin32("create pet layered window");
    std::unique_ptr<HWND__, decltype(&DestroyWindow)> windowGuard(hwnd, DestroyWindow);

    TrayGuard tray;
    tray.install(hwnd, L"开物透明桌宠 · " + Wide(session.title));
    HotkeyGuard hotkey;
    hotkey.install(hwnd, kPetHotkeyId);

    LayeredSurface surface;
    surface.ensureSize(ctx.state.currentWidth, ctx.state.currentHeight);
    ShowWindow(hwnd, SW_SHOWNOACTIVATE);

    auto tick = Clock::now();
    auto next = tick;
    const auto interval = std::chrono::duration_cast<Clock::duration>(std::chrono::duration<double>(1.0 / 60.0));
    double elapsed = 0.0;

    while (!ctx.closed) {
        MSG msg{};
        while (PeekMessageW(&msg, nullptr, 0, 0, PM_REMOVE)) {
            if (msg.message == WM_QUIT) ctx.closed = true;
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        if (ctx.closed) break;

        // Allow Ctrl+LeftClick over the pet bounds to toggle click-through even while transparent.
        if (ctx.state.clickThrough) {
            bool ctrlDown = (GetAsyncKeyState(VK_CONTROL) & 0x8000) != 0;
            bool leftDown = (GetAsyncKeyState(VK_LBUTTON) & 0x8000) != 0;
            POINT cursor{};
            bool inside = false;
            if (GetCursorPos(&cursor)) {
                int localX = cursor.x - ctx.windowPos.x;
                int localY = cursor.y - ctx.windowPos.y;
                inside = localX >= 0 && localY >= 0 &&
                         static_cast<uint32_t>(localX) < ctx.state.currentWidth &&
                         static_cast<uint32_t>(localY) < ctx.state.currentHeight;
            }
            if (ctx.state.toggleOnCtrlLeftClick(ctrlDown, leftDown, inside)) {
                ApplyClickThroughExStyle(hwnd, ctx.state.clickThrough);
            }
        }

        auto now = Clock::now();
        auto delay = std::chrono::duration_cast<std::chrono::milliseconds>(next - now).count();
        if (delay > 0) {
            MsgWaitForMultipleObjectsEx(0, nullptr, static_cast<DWORD>(delay), QS_ALLINPUT, MWMO_INPUTAVAILABLE);
            continue;
        }
        next = std::max(next + interval, now);

        if (ctx.resizePending) {
            ctx.resizePending = false;
            session.resize(ctx.state.currentWidth, ctx.state.currentHeight);
            surface.ensureSize(ctx.state.currentWidth, ctx.state.currentHeight);
        }

        double dt = std::clamp(std::chrono::duration<double>(now - tick).count(), 0.0, 0.1);
        tick = now;
        elapsed += dt;

        POINT cursor{};
        float targetX = 0.0f, targetY = 0.0f;
        if (GetCursorPos(&cursor)) {
            float rx = 2.0f * static_cast<float>(cursor.x - ctx.windowPos.x) / float(ctx.state.currentWidth) - 1.0f;
            float ry = 2.0f * static_cast<float>(cursor.y - ctx.windowPos.y) / float(ctx.state.currentHeight) - 1.0f;
            targetX = std::clamp(rx, -1.0f, 1.0f);
            targetY = std::clamp(ry, -1.0f, 1.0f);
        }

        session.renderRgba(elapsed, dt, targetX, targetY, ctx.lastRgba);
        PremultiplyRgbaToBgra(ctx.lastRgba.data(), surface.bits,
                              size_t(ctx.state.currentWidth) * size_t(ctx.state.currentHeight));

        SIZE winSize{static_cast<LONG>(ctx.state.currentWidth), static_cast<LONG>(ctx.state.currentHeight)};
        POINT srcPt{0, 0};
        BLENDFUNCTION blend{};
        blend.BlendOp = AC_SRC_OVER;
        blend.SourceConstantAlpha = 255;
        blend.AlphaFormat = AC_SRC_ALPHA;

        HDC screenDc = GetDC(nullptr);
        BOOL ok = UpdateLayeredWindow(hwnd, screenDc, &ctx.windowPos, &winSize,
                                      surface.memDc, &srcPt, 0, &blend, ULW_ALPHA);
        ReleaseDC(nullptr, screenDc);
        if (!ok) FailPetWin32("UpdateLayeredWindow");
    }
}

} // namespace host
