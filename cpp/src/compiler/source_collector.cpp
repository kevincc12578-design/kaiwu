#include "compiler/source_collector.hpp"

#include <algorithm>
#include <cctype>
#include <deque>
#include <unordered_set>

#include "base/fs_util.hpp"

namespace kaiwu::compiler {

using namespace kaiwu::contracts;

namespace detail {

namespace {

constexpr std::string_view SEMANTIC_PATH = "lib/semantic-content-payload.ts";
constexpr std::string_view WEBGL_PATH = "shared/webgl-singleton.ts";

bool is_ident_char(unsigned char c) {
    return std::isalnum(c) || c == '_';
}

bool is_js_ident_char(unsigned char c) {
    return std::isalnum(c) || c == '_' || c == '$';
}

bool is_ws_char(char c) {
    return c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == '\v' || c == '\f';
}

struct ModuleImportMatch {
    size_t match_start = 0;
    size_t match_end = 0;
    size_t prefix_start = 0;
    size_t prefix_end = 0;
    char open_quote = '\'';
    size_t spec_start = 0;
    size_t spec_end = 0;
    char close_quote = '\'';
};

// Exact deterministic scanner for Rust's MODULE_IMPORT regex:
// (?P<prefix>\b(?:from|import|@import)\s*|\b(?:import|require)\s*\(\s*)(?P<open>['"])(?P<specifier>[^'"\r\n]+)(?P<close>['"])
std::vector<ModuleImportMatch> scan_module_imports(std::string_view content) {
    std::vector<ModuleImportMatch> out;
    size_t n = content.size();
    size_t i = 0;
    while (i < n) {
        bool word_boundary = (i == 0) || !is_ident_char(static_cast<unsigned char>(content[i - 1]));
        size_t kw_len = 0;
        bool is_at_import = false;
        bool is_require = false;
        bool is_import = false;
        if (content[i] == '@' && i + 7 <= n && content.substr(i, 7) == "@import" &&
            (i + 7 == n || !is_ident_char(static_cast<unsigned char>(content[i + 7])))) {
            // Note: in Rust regex `\b(?:from|import|@import)`, `@` is non-word, so `\b` before `@`
            // holds when preceded by a word char; however we should also handle start-of-line/ws `@import`.
            // Actually in standard CSS `@import` is preceded by start/space; let's match `@import` cleanly.
            kw_len = 7;
            is_at_import = true;
        } else if (word_boundary) {
            if (i + 4 <= n && content.substr(i, 4) == "from" &&
                (i + 4 == n || !is_ident_char(static_cast<unsigned char>(content[i + 4])))) {
                kw_len = 4;
            } else if (i + 6 <= n && content.substr(i, 6) == "import" &&
                       (i + 6 == n || !is_ident_char(static_cast<unsigned char>(content[i + 6])))) {
                kw_len = 6;
                is_import = true;
            } else if (i + 7 <= n && content.substr(i, 7) == "require" &&
                       (i + 7 == n || !is_ident_char(static_cast<unsigned char>(content[i + 7])))) {
                kw_len = 7;
                is_require = true;
            }
        }
        if (kw_len == 0) {
            ++i;
            continue;
        }
        size_t j = i + kw_len;
        while (j < n && is_ws_char(content[j])) ++j;
        bool matched_prefix = false;
        if (is_require) {
            if (j < n && content[j] == '(') {
                ++j;
                while (j < n && is_ws_char(content[j])) ++j;
                matched_prefix = true;
            }
        } else if (is_import) {
            if (j < n && content[j] == '(') {
                ++j;
                while (j < n && is_ws_char(content[j])) ++j;
                matched_prefix = true;
            } else {
                matched_prefix = true;
            }
        } else {
            (void)is_at_import;
            matched_prefix = true;
        }
        if (!matched_prefix || j >= n || (content[j] != '\'' && content[j] != '"')) {
            i += kw_len;
            continue;
        }
        char open_q = content[j];
        size_t spec_start = j + 1;
        size_t k = spec_start;
        while (k < n && content[k] != '\'' && content[k] != '"' &&
               content[k] != '\r' && content[k] != '\n') {
            ++k;
        }
        if (k > spec_start && k < n && (content[k] == '\'' || content[k] == '"')) {
            char close_q = content[k];
            out.push_back(ModuleImportMatch{
                i, k + 1, i, j, open_q, spec_start, k, close_q,
            });
            i = k + 1;
            continue;
        }
        i += kw_len;
    }
    return out;
}

// Rewrites lines matching:
// ^[ \t]*import\s+(?:type\s+\{\s*|\{\s*type\s+)SemanticContentPayload(?:\s+as\s+[\w$]+)?\s*,?\s*\}\s+from\s*(['"])@kaiwu/core-contracts(['"])
std::string rewrite_semantic_imports(
    std::string_view content,
    std::string_view relative_target,
    bool& did_rewrite) {
    std::string out;
    out.reserve(content.size());
    size_t pos = 0;
    while (pos < content.size()) {
        size_t nl = content.find('\n', pos);
        size_t line_end = (nl == std::string_view::npos) ? content.size() : nl;
        std::string_view line = content.substr(pos, line_end - pos);

        auto try_match_line = [&]() -> std::optional<std::string> {
            size_t p = 0;
            size_t len = line.size();
            while (p < len && (line[p] == ' ' || line[p] == '\t')) ++p;
            if (p + 6 > len || line.substr(p, 6) != "import") return std::nullopt;
            p += 6;
            size_t ws0 = p;
            while (p < len && is_ws_char(line[p])) ++p;
            if (p == ws0) return std::nullopt;

            if (p + 4 <= len && line.substr(p, 4) == "type") {
                p += 4;
                size_t ws1 = p;
                while (p < len && is_ws_char(line[p])) ++p;
                if (p == ws1 || p >= len || line[p] != '{') return std::nullopt;
                ++p;
                while (p < len && is_ws_char(line[p])) ++p;
            } else if (p < len && line[p] == '{') {
                ++p;
                while (p < len && is_ws_char(line[p])) ++p;
                if (p + 4 > len || line.substr(p, 4) != "type") return std::nullopt;
                p += 4;
                size_t ws1 = p;
                while (p < len && is_ws_char(line[p])) ++p;
                if (p == ws1) return std::nullopt;
            } else {
                return std::nullopt;
            }

            constexpr std::string_view kSym = "SemanticContentPayload";
            if (p + kSym.size() > len || line.substr(p, kSym.size()) != kSym) return std::nullopt;
            p += kSym.size();

            size_t saved = p;
            while (p < len && is_ws_char(line[p])) ++p;
            if (p > saved && p + 2 <= len && line.substr(p, 2) == "as") {
                size_t after_as = p + 2;
                size_t ws_as = after_as;
                while (after_as < len && is_ws_char(line[after_as])) ++after_as;
                if (after_as > ws_as && after_as < len &&
                    is_js_ident_char(static_cast<unsigned char>(line[after_as]))) {
                    while (after_as < len &&
                           is_js_ident_char(static_cast<unsigned char>(line[after_as]))) {
                        ++after_as;
                    }
                    p = after_as;
                } else {
                    p = saved;
                }
            } else {
                p = saved;
            }
            while (p < len && is_ws_char(line[p])) ++p;
            if (p < len && line[p] == ',') {
                ++p;
                while (p < len && is_ws_char(line[p])) ++p;
            }
            if (p >= len || line[p] != '}') return std::nullopt;
            ++p;
            size_t ws2 = p;
            while (p < len && is_ws_char(line[p])) ++p;
            if (p == ws2 || p + 4 > len || line.substr(p, 4) != "from") return std::nullopt;
            p += 4;
            while (p < len && is_ws_char(line[p])) ++p;
            size_t prefix_end = p;
            if (p >= len || (line[p] != '\'' && line[p] != '"')) return std::nullopt;
            char q1 = line[p++];
            constexpr std::string_view kTarget = "@kaiwu/core-contracts";
            if (p + kTarget.size() > len || line.substr(p, kTarget.size()) != kTarget) return std::nullopt;
            p += kTarget.size();
            if (p >= len || (line[p] != '\'' && line[p] != '"')) return std::nullopt;
            char q2 = line[p++];

            std::string rebuilt;
            rebuilt.append(line.substr(0, prefix_end));
            rebuilt.push_back(q1);
            rebuilt.append(relative_target);
            rebuilt.push_back(q2);
            rebuilt.append(line.substr(p));
            return rebuilt;
        };

        if (auto repl = try_match_line(); repl.has_value()) {
            did_rewrite = true;
            out += *repl;
        } else {
            out.append(line);
        }
        if (nl != std::string_view::npos) {
            out.push_back('\n');
            pos = nl + 1;
        } else {
            break;
        }
    }
    return out;
}

std::optional<std::string> resolve_relative(std::string_view path, std::string_view specifier) {
    if (!kaiwu::base::starts_with(specifier, "./") && !kaiwu::base::starts_with(specifier, "../")) {
        return std::nullopt;
    }
    auto slash = path.rfind('/');
    if (slash == std::string_view::npos) return std::nullopt;
    auto parts = kaiwu::base::split_string(path.substr(0, slash), '/');
    for (const auto& part : kaiwu::base::split_string(specifier, '/')) {
        if (part == ".") {
            continue;
        } else if (part == "..") {
            if (parts.empty()) return std::nullopt;
            parts.pop_back();
        } else {
            parts.push_back(part);
        }
    }
    std::string out;
    for (size_t i = 0; i < parts.size(); ++i) {
        if (i > 0) out.push_back('/');
        out += parts[i];
    }
    return out;
}

std::vector<std::string> internal_imports(std::string_view path, std::string_view content) {
    std::vector<std::string> out;
    for (const auto& m : scan_module_imports(content)) {
        std::string_view spec = content.substr(m.spec_start, m.spec_end - m.spec_start);
        auto rel = resolve_relative(path, spec);
        if (!rel.has_value() || !kaiwu::base::starts_with(*rel, "internal/")) continue;
        if (kaiwu::base::ends_with(*rel, ".ts")) {
            out.push_back(std::move(*rel));
        } else {
            std::string_view stem = *rel;
            if (kaiwu::base::ends_with(stem, ".js")) stem.remove_suffix(3);
            out.push_back(std::string(stem) + ".ts");
        }
    }
    return out;
}

std::string relative_js_import(std::string_view from, std::string_view to) {
    auto src = kaiwu::base::split_string(from, '/');
    auto dst = kaiwu::base::split_string(to, '/');
    size_t common = 0;
    while (common < src.size() && common < dst.size() && src[common] == dst[common]) {
        ++common;
    }
    size_t remaining_src = src.size() - common;
    size_t up = (remaining_src > 0) ? (remaining_src - 1) : 0;
    std::string path;
    if (up == 0) {
        path = "./";
    } else {
        for (size_t i = 0; i < up; ++i) path += "../";
    }
    std::string target;
    for (size_t i = common; i < dst.size(); ++i) {
        if (i > common) target.push_back('/');
        target += dst[i];
    }
    if (kaiwu::base::ends_with(target, ".ts")) {
        target.resize(target.size() - 3);
    }
    path += target + ".js";
    return path;
}

} // namespace

const ComponentManifest& lookup_component(const CatalogLoader& catalog, std::string_view id_or_slug) {
    const auto* m = catalog.get_component(id_or_slug);
    if (!m) throw CompilerError::unknown_component(std::string(id_or_slug));
    return *m;
}

std::vector<const ComponentManifest*> declared_manifests(
    const CatalogLoader& catalog,
    const std::vector<std::string>& component_ids) {
    std::unordered_set<std::string_view> visited;
    std::vector<const ComponentManifest*> resolved;

    auto visit = [&](auto&& self, const ComponentManifest* manifest) -> void {
        if (!visited.insert(manifest->id).second) return;
        for (const auto& dep : manifest->registry_dependencies) {
            self(self, &lookup_component(catalog, dep));
        }
        resolved.push_back(manifest);
    };

    for (const auto& id : component_ids) {
        visit(visit, &lookup_component(catalog, id));
    }
    return resolved;
}

void assert_no_workspace_imports(std::string_view path, std::string_view content) {
    for (const auto& m : scan_module_imports(content)) {
        std::string_view spec = content.substr(m.spec_start, m.spec_end - m.spec_start);
        if (kaiwu::base::starts_with(spec, "@kaiwu/")) {
            throw CompilerError::workspace_import(std::string(path), std::string(spec));
        }
    }
}

std::string component_name(std::string_view slug) {
    std::string out;
    for (const auto& part : kaiwu::base::split_string(slug, '-')) {
        if (part.empty()) continue;
        out.push_back(static_cast<char>(std::toupper(static_cast<unsigned char>(part[0]))));
        out.append(part.substr(1));
    }
    return out;
}

CollectedSources collect_sources(
    const std::filesystem::path& repo_root,
    const CatalogLoader& catalog,
    const std::vector<const ComponentManifest*>& roots) {
    auto packages = repo_root / L"packages";
    auto registry = packages / L"registry" / L"src";
    FileMap files;
    std::set<std::string> npm_dependencies = {"react", "react-dom"};
    std::unordered_set<std::string_view> visited;
    std::deque<const ComponentManifest*> queue(roots.begin(), roots.end());

    while (!queue.empty()) {
        const ComponentManifest* manifest = queue.front();
        queue.pop_front();
        if (!visited.insert(manifest->slug).second) continue;

        std::string prefix = "components/" + manifest->slug;
        auto sources = read_source_tree(
            registry / kaiwu::base::path_from_utf8(prefix),
            prefix,
            [](const std::filesystem::path& p) {
                std::string fname = kaiwu::base::path_to_utf8(p.filename());
                if (fname == "manifest.ts") return false;
                std::string ext = kaiwu::base::path_to_utf8(p.extension());
                return ext == ".ts" || ext == ".tsx" || ext == ".css";
            });
        std::string entry_path = prefix + "/" + manifest->entry_file;
        if (sources.find(entry_path) == sources.end()) {
            throw CompilerError::catalog(
                "component " + manifest->id + " has no source entry " + entry_path);
        }
        for (const auto& dep : manifest->registry_dependencies) {
            queue.push_back(&lookup_component(catalog, dep));
        }
        for (const auto& [path, content] : sources) {
            for (const auto& m : scan_module_imports(content)) {
                std::string_view spec = std::string_view(content).substr(m.spec_start, m.spec_end - m.spec_start);
                auto rel = resolve_relative(path, spec);
                if (!rel.has_value() || !kaiwu::base::starts_with(*rel, "components/")) continue;
                std::string_view rest = std::string_view(*rel).substr(11);
                auto slash = rest.find('/');
                std::string_view slug = (slash == std::string_view::npos) ? rest : rest.substr(0, slash);
                if (const auto* sibling = catalog.get_component(slug);
                    sibling && sibling->slug == slug) {
                    queue.push_back(sibling);
                }
            }
        }
        for (auto& [k, v] : sources) {
            files[k] = std::move(v);
        }
        for (const auto& dep : manifest->dependencies) {
            npm_dependencies.insert(dep);
        }
    }

    if (!roots.empty()) {
        files["shared/hooks.ts"] = read_text_file(registry / L"shared" / L"hooks.ts");
    }
    if (std::any_of(files.begin(), files.end(), [](const auto& kv) {
            return kv.second.find("shared/WorkSurface.js") != std::string::npos;
        })) {
        files["shared/WorkSurface.tsx"] = read_text_file(registry / L"shared" / L"WorkSurface.tsx");
    }
    if (std::any_of(files.begin(), files.end(), [](const auto& kv) {
            return kv.second.find("shared/OrbitProgressGraphic.js") != std::string::npos;
        })) {
        files["shared/OrbitProgressGraphic.tsx"] =
            read_text_file(registry / L"shared" / L"OrbitProgressGraphic.tsx");
    }

    std::deque<std::string> internal;
    for (const auto& [path, content] : files) {
        for (auto& imp : internal_imports(path, content)) {
            internal.push_back(std::move(imp));
        }
    }
    while (!internal.empty()) {
        std::string path = std::move(internal.front());
        internal.pop_front();
        if (files.find(path) != files.end()) continue;
        check_relative_path(path);
        std::string content = read_text_file(registry / kaiwu::base::path_from_utf8(path));
        for (auto& imp : internal_imports(path, content)) {
            internal.push_back(std::move(imp));
        }
        files.emplace(std::move(path), std::move(content));
    }

    bool needs_webgl = std::any_of(files.begin(), files.end(), [](const auto& kv) {
        return kv.second.find("webgl-singleton") != std::string::npos;
    });
    if (needs_webgl) {
        files[std::string(WEBGL_PATH)] =
            read_text_file(registry / kaiwu::base::path_from_utf8(WEBGL_PATH));
    }

    std::set<std::string> engines;
    bool semantic = false;
    for (auto& [path, content] : files) {
        std::string rewritten = rewrite_semantic_imports(
            content, relative_js_import(path, SEMANTIC_PATH), semantic);

        auto matches = scan_module_imports(rewritten);
        std::string final_content;
        final_content.reserve(rewritten.size());
        size_t cursor = 0;
        for (const auto& m : matches) {
            std::string_view spec =
                std::string_view(rewritten).substr(m.spec_start, m.spec_end - m.spec_start);
            std::string_view engine;
            if (spec == "@kaiwu/theme-engine") {
                engine = "theme-engine";
            } else if (spec == "@kaiwu/layout-engine") {
                engine = "layout-engine";
            } else {
                continue;
            }
            engines.emplace(engine);
            final_content.append(rewritten, cursor, m.match_start - cursor);
            final_content.append(rewritten, m.prefix_start, m.prefix_end - m.prefix_start);
            final_content.push_back(m.open_quote);
            final_content += relative_js_import(path, "engines/" + std::string(engine) + ".ts");
            final_content.push_back(m.close_quote);
            cursor = m.match_end;
        }
        final_content.append(rewritten, cursor, rewritten.size() - cursor);
        content = std::move(final_content);
    }

    for (const auto& engine : engines) {
        files["engines/" + engine + ".ts"] = read_text_file(
            packages / kaiwu::base::path_from_utf8(engine) / L"src" / L"index.ts");
    }
    if (semantic) {
        files[std::string(SEMANTIC_PATH)] = read_text_file(
            packages / L"core-contracts" / L"src" / L"semantic-content-payload.ts");
    }

    for (const auto& [path, content] : files) {
        assert_no_workspace_imports(path, content);
    }
    for (const auto& dep : npm_dependencies) {
        if (kaiwu::base::starts_with(dep, "@kaiwu/")) {
            throw CompilerError::workspace_import("component dependencies", dep);
        }
    }
    return CollectedSources{std::move(files), std::move(npm_dependencies)};
}

} // namespace detail

std::vector<ExportedFile> collect_component_source_files(
    const std::filesystem::path& repo_root,
    const CatalogLoader& catalog,
    std::string_view id_or_slug) {
    const auto& root = detail::lookup_component(catalog, id_or_slug);
    auto sources = detail::collect_sources(repo_root, catalog, {&root});
    return detail::sorted_files(std::move(sources.files));
}

} // namespace kaiwu::compiler
