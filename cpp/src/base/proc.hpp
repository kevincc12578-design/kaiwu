#pragma once

#include <cstdint>
#include <filesystem>
#include <map>
#include <memory>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::base {

struct ProcessOptions {
    std::filesystem::path executable;
    std::vector<std::string> args; // UTF-8 arguments (excluding argv[0]), escaped safely without shell
    std::optional<std::filesystem::path> cwd;
    std::map<std::string, std::string> env_overrides;
    std::vector<std::string> env_remove;
    bool inherit_env = true;
    std::string stdin_data;
    int timeout_ms = 0; // <= 0 means no timeout
    bool merge_stderr = false;
    bool hide_window = true;
};

struct ProcessResult {
    bool spawned = false;
    bool timed_out = false;
    int exit_code = -1;
    std::string stdout_str;
    std::string stderr_str;
    std::string error;

    bool ok() const noexcept { return spawned && !timed_out && exit_code == 0; }
};

// Runs a child process directly via Win32 CreateProcessW (no cmd.exe shell interpolation).
// Captures stdout/stderr concurrently without pipe deadlock and kills the entire process tree on timeout.
ProcessResult run_process(const ProcessOptions& opts);

// Managed long-running child process (e.g., isolated headless Chromium or background daemon).
class ChildProcess {
public:
    ChildProcess();
    ~ChildProcess();

    ChildProcess(const ChildProcess&) = delete;
    ChildProcess& operator=(const ChildProcess&) = delete;
    ChildProcess(ChildProcess&&) noexcept;
    ChildProcess& operator=(ChildProcess&&) noexcept;

    static std::optional<ChildProcess> spawn(
        const ProcessOptions& opts,
        bool pipe_stdin = false,
        bool pipe_stdout = true,
        bool pipe_stderr = true,
        std::string* error_out = nullptr);

    bool is_valid() const noexcept;
    bool is_running() const;
    uint32_t pid() const noexcept;

    bool write_stdin(std::string_view data);
    void close_stdin();

    // Reads a single line (without trailing CR/LF) from stdout/stderr up to timeout_ms (<0 infinite).
    // Returns false on EOF or timeout (use is_running() to distinguish).
    bool read_stdout_line(std::string& line, int timeout_ms = -1);
    bool read_stderr_line(std::string& line, int timeout_ms = -1);

    std::string drain_stdout();
    std::string drain_stderr();

    // Waits for process exit; returns true if exited within timeout_ms (<0 infinite).
    bool wait(int timeout_ms = -1, int* exit_code_out = nullptr);

    // Terminates the child and all descendant processes via Win32 Job Object.
    void terminate();

    // Releases ownership so destructor will not terminate the process (useful for daemons).
    void detach();

private:
    struct Impl;
    std::unique_ptr<Impl> impl_;
};

// Exact inverse of Windows CommandLineToArgvW argument splitting rules.
std::wstring quote_windows_arg(std::wstring_view arg);
std::wstring build_windows_command_line(
    std::wstring_view executable,
    const std::vector<std::wstring>& args);

// Searches PATH (and PATHEXT on Windows) for an executable name.
std::optional<std::filesystem::path> find_executable_in_path(std::string_view name);

// Full path to the running executable.
std::filesystem::path current_executable_path();

} // namespace kaiwu::base
