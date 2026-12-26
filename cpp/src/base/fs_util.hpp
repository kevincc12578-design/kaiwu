#pragma once

#include <cstddef>
#include <cstdint>
#include <filesystem>
#include <map>
#include <memory>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::base {

// --- UTF-8 <-> UTF-16 & Path conversion (safe for Chinese/Unicode Windows paths) ---

std::wstring utf8_to_wide(std::string_view utf8);
std::string wide_to_utf8(std::wstring_view wide);
std::filesystem::path path_from_utf8(std::string_view utf8);
std::string path_to_utf8(const std::filesystem::path& path);

// --- Environment variables (UTF-8 safe via Win32 Get/SetEnvironmentVariableW) ---

std::optional<std::string> get_env_utf8(std::string_view name);
bool set_env_utf8(std::string_view name, std::string_view value);
bool unset_env_utf8(std::string_view name);

// --- File I/O, atomic replace, and exclusive publish ---

std::optional<std::string> read_file_text(
    const std::filesystem::path& path,
    std::string* error_out = nullptr);

std::optional<std::vector<uint8_t>> read_file_bytes(
    const std::filesystem::path& path,
    std::string* error_out = nullptr);

// Writes to a unique temp file in the same directory, flushes to disk, and atomically replaces path via MoveFileExW.
bool write_file_atomic(
    const std::filesystem::path& path,
    const uint8_t* data,
    size_t len,
    std::string* error_out = nullptr);
bool write_file_atomic(
    const std::filesystem::path& path,
    std::string_view data,
    std::string* error_out = nullptr);

// Atomically publishes a new file via hard link without overwriting if another writer already created it.
bool publish_file_exclusive(
    const std::filesystem::path& path,
    std::string_view data,
    bool* already_existed = nullptr,
    std::string* error_out = nullptr);

// --- Win32 LockFileEx RAII file lock ---

class FileLock {
public:
    enum class Mode { Exclusive, Shared };

    FileLock();
    ~FileLock();

    FileLock(const FileLock&) = delete;
    FileLock& operator=(const FileLock&) = delete;
    FileLock(FileLock&&) noexcept;
    FileLock& operator=(FileLock&&) noexcept;

    // timeout_ms == 0: non-blocking; < 0: block until acquired; > 0: retry up to timeout_ms.
    static std::optional<FileLock> acquire(
        const std::filesystem::path& lock_path,
        Mode mode = Mode::Exclusive,
        int timeout_ms = -1,
        std::string* error_out = nullptr);

    void release();
    bool is_locked() const noexcept;

private:
    struct Impl;
    std::unique_ptr<Impl> impl_;
};

// --- Directory traversal, temp directories, and path traversal protection ---

std::vector<std::filesystem::path> walk_files(
    const std::filesystem::path& root,
    bool sorted = true,
    std::string* error_out = nullptr);

std::vector<std::string> walk_files_relative_posix(
    const std::filesystem::path& root,
    std::string* error_out = nullptr);

std::filesystem::path create_temp_dir(std::string_view prefix = "kaiwu-");
bool remove_all_safe(const std::filesystem::path& path, std::string* error_out = nullptr);

std::string normalize_posix_path(std::string_view path);

// Resolves untrusted relative path strictly inside root; rejects absolute paths,
// drive letters, NUL bytes, '..' escape, and symlink traversal outside root.
std::optional<std::filesystem::path> resolve_safe_subpath(
    const std::filesystem::path& root,
    std::string_view relative_untrusted,
    std::string* error_out = nullptr);

bool is_path_within(
    const std::filesystem::path& root,
    const std::filesystem::path& candidate);

// Locates cpp/assets directory (checks KAIWU_ASSETS_DIR, hint, exe dir, cwd).
std::optional<std::filesystem::path> find_assets_dir(
    const std::filesystem::path& hint_dir = {});

// --- Timestamps ---

std::string iso8601_utc_now(bool with_millis = true);
int64_t unix_epoch_ms();
int64_t unix_epoch_us();
std::string format_iso8601_utc_ms(int64_t epoch_ms, bool with_millis = true);

// --- URL & ASCII string helpers ---

std::string url_encode(std::string_view s, bool space_as_plus = false);
std::optional<std::string> url_decode(std::string_view s, bool plus_as_space = false);
std::map<std::string, std::string> parse_query_string(std::string_view query);

std::string to_lower_ascii(std::string_view s);
std::string trim_ascii(std::string_view s);
std::vector<std::string> split_string(std::string_view s, char delim);
bool starts_with(std::string_view s, std::string_view prefix) noexcept;
bool ends_with(std::string_view s, std::string_view suffix) noexcept;

} // namespace kaiwu::base
