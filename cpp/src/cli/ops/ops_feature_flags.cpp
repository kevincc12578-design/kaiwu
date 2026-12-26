#include "cli/ops/ops_feature_flags.hpp"

#include "base/fs_util.hpp"

namespace kaiwu::cli::ops {

namespace fs = std::filesystem;

void plain_entry(const fs::path& path, bool dir) {
    check_plain_path(path, dir, "DENIED", "STORE_IO");
}

TrialLease TrialLease::acquire(const fs::path& run, const std::string& pin) {
    plain_entry(run, true);
    fs::path lock_path = run / "f07.lock";
    plain_entry(lock_path, false);

    ExclusiveFileLock lease =
        ExclusiveFileLock::try_lock_existing(lock_path, true, "STORE_BUSY", "STORE_IO");

    fs::path marker = run / "backup.sha256";
    plain_entry(marker, false);

    std::string err;
    auto marker_bytes = kaiwu::base::read_file_bytes(marker, &err);
    ensure_op(marker_bytes.has_value(), "STORE_IO");
    ensure_op(
        is_ascii_hex_64(pin) &&
            marker_bytes->size() == pin.size() &&
            std::equal(
                marker_bytes->begin(),
                marker_bytes->end(),
                reinterpret_cast<const uint8_t*>(pin.data())),
        "STALE_BASE");

    fs::path disabled = run / "disabled";
    bool closed = false;
    if (path_exists_no_follow(disabled)) {
        plain_entry(disabled, false);
        closed = true;
    }

    ensure_op(closed || !path_exists_no_follow(run / "restored"), "DENIED");

    TrialLease gate;
    gate.lease_ = std::move(lease);
    gate.disabled_ = std::move(disabled);
    gate.closed_ = closed;
    return gate;
}

void TrialLease::disable() {
    if (!closed_) {
        create_new_and_sync(disabled_, static_cast<const uint8_t*>(nullptr), 0, "STORE_IO");
        closed_ = true;
    }
}

} // namespace kaiwu::cli::ops
