import { CausalEdgeSchema, EUContractGraphSchema, EUContractNodeSchema, hashCanonical } from '@kaiwu/core-contracts';
import type { CausalEdge, ChangeInputEU, EUContractGraph, EUContractNode, EpistemicState, SparseDeltaLedger } from '@kaiwu/core-contracts';
import { ATOM_SECTIONS, confirmedAtRevision } from '../model.js';
import { auditAndScopeStylePatch } from './patch-guard.js';

export type PatchResult = {
  ok: true;
  nextContract: EUContractGraph;
  scopedPatchCss?: string;
  deltaLedger: SparseDeltaLedger;
  impactedNodeIds: string[];
  invalidatedAssumptionIds: string[];
} | {
  ok: false;
  code: 'REVISION_CONFLICT' | 'LOCKED_NODE_VIOLATION' | 'OPAQUE_REGION_VIOLATION' | 'WRITE_SET_OUT_OF_BOUNDS' |
    'ASSERTION_TAMPER_FORBIDDEN' | 'STYLE_PATCH_FORBIDDEN';
  message: string;
  violatedIds: string[];
};

type PatchFailure = Extract<PatchResult, { ok: false }>;
const UPDATE_FIELDS = new Set(['name', 'role', 'componentRef', 'fsm', 'spatial', 'assertions', 'atomRefs']);

function failure(code: PatchFailure['code'], message: string, ...ids: string[]): PatchFailure {
  return { ok: false, code, message, violatedIds: [...new Set(ids)] };
}

function unknown(node: EUContractNode): boolean {
  return node.epistemic.origin === 'unknown' || node.epistemic.validation === 'unknown';
}

function downgradeValidation({ epistemic }: { epistemic: EpistemicState }) {
  if (epistemic.validation === 'verified') epistemic.validation = 'pending';
}

function componentIdentity(ref: EUContractNode['componentRef']) {
  if (!ref) return null;
  const { paramOverrides, ...identity } = ref;
  return identity;
}

export function patch(base: EUContractGraph, change: ChangeInputEU): PatchResult {
  if (base.projectId !== change.projectId || base.revision !== change.expectedBaseRevision) {
    return failure('REVISION_CONFLICT', 'The change does not match the current project and revision.', change.expectedBaseRevision);
  }
  const writeSet = new Set(change.writeSet);
  const opaque = new Set(base.opaqueArtifactRefs);
  const opaqueRefs = (node: EUContractNode) => [node.id, ...node.atomRefs, ...node.epistemic.lineage.sourceRefs]
    .filter((ref) => opaque.has(ref));
  const opaqueFailure = (...ids: string[]) => failure('OPAQUE_REGION_VIOLATION', 'Opaque artifact references are protected.', ...ids);
  const lockedFailure = (...ids: string[]) => failure('LOCKED_NODE_VIOLATION', 'The change would modify a protected EU field.', ...ids);
  const scopeFailure = (message: string, ...ids: string[]) => failure('WRITE_SET_OUT_OF_BOUNDS', message, ...ids);

  if (Object.hasOwn(change, 'opaqueArtifactRefs')) return opaqueFailure('opaqueArtifactRefs');
  const before = new Map(base.nodes.map((node) => [node.id, node]));
  const actorRole = change.actorRole ?? 'patch_agent';
  const edgePatches = change.edgePatches ?? [];
  if (actorRole !== 'gate_admin' && actorRole !== 'human') {
    const tamper = (id: string) => failure('ASSERTION_TAMPER_FORBIDDEN', 'Only the gate administrator or a human may edit existing gate expectations.', id);
    const removedNodes = new Set<string>();
    for (const { nodeId, op, partial } of change.nodePatches) {
      if (op === 'update' && partial && (Object.hasOwn(partial, 'assertions') || Object.hasOwn(partial, 'fsm'))) {
        return tamper(nodeId);
      }
      if (op === 'remove') {
        const node = before.get(nodeId);
        if (node && (node.assertions.length > 0 || node.fsm)) return tamper(nodeId);
        removedNodes.add(nodeId);
      }
    }
    const editedEdge = edgePatches.find(({ op }) => op === 'update' || op === 'remove');
    if (editedEdge) return tamper(editedEdge.edgeId);
    const lostEdge = base.edges.find(({ sourceEuId, targetEuId }) => removedNodes.has(sourceEuId) || removedNodes.has(targetEuId));
    if (lostEdge) return tamper(lostEdge.edgeId);
  }

  const next = structuredClone(base);
  const nodes = new Map(next.nodes.map((node) => [node.id, node]));
  if (nodes.size !== base.nodes.length) return scopeFailure('Duplicate EU identifiers prevent a scoped update.');
  const writes = new Set<string>();
  const added = new Set<string>();
  const removed = new Set<string>();
  for (const edit of change.nodePatches) {
    const { nodeId, op, node, partial } = edit;
    const existing = nodes.get(nodeId);
    const protectedRefs = existing ? opaqueRefs(existing) : [];
    if (opaque.has(nodeId) || nodeId === 'opaqueArtifactRefs' || protectedRefs.length > 0 ||
        (partial && Object.hasOwn(partial, 'opaqueArtifactRefs')) || (node && Object.hasOwn(node, 'opaqueArtifactRefs'))) {
      return opaqueFailure(nodeId, ...protectedRefs);
    }
    if (existing?.mutable === 'LOCKED') return lockedFailure(nodeId);
    if (existing?.mutable === 'SLOT_ONLY' && (op !== 'update' || !partial ||
        Object.keys(partial).some((key) => key !== 'atomRefs' && key !== 'componentRef') ||
        (Object.hasOwn(partial, 'componentRef') &&
          hashCanonical(componentIdentity(partial.componentRef)) !== hashCanonical(componentIdentity(existing.componentRef))))) {
      return lockedFailure(nodeId);
    }
    if (!writeSet.has(nodeId) || writes.has(nodeId)) {
      return scopeFailure('Each edited EU must appear once in the change and belong to its writeSet.', nodeId);
    }
    writes.add(nodeId);
    if (op === 'add') {
      if (existing || !node || node.id !== nodeId || node.parentId === null) {
        return scopeFailure('An added EU requires a new matching ID and an explicit parent.', nodeId);
      }
      const parsed = EUContractNodeSchema.safeParse(node);
      if (!parsed.success) return scopeFailure('The added EU has invalid fields.', nodeId);
      const refs = opaqueRefs(parsed.data);
      if (refs.length > 0) return opaqueFailure(nodeId, ...refs);
      added.add(nodeId);
      const newNode = structuredClone(parsed.data);
      downgradeValidation(newNode);
      nodes.set(nodeId, newNode);
    } else if (op === 'remove') {
      if (!existing || nodeId === base.rootId) return scopeFailure('Only existing non-root EUs can be removed.', nodeId);
      removed.add(nodeId);
      nodes.delete(nodeId);
    } else {
      if (!existing || !partial || Object.keys(partial).some((key) => !UPDATE_FIELDS.has(key))) {
        return scopeFailure('The update must target an existing EU and use permitted fields.', nodeId);
      }
      const updated = EUContractNodeSchema.safeParse({ ...existing, ...partial });
      if (!updated.success) return scopeFailure('The patch would produce invalid EU fields.', nodeId);
      const refs = opaqueRefs(updated.data);
      if (refs.length > 0) return opaqueFailure(nodeId, ...refs);
      nodes.set(nodeId, structuredClone(updated.data));
    }
  }

  const parents = new Set<string>();
  for (const nodeId of [...added, ...removed]) {
    const node = nodes.get(nodeId) ?? before.get(nodeId)!;
    const parentId = node.parentId;
    if (parentId === null) return scopeFailure('A structural edit requires a parent.', nodeId);
    const parent = nodes.get(parentId);
    if (!parent) {
      if (removed.has(nodeId) && removed.has(parentId)) continue;
      return scopeFailure('The structural edit requires an existing parent.', nodeId, parentId);
    }
    const protectedRefs = opaqueRefs(parent);
    if (protectedRefs.length > 0) return opaqueFailure(parentId, ...protectedRefs);
    const parentBefore = before.get(parentId);
    if (parentBefore && parentBefore.mutable !== 'OPEN') return lockedFailure(parentId);
    if (!writeSet.has(parentId)) return scopeFailure('The structural edit also writes to its parent.', parentId);
    if (removed.has(nodeId)) {
      parent.childrenIds = parent.childrenIds.filter((id) => id !== nodeId);
    } else if (!parent.childrenIds.includes(nodeId)) {
      parent.childrenIds.push(nodeId);
    }
    parents.add(parentId);
  }
  for (const nodeId of removed) {
    const remaining = before.get(nodeId)!.childrenIds.filter((id) => nodes.has(id));
    if (remaining.length > 0) return scopeFailure('Removing a parent requires removing its children in scope.', ...remaining);
  }
  for (const nodeId of added) {
    const node = nodes.get(nodeId)!;
    if (new Set(node.childrenIds).size !== node.childrenIds.length ||
        node.childrenIds.some((id) => nodes.get(id)?.parentId !== nodeId)) {
      return scopeFailure('An added EU must agree with the parent links of its children.', nodeId);
    }
    const ancestors = new Set([nodeId]);
    let parent = node.parentId;
    while (parent !== null && added.has(parent)) {
      if (ancestors.has(parent)) return scopeFailure('Added EUs cannot form a cycle.', nodeId, parent);
      ancestors.add(parent);
      parent = nodes.get(parent)!.parentId;
    }
  }

  for (const node of nodes.values()) {
    const invalidReference = node.fsm?.transitions.find(({ targetEuId }) =>
      removed.has(targetEuId) || (writes.has(node.id) && !nodes.has(targetEuId)),
    );
    if (invalidReference) return scopeFailure('An FSM transition must retain its target EU.', node.id, invalidReference.targetEuId);
  }

  const changed = new Set<string>();
  const derived = new Set(added);
  const editedAtoms = new Set<string>();
  for (const edit of change.atomPatches) {
    if (opaque.has(edit.atomId)) return opaqueFailure(edit.atomId);
    if (!ATOM_SECTIONS.includes(edit.section) || !writeSet.has(edit.atomId) || editedAtoms.has(edit.atomId)) {
      return scopeFailure('Each atom value write must target an allowed section and belong to the writeSet.', edit.atomId);
    }
    editedAtoms.add(edit.atomId);
    const section = next.atoms[edit.section];
    const atom = Object.hasOwn(section, edit.atomId) ? section[edit.atomId] : undefined;
    if (!atom) return scopeFailure('The atom value write targets an unknown atom.', edit.atomId);
    const users = base.nodes.filter((node) => node.atomRefs.includes(edit.atomId) || atom.usedBy.includes(node.id));
    const lockedUsers = users.filter((node) => node.mutable === 'LOCKED').map((node) => node.id);
    if (lockedUsers.length > 0) return lockedFailure(...lockedUsers);
    const protectedRefs = users.flatMap(opaqueRefs);
    if (protectedRefs.length > 0) return opaqueFailure(edit.atomId, ...protectedRefs);
    if (hashCanonical(atom.value) !== hashCanonical(edit.value)) {
      atom.value = structuredClone(edit.value);
      downgradeValidation(atom);
      changed.add(edit.atomId);
    }
  }

  const atomIndex = new Map(Object.values(next.atoms).flatMap((section) => Object.entries(section)));
  for (const id of writes) {
    const oldRefs = new Set(before.get(id)?.atomRefs ?? []);
    const newRefs = new Set(nodes.get(id)?.atomRefs ?? []);
    if (removed.has(id)) {
      for (const [ref, evidence] of Object.entries(next.atoms.evidence)) {
        if (evidence.usedBy.includes(id)) oldRefs.add(ref);
      }
    }
    if (newRefs.size !== (nodes.get(id)?.atomRefs.length ?? 0)) return scopeFailure('Duplicate atom references in an edited EU.', id);
    for (const ref of new Set([...oldRefs, ...newRefs])) {
      if (oldRefs.has(ref) === newRefs.has(ref)) continue;
      const atom = atomIndex.get(ref);
      if (!atom && newRefs.has(ref)) return scopeFailure('New EU atom references must resolve.', id, ref);
      if (!atom) continue;
      atom.usedBy = atom.usedBy.filter((euId: string) => euId !== id);
      if (newRefs.has(ref)) atom.usedBy.push(id);
      derived.add(ref);
    }
  }

  const impacted = new Set<string>();
  for (const id of new Set([...writes, ...parents])) {
    const nextNode = nodes.get(id);
    if (added.has(id) || removed.has(id)) impacted.add(id);
    else if (nextNode && hashCanonical(before.get(id)) !== hashCanonical(nextNode)) {
      downgradeValidation(nextNode);
      changed.add(id);
      impacted.add(id);
    }
  }
  for (const node of [...base.nodes, ...nodes.values()]) {
    if (node.atomRefs.some((ref) => editedAtoms.has(ref) && changed.has(ref))) impacted.add(node.id);
  }

  function protectedEdge(edge: CausalEdge): PatchFailure | undefined {
    const endpoints = [nodes.get(edge.sourceEuId) ?? before.get(edge.sourceEuId), nodes.get(edge.targetEuId) ?? before.get(edge.targetEuId)];
    const protectedEndpoint = endpoints.find((endpoint) => endpoint && endpoint.mutable !== 'OPEN');
    if (protectedEndpoint) return lockedFailure(protectedEndpoint.id);
    const refs = endpoints.flatMap((endpoint) => endpoint ? opaqueRefs(endpoint) : []);
    if (refs.length > 0 || opaque.has(edge.edgeId) || (edge.evidenceRef !== null && opaque.has(edge.evidenceRef))) {
      return opaqueFailure(edge.edgeId, ...refs);
    }
  }

  const editedEdges = new Set<string>();
  const edgeImpact = (edge: CausalEdge) => {
    impacted.add(edge.sourceEuId);
    impacted.add(edge.targetEuId);
  };
  for (const { op, edgeId, edge } of edgePatches) {
    if (opaque.has(edgeId) || edgeId === 'opaqueArtifactRefs') return opaqueFailure(edgeId);
    const existingEdges = next.edges.filter((candidate) => candidate.edgeId === edgeId);
    if (!writeSet.has(edgeId) || editedEdges.has(edgeId) || existingEdges.length > 1) {
      return scopeFailure('Each edited edge must have a unique ID in the writeSet.', edgeId);
    }
    editedEdges.add(edgeId);
    const existing = existingEdges[0];
    if (op === 'add' ? existing : !existing) return scopeFailure('The edge operation conflicts with an existing edge ID.', edgeId);
    const protectedExisting = existing && protectedEdge(existing);
    if (protectedExisting) return protectedExisting;
    if (op === 'remove') {
      next.edges = next.edges.filter((candidate) => candidate.edgeId !== edgeId);
      edgeImpact(existing!);
      continue;
    }
    const parsed = CausalEdgeSchema.safeParse(edge);
    if (!parsed.success || parsed.data.edgeId !== edgeId ||
        !nodes.has(parsed.data.sourceEuId) || !nodes.has(parsed.data.targetEuId)) {
      return scopeFailure('An edge write requires a matching ID and two existing EUs.', edgeId);
    }
    const replacement = parsed.data;
    const protectedReplacement = protectedEdge(replacement);
    if (protectedReplacement) return protectedReplacement;
    if (!existing) {
      next.edges.push(replacement);
      derived.add(edgeId);
      edgeImpact(replacement);
    } else if (hashCanonical(existing) !== hashCanonical(replacement)) {
      next.edges[next.edges.indexOf(existing)] = replacement;
      changed.add(edgeId);
      edgeImpact(existing);
      edgeImpact(replacement);
    }
  }
  for (const edge of next.edges) {
    if (!removed.has(edge.sourceEuId) && !removed.has(edge.targetEuId)) continue;
    const protection = protectedEdge(edge);
    if (protection) return protection;
    edgeImpact(edge);
  }
  next.nodes = [...nodes.values()];
  next.edges = next.edges.filter((edge) => !removed.has(edge.sourceEuId) && !removed.has(edge.targetEuId));

  const scopedStyles: string[] = [];
  for (const style of change.stylePatches ?? []) {
    const { targetEuId } = style;
    const audit = auditAndScopeStylePatch({ contract: next, ...style });
    if (!audit.ok) {
      return failure('STYLE_PATCH_FORBIDDEN', audit.violations.map(({ code, detail }) => code + ' ' + detail).join(', '), targetEuId);
    }
    const target = nodes.get(targetEuId)!;
    const refs = opaqueRefs(target);
    if (refs.length > 0) return opaqueFailure(targetEuId, ...refs);
    if (!writeSet.has(targetEuId)) return scopeFailure('A style patch target must belong to the writeSet.', targetEuId);
    scopedStyles.push(audit.scopedCss);
    impacted.add(targetEuId);
    changed.add(targetEuId);
    downgradeValidation(target);
  }
  const scopedPatchCss = scopedStyles.length > 0 ? scopedStyles.join('\n') : undefined;
  const graphCheck = EUContractGraphSchema.safeParse(next);
  if (!graphCheck.success) return scopeFailure(graphCheck.error.issues[0]!.message, ...impacted);
  const remainingEdgeIds = new Set(next.edges.map(({ edgeId }) => edgeId));
  const lostIds = [...removed, ...base.edges.filter(({ edgeId }) => !remainingEdgeIds.has(edgeId)).map(({ edgeId }) => edgeId)];
  const invalidatedAssumptionIds: string[] = [];
  if (impacted.size > 0 || changed.size > 0) {
    for (const ref of change.impactRefs) {
      if (before.has(ref) || nodes.has(ref)) impacted.add(ref);
      for (const euId of atomIndex.get(ref)?.usedBy ?? []) impacted.add(euId);
    }
    const dependencyLinks = new Map<string, Set<string>>();
    const link = (from: string, to: string) => {
      const neighbors = dependencyLinks.get(from) ?? new Set<string>();
      neighbors.add(to);
      dependencyLinks.set(from, neighbors);
    };
    for (const edge of [...base.edges, ...next.edges]) {
      link(edge.sourceEuId, edge.targetEuId);
      link(edge.targetEuId, edge.sourceEuId);
      if (change.impactRefs.includes(edge.edgeId)) {
        impacted.add(edge.sourceEuId);
        impacted.add(edge.targetEuId);
      }
    }
    for (const node of [...base.nodes, ...next.nodes]) {
      for (const transition of node.fsm?.transitions ?? []) {
        link(node.id, transition.targetEuId);
        link(transition.targetEuId, node.id);
      }
      for (const parentRef of node.epistemic.lineage.parentRefs) link(parentRef, node.id);
    }
    for (const euId of impacted) {
      for (const related of dependencyLinks.get(euId) ?? []) impacted.add(related);
    }
    next.revision = hashCanonical({ contract: next, impacted: [...impacted].sort(), scopedPatchCss });
    next.assumptions = next.assumptions.map((assumption) => {
      const reset = impacted.has(assumption.euId) || !confirmedAtRevision(assumption, base.revision);
      if (reset && assumption.status === 'confirmed') invalidatedAssumptionIds.push(assumption.assumptionId);
      return {
        ...assumption, boundSnapshotRev: next.revision,
        status: reset ? 'open' : assumption.status, confirmedAt: reset ? null : assumption.confirmedAt,
      };
    });
  }

  const unresolvedIds = new Set(next.unresolvedRegions.map((region) => region.regionId));
  for (const node of next.nodes) {
    if (unknown(node)) unresolvedIds.add(node.id);
  }
  const deltaLedger: SparseDeltaLedger = {
    baseRevision: base.revision, nextRevision: next.revision, changedIds: [...changed], lostIds,
    derivedIds: [...derived].filter((id) => !changed.has(id)), unresolvedIds: [...unresolvedIds],
    preservedLockedIds: base.nodes.filter((node) => node.mutable === 'LOCKED' && !unresolvedIds.has(node.id)).map((node) => node.id),
    opaquePreservedRefs: [...next.opaqueArtifactRefs],
  };
  return {
    ok: true, nextContract: next, deltaLedger, impactedNodeIds: [...impacted], invalidatedAssumptionIds,
    ...(scopedPatchCss === undefined ? {} : { scopedPatchCss }),
  };
}
