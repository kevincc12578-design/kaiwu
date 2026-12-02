import { loadKaiwuPolicy } from '@kaiwu/core-contracts';
import type { EUContractGraph, RuntimeObservation, SpatialTier } from '@kaiwu/core-contracts';
import { describe, expect, it } from 'vitest';
import { createKernel } from '../../../kernel/src/index.js';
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

function evaluate(ruleId: string, graph: EUContractGraph, measured: RuntimeObservation | null,
  overrides: Record<string, number | boolean> = {}) {
  const rule = create3dDomainPack().rules.find((candidate) => candidate.ruleId === ruleId)!;
  return rule.evaluate({ contract: graph, observation: measured, thresholds: { ...rule.thresholds, ...overrides },
    recordThresholdRead() {} });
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

describe('S3D-02 frame budgets', () => {
  it('consumes every declared threshold during kernel integrity validation', () => {
    expect(createKernel([create3dDomainPack()]).assertIntegrity().ok).toBe(true);
  });

  describe.each([['shader_single_pass', 4], ['instanced_mesh', 24]] as const)('%s tier', (tier, drawLimit) => {
    const budget = loadKaiwuPolicy('flagship_strict_v36').policy.spatialBudgetsByTier[tier];
    function gpuContract() {
      const graph = contract('DOM_SYNCED_3D');
      graph.nodes[0]!.spatial!.renderBudgetTier = tier;
      return graph;
    }

    it('passes at the policy limits and reports the declared tier', () => {
      const measured = observation(1);
      Object.assign(measured.webgl!, { maxDrawCallsPerFrame: drawLimit, maxTrianglesPerFrame: 150_000 });
      expect(evaluate('S3D-02', gpuContract(), measured, budget)).toMatchObject({
        verdict: 'PASS',
        metric: `tier=${tier}, draw_calls=${drawLimit}/${drawLimit}, triangles=150000/150000, resources_delta=0, paused=true`,
      });
    });

    it.each([
      ['draw calls', { maxDrawCallsPerFrame: drawLimit + 1 }],
      ['triangles', { maxTrianglesPerFrame: 150_001 }],
      ['undisposed resources', { undisposedResourcesDelta: 1 }],
      ['hidden draws', { pausedWhenHidden: false }],
    ])('fails when %s exceed the policy', (_metric, webgl) => {
      const measured = observation(1);
      Object.assign(measured.webgl!, webgl);
      expect(evaluate('S3D-02', gpuContract(), measured, budget)).toMatchObject({
        verdict: 'FAIL', metric: expect.stringContaining(`tier=${tier},`),
      });
    });

    it('requires a live WebGL budget sample', () => {
      const incomplete = observation(1);
      incomplete.missingProbes.push('webgl-budget');
      for (const measured of [null, observation(), incomplete]) {
        expect(evaluate('S3D-02', gpuContract(), measured, budget)).toMatchObject({
          verdict: 'UNKNOWN', metric: expect.stringContaining(`tier=${tier},`),
        });
      }
    });

    it('does not apply a GPU budget from a CSS-only scene', () => {
      const graph = contract('CSS_3D', 'APP_WORKBENCH');
      graph.nodes[0]!.spatial!.renderBudgetTier = tier;
      expect(evaluate('S3D-02', graph, observation(), budget)).toMatchObject({
        verdict: 'NOT_APPLICABLE', metric: expect.stringContaining('tier=default,'),
      });
    });
  });

  it('takes the tightest per-node limits and reports mesh when rendered GPU tiers differ', () => {
    const graph = contract('DOM_SYNCED_3D');
    Object.assign(graph.nodes[0]!.spatial!, { renderBudgetTier: 'shader_single_pass', maxDrawCalls: 2, maxTriangles: 12 });
    graph.nodes.push({ ...graph.nodes[0]!, id: 'mesh', spatial: {
      tier: 'SCROLL_STAGE_3D', a11yMirror: true, renderBudgetTier: 'instanced_mesh', maxDrawCalls: 3, maxTriangles: 8,
    } });
    const measured = observation(1);
    Object.assign(measured.webgl!, { maxDrawCallsPerFrame: 3, maxTrianglesPerFrame: 9 });
    expect(evaluate('S3D-02', graph, measured)).toMatchObject({
      verdict: 'FAIL', metric: 'tier=instanced_mesh, draw_calls=3/2, triangles=9/8, resources_delta=0, paused=true',
    });

    graph.nodes[1]!.rendered = false;
    expect(evaluate('S3D-02', graph, measured).metric).toContain('tier=shader_single_pass,');
    delete graph.nodes[0]!.spatial!.renderBudgetTier;
    expect(evaluate('S3D-02', graph, measured).metric).toContain('tier=default,');
  });
});
