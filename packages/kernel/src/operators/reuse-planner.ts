import { canonicalJson, computeVisualContractHash, hashCanonical } from '@kaiwu/core-contracts';
import type { ChangeInputEU, EUContractGraph, ProbeCapability, RuntimeObservation } from '@kaiwu/core-contracts';
import { lexer } from 'css-tree';
import { ATOM_SECTIONS, hasProbeReuse, TIER1_FRESH_PROBES, TIER1_REUSABLE_PROBES } from '../model.js';
import { patch } from './patch.js';

export interface ReusePlanDecision {
  tier: 'tier0_readjudicate' | 'tier1_partial' | 'tier2_full';
  reason: string;
  probesToRun: ProbeCapability[];
  probesEligibleForReuse: ProbeCapability[];
}

const GEOMETRY_OR_RUNTIME = /shadow|glow|blur|border-width|padding|margin|gap|radius|font|line-height|size|scroll|shader|spatial|webgl|proxy|fsm/i;
const COLOR_LITERAL = /^(?:#[a-f0-9]+|(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\([\d.%+\-,/\s]+\))$/i;

function isStaticColor(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const color = value.trim();
  if (/^[a-z]+$/i.test(color)) {
    return color.toLowerCase() === 'transparent' || lexer.matchType('named-color', color).matched !== null;
  }
  return COLOR_LITERAL.test(color) && lexer.matchType('color', color).matched !== null;
}

function hasIsolatedColorWrites(contract: EUContractGraph, edits: ChangeInputEU['atomPatches']): boolean {
  const nodes = new Map(contract.nodes.map((node) => [node.id, node]));
  const runtimeNodes = new Set(contract.edges.flatMap(({ sourceEuId, targetEuId }) => [sourceEuId, targetEuId]));
  for (const node of contract.nodes) {
    for (const { targetEuId } of node.fsm?.transitions ?? []) runtimeNodes.add(targetEuId);
  }
  const isIndependent = (id: string) => {
    const node = nodes.get(id);
    return node && node.mutable !== 'LOCKED' && !node.spatial && !node.fsm && !runtimeNodes.has(id) &&
      !/scroll|spatial|shader|proxy|webgl/i.test([node.nodeKind, node.role, node.templateSlot].join(' '));
  };

  const atoms = ATOM_SECTIONS.flatMap((section) => Object.values(contract.atoms[section]));
  const consumers = new Set<string>();
  for (const { section, atomId, value } of edits) {
    if (section !== 'surface' || !Object.hasOwn(contract.atoms.surface, atomId)) return false;
    const atom = contract.atoms.surface[atomId]!;
    const { cssVar, usedBy } = atom;
    if (atom.atomId !== atomId || !cssVar || !/^--[a-z][\w-]*$/i.test(cssVar) ||
        GEOMETRY_OR_RUNTIME.test(atomId + ' ' + cssVar) || atom.unit !== null ||
        !isStaticColor(atom.value) || !isStaticColor(value)) return false;
    if (atoms.some((other) => other !== atom &&
        (other.atomId === atomId || other.cssVar === cssVar || canonicalJson(other.value).includes(cssVar)))) return false;
    const explicitlyReferenced = contract.nodes.filter((node) => node.atomRefs.includes(atomId));
    if (usedBy.length === 0 || new Set(usedBy).size !== usedBy.length || explicitlyReferenced.length !== usedBy.length ||
        explicitlyReferenced.some((node) => !node.rendered || !usedBy.includes(node.id))) return false;
    for (const id of usedBy) consumers.add(id);
  }

  // An inherited color can reach descendants. Ancestors can own a runtime behavior that reads this EU.
  const descendants = new Set(consumers);
  for (const id of descendants) {
    if (!isIndependent(id)) return false;
    for (const child of nodes.get(id)!.childrenIds) {
      if (nodes.get(child)?.parentId !== id) return false;
      descendants.add(child);
    }
  }
  for (const id of consumers) {
    const visited = new Set<string>([id]);
    for (let parent = nodes.get(id)?.parentId; parent != null; parent = nodes.get(parent)?.parentId) {
      if (visited.has(parent) || !isIndependent(parent)) return false;
      visited.add(parent);
    }
  }
  return true;
}

export function planVerificationTier({
  baseContract, nextContract, change, prevObservation, isProductionExport, policyChanged, htmlStructureChanged,
}: {
  baseContract: EUContractGraph;
  nextContract: EUContractGraph;
  change?: ChangeInputEU;
  prevObservation: RuntimeObservation | null;
  isProductionExport: boolean;
  policyChanged?: boolean;
  htmlStructureChanged?: boolean;
}): ReusePlanDecision {
  const full = (reason: string): ReusePlanDecision => ({
    tier: 'tier2_full', reason,
    probesToRun: [...TIER1_FRESH_PROBES, ...TIER1_REUSABLE_PROBES, 'kit-extremes'], probesEligibleForReuse: [],
  });
  if (isProductionExport) return full('Production export requires full collection.');
  if (policyChanged || htmlStructureChanged) return full('The policy or artifact structure changed.');
  if (!prevObservation || hasProbeReuse(prevObservation)) return full('Full baseline evidence is unavailable.');
  if (change && (change.nodePatches.length || change.edgePatches?.length || change.stylePatches?.length)) {
    return full('Node, edge, and CSS patches require full collection.');
  }
  const nextVisualHash = computeVisualContractHash(nextContract);
  if (computeVisualContractHash(baseContract) === nextVisualHash) {
    return { tier: 'tier0_readjudicate', reason: 'The visual contract is unchanged.', probesToRun: [], probesEligibleForReuse: [] };
  }
  if (!change?.atomPatches.length || prevObservation.contractHash !== hashCanonical(baseContract) ||
      !hasIsolatedColorWrites(baseContract, change.atomPatches)) {
    return full('The change cannot be proven to affect only isolated surface colors.');
  }
  const declared = patch(baseContract, change);
  if (!declared.ok || computeVisualContractHash(declared.nextContract) !== nextVisualHash) {
    return full('The candidate does not match the declared atom writes.');
  }
  return {
    tier: 'tier1_partial', reason: 'The declared writes affect only isolated surface colors.',
    probesToRun: [...TIER1_FRESH_PROBES], probesEligibleForReuse: [...TIER1_REUSABLE_PROBES],
  };
}
