import { canonicalJson, hashCanonical } from '@kaiwu/core-contracts';
import type { ComponentManifest, EUContractGraph, RuntimeObservation } from '@kaiwu/core-contracts';
import {
  activeRuleIds, ATOM_SECTIONS, completeViewports, hasProbe, replayRequirements, tokenNames,
} from '../model.js';
import type { PackIndex, RuleIndex } from '../model.js';

export function projectScaffold(
  contract: EUContractGraph,
  registryIndex: Map<string, ComponentManifest>,
  packs: PackIndex,
  rules: RuleIndex,
) {
  const componentFor = (registryId: string | undefined) => registryId ? registryIndex.get(registryId) : undefined;
  const ruleIds = new Set(activeRuleIds(contract, packs));
  const slots = contract.nodes.filter((node) => node.rendered).map((node) => {
    const manifest = componentFor(node.componentRef?.registryId);
    for (const id of manifest?.assertions ?? []) ruleIds.add(id);
    return { euId: node.id, role: node.role, mutable: node.mutable, componentId: manifest?.id ?? null };
  });
  const cssVariables = Object.fromEntries(ATOM_SECTIONS.flatMap((section) =>
    Object.values(contract.atoms[section]).flatMap((atom) => {
      if (!atom.cssVar) return [];
      const value = typeof atom.value === 'object' ? canonicalJson(atom.value) : String(atom.value);
      return [[atom.cssVar, value + (typeof atom.value === 'number' ? atom.unit ?? '' : '')]];
    }),
  ));
  const fsmBindings = contract.nodes.flatMap((node) => node.fsm ? [{
    euId: node.id, initial: node.fsm.initial, events: [...new Set(node.fsm.transitions.map((transition) => transition.on))],
  }] : []);
  const requiredProbes = [...new Set([
    ...contract.activeDomains.flatMap((id) => packs.get(id)?.requiredProbes ?? []),
    ...[...ruleIds].flatMap((id) => rules.get(id)?.requiredProbes ?? []),
    ...(contract.nodes.some((node) => node.rendered && node.mutable === 'LOCKED') ? ['viewport-layout'] : []),
  ])];
  return { slots, cssVariables, fsmBindings, requiredProbes };
}

export function lockedLayoutStatus(contract: EUContractGraph, observation: RuntimeObservation | null) {
  const locked = contract.nodes.filter((node) => node.rendered && node.mutable === 'LOCKED');
  if (locked.length === 0) return 'intact';
  const views = observation && hasProbe(observation, 'viewport-layout') ? completeViewports(observation) : null;
  if (!views) return 'missing';
  const broken = locked.some(({ id }) => views.some((view) =>
    view.boundEuIds.filter((euId) => euId === id).length !== 1 || view.duplicateEuIds.includes(id) ||
    view.occludedTextEuIds.includes(id),
  ));
  return broken ? 'broken' : 'intact';
}

export function putBackDiff(contract: EUContractGraph, observation: RuntimeObservation) {
  const bound = observation.contractHash === hashCanonical(contract) ? observation : null;
  const views = bound && hasProbe(bound, 'viewport-layout') ? completeViewports(bound) : null;
  const missingEuIds = contract.nodes.filter((node) => node.rendered &&
    (!views || views.some((view) => !view.boundEuIds.includes(node.id))),
  ).map((node) => node.id);
  const duplicateEuIds = new Set<string>();
  for (const view of views ?? []) {
    const seen = new Set<string>();
    for (const id of view.boundEuIds) {
      if (seen.has(id)) duplicateEuIds.add(id);
      seen.add(id);
    }
    for (const id of view.duplicateEuIds) duplicateEuIds.add(id);
  }

  const replay = replayRequirements(contract);
  const interactions = bound && hasProbe(bound, 'fsm-replay') ? bound.interactions : [];
  const brokenFsmEdges = [...replay.missing.map(({ id }) => id), ...replay.edges.filter((edge) => {
    const matches = interactions.filter((sample) => sample.edgeId === edge.edgeId);
    return matches.length !== 1 || matches[0]?.edgeType !== edge.edgeType || !matches[0].executed || !matches[0].passed;
  }).map((edge) => edge.edgeId)];
  const unconsumedTokens = tokenNames(contract).filter((name) => !views || !hasProbe(bound, 'token-computed') ||
    views.some((view) => {
      const token = view.computedTokens[name];
      return !token?.declared || !token.referenced || token.resolvedValue.trim() === '';
    }),
  );
  return {
    missingEuIds, duplicateEuIds: [...duplicateEuIds], brokenFsmEdges, unconsumedTokens,
    lockedLayoutBroken: lockedLayoutStatus(contract, bound) !== 'intact',
  };
}
