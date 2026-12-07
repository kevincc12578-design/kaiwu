import { describe, expect, it } from 'vitest';
import packageManifest from '../package.json';
import {
  auditContractSemantics,
  canonicalJson,
  ChangeInputEUSchema,
  ComponentManifestSchema,
  DEFAULT_FORBIDDEN_PHRASES,
  EUContractGraphSchema,
  extractSemanticContent,
  findEuLevelViolations,
  hashCanonical,
  KaiwuPolicySchema,
  KAIWU_POLICIES_DATA,
  KAIWU_VERSION,
  loadKaiwuPolicy,
  ParentToPreviewMessageSchema,
  PHYSICS_PRESETS,
  RenderBudgetTierSchema,
  SemanticHealthSchema,
  ShellMetaSchema,
} from '../src/index.js';
import type { EUContractGraph, EUContractNode, EULevel } from '../src/index.js';

describe('@kaiwu/core-contracts', () => {
  it('produces deterministic canonical hashes regardless of key order', () => {
    const a = { z: 1, a: { c: 3, b: 2 } };
    const b = { a: { b: 2, c: 3 }, z: 1 };
    expect(canonicalJson(a)).toBe(canonicalJson(b));
    expect(hashCanonical(a)).toBe(hashCanonical(b));
  });

  it('validates typed MessageChannel protocol frames', () => {
    const parsed = ParentToPreviewMessageSchema.parse({
      proto: 'kaiwu-3.6',
      rev: 'rev-1',
      type: 'SET_SIMULATION',
      theme: 'dark',
      reducedMotion: true,
      lowGpu: false,
    });
    expect(parsed.type).toBe('SET_SIMULATION');
    expect(DEFAULT_FORBIDDEN_PHRASES).toContain('仅供演示');
    expect(Object.keys(PHYSICS_PRESETS)).toEqual(['snappy', 'heavy-glass', 'silk']);
  });
});

function graphFixture(): EUContractGraph {
  const root: EUContractNode = {
    id: 'root', name: 'Root', level: 'L0', parentId: null, childrenIds: ['stage'],
    nodeKind: 'root', role: 'root', templateSlot: null, rendered: false, mutable: 'OPEN',
    assertions: [], atomRefs: [],
    epistemic: {
      origin: 'observed', validation: 'pending',
      lineage: { sourceRefs: [], parentRefs: [], operatorRef: 'fixture', ruleRevRefs: [], baseSnapshotRev: 'rev-1' },
    },
  };
  return {
    schemaVersion: '3.5.0', projectId: 'g'.repeat(64), revision: 'rev-1', title: 'Graph fixture',
    activeDomains: ['uiux'], primaryBranch: 'APP_WORKBENCH', recipeId: 'pro-workbench', rootId: 'root',
    nodes: [
      root,
      { ...root, id: 'stage', level: 'L1', parentId: 'root', childrenIds: [], atomRefs: ['gap'],
        fsm: { initial: 'closed', states: ['closed', 'open'], transitions: [
          { on: 'click', target: 'open', causalEdge: 'TRIGGERS_STATE', targetEuId: 'stage' },
        ] } },
    ],
    edges: [{
      edgeId: 'open', edgeType: 'TRIGGERS_STATE', sourceEuId: 'stage', targetEuId: 'stage',
      label: 'Open', evidenceRef: null,
    }],
    atoms: {
      surface: {}, typography: {}, motion: {}, spatial3d: {}, narrative: {},
      layout: { gap: { atomId: 'gap', name: 'Gap', cssVar: null, value: 12, unit: 'px',
        usedBy: ['stage'], epistemic: root.epistemic } },
      evidence: { source: { atomId: 'source', sourceRef: 'source#stage', digest: 'source-digest',
        kind: 'manifest_anchor', usedBy: ['stage'] } },
    },
    opaqueArtifactRefs: [], unresolvedRegions: [], assumptions: [],
  };
}

function levelChain(levels: readonly [EULevel, EULevel, ...EULevel[]]): EUContractGraph {
  const graph = graphFixture();
  const root = graph.nodes[0]!;
  let parent = graph.nodes[1]!;
  root.level = levels[0];
  parent.level = levels[1];
  for (const level of levels.slice(2)) {
    const id = `node-${graph.nodes.length}`;
    const child = { ...root, id, level, parentId: parent.id, childrenIds: [] };
    parent.childrenIds.push(id);
    graph.nodes.push(child);
    parent = child;
  }
  return graph;
}

describe('graph contract', () => {
  it('accepts the visual domain and defaults older change payloads to the patch agent', () => {
    const graph = { ...graphFixture(), activeDomains: ['uiux', 'visual'] };
    expect(EUContractGraphSchema.parse(graph).activeDomains).toEqual(['uiux', 'visual']);
    expect(ChangeInputEUSchema.parse({
      projectId: graph.projectId, expectedBaseRevision: 'rev-1', writeSet: [],
      impactRefs: [], advisoryReferences: [], nodePatches: [], atomPatches: [],
    })).toMatchObject({ actorRole: 'patch_agent', stylePatches: [], edgePatches: [] });
    expect(KAIWU_VERSION).toBe(packageManifest.version);
  });

  it('loads complete branch budgets for each policy and protects the stored preset from mutation', () => {
    const standard = loadKaiwuPolicy();
    const strict = loadKaiwuPolicy('flagship_strict_v36');
    expect(standard.policy.visualBudgetsByBranch).toEqual({
      APP_WORKBENCH: { max_header_ratio: 0.10, max_first_fold_doc_ratio: 1.45 },
      NARRATIVE_SITE: { max_header_ratio: 0.25, max_first_fold_doc_ratio: 25 },
      SPATIAL_3D: { max_header_ratio: 0.25, max_first_fold_doc_ratio: 25 },
      WIDGET_ASSET: { max_header_ratio: 0.30, max_first_fold_doc_ratio: 4 },
    });
    expect(strict.policy.visualBudgetsByBranch).toEqual({
      ...standard.policy.visualBudgetsByBranch,
      APP_WORKBENCH: { max_header_ratio: 0.10, max_first_fold_doc_ratio: 1.25 },
    });
    standard.policy.visualBudgetsByBranch.APP_WORKBENCH.max_first_fold_doc_ratio = 20;
    expect(loadKaiwuPolicy().policy.visualBudgetsByBranch.APP_WORKBENCH.max_first_fold_doc_ratio).toBe(1.45);
  });

  it('accepts a 64-character ID and one-way evidence from a legacy template', () => {
    const graph = EUContractGraphSchema.parse(graphFixture());
    expect(graph).toMatchObject({ schemaVersion: '3.5.0', rootId: 'root' });
    expect(graph.nodes[1]?.spatial).toBeUndefined();
  });

  it('preserves explicit render tiers in parsed spatial contracts', () => {
    const graph = graphFixture();
    graph.nodes[1]!.spatial = { tier: 'DOM_SYNCED_3D', a11yMirror: true, renderBudgetTier: 'shader_single_pass' };
    expect(EUContractGraphSchema.parse(graph).nodes[1]?.spatial?.renderBudgetTier).toBe('shader_single_pass');
    expect(RenderBudgetTierSchema.parse('instanced_mesh')).toBe('instanced_mesh');
    expect(RenderBudgetTierSchema.safeParse('unlimited').success).toBe(false);
  });

  it('preserves a declared replay plan on a v3.6 edge', () => {
    const graph = graphFixture();
    const replayPlan = { steps: [{ selector: 'button', action: 'click', expectAttr: 'aria-expanded', expectAttrValue: 'true' }] };
    const parsed = EUContractGraphSchema.parse({
      ...graph, schemaVersion: '3.6.0', edges: [{ ...graph.edges[0], replayPlan }],
    });
    expect(parsed.edges[0]).toMatchObject({ replayPlan });
  });

  const invalidGraphs: Array<[string, (graph: ReturnType<typeof graphFixture>) => void, Array<string | number>]> = [
    ['scroll progress attached to an FSM', (g) => { g.nodes[1]!.fsm!.transitions[0]!.causalEdge = 'DRIVES_SCROLL_PROGRESS'; }, ['nodes', 1, 'fsm', 'transitions', 0, 'causalEdge']],
    ['eight children at one EU', (g) => { g.nodes[0]!.childrenIds = Array.from({ length: 8 }, (_, i) => 'child-' + i); }, ['nodes', 0, 'childrenIds']],
    ['dangling edge', (g) => { g.edges[0]!.targetEuId = 'missing'; }, ['edges', 0, 'targetEuId']],
    ['node missing its reverse atom reference', (g) => { g.atoms.layout.gap!.usedBy = []; }, ['nodes', 1, 'atomRefs', 0]],
    ['atom user missing its forward reference', (g) => { g.nodes[1]!.atomRefs = []; }, ['atoms', 'layout', 'gap', 'usedBy', 0]],
    ['dangling evidence user', (g) => { g.atoms.evidence.source!.usedBy = ['missing']; }, ['atoms', 'evidence', 'source', 'usedBy', 0]],
    ['root with a parent', (g) => { g.rootId = 'stage'; }, ['rootId']],
  ];

  it.each(invalidGraphs)('rejects %s at parse time', (_, mutate, path) => {
    const graph = graphFixture();
    graph.projectId = 'graph-fixture';
    mutate(graph);
    const parsed = EUContractGraphSchema.safeParse(graph);
    expect(parsed.success ? [] : parsed.error.issues).toContainEqual(expect.objectContaining({ path }));
  });

  it.each([
    ['a non-L0 root', ['L1', 'L2'], 0, 'The root EU must have level L0.'],
    ['a root child at L2', ['L0', 'L2'], 1, 'EU stage has level L2, expected L1 under parent root (L0).'],
    ['a root child at L3', ['L0', 'L3'], 1, 'EU stage has level L3, expected L1 under parent root (L0).'],
    ['L3 under L1', ['L0', 'L1', 'L3'], 2, 'EU node-2 has level L3, expected L2 under parent stage (L1).'],
    ['L2 under L2', ['L0', 'L1', 'L2', 'L2'], 3, 'EU node-3 has level L2, expected L3 under parent node-2 (L2).'],
    ['L3 under L3', ['L0', 'L1', 'L2', 'L3', 'L3'], 4, 'EU node-4 has level L3, expected L4 under parent node-3 (L3).'],
    ['L1 under L3', ['L0', 'L1', 'L2', 'L3', 'L1'], 4, 'EU node-4 has level L1, expected L4 under parent node-3 (L3).'],
    ['a child under L5', ['L0', 'L1', 'L2', 'L3', 'L4', 'L5', 'L5'], 6, 'EU node-6 has level L5, expected L6 under parent node-5 (L5).'],
  ] as const)('rejects %s at the offending level field', (_, levels, index, message) => {
    expect(() => EUContractGraphSchema.parse(levelChain(levels))).toThrow(expect.objectContaining({
      name: 'ZodError',
      issues: expect.arrayContaining([expect.objectContaining({ path: ['nodes', index, 'level'], message })]),
    }));
  });

  it('accepts all six levels in a continuous tree', () => {
    const graph = levelChain(['L0', 'L1', 'L2', 'L3', 'L4', 'L5']);
    expect(EUContractGraphSchema.parse(graph)).toEqual(graph);
  });

  it('reports overflow at both the L5 parent limit and the actual depth limit', () => {
    const graph = levelChain(['L0', 'L1', 'L2', 'L3', 'L4', 'L5', 'L1', 'L2']);
    expect(findEuLevelViolations(graph)).toMatchObject([
      { nodeId: 'node-6', parentId: 'node-5', actualLevel: 'L1', expectedLevel: 'OVERFLOW' },
      { nodeId: 'node-7', parentId: 'node-6', actualLevel: 'L2', expectedLevel: 'OVERFLOW' },
    ]);
  });

  it('reports a reachable depth mismatch even when the declared parent advances one level', () => {
    const graph = levelChain(['L0', 'L1', 'L1']);
    graph.nodes[2]!.parentId = 'root';
    const parsed = EUContractGraphSchema.safeParse(graph);
    expect(parsed.success ? [] : parsed.error.issues).toContainEqual(expect.objectContaining({
      path: ['nodes', 2, 'level'], message: expect.stringContaining('expected L2 at tree depth 2'),
    }));
  });

  it('checks level transitions in a disconnected cycle', () => {
    const graph = graphFixture();
    const root = graph.nodes[0]!;
    graph.nodes.push(
      { ...root, id: 'loop-a', level: 'L1', parentId: 'loop-b', childrenIds: ['loop-b'] },
      { ...root, id: 'loop-b', level: 'L2', parentId: 'loop-a', childrenIds: ['loop-a'] },
    );
    const parsed = EUContractGraphSchema.safeParse(graph);
    expect(parsed.success ? [] : parsed.error.issues).toContainEqual(expect.objectContaining({ path: ['nodes', 2, 'level'] }));
  });
});

function flagshipFixture(): EUContractGraph {
  const graph = graphFixture();
  graph.schemaVersion = '3.6.0';
  graph.activeDomains = ['uiux', 'visual'];
  graph.flagshipSemantics = {
    domain: 'Telemetry',
    audience: 'Operations',
    narrativeArc: ['Read the overview', 'Inspect a trace'],
    artDirectionThesis: 'A focused operations console',
    contentQualityBar: {
      minInteractiveFlows: 3,
      minDistinctStates: 2,
      supportsMultiPalette: true,
      supportsDualTheme: true,
      supportsLayoutFlip: true,
    },
    slotComposition: [{ slotEuId: 'stage', primitiveId: '@kaiwu/trace-view', role: 'Track activity' }],
  };
  Object.assign(graph.nodes[0]!, {
    nodeKind: 'workspace.shell',
    rendered: true,
    mutable: 'LOCKED',
    contentBrief: {
      intent: 'Orient the operator', domainEntities: [], density: 'editorial', visualPriority: 'primary',
      lockRationale: 'Preserve navigation',
    },
  } satisfies Partial<EUContractNode>);
  Object.assign(graph.nodes[1]!, {
    name: 'Trace stage',
    nodeKind: 'spatial.webgl_stage',
    rendered: true,
    mutable: 'LOCKED',
    contentBrief: {
      intent: 'Show the current trace', domainEntities: ['trace'], density: 'dense_data', visualPriority: 'focal',
      lockRationale: 'Preserve trace visibility', dataBindingKey: 'trace.current',
    },
    spatial: { tier: 'DOM_SYNCED_3D', a11yMirror: true, renderBudgetTier: 'shader_single_pass' },
  } satisfies Partial<EUContractNode>);
  graph.nodes[0]!.childrenIds.push('hidden');
  graph.nodes.push({
    ...graph.nodes[0]!, id: 'hidden', level: 'L1', parentId: 'root', childrenIds: [],
    nodeKind: 'spatial.fallback_stage', rendered: false, mutable: 'OPEN', contentBrief: undefined,
    spatial: { tier: 'SCROLL_STAGE_3D', a11yMirror: true },
  });
  graph.edges = ['open', 'inspect', 'restore'].map((edgeId) => ({
    ...graph.edges[0]!, edgeId, replayPlan: { steps: [{ action: 'click' }] },
  }));
  return graph;
}

describe('flagship semantics', () => {
  it('preserves an authored flagship and supplies defaults for optional brief and composition fields', () => {
    const graph = flagshipFixture();
    expect(EUContractGraphSchema.parse(graph)).toEqual(graph);
    const parsed = EUContractGraphSchema.parse({
      ...graph,
      nodes: [
        { ...graph.nodes[0], contentBrief: { intent: 'Orient the operator', lockRationale: 'Preserve navigation' } },
        ...graph.nodes.slice(1),
      ],
      flagshipSemantics: { ...graph.flagshipSemantics, slotComposition: undefined },
    });
    expect(parsed.nodes[0]?.contentBrief).toEqual({
      intent: 'Orient the operator', lockRationale: 'Preserve navigation',
      domainEntities: [], density: 'editorial', visualPriority: 'primary',
    });
    expect(parsed.flagshipSemantics?.slotComposition).toEqual([]);
  });

  it.each<[string, (graph: EUContractGraph) => void, Array<string | number>]>([
    ['a locked EU without rationale', (g) => { delete g.nodes[0]!.contentBrief!.lockRationale; }, ['nodes', 0, 'contentBrief', 'lockRationale']],
    ['a legacy kind', (g) => { g.nodes[0]!.nodeKind = 'semantic.group'; }, ['nodes', 0, 'nodeKind']],
    ['a missing slot EU', (g) => { g.flagshipSemantics!.slotComposition[0]!.slotEuId = 'missing'; }, ['flagshipSemantics', 'slotComposition', 0, 'slotEuId']],
    ['an unrendered slot EU', (g) => { g.flagshipSemantics!.slotComposition[0]!.slotEuId = 'hidden'; }, ['flagshipSemantics', 'slotComposition', 0, 'slotEuId']],
    ['an unscoped primitive', (g) => { g.flagshipSemantics!.slotComposition[0]!.primitiveId = 'trace-view'; }, ['flagshipSemantics', 'slotComposition', 0, 'primitiveId']],
    ['a DOM-synced stage without a budget', (g) => { delete g.nodes[1]!.spatial!.renderBudgetTier; }, ['nodes', 1, 'spatial', 'renderBudgetTier']],
    ['a scroll stage without a budget', (g) => { g.nodes[2]!.rendered = true; }, ['nodes', 2, 'spatial', 'renderBudgetTier']],
  ])('rejects %s in a flagship contract', (_, mutate, path) => {
    const graph = flagshipFixture();
    mutate(graph);
    const parsed = EUContractGraphSchema.safeParse(graph);
    expect(parsed.success ? [] : parsed.error.issues).toContainEqual(expect.objectContaining({ path }));
  });

  it.each(['3.5.0', '3.6.0'] as const)('accepts legacy node semantics in %s without flagship metadata', (schemaVersion) => {
    const graph = flagshipFixture();
    graph.schemaVersion = schemaVersion;
    delete graph.flagshipSemantics;
    graph.nodes[0]!.nodeKind = 'region';
    delete graph.nodes[0]!.contentBrief;
    delete graph.nodes[1]!.spatial!.renderBudgetTier;
    expect(EUContractGraphSchema.parse(graph)).toEqual(graph);
  });

  it('defers the flagship graph refinements until schemaVersion 3.6.0', () => {
    const graph = flagshipFixture();
    graph.schemaVersion = '3.5.0';
    graph.nodes[0]!.nodeKind = 'region';
    expect(EUContractGraphSchema.parse(graph)).toEqual(graph);
  });

  it('projects sorted narrative data and the authored brief fields', () => {
    const graph = flagshipFixture();
    const metadata = { name: 'Narrative', cssVar: null, unit: null, usedBy: [], epistemic: graph.nodes[0]!.epistemic };
    graph.atoms.narrative = {
      title: { ...metadata, atomId: 'title', value: 'Trace operations' },
      detail: { ...metadata, atomId: 'detail', value: { count: 4, paused: false } },
      count: { ...metadata, atomId: 'count', value: 4 },
      active: { ...metadata, atomId: 'active', value: true },
    };
    const content = extractSemanticContent(graph);
    expect(Object.keys(content.narrativeAtoms)).toEqual(['active', 'count', 'detail', 'title']);
    expect(content).toEqual({
      title: 'Graph fixture', domain: 'Telemetry', artDirectionThesis: 'A focused operations console',
      narrativeAtoms: { active: true, count: 4, detail: { count: 4, paused: false }, title: 'Trace operations' },
      nodeBriefs: {
        root: { name: 'Root', intent: 'Orient the operator', mutable: 'LOCKED' },
        stage: { name: 'Trace stage', intent: 'Show the current trace', dataBindingKey: 'trace.current', mutable: 'LOCKED' },
      },
    });
    expect(extractSemanticContent(graphFixture())).toEqual({
      title: 'Graph fixture', narrativeAtoms: {}, nodeBriefs: {},
    });
  });

  it('reports full strict health for a flagship with an unrendered GPU fallback', () => {
    const graph = EUContractGraphSchema.parse(flagshipFixture());
    const health = auditContractSemantics(graph, { strict: true });
    expect(SemanticHealthSchema.parse(health)).toEqual({
      ok: true, score: 100, issues: [],
      stats: {
        euCount: 3, briefedEuCount: 2, lockedCount: 2, lockedWithRationaleCount: 2, replayableEdgeCount: 3,
        disallowedKinds: [], slotCompositionCount: 1, hasVisualDomain: true, hasFlagshipSemantics: true,
        levelViolationCount: 0,
      },
    });
  });

  it.each([false, true])('blocks a level violation with strict set to %s', (strict) => {
    const graph = flagshipFixture();
    graph.nodes[2]!.level = 'L2';
    const result = auditContractSemantics(graph, { strict });
    expect(result).toMatchObject({ ok: false, stats: { levelViolationCount: 1 } });
    expect(result.score).toBeLessThan(100);
    expect(result.issues).toEqual([expect.objectContaining({
      code: 'EU_LEVEL_HIERARCHY_INVALID', severity: 'error', path: 'nodes.2.level',
    })]);
  });

  it.each<[string, (graph: EUContractGraph) => void, string]>([
    ['schema version', (g) => { g.schemaVersion = '3.5.0'; }, 'schemaVersion'],
    ['visual domain', (g) => { g.activeDomains = ['uiux']; }, 'activeDomains'],
    ['flagship metadata', (g) => { delete g.flagshipSemantics; }, 'flagshipSemantics'],
    ['legacy kinds', (g) => { g.nodes[0]!.nodeKind = 'product'; g.nodes[1]!.nodeKind = 'product'; }, 'nodes.0.nodeKind'],
    ['rendered briefs', (g) => {
      g.nodes[1]!.mutable = 'OPEN';
      delete g.nodes[1]!.contentBrief;
      g.nodes[2]!.mutable = 'LOCKED';
      g.nodes[2]!.contentBrief = { ...g.nodes[0]!.contentBrief! };
    }, 'nodes.1.contentBrief'],
    ['minimum locked EUs', (g) => { g.nodes[1]!.mutable = 'OPEN'; }, 'nodes'],
    ['locked rationale', (g) => { delete g.nodes[0]!.contentBrief!.lockRationale; delete g.nodes[1]!.contentBrief!.lockRationale; },
      'nodes.0.contentBrief.lockRationale'],
    ['replay coverage', (g) => { g.edges[0]!.replayPlan!.steps = []; }, 'edges'],
    ['rendered GPU budgets', (g) => { delete g.nodes[1]!.spatial!.renderBudgetTier; }, 'nodes.1.spatial.renderBudgetTier'],
  ])('deducts one criterion for %s in strict mode', (_, mutate, path) => {
    const graph = flagshipFixture();
    mutate(graph);
    const result = auditContractSemantics(graph, { strict: true });
    expect(result).toMatchObject({ ok: false, score: 88 });
    expect(result.issues).toContainEqual(expect.objectContaining({ path, severity: 'error' }));
  });

  it('scores the same gaps as advisory warnings on a legacy contract', () => {
    const graph = graphFixture();
    graph.nodes[0]!.nodeKind = 'region';
    graph.nodes[1]!.nodeKind = 'region';
    const result = auditContractSemantics(graph);
    expect(result).toMatchObject({
      ok: true, score: 25,
      stats: { disallowedKinds: ['region'], hasVisualDomain: false, hasFlagshipSemantics: false },
    });
    expect(result.issues).toHaveLength(7);
    expect(result.issues.map(({ severity }) => severity)).toEqual(Array(7).fill('warning'));
  });
});

describe('shell manifest metadata', () => {
  const manifest = {
    id: '@kaiwu/studio-shell', slug: 'studio-shell', name: 'Studio shell', version: '1.0.0',
    category: 'shell-patterns', spatialTier: '2D', description: 'Workspace shell', entryFile: 'index.tsx',
    dependencies: [], registryDependencies: [], tokensRequired: [], controls: [], physicsPresets: {},
    degradation: { reducedMotion: 'static', lowGpu: 'static' }, assertions: [], defaultEuRole: 'shell',
  };
  const shellMeta = { selfContained: true, styleId: 'studio', styleFilename: 'studio.css', layered: true };

  it('keeps shell metadata optional and fills defaults when a shell declares it', () => {
    expect(ComponentManifestSchema.parse(manifest).shellMeta).toBeUndefined();
    expect(ComponentManifestSchema.parse({ ...manifest, shellMeta }).shellMeta).toEqual({
      ...shellMeta, htmlLang: 'en', htmlAttrMap: {}, defaultHtmlAttrs: {},
    });
  });

  it('preserves declared HTML attributes and rejects empty style or attribute names', () => {
    const explicit = { ...shellMeta, htmlLang: 'zh-CN', htmlAttrMap: { layout: 'data-layout' },
      defaultHtmlAttrs: { 'data-layout': 'board' } };
    expect(ShellMetaSchema.parse(explicit)).toEqual(explicit);
    expect(ShellMetaSchema.safeParse({ ...explicit, styleFilename: '' }).success).toBe(false);
    expect(ShellMetaSchema.safeParse({ ...explicit, htmlAttrMap: { layout: '' } }).success).toBe(false);
  });
});

describe('render budgets by tier', () => {
  const singlePass = {
    max_draw_calls: 4, max_triangles: 150000, max_undisposed_resources_delta: 0, require_pause_when_hidden: true,
  };
  const standardBudgets = { shader_single_pass: singlePass, instanced_mesh: { ...singlePass, max_draw_calls: 32 } };

  it('loads the complete standard and strict budgets', () => {
    expect(loadKaiwuPolicy().policy.spatialBudgetsByTier).toEqual(standardBudgets);
    expect(loadKaiwuPolicy('flagship_strict_v36').policy.spatialBudgetsByTier).toEqual({
      shader_single_pass: singlePass, instanced_mesh: { ...singlePass, max_draw_calls: 24 },
    });
  });

  it('fills the missing field in legacy policy JSON and rejects partial or invalid explicit budgets', () => {
    const legacy = { ...KAIWU_POLICIES_DATA[0]!, spatialBudgetsByTier: undefined };
    expect(KaiwuPolicySchema.parse(legacy).spatialBudgetsByTier).toEqual(standardBudgets);
    expect(KaiwuPolicySchema.safeParse({ ...legacy, spatialBudgetsByTier: { shader_single_pass: singlePass } }).success)
      .toBe(false);
    expect(KaiwuPolicySchema.safeParse({ ...legacy, spatialBudgetsByTier: {
      ...standardBudgets, instanced_mesh: { ...singlePass, max_undisposed_resources_delta: -1 },
    } }).success).toBe(false);
  });
});
