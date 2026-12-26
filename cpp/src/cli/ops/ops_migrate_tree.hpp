#pragma once

#include "base/json.hpp"
#include "cli/ops/ops_util.hpp"

#include <cstdint>
#include <filesystem>
#include <map>
#include <string>
#include <vector>

namespace kaiwu::cli::ops {

struct TreeEntry {
    uint64_t bytes = 0;
    std::string sha256; // empty for directories, including empty directories

    bool operator==(const TreeEntry& other) const noexcept {
        return bytes == other.bytes && sha256 == other.sha256;
    }
    bool operator!=(const TreeEntry& other) const noexcept { return !(*this == other); }
};

using FileTree = std::map<std::string, TreeEntry>;

FileTree tree_scan(const std::filesystem::path& root);
std::string tree_to_json_bytes(const FileTree& tree);
std::string tree_sum(const FileTree& tree);
std::vector<ExclusiveFileLock> tree_lease(const std::filesystem::path& root, const FileTree& tree);
void tree_seal(const std::filesystem::path& path);
void tree_copy(
    const std::filesystem::path& root,
    const std::filesystem::path& to,
    const FileTree& expected);
void tree_write_new(const std::filesystem::path& path, const uint8_t* data, size_t len);
void tree_write_new(const std::filesystem::path& path, std::string_view data);

} // namespace kaiwu::cli::ops
