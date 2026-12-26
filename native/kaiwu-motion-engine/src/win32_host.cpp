#include "win32_host.hpp"
#include <windows.h>
#include <shobjidl.h>
#include <wrl/client.h>
#include "d3d11_renderer.hpp"
#include "project_schema.hpp"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <format>
#include <iostream>
#include <memory>

namespace host {
namespace {
[[noreturn]] void FailWin32(const char* what, DWORD error = GetLastError()) {
    throw Error(KM_ERR_IO_FAILED, std::format("{} (Win32 {})", what, error));
}
}

std::wstring Wide(const std::string& text) {
    if (text.empty()) return {};
    int n = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, text.c_str(), -1, nullptr, 0);
    if (!n) FailWin32("invalid UTF-8");
    std::wstring s(n, L'\0');
    MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, text.c_str(), -1, s.data(), n);
    s.pop_back();
    return s;
}

std::string Utf8(const std::wstring& text) {
    if (text.empty()) return {};
    int n = WideCharToMultiByte(CP_UTF8, WC_ERR_INVALID_CHARS, text.c_str(), -1, nullptr, 0, nullptr, nullptr);
    if (!n) FailWin32("invalid UTF-16");
    std::string s(n, '\0');
    WideCharToMultiByte(CP_UTF8, WC_ERR_INVALID_CHARS, text.c_str(), -1, s.data(), n, nullptr, nullptr);
    s.pop_back();
    return s;
}

namespace {
using Clock = std::chrono::steady_clock;
using Handle = std::unique_ptr<void, decltype(&CloseHandle)>;
constexpr auto kClass = L"Kaiwu.Motion.Host.1";
constexpr auto kStop = L"Local\\Kaiwu.Motion.Wallpaper.Stop.1";
constexpr auto kFinished = L"Local\\Kaiwu.Motion.Wallpaper.Finished.1";

struct Monitor {
    int remaining;
    RECT rect{};
};

BOOL CALLBACK CollectRect(HMONITOR, HDC, LPRECT rect, LPARAM param) {
    auto& target = *reinterpret_cast<Monitor*>(param);
    if (target.remaining-- == 0) target.rect = *rect;
    return TRUE;
}

BOOL CALLBACK FindWorker(HWND top, LPARAM param) {
    if (!FindWindowExW(top, nullptr, L"SHELLDLL_DefView", nullptr)) return TRUE;
    HWND worker = FindWindowExW(nullptr, top, L"WorkerW", nullptr);
    if (!worker) return TRUE;
    *reinterpret_cast<HWND*>(param) = worker;
    return FALSE;
}

HWND ExistingWorker(HWND progman) {
    HWND worker = nullptr;
    EnumWindows(FindWorker, reinterpret_cast<LPARAM>(&worker));
    // Newer Explorer versions may keep the wallpaper layer inside Progman.
    if (!worker && progman) {
        HWND icons = FindWindowExW(progman, nullptr, L"SHELLDLL_DefView", nullptr);
        if (icons) worker = FindWindowExW(progman, icons, L"WorkerW", nullptr);
    }
    return worker;
}

// Never persist a registry change or flatten a slideshow / multi-monitor setup.
bool RefreshWallpaper() {
    using Microsoft::WRL::ComPtr;
    ComPtr<IDesktopWallpaper> desktop;
    DESKTOP_SLIDESHOW_STATE status{};
    wchar_t path[32768]{};
    if (GetSystemMetrics(SM_CMONITORS) == 1 &&
        SUCCEEDED(CoCreateInstance(CLSID_DesktopWallpaper, nullptr, CLSCTX_ALL,
                                   IID_PPV_ARGS(desktop.GetAddressOf()))) &&
        SUCCEEDED(desktop->GetStatus(&status)) && !(status & (DSS_SLIDESHOW | DSS_DISABLED_BY_REMOTE_SESSION)) &&
        SystemParametersInfoW(SPI_GETDESKWALLPAPER, ARRAYSIZE(path), path, 0) &&
        path[0] && GetFileAttributesW(path) != INVALID_FILE_ATTRIBUTES &&
        SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, path, SPIF_SENDCHANGE)) return true;

    HWND progman = FindWindowW(L"Progman", nullptr);
    return progman && PostMessageW(progman, WM_SETTINGCHANGE, SPI_SETDESKWALLPAPER, 0);
}

BOOL WINAPI ConsoleStop(DWORD type) {
    Handle stop(OpenEventW(EVENT_MODIFY_STATE, FALSE, kStop), CloseHandle);
    Handle finished(OpenEventW(SYNCHRONIZE, FALSE, kFinished), CloseHandle);
    if (!stop || !SetEvent(stop.get())) return FALSE;
    // The system terminates a closing console after this callback returns.
    if (type != CTRL_C_EVENT && type != CTRL_BREAK_EVENT && finished)
        WaitForSingleObject(finished.get(), 4000);
    return TRUE;
}

struct Session {
    Handle stop{CreateEventW(nullptr, TRUE, FALSE, kStop), CloseHandle};
    Handle finished{nullptr, CloseHandle};
    bool attached = false;

    Session() {
        if (!stop || GetLastError() == ERROR_ALREADY_EXISTS)
            FailWin32("wallpaper session unavailable or already running");
        finished.reset(CreateEventW(nullptr, TRUE, FALSE, kFinished));
        if (!finished || !ResetEvent(finished.get()) || !SetConsoleCtrlHandler(ConsoleStop, TRUE))
            FailWin32("install wallpaper stop handler");
    }

    bool complete() {
        if (attached) {
            attached = false;
            if (!RefreshWallpaper()) return false;
        }
        return SetEvent(finished.get()) != FALSE;
    }

    ~Session() {
        if (attached && !complete())
            std::cerr << "wallpaper refresh failed, Win32 " << GetLastError() << '\n';
        SetConsoleCtrlHandler(ConsoleStop, FALSE);
    }
};

struct View {
    bool desktop = false;
    bool paused = false;
    bool closed = false;
    KmDebugView debug = KM_DEBUG_NONE;
};

LRESULT CALLBACK WindowProc(HWND hwnd, UINT msg, WPARAM key, LPARAM data) {
    if (msg == WM_NCCREATE)
        SetWindowLongPtrW(hwnd, GWLP_USERDATA,
            reinterpret_cast<LONG_PTR>(reinterpret_cast<CREATESTRUCTW*>(data)->lpCreateParams));
    auto* view = reinterpret_cast<View*>(GetWindowLongPtrW(hwnd, GWLP_USERDATA));
    if (view) {
        switch (msg) {
        case WM_CLOSE:
        case WM_DESTROY:
            view->closed = true;
            return 0;
        case WM_ENDSESSION:
            if (key) view->closed = true;
            return 0;
        case WM_DISPLAYCHANGE:
            if (view->desktop) view->closed = true;
            break;
        case WM_KEYDOWN:
            if (view->desktop || (data & (1LL << 30))) return 0;
            if (key == VK_ESCAPE) view->closed = true;
            if (key == VK_SPACE) view->paused = !view->paused;
            if (key >= '0' && key <= '5') view->debug = static_cast<KmDebugView>(key - '0');
            return 0;
        case WM_DPICHANGED:
            if (!view->desktop) {
                auto r = reinterpret_cast<RECT*>(data);
                SetWindowPos(hwnd, nullptr, r->left, r->top, r->right - r->left,
                             r->bottom - r->top, SWP_NOACTIVATE | SWP_NOZORDER);
            }
            return 0;
        }
    }
    return DefWindowProcW(hwnd, msg, key, data);
}

SceneMotionProject ReadProject(const std::string& path) {
    SceneMotionProject project{};
    std::string detail;
    Check(LoadProjectFile(path, project, detail), detail);
    return project;
}

void Play(SceneMotionProject project, RECT rect, bool warp, HWND parent, Session* session) {
    WNDCLASSW wc{};
    wc.hInstance = GetModuleHandleW(nullptr);
    wc.lpfnWndProc = WindowProc;
    wc.lpszClassName = kClass;
    wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    if (!RegisterClassW(&wc) && GetLastError() != ERROR_CLASS_ALREADY_EXISTS)
        FailWin32("register host window");
    DWORD style = parent ? WS_CHILD | WS_CLIPSIBLINGS : WS_OVERLAPPEDWINDOW;
    DWORD ex = parent ? WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW : 0;
    if (parent) {
        SetLastError(0);
        if (!MapWindowPoints(nullptr, parent, reinterpret_cast<POINT*>(&rect), 2) && GetLastError())
            FailWin32("map monitor into WorkerW");
    } else if (!AdjustWindowRectExForDpi(&rect, style, FALSE, ex, GetDpiForSystem())) {
        FailWin32("adjust preview bounds");
    }

    View view{parent != nullptr};
    // A WS_CHILD created with its target parent never flashes as a top-level window.
    HWND hwnd = CreateWindowExW(ex, kClass, L"开物动态壁纸引擎", style,
        parent ? rect.left : CW_USEDEFAULT, parent ? rect.top : CW_USEDEFAULT,
        rect.right - rect.left, rect.bottom - rect.top, parent, nullptr, wc.hInstance, &view);
    if (!hwnd) FailWin32("create host window");
    std::unique_ptr<HWND__, decltype(&DestroyWindow)> window(hwnd, DestroyWindow);
    RECT bounds{};
    if (!GetClientRect(hwnd, &bounds)) FailWin32("measure client area");
    LONG width = bounds.right, height = bounds.bottom;
    D3D11Renderer renderer;
    auto init = renderer.Initialize(warp, width, height, hwnd);
    Check(init, renderer.LastError());
    Check(renderer.LoadProject(project), renderer.LastError());
    if (session) session->attached = true;
    ShowWindow(hwnd, parent ? SW_SHOWNOACTIVATE : SW_SHOW);

    auto tick = Clock::now(), sample = tick, next = tick;
    auto interval = std::chrono::duration_cast<Clock::duration>(std::chrono::duration<double>(1.0 / 60));
    float targetX = 0, targetY = 0;
    KmPhysicsState physics{};
    double elapsed = 0;
    unsigned frames = 0;
    HANDLE stop = session ? session->stop.get() : nullptr;
    while (!view.closed) {
        MSG msg{};
        while (PeekMessageW(&msg, nullptr, 0, 0, PM_REMOVE)) {
            if (msg.message == WM_QUIT) view.closed = true;
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        if (view.closed || (stop && WaitForSingleObject(stop, 0) == WAIT_OBJECT_0)) break;
        auto now = Clock::now();
        if (!GetClientRect(hwnd, &bounds)) FailWin32("read host bounds");
        bool hidden = IsIconic(hwnd) || !bounds.right || !bounds.bottom;
        auto delay = std::chrono::duration_cast<std::chrono::milliseconds>(next - now).count();
        if (hidden || delay > 0) {
            if (hidden) tick = now;
            if (MsgWaitForMultipleObjectsEx(stop ? 1 : 0, &stop,
                    hidden ? 200 : static_cast<DWORD>(delay), QS_ALLINPUT, MWMO_INPUTAVAILABLE) == WAIT_FAILED)
                FailWin32("wait for frame");
            continue;
        }
        // Present synchronizes to vblank. Cap faster displays without sleeping a second frame.
        next = std::max(next + interval, now);
        if (width != bounds.right || height != bounds.bottom) {
            width = bounds.right;
            height = bounds.bottom;
            Check(renderer.Resize(width, height), renderer.LastError());
        }
        double dt = std::chrono::duration<double>(now - tick).count();
        tick = now;
        POINT cursor{};
        if (!view.paused) elapsed += dt;
        if (GetCursorPos(&cursor) && ScreenToClient(hwnd, &cursor) && PtInRect(&bounds,cursor)) {
            targetX = 2.f * cursor.x / width - 1.f;
            targetY = 2.f * cursor.y / height - 1.f;
        } else {
            targetX = targetY = 0;
        }
        Check(renderer.StepPhysics(dt,targetX,targetY,physics),renderer.LastError());
        renderer.SetDebugView(view.debug);
        KmFrameTelemetry tel{};
        Check(renderer.RenderAndPresent(elapsed, physics.pointer_x, physics.pointer_y, tel), renderer.LastError());
        ++frames;
        double seconds = std::chrono::duration<double>(Clock::now() - sample).count();
        if (!parent && seconds >= 0.5) {
            auto title = std::format(L"开物动态壁纸引擎 · {} | {} | {:.1f} FPS ({:.2f} ms){}",
                Wide(project.title), Wide(tel.adapter_name), frames / seconds, tel.frame_ms,
                view.paused ? L" · 暂停" : L"");
            SetWindowTextW(hwnd, title.c_str());
            sample = Clock::now();
            frames = 0;
        }
    }
}
} // namespace

void RunPreviewWindow(const std::string& path, uint32_t width, uint32_t height, bool forceWarp) {
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    Play(ReadProject(path), {0, 0, static_cast<LONG>(width), static_cast<LONG>(height)}, forceWarp, nullptr, nullptr);
}

void RunDesktopWallpaper(const std::string& path, int monitorIndex, bool dryRun) {
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    HWND progman = FindWindowW(L"Progman", nullptr);
    Monitor monitor{monitorIndex};
    if (!EnumDisplayMonitors(nullptr, nullptr, CollectRect, reinterpret_cast<LPARAM>(&monitor)))
        FailWin32("enumerate monitors");
    auto r = monitor.rect;
    bool valid = progman && r.right > r.left && r.bottom > r.top;
    if (dryRun) {
        std::cout << std::format(
            R"({{"ok":{},"dryRun":true,"progmanFound":{},"workerWFound":{},"monitorRect":{{"left":{},"top":{},"right":{},"bottom":{}}}}})",
            valid, progman != nullptr, ExistingWorker(progman) != nullptr,
            r.left, r.top, r.right, r.bottom) << '\n';
        if (!valid) throw Error(KM_ERR_INVALID_ARG, "missing Progman or invalid monitor");
        return;
    }
    if (!valid) throw Error(KM_ERR_INVALID_ARG, "missing Progman or invalid monitor");
    auto project = ReadProject(path);
    Session session;
    DWORD_PTR result{};
    if (!SendMessageTimeoutW(progman, 0x052C, 0xD, 0x1, SMTO_NORMAL, 1000, &result))
        FailWin32("request desktop wallpaper layer");
    HWND worker = ExistingWorker(progman);
    if (!worker) throw Error(KM_ERR_IO_FAILED, "WorkerW wallpaper layer unavailable");
    Play(std::move(project), r, false, worker, &session);
    if (!session.complete()) FailWin32("finish wallpaper session");
}

void RestoreDesktopWallpaper() {
    Handle stop(OpenEventW(EVENT_MODIFY_STATE, FALSE, kStop), CloseHandle);
    if (stop) {
        Handle done(OpenEventW(SYNCHRONIZE, FALSE, kFinished), CloseHandle);
        if (!done || !SetEvent(stop.get())) FailWin32("notify wallpaper host");
        if (WaitForSingleObject(done.get(), 5000) != WAIT_OBJECT_0)
            throw Error(KM_ERR_IO_FAILED, "wallpaper host did not confirm shutdown");
    } else if (GetLastError() != ERROR_FILE_NOT_FOUND || !RefreshWallpaper()) {
        FailWin32("refresh desktop wallpaper");
    }
    std::cout << "{\"ok\":true,\"restoreRequested\":true}\n";
}
} // namespace host
