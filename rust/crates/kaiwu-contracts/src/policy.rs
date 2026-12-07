use std::{collections::BTreeMap, sync::LazyLock};

use serde::{Deserialize, Deserializer, Serialize, de::Error as _};
use serde_json::{Number, json};

use crate::{
    BranchId, ContractError, Extensions, KAIWU_VERSION, hash::utf16_cmp, hash_canonical,
    hash_canonical_value, parse_canonical_json,
};

pub const KAIWU_POLICIES_JSON: &str =
    include_str!("../../../../packages/core-contracts/policies/kaiwu-policies.json");

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum PolicyId {
    #[default]
    #[serde(rename = "standard_v36")]
    StandardV36,
    #[serde(rename = "flagship_strict_v36")]
    FlagshipStrictV36,
}

impl AsRef<str> for PolicyId {
    fn as_ref(&self) -> &str {
        match self {
            Self::StandardV36 => "standard_v36",
            Self::FlagshipStrictV36 => "flagship_strict_v36",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum BudgetThreshold {
    Number(Number),
    Boolean(bool),
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct VisualCompositionBudget {
    pub max_header_ratio: f64,
    pub max_first_fold_doc_ratio: f64,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SpatialRenderBudget {
    pub max_draw_calls: u64,
    pub max_triangles: u64,
    pub max_undisposed_resources_delta: u64,
    pub require_pause_when_hidden: bool,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SpatialBudgetsByTier {
    pub shader_single_pass: SpatialRenderBudget,
    pub instanced_mesh: SpatialRenderBudget,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KaiwuPolicy {
    pub id: PolicyId,
    pub version: String,
    pub description: String,
    pub require_visual_signoff_for_export: bool,
    pub require_zero_open_assumptions_for_export: bool,
    pub min_causal_edges_for_flagship: u64,
    pub threshold_overrides: BTreeMap<String, BTreeMap<String, BudgetThreshold>>,
    #[serde(
        default = "default_visual_budgets",
        deserialize_with = "deserialize_visual_budgets"
    )]
    pub visual_budgets_by_branch: BTreeMap<BranchId, VisualCompositionBudget>,
    #[serde(default = "default_spatial_budgets")]
    pub spatial_budgets_by_tier: SpatialBudgetsByTier,
    #[serde(flatten)]
    pub extensions: Extensions,
}

pub fn load_kaiwu_policy(policy_id: impl AsRef<str>) -> Result<KaiwuPolicy, ContractError> {
    let id = policy_id.as_ref();
    policies()?
        .iter()
        .find(|policy| policy.id.as_ref() == id)
        .cloned()
        .ok_or_else(|| ContractError::invalid("policyId", format!("unknown Kaiwu policy {id}")))
}

pub fn list_kaiwu_policies() -> Result<Vec<KaiwuPolicy>, ContractError> {
    Ok(policies()?.to_vec())
}

pub fn compute_rule_set_rev(
    rule_ids: &[&str],
    policy: &KaiwuPolicy,
) -> Result<String, ContractError> {
    let mut rule_ids = rule_ids.to_vec();
    rule_ids.sort_unstable_by(|left, right| utf16_cmp(left, right));
    rule_ids.dedup();
    let policy_hash = hash_canonical(policy)?;
    Ok(hash_canonical_value(&json!({
        "version": KAIWU_VERSION,
        "ruleIds": rule_ids,
        "policyHash": policy_hash,
    })))
}

fn policies() -> Result<&'static [KaiwuPolicy], ContractError> {
    static PRESETS: LazyLock<Result<Vec<KaiwuPolicy>, ContractError>> = LazyLock::new(|| {
        Ok(serde_json::from_value(parse_canonical_json(
            KAIWU_POLICIES_JSON,
        )?)?)
    });
    PRESETS
        .as_ref()
        .map(Vec::as_slice)
        .map_err(|error| ContractError::invalid("kaiwu-policies.json", error.to_string()))
}

const BRANCH_BUDGETS: [(BranchId, f64, f64); 4] = [
    (BranchId::AppWorkbench, 0.10, 1.45),
    (BranchId::NarrativeSite, 0.25, 25.0),
    (BranchId::Spatial3d, 0.25, 25.0),
    (BranchId::WidgetAsset, 0.30, 4.0),
];

fn default_visual_budgets() -> BTreeMap<BranchId, VisualCompositionBudget> {
    BRANCH_BUDGETS
        .into_iter()
        .map(|(branch, max_header_ratio, max_first_fold_doc_ratio)| {
            (
                branch,
                VisualCompositionBudget {
                    max_header_ratio,
                    max_first_fold_doc_ratio,
                    extensions: Extensions::new(),
                },
            )
        })
        .collect()
}

fn deserialize_visual_budgets<'de, D>(
    deserializer: D,
) -> Result<BTreeMap<BranchId, VisualCompositionBudget>, D::Error>
where
    D: Deserializer<'de>,
{
    let budgets: BTreeMap<_, _> = BTreeMap::deserialize(deserializer)?;
    if BRANCH_BUDGETS
        .iter()
        .any(|(branch, _, _)| !budgets.contains_key(branch))
    {
        return Err(D::Error::custom(
            "every branch needs a visual composition budget",
        ));
    }
    Ok(budgets)
}

fn default_spatial_budgets() -> SpatialBudgetsByTier {
    let budget = |max_draw_calls| SpatialRenderBudget {
        max_draw_calls,
        max_triangles: 150_000,
        max_undisposed_resources_delta: 0,
        require_pause_when_hidden: true,
        extensions: Extensions::new(),
    };
    SpatialBudgetsByTier {
        shader_single_pass: budget(4),
        instanced_mesh: budget(32),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rule_set_revision_matches_node_with_duplicate_and_non_bmp_ids() {
        let policy = load_kaiwu_policy(PolicyId::StandardV36).unwrap();
        let ids = ["X\u{e000}", "X😀", "A", "A"];
        // Reference digests from TypeScript computeRuleSetRev for Kaiwu 3.6.0.
        assert_eq!(
            compute_rule_set_rev(&ids, &policy).unwrap(),
            "sha256:1a51ff1155130f1d292233f2686a180975a7f56901eb29c13079fbfb12f8156d"
        );
        assert_eq!(
            compute_rule_set_rev(&ids, &load_kaiwu_policy("flagship_strict_v36").unwrap()).unwrap(),
            "sha256:9f8d089781e69d17a308e31f01b3606b4c1af64bd48f2272690d68885ea72cea"
        );
    }
}
