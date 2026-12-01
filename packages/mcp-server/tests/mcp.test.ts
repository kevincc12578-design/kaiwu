import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FalsificationTargetSchema, ScopedProofWitnessSchema, hashCanonical, type EUContractGraph, type RuntimeObservation,
} from '@kaiwu/core-contracts';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import * as kaiwu from '../src/index.js';

const tools = [
  'kaiwu_artifact_export', 'kaiwu_assumptions_manage', 'kaiwu_contract_lift',
  'kaiwu_contract_patch', 'kaiwu_registry_search', 'kaiwu_verify_run',
];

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
  it('advertises six typed tools and queries an injected registry over actual stdio', async () => {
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
      expect(definitions.map(({ name }) => name).sort()).toEqual(tools);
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

  it('composes a verifier with the kernel admission port and transports all five attribution targets', async () => {
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const server = kaiwu.createKaiwuMcpServer(kaiwu.createKaiwuRuntimeDeps({
      verifyRun: kaiwu.createVerifyRun({
        resolveProject(input) {
          expect(input).toEqual({ projectId: 'sample-project', forceRebuild: true, policyId: 'flagship_strict_v36' });
          return { contract: graph, artifactDir: 'fixture', artifactHash: 'sha256:compiled' };
        },
        verifier: {
          async runIsolated(input) {
            expect(input.artifactDir).toBe('fixture');
            expect(input.sourceDir).toBe('fixture');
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
        name: 'kaiwu_verify_run', arguments: { projectId: 'sample-project', forceRebuild: true, policyId: 'flagship_strict_v36' },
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
      expect(verificationInputs).toEqual([
        { contract: graph, artifactDir: scratch, sourceDir },
        { contract: graph, artifactDir: scratch, sourceDir: scratch },
      ]);
      expect(await readFile(join(scratch, 'component.txt'), 'utf8')).toBe('@kaiwu/metrics');
      const outputs = stdout.map((line) => JSON.parse(line));
      expect(outputs[0]).toEqual({ components: [], recipes: [] });
      expect(outputs[1]).toMatchObject({ npmDependencies: ['react'] });
      expect(outputs[2]).toMatchObject({ artifactHash: 'sha256:local', projectId: 'sample-project' });
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  });
});
