#pragma once

#include <cstdint>
#include <map>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "base/json.hpp"
#include "contracts/contracts.hpp"
#include "kernel/error.hpp"
#include "kernel/rules.hpp"
#include "kernel/store.hpp"

namespace kaiwu::kernel {

// --- Style Guard ---

std::string audit_and_scope_style_patch(
    const kaiwu::contracts::EUContractGraph& contract,
    std::string_view target,
    std::string_view css);

// --- Circuit Breaker ---

struct PatchAttempt {
    size_t round = 0;
    std::string revision;
    std::optional<std::string> failure_signature;
    bool passed = false;

    bool operator==(const PatchAttempt& other) const = default;
};

enum class PatchAttemptAction {
    PassCommit,
    ContinuePatch,
    HaltAndRollback,
};

std::string_view to_string(PatchAttemptAction a);
kaiwu::base::Json to_json(const PatchAttempt& a);
kaiwu::base::Json to_json(PatchAttemptAction a);

std::string compute_failure_signature(
    const std::vector<kaiwu::contracts::RuleEvaluationResult>& results,
    const std::vector<std::string>& extra_error_codes);

class PatchCircuitBreaker {
public:
    std::string project_id;
    size_t max_rounds = 3;
    size_t max_repeated_signature = 2;
    std::optional<std::string> last_passed_revision;
    std::optional<kaiwu::contracts::EUContractGraph> last_passed_contract;
    std::vector<PatchAttempt> attempts;
    std::optional<std::string_view> halt_reason;

    static PatchCircuitBreaker create(const kaiwu::contracts::EUContractGraph& base);
    static PatchCircuitBreaker with_limits(
        std::string_view project_id,
        const kaiwu::contracts::EUContractGraph* last_passed,
        size_t max_rounds,
        size_t max_repeated_signature);

    bool halted() const noexcept { return halt_reason.has_value(); }
    void reset(const kaiwu::contracts::EUContractGraph& base);

    void check_base(const kaiwu::contracts::EUContractGraph& base);
    KernelError record_patch_error(
        const kaiwu::contracts::EUContractGraph& base,
        KernelError error);

    PatchAttemptAction record_verification_attempt(
        const kaiwu::contracts::EUContractGraph& contract,
        const kaiwu::contracts::ScopedProofWitness& witness,
        const std::vector<std::string>& extra_error_codes = {});

private:
    void record_failure(std::string_view revision, std::string signature);
    std::optional<std::string> base_revision_;
};

// --- Locked Geometry ---

enum class LockedDriftCode {
    LockedRectDrift,
    LockedStyleDrift,
    LockedOccluded,
    LockedMissing,
};

std::string_view to_string(LockedDriftCode c);
kaiwu::base::Json to_json(LockedDriftCode c);

struct LockedDrift {
    kaiwu::contracts::Viewport viewport = kaiwu::contracts::Viewport::Desktop;
    std::string eu_id;
    LockedDriftCode code = LockedDriftCode::LockedMissing;
    std::string detail;
    std::optional<double> delta_px;

    bool operator==(const LockedDrift& other) const = default;
};

struct LockedDriftResult {
    bool ok = true;
    double max_drift_px = 0.0;
    std::vector<LockedDrift> drifts;

    bool operator==(const LockedDriftResult& other) const = default;
};

kaiwu::base::Json to_json(const LockedDrift& d);
kaiwu::base::Json to_json(const LockedDriftResult& r);

const std::vector<kaiwu::contracts::LockedGeometrySnapshot>* locked_geometry(
    const kaiwu::contracts::RuntimeObservation* observation,
    const std::vector<std::string>& locked_ids);

LockedDriftResult evaluate_locked_geometry_drift(
    const std::vector<kaiwu::contracts::LockedGeometrySnapshot>& baseline,
    const std::vector<kaiwu::contracts::LockedGeometrySnapshot>& candidate,
    double tolerance_px);

void compare_locked_geometry(
    const std::vector<kaiwu::contracts::LockedGeometrySnapshot>* baseline,
    const std::vector<kaiwu::contracts::LockedGeometrySnapshot>* candidate);

// --- Lift ---

struct LiftOutput {
    kaiwu::contracts::EUContractGraph contract;
    kaiwu::contracts::CoverageReport coverage;
    std::vector<std::string> activated_rule_ids;
    std::vector<std::string> obligations_missing;

    bool operator==(const LiftOutput& other) const = default;
};

kaiwu::base::Json to_json(const LiftOutput& out);

LiftOutput lift_contract(
    const kaiwu::contracts::SourceManifest& manifest,
    const kaiwu::contracts::EUContractGraph& draft_contract);

// --- Patch ---

inline constexpr std::string_view SCOPED_CSS_EVIDENCE_ID = "kaiwu-workbench-scoped-css";
inline constexpr std::string_view SCOPED_CSS_SOURCE_REF = "workbench:scoped-css";

struct PatchOutput {
    kaiwu::contracts::EUContractGraph next_contract;
    kaiwu::contracts::SparseDeltaLedger delta_ledger;
    std::vector<std::string> impacted_node_ids;
    std::vector<std::string> invalidated_assumption_ids;
    std::optional<std::string> scoped_patch_css;
    std::optional<std::string> scoped_patch_digest;
    std::string base_contract_hash; // internal, omitted from JSON

    bool operator==(const PatchOutput& other) const = default;
};

kaiwu::base::Json to_json(const PatchOutput& out);

PatchOutput apply_patch(
    const kaiwu::contracts::EUContractGraph& contract,
    const kaiwu::contracts::ChangeInputEU& change,
    PatchCircuitBreaker& breaker);

// --- Verify Witness ---

struct VerifyWitnessInput {
    const kaiwu::contracts::ScopedProofWitness* witness = nullptr;
    const kaiwu::contracts::EUContractGraph* contract = nullptr;
    std::string_view artifact_hash;
    std::string_view public_key_pem;
    std::optional<kaiwu::contracts::PolicyId> expected_policy_id;
    const kaiwu::contracts::RuntimeObservation* observation = nullptr;
};

struct VerifyWitnessFailure {
    std::string code;
    std::string detail;

    bool operator==(const VerifyWitnessFailure& other) const = default;
};

struct VerifyWitnessReport {
    bool ok = false;
    std::vector<VerifyWitnessFailure> errors;
    std::string witness_id;
    std::string trust_root_key_id;
    kaiwu::contracts::AdmissionStatus admission = kaiwu::contracts::AdmissionStatus::Blocked;
    kaiwu::contracts::KaiwuPermissions permissions;

    bool operator==(const VerifyWitnessReport& other) const = default;
};

kaiwu::base::Json to_json(const VerifyWitnessFailure& f);
kaiwu::base::Json to_json(const VerifyWitnessReport& r);

VerifyWitnessReport verify_witness_offline(const VerifyWitnessInput& input);

// --- Production Statement (F03) ---
namespace production {

struct SignedOutput {
    kaiwu::base::Json payload;
    kaiwu::contracts::AttestationSignature signature;

    bool operator==(const SignedOutput& other) const = default;
};

kaiwu::base::Json to_json(const SignedOutput& v);
kaiwu::contracts::v37::Result<SignedOutput> signed_output_from_json(const kaiwu::base::Json& j);

struct Output {
    kaiwu::contracts::v37::Id variant;
    kaiwu::contracts::v37::Id review;
    kaiwu::contracts::v37::Time signed_at;
    kaiwu::contracts::v37::Time expires_at;
    const graphic::Plan* plan = nullptr;
    const graphic::Observations* observations = nullptr;
    const uint8_t* bytes_ptr = nullptr;
    size_t bytes_len = 0;
};

class Statement {
public:
    const kaiwu::base::Json& payload() const noexcept { return payload_; }
    kaiwu::contracts::v37::Id approval_id() const;
    kaiwu::contracts::v37::Result<void> require_approval(
        const kaiwu::contracts::v37::Scope& scope) const;
    kaiwu::contracts::v37::Result<void> verify(
        const kaiwu::contracts::v37::Scope& scope,
        const SignedOutput& receipt,
        std::string_view public_key) const;

private:
    friend kaiwu::contracts::v37::Result<Statement> statement(
        const kaiwu::contracts::v37::Scope& scope,
        const kaiwu::contracts::v37::Project& project,
        const kaiwu::contracts::v37::KnowledgePin& pin,
        kaiwu::contracts::v37::Hash snapshot_hash,
        kaiwu::contracts::v37::Nat epoch,
        const Output& output);

    Statement(kaiwu::base::Json payload, int64_t expires_utc_us)
        : payload_(std::move(payload)), expires_utc_us_(expires_utc_us) {}

    kaiwu::base::Json payload_;
    int64_t expires_utc_us_ = 0;
};

kaiwu::contracts::v37::Result<Statement> statement(
    const kaiwu::contracts::v37::Scope& scope,
    const kaiwu::contracts::v37::Project& project,
    const kaiwu::contracts::v37::KnowledgePin& pin,
    kaiwu::contracts::v37::Hash snapshot_hash,
    kaiwu::contracts::v37::Nat epoch,
    const Output& output);

} // namespace production

// --- Admit ---

struct AdmitInput {
    const kaiwu::contracts::EUContractGraph* contract = nullptr;
    const kaiwu::contracts::RuntimeObservation* observation = nullptr;
    const kaiwu::contracts::CoverageReport* coverage = nullptr;
    std::string_view artifact_hash;
    std::optional<std::string_view> expected_base_locked_digest;
    std::optional<kaiwu::contracts::PolicyId> policy_id;
    const kaiwu::contracts::VisualReviewRecord* visual_review = nullptr;
    kaiwu::contracts::AdjudicationTier adjudication_tier =
        kaiwu::contracts::AdjudicationTier::Tier2Full;
    std::optional<std::string_view> reused_observation_from_rev;
    const kaiwu::contracts::TrustRootMaterial* trust_root = nullptr;
    std::optional<std::string_view> public_key_pem;

    static AdmitInput create(
        const kaiwu::contracts::EUContractGraph& c,
        std::string_view art_hash) {
        AdmitInput in;
        in.contract = &c;
        in.artifact_hash = art_hash;
        return in;
    }
};

kaiwu::contracts::ScopedProofWitness admit(const AdmitInput& input);

// --- Assumptions ---

enum class AssumptionAction {
    Confirm,
    ConfirmAll,
    Reset,
};

std::string_view to_string(AssumptionAction action);
AssumptionAction parse_assumption_action(std::string_view s);

LatestRevision manage_assumptions(
    const RevisionStore& store,
    std::string_view project_id,
    std::string_view expected_revision,
    AssumptionAction action,
    std::optional<std::string_view> assumption_id,
    const kaiwu::contracts::TrustRootMaterial& trust_root);

// --- Visual Review ---

LatestRevision signoff_visual_review(
    const RevisionStore& store,
    std::string_view project_id,
    std::string_view expected_revision,
    kaiwu::contracts::VisualReviewStatus status,
    std::string_view reviewer,
    std::optional<std::string_view> notes,
    const std::vector<std::string>& shots_checked,
    const kaiwu::contracts::TrustRootMaterial& trust_root);

// --- Brand Migrate (E02) ---
namespace brand_migrate {

struct BrandVersion {
    kaiwu::contracts::v37::Id id;
    std::string name;
    kaiwu::contracts::v37::Id logo_id;
    kaiwu::contracts::v37::Hash logo_hash;
    double min_width_px = 0.0;
    double clear_space_px = 0.0;
    std::string primary;
    std::string font;
    kaiwu::contracts::v37::Id license_ref;
    std::string usage;
    kaiwu::contracts::v37::Time expires_at;
    kaiwu::contracts::v37::Nat version;
    kaiwu::contracts::v37::Id project_id;
    kaiwu::contracts::v37::Rev base_rev;
    kaiwu::contracts::v37::Id logo_license_ref;
    kaiwu::contracts::v37::Nat logo_width;
    kaiwu::contracts::v37::Nat logo_height;
    kaiwu::contracts::v37::Hash asset_digest;

    bool operator==(const BrandVersion& other) const = default;

    kaiwu::contracts::v37::Result<void> check(
        const kaiwu::contracts::v37::Scope& scope,
        const struct Adoption& adoption,
        const uint8_t* png_bytes,
        size_t png_len,
        const kaiwu::contracts::v37::Time& now) const;
};

struct Selection {
    kaiwu::contracts::v37::Id project_id;
    kaiwu::contracts::v37::Rev base_rev;
    kaiwu::contracts::v37::Id request_id;
    kaiwu::contracts::v37::Asset asset;
    uint32_t width = 0;
    uint32_t height = 0;
    std::optional<kaiwu::contracts::v37::Id> replaces;

    bool operator==(const Selection& other) const = default;
};

struct Adoption {
    Selection selection;
    kaiwu::contracts::v37::Id approval_ref;

    bool operator==(const Adoption& other) const = default;
};

struct Impact {
    kaiwu::contracts::v37::Id board_id;
    kaiwu::contracts::v37::Id layer_id;
    kaiwu::contracts::v37::Hash before;
    kaiwu::contracts::v37::Hash after;
    std::string reason;

    bool operator==(const Impact& other) const = default;
};

kaiwu::base::Json to_json(const BrandVersion& v);
kaiwu::base::Json to_json(const Selection& v);
kaiwu::base::Json to_json(const Adoption& v);
kaiwu::base::Json to_json(const Impact& v);
kaiwu::contracts::v37::Result<BrandVersion> brand_version_from_json(const kaiwu::base::Json& j);
kaiwu::contracts::v37::Result<Selection> selection_from_json(const kaiwu::base::Json& j);
kaiwu::contracts::v37::Result<Adoption> adoption_from_json(const kaiwu::base::Json& j);
kaiwu::contracts::v37::Result<Impact> impact_from_json(const kaiwu::base::Json& j);

struct PriorBrand {
    const BrandVersion* kit = nullptr;
    const std::vector<Impact>* impacts = nullptr;
};

kaiwu::contracts::v37::Result<std::vector<Impact>> migrate(
    kaiwu::contracts::v37::Project& project,
    std::map<std::string, std::vector<uint8_t>>& payloads,
    const kaiwu::contracts::v37::Scope& scope,
    const std::vector<kaiwu::contracts::v37::Id>& bindings,
    std::optional<PriorBrand> prior,
    const BrandVersion& target);

} // namespace brand_migrate

// Internal cross-operator helpers
namespace detail {

bool scoped_css_binding_allowed(const kaiwu::contracts::EUContractGraph& contract);
KernelError opaque_violation(const std::vector<std::string>& ids);

kaiwu::contracts::KaiwuPermissions blocked_permissions();
kaiwu::contracts::WitnessRuleSummary summarize_rule_results(
    const std::vector<kaiwu::contracts::RuleEvaluationResult>& results);
bool coverage_is_consistent(const kaiwu::contracts::WitnessCoverage& coverage);
kaiwu::base::Json witness_signing_payload(const kaiwu::contracts::ScopedProofWitness& witness);

struct DerivedVerdicts {
    kaiwu::contracts::EngineeringVerdict engineering;
    kaiwu::contracts::VisualReviewStatus visual;
    kaiwu::contracts::KaiwuPermissions permissions;
    kaiwu::contracts::AdmissionStatus admission;
};

DerivedVerdicts derive_verdicts(
    const kaiwu::contracts::ScopedProofWitness& witness,
    const kaiwu::contracts::EUContractGraph& contract,
    const kaiwu::contracts::KaiwuPolicy& policy,
    bool verified_observation,
    bool signed_witness);

bool valid_review(const kaiwu::contracts::VisualReviewRecord& review);

kaiwu::contracts::ScopedProofWitness admit_with_coverage(
    const AdmitInput& input,
    const kaiwu::contracts::WitnessCoverage* previous_coverage);

std::optional<kaiwu::contracts::RuntimeObservation> verified_full_observation(
    const RevisionWriteGuard& guard,
    const LatestRevision& latest,
    const kaiwu::contracts::TrustRootMaterial& root);

kaiwu::contracts::ScopedProofWitness readjudicate(
    const kaiwu::contracts::EUContractGraph& contract,
    const kaiwu::contracts::ScopedProofWitness& previous,
    const kaiwu::contracts::RuntimeObservation& observation,
    const kaiwu::contracts::VisualReviewRecord* review,
    const kaiwu::contracts::TrustRootMaterial& root);

} // namespace detail

} // namespace kaiwu::kernel
