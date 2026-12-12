import type { ChangeInputEU, LockedGeometrySnapshot, ScopedProofWitness } from '@kaiwu/core-contracts';
import { describe, expect, it } from 'vitest';
import {
  auditAndScopeStylePatch, computeFailureSignature, createKernel, createPatchCircuitBreaker,
  evaluateLockedGeometryDrift, planVerificationTier, recordPatchVerificationAttempt,
} from '../src/index.js';
import { ARTIFACT, change, contract, observed } from './fixtures.js';

const kernel = createKernel();

describe('patch actor permissions', () => {
  it.each(['assertions', 'fsm'] as const)('blocks a patch agent from updating or removing node %s', (field) => {
    const baseContract = contract();
    const node = baseContract.nodes.find(({ id }) => id === 'stage')!;
    node.assertions = field === 'assertions' ? [{ ruleId: 'UI-01', params: {} }] : [];
    if (field === 'fsm') node.fsm = { initial: 'idle', states: ['idle'], transitions: [] };
    const partial = field === 'assertions' ? { assertions: [] } : { fsm: undefined };
    const apply = (nodePatches: ChangeInputEU['nodePatches']) => kernel.patch({
      baseContract, change: change(baseContract, { writeSet: ['root', 'stage'], nodePatches }),
    });
    expect(apply([{ op: 'update', nodeId: 'stage', partial }])).toMatchObject({
      ok: false, code: 'ASSERTION_TAMPER_FORBIDDEN', violatedIds: ['stage'],
    });
    expect(apply([{ op: 'remove', nodeId: 'stage' }])).toMatchObject({
      ok: false, code: 'ASSERTION_TAMPER_FORBIDDEN', violatedIds: ['stage'],
    });
  });

  it('guards replay plans against explicit edits and implicit edge deletion', () => {
    const baseContract = contract();
    const edge = {
      ...baseContract.edges[0]!, edgeId: 'open-stage', sourceEuId: 'stage', targetEuId: 'aux',
      replayPlan: { steps: [{ action: 'click' as const, expectAttr: 'aria-expanded', expectAttrValue: 'true' }] },
    };
    baseContract.edges.push(edge);
    const apply = (overrides: Partial<ChangeInputEU>) => kernel.patch({
      baseContract, change: change(baseContract, { writeSet: ['root', 'stage', edge.edgeId], nodePatches: [], ...overrides }),
    });
    const update = { op: 'update' as const, edgeId: edge.edgeId, edge: { ...edge, replayPlan: undefined } };
    const forbidden = { ok: false, code: 'ASSERTION_TAMPER_FORBIDDEN', violatedIds: [edge.edgeId] };
    expect(apply({ edgePatches: [update] })).toMatchObject(forbidden);
    expect(apply({ edgePatches: [{ ...update, edge: { ...edge, targetEuId: 'stage' } }] })).toMatchObject(forbidden);
    expect(apply({ edgePatches: [{ op: 'remove', edgeId: edge.edgeId }] })).toMatchObject(forbidden);
    expect(apply({ nodePatches: [{ op: 'remove', nodeId: 'stage' }] })).toMatchObject(forbidden);
    const admin = apply({ actorRole: 'gate_admin', edgePatches: [update] });
    expect(admin).toMatchObject({ ok: true, deltaLedger: { changedIds: [edge.edgeId] } });
    if (admin.ok) expect(admin.nextContract.edges.find(({ edgeId }) => edgeId === edge.edgeId)?.replayPlan).toBeUndefined();
    expect(edge.replayPlan.steps[0]!.expectAttrValue).toBe('true');
  });
});

describe('local CSS patch audit', () => {
  it.each([
    ['body .card { color: red; }', 'FORBIDDEN_GLOBAL_SELECTOR'],
    ['.card:is(:root, .item) { color: red; }', 'FORBIDDEN_GLOBAL_SELECTOR'],
    ['.outer { & > b\\6f dy { color: red; } }', 'FORBIDDEN_GLOBAL_SELECTOR'],
    ['@layer other { .card { color: red; } }', 'FORBIDDEN_AT_RULE'],
    ['@property --local { syntax: "*"; inherits: false; }', 'FORBIDDEN_AT_RULE'],
    ['@font-face { font-family: fixture; src: local(fixture); }', 'FORBIDDEN_AT_RULE'],
    ['@import "./base.css";', 'FORBIDDEN_AT_RULE'],
    ['CSS.registerProperty({ name: "--local" })', 'FORBIDDEN_AT_RULE'],
    ['.card { color: red ! /* comment */ important; }', 'FORBIDDEN_IMPORTANT'],
    ['.card { --vx-color: red; }', 'FORBIDDEN_SHARED_TOKEN_OVERRIDE'],
    ['.card { --\\6b w-accent: red; }', 'FORBIDDEN_SHARED_TOKEN_OVERRIDE'],
    ['.card { background: url("https://example.invalid/bg"); }', 'FORBIDDEN_EXTERNAL_URL'],
    ['.card { background: url(//example.invalid/bg); }', 'FORBIDDEN_EXTERNAL_URL'],
    ['.card { color: expression(1); }', 'FORBIDDEN_SCRIPT_INJECTION'],
    ['.card { content: "<script"; }', 'FORBIDDEN_SCRIPT_INJECTION'],
    ['.card { background: url("javascript:void(0)"); }', 'FORBIDDEN_SCRIPT_INJECTION'],
    ['.card { content: "</style>"; }', 'FORBIDDEN_SCRIPT_INJECTION'],
    ['.card { color: red; } } .elsewhere { color: blue; }', 'FORBIDDEN_AT_RULE'],
  ])('rejects forbidden stylesheet syntax %s', (css, code) => {
    expect(auditAndScopeStylePatch({ contract: contract(), targetEuId: 'stage', css })).toMatchObject({
      ok: false, violations: expect.arrayContaining([expect.objectContaining({ code })]), scopedCss: '',
    });
  });

  it('scopes the rules, discards comments, and rewrites only the matching keyframe references', () => {
    const graph = contract();
    const css = '/*! body !important </style> */ @keyframes fade { to { opacity: 1; } } ' +
      '@media (min-width: 20px) { .body { animation: 2s ease fade; animation-name: fade, other; content: "fade"; } ' +
      '.other { animation: var(--duration, 2s) fade; } }';
    const result = auditAndScopeStylePatch({ contract: graph, targetEuId: 'stage', css });
    expect(result).toMatchObject({ ok: true, violations: [] });
    expect(result.scopedCss.startsWith('@layer patch-eu {\n@scope ([data-eu-id="stage"]) to ([data-eu-mutable="LOCKED"]) {\n')).toBe(true);
    const renamed = result.scopedCss.match(/@keyframes (fade_[a-f0-9]+)\{/u)?.[1];
    expect(renamed).toBeTruthy();
    expect(result.scopedCss).toContain('animation:2s ease ' + renamed);
    expect(result.scopedCss).toContain('animation-name:' + renamed + ',other');
    expect(result.scopedCss).toContain('animation:var(--duration,2s) ' + renamed);
    expect(result.scopedCss).toContain('content:"fade"');
    expect(result.scopedCss).not.toContain('</style>');
    expect(auditAndScopeStylePatch({ contract: graph, targetEuId: 'stage', css })).toEqual(result);
    expect(auditAndScopeStylePatch({ contract: graph, targetEuId: 'aux', css }).scopedCss).not.toContain(renamed!);
    for (const targetEuId of ['nav', 'missing']) {
      expect(auditAndScopeStylePatch({ contract: graph, targetEuId, css })).toMatchObject({
        ok: false, violations: [{ code: 'LOCKED_TARGET' }],
      });
    }
  });

  it('rejects a disallowed style at the Patch entry and carries successful scoped CSS in the revision', () => {
    const baseContract = contract();
    const apply = (css: string) => kernel.patch({
      baseContract, change: change(baseContract, { nodePatches: [], stylePatches: [{ targetEuId: 'stage', css }] }),
    });
    expect(apply(':root { color: red }')).toMatchObject({ ok: false, code: 'STYLE_PATCH_FORBIDDEN', violatedIds: ['stage'] });
    const result = apply('.card { color: blue }');
    expect(result).toMatchObject({ ok: true, impactedNodeIds: ['stage'], scopedPatchCss: expect.stringContaining('.card{color:blue}') });
    if (result.ok) {
      expect(result.nextContract.revision).not.toBe(baseContract.revision);
      expect(apply('.card { color: red }')).not.toMatchObject({ nextContract: { revision: result.nextContract.revision } });
    }
  });
});

function snapshot(viewport: LockedGeometrySnapshot['viewport']): LockedGeometrySnapshot {
  return {
    viewport, docWidth: 1440, docHeight: 900, scrollAnchors: [], proxies: [], sentinelDigest: ARTIFACT,
    lockedNodes: [{ euId: 'nav', rect: { x: 3, y: 5, width: 20, height: 10 }, styleSignature: 'baseline', hitTestable: true }],
  };
}

describe('locked geometry comparison', () => {
  it('tracks the maximum drift per viewport and catches style, visibility, and missing baselines', () => {
    const baseline = [snapshot('1440x900'), snapshot('768x1024'), snapshot('390x844')];
    const candidate = structuredClone(baseline.slice(0, 2)).reverse();
    candidate[0]!.lockedNodes[0]!.rect.y += 0.5;
    const moved = candidate[1]!.lockedNodes[0]!;
    moved.rect.height -= 1.25;
    moved.styleSignature = 'different';
    moved.hitTestable = false;
    expect(evaluateLockedGeometryDrift(baseline, candidate)).toMatchObject({
      ok: false, maxDriftPx: 1.25, drifts: [
        { viewport: '1440x900', euId: 'nav', code: 'LOCKED_RECT_DRIFT', deltaPx: 1.25 },
        { viewport: '1440x900', euId: 'nav', code: 'LOCKED_STYLE_DRIFT' },
        { viewport: '1440x900', euId: 'nav', code: 'LOCKED_OCCLUDED' },
        { viewport: '390x844', euId: 'nav', code: 'LOCKED_MISSING' },
      ],
    });
    expect(evaluateLockedGeometryDrift([baseline[1]!], [candidate[0]!])).toEqual({ ok: true, maxDriftPx: 0.5, drifts: [] });
  });
});

describe('Patch and Verify circuit breaker', () => {
  const base = contract();
  const blocked = kernel.admit({ contract: base, observation: null, artifactHash: ARTIFACT });
  const attempt = (revision: string, extraErrorCodes: string[], witness: ScopedProofWitness = blocked) => ({
    revision, contract: { ...base, revision }, witness, extraErrorCodes,
  });

  it('ignores rule order and volatile text in the failure signature', () => {
    const reordered = [...blocked.ruleResults].reverse().map((rule) => ({ ...rule, detail: 'Different detail', metric: 'trace' }));
    expect(computeFailureSignature({ ruleResults: reordered, extraErrorCodes: ['B', 'A', 'B'] })).toBe(
      computeFailureSignature({ ruleResults: blocked.ruleResults, extraErrorCodes: ['A', 'B'] }),
    );
  });

  it('halts on two consecutive matching failures and returns the last passing snapshot', () => {
    const state = createPatchCircuitBreaker({ projectId: base.projectId, lastPassedContract: base });
    const first = recordPatchVerificationAttempt(state, attempt('one', ['LOCKED_GEOMETRY_DRIFT']));
    expect(first.action).toBe('CONTINUE_PATCH');
    const second = recordPatchVerificationAttempt(first.nextState, attempt('two', ['LOCKED_GEOMETRY_DRIFT']));
    expect(second).toMatchObject({
      action: 'HALT_AND_ROLLBACK', rollbackContract: base,
      nextState: { halted: true, haltReason: 'CIRCUIT_BREAKER_REPEATED_SIGNATURE' },
    });
    expect(state.attempts).toEqual([]);
  });

  it('halts on the third distinct failure and commits engineering PASS only with no extra errors', () => {
    const state = createPatchCircuitBreaker({ projectId: base.projectId });
    const pass = { ...blocked, engineering: 'PASS' as const };
    const first = recordPatchVerificationAttempt(state, attempt('one', ['A'], pass));
    const second = recordPatchVerificationAttempt(first.nextState, attempt('two', ['B']));
    expect(first.action).toBe('CONTINUE_PATCH');
    expect(second.action).toBe('CONTINUE_PATCH');
    expect(recordPatchVerificationAttempt(second.nextState, attempt('three', ['C']))).toMatchObject({
      action: 'HALT_AND_ROLLBACK', rollbackContract: null,
      nextState: { haltReason: 'CIRCUIT_BREAKER_MAX_ROUNDS' },
    });
    expect(recordPatchVerificationAttempt(second.nextState, attempt('three', [], pass))).toMatchObject({
      action: 'PASS_COMMIT', rollbackContract: null,
      nextState: { lastPassedRevision: 'three', lastPassedContract: { revision: 'three' }, halted: false },
    });
  });
});

describe('verification tier planning', () => {
  function surfaceInput(atomId = 'accent', cssVar = '--kw-accent', value = '#456789') {
    const baseContract = contract();
    const node = baseContract.nodes.find(({ id }) => id === 'aux')!;
    node.rendered = true;
    node.atomRefs = [atomId];
    baseContract.atoms.surface[atomId] = {
      atomId, name: atomId, cssVar, value: '#123456', unit: null, usedBy: [node.id], epistemic: node.epistemic,
    };
    const edits = change(baseContract, { writeSet: [atomId], nodePatches: [], atomPatches: [{ section: 'surface', atomId, value }] });
    const applied = kernel.patch({ baseContract, change: edits });
    if (!applied.ok) throw new Error(applied.message);
    return { baseContract, nextContract: applied.nextContract, change: edits, prevObservation: observed(baseContract), isProductionExport: false };
  }

  it('reuses only the out-of-scope probes for a verified isolated color write', () => {
    expect(planVerificationTier(surfaceInput())).toMatchObject({
      tier: 'tier1_partial',
      probesToRun: ['static-ast', 'viewport-layout', 'token-computed', 'visual-composition', 'visual-contrast', 'locked-geometry'],
      probesEligibleForReuse: ['fsm-replay', 'keyboard-focus', 'scroll-monotonic', 'webgl-budget', 'webgl-context-loss', 'reduced-motion', 'motion-craft'],
    });
  });

  it.each([
    ['card-shadow', '--kw-accent', '#456789'],
    ['accent', '--kw-gap', '#456789'],
    ['accent', '--kw-accent', 'var(--kw-other)'],
    ['accent', '--kw-accent', '12px'],
  ])('forces a full run for non-isolated or non-color atom %s / %s / %s', (id, cssVar, value) => {
    expect(planVerificationTier(surfaceInput(id, cssVar, value)).tier).toBe('tier2_full');
  });

  it('forces a full run for typography, a causal dependency, an undeclared graph edit, and export', () => {
    const input = surfaceInput();
    const typography = change(input.baseContract, {
      nodePatches: [], atomPatches: [{ section: 'typography', atomId: 'accent', value: '#456789' }],
    });
    expect(planVerificationTier({ ...input, change: typography }).tier).toBe('tier2_full');
    expect(planVerificationTier({ ...input, isProductionExport: true }).tier).toBe('tier2_full');
    input.nextContract.nodes[3]!.name = 'Unexpected node change';
    expect(planVerificationTier(input).tier).toBe('tier2_full');
    const shared = surfaceInput();
    const edge = { ...shared.baseContract.edges[0]!, edgeId: 'shared', sourceEuId: 'aux' };
    shared.baseContract.edges.push(edge);
    shared.nextContract.edges.push(edge);
    shared.prevObservation = observed(shared.baseContract);
    expect(planVerificationTier(shared).tier).toBe('tier2_full');
  });

  it('re-adjudicates metadata-only changes and collects full evidence for sidecar CSS', () => {
    const input = surfaceInput();
    expect(planVerificationTier({
      ...input, change: undefined, nextContract: { ...input.baseContract, revision: 'approval' },
    }).tier).toBe('tier0_readjudicate');
    expect(planVerificationTier({
      ...input, nextContract: input.baseContract,
      change: change(input.baseContract, {
        writeSet: ['aux'], nodePatches: [], stylePatches: [{ targetEuId: 'aux', css: '.card { display: none; }' }],
      }),
    }).tier).toBe('tier2_full');
  });
});
