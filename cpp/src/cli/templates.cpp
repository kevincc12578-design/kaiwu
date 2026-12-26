#include "cli/templates.hpp"

#include <algorithm>
#include <cctype>
#include <set>
#include <system_error>

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "cli/error.hpp"

namespace kaiwu::cli {

namespace {

std::string strip_utf8_bom(std::string_view s) {
    if (s.size() >= 3 &&
        static_cast<unsigned char>(s[0]) == 0xEF &&
        static_cast<unsigned char>(s[1]) == 0xBB &&
        static_cast<unsigned char>(s[2]) == 0xBF) {
        return std::string(s.substr(3));
    }
    return std::string(s);
}

std::string trim_and_lower_query(std::string_view raw) {
    std::string s = strip_utf8_bom(raw);
    auto is_trim = [](unsigned char c) {
        return c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == '\v' || c == '\f';
    };
    size_t start = 0;
    while (start < s.size() && is_trim(static_cast<unsigned char>(s[start]))) ++start;
    size_t end = s.size();
    while (end > start && is_trim(static_cast<unsigned char>(s[end - 1]))) --end;
    std::string trimmed = s.substr(start, end - start);
    return base::to_lower_ascii(trimmed);
}

bool contains_case_insensitive(std::string_view haystack, std::string_view needle_lower) {
    if (needle_lower.empty()) return true;
    std::string lower_hay = base::to_lower_ascii(haystack);
    return lower_hay.find(needle_lower) != std::string::npos;
}

bool is_valid_witness_filename(std::string_view name) {
    if (name.empty()) return false;
    std::string lower = base::to_lower_ascii(name);
    if (!base::ends_with(lower, ".json")) return false;
    unsigned char first = static_cast<unsigned char>(name[0]);
    if (!std::isalnum(first) && first != '_' && first != '-') return false;
    for (unsigned char c : name) {
        if (!std::isalnum(c) && c != '-' && c != '_' && c != '.') {
            return false;
        }
    }
    return true;
}

} // namespace

base::Json read_json_file(const std::filesystem::path& path) {
    std::string err;
    auto raw = base::read_file_text(path, &err);
    if (!raw.has_value()) {
        throw EngineError::internal(base::path_to_utf8(path) + ": " + err);
    }
    try {
        return contracts::parse_canonical_json(strip_utf8_bom(*raw));
    } catch (const std::exception& ex) {
        throw EngineError::internal(std::string("Failed to parse JSON ") + base::path_to_utf8(path) + ": " + ex.what());
    }
}

std::vector<contracts::TemplateManifestEntry> TemplateLibrary::entries() const {
    auto manifest_path = root_ / "manifest.json";
    std::error_code ec;
    if (!std::filesystem::exists(manifest_path, ec)) {
        return {};
    }
    std::string read_err;
    auto raw = base::read_file_text(manifest_path, &read_err);
    if (!raw.has_value()) {
        throw EngineError::internal("Failed to read template manifest: " + read_err);
    }

    contracts::TemplateManifest manifest;
    try {
        base::Json parsed = contracts::parse_canonical_json(*raw);
        manifest = contracts::from_json<contracts::TemplateManifest>(parsed);
    } catch (const std::exception& ex) {
        throw EngineError::internal(ex.what());
    }

    std::set<std::string> ids;
    bool inconsistent = (manifest.schema_version != contracts::SchemaVersion::V36) ||
                        (manifest.count != manifest.templates.size());
    if (!inconsistent) {
        for (const auto& entry : manifest.templates) {
            if (!contracts::is_valid_project_id(entry.project_id) ||
                !ids.insert(entry.project_id).second ||
                entry.sort_order == 0 ||
                entry.title.empty() ||
                entry.group.empty() ||
                entry.source_case.empty()) {
                inconsistent = true;
                break;
            }
        }
    }
    if (inconsistent) {
        throw EngineError::internal("Inconsistent template manifest.");
    }

    std::stable_sort(manifest.templates.begin(), manifest.templates.end(),
        [](const contracts::TemplateManifestEntry& a, const contracts::TemplateManifestEntry& b) {
            return a.sort_order < b.sort_order;
        });
    return manifest.templates;
}

base::Json TemplateLibrary::list(
    std::optional<std::string_view> format,
    std::optional<std::string_view> tier,
    std::optional<std::string_view> branch,
    std::optional<std::string_view> query) const {
    std::optional<std::string> q_lower;
    if (query.has_value()) {
        q_lower = trim_and_lower_query(*query);
    }

    auto all = entries();
    base::Json templates_arr = base::Json::array();
    for (const auto& entry : all) {
        if (format.has_value() && contracts::to_string(entry.format) != *format) continue;
        if (tier.has_value() && contracts::to_string(entry.tier) != *tier) continue;
        if (branch.has_value() && contracts::to_string(entry.primary_branch) != *branch) continue;
        if (q_lower.has_value()) {
            bool matched = contains_case_insensitive(entry.project_id, *q_lower) ||
                           contains_case_insensitive(entry.title, *q_lower) ||
                           contains_case_insensitive(entry.group, *q_lower) ||
                           contains_case_insensitive(entry.source_case, *q_lower);
            if (!matched) continue;
        }
        templates_arr.push_back(contracts::to_json(entry));
    }

    return base::Json::object({
        {"version", std::string(contracts::KAIWU_VERSION)},
        {"totalCount", static_cast<uint64_t>(templates_arr.size())},
        {"templates", std::move(templates_arr)},
    });
}

std::pair<contracts::EUContractGraph, std::string> TemplateLibrary::contract(
    const contracts::TemplateManifestEntry& entry) const {
    std::string raw = read_template_file(entry.project_id, "contract.json");
    contracts::EUContractGraph graph;
    try {
        base::Json parsed = contracts::parse_canonical_json(raw);
        graph = contracts::from_json<contracts::EUContractGraph>(parsed);
    } catch (const std::exception& ex) {
        throw EngineError::internal(ex.what());
    }

    if (graph.project_id != entry.project_id) {
        throw EngineError::internal("Template " + entry.project_id + " declares project " + graph.project_id);
    }
    auto issues = graph.validate();
    if (!issues.empty()) {
        std::string joined;
        for (size_t i = 0; i < issues.size(); ++i) {
            if (i > 0) joined.push_back('\n');
            joined += issues[i];
        }
        throw EngineError::internal(joined);
    }

    std::string hash_input;
    if (entry.format == contracts::TemplateFormat::V36Dual) {
        hash_input = "v36-dual\n" + raw;
    } else {
        hash_input = raw + "\n" + html(entry);
    }
    std::string digest = "sha256:" + base::sha256_hex(hash_input);
    return {std::move(graph), std::move(digest)};
}

std::string TemplateLibrary::html(const contracts::TemplateManifestEntry& entry) const {
    return read_template_file(entry.project_id, "template.html");
}

std::optional<contracts::WitnessBundle> TemplateLibrary::witness(
    const contracts::TemplateManifestEntry& entry) const {
    if (!entry.witness_file.has_value() || entry.witness_file.value().empty()) {
        return std::nullopt;
    }
    const std::string& name = entry.witness_file.value();
    if (!is_valid_witness_filename(name)) {
        throw EngineError::internal("Expected a template-local Witness JSON filename.");
    }
    std::string raw = read_template_file(entry.project_id, name);
    try {
        base::Json parsed = contracts::parse_canonical_json(raw);
        return contracts::from_json<contracts::WitnessBundle>(parsed);
    } catch (const std::exception& ex) {
        throw EngineError::internal(ex.what());
    }
}

std::string TemplateLibrary::read_template_file(std::string_view id, std::string_view file) const {
    std::error_code ec;
    auto canonical_root = std::filesystem::canonical(root_, ec);
    if (ec) {
        throw EngineError::internal("Failed to resolve templates root: " + ec.message());
    }
    auto project_dir = canonical_root / base::path_from_utf8(id);
    auto filename = std::filesystem::canonical(project_dir / base::path_from_utf8(file), ec);
    if (ec || !base::is_path_within(project_dir, filename) || !std::filesystem::is_regular_file(filename, ec)) {
        throw EngineError::internal(
            "Expected a regular file within the template: " + base::path_to_utf8(project_dir / base::path_from_utf8(file)));
    }
    std::string read_err;
    auto content = base::read_file_text(filename, &read_err);
    if (!content.has_value()) {
        throw EngineError::internal("Failed to read template file: " + read_err);
    }
    return std::move(*content);
}

} // namespace kaiwu::cli
