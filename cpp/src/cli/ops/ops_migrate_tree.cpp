#include "cli/ops/ops_migrate_tree.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "cli/ops/ops_feature_flags.hpp"

#include <windows.h>

namespace kaiwu::cli::ops {

namespace fs = std::filesystem;
using kaiwu::base::Json;

namespace {

std::vector<uint8_t> read_bytes_long_path(const fs::path& path) {
    HANDLE h = ::CreateFileW(
        win32_wide_path(path).c_str(),
        GENERIC_READ,
        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
        nullptr,
        OPEN_EXISTING,
        FILE_ATTRIBUTE_NORMAL,
        nullptr);
    ensure_op(h != INVALID_HANDLE_VALUE, "STORE_IO");
    std::vector<uint8_t> out;
    uint8_t buf[65536];
    while (true) {
        DWORD got = 0;
        if (!::ReadFile(h, buf, sizeof(buf), &got, nullptr)) {
            ::CloseHandle(h);
            throw_op("STORE_IO");
        }
        if (got == 0) break;
        out.insert(out.end(), buf, buf + got);
    }
    ::CloseHandle(h);
    return out;
}

void walk_tree(const fs::path& dir, const std::string& prefix, FileTree& tree) {
    plain_entry(dir, true);
    std::error_code ec;
    fs::directory_iterator it(fs::path(win32_wide_path(dir)), ec);
    ensure_op(!ec, "STORE_IO");

    for (; it != fs::directory_iterator(); it.increment(ec)) {
        ensure_op(!ec, "STORE_IO");
        fs::path path = dir / it->path().filename();
        std::string name = kaiwu::base::path_to_utf8(path.filename());
        ensure_op(!name.empty(), "DENIED");
        for (char c : name) {
            ensure_op(c != '\\' && c != ':', "DENIED");
        }
        ensure_op(name.back() != ' ' && name.back() != '.', "DENIED");

        std::string key = prefix + name;

        DWORD attrs = ::GetFileAttributesW(win32_wide_path(path).c_str());
        ensure_op(attrs != INVALID_FILE_ATTRIBUTES, "STORE_IO");
        ensure_op((attrs & FILE_ATTRIBUTE_REPARSE_POINT) == 0, "DENIED");
        bool is_dir = (attrs & FILE_ATTRIBUTE_DIRECTORY) != 0;
        plain_entry(path, is_dir);

        TreeEntry entry;
        if (is_dir) {
            ensure_op(!kaiwu::base::starts_with(name, ".write-lock"), "STORE_BUSY");
            walk_tree(path, key + "/", tree);
            entry.bytes = 0;
            entry.sha256.clear();
        } else {
            // On Windows reading even an empty writer.lock through a second handle
            // conflicts with our own byte-range lock.
            auto sz = plain_file_size(path);
            ensure_op(sz.has_value(), "STORE_IO");
            if (*sz == 0) {
                entry.bytes = 0;
                entry.sha256 = kaiwu::base::sha256_hex(std::string_view());
            } else {
                auto bytes = read_bytes_long_path(path);
                entry.bytes = static_cast<uint64_t>(bytes.size());
                entry.sha256 = kaiwu::base::sha256_hex(bytes);
            }
        }
        auto [_, inserted] = tree.emplace(std::move(key), std::move(entry));
        ensure_op(inserted, "ID_REUSE");
    }
}

} // namespace

FileTree tree_scan(const fs::path& root) {
    FileTree tree;
    walk_tree(root, "", tree);
    return tree;
}

std::string tree_to_json_bytes(const FileTree& tree) {
    // Mirrors serde_json::to_vec(&BTreeMap<String, Entry>) with Entry { bytes, sha256 } field order.
    Json::Object obj;
    obj.reserve(tree.size());
    for (const auto& [k, e] : tree) {
        Json::Object entry_obj;
        entry_obj.insert_or_assign("bytes", Json(e.bytes));
        entry_obj.insert_or_assign("sha256", Json(e.sha256));
        obj.insert_or_assign(k, Json(std::move(entry_obj)));
    }
    return kaiwu::base::dump_json(Json(std::move(obj)));
}

std::string tree_sum(const FileTree& tree) {
    return kaiwu::base::sha256_hex(tree_to_json_bytes(tree));
}

std::vector<ExclusiveFileLock> tree_lease(const fs::path& root, const FileTree& tree) {
    std::vector<ExclusiveFileLock> locks;
    for (const auto& [key, e] : tree) {
        if (kaiwu::base::ends_with(key, "/writer.lock") && !e.sha256.empty()) {
            fs::path p = root / kaiwu::base::path_from_utf8(key);
            locks.push_back(ExclusiveFileLock::try_lock_existing(p, false, "STORE_BUSY", "STORE_IO"));
        }
    }
    return locks;
}

void tree_seal(const fs::path& path) {
    seal_file_readonly(path);
}

void tree_copy(const fs::path& root, const fs::path& to, const FileTree& expected) {
    ensure_op(::CreateDirectoryW(win32_wide_path(to).c_str(), nullptr) != 0, "STORE_IO");
    for (const auto& [key, e] : expected) {
        fs::path rel = kaiwu::base::path_from_utf8(key);
        fs::path src = root / rel;
        fs::path dst = to / rel;
        bool is_dir = e.sha256.empty();
        plain_entry(src, is_dir);
        if (is_dir) {
            ensure_op(::CreateDirectoryW(win32_wide_path(dst).c_str(), nullptr) != 0, "STORE_IO");
        } else {
            if (e.bytes == 0) {
                create_new_and_sync(dst, static_cast<const uint8_t*>(nullptr), 0, "STORE_IO");
            } else {
                auto data = read_bytes_long_path(src);
                create_new_and_sync(dst, data.data(), data.size(), "STORE_IO");
            }
        }
    }
    ensure_op(tree_scan(to) == expected && tree_scan(root) == expected, "STALE_BASE");
}

void tree_write_new(const fs::path& path, const uint8_t* data, size_t len) {
    create_new_and_sync(path, data, len, "STORE_IO");
}

void tree_write_new(const fs::path& path, std::string_view data) {
    create_new_and_sync(path, data, "STORE_IO");
}

} // namespace kaiwu::cli::ops
