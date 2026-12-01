import { FORBIDDEN_TREE_KIND_PREFIXES, hashCanonical } from '@kaiwu/core-contracts';
import type {
  AtomEntry,
  EUContractGraph,
  EUContractNode,
  ProbeCapability,
  RegisteredRule,
  RuleEvalOutput,
  RuleEvaluationContext,
} from '@kaiwu/core-contracts';
import { ATOM_SECTIONS, hasProbe } from './model.js';
import type { PackIndex } from './model.js';
import { lockedLayoutStatus } from './operators/lens.js';

export interface GateContext extends RuleEvaluationContext {
  packs?: PackIndex;
  applicableProbes?: ReadonlySet<ProbeCapability>;
  incompleteProbeRuleIds?: readonly string[];
  expectedBaseLockedDigest?: string;
}

function treeIntegrity({ contract, thresholds }: RuleEvaluationContext): RuleEvalOutput {
  const maxDegree = Number(thresholds.max_degree);
  const nodes = new Map<string, EUContractNode>();
  const violations = new Set<string>();
  let maxObservedDegree = 0;

  for (const node of contract.nodes) {
    if (nodes.has(node.id)) violations.add(node.id);
    nodes.set(node.id, node);
    maxObservedDegree = Math.max(maxObservedDegree, node.childrenIds.length);
    if (node.childrenIds.length > maxDegree || new Set(node.childrenIds).size !== node.childrenIds.length ||
        FORBIDDEN_TREE_KIND_PREFIXES.some((prefix) => node.nodeKind.startsWith(prefix))) {
      violations.add(node.id);
    }
  }

  for (const node of nodes.values()) {
    const parent = node.parentId === null ? undefined : nodes.get(node.parentId);
    if (node.id === contract.rootId ? node.parentId !== null : !parent?.childrenIds.includes(node.id)) {
      violations.add(node.id);
    }
    for (const childId of node.childrenIds) {
      if (nodes.get(childId)?.parentId !== node.id) violations.add(node.id);
    }
  }

  const visited = new Set<string>();
  const pending = [contract.rootId];
  for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
    const node = nodes.get(id);
    if (!node || visited.has(id)) {
      violations.add(id);
      continue;
    }
    visited.add(id);
    for (const childId of node.childrenIds) pending.push(childId);
  }
  for (const id of nodes.keys()) {
    if (!visited.has(id)) violations.add(id);
  }

  return {
    verdict: violations.size > 0 ? 'FAIL' : 'PASS',
    metric: `max_degree=${maxObservedDegree}/${maxDegree}`,
    detail: violations.size > 0
      ? 'EU tree has invalid links, reachability, node kinds, or branching degree.'
      : 'Every EU belongs to one rooted tree with reciprocal links and valid branching degree.',
    violatedNodeIds: [...violations],
  };
}

function slotAndProbeIntegrity({ contract, observation, packs, applicableProbes, incompleteProbeRuleIds = [] }: GateContext): RuleEvalOutput {
  const activeDomains = [...new Set(contract.activeDomains)];
  const activePacks = activeDomains.flatMap((id) => {
    const pack = packs?.get(id);
    return pack ? [pack] : [];
  });
  const branchPacks = activePacks.filter((pack) => pack.branch === contract.primaryBranch);
  const slots = new Map<string, EUContractNode>();
  const invalidSlots = new Set<string>();
  for (const node of contract.nodes) {
    if (node.templateSlot === null) continue;
    const previous = slots.get(node.templateSlot);
    if (previous) {
      invalidSlots.add(previous.id);
      invalidSlots.add(node.id);
    }
    slots.set(node.templateSlot, node);
  }
  const missingSlots: string[] = [];
  for (const pack of branchPacks) {
    for (const schema of pack.slotSchemas) {
      const node = slots.get(schema.slotId);
      if (schema.required && !node) missingSlots.push(schema.slotId);
      if (node && node.level !== schema.level) invalidSlots.add(node.id);
    }
  }

  const branchMismatch = branchPacks.length === 0 && activePacks.length === activeDomains.length;
  if (branchMismatch || invalidSlots.size > 0 || missingSlots.length > 0) {
    return {
      verdict: 'FAIL', metric: `slots=${slots.size}`,
      detail: branchMismatch
        ? `No active domain owns primary branch ${contract.primaryBranch}.`
        : `Invalid slot bindings${missingSlots.length > 0 ? `, missing ${missingSlots.join(', ')}` : ''}.`,
      violatedNodeIds: [...invalidSlots],
    };
  }
  if (activePacks.length < activeDomains.length) {
    return {
      verdict: 'UNKNOWN', metric: 'unregistered-domain', detail: 'An active domain pack is unavailable.',
      violatedNodeIds: [], falsificationTarget: 'evaluator_behavior',
    };
  }
  const missingProbes = [...(applicableProbes ?? [])].filter((probe) => !hasProbe(observation, probe));
  if (missingProbes.length > 0 || incompleteProbeRuleIds.length > 0) {
    return {
      verdict: 'UNKNOWN', metric: `missing_probes=${missingProbes.length}, incomplete_rules=${incompleteProbeRuleIds.length}`,
      detail: `Active probe evidence is incomplete: ${[...missingProbes, ...incompleteProbeRuleIds].join(', ')}.`,
      violatedNodeIds: [], falsificationTarget: 'evaluator_behavior',
    };
  }
  return {
    verdict: 'PASS', metric: `slots=${slots.size}`,
    detail: 'Slot bindings, primary branch, and active probe execution are consistent.', violatedNodeIds: [],
  };
}

function atomIntegrity({ contract }: RuleEvaluationContext): RuleEvalOutput {
  const nodes = new Map(contract.nodes.map((node) => [node.id, node]));
  const atoms = new Map<string, AtomEntry | EUContractGraph['atoms']['evidence'][string]>();
  const violations = new Set<string>();
  const badAtoms = new Set<string>();
  const cssVariables = new Set<string>();
  for (const section of [...ATOM_SECTIONS, 'evidence'] as const) {
    for (const [id, atom] of Object.entries(contract.atoms[section])) {
      if (id !== atom.atomId || atoms.has(id) || new Set(atom.usedBy).size !== atom.usedBy.length) {
        badAtoms.add(id);
      }
      atoms.set(id, atom);
      if ('cssVar' in atom && atom.cssVar !== null) {
        if (cssVariables.has(atom.cssVar)) badAtoms.add(id);
        cssVariables.add(atom.cssVar);
      }
      for (const euId of atom.usedBy) {
        if (!nodes.get(euId)?.atomRefs.includes(id)) {
          badAtoms.add(id);
          violations.add(euId);
        }
      }
    }
  }
  for (const node of contract.nodes) {
    if (new Set(node.atomRefs).size !== node.atomRefs.length ||
        node.atomRefs.some((id) => !atoms.get(id)?.usedBy.includes(node.id))) {
      violations.add(node.id);
    }
    if (node.epistemic.validation === 'verified') {
      const hasEvidence = node.atomRefs.some((id) => {
        const evidence = Object.hasOwn(contract.atoms.evidence, id) ? contract.atoms.evidence[id] : undefined;
        return Boolean(evidence?.sourceRef.trim() && evidence.digest.trim() && evidence.usedBy.includes(node.id));
      });
      if (node.epistemic.origin === 'unknown' || !hasEvidence) violations.add(node.id);
    }
  }
  const failed = violations.size > 0 || badAtoms.size > 0;
  return {
    verdict: failed ? 'FAIL' : 'PASS', metric: `invalid_atoms=${badAtoms.size}`,
    detail: failed ? 'Atom references and reverse indexes differ, or a verified EU lacks provenance or evidence.'
      : 'All seven atom sections have reciprocal references and verified EUs retain provenance and evidence.',
    violatedNodeIds: [...violations],
  };
}

export function computeLockedDigest(contract: EUContractGraph): string {
  const nodes = contract.nodes.filter((node) => node.mutable === 'LOCKED');
  const ids = new Set(nodes.map((node) => node.id));
  const opaque = new Set(contract.opaqueArtifactRefs);
  const refs = new Set(nodes.flatMap((node) => node.atomRefs));
  const atoms = [...ATOM_SECTIONS, 'evidence'] as const;
  return hashCanonical({
    nodes: Object.fromEntries(nodes.map((node) => [node.id, node])),
    edges: Object.fromEntries(contract.edges.filter((edge) =>
      ids.has(edge.sourceEuId) || ids.has(edge.targetEuId) || opaque.has(edge.edgeId) ||
      (edge.evidenceRef !== null && opaque.has(edge.evidenceRef)),
    ).map((edge) => [edge.edgeId, edge])),
    atoms: Object.fromEntries(atoms.map((section) => [section, Object.fromEntries(
      Object.entries(contract.atoms[section]).filter(([id]) => refs.has(id)).map(([id, { usedBy, ...atom }]) => [id, atom]),
    )])),
    opaqueArtifactRefs: [...contract.opaqueArtifactRefs].sort(),
  });
}

function preservation({ contract, observation, expectedBaseLockedDigest }: GateContext): RuleEvalOutput {
  const digest = computeLockedDigest(contract);
  const locked = contract.nodes.filter((node) => node.mutable === 'LOCKED').map((node) => node.id);
  if (expectedBaseLockedDigest !== undefined && expectedBaseLockedDigest !== digest) {
    return {
      verdict: 'FAIL', metric: digest, detail: 'The protected baseline digest changed.', violatedNodeIds: locked,
    };
  }
  const blockingRegions = contract.unresolvedRegions.filter((region) => region.blocksRelease);
  if (blockingRegions.length > 0) {
    return {
      verdict: 'FAIL', metric: digest,
      detail: `Unresolved release boundaries: ${blockingRegions.map((region) => region.regionId).join(', ')}.`,
      violatedNodeIds: [], falsificationTarget: 'input_assumption',
    };
  }
  const layout = lockedLayoutStatus(contract, observation);
  if (layout === 'missing' || layout === 'broken') {
    return {
      verdict: layout === 'missing' ? 'UNKNOWN' : 'FAIL', metric: digest,
      detail: layout === 'missing' ? 'Rendered LOCKED EUs require complete viewport evidence.'
        : 'At least one rendered LOCKED EU lost its unique visible binding.',
      violatedNodeIds: locked,
    };
  }
  return { verdict: 'PASS', metric: digest, detail: 'Protected regions satisfy the preservation gate.', violatedNodeIds: [] };
}

export function generalRules(): RegisteredRule[] {
  const definitions: Array<Pick<RegisteredRule, 'ruleId' | 'name' | 'evaluate'> & Partial<Pick<RegisteredRule, 'thresholds'>>> = [
    { ruleId: 'GN-01', name: 'EU tree integrity', evaluate: treeIntegrity, thresholds: { max_degree: 7 } },
    { ruleId: 'GN-02', name: 'Slot, branch, and probe integrity', evaluate: slotAndProbeIntegrity },
    { ruleId: 'GN-03', name: 'Atom indexes and epistemic evidence', evaluate: atomIntegrity },
    { ruleId: 'GN-04', name: 'Protected regions', evaluate: preservation },
  ];
  return definitions.map(({ ruleId, name, evaluate, thresholds = {} }) => ({
    ruleId, name, evaluate, thresholds, domain: 'general', severity: 'BLOCKER', description: name,
    requiresRuntimeObservation: false, requiredProbes: [], declaredThresholdKeys: Object.keys(thresholds),
  }));
}
