#pragma once

#include "base/json.hpp"

#include <filesystem>
#include <functional>
#include <string>
#include <vector>

namespace kaiwu::cli::ops {

struct CubismProblem {
    std::string path;
    std::string code;
    std::string reason;
};

struct CubismCheckedFile {
    std::string path;
    std::string kind;
    std::string sha256;
};

struct CubismGroup {
    std::string name;
    std::string target;
    std::vector<std::string> ids;
};

struct CubismPackage {
    std::vector<CubismCheckedFile> files;
    std::vector<CubismGroup> groups;
};

// Read-only I11 reference check on a private, stable extraction directory.
// Mirrors rust/crates/kaiwu-cli/src/cubism_assets.rs::preflight.
// Throws CubismProblem on failure (or returns package on success).
CubismPackage cubism_preflight(
    const std::filesystem::path& root,
    const std::string& entry,
    const std::function<bool(const std::string& path, const std::string& kind, const std::string& sha256)>& allowed);

} // namespace kaiwu::cli::ops
