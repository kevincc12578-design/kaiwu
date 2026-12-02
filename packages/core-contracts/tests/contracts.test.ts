import { describe, expect, it } from 'vitest';
import {
  canonicalJson,
  ChangeInputEUSchema,
  ComponentManifestSchema,
  DEFAULT_FORBIDDEN_PHRASES,
  EUContractGraphSchema,
  hashCanonical,
  KaiwuPolicySchema,
  KAIWU_POLICIES_DATA,
  KAIWU_VERSION,
  loadKaiwuPolicy,
  ParentToPreviewMessageSchema,
  PHYSICS_PRESETS,
  RenderBudgetTierSchema,
  ShellMetaSchema,
} from '../src/index.js';
import type { EUContractGraph, EUContractNode } from '../src/index.js';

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

describe('graph contract', () => {
  it('accepts the visual domain and defaults older change payloads to the patch agent', () => {
    const graph = { ...graphFixture(), activeDomains: ['uiux', 'visual'] };
    expect(EUContractGraphSchema.parse(graph).activeDomains).toEqual(['uiux', 'visual']);
    expect(ChangeInputEUSchema.parse({
      projectId: graph.projectId, expectedBaseRevision: 'rev-1', writeSet: [],
      impactRefs: [], advisoryReferences: [], nodePatches: [], atomPatches: [],
    })).toMatchObject({ actorRole: 'patch_agent', stylePatches: [], edgePatches: [] });
    expect(KAIWU_VERSION).toBe('3.6.0-phase2');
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
