#include "kernel/store.hpp"
#include "kernel/model.hpp"
#include "kernel/operators.hpp"

#include <algorithm>
#include <atomic>
#include <chrono>
#include <condition_variable>
#include <fstream>
#include <mutex>
#include <system_error>
#include <thread>

#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>

#include "base/crypto.hpp"
#include "base/fs_util.hpp"

namespace kaiwu::kernel {

using namespace kaiwu::contracts;
using kaiwu::base::Json;

namespace {

constexpr auto kWaitDuration = std::chrono::seconds(5);
constexpr auto kStaleDuration = std::chrono::seconds(30);
constexpr auto kRetryDuration = std::chrono::milliseconds(15);

KernelError io_error(const std::filesystem::path& path, std::string_view msg) {
    return KernelError("STORE_IO", kaiwu::base::path_to_utf8(path) + ": " + std::string(msg));
}

KernelError invalid_path(const std::filesystem::path& path, std::string_view expected) {
    return KernelError(
        "INVALID_STORE_PATH",
        "Expected a real " + std::string(expected) + " at " + kaiwu::base::path_to_utf8(path) + ".");
}

KernelError lock_timeout() {
    return KernelError(WRITE_LOCK_TIMEOUT, "Project revision storage is locked by another writer.");
}

KernelError css_mismatch(std::string_view msg) {
    return KernelError(SCOPED_CSS_DIGEST_MISMATCH, std::string(msg));
}

bool windows_busy_code(DWORD err) {
    return err == ERROR_ACCESS_DENIED || err == ERROR_SHARING_VIOLATION || err == ERROR_LOCK_VIOLATION;
}

bool transient_lock_win_error(DWORD err) {
    return err == ERROR_ALREADY_EXISTS || err == ERROR_FILE_EXISTS ||
           err == ERROR_DIR_NOT_EMPTY || err == ERROR_FILE_NOT_FOUND ||
           err == ERROR_PATH_NOT_FOUND || err == ERROR_BUSY ||
           windows_busy_code(err);
}

struct WinAttrs {
    bool exists = false;
    bool is_dir = false;
    bool is_reparse = false;
    FILETIME last_write{};
};

WinAttrs query_win_attrs(const std::filesystem::path& path) {
    WIN32_FILE_ATTRIBUTE_DATA data{};
    if (!GetFileAttributesExW(path.c_str(), GetFileExInfoStandard, &data)) {
        DWORD err = GetLastError();
        if (err == ERROR_FILE_NOT_FOUND || err == ERROR_PATH_NOT_FOUND) {
            return WinAttrs{};
        }
        throw io_error(path, "GetFileAttributesExW failed (" + std::to_string(err) + ")");
    }
    WinAttrs a;
    a.exists = true;
    a.is_dir = (data.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) != 0;
    a.is_reparse = (data.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) != 0;
    a.last_write = data.ftLastWriteTime;
    return a;
}

bool is_directory_real(const std::filesystem::path& path) {
    auto a = query_win_attrs(path);
    if (!a.exists) return false;
    if (a.is_dir && !a.is_reparse) return true;
    throw invalid_path(path, "directory");
}

void ensure_directory(const std::filesystem::path& path) {
    if (!is_directory_real(path)) {
        std::error_code ec;
        std::filesystem::create_directories(path, ec);
        if (ec) throw io_error(path, ec.message());
        if (!is_directory_real(path)) {
            throw invalid_path(path, "directory");
        }
    }
}

std::optional<std::vector<uint8_t>> read_file_real(const std::filesystem::path& path) {
    auto a = query_win_attrs(path);
    if (!a.exists) return std::nullopt;
    if (a.is_dir || a.is_reparse) {
        throw invalid_path(path, "file");
    }
    std::string err;
    auto bytes = kaiwu::base::read_file_bytes(path, &err);
    if (!bytes.has_value()) {
        throw io_error(path, err.empty() ? "read failed" : err);
    }
    return bytes;
}

std::optional<Json> read_json_file(const std::filesystem::path& path) {
    auto bytes = read_file_real(path);
    if (!bytes.has_value()) return std::nullopt;
    std::string_view text(reinterpret_cast<const char*>(bytes->data()), bytes->size());
    try {
        return parse_canonical_json(text);
    } catch (const std::exception& e) {
        throw KernelError("CORRUPT_STORE_JSON", kaiwu::base::path_to_utf8(path) + ": " + e.what());
    }
}

bool rename_with_retry(const std::filesystem::path& from, const std::filesystem::path& to, DWORD& err_out) {
    for (int attempt = 0; attempt < 6; ++attempt) {
        if (MoveFileExW(from.c_str(), to.c_str(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
            err_out = 0;
            return true;
        }
        err_out = GetLastError();
        if (attempt < 5 && windows_busy_code(err_out)) {
            std::this_thread::sleep_for(std::chrono::milliseconds(5 << attempt));
            continue;
        }
        return false;
    }
    return false;
}

void atomic_write_bytes(const std::filesystem::path& path, const uint8_t* bytes, size_t len) {
    auto filename = path.filename();
    if (filename.empty()) throw invalid_path(path, "file");
    auto temp = path.parent_path() /
                kaiwu::base::path_from_utf8(
                    kaiwu::base::path_to_utf8(filename) + "." + kaiwu::base::uuid_v4() + ".tmp");

    HANDLE h = CreateFileW(
        temp.c_str(),
        GENERIC_WRITE,
        0,
        nullptr,
        CREATE_NEW,
        FILE_ATTRIBUTE_NORMAL,
        nullptr);
    if (h == INVALID_HANDLE_VALUE) {
        throw io_error(temp, "CreateFileW failed (" + std::to_string(GetLastError()) + ")");
    }
    bool ok = true;
    DWORD last_err = 0;
    size_t written_total = 0;
    while (written_total < len) {
        DWORD chunk = static_cast<DWORD>(std::min<size_t>(len - written_total, 1u << 20));
        DWORD written = 0;
        if (!WriteFile(h, bytes + written_total, chunk, &written, nullptr)) {
            ok = false;
            last_err = GetLastError();
            break;
        }
        written_total += written;
    }
    if (ok && !FlushFileBuffers(h)) {
        ok = false;
        last_err = GetLastError();
    }
    CloseHandle(h);
    if (ok) {
        ok = rename_with_retry(temp, path, last_err);
    }
    if (!ok) {
        DeleteFileW(temp.c_str());
        throw io_error(path, "atomic write failed (" + std::to_string(last_err) + ")");
    }
}

void write_json_file(const std::filesystem::path& path, const Json& value) {
    std::string text = kaiwu::base::dump_json(value);
    atomic_write_bytes(
        path,
        reinterpret_cast<const uint8_t*>(text.data()),
        text.size());
}

int64_t filetime_to_100ns(FILETIME ft) {
    ULARGE_INTEGER uli;
    uli.LowPart = ft.dwLowDateTime;
    uli.HighPart = ft.dwHighDateTime;
    return static_cast<int64_t>(uli.QuadPart);
}

bool is_stale_filetime(FILETIME ft) {
    FILETIME now_ft{};
    GetSystemTimeAsFileTime(&now_ft);
    int64_t diff = filetime_to_100ns(now_ft) - filetime_to_100ns(ft);
    constexpr int64_t kStale100ns = 30LL * 10'000'000LL;
    return diff > kStale100ns;
}

bool is_owner_marker(std::string_view name) {
    constexpr std::string_view kPre = ".write-lock-";
    constexpr std::string_view kSuf = ".owner";
    if (name.size() <= kPre.size() + kSuf.size()) return false;
    if (name.substr(0, kPre.size()) != kPre) return false;
    if (name.substr(name.size() - kSuf.size()) != kSuf) return false;
    std::string_view mid = name.substr(kPre.size(), name.size() - kPre.size() - kSuf.size());
    for (unsigned char c : mid) {
        if (!std::isalnum(c) && c != '_' && c != '-') return false;
    }
    return true;
}

void remove_empty_lock(const std::filesystem::path& dir) {
    RemoveDirectoryW(dir.c_str());
}

void clear_stale_lock(const std::filesystem::path& lock, const WinAttrs& lock_attrs) {
    if (!is_stale_filetime(lock_attrs.last_write)) return;
    std::error_code ec;
    std::vector<std::filesystem::directory_entry> entries;
    for (const auto& entry : std::filesystem::directory_iterator(lock, ec)) {
        entries.push_back(entry);
        if (entries.size() > 1) break;
    }
    if (ec) return;
    if (entries.empty()) {
        remove_empty_lock(lock);
        return;
    }
    if (entries.size() > 1) return;
    auto fname = kaiwu::base::path_to_utf8(entries[0].path().filename());
    if (!is_owner_marker(fname)) return;
    auto owner_path = entries[0].path();
    WinAttrs oa;
    try {
        oa = query_win_attrs(owner_path);
    } catch (...) {
        return;
    }
    if (oa.exists && !oa.is_dir && !oa.is_reparse && is_stale_filetime(oa.last_write)) {
        if (DeleteFileW(owner_path.c_str())) {
            remove_empty_lock(lock);
        }
    }
}

void touch_file_mtime(const std::filesystem::path& path) {
    HANDLE h = CreateFileW(
        path.c_str(),
        FILE_WRITE_ATTRIBUTES,
        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
        nullptr,
        OPEN_EXISTING,
        FILE_ATTRIBUTE_NORMAL,
        nullptr);
    if (h == INVALID_HANDLE_VALUE) return;
    FILETIME now_ft{};
    GetSystemTimeAsFileTime(&now_ft);
    SetFileTime(h, nullptr, nullptr, &now_ft);
    CloseHandle(h);
}

void validate_contract_for_store(const EUContractGraph& contract) {
    if (contract.revision.empty() || contract.title.empty()) {
        throw KernelError("SCHEMA_INVALID", "Revision and title are required.");
    }
    auto errors = contract.validate();
    if (!errors.empty()) {
        Json::Array arr;
        for (const auto& e : errors) arr.emplace_back(e);
        throw KernelError("SCHEMA_INVALID", "Invalid EU contract graph.")
            .with_details(Json(std::move(arr)));
    }
}

std::filesystem::path revision_path(const std::filesystem::path& project, std::string_view revision) {
    return project / L"revisions" /
           kaiwu::base::path_from_utf8(sha256_hex(revision) + ".json");
}

std::filesystem::path witness_path(const std::filesystem::path& project, std::string_view hash) {
    return project / L"revisions" /
           kaiwu::base::path_from_utf8("witness-" + sha256_hex(hash) + ".json");
}

std::filesystem::path observation_path(const std::filesystem::path& project, std::string_view hash) {
    auto hex = detail::digest_hex(hash);
    if (!hex.has_value()) {
        throw KernelError("INVALID_OBSERVATION_HASH", "Expected an observation SHA-256 digest.");
    }
    return project / L"observations" /
           kaiwu::base::path_from_utf8("obs-" + std::string(*hex) + ".json");
}

Json index_to_json(const detail::StoreIndex& idx) {
    Json obj = to_json(idx.summary);
    obj["contractHash"] = idx.contract_hash;
    obj["witnessHash"] = idx.witness_hash.has_value() ? Json(*idx.witness_hash) : Json::null();
    if (idx.witness_invalidation_reason.has_value()) {
        obj["witnessInvalidationReason"] = *idx.witness_invalidation_reason;
    }
    if (idx.visual_review.has_value()) {
        obj["visualReview"] = kaiwu::contracts::to_json(*idx.visual_review);
    }
    return obj;
}

detail::StoreIndex index_from_json(const Json& j) {
    if (!j.is_object()) throw KernelError("CORRUPT_INDEX", "Index must be an object.");
    detail::StoreIndex idx;
    idx.summary = project_summary_from_json(j);
    const auto* ch = j.get("contractHash");
    if (!ch || !ch->is_string()) throw KernelError("CORRUPT_INDEX", "Missing contractHash.");
    idx.contract_hash = ch->as_string();
    const auto* wh = j.get("witnessHash");
    if (!wh) throw KernelError("CORRUPT_INDEX", "Missing witnessHash.");
    if (wh->is_string()) {
        idx.witness_hash = wh->as_string();
    } else if (!wh->is_null()) {
        throw KernelError("CORRUPT_INDEX", "Invalid witnessHash.");
    }
    if (const auto* wir = j.get("witnessInvalidationReason"); wir && !wir->is_null()) {
        if (!wir->is_string()) throw KernelError("CORRUPT_INDEX", "Invalid witnessInvalidationReason.");
        idx.witness_invalidation_reason = wir->as_string();
    }
    if (const auto* vr = j.get("visualReview"); vr && !vr->is_null()) {
        idx.visual_review = kaiwu::contracts::from_json<VisualReviewRecord>(*vr);
    }
    return idx;
}

std::optional<detail::StoreIndex> read_index(const std::filesystem::path& project, std::string_view id) {
    if (!is_directory_real(project)) return std::nullopt;
    auto raw = read_json_file(project / L"index.json");
    if (!raw.has_value()) return std::nullopt;
    detail::StoreIndex idx;
    try {
        idx = index_from_json(*raw);
    } catch (const KernelError&) {
        throw;
    } catch (const std::exception& e) {
        throw KernelError("CORRUPT_INDEX", e.what());
    }
    const auto& s = idx.summary;
    if (s.project_id != id || s.title.empty() || s.revision.empty() || s.updated_at.empty() ||
        !detail::digest_hex(idx.contract_hash).has_value() ||
        (idx.witness_hash.has_value() && !detail::digest_hex(*idx.witness_hash).has_value()) ||
        (s.content_digest.has_value() && !detail::digest_hex(*s.content_digest).has_value())) {
        throw KernelError("CORRUPT_INDEX", "Invalid index for " + std::string(id) + ".");
    }
    return idx;
}

bool bound_witness(
    const ScopedProofWitness& witness,
    const EUContractGraph& contract,
    std::string_view contract_hash) {
    Json::Array assump_arr;
    for (const auto& a : contract.assumptions) assump_arr.push_back(kaiwu::contracts::to_json(a));
    std::string assump_rev = hash_canonical_value(Json(std::move(assump_arr)));
    if (witness.project_id != contract.project_id ||
        witness.snapshot_revision != contract.revision ||
        witness.contract_hash != contract_hash ||
        witness.assumption_rev != assump_rev) {
        return false;
    }
    if (witness.schema_version == SchemaVersion::V35) return true;
    return witness.visual_contract_hash.has_value() &&
           *witness.visual_contract_hash == visual_contract_hash(contract);
}

LatestRevision read_latest(const std::filesystem::path& project, const detail::StoreIndex& index) {
    auto corrupt = [&]() {
        return KernelError(
            "CORRUPT_INDEX",
            "Index and snapshot differ for " + index.summary.project_id + ".");
    };
    if (!is_directory_real(project / L"revisions")) throw corrupt();
    auto raw = read_json_file(revision_path(project, index.summary.revision));
    if (!raw.has_value() || !raw->is_object() || !raw->contains("contract")) throw corrupt();
    if (hash_canonical_value(raw->at("contract")) != index.contract_hash) throw corrupt();
    EUContractGraph contract;
    try {
        contract = kaiwu::contracts::from_json<EUContractGraph>(raw->at("contract"));
    } catch (...) {
        throw corrupt();
    }
    if (contract.project_id != index.summary.project_id ||
        contract.revision != index.summary.revision ||
        !contract.validate().empty()) {
        throw corrupt();
    }
    const VisualReviewRecord* review =
        index.visual_review.has_value() ? &(*index.visual_review) : nullptr;
    if (review && review->visual_contract_hash != visual_contract_hash(contract)) {
        throw KernelError(
            "CORRUPT_INDEX",
            "The visual review is not scoped to the saved visual contract.");
    }

    std::optional<ScopedProofWitness> witness;
    if (index.witness_hash.has_value()) {
        auto corrupt_w = [&]() {
            return KernelError(
                "CORRUPT_WITNESS",
                "Witness is not bound to " + index.summary.project_id +
                    " at " + index.summary.revision + ".");
        };
        auto wraw = read_json_file(witness_path(project, *index.witness_hash));
        if (!wraw.has_value() || hash_canonical_value(*wraw) != *index.witness_hash) {
            throw corrupt_w();
        }
        ScopedProofWitness w;
        try {
            w = kaiwu::contracts::from_json<ScopedProofWitness>(*wraw);
        } catch (...) {
            throw corrupt_w();
        }
        if (!bound_witness(w, contract, index.contract_hash)) throw corrupt_w();
        if (review &&
            (review->artifact_hash != w.artifact_hash ||
             w.visual_review.ptr() == nullptr ||
             *w.visual_review.ptr() != *review)) {
            throw corrupt_w();
        }
        witness = std::move(w);
    }

    return LatestRevision{
        std::move(contract),
        std::move(witness),
        index.visual_review,
    };
}

void write_index(const RevisionWriteGuard& guard, const detail::StoreIndex& index) {
    guard.ensure_owned();
    write_json_file(guard.project() / L"index.json", index_to_json(index));
}

void clear_witness(detail::StoreIndex& index) {
    index.witness_hash = std::nullopt;
    index.summary.admission = AdmissionStatus::Blocked;
    index.summary.engineering = EngineeringVerdict::Unknown;
    index.summary.visual = VisualReviewStatus::Pending;
    index.summary.permissions = detail::blocked_permissions();
}

void write_witness_file(
    const RevisionWriteGuard& guard,
    detail::StoreIndex& index,
    const ScopedProofWitness& witness) {
    Json wj = kaiwu::contracts::to_json(witness);
    std::string hash = hash_canonical_value(wj);
    auto path = witness_path(guard.project(), hash);
    if (auto existing = read_json_file(path); existing.has_value()) {
        if (hash_canonical_value(*existing) != hash) {
            throw KernelError("CORRUPT_WITNESS", "The witness does not match its content address.");
        }
    } else {
        guard.ensure_owned();
        write_json_file(path, wj);
    }
    index.witness_hash = std::move(hash);
    index.witness_invalidation_reason = std::nullopt;
    index.summary.admission = witness.admission;
    index.summary.engineering = witness.engineering.value_or(EngineeringVerdict::Unknown);
    index.summary.visual = witness.visual.value_or(VisualReviewStatus::Pending);
    index.summary.permissions = witness.permissions.value_or(detail::blocked_permissions());
    index.summary.policy_id = witness.policy_id.value_or(PolicyId::StandardV36);
}

} // namespace

// ===================== RevisionWriteGuard =====================

struct RevisionWriteGuard::Impl {
    std::filesystem::path project;
    std::filesystem::path lock_dir;
    std::string marker;
    std::mutex mu;
    std::condition_variable cv;
    bool stop = false;
    std::thread heartbeat;

    ~Impl() {
        {
            std::lock_guard<std::mutex> lk(mu);
            stop = true;
        }
        cv.notify_all();
        if (heartbeat.joinable()) {
            heartbeat.join();
        }
        release_owner();
    }

    void release_owner() {
        if (lock_dir.empty() || marker.empty()) return;
        auto mpath = lock_dir / kaiwu::base::path_from_utf8(marker);
        if (DeleteFileW(mpath.c_str())) {
            remove_empty_lock(lock_dir);
        }
    }
};

RevisionWriteGuard::RevisionWriteGuard(std::unique_ptr<Impl> impl) : impl_(std::move(impl)) {}
RevisionWriteGuard::~RevisionWriteGuard() = default;
RevisionWriteGuard::RevisionWriteGuard(RevisionWriteGuard&&) noexcept = default;
RevisionWriteGuard& RevisionWriteGuard::operator=(RevisionWriteGuard&&) noexcept = default;

const std::filesystem::path& RevisionWriteGuard::project() const noexcept {
    return impl_->project;
}

void RevisionWriteGuard::ensure_owned() const {
    auto mpath = impl_->lock_dir / kaiwu::base::path_from_utf8(impl_->marker);
    auto a = query_win_attrs(mpath);
    if (a.exists && !a.is_dir && !a.is_reparse) {
        return;
    }
    throw lock_timeout();
}

RevisionWriteGuard RevisionWriteGuard::acquire(std::filesystem::path project) {
    ensure_directory(project);
    auto lock = project / L".write-lock";
    std::string pending_name = ".write-lock-" + kaiwu::base::uuid_v4();
    auto pending = project / kaiwu::base::path_from_utf8(pending_name);
    if (!CreateDirectoryW(pending.c_str(), nullptr)) {
        throw io_error(pending, "CreateDirectoryW failed (" + std::to_string(GetLastError()) + ")");
    }
    auto impl = std::make_unique<Impl>();
    impl->project = std::move(project);
    impl->lock_dir = pending;
    impl->marker = pending_name + ".owner";

    auto marker_path = pending / kaiwu::base::path_from_utf8(impl->marker);
    HANDLE h = CreateFileW(
        marker_path.c_str(),
        GENERIC_WRITE,
        0,
        nullptr,
        CREATE_NEW,
        FILE_ATTRIBUTE_NORMAL,
        nullptr);
    if (h == INVALID_HANDLE_VALUE) {
        DWORD err = GetLastError();
        remove_empty_lock(pending);
        throw io_error(pending, "CreateFileW marker failed (" + std::to_string(err) + ")");
    }
    CloseHandle(h);

    auto deadline = std::chrono::steady_clock::now() + kWaitDuration;
    for (;;) {
        WIN32_FILE_ATTRIBUTE_DATA data{};
        if (GetFileAttributesExW(lock.c_str(), GetFileExInfoStandard, &data)) {
            WinAttrs a;
            a.exists = true;
            a.is_dir = (data.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) != 0;
            a.is_reparse = (data.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) != 0;
            a.last_write = data.ftLastWriteTime;
            if (a.is_dir && !a.is_reparse) {
                clear_stale_lock(lock, a);
            } else {
                throw invalid_path(lock, "directory");
            }
        } else {
            DWORD err = GetLastError();
            if (err == ERROR_FILE_NOT_FOUND || err == ERROR_PATH_NOT_FOUND) {
                if (MoveFileW(impl->lock_dir.c_str(), lock.c_str())) {
                    impl->lock_dir = lock;
                    break;
                }
                DWORD rerr = GetLastError();
                if (!transient_lock_win_error(rerr)) {
                    throw io_error(lock, "MoveFileW lock failed (" + std::to_string(rerr) + ")");
                }
            } else if (!windows_busy_code(err)) {
                throw io_error(lock, "GetFileAttributesExW failed (" + std::to_string(err) + ")");
            }
        }
        if (std::chrono::steady_clock::now() >= deadline) {
            throw lock_timeout();
        }
        std::this_thread::sleep_for(kRetryDuration);
    }

    auto hb_path = impl->lock_dir / kaiwu::base::path_from_utf8(impl->marker);
    Impl* raw_impl = impl.get();
    impl->heartbeat = std::thread([raw_impl, hb_path]() {
        std::unique_lock<std::mutex> lk(raw_impl->mu);
        while (!raw_impl->cv.wait_for(lk, kStaleDuration / 3, [&]() { return raw_impl->stop; })) {
            lk.unlock();
            DWORD attrs = GetFileAttributesW(hb_path.c_str());
            if (attrs == INVALID_FILE_ATTRIBUTES) {
                return;
            }
            touch_file_mtime(hb_path);
            lk.lock();
        }
    });
    return RevisionWriteGuard(std::move(impl));
}

// ===================== JSON helpers =====================

Json to_json(const ProjectSummary& v) {
    Json::Array domains;
    for (DomainId d : v.active_domains) domains.push_back(kaiwu::contracts::to_json(d));
    Json obj = Json::object({
        {"projectId", v.project_id},
        {"title", v.title},
        {"revision", v.revision},
        {"primaryBranch", kaiwu::contracts::to_json(v.primary_branch)},
        {"activeDomains", Json(std::move(domains))},
        {"admission", kaiwu::contracts::to_json(v.admission)},
        {"openAssumptions", v.open_assumptions},
        {"updatedAt", v.updated_at},
        {"engineering", kaiwu::contracts::to_json(v.engineering)},
        {"visual", kaiwu::contracts::to_json(v.visual)},
        {"permissions", kaiwu::contracts::to_json(v.permissions)},
        {"policyId", kaiwu::contracts::to_json(v.policy_id)},
    });
    if (v.content_digest.has_value()) {
        obj["contentDigest"] = *v.content_digest;
    }
    return obj;
}

ProjectSummary project_summary_from_json(const Json& j) {
    if (!j.is_object()) throw KernelError("CORRUPT_INDEX", "ProjectSummary must be an object.");
    ProjectSummary s;
    s.project_id = j.at("projectId").as_string();
    s.title = j.at("title").as_string();
    s.revision = j.at("revision").as_string();
    s.primary_branch = kaiwu::contracts::from_json<BranchId>(j.at("primaryBranch"));
    for (const auto& d : j.at("activeDomains").as_array()) {
        s.active_domains.push_back(kaiwu::contracts::from_json<DomainId>(d));
    }
    s.admission = kaiwu::contracts::from_json<AdmissionStatus>(j.at("admission"));
    s.open_assumptions = j.at("openAssumptions").as_uint64();
    s.updated_at = j.at("updatedAt").as_string();
    if (const auto* cd = j.get("contentDigest"); cd && !cd->is_null()) {
        s.content_digest = cd->as_string();
    }
    if (const auto* eng = j.get("engineering"); eng && !eng->is_null()) {
        s.engineering = kaiwu::contracts::from_json<EngineeringVerdict>(*eng);
    } else {
        s.engineering = EngineeringVerdict::Unknown;
    }
    if (const auto* vis = j.get("visual"); vis && !vis->is_null()) {
        s.visual = kaiwu::contracts::from_json<VisualReviewStatus>(*vis);
    } else {
        s.visual = VisualReviewStatus::Pending;
    }
    if (const auto* p = j.get("permissions"); p && !p->is_null()) {
        s.permissions = kaiwu::contracts::from_json<KaiwuPermissions>(*p);
    } else {
        s.permissions = detail::blocked_permissions();
    }
    if (const auto* pid = j.get("policyId"); pid && !pid->is_null()) {
        s.policy_id = kaiwu::contracts::from_json<PolicyId>(*pid);
    } else {
        s.policy_id = PolicyId::StandardV36;
    }
    return s;
}

Json to_json(const LatestRevision& v) {
    Json obj = Json::object({
        {"contract", kaiwu::contracts::to_json(v.contract)},
        {"witness", v.witness.has_value() ? kaiwu::contracts::to_json(*v.witness) : Json::null()},
    });
    if (v.visual_review.has_value()) {
        obj["visualReview"] = kaiwu::contracts::to_json(*v.visual_review);
    }
    return obj;
}

LatestRevision latest_revision_from_json(const Json& j) {
    if (!j.is_object()) throw KernelError("SCHEMA_INVALID", "LatestRevision must be an object.");
    LatestRevision out;
    out.contract = kaiwu::contracts::from_json<EUContractGraph>(j.at("contract"));
    if (const auto* w = j.get("witness"); w && !w->is_null()) {
        out.witness = kaiwu::contracts::from_json<ScopedProofWitness>(*w);
    }
    if (const auto* vr = j.get("visualReview"); vr && !vr->is_null()) {
        out.visual_review = kaiwu::contracts::from_json<VisualReviewRecord>(*vr);
    }
    return out;
}

Json to_json(const SavedObservation& v) {
    return Json::object({
        {"observationHash", v.observation_hash},
        {"path", kaiwu::base::path_to_utf8(v.path)},
    });
}

// ===================== detail store helpers =====================

namespace detail {

std::optional<RuntimeObservation> read_observation_from_project(
    const std::filesystem::path& project,
    std::string_view hash) {
    if (!is_directory_real(project / L"observations")) return std::nullopt;
    auto raw = read_json_file(observation_path(project, hash));
    if (!raw.has_value()) return std::nullopt;
    auto obs_h = raw->get("observationHash") ? raw->get("observationHash")->try_string() : std::nullopt;
    if (!obs_h.has_value() || *obs_h != hash ||
        compute_observation_core_hash_value(*raw) != hash) {
        throw KernelError(
            "CORRUPT_OBSERVATION",
            "Stored observation does not match its content address.");
    }
    try {
        return kaiwu::contracts::from_json<RuntimeObservation>(*raw);
    } catch (const std::exception& e) {
        throw KernelError("CORRUPT_OBSERVATION", e.what());
    }
}

void publish_witness(
    const RevisionWriteGuard& guard,
    StoreIndex index,
    const ScopedProofWitness& witness,
    std::optional<VisualReviewRecord> review,
    std::string_view updated_at) {
    write_witness_file(guard, index, witness);
    index.visual_review = std::move(review);
    index.summary.updated_at = std::string(updated_at);
    write_index(guard, index);
}

void publish_contract(
    const RevisionWriteGuard& guard,
    const EUContractGraph& contract,
    const StoreIndex* previous,
    const ScopedProofWitness* witness,
    std::optional<VisualReviewRecord> review,
    std::string_view updated_at) {
    const auto& project = guard.project();
    ensure_directory(project / L"revisions");
    auto target = revision_path(project, contract.revision);
    Json snapshot = Json::object({
        {"contract", kaiwu::contracts::to_json(contract)},
        {"baseRevision", previous ? Json(previous->summary.revision) : Json::null()},
    });
    if (auto stored = read_json_file(target); stored.has_value()) {
        if (hash_canonical_value(*stored) != hash_canonical_value(snapshot)) {
            throw KernelError(
                REVISION_CONFLICT,
                "Revision " + contract.revision + " already identifies another snapshot.");
        }
    } else {
        guard.ensure_owned();
        write_json_file(target, snapshot);
    }

    uint64_t open_assumptions = 0;
    for (const auto& item : contract.assumptions) {
        if (!confirmed_at_revision(item, contract.revision)) ++open_assumptions;
    }

    StoreIndex index;
    index.summary.project_id = contract.project_id;
    index.summary.title = contract.title;
    index.summary.revision = contract.revision;
    index.summary.primary_branch = contract.primary_branch;
    index.summary.active_domains = contract.active_domains;
    index.summary.admission = AdmissionStatus::Blocked;
    index.summary.updated_at = std::string(updated_at);
    index.summary.engineering = EngineeringVerdict::Unknown;
    index.summary.visual = VisualReviewStatus::Pending;
    index.summary.permissions = blocked_permissions();
    index.summary.open_assumptions = open_assumptions;
    if (previous) {
        index.summary.content_digest = previous->summary.content_digest;
        index.summary.policy_id = previous->summary.policy_id;
    } else {
        index.summary.policy_id = PolicyId::StandardV36;
    }
    index.contract_hash = hash_canonical(contract);
    index.witness_hash = std::nullopt;
    index.witness_invalidation_reason = std::nullopt;
    index.visual_review = std::move(review);

    if (witness) {
        write_witness_file(guard, index, *witness);
    }
    if (index.visual_review.has_value()) {
        index.summary.visual = index.visual_review->status;
    }
    write_index(guard, index);
}

} // namespace detail

// ===================== RevisionStore =====================

std::filesystem::path RevisionStore::project_path(std::string_view project_id) const {
    if (!is_valid_project_id(project_id)) {
        throw KernelError("INVALID_PROJECT_ID", "Invalid project ID.");
    }
    return root_ / kaiwu::base::path_from_utf8(project_id);
}

std::filesystem::path RevisionStore::scoped_css_path(std::string_view digest) const {
    auto hex = detail::digest_hex(digest);
    if (!hex.has_value()) {
        throw css_mismatch("Expected a scoped CSS SHA-256 digest.");
    }
    return root_ / L".scoped-css" / kaiwu::base::path_from_utf8(std::string(*hex) + ".css");
}

RevisionWriteGuard RevisionStore::lock_project(std::string_view project_id) const {
    auto path = project_path(project_id);
    ensure_directory(root_);
    return RevisionWriteGuard::acquire(std::move(path));
}

std::vector<ProjectSummary> RevisionStore::list_summaries() const {
    if (!is_directory_real(root_)) return {};
    std::vector<std::string> ids;
    std::error_code ec;
    for (const auto& entry : std::filesystem::directory_iterator(root_, ec)) {
        std::error_code fec;
        if (entry.is_directory(fec)) {
            std::string id = kaiwu::base::path_to_utf8(entry.path().filename());
            if (is_valid_project_id(id)) {
                ids.push_back(std::move(id));
            }
        }
    }
    if (ec) throw io_error(root_, ec.message());
    std::sort(ids.begin(), ids.end());

    std::vector<ProjectSummary> out;
    for (auto& id : ids) {
        try {
            if (auto idx = read_index(root_ / kaiwu::base::path_from_utf8(id), id); idx.has_value()) {
                out.push_back(std::move(idx->summary));
            }
        } catch (...) {
            ProjectSummary broken;
            broken.project_id = id;
            broken.title = "项目索引损坏";
            broken.revision = "unavailable";
            broken.primary_branch = BranchId::AppWorkbench;
            broken.admission = AdmissionStatus::Blocked;
            broken.open_assumptions = 0;
            broken.updated_at = "1970-01-01T00:00:00.000Z";
            broken.engineering = EngineeringVerdict::Unknown;
            broken.visual = VisualReviewStatus::Pending;
            broken.permissions = detail::blocked_permissions();
            broken.policy_id = PolicyId::StandardV36;
            out.push_back(std::move(broken));
        }
    }
    return out;
}

std::optional<LatestRevision> RevisionStore::get_latest(std::string_view project_id) const {
    auto project = project_path(project_id);
    if (!is_directory_real(root_)) return std::nullopt;
    auto idx = read_index(project, project_id);
    if (!idx.has_value()) return std::nullopt;
    return read_latest(project, *idx);
}

std::string RevisionStore::save_contract_atomic(
    const EUContractGraph& contract,
    std::optional<std::string_view> expected_base) const {
    validate_contract_for_store(contract);
    auto guard = lock_project(contract.project_id);
    auto index = read_index(guard.project(), contract.project_id);
    std::optional<std::string_view> actual_base =
        index.has_value() ? std::optional<std::string_view>(index->summary.revision) : std::nullopt;
    if (actual_base != expected_base) {
        throw KernelError(
            REVISION_CONFLICT,
            "Expected revision " + std::string(expected_base.value_or("(new project)")) +
                " for " + contract.project_id + ".");
    }
    std::string hash = hash_canonical(contract);
    if (index.has_value() && index->summary.revision == contract.revision &&
        index->contract_hash == hash) {
        return contract.revision;
    }
    (void)read_contract_scoped_css(contract);
    detail::publish_contract(
        guard,
        contract,
        index.has_value() ? &(*index) : nullptr,
        nullptr,
        std::nullopt,
        detail::now_iso8601());
    return contract.revision;
}

EUContractGraph RevisionStore::save_patch_atomic(const PatchOutput& patch) const {
    const auto& next_in = patch.next_contract;
    auto cur = current(next_in.project_id, patch.delta_ledger.base_revision);
    if (cur.index.contract_hash != patch.base_contract_hash ||
        next_in.revision != patch.delta_ledger.next_revision) {
        throw KernelError(
            REVISION_CONFLICT,
            "The patch does not identify the saved base and its derived revision.");
    }
    EUContractGraph next = next_in;
    auto baseline = read_contract_scoped_css(cur.latest.contract);
    if (patch.scoped_patch_css.has_value() && patch.scoped_patch_digest.has_value() &&
        hash_canonical_value(Json(*patch.scoped_patch_css)) == *patch.scoped_patch_digest) {
        std::string css = baseline.has_value()
                              ? (*baseline + "\n" + *patch.scoped_patch_css)
                              : *patch.scoped_patch_css;
        bind_scoped_css(next, css);
    } else if (!patch.scoped_patch_css.has_value() && !patch.scoped_patch_digest.has_value()) {
        // nothing
    } else {
        throw css_mismatch("The scoped CSS fragment does not match its digest.");
    }
    validate_contract_for_store(next);
    if (next != cur.latest.contract) {
        detail::publish_contract(
            cur.guard, next, &cur.index, nullptr, std::nullopt, detail::now_iso8601());
    }
    return next;
}

void RevisionStore::save_witness_atomic(const ScopedProofWitness& witness) const {
    auto cur = current(witness.project_id, witness.snapshot_revision);
    if (!bound_witness(witness, cur.latest.contract, cur.index.contract_hash)) {
        throw KernelError(
            REVISION_CONFLICT,
            "Witness assumption revision or contract scope is stale.");
    }
    std::string_view visual_hash =
        witness.visual_contract_hash.has_value() ? std::string_view(*witness.visual_contract_hash)
                                                 : std::string_view{};
    const VisualReviewRecord* keep = detail::matching_review(
        cur.index.visual_review.has_value() ? &(*cur.index.visual_review) : nullptr,
        witness.artifact_hash,
        visual_hash);
    if (keep) {
        bool mismatch =
            witness.visual_review.ptr() == nullptr ||
            *witness.visual_review.ptr() != *keep ||
            witness.visual != keep->status ||
            (keep->status == VisualReviewStatus::Rejected &&
             witness.permissions.has_value() && witness.permissions->production_export);
        if (mismatch) {
            throw KernelError(
                VISUAL_REVIEW_SCOPE_MISMATCH,
                "The witness does not carry the current visual review.");
        }
    }
    const VisualReviewRecord* matched = detail::matching_review(
        witness.visual_review.ptr(), witness.artifact_hash, visual_hash);
    std::optional<VisualReviewRecord> review =
        matched ? std::optional<VisualReviewRecord>(*matched) : std::nullopt;
    detail::publish_witness(
        cur.guard, std::move(cur.index), witness, std::move(review), detail::now_iso8601());
}

SavedObservation RevisionStore::save_observation_atomic(
    std::string_view project_id,
    const RuntimeObservation& observation) const {
    std::string hash = compute_observation_core_hash_value(kaiwu::contracts::to_json(observation));
    if (!observation.observation_hash.is_absent()) {
        const std::string* supplied = observation.observation_hash.ptr();
        if (!supplied || *supplied != hash) {
            throw KernelError(
                "OBSERVATION_HASH_MISMATCH",
                "The supplied observation hash does not match its measurements.");
        }
    }
    RuntimeObservation snapshot = observation;
    snapshot.observation_hash = OptionalNullable<std::string>::present(hash);
    auto guard = lock_project(project_id);
    ensure_directory(guard.project() / L"observations");
    auto path = observation_path(guard.project(), hash);
    auto saved = detail::read_observation_from_project(guard.project(), hash);
    if (saved.has_value()) {
        if (hash_canonical(*saved) != hash_canonical(snapshot)) {
            throw KernelError(
                "OBSERVATION_CONFLICT",
                "The observation address already contains a different attestation.");
        }
    } else {
        guard.ensure_owned();
        write_json_file(path, kaiwu::contracts::to_json(snapshot));
    }
    return SavedObservation{std::move(hash), std::move(path)};
}

std::optional<RuntimeObservation> RevisionStore::read_observation_by_hash(
    std::string_view project_id,
    std::string_view observation_hash) const {
    auto project = project_path(project_id);
    (void)observation_path(project, observation_hash);
    if (!is_directory_real(root_) || !is_directory_real(project)) return std::nullopt;
    return detail::read_observation_from_project(project, observation_hash);
}

void RevisionStore::save_content_digest(std::string_view project_id, std::string_view digest) const {
    if (!detail::digest_hex(digest).has_value()) {
        throw KernelError("INVALID_CONTENT_DIGEST", "Expected a SHA-256 content digest.");
    }
    auto guard = lock_project(project_id);
    auto idx = read_index(guard.project(), project_id);
    if (!idx.has_value()) {
        throw KernelError("PROJECT_NOT_FOUND", "Save the project before its content digest.");
    }
    if (!idx->summary.content_digest.has_value() || *idx->summary.content_digest != digest) {
        idx->summary.content_digest = std::string(digest);
        write_index(guard, *idx);
    }
}

void RevisionStore::invalidate_witness_atomic(
    std::string_view project_id,
    std::string_view reason) const {
    auto project = project_path(project_id);
    if (!is_directory_real(root_) || !is_directory_real(project)) return;
    auto guard = lock_project(project_id);
    if (auto idx = read_index(guard.project(), project_id); idx.has_value()) {
        clear_witness(*idx);
        idx->visual_review = std::nullopt;
        idx->witness_invalidation_reason = std::string(reason);
        idx->summary.updated_at = detail::now_iso8601();
        write_index(guard, *idx);
    }
}

std::string RevisionStore::write_scoped_css(std::string_view css) const {
    std::string digest = hash_canonical_value(Json(std::string(css)));
    ensure_directory(root_);
    auto path = scoped_css_path(digest);
    ensure_directory(root_ / L".scoped-css");
    if (!read_scoped_css(digest).has_value()) {
        atomic_write_bytes(
            path,
            reinterpret_cast<const uint8_t*>(css.data()),
            css.size());
    }
    return digest;
}

std::optional<std::string> RevisionStore::read_scoped_css(std::string_view digest) const {
    auto path = scoped_css_path(digest);
    if (!is_directory_real(root_) || !is_directory_real(root_ / L".scoped-css")) {
        return std::nullopt;
    }
    auto bytes = read_file_real(path);
    if (!bytes.has_value()) return std::nullopt;
    std::string css(reinterpret_cast<const char*>(bytes->data()), bytes->size());
    if (hash_canonical_value(Json(css)) != digest) {
        throw css_mismatch("Stored scoped CSS does not match its contract evidence.");
    }
    return css;
}

std::optional<std::string> RevisionStore::read_contract_scoped_css(
    const EUContractGraph& contract) const {
    auto it = contract.atoms.evidence.find(std::string(SCOPED_CSS_EVIDENCE_ID));
    if (it == contract.atoms.evidence.end() || it->second.source_ref != SCOPED_CSS_SOURCE_REF) {
        return std::nullopt;
    }
    auto css = read_scoped_css(it->second.digest);
    if (!css.has_value()) {
        throw css_mismatch("The contract references a missing scoped CSS sidecar.");
    }
    return css;
}

std::string RevisionStore::bind_scoped_css(
    EUContractGraph& contract,
    std::string_view css) const {
    if (!detail::scoped_css_binding_allowed(contract)) {
        throw detail::opaque_violation({std::string(SCOPED_CSS_EVIDENCE_ID)});
    }
    std::string digest = write_scoped_css(css);
    EvidenceEntry ev;
    ev.atom_id = std::string(SCOPED_CSS_EVIDENCE_ID);
    ev.source_ref = std::string(SCOPED_CSS_SOURCE_REF);
    ev.kind = EvidenceKind::AstStatic;
    ev.digest = digest;
    contract.atoms.evidence[std::string(SCOPED_CSS_EVIDENCE_ID)] = std::move(ev);
    return digest;
}

RevisionStore::CurrentSnapshot RevisionStore::current(
    std::string_view project_id,
    std::string_view expected) const {
    auto guard = lock_project(project_id);
    auto idx = read_index(guard.project(), project_id);
    if (!idx.has_value() || idx->summary.revision != expected) {
        throw KernelError(REVISION_CONFLICT, "The operation requires the current saved revision.");
    }
    auto latest = read_latest(guard.project(), *idx);
    return CurrentSnapshot{std::move(guard), std::move(*idx), std::move(latest)};
}

} // namespace kaiwu::kernel
