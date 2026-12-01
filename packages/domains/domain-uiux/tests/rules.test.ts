import type { EUContractGraph, RuntimeObservation } from '@kaiwu/core-contracts';
import { expect, it } from 'vitest';
import { createUiuxDomainPack } from '../src/index.js';

it('requires the policy minimum even when an empty graph has successful keyboard evidence', () => {
  const pack = createUiuxDomainPack();
  const rule = pack.rules.find(({ ruleId }) => ruleId === 'UI-03')!;
  const contract: EUContractGraph = {
    schemaVersion: '3.5.0', projectId: 'ui-rule', revision: 'r1', title: 'UI',
    activeDomains: ['uiux'], primaryBranch: 'APP_WORKBENCH', recipeId: 'pro-workbench', rootId: 'root',
    nodes: [{
      id: 'root', name: 'Root', level: 'L0', parentId: null, childrenIds: [], nodeKind: 'root', role: 'main',
      rendered: true, templateSlot: null, mutable: 'OPEN', atomRefs: [],
      assertions: [{ ruleId: 'UI-03', params: { requireKeyboardFocus: true } }],
      epistemic: { origin: 'observed', validation: 'verified', lineage: {
        sourceRefs: [], parentRefs: [], operatorRef: 'test', ruleRevRefs: [], baseSnapshotRev: 'r1',
      } },
    }],
    edges: [], opaqueArtifactRefs: [], unresolvedRegions: [], assumptions: [],
    atoms: { surface: {}, typography: {}, layout: {}, motion: {}, spatial3d: {}, narrative: {}, evidence: {} },
  };
  const observation: RuntimeObservation = {
    schemaVersion: '3.5.0', observationId: 'workspace', observedAt: '2026-01-01T00:00:00Z',
    contractHash: 'contract', artifactHash: 'artifact', verifierRev: 'fixture',
    env: { chromiumVersion: '', platform: '', webglRenderer: '', headless: true },
    executedProbes: ['keyboard-focus'], missingProbes: [], consoleErrors: [], externalRequestsBlocked: [],
    astAudit: { passed: true, staticTraceIds: [], forbiddenPatternsFound: [], hasReducedMotionQuery: true },
    viewports: [], scroll: null, webgl: null, kitProbes: [],
    interactions: [{ edgeId: 'keyboard-focus:root', edgeType: 'RESTORES_FOCUS', executed: true, passed: true,
      detail: 'Reached root by Tab', metrics: { euId: 'root' } }],
  };
  const context = { contract, observation, recordThresholdRead() {} };
  expect(rule.evaluate({ ...context, thresholds: rule.thresholds }).verdict).toBe('PASS');
  expect(rule.evaluate({ ...context, thresholds: { ...rule.thresholds, min_causal_edges: 1 } }).verdict).toBe('FAIL');
  expect(rule.declaredThresholdKeys).toContain('min_causal_edges');
});
