use std::collections::{BTreeMap, BTreeSet};

use kaiwu_contracts::{
    CausalEdgeType, DomainId, EUContractGraph, FORBIDDEN_DEFENSIVE_MICROCOPY, KitSliderMeasurement,
    KitSliderProbeResult, LockedGeometrySnapshot, MotionCraftProbe, Mutability, RuntimeObservation,
    ScrollProbeResult, ScrollSample, SliderExtremum, SpatialTier, Viewport, ViewportMeasurement,
    WebGLProbeResult, hash_canonical_value,
};
use serde::Deserialize;
use serde_json::{Value, json};

use crate::{
    VerifierError, VerifyRunOptions,
    cdp::{Cdp, VIEWPORTS},
    interactions::{self, Element},
    mark_executed, mark_missing, reuse,
};

pub(crate) async fn exercise(
    page: &mut Cdp,
    options: &VerifyRunOptions,
    observation: &mut RuntimeObservation,
    plan: Option<&reuse::ReusePlan<'_>>,
) -> Result<(), VerifierError> {
    let contract = &options.contract;
    let viewport_args = ViewportArgs::new(contract);
    let locked: Vec<_> = contract
        .nodes
        .iter()
        .filter(|node| node.mutable == Mutability::Locked)
        .collect();
    let locked_ids: Vec<_> = locked.iter().map(|node| node.id.as_str()).collect();
    let mut scene = Scene::default();
    page.reload().await?;
    observation.visual_composition = Some(Vec::new());
    observation.locked_geometry = Some(Vec::new());
    for viewport in VIEWPORTS {
        page.resize(viewport).await?;
        page.frames(4).await?;
        let measured = viewport_args.sample(page, viewport.name).await;
        match measured {
            Ok(measured) => {
                mark_executed(observation, "viewport-layout");
                mark_executed(observation, "token-computed");
                observation.viewports.push(measured);
            }
            Err(error) => {
                mark_missing(observation, "viewport-layout", &error);
                mark_missing(observation, "token-computed", error);
            }
        }
        if let Some(composition) = record(
            observation,
            "visual-composition",
            page.probe("measureVisualComposition", json!([viewport.name]))
                .await,
        ) {
            observation
                .visual_composition
                .as_mut()
                .unwrap()
                .push(composition);
        }
        if let Some(geometry) = record(
            observation,
            "locked-geometry",
            measure_geometry(page, viewport.name, &locked_ids).await,
        ) {
            observation.locked_geometry.as_mut().unwrap().push(geometry);
        }
        if viewport.name == Viewport::Desktop {
            observation.visual_contrast = Some(record(
                observation,
                "visual-contrast",
                page.probe("measureVisualContrast", json!([])).await,
            ));
        }
        if plan.is_none() {
            scene.webgl(page, observation).await;
            scene.projection(page).await;
        }
    }
    let required: Vec<_> = locked
        .into_iter()
        .filter(|node| node.rendered)
        .map(|node| node.id.as_str())
        .collect();
    let reused = plan.is_some_and(|plan| reuse::apply(observation, plan, &required));
    if plan.is_some() && !reused {
        // The new sentinel measurements stand. Capture the scene now that reuse has been denied.
        page.resize(VIEWPORTS[0]).await?;
        page.reload().await?;
        for viewport in VIEWPORTS {
            page.resize(viewport).await?;
            page.frames(4).await?;
            scene.webgl(page, observation).await;
            scene.projection(page).await;
        }
    }
    page.resize(VIEWPORTS[0]).await?;
    if !reused || plan.is_some_and(|plan| plan.replay_interactions) {
        replay_interactions(page, contract, observation, (!reused).then_some(&mut scene)).await;
    }
    if !reused {
        collect_scene(page, contract, observation, &mut scene).await?;
    }
    if options.include_kit_slider_extremes {
        collect_kit(page, contract, observation, &viewport_args).await?;
    }
    Ok(())
}

fn record<T>(
    observation: &mut RuntimeObservation,
    capability: &str,
    measurement: Result<T, VerifierError>,
) -> Option<T> {
    match measurement {
        Ok(sample) => {
            mark_executed(observation, capability);
            Some(sample)
        }
        Err(error) => {
            mark_missing(observation, capability, error);
            None
        }
    }
}

struct ViewportArgs<'a> {
    css_vars: BTreeSet<&'a str>,
    roles: Vec<(&'a str, &'a str)>,
}

impl<'a> ViewportArgs<'a> {
    fn new(contract: &'a EUContractGraph) -> Self {
        let atoms = &contract.atoms;
        let css_vars = [
            &atoms.surface,
            &atoms.typography,
            &atoms.layout,
            &atoms.motion,
            &atoms.spatial3d,
            &atoms.narrative,
        ]
        .into_iter()
        .flat_map(|section| section.values())
        .filter_map(|atom| atom.css_var.as_deref())
        .collect();
        let roles = contract
            .nodes
            .iter()
            .map(|node| (node.id.as_str(), node.role.as_str()))
            .collect();
        Self { css_vars, roles }
    }

    async fn sample(
        &self,
        page: &mut Cdp,
        viewport: Viewport,
    ) -> Result<ViewportMeasurement, VerifierError> {
        page.probe(
            "measureViewport",
            json!([
                viewport,
                self.css_vars,
                self.roles,
                FORBIDDEN_DEFENSIVE_MICROCOPY
            ]),
        )
        .await
    }
}

async fn measure_geometry(
    page: &mut Cdp,
    viewport: Viewport,
    ids: &[&str],
) -> Result<LockedGeometrySnapshot, VerifierError> {
    let mut value: Value = page
        .probe("measureLockedGeometry", json!([viewport, ids]))
        .await?;
    let digest = hash_canonical_value(&value);
    value
        .as_object_mut()
        .ok_or_else(|| VerifierError::Probe("Locked geometry did not return an object".into()))?
        .insert("sentinelDigest".into(), json!(digest));
    Ok(serde_json::from_value(value)?)
}

async fn replay_interactions(
    page: &mut Cdp,
    contract: &EUContractGraph,
    observation: &mut RuntimeObservation,
    mut scene: Option<&mut Scene>,
) {
    let mut focus_loop = false;
    for edge in contract
        .edges
        .iter()
        .filter(|edge| interactions::replayable(edge))
    {
        let measures_focus =
            edge.edge_type == CausalEdgeType::RestoresFocus && !interactions::has_plan(edge);
        focus_loop |= measures_focus;
        let measured = async {
            page.reload().await?;
            interactions::replay(page, edge, contract).await
        }
        .await;
        match measured {
            Ok(replay) => {
                mark_executed(observation, "fsm-replay");
                if measures_focus {
                    mark_executed(observation, "keyboard-focus");
                }
                observation.interactions.push(replay);
                if let Some(scene) = scene.as_deref_mut() {
                    scene.webgl(page, observation).await;
                }
            }
            Err(error) => {
                mark_missing(observation, "fsm-replay", &error);
                if measures_focus {
                    mark_missing(observation, "keyboard-focus", &error);
                }
                observation
                    .interactions
                    .push(interactions::skipped(edge, error.to_string()));
            }
        }
    }
    if !focus_loop {
        let measured = async {
            page.reload().await?;
            interactions::keyboard(page, contract).await
        }
        .await;
        match measured {
            Ok(results) if !results.is_empty() => {
                observation.interactions.extend(results);
                mark_executed(observation, "keyboard-focus");
            }
            Ok(_) => {}
            Err(error) => mark_missing(observation, "keyboard-focus", error),
        }
    }
}

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WebGlSample {
    active_contexts: u64,
    webgl_contexts: u64,
    webgpu_contexts: u64,
    unmonitored_canvases: u64,
    max_draw_calls_per_frame: u64,
    max_triangles_per_frame: u64,
    draw_calls: u64,
    outstanding_resources: i64,
    detached_resources: i64,
    renderer: String,
    frame_times_ms: Vec<f64>,
}

#[derive(Deserialize)]
struct Projection {
    id: String,
    drift: Option<f64>,
}

#[derive(Default)]
struct Scene {
    stats: Vec<WebGlSample>,
    sampled_proxies: BTreeSet<String>,
    projection_error: Option<String>,
    max_drift: f64,
}

impl Scene {
    async fn projection(&mut self, page: &mut Cdp) {
        match page
            .probe::<Vec<Projection>>("measureProjection", json!([]))
            .await
        {
            Ok(values) => {
                for value in values {
                    if let Some(drift) = value.drift {
                        self.max_drift = self.max_drift.max(drift);
                        self.sampled_proxies.insert(value.id);
                    } else {
                        self.projection_error.get_or_insert_with(|| {
                            format!("Invalid or missing data-3d-projected-rect for {}", value.id)
                        });
                    }
                }
            }
            Err(error) => {
                self.projection_error
                    .get_or_insert_with(|| error.to_string());
            }
        }
    }

    async fn webgl(
        &mut self,
        page: &mut Cdp,
        observation: &mut RuntimeObservation,
    ) -> Option<WebGlSample> {
        let sample: WebGlSample = record(observation, "webgl-budget", read_webgl(page).await)?;
        if !sample.renderer.is_empty() {
            observation.env.webgl_renderer.clone_from(&sample.renderer);
        }
        self.stats.push(sample.clone());
        Some(sample)
    }

    fn validate(&self, contract: &EUContractGraph, observation: &mut RuntimeObservation) {
        let missing: BTreeSet<_> = contract
            .nodes
            .iter()
            .filter(|node| {
                node.rendered
                    && node
                        .spatial
                        .as_ref()
                        .is_some_and(|spatial| spatial.tier == SpatialTier::DomSynced3d)
            })
            .map(|node| node.id.as_str())
            .chain(
                contract
                    .edges
                    .iter()
                    .filter(|edge| edge.edge_type == CausalEdgeType::Syncs3dProxy)
                    .map(|edge| edge.target_eu_id.as_str()),
            )
            .filter(|id| !self.sampled_proxies.contains(*id))
            .collect();
        if let Some(error) = &self.projection_error {
            mark_missing(observation, "webgl-projection", error);
        }
        if !missing.is_empty() {
            mark_missing(
                observation,
                "webgl-projection",
                format!(
                    "No measured projection for {}",
                    missing.into_iter().collect::<Vec<_>>().join(", ")
                ),
            );
        }
        if self.stats.iter().any(|stats| stats.webgpu_contexts > 0) {
            mark_missing(
                observation,
                "webgl-budget",
                "WebGPU contexts are counted, but WebGL hooks cannot measure their draw budgets",
            );
        }
        if self
            .stats
            .iter()
            .any(|stats| stats.unmonitored_canvases > 0)
        {
            mark_missing(
                observation,
                "webgl-budget",
                "Transferred canvases require an observable rendering context",
            );
        }
    }
}

async fn read_webgl(page: &mut Cdp) -> Result<WebGlSample, VerifierError> {
    page.probe("webglSnapshot", json!([])).await
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ContextLoss {
    observed_events: u64,
    fallback_visible: bool,
    fallback_ms: Option<f64>,
}

async fn collect_scene(
    page: &mut Cdp,
    contract: &EUContractGraph,
    observation: &mut RuntimeObservation,
    scene: &mut Scene,
) -> Result<(), VerifierError> {
    page.reload().await?;
    let baseline = scene.webgl(page, observation).await;
    observation.scroll = record(
        observation,
        "scroll-monotonic",
        measure_scroll(page, contract, scene).await,
    );
    let after_scroll = scene.webgl(page, observation).await;
    page.eval_js("window.scrollTo({top:0,left:0,behavior:'instant'})", true)
        .await?;
    page.frames(4).await?;
    let hidden = record(
        observation,
        "webgl-budget",
        measure_hidden_draws(page).await,
    );
    page.frames(4).await?;
    let before_loss = scene.webgl(page, observation).await;
    let needs_webgl = contract.nodes.iter().any(|node| {
        node.rendered
            && node.spatial.as_ref().is_some_and(|spatial| {
                matches!(
                    spatial.tier,
                    SpatialTier::DomSynced3d | SpatialTier::ScrollStage3d
                )
            })
    });
    let context_loss = async {
        let evidence: ContextLoss = page.probe("triggerContextLost", json!([])).await?;
        if before_loss
            .as_ref()
            .is_some_and(|sample| sample.webgl_contexts > evidence.observed_events)
        {
            return Err(VerifierError::Probe(
                "WebGL context did not deliver a context-loss event".into(),
            ));
        }
        if needs_webgl && evidence.observed_events == 0 {
            return Err(VerifierError::Probe("No live WebGL context to lose".into()));
        }
        Ok(evidence)
    }
    .await;
    let lost = record(observation, "webgl-context-loss", context_loss);
    let reduced = record(
        observation,
        "reduced-motion",
        measure_reduced_motion(page).await,
    );
    let needs_motion_craft = contract.active_domains.contains(&DomainId::Motion)
        || contract
            .nodes
            .iter()
            .any(|node| node.assertions.iter().any(|a| a.rule_id.starts_with("M-")));
    if needs_motion_craft {
        let motion_res = async {
            page.reload().await?;
            let mut sample: MotionCraftProbe = page.probe("measureMotionCraft", json!([])).await?;
            sample.reduced_motion_settled = reduced.unwrap_or(false);
            Ok(sample)
        }
        .await;
        observation.motion_craft = Some(record(observation, "motion-craft", motion_res));
    }
    scene.validate(contract, observation);
    if let (Some(baseline), Some(after_scroll), Some(before_loss)) =
        (baseline, after_scroll, before_loss)
    {
        let stats = &scene.stats;
        observation.webgl = Some(WebGLProbeResult {
            active_contexts: stats
                .iter()
                .map(|sample| sample.active_contexts)
                .max()
                .unwrap_or(0),
            max_draw_calls_per_frame: stats
                .iter()
                .map(|sample| sample.max_draw_calls_per_frame)
                .max()
                .unwrap_or(0),
            max_triangles_per_frame: stats
                .iter()
                .map(|sample| sample.max_triangles_per_frame)
                .max()
                .unwrap_or(0),
            undisposed_resources_delta: stats
                .iter()
                .map(|sample| sample.detached_resources)
                .chain([
                    after_scroll.outstanding_resources - baseline.outstanding_resources,
                    before_loss.outstanding_resources - baseline.outstanding_resources,
                ])
                .max()
                .unwrap_or(0),
            paused_when_hidden: hidden.unwrap_or(false),
            max_dom_sync_drift_px: scene.max_drift,
            context_lost_fallback_ms: lost.as_ref().and_then(|sample| sample.fallback_ms),
            context_lost_fallback_visible: lost.is_some_and(|sample| sample.fallback_visible),
            reduced_motion_zeroed: reduced.unwrap_or(false),
            telemetry_p95_frame_ms: percentile95(before_loss.frame_times_ms),
            extensions: Default::default(),
        });
    }
    Ok(())
}

fn percentile95(mut samples: Vec<f64>) -> Option<f64> {
    if samples.is_empty() {
        return None;
    }
    samples.sort_by(f64::total_cmp);
    Some(samples[(samples.len() * 95).div_ceil(100) - 1])
}

type ScrollValues = (f64, f64, Vec<(Option<String>, Option<f64>)>);

async fn measure_scroll(
    page: &mut Cdp,
    contract: &EUContractGraph,
    scene: &mut Scene,
) -> Result<ScrollProbeResult, VerifierError> {
    let mut expected: BTreeSet<String> = contract
        .nodes
        .iter()
        .filter_map(|node| node.spatial.as_ref()?.scroll_anchor.as_ref())
        .map(|anchor| anchor.chapter_id.clone())
        .collect();
    let mut samples = Vec::new();
    let mut extent = 0.0;
    for fraction in [0.0, 0.25, 0.5, 0.75, 1.0] {
        page.js::<()>(r#"fraction => {
            const root = document.scrollingElement ?? document.documentElement;
            window.scrollTo({left:0,top:Math.max(0,root.scrollHeight-root.clientHeight)*fraction,behavior:'instant'});
        }"#, json!([fraction])).await?;
        page.frames(5).await?;
        let (scroll_y, max, values): ScrollValues = page.js(r#"() => {
            const root = document.scrollingElement ?? document.documentElement;
            return [Math.max(0,scrollY), Math.max(0,root.scrollHeight-root.clientHeight),
                [...document.querySelectorAll('[data-scroll-chapter]')].map(el => [
                    el.getAttribute('data-scroll-chapter') || el.closest('[data-eu-id]')?.getAttribute('data-eu-id') || null,
                    el.getAttribute('data-scroll-progress')?.trim() ? Number(el.getAttribute('data-scroll-progress')) : null,
                ])];
        }"#, json!([])).await?;
        extent = max;
        let mut chapters = BTreeMap::new();
        for (chapter, progress) in values {
            let invalid = || {
                VerifierError::Probe(format!(
                    "Unmeasurable data-scroll-progress at chapter {chapter:?}"
                ))
            };
            let progress = progress
                .filter(|value| (0.0..=1.0).contains(value))
                .ok_or_else(invalid)?;
            let id = chapter
                .ok_or_else(|| VerifierError::Probe("Missing data-scroll-chapter ID".into()))?;
            expected.insert(id.clone());
            if chapters.insert(id.clone(), progress).is_some() {
                return Err(VerifierError::Probe(format!(
                    "Duplicate scroll chapter {id}"
                )));
            }
        }
        samples.push(ScrollSample {
            scroll_y,
            chapters,
            extensions: Default::default(),
        });
        scene.projection(page).await;
    }
    if expected.is_empty()
        && contract
            .edges
            .iter()
            .any(|edge| edge.edge_type == CausalEdgeType::DrivesScrollProgress)
    {
        return Err(VerifierError::Probe(
            "No scroll progress chapters were available".into(),
        ));
    }
    for id in &expected {
        if samples
            .iter()
            .any(|sample| !sample.chapters.contains_key(id))
        {
            return Err(VerifierError::Probe(format!(
                "Scroll chapter is missing from one or more samples: {id}"
            )));
        }
    }
    let monotonic = samples.windows(2).all(|pair| {
        pair[1].scroll_y >= pair[0].scroll_y
            && expected
                .iter()
                .all(|id| pair[1].chapters[id] >= pair[0].chapters[id])
    });
    let last = samples.last().unwrap();
    let reached_end = last.scroll_y >= extent - 1.0
        && (expected.is_empty()
            || (extent > 0.0 && expected.iter().all(|id| last.chapters[id] >= 0.995)));
    Ok(ScrollProbeResult {
        samples,
        monotonic,
        reached_end,
        detail: "Document offsets and data-scroll-progress at 0/25/50/75/100%".into(),
        extensions: Default::default(),
    })
}

async fn measure_hidden_draws(page: &mut Cdp) -> Result<bool, VerifierError> {
    let sampled = async {
        page.probe::<()>("setStageHidden", json!([true])).await?;
        page.frames(5).await?;
        let before = read_webgl(page).await?.draw_calls;
        page.frames(8).await?;
        Ok(before == read_webgl(page).await?.draw_calls)
    }
    .await;
    let reset = page.probe::<()>("setStageHidden", json!([false])).await;
    sampled.and_then(|sample| reset.map(|()| sample))
}

#[derive(Deserialize)]
struct Motion {
    enabled: bool,
    animated: u64,
    styles: Vec<String>,
}

async fn measure_reduced_motion(page: &mut Cdp) -> Result<bool, VerifierError> {
    page.reduced_motion(true).await?;
    let result = async {
        page.reload().await?;
        let canvas_count: usize = page.js("() => document.querySelectorAll('canvas').length", json!([])).await?;
        for index in 0..canvas_count {
            let clip: Option<Value> = page.js(r#"index => {
                const canvas = document.querySelectorAll('canvas')[index];
                if (!canvas?.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) return null;
                canvas.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
                const {x,y,width,height} = canvas.getBoundingClientRect();
                if (width <= 0 || height <= 0) return null;
                const left = Math.max(x+scrollX,0), top = Math.max(y+scrollY,0);
                return {x:left, y:top, width:width-Math.max(0,left-x-scrollX),
                    height:height-Math.max(0,top-y-scrollY),scale:1};
            }"#, json!([index])).await?;
            if let Some(clip) = clip {
                page.frames(4).await?;
                let before = page.screenshot(Some(clip.clone())).await?;
                page.frames(4).await?;
                if before != page.screenshot(Some(clip)).await? {
                    return Ok(false);
                }
            }
        }
        let before: Motion = page.probe("measureMotion", json!([])).await?;
        let mut still = before.enabled && before.animated == 0;
        for _ in 0..3 {
            page.frames(4).await?;
            let after: Motion = page.probe("measureMotion", json!([])).await?;
            still &= after.enabled && after.animated == 0 && after.styles == before.styles;
        }
        Ok(still)
    }.await;
    let reset = page.reduced_motion(false).await;
    result.and_then(|result| reset.map(|()| result))
}

const PARAMETERS: &str = r#"input[type="range"],input[data-kaiwu-param],select[data-kaiwu-param]"#;
const OUTSIDE_STYLES: &str = r#"scope => {
    if (!scope) throw Error('Missing or ambiguous component scope');
    return [...document.querySelectorAll('*')].filter(el => !scope.contains(el)).map(el =>
        Array.from(el.computedStyleMap(), ([name, values]) => [name, ...Array.from(values, String)].join('\0')).join('\n'));
}"#;

async fn collect_kit(
    page: &mut Cdp,
    contract: &EUContractGraph,
    observation: &mut RuntimeObservation,
    viewport_args: &ViewportArgs<'_>,
) -> Result<(), VerifierError> {
    page.reduced_motion(true).await?;
    page.resize(VIEWPORTS[2]).await?;
    let mut sampled = false;
    for (id, component) in contract
        .nodes
        .iter()
        .filter(|node| node.rendered)
        .filter_map(|node| Some((&node.id, node.component_ref.as_ref()?)))
    {
        sampled = true;
        if let Some(result) = record(
            observation,
            "kit-extremes",
            measure_kit(page, viewport_args, id, &component.registry_id).await,
        ) {
            observation.kit_probes.push(result);
        }
    }
    if !sampled {
        mark_missing(
            observation,
            "kit-extremes",
            "No rendered component references for parameter extremes",
        );
    }
    page.reduced_motion(false).await
}

async fn measure_kit(
    page: &mut Cdp,
    viewport_args: &ViewportArgs<'_>,
    id: &str,
    component_id: &str,
) -> Result<KitSliderProbeResult, VerifierError> {
    let scope = Element::bound(id);
    let mut extremes_tested = Vec::new();
    let mut global_style_leaks = 0;
    for preset in [
        SliderExtremum::Default,
        SliderExtremum::Min,
        SliderExtremum::Max,
    ] {
        let error_start = page.console_errors.len();
        page.reload().await?;
        let baseline: Vec<String> = scope.eval(page, OUTSIDE_STYLES, json!([])).await?;
        let controls: usize = scope
            .eval(
                page,
                "(scope,selector) => scope.querySelectorAll(selector).length",
                json!([PARAMETERS]),
            )
            .await?;
        if controls == 0 {
            return Err(VerifierError::Probe(format!(
                "Component exposes no runtime parameter controls: {id}"
            )));
        }
        if preset != SliderExtremum::Default {
            for index in 0..controls {
                set_extreme(
                    page,
                    &scope.nth(PARAMETERS, index),
                    preset == SliderExtremum::Max,
                )
                .await?;
            }
        }
        page.frames(5).await?;
        let styles: Vec<String> = scope.eval(page, OUTSIDE_STYLES, json!([])).await?;
        let changes = styles
            .iter()
            .zip(&baseline)
            .filter(|(left, right)| left != right)
            .count()
            + styles.len().abs_diff(baseline.len());
        global_style_leaks = global_style_leaks.max(changes as u64);
        let viewport = viewport_args.sample(page, Viewport::Mobile).await?;
        let errors = (page.console_errors.len() - error_start) as u64;
        extremes_tested.push(KitSliderMeasurement {
            preset,
            console_errors: errors,
            overflow_px: viewport.horizontal_overflow_px,
            passed: viewport.horizontal_overflow_px == 0.0
                && viewport.defensive_microcopy_hits.is_empty()
                && changes == 0
                && errors == 0,
            extensions: Default::default(),
        });
    }
    Ok(KitSliderProbeResult {
        component_id: component_id.into(),
        extremes_tested,
        global_style_leaks,
        extensions: Default::default(),
    })
}

async fn set_extreme(page: &mut Cdp, control: &Element, max: bool) -> Result<(), VerifierError> {
    let kind: String = control
        .eval(
            page,
            "el => el instanceof HTMLInputElement ? el.type : el.tagName.toLowerCase()",
            json!([]),
        )
        .await?;
    let applied: bool = match kind.as_str() {
        "range" => {
            control.focus(page).await?;
            interactions::press(page, if max { "End" } else { "Home" }).await?;
            control
                .eval(
                    page,
                    r#"(input,max) => {
                const reference = input.cloneNode();
                reference.value = max ? input.max || '100' : input.min || '0';
                return input.valueAsNumber === reference.valueAsNumber;
            }"#,
                    json!([max]),
                )
                .await?
        }
        "checkbox" => {
            if !control
                .eval::<bool>(page, "(el,max) => el.checked === max", json!([max]))
                .await?
            {
                control.click(page).await?;
            }
            control
                .eval(page, "(el,max) => el.checked === max", json!([max]))
                .await?
        }
        "select" => {
            control
                .eval(
                    page,
                    r#"(el,max) => {
            const enabled = [...el.options].filter(option => !option.matches(':disabled'));
            const option = enabled.at(max ? -1 : 0);
            if (!option || el.matches(':disabled')) return false;
            el.selectedIndex = option.index;
            el.dispatchEvent(new Event('input',{bubbles:true,composed:true}));
            el.dispatchEvent(new Event('change',{bubbles:true}));
            return el.selectedIndex === option.index;
        }"#,
                    json!([max]),
                )
                .await?
        }
        _ => {
            return Err(VerifierError::Probe(format!(
                "Unsupported parameter control: {kind}"
            )));
        }
    };
    if !applied {
        return Err(VerifierError::Probe(format!(
            "{kind} did not reach its requested extremum"
        )));
    }
    Ok(())
}
