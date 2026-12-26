#pragma once

#include "base/json.hpp"
#include "contracts/v37.hpp"

#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <filesystem>
#include <initializer_list>
#include <memory>
#include <optional>
#include <span>
#include <stdexcept>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::cli::ops {

// Studio domain error carrying the exact canonical error code mapped to HTTP status by cpp-cli.
struct StudioOpError : std::runtime_error {
    std::string code;

    explicit StudioOpError(std::string error_code)
        : std::runtime_error(error_code), code(std::move(error_code)) {}

    StudioOpError(std::string error_code, const std::string& detail)
        : std::runtime_error(detail.empty() ? error_code : detail),
          code(std::move(error_code)) {}
};

[[noreturn]] inline void throw_op(std::string_view code) {
    throw StudioOpError(std::string(code));
}

inline void ensure_op(bool condition, std::string_view code) {
    if (!condition) {
        throw StudioOpError(std::string(code));
    }
}

// --- Win32 Safe Filesystem, Reparse-Point Guard, Exclusive Byte-Range Lock & TempDir ---

// Returns a Win32-API-ready UTF-16 path (adds \\?\ extended-length prefix when >= 240 chars).
std::wstring win32_wide_path(const std::filesystem::path& path);

// Verifies path exists, is NOT a reparse point / symlink / junction (0x400),
// and matches expect_dir. Throws StudioOpError(error_code) on violation or IO error.
void check_plain_path(
    const std::filesystem::path& path,
    bool expect_dir,
    std::string_view violation_code = "DENIED",
    std::string_view io_code = "STORE_IO");

// Checks whether path exists without following reparse points.
// Throws StudioOpError("STORE_IO") on unexpected access errors (not ERROR_FILE_NOT_FOUND / ERROR_PATH_NOT_FOUND).
bool path_exists_no_follow(const std::filesystem::path& path);

bool is_reparse_point_path(const std::filesystem::path& path);

bool is_readonly_file_path(const std::filesystem::path& path);
void seal_file_readonly(const std::filesystem::path& path);

// Returns true if path is a regular non-reparse file and writes its size.
std::optional<uint64_t> plain_file_size(const std::filesystem::path& path);

// RAII non-blocking exclusive byte-range lock matching Rust File::try_lock() on Windows.
class ExclusiveFileLock {
public:
    ExclusiveFileLock();
    ~ExclusiveFileLock();

    ExclusiveFileLock(const ExclusiveFileLock&) = delete;
    ExclusiveFileLock& operator=(const ExclusiveFileLock&) = delete;
    ExclusiveFileLock(ExclusiveFileLock&& other) noexcept;
    ExclusiveFileLock& operator=(ExclusiveFileLock&& other) noexcept;

    // Opens an existing file (read+write or read-only) and acquires an immediate exclusive lock.
    // Throws StudioOpError(busy_code) if locked, or StudioOpError(io_code) on other failures.
    static ExclusiveFileLock try_lock_existing(
        const std::filesystem::path& path,
        bool writable,
        std::string_view busy_code,
        std::string_view io_code = "STORE_IO");

    void unlock();
    bool is_locked() const noexcept;

private:
    struct Impl;
    std::unique_ptr<Impl> impl_;
};

// Creates a brand-new file (CREATE_NEW), writes all bytes, and flushes to disk (FlushFileBuffers).
void create_new_and_sync(
    const std::filesystem::path& path,
    const uint8_t* data,
    size_t len,
    std::string_view io_code = "STORE_IO");

inline void create_new_and_sync(
    const std::filesystem::path& path,
    std::string_view data,
    std::string_view io_code = "STORE_IO") {
    create_new_and_sync(
        path,
        reinterpret_cast<const uint8_t*>(data.data()),
        data.size(),
        io_code);
}

// Writes to a unique temp file in dir, flushes, and atomically replaces dir/filename.
void atomic_replace_in_dir(
    const std::filesystem::path& dir,
    const std::filesystem::path& target,
    const uint8_t* data,
    size_t len,
    std::string_view io_code = "STORE_IO");

// Writes to a unique temp file in dir, flushes, and publishes to target without clobbering existing file.
// Returns false if target already existed.
bool atomic_publish_noclobber(
    const std::filesystem::path& dir,
    const std::filesystem::path& target,
    const uint8_t* data,
    size_t len,
    std::string_view io_code = "STORE_IO");

// Reads at most max_bytes from a regular file (checking length <= max_bytes).
// Throws StudioOpError(limit_code) if larger than max_bytes.
std::vector<uint8_t> read_file_bounded(
    const std::filesystem::path& path,
    uint64_t max_bytes,
    std::string_view limit_code = "SIZE_LIMIT",
    std::string_view io_code = "STORE_IO");

// RAII temporary directory created strictly inside a caller-chosen parent directory.
class ScopedTempDir {
public:
    ScopedTempDir() = default;
    ~ScopedTempDir();

    ScopedTempDir(const ScopedTempDir&) = delete;
    ScopedTempDir& operator=(const ScopedTempDir&) = delete;
    ScopedTempDir(ScopedTempDir&& other) noexcept;
    ScopedTempDir& operator=(ScopedTempDir&& other) noexcept;

    static ScopedTempDir create_in(
        const std::filesystem::path& parent,
        std::string_view prefix = ".kw-tmp-",
        std::string_view io_code = "STORE_IO");

    const std::filesystem::path& path() const noexcept { return path_; }

    // Releases ownership without deleting (e.g., after atomic rename/publish).
    void release() noexcept { owned_ = false; }

private:
    std::filesystem::path path_;
    bool owned_ = false;
};

// --- Strict RFC 3339 Timestamp Parsing & Comparison ---

struct Rfc3339Time {
    int64_t unix_seconds = 0;
    uint32_t nanoseconds = 0; // 0..999,999,999

    bool operator==(const Rfc3339Time& o) const noexcept {
        return unix_seconds == o.unix_seconds && nanoseconds == o.nanoseconds;
    }
    bool operator<(const Rfc3339Time& o) const noexcept {
        return unix_seconds < o.unix_seconds ||
               (unix_seconds == o.unix_seconds && nanoseconds < o.nanoseconds);
    }
    bool operator<=(const Rfc3339Time& o) const noexcept { return *this < o || *this == o; }
    bool operator>(const Rfc3339Time& o) const noexcept { return o < *this; }
    bool operator>=(const Rfc3339Time& o) const noexcept { return o <= *this; }
};

std::optional<Rfc3339Time> parse_rfc3339(std::string_view s);
Rfc3339Time utc_now_rfc3339_time();
std::string rfc3339_utc_now();
std::string rfc3339_utc_plus_days(int64_t days);

// --- String / Hash / Token / UUID Validation Helpers ---

bool is_ascii_hex_64(std::string_view s) noexcept;
bool is_lower_sha256_hex(std::string_view s) noexcept;
bool is_gflow_token(std::string_view s) noexcept;
bool is_valid_uuid_str(std::string_view s) noexcept;
std::string uuid_v4_simple_10();

size_t utf8_char_count(std::string_view s) noexcept;
bool utf8_has_control(std::string_view s) noexcept;
bool utf8_has_control_or_nonchar(std::string_view s) noexcept;
std::string trim_utf8_whitespace(std::string_view s);
bool is_blank_utf8(std::string_view s) noexcept;

// Computes canonical SHA-256 raw 64-hex digest (without "sha256:" prefix).
std::string canonical_digest_hex(const kaiwu::base::Json& value);

// --- Strict Zero-Dependency PNG Decoder & Verifier ---

struct PngInfo {
    uint32_t width = 0;
    uint32_t height = 0;
    uint8_t bit_depth = 0;
    uint8_t color_type = 0; // 0=Gray, 2=RGB, 3=Indexed, 4=GrayAlpha, 6=RGBA
    uint8_t interlace = 0;
    bool has_actl = false;
    bool has_trns = false;
    uint64_t output_buffer_size = 0; // Unpacked scanline buffer size matching Rust png crate
};

struct PngDecodeOptions {
    bool reject_apng = true;
    bool require_8bit = false;
    bool reject_trns = false;
    bool require_rgb_or_rgba = false;
    bool require_rgba = false;
    bool verify_checksums = true;
    uint64_t max_pixels = 0;       // 0 = unlimited
    uint64_t max_output_bytes = 0; // 0 = unlimited
    bool output_rgba = false;      // Convert decoded RGB/RGBA to packed 4-byte RGBA
};

struct PngDecodeResult {
    PngInfo info;
    std::vector<uint8_t> rgba; // Populated only when output_rgba == true
};

// Inspects PNG header chunks (IHDR, acTL, tRNS, PLTE) without decompressing IDAT.
// Throws StudioOpError("INVALID_IMAGE") on malformed PNG.
PngInfo inspect_png_header(const uint8_t* data, size_t len, bool verify_checksums = true);

// Fully decodes and verifies a PNG (chunk CRC32, zlib Adler32, deflate, filters, Adam7, IEND).
// Throws StudioOpError with "INVALID_IMAGE", "SIZE_LIMIT", "ALPHA_REQUIRED", etc.
PngDecodeResult decode_png_strict(
    const uint8_t* data,
    size_t len,
    const PngDecodeOptions& opts = {});

// --- Strict Flat XML Event Stream Parser (matches quick_xml::Reader for C07 SVG subset) ---

struct XmlAttribute {
    std::string key;
    std::string value; // Normalized per XML 1.0 attribute-value normalization + entity expansion
};

struct XmlEvent {
    enum class Kind { Start, Empty, End, Eof, Other };
    Kind kind = Kind::Other;
    std::string name;
    std::vector<XmlAttribute> attributes;
};

class StrictXmlReader {
public:
    explicit StrictXmlReader(std::string_view input) : input_(input), pos_(0) {}

    // Returns std::nullopt on malformed XML syntax.
    std::optional<XmlEvent> next_event();

private:
    std::string_view input_;
    size_t pos_ = 0;
};

// --- Concise C++20 Wire JSON, Result & Scope Helpers ---

inline const char* sanitize_op_code(
    std::string_view code,
    std::span<const char* const> allowed,
    const char* fallback = "RECHECK_REQUIRED") noexcept {
    for (const char* item : allowed) {
        if (code == item) return item;
    }
    return fallback;
}

template <typename T>
inline void require_op_ok(const kaiwu::contracts::v37::Result<T>& r) {
    if (!r.is_ok()) throw_op(r.error());
}

template <typename T>
inline T unwrap_op(kaiwu::contracts::v37::Result<T> r) {
    if (!r.is_ok()) throw_op(r.error());
    return std::move(r.value());
}

template <typename... Ts>
inline void validate_all_op(const kaiwu::contracts::v37::Scope& s, const Ts&... items) {
    (require_op_ok(kaiwu::contracts::v37::validate(items, s)), ...);
}

inline kaiwu::contracts::v37::Scope scope_with_approval(
    const kaiwu::contracts::v37::Scope& base,
    kaiwu::contracts::v37::Id approval) {
    auto s = base;
    s.authorize = [auth = base.authorize, approval = std::move(approval)](
                      kaiwu::contracts::v37::Purpose p, std::string_view r) -> bool {
        if (p == kaiwu::contracts::v37::Purpose::Approval) return r == approval.value;
        return auth ? auth(p, r) : false;
    };
    return s;
}

inline std::string_view op_bytes_view(const std::vector<uint8_t>& bytes) noexcept {
    return std::string_view(reinterpret_cast<const char*>(bytes.data()), bytes.size());
}

inline std::vector<uint8_t> op_str_bytes(std::string_view s) {
    return std::vector<uint8_t>(
        reinterpret_cast<const uint8_t*>(s.data()),
        reinterpret_cast<const uint8_t*>(s.data()) + s.size());
}

inline kaiwu::base::Json op_parse_json_bytes(
    const std::vector<uint8_t>& bytes,
    std::string_view err = "INVALID_WIRE") {
    auto parsed = kaiwu::base::try_parse_json(op_bytes_view(bytes));
    ensure_op(parsed.has_value(), err);
    return std::move(*parsed);
}

inline const kaiwu::base::Json::Object& op_obj(
    const kaiwu::base::Json& j,
    std::string_view err = "INVALID_WIRE") {
    ensure_op(j.is_object(), err);
    return j.as_object();
}

inline const kaiwu::base::Json::Object& op_exact_obj(
    const kaiwu::base::Json& j,
    size_t expected_size,
    std::string_view err = "INVALID_WIRE") {
    ensure_op(j.is_object() && j.size() == expected_size, err);
    return j.as_object();
}

inline void op_allow_keys(
    const kaiwu::base::Json::Object& obj,
    std::initializer_list<std::string_view> allowed,
    size_t min_required = 0,
    std::string_view err = "INVALID_WIRE") {
    for (const auto& [k, _] : obj) {
        bool ok = false;
        for (std::string_view a : allowed) {
            if (k == a) {
                ok = true;
                break;
            }
        }
        ensure_op(ok, err);
    }
    ensure_op(obj.size() >= min_required, err);
}

inline const kaiwu::base::Json::Object& op_exact_keys(
    const kaiwu::base::Json& j,
    std::initializer_list<std::string_view> keys,
    std::string_view err = "INVALID_WIRE") {
    const auto& obj = op_exact_obj(j, keys.size(), err);
    op_allow_keys(obj, keys, keys.size(), err);
    return obj;
}

inline const kaiwu::base::Json& op_field(
    const kaiwu::base::Json::Object& obj,
    std::string_view key,
    std::string_view err = "INVALID_WIRE") {
    const auto* p = obj.get(key);
    ensure_op(p != nullptr, err);
    return *p;
}

inline std::string op_str(
    const kaiwu::base::Json::Object& obj,
    std::string_view key,
    std::string_view err = "INVALID_WIRE") {
    const auto& v = op_field(obj, key, err);
    ensure_op(v.is_string(), err);
    return v.as_string();
}

inline std::optional<std::string> op_opt_str(
    const kaiwu::base::Json::Object& obj,
    std::string_view key,
    std::string_view err = "INVALID_WIRE") {
    const auto* p = obj.get(key);
    if (!p || p->is_null()) return std::nullopt;
    ensure_op(p->is_string(), err);
    return p->as_string();
}

inline bool op_bool(
    const kaiwu::base::Json::Object& obj,
    std::string_view key,
    std::string_view err = "INVALID_WIRE") {
    const auto& v = op_field(obj, key, err);
    ensure_op(v.is_bool(), err);
    return v.as_bool();
}

inline uint64_t op_u64(
    const kaiwu::base::Json::Object& obj,
    std::string_view key,
    std::string_view err = "INVALID_WIRE") {
    auto v = op_field(obj, key, err).try_uint64();
    ensure_op(v.has_value(), err);
    return *v;
}

inline uint32_t op_u32(
    const kaiwu::base::Json::Object& obj,
    std::string_view key,
    std::string_view err = "INVALID_WIRE") {
    uint64_t v = op_u64(obj, key, err);
    ensure_op(v <= UINT32_MAX, err);
    return static_cast<uint32_t>(v);
}

inline std::optional<uint32_t> op_opt_u32(
    const kaiwu::base::Json::Object& obj,
    std::string_view key,
    std::string_view err = "INVALID_WIRE") {
    const auto* p = obj.get(key);
    if (!p || p->is_null()) return std::nullopt;
    auto v = p->try_uint64();
    ensure_op(v.has_value() && *v <= UINT32_MAX, err);
    return static_cast<uint32_t>(*v);
}

inline double op_finite_double(
    const kaiwu::base::Json::Object& obj,
    std::string_view key,
    std::string_view err = "INVALID_WIRE") {
    auto v = op_field(obj, key, err).try_double();
    ensure_op(v.has_value() && std::isfinite(*v), err);
    return *v;
}

inline const kaiwu::base::Json::Array& op_arr(
    const kaiwu::base::Json::Object& obj,
    std::string_view key,
    std::string_view err = "INVALID_WIRE") {
    const auto& v = op_field(obj, key, err);
    ensure_op(v.is_array(), err);
    return v.as_array();
}

template <typename T>
inline T op_wire(const kaiwu::base::Json& j, std::string_view err = "INVALID_WIRE") {
    auto r = kaiwu::contracts::v37::from_wire_json<T>(j);
    ensure_op(r.is_ok(), err);
    return std::move(r.value());
}

template <typename T>
inline T op_wire_field(
    const kaiwu::base::Json::Object& obj,
    std::string_view key,
    std::string_view err = "INVALID_WIRE") {
    return op_wire<T>(op_field(obj, key, err), err);
}

template <typename T>
inline std::optional<T> op_opt_wire_field(
    const kaiwu::base::Json::Object& obj,
    std::string_view key,
    std::string_view err = "INVALID_WIRE") {
    const auto* p = obj.get(key);
    if (!p || p->is_null()) return std::nullopt;
    return op_wire<T>(*p, err);
}

template <typename T>
inline std::vector<T> op_wire_vec(const kaiwu::base::Json& j, std::string_view err = "INVALID_WIRE") {
    ensure_op(j.is_array(), err);
    std::vector<T> out;
    out.reserve(j.as_array().size());
    for (const auto& item : j.as_array()) {
        out.push_back(op_wire<T>(item, err));
    }
    return out;
}

template <typename Range, typename Fn>
inline kaiwu::base::Json op_map_json_array(const Range& items, Fn&& fn) {
    kaiwu::base::Json::Array arr;
    arr.reserve(items.size());
    for (const auto& item : items) {
        arr.push_back(fn(item));
    }
    return kaiwu::base::Json(std::move(arr));
}

template <typename Range>
inline kaiwu::base::Json op_to_json_array(const Range& items) {
    return op_map_json_array(items, [](const auto& item) { return to_json(item); });
}

} // namespace kaiwu::cli::ops
