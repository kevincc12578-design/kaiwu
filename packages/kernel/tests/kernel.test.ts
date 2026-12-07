import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hashCanonical, ScopedProofWitnessSchema } from '@kaiwu/core-contracts';
import type { EUContractGraph, EULevel, PolicyId, RuleEvaluationResult, RuntimeObservation, SourceManifest } from '@kaiwu/core-contracts';
import { create3dDomainPack } from '@kaiwu/domain-3d';
import { createKitDomainPack } from '@kaiwu/domain-kit';
import { createUiuxDomainPack } from '@kaiwu/domain-uiux';
import { createWebDomainPack } from '@kaiwu/domain-web';
import { describe, expect, it } from 'vitest';
import { computeLockedDigest, createKernel } from '../src/index.js';
import { createNodeRevisionStore } from '../src/node-store.js';
import type { NodeRevisionStore } from '../src/node-store.js';
import { ARTIFACT, COMPONENT, TIME, assumption, change, componentManifest, contract, node, observed, signedObservation, signingFixture } from './fixtures.js';

function allPacks() {
  return [createUiuxDomainPack(), createWebDomainPack(), create3dDomainPack(), createKitDomainPack()];
}

const kernel = createKernel(allPacks());
const verify = (graph: EUContractGraph, observation: RuntimeObservation | null = observed(graph)) =>
  kernel.admit({ contract: graph, observation: observation && signedObservation(graph, observation), artifactHash: ARTIFACT, ...signingFixture });
const verdict = (graph: EUContractGraph, observation: RuntimeObservation | null, id: string) =>
  verify(graph, observation).ruleResults.find((item) => item.ruleId === id)?.verdict;

async function withStore(run: (store: NodeRevisionStore, root: string) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), 'kaiwu-kernel-'));
  try {
    await run(createNodeRevisionStore(root), root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

describe('kernel startup', () => {
  it('checks all five core rule implementations without a domain pack', () => {
    expect(createKernel().assertIntegrity()).toEqual({ ok: true, totalRules: 5, totalThresholds: 4 });
  });

  it('registers all 17 rules and checks every configured threshold', () => {
    const declaredDomainThresholds = allPacks().flatMap(({ rules }) => rules)
      .reduce((sum, rule) => sum + rule.declaredThresholdKeys.length, 0);
    expect(kernel.assertIntegrity()).toEqual({ ok: true, totalRules: 17, totalThresholds: 4 + declaredDomainThresholds });
    expect(kernel.getRegisteredDomains().every((pack) => pack.falsifiers.length === 1 &&
      pack.rules.some((rule) => rule.ruleId === pack.falsifiers[0]!.targetRuleId))).toBe(true);
  });

  it('rejects declared thresholds that the evaluator does not read', () => {
    const pack = createUiuxDomainPack();
    pack.rules[0]!.thresholds.dead_limit = 99;
    pack.rules[0]!.declaredThresholdKeys = ['max_overflow_px', 'dead_limit'];
    expect(() => createKernel([pack])).toThrow(/unconsumed thresholds: dead_limit/);
  });

  it('rejects reporting a consumed threshold without reading it', () => {
    const pack = createUiuxDomainPack();
    const rule = pack.rules[0]!;
    const original = rule.evaluate;
    rule.thresholds.dead_limit = 1;
    rule.declaredThresholdKeys = ['max_overflow_px', 'dead_limit'];
    rule.evaluate = (context) => {
      context.recordThresholdRead('dead_limit');
      return original(context);
    };
    expect(() => createKernel([pack])).toThrow(/reported a threshold without reading it/);
  });

  it('rejects duplicate, missing, and empty rules without changing the registered domains', () => {
    const target = createKernel();
    const duplicate = createWebDomainPack();
    duplicate.rules.push(duplicate.rules[0]!);
    expect(() => target.registerDomainPack(duplicate)).toThrow(/Duplicate rule ID/);
    const missing = createUiuxDomainPack();
    missing.rules.pop();
    expect(() => target.registerDomainPack(missing)).toThrow(/Missing required uiux rules: UI-04/);
    const empty = createKitDomainPack();
    empty.rules[1]!.evaluate = () => undefined as never;
    expect(() => target.registerDomainPack(empty)).toThrow(/Invalid rule implementation KT-02/);
    expect(target.getRegisteredDomains()).toEqual([]);
    target.registerDomainPack(createWebDomainPack());
    expect(target.assertIntegrity().totalRules).toBe(7);
  });

  it('rejects a runtime evaluator that reports PASS without evidence', () => {
    const pack = createUiuxDomainPack();
    pack.rules[2]!.evaluate = () => ({ verdict: 'PASS', metric: 'constant', detail: 'no measurement', violatedNodeIds: [] });
    expect(() => createKernel([pack])).toThrow(/runtime rule passed without evidence/);
  });
});

type Mutation = (graph: EUContractGraph, observation: RuntimeObservation) => void;
const counterexamples: Array<[ruleId: string, mutate: Mutation]> = [
  ['GN-01', (graph) => {
    graph.nodes[0]!.childrenIds.push('nav');
  }],
  ['GN-02', (graph) => { graph.primaryBranch = 'WIDGET_ASSET'; graph.activeDomains = ['uiux', 'web', '3d']; }],
  ['GN-03', (graph) => { graph.nodes[1]!.epistemic.validation = 'falsified'; }],
  ['GN-04', (graph) => { graph.unresolvedRegions.push({ regionId: 'hole', sourceRef: 'source#hole', reason: 'missing', blocksRelease: true }); }],
  ['GN-05', (_, observation) => { observation.externalRequestsBlocked.push('fixture request'); }],
  ['UI-01', (_, observation) => { observation.viewports[2]!.scrollWidth += 3; }],
  ['UI-02', (_, observation) => { observation.viewports[2]!.computedTokens['--kw-space']!.referenced = false; }],
  ['UI-03', (_, observation) => { observation.interactions[0]!.passed = false; }],
  ['UI-04', (_, observation) => { observation.viewports[2]!.defensiveMicrocopyHits.push('仅供演示'); }],
  ['WB-01', (_, observation) => { observation.scroll!.reachedEnd = false; }],
  ['WB-02', (_, observation) => { observation.viewports[2]!.occludedTextEuIds = ['stage']; }],
  ['S3D-01', (_, observation) => { observation.webgl!.activeContexts = 2; }],
  ['S3D-02', (_, observation) => { observation.webgl!.maxDrawCallsPerFrame = 61; }],
  ['S3D-03', (_, observation) => { observation.webgl!.maxDomSyncDriftPx = 2.01; }],
  ['S3D-04', (_, observation) => { observation.webgl!.contextLostFallbackMs = 301; }],
  ['KT-01', (_, observation) => { observation.kitProbes[0]!.extremesTested[2]!.consoleErrors = 1; }],
  ['KT-02', (_, observation) => { observation.kitProbes[0]!.globalStyleLeaks = 1; }],
];

function appendLevels(graph: EUContractGraph, ...levels: EULevel[]): void {
  let parent = graph.nodes[3]!;
  for (const [index, level] of levels.entries()) {
    const child = node(`nested-${index + 1}`, { level, parentId: parent.id, rendered: false });
    parent.childrenIds.push(child.id);
    graph.nodes.push(child);
    parent = child;
  }
}

const narrowerCounterexamples: Array<[ruleId: string, condition: string, mutate: Mutation, levelViolationIds?: string[]]> = [
  ['GN-01', 'a root at L1', (graph) => { graph.nodes[0]!.level = 'L1'; }, ['root', 'nav', 'stage', 'aux']],
  ['GN-01', 'L3 under the root', (graph) => { graph.nodes[3]!.level = 'L3'; }, ['aux']],
  ['GN-01', 'L3 under L1', (graph) => appendLevels(graph, 'L3'), ['nested-1']],
  ['GN-01', 'L2 under L2', (graph) => appendLevels(graph, 'L2', 'L2'), ['nested-2']],
  ['GN-01', 'L3 under L3', (graph) => appendLevels(graph, 'L2', 'L3', 'L3'), ['nested-3']],
  ['GN-01', 'L1 under L3', (graph) => appendLevels(graph, 'L2', 'L3', 'L1'), ['nested-3']],
  ['GN-01', 'a child under L5', (graph) => appendLevels(graph, 'L2', 'L3', 'L4', 'L5', 'L5'), ['nested-5']],
  ['GN-01', 'a descendant whose level differs from its depth', (graph) => {
    graph.nodes[3]!.level = 'L2';
    appendLevels(graph, 'L3');
  }, ['aux', 'nested-1']],
  ['UI-02', 'undeclared token', (_, sample) => { sample.viewports[1]!.computedTokens['--kw-space']!.declared = false; }],
  ['UI-02', 'uncomputed token', (_, sample) => { sample.viewports[1]!.computedTokens['--kw-space']!.resolvedValue = ' '; }],
  ['UI-02', 'missing reduced-motion query', (_, sample) => { sample.astAudit.hasReducedMotionQuery = false; }],
  ['UI-04', 'bitmap coverage', (_, sample) => { sample.viewports[0]!.nonAllowedBitmapAreaRatio = 0.02; }],
  ['UI-04', 'missing EU binding', (_, sample) => { sample.viewports[0]!.boundEuIds = ['nav']; }],
  ['UI-04', 'duplicate EU binding', (_, sample) => { sample.viewports[0]!.boundEuIds.push('stage'); }],
  ['WB-01', 'regressing chapter samples', (_, sample) => { sample.scroll!.samples[0]!.chapters.chapter = 2; }],
  ['WB-02', 'empty measured narrative', (_, sample) => { sample.viewports[2]!.textNodeCount = 0; }],
  ['S3D-02', 'triangle overflow', (_, sample) => { sample.webgl!.maxTrianglesPerFrame = 1001; }],
  ['S3D-02', 'live resources after disposal', (_, sample) => { sample.webgl!.undisposedResourcesDelta = 1; }],
  ['S3D-02', 'no hidden pause', (_, sample) => { sample.webgl!.pausedWhenHidden = false; }],
  ['S3D-03', 'occluded 3D label', (_, sample) => { sample.viewports[0]!.occludedTextEuIds.push('stage'); }],
  ['S3D-04', 'invisible fallback', (_, sample) => { sample.webgl!.contextLostFallbackVisible = false; }],
  ['S3D-04', 'animation under reduced motion', (_, sample) => { sample.webgl!.reducedMotionZeroed = false; }],
  ['KT-01', 'overflow on default preset', (_, sample) => { sample.kitProbes[0]!.extremesTested[1]!.overflowPx = 1; }],
];

describe('four-value admission', () => {
  it.each(counterexamples)('%s passes its conforming sample and blocks its counterexample', (id, mutate) => {
    const graph = contract();
    const observation = observed(graph);
    expect(verdict(graph, observation, id)).toBe('PASS');
    mutate(graph, observation);
    observation.contractHash = hashCanonical(graph);
    const witness = verify(graph, observation);
    expect(witness.ruleResults.find((rule) => rule.ruleId === id)?.verdict).toBe('FAIL');
    expect(witness.admission).toBe('BLOCKED');
  });

  it.each(narrowerCounterexamples)('%s rejects %s independently', (id, _, mutate, levelViolationIds) => {
    const graph = contract();
    const observation = observed(graph);
    mutate(graph, observation);
    observation.contractHash = hashCanonical(graph);
    const witness = verify(graph, observation);
    const result = witness.ruleResults.find((rule) => rule.ruleId === id);
    expect(result?.verdict).toBe('FAIL');
    if (levelViolationIds) {
      expect(result?.violatedNodeIds).toHaveLength(levelViolationIds.length);
      expect(result?.violatedNodeIds).toEqual(expect.arrayContaining(levelViolationIds));
      expect(result?.detail).toContain('level hierarchy');
      expect(witness.admission).toBe('BLOCKED');
    }
  });

  it('rejects unrelated schema errors even when the graph has hierarchy violations', () => {
    const graph = contract();
    graph.nodes[3]!.level = 'L3';
    graph.atoms.layout.gap!.usedBy = [];
    expect(() => verify(graph)).toThrow(expect.objectContaining({
      name: 'ZodError',
      issues: expect.arrayContaining([expect.objectContaining({ path: ['nodes', 2, 'atomRefs', 0] })]),
    }));
  });

  it.each(['missing', 'wrong contract', 'wrong artifact', 'malformed'])('blocks %s evidence and scopes no runtime claims to it', (mode) => {
    const graph = contract();
    const observation = observed(graph);
    if (mode === 'wrong contract') observation.contractHash = 'other';
    if (mode === 'wrong artifact') observation.artifactHash = 'other';
    if (mode === 'malformed') observation.viewports[0]!.textNodeCount = -1;
    const witness = verify(graph, mode === 'missing' ? null : observation);
    expect(witness.verifierRev).toBe('unobserved');
    expect(witness.admission).toBe('BLOCKED');
    for (const [id] of counterexamples.slice(4)) {
      expect(witness.ruleResults.find((rule) => rule.ruleId === id)).toMatchObject({
        verdict: 'UNKNOWN', falsificationTarget: 'evaluator_behavior',
      });
    }
  });

  it('materializes unregistered assertion and domain rules as UNKNOWN', () => {
    const graph = contract();
    graph.nodes[2]!.assertions.push({ ruleId: 'UI-FUTURE', params: {} });
    const witness = createKernel([createUiuxDomainPack()]).admit({
      contract: graph, observation: signedObservation(graph), artifactHash: ARTIFACT, ...signingFixture,
    });
    expect(witness).toMatchObject({ engineering: 'UNKNOWN', admission: 'BLOCKED', permissions: { productionExport: false } });
    for (const id of ['UI-FUTURE', 'WB-01', 'S3D-01', 'KT-01']) {
      expect(witness.ruleResults.find((rule) => rule.ruleId === id)).toMatchObject({
        verdict: 'UNKNOWN', falsificationTarget: 'evaluator_behavior',
      });
    }
  });

  it('does not accept duplicate breakpoints, absent executed probes, or empty samples', () => {
    const graph = contract();
    const observation = observed(graph);
    observation.viewports[2] = observation.viewports[0]!;
    observation.scroll!.samples = [];
    observation.kitProbes[0]!.extremesTested = [];
    observation.missingProbes.push('webgl-budget');
    const witness = verify(graph, observation);
    for (const id of ['GN-02', 'UI-01', 'WB-01', 'WB-02', 'S3D-01', 'KT-01']) {
      expect(witness.ruleResults.find((rule) => rule.ruleId === id)?.verdict).toBe('UNKNOWN');
    }
    expect(witness.admission).toBe('BLOCKED');
  });

  it('uses actual declared slot focus replays when there are no FSM edges', () => {
    const graph = contract();
    graph.edges = [];
    graph.nodes[1]!.fsm = undefined;
    const observation = observed(graph);
    observation.interactions = [];
    expect(verdict(graph, observation, 'UI-03')).toBe('UNKNOWN');
    observation.interactions = [{ edgeId: 'keyboard-focus:nav', edgeType: 'RESTORES_FOCUS', executed: true,
      passed: true, detail: 'tab focus measured', metrics: { euId: 'nav' } }];
    expect(verdict(graph, observation, 'UI-03')).toBe('PASS');
    observation.interactions[0]!.passed = false;
    expect(verdict(graph, observation, 'UI-03')).toBe('FAIL');
  });

  it('requires reduced-motion evidence even with no token obligations', () => {
    const graph = contract();
    graph.atoms.layout.gap!.cssVar = null;
    const observation = observed(graph);
    expect(verdict(graph, observation, 'UI-02')).toBe('NOT_APPLICABLE');
    observation.executedProbes = observation.executedProbes.filter((probe) => probe !== 'reduced-motion');
    expect(verdict(graph, observation, 'UI-02')).toBe('UNKNOWN');
  });

  it('accepts scoped 2D/CSS exemptions only with an observed context count', () => {
    const graph = contract();
    graph.nodes[2]!.spatial!.tier = 'CSS_3D';
    const observation = observed(graph);
    observation.webgl!.activeContexts = 0;
    observation.executedProbes = observation.executedProbes.filter((probe) => probe !== 'webgl-context-loss');
    const witness = verify(graph, observation);
    expect(witness.admission).toBe('RELEASE_READY');
    expect(witness.ruleResults.filter((rule) => rule.verdict === 'NOT_APPLICABLE').map((rule) => rule.ruleId))
      .toEqual(['S3D-02', 'S3D-03']);
    expect(witness.ruleResults.find((rule) => rule.ruleId === 'S3D-04')?.verdict).toBe('PASS');
    expect(verdict(graph, null, 'S3D-03')).toBe('UNKNOWN');
  });

  it('computes deterministic scoped witnesses and requires current signoff for release', () => {
    const graph = contract();
    const ready = verify(graph);
    expect(ScopedProofWitnessSchema.parse(ready)).toEqual(ready);
    expect(verify(structuredClone(graph))).toEqual(ready);
    expect(ready.summary).toEqual({ totalActive: 17, passed: 17, failed: 0, unknown: 0, notApplicable: 0 });
    expect(ready.admission).toBe('RELEASE_READY');
    graph.assumptions = [assumption('stage', { status: 'confirmed', confirmedAt: TIME, boundSnapshotRev: 'stale' })];
    expect(verify(graph).admission).toBe('PROVISIONAL');
    graph.assumptions[0]!.boundSnapshotRev = graph.revision;
    expect(verify(graph).admission).toBe('RELEASE_READY');
  });

  it('checks reciprocal reachable structure, slot uniqueness, durable evidence, and protected digests', () => {
    const graph = contract();
    const locked = computeLockedDigest(graph);
    graph.nodes[1]!.name = 'Changed outside Patch';
    graph.nodes[2]!.templateSlot = 'navigation';
    graph.nodes[2]!.epistemic.origin = 'unknown';
    graph.nodes[3]!.nodeKind = 'transition.fake';
    graph.nodes[0]!.childrenIds = ['nav', 'stage'];
    const witness = kernel.admit({
      contract: graph, observation: signedObservation(graph), artifactHash: ARTIFACT, expectedBaseLockedDigest: locked, ...signingFixture,
    });
    expect(witness.ruleResults.slice(0, 4).map((rule) => rule.verdict)).toEqual(['FAIL', 'FAIL', 'FAIL', 'FAIL']);
  });

  it('blocks a rendered inferred EU without an assumption record', () => {
    const graph = contract();
    graph.nodes[1]!.epistemic.origin = 'inferred';
    expect(verify(graph).ruleResults.find(({ ruleId }) => ruleId === 'GN-03')).toMatchObject({
      verdict: 'FAIL', falsificationTarget: 'input_assumption', violatedNodeIds: ['nav'],
    });
  });

  it('blocks a rendered EU that references an untracked hypothesis atom', () => {
    const graph = contract();
    graph.atoms.layout.gap!.epistemic = { ...graph.atoms.layout.gap!.epistemic, origin: 'hypothesis', validation: 'pending' };
    expect(verify(graph).ruleResults.find(({ ruleId }) => ruleId === 'GN-03')).toMatchObject({
      verdict: 'FAIL', falsificationTarget: 'input_assumption', violatedNodeIds: ['stage'],
    });
  });

  it('blocks signed observations with a forbidden AST pattern', () => {
    const graph = contract();
    const observation = observed(graph);
    observation.astAudit.forbiddenPatternsFound = ['fixture-forbidden-pattern'];
    expect(verify(graph, observation)).toMatchObject({
      admission: 'BLOCKED',
      ruleResults: expect.arrayContaining([expect.objectContaining({ ruleId: 'GN-05', verdict: 'FAIL' })]),
    });
  });

  it('checks a required slot in a secondary active domain and accepts its role binding', () => {
    const pack = createWebDomainPack();
    pack.slotSchemas = [{ slotId: 'narrative-stage', level: 'L1', required: true, description: 'Narrative stage' }];
    const engine = createKernel([createUiuxDomainPack(), pack]);
    const graph = contract();
    graph.activeDomains = ['uiux', 'web'];
    const slotVerdict = () => engine.admit({
      contract: graph, observation: signedObservation(graph), artifactHash: ARTIFACT, ...signingFixture,
    }).ruleResults.find(({ ruleId }) => ruleId === 'GN-02')?.verdict;
    expect(slotVerdict()).toBe('FAIL');
    graph.nodes[2]!.role = 'narrative-stage';
    expect(slotVerdict()).toBe('PASS');
  });

  it('applies the strict policy to the measured 3D frame budget', () => {
    const graph = contract();
    const observation = signedObservation(graph);
    const input = { contract: graph, observation, artifactHash: ARTIFACT, ...signingFixture };
    const standard = kernel.admit(input);
    const strict = kernel.admit({ ...input, policyId: 'flagship_strict_v36' });
    expect(standard.ruleResults.find(({ ruleId }) => ruleId === 'S3D-02')?.verdict).toBe('PASS');
    expect(strict.ruleResults.find(({ ruleId }) => ruleId === 'S3D-02')).toMatchObject({
      verdict: 'FAIL', metric: expect.stringContaining('draw_calls=60/4'),
    });
    expect(strict.ruleSetRev).not.toBe(standard.ruleSetRev);
    expect(strict.permissions.productionExport).toBe(false);
  });
});

describe('S3D-02 budget tiers', () => {
  function evaluateFrame(graph: EUContractGraph, draws: number, policyId: PolicyId) {
    const observation = observed(graph);
    observation.webgl!.maxDrawCallsPerFrame = draws;
    return kernel.admit({
      contract: graph, observation: signedObservation(graph, observation), artifactHash: ARTIFACT, policyId,
      ...signingFixture,
    }).ruleResults.find(({ ruleId }) => ruleId === 'S3D-02');
  }

  it('keeps legacy default and strict thresholds without an explicit tier', () => {
    const graph = contract();
    expect(evaluateFrame(graph, 60, 'standard_v36')).toMatchObject({
      verdict: 'PASS', metric: expect.stringContaining('draw_calls=60/60,'),
    });
    expect(evaluateFrame(graph, 61, 'standard_v36')).toMatchObject({ verdict: 'FAIL' });
    expect(evaluateFrame(graph, 5, 'flagship_strict_v36')).toMatchObject({
      verdict: 'FAIL', metric: expect.stringContaining('draw_calls=5/4,'),
    });
  });

  it.each([
    ['shader_single_pass', 4, 'PASS', 'PASS'],
    ['shader_single_pass', 5, 'FAIL', 'FAIL'],
    ['instanced_mesh', 16, 'PASS', 'PASS'],
    ['instanced_mesh', 24, 'PASS', 'PASS'],
    ['instanced_mesh', 25, 'PASS', 'FAIL'],
    ['instanced_mesh', 32, 'PASS', 'FAIL'],
    ['instanced_mesh', 33, 'FAIL', 'FAIL'],
  ] as const)('checks %s at %i draw calls against both policies', (tier, draws, standard, strict) => {
    const graph = contract();
    graph.nodes[2]!.spatial!.renderBudgetTier = tier;
    expect(evaluateFrame(graph, draws, 'standard_v36')?.verdict).toBe(standard);
    expect(evaluateFrame(graph, draws, 'flagship_strict_v36')?.verdict).toBe(strict);
  });

  it('chooses the mesh budget when rendered GPU nodes declare different tiers', () => {
    const graph = contract();
    graph.nodes[2]!.spatial!.renderBudgetTier = 'shader_single_pass';
    graph.nodes[3]!.rendered = true;
    graph.nodes[3]!.spatial = { tier: 'SCROLL_STAGE_3D', a11yMirror: true, renderBudgetTier: 'instanced_mesh' };
    expect(evaluateFrame(graph, 24, 'flagship_strict_v36')).toMatchObject({
      verdict: 'PASS', metric: expect.stringContaining('draw_calls=24/24,'),
    });
  });

  it('ignores tiers declared on unrendered GPU nodes and rendered CSS 3D nodes', () => {
    const graph = contract();
    graph.nodes[2]!.spatial!.renderBudgetTier = 'shader_single_pass';
    graph.nodes[3]!.spatial = { tier: 'SCROLL_STAGE_3D', a11yMirror: true, renderBudgetTier: 'instanced_mesh' };
    graph.nodes[1]!.spatial = { tier: 'CSS_3D', a11yMirror: true, renderBudgetTier: 'instanced_mesh' };
    expect(evaluateFrame(graph, 5, 'standard_v36')).toMatchObject({
      verdict: 'FAIL', metric: expect.stringContaining('draw_calls=5/4,'),
    });
  });

  it('still applies an individual node limit below the tier budget', () => {
    const graph = contract();
    const stage = graph.nodes[2]!.spatial!;
    stage.renderBudgetTier = 'instanced_mesh';
    stage.maxDrawCalls = 12;
    expect(evaluateFrame(graph, 13, 'standard_v36')).toMatchObject({
      verdict: 'FAIL', metric: expect.stringContaining('draw_calls=13/12,'),
    });
  });
});

describe('scoped falsification', () => {
  const cases = [
    ['evaluator_behavior', 'UNKNOWN', null, false],
    ['input_assumption', 'FAIL', null, true],
    ['rule_applicability', 'NOT_APPLICABLE', null, false],
    ['empirical_rule_claim', 'FAIL', 'empirical_rule_claim', false],
    ['implementation_conformance', 'FAIL', null, false],
  ] as const;
  it.each(cases)('attributes evidence to %s', (target, verdictValue, indicatedTarget, withGap) => {
    const graph = contract();
    if (withGap) graph.assumptions.push(assumption('stage'));
    const ruleResult: RuleEvaluationResult = {
      ruleId: 'UI-02', domain: 'uiux', name: 'Measured rule', severity: 'BLOCKER', verdict: verdictValue,
      metric: 'token comparison', detail: 'Measured evidence', violatedNodeIds: ['stage'], thresholdsUsed: [], falsificationTarget: indicatedTarget,
    };
    expect(kernel.classifyFalsification({ ruleResult, contract: graph, observation: observed(graph) }).target).toBe(target);
  });
});

describe('Lift and Lens', () => {
  it('matches source evidence, preserves unmatched regions, and activates mandatory role rules', () => {
    const graph = contract();
    graph.activeDomains = ['uiux'];
    const manifest: SourceManifest = {
      manifestId: 'source', modality: 'requirement', sourceHash: 'hash', frozenAt: TIME,
      partitions: [
        { partitionId: 'stage', label: 'Stage', anchor: 'source#stage', required: true },
        { partitionId: 'optional', label: 'Optional', anchor: 'source#optional', required: false },
      ],
      obligations: [
        { obligationId: 'verify-contexts', ruleId: 'S3D-01', targetRole: 'stage', mandatory: true },
        { obligationId: 'check-missing-slot', ruleId: 'UI-03', targetRole: 'missing-slot', mandatory: true },
      ],
    };
    const lifted = kernel.lift({ draftContract: graph, manifest });
    expect(lifted.coverage.coveredPartitionIds).toEqual(['stage']);
    expect(lifted.coverage.uncoveredPartitionIds).toEqual(['optional']);
    expect(lifted.contract.unresolvedRegions).toMatchObject([{ sourceRef: 'source#optional', blocksRelease: false }]);
    expect(lifted.activatedRuleIds).toContain('S3D-01');
    expect(lifted.obligationsMissing).toEqual(['check-missing-slot']);
    expect(graph.nodes[2]!.assertions).toEqual([]);
    expect(kernel.lift({ draftContract: lifted.contract, manifest })).toEqual(lifted);
    const witness = kernel.admit({ contract: lifted.contract, observation: signedObservation(lifted.contract),
      artifactHash: ARTIFACT, coverage: lifted.coverage, ...signingFixture });
    expect(witness.coverage).toEqual({ totalObligations: 2, measuredObligations: 1, uncoveredObligations: ['check-missing-slot'] });
    expect(witness.summary.failed + witness.summary.unknown).toBe(0);
    expect(witness.admission).toBe('BLOCKED');
  });

  it('projects CSS, slots, FSM events and probes; reports backward differences per breakpoint', () => {
    const graph = contract();
    const plan = kernel.projectScaffold(graph, new Map([[COMPONENT, componentManifest()]]));
    expect(plan.slots).toEqual([
      { euId: 'nav', role: 'nav', mutable: 'LOCKED', componentId: null },
      { euId: 'stage', role: 'stage', mutable: 'OPEN', componentId: COMPONENT },
    ]);
    expect(plan.cssVariables).toEqual({ '--kw-space': '12px' });
    expect(plan.fsmBindings).toEqual([{ euId: 'nav', initial: 'closed', events: ['toggle'] }]);
    expect(plan.requiredProbes).toContain('keyboard-focus');
    const observation = observed(graph);
    observation.viewports[2]!.boundEuIds = ['stage', 'stage'];
    observation.interactions[0]!.executed = false;
    observation.viewports[2]!.computedTokens['--kw-space']!.resolvedValue = '';
    expect(kernel.putBackDiff(graph, observation)).toEqual({
      missingEuIds: ['nav'], duplicateEuIds: ['stage'], brokenFsmEdges: ['nav-toggle'],
      unconsumedTokens: ['--kw-space'], lockedLayoutBroken: true,
    });
  });
});

describe('local Patch', () => {
  it('rejects structural edits to a SLOT_ONLY EU', () => {
    const graph = contract();
    graph.nodes[2]!.mutable = 'SLOT_ONLY';
    expect(kernel.patch({ baseContract: graph, change: change(graph) })).toMatchObject({ ok: false, violatedIds: ['stage'] });
  });

  it('allows SLOT_ONLY parameter overrides while preserving component identity', () => {
    const graph = contract();
    const stage = graph.nodes[2]!;
    stage.mutable = 'SLOT_ONLY';
    const patchComponent = (componentRef: typeof stage.componentRef) => kernel.patch({
      baseContract: graph, change: change(graph, { nodePatches: [{ op: 'update', nodeId: 'stage', partial: { componentRef } }] }),
    });
    expect(patchComponent({ ...stage.componentRef!, variant: 'changed' })).toMatchObject({ ok: false, violatedIds: ['stage'] });
    const updated = patchComponent({ ...stage.componentRef!, paramOverrides: { gap: 14 } });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.nextContract.nodes[2]).toMatchObject({
      componentRef: { registryId: COMPONENT, variant: 'default', paramOverrides: { gap: 14 } },
      epistemic: { validation: 'pending' },
    });
  });

  it('downgrades a rewritten atom while retaining its provenance', () => {
    const graph = contract();
    const result = kernel.patch({ baseContract: graph, change: change(graph, {
      writeSet: ['gap'], nodePatches: [], atomPatches: [{ section: 'layout', atomId: 'gap', value: 99 }],
    }) });
    expect(result).toMatchObject({ ok: true, nextContract: { atoms: {
      layout: { gap: { value: 99, epistemic: { origin: 'inferred', validation: 'pending' } } },
    } } });
  });
  it('rejects locked, opaque, stale, and out-of-scope writes without changing the base', () => {
    const graph = contract();
    const before = hashCanonical(graph);
    const update = (nodeId: string) => change(graph, { writeSet: [nodeId], nodePatches: [{ op: 'update', nodeId, partial: { name: 'Edited' } }] });
    const apply = (value: ReturnType<typeof change>) => kernel.patch({ baseContract: graph, change: value });
    expect(apply(update('nav'))).toMatchObject({ ok: false, code: 'LOCKED_NODE_VIOLATION', violatedIds: ['nav'] });
    expect(apply(update('source#opaque'))).toMatchObject({ ok: false, code: 'OPAQUE_REGION_VIOLATION' });
    expect(apply(change(graph, { expectedBaseRevision: 'stale' }))).toMatchObject({ ok: false, code: 'REVISION_CONFLICT' });
    expect(apply(change(graph, { writeSet: [] }))).toMatchObject({ ok: false, code: 'WRITE_SET_OUT_OF_BOUNDS' });
    expect(hashCanonical(graph)).toBe(before);
  });

  it('guards indirect structural and atom writes to locked EUs', () => {
    const graph = contract();
    graph.nodes[1]!.atomRefs = ['gap'];
    graph.atoms.layout.gap!.usedBy.push('nav');
    const withChild = change(graph, { writeSet: ['nav', 'child'], nodePatches: [
      { op: 'add', nodeId: 'child', node: node('child', { parentId: 'nav', level: 'L2' }) },
    ] });
    expect(kernel.patch({ baseContract: graph, change: withChild })).toMatchObject({ ok: false, code: 'LOCKED_NODE_VIOLATION' });
    const withAtom = change(graph, { writeSet: ['gap'], nodePatches: [], atomPatches: [{ section: 'layout', atomId: 'gap', value: 99 }] });
    expect(kernel.patch({ baseContract: graph, change: withAtom })).toMatchObject({ ok: false, code: 'LOCKED_NODE_VIOLATION' });
  });

  it('invalidates affected signoff, keeps its origin, and records unknowns as unresolved', () => {
    const graph = contract();
    graph.assumptions = ['stage', 'aux'].map((id) => assumption(id, { status: 'confirmed', confirmedAt: TIME }));
    graph.nodes[1]!.epistemic.validation = 'unknown';
    const result = kernel.patch({ baseContract: graph, change: change(graph) });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.nextContract.revision).not.toBe(graph.revision);
    expect(result).toEqual(kernel.patch({ baseContract: graph, change: change(graph) }));
    expect(result.invalidatedAssumptionIds).toEqual(['assume-stage']);
    expect(result.nextContract.assumptions).toMatchObject([
      { status: 'open', confirmedAt: null, boundSnapshotRev: result.nextContract.revision },
      { status: 'confirmed', confirmedAt: TIME, boundSnapshotRev: result.nextContract.revision },
    ]);
    expect(result.nextContract.nodes[2]!.epistemic).toMatchObject({ origin: 'inferred', validation: 'pending' });
    expect(result.deltaLedger).toMatchObject({ changedIds: ['stage'], unresolvedIds: ['nav'], preservedLockedIds: [], opaquePreservedRefs: ['source#opaque'] });
    expect(graph.assumptions[0]!.status).toBe('confirmed');
  });

  it('updates both sides of atom references and accounts for a removed EU', () => {
    const graph = contract();
    const removed = kernel.patch({ baseContract: graph, change: change(graph, { writeSet: ['root', 'stage'],
      nodePatches: [{ op: 'remove', nodeId: 'stage' }] }) });
    expect(removed).toMatchObject({ ok: true, deltaLedger: { lostIds: ['stage'], derivedIds: ['gap', 'stage-evidence'] } });
    if (!removed.ok) return;
    expect(removed.nextContract.nodes[0]!.childrenIds).toEqual(['nav', 'aux']);
    expect(removed.nextContract.atoms.layout.gap!.usedBy).toEqual([]);
    expect(removed.nextContract.atoms.evidence['stage-evidence']!.usedBy).toEqual([]);
    expect(verdict(removed.nextContract, observed(removed.nextContract), 'GN-03')).toBe('PASS');
  });
});

describe('NodeRevisionStore', () => {
  it('rejects traversal and malformed IDs before reading or creating project paths', () => withStore(async (store, root) => {
    for (const projectId of ['../escape', '..\\escape', 'ok\n', 'Ab', 'a']) {
      const graph = { ...contract(), projectId };
      await expect(store.getLatest(projectId)).rejects.toMatchObject({ code: 'INVALID_PROJECT_ID' });
      await expect(store.saveContractAtomic(graph, null)).rejects.toMatchObject({ code: 'INVALID_PROJECT_ID' });
      await expect(store.saveWitnessAtomic({ ...verify(contract()), projectId })).rejects.toMatchObject({ code: 'INVALID_PROJECT_ID' });
      await expect(store.updateAssumptionsAtomic({ projectId, expectedRevision: graph.revision, action: 'confirm_all' }))
        .rejects.toMatchObject({ code: 'INVALID_PROJECT_ID' });
    }
    expect(await readdir(root)).toEqual([]);
  }));

  it('publishes exactly one winner across store instances and rejects stale witnesses', () => withStore(async (store, root) => {
    const base = contract();
    await store.saveContractAtomic(base, null);
    const competitors = [{ ...base, revision: 'rev-left', title: 'Left' }, { ...base, revision: 'rev-right', title: 'Right' }];
    const [left, right] = await Promise.allSettled([
      store.saveContractAtomic(competitors[0]!, base.revision),
      createNodeRevisionStore(root).saveContractAtomic(competitors[1]!, base.revision),
    ]);
    expect([left, right].filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect([left, right].find((result) => result.status === 'rejected')).toMatchObject({ reason: { code: 'REVISION_CONFLICT' } });
    const winner = left.status === 'fulfilled' ? competitors[0]! : competitors[1]!;
    expect(await store.getLatest(base.projectId)).toEqual({ contract: winner, witness: null });
    await expect(store.saveWitnessAtomic(verify(base))).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    await expect(store.saveContractAtomic(base, winner.revision)).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    await expect(store.saveContractAtomic({ ...winner, title: 'Overwrite' }, winner.revision)).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    const witness = verify(winner);
    await store.saveWitnessAtomic(witness);
    expect(await createNodeRevisionStore(root).getLatest(base.projectId)).toEqual({ contract: winner, witness });
    expect(await store.listSummaries()).toMatchObject([{ revision: winner.revision, admission: 'RELEASE_READY' }]);
    expect((await readdir(join(root, base.projectId))).sort()).toEqual(['index.json', 'revisions']);
  }));

  it('binds confirmation and reset to new snapshots with fresh witness requirements', () => withStore(async (store) => {
    const base = contract();
    base.assumptions = [assumption('stage'), assumption('aux')];
    await store.saveContractAtomic(base, null);
    await store.saveWitnessAtomic(verify(base));
    const first = await store.updateAssumptionsAtomic({ projectId: base.projectId, expectedRevision: base.revision, action: 'confirm', assumptionId: 'assume-stage' });
    expect(first.witness).toBeNull();
    expect(first.contract.revision).not.toBe(base.revision);
    expect(first.contract.assumptions.map((record) => record.status)).toEqual(['confirmed', 'open']);
    await expect(store.updateAssumptionsAtomic({ projectId: base.projectId, expectedRevision: base.revision, action: 'reset' }))
      .rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    const all = await store.updateAssumptionsAtomic({ projectId: base.projectId, expectedRevision: first.contract.revision, action: 'confirm_all' });
    expect(verify(all.contract).admission).toBe('RELEASE_READY');
    const reset = await store.updateAssumptionsAtomic({ projectId: base.projectId, expectedRevision: all.contract.revision, action: 'reset', assumptionId: 'assume-stage' });
    expect(reset.contract.assumptions.map((record) => record.status)).toEqual(['open', 'confirmed']);
    expect(verify(reset.contract).admission).toBe('PROVISIONAL');
    expect(await store.listSummaries()).toMatchObject([{ openAssumptions: 1, admission: 'BLOCKED' }]);
  }));

  it('isolates a corrupt lightweight project index and lists healthy projects', () => withStore(async (store, root) => {
    const base = contract();
    await store.saveContractAtomic(base, null);
    await store.saveContractAtomic({ ...base, projectId: 'broken-project' }, null);
    await writeFile(join(root, 'broken-project', 'index.json'), '{bad json', 'utf8');
    expect(await store.listSummaries()).toMatchObject([
      { projectId: 'broken-project', revision: 'unavailable', admission: 'BLOCKED' },
      { projectId: base.projectId, revision: base.revision },
    ]);
  }));
});
