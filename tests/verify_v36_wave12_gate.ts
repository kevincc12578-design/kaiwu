import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRealWorkbenchBackend, startWorkbenchServers } from '../apps/workbench/server/index.js';
import { computeTemplateContentDigest, loadTemplateManifestEntries } from '../apps/workbench/server/v34-templates.js';
import { EUContractGraphSchema, hashCanonical, sha256Hex, type EUContractGraph, type PolicyId, type ScopedProofWitness } from '../packages/core-contracts/src/index.js';
import { create3dDomainPack } from '../packages/domains/domain-3d/src/index.js';
import { createKitDomainPack } from '../packages/domains/domain-kit/src/index.js';
import { createUiuxDomainPack } from '../packages/domains/domain-uiux/src/index.js';
import { createWebDomainPack } from '../packages/domains/domain-web/src/index.js';
import { computeObservationCoreHash, createKernel } from '../packages/kernel/src/index.js';
import { createNodeRevisionStore } from '../packages/kernel/src/node-store.js';
import { createWitnessAuthority } from '../packages/mcp-server/src/witness-runtime.js';
import { createVerifierRunner, resolveLocalChromiumPath } from '../packages/verifier/src/index.js';
import { checkFlagships, checkHttpIsolation, checkStdio, checkWorkbenchUi, type GateEnvironment } from './v36-gate-entrypoints.js';
import { fixtureContract, fixtureHtml, writeFixtureTemplate } from './v36-gate-fixtures.js';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const legacy33 = 'D:/gemini库/开物v3.3';
const legacy35 = 'D:/orca库/开物v3.5/开物v3.5';
const legacy32File = 'D:/gemini库/开物v3.2代码审查/Scrolltide3DComponents.tsx';

function gitRead(directory: string, args: string[]) {
  return execFileSync('git', ['--no-optional-locks', '-C', directory, ...args], { maxBuffer: 32 * 1024 * 1024 });
}

async function legacyState() {
  function snapshot(directory: string) {
    return {
      head: gitRead(directory, ['rev-parse', 'HEAD']).toString('utf8').trim(),
      status: gitRead(directory, ['status', '--porcelain=v1', '--untracked-files=all', '-z']).toString('utf8'),
      trackedDiff: sha256Hex(gitRead(directory, ['diff', '--no-ext-diff', '--no-textconv', '--binary', 'HEAD'])),
    };
  }
  return {
    v33: snapshot(legacy33),
    v35: snapshot(legacy35),
    scrolltide: sha256Hex(await readFile(legacy32File)),
  };
}

function runWitnessCli(bundlePath: string, trustRootDir: string) {
  const options = { cwd: repoRoot, env: { ...process.env, KAIWU_TRUST_ROOT_DIR: trustRootDir }, encoding: 'utf8' as const };
  const pnpm = process.env.npm_execpath;
  if (pnpm && /\.[cm]?js$/i.test(pnpm)) {
    return spawnSync(process.execPath, [pnpm, 'verify:witness', bundlePath], options);
  }
  if (pnpm && /\.exe$/i.test(pnpm)) return spawnSync(pnpm, ['verify:witness', bundlePath], options);
  return spawnSync(process.execPath, ['--import', 'tsx', path.join(repoRoot, 'scripts', 'verify-witness.ts'), bundlePath], options);
}

function requireRule(witness: ScopedProofWitness, id: string, expected: 'PASS' | 'FAIL') {
  const rule = witness.ruleResults.find((result) => result.ruleId === id);
  assert.ok(rule, `Missing required rule ${id}`);
  assert.equal(rule.verdict, expected, `${id}: ${rule.detail}`);
  return rule;
}

function requireBlocked(witness: ScopedProofWitness) {
  assert.equal(witness.admission, 'BLOCKED');
  assert.equal(witness.permissions?.productionExport, false);
}

async function main() {
  const baseline = await legacyState().then((evidence) => ({ evidence }), (error: unknown) => ({ error }));
  const results = new Map<string, boolean>();
  async function runGate(id: string, check: () => string | Promise<string>) {
    try {
      const detail = await check();
      results.set(id, true);
      console.log(`[${id}] PASS ${detail}`);
    } catch (error) {
      results.set(id, false);
      console.error(`[${id}] FAIL ${error instanceof Error ? error.stack : String(error)}`);
    }
  }

  const scratch = await mkdtemp(path.join(tmpdir(), 'kaiwu-wave12-gate-'));
  try {
    const chromePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || resolveLocalChromiumPath();
    assert.ok(chromePath, 'Local Chromium executable is required for the Wave 12 gates');
    const trustRootDir = path.join(scratch, 'trust-root');
    const environment: GateEnvironment = { scratch, repoRoot, chromePath, trustRootDir };
    const kernel = createKernel([createUiuxDomainPack(), createWebDomainPack(), create3dDomainPack(), createKitDomainPack()]);
    const authority = createWitnessAuthority(kernel, trustRootDir);
    const verifier = createVerifierRunner();

    async function measure(contract: EUContractGraph, html: string, options: {
      policyId?: PolicyId;
      sourceAuditFixture?: boolean;
    } = {}) {
      const dir = await mkdtemp(path.join(scratch, 'artifact-'));
      try {
        await writeFile(path.join(dir, 'index.html'), html, 'utf8');
        if (options.sourceAuditFixture) {
          // Static audit input only. This file is unreferenced by the HTML and has no browser side effects.
          await writeFile(path.join(dir, 'audit-fixture.js'), [
            'const __KAIWU_PROBE__ = undefined;',
            'const localFixture = { postMessage() {} };',
            'localFixture.postMessage("static scanner fixture", "*");',
          ].join('\n'));
        }
        const artifactHash = hashCanonical({ html, sourceAuditFixture: Boolean(options.sourceAuditFixture) });
        const observation = await verifier.runIsolated({
          contract, artifactDir: dir, artifactHash, executablePath: chromePath, trustRootDir,
          ...(options.sourceAuditFixture ? {} : { sourceDir: dir }),
        });
        assert.ok(observation.collectorAttestation, `No signed observation for ${contract.projectId}`);
        const witness = authority.admit({ contract, observation, artifactHash, policyId: options.policyId });
        const result = authority.verify({ witness, contract, observation, artifactHash, expectedPolicyId: options.policyId });
        assert.equal(result.ok, true, JSON.stringify(result.errors));
        return { witness, observation, artifactHash, contract };
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    }

    await runGate('VG-36-02', async () => {
      assert.equal(kernel.assertIntegrity().totalRules, 17);
      const contract = fixtureContract('wave12-no-observation');
      const witness = authority.admit({ contract, observation: null, artifactHash: hashCanonical(contract) });
      requireBlocked(witness);
      assert.equal(witness.engineering, 'UNKNOWN');
      assert.ok(witness.ruleResults.some((result) => result.ruleId === 'GN-05'));
      const unknown = fixtureContract('wave12-unknown-rule');
      unknown.nodes[1]!.assertions.push({ ruleId: 'UNREGISTERED-GATE-RULE', params: {} });
      const measured = await measure(unknown, fixtureHtml());
      assert.equal(measured.witness.engineering, 'UNKNOWN');
      requireBlocked(measured.witness);
      return '17 rules including GN-05. Missing observations and unknown rules both block production';
    });

    await runGate('VG-36-03', () => {
      const valid = fixtureContract();
      EUContractGraphSchema.parse(valid);
      const changes: Array<[string, (graph: EUContractGraph) => void]> = [
        ['scroll progress in FSM', (graph) => {
          graph.nodes[1]!.fsm = { initial: 'idle', states: ['idle'], transitions: [{
            on: 'scroll', target: 'idle', targetEuId: graph.nodes[2]!.id, causalEdge: 'DRIVES_SCROLL_PROGRESS',
          }] };
        }],
        ['outdegree 8', (graph) => {
          const root = graph.nodes[0]!;
          for (let index = 0; index < 7; index++) {
            const child = { ...structuredClone(graph.nodes[2]!), id: `extra-eu-${index}`, level: 'L1' as const, parentId: root.id };
            graph.nodes.push(child);
            root.childrenIds.push(child.id);
          }
        }],
        ['dangling edge', (graph) => { graph.edges[0]!.targetEuId = 'unregistered-node'; }],
        ['reverse atom index', (graph) => { graph.atoms.surface.border!.usedBy = []; }],
      ];
      for (const [name, mutate] of changes) {
        const graph = structuredClone(valid);
        mutate(graph);
        assert.throws(() => EUContractGraphSchema.parse(graph), { name: 'ZodError' }, name);
      }
      return 'Invalid FSM, degree, edge endpoint and reverse atom index all rejected during parsing';
    });

    await runGate('VG-36-04', async () => {
      const legitimate = await measure(fixtureContract('wave12-signature'), fixtureHtml());
      // Exercise the signature binding with a different test observation and consistent unkeyed digests.
      const observation = { ...legitimate.observation, observedAt: '2000-01-01T00:00:00.000Z' };
      observation.observationHash = computeObservationCoreHash(observation);
      const { witnessId: _id, witnessAttestation, ...core } = legitimate.witness;
      core.observationHash = observation.observationHash;
      const changed = {
        ...legitimate, observation,
        witness: { ...core, witnessAttestation, witnessId: hashCanonical({ witnessCore: core, observationHash: core.observationHash }) },
      };
      const rejected = authority.verify(changed);
      assert.equal(rejected.ok, false);
      assert.ok(rejected.errors.some(({ code }) => code === 'INVALID_COLLECTOR_SIGNATURE'), JSON.stringify(rejected.errors));
      const blocked = authority.admit({ contract: legitimate.contract, artifactHash: legitimate.artifactHash, observation: null });
      requireBlocked(blocked);
      for (const witness of [
        { ...blocked, permissions: { ...blocked.permissions, productionExport: true } },
        { ...blocked, admission: 'RELEASE_READY' as const },
      ]) {
        const bad = authority.verify({ contract: legitimate.contract, artifactHash: legitimate.artifactHash, witness });
        assert.equal(bad.ok, false);
        assert.ok(bad.errors.some(({ code }) => code === 'VERDICT_OR_PERMISSION_MISMATCH'));
      }
      for (const [filename, bundle, valid] of [
        ['witness-valid.json', legitimate, true], ['witness-changed.json', changed, false],
      ] as const) {
        const bundlePath = path.join(scratch, filename);
        await writeFile(bundlePath, JSON.stringify(bundle));
        const cli = runWitnessCli(bundlePath, trustRootDir);
        assert.ifError(cli.error);
        assert.equal(cli.signal, null);
        assert.equal(cli.status, valid ? 0 : 1, cli.stderr);
        if (!valid) assert.match(cli.stderr, /INVALID_COLLECTOR_SIGNATURE/);
      }
      return 'Ed25519 rejects modified observation, permissions and admission. CLI exits 0 for valid proof and 1 for rejected proof';
    });

    await runGate('VG-36-05', async () => {
      const graph = fixtureContract('wave12-unregistered-assumption');
      Object.assign(graph.nodes[1]!.epistemic, { origin: 'inferred', validation: 'pending' });
      const untracked = await measure(graph, fixtureHtml());
      assert.equal(requireRule(untracked.witness, 'GN-03', 'FAIL').falsificationTarget, 'input_assumption');
      requireBlocked(untracked.witness);
      const audit = await measure(fixtureContract('wave12-source-audit'), fixtureHtml(), { sourceAuditFixture: true });
      assert.ok(audit.observation.executedProbes.includes('static-ast'));
      assert.ok(audit.observation.astAudit.forbiddenPatternsFound.some((finding) => finding.includes('Probe replacement')));
      assert.ok(audit.observation.astAudit.forbiddenPatternsFound.some((finding) => finding.includes('Wildcard postMessage')));
      requireRule(audit.witness, 'GN-05', 'FAIL');
      requireBlocked(audit.witness);
      return 'GN-03 blocks untracked inference and GN-05 rejects both static audit violations via artifactDir fallback';
    });

    await runGate('VG-36-06', async () => {
      const spatial = await measure(fixtureContract('wave12-spatial-empty', { spatial: 'primary' }), fixtureHtml({ spatial: true }));
      assert.equal(spatial.observation.webgl?.activeContexts, 0);
      requireRule(spatial.witness, 'S3D-01', 'FAIL');
      requireBlocked(spatial.witness);
      const noEdges = await measure(fixtureContract('wave12-edges-empty', { noEdges: true }), fixtureHtml(), { policyId: 'flagship_strict_v36' });
      requireRule(noEdges.witness, 'UI-03', 'FAIL');
      requireBlocked(noEdges.witness);
      const noMotion = await measure(fixtureContract('wave12-software-motion', { spatial: 'secondary' }), fixtureHtml({ spatial: true, motionQuery: false }));
      assert.equal(noMotion.observation.webgl?.activeContexts, 0);
      requireRule(noMotion.witness, 'S3D-04', 'FAIL');
      requireBlocked(noMotion.witness);
      return 'Zero WebGL in SPATIAL_3D, no edges under strict policy, and software-only missing reduced motion all block';
    });

    await runGate('VG-36-07', async () => {
      const contract = fixtureContract('wave12-css-shorthand');
      const complete = await measure(contract, fixtureHtml());
      assert.equal(complete.observation.viewports.length, 3);
      for (const view of complete.observation.viewports) {
        for (const name of ['--kw-border', '--kw-radius', '--kw-bg']) {
          const token = view.computedTokens[name];
          assert.ok(token?.declared && token.referenced && token.resolvedValue, `${view.viewport} did not consume ${name}`);
        }
      }
      requireRule(complete.witness, 'UI-02', 'PASS');
      for (const state of ['undeclared', 'unused'] as const) {
        const incomplete = await measure(contract, fixtureHtml({ tokens: state }));
        requireRule(incomplete.witness, 'UI-02', 'FAIL');
      }
      return 'All three shorthand variables consumed at the three breakpoints. Undeclared and unused variables fail';
    });

    await runGate('VG-36-08', async () => {
      const contract = fixtureContract('wave12-replay');
      const { observation, witness } = await measure(contract, fixtureHtml());
      const replay = observation.interactions.find((sample) => sample.edgeId === 'update-result');
      assert.ok(replay?.executed && replay.passed, JSON.stringify(replay));
      requireRule(witness, 'UI-03', 'PASS');
      return 'Declared click attribute and input text mutation passed actual Chromium replay';
    });

    await runGate('VG-36-09', async () => {
      const project = fixtureContract('wave12-tier0', { openAssumptions: 1 });
      const templatesRoot = path.join(scratch, 'tier0-templates');
      const dataDir = path.join(scratch, 'tier0-store');
      await writeFixtureTemplate(templatesRoot, project);
      let browserRuns = 0;
      const deps = createRealWorkbenchBackend({
        templatesRoot, dataDir, trustRootDir,
        verifier: { ...verifier, runIsolated(input) { browserRuns++; return verifier.runIsolated({ ...input, executablePath: chromePath }); } },
      });
      const before = await deps.verifyProject(project.projectId, { forceRebuild: true });
      assert.equal(before.witness.admission, 'PROVISIONAL');
      assert.equal(before.witness.permissions.stagingShare, true);
      assert.equal(before.witness.permissions.productionExport, false);
      assert.equal(browserRuns, 1);
      const start = performance.now();
      const after = await deps.manageAssumptions({
        projectId: project.projectId, expectedRevision: before.witness.snapshotRevision, action: 'confirm_all',
      });
      const elapsed = performance.now() - start;
      assert.equal(browserRuns, 1, 'Approval triggered a new Chromium verification');
      assert.ok(elapsed < 50, `Tier 0 took ${elapsed.toFixed(2)} ms`);
      assert.ok(after.witness);
      assert.equal(after.witnessVerifiedOffline, true);
      assert.equal(after.witness.adjudicationTier, 'tier0_readjudicate');
      assert.equal(after.witness.reusedObservationFromRev, before.witness.snapshotRevision);
      assert.equal(after.witness.admission, 'RELEASE_READY');
      assert.equal(after.witness.permissions.productionExport, true);
      assert.equal(after.witness.artifactHash, before.witness.artifactHash);
      assert.equal(after.witness.visualContractHash, before.witness.visualContractHash);
      assert.equal(after.witness.observationHash, before.witness.observationHash);
      assert.notEqual(after.witness.witnessId, before.witness.witnessId);
      const store = createNodeRevisionStore(dataDir);
      assert.ok(after.witness.observationHash);
      const observation = await store.readObservationByHash(project.projectId, after.witness.observationHash);
      assert.ok(observation);
      const offline = authority.verify({ witness: after.witness, contract: after.contract, observation, artifactHash: before.witness.artifactHash });
      assert.equal(offline.ok, true, JSON.stringify(offline.errors));
      return `Approval took ${elapsed.toFixed(2)} ms with zero additional Chromium runs and signed RELEASE_READY proof`;
    });

    await runGate('VG-36-10', async () => {
      const manifest = loadTemplateManifestEntries();
      assert.equal(manifest.length, 32);
      assert.equal(manifest[0]?.projectId, 'v34-defined-aurora');
      assert.ok(manifest.every((entry) => entry.format === 'legacy-html' && entry.witnessFile === null));
      const project = fixtureContract('wave12-hot-refresh');
      const templatesRoot = path.join(scratch, 'hot-templates');
      const dataDir = path.join(scratch, 'hot-store');
      const template = await writeFixtureTemplate(templatesRoot, project);
      const deps = createRealWorkbenchBackend({ templatesRoot, dataDir, trustRootDir });
      await deps.verifyProject(project.projectId, { forceRebuild: true });
      assert.ok((await deps.getProject(project.projectId))?.latestWitness);
      const before = (await deps.listProjects())[0];
      assert.ok(before?.contentDigest);
      assert.equal(before.contentDigest, computeTemplateContentDigest(project.projectId, templatesRoot));
      const firstPreview = await deps.renderPreviewHtml(project.projectId);
      assert.match(firstPreview?.html ?? '', /Fixture work area/);
      await writeFile(template, fixtureHtml().replace('Fixture work area', 'Fixture refreshed'));
      const after = (await deps.listProjects())[0];
      assert.ok(after?.contentDigest);
      assert.notEqual(after.contentDigest, before.contentDigest);
      assert.equal(after.contentDigest, computeTemplateContentDigest(project.projectId, templatesRoot));
      assert.equal((await deps.getProject(project.projectId))?.latestWitness, null);
      const reopened = createRealWorkbenchBackend({ templatesRoot, dataDir, trustRootDir });
      assert.equal((await reopened.getProject(project.projectId))?.latestWitness, null);
      const refreshed = await reopened.renderPreviewHtml(project.projectId);
      assert.match(refreshed?.html ?? '', /Fixture refreshed/);
      assert.notEqual(refreshed?.artifactHash, firstPreview?.artifactHash);
      return '32 manifest entries and same-declared-revision HTML update refresh preview and clear old witness across restart';
    });

    let workbench: Awaited<ReturnType<typeof startWorkbenchServers>> | undefined;
    try {
      await runGate('VG-36-11', async () => {
        workbench = await startWorkbenchServers({
          controlPort: 0, previewPort: 0,
          deps: createRealWorkbenchBackend({ dataDir: path.join(scratch, 'workbench-store'), trustRootDir }),
        });
        return checkHttpIsolation(workbench);
      });
      await runGate('VG-36-12', async () => {
        assert.ok(workbench, 'Dynamic workbench servers failed to start');
        return checkWorkbenchUi(environment, workbench);
      });
    } finally {
      await workbench?.close();
    }

    await runGate('VG-36-13', () => checkFlagships(environment));
    await runGate('VG-36-14', () => checkStdio(environment));
    await runGate('VG-36-01', async () => {
      if ('error' in baseline) throw baseline.error;
      assert.equal(baseline.evidence.v33.head, '2557835e013e898bf61414165bb83e0811e214d7');
      assert.equal(baseline.evidence.v35.head, 'bfc3736d81f9789cb39a87677e463c75b5a38828');
      assert.equal(baseline.evidence.v35.status, '?? docs/KAIWU_V36_KICKOFF.md\0');
      assert.equal(baseline.evidence.scrolltide, '18dbcd1f3cdd02649ab7cc9efc2b989e1a8d91eec951aa1b8a21cda6df1e43d4');
      assert.deepEqual(await legacyState(), baseline.evidence);
      return 'Legacy v3.3 and v3.5 commit and working-tree state intact. Scrolltide reference SHA-256 unchanged';
    });
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
  const passed = [...results.values()].filter(Boolean).length;
  console.log(`Wave 12 gates: ${passed}/14 PASSED`);
  if (passed !== 14 || results.size !== 14) process.exitCode = 1;
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
