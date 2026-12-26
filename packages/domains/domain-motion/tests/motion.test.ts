import vectors from '../../../../tests/v37/MX01/vectors.json';
import { describe, expect, it } from 'vitest';
import type { EUContractGraph, MotionCraftProbe, RuntimeObservation } from '@kaiwu/core-contracts';
import { createMotionDomainPack } from '../src/index.js';

const mockContract = {
  schemaVersion: '3.6.0',
  projectId: 'motion-test',
  revision: 'rev-1',
  primaryBranch: 'APP_WORKBENCH',
  activeDomains: ['uiux', 'motion'],
  recipeId: 'pro-workbench',
  rootId: 'eu_L0_root',
  nodes: [],
  edges: [],
  atoms: { surface: {}, typography: {}, layout: {}, motion: {}, spatial3d: {}, narrative: {}, evidence: {} },
  assumptions: [],
  opaqueArtifactRefs: [],
  unresolvedRegions: [],
} as unknown as EUContractGraph;

function observationWith(motionCraft: MotionCraftProbe | null, probes = ['motion-craft', 'reduced-motion']): RuntimeObservation {
  return {
    schemaVersion: '3.6.0',
    observationId: 'obs-1',
    observedAt: '2026-12-10T00:00:00.000Z',
    contractHash: 'a'.repeat(64),
    artifactHash: 'b'.repeat(64),
    verifierRev: 'kaiwu-verifier@3.6.0-p2',
    env: { chromiumVersion: '132', platform: 'win32', webglRenderer: 'SwiftShader', headless: true },
    executedProbes: probes,
    missingProbes: [],
    consoleErrors: [],
    externalRequestsBlocked: [],
    astAudit: { passed: true, staticTraceIds: [], forbiddenPatternsFound: [], hasReducedMotionQuery: true },
    viewports: [],
    interactions: [],
    scroll: null,
    webgl: null,
    kitProbes: [],
    motionCraft,
  };
}

function cleanMotion(): MotionCraftProbe {
  return {
    layoutThrashProperties: [],
    transitionAllCount: 0,
    interactionP95FrameMs: 16.8,
    maxNeighborJitterPx: 0.25,
    firstResponseMs: 32,
    maxSettleMs: 380,
    interruptiblePassed: true,
    stuckAnimationsCount: 0,
    reducedMotionSettled: true,
    sampledControls: 4,
    violatedEuIds: [],
  };
}

describe('@kaiwu/domain-motion', () => {
  const pack = createMotionDomainPack();
  const rule = (id: string) => pack.rules.find((r) => r.ruleId === id)!;

  it('registers all 4 motion craft rules', () => {
    expect(pack.id).toBe('motion');
    expect(pack.rules.map((r) => r.ruleId)).toEqual(['M-01', 'M-02', 'M-03', 'M-04']);
  });

  it('passes all 4 rules on clean compositor-only interruptible motion', () => {
    const obs = observationWith(cleanMotion());
    for (const r of pack.rules) {
      const out = r.evaluate({
        contract: mockContract,
        observation: obs,
        thresholds: r.thresholds,
        recordThresholdRead: () => {},
      });
      expect(out.verdict, r.ruleId).toBe('PASS');
    }
  });

  it('fails M-01 when layout-thrashing properties or transition: all are detected', () => {
    const obs = observationWith({
      ...cleanMotion(),
      layoutThrashProperties: ['width', 'height'],
      transitionAllCount: 1,
      violatedEuIds: ['eu_L2_cta'],
    });
    const out = rule('M-01').evaluate({
      contract: mockContract,
      observation: obs,
      thresholds: rule('M-01').thresholds,
      recordThresholdRead: () => {},
    });
    expect(out.verdict).toBe('FAIL');
    expect(out.violatedNodeIds).toEqual(['eu_L2_cta']);
  });

  it('fails M-02 on frame jank or sibling EU jitter', () => {
    const obs = observationWith({ ...cleanMotion(), interactionP95FrameMs: 48, maxNeighborJitterPx: 6.5 });
    const out = rule('M-02').evaluate({
      contract: mockContract,
      observation: obs,
      thresholds: rule('M-02').thresholds,
      recordThresholdRead: () => {},
    });
    expect(out.verdict).toBe('FAIL');
  });

  it('fails M-03 when rapid retargeting leaves stuck animations or fails interruptibility', () => {
    const obs = observationWith({ ...cleanMotion(), interruptiblePassed: false, stuckAnimationsCount: 2 });
    const out = rule('M-03').evaluate({
      contract: mockContract,
      observation: obs,
      thresholds: rule('M-03').thresholds,
      recordThresholdRead: () => {},
    });
    expect(out.verdict).toBe('FAIL');
  });

  it('fails M-04 on sluggish response, overlong settle, or broken reduced motion', () => {
    const obs = observationWith({ ...cleanMotion(), firstResponseMs: 145, maxSettleMs: 1200, reducedMotionSettled: false });
    const out = rule('M-04').evaluate({
      contract: mockContract,
      observation: obs,
      thresholds: rule('M-04').thresholds,
      recordThresholdRead: () => {},
    });
    expect(out.verdict).toBe('FAIL');
  });

  it('returns UNKNOWN when motion-craft probe evidence is absent', () => {
    const obs = observationWith(null, ['reduced-motion']);
    for (const r of pack.rules) {
      const out = r.evaluate({
        contract: mockContract,
        observation: obs,
        thresholds: r.thresholds,
        recordThresholdRead: () => {},
      });
      expect(out.verdict, r.ruleId).toBe('UNKNOWN');
    }
  });
});
describe('MX01 shared vectors', () => {
  for (const row of vectors.cases) {
    const [name, patch, expected, missing] = row as [string, Partial<MotionCraftProbe>, string, string?];
    it(name, () => {
      const observation = observationWith({ ...vectors.base, ...patch });
      if (missing) observation.missingProbes.push(missing);
      const verdicts = createMotionDomainPack().rules.map(rule => rule.evaluate({
        contract: mockContract, observation, thresholds: rule.thresholds, recordThresholdRead() {},
      }).verdict);
      expect(verdicts).toEqual([...expected].map(v => ({ P: 'PASS', F: 'FAIL', U: 'UNKNOWN' })[v]));
    });
  }
});
