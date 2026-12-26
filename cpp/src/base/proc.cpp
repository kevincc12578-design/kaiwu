#include "base/proc.hpp"

#include <windows.h>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <condition_variable>
#include <deque>
#include <map>
#include <mutex>
#include <thread>

#include "base/fs_util.hpp"

namespace kaiwu::base {

namespace {

std::string format_win32_err(DWORD err) {
    LPWSTR buf = nullptr;
    DWORD len = FormatMessageW(
        FORMAT_MESSAGE_ALLOCATE_BUFFER | FORMAT_MESSAGE_FROM_SYSTEM | FORMAT_MESSAGE_IGNORE_INSERTS,
        nullptr,
        err,
        MAKELANGID(LANG_NEUTRAL, SUBLANG_DEFAULT),
        reinterpret_cast<LPWSTR>(&buf),
        0,
        nullptr);
    std::string out;
    if (len > 0 && buf != nullptr) {
        out = wide_to_utf8(std::wstring_view(buf, len));
        LocalFree(buf);
        while (!out.empty() && (out.back() == '\r' || out.back() == '\n' || out.back() == ' ')) {
            out.pop_back();
        }
    } else {
        out = "Win32 error " + std::to_string(err);
    }
    return out;
}

struct CaseInsensitiveLessW {
    bool operator()(const std::wstring& a, const std::wstring& b) const {
        return _wcsicmp(a.c_str(), b.c_str()) < 0;
    }
};

std::wstring build_environment_block(const ProcessOptions& opts) {
    std::map<std::wstring, std::wstring, CaseInsensitiveLessW> env_map;
    if (opts.inherit_env) {
        LPWCH env_strings = GetEnvironmentStringsW();
        if (env_strings != nullptr) {
            const wchar_t* p = env_strings;
            while (*p != L'\0') {
                std::wstring_view entry(p);
                p += entry.size() + 1;
                // Preserve special Windows drive entries like "=C:=C:\..."
                size_t eq = entry.find(L'=', entry.starts_with(L'=') ? 1 : 0);
                if (eq != std::wstring_view::npos) {
                    env_map[std::wstring(entry.substr(0, eq))] = std::wstring(entry.substr(eq + 1));
                }
            }
            FreeEnvironmentStringsW(env_strings);
        }
    }
    for (const auto& rem : opts.env_remove) {
        env_map.erase(utf8_to_wide(rem));
    }
    for (const auto& [k, v] : opts.env_overrides) {
        env_map[utf8_to_wide(k)] = utf8_to_wide(v);
    }

    std::wstring block;
    for (const auto& [k, v] : env_map) {
        block += k;
        block.push_back(L'=');
        block += v;
        block.push_back(L'\0');
    }
    if (block.empty()) block.push_back(L'\0');
    block.push_back(L'\0');
    return block;
}

std::optional<std::filesystem::path> resolve_executable_path(const std::filesystem::path& exe) {
    if (exe.empty()) return std::nullopt;
    std::error_code ec;
    if (exe.has_parent_path()) {
        if (std::filesystem::is_regular_file(exe, ec)) return exe;
        auto with_exe = exe;
        with_exe += L".exe";
        if (std::filesystem::is_regular_file(with_exe, ec)) return with_exe;
        return std::nullopt;
    }
    return find_executable_in_path(path_to_utf8(exe));
}

void read_pipe_all(HANDLE h, std::string& out) {
    char buf[8192];
    DWORD n = 0;
    while (ReadFile(h, buf, sizeof(buf), &n, nullptr) && n > 0) {
        out.append(buf, n);
    }
}

struct PipeLineReader {
    HANDLE handle = INVALID_HANDLE_VALUE;
    std::thread reader_thread;
    std::mutex mu;
    std::condition_variable cv;
    std::string buffer;
    bool eof = false;

    void start(HANDLE h) {
        handle = h;
        reader_thread = std::thread([this]() {
            char chunk[4096];
            DWORD n = 0;
            while (ReadFile(handle, chunk, sizeof(chunk), &n, nullptr) && n > 0) {
                std::lock_guard<std::mutex> lk(mu);
                buffer.append(chunk, n);
                cv.notify_all();
            }
            {
                std::lock_guard<std::mutex> lk(mu);
                eof = true;
                cv.notify_all();
            }
        });
    }

    void stop() {
        if (handle != INVALID_HANDLE_VALUE) {
            CancelIoEx(handle, nullptr);
            CloseHandle(handle);
            handle = INVALID_HANDLE_VALUE;
        }
        if (reader_thread.joinable()) {
            reader_thread.join();
        }
    }

    ~PipeLineReader() { stop(); }

    bool read_line(std::string& line, int timeout_ms) {
        std::unique_lock<std::mutex> lk(mu);
        auto has_line_or_eof = [&]() {
            return buffer.find('\n') != std::string::npos || eof;
        };
        if (timeout_ms < 0) {
            cv.wait(lk, has_line_or_eof);
        } else {
            if (!cv.wait_for(lk, std::chrono::milliseconds(timeout_ms), has_line_or_eof)) {
                return false;
            }
        }
        size_t nl = buffer.find('\n');
        if (nl != std::string::npos) {
            line = buffer.substr(0, nl);
            buffer.erase(0, nl + 1);
            if (!line.empty() && line.back() == '\r') line.pop_back();
            return true;
        }
        if (!buffer.empty()) {
            line = std::move(buffer);
            buffer.clear();
            if (!line.empty() && line.back() == '\r') line.pop_back();
            return true;
        }
        return false;
    }

    std::string drain() {
        std::lock_guard<std::mutex> lk(mu);
        std::string out = std::move(buffer);
        buffer.clear();
        return out;
    }
};

} // namespace

std::wstring quote_windows_arg(std::wstring_view arg) {
    if (arg.empty()) return L"\"\"";
    bool needs_quotes = false;
    for (wchar_t c : arg) {
        if (c == L' ' || c == L'\t' || c == L'\n' || c == L'\v' || c == L'"') {
            needs_quotes = true;
            break;
        }
    }
    if (!needs_quotes) return std::wstring(arg);

    std::wstring out;
    out.push_back(L'"');
    size_t backslashes = 0;
    for (wchar_t c : arg) {
        if (c == L'\\') {
            ++backslashes;
        } else if (c == L'"') {
            out.append(backslashes * 2 + 1, L'\\');
            out.push_back(L'"');
            backslashes = 0;
        } else {
            if (backslashes > 0) {
                out.append(backslashes, L'\\');
                backslashes = 0;
            }
            out.push_back(c);
        }
    }
    if (backslashes > 0) {
        out.append(backslashes * 2, L'\\');
    }
    out.push_back(L'"');
    return out;
}

std::wstring build_windows_command_line(
    std::wstring_view executable,
    const std::vector<std::wstring>& args) {
    std::wstring cmd = quote_windows_arg(executable);
    for (const auto& a : args) {
        cmd.push_back(L' ');
        cmd += quote_windows_arg(a);
    }
    return cmd;
}

std::optional<std::filesystem::path> find_executable_in_path(std::string_view name) {
    if (name.empty()) return std::nullopt;
    std::wstring wname = utf8_to_wide(name);

    auto search_one = [](const std::wstring& candidate) -> std::optional<std::filesystem::path> {
        DWORD needed = SearchPathW(nullptr, candidate.c_str(), nullptr, 0, nullptr, nullptr);
        if (needed == 0) return std::nullopt;
        std::wstring buf(needed, L'\0');
        DWORD actual = SearchPathW(nullptr, candidate.c_str(), nullptr, needed, buf.data(), nullptr);
        if (actual == 0) return std::nullopt;
        buf.resize(actual);
        return std::filesystem::path(buf);
    };

    if (auto p = search_one(wname)) return p;
    if (wname.find(L'.') == std::wstring::npos) {
        if (auto p = search_one(wname + L".exe")) return p;
        if (auto p = search_one(wname + L".cmd")) return p;
        if (auto p = search_one(wname + L".bat")) return p;
    }
    return std::nullopt;
}

std::filesystem::path current_executable_path() {
    wchar_t buf[MAX_PATH * 4]{};
    DWORD n = GetModuleFileNameW(nullptr, buf, static_cast<DWORD>(std::size(buf)));
    if (n == 0 || n >= std::size(buf)) return {};
    return std::filesystem::path(std::wstring_view(buf, n));
}

ProcessResult run_process(const ProcessOptions& opts) {
    ProcessResult res;
    auto resolved = resolve_executable_path(opts.executable);
    if (!resolved) {
        res.error = "Executable not found: " + path_to_utf8(opts.executable);
        return res;
    }

    SECURITY_ATTRIBUTES sa{};
    sa.nLength = sizeof(sa);
    sa.bInheritHandle = TRUE;

    HANDLE stdin_rd = INVALID_HANDLE_VALUE, stdin_wr = INVALID_HANDLE_VALUE;
    HANDLE stdout_rd = INVALID_HANDLE_VALUE, stdout_wr = INVALID_HANDLE_VALUE;
    HANDLE stderr_rd = INVALID_HANDLE_VALUE, stderr_wr = INVALID_HANDLE_VALUE;

    auto cleanup_pipes = [&]() {
        auto close_if = [](HANDLE& h) {
            if (h != INVALID_HANDLE_VALUE && h != nullptr) {
                CloseHandle(h);
                h = INVALID_HANDLE_VALUE;
            }
        };
        close_if(stdin_rd);
        close_if(stdin_wr);
        close_if(stdout_rd);
        close_if(stdout_wr);
        close_if(stderr_rd);
        close_if(stderr_wr);
    };

    if (!CreatePipe(&stdin_rd, &stdin_wr, &sa, 0) ||
        !SetHandleInformation(stdin_wr, HANDLE_FLAG_INHERIT, 0)) {
        res.error = "CreatePipe(stdin) failed: " + format_win32_err(GetLastError());
        cleanup_pipes();
        return res;
    }
    if (!CreatePipe(&stdout_rd, &stdout_wr, &sa, 0) ||
        !SetHandleInformation(stdout_rd, HANDLE_FLAG_INHERIT, 0)) {
        res.error = "CreatePipe(stdout) failed: " + format_win32_err(GetLastError());
        cleanup_pipes();
        return res;
    }
    if (!opts.merge_stderr) {
        if (!CreatePipe(&stderr_rd, &stderr_wr, &sa, 0) ||
            !SetHandleInformation(stderr_rd, HANDLE_FLAG_INHERIT, 0)) {
            res.error = "CreatePipe(stderr) failed: " + format_win32_err(GetLastError());
            cleanup_pipes();
            return res;
        }
    }

    std::vector<std::wstring> wargs;
    wargs.reserve(opts.args.size());
    for (const auto& a : opts.args) wargs.push_back(utf8_to_wide(a));
    std::wstring cmdline = build_windows_command_line(resolved->wstring(), wargs);

    std::wstring env_block;
    LPVOID env_ptr = nullptr;
    if (!opts.inherit_env || !opts.env_overrides.empty() || !opts.env_remove.empty()) {
        env_block = build_environment_block(opts);
        env_ptr = env_block.data();
    }

    std::wstring cwd_w;
    LPCWSTR cwd_ptr = nullptr;
    if (opts.cwd) {
        cwd_w = opts.cwd->wstring();
        cwd_ptr = cwd_w.c_str();
    }

    STARTUPINFOW si{};
    si.cb = sizeof(si);
    si.dwFlags = STARTF_USESTDHANDLES;
    si.hStdInput = stdin_rd;
    si.hStdOutput = stdout_wr;
    si.hStdError = opts.merge_stderr ? stdout_wr : stderr_wr;

    DWORD creation_flags = CREATE_SUSPENDED | CREATE_UNICODE_ENVIRONMENT;
    if (opts.hide_window) creation_flags |= CREATE_NO_WINDOW;

    PROCESS_INFORMATION pi{};
    if (!CreateProcessW(
            resolved->c_str(),
            cmdline.data(),
            nullptr,
            nullptr,
            TRUE,
            creation_flags,
            env_ptr,
            cwd_ptr,
            &si,
            &pi)) {
        res.error = "CreateProcessW failed: " + format_win32_err(GetLastError());
        cleanup_pipes();
        return res;
    }

    // Close child ends in parent immediately so EOF propagates properly.
    CloseHandle(stdin_rd);
    stdin_rd = INVALID_HANDLE_VALUE;
    CloseHandle(stdout_wr);
    stdout_wr = INVALID_HANDLE_VALUE;
    if (stderr_wr != INVALID_HANDLE_VALUE) {
        CloseHandle(stderr_wr);
        stderr_wr = INVALID_HANDLE_VALUE;
    }

    HANDLE job = CreateJobObjectW(nullptr, nullptr);
    bool in_job = false;
    if (job != nullptr) {
        JOBOBJECT_EXTENDED_LIMIT_INFORMATION jeli{};
        jeli.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        SetInformationJobObject(job, JobObjectExtendedLimitInformation, &jeli, sizeof(jeli));
        in_job = (AssignProcessToJobObject(job, pi.hProcess) != 0);
    }

    ResumeThread(pi.hThread);
    CloseHandle(pi.hThread);
    res.spawned = true;

    std::thread t_stdout([&]() { read_pipe_all(stdout_rd, res.stdout_str); });
    std::thread t_stderr;
    if (!opts.merge_stderr) {
        t_stderr = std::thread([&]() { read_pipe_all(stderr_rd, res.stderr_str); });
    }
    std::thread t_stdin([&]() {
        size_t off = 0;
        while (off < opts.stdin_data.size()) {
            DWORD chunk = static_cast<DWORD>(std::min<size_t>(opts.stdin_data.size() - off, 65536));
            DWORD written = 0;
            if (!WriteFile(stdin_wr, opts.stdin_data.data() + off, chunk, &written, nullptr) || written == 0) {
                break;
            }
            off += written;
        }
        CloseHandle(stdin_wr);
        stdin_wr = INVALID_HANDLE_VALUE;
    });

    DWORD wait_ms = (opts.timeout_ms > 0) ? static_cast<DWORD>(opts.timeout_ms) : INFINITE;
    DWORD wait_rc = WaitForSingleObject(pi.hProcess, wait_ms);
    if (wait_rc == WAIT_TIMEOUT) {
        res.timed_out = true;
        if (in_job && job != nullptr) {
            TerminateJobObject(job, 1);
        } else {
            TerminateProcess(pi.hProcess, 1);
        }
        WaitForSingleObject(pi.hProcess, 5000);
    }

    DWORD exit_code = 0;
    if (GetExitCodeProcess(pi.hProcess, &exit_code)) {
        res.exit_code = static_cast<int>(exit_code);
    }

    if (t_stdin.joinable()) t_stdin.join();
    if (t_stdout.joinable()) t_stdout.join();
    if (t_stderr.joinable()) t_stderr.join();

    CloseHandle(pi.hProcess);
    if (job != nullptr) CloseHandle(job);
    cleanup_pipes();
    return res;
}

// --- ChildProcess ---

struct ChildProcess::Impl {
    HANDLE process = INVALID_HANDLE_VALUE;
    HANDLE job = nullptr;
    bool in_job = false;
    bool detached = false;
    uint32_t pid = 0;
    HANDLE stdin_wr = INVALID_HANDLE_VALUE;
    std::unique_ptr<PipeLineReader> stdout_reader;
    std::unique_ptr<PipeLineReader> stderr_reader;

    void close_stdin() {
        if (stdin_wr != INVALID_HANDLE_VALUE) {
            CloseHandle(stdin_wr);
            stdin_wr = INVALID_HANDLE_VALUE;
        }
    }

    void terminate() {
        close_stdin();
        if (process != INVALID_HANDLE_VALUE) {
            if (in_job && job != nullptr) {
                TerminateJobObject(job, 1);
            } else {
                TerminateProcess(process, 1);
            }
            WaitForSingleObject(process, 5000);
        }
    }

    ~Impl() {
        if (!detached) {
            terminate();
        } else {
            close_stdin();
        }
        if (stdout_reader) stdout_reader->stop();
        if (stderr_reader) stderr_reader->stop();
        if (job != nullptr) {
            if (detached) {
                JOBOBJECT_EXTENDED_LIMIT_INFORMATION jeli{};
                SetInformationJobObject(job, JobObjectExtendedLimitInformation, &jeli, sizeof(jeli));
            }
            CloseHandle(job);
            job = nullptr;
        }
        if (process != INVALID_HANDLE_VALUE) {
            CloseHandle(process);
            process = INVALID_HANDLE_VALUE;
        }
    }
};

ChildProcess::ChildProcess() = default;
ChildProcess::~ChildProcess() = default;
ChildProcess::ChildProcess(ChildProcess&&) noexcept = default;
ChildProcess& ChildProcess::operator=(ChildProcess&&) noexcept = default;

std::optional<ChildProcess> ChildProcess::spawn(
    const ProcessOptions& opts,
    bool pipe_stdin,
    bool pipe_stdout,
    bool pipe_stderr,
    std::string* error_out) {
    auto resolved = resolve_executable_path(opts.executable);
    if (!resolved) {
        if (error_out) *error_out = "Executable not found: " + path_to_utf8(opts.executable);
        return std::nullopt;
    }

    SECURITY_ATTRIBUTES sa{};
    sa.nLength = sizeof(sa);
    sa.bInheritHandle = TRUE;

    HANDLE stdin_rd = INVALID_HANDLE_VALUE, stdin_wr = INVALID_HANDLE_VALUE;
    HANDLE stdout_rd = INVALID_HANDLE_VALUE, stdout_wr = INVALID_HANDLE_VALUE;
    HANDLE stderr_rd = INVALID_HANDLE_VALUE, stderr_wr = INVALID_HANDLE_VALUE;
    HANDLE nul_handle = INVALID_HANDLE_VALUE;

    auto close_all = [&]() {
        for (HANDLE* hp : {&stdin_rd, &stdin_wr, &stdout_rd, &stdout_wr, &stderr_rd, &stderr_wr, &nul_handle}) {
            if (*hp != INVALID_HANDLE_VALUE && *hp != nullptr) {
                CloseHandle(*hp);
                *hp = INVALID_HANDLE_VALUE;
            }
        }
    };

    if (!pipe_stdin || !pipe_stdout || !pipe_stderr) {
        nul_handle = CreateFileW(L"NUL", GENERIC_READ | GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, &sa, OPEN_EXISTING, 0, nullptr);
    }

    if (pipe_stdin) {
        if (!CreatePipe(&stdin_rd, &stdin_wr, &sa, 0) ||
            !SetHandleInformation(stdin_wr, HANDLE_FLAG_INHERIT, 0)) {
            if (error_out) *error_out = "CreatePipe(stdin) failed";
            close_all();
            return std::nullopt;
        }
    }
    if (pipe_stdout) {
        if (!CreatePipe(&stdout_rd, &stdout_wr, &sa, 0) ||
            !SetHandleInformation(stdout_rd, HANDLE_FLAG_INHERIT, 0)) {
            if (error_out) *error_out = "CreatePipe(stdout) failed";
            close_all();
            return std::nullopt;
        }
    }
    if (pipe_stderr) {
        if (!CreatePipe(&stderr_rd, &stderr_wr, &sa, 0) ||
            !SetHandleInformation(stderr_rd, HANDLE_FLAG_INHERIT, 0)) {
            if (error_out) *error_out = "CreatePipe(stderr) failed";
            close_all();
            return std::nullopt;
        }
    }

    std::vector<std::wstring> wargs;
    wargs.reserve(opts.args.size());
    for (const auto& a : opts.args) wargs.push_back(utf8_to_wide(a));
    std::wstring cmdline = build_windows_command_line(resolved->wstring(), wargs);

    std::wstring env_block;
    LPVOID env_ptr = nullptr;
    if (!opts.inherit_env || !opts.env_overrides.empty() || !opts.env_remove.empty()) {
        env_block = build_environment_block(opts);
        env_ptr = env_block.data();
    }

    std::wstring cwd_w;
    LPCWSTR cwd_ptr = nullptr;
    if (opts.cwd) {
        cwd_w = opts.cwd->wstring();
        cwd_ptr = cwd_w.c_str();
    }

    STARTUPINFOW si{};
    si.cb = sizeof(si);
    si.dwFlags = STARTF_USESTDHANDLES;
    si.hStdInput = pipe_stdin ? stdin_rd : nul_handle;
    si.hStdOutput = pipe_stdout ? stdout_wr : nul_handle;
    si.hStdError = pipe_stderr ? stderr_wr : (opts.merge_stderr && pipe_stdout ? stdout_wr : nul_handle);

    DWORD creation_flags = CREATE_SUSPENDED | CREATE_UNICODE_ENVIRONMENT;
    if (opts.hide_window) creation_flags |= CREATE_NO_WINDOW;

    PROCESS_INFORMATION pi{};
    if (!CreateProcessW(
            resolved->c_str(),
            cmdline.data(),
            nullptr,
            nullptr,
            TRUE,
            creation_flags,
            env_ptr,
            cwd_ptr,
            &si,
            &pi)) {
        if (error_out) *error_out = "CreateProcessW failed: " + format_win32_err(GetLastError());
        close_all();
        return std::nullopt;
    }

    if (stdin_rd != INVALID_HANDLE_VALUE) CloseHandle(stdin_rd);
    if (stdout_wr != INVALID_HANDLE_VALUE) CloseHandle(stdout_wr);
    if (stderr_wr != INVALID_HANDLE_VALUE) CloseHandle(stderr_wr);
    if (nul_handle != INVALID_HANDLE_VALUE) CloseHandle(nul_handle);

    auto impl = std::make_unique<Impl>();
    impl->process = pi.hProcess;
    impl->pid = pi.dwProcessId;
    impl->stdin_wr = stdin_wr;

    impl->job = CreateJobObjectW(nullptr, nullptr);
    if (impl->job != nullptr) {
        JOBOBJECT_EXTENDED_LIMIT_INFORMATION jeli{};
        jeli.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        SetInformationJobObject(impl->job, JobObjectExtendedLimitInformation, &jeli, sizeof(jeli));
        impl->in_job = (AssignProcessToJobObject(impl->job, pi.hProcess) != 0);
    }

    ResumeThread(pi.hThread);
    CloseHandle(pi.hThread);

    if (pipe_stdout && stdout_rd != INVALID_HANDLE_VALUE) {
        impl->stdout_reader = std::make_unique<PipeLineReader>();
        impl->stdout_reader->start(stdout_rd);
    }
    if (pipe_stderr && stderr_rd != INVALID_HANDLE_VALUE) {
        impl->stderr_reader = std::make_unique<PipeLineReader>();
        impl->stderr_reader->start(stderr_rd);
    }

    ChildProcess cp;
    cp.impl_ = std::move(impl);
    return cp;
}

bool ChildProcess::is_valid() const noexcept {
    return impl_ && impl_->process != INVALID_HANDLE_VALUE;
}

bool ChildProcess::is_running() const {
    if (!is_valid()) return false;
    return WaitForSingleObject(impl_->process, 0) == WAIT_TIMEOUT;
}

uint32_t ChildProcess::pid() const noexcept {
    return impl_ ? impl_->pid : 0;
}

bool ChildProcess::write_stdin(std::string_view data) {
    if (!impl_ || impl_->stdin_wr == INVALID_HANDLE_VALUE) return false;
    size_t off = 0;
    while (off < data.size()) {
        DWORD chunk = static_cast<DWORD>(std::min<size_t>(data.size() - off, 65536));
        DWORD written = 0;
        if (!WriteFile(impl_->stdin_wr, data.data() + off, chunk, &written, nullptr) || written == 0) {
            return false;
        }
        off += written;
    }
    return true;
}

void ChildProcess::close_stdin() {
    if (impl_) impl_->close_stdin();
}

bool ChildProcess::read_stdout_line(std::string& line, int timeout_ms) {
    if (!impl_ || !impl_->stdout_reader) return false;
    return impl_->stdout_reader->read_line(line, timeout_ms);
}

bool ChildProcess::read_stderr_line(std::string& line, int timeout_ms) {
    if (!impl_ || !impl_->stderr_reader) return false;
    return impl_->stderr_reader->read_line(line, timeout_ms);
}

std::string ChildProcess::drain_stdout() {
    if (!impl_ || !impl_->stdout_reader) return {};
    return impl_->stdout_reader->drain();
}

std::string ChildProcess::drain_stderr() {
    if (!impl_ || !impl_->stderr_reader) return {};
    return impl_->stderr_reader->drain();
}

bool ChildProcess::wait(int timeout_ms, int* exit_code_out) {
    if (!is_valid()) return true;
    DWORD ms = (timeout_ms < 0) ? INFINITE : static_cast<DWORD>(timeout_ms);
    DWORD rc = WaitForSingleObject(impl_->process, ms);
    if (rc != WAIT_OBJECT_0) return false;
    if (exit_code_out) {
        DWORD code = 0;
        if (GetExitCodeProcess(impl_->process, &code)) {
            *exit_code_out = static_cast<int>(code);
        }
    }
    return true;
}

void ChildProcess::terminate() {
    if (impl_) impl_->terminate();
}

void ChildProcess::detach() {
    if (impl_) impl_->detached = true;
}

} // namespace kaiwu::base
