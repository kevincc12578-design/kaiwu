#pragma once

#include "base/json.hpp"
#include "cli/ops/ops_asset_tray.hpp"
#include "cli/ops/ops_jobs.hpp"
#include "contracts/v37.hpp"
#include "server/security.hpp"

#include <cstdint>
#include <filesystem>
#include <functional>
#include <optional>
#include <string>
#include <tuple>
#include <utility>
#include <vector>

namespace kaiwu::cli::ops {

inline constexpr const char* kGflowNano3Model = "BELUGA_THINKING_MED";

// Mirrors gflow::Params
struct GflowParams {
    std::string prompt;
    std::string aspect;

    std::tuple<uint64_t, uint64_t, const char*> ratio() const;
    kaiwu::contracts::v37::Hash payload() const;

    bool operator==(const GflowParams& other) const = default;
};

kaiwu::base::Json to_json(const GflowParams& p);
GflowParams gflow_params_from_json(const kaiwu::base::Json& j);

// Mirrors gflow::Rights
struct GflowRights {
    kaiwu::contracts::v37::Id source_ref;
    kaiwu::contracts::v37::Id license_ref;
    std::vector<kaiwu::contracts::v37::Id> scope;
    std::optional<kaiwu::contracts::v37::Time> retention_until;

    void check(const kaiwu::contracts::v37::Scope& s) const;
};

// Mirrors gflow::LocalObservation
struct GflowLocalObservation {
    bool model_observed = false;
    uint32_t width = 0;
    uint32_t height = 0;
    kaiwu::contracts::v37::Hash sha256;
    uint64_t size = 0;
};

// Mirrors gflow::Candidate (retained by authenticated session, never deserialized from client).
class GflowCandidate {
public:
    const TraySelection& selection() const noexcept { return preview_.selection(); }

private:
    friend struct GflowInstallation;
    GflowCandidate(TrayPreview p, std::string ph, const char* asp)
        : preview_(std::move(p)), prompt_hash_(std::move(ph)), aspect_(asp) {}

    TrayPreview preview_;
    std::string prompt_hash_;
    const char* aspect_ = "";
};

// Mirrors gflow::Installation
struct GflowInstallation {
    std::filesystem::path executable;
    kaiwu::contracts::v37::Hash binary_sha256;
    kaiwu::contracts::v37::Id account_ref;
    std::string profile;
    std::filesystem::path home;
    std::filesystem::path work_root;
    std::string model;
    std::string model_name_type;

    JobRecord submit_nano3(
        kaiwu::server::security::OutboundOrigin origin,
        StudioLedger& ledger,
        const kaiwu::contracts::v37::Scope& scope,
        const JobRequest& req,
        const GflowParams& params,
        const std::function<std::pair<std::optional<kaiwu::contracts::v37::Nat>, GflowRights>(
            const kaiwu::contracts::v37::Job&,
            const kaiwu::contracts::v37::Asset*,
            const kaiwu::server::security::OutboundTerms&)>& entitlement) const;

    JobRecord generate(
        StudioLedger& ledger,
        const kaiwu::contracts::v37::Scope& scope,
        const JobRequest& req,
        const GflowParams& params,
        const std::function<GflowRights(
            const kaiwu::contracts::v37::Job&,
            const kaiwu::contracts::v37::Asset*)>& approve) const;

    GflowLocalObservation inspect_local(
        kaiwu::server::security::OutboundOrigin origin,
        const StudioLedger& ledger,
        const kaiwu::contracts::v37::Scope& scope,
        const kaiwu::contracts::v37::Id& request_id,
        const GflowParams& params) const;

    std::pair<GflowCandidate, std::vector<uint8_t>> preview_nano3(
        const StudioLedger& ledger,
        const AssetTray& tray,
        const kaiwu::contracts::v37::Scope& scope,
        const kaiwu::contracts::v37::Id& request_id,
        const GflowParams& params,
        std::optional<kaiwu::contracts::v37::Id> replaces) const;

    TrayVersion adopt_nano3(
        kaiwu::server::security::OutboundOrigin origin,
        const StudioLedger& ledger,
        AssetTray& tray,
        const kaiwu::contracts::v37::Scope& scope,
        const GflowCandidate& candidate,
        const std::function<kaiwu::contracts::v37::Id(const TraySelection&)>& approval) const;

private:
    std::vector<std::string> argv_for(const GflowParams& params, bool has_reference) const;
    void verify_install() const;
    std::filesystem::path python_path() const;
    std::vector<uint8_t> execute(
        const std::filesystem::path& program,
        const std::filesystem::path& cwd,
        const std::vector<std::string>& args,
        int timeout_ms) const;
    std::vector<uint8_t> run_gflow(
        const std::filesystem::path& cwd,
        const std::vector<std::string>& args,
        int timeout_ms) const;
    void check_version(const std::filesystem::path& cwd) const;
    void check_local(
        const StudioLedger& ledger,
        const kaiwu::contracts::v37::Scope& scope,
        const GflowCandidate& candidate) const;
    GflowLocalObservation lookup(
        const JobRecord& record,
        const std::string& prompt_hash,
        const char* aspect_enum) const;
};

} // namespace kaiwu::cli::ops
