use kaiwu_contracts::{BranchId, FalsificationTarget, RuleDomain, SpatialTier, WebGLProbeResult};

use crate::model::{has_probe, sample_viewports, unique, wire_name};

use super::{
    Evaluation, Fail, NotApplicable, Pass, RegisteredRule, RuleContext,
    Threshold::{Flag, Numeric},
    Thresholds, Unknown, metric_number, spatial_budget_tier,
};

pub(super) const RULES: [RegisteredRule; 4] = [
    RegisteredRule::new(
        "S3D-01",
        "Single GPU context",
        RuleDomain::ThreeD,
        true,
        &[],
        &[("max_active_contexts", Numeric(1.0))],
        context_budget,
    ),
    RegisteredRule::new(
        "S3D-02",
        "GPU frame and resource budget",
        RuleDomain::ThreeD,
        true,
        &["webgl-budget"],
        &[
            ("max_draw_calls", Numeric(120.0)),
            ("max_triangles", Numeric(150_000.0)),
            ("max_undisposed_resources_delta", Numeric(0.0)),
            ("require_pause_when_hidden", Flag(true)),
        ],
        frame_budget,
    ),
    RegisteredRule::new(
        "S3D-03",
        "Tier 2 DOM alignment",
        RuleDomain::ThreeD,
        true,
        &["webgl-budget", "viewport-layout"],
        &[
            ("max_dom_sync_drift_px", Numeric(2.0)),
            ("max_occluded_text_eus", Numeric(0.0)),
        ],
        dom_sync,
    ),
    RegisteredRule::new(
        "S3D-04",
        "Context-loss and motion degradation",
        RuleDomain::ThreeD,
        true,
        &[],
        &[
            ("max_fallback_ms", Numeric(300.0)),
            ("require_reduced_motion", Flag(true)),
        ],
        degradation,
    ),
];

fn context_budget(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let limit = thresholds.number("max_active_contexts");
    let primary = context.contract.primary_branch == BranchId::Spatial3d;
    let stages = context.contract.nodes.iter().any(|node| {
        node.rendered
            && node.spatial.as_ref().is_some_and(|spatial| {
                matches!(
                    spatial.tier,
                    SpatialTier::DomSynced3d | SpatialTier::ScrollStage3d
                )
            })
    });
    if primary && !stages {
        return Evaluation::new(Fail, "rendered_gpu_stages=0",
            "SPATIAL_3D primaryBranch requires at least one rendered DOM_SYNCED_3D or SCROLL_STAGE_3D node")
            .target_if(true, FalsificationTarget::RuleApplicability);
    }
    let Some(webgl) = budget_sample(context) else {
        return Evaluation::new(
            Unknown,
            "webgl-budget",
            "WebGL context measurements are missing.",
        );
    };
    let active = webgl.active_contexts;
    if primary && active != 1 {
        return Evaluation::measured(
            false,
            format!("active_contexts={active}/1"),
            "SPATIAL_3D requires exactly one measured WebGL context.",
        );
    }
    Evaluation::measured(
        active as f64 <= limit,
        format!("active_contexts={active}/{}", metric_number(limit)),
        "Count live GPU contexts across the artifact.",
    )
}

fn budget_sample<'a>(context: &RuleContext<'a>) -> Option<&'a WebGLProbeResult> {
    context
        .observation
        .and_then(|obs| obs.webgl.as_ref())
        .filter(|_| has_probe(context.observation, "webgl-budget"))
}

fn software_only(context: &RuleContext<'_>) -> bool {
    let mut tiers = context
        .contract
        .nodes
        .iter()
        .filter_map(|node| node.spatial.as_ref().map(|s| s.tier))
        .peekable();
    context.contract.primary_branch != BranchId::Spatial3d
        && tiers.peek().is_some()
        && tiers.all(|tier| matches!(tier, SpatialTier::TwoD | SpatialTier::Css3d))
        && budget_sample(context).is_some_and(|webgl| webgl.active_contexts == 0)
}

fn frame_budget(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let policy_draw = thresholds.number("max_draw_calls");
    let policy_triangles = thresholds.number("max_triangles");
    let resources = thresholds.number("max_undisposed_resources_delta");
    let must_pause = thresholds.flag("require_pause_when_hidden");
    let tier = spatial_budget_tier(context.contract).map_or_else(|| "default".into(), wire_name);
    if software_only(context) {
        return Evaluation::new(
            NotApplicable,
            format!("tier={tier}, active_contexts=0"),
            "The declared 2D/CSS scene has no observed GPU context.",
        );
    }
    let Some(webgl) = budget_sample(context).filter(|webgl| webgl.active_contexts > 0) else {
        return Evaluation::new(
            Unknown,
            format!("tier={tier}, webgl-budget"),
            "A live GPU frame sample is required.",
        );
    };
    let budgets = || {
        context
            .contract
            .nodes
            .iter()
            .filter_map(|node| node.spatial.as_ref())
    };
    let draw = budgets()
        .filter_map(|spatial| spatial.max_draw_calls)
        .map(|n| n as f64)
        .fold(policy_draw, f64::min);
    let triangles = budgets()
        .filter_map(|spatial| spatial.max_triangles)
        .map(|n| n as f64)
        .fold(policy_triangles, f64::min);
    let passed = webgl.max_draw_calls_per_frame as f64 <= draw
        && webgl.max_triangles_per_frame as f64 <= triangles
        && webgl.undisposed_resources_delta as f64 <= resources
        && (!must_pause || webgl.paused_when_hidden);
    Evaluation::measured(
        passed,
        format!(
            "tier={tier}, draw_calls={}/{}, triangles={}/{}, resources_delta={}, paused={}",
            webgl.max_draw_calls_per_frame,
            metric_number(draw),
            webgl.max_triangles_per_frame,
            metric_number(triangles),
            webgl.undisposed_resources_delta,
            webgl.paused_when_hidden
        ),
        "Frame budget, resource disposal, and hidden-scene pause are measured requirements.",
    )
}

fn dom_sync(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let max_drift = thresholds.number("max_dom_sync_drift_px");
    let max_occluded = thresholds.number("max_occluded_text_eus");
    let tier2: Vec<_> = context
        .contract
        .nodes
        .iter()
        .filter_map(|node| {
            let spatial = node.spatial.as_ref()?;
            (spatial.tier == SpatialTier::DomSynced3d).then_some((&node.id, spatial))
        })
        .collect();
    if tier2.is_empty() {
        return Evaluation::new(
            NotApplicable,
            "tier_2_eus=0",
            "No DOM-synced Tier 2 EU is declared.",
        );
    }
    let views = sample_viewports(context.observation);
    let webgl = context
        .observation
        .filter(|obs| {
            !obs.missing_probes
                .iter()
                .any(|probe| probe == "webgl-projection")
        })
        .and_then(|obs| obs.webgl.as_ref())
        .filter(|webgl| webgl.active_contexts > 0);
    let Some((webgl, views)) = webgl.zip(views) else {
        return Evaluation::new(
            Unknown,
            "dom-sync",
            "Tier 2 requires live GPU measurements and text visibility at all breakpoints.",
        )
        .ids(tier2.iter().map(|(id, _)| *id));
    };
    let drift = webgl.max_dom_sync_drift_px;
    let limit = tier2
        .iter()
        .filter_map(|(_, spatial)| spatial.max_sync_drift_px)
        .fold(max_drift, f64::min);
    let occluded = unique(views.iter().flat_map(|view| &view.occluded_text_eu_ids));
    let count = occluded.len();
    let drifted = drift > limit;
    let ids = tier2
        .iter()
        .filter(|_| drifted)
        .map(|(id, _)| *id)
        .chain(occluded);
    Evaluation::measured(
        !drifted && count as f64 <= max_occluded,
        format!(
            "dom_sync_drift_px={}/{}, occluded_eus={count}",
            metric_number(drift),
            metric_number(limit)
        ),
        "Tier 2 projections must stay aligned with their DOM proxies while text remains visible.",
    )
    .ids(ids)
}

fn degradation(context: &RuleContext<'_>, thresholds: &mut Thresholds<'_>) -> Evaluation {
    let limit = thresholds.number("max_fallback_ms");
    let require_motion = thresholds.flag("require_reduced_motion");
    let Some((obs, webgl)) = context
        .observation
        .and_then(|obs| obs.webgl.as_ref().map(|gl| (obs, gl)))
    else {
        return Evaluation::new(
            Unknown,
            "webgl-context-loss",
            "Context loss and reduced-motion evidence are missing.",
        );
    };
    let reduced = webgl.reduced_motion_zeroed;
    if require_motion {
        if !has_probe(Some(obs), "reduced-motion") {
            return Evaluation::new(
                Unknown,
                "reduced-motion",
                "Reduced-motion execution evidence is missing.",
            );
        }
        if !obs.ast_audit.has_reduced_motion_query || !reduced {
            return Evaluation::measured(
                false,
                format!("reduced_motion={reduced}"),
                "A reduced-motion media query and suppression of animation are required.",
            );
        }
    }
    if software_only(context) {
        return if require_motion {
            Evaluation::new(
                Pass,
                "reduced_motion=true",
                "The declared 2D/CSS scene suppresses animation under reduced motion.",
            )
        } else {
            Evaluation::new(
                NotApplicable,
                "active_contexts=0",
                "The 2D/CSS scene has no GPU context and reduced motion is optional.",
            )
        };
    }
    if !has_probe(Some(obs), "webgl-context-loss") {
        return Evaluation::new(
            Unknown,
            "webgl-context-loss",
            "Context-loss execution evidence is missing.",
        );
    }
    let visible = webgl.context_lost_fallback_visible;
    let elapsed = webgl.context_lost_fallback_ms;
    if visible && elapsed.is_none() {
        return Evaluation::new(
            Unknown,
            "fallback_timing",
            "Visible fallback has no timing evidence.",
        );
    }
    Evaluation::measured(
        visible && elapsed.is_some_and(|elapsed| elapsed <= limit),
        format!(
            "fallback_ms={}/{}, visible={visible}, reduced_motion={reduced}",
            elapsed.map_or_else(|| "null".into(), metric_number),
            metric_number(limit)
        ),
        "Context loss must yield visible fallback within budget, and reduced motion must suppress animation.",
    )
}
