#pragma once

#include "contracts/v37.hpp"
#include "cli/ops/ops_util.hpp"

#include <cstdint>
#include <filesystem>
#include <string>
#include <utility>
#include <vector>

namespace kaiwu::cli::ops {

// Private storage under a trusted service data root (mirrors rust/crates/kaiwu-cli/src/asset_store.rs).
// No path ever comes from a client.
class AssetStore {
public:
    AssetStore() = default;
    ~AssetStore() = default;

    AssetStore(const AssetStore&) = delete;
    AssetStore& operator=(const AssetStore&) = delete;
    AssetStore(AssetStore&&) noexcept = default;
    AssetStore& operator=(AssetStore&&) noexcept = default;

    static AssetStore open(const std::filesystem::path& root, const std::vector<uint8_t>& initial);
    static AssetStore open(const std::filesystem::path& root, std::string_view initial);

    // Atomic publication permits a reader in another process without a writer lease.
    static std::vector<uint8_t> published(const std::filesystem::path& root);

    std::vector<uint8_t> read() const;
    void commit(const std::vector<uint8_t>& bytes) const;
    void commit(std::string_view bytes) const;

    // Inventory only. Files with no committed reference are never promoted or deleted here.
    size_t count_unreferenced(
        const std::vector<std::pair<std::string, const kaiwu::contracts::v37::Asset*>>& bindings) const;

    void stage(
        std::string_view project_id,
        const kaiwu::contracts::v37::Asset& asset,
        const uint8_t* data,
        size_t len) const;

    void stage(
        std::string_view project_id,
        const kaiwu::contracts::v37::Asset& asset,
        const std::vector<uint8_t>& data) const {
        stage(project_id, asset, data.data(), data.size());
    }

    // Verifies integrity (byte size + SHA-256) and returns the verified bytes.
    std::vector<uint8_t> verified_bytes(
        std::string_view project_id,
        const kaiwu::contracts::v37::Asset& asset) const;

    // Verifies integrity on disk and returns the verified path.
    std::filesystem::path verified_path(
        std::string_view project_id,
        const kaiwu::contracts::v37::Asset& asset) const;

    const std::filesystem::path& dir() const noexcept { return dir_; }

private:
    std::filesystem::path asset_path(
        std::string_view project_id,
        const kaiwu::contracts::v37::Asset& asset) const;

    std::filesystem::path dir_;
    ExclusiveFileLock exclusive_;
};

} // namespace kaiwu::cli::ops
