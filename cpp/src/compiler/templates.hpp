#pragma once

#include <filesystem>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "base/json.hpp"
#include "contracts/contracts.hpp"
#include "compiler/compiler_files.hpp"

namespace kaiwu::compiler {

struct TemplatesListOutput {
    std::string version;
    size_t total_count = 0;
    std::vector<kaiwu::contracts::TemplateManifestEntry> templates;

    bool operator==(const TemplatesListOutput& other) const = default;
    kaiwu::base::Json to_json() const;
};

struct LoadedTemplateContract {
    kaiwu::contracts::TemplateManifestEntry entry;
    kaiwu::contracts::EUContractGraph graph;
    std::string raw_json;
};

class TemplateLoader {
public:
    static TemplateLoader from_repo_root(const std::filesystem::path& repo_root);

    TemplatesListOutput list_templates(
        std::optional<std::string_view> format = std::nullopt,
        std::optional<std::string_view> tier = std::nullopt,
        std::optional<std::string_view> primary_branch = std::nullopt,
        std::optional<std::string_view> query = std::nullopt) const;

    LoadedTemplateContract load_template_contract(std::string_view project_id) const;
    std::string load_template_html(std::string_view project_id) const;
    std::optional<kaiwu::base::Json> load_template_witness_bundle(std::string_view project_id) const;
    std::string compute_template_content_digest(
        const kaiwu::contracts::TemplateManifestEntry& entry) const;

    const std::filesystem::path& root() const noexcept { return root_; }

private:
    TemplateLoader(std::filesystem::path root, kaiwu::contracts::TemplateManifest manifest)
        : root_(std::move(root)), manifest_(std::move(manifest)) {}

    const kaiwu::contracts::TemplateManifestEntry& find_entry(std::string_view project_id) const;
    std::string read_template_file(std::string_view project_id, std::string_view filename) const;

    std::filesystem::path root_;
    kaiwu::contracts::TemplateManifest manifest_;
};

} // namespace kaiwu::compiler
