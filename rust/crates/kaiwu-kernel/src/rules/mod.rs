mod general;
mod kit;
mod motion;
pub mod registry;
mod spatial3d;
#[cfg(test)]
mod tests;
mod uiux;
mod visual;
mod web;

pub use general::compute_locked_digest;
pub(crate) use general::protected_baseline_for_proof;
pub use registry::{RegisteredRule, active_rule_ids, all_rules, compute_rule_set_rev};
pub use uiux::defensive_microcopy_hits;

use kaiwu_contracts::{
    BudgetThreshold, EUContractGraph, FalsificationTarget, KaiwuPolicy, RenderBudgetTier,
    RuleDomain, RuleEvaluationResult, RuleSeverity, RuleVerdict, RuntimeObservation, SpatialTier,
};
use serde_json::Value;

use crate::{
    KernelError,
    model::{confirmed_at_revision, has_probe, unique},
};

use RuleVerdict::{Fail, NotApplicable, Pass, Unknown};

pub(crate) struct RuleContext<'a> {
    contract: &'a EUContractGraph,
    observation: Option<&'a RuntimeObservation>,
    expected_base_locked_digest: Option<&'a str>,
    locked_digest: &'a str,
    applicable_probes: &'a [&'static str],
    incomplete_probe_rule_ids: &'a [&'static str],
}

pub(crate) struct Evaluation {
    verdict: RuleVerdict,
    metric: String,
    detail: String,
    ids: Vec<String>,
    target: Option<FalsificationTarget>,
}

impl Evaluation {
    fn new(verdict: RuleVerdict, metric: impl Into<String>, detail: impl Into<String>) -> Self {
        Self {
            verdict,
            metric: metric.into(),
            detail: detail.into(),
            ids: Vec::new(),
            target: None,
        }
    }

    fn measured(passed: bool, metric: impl Into<String>, detail: impl Into<String>) -> Self {
        Self::new(if passed { Pass } else { Fail }, metric, detail)
            .target_if(!passed, FalsificationTarget::ImplementationConformance)
    }

    fn ids(mut self, ids: impl IntoIterator<Item = impl AsRef<str>>) -> Self {
        self.ids = unique(ids.into_iter().map(|id| id.as_ref().to_owned()));
        self
    }

    fn target_if(mut self, condition: bool, target: FalsificationTarget) -> Self {
        self.target = condition.then_some(target);
        self
    }
}

#[derive(Debug, Clone, Copy)]
pub(crate) enum Threshold {
    Numeric(f64),
    Flag(bool),
}

pub(crate) struct Thresholds<'a> {
    rule: &'a RegisteredRule,
    context: &'a EUContractGraph,
    policy: &'a KaiwuPolicy,
    used: Vec<String>,
}

impl Thresholds<'_> {
    fn number(&mut self, key: &'static str) -> f64 {
        match self.read(key) {
            Threshold::Numeric(value) => value,
            Threshold::Flag(value) => u8::from(value).into(),
        }
    }

    fn flag(&mut self, key: &'static str) -> bool {
        matches!(self.read(key), Threshold::Flag(true))
    }

    fn read(&mut self, key: &'static str) -> Threshold {
        if !self.used.iter().any(|used| used == key) {
            self.used.push(key.to_owned());
        }
        if let Some(budget) = (self.rule.id == "V-01")
            .then(|| {
                self.policy
                    .visual_budgets_by_branch
                    .get(&self.context.primary_branch)
            })
            .flatten()
        {
            return Threshold::Numeric(match key {
                "max_header_ratio" => budget.max_header_ratio,
                "max_first_fold_doc_ratio" => budget.max_first_fold_doc_ratio,
                _ => unreachable!("undeclared visual budget threshold"),
            });
        }
        if self.rule.id == "S3D-02"
            && let Some(tier) = spatial_budget_tier(self.context)
        {
            let budget = match tier {
                RenderBudgetTier::ShaderSinglePass => {
                    &self.policy.spatial_budgets_by_tier.shader_single_pass
                }
                RenderBudgetTier::InstancedMesh => {
                    &self.policy.spatial_budgets_by_tier.instanced_mesh
                }
            };
            return match key {
                "max_draw_calls" => Threshold::Numeric(budget.max_draw_calls as f64),
                "max_triangles" => Threshold::Numeric(budget.max_triangles as f64),
                "max_undisposed_resources_delta" => {
                    Threshold::Numeric(budget.max_undisposed_resources_delta as f64)
                }
                "require_pause_when_hidden" => Threshold::Flag(budget.require_pause_when_hidden),
                _ => unreachable!("undeclared spatial budget threshold"),
            };
        }
        if let Some(value) = self
            .policy
            .threshold_overrides
            .get(self.rule.id)
            .and_then(|thresholds| thresholds.get(key))
        {
            return match value {
                BudgetThreshold::Number(value) => {
                    Threshold::Numeric(value.as_f64().unwrap_or(f64::NAN))
                }
                BudgetThreshold::Boolean(value) => Threshold::Flag(*value),
            };
        }
        if self.rule.id == "UI-03" && key == "min_causal_edges" {
            return Threshold::Numeric(self.policy.min_causal_edges_for_flagship as f64);
        }
        self.rule
            .defaults
            .iter()
            .find_map(|(name, val)| (*name == key).then_some(*val))
            .unwrap_or_else(|| unreachable!("undeclared threshold {key} for {}", self.rule.id))
    }
}

fn spatial_budget_tier(contract: &EUContractGraph) -> Option<RenderBudgetTier> {
    contract
        .nodes
        .iter()
        .filter(|node| node.rendered)
        .filter_map(|node| {
            let spatial = node.spatial.as_ref()?;
            matches!(
                spatial.tier,
                SpatialTier::DomSynced3d | SpatialTier::ScrollStage3d
            )
            .then_some(spatial.render_budget_tier)
            .flatten()
        })
        .max()
}

fn metric_number(value: f64) -> String {
    kaiwu_contracts::canonical_json(&Value::from(value))
}

pub(crate) fn evaluate_rules(
    contract: &EUContractGraph,
    observation: Option<&RuntimeObservation>,
    policy: &KaiwuPolicy,
    expected_base_locked_digest: Option<&str>,
    observation_gap: &str,
) -> Result<Vec<RuleEvaluationResult>, KernelError> {
    let active = active_rule_ids(contract);
    let digest = compute_locked_digest(contract)?;
    let mut applicable = Vec::new();
    let mut incomplete = Vec::new();
    let mut results = Vec::with_capacity(active.len());
    for id in active
        .iter()
        .filter(|id| id.as_str() != "GN-02")
        .chain(active.iter().filter(|id| id.as_str() == "GN-02"))
    {
        let rule = all_rules().iter().find(|rule| rule.id == id);
        let context = RuleContext {
            contract,
            observation,
            expected_base_locked_digest,
            locked_digest: &digest,
            applicable_probes: &applicable,
            incomplete_probe_rule_ids: &incomplete,
        };
        let output = evaluate_rule(id, rule, &context, policy, observation_gap);
        if let Some(rule) = rule {
            if output.verdict != NotApplicable {
                for probe in rule.required_probes {
                    if !applicable.contains(probe) {
                        applicable.push(probe);
                    }
                }
            }
            if rule.requires_runtime_observation
                && output.verdict == Unknown
                && output.falsification_target == Some(FalsificationTarget::EvaluatorBehavior)
            {
                incomplete.push(rule.id);
            }
        }
        results.push(output);
    }
    // GN-02 reads the obligations of all the other rules but occupies its registered position.
    if let Some(result) = results.pop() {
        results.insert(1, result);
    }
    Ok(results)
}

fn evaluate_rule(
    id: &str,
    rule: Option<&RegisteredRule>,
    context: &RuleContext<'_>,
    policy: &KaiwuPolicy,
    observation_gap: &str,
) -> RuleEvaluationResult {
    let unknown = |detail| {
        Evaluation::new(Unknown, "unverified", detail)
            .target_if(true, FalsificationTarget::EvaluatorBehavior)
    };
    let mut used = Vec::new();
    let evaluated = match rule {
        None => unknown(format!("Rule {id} is not registered.")),
        Some(rule) if rule.requires_runtime_observation && context.observation.is_none() => {
            unknown(observation_gap.into())
        }
        Some(rule) => {
            let mut thresholds = Thresholds {
                rule,
                policy,
                context: context.contract,
                used: Vec::new(),
            };
            let result = (rule.evaluate)(context, &mut thresholds);
            used = thresholds.used;
            let missing: Vec<_> = rule
                .required_probes
                .iter()
                .copied()
                .filter(|probe| !has_probe(context.observation, probe))
                .collect();
            if result.verdict != NotApplicable && !missing.is_empty() {
                unknown(format!(
                    "Probes have no execution evidence: {}.",
                    missing.join(", ")
                ))
            } else {
                result
            }
        }
    };
    use FalsificationTarget as Target;
    let target = match (evaluated.verdict, evaluated.target) {
        (Pass, _) => None,
        (_, Some(Target::EvaluatorBehavior)) => Some(Target::EvaluatorBehavior),
        (NotApplicable, _) => Some(Target::RuleApplicability),
        (_, Some(target)) => Some(target),
        (Unknown, _) => Some(Target::EvaluatorBehavior),
        (Fail, _) => {
            let unconfirmed = context.contract.assumptions.iter().any(|assumption| {
                assumption.bound_rule_id == id
                    && (evaluated.ids.is_empty() || evaluated.ids.contains(&assumption.eu_id))
                    && !confirmed_at_revision(assumption, &context.contract.revision)
            });
            Some(if unconfirmed {
                Target::InputAssumption
            } else {
                Target::ImplementationConformance
            })
        }
    };
    RuleEvaluationResult {
        rule_id: id.into(),
        name: rule.map_or(id, |rule| rule.name).into(),
        domain: rule.map_or(RuleDomain::General, |rule| rule.domain),
        severity: RuleSeverity::Blocker,
        verdict: evaluated.verdict,
        metric: evaluated.metric,
        detail: evaluated.detail,
        violated_node_ids: evaluated.ids,
        thresholds_used: used,
        falsification_target: target,
        extensions: Default::default(),
    }
}
