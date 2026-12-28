#pragma once

#include <cstdint>
#include <filesystem>
#include <optional>
#include <string>
#include <string_view>

namespace kaiwu::cli {

inline constexpr const char* kKaiwuVersion = "3.6.0";
inline constexpr const char* kProjectIdRegex = "^[a-z0-9][a-z0-9_-]{1,63}$";
inline constexpr uint16_t kDefaultControlPort = 4360;
inline constexpr uint16_t kDefaultPreviewPort = 4361;

struct Paths {
    std::optional<std::filesystem::path> repo_root;
    std::optional<std::filesystem::path> data_dir;
};

struct EngineConfig {
    std::filesystem::path repo_root;
    std::filesystem::path templates_root;
    std::filesystem::path store_dir;
    std::filesystem::path trust_root_dir;
    std::filesystem::path bundle_cache_dir;
    // Only the default workbench may discover MCP registrations outside its own store.
    std::optional<std::filesystem::path> mcp_assembly_store;

    static EngineConfig resolve(const Paths& paths, bool workbench);

    bool uses_shared_store() const;
    std::filesystem::path studio_root() const;
};

std::optional<std::filesystem::path> env_path(std::string_view name);
uint16_t env_port(std::optional<uint16_t> override_port, std::string_view env_name, uint16_t default_port);
std::filesystem::path normalize_path(const std::filesystem::path& path);
std::filesystem::path resolve_trust_root_dir_default(const std::optional<std::filesystem::path>& override_dir = std::nullopt);

} // namespace kaiwu::cli
