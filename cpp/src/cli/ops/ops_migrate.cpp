#include "cli/ops/ops_migrate.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "cli/ops/ops_migrate_tree.hpp"
#include "cli/ops/ops_util.hpp"
#include "contracts/hash.hpp"
#include "kernel/store.hpp"
#include "project/project.hpp"

#include <windows.h>

#include <cstdlib>

namespace kaiwu::cli::ops {

namespace fs = std::filesystem;
using kaiwu::base::Json;

namespace {

Json receipt_for_tree(const FileTree& t) {
    uint64_t files = 0;
    uint64_t bytes = 0;
    for (const auto& [_, e] : t) {
        if (!e.sha256.empty()) ++files;
        bytes += e.bytes;
    }
    return Json::object({
        {"sha256", Json(tree_sum(t))},
        {"files", Json(files)},
        {"bytes", Json(bytes)},
    });
}

void ensure_disjoint(const fs::path& a, const fs::path& b) {
    ensure_op(!kaiwu::base::is_path_within(b, a) && !kaiwu::base::is_path_within(a, b), "DENIED");
}

void publish_dir(ScopedTempDir& temp, const fs::path& dest) {
    ensure_op(!path_exists_no_follow(dest), "ID_REUSE");
    if (!::MoveFileExW(
            win32_wide_path(temp.path()).c_str(),
            win32_wide_path(dest).c_str(),
            MOVEFILE_WRITE_THROUGH)) {
        throw_op("STORE_IO");
    }
    temp.release();
}

// Mirrors migrate/catalog.rs::ledger
size_t catalog_ledger_count(const fs::path& root, const FileTree& tree) {
    if (tree.find("jobs-v37") == tree.end()) {
        return 0;
    }
    ensure_op(
        tree.find("jobs-v37/writer.lock") != tree.end() &&
            tree.find("jobs-v37/assets") != tree.end(),
        "LEDGER_CORRUPT");

    std::string err;
    auto raw = kaiwu::base::read_file_text(root / "jobs-v37" / "ledger.json", &err);
    ensure_op(raw.has_value(), "LEDGER_CORRUPT");
    Json v;
    try {
        v = kaiwu::contracts::parse_canonical_json(*raw);
    } catch (...) {
        throw_op("LEDGER_CORRUPT");
    }
    ensure_op(v.is_object(), "LEDGER_CORRUPT");
    const Json* sv = v.get("schemaVersion");
    const Json* cs = v.get("checksum");
    const Json* idx = v.get("index");
    ensure_op(
        sv && sv->is_string() && sv->as_string() == "3.7.0" &&
            cs && cs->is_string() && idx && idx->is_object(),
        "LEDGER_CORRUPT");

    std::string expected_cs = kaiwu::contracts::hash_canonical_value(*idx);
    if (kaiwu::base::starts_with(expected_cs, "sha256:")) {
        expected_cs.erase(0, 7);
    }
    ensure_op(cs->as_string() == expected_cs, "LEDGER_CORRUPT");

    const Json* assets = idx->get("assets");
    ensure_op(assets && assets->is_array(), "LEDGER_CORRUPT");
    for (const auto& binding : assets->as_array()) {
        ensure_op(binding.is_object(), "LEDGER_CORRUPT");
        const Json* pid = binding.get("projectId");
        const Json* a = binding.get("asset");
        ensure_op(pid && pid->is_string() && a && a->is_object(), "LEDGER_CORRUPT");
        const Json* h = a->get("sha256");
        const Json* b = a->get("bytes");
        ensure_op(h && h->is_string() && b && b->try_uint64().has_value(), "LEDGER_CORRUPT");

        std::string rel = "jobs-v37/assets/" + kaiwu::base::sha256_hex(pid->as_string()) + "/" + h->as_string();
        auto it = tree.find(rel);
        ensure_op(
            it != tree.end() && it->second.sha256 == h->as_string() && it->second.bytes == *b->try_uint64(),
            "NEED_EVIDENCE");
    }

    const Json* records = idx->get("records");
    ensure_op(records && records->is_array(), "LEDGER_CORRUPT");
    return records->size();
}

struct MigrateCatalog {
    Json manifest;
    Json documents;

    Json select(const std::optional<std::string>& key) const {
        if (!key.has_value()) {
            return Json(nullptr);
        }
        const Json* p = documents.get(*key);
        ensure_op(p != nullptr, "DENIED");
        return *p;
    }
};

// Mirrors migrate/catalog.rs::build
MigrateCatalog build_catalog(const fs::path& root, const FileTree& tree, const std::string& pin) {
    kaiwu::project::Service service = kaiwu::project::Service(root).with_clock(
        []() { return kaiwu::contracts::v37::Time{rfc3339_utc_now()}; });
    kaiwu::kernel::RevisionStore legacy(root);

    Json::Array entries;
    Json::Object documents;

    for (const auto& [key, entry] : tree) {
        if (kaiwu::base::starts_with(key, "projects-v37/")) {
            std::string_view dir = std::string_view(key).substr(std::strlen("projects-v37/"));
            if (dir.empty() || dir.find('/') != std::string_view::npos || dir.front() == '.') {
                continue;
            }
            if (dir == "knowledge-v1") {
                continue;
            }
            std::string state_rel = key + "/state";
            std::string err;
            auto raw = kaiwu::base::read_file_text(root / kaiwu::base::path_from_utf8(state_rel), &err);
            ensure_op(raw.has_value(), "STORE_IO");
            size_t nl = raw->find('\n');
            ensure_op(nl != std::string::npos, "CORRUPT_INDEX");
            auto data_opt = kaiwu::base::try_parse_json(std::string_view(*raw).substr(nl + 1));
            ensure_op(data_opt.has_value() && data_opt->is_object(), "CORRUPT_INDEX");
            const Json* proj = data_opt->get("project");
            const Json* ident = proj ? proj->get("identity") : nullptr;
            const Json* pid = ident ? ident->get("projectId") : nullptr;
            ensure_op(pid && pid->is_string(), "CORRUPT_INDEX");
            const std::string& id = pid->as_string();
            ensure_op(dir == kaiwu::base::sha256_hex(id), "DENIED");

            auto doc_res = service.snapshot_value(kaiwu::project::Actor::Workbench, id);
            if (!doc_res.is_ok()) throw_op(doc_res.error());
            const Json& doc = doc_res.value();
            const Json& p = doc.contains("project") ? doc.at("project") : doc;

            std::string doc_key = "studio:" + id;
            documents.insert_or_assign(
                doc_key,
                Json::object({
                    {"schemaVersion", Json("3.7.0")},
                    {"kind", Json("studio-snapshot")},
                    {"document", doc},
                }));

            auto state_it = tree.find(state_rel);
            ensure_op(state_it != tree.end(), "CORRUPT_INDEX");
            entries.push_back(Json::object({
                {"format", Json("studio")},
                {"key", Json(doc_key)},
                {"identity", p.contains("identity") ? p.at("identity") : Json(nullptr)},
                {"pinHash", p.contains("pinHash") ? p.at("pinHash") : Json(nullptr)},
                {"euRoot", p.contains("euRoot") ? p.at("euRoot") : Json(nullptr)},
                {"source", Json(state_rel)},
                {"sha256", Json(state_it->second.sha256)},
            }));
        } else if (kaiwu::base::ends_with(key, "/index.json")) {
            std::string_view id_sv = std::string_view(key).substr(0, key.size() - std::strlen("/index.json"));
            if (id_sv.empty() || id_sv.find('/') != std::string_view::npos) {
                continue;
            }
            std::optional<kaiwu::kernel::LatestRevision> head;
            try {
                head = legacy.get_latest(id_sv);
            } catch (...) {
                throw_op("CORRUPT_INDEX");
            }
            ensure_op(head.has_value(), "CORRUPT_INDEX");
            ensure_op(head->contract.project_id == id_sv, "DENIED");

            std::string doc_key = "legacy:" + std::string(id_sv);
            Json contract_j = kaiwu::contracts::to_json(head->contract);
            std::string contract_hash = kaiwu::contracts::hash_canonical_value(contract_j);
            documents.insert_or_assign(
                doc_key,
                Json::object({
                    {"schemaVersion", Json("3.7.0")},
                    {"kind", Json("legacy-read-only")},
                    {"contract", contract_j},
                }));

            entries.push_back(Json::object({
                {"key", Json(doc_key)},
                {"format", Json("legacy-read-only")},
                {"projectId", Json(id_sv)},
                {"revision", Json(head->contract.revision)},
                {"schemaVersion", kaiwu::contracts::to_json(head->contract.schema_version)},
                {"contractHash", Json(std::move(contract_hash))},
                {"source", Json(key)},
                {"sha256", Json(entry.sha256)},
            }));
        }
    }

    ensure_op(!entries.empty(), "NEED_EVIDENCE");
    Json docs_json(std::move(documents));
    std::string docs_bytes = kaiwu::base::dump_json(docs_json);
    size_t job_records = catalog_ledger_count(root, tree);

    Json manifest = Json::object({
        {"schemaVersion", Json("3.7.0")},
        {"kind", Json("kaiwu-replay-v1")},
        {"backupSha256", Json(pin)},
        {"projects", Json(std::move(entries))},
        {"jobRecords", Json(static_cast<uint64_t>(job_records))},
        {"dispatch", Json(false)},
        {"release", Json(false)},
        {"documentsSha256", Json(kaiwu::base::sha256_hex(docs_bytes))},
    });
    return MigrateCatalog{std::move(manifest), std::move(docs_json)};
}

FileTree verified_backup(const fs::path& run, const std::string& pin) {
    FileTree t = tree_scan(run / "backup");
    fs::path list = run / "files.json";
    plain_entry(list, false);
    std::string err;
    auto list_bytes = kaiwu::base::read_file_text(list, &err);
    ensure_op(list_bytes.has_value(), "STORE_IO");
    ensure_op(tree_sum(t) == pin && *list_bytes == tree_to_json_bytes(t), "RECHECK_REQUIRED");
    return t;
}

Json run_trial_check(
    const fs::path& run,
    const FileTree& t,
    const std::string& pin,
    const std::optional<std::string>& key) {
    fs::path dir = run / "trial";
    plain_entry(dir, true);
    fs::path data = dir / "store";
    ensure_op(tree_scan(data) == t, "STALE_BASE");
    {
        auto locks = tree_lease(data, t);
        (void)locks;
    }
    MigrateCatalog catalog = build_catalog(data, t, pin);
    fs::path index_p = dir / "manifest.json";
    plain_entry(index_p, false);
    fs::path docs_p = dir / "documents.json";
    plain_entry(docs_p, false);

    std::string err;
    auto idx_raw = kaiwu::base::read_file_text(index_p, &err);
    auto doc_raw = kaiwu::base::read_file_text(docs_p, &err);
    ensure_op(idx_raw.has_value() && doc_raw.has_value(), "STORE_IO");
    ensure_op(
        *idx_raw == kaiwu::base::dump_json(catalog.manifest) &&
            *doc_raw == kaiwu::base::dump_json(catalog.documents),
        "RECHECK_REQUIRED");
    ensure_op(tree_scan(data) == t, "STALE_BASE");

    Json trial_receipt = receipt_for_tree(tree_scan(dir));
    return Json::object({
        {"mode", Json("trial")},
        {"manifest", catalog.manifest},
        {"snapshot", catalog.select(key)},
        {"after", receipt_for_tree(t)},
        {"trialBytes", trial_receipt.at("bytes")},
    });
}

Json preserve_quarantine(const fs::path& run, const fs::path& src, std::string_view kind) {
    FileTree t = tree_scan(src);
    auto locks = tree_lease(src, t);
    (void)locks;
    std::string name = std::string(kind) + "-" + tree_sum(t);
    fs::path dest = run / kaiwu::base::path_from_utf8(name);
    if (!path_exists_no_follow(dest)) {
        ScopedTempDir stage = ScopedTempDir::create_in(run, ".preserve-");
        tree_copy(src, stage.path() / "data", t);
        tree_write_new(stage.path() / "files.json", tree_to_json_bytes(t));
        publish_dir(stage, dest);
    }
    plain_entry(dest, true);
    plain_entry(dest / "files.json", false);
    std::string err;
    auto saved_files = kaiwu::base::read_file_text(dest / "files.json", &err);
    ensure_op(
        saved_files.has_value() &&
            tree_scan(dest / "data") == t &&
            *saved_files == tree_to_json_bytes(t),
        "RECHECK_REQUIRED");
    return Json::object({
        {"directory", Json(std::move(name))},
        {"saved", receipt_for_tree(t)},
    });
}

Json run_restored_check(
    const fs::path& run,
    const FileTree& t,
    const std::string& pin,
    const std::optional<std::string>& key) {
    fs::path data = run / "restored";
    ensure_op(tree_scan(data) == t, "RECHECK_REQUIRED");
    for (const auto& [k, e] : t) {
        if (!e.sha256.empty()) {
            ensure_op(is_readonly_file_path(data / kaiwu::base::path_from_utf8(k)), "DENIED");
        }
    }
    ScopedTempDir scratch = ScopedTempDir::create_in(run, ".restored-view-");
    fs::path view = scratch.path() / "view";
    tree_copy(data, view, t);
    MigrateCatalog catalog = build_catalog(view, t, pin);
    return Json::object({
        {"mode", Json("read-only")},
        {"manifest", catalog.manifest},
        {"snapshot", catalog.select(key)},
        {"after", receipt_for_tree(t)},
    });
}

} // namespace

Json migrate_backup(const fs::path& source_in, const fs::path& run) {
    plain_entry(source_in, true);
    std::error_code ec;
    fs::path source = fs::canonical(source_in, ec);
    ensure_op(!ec, "STORE_IO");
    fs::path dest = fs::absolute(run, ec);
    ensure_op(!ec && dest.has_parent_path(), "DENIED");
    fs::path parent = fs::canonical(dest.parent_path(), ec);
    ensure_op(!ec, "DENIED");
    ensure_op(!path_exists_no_follow(dest) && !kaiwu::base::is_path_within(source, parent), "DENIED");

    FileTree t = tree_scan(source);
    auto locks = tree_lease(source, t);
    (void)locks;
    std::string pin = tree_sum(t);

    ScopedTempDir stage = ScopedTempDir::create_in(parent, ".backup-stage-");
    const fs::path& root = stage.path();
    tree_copy(source, root / "backup", t);
    tree_write_new(root / "files.json", tree_to_json_bytes(t));
    tree_write_new(root / "backup.sha256", pin);
    tree_write_new(root / "f07.lock", std::string_view());
    publish_dir(stage, dest);

    return Json::object({
        {"mode", Json("backup")},
        {"backupSha256", Json(std::move(pin))},
        {"before", receipt_for_tree(t)},
    });
}

std::optional<TrialLease> hold_trial(
    const fs::path& store_dir,
    const std::optional<std::string>& pin) {
    auto strip_trailing_sep = [](const fs::path& p) -> fs::path {
        fs::path norm = p.lexically_normal();
        if (norm.filename().empty() && norm.has_parent_path()) {
            norm = norm.parent_path();
        }
        return norm;
    };
    fs::path store_norm = strip_trailing_sep(store_dir);
    fs::path cur = store_norm;
    while (true) {
        if (path_exists_no_follow(cur / "f07.lock") || path_exists_no_follow(cur / "backup.sha256")) {
            fs::path expected = strip_trailing_sep(cur / "trial" / "store");
            ensure_op(store_norm == expected, "DENIED");
            ensure_op(pin.has_value(), "DENIED");
            TrialLease gate = TrialLease::acquire(cur, *pin);
            ensure_op(gate.trial_enabled(), "DENIED");
            FileTree tree = verified_backup(cur, *pin);
            plain_entry(cur / "trial", true);
            plain_entry(store_dir, true);

            fs::path opened = cur / "trial.opened";
            if (path_exists_no_follow(opened)) {
                plain_entry(opened, false);
                std::string err;
                auto bytes = kaiwu::base::read_file_text(opened, &err);
                ensure_op(bytes.has_value() && *bytes == *pin, "STALE_BASE");
            } else {
                (void)run_trial_check(cur, tree, *pin, std::nullopt);
                tree_write_new(opened, *pin);
            }
            return gate;
        }
        fs::path parent = cur.parent_path();
        if (parent.empty() || parent == cur) {
            break;
        }
        cur = parent;
    }
    ensure_op(!pin.has_value(), "DENIED");
    return std::nullopt;
}

Json migrate_run(const fs::path& run, const std::string& pin, bool interrupt) {
    TrialLease gate = TrialLease::acquire(run, pin);
    ensure_op(gate.trial_enabled(), "DENIED");
    FileTree t = verified_backup(run, pin);
    fs::path dest = run / "trial";
    if (!path_exists_no_follow(dest)) {
        ScopedTempDir stage = ScopedTempDir::create_in(run, ".trial-stage-");
        fs::path store = stage.path() / "store";
        tree_copy(run / "backup", store, t);
        MigrateCatalog catalog = build_catalog(store, t, pin);
        tree_write_new(stage.path() / "manifest.json", kaiwu::base::dump_json(catalog.manifest));
        tree_write_new(stage.path() / "documents.json", kaiwu::base::dump_json(catalog.documents));
        if (interrupt) {
            std::_Exit(74);
        }
        ensure_op(tree_scan(store) == t, "STALE_BASE");
        publish_dir(stage, dest);
    }
    return run_trial_check(run, t, pin, std::nullopt);
}

Json migrate_rollback(
    const fs::path& run,
    const std::string& pin,
    const std::optional<fs::path>& inbox) {
    TrialLease gate = TrialLease::acquire(run, pin);
    gate.disable();
    Json::Array saved;
    if (inbox.has_value()) {
        std::error_code ec;
        fs::path cin = fs::canonical(*inbox, ec);
        ensure_op(!ec, "STORE_IO");
        fs::path crun = fs::canonical(run, ec);
        ensure_op(!ec, "STORE_IO");
        ensure_disjoint(cin, crun);
        saved.push_back(preserve_quarantine(run, *inbox, "inbox"));
    }
    fs::path active = run / "trial";
    if (path_exists_no_follow(active)) {
        saved.push_back(preserve_quarantine(run, active, "uncommitted"));
    }
    FileTree t = verified_backup(run, pin);
    fs::path dest = run / "restored";
    if (!path_exists_no_follow(dest)) {
        ScopedTempDir stage = ScopedTempDir::create_in(run, ".restored-stage-");
        fs::path data = stage.path() / "store";
        tree_copy(run / "backup", data, t);
        for (const auto& [k, e] : t) {
            if (!e.sha256.empty()) {
                tree_seal(data / kaiwu::base::path_from_utf8(k));
            }
        }
        if (!::MoveFileExW(
                win32_wide_path(data).c_str(),
                win32_wide_path(dest).c_str(),
                MOVEFILE_WRITE_THROUGH)) {
            throw_op("STORE_IO");
        }
    }
    Json result = run_restored_check(run, t, pin, std::nullopt);
    result["quarantine"] = Json(std::move(saved));
    return result;
}

Json migrate_replay(
    const fs::path& run,
    const std::string& pin,
    const std::optional<std::string>& project_key) {
    TrialLease gate = TrialLease::acquire(run, pin);
    FileTree t = verified_backup(run, pin);
    if (gate.trial_enabled()) {
        return run_trial_check(run, t, pin, project_key);
    }
    return run_restored_check(run, t, pin, project_key);
}

} // namespace kaiwu::cli::ops
