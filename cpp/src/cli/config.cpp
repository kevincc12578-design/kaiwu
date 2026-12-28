#include "cli/config.hpp"

#include <algorithm>
#include <stdexcept>
#include <system_error>
#include <vector>

#include "base/fs_util.hpp"

namespace kaiwu::cli {

namespace {

constexpr const char* kTemplateRelPath = "apps/workbench/templates/v34";

std::filesystem::path shared_store_path(const std::filesystem::path& repo_root) {
    return normalize_path(repo_root / ".kaiwu-data" / "mcp-store");
}

std::filesystem::path strip_verbatim_prefix(const std::filesystem::path& p) {
    std::wstring w = p.wstring();
    if (w.size() >= 4 && w.compare(0, 4, L"\\\\?\\") == 0) {
        // Only strip \\?\X:\... (VerbatimDisk), preserve \\?\UNC\...
        if (w.size() >= 6 && w[5] == L':') {
            return std::filesystem::path(w.substr(4));
        }
    }
    return p;
}

} // namespace

std::optional<std::filesystem::path> env_path(std::string_view name) {
    auto v = base::get_env_utf8(name);
    if (!v.has_value() || v->empty()) {
        return std::nullopt;
    }
    return base::path_from_utf8(*v);
}

uint16_t env_port(std::optional<uint16_t> override_port, std::string_view env_name, uint16_t default_port) {
    if (override_port.has_value()) {
        return *override_port;
    }
    auto v = base::get_env_utf8(env_name);
    if (!v.has_value() || v->empty()) {
        return default_port;
    }
    try {
        size_t pos = 0;
        unsigned long parsed = std::stoul(*v, &pos, 10);
        if (pos != v->size() || parsed > 65535UL) {
            throw std::runtime_error("invalid port in " + std::string(env_name));
        }
        return static_cast<uint16_t>(parsed);
    } catch (const std::exception&) {
        throw std::runtime_error("invalid port in " + std::string(env_name));
    }
}

std::filesystem::path normalize_path(const std::filesystem::path& path) {
    std::error_code ec;
    std::filesystem::path abs = std::filesystem::absolute(path, ec);
    if (ec) {
        throw std::runtime_error("Failed to resolve path: " + base::path_to_utf8(path) + " (" + ec.message() + ")");
    }

    std::filesystem::path ancestor = abs;
    std::vector<std::filesystem::path> suffix;
    std::filesystem::path canonical;

    while (true) {
        ec.clear();
        auto c = std::filesystem::canonical(ancestor, ec);
        if (!ec) {
            canonical = std::move(c);
            break;
        }
        if (ec == std::errc::no_such_file_or_directory || !std::filesystem::exists(ancestor)) {
            std::filesystem::path parent = ancestor.parent_path();
            std::filesystem::path fname = ancestor.filename();
            if (parent.empty() || parent == ancestor || fname.empty()) {
                canonical = abs.lexically_normal();
                suffix.clear();
                break;
            }
            suffix.push_back(std::move(fname));
            ancestor = std::move(parent);
            continue;
        }
        canonical = abs.lexically_normal();
        suffix.clear();
        break;
    }

    for (auto it = suffix.rbegin(); it != suffix.rend(); ++it) {
        canonical /= *it;
    }
    return strip_verbatim_prefix(canonical.lexically_normal());
}

std::filesystem::path resolve_trust_root_dir_default(const std::optional<std::filesystem::path>& override_dir) {
    if (override_dir.has_value()) {
        return *override_dir;
    }
    if (auto env = env_path("KAIWU_TRUST_ROOT_DIR"); env.has_value()) {
        return *env;
    }
    std::filesystem::path home;
    if (auto up = env_path("USERPROFILE"); up.has_value()) {
        home = *up;
    } else if (auto h = env_path("HOME"); h.has_value()) {
        home = *h;
    }
    return home / ".kaiwu-trust-root" / "v36";
}

EngineConfig EngineConfig::resolve(const Paths& paths, bool workbench) {
    std::filesystem::path repo_raw;
    if (paths.repo_root.has_value()) {
        repo_raw = *paths.repo_root;
    } else if (auto env = env_path("KAIWU_REPO_ROOT"); env.has_value()) {
        repo_raw = *env;
    } else {
        std::filesystem::path cwd = std::filesystem::current_path();
        std::filesystem::path probe = cwd;
        repo_raw = cwd;
        while (true) {
            std::error_code ec;
            if (std::filesystem::is_directory(probe / kTemplateRelPath, ec)) {
                repo_raw = probe;
                break;
            }
            auto parent = probe.parent_path();
            if (parent.empty() || parent == probe) {
                break;
            }
            probe = std::move(parent);
        }
    }

    EngineConfig cfg;
    cfg.repo_root = normalize_path(repo_raw);

    std::filesystem::path templates_raw = env_path("KAIWU_TEMPLATES_ROOT")
        .value_or(cfg.repo_root / kTemplateRelPath);
    cfg.templates_root = normalize_path(templates_raw);

    std::optional<std::filesystem::path> data_override = paths.data_dir;
    if (!data_override.has_value()) {
        data_override = env_path("KAIWU_DATA_DIR");
    }

    std::filesystem::path store_raw = data_override.has_value()
        ? *data_override
        : (cfg.repo_root / ".kaiwu-data" / (workbench ? "workbench-store" : "mcp-store"));
    cfg.store_dir = normalize_path(store_raw);
    if (workbench && !data_override) cfg.mcp_assembly_store = shared_store_path(cfg.repo_root);

    if (data_override.has_value() && cfg.store_dir != shared_store_path(cfg.repo_root)) {
        cfg.bundle_cache_dir = cfg.store_dir / ".bundle-cache";
    } else {
        cfg.bundle_cache_dir = cfg.repo_root / ".kaiwu-data" / "bundle-cache";
    }

    cfg.trust_root_dir = normalize_path(resolve_trust_root_dir_default(std::nullopt));
    return cfg;
}

bool EngineConfig::uses_shared_store() const {
    std::error_code ec;
    auto tmp_raw = std::filesystem::temp_directory_path(ec);
    if (!ec) {
        try {
            auto tmp_norm = normalize_path(tmp_raw);
            if (base::is_path_within(tmp_norm, store_dir)) {
                return false;
            }
        } catch (...) {
        }
    }
    return store_dir == shared_store_path(repo_root);
}

std::filesystem::path EngineConfig::studio_root() const {
    auto data = repo_root / ".kaiwu-data";
    if (store_dir == normalize_path(data / "workbench-store") ||
        store_dir == normalize_path(data / "mcp-store")) {
        return data / "studio";
    }
    return store_dir;
}

} // namespace kaiwu::cli
