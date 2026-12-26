#pragma once

#include <filesystem>
#include <functional>
#include <string>
#include <string_view>
#include <variant>
#include <vector>

#include "base/json.hpp"

namespace kaiwu::cli::cubism_assets {

struct Problem {
    std::string path;
    std::string code;   // "DENIED" or "NEED_EVIDENCE"
    std::string reason;
};

struct CheckedFile {
    std::string path;
    std::string kind;   // "material", "model", "texture", "voice"
    std::string sha256;
};

struct Group {
    std::string name;
    std::string target;
    std::vector<std::string> ids;
};

struct Package {
    std::vector<CheckedFile> files;
    std::vector<Group> groups;
};

base::Json to_json(const Problem& p);
base::Json to_json(const CheckedFile& f);
base::Json to_json(const Group& g);
base::Json to_json(const Package& pkg);

// Read-only I11 reference check on a private, stable extraction directory.
// Paths use package-relative forward slashes. The callback checks
// (path, L01 kind, raw SHA-256) against independently verified grants.
std::variant<Package, Problem> preflight(
    const std::filesystem::path& root,
    std::string_view entry,
    const std::function<bool(std::string_view path, std::string_view kind, std::string_view sha256)>& allowed);

} // namespace kaiwu::cli::cubism_assets
