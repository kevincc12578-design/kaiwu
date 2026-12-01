import type { EUContractGraph, RuntimeObservation, SpatialTier } from '@kaiwu/core-contracts';
import { describe, expect, it } from 'vitest';
import { create3dDomainPack } from '../src/index.js';

function contract(tier: SpatialTier, primaryBranch: EUContractGraph['primaryBranch'] = 'SPATIAL_3D'): EUContractGraph {
  return {
    schemaVersion: '3.5.0', projectId: 'spatial-rule', revision: 'r1', title: 'Stage',
    activeDomains: ['3d'], primaryBranch, recipeId: 'tactile-editorial', rootId: 'stage',
    nodes: [{
      id: 'stage', level: 'L0', parentId: null, childrenIds: [], name: 'Stage', nodeKind: 'root', role: 'stage',
      templateSlot: null, rendered: true, mutable: 'OPEN', atomRefs: [], assertions: [],
      spatial: { tier, a11yMirror: true },
      epistemic: { origin: 'observed', validation: 'verified', lineage: {
        sourceRefs: [], parentRefs: [], operatorRef: 'test', ruleRevRefs: [], baseSnapshotRev: 'r1',
      } },
    }],
    edges: [], opaqueArtifactRefs: [], unresolvedRegions: [], assumptions: [],
    atoms: { surface: {}, typography: {}, layout: {}, motion: {}, spatial3d: {}, narrative: {}, evidence: {} },
  };
}

function observation(activeContexts = 0): RuntimeObservation {
  return {
    schemaVersion: '3.5.0', observationId: 'scene', observedAt: '2026-01-01T00:00:00Z',
    contractHash: 'contract', artifactHash: 'artifact', verifierRev: 'fixture',
    env: { chromiumVersion: '', platform: '', webglRenderer: '', headless: true },
    executedProbes: ['static-ast', 'webgl-budget', 'reduced-motion'], missingProbes: [],
    consoleErrors: [], externalRequestsBlocked: [], viewports: [], interactions: [], scroll: null, kitProbes: [],
    astAudit: { passed: true, staticTraceIds: [], forbiddenPatternsFound: [], hasReducedMotionQuery: true },
    webgl: { activeContexts, maxDrawCallsPerFrame: 0, maxTrianglesPerFrame: 0, undisposedResourcesDelta: 0,
      pausedWhenHidden: true, maxDomSyncDriftPx: 0, contextLostFallbackMs: null, contextLostFallbackVisible: false,
      reducedMotionZeroed: true, telemetryP95FrameMs: null },
  };
}

function evaluate(ruleId: string, graph: EUContractGraph, measured: RuntimeObservation) {
  const rule = create3dDomainPack().rules.find((candidate) => candidate.ruleId === ruleId)!;
  return rule.evaluate({ contract: graph, observation: measured, thresholds: rule.thresholds, recordThresholdRead() {} });
}

describe('spatial scene gates', () => {
  it('rejects a primary CSS scene even if it creates a GPU context', () => {
    expect(evaluate('S3D-01', contract('CSS_3D'), observation(1))).toMatchObject({
      verdict: 'FAIL', falsificationTarget: 'rule_applicability',
    });
  });

  it.each([[0, 'FAIL'], [1, 'PASS'], [2, 'FAIL']])('requires exactly one context for a primary stage with %i observed', (contexts, verdict) => {
    expect(evaluate('S3D-01', contract('SCROLL_STAGE_3D'), observation(contexts)).verdict).toBe(verdict);
  });

  it('still enforces measured reduced motion in a secondary CSS scene', () => {
    const graph = contract('CSS_3D', 'APP_WORKBENCH');
    const measured = observation();
    expect(evaluate('S3D-02', graph, measured).verdict).toBe('NOT_APPLICABLE');
    expect(evaluate('S3D-03', graph, measured).verdict).toBe('NOT_APPLICABLE');
    expect(evaluate('S3D-04', graph, measured).verdict).toBe('PASS');
    measured.astAudit.hasReducedMotionQuery = false;
    expect(evaluate('S3D-04', graph, measured).verdict).toBe('FAIL');
    measured.astAudit.hasReducedMotionQuery = true;
    measured.webgl!.reducedMotionZeroed = false;
    expect(evaluate('S3D-04', graph, measured).verdict).toBe('FAIL');
    measured.missingProbes.push('reduced-motion');
    expect(evaluate('S3D-04', graph, measured).verdict).toBe('UNKNOWN');
  });
});
