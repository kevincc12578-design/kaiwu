#pragma once

#include "cli/ops/ops_util.hpp"

#include <filesystem>
#include <string>

namespace kaiwu::cli::ops {

// Local control-plane interlock, scoped to one rehearsal (mirrors feature_flags::Gate).
// Hold the lease through the operation. It conveys no project, export or provider rights.
class TrialLease {
public:
    TrialLease() = default;
    ~TrialLease() = default;

    TrialLease(const TrialLease&) = delete;
    TrialLease& operator=(const TrialLease&) = delete;
    TrialLease(TrialLease&&) noexcept = default;
    TrialLease& operator=(TrialLease&&) noexcept = default;

    static TrialLease acquire(const std::filesystem::path& run, const std::string& pin);

    void disable();
    bool trial_enabled() const noexcept { return !closed_; }

private:
    ExclusiveFileLock lease_;
    std::filesystem::path disabled_;
    bool closed_ = false;
};

void plain_entry(const std::filesystem::path& path, bool dir);

} // namespace kaiwu::cli::ops
