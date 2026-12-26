#include "cli/ops/ops_asset_store.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"

#include <windows.h>

#include <set>

namespace kaiwu::cli::ops {

namespace fs = std::filesystem;
using kaiwu::contracts::v37::Asset;

namespace {

void check_store_path(const fs::path& path, bool expect_dir) {
    check_plain_path(path, expect_dir, "DENIED", "STORE_IO");
}

void verify_bytes_against_asset(const std::vector<uint8_t>& bytes, const Asset& asset) {
    ensure_op(
        static_cast<uint64_t>(bytes.size()) == asset.bytes.value &&
            kaiwu::base::sha256_hex(bytes) == asset.sha256.value,
        "ASSET_MISMATCH");
}

} // namespace

AssetStore AssetStore::open(const fs::path& root, std::string_view initial) {
    std::vector<uint8_t> bytes(
        reinterpret_cast<const uint8_t*>(initial.data()),
        reinterpret_cast<const uint8_t*>(initial.data()) + initial.size());
    return open(root, bytes);
}

AssetStore AssetStore::open(const fs::path& root, const std::vector<uint8_t>& initial) {
    std::error_code ec;
    fs::create_directories(root, ec);
    ensure_op(!ec, "STORE_IO");

    fs::path dir = root / "jobs-v37";
    if (!path_exists_no_follow(dir)) {
        ScopedTempDir tmp = ScopedTempDir::create_in(root, ".jobs-init-");
        ensure_op(fs::create_directory(tmp.path() / "assets", ec) && !ec, "STORE_IO");
        create_new_and_sync(tmp.path() / "writer.lock", static_cast<const uint8_t*>(nullptr), 0, "STORE_IO");
        atomic_replace_in_dir(
            tmp.path(),
            tmp.path() / "ledger.json",
            initial.data(),
            initial.size(),
            "STORE_IO");

        if (::MoveFileExW(
                win32_wide_path(tmp.path()).c_str(),
                win32_wide_path(dir).c_str(),
                MOVEFILE_WRITE_THROUGH)) {
            tmp.release();
        } else if (!path_exists_no_follow(dir)) {
            throw_op("STORE_IO");
        }
    }

    check_store_path(dir, true);
    check_store_path(dir / "assets", true);
    fs::path lock_path = dir / "writer.lock";
    check_store_path(lock_path, false);

    ExclusiveFileLock lock =
        ExclusiveFileLock::try_lock_existing(lock_path, true, "LEDGER_BUSY", "STORE_IO");

    AssetStore store;
    store.dir_ = std::move(dir);
    store.exclusive_ = std::move(lock);
    return store;
}

std::vector<uint8_t> AssetStore::published(const fs::path& root) {
    fs::path dir = root / "jobs-v37";
    check_store_path(dir, true);
    fs::path path = dir / "ledger.json";
    check_store_path(path, false);
    std::string err;
    auto bytes = kaiwu::base::read_file_bytes(path, &err);
    ensure_op(bytes.has_value(), "STORE_IO");
    return std::move(*bytes);
}

std::vector<uint8_t> AssetStore::read() const {
    fs::path path = dir_ / "ledger.json";
    check_store_path(path, false);
    std::string err;
    auto bytes = kaiwu::base::read_file_bytes(path, &err);
    ensure_op(bytes.has_value(), "STORE_IO");
    return std::move(*bytes);
}

void AssetStore::commit(const std::vector<uint8_t>& bytes) const {
    atomic_replace_in_dir(dir_, dir_ / "ledger.json", bytes.data(), bytes.size(), "STORE_IO");
}

void AssetStore::commit(std::string_view bytes) const {
    atomic_replace_in_dir(
        dir_,
        dir_ / "ledger.json",
        reinterpret_cast<const uint8_t*>(bytes.data()),
        bytes.size(),
        "STORE_IO");
}

size_t AssetStore::count_unreferenced(
    const std::vector<std::pair<std::string, const Asset*>>& bindings) const {
    fs::path base = dir_ / "assets";
    check_store_path(base, true);
    std::set<std::wstring> known;
    for (const auto& [project, asset] : bindings) {
        fs::path p = base / kaiwu::base::sha256_hex(project) / asset->sha256.value;
        known.insert(p.lexically_normal().wstring());
    }
    size_t count = 0;
    std::error_code ec;
    for (auto pit = fs::directory_iterator(base, ec); !ec && pit != fs::directory_iterator(); pit.increment(ec)) {
        fs::path pdir = pit->path();
        check_store_path(pdir, true);
        for (auto eit = fs::directory_iterator(pdir, ec); !ec && eit != fs::directory_iterator(); eit.increment(ec)) {
            fs::path file = eit->path();
            check_store_path(file, false);
            if (known.find(file.lexically_normal().wstring()) == known.end()) {
                ++count;
            }
        }
        ensure_op(!ec, "STORE_IO");
    }
    ensure_op(!ec, "STORE_IO");
    return count;
}

fs::path AssetStore::asset_path(std::string_view project_id, const Asset& asset) const {
    fs::path base = dir_ / "assets";
    check_store_path(base, true);
    fs::path dir = base / kaiwu::base::sha256_hex(project_id);
    if (!path_exists_no_follow(dir)) {
        std::error_code ec;
        ensure_op(fs::create_directory(dir, ec) && !ec, "STORE_IO");
    }
    check_store_path(dir, true);
    const std::string& hash = asset.sha256.value;
    ensure_op(is_ascii_hex_64(hash), "INVALID_HASH");
    return dir / hash;
}

void AssetStore::stage(
    std::string_view project_id,
    const Asset& asset,
    const uint8_t* data,
    size_t len) const {
    fs::path path = asset_path(project_id, asset);
    fs::path dir = path.parent_path();

    ensure_op(static_cast<uint64_t>(len) == asset.bytes.value, "ASSET_MISMATCH");
    ensure_op(kaiwu::base::sha256_hex(data, len) == asset.sha256.value, "ASSET_MISMATCH");

    if (path_exists_no_follow(path)) {
        // Deduplication never repairs a damaged original silently.
        (void)verified_bytes(project_id, asset);
    } else {
        bool published = atomic_publish_noclobber(dir, path, data, len, "STORE_IO");
        if (!published) {
            // Another concurrent publish landed; verify the existing file.
            (void)verified_bytes(project_id, asset);
        }
    }
}

std::vector<uint8_t> AssetStore::verified_bytes(
    std::string_view project_id,
    const Asset& asset) const {
    fs::path path = asset_path(project_id, asset);
    check_store_path(path, false);
    auto bytes = read_file_bounded(path, asset.bytes.value + 1u, "ASSET_MISMATCH", "STORE_IO");
    verify_bytes_against_asset(bytes, asset);
    return bytes;
}

fs::path AssetStore::verified_path(
    std::string_view project_id,
    const Asset& asset) const {
    fs::path path = asset_path(project_id, asset);
    (void)verified_bytes(project_id, asset);
    return path;
}

} // namespace kaiwu::cli::ops
