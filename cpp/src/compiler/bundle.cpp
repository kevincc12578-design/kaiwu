#include "compiler/bundle.hpp"
#include "compiler/source_collector.hpp"

#include <algorithm>
#include <array>
#include <cctype>
#include <fstream>
#include <map>
#include <mutex>
#include <tuple>

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/json.hpp"
#include "base/proc.hpp"

namespace kaiwu::compiler::detail {

using namespace kaiwu::contracts;
using kaiwu::base::Json;

namespace {

constexpr std::string_view WEBGL_PATH = "shared/webgl-singleton.ts";

const std::vector<std::string>& build_args() {
    static const std::vector<std::string> kArgs = {
        "entry.ts",
        "--bundle",
        "--format=iife",
        "--platform=browser",
        "--target=es2022",
        "--minify",
        "--jsx=automatic",
        "--define:process.env.NODE_ENV=\"production\"",
        "--alias:@kaiwu/registry=./registry-subset.ts",
        "--alias:@kaiwu/core-contracts=./core-contracts/src/index.ts",
    };
    return kArgs;
}

struct BundleSlot {
    std::mutex mu;
    std::shared_ptr<const std::string> script;
};

class BundleCache {
public:
    BundleResult load(
        const std::filesystem::path& directory,
        const std::string& key,
        const std::function<std::string()>& build) {
        std::error_code ec;
        auto abs_dir = std::filesystem::absolute(directory, ec);
        if (ec) throw CompilerError::io(directory, ec.message());
        std::string dir_key = kaiwu::base::to_lower_ascii(kaiwu::base::path_to_utf8(abs_dir));

        std::shared_ptr<BundleSlot> slot;
        {
            std::lock_guard<std::mutex> lk(mu_);
            auto& entry = slots_[{dir_key, key}];
            if (!entry) entry = std::make_shared<BundleSlot>();
            slot = entry;
        }

        std::lock_guard<std::mutex> slot_lk(slot->mu);
        if (slot->script) {
            return BundleResult{slot->script, true};
        }

        auto path = abs_dir / kaiwu::base::path_from_utf8(key + ".js");
        std::string script_text;
        bool from_cache = false;
        std::error_code eec;
        if (std::filesystem::exists(path, eec)) {
            script_text = read_text_file(path);
            bool all_ws = std::all_of(script_text.begin(), script_text.end(),
                                      [](unsigned char c) { return std::isspace(c); });
            if (all_ws) {
                throw CompilerError::bundle(
                    "empty bundle cache file " + kaiwu::base::path_to_utf8(path));
            }
            from_cache = true;
        } else {
            script_text = build();
            create_dirs(abs_dir);
            write_atomic_text(path, script_text);
            from_cache = false;
        }
        slot->script = std::make_shared<const std::string>(std::move(script_text));
        return BundleResult{slot->script, from_cache};
    }

private:
    std::mutex mu_;
    std::map<std::pair<std::string, std::string>, std::shared_ptr<BundleSlot>> slots_;
};

BundleCache& global_bundle_cache() {
    static BundleCache cache;
    return cache;
}

std::string registry_subset(
    const CatalogLoader& catalog,
    const std::vector<const ComponentManifest*>& manifests,
    bool webgl) {
    std::vector<std::string> imports;
    std::vector<std::string> entries;
    Json::Array shells;
    for (const auto* manifest : manifests) {
        std::string name = component_name(manifest->slug);
        imports.push_back(
            "import { " + name + " } from './components/" + manifest->slug + "/" +
            manifest->entry_file + "';");
        entries.push_back(
            "  " + kaiwu::base::escape_json_string(manifest->id) + ": " + name + ",");
        if (catalog.is_self_contained_shell(manifest->id)) {
            shells.emplace_back(manifest->id);
        }
    }
    if (webgl) {
        imports.push_back("export { getSharedWebGLManager } from './shared/webgl-singleton.ts';");
    } else {
        imports.push_back(
            "export const getSharedWebGLManager = () => ({ getActiveContextCount: () => 0 });");
    }
    std::string out;
    for (size_t i = 0; i < imports.size(); ++i) {
        if (i > 0) out.push_back('\n');
        out += imports[i];
    }
    out += "\nexport const COMPONENT_EXPORTS = {\n";
    for (size_t i = 0; i < entries.size(); ++i) {
        if (i > 0) out.push_back('\n');
        out += entries[i];
    }
    out += "\n};\nexport const SELF_CONTAINED_SHELL_IDS = new Set(" +
           kaiwu::base::dump_json(Json(std::move(shells))) + ");\n";
    return out;
}

std::vector<ExportedFile> bundle_sources(
    const std::filesystem::path& repo_root,
    const CatalogLoader& catalog,
    const std::vector<std::string>& ids) {
    auto manifests = declared_manifests(catalog, ids);
    auto files = collect_sources(repo_root, catalog, manifests).files;

    bool webgl = files.find(std::string(WEBGL_PATH)) != files.end() ||
                 std::any_of(manifests.begin(), manifests.end(), [](const ComponentManifest* m) {
                     return m->spatial_tier == SpatialTier::DomSynced3d ||
                            m->spatial_tier == SpatialTier::ScrollStage3d;
                 });
    if (webgl && files.find(std::string(WEBGL_PATH)) == files.end()) {
        files[std::string(WEBGL_PATH)] = read_text_file(
            repo_root / L"packages" / L"registry" / L"src" /
            kaiwu::base::path_from_utf8(WEBGL_PATH));
    }
    files["registry-subset.ts"] = registry_subset(catalog, manifests, webgl);

    auto core = repo_root / L"packages" / L"core-contracts";
    auto core_src = read_source_tree(
        core / L"src",
        "core-contracts/src",
        [](const std::filesystem::path& p) {
            return kaiwu::base::path_to_utf8(p.extension()) == ".ts";
        });
    for (auto& [k, v] : core_src) files[k] = std::move(v);

    files["core-contracts/package.json"] = read_text_file(core / L"package.json");
    files["core-contracts/policies/kaiwu-policies.json"] =
        read_text_file(core / L"policies" / L"kaiwu-policies.json");

    std::string runtime = read_text_file(
        repo_root / L"packages" / L"compiler" / L"src" / L"runtime-entry.tsx");
    constexpr std::string_view mount = "document.getElementById('kaiwu-app')";
    auto pos = runtime.find(mount);
    if (pos == std::string::npos) {
        throw CompilerError::bundle("runtime-entry.tsx no longer declares its kaiwu-app mount");
    }
    std::string replaced = runtime;
    while ((pos = replaced.find(mount)) != std::string::npos) {
        replaced.replace(pos, mount.size(), "document.getElementById('root')");
    }
    files["runtime-entry.tsx"] = std::move(replaced);
    files["entry.ts"] = "export * from './runtime-entry.js';\n";
    return sorted_files(std::move(files));
}

std::vector<std::filesystem::path> dependency_roots(const std::filesystem::path& repo_root) {
    std::vector<std::filesystem::path> roots;
    roots.push_back(repo_root);
    auto cur = repo_root.parent_path();
    while (!cur.empty() && cur != cur.parent_path()) {
        std::error_code ec1, ec2;
        if (std::filesystem::is_regular_file(cur / L"pnpm-lock.yaml", ec1) &&
            std::filesystem::is_directory(cur / L"node_modules", ec2)) {
            roots.push_back(cur);
        }
        cur = cur.parent_path();
    }
    return roots;
}

using VersionKey = std::tuple<std::array<uint32_t, 3>, bool, std::string>;

std::optional<VersionKey> parse_version_key(std::string_view version) {
    auto dash = version.find('-');
    std::string_view prefix = (dash == std::string_view::npos) ? version : version.substr(0, dash);
    std::string_view suffix = (dash == std::string_view::npos) ? std::string_view{} : version.substr(dash + 1);
    auto parts = kaiwu::base::split_string(prefix, '.');
    if (parts.size() < 3) return std::nullopt;
    std::array<uint32_t, 3> nums{0, 0, 0};
    for (size_t i = 0; i < 3; ++i) {
        if (parts[i].empty()) return std::nullopt;
        uint32_t v = 0;
        for (char c : parts[i]) {
            if (c < '0' || c > '9') return std::nullopt;
            v = v * 10 + static_cast<uint32_t>(c - '0');
        }
        nums[i] = v;
    }
    return VersionKey{nums, suffix.empty(), std::string(suffix)};
}

std::optional<std::filesystem::path> find_pnpm_esbuild(const std::filesystem::path& modules) {
    auto store = modules / L".pnpm";
    std::error_code ec;
    if (!std::filesystem::is_directory(store, ec)) return std::nullopt;
    constexpr std::string_view kPlatform = "win32-x64";
    std::string prefix = "@esbuild+" + std::string(kPlatform) + "@";
    std::optional<std::pair<VersionKey, std::filesystem::path>> best;
    for (const auto& entry : std::filesystem::directory_iterator(store, ec)) {
        std::string name = kaiwu::base::path_to_utf8(entry.path().filename());
        if (!kaiwu::base::starts_with(name, prefix)) continue;
        auto ver = parse_version_key(std::string_view(name).substr(prefix.size()));
        if (!ver.has_value()) continue;
        auto exe = entry.path() / L"node_modules" / L"@esbuild" /
                   kaiwu::base::path_from_utf8(kPlatform) / L"esbuild.exe";
        std::error_code fec;
        if (std::filesystem::is_regular_file(exe, fec)) {
            if (!best.has_value() || *ver > best->first) {
                best = std::make_pair(*ver, exe);
            }
        }
    }
    return best.has_value() ? std::optional<std::filesystem::path>(best->second) : std::nullopt;
}

std::filesystem::path find_esbuild(const std::filesystem::path& repo_root) {
    if (auto env_val = kaiwu::base::get_env_utf8("KAIWU_ESBUILD_PATH");
        env_val.has_value() && !env_val->empty()) {
        auto p = kaiwu::base::path_from_utf8(*env_val);
        std::error_code ec;
        std::string ext = kaiwu::base::to_lower_ascii(kaiwu::base::path_to_utf8(p.extension()));
        if (!std::filesystem::is_regular_file(p, ec) || ext != ".exe") {
            throw CompilerError::bundle(
                "KAIWU_ESBUILD_PATH must name a native executable: " + *env_val);
        }
        return canonicalize_path(p);
    }
    std::error_code ec;
    auto abs_root = std::filesystem::absolute(repo_root, ec);
    if (ec) throw CompilerError::io(repo_root, ec.message());
    for (const auto& root : dependency_roots(abs_root)) {
        auto modules = root / L"node_modules";
        if (auto p = find_pnpm_esbuild(modules); p.has_value()) {
            return canonicalize_path(*p);
        }
        auto direct = modules / L"@esbuild" / L"win32-x64" / L"esbuild.exe";
        if (std::filesystem::is_regular_file(direct, ec)) {
            return canonicalize_path(direct);
        }
    }
    if (auto p = kaiwu::base::find_executable_in_path("esbuild.exe"); p.has_value()) {
        return canonicalize_path(*p);
    }
    throw CompilerError::bundle(
        "native esbuild.exe was not found in node_modules or PATH; set KAIWU_ESBUILD_PATH");
}

std::string build_node_path_env(const std::filesystem::path& repo_root) {
    std::error_code ec;
    auto abs_root = std::filesystem::absolute(repo_root, ec);
    if (ec) throw CompilerError::io(repo_root, ec.message());
    std::string joined;
    for (const auto& dir : dependency_roots(abs_root)) {
        std::array<std::filesystem::path, 5> candidates = {
            dir / L"packages" / L"compiler" / L"node_modules",
            dir / L"packages" / L"registry" / L"node_modules",
            dir / L"packages" / L"core-contracts" / L"node_modules",
            dir / L"node_modules",
            dir / L"node_modules" / L".pnpm" / L"node_modules",
        };
        for (const auto& c : candidates) {
            std::error_code dec;
            if (std::filesystem::is_directory(c, dec)) {
                if (!joined.empty()) joined.push_back(';');
                joined += kaiwu::base::path_to_utf8(c);
            }
        }
    }
    return joined;
}

std::string run_esbuild(
    const std::filesystem::path& repo_root,
    const std::vector<ExportedFile>& files) {
    auto exe = find_esbuild(repo_root);
    auto scratch = ScratchDir::create_in(std::filesystem::temp_directory_path());
    for (const auto& file : files) {
        auto path = scratch.path() / kaiwu::base::path_from_utf8(file.path);
        create_dirs(path.parent_path());
        std::ofstream ofs(path, std::ios::binary | std::ios::trunc);
        if (!ofs) {
            throw CompilerError::io(path, "failed to stage bundle input file");
        }
        ofs.write(file.content.data(), static_cast<std::streamsize>(file.content.size()));
    }

    kaiwu::base::ProcessOptions opts;
    opts.executable = exe;
    opts.args = build_args();
    opts.cwd = scratch.path();
    opts.env_overrides["NODE_PATH"] = build_node_path_env(repo_root);
    opts.hide_window = true;
    opts.timeout_ms = 120000;

    auto res = kaiwu::base::run_process(opts);
    if (!res.spawned) {
        throw CompilerError::io(exe, res.error.empty() ? "failed to spawn esbuild" : res.error);
    }
    if (!res.ok()) {
        std::string stderr_trimmed = res.stderr_str;
        while (!stderr_trimmed.empty() &&
               (stderr_trimmed.back() == '\n' || stderr_trimmed.back() == '\r' ||
                stderr_trimmed.back() == ' ')) {
            stderr_trimmed.pop_back();
        }
        throw CompilerError::bundle(
            kaiwu::base::path_to_utf8(exe) + " exited with " + std::to_string(res.exit_code) +
            "\n" + stderr_trimmed);
    }
    bool all_ws = std::all_of(res.stdout_str.begin(), res.stdout_str.end(),
                              [](unsigned char c) { return std::isspace(c); });
    if (all_ws) {
        throw CompilerError::bundle("esbuild emitted an empty IIFE");
    }
    return res.stdout_str;
}

} // namespace

BundleResult load_bundle_cache_entry(
    const std::filesystem::path& directory,
    const std::string& key,
    const std::function<std::string()>& build) {
    BundleCache local;
    return local.load(directory, key, build);
}

BundleResult build_or_load_bundle(
    const std::filesystem::path& repo_root,
    const CatalogLoader& catalog,
    const std::vector<std::string>& component_ids,
    const std::filesystem::path* cache_dir) {
    auto files = bundle_sources(repo_root, catalog, component_ids);
    auto lock_path = repo_root / L"pnpm-lock.yaml";
    std::optional<std::string> lock_digest;
    std::error_code ec;
    if (std::filesystem::exists(lock_path, ec)) {
        std::string err;
        auto bytes = kaiwu::base::read_file_bytes(lock_path, &err);
        if (!bytes.has_value()) {
            throw CompilerError::io(lock_path, err.empty() ? "read failed" : err);
        }
        lock_digest = kaiwu::base::sha256_hex(*bytes);
    }

    Json::Array ids_arr;
    for (const auto& id : component_ids) ids_arr.emplace_back(id);
    Json::Array args_arr;
    for (const auto& a : build_args()) args_arr.emplace_back(a);
    Json::Array files_arr;
    for (const auto& f : files) files_arr.push_back(f.to_json());

    // Field names match Rust's #[derive(Serialize)] struct BundleInputs (snake_case)
    std::string digest = hash_canonical_value(Json::object({
        {"component_ids", Json(std::move(ids_arr))},
        {"build_args", Json(std::move(args_arr))},
        {"lock_digest", lock_digest.has_value() ? Json(*lock_digest) : Json::null()},
        {"files", Json(std::move(files_arr))},
    }));
    std::string key = digest.substr(7); // strip "sha256:"
    std::filesystem::path default_dir = repo_root / L".kaiwu-data" / L"bundle-cache";
    const auto& dir = cache_dir ? *cache_dir : default_dir;
    return global_bundle_cache().load(dir, key, [&]() {
        return run_esbuild(repo_root, files);
    });
}

} // namespace kaiwu::compiler::detail
