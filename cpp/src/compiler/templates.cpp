#include "compiler/templates.hpp"
#include "compiler/compiler_files.hpp"

#include <algorithm>
#include <cctype>
#include <unordered_set>

#include "base/crypto.hpp"
#include "base/fs_util.hpp"

namespace kaiwu::compiler {

using namespace kaiwu::contracts;
using kaiwu::base::Json;

Json TemplatesListOutput::to_json() const {
    Json::Array arr;
    arr.reserve(templates.size());
    for (const auto& t : templates) arr.push_back(kaiwu::contracts::to_json(t));
    return Json::object({
        {"version", version},
        {"totalCount", static_cast<uint64_t>(total_count)},
        {"templates", Json(std::move(arr))},
    });
}

namespace {

std::string_view format_wire_name(TemplateFormat f) {
    switch (f) {
        case TemplateFormat::LegacyHtml: return "legacy-html";
        case TemplateFormat::V36Dual: return "v36-dual";
    }
    return "legacy-html";
}

std::string_view tier_wire_name(TemplateTier t) {
    switch (t) {
        case TemplateTier::ChiefFlagship: return "chief_flagship";
        case TemplateTier::OriginalFlagship: return "original_flagship";
        case TemplateTier::ClassicFlagship: return "classic_flagship";
        case TemplateTier::Sample: return "sample";
    }
    return "sample";
}

std::string_view branch_wire_name(BranchId b) {
    switch (b) {
        case BranchId::AppWorkbench: return "APP_WORKBENCH";
        case BranchId::NarrativeSite: return "NARRATIVE_SITE";
        case BranchId::Spatial3d: return "SPATIAL_3D";
        case BranchId::WidgetAsset: return "WIDGET_ASSET";
    }
    return "APP_WORKBENCH";
}

bool is_valid_witness_filename(std::string_view name) {
    if (name.size() < 6) return false;
    auto lower = kaiwu::base::to_lower_ascii(name);
    if (!kaiwu::base::ends_with(lower, ".json")) return false;
    unsigned char first = static_cast<unsigned char>(name[0]);
    if (!std::isalnum(first) && first != '_' && first != '-') return false;
    for (unsigned char c : name) {
        if (!std::isalnum(c) && c != '_' && c != '-' && c != '.') return false;
    }
    return true;
}

bool path_starts_with_ci(const std::filesystem::path& candidate, const std::filesystem::path& dir) {
    auto cit = candidate.begin();
    auto dit = dir.begin();
    for (; dit != dir.end(); ++dit, ++cit) {
        if (cit == candidate.end()) return false;
        if (kaiwu::base::to_lower_ascii(kaiwu::base::path_to_utf8(*cit)) !=
            kaiwu::base::to_lower_ascii(kaiwu::base::path_to_utf8(*dit))) {
            return false;
        }
    }
    return true;
}

} // namespace

TemplateLoader TemplateLoader::from_repo_root(const std::filesystem::path& repo_root) {
    auto root = detail::canonicalize_path(
        repo_root / L"apps" / L"workbench" / L"templates" / L"v34");
    auto manifest_path = root / L"manifest.json";
    Json raw = detail::read_json_file(manifest_path);
    TemplateManifest manifest;
    try {
        manifest = kaiwu::contracts::from_json<TemplateManifest>(raw);
    } catch (const std::exception& e) {
        throw CompilerError::json(manifest_path, e.what());
    }
    if (manifest.schema_version != SchemaVersion::V36 ||
        manifest.count != 31 ||
        manifest.count != manifest.templates.size()) {
        throw CompilerError::template_manifest("expected 31 entries for schema 3.6.0");
    }
    std::unordered_set<std::string_view> seen;
    for (const auto& entry : manifest.templates) {
        if (!is_valid_project_id(entry.project_id) ||
            !seen.insert(entry.project_id).second ||
            entry.sort_order == 0 ||
            entry.source_case.empty() ||
            entry.title.empty() ||
            entry.group.empty()) {
            throw CompilerError::template_manifest(
                "invalid or duplicate template " + entry.project_id);
        }
    }
    std::sort(manifest.templates.begin(), manifest.templates.end(),
              [](const TemplateManifestEntry& a, const TemplateManifestEntry& b) {
                  return a.sort_order < b.sort_order;
              });
    return TemplateLoader(std::move(root), std::move(manifest));
}

TemplatesListOutput TemplateLoader::list_templates(
    std::optional<std::string_view> format,
    std::optional<std::string_view> tier,
    std::optional<std::string_view> primary_branch,
    std::optional<std::string_view> query) const {
    if (format.has_value() && format->empty()) format = std::nullopt;
    if (tier.has_value() && tier->empty()) tier = std::nullopt;
    if (primary_branch.has_value() && primary_branch->empty()) primary_branch = std::nullopt;
    std::string q = query.has_value()
                        ? kaiwu::base::to_lower_ascii(detail::js_trim(*query))
                        : std::string();

    std::vector<TemplateManifestEntry> matched;
    for (const auto& entry : manifest_.templates) {
        if (format.has_value() && *format != format_wire_name(entry.format)) continue;
        if (tier.has_value() && *tier != tier_wire_name(entry.tier)) continue;
        if (primary_branch.has_value() && *primary_branch != branch_wire_name(entry.primary_branch)) {
            continue;
        }
        if (!q.empty()) {
            bool found =
                kaiwu::base::to_lower_ascii(entry.project_id).find(q) != std::string::npos ||
                kaiwu::base::to_lower_ascii(entry.source_case).find(q) != std::string::npos ||
                kaiwu::base::to_lower_ascii(entry.title).find(q) != std::string::npos ||
                kaiwu::base::to_lower_ascii(entry.group).find(q) != std::string::npos;
            if (!found) continue;
        }
        matched.push_back(entry);
    }
    return TemplatesListOutput{
        std::string(KAIWU_VERSION),
        matched.size(),
        std::move(matched),
    };
}

const TemplateManifestEntry& TemplateLoader::find_entry(std::string_view project_id) const {
    if (!is_valid_project_id(project_id)) {
        throw CompilerError::unsafe_path(std::string(project_id));
    }
    for (const auto& entry : manifest_.templates) {
        if (entry.project_id == project_id) return entry;
    }
    throw CompilerError::unknown_template(std::string(project_id));
}

std::string TemplateLoader::read_template_file(
    std::string_view project_id,
    std::string_view filename) const {
    (void)find_entry(project_id);
    auto directory = root_ / kaiwu::base::path_from_utf8(project_id);
    auto path = detail::canonicalize_path(directory / kaiwu::base::path_from_utf8(filename));
    if (!path_starts_with_ci(path, directory)) {
        throw CompilerError::unsafe_path(kaiwu::base::path_to_utf8(path));
    }
    return detail::read_text_file(path);
}

LoadedTemplateContract TemplateLoader::load_template_contract(std::string_view project_id) const {
    const auto& entry = find_entry(project_id);
    std::string raw = read_template_file(project_id, "contract.json");
    EUContractGraph graph;
    try {
        Json val = parse_canonical_json(raw);
        graph = kaiwu::contracts::from_json<EUContractGraph>(val);
    } catch (const std::exception& e) {
        throw CompilerError::contract(e.what());
    }
    if (graph.project_id != project_id) {
        throw CompilerError::invalid_contract(
            "template " + std::string(project_id) + " declares project " + graph.project_id);
    }
    auto issues = graph.validate();
    if (!issues.empty()) {
        std::string joined;
        for (size_t i = 0; i < issues.size(); ++i) {
            if (i > 0) joined.push_back('\n');
            joined += issues[i];
        }
        throw CompilerError::invalid_contract(std::move(joined));
    }
    return LoadedTemplateContract{entry, std::move(graph), std::move(raw)};
}

std::string TemplateLoader::load_template_html(std::string_view project_id) const {
    return read_template_file(project_id, "template.html");
}

std::optional<Json> TemplateLoader::load_template_witness_bundle(std::string_view project_id) const {
    const auto& entry = find_entry(project_id);
    const std::string* name = entry.witness_file.ptr();
    if (!name || name->empty()) return std::nullopt;
    if (!is_valid_witness_filename(*name)) {
        throw CompilerError::unsafe_path(*name);
    }
    std::string raw = read_template_file(project_id, *name);
    try {
        return parse_canonical_json(raw);
    } catch (const std::exception& e) {
        throw CompilerError::contract(e.what());
    }
}

std::string TemplateLoader::compute_template_content_digest(
    const TemplateManifestEntry& entry) const {
    std::string contract = read_template_file(entry.project_id, "contract.json");
    std::string payload;
    if (entry.format == TemplateFormat::V36Dual) {
        payload = "v36-dual\n" + contract;
    } else {
        payload = contract + "\n" + load_template_html(entry.project_id);
    }
    return "sha256:" + kaiwu::base::sha256_hex(payload);
}

} // namespace kaiwu::compiler
