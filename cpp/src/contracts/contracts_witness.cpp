#include "contracts/witness.hpp"
#include "contracts/hash.hpp"
#include "contracts/json_helpers.hpp"
#include "contracts/policy.hpp"
#include "contracts/signing.hpp"

#include <algorithm>

namespace kaiwu::contracts {

using namespace detail;

namespace {

const JsonObject& witness_object(const Json& value, std::string_view name) {
    if (!value.is_object()) {
        throw ContractError::invalid(std::string(name), "expected a JSON object");
    }
    return value.as_object();
}

const Json& witness_field(const JsonObject& obj, std::string_view name) {
    const Json* v = obj.get(name);
    if (!v) {
        throw ContractError::invalid(std::string(name), "required field is missing");
    }
    return *v;
}

std::string_view witness_text(const JsonObject& obj, std::string_view name) {
    const Json& v = witness_field(obj, name);
    if (!v.is_string() || v.as_string().empty()) {
        throw ContractError::invalid(std::string(name), "expected a nonempty string");
    }
    return v.as_string();
}

AttestationSignature witness_attestation(const JsonObject& obj, std::string_view name) {
    const Json& v = witness_field(obj, name);
    try {
        return from_json<AttestationSignature>(v);
    } catch (const std::exception& err) {
        throw ContractError::invalid(std::string(name), err.what());
    }
}

void verify_attestation_named(
    const Json& payload,
    const AttestationSignature& sig,
    std::string_view public_key_pem,
    std::string_view name) {
    try {
        verify_payload_signature(payload, sig, public_key_pem);
    } catch (const std::exception& err) {
        throw ContractError::invalid(std::string(name), err.what());
    }
}

void ensure_cond(bool condition, std::string_view field, std::string_view detail_msg) {
    if (!condition) {
        throw ContractError::invalid(std::string(field), std::string(detail_msg));
    }
}

struct ContractBindings {
    std::string_view project_id;
    std::string_view revision;
    std::string contract_hash;
    std::string visual_contract_hash;
    std::string assumption_rev;
    std::optional<PolicyId> expected_policy_id;
};

std::optional<std::string> verify_proof_observation(
    const Json* observation_val_ptr,
    const ScopedProofWitness& witness,
    const JsonObject& witness_raw,
    const ContractBindings& bindings,
    std::string_view public_key_pem) {
    const Json* obs_val = (observation_val_ptr && !observation_val_ptr->is_null())
        ? observation_val_ptr
        : nullptr;
    const std::string* obs_hash = witness.observation_hash.ptr();
    const ExtensibleAttestation* collector = witness.collector_attestation.ptr();
    const std::string* reused_from_rev = witness.reused_observation_from_rev.ptr();
    const std::string* parent_hash = witness.parent_observation_hash.ptr();
    const std::vector<std::string> empty_probes;
    const auto& probes = witness.reused_probes.has_value() ? *witness.reused_probes : empty_probes;
    bool reuse = witness.adjudication_tier.has_value()
        && *witness.adjudication_tier == AdjudicationTier::Tier0Readjudicate;

    if (!witness.base_observation_tier.has_value()
        || *witness.base_observation_tier != BaseObservationTier::Tier2Full) {
        ensure_cond(
            obs_val == nullptr
                && obs_hash == nullptr
                && collector == nullptr
                && reused_from_rev == nullptr
                && parent_hash == nullptr
                && probes.empty()
                && !reuse,
            "observationHash",
            "witness has no authenticated base observation");
        return std::nullopt;
    }

    if (!obs_val) {
        throw ContractError::invalid("observation", "signed runtime observation is required");
    }

    RuntimeObservation observation = from_json<RuntimeObservation>(*obs_val);
    const auto& obs = witness_object(*obs_val, "observation");
    bool reviewing_same_revision = (reused_from_rev != nullptr && *reused_from_rev == bindings.revision);

    if (reuse) {
        ensure_cond(
            reused_from_rev != nullptr && !reused_from_rev->empty(),
            "reusedObservationFromRev",
            "full observation reuse requires the source revision");
        if (reviewing_same_revision) {
            const VisualReviewRecord* review = witness.visual_review.ptr();
            ensure_cond(
                review != nullptr
                    && review->artifact_hash == witness.artifact_hash
                    && review->visual_contract_hash == bindings.visual_contract_hash,
                "visualReview",
                "current-revision reuse requires a matching visual review");
        }
    } else {
        ensure_cond(reused_from_rev == nullptr, "reusedObservationFromRev", "unexpected full observation reuse");
    }

    ensure_cond(
        (reuse && !reviewing_same_revision) || observation.contract_hash == bindings.contract_hash,
        "observation.contractHash",
        "observation belongs to a different contract");
    ensure_cond(
        observation.verifier_rev == witness.verifier_rev
            && hash_canonical_value(witness_field(obs, "env"))
                == hash_canonical_value(witness_field(witness_raw, "env")),
        "observation",
        "verifier revision or environment does not match the witness");

    const auto& obs_reused_probes = observation.reused_probes.has_value()
        ? *observation.reused_probes
        : empty_probes;
    const std::string* obs_parent = observation.reused_from_observation_hash.ptr();
    bool parent_match = (obs_parent == nullptr && parent_hash == nullptr)
        || (obs_parent != nullptr && parent_hash != nullptr && *obs_parent == *parent_hash);
    ensure_cond(obs_reused_probes == probes && parent_match, "observation", "probe provenance does not match the witness");
    ensure_cond(
        obs_hash != nullptr && *obs_hash == witness_text(obs, "observationHash"),
        "observationHash",
        "does not match the witness");

    verify_collector_attestation_value(
        *obs_val,
        bindings.visual_contract_hash,
        witness.artifact_hash,
        public_key_pem);

    ensure_cond(
        collector != nullptr
            && hash_canonical_value(witness_field(obs, "collectorAttestation"))
                == hash_canonical_value(witness_field(witness_raw, "collectorAttestation")),
        "collectorAttestation",
        "observation and witness collector attestations differ");

    return obs_hash ? std::optional<std::string>(*obs_hash) : std::nullopt;
}

OfflineProofVerifySummary verify_proof(
    const JsonObject& proof,
    const ContractBindings& bindings,
    std::string_view public_key_pem) {
    const Json& witness_val = witness_field(proof, "witness");
    const auto& witness_raw = witness_object(witness_val, "witness");
    ScopedProofWitness witness = from_json<ScopedProofWitness>(witness_val);
    std::string_view artifact_hash = witness_text(proof, "artifactHash");

    ensure_cond(witness.schema_version == SchemaVersion::V36, "schemaVersion", "expected a v3.6 scoped proof witness");
    ensure_cond(witness.project_id == bindings.project_id, "projectId", "witness belongs to a different project");
    ensure_cond(witness.snapshot_revision == bindings.revision, "snapshotRevision", "witness belongs to a different revision");
    ensure_cond(
        witness.visual_contract_hash.has_value()
            && *witness.visual_contract_hash == bindings.visual_contract_hash,
        "visualContractHash",
        "does not match the visual contract");
    ensure_cond(witness.contract_hash == bindings.contract_hash, "contractHash", "does not match the full contract");
    ensure_cond(witness.artifact_hash == artifact_hash, "artifactHash", "witness belongs to a different artifact");
    ensure_cond(witness.assumption_rev == bindings.assumption_rev, "assumptionRev", "does not match the assumption ledger");

    PolicyId policy_id = witness.policy_id.value_or(PolicyId::StandardV36);
    ensure_cond(
        !bindings.expected_policy_id.has_value() || *bindings.expected_policy_id == policy_id,
        "policyId",
        "does not match the expected policy");
    KaiwuPolicy policy = load_kaiwu_policy(policy_id);
    std::vector<std::string_view> rule_ids;
    rule_ids.reserve(witness.rule_results.size());
    for (const auto& rule : witness.rule_results) rule_ids.push_back(rule.rule_id);
    ensure_cond(
        witness.rule_set_rev == compute_rule_set_rev(rule_ids, policy),
        "ruleSetRev",
        "does not match the policy and rule IDs");

    auto observation_hash = verify_proof_observation(
        proof.get("observation"),
        witness,
        witness_raw,
        bindings,
        public_key_pem);

    JsonObject witness_core = witness_raw;
    witness_core.erase("witnessId");
    witness_core.erase("witnessAttestation");
    Json obs_hash_val = witness_core.get("observationHash")
        ? *witness_core.get("observationHash")
        : Json::null();
    Json payload = Json::object({
        {"observationHash", std::move(obs_hash_val)},
        {"witnessCore", Json(std::move(witness_core))},
    });
    ensure_cond(
        witness.witness_id == hash_canonical_value(payload),
        "witnessId",
        "does not match the canonical witness payload");
    AttestationSignature att = witness_attestation(witness_raw, "witnessAttestation");
    verify_attestation_named(payload, att, public_key_pem, "witness attestation");

    return OfflineProofVerifySummary{
        std::move(witness.witness_id),
        std::string(artifact_hash),
        std::move(observation_hash),
        std::move(witness.rule_set_rev),
    };
}

// --- Enum tables ---

constexpr EnumPair<SourceModality> kSourceModalityTable[] = {
    {SourceModality::Requirement, "requirement"},
    {SourceModality::Web, "web"},
    {SourceModality::Image, "image"},
    {SourceModality::Video, "video"},
};
constexpr EnumPair<Viewport> kViewportTable[] = {
    {Viewport::Desktop, "1440x900"},
    {Viewport::Tablet, "768x1024"},
    {Viewport::Mobile, "390x844"},
};
constexpr EnumPair<SliderExtremum> kSliderExtremumTable[] = {
    {SliderExtremum::Min, "min"},
    {SliderExtremum::Default, "default"},
    {SliderExtremum::Max, "max"},
};
constexpr EnumPair<RuleDomain> kRuleDomainTable[] = {
    {RuleDomain::Uiux, "uiux"},
    {RuleDomain::Web, "web"},
    {RuleDomain::ThreeD, "3d"},
    {RuleDomain::Kit, "kit"},
    {RuleDomain::Visual, "visual"},
    {RuleDomain::Motion, "motion"},
    {RuleDomain::General, "general"},
};
constexpr EnumPair<RuleSeverity> kRuleSeverityTable[] = {
    {RuleSeverity::Blocker, "BLOCKER"},
};
constexpr EnumPair<EngineeringVerdict> kEngineeringVerdictTable[] = {
    {EngineeringVerdict::Pass, "PASS"},
    {EngineeringVerdict::Fail, "FAIL"},
    {EngineeringVerdict::Unknown, "UNKNOWN"},
};
constexpr EnumPair<VisualReviewStatus> kVisualReviewStatusTable[] = {
    {VisualReviewStatus::Pending, "PENDING"},
    {VisualReviewStatus::SignedOff, "SIGNED_OFF"},
    {VisualReviewStatus::Rejected, "REJECTED"},
};
constexpr EnumPair<AdjudicationTier> kAdjudicationTierTable[] = {
    {AdjudicationTier::Tier0Readjudicate, "tier0_readjudicate"},
    {AdjudicationTier::Tier1Partial, "tier1_partial"},
    {AdjudicationTier::Tier2Full, "tier2_full"},
};
constexpr EnumPair<BaseObservationTier> kBaseObservationTierTable[] = {
    {BaseObservationTier::Tier2Full, "tier2_full"},
    {BaseObservationTier::None, "none"},
};

// --- Declarative struct schemas ---

constexpr auto kSourcePartitionSchema = [](auto& io, auto& v) {
    io.req("partitionId", v.partition_id)
      .req("label", v.label)
      .req("anchor", v.anchor)
      .req("required", v.required);
};
constexpr auto kSourceObligationSchema = [](auto& io, auto& v) {
    io.req("obligationId", v.obligation_id)
      .req("ruleId", v.rule_id)
      .req("targetRole", v.target_role)
      .req("mandatory", v.mandatory);
};
constexpr auto kSourceManifestSchema = [](auto& io, auto& v) {
    io.req("manifestId", v.manifest_id)
      .req("modality", v.modality)
      .req("sourceHash", v.source_hash)
      .req("frozenAt", v.frozen_at)
      .req("partitions", v.partitions)
      .req("obligations", v.obligations);
};
constexpr auto kCoverageReportSchema = [](auto& io, auto& v) {
    io.req("manifestId", v.manifest_id)
      .req("totalPartitions", v.total_partitions)
      .req("coveredPartitionIds", v.covered_partition_ids)
      .req("uncoveredPartitionIds", v.uncovered_partition_ids)
      .req("totalObligations", v.total_obligations)
      .req("fulfilledObligationIds", v.fulfilled_obligation_ids)
      .req("unfulfilledObligationIds", v.unfulfilled_obligation_ids);
};
constexpr auto kComputedTokenSchema = [](auto& io, auto& v) {
    io.req("declared", v.declared)
      .req("referenced", v.referenced)
      .req("resolvedValue", v.resolved_value);
};
constexpr auto kViewportMeasurementSchema = [](auto& io, auto& v) {
    io.req("viewport", v.viewport)
      .req("clientWidth", v.client_width)
      .req("scrollWidth", v.scroll_width)
      .req("horizontalOverflowPx", v.horizontal_overflow_px)
      .req("boundEuIds", v.bound_eu_ids)
      .req("duplicateEuIds", v.duplicate_eu_ids)
      .req("textNodeCount", v.text_node_count)
      .req("interactiveControlCount", v.interactive_control_count)
      .req("nonAllowedBitmapAreaRatio", v.non_allowed_bitmap_area_ratio)
      .req("defensiveMicrocopyHits", v.defensive_microcopy_hits)
      .req("computedTokens", v.computed_tokens)
      .req("occludedTextEuIds", v.occluded_text_eu_ids);
};
constexpr auto kInteractionReplayResultSchema = [](auto& io, auto& v) {
    io.req("edgeId", v.edge_id)
      .req("edgeType", v.edge_type)
      .req("executed", v.executed)
      .req("passed", v.passed)
      .req("detail", v.detail)
      .req("metrics", v.metrics);
};
constexpr auto kScrollSampleSchema = [](auto& io, auto& v) {
    io.req("scrollY", v.scroll_y).req("chapters", v.chapters);
};
constexpr auto kScrollProbeResultSchema = [](auto& io, auto& v) {
    io.req("samples", v.samples)
      .req("monotonic", v.monotonic)
      .req("reachedEnd", v.reached_end)
      .req("detail", v.detail);
};
constexpr auto kWebGLProbeResultSchema = [](auto& io, auto& v) {
    io.req("activeContexts", v.active_contexts)
      .req("maxDrawCallsPerFrame", v.max_draw_calls_per_frame)
      .req("maxTrianglesPerFrame", v.max_triangles_per_frame)
      .req("undisposedResourcesDelta", v.undisposed_resources_delta)
      .req("pausedWhenHidden", v.paused_when_hidden)
      .req("maxDomSyncDriftPx", v.max_dom_sync_drift_px)
      .req_null("contextLostFallbackMs", v.context_lost_fallback_ms)
      .req("contextLostFallbackVisible", v.context_lost_fallback_visible)
      .req("reducedMotionZeroed", v.reduced_motion_zeroed)
      .req_null("telemetryP95FrameMs", v.telemetry_p95_frame_ms);
};
constexpr auto kKitSliderMeasurementSchema = [](auto& io, auto& v) {
    io.req("preset", v.preset)
      .req("consoleErrors", v.console_errors)
      .req("overflowPx", v.overflow_px)
      .req("passed", v.passed);
};
constexpr auto kKitSliderProbeResultSchema = [](auto& io, auto& v) {
    io.req("componentId", v.component_id)
      .req("extremesTested", v.extremes_tested)
      .req("globalStyleLeaks", v.global_style_leaks);
};
constexpr auto kVisualCompositionProbeSchema = [](auto& io, auto& v) {
    io.req("viewport", v.viewport)
      .req("viewportHeight", v.viewport_height)
      .req("docHeight", v.doc_height)
      .req("headerHeight", v.header_height)
      .req("headerRatio", v.header_ratio)
      .req("firstFoldDocRatio", v.first_fold_doc_ratio)
      .req("clippedTextEuIds", v.clipped_text_eu_ids)
      .req("zeroSizeInteractiveCount", v.zero_size_interactive_count);
};
constexpr auto kContrastViolationSchema = [](auto& io, auto& v) {
    io.req("euId", v.eu_id)
      .req("textPreview", v.text_preview)
      .req("ratio", v.ratio)
      .req("required", v.required)
      .req("isLargeText", v.is_large_text)
      .req("foreground", v.foreground)
      .req("background", v.background);
};
constexpr auto kVisualContrastProbeSchema = [](auto& io, auto& v) {
    io.req("checkedNodes", v.checked_nodes)
      .req_null("minObservedRatio", v.min_observed_ratio)
      .req("violations", v.violations);
};
constexpr auto kMotionCraftProbeSchema = [](auto& io, auto& v) {
    io.req("layoutThrashProperties", v.layout_thrash_properties)
      .req("transitionAllCount", v.transition_all_count)
      .req_null("interactionP95FrameMs", v.interaction_p95_frame_ms)
      .req("maxNeighborJitterPx", v.max_neighbor_jitter_px)
      .req_null("firstResponseMs", v.first_response_ms)
      .req_null("maxSettleMs", v.max_settle_ms)
      .req("interruptiblePassed", v.interruptible_passed)
      .req("stuckAnimationsCount", v.stuck_animations_count)
      .req("reducedMotionSettled", v.reduced_motion_settled)
      .req("sampledControls", v.sampled_controls)
      .req_or_default("violatedEuIds", v.violated_eu_ids);
};
constexpr auto kElementRectSchema = [](auto& io, auto& v) {
    io.req("x", v.x).req("y", v.y).req("width", v.width).req("height", v.height);
};
constexpr auto kLockedNodeSentinelSchema = [](auto& io, auto& v) {
    io.req("euId", v.eu_id)
      .req("rect", v.rect)
      .req("styleSignature", v.style_signature)
      .req("hitTestable", v.hit_testable);
};
constexpr auto kLockedScrollAnchorSchema = [](auto& io, auto& v) {
    io.req("id", v.id).req("top", v.top).req("height", v.height);
};
constexpr auto kLockedProxySchema = [](auto& io, auto& v) {
    io.req("id", v.id).req("rect", v.rect);
};
constexpr auto kLockedGeometrySnapshotSchema = [](auto& io, auto& v) {
    io.req("viewport", v.viewport)
      .req("docWidth", v.doc_width)
      .req("docHeight", v.doc_height)
      .req("lockedNodes", v.locked_nodes)
      .req("scrollAnchors", v.scroll_anchors)
      .req("proxies", v.proxies)
      .req("sentinelDigest", v.sentinel_digest);
};
constexpr auto kRuntimeEnvironmentSchema = [](auto& io, auto& v) {
    io.req("chromiumVersion", v.chromium_version)
      .req("platform", v.platform)
      .req("webglRenderer", v.webgl_renderer)
      .req("headless", v.headless);
};
constexpr auto kAstAuditSchema = [](auto& io, auto& v) {
    io.req("passed", v.passed)
      .req("staticTraceIds", v.static_trace_ids)
      .req("forbiddenPatternsFound", v.forbidden_patterns_found)
      .req("hasReducedMotionQuery", v.has_reduced_motion_query);
};
constexpr auto kVisualShotSchema = [](auto& io, auto& v) {
    io.req("label", v.label).req("file", v.file).req("sha256", v.sha256);
};
constexpr auto kRuntimeObservationSchema = [](auto& io, auto& v) {
    io.req("schemaVersion", v.schema_version)
      .req("observationId", v.observation_id)
      .req("observedAt", v.observed_at)
      .req("contractHash", v.contract_hash)
      .req("artifactHash", v.artifact_hash)
      .req("verifierRev", v.verifier_rev)
      .req("env", v.env)
      .req("executedProbes", v.executed_probes)
      .req("missingProbes", v.missing_probes)
      .req("consoleErrors", v.console_errors)
      .req("externalRequestsBlocked", v.external_requests_blocked)
      .req("astAudit", v.ast_audit)
      .req("viewports", v.viewports)
      .req("interactions", v.interactions)
      .req_null("scroll", v.scroll)
      .req_null("webgl", v.webgl)
      .req("kitProbes", v.kit_probes)
      .opt("visualComposition", v.visual_composition)
      .opt_null("visualContrast", v.visual_contrast)
      .opt_null("motionCraft", v.motion_craft)
      .opt("lockedGeometry", v.locked_geometry)
      .opt("reusedProbes", v.reused_probes)
      .opt_null("reusedFromObservationHash", v.reused_from_observation_hash)
      .opt("visualShots", v.visual_shots)
      .opt_null("observationHash", v.observation_hash)
      .opt_null("collectorAttestation", v.collector_attestation);
};
constexpr auto kRuleEvaluationResultSchema = [](auto& io, auto& v) {
    io.req("ruleId", v.rule_id)
      .req("domain", v.domain)
      .req("name", v.name)
      .req("severity", v.severity)
      .req("verdict", v.verdict)
      .req("metric", v.metric)
      .req("detail", v.detail)
      .req("violatedNodeIds", v.violated_node_ids)
      .req("thresholdsUsed", v.thresholds_used)
      .req_null("falsificationTarget", v.falsification_target);
};
constexpr auto kVisualReviewRecordSchema = [](auto& io, auto& v) {
    io.req("reviewId", v.review_id)
      .req("artifactHash", v.artifact_hash)
      .req("visualContractHash", v.visual_contract_hash)
      .req("status", v.status)
      .req("reviewer", v.reviewer)
      .req("reviewedAt", v.reviewed_at)
      .opt("notes", v.notes);
};
constexpr auto kKaiwuPermissionsSchema = [](auto& io, auto& v) {
    io.req("preview", v.preview)
      .req("stagingShare", v.staging_share)
      .req("productionExport", v.production_export);
};
constexpr auto kWitnessCoverageSchema = [](auto& io, auto& v) {
    io.req("totalObligations", v.total_obligations)
      .req("measuredObligations", v.measured_obligations)
      .req("uncoveredObligations", v.uncovered_obligations);
};
constexpr auto kWitnessRuleSummarySchema = [](auto& io, auto& v) {
    io.req("totalActive", v.total_active)
      .req("passed", v.passed)
      .req("failed", v.failed)
      .req("unknown", v.unknown)
      .req("notApplicable", v.not_applicable);
};
constexpr auto kScopedProofWitnessSchema = [](auto& io, auto& v) {
    io.req("schemaVersion", v.schema_version)
      .req("witnessId", v.witness_id)
      .req("issuedAt", v.issued_at)
      .req("projectId", v.project_id)
      .req("snapshotRevision", v.snapshot_revision)
      .req("contractHash", v.contract_hash)
      .req("artifactHash", v.artifact_hash)
      .req("ruleSetRev", v.rule_set_rev)
      .req("verifierRev", v.verifier_rev)
      .req("assumptionRev", v.assumption_rev)
      .req("env", v.env)
      .req("coverage", v.coverage)
      .req("summary", v.summary)
      .req("ruleResults", v.rule_results)
      .req("admission", v.admission)
      .opt("policyId", v.policy_id)
      .opt_null("observationHash", v.observation_hash)
      .opt("visualContractHash", v.visual_contract_hash)
      .opt("engineering", v.engineering)
      .opt("visual", v.visual)
      .opt("permissions", v.permissions)
      .opt("adjudicationTier", v.adjudication_tier)
      .opt("baseObservationTier", v.base_observation_tier)
      .opt_null("reusedObservationFromRev", v.reused_observation_from_rev)
      .opt("reusedProbes", v.reused_probes)
      .opt_null("parentObservationHash", v.parent_observation_hash)
      .opt_null("collectorAttestation", v.collector_attestation)
      .opt_null("witnessAttestation", v.witness_attestation)
      .opt_null("visualReview", v.visual_review);
};
constexpr auto kAlternateWitnessBundleSchema = [](auto& io, auto& v) {
    io.opt("artifactHash", v.artifact_hash)
      .opt_null("observation", v.observation)
      .req("witness", v.witness);
};
constexpr auto kWitnessBundleSchema = [](auto& io, auto& v) {
    io.req("contract", v.contract)
      .opt("artifactHash", v.artifact_hash)
      .opt_null("observation", v.observation)
      .req("witness", v.witness)
      .opt("expectedPolicyId", v.expected_policy_id)
      .opt_null("react", v.react);
};
constexpr auto kOfflineProofVerifySummarySchema = [](auto& io, auto& v) {
    io.req("witnessId", v.witness_id)
      .req("artifactHash", v.artifact_hash)
      .req_null("observationHash", v.observation_hash)
      .req("ruleSetRev", v.rule_set_rev);
};
constexpr auto kOfflineBundleVerifySummarySchema = [](auto& io, auto& v) {
    io.req("projectId", v.project_id)
      .req("keyId", v.key_id)
      .req("visualContractHash", v.visual_contract_hash)
      .req("primary", v.primary)
      .opt("react", v.react);
};

} // namespace

// Enum conversions

std::string_view to_string(SourceModality v) { return enum_to_string(v, kSourceModalityTable, "modality", "SourceModality"); }
std::string_view to_string(Viewport v) { return enum_to_string(v, kViewportTable, "viewport", "Viewport"); }
std::string_view to_string(SliderExtremum v) { return enum_to_string(v, kSliderExtremumTable, "preset", "SliderExtremum"); }
std::string_view to_string(RuleDomain v) { return enum_to_string(v, kRuleDomainTable, "domain", "RuleDomain"); }
std::string_view to_string(RuleSeverity v) { return enum_to_string(v, kRuleSeverityTable, "severity", "RuleSeverity"); }
std::string_view to_string(EngineeringVerdict v) { return enum_to_string(v, kEngineeringVerdictTable, "engineering", "EngineeringVerdict"); }
std::string_view to_string(VisualReviewStatus v) { return enum_to_string(v, kVisualReviewStatusTable, "visual", "VisualReviewStatus"); }
std::string_view to_string(AdjudicationTier v) { return enum_to_string(v, kAdjudicationTierTable, "adjudicationTier", "AdjudicationTier"); }
std::string_view to_string(BaseObservationTier v) { return enum_to_string(v, kBaseObservationTierTable, "baseObservationTier", "BaseObservationTier"); }

Json to_json(SourceModality v) { return Json(to_string(v)); }
Json to_json(Viewport v) { return Json(to_string(v)); }
Json to_json(SliderExtremum v) { return Json(to_string(v)); }
Json to_json(RuleDomain v) { return Json(to_string(v)); }
Json to_json(RuleSeverity v) { return Json(to_string(v)); }
Json to_json(EngineeringVerdict v) { return Json(to_string(v)); }
Json to_json(VisualReviewStatus v) { return Json(to_string(v)); }
Json to_json(AdjudicationTier v) { return Json(to_string(v)); }
Json to_json(BaseObservationTier v) { return Json(to_string(v)); }

template <> SourceModality from_json<SourceModality>(const Json& j) { return enum_from_json(j, kSourceModalityTable, "SourceModality"); }
template <> Viewport from_json<Viewport>(const Json& j) { return enum_from_json(j, kViewportTable, "Viewport"); }
template <> SliderExtremum from_json<SliderExtremum>(const Json& j) { return enum_from_json(j, kSliderExtremumTable, "SliderExtremum"); }
template <> RuleDomain from_json<RuleDomain>(const Json& j) { return enum_from_json(j, kRuleDomainTable, "RuleDomain"); }
template <> RuleSeverity from_json<RuleSeverity>(const Json& j) { return enum_from_json(j, kRuleSeverityTable, "RuleSeverity"); }
template <> EngineeringVerdict from_json<EngineeringVerdict>(const Json& j) { return enum_from_json(j, kEngineeringVerdictTable, "EngineeringVerdict"); }
template <> VisualReviewStatus from_json<VisualReviewStatus>(const Json& j) { return enum_from_json(j, kVisualReviewStatusTable, "VisualReviewStatus"); }
template <> AdjudicationTier from_json<AdjudicationTier>(const Json& j) { return enum_from_json(j, kAdjudicationTierTable, "AdjudicationTier"); }
template <> BaseObservationTier from_json<BaseObservationTier>(const Json& j) { return enum_from_json(j, kBaseObservationTierTable, "BaseObservationTier"); }

// Struct JSON codecs

Json to_json(const SourcePartition& v) { return encode_ext(v, kSourcePartitionSchema); }
template <> SourcePartition from_json<SourcePartition>(const Json& j) { return decode_ext<SourcePartition>(j, "SourcePartition", kSourcePartitionSchema); }

Json to_json(const SourceObligation& v) { return encode_ext(v, kSourceObligationSchema); }
template <> SourceObligation from_json<SourceObligation>(const Json& j) { return decode_ext<SourceObligation>(j, "SourceObligation", kSourceObligationSchema); }

Json to_json(const SourceManifest& v) { return encode_ext(v, kSourceManifestSchema); }
template <> SourceManifest from_json<SourceManifest>(const Json& j) { return decode_ext<SourceManifest>(j, "SourceManifest", kSourceManifestSchema); }

Json to_json(const CoverageReport& v) { return encode_ext(v, kCoverageReportSchema); }
template <> CoverageReport from_json<CoverageReport>(const Json& j) { return decode_ext<CoverageReport>(j, "CoverageReport", kCoverageReportSchema); }

Json to_json(const ComputedToken& v) { return encode_ext(v, kComputedTokenSchema); }
template <> ComputedToken from_json<ComputedToken>(const Json& j) { return decode_ext<ComputedToken>(j, "ComputedToken", kComputedTokenSchema); }

Json to_json(const ViewportMeasurement& v) { return encode_ext(v, kViewportMeasurementSchema); }
template <> ViewportMeasurement from_json<ViewportMeasurement>(const Json& j) { return decode_ext<ViewportMeasurement>(j, "ViewportMeasurement", kViewportMeasurementSchema); }

Json to_json(const InteractionReplayResult& v) { return encode_ext(v, kInteractionReplayResultSchema); }
template <> InteractionReplayResult from_json<InteractionReplayResult>(const Json& j) { return decode_ext<InteractionReplayResult>(j, "InteractionReplayResult", kInteractionReplayResultSchema); }

Json to_json(const ScrollSample& v) { return encode_ext(v, kScrollSampleSchema); }
template <> ScrollSample from_json<ScrollSample>(const Json& j) { return decode_ext<ScrollSample>(j, "ScrollSample", kScrollSampleSchema); }

Json to_json(const ScrollProbeResult& v) { return encode_ext(v, kScrollProbeResultSchema); }
template <> ScrollProbeResult from_json<ScrollProbeResult>(const Json& j) { return decode_ext<ScrollProbeResult>(j, "ScrollProbeResult", kScrollProbeResultSchema); }

Json to_json(const WebGLProbeResult& v) { return encode_ext(v, kWebGLProbeResultSchema); }
template <> WebGLProbeResult from_json<WebGLProbeResult>(const Json& j) { return decode_ext<WebGLProbeResult>(j, "WebGLProbeResult", kWebGLProbeResultSchema); }

Json to_json(const KitSliderMeasurement& v) { return encode_ext(v, kKitSliderMeasurementSchema); }
template <> KitSliderMeasurement from_json<KitSliderMeasurement>(const Json& j) { return decode_ext<KitSliderMeasurement>(j, "KitSliderMeasurement", kKitSliderMeasurementSchema); }

Json to_json(const KitSliderProbeResult& v) { return encode_ext(v, kKitSliderProbeResultSchema); }
template <> KitSliderProbeResult from_json<KitSliderProbeResult>(const Json& j) { return decode_ext<KitSliderProbeResult>(j, "KitSliderProbeResult", kKitSliderProbeResultSchema); }

Json to_json(const VisualCompositionProbe& v) { return encode_ext(v, kVisualCompositionProbeSchema); }
template <> VisualCompositionProbe from_json<VisualCompositionProbe>(const Json& j) { return decode_ext<VisualCompositionProbe>(j, "VisualCompositionProbe", kVisualCompositionProbeSchema); }

Json to_json(const ContrastViolation& v) { return encode_ext(v, kContrastViolationSchema); }
template <> ContrastViolation from_json<ContrastViolation>(const Json& j) { return decode_ext<ContrastViolation>(j, "ContrastViolation", kContrastViolationSchema); }

Json to_json(const VisualContrastProbe& v) { return encode_ext(v, kVisualContrastProbeSchema); }
template <> VisualContrastProbe from_json<VisualContrastProbe>(const Json& j) { return decode_ext<VisualContrastProbe>(j, "VisualContrastProbe", kVisualContrastProbeSchema); }

Json to_json(const MotionCraftProbe& v) { return encode_ext(v, kMotionCraftProbeSchema); }
template <> MotionCraftProbe from_json<MotionCraftProbe>(const Json& j) { return decode_ext<MotionCraftProbe>(j, "MotionCraftProbe", kMotionCraftProbeSchema); }

Json to_json(const ElementRect& v) { return encode_ext(v, kElementRectSchema); }
template <> ElementRect from_json<ElementRect>(const Json& j) { return decode_ext<ElementRect>(j, "ElementRect", kElementRectSchema); }

Json to_json(const LockedNodeSentinel& v) { return encode_ext(v, kLockedNodeSentinelSchema); }
template <> LockedNodeSentinel from_json<LockedNodeSentinel>(const Json& j) { return decode_ext<LockedNodeSentinel>(j, "LockedNodeSentinel", kLockedNodeSentinelSchema); }

Json to_json(const LockedScrollAnchor& v) { return encode_ext(v, kLockedScrollAnchorSchema); }
template <> LockedScrollAnchor from_json<LockedScrollAnchor>(const Json& j) { return decode_ext<LockedScrollAnchor>(j, "LockedScrollAnchor", kLockedScrollAnchorSchema); }

Json to_json(const LockedProxy& v) { return encode_ext(v, kLockedProxySchema); }
template <> LockedProxy from_json<LockedProxy>(const Json& j) { return decode_ext<LockedProxy>(j, "LockedProxy", kLockedProxySchema); }

Json to_json(const LockedGeometrySnapshot& v) { return encode_ext(v, kLockedGeometrySnapshotSchema); }
template <> LockedGeometrySnapshot from_json<LockedGeometrySnapshot>(const Json& j) { return decode_ext<LockedGeometrySnapshot>(j, "LockedGeometrySnapshot", kLockedGeometrySnapshotSchema); }

Json to_json(const RuntimeEnvironment& v) { return encode_ext(v, kRuntimeEnvironmentSchema); }
template <> RuntimeEnvironment from_json<RuntimeEnvironment>(const Json& j) { return decode_ext<RuntimeEnvironment>(j, "RuntimeEnvironment", kRuntimeEnvironmentSchema); }

Json to_json(const AstAudit& v) { return encode_ext(v, kAstAuditSchema); }
template <> AstAudit from_json<AstAudit>(const Json& j) { return decode_ext<AstAudit>(j, "AstAudit", kAstAuditSchema); }

Json to_json(const VisualShot& v) { return encode_ext(v, kVisualShotSchema); }
template <> VisualShot from_json<VisualShot>(const Json& j) { return decode_ext<VisualShot>(j, "VisualShot", kVisualShotSchema); }

Json to_json(const ExtensibleAttestation& v) {
    Json base = to_json(v.attestation);
    append_extensions(base.as_object(), v.extensions);
    return base;
}

template <>
ExtensibleAttestation from_json<ExtensibleAttestation>(const Json& j) {
    const auto& obj = require_object(j, "ExtensibleAttestation");
    return ExtensibleAttestation{
        from_json<AttestationSignature>(j),
        collect_extensions(obj, {"keyId", "algorithm", "payloadHash", "signature", "signedAt"}),
    };
}

Json to_json(const RuntimeObservation& v) { return encode_ext(v, kRuntimeObservationSchema); }
template <> RuntimeObservation from_json<RuntimeObservation>(const Json& j) { return decode_ext<RuntimeObservation>(j, "RuntimeObservation", kRuntimeObservationSchema); }

Json to_json(const RuleEvaluationResult& v) { return encode_ext(v, kRuleEvaluationResultSchema); }
template <> RuleEvaluationResult from_json<RuleEvaluationResult>(const Json& j) { return decode_ext<RuleEvaluationResult>(j, "RuleEvaluationResult", kRuleEvaluationResultSchema); }

Json to_json(const VisualReviewRecord& v) { return encode_ext(v, kVisualReviewRecordSchema); }
template <> VisualReviewRecord from_json<VisualReviewRecord>(const Json& j) { return decode_ext<VisualReviewRecord>(j, "VisualReviewRecord", kVisualReviewRecordSchema); }

Json to_json(const KaiwuPermissions& v) { return encode_ext(v, kKaiwuPermissionsSchema); }
template <> KaiwuPermissions from_json<KaiwuPermissions>(const Json& j) { return decode_ext<KaiwuPermissions>(j, "KaiwuPermissions", kKaiwuPermissionsSchema); }

Json to_json(const WitnessCoverage& v) { return encode_ext(v, kWitnessCoverageSchema); }
template <> WitnessCoverage from_json<WitnessCoverage>(const Json& j) { return decode_ext<WitnessCoverage>(j, "WitnessCoverage", kWitnessCoverageSchema); }

Json to_json(const WitnessRuleSummary& v) { return encode_ext(v, kWitnessRuleSummarySchema); }
template <> WitnessRuleSummary from_json<WitnessRuleSummary>(const Json& j) { return decode_ext<WitnessRuleSummary>(j, "WitnessRuleSummary", kWitnessRuleSummarySchema); }

Json to_json(const ScopedProofWitness& v) { return encode_ext(v, kScopedProofWitnessSchema); }
template <> ScopedProofWitness from_json<ScopedProofWitness>(const Json& j) { return decode_ext<ScopedProofWitness>(j, "ScopedProofWitness", kScopedProofWitnessSchema); }

Json to_json(const AlternateWitnessBundle& v) { return encode_ext(v, kAlternateWitnessBundleSchema); }
template <> AlternateWitnessBundle from_json<AlternateWitnessBundle>(const Json& j) { return decode_ext<AlternateWitnessBundle>(j, "AlternateWitnessBundle", kAlternateWitnessBundleSchema); }

Json to_json(const WitnessBundle& v) { return encode_ext(v, kWitnessBundleSchema); }
template <> WitnessBundle from_json<WitnessBundle>(const Json& j) { return decode_ext<WitnessBundle>(j, "WitnessBundle", kWitnessBundleSchema); }

Json to_json(const OfflineProofVerifySummary& v) { return encode_plain(v, kOfflineProofVerifySummarySchema); }
template <> OfflineProofVerifySummary from_json<OfflineProofVerifySummary>(const Json& j) { return decode_plain<OfflineProofVerifySummary>(j, "OfflineProofVerifySummary", kOfflineProofVerifySummarySchema); }

Json to_json(const OfflineBundleVerifySummary& v) { return encode_plain(v, kOfflineBundleVerifySummarySchema); }
template <> OfflineBundleVerifySummary from_json<OfflineBundleVerifySummary>(const Json& j) { return decode_plain<OfflineBundleVerifySummary>(j, "OfflineBundleVerifySummary", kOfflineBundleVerifySummarySchema); }

// Offline verification entrypoints

std::string compute_observation_core_hash_value(const Json& obs_val) {
    JsonObject core = witness_object(obs_val, "observation");
    core.erase("observationHash");
    core.erase("collectorAttestation");
    return hash_canonical_value(Json(std::move(core)));
}

void verify_collector_attestation_value(
    const Json& obs_val,
    std::string_view visual_contract_hash,
    std::string_view artifact_hash,
    std::string_view public_key_pem) {
    const auto& observation = witness_object(obs_val, "observation");
    std::string observation_hash = compute_observation_core_hash_value(obs_val);
    if (const Json* declared = observation.get("observationHash"); declared && !declared->is_null()) {
        ensure_cond(
            declared->is_string() && declared->as_string() == observation_hash,
            "observationHash",
            "does not match the canonical observation");
    }
    ensure_cond(
        witness_text(observation, "artifactHash") == artifact_hash,
        "artifactHash",
        "observation belongs to a different artifact");
    std::string_view observed_at = witness_text(observation, "observedAt");
    Json payload = Json::object({
        {"observationId", Json(witness_text(observation, "observationId"))},
        {"observationHash", Json(observation_hash)},
        {"visualContractHash", Json(visual_contract_hash)},
        {"artifactHash", Json(artifact_hash)},
        {"verifierRev", Json(witness_text(observation, "verifierRev"))},
        {"observedAt", Json(observed_at)},
    });
    AttestationSignature att = witness_attestation(observation, "collectorAttestation");
    ensure_cond(att.signed_at == observed_at, "collectorAttestation.signedAt", "does not match observedAt");
    verify_attestation_named(payload, att, public_key_pem, "collector attestation");
}

OfflineBundleVerifySummary verify_witness_bundle_offline_value(
    const Json& bundle_val,
    std::string_view public_key_pem) {
    const auto& bundle = witness_object(bundle_val, "bundle");
    const Json& contract_val = witness_field(bundle, "contract");
    const auto& contract_raw = witness_object(contract_val, "contract");
    EUContractGraph contract = from_json<EUContractGraph>(contract_val);
    if (auto issues = contract.validate(); !issues.empty()) {
        std::string joined;
        for (size_t i = 0; i < issues.size(); ++i) {
            if (i != 0) joined.push_back('\n');
            joined += issues[i];
        }
        throw ContractError::invalid("contract", std::move(joined));
    }

    std::optional<PolicyId> expected_policy_id;
    if (const Json* ep = bundle.get("expectedPolicyId")) {
        expected_policy_id = from_json<PolicyId>(*ep);
    }

    ContractBindings bindings{
        contract.project_id,
        contract.revision,
        hash_canonical_value(contract_val),
        compute_visual_contract_hash_value(contract_val),
        hash_canonical_value(witness_field(contract_raw, "assumptions")),
        expected_policy_id,
    };

    auto verify_part = [&](const JsonObject& raw, const char* part) -> OfflineProofVerifySummary {
        try {
            return verify_proof(raw, bindings, public_key_pem);
        } catch (const ContractError& err) {
            throw ContractError::proof(part, err);
        }
    };

    OfflineProofVerifySummary primary = verify_part(bundle, "primary");
    std::optional<OfflineProofVerifySummary> react;
    if (const Json* r = bundle.get("react")) {
        react = verify_part(witness_object(*r, "react"), "React");
    }

    return OfflineBundleVerifySummary{
        contract.project_id,
        compute_key_id(public_key_pem),
        std::move(bindings.visual_contract_hash),
        std::move(primary),
        std::move(react),
    };
}

} // namespace kaiwu::contracts
