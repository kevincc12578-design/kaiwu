import { EUContractGraphSchema, type RuntimeObservation, type VisualCompositionProbe } from '@kaiwu/core-contracts';
import { describe, expect, it } from 'vitest';
import { createVisualDomainPack } from '../src/index.js';

const contract = EUContractGraphSchema.parse({
  schemaVersion: '3.6.0', projectId: 'visual-fixture', revision: 'r1', title: 'Visual fixture',
  activeDomains: ['uiux'], primaryBranch: 'APP_WORKBENCH', recipeId: 'pro-workbench', rootId: 'root',
  nodes: [{
    id: 'root', name: 'Root', level: 'L0', parentId: null, childrenIds: [], nodeKind: 'root', role: 'root',
    templateSlot: null, rendered: true, mutable: 'OPEN', atomRefs: [], assertions: [],
    epistemic: {
      origin: 'observed', validation: 'pending',
      lineage: { sourceRefs: [], parentRefs: [], operatorRef: 'fixture', ruleRevRefs: [], baseSnapshotRev: 'r1' },
    },
  }], edges: [], opaqueArtifactRefs: [], unresolvedRegions: [], assumptions: [],
  atoms: { surface: {}, typography: {}, layout: {}, motion: {}, spatial3d: {}, narrative: {}, evidence: {} },
});

function observation(overrides: Partial<RuntimeObservation> = {}): RuntimeObservation {
  return {
    schemaVersion: '3.6.0', observationId: 'visual-fixture', observedAt: '2026-01-01T00:00:00Z',
    contractHash: 'contract', artifactHash: 'artifact', verifierRev: 'verifier',
    env: { chromiumVersion: '', platform: '', webglRenderer: '', headless: true },
    executedProbes: ['visual-composition', 'visual-contrast'], missingProbes: [], consoleErrors: [], externalRequestsBlocked: [],
    astAudit: { passed: true, staticTraceIds: [], forbiddenPatternsFound: [], hasReducedMotionQuery: false },
    viewports: [], interactions: [], scroll: null, webgl: null, kitProbes: [], ...overrides,
  };
}

function composition(overrides: Partial<VisualCompositionProbe> = {}): VisualCompositionProbe {
  return {
    viewport: '1440x900', viewportHeight: 900, docHeight: 1125, headerHeight: 90,
    headerRatio: 0.1, firstFoldDocRatio: 1.25, clippedTextEuIds: [], zeroSizeInteractiveCount: 0, ...overrides,
  };
}

function evaluate(id: string, evidence: RuntimeObservation | null, overrides: Record<string, number> = {}) {
  const rule = createVisualDomainPack().rules.find(({ ruleId }) => ruleId === id)!;
  const reads = new Set<string>();
  const thresholds = new Proxy({ ...rule.thresholds, ...overrides }, {
    get(target, key, receiver) {
      if (typeof key === 'string') reads.add(key);
      return Reflect.get(target, key, receiver);
    },
  });
  const result = rule.evaluate({ contract, observation: evidence, thresholds, recordThresholdRead: () => {} });
  expect([...reads].sort()).toEqual([...rule.declaredThresholdKeys].sort());
  expect([...reads].sort()).toEqual(Object.keys(thresholds).sort());
  return result;
}

describe('deterministic visual domain rules', () => {
  it.each(['V-01', 'V-02', 'V-03'])('reads every threshold before returning UNKNOWN for %s without observations', (id) => {
    expect(evaluate(id, null).verdict).toBe('UNKNOWN');
    expect(evaluate(id, observation()).verdict).toBe('UNKNOWN');
  });

  it('applies the injected desktop composition budget and requires a desktop sample', () => {
    const desktop = composition({ headerHeight: 198, headerRatio: 0.22 });
    const mobile = composition({ viewport: '390x844', viewportHeight: 844, headerHeight: 337.6, headerRatio: 0.4 });
    const samples = observation({ visualComposition: [mobile, desktop] });
    expect(evaluate('V-01', samples)).toMatchObject({ verdict: 'FAIL', falsificationTarget: 'implementation_conformance' });
    expect(evaluate('V-01', samples, { max_header_ratio: 0.25, max_first_fold_doc_ratio: 25 }).verdict).toBe('PASS');
    expect(evaluate('V-01', samples, { max_header_ratio: 0.25, max_first_fold_doc_ratio: 1.2 }).verdict).toBe('FAIL');
    expect(evaluate('V-01', observation({ visualComposition: [mobile] })).verdict).toBe('UNKNOWN');
  });

  it('recounts recorded contrast ratios using the normal and large text thresholds', () => {
    const visualContrast: RuntimeObservation['visualContrast'] = {
      checkedNodes: 2, minObservedRatio: 2.8, violations: [
        { euId: 'normal', textPreview: 'Normal', ratio: 4.2, required: 4.5, isLargeText: false, foreground: 'rgb(0,0,0)', background: 'rgb(120,120,120)' },
        { euId: 'large', textPreview: 'Large', ratio: 2.8, required: 3, isLargeText: true, foreground: 'rgb(0,0,0)', background: 'rgb(90,90,90)' },
      ],
    };
    const samples = observation({ visualContrast });
    const failing = evaluate('V-02', samples, { min_large_text_contrast: 2.8 });
    expect(failing).toMatchObject({ verdict: 'FAIL', violatedNodeIds: ['normal'], falsificationTarget: 'implementation_conformance' });
    expect(failing.detail).toContain('4.2');
    expect(evaluate('V-02', samples, { min_normal_text_contrast: 4.2, max_contrast_violations: 1 }).verdict).toBe('PASS');
    expect(evaluate('V-02', observation({ visualContrast: null })).verdict).toBe('UNKNOWN');
  });

  it('rejects clipping and zero-size controls at any measured viewport independently', () => {
    const samples = observation({ visualComposition: [composition(),
      composition({ viewport: '768x1024', viewportHeight: 1024, clippedTextEuIds: ['tablet-label'] }),
      composition({ viewport: '390x844', viewportHeight: 844, zeroSizeInteractiveCount: 1 }),
    ] });
    expect(evaluate('V-03', samples)).toMatchObject({ verdict: 'FAIL', violatedNodeIds: ['tablet-label'] });
    expect(evaluate('V-03', samples, { max_clipped_text_elements: 1 }).verdict).toBe('FAIL');
    expect(evaluate('V-03', samples, { max_zero_size_interactive_controls: 1 }).verdict).toBe('FAIL');
    expect(evaluate('V-03', samples, { max_clipped_text_elements: 1, max_zero_size_interactive_controls: 1 }).verdict).toBe('PASS');
    expect(evaluate('V-03', observation({ visualComposition: [] })).verdict).toBe('UNKNOWN');
  });
});
