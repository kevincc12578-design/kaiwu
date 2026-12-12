use std::sync::LazyLock;

use kaiwu_contracts::{DomainId, EUContractGraph, RuleDomain, RuleSeverity};

use super::{
    Evaluation, RuleContext, Threshold, Thresholds, general, kit, motion, spatial3d, uiux, visual,
    web,
};

pub use kaiwu_contracts::compute_rule_set_rev;

#[derive(Debug)]
pub struct RegisteredRule {
    pub id: &'static str,
    pub name: &'static str,
    pub domain: RuleDomain,
    pub severity: RuleSeverity,
    pub requires_runtime_observation: bool,
    pub required_probes: &'static [&'static str],
    pub(super) defaults: &'static [(&'static str, Threshold)],
    pub(super) evaluate: fn(&RuleContext<'_>, &mut Thresholds<'_>) -> Evaluation,
}

impl RegisteredRule {
    pub fn threshold_keys(&self) -> impl Iterator<Item = &'static str> {
        self.defaults.iter().map(|(key, _)| *key)
    }

    pub(super) const fn new(
        id: &'static str,
        name: &'static str,
        domain: RuleDomain,
        runtime: bool,
        required_probes: &'static [&'static str],
        defaults: &'static [(&'static str, Threshold)],
        evaluate: fn(&RuleContext<'_>, &mut Thresholds<'_>) -> Evaluation,
    ) -> Self {
        Self {
            id,
            name,
            domain,
            severity: RuleSeverity::Blocker,
            requires_runtime_observation: runtime,
            required_probes,
            defaults,
            evaluate,
        }
    }
}

pub fn all_rules() -> &'static [RegisteredRule] {
    static RULES: LazyLock<Vec<RegisteredRule>> = LazyLock::new(|| {
        general::RULES
            .into_iter()
            .chain(uiux::RULES)
            .chain(web::RULES)
            .chain(spatial3d::RULES)
            .chain(kit::RULES)
            .chain(visual::RULES)
            .chain(motion::RULES)
            .collect()
    });
    &RULES
}

pub fn active_rule_ids(contract: &EUContractGraph) -> Vec<String> {
    let domain_id = |domain| match domain {
        DomainId::Uiux => RuleDomain::Uiux,
        DomainId::Web => RuleDomain::Web,
        DomainId::ThreeD => RuleDomain::ThreeD,
        DomainId::Kit => RuleDomain::Kit,
        DomainId::Visual => RuleDomain::Visual,
        DomainId::Motion => RuleDomain::Motion,
    };
    crate::model::unique(
        std::iter::once(RuleDomain::General)
            .chain(contract.active_domains.iter().copied().map(domain_id))
            .flat_map(|domain| {
                all_rules()
                    .iter()
                    .filter(move |rule| rule.domain == domain)
                    .map(|rule| rule.id)
            })
            .chain(contract.nodes.iter().flat_map(|node| {
                node.assertions
                    .iter()
                    .map(|assertion| assertion.rule_id.as_str())
            }))
            .chain(
                contract
                    .assumptions
                    .iter()
                    .map(|assumption| assumption.bound_rule_id.as_str()),
            )
            .map(str::to_owned),
    )
}
