#include "base/fs_util.hpp"

#include <windows.h>

#include <algorithm>
#include <array>
#include <chrono>
#include <cstdio>
#include <cstring>
#include <ctime>
#include <fstream>
#include <iomanip>
#include <sstream>
#include <thread>

#include "base/crypto.hpp"

namespace kaiwu::base {

namespace {

std::string format_win32_error(DWORD err) {
    if (err == 0) return "ok";
    LPWSTR buf = nullptr;
    DWORD len = FormatMessageW(
        FORMAT_MESSAGE_ALLOCATE_BUFFER | FORMAT_MESSAGE_FROM_SYSTEM | FORMAT_MESSAGE_IGNORE_INSERTS,
        nullptr,
        err,
        MAKELANGID(LANG_NEUTRAL, SUBLANG_DEFAULT),
        reinterpret_cast<LPWSTR>(&buf),
        0,
        nullptr);
    std::string msg;
    if (len > 0 && buf != nullptr) {
        msg = wide_to_utf8(std::wstring_view(buf, len));
        LocalFree(buf);
        while (!msg.empty() && (msg.back() == '\r' || msg.back() == '\n' || msg.back() == ' ')) {
            msg.pop_back();
        }
    } else {
        msg = "Win32 error " + std::to_string(err);
    }
    return msg;
}

void set_err(std::string* out, std::string msg) {
    if (out) *out = std::move(msg);
}

bool write_all_handle(HANDLE h, const uint8_t* data, size_t len, std::string* error_out) {
    size_t offset = 0;
    while (offset < len) {
        DWORD chunk = static_cast<DWORD>(std::min<size_t>(len - offset, 0x40000000u));
        DWORD written = 0;
        if (!WriteFile(h, data + offset, chunk, &written, nullptr)) {
            set_err(error_out, "WriteFile failed: " + format_win32_error(GetLastError()));
            return false;
        }
        offset += written;
    }
    return true;
}

int hex_val(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return 10 + (c - 'a');
    if (c >= 'A' && c <= 'F') return 10 + (c - 'A');
    return -1;
}

} // namespace

std::wstring utf8_to_wide(std::string_view utf8) {
    if (utf8.empty()) return {};
    int needed = MultiByteToWideChar(
        CP_UTF8, 0, utf8.data(), static_cast<int>(utf8.size()), nullptr, 0);
    if (needed <= 0) return {};
    std::wstring out(static_cast<size_t>(needed), L'\0');
    MultiByteToWideChar(
        CP_UTF8, 0, utf8.data(), static_cast<int>(utf8.size()), out.data(), needed);
    return out;
}

std::string wide_to_utf8(std::wstring_view wide) {
    if (wide.empty()) return {};
    int needed = WideCharToMultiByte(
        CP_UTF8, 0, wide.data(), static_cast<int>(wide.size()), nullptr, 0, nullptr, nullptr);
    if (needed <= 0) return {};
    std::string out(static_cast<size_t>(needed), '\0');
    WideCharToMultiByte(
        CP_UTF8, 0, wide.data(), static_cast<int>(wide.size()), out.data(), needed, nullptr, nullptr);
    return out;
}

std::filesystem::path path_from_utf8(std::string_view utf8) {
    return std::filesystem::path(utf8_to_wide(utf8));
}

std::string path_to_utf8(const std::filesystem::path& path) {
    return wide_to_utf8(path.wstring());
}

std::optional<std::string> get_env_utf8(std::string_view name) {
    std::wstring wname = utf8_to_wide(name);
    DWORD len = GetEnvironmentVariableW(wname.c_str(), nullptr, 0);
    if (len == 0) {
        if (GetLastError() == ERROR_ENVVAR_NOT_FOUND) return std::nullopt;
        return std::string();
    }
    std::wstring buf(len, L'\0');
    DWORD actual = GetEnvironmentVariableW(wname.c_str(), buf.data(), len);
    if (actual == 0 && GetLastError() == ERROR_ENVVAR_NOT_FOUND) return std::nullopt;
    buf.resize(actual);
    return wide_to_utf8(buf);
}

bool set_env_utf8(std::string_view name, std::string_view value) {
    std::wstring wname = utf8_to_wide(name);
    std::wstring wval = utf8_to_wide(value);
    return SetEnvironmentVariableW(wname.c_str(), wval.c_str()) != 0;
}

bool unset_env_utf8(std::string_view name) {
    std::wstring wname = utf8_to_wide(name);
    return SetEnvironmentVariableW(wname.c_str(), nullptr) != 0;
}

std::optional<std::vector<uint8_t>> read_file_bytes(
    const std::filesystem::path& path,
    std::string* error_out) {
    HANDLE h = CreateFileW(
        path.c_str(),
        GENERIC_READ,
        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
        nullptr,
        OPEN_EXISTING,
        FILE_ATTRIBUTE_NORMAL,
        nullptr);
    if (h == INVALID_HANDLE_VALUE) {
        set_err(error_out, "Failed to open file '" + path_to_utf8(path) + "': " + format_win32_error(GetLastError()));
        return std::nullopt;
    }
    LARGE_INTEGER file_size{};
    if (!GetFileSizeEx(h, &file_size)) {
        DWORD err = GetLastError();
        CloseHandle(h);
        set_err(error_out, "GetFileSizeEx failed: " + format_win32_error(err));
        return std::nullopt;
    }
    std::vector<uint8_t> buf(static_cast<size_t>(file_size.QuadPart));
    size_t offset = 0;
    while (offset < buf.size()) {
        DWORD chunk = static_cast<DWORD>(std::min<size_t>(buf.size() - offset, 0x40000000u));
        DWORD nread = 0;
        if (!ReadFile(h, buf.data() + offset, chunk, &nread, nullptr)) {
            DWORD err = GetLastError();
            CloseHandle(h);
            set_err(error_out, "ReadFile failed: " + format_win32_error(err));
            return std::nullopt;
        }
        if (nread == 0) break;
        offset += nread;
    }
    CloseHandle(h);
    buf.resize(offset);
    return buf;
}

std::optional<std::string> read_file_text(
    const std::filesystem::path& path,
    std::string* error_out) {
    auto bytes = read_file_bytes(path, error_out);
    if (!bytes) return std::nullopt;
    return std::string(reinterpret_cast<const char*>(bytes->data()), bytes->size());
}

bool write_file_atomic(
    const std::filesystem::path& path,
    const uint8_t* data,
    size_t len,
    std::string* error_out) {
    std::error_code ec;
    auto parent = path.parent_path();
    if (!parent.empty()) {
        std::filesystem::create_directories(parent, ec);
        if (ec) {
            set_err(error_out, "Failed to create parent directory: " + ec.message());
            return false;
        }
    }

    auto nonce = random_bytes(12);
    std::wstring tmp_w = path.wstring() + L"." + utf8_to_wide(hex_encode(nonce)) + L".tmp";
    HANDLE h = CreateFileW(
        tmp_w.c_str(),
        GENERIC_WRITE,
        0,
        nullptr,
        CREATE_NEW,
        FILE_ATTRIBUTE_NORMAL,
        nullptr);
    if (h == INVALID_HANDLE_VALUE) {
        set_err(error_out, "Failed to create temp file: " + format_win32_error(GetLastError()));
        return false;
    }

    bool ok = write_all_handle(h, data, len, error_out);
    if (ok && !FlushFileBuffers(h)) {
        set_err(error_out, "FlushFileBuffers failed: " + format_win32_error(GetLastError()));
        ok = false;
    }
    CloseHandle(h);

    if (!ok) {
        DeleteFileW(tmp_w.c_str());
        return false;
    }

    DWORD last_err = 0;
    for (int attempt = 0; attempt < 8; ++attempt) {
        if (MoveFileExW(tmp_w.c_str(), path.c_str(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
            return true;
        }
        last_err = GetLastError();
        if (last_err != ERROR_ACCESS_DENIED && last_err != ERROR_SHARING_VIOLATION) {
            break;
        }
        std::this_thread::sleep_for(std::chrono::milliseconds(5 * (attempt + 1)));
    }

    DeleteFileW(tmp_w.c_str());
    set_err(error_out, "MoveFileExW failed for '" + path_to_utf8(path) + "': " + format_win32_error(last_err));
    return false;
}

bool write_file_atomic(
    const std::filesystem::path& path,
    std::string_view data,
    std::string* error_out) {
    return write_file_atomic(
        path, reinterpret_cast<const uint8_t*>(data.data()), data.size(), error_out);
}

bool publish_file_exclusive(
    const std::filesystem::path& path,
    std::string_view data,
    bool* already_existed,
    std::string* error_out) {
    if (already_existed) *already_existed = false;
    std::error_code ec;
    auto parent = path.parent_path();
    if (!parent.empty()) {
        std::filesystem::create_directories(parent, ec);
        if (ec) {
            set_err(error_out, "Failed to create parent directory: " + ec.message());
            return false;
        }
    }

    auto nonce = random_bytes(16);
    std::wstring tmp_w = path.wstring() + L"." + utf8_to_wide(hex_encode(nonce)) + L".tmp";
    HANDLE h = CreateFileW(
        tmp_w.c_str(),
        GENERIC_WRITE,
        0,
        nullptr,
        CREATE_NEW,
        FILE_ATTRIBUTE_NORMAL,
        nullptr);
    if (h == INVALID_HANDLE_VALUE) {
        set_err(error_out, "Failed to create temp file: " + format_win32_error(GetLastError()));
        return false;
    }

    bool ok = write_all_handle(h, reinterpret_cast<const uint8_t*>(data.data()), data.size(), error_out);
    if (ok && !FlushFileBuffers(h)) {
        set_err(error_out, "FlushFileBuffers failed: " + format_win32_error(GetLastError()));
        ok = false;
    }
    CloseHandle(h);
    if (!ok) {
        DeleteFileW(tmp_w.c_str());
        return false;
    }

    bool published = true;
    if (!CreateHardLinkW(path.c_str(), tmp_w.c_str(), nullptr)) {
        DWORD err = GetLastError();
        if (err == ERROR_ALREADY_EXISTS || err == ERROR_FILE_EXISTS) {
            if (already_existed) *already_existed = true;
        } else {
            published = false;
            set_err(error_out, "CreateHardLinkW failed: " + format_win32_error(err));
        }
    }
    DeleteFileW(tmp_w.c_str());
    return published;
}

// --- FileLock ---

struct FileLock::Impl {
    HANDLE handle = INVALID_HANDLE_VALUE;
    bool locked = false;

    void unlock_and_close() {
        if (handle != INVALID_HANDLE_VALUE) {
            if (locked) {
                OVERLAPPED ov{};
                UnlockFileEx(handle, 0, MAXDWORD, MAXDWORD, &ov);
                locked = false;
            }
            CloseHandle(handle);
            handle = INVALID_HANDLE_VALUE;
        }
    }

    ~Impl() { unlock_and_close(); }
};

FileLock::FileLock() = default;
FileLock::~FileLock() = default;
FileLock::FileLock(FileLock&&) noexcept = default;
FileLock& FileLock::operator=(FileLock&&) noexcept = default;

std::optional<FileLock> FileLock::acquire(
    const std::filesystem::path& lock_path,
    Mode mode,
    int timeout_ms,
    std::string* error_out) {
    std::error_code ec;
    auto parent = lock_path.parent_path();
    if (!parent.empty()) {
        std::filesystem::create_directories(parent, ec);
        if (ec) {
            set_err(error_out, "Failed to create lock directory: " + ec.message());
            return std::nullopt;
        }
    }

    HANDLE h = CreateFileW(
        lock_path.c_str(),
        GENERIC_READ | GENERIC_WRITE,
        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
        nullptr,
        OPEN_ALWAYS,
        FILE_ATTRIBUTE_NORMAL,
        nullptr);
    if (h == INVALID_HANDLE_VALUE) {
        set_err(error_out, "Failed to open lock file: " + format_win32_error(GetLastError()));
        return std::nullopt;
    }

    DWORD base_flags = (mode == Mode::Exclusive) ? LOCKFILE_EXCLUSIVE_LOCK : 0;
    OVERLAPPED ov{};

    if (timeout_ms < 0) {
        if (!LockFileEx(h, base_flags, 0, MAXDWORD, MAXDWORD, &ov)) {
            DWORD err = GetLastError();
            CloseHandle(h);
            set_err(error_out, "LockFileEx failed: " + format_win32_error(err));
            return std::nullopt;
        }
    } else {
        auto deadline = std::chrono::steady_clock::now() + std::chrono::milliseconds(timeout_ms);
        bool ok = false;
        DWORD last_err = 0;
        while (true) {
            ov = {};
            if (LockFileEx(h, base_flags | LOCKFILE_FAIL_IMMEDIATELY, 0, MAXDWORD, MAXDWORD, &ov)) {
                ok = true;
                break;
            }
            last_err = GetLastError();
            if (timeout_ms == 0 || std::chrono::steady_clock::now() >= deadline) {
                break;
            }
            std::this_thread::sleep_for(std::chrono::milliseconds(5));
        }
        if (!ok) {
            CloseHandle(h);
            set_err(error_out, "LockFileEx timed out or busy: " + format_win32_error(last_err));
            return std::nullopt;
        }
    }

    FileLock lock;
    lock.impl_ = std::make_unique<Impl>();
    lock.impl_->handle = h;
    lock.impl_->locked = true;
    return lock;
}

void FileLock::release() {
    if (impl_) {
        impl_->unlock_and_close();
    }
}

bool FileLock::is_locked() const noexcept {
    return impl_ && impl_->locked;
}

// --- Directory walking & temp dirs ---

std::vector<std::filesystem::path> walk_files(
    const std::filesystem::path& root,
    bool sorted,
    std::string* error_out) {
    std::vector<std::filesystem::path> result;
    std::error_code ec;
    if (!std::filesystem::exists(root, ec)) {
        if (error_out) *error_out = "Directory does not exist: " + path_to_utf8(root);
        return result;
    }
    for (auto it = std::filesystem::recursive_directory_iterator(
             root, std::filesystem::directory_options::skip_permission_denied, ec);
         !ec && it != std::filesystem::recursive_directory_iterator();
         it.increment(ec)) {
        std::error_code f_ec;
        if (it->is_regular_file(f_ec)) {
            result.push_back(it->path());
        }
    }
    if (ec && error_out) {
        *error_out = "walk_files error: " + ec.message();
    }
    if (sorted) {
        std::sort(result.begin(), result.end(), [](const auto& a, const auto& b) {
            return path_to_utf8(a) < path_to_utf8(b);
        });
    }
    return result;
}

std::vector<std::string> walk_files_relative_posix(
    const std::filesystem::path& root,
    std::string* error_out) {
    auto files = walk_files(root, false, error_out);
    std::vector<std::string> rels;
    rels.reserve(files.size());
    std::error_code ec;
    for (const auto& f : files) {
        auto rel = std::filesystem::relative(f, root, ec);
        if (!ec) {
            std::string s = path_to_utf8(rel);
            std::replace(s.begin(), s.end(), '\\', '/');
            rels.push_back(std::move(s));
        }
    }
    std::sort(rels.begin(), rels.end());
    return rels;
}

std::filesystem::path create_temp_dir(std::string_view prefix) {
    std::error_code ec;
    auto base = std::filesystem::temp_directory_path(ec);
    if (ec || base.empty()) {
        base = path_from_utf8(".");
    }
    for (int i = 0; i < 32; ++i) {
        auto nonce = hex_encode(random_bytes(8));
        auto candidate = base / path_from_utf8(std::string(prefix) + nonce);
        if (std::filesystem::create_directories(candidate, ec) && !ec) {
            return candidate;
        }
    }
    auto fallback = base / path_from_utf8(std::string(prefix) + uuid_v4());
    std::filesystem::create_directories(fallback, ec);
    return fallback;
}

bool remove_all_safe(const std::filesystem::path& path, std::string* error_out) {
    std::error_code ec;
    if (!std::filesystem::exists(path, ec)) return true;
    for (int attempt = 0; attempt < 5; ++attempt) {
        ec.clear();
        std::filesystem::remove_all(path, ec);
        if (!ec) return true;
        std::this_thread::sleep_for(std::chrono::milliseconds(10 * (attempt + 1)));
    }
    set_err(error_out, "remove_all failed for '" + path_to_utf8(path) + "': " + ec.message());
    return false;
}

std::string normalize_posix_path(std::string_view path) {
    bool leading_slash = !path.empty() && (path.front() == '/' || path.front() == '\\');
    std::vector<std::string> parts;
    size_t i = 0;
    while (i < path.size()) {
        while (i < path.size() && (path[i] == '/' || path[i] == '\\')) ++i;
        size_t start = i;
        while (i < path.size() && path[i] != '/' && path[i] != '\\') ++i;
        if (i == start) break;
        std::string_view seg = path.substr(start, i - start);
        if (seg == ".") {
            continue;
        }
        if (seg == "..") {
            if (!parts.empty() && parts.back() != "..") {
                parts.pop_back();
            } else if (!leading_slash) {
                parts.emplace_back("..");
            }
        } else {
            parts.emplace_back(seg);
        }
    }
    std::string out;
    if (leading_slash) out.push_back('/');
    for (size_t idx = 0; idx < parts.size(); ++idx) {
        if (idx > 0) out.push_back('/');
        out += parts[idx];
    }
    if (out.empty()) return leading_slash ? "/" : ".";
    return out;
}

bool is_path_within(
    const std::filesystem::path& root,
    const std::filesystem::path& candidate) {
    std::error_code ec;
    auto norm_root = std::filesystem::weakly_canonical(root, ec);
    if (ec) norm_root = root.lexically_normal();
    ec.clear();
    auto norm_cand = std::filesystem::weakly_canonical(candidate, ec);
    if (ec) norm_cand = candidate.lexically_normal();

    auto r_str = to_lower_ascii(path_to_utf8(norm_root));
    auto c_str = to_lower_ascii(path_to_utf8(norm_cand));
    std::replace(r_str.begin(), r_str.end(), '\\', '/');
    std::replace(c_str.begin(), c_str.end(), '\\', '/');
    while (r_str.size() > 1 && r_str.back() == '/') r_str.pop_back();
    while (c_str.size() > 1 && c_str.back() == '/') c_str.pop_back();

    if (c_str == r_str) return true;
    if (c_str.size() <= r_str.size()) return false;
    if (c_str.compare(0, r_str.size(), r_str) != 0) return false;
    return c_str[r_str.size()] == '/';
}

std::optional<std::filesystem::path> resolve_safe_subpath(
    const std::filesystem::path& root,
    std::string_view relative_untrusted,
    std::string* error_out) {
    if (relative_untrusted.find('\0') != std::string_view::npos) {
        set_err(error_out, "Path contains NUL byte");
        return std::nullopt;
    }
    if (!relative_untrusted.empty() &&
        (relative_untrusted.front() == '/' || relative_untrusted.front() == '\\')) {
        set_err(error_out, "Absolute path is not allowed");
        return std::nullopt;
    }
    // Reject Windows drive prefix (e.g. C:...) or alternate data stream (:)
    if (relative_untrusted.find(':') != std::string_view::npos) {
        set_err(error_out, "Colon/drive prefix is not allowed in relative path");
        return std::nullopt;
    }

    // Check components strictly before joining so ".." never escapes even virtually.
    std::vector<std::string> clean_parts;
    size_t i = 0;
    while (i < relative_untrusted.size()) {
        while (i < relative_untrusted.size() &&
               (relative_untrusted[i] == '/' || relative_untrusted[i] == '\\')) {
            ++i;
        }
        size_t start = i;
        while (i < relative_untrusted.size() &&
               relative_untrusted[i] != '/' && relative_untrusted[i] != '\\') {
            ++i;
        }
        if (i == start) break;
        std::string_view seg = relative_untrusted.substr(start, i - start);
        if (seg == ".") continue;
        if (seg == "..") {
            if (clean_parts.empty()) {
                set_err(error_out, "Path traversal outside root is forbidden");
                return std::nullopt;
            }
            clean_parts.pop_back();
        } else {
            clean_parts.emplace_back(seg);
        }
    }

    std::error_code ec;
    auto canonical_root = std::filesystem::weakly_canonical(root, ec);
    if (ec) {
        set_err(error_out, "Failed to resolve root directory: " + ec.message());
        return std::nullopt;
    }

    std::filesystem::path joined = canonical_root;
    for (const auto& seg : clean_parts) {
        joined /= path_from_utf8(seg);
    }

    auto resolved = std::filesystem::weakly_canonical(joined, ec);
    if (ec) resolved = joined.lexically_normal();

    if (!is_path_within(canonical_root, resolved)) {
        set_err(error_out, "Resolved path escapes root directory");
        return std::nullopt;
    }
    return resolved;
}

std::optional<std::filesystem::path> find_assets_dir(const std::filesystem::path& hint_dir) {
    auto has_assets = [](const std::filesystem::path& dir) {
        std::error_code ec;
        return std::filesystem::is_directory(dir, ec) &&
               (std::filesystem::is_regular_file(dir / "registry-catalog.json", ec) ||
                std::filesystem::is_regular_file(dir / "browser-probe.js", ec));
    };

    if (auto env_dir = get_env_utf8("KAIWU_ASSETS_DIR")) {
        auto p = path_from_utf8(*env_dir);
        if (has_assets(p)) return p;
    }
    if (!hint_dir.empty() && has_assets(hint_dir)) {
        return hint_dir;
    }

    // Check relative to executable path (e.g., cpp/bin/kaiwu.exe -> cpp/assets)
    wchar_t exe_buf[MAX_PATH * 4]{};
    DWORD n = GetModuleFileNameW(nullptr, exe_buf, static_cast<DWORD>(std::size(exe_buf)));
    if (n > 0 && n < std::size(exe_buf)) {
        std::filesystem::path exe_dir = std::filesystem::path(exe_buf).parent_path();
        std::array<std::filesystem::path, 5> candidates = {
            exe_dir / "assets",
            exe_dir.parent_path() / "assets",
            exe_dir.parent_path() / "cpp" / "assets",
            exe_dir.parent_path().parent_path() / "cpp" / "assets",
            exe_dir.parent_path().parent_path() / "assets",
        };
        for (const auto& c : candidates) {
            if (has_assets(c)) return c;
        }
    }

    std::error_code ec;
    auto cwd = std::filesystem::current_path(ec);
    if (!ec) {
        std::array<std::filesystem::path, 3> candidates = {
            cwd / "cpp" / "assets",
            cwd / "assets",
            cwd.parent_path() / "cpp" / "assets",
        };
        for (const auto& c : candidates) {
            if (has_assets(c)) return c;
        }
    }
    return std::nullopt;
}

// --- Timestamps ---

int64_t unix_epoch_ms() {
    auto now = std::chrono::system_clock::now();
    return std::chrono::duration_cast<std::chrono::milliseconds>(now.time_since_epoch()).count();
}

int64_t unix_epoch_us() {
    auto now = std::chrono::system_clock::now();
    return std::chrono::duration_cast<std::chrono::microseconds>(now.time_since_epoch()).count();
}

std::string format_iso8601_utc_ms(int64_t epoch_ms, bool with_millis) {
    int64_t secs = epoch_ms / 1000;
    int64_t ms = epoch_ms % 1000;
    if (ms < 0) {
        ms += 1000;
        secs -= 1;
    }
    std::time_t tt = static_cast<std::time_t>(secs);
    std::tm utc_tm{};
    gmtime_s(&utc_tm, &tt);
    char buf[64]{};
    if (with_millis) {
        std::snprintf(
            buf,
            sizeof(buf),
            "%04d-%02d-%02dT%02d:%02d:%02d.%03lldZ",
            utc_tm.tm_year + 1900,
            utc_tm.tm_mon + 1,
            utc_tm.tm_mday,
            utc_tm.tm_hour,
            utc_tm.tm_min,
            utc_tm.tm_sec,
            static_cast<long long>(ms));
    } else {
        std::snprintf(
            buf,
            sizeof(buf),
            "%04d-%02d-%02dT%02d:%02d:%02dZ",
            utc_tm.tm_year + 1900,
            utc_tm.tm_mon + 1,
            utc_tm.tm_mday,
            utc_tm.tm_hour,
            utc_tm.tm_min,
            utc_tm.tm_sec);
    }
    return std::string(buf);
}

std::string iso8601_utc_now(bool with_millis) {
    return format_iso8601_utc_ms(unix_epoch_ms(), with_millis);
}

// --- URL & ASCII helpers ---

std::string url_encode(std::string_view s, bool space_as_plus) {
    static constexpr char kHex[] = "0123456789ABCDEF";
    std::string out;
    out.reserve(s.size());
    for (unsigned char c : s) {
        if ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') ||
            c == '-' || c == '_' || c == '.' || c == '~') {
            out.push_back(static_cast<char>(c));
        } else if (c == ' ' && space_as_plus) {
            out.push_back('+');
        } else {
            out.push_back('%');
            out.push_back(kHex[c >> 4]);
            out.push_back(kHex[c & 0x0F]);
        }
    }
    return out;
}

std::optional<std::string> url_decode(std::string_view s, bool plus_as_space) {
    std::string out;
    out.reserve(s.size());
    for (size_t i = 0; i < s.size(); ++i) {
        char c = s[i];
        if (c == '+') {
            out.push_back(plus_as_space ? ' ' : '+');
        } else if (c == '%') {
            if (i + 2 >= s.size()) return std::nullopt;
            int hi = hex_val(s[i + 1]);
            int lo = hex_val(s[i + 2]);
            if (hi < 0 || lo < 0) return std::nullopt;
            out.push_back(static_cast<char>((hi << 4) | lo));
            i += 2;
        } else {
            out.push_back(c);
        }
    }
    return out;
}

std::map<std::string, std::string> parse_query_string(std::string_view query) {
    std::map<std::string, std::string> out;
    if (!query.empty() && query.front() == '?') query.remove_prefix(1);
    size_t pos = 0;
    while (pos < query.size()) {
        size_t amp = query.find('&', pos);
        std::string_view part = (amp == std::string_view::npos)
                                    ? query.substr(pos)
                                    : query.substr(pos, amp - pos);
        if (!part.empty()) {
            size_t eq = part.find('=');
            std::string_view k_raw = (eq == std::string_view::npos) ? part : part.substr(0, eq);
            std::string_view v_raw =
                (eq == std::string_view::npos) ? std::string_view{} : part.substr(eq + 1);
            auto k = url_decode(k_raw, true);
            auto v = url_decode(v_raw, true);
            if (k && v) {
                out[*k] = *v;
            }
        }
        if (amp == std::string_view::npos) break;
        pos = amp + 1;
    }
    return out;
}

std::string to_lower_ascii(std::string_view s) {
    std::string out(s);
    for (char& c : out) {
        if (c >= 'A' && c <= 'Z') c = static_cast<char>(c - 'A' + 'a');
    }
    return out;
}

std::string trim_ascii(std::string_view s) {
    size_t start = 0;
    while (start < s.size() &&
           (s[start] == ' ' || s[start] == '\t' || s[start] == '\r' || s[start] == '\n')) {
        ++start;
    }
    size_t end = s.size();
    while (end > start &&
           (s[end - 1] == ' ' || s[end - 1] == '\t' || s[end - 1] == '\r' || s[end - 1] == '\n')) {
        --end;
    }
    return std::string(s.substr(start, end - start));
}

std::vector<std::string> split_string(std::string_view s, char delim) {
    std::vector<std::string> out;
    size_t start = 0;
    while (true) {
        size_t pos = s.find(delim, start);
        if (pos == std::string_view::npos) {
            out.emplace_back(s.substr(start));
            break;
        }
        out.emplace_back(s.substr(start, pos - start));
        start = pos + 1;
    }
    return out;
}

bool starts_with(std::string_view s, std::string_view prefix) noexcept {
    return s.size() >= prefix.size() && s.substr(0, prefix.size()) == prefix;
}

bool ends_with(std::string_view s, std::string_view suffix) noexcept {
    return s.size() >= suffix.size() && s.substr(s.size() - suffix.size()) == suffix;
}

} // namespace kaiwu::base
