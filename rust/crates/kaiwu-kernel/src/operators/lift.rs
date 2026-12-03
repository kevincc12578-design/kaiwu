use std::collections::HashSet;

use kaiwu_contracts::{
    CoverageReport, EUContractGraph, NodeAssertion, SourceManifest, UnresolvedRegion,
};
use serde::{Deserialize, Serialize};

use crate::{
    KernelError,
    rules::{active_rule_ids, all_rules},
};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LiftOutput {
    pub contract: EUContractGraph,
    pub coverage: CoverageReport,
    pub activated_rule_ids: Vec<String>,
    pub obligations_missing: Vec<String>,
}

pub fn lift_contract(
    manifest: &SourceManifest,
    draft_contract: &EUContractGraph,
) -> Result<LiftOutput, KernelError> {
    let mut contract = draft_contract.clone();
    let mut source_refs: HashSet<_> = contract
        .nodes
        .iter()
        .flat_map(|node| {
            node.epistemic
                .lineage
                .source_refs
                .iter()
                .map(String::as_str)
        })
        .collect();
    for node in &contract.nodes {
        for id in &node.atom_refs {
            if let Some(evidence) = contract.atoms.evidence.get(id)
                && !evidence.digest.is_empty()
                && evidence.used_by.contains(&node.id)
            {
                source_refs.insert(&evidence.source_ref);
            }
        }
    }
    let mut coverage = CoverageReport {
        manifest_id: manifest.manifest_id.clone(),
        total_partitions: manifest.partitions.len() as u64,
        covered_partition_ids: Vec::new(),
        uncovered_partition_ids: Vec::new(),
        total_obligations: manifest.obligations.len() as u64,
        fulfilled_obligation_ids: Vec::new(),
        unfulfilled_obligation_ids: Vec::new(),
        extensions: Default::default(),
    };
    for partition in &manifest.partitions {
        let anchor = format!("{}#{}", manifest.manifest_id, partition.partition_id);
        let region_id = format!("coverage:{anchor}");
        let existing = contract
            .unresolved_regions
            .iter()
            .position(|region| region.region_id == region_id);
        if [
            partition.anchor.as_str(),
            partition.partition_id.as_str(),
            &anchor,
        ]
        .iter()
        .any(|reference| source_refs.contains(reference))
        {
            coverage
                .covered_partition_ids
                .push(partition.partition_id.clone());
            if let Some(index) = existing {
                contract.unresolved_regions.remove(index);
            }
            continue;
        }
        coverage
            .uncovered_partition_ids
            .push(partition.partition_id.clone());
        let region = UnresolvedRegion {
            region_id,
            source_ref: partition.anchor.clone(),
            blocks_release: partition.required,
            reason: format!(
                "Manifest partition {} has no EU source evidence.",
                partition.label
            ),
            extensions: Default::default(),
        };
        if let Some(index) = existing {
            contract.unresolved_regions[index] = region;
        } else {
            contract.unresolved_regions.push(region);
        }
    }
    for obligation in &manifest.obligations {
        let mut matched = false;
        for node in contract
            .nodes
            .iter_mut()
            .filter(|node| node.role == obligation.target_role)
        {
            matched = true;
            if !node
                .assertions
                .iter()
                .any(|assertion| assertion.rule_id == obligation.rule_id)
            {
                node.assertions.push(NodeAssertion {
                    rule_id: obligation.rule_id.clone(),
                    params: Default::default(),
                    extensions: Default::default(),
                });
            }
        }
        if matched && all_rules().iter().any(|rule| rule.id == obligation.rule_id) {
            coverage
                .fulfilled_obligation_ids
                .push(obligation.obligation_id.clone());
        } else if obligation.mandatory {
            coverage
                .unfulfilled_obligation_ids
                .push(obligation.obligation_id.clone());
        }
    }
    Ok(LiftOutput {
        activated_rule_ids: active_rule_ids(&contract),
        obligations_missing: coverage.unfulfilled_obligation_ids.clone(),
        contract,
        coverage,
    })
}
