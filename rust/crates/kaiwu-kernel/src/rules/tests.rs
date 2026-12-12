use kaiwu_contracts::{
    BranchId, ContrastViolation, DomainId, EULevel, EpistemicValidation, KitSliderMeasurement,
    KitSliderProbeResult, MotionCraftProbe, PolicyId, RenderBudgetTier, SliderExtremum,
    SpatialTier, UnresolvedRegion, WitnessBundle, load_kaiwu_policy, parse_canonical_json,
};

use super::*;

fn fixture() -> (EUContractGraph, RuntimeObservation) {
    let bundle: WitnessBundle = serde_json::from_value(
        parse_canonical_json(include_str!(
            "../../../../../apps/workbench/templates/v34/v34-defined-aurora/witness.json"
        ))
        .unwrap(),
    )
    .unwrap();
    let mut graph = bundle.contract;
    let mut observation = bundle.observation.unwrap().unwrap();
    graph.active_domains.push(DomainId::Kit);
    graph.active_domains.push(DomainId::Motion);
    observation.executed_probes.push("kit-extremes".into());
    observation.executed_probes.push("motion-craft".into());
    observation.motion_craft = Some(Some(MotionCraftProbe {
        layout_thrash_properties: Vec::new(),
        transition_all_count: 0,
        interaction_p95_frame_ms: Some(16.6),
        max_neighbor_jitter_px: 0.2,
        first_response_ms: Some(24.0),
        max_settle_ms: Some(360.0),
        interruptible_passed: true,
        stuck_animations_count: 0,
        reduced_motion_settled: true,
        sampled_controls: 4,
        violated_eu_ids: Vec::new(),
        extensions: Default::default(),
    }));
    let mut components = unique(graph.nodes.iter().filter_map(|node| {
        node.rendered
            .then_some(node.component_ref.as_ref())
            .flatten()
            .map(|component| component.registry_id.clone())
    }));
    if components.is_empty() {
        components.push("sample-widget".into());
    }
    observation.kit_probes = components
        .into_iter()
        .map(|component_id| KitSliderProbeResult {
            component_id,
            global_style_leaks: 0,
            extensions: Default::default(),
            extremes_tested: [
                SliderExtremum::Min,
                SliderExtremum::Default,
                SliderExtremum::Max,
            ]
            .into_iter()
            .map(|preset| KitSliderMeasurement {
                preset,
                console_errors: 0,
                overflow_px: 0.0,
                passed: true,
                extensions: Default::default(),
            })
            .collect(),
        })
        .collect();
    (graph, observation)
}

fn get<'a>(rules: &'a [RuleEvaluationResult], id: &str) -> &'a RuleEvaluationResult {
    rules.iter().find(|rule| rule.rule_id == id).unwrap()
}

fn judge(
    graph: &EUContractGraph,
    observation: &RuntimeObservation,
    id: PolicyId,
) -> Vec<RuleEvaluationResult> {
    evaluate_rules(
        graph,
        Some(observation),
        &load_kaiwu_policy(id).unwrap(),
        None,
        "",
    )
    .unwrap()
}

#[test]
fn activates_the_exact_general_and_domain_rule_ids() {
    use DomainId::{Kit, Motion, ThreeD, Uiux, Visual, Web};
    let (mut graph, _) = fixture();
    let expected = [
        "GN-01", "GN-02", "GN-03", "GN-04", "GN-05", "UI-01", "UI-02", "UI-03", "UI-04", "WB-01",
        "WB-02", "S3D-01", "S3D-02", "S3D-03", "S3D-04", "KT-01", "KT-02", "V-01", "V-02", "V-03",
        "M-01", "M-02", "M-03", "M-04",
    ];
    assert_eq!(
        all_rules().iter().map(|rule| rule.id).collect::<Vec<_>>(),
        expected
    );
    for (domains, start, include_motion) in [
        (vec![Uiux, Visual], 9, false),
        (vec![Uiux, Web, Visual], 11, false),
        (vec![Uiux, Web, ThreeD, Visual], 15, false),
        (vec![Uiux, Web, ThreeD, Kit, Visual], 17, false),
        (vec![Uiux, Web, ThreeD, Kit, Visual, Motion], 17, true),
    ] {
        graph.active_domains = domains;
        let active = active_rule_ids(&graph);
        let tail = if include_motion {
            expected[17..].to_vec()
        } else {
            expected[17..20].to_vec()
        };
        assert_eq!(active, [expected[..start].to_vec(), tail].concat());
    }
}

#[test]
fn all_twenty_four_rules_pass_valid_inputs_and_reject_their_own_counterevidence() {
    let (graph, observation) = fixture();
    let policy = PolicyId::FlagshipStrictV36;
    let positive = judge(&graph, &observation, policy);
    assert_eq!(positive.len(), 24);
    for rule in &positive {
        assert_eq!(rule.verdict, Pass, "{rule:?}");
    }
    type Falsifier = fn(&mut EUContractGraph, &mut RuntimeObservation);
    let cases: [(&str, Falsifier); 24] = [
        ("GN-01", |graph, _| graph.nodes[1].level = EULevel::L5),
        ("GN-02", |graph, _| {
            graph.nodes[1].template_slot = Some("duplicate".into());
            graph.nodes[2].template_slot = Some("duplicate".into());
        }),
        ("GN-03", |graph, _| {
            graph.nodes[1].epistemic.validation = EpistemicValidation::Falsified
        }),
        ("GN-04", |graph, _| {
            graph.unresolved_regions.push(UnresolvedRegion {
                region_id: "unresolved".into(),
                source_ref: "source".into(),
                reason: "Missing evidence".into(),
                blocks_release: true,
                extensions: Default::default(),
            })
        }),
        ("GN-05", |_, obs| {
            obs.console_errors.push("fixture error".into())
        }),
        ("UI-01", |_, obs| {
            obs.viewports[2].horizontal_overflow_px = 1.0
        }),
        ("UI-02", |_, obs| {
            obs.viewports[0]
                .computed_tokens
                .values_mut()
                .for_each(|token| token.referenced = false)
        }),
        ("UI-03", |_, obs| {
            obs.interactions
                .iter_mut()
                .for_each(|sample| sample.passed = false)
        }),
        ("UI-04", |_, obs| {
            obs.viewports[2]
                .defensive_microcopy_hits
                .push("仅供演示".into())
        }),
        ("WB-01", |_, obs| {
            obs.scroll.as_mut().unwrap().samples[1].scroll_y = -1.0
        }),
        ("WB-02", |_, obs| obs.viewports[2].text_node_count = 0),
        ("S3D-01", |_, obs| {
            obs.webgl.as_mut().unwrap().active_contexts = 2
        }),
        ("S3D-02", |_, obs| {
            obs.webgl.as_mut().unwrap().max_draw_calls_per_frame += 1
        }),
        ("S3D-03", |_, obs| {
            obs.webgl.as_mut().unwrap().max_dom_sync_drift_px = 3.0
        }),
        ("S3D-04", |_, obs| {
            obs.webgl.as_mut().unwrap().context_lost_fallback_visible = false
        }),
        ("KT-01", |_, obs| {
            obs.kit_probes[0].extremes_tested[0].overflow_px = 1.0
        }),
        ("KT-02", |_, obs| obs.kit_probes[0].global_style_leaks = 1),
        ("V-01", |_, obs| {
            obs.visual_composition.as_mut().unwrap()[0].header_ratio = 0.3
        }),
        ("V-02", |_, obs| {
            obs.visual_contrast
                .as_mut()
                .unwrap()
                .as_mut()
                .unwrap()
                .violations
                .push(ContrastViolation {
                    eu_id: "text".into(),
                    text_preview: "Text".into(),
                    ratio: 3.0,
                    required: 4.5,
                    is_large_text: false,
                    foreground: "#888".into(),
                    background: "#ccc".into(),
                    extensions: Default::default(),
                })
        }),
        ("V-03", |_, obs| {
            obs.visual_composition.as_mut().unwrap()[2].zero_size_interactive_count = 1
        }),
        ("M-01", |_, obs| {
            let m = obs.motion_craft.as_mut().unwrap().as_mut().unwrap();
            m.layout_thrash_properties.push("width".into());
            m.transition_all_count = 1;
        }),
        ("M-02", |_, obs| {
            let m = obs.motion_craft.as_mut().unwrap().as_mut().unwrap();
            m.max_neighbor_jitter_px = 5.5;
        }),
        ("M-03", |_, obs| {
            let m = obs.motion_craft.as_mut().unwrap().as_mut().unwrap();
            m.interruptible_passed = false;
            m.stuck_animations_count = 1;
        }),
        ("M-04", |_, obs| {
            let m = obs.motion_craft.as_mut().unwrap().as_mut().unwrap();
            m.first_response_ms = Some(180.0);
        }),
    ];
    for (id, falsify) in cases {
        let mut graph = graph.clone();
        let mut observation = observation.clone();
        falsify(&mut graph, &mut observation);
        let measured = judge(&graph, &observation, policy);
        let result = get(&measured, id);
        assert_eq!(result.verdict, Fail, "{result:?}");
    }
}

#[test]
fn policy_budgets_follow_render_tier_node_limit_and_primary_branch() {
    let (mut graph, mut observation) = fixture();
    graph.primary_branch = BranchId::AppWorkbench;
    let desktop = observation
        .visual_composition
        .as_mut()
        .unwrap()
        .iter_mut()
        .find(|sample| sample.viewport == kaiwu_contracts::Viewport::Desktop)
        .unwrap();
    desktop.header_ratio = 0.09;
    desktop.first_fold_doc_ratio = 1.35;
    for spatial in graph
        .nodes
        .iter_mut()
        .filter_map(|node| node.spatial.as_mut())
    {
        spatial.render_budget_tier = Some(RenderBudgetTier::InstancedMesh);
        spatial.max_draw_calls = None;
        spatial.max_triangles = None;
    }
    observation.webgl.as_mut().unwrap().max_draw_calls_per_frame = 30;
    let standard = judge(&graph, &observation, PolicyId::StandardV36);
    let strict = judge(&graph, &observation, PolicyId::FlagshipStrictV36);
    assert_eq!(get(&standard, "V-01").verdict, Pass);
    assert_eq!(get(&strict, "V-01").verdict, Fail);
    assert_eq!(get(&standard, "S3D-02").verdict, Pass);
    assert_eq!(get(&strict, "S3D-02").verdict, Fail);

    graph.primary_branch = BranchId::NarrativeSite;
    graph
        .nodes
        .iter_mut()
        .find_map(|node| node.spatial.as_mut())
        .unwrap()
        .max_draw_calls = Some(29);
    let strict = judge(&graph, &observation, PolicyId::FlagshipStrictV36);
    let standard = judge(&graph, &observation, PolicyId::StandardV36);
    assert_eq!(get(&strict, "V-01").verdict, Pass);
    assert_eq!(get(&standard, "S3D-02").verdict, Fail);
    assert!(get(&standard, "S3D-02").metric.contains("draw_calls=30/29"));
    for node in &mut graph.nodes {
        if let Some(spatial) = &mut node.spatial
            && spatial.tier == SpatialTier::DomSynced3d
        {
            spatial.tier = SpatialTier::ScrollStage3d;
        }
    }
    assert_eq!(
        get(
            &judge(&graph, &observation, PolicyId::StandardV36),
            "S3D-03"
        )
        .verdict,
        NotApplicable
    );
}

#[test]
fn checks_all_twelve_defensive_microcopy_phrases() {
    let text = "不会丢失，仍可用，仍然可用。仅供演示，仅供参考，仅作示意。请放心，无需担心。温馨提示，本页面仅展示以下内容仅作示意。";
    assert_eq!(
        defensive_microcopy_hits([text]),
        [
            "不会丢失",
            "不会丢",
            "仍可用",
            "仍然可用",
            "仅供演示",
            "仅供参考",
            "仅作示意",
            "请放心",
            "无需担心",
            "温馨提示",
            "本页面仅",
            "以下内容仅",
        ]
    );
    assert!(defensive_microcopy_hits(["请选择项目"]).is_empty());
}
