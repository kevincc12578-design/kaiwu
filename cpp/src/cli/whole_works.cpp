#include "cli/engine.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "cli/eu_assembly.hpp"

namespace kaiwu::cli {
namespace {
bool matches(const base::Json& entry, const std::string& needle) {
    for (const char* field : {"projectId", "title", "aliases", "group"}) {
        if (base::to_lower_ascii(entry.at(field).as_string()).find(needle) != std::string::npos) return true;
    }
    return false;
}
}

base::Json KaiwuEngine::library_works(std::optional<std::string_view> query) const {
    auto rows = base::Json::array();
    if (config_.templates_root != config_.repo_root / "apps/workbench/templates/v34") return rows;
    const auto* entries = catalog().snapshot().extensions.get("works");
    if (!entries || !entries->is_array()) return rows;
    auto term = query.value_or("");
    const auto begin = term.find_first_not_of(" \r\n\t");
    const auto needle = begin == std::string_view::npos ? std::string{} :
        base::to_lower_ascii(term.substr(begin, term.find_last_not_of(" \r\n\t") - begin + 1));
    for (const auto& item : entries->as_array()) {
        const auto& id = item.at("projectId").as_string();
        if (id.empty() || id.find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789-") != std::string::npos ||
            !contracts::is_valid_project_id(id) || !matches(item, needle)) continue;
        const auto part = base::path_from_utf8(id);
        std::error_code ec;
        // An existing registered project always keeps its identity and source.
        if (std::filesystem::exists(config_.store_dir / part / "index.json", ec) || ec ||
            std::filesystem::exists(config_.templates_root / part / "contract.json", ec) || ec ||
            find_eu_assembly(config_, id)) continue;
        rows.push_back(item);
    }
    return rows;
}

std::optional<base::Json> KaiwuEngine::find_library_work(const std::string& id) const {
    const auto rows = library_works(id);
    for (const auto& row : rows.as_array()) {
        if (row.at("projectId").as_string() == id) return row;
    }
    return std::nullopt;
}

Artifact KaiwuEngine::read_library_work(const base::Json& item) const {
    const auto& id = item.at("projectId").as_string();
    const auto file = base::resolve_safe_subpath(config_.repo_root, "demos/" + id + "/index.html");
    if (!file) throw EngineError::make(404, "WORK_SOURCE_MISSING", "未找到登记的作品原件。");
    auto contents = base::read_file_text(*file);
    if (!contents) throw EngineError::make(404, "WORK_SOURCE_MISSING", "未找到登记的作品原件。");
    std::string html;
    html.reserve(contents->size());
    for (size_t i = 0; i < contents->size(); ++i) {
        if ((*contents)[i] == '\r' && i + 1 < contents->size() && (*contents)[i + 1] == '\n') continue;
        html.push_back((*contents)[i]);
    }
    auto digest = "sha256:" + base::sha256_hex(html);
    if (digest != item.at("contentDigest").as_string()) {
        throw EngineError::make(409, "WORK_SOURCE_CHANGED", "作品原件与登记版本不一致。");
    }
    return Artifact{std::move(html), std::move(digest)};
}
} // namespace kaiwu::cli
