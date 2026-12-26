#pragma once

#include "base/json.hpp"
#include "contracts/contract.hpp"
#include "contracts/epistemic.hpp"
#include "contracts/error.hpp"
#include "contracts/policy.hpp"
#include "contracts/signing.hpp"

#include <cstdint>
#include <map>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::contracts {

enum class SourceModality {
    Requirement,
    Web,
    Image,
    Video,
};

enum class Viewport {
    Desktop, // "1440x900"
    Tablet,  // "768x1024"
    Mobile,  // "390x844"
};

enum class SliderExtremum {
    Min,
    Default,
    Max,
};

enum class RuleDomain {
    Uiux,
    Web,
    ThreeD,
    Kit,
    Visual,
    Motion,
    General,
};

enum class RuleSeverity {
    Blocker,
};

enum class EngineeringVerdict {
    Pass,
    Fail,
    Unknown,
};

enum class VisualReviewStatus {
    Pending,
    SignedOff,
    Rejected,
};

enum class AdjudicationTier {
    Tier0Readjudicate,
    Tier1Partial,
    Tier2Full,
};

enum class BaseObservationTier {
    Tier2Full,
    None,
};

std::string_view to_string(SourceModality v);
std::string_view to_string(Viewport v);
std::string_view to_string(SliderExtremum v);
std::string_view to_string(RuleDomain v);
std::string_view to_string(RuleSeverity v);
std::string_view to_string(EngineeringVerdict v);
std::string_view to_string(VisualReviewStatus v);
std::string_view to_string(AdjudicationTier v);
std::string_view to_string(BaseObservationTier v);

kaiwu::base::Json to_json(SourceModality v);
kaiwu::base::Json to_json(Viewport v);
kaiwu::base::Json to_json(SliderExtremum v);
kaiwu::base::Json to_json(RuleDomain v);
kaiwu::base::Json to_json(RuleSeverity v);
kaiwu::base::Json to_json(EngineeringVerdict v);
kaiwu::base::Json to_json(VisualReviewStatus v);
kaiwu::base::Json to_json(AdjudicationTier v);
kaiwu::base::Json to_json(BaseObservationTier v);

template <> SourceModality from_json<SourceModality>(const kaiwu::base::Json& j);
template <> Viewport from_json<Viewport>(const kaiwu::base::Json& j);
template <> SliderExtremum from_json<SliderExtremum>(const kaiwu::base::Json& j);
template <> RuleDomain from_json<RuleDomain>(const kaiwu::base::Json& j);
template <> RuleSeverity from_json<RuleSeverity>(const kaiwu::base::Json& j);
template <> EngineeringVerdict from_json<EngineeringVerdict>(const kaiwu::base::Json& j);
template <> VisualReviewStatus from_json<VisualReviewStatus>(const kaiwu::base::Json& j);
template <> AdjudicationTier from_json<AdjudicationTier>(const kaiwu::base::Json& j);
template <> BaseObservationTier from_json<BaseObservationTier>(const kaiwu::base::Json& j);

struct SourcePartition {
    std::string partition_id;
    std::string label;
    std::string anchor;
    bool required = false;
    Extensions extensions;

    bool operator==(const SourcePartition& other) const = default;
};

struct SourceObligation {
    std::string obligation_id;
    std::string rule_id;
    std::string target_role;
    bool mandatory = false;
    Extensions extensions;

    bool operator==(const SourceObligation& other) const = default;
};

struct SourceManifest {
    std::string manifest_id;
    SourceModality modality = SourceModality::Requirement;
    std::string source_hash;
    std::string frozen_at;
    std::vector<SourcePartition> partitions;
    std::vector<SourceObligation> obligations;
    Extensions extensions;

    bool operator==(const SourceManifest& other) const = default;
};

struct CoverageReport {
    std::string manifest_id;
    uint64_t total_partitions = 0;
    std::vector<std::string> covered_partition_ids;
    std::vector<std::string> uncovered_partition_ids;
    uint64_t total_obligations = 0;
    std::vector<std::string> fulfilled_obligation_ids;
    std::vector<std::string> unfulfilled_obligation_ids;
    Extensions extensions;

    bool operator==(const CoverageReport& other) const = default;
};

struct ComputedToken {
    bool declared = false;
    bool referenced = false;
    std::string resolved_value;
    Extensions extensions;

    bool operator==(const ComputedToken& other) const = default;
};

struct ViewportMeasurement {
    Viewport viewport = Viewport::Desktop;
    uint64_t client_width = 0;
    uint64_t scroll_width = 0;
    double horizontal_overflow_px = 0.0;
    std::vector<std::string> bound_eu_ids;
    std::vector<std::string> duplicate_eu_ids;
    uint64_t text_node_count = 0;
    uint64_t interactive_control_count = 0;
    double non_allowed_bitmap_area_ratio = 0.0;
    std::vector<std::string> defensive_microcopy_hits;
    std::map<std::string, ComputedToken> computed_tokens;
    std::vector<std::string> occluded_text_eu_ids;
    Extensions extensions;

    bool operator==(const ViewportMeasurement& other) const = default;
};

struct InteractionReplayResult {
    std::string edge_id;
    CausalEdgeType edge_type = CausalEdgeType::TriggersState;
    bool executed = false;
    bool passed = false;
    std::string detail;
    std::map<std::string, ParamValue> metrics;
    Extensions extensions;

    bool operator==(const InteractionReplayResult& other) const = default;
};

struct ScrollSample {
    double scroll_y = 0.0;
    std::map<std::string, double> chapters;
    Extensions extensions;

    bool operator==(const ScrollSample& other) const = default;
};

struct ScrollProbeResult {
    std::vector<ScrollSample> samples;
    bool monotonic = false;
    bool reached_end = false;
    std::string detail;
    Extensions extensions;

    bool operator==(const ScrollProbeResult& other) const = default;
};

struct WebGLProbeResult {
    uint64_t active_contexts = 0;
    uint64_t max_draw_calls_per_frame = 0;
    uint64_t max_triangles_per_frame = 0;
    int64_t undisposed_resources_delta = 0;
    bool paused_when_hidden = false;
    double max_dom_sync_drift_px = 0.0;
    std::optional<double> context_lost_fallback_ms; // Required key, nullable
    bool context_lost_fallback_visible = false;
    bool reduced_motion_zeroed = false;
    std::optional<double> telemetry_p95_frame_ms;   // Required key, nullable
    Extensions extensions;

    bool operator==(const WebGLProbeResult& other) const = default;
};

struct KitSliderMeasurement {
    SliderExtremum preset = SliderExtremum::Default;
    uint64_t console_errors = 0;
    double overflow_px = 0.0;
    bool passed = false;
    Extensions extensions;

    bool operator==(const KitSliderMeasurement& other) const = default;
};

struct KitSliderProbeResult {
    std::string component_id;
    std::vector<KitSliderMeasurement> extremes_tested;
    uint64_t global_style_leaks = 0;
    Extensions extensions;

    bool operator==(const KitSliderProbeResult& other) const = default;
};

struct VisualCompositionProbe {
    Viewport viewport = Viewport::Desktop;
    double viewport_height = 0.0;
    double doc_height = 0.0;
    double header_height = 0.0;
    double header_ratio = 0.0;
    double first_fold_doc_ratio = 0.0;
    std::vector<std::string> clipped_text_eu_ids;
    uint64_t zero_size_interactive_count = 0;
    Extensions extensions;

    bool operator==(const VisualCompositionProbe& other) const = default;
};

struct ContrastViolation {
    std::string eu_id;
    std::string text_preview;
    double ratio = 0.0;
    double required = 0.0;
    bool is_large_text = false;
    std::string foreground;
    std::string background;
    Extensions extensions;

    bool operator==(const ContrastViolation& other) const = default;
};

struct VisualContrastProbe {
    uint64_t checked_nodes = 0;
    std::optional<double> min_observed_ratio; // Required key, nullable
    std::vector<ContrastViolation> violations;
    Extensions extensions;

    bool operator==(const VisualContrastProbe& other) const = default;
};

struct MotionCraftProbe {
    std::vector<std::string> layout_thrash_properties;
    uint64_t transition_all_count = 0;
    std::optional<double> interaction_p95_frame_ms; // Required key, nullable
    double max_neighbor_jitter_px = 0.0;
    std::optional<double> first_response_ms;        // Required key, nullable
    std::optional<double> max_settle_ms;            // Required key, nullable
    bool interruptible_passed = false;
    uint64_t stuck_animations_count = 0;
    bool reduced_motion_settled = false;
    uint64_t sampled_controls = 0;
    std::vector<std::string> violated_eu_ids;       // default empty
    Extensions extensions;

    bool operator==(const MotionCraftProbe& other) const = default;
};

struct ElementRect {
    double x = 0.0;
    double y = 0.0;
    double width = 0.0;
    double height = 0.0;
    Extensions extensions;

    bool operator==(const ElementRect& other) const = default;
};

struct LockedNodeSentinel {
    std::string eu_id;
    ElementRect rect;
    std::string style_signature;
    bool hit_testable = false;
    Extensions extensions;

    bool operator==(const LockedNodeSentinel& other) const = default;
};

struct LockedScrollAnchor {
    std::string id;
    double top = 0.0;
    double height = 0.0;
    Extensions extensions;

    bool operator==(const LockedScrollAnchor& other) const = default;
};

struct LockedProxy {
    std::string id;
    ElementRect rect;
    Extensions extensions;

    bool operator==(const LockedProxy& other) const = default;
};

struct LockedGeometrySnapshot {
    Viewport viewport = Viewport::Desktop;
    double doc_width = 0.0;
    double doc_height = 0.0;
    std::vector<LockedNodeSentinel> locked_nodes;
    std::vector<LockedScrollAnchor> scroll_anchors;
    std::vector<LockedProxy> proxies;
    std::string sentinel_digest;
    Extensions extensions;

    bool operator==(const LockedGeometrySnapshot& other) const = default;
};

struct RuntimeEnvironment {
    std::string chromium_version;
    std::string platform;
    std::string webgl_renderer;
    bool headless = true;
    Extensions extensions;

    bool operator==(const RuntimeEnvironment& other) const = default;
};

struct AstAudit {
    bool passed = false;
    std::vector<std::string> static_trace_ids;
    std::vector<std::string> forbidden_patterns_found;
    bool has_reduced_motion_query = false;
    Extensions extensions;

    bool operator==(const AstAudit& other) const = default;
};

struct VisualShot {
    std::string label;
    std::string file;
    std::string sha256;
    Extensions extensions;

    bool operator==(const VisualShot& other) const = default;
};

struct ExtensibleAttestation {
    AttestationSignature attestation;
    Extensions extensions;

    bool operator==(const ExtensibleAttestation& other) const = default;
};

struct RuntimeObservation {
    SchemaVersion schema_version = SchemaVersion::V36;
    std::string observation_id;
    std::string observed_at;
    std::string contract_hash;
    std::string artifact_hash;
    std::string verifier_rev;
    RuntimeEnvironment env;
    std::vector<std::string> executed_probes;
    std::vector<std::string> missing_probes;
    std::vector<std::string> console_errors;
    std::vector<std::string> external_requests_blocked;
    AstAudit ast_audit;
    std::vector<ViewportMeasurement> viewports;
    std::vector<InteractionReplayResult> interactions;
    std::optional<ScrollProbeResult> scroll;   // Required key, nullable
    std::optional<WebGLProbeResult> webgl;     // Required key, nullable
    std::vector<KitSliderProbeResult> kit_probes;
    std::optional<std::vector<VisualCompositionProbe>> visual_composition;
    OptionalNullable<VisualContrastProbe> visual_contrast;
    OptionalNullable<MotionCraftProbe> motion_craft;
    std::optional<std::vector<LockedGeometrySnapshot>> locked_geometry;
    std::optional<std::vector<std::string>> reused_probes;
    OptionalNullable<std::string> reused_from_observation_hash;
    std::optional<std::vector<VisualShot>> visual_shots;
    OptionalNullable<std::string> observation_hash;
    OptionalNullable<ExtensibleAttestation> collector_attestation;
    Extensions extensions;

    bool operator==(const RuntimeObservation& other) const = default;
};

struct RuleEvaluationResult {
    std::string rule_id;
    RuleDomain domain = RuleDomain::General;
    std::string name;
    RuleSeverity severity = RuleSeverity::Blocker;
    RuleVerdict verdict = RuleVerdict::Unknown;
    std::string metric;
    std::string detail;
    std::vector<std::string> violated_node_ids;
    std::vector<std::string> thresholds_used;
    std::optional<FalsificationTarget> falsification_target; // Required key, nullable
    Extensions extensions;

    bool operator==(const RuleEvaluationResult& other) const = default;
};

struct VisualReviewRecord {
    std::string review_id;
    std::string artifact_hash;
    std::string visual_contract_hash;
    VisualReviewStatus status = VisualReviewStatus::Pending;
    std::string reviewer;
    std::string reviewed_at;
    std::optional<std::string> notes;
    Extensions extensions;

    bool operator==(const VisualReviewRecord& other) const = default;
};

struct KaiwuPermissions {
    bool preview = false;
    bool staging_share = false;
    bool production_export = false;
    Extensions extensions;

    bool operator==(const KaiwuPermissions& other) const = default;
};

struct WitnessCoverage {
    uint64_t total_obligations = 0;
    uint64_t measured_obligations = 0;
    std::vector<std::string> uncovered_obligations;
    Extensions extensions;

    bool operator==(const WitnessCoverage& other) const = default;
};

struct WitnessRuleSummary {
    uint64_t total_active = 0;
    uint64_t passed = 0;
    uint64_t failed = 0;
    uint64_t unknown = 0;
    uint64_t not_applicable = 0;
    Extensions extensions;

    bool operator==(const WitnessRuleSummary& other) const = default;
};

struct ScopedProofWitness {
    SchemaVersion schema_version = SchemaVersion::V36;
    std::string witness_id;
    std::string issued_at;
    std::string project_id;
    std::string snapshot_revision;
    std::string contract_hash;
    std::string artifact_hash;
    std::string rule_set_rev;
    std::string verifier_rev;
    std::string assumption_rev;
    RuntimeEnvironment env;
    WitnessCoverage coverage;
    WitnessRuleSummary summary;
    std::vector<RuleEvaluationResult> rule_results;
    AdmissionStatus admission = AdmissionStatus::Blocked;
    std::optional<PolicyId> policy_id;
    OptionalNullable<std::string> observation_hash;
    std::optional<std::string> visual_contract_hash;
    std::optional<EngineeringVerdict> engineering;
    std::optional<VisualReviewStatus> visual;
    std::optional<KaiwuPermissions> permissions;
    std::optional<AdjudicationTier> adjudication_tier;
    std::optional<BaseObservationTier> base_observation_tier;
    OptionalNullable<std::string> reused_observation_from_rev;
    std::optional<std::vector<std::string>> reused_probes;
    OptionalNullable<std::string> parent_observation_hash;
    OptionalNullable<ExtensibleAttestation> collector_attestation;
    OptionalNullable<ExtensibleAttestation> witness_attestation;
    OptionalNullable<VisualReviewRecord> visual_review;
    Extensions extensions;

    bool operator==(const ScopedProofWitness& other) const = default;
};

struct AlternateWitnessBundle {
    std::optional<std::string> artifact_hash;
    OptionalNullable<RuntimeObservation> observation;
    ScopedProofWitness witness;
    Extensions extensions;

    bool operator==(const AlternateWitnessBundle& other) const = default;
};

struct WitnessBundle {
    EUContractGraph contract;
    std::optional<std::string> artifact_hash;
    OptionalNullable<RuntimeObservation> observation;
    ScopedProofWitness witness;
    std::optional<PolicyId> expected_policy_id;
    OptionalNullable<AlternateWitnessBundle> react;
    Extensions extensions;

    bool operator==(const WitnessBundle& other) const = default;
};

struct OfflineProofVerifySummary {
    std::string witness_id;
    std::string artifact_hash;
    std::optional<std::string> observation_hash;
    std::string rule_set_rev;

    bool operator==(const OfflineProofVerifySummary& other) const = default;
};

struct OfflineBundleVerifySummary {
    std::string project_id;
    std::string key_id;
    std::string visual_contract_hash;
    OfflineProofVerifySummary primary;
    std::optional<OfflineProofVerifySummary> react;

    bool operator==(const OfflineBundleVerifySummary& other) const = default;
};

kaiwu::base::Json to_json(const SourcePartition& v);
kaiwu::base::Json to_json(const SourceObligation& v);
kaiwu::base::Json to_json(const SourceManifest& v);
kaiwu::base::Json to_json(const CoverageReport& v);
kaiwu::base::Json to_json(const ComputedToken& v);
kaiwu::base::Json to_json(const ViewportMeasurement& v);
kaiwu::base::Json to_json(const InteractionReplayResult& v);
kaiwu::base::Json to_json(const ScrollSample& v);
kaiwu::base::Json to_json(const ScrollProbeResult& v);
kaiwu::base::Json to_json(const WebGLProbeResult& v);
kaiwu::base::Json to_json(const KitSliderMeasurement& v);
kaiwu::base::Json to_json(const KitSliderProbeResult& v);
kaiwu::base::Json to_json(const VisualCompositionProbe& v);
kaiwu::base::Json to_json(const ContrastViolation& v);
kaiwu::base::Json to_json(const VisualContrastProbe& v);
kaiwu::base::Json to_json(const MotionCraftProbe& v);
kaiwu::base::Json to_json(const ElementRect& v);
kaiwu::base::Json to_json(const LockedNodeSentinel& v);
kaiwu::base::Json to_json(const LockedScrollAnchor& v);
kaiwu::base::Json to_json(const LockedProxy& v);
kaiwu::base::Json to_json(const LockedGeometrySnapshot& v);
kaiwu::base::Json to_json(const RuntimeEnvironment& v);
kaiwu::base::Json to_json(const AstAudit& v);
kaiwu::base::Json to_json(const VisualShot& v);
kaiwu::base::Json to_json(const ExtensibleAttestation& v);
kaiwu::base::Json to_json(const RuntimeObservation& v);
kaiwu::base::Json to_json(const RuleEvaluationResult& v);
kaiwu::base::Json to_json(const VisualReviewRecord& v);
kaiwu::base::Json to_json(const KaiwuPermissions& v);
kaiwu::base::Json to_json(const WitnessCoverage& v);
kaiwu::base::Json to_json(const WitnessRuleSummary& v);
kaiwu::base::Json to_json(const ScopedProofWitness& v);
kaiwu::base::Json to_json(const AlternateWitnessBundle& v);
kaiwu::base::Json to_json(const WitnessBundle& v);
kaiwu::base::Json to_json(const OfflineProofVerifySummary& v);
kaiwu::base::Json to_json(const OfflineBundleVerifySummary& v);

template <> SourcePartition from_json<SourcePartition>(const kaiwu::base::Json& j);
template <> SourceObligation from_json<SourceObligation>(const kaiwu::base::Json& j);
template <> SourceManifest from_json<SourceManifest>(const kaiwu::base::Json& j);
template <> CoverageReport from_json<CoverageReport>(const kaiwu::base::Json& j);
template <> ComputedToken from_json<ComputedToken>(const kaiwu::base::Json& j);
template <> ViewportMeasurement from_json<ViewportMeasurement>(const kaiwu::base::Json& j);
template <> InteractionReplayResult from_json<InteractionReplayResult>(const kaiwu::base::Json& j);
template <> ScrollSample from_json<ScrollSample>(const kaiwu::base::Json& j);
template <> ScrollProbeResult from_json<ScrollProbeResult>(const kaiwu::base::Json& j);
template <> WebGLProbeResult from_json<WebGLProbeResult>(const kaiwu::base::Json& j);
template <> KitSliderMeasurement from_json<KitSliderMeasurement>(const kaiwu::base::Json& j);
template <> KitSliderProbeResult from_json<KitSliderProbeResult>(const kaiwu::base::Json& j);
template <> VisualCompositionProbe from_json<VisualCompositionProbe>(const kaiwu::base::Json& j);
template <> ContrastViolation from_json<ContrastViolation>(const kaiwu::base::Json& j);
template <> VisualContrastProbe from_json<VisualContrastProbe>(const kaiwu::base::Json& j);
template <> MotionCraftProbe from_json<MotionCraftProbe>(const kaiwu::base::Json& j);
template <> ElementRect from_json<ElementRect>(const kaiwu::base::Json& j);
template <> LockedNodeSentinel from_json<LockedNodeSentinel>(const kaiwu::base::Json& j);
template <> LockedScrollAnchor from_json<LockedScrollAnchor>(const kaiwu::base::Json& j);
template <> LockedProxy from_json<LockedProxy>(const kaiwu::base::Json& j);
template <> LockedGeometrySnapshot from_json<LockedGeometrySnapshot>(const kaiwu::base::Json& j);
template <> RuntimeEnvironment from_json<RuntimeEnvironment>(const kaiwu::base::Json& j);
template <> AstAudit from_json<AstAudit>(const kaiwu::base::Json& j);
template <> VisualShot from_json<VisualShot>(const kaiwu::base::Json& j);
template <> ExtensibleAttestation from_json<ExtensibleAttestation>(const kaiwu::base::Json& j);
template <> RuntimeObservation from_json<RuntimeObservation>(const kaiwu::base::Json& j);
template <> RuleEvaluationResult from_json<RuleEvaluationResult>(const kaiwu::base::Json& j);
template <> VisualReviewRecord from_json<VisualReviewRecord>(const kaiwu::base::Json& j);
template <> KaiwuPermissions from_json<KaiwuPermissions>(const kaiwu::base::Json& j);
template <> WitnessCoverage from_json<WitnessCoverage>(const kaiwu::base::Json& j);
template <> WitnessRuleSummary from_json<WitnessRuleSummary>(const kaiwu::base::Json& j);
template <> ScopedProofWitness from_json<ScopedProofWitness>(const kaiwu::base::Json& j);
template <> AlternateWitnessBundle from_json<AlternateWitnessBundle>(const kaiwu::base::Json& j);
template <> WitnessBundle from_json<WitnessBundle>(const kaiwu::base::Json& j);
template <> OfflineProofVerifySummary from_json<OfflineProofVerifySummary>(const kaiwu::base::Json& j);
template <> OfflineBundleVerifySummary from_json<OfflineBundleVerifySummary>(const kaiwu::base::Json& j);

std::string compute_observation_core_hash_value(const kaiwu::base::Json& obs_val);

void verify_collector_attestation_value(
    const kaiwu::base::Json& obs_val,
    std::string_view visual_contract_hash,
    std::string_view artifact_hash,
    std::string_view public_key_pem);

OfflineBundleVerifySummary verify_witness_bundle_offline_value(
    const kaiwu::base::Json& bundle_val,
    std::string_view public_key_pem);

} // namespace kaiwu::contracts
