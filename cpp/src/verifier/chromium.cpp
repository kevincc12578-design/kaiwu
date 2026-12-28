#include "verifier/chromium.hpp"
#include "verifier/error.hpp"
#include "verifier/verifier.hpp"

#include "base/fs_util.hpp"
#include "base/proc.hpp"
#include "base/ws_client.hpp"

#include <windows.h>

#include <algorithm>
#include <charconv>
#include <chrono>
#include <condition_variable>
#include <deque>
#include <mutex>
#include <optional>
#include <string>
#include <thread>
#include <utility>
#include <vector>

namespace kaiwu::verifier {
namespace {

std::string win32_err(DWORD code) {
    wchar_t* buf = nullptr;
    DWORD len = FormatMessageW(
        FORMAT_MESSAGE_ALLOCATE_BUFFER | FORMAT_MESSAGE_FROM_SYSTEM | FORMAT_MESSAGE_IGNORE_INSERTS,
        nullptr,
        code,
        MAKELANGID(LANG_NEUTRAL, SUBLANG_DEFAULT),
        reinterpret_cast<LPWSTR>(&buf),
        0,
        nullptr);
    std::string out;
    if (len > 0 && buf != nullptr) {
        std::wstring ws(buf, len);
        while (!ws.empty() && (ws.back() == L'\r' || ws.back() == L'\n')) ws.pop_back();
        out = kaiwu::base::wide_to_utf8(ws);
    } else {
        out = "Win32 error " + std::to_string(code);
    }
    if (buf) LocalFree(buf);
    return out;
}

std::optional<std::filesystem::path> executable_file(const std::filesystem::path& path) {
    std::error_code ec;
    auto canon = std::filesystem::canonical(path, ec);
    if (ec) return std::nullopt;
    if (!std::filesystem::is_regular_file(canon, ec) || ec) return std::nullopt;
    return canon;
}

std::optional<std::filesystem::path> cached_chromium(const std::filesystem::path& cache, std::string_view prefix) {
    std::error_code ec;
    if (!std::filesystem::is_directory(cache, ec) || ec) return std::nullopt;

    std::vector<std::pair<uint64_t, std::filesystem::path>> versions;
    for (const auto& entry : std::filesystem::directory_iterator(cache, ec)) {
        if (ec) break;
        std::string name = kaiwu::base::wide_to_utf8(entry.path().filename().wstring());
        if (!kaiwu::base::starts_with(name, prefix)) continue;
        std::string_view rest = std::string_view(name).substr(prefix.size());
        uint64_t ver = 0;
        auto [ptr, parse_ec] = std::from_chars(rest.data(), rest.data() + rest.size(), ver);
        if (parse_ec == std::errc{} && ptr == rest.data() + rest.size()) {
            versions.emplace_back(ver, entry.path());
        }
    }
    std::sort(versions.begin(), versions.end(), [](const auto& a, const auto& b) {
        return a.first > b.first;
    });

    static constexpr const wchar_t* kWindowsRelatives[] = {
        L"chrome-headless-shell-win64\\chrome-headless-shell.exe",
        L"chrome-headless-shell-win32\\chrome-headless-shell.exe",
        L"chrome-win64\\chrome.exe",
        L"chrome-win\\chrome.exe",
        L"chrome-win32\\chrome.exe",
    };

    for (const auto& [_, dir] : versions) {
        for (const wchar_t* rel : kWindowsRelatives) {
            if (auto found = executable_file(dir / rel)) {
                return found;
            }
        }
    }
    return std::nullopt;
}

std::optional<std::filesystem::path> system_chromium() {
    static constexpr const char* kEnvVars[] = {
        "PROGRAMFILES",
        "PROGRAMFILES(X86)",
        "LOCALAPPDATA",
    };
    static constexpr const wchar_t* kRelPaths[] = {
        L"Google\\Chrome\\Application\\chrome.exe",
        L"Microsoft\\Edge\\Application\\msedge.exe",
        L"Chromium\\Application\\chrome.exe",
    };
    for (const char* env_name : kEnvVars) {
        auto val = kaiwu::base::get_env_utf8(env_name);
        if (!val || val->empty()) continue;
        auto dir = kaiwu::base::path_from_utf8(*val);
        for (const wchar_t* rel : kRelPaths) {
            if (auto found = executable_file(dir / rel)) {
                return found;
            }
        }
    }
    return std::nullopt;
}

bool is_loopback_host_port(std::string_view host, uint16_t* port_out = nullptr) {
    if (!kaiwu::base::starts_with(host, "127.0.0.1:")) return false;
    std::string_view port_str = host.substr(10);
    if (port_str.empty()) return false;
    uint16_t port = 0;
    auto [ptr, ec] = std::from_chars(port_str.data(), port_str.data() + port_str.size(), port);
    if (ec != std::errc{} || ptr != port_str.data() + port_str.size() || port == 0) return false;
    if (port_out) *port_out = port;
    return true;
}

DevToolsEndpoint parse_endpoint(std::string_view address) {
    // Expected: ws://127.0.0.1:<port>/devtools/browser/<id>
    if (!kaiwu::base::starts_with(address, "ws://127.0.0.1:")) {
        throw VerifierError::browser("Chromium DevTools did not bind to loopback");
    }
    std::string_view rest = address.substr(15);
    size_t slash = rest.find('/');
    if (slash == std::string_view::npos) {
        throw VerifierError::browser("Invalid Chromium DevTools address: missing path");
    }
    std::string_view port_sv = rest.substr(0, slash);
    std::string_view path_sv = rest.substr(slash);
    uint16_t port = 0;
    auto [ptr, ec] = std::from_chars(port_sv.data(), port_sv.data() + port_sv.size(), port);
    if (ec != std::errc{} || ptr != port_sv.data() + port_sv.size() || port == 0) {
        throw VerifierError::browser("Chromium DevTools did not bind to loopback");
    }
    if (!kaiwu::base::starts_with(path_sv, "/devtools/browser/")) {
        throw VerifierError::browser("Chromium DevTools did not bind to loopback");
    }
    DevToolsEndpoint ep;
    ep.url = std::string(address);
    ep.host = "127.0.0.1";
    ep.port = port;
    ep.path = std::string(path_sv);
    return ep;
}

std::wstring build_env_block_with_temp(const std::filesystem::path& temp_dir) {
    std::wstring temp_w = temp_dir.wstring();
    std::vector<std::wstring> entries;
    LPWCH raw = GetEnvironmentStringsW();
    if (raw) {
        for (const wchar_t* p = raw; *p != L'\0'; ) {
            size_t len = wcslen(p);
            std::wstring entry(p, len);
            size_t eq = entry.find(L'=');
            bool skip = false;
            if (eq != std::wstring::npos && eq > 0) {
                std::wstring key = entry.substr(0, eq);
                for (wchar_t& ch : key) {
                    if (ch >= L'a' && ch <= L'z') ch = static_cast<wchar_t>(ch - L'a' + L'A');
                }
                if (key == L"TMP" || key == L"TEMP") skip = true;
            }
            if (!skip) entries.push_back(std::move(entry));
            p += len + 1;
        }
        FreeEnvironmentStringsW(raw);
    }
    entries.push_back(L"TEMP=" + temp_w);
    entries.push_back(L"TMP=" + temp_w);
    std::wstring block;
    for (const auto& e : entries) {
        block.append(e);
        block.push_back(L'\0');
    }
    block.push_back(L'\0');
    return block;
}

void remove_profile_with_retry(
    const std::filesystem::path& profile,
    std::chrono::steady_clock::time_point deadline) {
    if (profile.empty()) return;
    // A profile can still be locked after the job becomes empty. Do not give
    // cleanup a second independent timeout or fail early while time remains.
    for (int delay = 25; ; delay = (std::min)(500, delay * 2)) {
        std::error_code ec;
        std::filesystem::remove_all(profile, ec);
        if (!ec) return;
        const auto error = ec.value();
        const auto now = std::chrono::steady_clock::now();
        if (now >= deadline ||
            (error != ERROR_SHARING_VIOLATION && error != ERROR_LOCK_VIOLATION &&
             error != ERROR_ACCESS_DENIED && error != ERROR_DIR_NOT_EMPTY)) {
            throw VerifierError::path_io(profile, ec.message());
        }
        std::this_thread::sleep_until((std::min)(deadline, now + std::chrono::milliseconds(delay)));
    }
}

} // namespace

std::filesystem::path discover_chromium_executable(
    const std::optional<std::filesystem::path>& override_path) {
    if (override_path.has_value()) {
        if (auto found = executable_file(*override_path)) {
            return *found;
        }
        throw VerifierError::browser(
            "Chromium executable was not found at " + kaiwu::base::path_to_utf8(*override_path));
    }
    if (auto env_exe = kaiwu::base::get_env_utf8("PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH")) {
        if (!env_exe->empty()) {
            if (auto found = executable_file(kaiwu::base::path_from_utf8(*env_exe))) {
                return *found;
            }
        }
    }
    std::vector<std::filesystem::path> caches;
    if (auto browsers_path = kaiwu::base::get_env_utf8("PLAYWRIGHT_BROWSERS_PATH")) {
        if (!browsers_path->empty() && *browsers_path != "0") {
            caches.push_back(kaiwu::base::path_from_utf8(*browsers_path));
        }
    }
    if (auto local_app = kaiwu::base::get_env_utf8("LOCALAPPDATA")) {
        if (!local_app->empty()) {
            caches.push_back(kaiwu::base::path_from_utf8(*local_app) / L"ms-playwright");
        }
    }
    for (std::string_view prefix : {"chromium_headless_shell-", "chromium-"}) {
        for (const auto& cache : caches) {
            if (auto found = cached_chromium(cache, prefix)) {
                return *found;
            }
        }
    }
    if (auto sys = system_chromium()) {
        return *sys;
    }
    throw VerifierError::browser("No local Chromium executable found");
}

struct BrowserProcess::Impl {
    HANDLE job = nullptr;
    HANDLE process = nullptr;
    HANDLE stderr_read = nullptr;
    std::filesystem::path profile;
    DevToolsEndpoint endpoint;
    std::thread stderr_thread;
    bool stopped = false;

    void stop(bool throw_on_error,
              std::optional<std::chrono::steady_clock::time_point> deadline = std::nullopt) {
        if (stopped) return;
        stopped = true;

        std::string first_error;
        auto record_err = [&](std::string msg) {
            if (first_error.empty()) first_error = std::move(msg);
        };

        // A standalone browser has no outer probe deadline. Give it one
        // bounded cleanup interval. Probes always pass their own deadline.
        const auto end = deadline.value_or(
            std::chrono::steady_clock::now() + std::chrono::milliseconds(DEFAULT_TIMEOUT_MS));
        auto remaining = [&](DWORD cap = INT32_MAX) -> DWORD {
            const auto left = std::chrono::duration_cast<std::chrono::milliseconds>(
                end - std::chrono::steady_clock::now()).count();
            return static_cast<DWORD>(std::clamp<int64_t>(left, 0, cap));
        };
        // Closing the page's CDP socket does not close Chromium. Give the owned
        // browser a chance to flush its profile before terminating the job tree.
        if (process && endpoint.port && remaining() > 0 && WaitForSingleObject(process, 0) == WAIT_TIMEOUT) {
            try {
                kaiwu::base::WsConnectOptions opts;
                opts.connect_timeout_ms = opts.read_timeout_ms = opts.write_timeout_ms = remaining(1000);
                kaiwu::base::WsClient control;
                if (control.connect(endpoint.url, opts) &&
                    control.send_text(R"({"id":1,"method":"Browser.close"})")) {
                    WaitForSingleObject(process, remaining(3000));
                }
            } catch (const std::exception&) {
                // The browser may already be unresponsive. Job cleanup remains mandatory.
            }
        }
        if (job != nullptr) {
            if (!TerminateJobObject(job, 1)) {
                record_err("Could not terminate Chromium process tree: " + win32_err(GetLastError()));
            }
        }
        if (process != nullptr) {
            // TerminateJobObject is asynchronous. Pending profile I/O can keep the
            // main process alive after the job count drops to zero. This wait
            // remains inside the verifier's original end-to-end deadline.
            const DWORD wait = WaitForSingleObject(process, remaining());
            if (wait == WAIT_FAILED) {
                record_err("Waiting for Chromium failed: " + win32_err(GetLastError()));
            } else if (wait == WAIT_TIMEOUT) {
                record_err("Chromium process did not exit before the shutdown deadline: " +
                           kaiwu::base::path_to_utf8(profile));
            }
        }
        if (job != nullptr) {
            const auto job_deadline = std::chrono::steady_clock::now() +
                std::chrono::milliseconds(remaining(3000));
            for (;;) {
                JOBOBJECT_BASIC_ACCOUNTING_INFORMATION acct{};
                if (!QueryInformationJobObject(
                        job,
                        JobObjectBasicAccountingInformation,
                        &acct,
                        sizeof(acct),
                        nullptr)) {
                    record_err("QueryInformationJobObject failed: " + win32_err(GetLastError()));
                    break;
                }
                if (acct.ActiveProcesses == 0) break;
                if (std::chrono::steady_clock::now() >= job_deadline) {
                    record_err("Chromium Job Object still contains active processes");
                    break;
                }
                std::this_thread::sleep_for(std::chrono::milliseconds(10));
            }
        }
        if (stderr_thread.joinable()) {
            stderr_thread.join();
        }
        if (stderr_read != nullptr) {
            CloseHandle(stderr_read);
            stderr_read = nullptr;
        }
        if (process != nullptr) {
            CloseHandle(process);
            process = nullptr;
        }
        if (job != nullptr) {
            CloseHandle(job);
            job = nullptr;
        }
        if (!profile.empty()) {
            auto p = std::move(profile);
            profile.clear();
            try {
                remove_profile_with_retry(p, end);
            } catch (const std::exception& ex) {
                record_err(ex.what());
            }
        }
        if (throw_on_error && !first_error.empty()) {
            throw VerifierError::browser(first_error);
        }
    }

    ~Impl() { stop(false); }
};

BrowserProcess::BrowserProcess(std::unique_ptr<Impl> impl) : impl_(std::move(impl)) {}
BrowserProcess::~BrowserProcess() = default;
BrowserProcess::BrowserProcess(BrowserProcess&&) noexcept = default;
BrowserProcess& BrowserProcess::operator=(BrowserProcess&&) noexcept = default;

BrowserProcess BrowserProcess::launch(
    const std::filesystem::path& executable,
    std::string_view artifact_origin,
    std::string_view artifact_host,
    uint64_t deadline_ms) {
    if (!is_loopback_host_port(artifact_host) ||
        artifact_origin != (std::string("http://") + std::string(artifact_host))) {
        throw VerifierError::input("Chromium requires the loopback artifact server as its proxy");
    }

    auto impl = std::make_unique<Impl>();
    impl->profile = kaiwu::base::create_temp_dir("kaiwu-verifier-");

    // 1. Create anonymous Win32 Job Object with KILL_ON_JOB_CLOSE.
    HANDLE job = CreateJobObjectW(nullptr, nullptr);
    if (!job) {
        throw VerifierError::io("CreateJobObjectW failed: " + win32_err(GetLastError()));
    }
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    if (!SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof(limits))) {
        DWORD err = GetLastError();
        CloseHandle(job);
        throw VerifierError::io("SetInformationJobObject failed: " + win32_err(err));
    }
    impl->job = job;

    // 2. Build argument list (strictly isolated profile & loopback blackhole proxy).
    std::vector<std::wstring> args;
    std::wstring stem = executable.stem().wstring();
    std::string stem_lower = kaiwu::base::to_lower_ascii(kaiwu::base::wide_to_utf8(stem));
    if (stem_lower != "chrome-headless-shell") {
        args.push_back(L"--headless=new");
    }
    args.push_back(L"--user-data-dir=" + impl->profile.wstring());
    static constexpr const wchar_t* kFlags[] = {
        L"--remote-debugging-port=0",
        L"--remote-debugging-address=127.0.0.1",
        L"--no-first-run",
        L"--no-default-browser-check",
        L"--disable-quic",
        L"--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
        L"--disable-background-networking",
        L"--disable-component-update",
        L"--disable-sync",
        L"--disable-default-apps",
        L"--disable-domain-reliability",
        L"--disable-breakpad",
        L"--disable-crash-reporter",
        L"--metrics-recording-only",
        L"--disable-features=AutofillServerCommunication,OptimizationHints,MediaRouter,DialMediaRouteProvider",
        L"--use-angle=swiftshader",
        L"--enable-unsafe-swiftshader",
        L"--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
    };
    for (const wchar_t* flag : kFlags) {
        args.emplace_back(flag);
    }
    args.push_back(L"--proxy-server=" + kaiwu::base::utf8_to_wide(artifact_origin));
    args.push_back(L"--proxy-bypass-list=<-loopback>;" + kaiwu::base::utf8_to_wide(artifact_host));
    args.push_back(L"about:blank");

    std::wstring cmdline = kaiwu::base::build_windows_command_line(executable.wstring(), args);
    std::wstring env_block = build_env_block_with_temp(impl->profile);

    // 3. Create pipes: NUL for stdin/stdout, pipe for stderr.
    SECURITY_ATTRIBUTES sa{};
    sa.nLength = sizeof(sa);
    sa.bInheritHandle = TRUE;

    HANDLE stderr_r = nullptr;
    HANDLE stderr_w = nullptr;
    if (!CreatePipe(&stderr_r, &stderr_w, &sa, 0)) {
        throw VerifierError::io("CreatePipe failed: " + win32_err(GetLastError()));
    }
    SetHandleInformation(stderr_r, HANDLE_FLAG_INHERIT, 0);

    HANDLE nul_in = CreateFileW(L"NUL", GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE, &sa, OPEN_EXISTING, 0, nullptr);
    HANDLE nul_out = CreateFileW(L"NUL", GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, &sa, OPEN_EXISTING, 0, nullptr);

    STARTUPINFOW si{};
    si.cb = sizeof(si);
    si.dwFlags = STARTF_USESTDHANDLES;
    si.hStdInput = nul_in;
    si.hStdOutput = nul_out;
    si.hStdError = stderr_w;

    PROCESS_INFORMATION pi{};
    std::vector<wchar_t> cmd_mut(cmdline.begin(), cmdline.end());
    cmd_mut.push_back(L'\0');

    // Inheriting the disposable profile as cwd keeps it locked during child
    // shutdown. The browser binaries are stable, data and TEMP remain isolated.
    const auto program_dir = executable.parent_path();
    BOOL created = CreateProcessW(
        executable.c_str(),
        cmd_mut.data(),
        nullptr,
        nullptr,
        TRUE,
        CREATE_SUSPENDED | CREATE_NO_WINDOW | CREATE_UNICODE_ENVIRONMENT,
        env_block.data(),
        program_dir.c_str(),
        &si,
        &pi);
    DWORD create_err = GetLastError();
    if (nul_in != INVALID_HANDLE_VALUE) CloseHandle(nul_in);
    if (nul_out != INVALID_HANDLE_VALUE) CloseHandle(nul_out);
    CloseHandle(stderr_w);

    if (!created) {
        CloseHandle(stderr_r);
        throw VerifierError::path_io(executable, win32_err(create_err));
    }

    impl->process = pi.hProcess;
    impl->stderr_read = stderr_r;

    // Assign suspended process to Job Object before resuming its main thread so
    // zero descendants can escape the process tree.
    if (!AssignProcessToJobObject(impl->job, pi.hProcess)) {
        DWORD err = GetLastError();
        TerminateProcess(pi.hProcess, 1);
        CloseHandle(pi.hThread);
        throw VerifierError::path_io(executable, "AssignProcessToJobObject failed: " + win32_err(err));
    }
    DWORD prev_suspend = ResumeThread(pi.hThread);
    CloseHandle(pi.hThread);
    if (prev_suspend == static_cast<DWORD>(-1)) {
        DWORD err = GetLastError();
        throw VerifierError::path_io(executable, "ResumeThread failed: " + win32_err(err));
    }

    // 4. Spawn stderr reader thread to capture "DevTools listening on ws://..." and keep draining pipe.
    struct HandshakeState {
        std::mutex mu;
        std::condition_variable cv;
        bool done = false;
        std::optional<DevToolsEndpoint> endpoint;
        std::string error;
    };
    auto hs = std::make_shared<HandshakeState>();

    HANDLE pipe_for_thread = impl->stderr_read;
    impl->stderr_thread = std::thread([pipe_for_thread, hs]() {
        std::deque<std::string> recent;
        std::string pending;
        char buf[1024];
        bool resolved = false;

        auto process_line = [&](const std::string& raw_line) {
            std::string trimmed = kaiwu::base::trim_ascii(raw_line);
            static constexpr std::string_view kPrefix = "DevTools listening on ";
            if (!resolved && kaiwu::base::starts_with(trimmed, kPrefix)) {
                resolved = true;
                std::string_view addr = std::string_view(trimmed).substr(kPrefix.size());
                try {
                    auto ep = parse_endpoint(addr);
                    std::lock_guard<std::mutex> lk(hs->mu);
                    hs->endpoint = std::move(ep);
                    hs->done = true;
                } catch (const std::exception& ex) {
                    std::lock_guard<std::mutex> lk(hs->mu);
                    hs->error = ex.what();
                    hs->done = true;
                }
                hs->cv.notify_all();
            } else if (!resolved) {
                if (recent.size() == 8) recent.pop_front();
                recent.push_back(raw_line.size() > 500 ? raw_line.substr(0, 500) : raw_line);
            }
        };

        for (;;) {
            DWORD got = 0;
            BOOL ok = ReadFile(pipe_for_thread, buf, sizeof(buf), &got, nullptr);
            if (!ok || got == 0) break;
            pending.append(buf, got);
            size_t nl = 0;
            while ((nl = pending.find('\n')) != std::string::npos) {
                std::string line = pending.substr(0, nl);
                if (!line.empty() && line.back() == '\r') line.pop_back();
                pending.erase(0, nl + 1);
                process_line(line);
            }
        }
        if (!pending.empty()) {
            if (pending.back() == '\r') pending.pop_back();
            process_line(pending);
        }
        if (!resolved) {
            std::string detail;
            for (size_t i = 0; i < recent.size(); ++i) {
                if (i > 0) detail += "\n";
                detail += recent[i];
            }
            std::lock_guard<std::mutex> lk(hs->mu);
            hs->error = "Chromium exited before DevTools was available: " + detail;
            hs->done = true;
            hs->cv.notify_all();
        }
    });

    {
        std::unique_lock<std::mutex> lk(hs->mu);
        bool signaled = hs->cv.wait_for(
            lk, std::chrono::milliseconds(deadline_ms), [&]() { return hs->done; });
        if (!signaled) {
            throw VerifierError::timeout("Chromium startup");
        }
        if (!hs->endpoint.has_value()) {
            throw VerifierError::browser(
                hs->error.empty() ? "Chromium stderr reader exited" : hs->error);
        }
        impl->endpoint = std::move(*hs->endpoint);
    }

    return BrowserProcess(std::move(impl));
}

const DevToolsEndpoint& BrowserProcess::endpoint() const noexcept {
    return impl_->endpoint;
}

const std::filesystem::path& BrowserProcess::profile_dir() const noexcept {
    return impl_->profile;
}

bool BrowserProcess::is_running() const {
    if (!impl_ || impl_->process == nullptr) return false;
    return WaitForSingleObject(impl_->process, 0) == WAIT_TIMEOUT;
}

void BrowserProcess::shutdown(std::optional<std::chrono::steady_clock::time_point> deadline) {
    if (impl_) impl_->stop(true, deadline);
}

} // namespace kaiwu::verifier
