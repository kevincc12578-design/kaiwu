#pragma once

#include "base/json.hpp"
#include "cli/ops/ops_asset_store.hpp"
#include "cli/ops/ops_util.hpp"
#include "contracts/v37.hpp"
#include "server/security.hpp"

#include <cstdint>
#include <filesystem>
#include <functional>
#include <optional>
#include <string>
#include <utility>
#include <variant>
#include <vector>

namespace kaiwu::cli::ops {

struct GflowInstallation;
struct GflowParams;
struct GflowRights;

// Mirrors jobs::Request
struct JobRequest {
    kaiwu::contracts::v37::Command command;
    std::string provider;
    std::string model;
    kaiwu::contracts::v37::Id account_ref;
    kaiwu::contracts::v37::Id scope_ref;
    kaiwu::contracts::v37::Id budget_ref;
    std::vector<kaiwu::contracts::v37::Id> inputs;

    bool operator==(const JobRequest& other) const = default;
};

// Mirrors jobs::Charge
enum class Charge {
    Unknown,
    Charged,
    NotCharged,
};

// Mirrors jobs::Usage
struct JobUsage {
    kaiwu::contracts::v37::Id reference;
    kaiwu::contracts::v37::Nat input_units{0};
    kaiwu::contracts::v37::Nat output_units{0};
    kaiwu::contracts::v37::Nat image_count{0};
    Charge charge = Charge::Unknown;

    bool operator==(const JobUsage& other) const = default;
};

// Mirrors jobs::Receipt
struct JobReceipt {
    std::string provider_id;
    std::vector<kaiwu::contracts::v37::Id> media_ids;

    bool operator==(const JobReceipt& other) const = default;
};

// Mirrors jobs::Record
struct JobRecord {
    JobRequest request;
    kaiwu::contracts::v37::Job job;
    std::vector<kaiwu::contracts::v37::Id> media_ids;
    std::vector<kaiwu::contracts::v37::Id> outputs;
    std::optional<JobUsage> usage;
    std::vector<kaiwu::contracts::v37::JobState> history;
    std::vector<kaiwu::contracts::v37::Id> reasons;

    Charge charge() const noexcept {
        return usage.has_value() ? usage->charge : Charge::Unknown;
    }

    void transition(kaiwu::contracts::v37::JobState state) {
        if (job.state != state) {
            history.push_back(state);
            job.state = state;
        }
    }

    bool operator==(const JobRecord& other) const = default;
};

// Mirrors jobs::Dispatch
struct JobDispatch {
    bool is_send_once = false;
    kaiwu::contracts::v37::Job sent_job;
    JobRecord existing_record;
};

// Mirrors jobs::Decision
struct OutboundDecision {
    bool is_granted = false;
    JobRequest request;
    kaiwu::server::security::OutboundTerms terms;

    static OutboundDecision granted(JobRequest req, kaiwu::server::security::OutboundTerms t) {
        OutboundDecision d;
        d.is_granted = true;
        d.request = std::move(req);
        d.terms = std::move(t);
        return d;
    }

    static OutboundDecision revoked() {
        return OutboundDecision{};
    }

    bool operator==(const OutboundDecision& other) const = default;
};

// Mirrors jobs::OutboundEvent
struct OutboundEvent {
    kaiwu::contracts::v37::Id project_id;
    kaiwu::contracts::v37::Id approval_ref;
    std::string at;
    OutboundDecision decision;

    bool operator==(const OutboundEvent& other) const = default;
};

// JSON conversion helpers (strict deny_unknown_fields matching Rust serde)
kaiwu::base::Json to_json(Charge c);
std::optional<Charge> charge_from_json(const kaiwu::base::Json& j);

kaiwu::base::Json to_json(const JobRequest& r);
JobRequest job_request_from_json(const kaiwu::base::Json& j);

kaiwu::base::Json to_json(const JobUsage& u);
JobUsage job_usage_from_json(const kaiwu::base::Json& j);

kaiwu::base::Json to_json(const JobReceipt& r);
JobReceipt job_receipt_from_json(const kaiwu::base::Json& j);

kaiwu::base::Json to_json(const JobRecord& r);
JobRecord job_record_from_json(const kaiwu::base::Json& j);

kaiwu::base::Json to_json(const OutboundEvent& e);
OutboundEvent outbound_event_from_json(const kaiwu::base::Json& j);

// Validation helpers mirroring Rust impl Validate for Vec<Id>
void validate_v37_ids(
    const std::vector<kaiwu::contracts::v37::Id>& ids,
    const kaiwu::contracts::v37::Scope& scope);

void check_outbound_terms(
    const kaiwu::contracts::v37::Scope& scope,
    const JobRequest& req,
    const kaiwu::server::security::OutboundTerms& terms,
    const kaiwu::contracts::v37::Asset* input);

// B01 + B07 local ledger (mirrors rust/crates/kaiwu-cli/src/jobs.rs::Ledger).
class StudioLedger {
public:
    struct AssetBinding {
        kaiwu::contracts::v37::Id project_id;
        kaiwu::contracts::v37::Asset asset;

        bool operator==(const AssetBinding& other) const = default;
    };

    struct Index {
        std::vector<JobRecord> records;
        std::vector<AssetBinding> assets;
        std::vector<OutboundEvent> outbound;

        void check_pending(const JobRequest& req, const kaiwu::contracts::v37::Hash& input) const;
        kaiwu::contracts::v37::Hash input_hash(const JobRequest& req) const;
        std::vector<uint8_t> encode() const;
        std::optional<size_t> find(std::string_view project_id, const kaiwu::contracts::v37::Id& request_id) const;
        const kaiwu::contracts::v37::Asset* asset(
            std::string_view project_id,
            const kaiwu::contracts::v37::Id& asset_id) const;
        const OutboundDecision* decision(
            std::string_view project_id,
            const kaiwu::contracts::v37::Id& approval_ref) const;
        std::pair<kaiwu::server::security::OutboundTerms, uint64_t> outbound_gate(const JobRequest& req) const;
        const JobRequest* reviewed(
            const kaiwu::contracts::v37::Scope& scope,
            const kaiwu::contracts::v37::Command& cmd) const;
    };

    StudioLedger() = default;
    ~StudioLedger() = default;
    StudioLedger(const StudioLedger&) = delete;
    StudioLedger& operator=(const StudioLedger&) = delete;
    StudioLedger(StudioLedger&&) noexcept = default;
    StudioLedger& operator=(StudioLedger&&) noexcept = default;

    static StudioLedger open(const std::filesystem::path& root);

    size_t unreferenced_on_open = 0;

    void import_asset(
        const kaiwu::contracts::v37::Scope& scope,
        const kaiwu::contracts::v37::Asset& asset,
        const uint8_t* data,
        size_t len);

    void import_asset(
        const kaiwu::contracts::v37::Scope& scope,
        const kaiwu::contracts::v37::Asset& asset,
        const std::vector<uint8_t>& data) {
        import_asset(scope, asset, data.data(), data.size());
    }

    std::pair<const kaiwu::contracts::v37::Asset*, std::vector<uint8_t>> read_asset(
        const kaiwu::contracts::v37::Scope& scope,
        const kaiwu::contracts::v37::Id& asset_id) const;

    const JobRecord& inspect(
        const kaiwu::contracts::v37::Scope& scope,
        const kaiwu::contracts::v37::Id& request_id) const;

    std::vector<const JobRecord*> pending(const kaiwu::contracts::v37::Scope& scope) const;

    JobDispatch submit(
        const kaiwu::contracts::v37::Scope& scope,
        const JobRequest& req,
        const std::function<void(const kaiwu::contracts::v37::Job&)>& approve);

    void acknowledge(
        const kaiwu::contracts::v37::Scope& scope,
        const kaiwu::contracts::v37::Id& request_id,
        const JobReceipt& receipt);

    void interrupt(
        const kaiwu::contracts::v37::Scope& scope,
        const kaiwu::contracts::v37::Id& request_id,
        const kaiwu::contracts::v37::Id& reason);

    void confirmed_failure(
        const kaiwu::contracts::v37::Scope& scope,
        const kaiwu::contracts::v37::Id& request_id,
        const kaiwu::contracts::v37::Id& reason);

    void receive(
        const kaiwu::contracts::v37::Scope& scope,
        const kaiwu::contracts::v37::Id& request_id,
        const std::vector<std::pair<kaiwu::contracts::v37::Asset, std::vector<uint8_t>>>& outputs);

    void account(
        const kaiwu::contracts::v37::Scope& scope,
        const kaiwu::contracts::v37::Id& request_id,
        const JobUsage& usage);

    std::vector<const OutboundEvent*> outbound_history(std::string_view project_id) const;

    void grant_outbound(
        kaiwu::server::security::OutboundOrigin origin,
        const kaiwu::contracts::v37::Scope& scope,
        const JobRequest& req,
        kaiwu::server::security::OutboundTerms terms);

    void revoke_outbound(
        kaiwu::server::security::OutboundOrigin origin,
        const kaiwu::contracts::v37::Id& project_id,
        const kaiwu::contracts::v37::Id* approval);

    JobRecord send_media(
        kaiwu::server::security::OutboundOrigin origin,
        const kaiwu::contracts::v37::Scope& scope,
        const JobRequest& req,
        const std::vector<uint8_t>& clip,
        std::optional<kaiwu::contracts::v37::Nat> quote,
        const std::function<JobReceipt(
            const kaiwu::contracts::v37::Job&,
            const kaiwu::server::security::OutboundTerms&,
            const std::vector<uint8_t>&)>& send_fn);

    // Implemented in ops_gflow.cpp (delegates to GflowInstallation::generate).
    JobRecord generate_image(
        kaiwu::server::security::OutboundOrigin origin,
        const kaiwu::contracts::v37::Scope& scope,
        const JobRequest& req,
        const GflowInstallation& install,
        const GflowParams& params,
        const std::function<std::pair<std::optional<kaiwu::contracts::v37::Nat>, GflowRights>(
            const kaiwu::contracts::v37::Job&,
            const kaiwu::contracts::v37::Asset*,
            const kaiwu::server::security::OutboundTerms&)>& entitlement);

    std::pair<kaiwu::server::security::OutboundTerms, uint64_t> outbound_gate_checked(
        const JobRequest& req) const;

private:
    void commit(Index next);
    void stage_into(
        Index& next,
        const kaiwu::contracts::v37::Scope& scope,
        const kaiwu::contracts::v37::Asset& asset,
        const uint8_t* data,
        size_t len) const;
    size_t locate(
        const kaiwu::contracts::v37::Scope& scope,
        const kaiwu::contracts::v37::Id& request_id) const;

    AssetStore store_;
    Index index_;
    bool poisoned_ = false;
};

// Mirrors jobs::studio_job(root, scope, cmd, inspect) -> (job_id, view_json)
std::pair<kaiwu::contracts::v37::Id, kaiwu::base::Json> studio_job(
    const std::filesystem::path& root,
    const kaiwu::contracts::v37::Scope& scope,
    const kaiwu::contracts::v37::Command& cmd,
    bool inspect);

} // namespace kaiwu::cli::ops
