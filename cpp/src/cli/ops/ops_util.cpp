#include "cli/ops/ops_util.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"

#include <windows.h>

#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <limits>
#include <sstream>

namespace kaiwu::cli::ops {

namespace fs = std::filesystem;

// ============================================================================
// Win32 Safe Filesystem, Reparse-Point Guard, Exclusive Lock, Atomic Write
// ============================================================================

std::wstring win32_wide_path(const fs::path& path) {
    std::wstring w = path.wstring();
    if (w.size() < 240 || w.rfind(L"\\\\?\\", 0) == 0) {
        return w;
    }
    std::error_code ec;
    fs::path abs = fs::absolute(path, ec);
    if (!ec) {
        w = abs.lexically_normal().wstring();
    }
    std::replace(w.begin(), w.end(), L'/', L'\\');
    if (w.size() < 240 || w.rfind(L"\\\\?\\", 0) == 0) {
        return w;
    }
    if (w.rfind(L"\\\\", 0) == 0) {
        return L"\\\\?\\UNC\\" + w.substr(2);
    }
    return L"\\\\?\\" + w;
}

void check_plain_path(
    const fs::path& path,
    bool expect_dir,
    std::string_view violation_code,
    std::string_view io_code) {
    std::wstring wide = win32_wide_path(path);
    DWORD attrs = ::GetFileAttributesW(wide.c_str());
    if (attrs == INVALID_FILE_ATTRIBUTES) {
        DWORD err = ::GetLastError();
        if (err == ERROR_ACCESS_DENIED) {
            throw_op(violation_code);
        }
        throw_op(io_code);
    }
    if ((attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0) {
        throw_op(violation_code);
    }
    const bool is_dir = (attrs & FILE_ATTRIBUTE_DIRECTORY) != 0;
    if (is_dir != expect_dir) {
        throw_op(violation_code);
    }
}

bool path_exists_no_follow(const fs::path& path) {
    std::wstring wide = win32_wide_path(path);
    DWORD attrs = ::GetFileAttributesW(wide.c_str());
    if (attrs != INVALID_FILE_ATTRIBUTES) {
        return true;
    }
    DWORD err = ::GetLastError();
    if (err == ERROR_FILE_NOT_FOUND || err == ERROR_PATH_NOT_FOUND || err == ERROR_INVALID_NAME) {
        return false;
    }
    throw_op("STORE_IO");
}

bool is_reparse_point_path(const fs::path& path) {
    DWORD attrs = ::GetFileAttributesW(win32_wide_path(path).c_str());
    if (attrs == INVALID_FILE_ATTRIBUTES) {
        return false;
    }
    return (attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0;
}

bool is_readonly_file_path(const fs::path& path) {
    DWORD attrs = ::GetFileAttributesW(win32_wide_path(path).c_str());
    if (attrs == INVALID_FILE_ATTRIBUTES) {
        throw_op("STORE_IO");
    }
    return (attrs & FILE_ATTRIBUTE_READONLY) != 0;
}

void seal_file_readonly(const fs::path& path) {
    std::wstring wide = win32_wide_path(path);
    DWORD attrs = ::GetFileAttributesW(wide.c_str());
    if (attrs == INVALID_FILE_ATTRIBUTES) {
        throw_op("STORE_IO");
    }
    if (!::SetFileAttributesW(wide.c_str(), attrs | FILE_ATTRIBUTE_READONLY)) {
        throw_op("STORE_IO");
    }
}

std::optional<uint64_t> plain_file_size(const fs::path& path) {
    WIN32_FILE_ATTRIBUTE_DATA data{};
    if (!::GetFileAttributesExW(win32_wide_path(path).c_str(), GetFileExInfoStandard, &data)) {
        return std::nullopt;
    }
    if ((data.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) != 0 ||
        (data.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) != 0) {
        return std::nullopt;
    }
    ULARGE_INTEGER li{};
    li.LowPart = data.nFileSizeLow;
    li.HighPart = data.nFileSizeHigh;
    return li.QuadPart;
}

struct ExclusiveFileLock::Impl {
    HANDLE handle = INVALID_HANDLE_VALUE;
    bool locked = false;

    void close() noexcept {
        if (handle != INVALID_HANDLE_VALUE) {
            if (locked) {
                OVERLAPPED ov{};
                ::UnlockFileEx(handle, 0, MAXDWORD, MAXDWORD, &ov);
                locked = false;
            }
            ::CloseHandle(handle);
            handle = INVALID_HANDLE_VALUE;
        }
    }
    ~Impl() { close(); }
};

ExclusiveFileLock::ExclusiveFileLock() = default;
ExclusiveFileLock::~ExclusiveFileLock() = default;
ExclusiveFileLock::ExclusiveFileLock(ExclusiveFileLock&&) noexcept = default;
ExclusiveFileLock& ExclusiveFileLock::operator=(ExclusiveFileLock&&) noexcept = default;

ExclusiveFileLock ExclusiveFileLock::try_lock_existing(
    const fs::path& path,
    bool writable,
    std::string_view busy_code,
    std::string_view io_code) {
    DWORD access = GENERIC_READ | (writable ? GENERIC_WRITE : 0);
    DWORD share = FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE;
    HANDLE h = ::CreateFileW(
        win32_wide_path(path).c_str(),
        access,
        share,
        nullptr,
        OPEN_EXISTING,
        FILE_ATTRIBUTE_NORMAL,
        nullptr);
    if (h == INVALID_HANDLE_VALUE) {
        throw_op(io_code);
    }
    OVERLAPPED ov{};
    if (!::LockFileEx(
            h,
            LOCKFILE_EXCLUSIVE_LOCK | LOCKFILE_FAIL_IMMEDIATELY,
            0,
            MAXDWORD,
            MAXDWORD,
            &ov)) {
        DWORD err = ::GetLastError();
        ::CloseHandle(h);
        if (err == ERROR_LOCK_VIOLATION || err == ERROR_IO_PENDING) {
            throw_op(busy_code);
        }
        throw_op(io_code);
    }
    ExclusiveFileLock out;
    out.impl_ = std::make_unique<Impl>();
    out.impl_->handle = h;
    out.impl_->locked = true;
    return out;
}

void ExclusiveFileLock::unlock() {
    if (impl_) {
        impl_->close();
    }
}

bool ExclusiveFileLock::is_locked() const noexcept {
    return impl_ && impl_->locked;
}

static bool write_all_handle(HANDLE h, const uint8_t* data, size_t len) {
    size_t offset = 0;
    while (offset < len) {
        DWORD chunk = static_cast<DWORD>(
            std::min<size_t>(len - offset, static_cast<size_t>(64u * 1024u * 1024u)));
        DWORD written = 0;
        if (!::WriteFile(h, data + offset, chunk, &written, nullptr) || written == 0) {
            return false;
        }
        offset += written;
    }
    return true;
}

void create_new_and_sync(
    const fs::path& path,
    const uint8_t* data,
    size_t len,
    std::string_view io_code) {
    std::wstring wide = win32_wide_path(path);
    HANDLE h = ::CreateFileW(
        wide.c_str(),
        GENERIC_WRITE,
        0,
        nullptr,
        CREATE_NEW,
        FILE_ATTRIBUTE_NORMAL,
        nullptr);
    if (h == INVALID_HANDLE_VALUE) {
        throw_op(io_code);
    }
    bool ok = write_all_handle(h, data, len) && (::FlushFileBuffers(h) != FALSE);
    ::CloseHandle(h);
    if (!ok) {
        ::DeleteFileW(wide.c_str());
        throw_op(io_code);
    }
}

static fs::path make_unique_temp_file_in(
    const fs::path& dir,
    const uint8_t* data,
    size_t len,
    std::string_view io_code) {
    for (int attempt = 0; attempt < 32; ++attempt) {
        std::string name = ".kw-stage-" + kaiwu::base::uuid_v4() + ".tmp";
        fs::path tmp = dir / kaiwu::base::path_from_utf8(name);
        std::wstring tmp_wide = win32_wide_path(tmp);
        HANDLE h = ::CreateFileW(
            tmp_wide.c_str(),
            GENERIC_WRITE,
            0,
            nullptr,
            CREATE_NEW,
            FILE_ATTRIBUTE_NORMAL,
            nullptr);
        if (h == INVALID_HANDLE_VALUE) {
            if (::GetLastError() == ERROR_FILE_EXISTS) {
                continue;
            }
            throw_op(io_code);
        }
        bool ok = write_all_handle(h, data, len) && (::FlushFileBuffers(h) != FALSE);
        ::CloseHandle(h);
        if (!ok) {
            ::DeleteFileW(tmp_wide.c_str());
            throw_op(io_code);
        }
        return tmp;
    }
    throw_op(io_code);
}

void atomic_replace_in_dir(
    const fs::path& dir,
    const fs::path& target,
    const uint8_t* data,
    size_t len,
    std::string_view io_code) {
    fs::path tmp = make_unique_temp_file_in(dir, data, len, io_code);
    std::wstring tmp_w = win32_wide_path(tmp);
    std::wstring dst_w = win32_wide_path(target);
    if (!::MoveFileExW(
            tmp_w.c_str(),
            dst_w.c_str(),
            MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
        ::DeleteFileW(tmp_w.c_str());
        throw_op(io_code);
    }
}

bool atomic_publish_noclobber(
    const fs::path& dir,
    const fs::path& target,
    const uint8_t* data,
    size_t len,
    std::string_view io_code) {
    fs::path tmp = make_unique_temp_file_in(dir, data, len, io_code);
    std::wstring tmp_w = win32_wide_path(tmp);
    std::wstring dst_w = win32_wide_path(target);
    if (::MoveFileExW(
            tmp_w.c_str(),
            dst_w.c_str(),
            MOVEFILE_WRITE_THROUGH)) {
        return true;
    }
    DWORD err = ::GetLastError();
    ::DeleteFileW(tmp_w.c_str());
    if (err == ERROR_ALREADY_EXISTS || err == ERROR_FILE_EXISTS) {
        return false;
    }
    throw_op(io_code);
}

std::vector<uint8_t> read_file_bounded(
    const fs::path& path,
    uint64_t max_bytes,
    std::string_view limit_code,
    std::string_view io_code) {
    HANDLE h = ::CreateFileW(
        win32_wide_path(path).c_str(),
        GENERIC_READ,
        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
        nullptr,
        OPEN_EXISTING,
        FILE_ATTRIBUTE_NORMAL,
        nullptr);
    if (h == INVALID_HANDLE_VALUE) {
        throw_op(io_code);
    }
    std::vector<uint8_t> out;
    uint8_t buf[65536];
    for (;;) {
        DWORD read_n = 0;
        if (!::ReadFile(h, buf, sizeof(buf), &read_n, nullptr)) {
            ::CloseHandle(h);
            throw_op(io_code);
        }
        if (read_n == 0) {
            break;
        }
        if (static_cast<uint64_t>(out.size()) + static_cast<uint64_t>(read_n) > max_bytes) {
            ::CloseHandle(h);
            throw_op(limit_code);
        }
        out.insert(out.end(), buf, buf + read_n);
    }
    ::CloseHandle(h);
    return out;
}

static void clear_readonly_recursive(const fs::path& dir) noexcept {
    std::error_code ec;
    if (!fs::exists(dir, ec)) {
        return;
    }
    auto clear_one = [](const fs::path& p) noexcept {
        std::wstring w = win32_wide_path(p);
        DWORD attrs = ::GetFileAttributesW(w.c_str());
        if (attrs != INVALID_FILE_ATTRIBUTES && (attrs & FILE_ATTRIBUTE_READONLY) != 0) {
            ::SetFileAttributesW(w.c_str(), attrs & ~FILE_ATTRIBUTE_READONLY);
        }
    };
    clear_one(dir);
    for (auto it = fs::recursive_directory_iterator(
             dir, fs::directory_options::skip_permission_denied, ec);
         !ec && it != fs::recursive_directory_iterator();
         it.increment(ec)) {
        clear_one(it->path());
    }
}

ScopedTempDir::~ScopedTempDir() {
    if (owned_ && !path_.empty()) {
        clear_readonly_recursive(path_);
        std::error_code ec;
        fs::remove_all(path_, ec);
    }
}

ScopedTempDir::ScopedTempDir(ScopedTempDir&& other) noexcept
    : path_(std::move(other.path_)), owned_(other.owned_) {
    other.owned_ = false;
}

ScopedTempDir& ScopedTempDir::operator=(ScopedTempDir&& other) noexcept {
    if (this != &other) {
        if (owned_ && !path_.empty()) {
            clear_readonly_recursive(path_);
            std::error_code ec;
            fs::remove_all(path_, ec);
        }
        path_ = std::move(other.path_);
        owned_ = other.owned_;
        other.owned_ = false;
    }
    return *this;
}

ScopedTempDir ScopedTempDir::create_in(
    const fs::path& parent,
    std::string_view prefix,
    std::string_view io_code) {
    for (int attempt = 0; attempt < 32; ++attempt) {
        std::string name = std::string(prefix) + kaiwu::base::hex_encode(kaiwu::base::random_bytes(4));
        fs::path candidate = parent / kaiwu::base::path_from_utf8(name);
        if (::CreateDirectoryW(win32_wide_path(candidate).c_str(), nullptr)) {
            ScopedTempDir tmp;
            tmp.path_ = std::move(candidate);
            tmp.owned_ = true;
            return tmp;
        }
        if (::GetLastError() == ERROR_ALREADY_EXISTS) {
            continue;
        }
        throw_op(io_code);
    }
    throw_op(io_code);
}

// ============================================================================
// Strict RFC 3339 Parsing & UTC Time
// ============================================================================

static bool is_leap_year(int64_t year) noexcept {
    return (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0);
}

static int days_in_month(int64_t year, int month) noexcept {
    static constexpr int kDays[12] = {31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31};
    if (month < 1 || month > 12) return 0;
    if (month == 2 && is_leap_year(year)) return 29;
    return kDays[month - 1];
}

// Howard Hinnant's civil-from-days / days-from-civil algorithm (exact for all proleptic Gregorian dates).
static int64_t days_from_civil(int64_t y, unsigned m, unsigned d) noexcept {
    y -= (m <= 2) ? 1 : 0;
    const int64_t era = (y >= 0 ? y : y - 399) / 400;
    const unsigned yoe = static_cast<unsigned>(y - era * 400);
    const unsigned doy = (153u * (m + (m > 2 ? static_cast<unsigned>(-3) : 9u)) + 2u) / 5u + d - 1u;
    const unsigned doe = yoe * 365u + yoe / 4u - yoe / 100u + doy;
    return era * 146097 + static_cast<int64_t>(doe) - 719468;
}

static void civil_from_days(int64_t z, int64_t& y, unsigned& m, unsigned& d) noexcept {
    z += 719468;
    const int64_t era = (z >= 0 ? z : z - 146096) / 146097;
    const unsigned doe = static_cast<unsigned>(z - era * 146097);
    const unsigned yoe = (doe - doe / 1460u + doe / 36524u - doe / 146096u) / 365u;
    y = static_cast<int64_t>(yoe) + era * 400;
    const unsigned doy = doe - (365u * yoe + yoe / 4u - yoe / 100u);
    const unsigned mp = (5u * doy + 2u) / 153u;
    d = doy - (153u * mp + 2u) / 5u + 1u;
    m = mp + (mp < 10u ? 3u : static_cast<unsigned>(-9));
    y += (m <= 2u) ? 1 : 0;
}

static bool parse_digits(std::string_view s, size_t pos, size_t count, int& out) noexcept {
    if (pos + count > s.size()) return false;
    int v = 0;
    for (size_t i = 0; i < count; ++i) {
        char c = s[pos + i];
        if (c < '0' || c > '9') return false;
        v = v * 10 + (c - '0');
    }
    out = v;
    return true;
}

std::optional<Rfc3339Time> parse_rfc3339(std::string_view s) {
    // Minimum: YYYY-MM-DDTHH:MM:SSZ (20 chars)
    if (s.size() < 20) return std::nullopt;
    int year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0;
    if (!parse_digits(s, 0, 4, year) || s[4] != '-' ||
        !parse_digits(s, 5, 2, month) || s[7] != '-' ||
        !parse_digits(s, 8, 2, day)) {
        return std::nullopt;
    }
    char sep = s[10];
    if (sep != 'T' && sep != 't' && sep != ' ') return std::nullopt;
    if (!parse_digits(s, 11, 2, hour) || s[13] != ':' ||
        !parse_digits(s, 14, 2, minute) || s[16] != ':' ||
        !parse_digits(s, 17, 2, second)) {
        return std::nullopt;
    }
    if (month < 1 || month > 12) return std::nullopt;
    if (day < 1 || day > days_in_month(year, month)) return std::nullopt;
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 60) {
        return std::nullopt;
    }
    size_t pos = 19;
    uint32_t nanos = 0;
    if (pos < s.size() && s[pos] == '.') {
        ++pos;
        size_t start = pos;
        uint32_t scale = 100000000u;
        while (pos < s.size() && s[pos] >= '0' && s[pos] <= '9') {
            if (scale > 0) {
                nanos += static_cast<uint32_t>(s[pos] - '0') * scale;
                scale /= 10u;
            }
            ++pos;
        }
        if (pos == start) return std::nullopt;
    }
    if (pos >= s.size()) return std::nullopt;
    int64_t offset_sec = 0;
    if (s[pos] == 'Z' || s[pos] == 'z') {
        ++pos;
    } else if (s[pos] == '+' || s[pos] == '-') {
        int sign = (s[pos] == '+') ? 1 : -1;
        ++pos;
        int oh = 0, om = 0;
        if (pos + 5 != s.size() || !parse_digits(s, pos, 2, oh) || s[pos + 2] != ':' ||
            !parse_digits(s, pos + 3, 2, om)) {
            return std::nullopt;
        }
        if (oh < 0 || oh > 23 || om < 0 || om > 59) return std::nullopt;
        offset_sec = static_cast<int64_t>(sign) * (oh * 3600 + om * 60);
        pos += 5;
    } else {
        return std::nullopt;
    }
    if (pos != s.size()) return std::nullopt;

    int64_t days = days_from_civil(year, static_cast<unsigned>(month), static_cast<unsigned>(day));
    int64_t unix_sec = days * 86400 + static_cast<int64_t>(hour) * 3600 +
                       static_cast<int64_t>(minute) * 60 + static_cast<int64_t>(second) -
                       offset_sec;
    return Rfc3339Time{unix_sec, nanos};
}

Rfc3339Time utc_now_rfc3339_time() {
    auto now = std::chrono::system_clock::now();
    auto ns = std::chrono::duration_cast<std::chrono::nanoseconds>(now.time_since_epoch()).count();
    int64_t sec = ns / 1000000000LL;
    int64_t rem = ns % 1000000000LL;
    if (rem < 0) {
        --sec;
        rem += 1000000000LL;
    }
    return Rfc3339Time{sec, static_cast<uint32_t>(rem)};
}

static std::string format_rfc3339(Rfc3339Time t) {
    int64_t days = t.unix_seconds / 86400;
    int64_t sod = t.unix_seconds % 86400;
    if (sod < 0) {
        --days;
        sod += 86400;
    }
    int64_t y = 0;
    unsigned m = 0, d = 0;
    civil_from_days(days, y, m, d);
    int hour = static_cast<int>(sod / 3600);
    int minute = static_cast<int>((sod % 3600) / 60);
    int second = static_cast<int>(sod % 60);
    char buf[64];
    std::snprintf(
        buf,
        sizeof(buf),
        "%04lld-%02u-%02uT%02d:%02d:%02d.%09uZ",
        static_cast<long long>(y),
        m,
        d,
        hour,
        minute,
        second,
        t.nanoseconds);
    return std::string(buf);
}

std::string rfc3339_utc_now() {
    return format_rfc3339(utc_now_rfc3339_time());
}

std::string rfc3339_utc_plus_days(int64_t days) {
    Rfc3339Time now = utc_now_rfc3339_time();
    now.unix_seconds += days * 86400;
    return format_rfc3339(now);
}

// ============================================================================
// String / Hash / Token / UUID Helpers
// ============================================================================

bool is_ascii_hex_64(std::string_view s) noexcept {
    if (s.size() != 64) return false;
    for (unsigned char c : s) {
        if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F'))) {
            return false;
        }
    }
    return true;
}

bool is_lower_sha256_hex(std::string_view s) noexcept {
    if (s.size() != 64) return false;
    for (unsigned char c : s) {
        if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) {
            return false;
        }
    }
    return true;
}

bool is_gflow_token(std::string_view s) noexcept {
    if (s.empty() || s.size() > 128 || s.front() == '-') return false;
    for (unsigned char c : s) {
        bool ok = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
                  (c >= '0' && c <= '9') || c == '_' || c == '-';
        if (!ok) return false;
    }
    return true;
}

bool is_valid_uuid_str(std::string_view s) noexcept {
    // Accepts hyphenated 8-4-4-4-12 or simple 32-hex UUIDs (matching uuid::Uuid::parse_str).
    auto is_hex = [](char c) noexcept {
        return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
    };
    if (s.size() == 36) {
        for (size_t i = 0; i < 36; ++i) {
            if (i == 8 || i == 13 || i == 18 || i == 23) {
                if (s[i] != '-') return false;
            } else if (!is_hex(s[i])) {
                return false;
            }
        }
        return true;
    }
    if (s.size() == 32) {
        for (char c : s) {
            if (!is_hex(c)) return false;
        }
        return true;
    }
    return false;
}

std::string uuid_v4_simple_10() {
    std::string u = kaiwu::base::uuid_v4();
    std::string simple;
    simple.reserve(32);
    for (char c : u) {
        if (c != '-') simple.push_back(c);
    }
    if (simple.size() > 10) simple.resize(10);
    return simple;
}

static uint32_t next_utf8_cp(std::string_view s, size_t& i) noexcept {
    unsigned char b0 = static_cast<unsigned char>(s[i]);
    if (b0 < 0x80) {
        ++i;
        return b0;
    }
    if ((b0 & 0xE0) == 0xC0 && i + 1 < s.size()) {
        uint32_t cp = ((b0 & 0x1Fu) << 6) | (static_cast<unsigned char>(s[i + 1]) & 0x3Fu);
        i += 2;
        return cp;
    }
    if ((b0 & 0xF0) == 0xE0 && i + 2 < s.size()) {
        uint32_t cp = ((b0 & 0x0Fu) << 12) |
                      ((static_cast<unsigned char>(s[i + 1]) & 0x3Fu) << 6) |
                      (static_cast<unsigned char>(s[i + 2]) & 0x3Fu);
        i += 3;
        return cp;
    }
    if ((b0 & 0xF8) == 0xF0 && i + 3 < s.size()) {
        uint32_t cp = ((b0 & 0x07u) << 18) |
                      ((static_cast<unsigned char>(s[i + 1]) & 0x3Fu) << 12) |
                      ((static_cast<unsigned char>(s[i + 2]) & 0x3Fu) << 6) |
                      (static_cast<unsigned char>(s[i + 3]) & 0x3Fu);
        i += 4;
        return cp;
    }
    ++i;
    return 0xFFFDu;
}

static bool is_unicode_control(uint32_t cp) noexcept {
    return cp <= 0x1Fu || (cp >= 0x7Fu && cp <= 0x9Fu);
}

static bool is_unicode_whitespace(uint32_t cp) noexcept {
    if (cp == 0x20 || (cp >= 0x09 && cp <= 0x0D)) return true;
    return cp == 0x85 || cp == 0xA0 || cp == 0x1680 ||
           (cp >= 0x2000 && cp <= 0x200A) || cp == 0x2028 || cp == 0x2029 ||
           cp == 0x202F || cp == 0x205F || cp == 0x3000;
}

size_t utf8_char_count(std::string_view s) noexcept {
    size_t count = 0;
    size_t i = 0;
    while (i < s.size()) {
        (void)next_utf8_cp(s, i);
        ++count;
    }
    return count;
}

bool utf8_has_control(std::string_view s) noexcept {
    size_t i = 0;
    while (i < s.size()) {
        if (is_unicode_control(next_utf8_cp(s, i))) return true;
    }
    return false;
}

bool utf8_has_control_or_nonchar(std::string_view s) noexcept {
    size_t i = 0;
    while (i < s.size()) {
        uint32_t cp = next_utf8_cp(s, i);
        if (is_unicode_control(cp) || cp == 0xFFFEu || cp == 0xFFFFu) return true;
    }
    return false;
}

std::string trim_utf8_whitespace(std::string_view s) {
    size_t start = 0;
    while (start < s.size()) {
        size_t next = start;
        if (!is_unicode_whitespace(next_utf8_cp(s, next))) break;
        start = next;
    }
    size_t end = start;
    size_t i = start;
    while (i < s.size()) {
        size_t next = i;
        if (!is_unicode_whitespace(next_utf8_cp(s, next))) {
            end = next;
        }
        i = next;
    }
    return std::string(s.substr(start, end - start));
}

bool is_blank_utf8(std::string_view s) noexcept {
    size_t i = 0;
    while (i < s.size()) {
        if (!is_unicode_whitespace(next_utf8_cp(s, i))) return false;
    }
    return true;
}

std::string canonical_digest_hex(const kaiwu::base::Json& value) {
    return kaiwu::base::hash_canonical_hex(value);
}

// ============================================================================
// Pure C++20 Strict PNG Verifier & Decoder (CRC32 + RFC1950/1951 + Filters + Adam7)
// ============================================================================

namespace {

uint32_t crc32_ieee(const uint8_t* data, size_t len) noexcept {
    static const std::array<uint32_t, 256> kTable = []() {
        std::array<uint32_t, 256> t{};
        for (uint32_t i = 0; i < 256; ++i) {
            uint32_t c = i;
            for (int k = 0; k < 8; ++k) {
                c = (c & 1u) ? (0xEDB88320u ^ (c >> 1)) : (c >> 1);
            }
            t[i] = c;
        }
        return t;
    }();
    uint32_t c = 0xFFFFFFFFu;
    for (size_t i = 0; i < len; ++i) {
        c = kTable[(c ^ data[i]) & 0xFFu] ^ (c >> 8);
    }
    return c ^ 0xFFFFFFFFu;
}

uint32_t adler32_calc(const uint8_t* data, size_t len) noexcept {
    uint32_t a = 1;
    uint32_t b = 0;
    constexpr uint32_t kMod = 65521u;
    for (size_t i = 0; i < len; ++i) {
        a = (a + data[i]) % kMod;
        b = (b + a) % kMod;
    }
    return (b << 16) | a;
}

uint32_t read_be32(const uint8_t* p) noexcept {
    return (static_cast<uint32_t>(p[0]) << 24) |
           (static_cast<uint32_t>(p[1]) << 16) |
           (static_cast<uint32_t>(p[2]) << 8) |
           static_cast<uint32_t>(p[3]);
}

struct BitReader {
    const uint8_t* data = nullptr;
    size_t len = 0;
    size_t byte_pos = 0;
    uint32_t bit_buf = 0;
    int bit_count = 0;

    bool ensure(int n) noexcept {
        while (bit_count < n) {
            if (byte_pos >= len) return false;
            bit_buf |= static_cast<uint32_t>(data[byte_pos++]) << bit_count;
            bit_count += 8;
        }
        return true;
    }

    bool read_bits(int n, uint32_t& out) noexcept {
        if (n == 0) {
            out = 0;
            return true;
        }
        if (!ensure(n)) return false;
        out = bit_buf & ((1u << n) - 1u);
        bit_buf >>= n;
        bit_count -= n;
        return true;
    }

    void align_byte() noexcept {
        int drop = bit_count & 7;
        bit_buf >>= drop;
        bit_count -= drop;
    }

    bool read_aligned_u16(uint16_t& out) noexcept {
        align_byte();
        uint32_t v = 0;
        if (!read_bits(16, v)) return false;
        out = static_cast<uint16_t>(v);
        return true;
    }

    size_t bytes_consumed() const noexcept {
        return byte_pos - static_cast<size_t>(bit_count / 8);
    }
};

struct HuffTable {
    static constexpr int kMaxBits = 15;
    std::array<int, kMaxBits + 1> count{};
    std::vector<uint16_t> symbols;

    bool build(const uint8_t* lengths, int num_symbols) {
        count.fill(0);
        for (int i = 0; i < num_symbols; ++i) {
            if (lengths[i] > kMaxBits) return false;
            count[lengths[i]]++;
        }
        if (count[0] == num_symbols) {
            symbols.clear();
            return true;
        }
        int left = 1;
        for (int len = 1; len <= kMaxBits; ++len) {
            left <<= 1;
            left -= count[len];
            if (left < 0) return false;
        }
        std::array<int, kMaxBits + 1> offs{};
        offs[1] = 0;
        for (int len = 1; len < kMaxBits; ++len) {
            offs[len + 1] = offs[len] + count[len];
        }
        symbols.assign(static_cast<size_t>(offs[kMaxBits] + count[kMaxBits]), 0);
        for (int sym = 0; sym < num_symbols; ++sym) {
            if (lengths[sym] != 0) {
                symbols[static_cast<size_t>(offs[lengths[sym]]++)] = static_cast<uint16_t>(sym);
            }
        }
        return true;
    }

    bool decode(BitReader& br, uint16_t& out_sym) const noexcept {
        int code = 0;
        int first = 0;
        int index = 0;
        for (int len = 1; len <= kMaxBits; ++len) {
            uint32_t bit = 0;
            if (!br.read_bits(1, bit)) return false;
            code |= static_cast<int>(bit);
            int c = count[len];
            if (code - c < first) {
                out_sym = symbols[static_cast<size_t>(index + (code - first))];
                return true;
            }
            index += c;
            first = (first + c) << 1;
            code <<= 1;
        }
        return false;
    }
};

bool inflate_zlib(
    const uint8_t* src,
    size_t src_len,
    size_t expected_len,
    bool verify_adler,
    std::vector<uint8_t>& out) {
    if (src_len < 6) return false;
    uint8_t cmf = src[0];
    uint8_t flg = src[1];
    if ((cmf & 0x0Fu) != 8u) return false; // deflate
    if (((cmf >> 4) & 0x0Fu) > 7u) return false;
    if (((static_cast<uint32_t>(cmf) << 8) | flg) % 31u != 0) return false;
    if ((flg & 0x20u) != 0) return false; // FDICT not allowed in PNG

    BitReader br;
    br.data = src + 2;
    br.len = src_len - 2;

    out.clear();
    out.reserve(expected_len);

    static constexpr uint16_t kLenBase[29] = {
        3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31,
        35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258};
    static constexpr uint8_t kLenExtra[29] = {
        0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2,
        3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0};
    static constexpr uint16_t kDistBase[30] = {
        1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193,
        257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577};
    static constexpr uint8_t kDistExtra[30] = {
        0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6,
        7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13};
    static constexpr uint8_t kCodeLenOrder[19] = {
        16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15};

    bool bfinal = false;
    while (!bfinal) {
        uint32_t fin = 0, btype = 0;
        if (!br.read_bits(1, fin) || !br.read_bits(2, btype)) return false;
        bfinal = (fin != 0);

        if (btype == 0) {
            uint16_t len = 0, nlen = 0;
            if (!br.read_aligned_u16(len) || !br.read_aligned_u16(nlen)) return false;
            if (static_cast<uint16_t>(~len) != nlen) return false;
            size_t pos = br.bytes_consumed();
            if (pos + len > br.len) return false;
            if (out.size() + len > expected_len) return false;
            out.insert(out.end(), br.data + pos, br.data + pos + len);
            br.byte_pos = pos + len;
            br.bit_buf = 0;
            br.bit_count = 0;
        } else if (btype == 1 || btype == 2) {
            HuffTable litlen_table;
            HuffTable dist_table;
            if (btype == 1) {
                uint8_t lit_lens[288];
                for (int i = 0; i <= 143; ++i) lit_lens[i] = 8;
                for (int i = 144; i <= 255; ++i) lit_lens[i] = 9;
                for (int i = 256; i <= 279; ++i) lit_lens[i] = 7;
                for (int i = 280; i <= 287; ++i) lit_lens[i] = 8;
                uint8_t dist_lens[32];
                std::memset(dist_lens, 5, sizeof(dist_lens));
                if (!litlen_table.build(lit_lens, 288) || !dist_table.build(dist_lens, 32)) {
                    return false;
                }
            } else {
                uint32_t hlit_r = 0, hdist_r = 0, hclen_r = 0;
                if (!br.read_bits(5, hlit_r) || !br.read_bits(5, hdist_r) || !br.read_bits(4, hclen_r)) {
                    return false;
                }
                int hlit = static_cast<int>(hlit_r) + 257;
                int hdist = static_cast<int>(hdist_r) + 1;
                int hclen = static_cast<int>(hclen_r) + 4;
                if (hlit > 286 || hdist > 30) return false;

                uint8_t cl_lens[19]{};
                for (int i = 0; i < hclen; ++i) {
                    uint32_t v = 0;
                    if (!br.read_bits(3, v)) return false;
                    cl_lens[kCodeLenOrder[i]] = static_cast<uint8_t>(v);
                }
                HuffTable cl_table;
                if (!cl_table.build(cl_lens, 19)) return false;

                std::vector<uint8_t> lens(static_cast<size_t>(hlit + hdist), 0);
                int idx = 0;
                while (idx < hlit + hdist) {
                    uint16_t sym = 0;
                    if (!cl_table.decode(br, sym)) return false;
                    if (sym < 16) {
                        lens[static_cast<size_t>(idx++)] = static_cast<uint8_t>(sym);
                    } else if (sym == 16) {
                        if (idx == 0) return false;
                        uint32_t extra = 0;
                        if (!br.read_bits(2, extra)) return false;
                        int rep = static_cast<int>(extra) + 3;
                        if (idx + rep > hlit + hdist) return false;
                        uint8_t prev = lens[static_cast<size_t>(idx - 1)];
                        for (int r = 0; r < rep; ++r) lens[static_cast<size_t>(idx++)] = prev;
                    } else if (sym == 17) {
                        uint32_t extra = 0;
                        if (!br.read_bits(3, extra)) return false;
                        int rep = static_cast<int>(extra) + 3;
                        if (idx + rep > hlit + hdist) return false;
                        for (int r = 0; r < rep; ++r) lens[static_cast<size_t>(idx++)] = 0;
                    } else if (sym == 18) {
                        uint32_t extra = 0;
                        if (!br.read_bits(7, extra)) return false;
                        int rep = static_cast<int>(extra) + 11;
                        if (idx + rep > hlit + hdist) return false;
                        for (int r = 0; r < rep; ++r) lens[static_cast<size_t>(idx++)] = 0;
                    } else {
                        return false;
                    }
                }
                if (lens[256] == 0) return false;
                if (!litlen_table.build(lens.data(), hlit) ||
                    !dist_table.build(lens.data() + hlit, hdist)) {
                    return false;
                }
            }

            for (;;) {
                uint16_t sym = 0;
                if (!litlen_table.decode(br, sym)) return false;
                if (sym < 256) {
                    if (out.size() >= expected_len) return false;
                    out.push_back(static_cast<uint8_t>(sym));
                } else if (sym == 256) {
                    break;
                } else {
                    if (sym > 285) return false;
                    int lidx = sym - 257;
                    uint32_t extra_l = 0;
                    if (!br.read_bits(kLenExtra[lidx], extra_l)) return false;
                    size_t match_len = static_cast<size_t>(kLenBase[lidx]) + extra_l;

                    uint16_t dsym = 0;
                    if (!dist_table.decode(br, dsym) || dsym >= 30) return false;
                    uint32_t extra_d = 0;
                    if (!br.read_bits(kDistExtra[dsym], extra_d)) return false;
                    size_t dist = static_cast<size_t>(kDistBase[dsym]) + extra_d;

                    if (dist == 0 || dist > out.size()) return false;
                    if (out.size() + match_len > expected_len) return false;
                    for (size_t k = 0; k < match_len; ++k) {
                        uint8_t b = out[out.size() - dist];
                        out.push_back(b);
                    }
                }
            }
        } else {
            return false;
        }
    }

    if (out.size() != expected_len) return false;
    br.align_byte();
    size_t consumed = br.bytes_consumed();
    if (consumed + 4 > br.len) return false;
    if (verify_adler) {
        uint32_t expected_adler = read_be32(br.data + consumed);
        if (adler32_calc(out.data(), out.size()) != expected_adler) return false;
    }
    return true;
}

uint8_t paeth_predictor(int a, int b, int c) noexcept {
    int p = a + b - c;
    int pa = std::abs(p - a);
    int pb = std::abs(p - b);
    int pc = std::abs(p - c);
    if (pa <= pb && pa <= pc) return static_cast<uint8_t>(a);
    if (pb <= pc) return static_cast<uint8_t>(b);
    return static_cast<uint8_t>(c);
}

int png_channels(uint8_t color_type) noexcept {
    switch (color_type) {
        case 0: return 1; // Grayscale
        case 2: return 3; // RGB
        case 3: return 1; // Indexed
        case 4: return 2; // GrayAlpha
        case 6: return 4; // RGBA
        default: return 0;
    }
}

bool valid_png_color_depth(uint8_t color_type, uint8_t bit_depth) noexcept {
    switch (color_type) {
        case 0: return bit_depth == 1 || bit_depth == 2 || bit_depth == 4 || bit_depth == 8 || bit_depth == 16;
        case 2: return bit_depth == 8 || bit_depth == 16;
        case 3: return bit_depth == 1 || bit_depth == 2 || bit_depth == 4 || bit_depth == 8;
        case 4: return bit_depth == 8 || bit_depth == 16;
        case 6: return bit_depth == 8 || bit_depth == 16;
        default: return false;
    }
}

uint64_t row_bytes_u64(uint32_t width, uint8_t color_type, uint8_t bit_depth) noexcept {
    uint64_t bits_per_pixel = static_cast<uint64_t>(png_channels(color_type)) * bit_depth;
    return (static_cast<uint64_t>(width) * bits_per_pixel + 7u) / 8u;
}

bool unfilter_pass(
    const uint8_t* raw,
    uint32_t pass_w,
    uint32_t pass_h,
    size_t row_bytes,
    size_t bpp,
    std::vector<uint8_t>& decoded_pass) {
    decoded_pass.resize(static_cast<size_t>(pass_h) * row_bytes);
    for (uint32_t y = 0; y < pass_h; ++y) {
        const uint8_t* in_row = raw + static_cast<size_t>(y) * (row_bytes + 1);
        uint8_t filter = in_row[0];
        const uint8_t* src = in_row + 1;
        uint8_t* dst = decoded_pass.data() + static_cast<size_t>(y) * row_bytes;
        const uint8_t* prev = (y > 0) ? (dst - row_bytes) : nullptr;
        switch (filter) {
            case 0:
                std::memcpy(dst, src, row_bytes);
                break;
            case 1:
                for (size_t i = 0; i < row_bytes; ++i) {
                    uint8_t a = (i >= bpp) ? dst[i - bpp] : 0;
                    dst[i] = static_cast<uint8_t>(src[i] + a);
                }
                break;
            case 2:
                for (size_t i = 0; i < row_bytes; ++i) {
                    uint8_t b = prev ? prev[i] : 0;
                    dst[i] = static_cast<uint8_t>(src[i] + b);
                }
                break;
            case 3:
                for (size_t i = 0; i < row_bytes; ++i) {
                    int a = (i >= bpp) ? dst[i - bpp] : 0;
                    int b = prev ? prev[i] : 0;
                    dst[i] = static_cast<uint8_t>(src[i] + ((a + b) >> 1));
                }
                break;
            case 4:
                for (size_t i = 0; i < row_bytes; ++i) {
                    int a = (i >= bpp) ? dst[i - bpp] : 0;
                    int b = prev ? prev[i] : 0;
                    int c = (prev && i >= bpp) ? prev[i - bpp] : 0;
                    dst[i] = static_cast<uint8_t>(src[i] + paeth_predictor(a, b, c));
                }
                break;
            default:
                return false;
        }
    }
    (void)pass_w;
    return true;
}

struct ParsedChunks {
    PngInfo info;
    std::vector<uint8_t> idat;
    bool has_plte = false;
    bool has_iend = false;
};

ParsedChunks parse_png_chunks(const uint8_t* data, size_t len, bool verify_checksums, bool collect_idat) {
    static constexpr uint8_t kSig[8] = {0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};
    if (!data || len < 8 || std::memcmp(data, kSig, 8) != 0) {
        throw_op("INVALID_IMAGE");
    }
    size_t pos = 8;
    bool seen_ihdr = false;
    bool seen_idat = false;
    bool ended_idat = false;
    ParsedChunks out;

    while (pos < len) {
        if (len - pos < 12) throw_op("INVALID_IMAGE");
        uint32_t clen = read_be32(data + pos);
        const uint8_t* ctype = data + pos + 4;
        if (clen > 0x7FFFFFFFu || static_cast<size_t>(clen) > len - pos - 12) {
            throw_op("INVALID_IMAGE");
        }
        const uint8_t* cdata = data + pos + 8;
        uint32_t crc_file = read_be32(cdata + clen);
        if (verify_checksums) {
            uint32_t crc_calc = crc32_ieee(ctype, static_cast<size_t>(clen) + 4);
            if (crc_calc != crc_file) {
                throw_op("INVALID_IMAGE");
            }
        }
        pos += 12 + static_cast<size_t>(clen);

        if (!seen_ihdr) {
            if (std::memcmp(ctype, "IHDR", 4) != 0 || clen != 13) {
                throw_op("INVALID_IMAGE");
            }
            seen_ihdr = true;
            out.info.width = read_be32(cdata);
            out.info.height = read_be32(cdata + 4);
            out.info.bit_depth = cdata[8];
            out.info.color_type = cdata[9];
            uint8_t compression = cdata[10];
            uint8_t filter = cdata[11];
            out.info.interlace = cdata[12];
            if (out.info.width == 0 || out.info.height == 0 ||
                out.info.width > 0x7FFFFFFFu || out.info.height > 0x7FFFFFFFu ||
                compression != 0 || filter != 0 ||
                (out.info.interlace != 0 && out.info.interlace != 1) ||
                !valid_png_color_depth(out.info.color_type, out.info.bit_depth)) {
                throw_op("INVALID_IMAGE");
            }
            uint64_t rb = row_bytes_u64(out.info.width, out.info.color_type, out.info.bit_depth);
            if (rb == 0 || out.info.height > (std::numeric_limits<uint64_t>::max() / rb)) {
                throw_op("SIZE_LIMIT");
            }
            out.info.output_buffer_size = rb * static_cast<uint64_t>(out.info.height);
            continue;
        }

        if (std::memcmp(ctype, "IHDR", 4) == 0) {
            throw_op("INVALID_IMAGE");
        } else if (std::memcmp(ctype, "acTL", 4) == 0) {
            out.info.has_actl = true;
        } else if (std::memcmp(ctype, "tRNS", 4) == 0) {
            out.info.has_trns = true;
        } else if (std::memcmp(ctype, "PLTE", 4) == 0) {
            if (clen == 0 || (clen % 3) != 0 || clen > 768) throw_op("INVALID_IMAGE");
            out.has_plte = true;
        } else if (std::memcmp(ctype, "IDAT", 4) == 0) {
            if (ended_idat) throw_op("INVALID_IMAGE");
            seen_idat = true;
            if (collect_idat) {
                out.idat.insert(out.idat.end(), cdata, cdata + clen);
            }
        } else if (std::memcmp(ctype, "IEND", 4) == 0) {
            if (clen != 0) throw_op("INVALID_IMAGE");
            out.has_iend = true;
            break;
        } else {
            if (seen_idat) ended_idat = true;
        }
    }

    if (!seen_ihdr || !seen_idat || !out.has_iend) {
        throw_op("INVALID_IMAGE");
    }
    if (out.info.color_type == 3 && !out.has_plte) {
        throw_op("INVALID_IMAGE");
    }
    return out;
}

} // namespace

PngInfo inspect_png_header(const uint8_t* data, size_t len, bool verify_checksums) {
    ParsedChunks parsed = parse_png_chunks(data, len, verify_checksums, false);
    return parsed.info;
}

PngDecodeResult decode_png_strict(
    const uint8_t* data,
    size_t len,
    const PngDecodeOptions& opts) {
    ParsedChunks parsed = parse_png_chunks(data, len, opts.verify_checksums, true);
    const PngInfo& info = parsed.info;

    const uint64_t pixels = static_cast<uint64_t>(info.width) * static_cast<uint64_t>(info.height);
    if (opts.max_pixels > 0 && pixels > opts.max_pixels) {
        throw_op("SIZE_LIMIT");
    }
    if (opts.reject_apng && info.has_actl) {
        throw_op("INVALID_IMAGE");
    }
    if (opts.require_8bit && info.bit_depth != 8) {
        throw_op("INVALID_IMAGE");
    }
    if (opts.reject_trns && info.has_trns) {
        throw_op("INVALID_IMAGE");
    }
    if (opts.require_rgba && info.color_type != 6) {
        throw_op("ALPHA_REQUIRED");
    }
    if (opts.require_rgb_or_rgba && info.color_type != 2 && info.color_type != 6) {
        throw_op("INVALID_IMAGE");
    }
    if (opts.max_output_bytes > 0 && info.output_buffer_size > opts.max_output_bytes) {
        throw_op("SIZE_LIMIT");
    }

    // Compute exact expected raw decompressed length (including filter bytes).
    uint64_t expected_raw = 0;
    static constexpr uint32_t kAdam7X0[7] = {0, 4, 0, 2, 0, 1, 0};
    static constexpr uint32_t kAdam7Y0[7] = {0, 0, 4, 0, 2, 0, 1};
    static constexpr uint32_t kAdam7DX[7] = {8, 8, 4, 4, 2, 2, 1};
    static constexpr uint32_t kAdam7DY[7] = {8, 8, 8, 4, 4, 2, 2};

    if (info.interlace == 0) {
        uint64_t rb = row_bytes_u64(info.width, info.color_type, info.bit_depth);
        expected_raw = (rb + 1u) * static_cast<uint64_t>(info.height);
    } else {
        for (int p = 0; p < 7; ++p) {
            if (info.width <= kAdam7X0[p] || info.height <= kAdam7Y0[p]) continue;
            uint32_t pw = (info.width - kAdam7X0[p] + kAdam7DX[p] - 1u) / kAdam7DX[p];
            uint32_t ph = (info.height - kAdam7Y0[p] + kAdam7DY[p] - 1u) / kAdam7DY[p];
            uint64_t rb = row_bytes_u64(pw, info.color_type, info.bit_depth);
            expected_raw += (rb + 1u) * static_cast<uint64_t>(ph);
        }
    }
    const uint64_t hard_cap = (opts.max_output_bytes > 0)
        ? (opts.max_output_bytes + static_cast<uint64_t>(info.height) * 8u + 4096u)
        : (256ull * 1024ull * 1024ull);
    if (expected_raw > hard_cap || expected_raw > static_cast<uint64_t>(std::numeric_limits<size_t>::max())) {
        throw_op("SIZE_LIMIT");
    }

    std::vector<uint8_t> raw;
    if (!inflate_zlib(
            parsed.idat.data(),
            parsed.idat.size(),
            static_cast<size_t>(expected_raw),
            opts.verify_checksums,
            raw)) {
        throw_op("INVALID_IMAGE");
    }

    const size_t bpp = std::max<size_t>(
        1, (static_cast<size_t>(png_channels(info.color_type)) * info.bit_depth + 7u) / 8u);

    std::vector<uint8_t> image_bytes;
    if (info.interlace == 0) {
        size_t rb = static_cast<size_t>(row_bytes_u64(info.width, info.color_type, info.bit_depth));
        if (!unfilter_pass(raw.data(), info.width, info.height, rb, bpp, image_bytes)) {
            throw_op("INVALID_IMAGE");
        }
    } else {
        // Unfilter all 7 passes (and assemble into image_bytes when output_rgba is requested).
        size_t offset = 0;
        if (opts.output_rgba) {
            image_bytes.assign(static_cast<size_t>(info.output_buffer_size), 0);
        }
        size_t full_rb = static_cast<size_t>(row_bytes_u64(info.width, info.color_type, info.bit_depth));
        for (int p = 0; p < 7; ++p) {
            if (info.width <= kAdam7X0[p] || info.height <= kAdam7Y0[p]) continue;
            uint32_t pw = (info.width - kAdam7X0[p] + kAdam7DX[p] - 1u) / kAdam7DX[p];
            uint32_t ph = (info.height - kAdam7Y0[p] + kAdam7DY[p] - 1u) / kAdam7DY[p];
            size_t rb = static_cast<size_t>(row_bytes_u64(pw, info.color_type, info.bit_depth));
            std::vector<uint8_t> pass_data;
            if (!unfilter_pass(raw.data() + offset, pw, ph, rb, bpp, pass_data)) {
                throw_op("INVALID_IMAGE");
            }
            offset += static_cast<size_t>(ph) * (rb + 1);
            if (opts.output_rgba && info.bit_depth == 8) {
                for (uint32_t py = 0; py < ph; ++py) {
                    uint32_t dy = kAdam7Y0[p] + py * kAdam7DY[p];
                    for (uint32_t px = 0; px < pw; ++px) {
                        uint32_t dx = kAdam7X0[p] + px * kAdam7DX[p];
                        std::memcpy(
                            image_bytes.data() + static_cast<size_t>(dy) * full_rb + static_cast<size_t>(dx) * bpp,
                            pass_data.data() + static_cast<size_t>(py) * rb + static_cast<size_t>(px) * bpp,
                            bpp);
                    }
                }
            }
        }
    }

    PngDecodeResult result;
    result.info = info;
    if (opts.output_rgba) {
        if (info.bit_depth == 8 && info.color_type == 6) {
            result.rgba = std::move(image_bytes);
        } else if (info.bit_depth == 8 && info.color_type == 2) {
            result.rgba.resize(static_cast<size_t>(pixels) * 4u);
            for (size_t i = 0; i < static_cast<size_t>(pixels); ++i) {
                result.rgba[i * 4 + 0] = image_bytes[i * 3 + 0];
                result.rgba[i * 4 + 1] = image_bytes[i * 3 + 1];
                result.rgba[i * 4 + 2] = image_bytes[i * 3 + 2];
                result.rgba[i * 4 + 3] = 255u;
            }
        } else {
            throw_op("INVALID_IMAGE");
        }
    }
    return result;
}

// ============================================================================
// Strict Flat XML Event Parser (quick_xml equivalent for C07 SVG verification)
// ============================================================================

namespace {

void append_utf8_cp(std::string& out, uint32_t cp) {
    if (cp < 0x80u) {
        out.push_back(static_cast<char>(cp));
    } else if (cp < 0x800u) {
        out.push_back(static_cast<char>(0xC0u | (cp >> 6)));
        out.push_back(static_cast<char>(0x80u | (cp & 0x3Fu)));
    } else if (cp < 0x10000u) {
        out.push_back(static_cast<char>(0xE0u | (cp >> 12)));
        out.push_back(static_cast<char>(0x80u | ((cp >> 6) & 0x3Fu)));
        out.push_back(static_cast<char>(0x80u | (cp & 0x3Fu)));
    } else {
        out.push_back(static_cast<char>(0xF0u | (cp >> 18)));
        out.push_back(static_cast<char>(0x80u | ((cp >> 12) & 0x3Fu)));
        out.push_back(static_cast<char>(0x80u | ((cp >> 6) & 0x3Fu)));
        out.push_back(static_cast<char>(0x80u | (cp & 0x3Fu)));
    }
}

std::optional<std::string> normalize_xml_attr(std::string_view raw) {
    std::string out;
    out.reserve(raw.size());
    for (size_t i = 0; i < raw.size();) {
        char c = raw[i];
        if (c == '\r') {
            if (i + 1 < raw.size() && raw[i + 1] == '\n') ++i;
            out.push_back(' ');
            ++i;
        } else if (c == '\n' || c == '\t') {
            out.push_back(' ');
            ++i;
        } else if (c == '&') {
            size_t semi = raw.find(';', i + 1);
            if (semi == std::string_view::npos) return std::nullopt;
            std::string_view ent = raw.substr(i + 1, semi - (i + 1));
            if (ent == "amp") {
                out.push_back('&');
            } else if (ent == "lt") {
                out.push_back('<');
            } else if (ent == "gt") {
                out.push_back('>');
            } else if (ent == "quot") {
                out.push_back('"');
            } else if (ent == "apos") {
                out.push_back('\'');
            } else if (ent.size() >= 2 && ent[0] == '#') {
                uint32_t cp = 0;
                if (ent[1] == 'x' || ent[1] == 'X') {
                    if (ent.size() < 3) return std::nullopt;
                    for (size_t k = 2; k < ent.size(); ++k) {
                        char h = ent[k];
                        uint32_t d = 0;
                        if (h >= '0' && h <= '9') d = static_cast<uint32_t>(h - '0');
                        else if (h >= 'a' && h <= 'f') d = static_cast<uint32_t>(10 + h - 'a');
                        else if (h >= 'A' && h <= 'F') d = static_cast<uint32_t>(10 + h - 'A');
                        else return std::nullopt;
                        cp = (cp << 4) | d;
                        if (cp > 0x10FFFFu) return std::nullopt;
                    }
                } else {
                    for (size_t k = 1; k < ent.size(); ++k) {
                        char h = ent[k];
                        if (h < '0' || h > '9') return std::nullopt;
                        cp = cp * 10u + static_cast<uint32_t>(h - '0');
                        if (cp > 0x10FFFFu) return std::nullopt;
                    }
                }
                if (cp == 0 || (cp >= 0xD800u && cp <= 0xDFFFu) || cp > 0x10FFFFu) {
                    return std::nullopt;
                }
                append_utf8_cp(out, cp);
            } else {
                return std::nullopt;
            }
            i = semi + 1;
        } else if (c == '<') {
            return std::nullopt;
        } else {
            out.push_back(c);
            ++i;
        }
    }
    return out;
}

bool is_xml_ws(char c) noexcept {
    return c == ' ' || c == '\t' || c == '\r' || c == '\n';
}

bool is_xml_name_char(char c) noexcept {
    unsigned char u = static_cast<unsigned char>(c);
    if (u >= 0x80u) return true;
    return (u >= 'a' && u <= 'z') || (u >= 'A' && u <= 'Z') ||
           (u >= '0' && u <= '9') || u == '_' || u == '-' || u == '.' || u == ':';
}

} // namespace

std::optional<XmlEvent> StrictXmlReader::next_event() {
    if (pos_ >= input_.size()) {
        return XmlEvent{XmlEvent::Kind::Eof, {}, {}};
    }
    if (input_[pos_] != '<') {
        size_t next_lt = input_.find('<', pos_);
        pos_ = (next_lt == std::string_view::npos) ? input_.size() : next_lt;
        return XmlEvent{XmlEvent::Kind::Other, {}, {}};
    }
    if (pos_ + 1 >= input_.size()) return std::nullopt;
    char c1 = input_[pos_ + 1];
    if (c1 == '?' || c1 == '!') {
        // PI, XML Decl, Comment, CDATA, or DOCTYPE -> treated as Other (rejected by C07 subset).
        size_t end = input_.find('>', pos_ + 2);
        if (end == std::string_view::npos) return std::nullopt;
        pos_ = end + 1;
        return XmlEvent{XmlEvent::Kind::Other, {}, {}};
    }
    if (c1 == '/') {
        pos_ += 2;
        size_t name_start = pos_;
        while (pos_ < input_.size() && is_xml_name_char(input_[pos_])) ++pos_;
        if (pos_ == name_start) return std::nullopt;
        std::string name(input_.substr(name_start, pos_ - name_start));
        while (pos_ < input_.size() && is_xml_ws(input_[pos_])) ++pos_;
        if (pos_ >= input_.size() || input_[pos_] != '>') return std::nullopt;
        ++pos_;
        return XmlEvent{XmlEvent::Kind::End, std::move(name), {}};
    }

    // Start or Empty tag
    ++pos_; // skip '<'
    size_t name_start = pos_;
    while (pos_ < input_.size() && is_xml_name_char(input_[pos_])) ++pos_;
    if (pos_ == name_start) return std::nullopt;
    XmlEvent ev;
    ev.name = std::string(input_.substr(name_start, pos_ - name_start));

    for (;;) {
        bool saw_ws = false;
        while (pos_ < input_.size() && is_xml_ws(input_[pos_])) {
            saw_ws = true;
            ++pos_;
        }
        if (pos_ >= input_.size()) return std::nullopt;
        if (input_[pos_] == '>') {
            ++pos_;
            ev.kind = XmlEvent::Kind::Start;
            return ev;
        }
        if (input_[pos_] == '/') {
            if (pos_ + 1 >= input_.size() || input_[pos_ + 1] != '>') return std::nullopt;
            pos_ += 2;
            ev.kind = XmlEvent::Kind::Empty;
            return ev;
        }
        if (!saw_ws) return std::nullopt;

        size_t kstart = pos_;
        while (pos_ < input_.size() && is_xml_name_char(input_[pos_])) ++pos_;
        if (pos_ == kstart) return std::nullopt;
        std::string key(input_.substr(kstart, pos_ - kstart));

        while (pos_ < input_.size() && is_xml_ws(input_[pos_])) ++pos_;
        if (pos_ >= input_.size() || input_[pos_] != '=') return std::nullopt;
        ++pos_;
        while (pos_ < input_.size() && is_xml_ws(input_[pos_])) ++pos_;
        if (pos_ >= input_.size() || (input_[pos_] != '"' && input_[pos_] != '\'')) {
            return std::nullopt;
        }
        char quote = input_[pos_++];
        size_t vstart = pos_;
        size_t vend = input_.find(quote, vstart);
        if (vend == std::string_view::npos) return std::nullopt;
        auto normalized = normalize_xml_attr(input_.substr(vstart, vend - vstart));
        if (!normalized) return std::nullopt;
        pos_ = vend + 1;
        ev.attributes.push_back(XmlAttribute{std::move(key), std::move(*normalized)});
    }
}

} // namespace kaiwu::cli::ops
