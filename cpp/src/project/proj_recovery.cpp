// Offline AR03 projection (kaiwu-recover). No live writer, export adapter or network capability.
// Only the selected project's pinned inputs are read. Never follow paths from the inventory.
#include "project/project_internal.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/json.hpp"
#include "contracts/contract.hpp"
#include "contracts/hash.hpp"
#include "knowledge/knowledge.hpp"

#include <windows.h>

#include <algorithm>
#include <cstdint>
#include <cstdlib>
#include <filesystem>
#include <map>
#include <optional>
#include <set>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::project::recovery {

using kaiwu::base::Json;
using kaiwu::contracts::EUContractGraph;
using kaiwu::contracts::sha256_hex;

namespace {

constexpr Actor W = Actor::Workbench;

v37::Result<void> require(bool ok, const char* code) {
    return ok ? v37::Result<void>::ok() : v37::Result<void>::err(code);
}

bool is_valid_utf8_bytes(const uint8_t* data, size_t len) noexcept {
    size_t i = 0;
    while (i < len) {
        uint8_t c0 = data[i];
        if (c0 < 0x80) {
            ++i;
        } else if ((c0 & 0xE0) == 0xC0) {
            if (i + 1 >= len) return false;
            uint8_t c1 = data[i + 1];
            if ((c1 & 0xC0) != 0x80) return false;
            uint32_t cp = ((c0 & 0x1Fu) << 6) | (c1 & 0x3Fu);
            if (cp < 0x80) return false;
            i += 2;
        } else if ((c0 & 0xF0) == 0xE0) {
            if (i + 2 >= len) return false;
            uint8_t c1 = data[i + 1];
            uint8_t c2 = data[i + 2];
            if ((c1 & 0xC0) != 0x80 || (c2 & 0xC0) != 0x80) return false;
            uint32_t cp = ((c0 & 0x0Fu) << 12) | ((c1 & 0x3Fu) << 6) | (c2 & 0x3Fu);
            if (cp < 0x800 || (cp >= 0xD800 && cp <= 0xDFFF)) return false;
            i += 3;
        } else if ((c0 & 0xF8) == 0xF0) {
            if (i + 3 >= len) return false;
            uint8_t c1 = data[i + 1];
            uint8_t c2 = data[i + 2];
            uint8_t c3 = data[i + 3];
            if ((c1 & 0xC0) != 0x80 || (c2 & 0xC0) != 0x80 || (c3 & 0xC0) != 0x80) return false;
            uint32_t cp = ((c0 & 0x07u) << 18) | ((c1 & 0x3Fu) << 12) |
                          ((c2 & 0x3Fu) << 6) | (c3 & 0x3Fu);
            if (cp < 0x10000 || cp > 0x10FFFF) return false;
            i += 4;
        } else {
            return false;
        }
    }
    return true;
}

int hex_nibble(unsigned char c) noexcept {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return 10 + (c - 'a');
    if (c >= 'A' && c <= 'F') return 10 + (c - 'A');
    return -1;
}

// ============================================================================
// package.rs: Fixed paths, symlink rejection, try_lock, atomic publish
// ============================================================================

v37::Result<void> plain(const std::filesystem::path& path, bool dir) {
    DWORD attrs = GetFileAttributesW(path.c_str());
    if (attrs == INVALID_FILE_ATTRIBUTES) {
        return v37::Result<void>::err("NEED_EVIDENCE");
    }
    if ((attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0) {
        return v37::Result<void>::err("DENIED");
    }
    bool is_dir = (attrs & FILE_ATTRIBUTE_DIRECTORY) != 0;
    return require(dir ? is_dir : !is_dir, "DENIED");
}

v37::Result<std::vector<uint8_t>> read_plain(const std::filesystem::path& path) {
    if (auto p = plain(path, false); !p) {
        return v37::Result<std::vector<uint8_t>>::err(p.error());
    }
    auto bytes = kaiwu::base::read_file_bytes(path);
    if (!bytes.has_value()) {
        return v37::Result<std::vector<uint8_t>>::err("STORE_IO");
    }
    return v37::Result<std::vector<uint8_t>>::ok(std::move(*bytes));
}

bool write_file_sync(
    const std::filesystem::path& path,
    const uint8_t* data,
    size_t len,
    bool create_new) {
    HANDLE h = CreateFileW(
        path.c_str(),
        GENERIC_WRITE,
        0,
        nullptr,
        create_new ? CREATE_NEW : CREATE_ALWAYS,
        FILE_ATTRIBUTE_NORMAL,
        nullptr);
    if (h == INVALID_HANDLE_VALUE) return false;
    size_t off = 0;
    bool ok = true;
    while (off < len) {
        DWORD chunk = static_cast<DWORD>(std::min<size_t>(len - off, 0x40000000u));
        DWORD written = 0;
        if (!WriteFile(h, data + off, chunk, &written, nullptr)) {
            ok = false;
            break;
        }
        off += written;
    }
    if (ok && !FlushFileBuffers(h)) ok = false;
    CloseHandle(h);
    return ok;
}

class NonBlockingLease {
public:
    NonBlockingLease() = default;
    ~NonBlockingLease() { release(); }
    NonBlockingLease(const NonBlockingLease&) = delete;
    NonBlockingLease& operator=(const NonBlockingLease&) = delete;
    NonBlockingLease(NonBlockingLease&& other) noexcept
        : handle_(other.handle_), locked_(other.locked_) {
        other.handle_ = INVALID_HANDLE_VALUE;
        other.locked_ = false;
    }
    NonBlockingLease& operator=(NonBlockingLease&& other) noexcept {
        if (this != &other) {
            release();
            handle_ = other.handle_;
            locked_ = other.locked_;
            other.handle_ = INVALID_HANDLE_VALUE;
            other.locked_ = false;
        }
        return *this;
    }

    static v37::Result<NonBlockingLease> acquire(const std::filesystem::path& path) {
        HANDLE h = CreateFileW(
            path.c_str(),
            GENERIC_READ,
            FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
            nullptr,
            OPEN_EXISTING,
            FILE_ATTRIBUTE_NORMAL,
            nullptr);
        if (h == INVALID_HANDLE_VALUE) {
            return v37::Result<NonBlockingLease>::err("STORE_IO");
        }
        OVERLAPPED ov{};
        if (!LockFileEx(h, LOCKFILE_EXCLUSIVE_LOCK | LOCKFILE_FAIL_IMMEDIATELY, 0, MAXDWORD, MAXDWORD, &ov)) {
            CloseHandle(h);
            return v37::Result<NonBlockingLease>::err("STORE_BUSY");
        }
        NonBlockingLease lease;
        lease.handle_ = h;
        lease.locked_ = true;
        return v37::Result<NonBlockingLease>::ok(std::move(lease));
    }

    void release() {
        if (handle_ != INVALID_HANDLE_VALUE) {
            if (locked_) {
                OVERLAPPED ov{};
                UnlockFileEx(handle_, 0, MAXDWORD, MAXDWORD, &ov);
                locked_ = false;
            }
            CloseHandle(handle_);
            handle_ = INVALID_HANDLE_VALUE;
        }
    }

private:
    HANDLE handle_ = INVALID_HANDLE_VALUE;
    bool locked_ = false;
};

struct InventoryEntry {
    uint64_t bytes = 0;
    std::string sha256;
};

v37::Result<std::map<std::string, InventoryEntry>> parse_inventory(
    const std::vector<uint8_t>& files_bytes) {
    using Ret = v37::Result<std::map<std::string, InventoryEntry>>;
    if (!is_valid_utf8_bytes(files_bytes.data(), files_bytes.size())) {
        return Ret::err("CORRUPT_INDEX");
    }
    std::string_view sv(reinterpret_cast<const char*>(files_bytes.data()), files_bytes.size());
    auto parsed = kaiwu::base::try_parse_json(sv);
    if (!parsed.has_value() || !parsed->is_object()) {
        return Ret::err("CORRUPT_INDEX");
    }
    std::map<std::string, InventoryEntry> inv;
    for (const auto& [k, v] : parsed->as_object()) {
        if (!v.is_object() || v.as_object().size() != 2) return Ret::err("CORRUPT_INDEX");
        const Json* b_j = v.get("bytes");
        const Json* s_j = v.get("sha256");
        if (!b_j || !b_j->try_uint64().has_value() || !s_j || !s_j->is_string()) {
            return Ret::err("CORRUPT_INDEX");
        }
        inv.emplace(k, InventoryEntry{*b_j->try_uint64(), s_j->as_string()});
    }
    return Ret::ok(std::move(inv));
}

bool path_starts_with(
    const std::filesystem::path& path,
    const std::filesystem::path& prefix) {
    auto pit = prefix.begin();
    auto it = path.begin();
    for (; pit != prefix.end(); ++pit, ++it) {
        if (it == path.end()) return false;
        std::wstring a = it->wstring();
        std::wstring b = pit->wstring();
        // Normalize Windows drive/path case on canonical paths.
        for (auto& ch : a) ch = static_cast<wchar_t>(towlower(ch));
        for (auto& ch : b) ch = static_cast<wchar_t>(towlower(ch));
        if (a != b) return false;
    }
    return true;
}

class Package {
public:
    bool restored = false;

    static v37::Result<Package> open(const std::filesystem::path& run, std::string_view pin) {
        if (auto p = plain(run, true); !p) return v37::Result<Package>::err(p.error());
        auto lock_path = run / "f07.lock";
        if (auto p = plain(lock_path, false); !p) return v37::Result<Package>::err(p.error());
        auto lease = NonBlockingLease::acquire(lock_path);
        if (!lease) return v37::Result<Package>::err(lease.error());

        auto files = read_plain(run / "files.json");
        if (!files) return v37::Result<Package>::err(files.error());
        auto backup_pin = read_plain(run / "backup.sha256");
        if (!backup_pin) return v37::Result<Package>::err(backup_pin.error());

        std::string_view backup_pin_sv(
            reinterpret_cast<const char*>(backup_pin.value().data()), backup_pin.value().size());
        if (sha256_hex(files.value()) != pin || backup_pin_sv != pin) {
            return v37::Result<Package>::err("STALE_BASE");
        }
        auto inv = parse_inventory(files.value());
        if (!inv) return v37::Result<Package>::err(inv.error());

        bool is_restored = false;
        auto disabled_path = run / "disabled";
        DWORD dis_attrs = GetFileAttributesW(disabled_path.c_str());
        if (dis_attrs != INVALID_FILE_ATTRIBUTES) {
            is_restored = true;
        } else {
            DWORD err = GetLastError();
            if (err == ERROR_FILE_NOT_FOUND || err == ERROR_PATH_NOT_FOUND) {
                is_restored = false;
            } else {
                return v37::Result<Package>::err("STORE_IO");
            }
        }

        std::filesystem::path root;
        if (is_restored) {
            if (auto p = plain(disabled_path, false); !p) return v37::Result<Package>::err(p.error());
            root = run / "restored";
        } else {
            std::error_code ec;
            bool rest_exists = std::filesystem::exists(run / "restored", ec);
            if (ec) return v37::Result<Package>::err("STORE_IO");
            if (rest_exists) return v37::Result<Package>::err("DENIED");
            if (auto p = plain(run / "trial", true); !p) return v37::Result<Package>::err(p.error());
            root = run / "trial" / "store";
        }
        if (auto p = plain(root, true); !p) return v37::Result<Package>::err(p.error());

        Package pkg;
        pkg.root_ = std::move(root);
        pkg.inventory_ = std::move(inv.value());
        pkg.lease_ = std::move(lease.value());
        pkg.restored = is_restored;
        return v37::Result<Package>::ok(std::move(pkg));
    }

    bool has(std::string_view key) const {
        return inventory_.find(std::string(key)) != inventory_.end();
    }

    v37::Result<std::vector<uint8_t>> file(std::string_view key) const {
        auto it = inventory_.find(std::string(key));
        if (it == inventory_.end()) {
            return v37::Result<std::vector<uint8_t>>::err("NEED_EVIDENCE");
        }
        const InventoryEntry& entry = it->second;

        std::filesystem::path path = root_;
        size_t pos = 0;
        while (true) {
            size_t slash = key.find('/', pos);
            std::string_view comp = (slash == std::string_view::npos)
                                        ? key.substr(pos)
                                        : key.substr(pos, slash - pos);
            bool valid_comp = !comp.empty() && comp.back() != '.';
            if (valid_comp) {
                for (char ch : comp) {
                    unsigned char uc = static_cast<unsigned char>(ch);
                    bool ok_ch = (uc >= '0' && uc <= '9') ||
                                 (uc >= 'A' && uc <= 'Z') ||
                                 (uc >= 'a' && uc <= 'z') ||
                                 uc == '-' || uc == '.';
                    if (!ok_ch) {
                        valid_comp = false;
                        break;
                    }
                }
            }
            if (!valid_comp) return v37::Result<std::vector<uint8_t>>::err("DENIED");
            if (auto p = plain(path, true); !p) {
                return v37::Result<std::vector<uint8_t>>::err(p.error());
            }
            path /= kaiwu::base::path_from_utf8(comp);
            if (slash == std::string_view::npos) break;
            pos = slash + 1;
        }

        auto bytes = read_plain(path);
        if (!bytes) return bytes;
        if (entry.bytes != static_cast<uint64_t>(bytes.value().size()) ||
            sha256_hex(bytes.value()) != entry.sha256) {
            return v37::Result<std::vector<uint8_t>>::err("RECHECK_REQUIRED");
        }
        return bytes;
    }

    v37::Result<Json> envelope(
        const std::filesystem::path& scratch,
        std::string_view dir,
        std::string_view name) const {
        auto data_res = file(std::string(dir) + "/" + std::string(name));
        if (!data_res) return v37::Result<Json>::err(data_res.error());
        const auto& data = data_res.value();

        auto dest = scratch / kaiwu::base::path_from_utf8(dir);
        std::error_code ec;
        std::filesystem::create_directories(dest, ec);
        if (ec) return v37::Result<Json>::err("STORE_IO");

        if (!write_file_sync(dest / kaiwu::base::path_from_utf8(name), data.data(), data.size(), false)) {
            return v37::Result<Json>::err("STORE_IO");
        }
        if (!write_file_sync(dest / "writer.lock", nullptr, 0, true)) {
            return v37::Result<Json>::err("STORE_IO");
        }
        if (name == "state") {
            auto g_res = file(std::string(dir) + "/graphic-v1");
            if (!g_res) return v37::Result<Json>::err(g_res.error());
            if (!write_file_sync(
                    dest / "graphic-v1",
                    g_res.value().data(), g_res.value().size(), false)) {
                return v37::Result<Json>::err("STORE_IO");
            }
        }

        if (!is_valid_utf8_bytes(data.data(), data.size())) {
            return v37::Result<Json>::err("CORRUPT_INDEX");
        }
        std::string_view sv(reinterpret_cast<const char*>(data.data()), data.size());
        size_t nl = sv.find('\n');
        if (nl == std::string_view::npos) return v37::Result<Json>::err("CORRUPT_INDEX");
        auto parsed = kaiwu::base::try_parse_json(sv.substr(nl + 1));
        if (!parsed.has_value()) return v37::Result<Json>::err("CORRUPT_INDEX");
        return v37::Result<Json>::ok(std::move(*parsed));
    }

private:
    std::filesystem::path root_;
    std::map<std::string, InventoryEntry> inventory_;
    NonBlockingLease lease_;
};

v37::Result<std::string_view> publish_index(
    const std::filesystem::path& run,
    const std::filesystem::path& out,
    std::string_view key,
    std::string_view bytes,
    bool interrupt) {
    std::error_code ec;
    auto run_canon = std::filesystem::canonical(run, ec);
    if (ec) return v37::Result<std::string_view>::err("STORE_IO");

    auto dest = std::filesystem::absolute(out, ec);
    if (ec) return v37::Result<std::string_view>::err("DENIED");
    auto parent_raw = dest.parent_path();
    if (parent_raw.empty()) return v37::Result<std::string_view>::err("DENIED");
    auto parent = std::filesystem::canonical(parent_raw, ec);
    if (ec) return v37::Result<std::string_view>::err("STORE_IO");

    if (auto r = require(!path_starts_with(parent, run_canon), "DENIED"); !r) {
        return v37::Result<std::string_view>::err(r.error());
    }

    auto st = std::filesystem::symlink_status(dest, ec);
    if (ec && ec != std::errc::no_such_file_or_directory) {
        return v37::Result<std::string_view>::err("STORE_IO");
    }
    bool dest_exists = !ec && st.type() != std::filesystem::file_type::not_found;
    if (!dest_exists) {
        auto nonce = kaiwu::base::hex_encode(kaiwu::base::random_bytes(12));
        auto stage = parent / (".tmp-recover-" + nonce);
        if (!std::filesystem::create_directory(stage, ec) || ec) {
            return v37::Result<std::string_view>::err("STORE_IO");
        }
        auto cleanup_stage = [&]() {
            std::error_code del_ec;
            std::filesystem::remove_all(stage, del_ec);
        };
        if (!write_file_sync(
                stage / "r06.lock",
                reinterpret_cast<const uint8_t*>(key.data()), key.size(), true)) {
            cleanup_stage();
            return v37::Result<std::string_view>::err("STORE_IO");
        }
        std::filesystem::rename(stage, dest, ec);
        if (ec) {
            cleanup_stage();
            return v37::Result<std::string_view>::err("ID_REUSE");
        }
    }

    if (auto p = plain(dest, true); !p) {
        return v37::Result<std::string_view>::err(p.error());
    }
    auto dest_canon = std::filesystem::canonical(dest, ec);
    if (ec) return v37::Result<std::string_view>::err("STORE_IO");
    if (auto r = require(
            !path_starts_with(dest_canon, run_canon) && !path_starts_with(run_canon, dest_canon),
            "DENIED");
        !r) {
        return v37::Result<std::string_view>::err(r.error());
    }

    auto marker = dest_canon / "r06.lock";
    auto marker_bytes = read_plain(marker);
    if (!marker_bytes) return v37::Result<std::string_view>::err("ID_REUSE");
    std::string_view marker_sv(
        reinterpret_cast<const char*>(marker_bytes.value().data()), marker_bytes.value().size());
    if (marker_sv != key) {
        return v37::Result<std::string_view>::err("ID_REUSE");
    }

    auto lock = NonBlockingLease::acquire(marker);
    if (!lock) return v37::Result<std::string_view>::err(lock.error());

    auto path = dest_canon / "index.json";
    auto idx_st = std::filesystem::symlink_status(path, ec);
    if (ec && ec != std::errc::no_such_file_or_directory) {
        return v37::Result<std::string_view>::err("STORE_IO");
    }
    bool idx_exists = !ec && idx_st.type() != std::filesystem::file_type::not_found;
    std::string_view action = "created";
    if (idx_exists) {
        auto existing = read_plain(path);
        if (!existing) return v37::Result<std::string_view>::err(existing.error());
        std::string_view existing_sv(
            reinterpret_cast<const char*>(existing.value().data()), existing.value().size());
        if (existing_sv == bytes) {
            return v37::Result<std::string_view>::ok("unchanged");
        }
        action = "rebuilt";
    }

    auto nonce = kaiwu::base::hex_encode(kaiwu::base::random_bytes(12));
    auto tmp_path = dest_canon / ("pending-" + nonce);
    if (!write_file_sync(
            tmp_path,
            reinterpret_cast<const uint8_t*>(bytes.data()), bytes.size(), true)) {
        DeleteFileW(tmp_path.c_str());
        return v37::Result<std::string_view>::err("STORE_IO");
    }

    if (interrupt) {
        std::_Exit(74);
    }

    if (!MoveFileExW(
            tmp_path.c_str(), path.c_str(),
            MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
        DeleteFileW(tmp_path.c_str());
        return v37::Result<std::string_view>::err("STORE_IO");
    }

    auto verify_back = read_plain(path);
    if (!verify_back) return v37::Result<std::string_view>::err("STORE_IO");
    std::string_view back_sv(
        reinterpret_cast<const char*>(verify_back.value().data()), verify_back.value().size());
    if (back_sv != bytes) return v37::Result<std::string_view>::err("STORE_IO");

    return v37::Result<std::string_view>::ok(action);
}

// ============================================================================
// media.rs: Read-only media ledger & original asset verification
// ============================================================================

v37::Result<std::vector<uint8_t>> extract_note(const Json& input, std::string_view key) {
    const Json* inner = input.get("input");
    const Json* val = inner ? inner->get(key) : nullptr;
    if (!val || !val->is_string()) {
        return v37::Result<std::vector<uint8_t>>::err("NEED_EVIDENCE");
    }
    const std::string& s = val->as_string();
    return v37::Result<std::vector<uint8_t>>::ok(std::vector<uint8_t>(s.begin(), s.end()));
}

class Media {
public:
    std::vector<v37::Hash> holds;

    static v37::Result<Media> open(const Package& pkg, std::string_view project) {
        Media m;
        if (!pkg.has("jobs-v37")) {
            return v37::Result<Media>::ok(std::move(m));
        }
        auto raw = pkg.file("jobs-v37/ledger.json");
        if (!raw) return v37::Result<Media>::err(raw.error());
        if (!is_valid_utf8_bytes(raw.value().data(), raw.value().size())) {
            return v37::Result<Media>::err("LEDGER_CORRUPT");
        }
        std::string_view raw_sv(
            reinterpret_cast<const char*>(raw.value().data()), raw.value().size());

        Json ledger;
        try {
            ledger = kaiwu::contracts::parse_canonical_json(raw_sv);
        } catch (...) {
            return v37::Result<Media>::err("LEDGER_CORRUPT");
        }
        const Json* index_j = ledger.get("index");
        const Json* sv_j = ledger.get("schemaVersion");
        const Json* csum_j = ledger.get("checksum");
        if (!index_j || !sv_j || !csum_j) {
            return v37::Result<Media>::err("LEDGER_CORRUPT");
        }
        auto idx_d = digest_json(*index_j);
        if (!idx_d) return v37::Result<Media>::err(idx_d.error());
        if (*sv_j != Json("3.7.0") || *csum_j != Json(idx_d.value().value)) {
            return v37::Result<Media>::err("LEDGER_CORRUPT");
        }

        const Json* assets_j = index_j->get("assets");
        if (!assets_j || !assets_j->is_array()) {
            return v37::Result<Media>::err("LEDGER_CORRUPT");
        }
        for (const auto& b : assets_j->as_array()) {
            const Json* pid = b.get("projectId");
            if (pid && *pid == Json(project)) {
                const Json* a_j = b.get("asset");
                if (!a_j) return v37::Result<Media>::err("CORRUPT_INDEX");
                auto a_res = v37::from_wire_json<v37::Asset>(*a_j);
                if (!a_res) return v37::Result<Media>::err("CORRUPT_INDEX");
                std::string aid = a_res.value().id.value;
                if (!m.bindings_.emplace(std::move(aid), std::move(a_res.value())).second) {
                    return v37::Result<Media>::err("ID_REUSE");
                }
            }
        }

        const Json* recs_j = index_j->get("records");
        if (!recs_j || !recs_j->is_array()) {
            return v37::Result<Media>::err("LEDGER_CORRUPT");
        }
        std::set<std::string> requests;
        for (const auto& r : recs_j->as_array()) {
            const Json* job_j = r.get("job");
            if (!job_j) return v37::Result<Media>::err("CORRUPT_INDEX");
            auto job_res = v37::from_wire_json<v37::Job>(*job_j);
            if (!job_res) return v37::Result<Media>::err("CORRUPT_INDEX");
            const auto& job = job_res.value();

            const Json* req_j = r.get("request");
            const Json* cmd_j = req_j ? req_j->get("command") : nullptr;
            const Json* c_pid = cmd_j ? cmd_j->get("projectId") : nullptr;
            const Json* c_rid = cmd_j ? cmd_j->get("requestId") : nullptr;
            const Json* c_base = cmd_j ? cmd_j->get("baseRev") : nullptr;
            if (!c_pid || *c_pid != Json(job.project_id.value) ||
                !c_rid || *c_rid != Json(job.request_id.value) ||
                !c_base || *c_base != Json(job.base_rev.value)) {
                return v37::Result<Media>::err("LEDGER_CORRUPT");
            }
            if (job.project_id.value != project) continue;

            const Json* inputs_j = req_j->get("inputs");
            if (!inputs_j || !inputs_j->is_array()) {
                return v37::Result<Media>::err("LEDGER_CORRUPT");
            }
            Json::Array input_hashes;
            for (const auto& id_j : inputs_j->as_array()) {
                if (!id_j.is_string()) return v37::Result<Media>::err("LEDGER_CORRUPT");
                auto bit = m.bindings_.find(id_j.as_string());
                if (bit == m.bindings_.end()) return v37::Result<Media>::err("NEED_EVIDENCE");
                input_hashes.push_back(v37::to_json(bit->second.sha256));
            }
            auto expected_id = digest_json(Json::array({
                v37::to_json(job.project_id),
                v37::to_json(job.request_id),
            }));
            if (!expected_id) return v37::Result<Media>::err(expected_id.error());
            const Json* c_act = cmd_j->get("action");
            const Json* c_pref = cmd_j->get("payloadRef");
            auto expected_input = digest_json(Json::array({
                c_act ? *c_act : Json::null(),
                c_pref ? *c_pref : Json::null(),
                Json(std::move(input_hashes)),
            }));
            if (!expected_input) return v37::Result<Media>::err(expected_input.error());

            if (job.id.value != expected_id.value().value ||
                job.input_hash != expected_input.value()) {
                return v37::Result<Media>::err("LEDGER_CORRUPT");
            }
            if (!requests.insert(job.request_id.value).second) {
                return v37::Result<Media>::err("ID_REUSE");
            }

            const Json* usage_j = r.get("usage");
            const Json* charge_j = usage_j ? usage_j->get("charge") : nullptr;
            bool settled = charge_j && charge_j->is_string() &&
                           (charge_j->as_string() == "CHARGED" || charge_j->as_string() == "NOT_CHARGED");
            if (job.state == v37::JobState::Sent ||
                job.state == v37::JobState::Reconcile ||
                !settled) {
                auto jd = digest_json(v37::to_json(job));
                if (!jd) return v37::Result<Media>::err(jd.error());
                m.holds.push_back(std::move(jd.value()));
            }
        }
        return v37::Result<Media>::ok(std::move(m));
    }

    v37::Result<Json::Array> verify(const Package& pkg, const GraphicSnapshot& s) const {
        const auto& p = s.document.project;
        Json::Array originals;
        auto parsed = kaiwu::base::try_parse_json(s.original);
        if (!parsed.has_value()) return v37::Result<Json::Array>::err("CORRUPT_INDEX");
        const Json& input = *parsed;

        for (const auto& a : p.assets) {
            std::string location;
            std::vector<uint8_t> data;
            if (p.eu_root.value == "eu.manual.poster.v1") {
                if (a.id.value == "asset.product.hero") {
                    auto png = s.poster_png();
                    if (!png) return v37::Result<Json::Array>::err(png.error());
                    location = "pngHex";
                    data = std::move(png.value());
                } else if (a.id.value == "asset.event.title") {
                    auto n = extract_note(input, "titleNote");
                    if (!n) return v37::Result<Json::Array>::err(n.error());
                    location = "titleNote";
                    data = std::move(n.value());
                } else if (a.id.value == "asset.event.date") {
                    auto n = extract_note(input, "dateNote");
                    if (!n) return v37::Result<Json::Array>::err(n.error());
                    location = "dateNote";
                    data = std::move(n.value());
                } else {
                    return v37::Result<Json::Array>::err("NEED_EVIDENCE");
                }
            } else if (p.eu_root.value == "eu.manual.standard.v1") {
                const Json* imgs = input.get("images");
                const Json* hex_j = imgs ? imgs->get(a.sha256.value) : nullptr;
                if (!hex_j || !hex_j->is_string()) {
                    return v37::Result<Json::Array>::err("NEED_EVIDENCE");
                }
                const std::string& hex = hex_j->as_string();
                bool is_ascii = std::all_of(hex.begin(), hex.end(), [](char ch) {
                    return static_cast<unsigned char>(ch) < 0x80;
                });
                if (!is_ascii || (hex.size() % 2) != 0) {
                    return v37::Result<Json::Array>::err("INVALID_IMAGE");
                }
                data.reserve(hex.size() / 2);
                for (size_t i = 0; i < hex.size(); i += 2) {
                    int hi = hex_nibble(static_cast<unsigned char>(hex[i]));
                    int lo = hex_nibble(static_cast<unsigned char>(hex[i + 1]));
                    if (hi < 0 || lo < 0) return v37::Result<Json::Array>::err("INVALID_IMAGE");
                    data.push_back(static_cast<uint8_t>((hi << 4) | lo));
                }
                location = std::string("images/") + a.sha256.value;
            } else {
                auto bit = bindings_.find(a.id.value);
                if (bit == bindings_.end() || !(bit->second == a)) {
                    return v37::Result<Json::Array>::err("NEED_EVIDENCE");
                }
                std::string key = std::string("jobs-v37/assets/") +
                                  sha256_hex(p.identity.project_id.value) + "/" + a.sha256.value;
                auto f = pkg.file(key);
                if (!f) return v37::Result<Json::Array>::err(f.error());
                location = std::move(key);
                data = std::move(f.value());
            }

            if (static_cast<uint64_t>(data.size()) != a.bytes.value ||
                sha256_hex(data) != a.sha256.value) {
                return v37::Result<Json::Array>::err("RECHECK_REQUIRED");
            }
            originals.push_back(Json::object({
                {"id", v37::to_json(a.id)},
                {"location", Json(location)},
                {"bytes", v37::to_json(a.bytes)},
                {"sha256", v37::to_json(a.sha256)},
            }));
        }
        return v37::Result<Json::Array>::ok(std::move(originals));
    }

private:
    std::map<std::string, v37::Asset> bindings_;
};

// ============================================================================
// recovery.rs helpers
// ============================================================================

v37::Result<Json::Array> build_events(
    std::string_view project,
    const std::vector<GraphicSnapshot>& snapshots,
    const std::vector<Event>& log,
    const Policy& policy) {
    std::set<std::string> seen;
    size_t position = 0;
    Json::Array rows;
    for (const auto& e : log) {
        const auto& c = e.command;
        if (!seen.insert(c.request_id.value).second) {
            return v37::Result<Json::Array>::err("ID_REUSE");
        }
        if (c.project_id.value != project || c.request_id != e.reply.request_id) {
            return v37::Result<Json::Array>::err("CORRUPT_INDEX");
        }
        std::optional<bool> retained;
        if (c.action == v37::Action::Commit && e.reply.status == v37::Status::Ok) {
            if (e.actor != W || !c.approval_ref.has_value()) {
                return v37::Result<Json::Array>::err("DENIED");
            }
            const v37::Command* saved = nullptr;
            for (const auto& a : policy.approved) {
                if (a.request_id == c.request_id) {
                    saved = &a;
                    break;
                }
            }
            if (saved && !(*saved == c)) {
                return v37::Result<Json::Array>::err("ID_REUSE");
            }
            retained = (saved != nullptr);
            position += 1;
        }
        if (position >= snapshots.size()) {
            return v37::Result<Json::Array>::err("CORRUPT_INDEX");
        }
        const auto& s = snapshots[position];
        const auto& p = s.document.project;
        auto doc_d = digest_json(v37::to_json(s.document));
        if (!doc_d) return v37::Result<Json::Array>::err(doc_d.error());

        bool files_match = (e.files.size() == p.layers.size());
        for (size_t i = 0; files_match && i < e.files.size(); ++i) {
            if (e.files[i] != p.layers[i].payload_ref) files_match = false;
        }
        if (e.reply.revision != p.identity.revision ||
            e.snapshot != doc_d.value() ||
            !files_match) {
            return v37::Result<Json::Array>::err("CORRUPT_INDEX");
        }
        auto ev_d = digest_json(to_json(e));
        if (!ev_d) return v37::Result<Json::Array>::err(ev_d.error());

        rows.push_back(Json::object({
            {"requestId", v37::to_json(c.request_id)},
            {"action", v37::to_json(c.action)},
            {"reply", v37::to_json(e.reply)},
            {"approvalRef", c.approval_ref.has_value() ? v37::to_json(*c.approval_ref) : Json::null()},
            {"archivedApprovalMatch", retained.has_value() ? Json(*retained) : Json::null()},
            {"eventHash", v37::to_json(ev_d.value())},
            {"snapshot", v37::to_json(e.snapshot)},
        }));
    }
    if (position + 1 != snapshots.size()) {
        return v37::Result<Json::Array>::err("CORRUPT_INDEX");
    }
    return v37::Result<Json::Array>::ok(std::move(rows));
}

v37::Result<Json::Array> build_incidents(
    const Service& service,
    const std::filesystem::path& root,
    std::string_view project,
    const std::vector<GraphicSnapshot>& snaps) {
    auto count_res = service.project_incidents(project);
    if (!count_res) return v37::Result<Json::Array>::err(count_res.error());
    size_t count = count_res.value();

    auto second_res = service.project_incidents(project);
    if (!second_res) return v37::Result<Json::Array>::err(second_res.error());
    if (second_res.value() != 0) return v37::Result<Json::Array>::err("CORRUPT_INDEX");

    auto ledger_res = kb::ledger::Ledger::open(root / "incidents");
    if (!ledger_res) return v37::Result<Json::Array>::err("CORRUPT_INDEX");
    auto records_res = ledger_res.value().records();
    if (!records_res) return v37::Result<Json::Array>::err("CORRUPT_INDEX");
    const auto& records = records_res.value();

    if (records.size() != count) return v37::Result<Json::Array>::err("CORRUPT_INDEX");

    Json::Array out;
    for (const auto& record : records) {
        const auto& e = record.incident;
        bool rev_match = std::any_of(snaps.begin(), snaps.end(), [&](const GraphicSnapshot& s) {
            const auto& p = s.document.project;
            return p.identity.revision.value == e.project_rev && p.pin_hash.value == e.pin_hash;
        });
        if (e.scope != project || !rev_match) {
            return v37::Result<Json::Array>::err("CORRUPT_INDEX");
        }
        auto rec_d = digest_json(kb::ledger::to_json(record));
        if (!rec_d) return v37::Result<Json::Array>::err(rec_d.error());
        auto iss_d = digest_json(Json(e.issue_id));
        if (!iss_d) return v37::Result<Json::Array>::err(iss_d.error());
        out.push_back(Json::object({
            {"eventHash", v37::to_json(rec_d.value())},
            {"issueHash", v37::to_json(iss_d.value())},
            {"revision", Json(e.project_rev)},
            {"status", kb::ledger::to_json(record.redacted())},
        }));
    }
    return v37::Result<Json::Array>::ok(std::move(out));
}

v37::Result<void> check_snapshot(
    const GraphicSnapshot& s,
    std::string_view project,
    const v37::Hash* parent) {
    const auto& p = s.document.project;
    const auto& pin = s.catalog.pin;

    auto pin_d = digest_json(v37::to_json(pin));
    auto md = manifest_digest(pin);
    Json::Array claims_j;
    for (const auto& c : s.claims) claims_j.push_back(v37::to_json(c));
    auto kb_d = digest_json(Json(std::move(claims_j)));
    Json::Array assets_j;
    for (const auto& a : p.assets) assets_j.push_back(v37::to_json(a));
    auto asset_d = digest_json(Json(std::move(assets_j)));
    if (!pin_d || !md || !kb_d || !asset_d) {
        return v37::Result<void>::err("CORRUPT_INDEX");
    }

    bool parent_ok = (parent == nullptr && !pin.parent_pin.has_value()) ||
                     (parent != nullptr && pin.parent_pin.has_value() && *pin.parent_pin == *parent);
    if (p.identity.project_id.value != project ||
        !(p.identity == s.catalog.identity) ||
        pin.project_rev != p.identity.revision ||
        pin.input_root != p.identity.input_root ||
        !parent_ok ||
        pin_d.value() != p.pin_hash ||
        pin.manifest_hash != md.value() ||
        pin.kb_root != kb_d.value() ||
        !(s.catalog.assets == p.assets) ||
        pin.asset_root != asset_d.value()) {
        return v37::Result<void>::err("CORRUPT_INDEX");
    }
    for (const auto& layer : p.layers) {
        auto pit = s.payloads.find(layer.payload_ref.value);
        if (pit == s.payloads.end()) return v37::Result<void>::err("NEED_EVIDENCE");
        if (sha256_hex(pit->second) != layer.payload_ref.value) {
            return v37::Result<void>::err("RECHECK_REQUIRED");
        }
    }
    return v37::Result<void>::ok();
}

v37::Result<std::pair<Json, std::vector<releases::Receipt>>> build_history(
    const Package& pkg,
    const std::filesystem::path& scratch,
    const Service& service,
    std::string_view project,
    const std::vector<GraphicSnapshot>& snaps) {
    using Ret = v37::Result<std::pair<Json, std::vector<releases::Receipt>>>;
    constexpr std::string_view dir = "projects-v37/knowledge-v1";
    if (!pkg.has(dir)) {
        return Ret::ok({Json::object({{"status", Json("NEED_EVIDENCE")}}), {}});
    }
    auto book_res = pkg.envelope(scratch, dir, "book");
    if (!book_res) return Ret::err(book_res.error());
    const Json& book = book_res.value();

    Json view;
    auto hist_res = service.release_history(W, project);
    if (hist_res) {
        auto man_res = service.release_manifest(W, project);
        if (!man_res) return Ret::err(man_res.error());
        const auto& manifest = man_res.value();
        auto man_d = digest_json(releases::to_json(manifest));
        if (!man_d) return Ret::err(man_d.error());
        const Json& v = hist_res.value();
        const Json* hv = v.get("history");
        const Json* jv = v.get("jobs");
        view = Json::object({
            {"history", hv ? *hv : Json::null()},
            {"jobs", jv ? *jv : Json::null()},
            {"sequence", v37::to_json(manifest.sequence)},
            {"epoch", v37::to_json(manifest.epoch)},
            {"manifestHash", v37::to_json(man_d.value())},
        });
    } else {
        std::string_view code = hist_res.error();
        if (code == "DENIED" || code == "RECHECK_REQUIRED" || code == "NEED_EVIDENCE") {
            view = Json::object({{"status", Json(code)}});
        } else {
            return Ret::err(hist_res.error());
        }
    }

    const Json* recs_j = book.get("records");
    if (!recs_j || !recs_j->is_array()) return Ret::err("CORRUPT_INDEX");
    std::vector<releases::Receipt> withdrawn;
    for (const auto& record : recs_j->as_array()) {
        const Json* rc_j = record.get("receipt");
        if (!rc_j) return Ret::err("CORRUPT_INDEX");
        auto rc = releases::receipt_from_json(*rc_j);
        if (!rc) return Ret::err("CORRUPT_INDEX");
        const auto& r = rc.value();
        if (r.project.value == project) {
            const GraphicSnapshot* s = nullptr;
            for (const auto& snap : snaps) {
                if (snap.document.project.identity.revision == r.revision) {
                    s = &snap;
                    break;
                }
            }
            if (!s) return Ret::err("CORRUPT_INDEX");
            const Json* stmt = record.get("statement");
            const Json* stmt2 = (stmt && stmt->is_array()) ? stmt->get(static_cast<size_t>(2)) : nullptr;
            if (!stmt2 || *stmt2 != Json(s->document.project.pin_hash.value)) {
                return Ret::err("CORRUPT_INDEX");
            }
        }
        if (r.withdrawn) {
            withdrawn.push_back(std::move(rc.value()));
        }
    }
    return Ret::ok({std::move(view), std::move(withdrawn)});
}

struct ScratchDirGuard {
    std::filesystem::path path;
    bool active = false;

    ~ScratchDirGuard() {
        if (active && !path.empty()) {
            std::error_code ec;
            std::filesystem::remove_all(path, ec);
        }
    }

    v37::Result<void> close() {
        if (!active) return v37::Result<void>::ok();
        active = false;
        std::error_code ec;
        std::filesystem::remove_all(path, ec);
        if (ec) return v37::Result<void>::err("STORE_IO");
        return v37::Result<void>::ok();
    }
};

} // namespace

v37::Result<Json> index(
    const std::filesystem::path& run,
    std::string_view pin,
    std::string_view project,
    const std::filesystem::path& out,
    ClockFn clock,
    bool interrupt) {
    auto pkg_res = Package::open(run, pin);
    if (!pkg_res) return v37::Result<Json>::err(pkg_res.error());
    Package pkg = std::move(pkg_res.value());

    ScratchDirGuard scratch;
    try {
        scratch.path = kaiwu::base::create_temp_dir("kaiwu-recover-");
        scratch.active = true;
    } catch (...) {
        return v37::Result<Json>::err("STORE_IO");
    }

    std::string dir = std::string("projects-v37/") + sha256_hex(project);
    auto state_res = pkg.envelope(scratch.path, dir, "state");
    if (!state_res) return v37::Result<Json>::err(state_res.error());
    const Json& state_j = state_res.value();

    Service service = Service(scratch.path).with_clock(clock);
    auto audit_res = service.audit(project);
    if (!audit_res) return v37::Result<Json>::err(audit_res.error());
    const Audit& audit = audit_res.value();

    const Json* graphic_j = state_j.get("graphic");
    const Json* revs_j = graphic_j ? graphic_j->get("revisions") : nullptr;
    if (!revs_j || !revs_j->is_array()) return v37::Result<Json>::err("CORRUPT_INDEX");
    std::vector<GraphicSnapshot> snaps;
    for (const auto& item : revs_j->as_array()) {
        auto s = graphic_snapshot_from_json(item);
        if (!s) return v37::Result<Json>::err("CORRUPT_INDEX");
        snaps.push_back(std::move(s.value()));
    }

    const Json* pol_j = state_j.get("policy");
    if (!pol_j) return v37::Result<Json>::err("CORRUPT_INDEX");
    auto pol_res = policy_from_json(*pol_j);
    if (!pol_res) return v37::Result<Json>::err("CORRUPT_INDEX");

    auto events_res = build_events(project, snaps, audit.events, pol_res.value());
    if (!events_res) return v37::Result<Json>::err(events_res.error());
    const Json::Array& events = events_res.value();

    auto issues_res = build_incidents(
        service, scratch.path / kaiwu::base::path_from_utf8(dir), project, snaps);
    if (!issues_res) return v37::Result<Json>::err(issues_res.error());
    const Json::Array& issues = issues_res.value();

    if (!clock) return v37::Result<Json>::err("DENIED");
    v37::Time at = clock();

    const Json* eu_j = state_j.get("eu");
    if (!eu_j) return v37::Result<Json>::err("CORRUPT_INDEX");
    EUContractGraph eu;
    try {
        eu = kaiwu::contracts::from_json<EUContractGraph>(*eu_j);
    } catch (...) {
        return v37::Result<Json>::err("CORRUPT_INDEX");
    }
    v37::Scope at_scope;
    at_scope.project_id = std::string(project);
    at_scope.revision = 0;
    at_scope.eu = &eu;
    at_scope.authorize = [](v37::Purpose, std::string_view) { return false; };
    if (auto v = v37::validate(at, at_scope); !v) return v37::Result<Json>::err(v.error());

    auto hist_res = build_history(pkg, scratch.path, service, project, snaps);
    if (!hist_res) return v37::Result<Json>::err(hist_res.error());
    const Json& book = hist_res.value().first;
    const auto& withdrawn = hist_res.value().second;

    auto media_res = Media::open(pkg, project);
    if (!media_res) return v37::Result<Json>::err(media_res.error());
    const Media& media = media_res.value();

    const v37::Hash* parent = nullptr;
    Json::Array revisions;
    for (const auto& s : snaps) {
        if (auto cs = check_snapshot(s, project, parent); !cs) {
            return v37::Result<Json>::err(cs.error());
        }
        const auto& p = s.document.project;
        v37::Rev rev = p.identity.revision;
        parent = &p.pin_hash;

        auto origs_res = media.verify(pkg, s);
        if (!origs_res) return v37::Result<Json>::err(origs_res.error());
        auto doc_d = digest_json(v37::to_json(s.document));
        if (!doc_d) return v37::Result<Json>::err(doc_d.error());

        Json::Array uses_j;
        for (const auto& u : s.catalog.pin.uses) uses_j.push_back(v37::to_json(u));

        Json row = Json::object({
            {"revision", v37::to_json(rev)},
            {"documentHash", v37::to_json(doc_d.value())},
            {"pinHash", v37::to_json(p.pin_hash)},
            {"kbRoot", v37::to_json(s.catalog.pin.kb_root)},
            {"fontSetHash", v37::to_json(s.catalog.pin.font_set_hash)},
            {"fontFiles", Json("NEED_EVIDENCE")},
            {"originals", Json(std::move(origs_res.value()))},
            {"uses", Json(std::move(uses_j))},
        });

        auto g_res = service.dependency_graph(W, project, rev);
        if (g_res) {
            const auto& g = g_res.value();
            if (const Json* jobs_j = book.get("jobs"); jobs_j && jobs_j->is_array()) {
                auto g_d = digest_json(incremental::to_json(g));
                if (!g_d) return v37::Result<Json>::err(g_d.error());
                for (const auto& j : jobs_j->as_array()) {
                    const Json* j_out = j.get("output");
                    const Json* j_rev = j_out ? j_out->get("revision") : nullptr;
                    if (j_rev && *j_rev == Json(rev.value)) {
                        const Json* j_gr = j.get("graph");
                        const Json* j_pin = j_out->get("pin");
                        if (!j_gr || *j_gr != Json(g_d.value().value) ||
                            !j_pin || *j_pin != Json(p.pin_hash.value)) {
                            return v37::Result<Json>::err("CORRUPT_INDEX");
                        }
                    }
                }
            }
            Json::Array impacts;
            for (const auto& r : withdrawn) {
                bool uses_claim = std::any_of(g.uses.begin(), g.uses.end(), [&](const v37::KnowledgeUse& u) {
                    return u.claim_id == r.claim && u.version == r.version;
                });
                if (uses_claim) {
                    v37::Nat ep = std::max(r.epoch, v37::Nat{g.epoch.value + 1});
                    auto wd_imp = g.withdrawal(r.claim, r.version, ep);
                    if (!wd_imp) return v37::Result<Json>::err(wd_imp.error());
                    impacts.push_back(Json::object({
                        {"claim", v37::to_json(r.claim)},
                        {"version", v37::to_json(r.version)},
                        {"epoch", v37::to_json(r.epoch)},
                        {"impact", incremental::to_json(wd_imp.value())},
                    }));
                }
            }
            bool no_impacts = impacts.empty();
            Json::Array claims_j;
            for (const auto& c : s.claims) claims_j.push_back(v37::to_json(c));
            row["withdrawals"] = Json(std::move(impacts));
            row["graph"] = incremental::to_json(g);
            row["document"] = v37::to_json(s.document);
            row["claims"] = Json(std::move(claims_j));
            row["status"] = Json(no_impacts ? "HISTORICAL" : "RECHECK_REQUIRED");
        } else {
            std::string_view code = g_res.error();
            if (code == "DENIED" || code == "RECHECK_REQUIRED" || code == "NEED_EVIDENCE") {
                row["status"] = Json(code);
            } else {
                return v37::Result<Json>::err(g_res.error());
            }
        }
        revisions.push_back(std::move(row));
    }

    if (snaps.empty()) return v37::Result<Json>::err("CORRUPT_INDEX");
    const Json* state_proj_j = state_j.get("project");
    if (!state_proj_j) {
        return v37::Result<Json>::err("CORRUPT_INDEX");
    }
    auto parsed_state_proj = v37::from_wire_json<v37::Project>(*state_proj_j);
    if (!parsed_state_proj ||
        !(parsed_state_proj.value() == snaps.back().document.project) ||
        kaiwu::base::canonical_json(v37::to_json(snaps.back().document.project)) !=
            kaiwu::base::canonical_json(*state_proj_j)) {
        return v37::Result<Json>::err("CORRUPT_INDEX");
    }

    Json identity = Json::object({
        {"kind", Json("kaiwu-recovery-v1")},
        {"backupSha256", Json(pin)},
        {"projectId", Json(project)},
        {"asOf", v37::to_json(at)},
    });

    Json::Array holds_j;
    for (const auto& h : media.holds) holds_j.push_back(v37::to_json(h));

    Json view = identity;
    view["revisions"] = Json(revisions);
    view["events"] = Json(events);
    view["incidents"] = Json(issues);
    view["knowledge"] = book;
    view["reconcile"] = Json(std::move(holds_j));
    view["mode"] = Json("read-only");
    view["release"] = Json(false);
    view["dispatch"] = Json(false);

    std::string bytes = kaiwu::base::dump_json(view);
    if (auto cl = scratch.close(); !cl) return v37::Result<Json>::err(cl.error());

    auto id_d = digest_json(identity);
    if (!id_d) return v37::Result<Json>::err(id_d.error());

    auto action = publish_index(run, out, id_d.value().value, bytes, interrupt);
    if (!action) return v37::Result<Json>::err(action.error());

    return v37::Result<Json>::ok(Json::object({
        {"mode", Json("read-only")},
        {"action", Json(action.value())},
        {"indexSha256", Json(sha256_hex(bytes))},
        {"restored", Json(pkg.restored)},
        {"backupSha256", Json(pin)},
        {"projectId", Json(project)},
        {"events", Json(static_cast<uint64_t>(events.size()))},
        {"revisions", Json(static_cast<uint64_t>(revisions.size()))},
        {"reconcile", Json(static_cast<uint64_t>(media.holds.size()))},
        {"release", Json(false)},
        {"dispatch", Json(false)},
    }));
}

} // namespace kaiwu::project::recovery
