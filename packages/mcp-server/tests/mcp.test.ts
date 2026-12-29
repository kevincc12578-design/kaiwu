import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FalsificationTargetSchema, KAIWU_VERSION, ScopedProofWitnessSchema, hashCanonical, type EUContractGraph, type RuntimeObservation,
} from '@kaiwu/core-contracts';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import * as kaiwu from '../src/index.js';
import { createLiveKaiwuRuntimeDeps } from '../src/live-runtime.js';
import { createMcpPatchCircuit } from '../src/scoped-patch.js';
import { ProjectInspectResultSchema, RegistrySearchResultSchema, TemplatesListResultSchema } from '../src/runtime.js';

const tools = [
  'kaiwu_artifact_export', 'kaiwu_assumptions_manage', 'kaiwu_contract_lift',
  'kaiwu_contract_patch', 'kaiwu_project_inspect', 'kaiwu_registry_search', 'kaiwu_templates_list',
  'kaiwu_verify_run', 'kaiwu_visual_review_signoff', 'kaiwu_witness_verify',
];

const templatesRoot = fileURLToPath(new URL('../../../apps/workbench/templates/v34', import.meta.url));
const talmoId = 'flagship-talmo-studio';
const veltrixId = 'flagship-veltrix-revenue';
const noPermissions = { preview: false, stagingShare: false, productionExport: false };

async function withTemplateRuntime(run: (runtime: kaiwu.KaiwuRuntimeDeps, scratch: string) => Promise<void>) {
  const scratch = await mkdtemp(join(tmpdir(), 'kaiwu-live-mcp-'));
  try {
    const trustRootDir = join(scratch, 'trust');
    await mkdir(trustRootDir);
    // The signing key ID hashes the PEM bytes. Normalize Git's Windows checkout line endings.
    const publicKey = await readFile(new URL('./fixtures/template-verifier-public.pem', import.meta.url), 'utf8');
    await writeFile(join(trustRootDir, 'verifier-public.pem'), publicKey.replaceAll('\r\n', '\n'));
    await run(createLiveKaiwuRuntimeDeps({ dataDir: join(scratch, 'projects'), trustRootDir, templatesRoot }), scratch);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

const component = {
  id: '@kaiwu/metrics', slug: 'metrics', name: 'Metrics', version: '3.5.0', category: 'primitives',
  spatialTier: '2D', description: 'Metric tile', entryFile: 'index.tsx', dependencies: ['react'],
  registryDependencies: [], tokensRequired: ['--kw-ink'], controls: [], physicsPresets: {},
  degradation: { reducedMotion: 'Static', lowGpu: 'DOM' }, assertions: [], defaultEuRole: 'metric',
};

const graph: EUContractGraph = {
  schemaVersion: '3.5.0', projectId: 'sample-project', revision: 'r1', title: 'Sample project',
  activeDomains: ['uiux'], primaryBranch: 'APP_WORKBENCH', recipeId: 'pro-workbench', rootId: 'root',
  nodes: [{
    id: 'root', name: 'Root', level: 'L0', parentId: null, childrenIds: [], nodeKind: 'app', role: 'root',
    templateSlot: null, rendered: true, mutable: 'OPEN', atomRefs: [], assertions: [],
    epistemic: { origin: 'observed', validation: 'verified', lineage: {
      sourceRefs: [], parentRefs: [], operatorRef: 'fixture', ruleRevRefs: [], baseSnapshotRev: 'r1',
    } },
  }],
  edges: [], atoms: { surface: {}, typography: {}, layout: {}, motion: {}, spatial3d: {}, narrative: {}, evidence: {} },
  opaqueArtifactRefs: [], unresolvedRegions: [], assumptions: [],
};

function readWitness(observation: RuntimeObservation) {
  return ScopedProofWitnessSchema.parse({
    schemaVersion: '3.5.0', witnessId: 'w1', issuedAt: 'test', projectId: graph.projectId, snapshotRevision: graph.revision,
    contractHash: observation.contractHash, artifactHash: observation.artifactHash, ruleSetRev: 'rules-r1',
    verifierRev: observation.verifierRev, assumptionRev: 'assumptions-r1', env: observation.env,
    coverage: { totalObligations: 5, measuredObligations: 5, uncoveredObligations: [] },
    summary: { totalActive: 5, passed: 0, failed: 5, unknown: 0, notApplicable: 0 },
    ruleResults: FalsificationTargetSchema.options.map((falsificationTarget, index) => ({
      ruleId: 'test-' + index, domain: 'general', name: falsificationTarget, severity: 'BLOCKER',
      verdict: 'FAIL', metric: 'fixture', detail: 'Witness transport sample', violatedNodeIds: [], thresholdsUsed: [], falsificationTarget,
    })),
    admission: 'BLOCKED',
  });
}

describe('Kaiwu MCP protocol', () => {
  it('advertises ten typed tools and queries an injected registry over actual stdio', async () => {
    const scratch = await mkdtemp(join(tmpdir(), 'kaiwu-mcp-'));
    const runtime = join(scratch, 'runtime.mjs');
    await writeFile(runtime, 'export default { registrySearch: ({ query }) => ({ components: query === "metrics" ? ' +
      JSON.stringify([component]) + ' : [], recipes: [] }) };');
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('../src/cli.ts', import.meta.url)), 'mcp'],
      stderr: 'pipe',
      env: { KAIWU_RUNTIME_MODULE: runtime },
    });
    try {
      await client.connect(transport);
      const { tools: definitions } = await client.listTools();
      expect(kaiwu.KAIWU_MCP_TOOL_NAMES).toEqual(tools);
      expect(definitions.map(({ name }) => name).sort()).toEqual(kaiwu.KAIWU_MCP_TOOL_NAMES);
      expect(definitions.filter(({ annotations }) => annotations?.readOnlyHint).map(({ name }) => name).sort()).toEqual([
        'kaiwu_project_inspect', 'kaiwu_registry_search', 'kaiwu_templates_list', 'kaiwu_witness_verify',
      ]);
      for (const definition of definitions) {
        expect(Object.keys(definition.inputSchema.properties ?? {}).length).toBeGreaterThan(0);
      }
      const result = await client.callTool({ name: 'kaiwu_registry_search', arguments: { query: 'metrics' } });
      expect(result.structuredContent).toEqual({ components: [component], recipes: [] });
    } finally {
      await client.close();
      await rm(scratch, { recursive: true, force: true });
    }
  }, 12_000);

  it('rejects malformed arguments before dispatch and returns typed registry data', async () => {
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const queries: kaiwu.RegistrySearchInput[] = [];
    const server = kaiwu.createKaiwuMcpServer(kaiwu.createKaiwuRuntimeDeps({
      registrySearch(query) {
        queries.push(query);
        return { components: [], recipes: [] };
      },
      templatesList() { throw new Error('Unexpected templates list dispatch'); },
      projectInspect() { throw new Error('Unexpected project inspect dispatch'); },
      witnessVerify() { throw new Error('Unexpected witness verify dispatch'); },
      visualReviewSignoff() { throw new Error('Unexpected visual signoff dispatch'); },
    }));
    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      const invalidCalls: Array<[string, Record<string, unknown>]> = [
        ['kaiwu_registry_search', { category: 'nonexistent' }],
        ['kaiwu_contract_lift', { manifest: { manifestId: 'missing' }, draftContract: {} }],
        ['kaiwu_contract_patch', { projectId: 'project', writeSet: 'node' }],
        ['kaiwu_artifact_export', { target: 'png', componentId: 'card' }],
        ['kaiwu_verify_run', { projectId: 'project', artifactDir: '.' }],
        ['kaiwu_assumptions_manage', { projectId: 'project', expectedRevision: 'r1', action: 'approve' }],
        ['kaiwu_assumptions_manage', { projectId: 'project', expectedRevision: 'r1', action: 'confirm' }],
        ['kaiwu_templates_list', { format: 'v36-html' }],
        ['kaiwu_project_inspect', { projectId: '../project' }],
        ['kaiwu_witness_verify', { bundlePath: 'proof.json', contract: graph }],
        ['kaiwu_witness_verify', { contract: graph }],
        ['kaiwu_visual_review_signoff', { projectId: graph.projectId, reviewer: 'Reviewer', decision: 'pending', shotsChecked: [] }],
        ['kaiwu_visual_review_signoff', { projectId: graph.projectId, reviewer: 'Reviewer', decision: 'approved', shotsChecked: '390_mobile' }],
      ];
      for (const [name, args] of invalidCalls) {
        const result = await client.callTool({ name, arguments: args });
        expect(result).toMatchObject({ isError: true, content: [{ text: expect.stringMatching(/validation|assumptionId|artifactDir/i) }] });
      }
      const result = await client.callTool({
        name: 'kaiwu_registry_search',
        arguments: { category: 'primitives', spatialTier: '2D', query: 'metrics' },
      });
      expect(result.structuredContent).toEqual({ components: [], recipes: [] });
      expect(queries).toEqual([{ category: 'primitives', spatialTier: '2D', query: 'metrics' }]);
    } finally {
      await client.close();
      await server.close();
    }
  });

  it('dispatches the four new tools and validates their structured responses', async () => {
    await withTemplateRuntime(async (runtime) => {
      const client = new Client({ name: 'test-client', version: '1.0.0' });
      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      const bundlePath = join(templatesRoot, talmoId, 'witness.json');
      const { witness } = JSON.parse(await readFile(bundlePath, 'utf8'));
      const server = kaiwu.createKaiwuMcpServer(kaiwu.createKaiwuRuntimeDeps({
        ...runtime,
        async visualReviewSignoff(input) {
          expect(input).toEqual({ projectId: talmoId, reviewer: 'Reviewer', decision: 'approved', shotsChecked: ['390_mobile'] });
          return {
            visualReview: {
              reviewId: 'review-1', reviewer: input.reviewer, status: 'SIGNED_OFF', reviewedAt: '2026-12-02T00:00:00.000Z',
              notes: '', decision: input.decision, shotsChecked: input.shotsChecked, artifactHash: witness.artifactHash,
              visualContractHash: witness.visualContractHash,
            },
            admission: witness.admission,
            witness,
            witnessVerifiedOffline: true,
            permissions: witness.permissions,
          };
        },
      }));
      try {
        await server.connect(serverTransport);
        await client.connect(clientTransport);
        const listed = await client.callTool({ name: 'kaiwu_templates_list', arguments: { format: 'v36-dual' } });
        expect(listed.structuredContent).toMatchObject({
          version: KAIWU_VERSION,
          templates: expect.arrayContaining([veltrixId, talmoId].map((projectId) =>
            expect.objectContaining({ projectId, format: 'v36-dual' }))),
        });
        const project = await client.callTool({ name: 'kaiwu_project_inspect', arguments: { projectId: talmoId } });
        expect(project.structuredContent).toMatchObject({
          projectId: talmoId, source: 'template', witnessVerifiedOffline: true,
          semanticHealth: { ok: expect.any(Boolean), score: expect.any(Number), stats: { hasVisualDomain: true } },
        });
        const verified = await client.callTool({ name: 'kaiwu_witness_verify', arguments: { bundlePath } });
        expect(verified.structuredContent).toMatchObject({ ok: true, witnessId: witness.witnessId, errors: [] });
        const reviewed = await client.callTool({
          name: 'kaiwu_visual_review_signoff',
          arguments: { projectId: talmoId, reviewer: 'Reviewer', decision: 'approved', shotsChecked: ['390_mobile'] },
        });
        expect(reviewed.structuredContent).toMatchObject({
          visualReview: { status: 'SIGNED_OFF', reviewer: 'Reviewer', shotsChecked: ['390_mobile'] },
          witnessVerifiedOffline: true,
        });
      } finally {
        await client.close();
        await server.close();
      }
    });
  });

  it('composes a verifier with the kernel admission port and transports all five attribution targets', async () => {
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const server = kaiwu.createKaiwuMcpServer(kaiwu.createKaiwuRuntimeDeps({
      verifyRun: kaiwu.createVerifyRun({
        resolveProject(input) {
          expect(input).toEqual({
            projectId: 'sample-project', forceRebuild: true, policyId: 'flagship_strict_v36', shotsDir: 'screenshots',
          });
          return { contract: graph, artifactDir: 'fixture', artifactHash: 'sha256:compiled' };
        },
        verifier: {
          async runIsolated(input) {
            expect(input.artifactDir).toBe('fixture');
            expect(input.sourceDir).toBe('fixture');
            expect(input.shotsDir).toBe('screenshots');
            return {
              schemaVersion: '3.5.0', observationId: 'o1', observedAt: 'test', verifierRev: 'test-r1',
              contractHash: hashCanonical(input.contract), artifactHash: input.artifactHash,
              env: { chromiumVersion: 'test', platform: 'test', webglRenderer: '', headless: true },
              executedProbes: ['static-ast'], missingProbes: [], consoleErrors: [], externalRequestsBlocked: [],
              viewports: [], interactions: [], scroll: null, webgl: null, kitProbes: [],
              astAudit: { passed: true, staticTraceIds: ['root'], forbiddenPatternsFound: [], hasReducedMotionQuery: true },
            };
          },
        },
        admit({ contract, observation, artifactHash, policyId }) {
          expect(observation.contractHash).toBe(hashCanonical(contract));
          expect(artifactHash).toBe('sha256:compiled');
          expect(policyId).toBe('flagship_strict_v36');
          return readWitness(observation);
        },
      }),
    }));
    try {
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      const result = await client.callTool({
        name: 'kaiwu_verify_run',
        arguments: { projectId: 'sample-project', forceRebuild: true, policyId: 'flagship_strict_v36', shotsDir: 'screenshots' },
      });
      expect(result.structuredContent).toMatchObject({
        contractHash: hashCanonical(graph), artifactHash: 'sha256:compiled', admission: 'BLOCKED',
        ruleResults: [
          { falsificationTarget: 'implementation_conformance' }, { falsificationTarget: 'rule_applicability' },
          { falsificationTarget: 'empirical_rule_claim' }, { falsificationTarget: 'evaluator_behavior' },
          { falsificationTarget: 'input_assumption' },
        ],
      });
    } finally {
      await client.close();
      await server.close();
    }
  });

  it('cleans the resolved artifact if the verifier exits before admission', async () => {
    const artifactDir = await mkdtemp(join(tmpdir(), 'kaiwu-mcp-cleanup-test-'));
    try {
      const verifyRun = kaiwu.createVerifyRun({
        resolveProject: () => ({
          contract: graph, artifactDir, artifactHash: hashCanonical('fixture'),
          cleanup: () => rm(artifactDir, { recursive: true, force: true }),
        }),
        verifier: { async runIsolated() { throw new Error('Collector unavailable'); } },
        admit() { throw new Error('Admission must not run without an observation'); },
      });
      await expect(verifyRun({ projectId: graph.projectId })).rejects.toThrow('Collector unavailable');
      await expect(access(artifactDir)).rejects.toMatchObject({ code: 'ENOENT' });
    } finally {
      await rm(artifactDir, { recursive: true, force: true });
    }
  });
});

describe('Kaiwu live runtime', () => {
  it('lists the single-source catalog and filters dual workbench flagships', async () => {
    await withTemplateRuntime(async (runtime) => {
      const catalog = await runtime.templatesList({});
      expect(catalog).toMatchObject({ version: KAIWU_VERSION, totalCount: 31 });
      expect(catalog.templates).toHaveLength(31);
      const dual = await runtime.templatesList({ format: 'v36-dual', tier: 'original_flagship', primaryBranch: 'APP_WORKBENCH' });
      expect(dual.templates).toEqual(catalog.templates.filter(({ format, tier, primaryBranch }) =>
        format === 'v36-dual' && tier === 'original_flagship' && primaryBranch === 'APP_WORKBENCH'));
      expect(dual.templates.map(({ projectId }) => projectId)).toEqual(expect.arrayContaining([veltrixId, talmoId]));
      const search = await runtime.templatesList({ query: 'TaLmO' });
      expect(search.templates.map(({ projectId }) => projectId)).toEqual([talmoId]);
    });
  });

  it('lists, searches, inspects and exports original HTML without inventing an editable contract', async () => {
    await withTemplateRuntime(async runtime => {
      const ids = ['mo-crm-dashboard', 'financial-strength-dashboard', 'glassmorphic-studio-menu'];
      const catalog = TemplatesListResultSchema.parse(await runtime.templatesList({}));
      expect(catalog.works?.map(work => work.projectId)).toEqual(ids);
      expect(catalog.totalCount).toBe(31);
      const registry = RegistrySearchResultSchema.parse(await runtime.registrySearch({}));
      expect(registry.components).toHaveLength(88);
      expect(registry.works).toEqual(catalog.works);
      expect((await runtime.registrySearch({ query: 'MoCRM' })).works?.map(w => w.projectId)).toEqual([ids[0]]);
      expect((await runtime.templatesList({ query: '雕塑' })).works?.map(w => w.projectId)).toEqual([ids[1]]);
      expect((await runtime.templatesList({ query: '毛玻璃' })).works?.map(w => w.projectId)).toEqual([ids[2]]);
      expect((await runtime.templatesList({ format: 'v36-dual' })).works).toBeUndefined();
      for (const work of catalog.works!) {
        const { projectId, contentDigest } = work;
        const inspection = ProjectInspectResultSchema.parse(await runtime.projectInspect({ projectId }));
        expect(inspection).toMatchObject({
          projectId, contentDigest, source: 'work', format: 'standalone-html', euCount: 0, latestWitness: null,
          witnessVerifiedOffline: false, permissions: { preview: true, stagingShare: false, productionExport: false },
          capabilities: { supportsScopedCssPatch: false, supportsVisualReviewSignoff: false },
        });
        const result = await runtime.artifactExport({ projectId, target: 'single-file-html' });
        expect(result.artifactHash).toBe(contentDigest);
        const source = await readFile(new URL('../../../demos/' + projectId + '/index.html', import.meta.url), 'utf8');
        expect(result.files[0]?.content).toBe(source.replaceAll('\r\n', '\n'));
        await expect(runtime.artifactExport({ projectId, target: 'react-source' })).rejects.toMatchObject({
          code: 'WORK_HTML_ONLY',
        });
      }
    });
  });

  it('finds all independently runnable work components and validates their parameter presets', async () => {
    await withTemplateRuntime(async runtime => {
      const all = RegistrySearchResultSchema.parse(await runtime.registrySearch({}));
      const parts = all.components.filter(c => c.sourceWorkId);
      expect(parts.map(c => c.id)).toEqual(all.works?.flatMap(w => w.componentIds));
      expect(parts).toHaveLength(20);
      const aliases = ['MoCRM', 'Financial Strength', '毛玻璃导航'];
      for (const [i, work] of all.works!.entries()) {
        for (const query of [work.projectId, aliases[i]!]) {
          const matches = await runtime.registrySearch({ query });
          expect(matches.components.filter(c => c.sourceWorkId).map(c => c.id)).toEqual(work.componentIds);
        }
        const componentId = work.componentIds[0]!;
        const result = await runtime.artifactExport({
          componentId, target: 'react-source', paramOverrides: { finish: '清透' },
        });
        expect(result.files.find(f => f.path === 'components/index.ts')?.content).toContain('清透');
        expect(result.files.some(f => f.path === 'shared/WorkSurface.tsx')).toBe(true);
        expect(result.files.some(f => f.path.endsWith('manifest.ts'))).toBe(false);
        for (const target of ['react-source', 'single-file-html'] as const) {
          await expect(runtime.artifactExport({ componentId, target, paramOverrides: { finish: '外部未登记值' } }))
            .rejects.toMatchObject({ code: 'INVALID_COMPONENT_PARAM' });
        }
      }
    });
  });

  it('leaves a pre-existing assembly source in possession of its ID', async () => {
    await withTemplateRuntime(async (runtime, scratch) => {
      const directory = join(scratch, 'projects', 'eu-assemblies');
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, 'mo-crm-dashboard.eu3.json'), '{}');
      expect((await runtime.registrySearch({ query: 'MoCRM' })).works).toEqual([]);
      expect((await runtime.templatesList({})).works?.map(row => row.projectId)).not.toContain('mo-crm-dashboard');
    });
  });

  it('handles a missing templates root and rejects a malformed manifest when one exists', async () => {
    await withTemplateRuntime(async (_runtime, scratch) => {
      const emptyRoot = join(scratch, 'empty-templates');
      const empty = createLiveKaiwuRuntimeDeps({ templatesRoot: emptyRoot });
      expect(await empty.templatesList({})).toEqual({ version: KAIWU_VERSION, totalCount: 0, templates: [] });
      await mkdir(emptyRoot);
      await writeFile(join(emptyRoot, 'manifest.json'), '{"schemaVersion":"3.6.0","count":1,"templates":[]}');
      await expect(async () => empty.templatesList({})).rejects.toThrow(/manifest/i);
    });
  });

  it.each(['legacy-html', 'v36-dual'] as const)('reports semantic gaps at the right severity for %s projects', async (format) => {
    await withTemplateRuntime(async (runtime, scratch) => {
      const fixtureRoot = join(scratch, 'templates');
      const fixtureDir = join(fixtureRoot, graph.projectId);
      await mkdir(fixtureDir, { recursive: true });
      const catalog = await runtime.templatesList({});
      const entry = { ...catalog.templates[0]!, projectId: graph.projectId, format, witnessFile: null };
      await Promise.all([
        writeFile(join(fixtureRoot, 'manifest.json'), JSON.stringify({ schemaVersion: '3.6.0', count: 1, templates: [entry] })),
        writeFile(join(fixtureDir, 'contract.json'), JSON.stringify(graph)),
        writeFile(join(fixtureDir, 'template.html'), '<!doctype html><title>Semantic inspection fixture</title>'),
      ]);

      const local = createLiveKaiwuRuntimeDeps({
        templatesRoot: fixtureRoot, dataDir: join(scratch, 'projects'), trustRootDir: join(scratch, 'trust'),
      });
      const strict = format === 'v36-dual';
      expect(await local.projectInspect({ projectId: graph.projectId })).toMatchObject({
        format,
        semanticHealth: {
          ok: !strict, score: 25,
          issues: expect.arrayContaining([expect.objectContaining({
            path: 'flagshipSemantics', severity: strict ? 'error' : 'warning',
          })]),
          stats: { euCount: 1, briefedEuCount: 0, hasVisualDomain: false, hasFlagshipSemantics: false },
        },
      });
    });
  });

  it.each([talmoId, veltrixId])('inspects and verifies the bundled proof for %s without mounting it', async (projectId) => {
    await withTemplateRuntime(async (runtime, scratch) => {
      const { contract, witness } = JSON.parse(await readFile(join(templatesRoot, projectId, 'witness.json'), 'utf8'));
      const result = await runtime.projectInspect({ projectId });
      const registryCount = (await runtime.registrySearch({})).components.length;
      expect(result).toMatchObject({
        version: KAIWU_VERSION, projectId, revision: contract.revision, source: 'template', format: 'v36-dual',
        activeDomains: contract.activeDomains, contentDigest: expect.stringMatching(/^sha256:[a-f0-9]{64}$/),
        witnessVerifiedOffline: true, permissions: witness.permissions, latestWitness: { witnessId: witness.witnessId },
        capabilities: { registryCount, supportsScopedCssPatch: true, supportsVisualReviewSignoff: true },
      });
      await expect(access(join(scratch, 'projects'))).rejects.toMatchObject({ code: 'ENOENT' });
    });
  });

  it('checks the real bundle and rejects a one-character signature change, using only a public key', async () => {
    await withTemplateRuntime(async (runtime, scratch) => {
      const bundlePath = join(templatesRoot, talmoId, 'witness.json');
      const bundle = JSON.parse(await readFile(bundlePath, 'utf8'));
      const { signature } = bundle.witness.witnessAttestation;
      expect(await runtime.witnessVerify({ bundlePath })).toEqual({
        ok: true, trustRootKeyId: '80da72038b31e779', witnessId: bundle.witness.witnessId,
        admission: bundle.witness.admission, permissions: bundle.witness.permissions, errors: [],
      });
      bundle.witness.witnessAttestation.signature = (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1);
      const tampered = await runtime.witnessVerify({
        witness: bundle.witness, contract: bundle.contract, observation: bundle.observation, artifactHash: bundle.artifactHash,
      });
      expect(tampered).toMatchObject({
        ok: false, admission: 'BLOCKED', permissions: noPermissions,
        errors: [expect.objectContaining({ code: 'INVALID_WITNESS_SIGNATURE' })],
      });
      await expect(access(join(scratch, 'trust', 'verifier-private.pem'))).rejects.toMatchObject({ code: 'ENOENT' });
    });
  });

  it('mounts a built-in template and rejects forbidden scoped CSS without publishing a new revision', async () => {
    await withTemplateRuntime(async (runtime) => {
      const { revision } = await runtime.projectInspect({ projectId: veltrixId });
      const targetEuId = 'eu_L2_vx_kpi_primary';
      await expect(runtime.contractPatch({
        projectId: veltrixId, expectedBaseRevision: revision, writeSet: [targetEuId], impactRefs: [],
        advisoryReferences: [], nodePatches: [], atomPatches: [], actorRole: 'patch_agent', edgePatches: [],
        stylePatches: [{ targetEuId, css: ':root { color: red; }' }],
      })).rejects.toMatchObject({ code: 'STYLE_PATCH_FORBIDDEN' });
      expect(await runtime.projectInspect({ projectId: veltrixId })).toMatchObject({
        source: 'stored', revision, witnessVerifiedOffline: true,
      });
    });
  });

  it('preserves the authored legacy HTML when applying a scoped style', async () => {
    const scratch = await mkdtemp(join(tmpdir(), 'kaiwu-legacy-patch-'));
    try {
      const { projectId, rootId: targetEuId, title, primaryBranch, recipeId } = graph;
      const fixtureRoot = join(scratch, 'templates');
      const fixtureDir = join(fixtureRoot, projectId);
      const authoredHtml = '<!doctype html><html><head><title>Studio ledger</title></head>' +
        `<body><main data-eu-id="${targetEuId}"><h1>Orders &amp; returns</h1></main></body></html>`;
      const entry = {
        projectId, title, primaryBranch, recipeId, sourceCase: 'studio-ledger', group: 'Test fixtures',
        tier: 'sample', sortOrder: 1, format: 'legacy-html', admission: 'PROVISIONAL',
        passedRules: 0, totalRules: 0, euCount: graph.nodes.length, tokenCount: 0, witnessFile: null,
      };
      await mkdir(fixtureDir, { recursive: true });
      await Promise.all([
        writeFile(join(fixtureRoot, 'manifest.json'), JSON.stringify({ schemaVersion: '3.6.0', count: 1, templates: [entry] })),
        writeFile(join(fixtureDir, 'contract.json'), JSON.stringify(graph)),
        writeFile(join(fixtureDir, 'template.html'), authoredHtml),
      ]);
      const runtime = createLiveKaiwuRuntimeDeps({
        templatesRoot: fixtureRoot, dataDir: join(scratch, 'projects'), trustRootDir: join(scratch, 'trust'),
      });
      const inspected = await runtime.projectInspect({ projectId });
      expect(inspected).toMatchObject({ source: 'template', format: 'legacy-html', revision: graph.revision });
      const patched = await runtime.contractPatch({
        projectId, expectedBaseRevision: inspected.revision, writeSet: [targetEuId], impactRefs: [],
        advisoryReferences: [], nodePatches: [], atomPatches: [], actorRole: 'patch_agent', edgePatches: [],
        stylePatches: [{ targetEuId, css: ':scope { outline: 3px solid rgb(4, 5, 6); }' }],
      });
      expect(patched).toMatchObject({ scopedPatchDigest: expect.stringMatching(/^sha256:/) });
      expect(await runtime.projectInspect({ projectId })).toMatchObject({
        source: 'stored', format: 'legacy-html', revision: patched.nextRevision,
        semanticHealth: { ok: true, issues: expect.arrayContaining([expect.objectContaining({ severity: 'warning' })]) },
      });
      const exported = await runtime.artifactExport({ projectId, target: 'single-file-html' });
      expect(exported.target).toBe('single-file-html');
      expect(exported.files).toHaveLength(1);
      const html = exported.files[0]!.content;
      expect(html).toContain(`@scope ([data-eu-id="${targetEuId}"])`);
      expect(html).toMatch(/outline:\s*3px solid rgb\(4,\s*5,\s*6\)/);
      expect(html.replace(/<style id="kaiwu-patch-eu">[\s\S]*?<\/style>\s*/, '')).toBe(authoredHtml);
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  });
});

describe('Kaiwu patch circuit', () => {
  it('halts after three different failures and isolates each base revision', async () => {
    const { witness, contract } = JSON.parse(await readFile(join(templatesRoot, veltrixId, 'witness.json'), 'utf8'));
    const circuit = createMcpPatchCircuit();
    const error = new kaiwu.KaiwuRuntimeError('LOCKED_GEOMETRY_DRIFT', 'Locked EU drift detected.');
    for (const [index, viewport] of ['1440x900', '768x1024', '390x844'].entries()) {
      const revision = `rejected-${index}`;
      const attempt = () => circuit.fail(contract, {
        revision, contract: { ...contract, revision }, witness, extraErrorCodes: [`LOCKED_RECT_DRIFT:${viewport}`],
      }, error);
      expect(attempt).toThrow(expect.objectContaining({
        code: index === 2 ? 'CIRCUIT_BREAKER_MAX_ROUNDS' : 'LOCKED_GEOMETRY_DRIFT',
      }));
    }
    expect(() => circuit.check({ ...contract, revision: 'other-revision' })).not.toThrow();
    expect(() => circuit.check(contract)).toThrow(expect.objectContaining({ code: 'CIRCUIT_BREAKER_MAX_ROUNDS' }));
    circuit.clear(contract.projectId, contract.revision);
    expect(() => circuit.check(contract)).not.toThrow();
  });
});

describe('Kaiwu CLI', () => {
  it('routes list and add commands and passes a validated local snapshot to verification', async () => {
    const scratch = await mkdtemp(join(tmpdir(), 'kaiwu-cli-'));
    const contractPath = join(scratch, 'contract.json');
    const sourceDir = join(scratch, 'source');
    const stdout: string[] = [];
    const verificationInputs: unknown[] = [];
    try {
      await writeFile(contractPath, JSON.stringify(graph));
      const deps = kaiwu.createKaiwuRuntimeDeps({
        registrySearch: () => ({ components: [], recipes: [] }),
        templatesList: () => ({ version: KAIWU_VERSION, totalCount: 0, templates: [] }),
        async installComponents({ componentIds, outDir }) {
          const path = join(outDir, 'component.txt');
          await writeFile(path, componentIds.join('\n'));
          return { files: [{ path, content: componentIds[0]! }], npmDependencies: ['react'] };
        },
        async verifyRun(input) {
          verificationInputs.push(input);
          return readWitness({
            schemaVersion: '3.5.0', observationId: 'o1', observedAt: 'test', verifierRev: 'test-r1',
            contractHash: hashCanonical(graph), artifactHash: 'sha256:local',
            env: { chromiumVersion: 'test', platform: 'test', webglRenderer: '', headless: true },
            executedProbes: [], missingProbes: [], consoleErrors: [], externalRequestsBlocked: [],
            viewports: [], interactions: [], scroll: null, webgl: null, kitProbes: [],
            astAudit: { passed: false, staticTraceIds: [], forbiddenPatternsFound: [], hasReducedMotionQuery: false },
          });
        },
      });
      const write = (output: string) => { stdout.push(output); };
      await kaiwu.runKaiwuCli(['registry', 'list'], deps, write);
      await kaiwu.runKaiwuCli(['add', 'metrics', '--out', scratch], deps, write);
      await kaiwu.runKaiwuCli(['verify', '--contract', contractPath, '--artifact', scratch, '--source', sourceDir], deps, write);
      await kaiwu.runKaiwuCli(['verify', '--contract', contractPath, '--artifact', scratch], deps, write);
      await kaiwu.runKaiwuCli(['templates', 'list'], deps, write);
      expect(verificationInputs).toEqual([
        { contract: graph, artifactDir: scratch, sourceDir },
        { contract: graph, artifactDir: scratch, sourceDir: scratch },
      ]);
      expect(await readFile(join(scratch, 'component.txt'), 'utf8')).toBe('@kaiwu/metrics');
      const outputs = stdout.map((line) => JSON.parse(line));
      expect(outputs[0]).toEqual({ components: [], recipes: [] });
      expect(outputs[1]).toMatchObject({ npmDependencies: ['react'] });
      expect(outputs[2]).toMatchObject({ artifactHash: 'sha256:local', projectId: 'sample-project' });
      expect(outputs[4]).toEqual({ version: KAIWU_VERSION, totalCount: 0, templates: [] });
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  });
});

describe('kaiwu_scene_motion_render pet-dry-run action', () => {
  it('exposes pet-dry-run without changing 22/10 tool counts and enforces dry-run/arg guards', async () => {
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'pet-dry-run-test', version: '3.7.0' });
    const server = kaiwu.createKaiwuMcpServer(
      kaiwu.createKaiwuRuntimeDeps({ studioCommand: async () => ({ ok: true }) }),
    );
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
      const { tools: fullTools } = await client.listTools();
      expect(fullTools).toHaveLength(22);
      expect(kaiwu.KAIWU_MCP_TOOL_NAMES).toHaveLength(10);
      const motionTool = fullTools.find((t) => t.name === 'kaiwu_scene_motion_render');
      expect(motionTool).toBeDefined();
      const actionEnum = (motionTool?.inputSchema.properties as Record<string, { enum?: string[] }> | undefined)?.action?.enum;
      expect(actionEnum).toContain('pet-dry-run');

      const badArgs = await client.callTool({
        name: 'kaiwu_scene_motion_render',
        arguments: { action: 'inspect', projectPath: 'dummy.json', clickThrough: true },
      });
      expect(badArgs.isError).toBe(true);
      expect(JSON.parse((badArgs.content as Array<{ text: string }>)[0]!.text).error.code).toBe('INVALID_ARGUMENT');

      if (process.platform === 'win32') {
        const projectPath = fileURLToPath(new URL('../../../assets/v37/editorial/scene-motion/cherry-kiss-project.json', import.meta.url));
        const missing = await client.callTool({
          name: 'kaiwu_scene_motion_render',
          arguments: { action: 'pet-dry-run', projectPath: projectPath + '.missing.json' },
        });
        expect(missing.isError).toBe(true);
        expect(JSON.parse((missing.content as Array<{ text: string }>)[0]!.text).error.code).toBe('INPUT_NOT_FOUND');

        const okReply = await client.callTool({
          name: 'kaiwu_scene_motion_render',
          arguments: { action: 'pet-dry-run', projectPath, width: 480, height: 640, clickThrough: true },
        });
        expect(okReply.isError).not.toBe(true);
        expect(okReply.structuredContent).toMatchObject({
          ok: true,
          dryRun: true,
          mode: 'pet',
          width: 480,
          height: 640,
          clickThrough: true,
          windowCreated: false,
          wallpaperTouched: false,
        });
      }
    } finally {
      await client.close();
      await server.close();
    }
  }, 15_000);
});
