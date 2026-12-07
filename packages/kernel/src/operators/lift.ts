import type { CoverageReport, EUContractGraph, SourceManifest } from '@kaiwu/core-contracts';
import { activeRuleIds } from '../model.js';
import type { PackIndex, RuleIndex } from '../model.js';

export function lift(
  manifest: SourceManifest,
  draftContract: EUContractGraph,
  packs: PackIndex,
  rules: RuleIndex,
) {
  const contract = structuredClone(draftContract);
  const sourceRefs = new Set(contract.nodes.flatMap((node) => node.epistemic.lineage.sourceRefs));
  for (const node of contract.nodes) {
    for (const atomId of node.atomRefs) {
      const evidence = Object.hasOwn(contract.atoms.evidence, atomId) ? contract.atoms.evidence[atomId] : undefined;
      if (evidence?.digest && evidence.usedBy.includes(node.id)) sourceRefs.add(evidence.sourceRef);
    }
  }

  const coverage: CoverageReport = {
    manifestId: manifest.manifestId, totalPartitions: manifest.partitions.length,
    coveredPartitionIds: [], uncoveredPartitionIds: [], totalObligations: manifest.obligations.length,
    fulfilledObligationIds: [], unfulfilledObligationIds: [],
  };
  const regions = new Map(contract.unresolvedRegions.map((region) => [region.regionId, region]));
  for (const partition of manifest.partitions) {
    const anchorId = `${manifest.manifestId}#${partition.partitionId}`;
    const regionId = `coverage:${anchorId}`;
    if ([partition.anchor, partition.partitionId, anchorId].some((ref) => sourceRefs.has(ref))) {
      coverage.coveredPartitionIds.push(partition.partitionId);
      regions.delete(regionId);
    } else {
      coverage.uncoveredPartitionIds.push(partition.partitionId);
      regions.set(regionId, {
        regionId, sourceRef: partition.anchor,
        reason: `Manifest partition ${partition.label} has no EU source evidence.`, blocksRelease: partition.required,
      });
    }
  }
  contract.unresolvedRegions = [...regions.values()];

  for (const obligation of manifest.obligations) {
    const matches = contract.nodes.filter((node) => node.role === obligation.targetRole);
    for (const node of matches) {
      if (!node.assertions.some((assertion) => assertion.ruleId === obligation.ruleId)) {
        node.assertions.push({ ruleId: obligation.ruleId, params: {} });
      }
    }
    if (matches.length > 0 && rules.has(obligation.ruleId)) {
      coverage.fulfilledObligationIds.push(obligation.obligationId);
    } else if (obligation.mandatory) {
      coverage.unfulfilledObligationIds.push(obligation.obligationId);
    }
  }

  return {
    contract, coverage, activatedRuleIds: activeRuleIds(contract, packs),
    obligationsMissing: [...coverage.unfulfilledObligationIds],
  };
}
