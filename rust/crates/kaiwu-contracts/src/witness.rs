use std::{collections::BTreeMap, ops::Deref};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};

use crate::{
    AdmissionStatus, AttestationSignature, CausalEdgeType, ContractError, EUContractGraph,
    Extensions, FalsificationTarget, ParamValue, PolicyId, RuleVerdict, SchemaVersion,
    compute_key_id, compute_rule_set_rev, compute_visual_contract_hash_value, hash_canonical_value,
    load_kaiwu_policy, present_nullable, verify_payload_signature,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SourceModality {
    Requirement,
    Web,
    Image,
    Video,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SourcePartition {
    pub partition_id: String,
    pub label: String,
    pub anchor: String,
    pub required: bool,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SourceObligation {
    pub obligation_id: String,
    pub rule_id: String,
    pub target_role: String,
    pub mandatory: bool,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SourceManifest {
    pub manifest_id: String,
    pub modality: SourceModality,
    pub source_hash: String,
    pub frozen_at: String,
    pub partitions: Vec<SourcePartition>,
    pub obligations: Vec<SourceObligation>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CoverageReport {
    pub manifest_id: String,
    pub total_partitions: u64,
    pub covered_partition_ids: Vec<String>,
    pub uncovered_partition_ids: Vec<String>,
    pub total_obligations: u64,
    pub fulfilled_obligation_ids: Vec<String>,
    pub unfulfilled_obligation_ids: Vec<String>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Viewport {
    #[serde(rename = "1440x900")]
    Desktop,
    #[serde(rename = "768x1024")]
    Tablet,
    #[serde(rename = "390x844")]
    Mobile,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ComputedToken {
    pub declared: bool,
    pub referenced: bool,
    pub resolved_value: String,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ViewportMeasurement {
    pub viewport: Viewport,
    pub client_width: u64,
    pub scroll_width: u64,
    pub horizontal_overflow_px: f64,
    pub bound_eu_ids: Vec<String>,
    pub duplicate_eu_ids: Vec<String>,
    pub text_node_count: u64,
    pub interactive_control_count: u64,
    pub non_allowed_bitmap_area_ratio: f64,
    pub defensive_microcopy_hits: Vec<String>,
    pub computed_tokens: BTreeMap<String, ComputedToken>,
    pub occluded_text_eu_ids: Vec<String>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InteractionReplayResult {
    pub edge_id: String,
    pub edge_type: CausalEdgeType,
    pub executed: bool,
    pub passed: bool,
    pub detail: String,
    pub metrics: BTreeMap<String, ParamValue>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScrollSample {
    pub scroll_y: f64,
    pub chapters: BTreeMap<String, f64>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScrollProbeResult {
    pub samples: Vec<ScrollSample>,
    pub monotonic: bool,
    pub reached_end: bool,
    pub detail: String,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WebGLProbeResult {
    pub active_contexts: u64,
    pub max_draw_calls_per_frame: u64,
    pub max_triangles_per_frame: u64,
    pub undisposed_resources_delta: i64,
    pub paused_when_hidden: bool,
    pub max_dom_sync_drift_px: f64,
    #[serde(deserialize_with = "Option::deserialize")]
    pub context_lost_fallback_ms: Option<f64>,
    pub context_lost_fallback_visible: bool,
    pub reduced_motion_zeroed: bool,
    #[serde(deserialize_with = "Option::deserialize")]
    pub telemetry_p95_frame_ms: Option<f64>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SliderExtremum {
    Min,
    Default,
    Max,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KitSliderMeasurement {
    pub preset: SliderExtremum,
    pub console_errors: u64,
    pub overflow_px: f64,
    pub passed: bool,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KitSliderProbeResult {
    pub component_id: String,
    pub extremes_tested: Vec<KitSliderMeasurement>,
    pub global_style_leaks: u64,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VisualCompositionProbe {
    pub viewport: Viewport,
    pub viewport_height: f64,
    pub doc_height: f64,
    pub header_height: f64,
    pub header_ratio: f64,
    pub first_fold_doc_ratio: f64,
    pub clipped_text_eu_ids: Vec<String>,
    pub zero_size_interactive_count: u64,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContrastViolation {
    pub eu_id: String,
    pub text_preview: String,
    pub ratio: f64,
    pub required: f64,
    pub is_large_text: bool,
    pub foreground: String,
    pub background: String,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VisualContrastProbe {
    pub checked_nodes: u64,
    #[serde(deserialize_with = "Option::deserialize")]
    pub min_observed_ratio: Option<f64>,
    pub violations: Vec<ContrastViolation>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MotionCraftProbe {
    pub layout_thrash_properties: Vec<String>,
    pub transition_all_count: u64,
    #[serde(deserialize_with = "Option::deserialize")]
    pub interaction_p95_frame_ms: Option<f64>,
    pub max_neighbor_jitter_px: f64,
    #[serde(deserialize_with = "Option::deserialize")]
    pub first_response_ms: Option<f64>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub max_settle_ms: Option<f64>,
    pub interruptible_passed: bool,
    pub stuck_animations_count: u64,
    pub reduced_motion_settled: bool,
    pub sampled_controls: u64,
    #[serde(default)]
    pub violated_eu_ids: Vec<String>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ElementRect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LockedNodeSentinel {
    pub eu_id: String,
    pub rect: ElementRect,
    pub style_signature: String,
    pub hit_testable: bool,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct LockedScrollAnchor {
    pub id: String,
    pub top: f64,
    pub height: f64,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct LockedProxy {
    pub id: String,
    pub rect: ElementRect,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LockedGeometrySnapshot {
    pub viewport: Viewport,
    pub doc_width: f64,
    pub doc_height: f64,
    pub locked_nodes: Vec<LockedNodeSentinel>,
    pub scroll_anchors: Vec<LockedScrollAnchor>,
    pub proxies: Vec<LockedProxy>,
    pub sentinel_digest: String,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeEnvironment {
    pub chromium_version: String,
    pub platform: String,
    pub webgl_renderer: String,
    pub headless: bool,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AstAudit {
    pub passed: bool,
    pub static_trace_ids: Vec<String>,
    pub forbidden_patterns_found: Vec<String>,
    pub has_reduced_motion_query: bool,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct VisualShot {
    pub label: String,
    pub file: String,
    pub sha256: String,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ExtensibleAttestation {
    #[serde(flatten)]
    pub attestation: AttestationSignature,
    #[serde(flatten)]
    pub extensions: Extensions,
}

impl Deref for ExtensibleAttestation {
    type Target = AttestationSignature;

    fn deref(&self) -> &Self::Target {
        &self.attestation
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeObservation {
    pub schema_version: SchemaVersion,
    pub observation_id: String,
    pub observed_at: String,
    pub contract_hash: String,
    pub artifact_hash: String,
    pub verifier_rev: String,
    pub env: RuntimeEnvironment,
    pub executed_probes: Vec<String>,
    pub missing_probes: Vec<String>,
    pub console_errors: Vec<String>,
    pub external_requests_blocked: Vec<String>,
    pub ast_audit: AstAudit,
    pub viewports: Vec<ViewportMeasurement>,
    pub interactions: Vec<InteractionReplayResult>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub scroll: Option<ScrollProbeResult>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub webgl: Option<WebGLProbeResult>,
    pub kit_probes: Vec<KitSliderProbeResult>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub visual_composition: Option<Vec<VisualCompositionProbe>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present_nullable"
    )]
    pub visual_contrast: Option<Option<VisualContrastProbe>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present_nullable"
    )]
    pub motion_craft: Option<Option<MotionCraftProbe>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub locked_geometry: Option<Vec<LockedGeometrySnapshot>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reused_probes: Option<Vec<String>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present_nullable"
    )]
    pub reused_from_observation_hash: Option<Option<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub visual_shots: Option<Vec<VisualShot>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present_nullable"
    )]
    pub observation_hash: Option<Option<String>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present_nullable"
    )]
    pub collector_attestation: Option<Option<ExtensibleAttestation>>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RuleDomain {
    Uiux,
    Web,
    #[serde(rename = "3d")]
    ThreeD,
    Kit,
    Visual,
    Motion,
    General,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum RuleSeverity {
    Blocker,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleEvaluationResult {
    pub rule_id: String,
    pub domain: RuleDomain,
    pub name: String,
    pub severity: RuleSeverity,
    pub verdict: RuleVerdict,
    pub metric: String,
    pub detail: String,
    pub violated_node_ids: Vec<String>,
    pub thresholds_used: Vec<String>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub falsification_target: Option<FalsificationTarget>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum EngineeringVerdict {
    Pass,
    Fail,
    Unknown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum VisualReviewStatus {
    Pending,
    SignedOff,
    Rejected,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VisualReviewRecord {
    pub review_id: String,
    pub artifact_hash: String,
    pub visual_contract_hash: String,
    pub status: VisualReviewStatus,
    pub reviewer: String,
    pub reviewed_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KaiwuPermissions {
    pub preview: bool,
    pub staging_share: bool,
    pub production_export: bool,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AdjudicationTier {
    Tier0Readjudicate,
    Tier1Partial,
    #[default]
    Tier2Full,
}

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BaseObservationTier {
    Tier2Full,
    #[default]
    None,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WitnessCoverage {
    pub total_obligations: u64,
    pub measured_obligations: u64,
    pub uncovered_obligations: Vec<String>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WitnessRuleSummary {
    pub total_active: u64,
    pub passed: u64,
    pub failed: u64,
    pub unknown: u64,
    pub not_applicable: u64,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScopedProofWitness {
    pub schema_version: SchemaVersion,
    pub witness_id: String,
    pub issued_at: String,
    pub project_id: String,
    pub snapshot_revision: String,
    pub contract_hash: String,
    pub artifact_hash: String,
    pub rule_set_rev: String,
    pub verifier_rev: String,
    pub assumption_rev: String,
    pub env: RuntimeEnvironment,
    pub coverage: WitnessCoverage,
    pub summary: WitnessRuleSummary,
    pub rule_results: Vec<RuleEvaluationResult>,
    pub admission: AdmissionStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub policy_id: Option<PolicyId>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present_nullable"
    )]
    pub observation_hash: Option<Option<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub visual_contract_hash: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub engineering: Option<EngineeringVerdict>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub visual: Option<VisualReviewStatus>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub permissions: Option<KaiwuPermissions>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub adjudication_tier: Option<AdjudicationTier>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub base_observation_tier: Option<BaseObservationTier>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present_nullable"
    )]
    pub reused_observation_from_rev: Option<Option<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reused_probes: Option<Vec<String>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present_nullable"
    )]
    pub parent_observation_hash: Option<Option<String>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present_nullable"
    )]
    pub collector_attestation: Option<Option<ExtensibleAttestation>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present_nullable"
    )]
    pub witness_attestation: Option<Option<ExtensibleAttestation>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present_nullable"
    )]
    pub visual_review: Option<Option<VisualReviewRecord>>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AlternateWitnessBundle {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub artifact_hash: Option<String>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present_nullable"
    )]
    pub observation: Option<Option<RuntimeObservation>>,
    pub witness: ScopedProofWitness,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WitnessBundle {
    pub contract: EUContractGraph,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub artifact_hash: Option<String>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present_nullable"
    )]
    pub observation: Option<Option<RuntimeObservation>>,
    pub witness: ScopedProofWitness,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expected_policy_id: Option<PolicyId>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "present_nullable"
    )]
    pub react: Option<Option<AlternateWitnessBundle>>,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OfflineProofVerifySummary {
    pub witness_id: String,
    pub artifact_hash: String,
    pub observation_hash: Option<String>,
    pub rule_set_rev: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OfflineBundleVerifySummary {
    pub project_id: String,
    pub key_id: String,
    pub visual_contract_hash: String,
    pub primary: OfflineProofVerifySummary,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub react: Option<OfflineProofVerifySummary>,
}

pub fn compute_observation_core_hash_value(obs_val: &Value) -> Result<String, ContractError> {
    let mut core = object(obs_val, "observation")?.clone();
    core.remove("observationHash");
    core.remove("collectorAttestation");
    Ok(hash_canonical_value(&Value::Object(core)))
}

pub fn verify_collector_attestation_value(
    obs_val: &Value,
    visual_contract_hash: &str,
    artifact_hash: &str,
    public_key_pem: &str,
) -> Result<(), ContractError> {
    let observation = object(obs_val, "observation")?;
    let observation_hash = compute_observation_core_hash_value(obs_val)?;
    if let Some(declared) = observation
        .get("observationHash")
        .filter(|hash| !hash.is_null())
    {
        ensure(
            declared.as_str() == Some(observation_hash.as_str()),
            "observationHash",
            "does not match the canonical observation",
        )?;
    }
    ensure(
        text(observation, "artifactHash")? == artifact_hash,
        "artifactHash",
        "observation belongs to a different artifact",
    )?;
    let observed_at = text(observation, "observedAt")?;
    let payload = json!({
        "observationId": text(observation, "observationId")?,
        "observationHash": observation_hash,
        "visualContractHash": visual_contract_hash,
        "artifactHash": artifact_hash,
        "verifierRev": text(observation, "verifierRev")?,
        "observedAt": observed_at,
    });
    let attestation = attestation(observation, "collectorAttestation")?;
    ensure(
        attestation.signed_at == observed_at,
        "collectorAttestation.signedAt",
        "does not match observedAt",
    )?;
    verify_attestation(
        &payload,
        &attestation,
        public_key_pem,
        "collector attestation",
    )
}

/// Verify the signed bindings and attestations of the primary and optional React proof.
///
/// For persisted bundles, use [`crate::parse_canonical_json`] to construct the Value.
pub fn verify_witness_bundle_offline_value(
    bundle_val: &Value,
    public_key_pem: &str,
) -> Result<OfflineBundleVerifySummary, ContractError> {
    let bundle = object(bundle_val, "bundle")?;
    let contract_val = field(bundle, "contract")?;
    let contract_raw = object(contract_val, "contract")?;
    let contract: EUContractGraph = serde_json::from_value(contract_val.clone())?;
    contract
        .validate()
        .map_err(|issues| ContractError::invalid("contract", issues.join("\n")))?;
    let expected_policy_id = bundle
        .get("expectedPolicyId")
        .map(|value| serde_json::from_value::<PolicyId>(value.clone()))
        .transpose()?;
    let bindings = ContractBindings {
        project_id: &contract.project_id,
        revision: &contract.revision,
        contract_hash: hash_canonical_value(contract_val),
        visual_contract_hash: compute_visual_contract_hash_value(contract_val)?,
        assumption_rev: hash_canonical_value(field(contract_raw, "assumptions")?),
        expected_policy_id,
    };

    let verify_part = |raw, part| {
        verify_proof(raw, &bindings, public_key_pem).map_err(|source| ContractError::Proof {
            part,
            source: Box::new(source),
        })
    };
    let primary = verify_part(bundle, "primary")?;
    let react = bundle
        .get("react")
        .map(|proof| verify_part(object(proof, "react")?, "React"))
        .transpose()?;

    Ok(OfflineBundleVerifySummary {
        project_id: bindings.project_id.into(),
        key_id: compute_key_id(public_key_pem),
        visual_contract_hash: bindings.visual_contract_hash,
        primary,
        react,
    })
}

struct ContractBindings<'a> {
    project_id: &'a str,
    revision: &'a str,
    contract_hash: String,
    visual_contract_hash: String,
    assumption_rev: String,
    expected_policy_id: Option<PolicyId>,
}

fn verify_proof(
    proof: &Map<String, Value>,
    bindings: &ContractBindings<'_>,
    public_key_pem: &str,
) -> Result<OfflineProofVerifySummary, ContractError> {
    let witness_val = field(proof, "witness")?;
    let witness_raw = object(witness_val, "witness")?;
    let witness: ScopedProofWitness = serde_json::from_value(witness_val.clone())?;
    let artifact_hash = text(proof, "artifactHash")?;
    ensure(
        witness.schema_version == SchemaVersion::V36,
        "schemaVersion",
        "expected a v3.6 scoped proof witness",
    )?;
    ensure(
        witness.project_id == bindings.project_id,
        "projectId",
        "witness belongs to a different project",
    )?;
    ensure(
        witness.snapshot_revision == bindings.revision,
        "snapshotRevision",
        "witness belongs to a different revision",
    )?;
    ensure(
        witness.visual_contract_hash.as_deref() == Some(bindings.visual_contract_hash.as_str()),
        "visualContractHash",
        "does not match the visual contract",
    )?;
    ensure(
        witness.contract_hash == bindings.contract_hash,
        "contractHash",
        "does not match the full contract",
    )?;
    ensure(
        witness.artifact_hash == artifact_hash,
        "artifactHash",
        "witness belongs to a different artifact",
    )?;
    ensure(
        witness.assumption_rev == bindings.assumption_rev,
        "assumptionRev",
        "does not match the assumption ledger",
    )?;

    let policy_id = witness.policy_id.unwrap_or_default();
    ensure(
        bindings
            .expected_policy_id
            .is_none_or(|expected| expected == policy_id),
        "policyId",
        "does not match the expected policy",
    )?;
    let policy = load_kaiwu_policy(policy_id)?;
    let rule_ids: Vec<_> = witness
        .rule_results
        .iter()
        .map(|rule| rule.rule_id.as_str())
        .collect();
    ensure(
        witness.rule_set_rev == compute_rule_set_rev(&rule_ids, &policy)?,
        "ruleSetRev",
        "does not match the policy and rule IDs",
    )?;

    let observation_hash = verify_proof_observation(
        proof.get("observation"),
        &witness,
        witness_raw,
        bindings,
        public_key_pem,
    )?;
    // Retain the original fields, including explicit nulls and unknown entries, in the signed core.
    let mut witness_core = witness_raw.clone();
    witness_core.remove("witnessId");
    witness_core.remove("witnessAttestation");
    let payload = json!({
        "observationHash": witness_core.get("observationHash"),
        "witnessCore": witness_core,
    });
    ensure(
        witness.witness_id == hash_canonical_value(&payload),
        "witnessId",
        "does not match the canonical witness payload",
    )?;
    let attestation = attestation(witness_raw, "witnessAttestation")?;
    verify_attestation(
        &payload,
        &attestation,
        public_key_pem,
        "witness attestation",
    )?;

    Ok(OfflineProofVerifySummary {
        witness_id: witness.witness_id,
        artifact_hash: artifact_hash.into(),
        observation_hash,
        rule_set_rev: witness.rule_set_rev,
    })
}

fn verify_proof_observation(
    observation_val: Option<&Value>,
    witness: &ScopedProofWitness,
    witness_raw: &Map<String, Value>,
    bindings: &ContractBindings<'_>,
    public_key_pem: &str,
) -> Result<Option<String>, ContractError> {
    let observation_val = observation_val.filter(|value| !value.is_null());
    let observation_hash = witness.observation_hash.as_ref().and_then(Option::as_deref);
    let collector = witness
        .collector_attestation
        .as_ref()
        .and_then(Option::as_ref);
    let reused_from_rev = witness
        .reused_observation_from_rev
        .as_ref()
        .and_then(Option::as_deref);
    let parent_hash = witness
        .parent_observation_hash
        .as_ref()
        .and_then(Option::as_deref);
    let probes = witness.reused_probes.as_deref().unwrap_or_default();
    let reuse = witness.adjudication_tier == Some(AdjudicationTier::Tier0Readjudicate);
    if witness.base_observation_tier != Some(BaseObservationTier::Tier2Full) {
        ensure(
            observation_val.is_none()
                && observation_hash.is_none()
                && collector.is_none()
                && reused_from_rev.is_none()
                && parent_hash.is_none()
                && probes.is_empty()
                && !reuse,
            "observationHash",
            "witness has no authenticated base observation",
        )?;
        return Ok(None);
    }

    let raw = observation_val.ok_or_else(|| {
        ContractError::invalid("observation", "signed runtime observation is required")
    })?;
    let observation: RuntimeObservation = serde_json::from_value(raw.clone())?;
    let obs = object(raw, "observation")?;
    let reviewing_same_revision = reused_from_rev == Some(bindings.revision);
    if reuse {
        ensure(
            reused_from_rev.is_some_and(|rev| !rev.is_empty()),
            "reusedObservationFromRev",
            "full observation reuse requires the source revision",
        )?;
        if reviewing_same_revision {
            let review = witness.visual_review.as_ref().and_then(Option::as_ref);
            ensure(
                review.is_some_and(|review| {
                    review.artifact_hash == witness.artifact_hash
                        && review.visual_contract_hash == bindings.visual_contract_hash
                }),
                "visualReview",
                "current-revision reuse requires a matching visual review",
            )?;
        }
    } else {
        ensure(
            reused_from_rev.is_none(),
            "reusedObservationFromRev",
            "unexpected full observation reuse",
        )?;
    }
    ensure(
        (reuse && !reviewing_same_revision) || observation.contract_hash == bindings.contract_hash,
        "observation.contractHash",
        "observation belongs to a different contract",
    )?;
    ensure(
        observation.verifier_rev == witness.verifier_rev
            && hash_canonical_value(field(obs, "env")?)
                == hash_canonical_value(field(witness_raw, "env")?),
        "observation",
        "verifier revision or environment does not match the witness",
    )?;
    ensure(
        observation.reused_probes.as_deref().unwrap_or_default() == probes
            && observation
                .reused_from_observation_hash
                .as_ref()
                .and_then(Option::as_deref)
                == parent_hash,
        "observation",
        "probe provenance does not match the witness",
    )?;
    ensure(
        observation_hash == Some(text(obs, "observationHash")?),
        "observationHash",
        "does not match the witness",
    )?;
    verify_collector_attestation_value(
        raw,
        &bindings.visual_contract_hash,
        &witness.artifact_hash,
        public_key_pem,
    )?;
    ensure(
        collector.is_some()
            && hash_canonical_value(field(obs, "collectorAttestation")?)
                == hash_canonical_value(field(witness_raw, "collectorAttestation")?),
        "collectorAttestation",
        "observation and witness collector attestations differ",
    )?;
    Ok(observation_hash.map(str::to_owned))
}

fn object<'a>(value: &'a Value, name: &str) -> Result<&'a Map<String, Value>, ContractError> {
    value
        .as_object()
        .ok_or_else(|| ContractError::invalid(name, "expected a JSON object"))
}

fn field<'a>(obj: &'a Map<String, Value>, name: &str) -> Result<&'a Value, ContractError> {
    obj.get(name)
        .ok_or_else(|| ContractError::invalid(name, "required field is missing"))
}

fn text<'a>(obj: &'a Map<String, Value>, name: &str) -> Result<&'a str, ContractError> {
    field(obj, name)?
        .as_str()
        .filter(|text| !text.is_empty())
        .ok_or_else(|| ContractError::invalid(name, "expected a nonempty string"))
}

fn attestation(
    obj: &Map<String, Value>,
    name: &str,
) -> Result<AttestationSignature, ContractError> {
    serde_json::from_value(field(obj, name)?.clone())
        .map_err(|error| ContractError::invalid(name, error.to_string()))
}

fn verify_attestation(
    payload: &Value,
    signature: &AttestationSignature,
    public_key_pem: &str,
    name: &str,
) -> Result<(), ContractError> {
    verify_payload_signature(payload, signature, public_key_pem)
        .map_err(|error| ContractError::invalid(name, error.to_string()))
}

fn ensure(condition: bool, field: &str, detail: &str) -> Result<(), ContractError> {
    if condition {
        Ok(())
    } else {
        Err(ContractError::invalid(field, detail))
    }
}
