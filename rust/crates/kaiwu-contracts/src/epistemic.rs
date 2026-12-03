use serde::{Deserialize, Serialize};

use crate::Extensions;

pub const FORBIDDEN_DEFENSIVE_MICROCOPY: &[&str] = &[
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
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EpistemicOrigin {
    Observed,
    Inferred,
    Hypothesis,
    Unknown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EpistemicValidation {
    Unknown,
    Pending,
    Verified,
    Falsified,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum RuleVerdict {
    Pass,
    Fail,
    Unknown,
    NotApplicable,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum AdmissionStatus {
    Blocked,
    Provisional,
    ReleaseReady,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FalsificationTarget {
    ImplementationConformance,
    RuleApplicability,
    EmpiricalRuleClaim,
    EvaluatorBehavior,
    InputAssumption,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpistemicLineage {
    pub source_refs: Vec<String>,
    pub parent_refs: Vec<String>,
    pub operator_ref: String,
    pub rule_rev_refs: Vec<String>,
    pub base_snapshot_rev: String,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpistemicState {
    pub origin: EpistemicOrigin,
    pub validation: EpistemicValidation,
    pub lineage: EpistemicLineage,
    #[serde(flatten)]
    pub extensions: Extensions,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AssumptionCategory {
    UnobservedInteractionPayload,
    InferredTokenValue,
    PlaceholderAsset,
    ScopeBoundary,
    DegradationFallback,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AssumptionStatus {
    Open,
    Confirmed,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AssumptionRecord {
    pub assumption_id: String,
    pub eu_id: String,
    pub title: String,
    pub category: AssumptionCategory,
    pub assumed_value: String,
    pub evidence_gap: String,
    pub bound_rule_id: String,
    pub status: AssumptionStatus,
    #[serde(deserialize_with = "Option::deserialize")]
    pub confirmed_at: Option<String>,
    pub bound_snapshot_rev: String,
    #[serde(flatten)]
    pub extensions: Extensions,
}
