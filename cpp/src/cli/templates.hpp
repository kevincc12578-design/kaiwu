#pragma once

#include <filesystem>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "base/json.hpp"
#include "contracts/contracts.hpp"

namespace kaiwu::cli {

class TemplateLibrary {
public:
    explicit TemplateLibrary(std::filesystem::path root) : root_(std::move(root)) {}

    std::vector<contracts::TemplateManifestEntry> entries() const;

    // Returns TemplatesListOutput JSON: {"version": ..., "totalCount": ..., "templates": [...]}.
    base::Json list(
        std::optional<std::string_view> format = std::nullopt,
        std::optional<std::string_view> tier = std::nullopt,
        std::optional<std::string_view> branch = std::nullopt,
        std::optional<std::string_view> query = std::nullopt) const;

    std::pair<contracts::EUContractGraph, std::string> contract(
        const contracts::TemplateManifestEntry& entry) const;

    std::string html(const contracts::TemplateManifestEntry& entry) const;

    std::optional<contracts::WitnessBundle> witness(
        const contracts::TemplateManifestEntry& entry) const;

    const std::filesystem::path& root() const noexcept { return root_; }

private:
    std::string read_template_file(std::string_view id, std::string_view file) const;

    std::filesystem::path root_;
};

// Reads and parses a JSON file using canonical JSON rules (strips leading UTF-8 BOM).
base::Json read_json_file(const std::filesystem::path& path);

} // namespace kaiwu::cli
