import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { chromium, type Browser } from 'playwright-core';
import {
  EUContractGraphSchema, KAIWU_VERSION, ScopedProofWitnessSchema, Sha256DigestSchema, SparseDeltaLedgerSchema,
  hashCanonical, sha256Hex, type ChangeInputEU, type RuntimeObservation, type SourceManifest,
} from '../packages/core-contracts/src/index.js';
import { ensureTrustRoot, readTrustRootPublicKey } from '../packages/core-contracts/src/node-signing.js';
import { createNodeRevisionStore } from '../packages/kernel/src/node-store.js';
import {
  ArtifactExportResultSchema, AssumptionsManageResultSchema, ContractLiftResultSchema, RegistrySearchResultSchema,
} from '../packages/mcp-server/src/runtime.js';
import { resolveLocalChromiumPath } from '../packages/verifier/src/chromium.js';
import { checkVersionConsistency } from '../scripts/bump-version.js';
import { expectedMcpToolNames, type KaiwuMcpToolName } from '../scripts/mcp-tool-contract.js';
import { fixtureContract } from './v36-gate-fixtures.js';
import { legacyState } from './v36-legacy-evidence.js';
import { checkHostSync, checkVersionSandbox, runSyncScript } from './v36-mcp-sync-sandbox.js';
import { assertInternalResources, withArtifactPage } from './v36-phase2-browser.js';

const repoRoot = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const templatesRoot = path.join(repoRoot, 'apps', 'workbench', 'templates', 'v34');
const talmoId = 'flagship-talmo-studio';
const veltrixId = 'flagship-veltrix-revenue';
const talmoBoard = 'eu_L2_tm_planner_board';
const talmoStage = 'eu_L1_tm_stage';
const talmoLocks = ['eu_L2_tm_kpi_strip', 'eu_L2_tm_next_up'];
const talmoBundle = path.join(templatesRoot, talmoId, 'witness.json');
const toolInputs: Record<KaiwuMcpToolName, string[]> = {
  kaiwu_artifact_export: ['target', 'renderMode', 'fontMode'],
  kaiwu_assumptions_manage: ['projectId', 'expectedRevision', 'action'],
  kaiwu_contract_lift: ['manifest', 'draftContract'],
  kaiwu_contract_patch: ['projectId', 'expectedBaseRevision', 'stylePatches'],
  kaiwu_project_inspect: ['projectId'],
  kaiwu_registry_search: ['category', 'spatialTier', 'query'],
  kaiwu_templates_list: ['format', 'tier', 'primaryBranch', 'query'],
  kaiwu_verify_run: ['projectId', 'contract', 'shotsDir'],
  kaiwu_visual_review_signoff: ['projectId', 'reviewer', 'decision', 'shotsChecked'],
  kaiwu_witness_verify: ['bundlePath', 'witness', 'contract'],
};
const shotSpecs = [
  ['1440_default', 1440, 900], ['1440_interactive', 1440, 900], ['1440_alt_theme', 1440, 900],
  ['768_tablet', 768, 1024], ['390_mobile', 390, 844],
] as const;

type Store = ReturnType<typeof createNodeRevisionStore>;

async function callTool(client: Client, name: KaiwuMcpToolName, args: Record<string, unknown>) {
  const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 300_000 });
  assert.equal(result.isError === true, false, `${name}: ${JSON.stringify(result.content)}`);
  assert.ok(result.structuredContent && typeof result.structuredContent === 'object', `${name} omitted structuredContent`);
  return result.structuredContent as Record<string, unknown>;
}

async function checkTools(client: Client) {
  const { tools, nextCursor } = await client.listTools();
  assert.equal(nextCursor, undefined);
  assert.deepEqual(tools.map(({ name }) => name).sort(), expectedMcpToolNames);
  for (const { name, inputSchema } of tools) {
    assert.equal(inputSchema.type, 'object', name);
    assert.ok(inputSchema.properties && typeof inputSchema.properties === 'object', `${name} has no input properties`);
    for (const field of toolInputs[name as KaiwuMcpToolName]) {
      assert.ok(Object.hasOwn(inputSchema.properties, field), `${name} omitted input ${field}`);
    }
  }
  assert.equal(client.getServerVersion()?.version, KAIWU_VERSION);
  assert.equal(KAIWU_VERSION, checkVersionConsistency(repoRoot).expectedVersion);
  return `Real Stdio initialized at ${KAIWU_VERSION} with 10 tools and discoverable input schemas`;
}

async function checkCatalogs(client: Client) {
  const registry = RegistrySearchResultSchema.parse(await callTool(client, 'kaiwu_registry_search', {}));
  assert.equal(registry.components.length, 68);
  assert.equal(new Set(registry.components.map(({ id }) => id)).size, registry.components.length);
  assert.deepEqual(registry.recipes.map(({ id }) => id).sort(), ['pro-workbench', 'tactile-editorial']);
  const manifest = JSON.parse(await readFile(path.join(templatesRoot, 'manifest.json'), 'utf8'));
  const templates = await callTool(client, 'kaiwu_templates_list', {});
  assert.equal(templates.version, KAIWU_VERSION);
  assert.equal(templates.totalCount, 31);
  assert.ok(Array.isArray(templates.templates));
  assert.equal(templates.templates.length, 31);
  assert.deepEqual(templates.templates, manifest.templates);
  const dual = await callTool(client, 'kaiwu_templates_list', { format: 'v36-dual' });
  assert.ok(Array.isArray(dual.templates));
  assert.equal(dual.templates.length, 31);
  assert.equal(dual.totalCount, dual.templates.length);
  assert.deepEqual(dual.templates, templates.templates.filter(({ format }) => format === 'v36-dual'));
  for (const id of [talmoId, veltrixId]) assert.ok(dual.templates.some(({ projectId }) => projectId === id), id);
  return `${registry.components.length} distinct components, 2 recipes and 31 manifest entries, including ${dual.totalCount} v36-dual flagships`;
}

async function checkInspectAndWitness(client: Client, scratch: string) {
  const bundle = JSON.parse(await readFile(talmoBundle, 'utf8'));
  const witness = ScopedProofWitnessSchema.parse(bundle.witness);
  const contract = EUContractGraphSchema.parse(bundle.contract);
  const project = await callTool(client, 'kaiwu_project_inspect', { projectId: talmoId });
  assert.equal(project.source, 'template');
  assert.equal(project.format, 'v36-dual');
  assert.equal(project.projectId, talmoId);
  assert.equal(project.revision, contract.revision);
  const { lockedEuIds } = project;
  assert.ok(Array.isArray(lockedEuIds) && talmoLocks.every((id) => lockedEuIds.includes(id)));
  assert.equal(project.witnessVerifiedOffline, true);
  assert.equal(ScopedProofWitnessSchema.parse(project.latestWitness).witnessId, witness.witnessId);
  const verified = await callTool(client, 'kaiwu_witness_verify', { bundlePath: talmoBundle });
  assert.equal(verified.ok, true, JSON.stringify(verified.errors));
  assert.equal(verified.witnessId, witness.witnessId);

  const signature = witness.witnessAttestation?.signature;
  assert.ok(signature);
  bundle.witness.witnessAttestation.signature = (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1);
  const tampered = path.join(scratch, 'tampered-witness.json');
  await writeFile(tampered, JSON.stringify(bundle));
  const rejected = await callTool(client, 'kaiwu_witness_verify', { bundlePath: tampered });
  assert.equal(rejected.ok, false);
  assert.ok(Array.isArray(rejected.errors) && rejected.errors.length > 0);
  assert.equal(rejected.witnessId, witness.witnessId);

  const sourceAnchor = `template.html#${talmoBoard}`;
  const manifest: SourceManifest = {
    manifestId: 'talmo-stdio-lift', modality: 'web', sourceHash: bundle.artifactHash, frozenAt: witness.issuedAt,
    partitions: [{ partitionId: 'planner', label: 'Planner', anchor: sourceAnchor, required: true }],
    obligations: [],
  };
  const lifted = ContractLiftResultSchema.parse(await callTool(client, 'kaiwu_contract_lift', { manifest, draftContract: contract }));
  assert.equal(lifted.contract.projectId, talmoId);
  assert.deepEqual(lifted.coverage.coveredPartitionIds, ['planner']);
  assert.ok(lifted.activatedRuleIds.includes('GN-03'));
  assert.deepEqual(lifted.obligationsMissing, []);
}

async function checkAssumptions(client: Client, store: Store) {
  const fixture = fixtureContract('mcp-gate-assumptions', { openAssumptions: 1 });
  await store.saveContractAtomic(fixture, null);
  const managed = AssumptionsManageResultSchema.parse(await callTool(client, 'kaiwu_assumptions_manage', {
    projectId: fixture.projectId, expectedRevision: fixture.revision, action: 'confirm_all',
  }));
  assert.deepEqual(managed.assumptions.map(({ status }) => status), ['confirmed']);
  assert.equal(managed.admission, 'BLOCKED');
  assert.equal(managed.witness, null);
  const saved = await store.getLatest(fixture.projectId);
  assert.ok(saved && saved.contract.revision !== fixture.revision);
  assert.deepEqual(saved.contract.assumptions, managed.assumptions);
}

async function exportHtml(client: Client, projectId: string, renderMode: 'csr' | 'prerender') {
  const artifact = ArtifactExportResultSchema.parse(await callTool(client, 'kaiwu_artifact_export', {
    projectId, target: 'single-file-html', renderMode, fontMode: 'inline',
  }));
  assert.equal(artifact.target, 'single-file-html');
  assert.equal(artifact.files.length, 1);
  assert.match(artifact.files[0]!.path, /\.html$/i);
  Sha256DigestSchema.parse(artifact.artifactHash);
  const html = artifact.files[0]!.content;
  assert.match(html, /<html\b/i);
  assertInternalResources(html);
  return { html, artifactHash: artifact.artifactHash };
}

async function writeOfflineFile(scratch: string, name: string, html: string) {
  const directory = path.join(scratch, name);
  await mkdir(directory);
  await writeFile(path.join(directory, 'index.html'), html);
  return directory;
}

async function checkExports(client: Client, scratch: string, browser: Browser) {
  const react = ArtifactExportResultSchema.parse(await callTool(client, 'kaiwu_artifact_export', { projectId: talmoId, target: 'react-source' }));
  assert.equal(react.target, 'react-source');
  assert.ok(react.files.some(({ path }) => path.endsWith('.tsx')), 'React export omitted source');
  for (const file of react.files) assert.doesNotMatch(file.content, /\bfrom\s*['"]@kaiwu\//, file.path);

  const talmo = await exportHtml(client, talmoId, 'prerender');
  assert.match(talmo.html, /data:font\/woff2;base64,/);
  const talmoDir = await writeOfflineFile(scratch, 'talmo-prerender', talmo.html);
  await withArtifactPage(browser, talmoDir, async (page, open) => {
    await open();
    await page.locator(`[data-eu-id="${talmoBoard}"]`).waitFor({ state: 'visible' });
  }, { javaScriptEnabled: false });
  await withArtifactPage(browser, talmoDir, async (page, open) => {
    await open();
    await page.locator('#open-planner').click();
    await page.locator('main[data-view="planner"]').waitFor({ state: 'visible' });
  });
  const aurora = await exportHtml(client, 'v34-defined-aurora', 'csr');
  const auroraDir = await writeOfflineFile(scratch, 'aurora-standalone', aurora.html);
  await withArtifactPage(browser, auroraDir, async (page, open) => {
    await open();
    await page.locator('[data-eu-id]').first().waitFor({ state: 'attached' });
  });
  return 'Detached Talmo React source, inline WOFF2 and visible prerender, real Talmo interaction and Aurora load with zero external requests';
}

async function checkPatches(client: Client, scratch: string, dataDir: string, store: Store, browser: Browser) {
  const contract = EUContractGraphSchema.parse(JSON.parse(await readFile(path.join(templatesRoot, talmoId, 'contract.json'), 'utf8')));
  function patch(revision: string, targetEuId: string, css: string): ChangeInputEU {
    return { projectId: talmoId, expectedBaseRevision: revision, writeSet: [targetEuId], impactRefs: [],
      advisoryReferences: [], nodePatches: [], atomPatches: [], stylePatches: [{ targetEuId, css }] };
  }
  async function reject(change: ChangeInputEU, code: string) {
    const response = await client.callTool({ name: 'kaiwu_contract_patch', arguments: change }, undefined, { timeout: 300_000 });
    assert.equal(response.isError, true, JSON.stringify(response.content));
    assert.ok(Array.isArray(response.content));
    const text = response.content.find((item) => item.type === 'text');
    assert.ok(text && typeof text.text === 'string');
    const error = JSON.parse(text.text).error;
    assert.equal(error?.code, code, text.text);
    return error.details;
  }

  await reject(patch(contract.revision, talmoBoard, ':root { color: red; }'), 'STYLE_PATCH_FORBIDDEN');
  const allowed = await callTool(client, 'kaiwu_contract_patch', patch(contract.revision, talmoBoard, ':scope { outline: 2px solid rgb(4, 5, 6); }'));
  const delta = SparseDeltaLedgerSchema.parse(allowed);
  assert.notEqual(delta.nextRevision, contract.revision);
  assert.equal(allowed.lockedGeometryVerified, true);
  const digest = Sha256DigestSchema.parse(allowed.scopedPatchDigest);
  const current = await store.getLatest(talmoId);
  assert.ok(current);
  assert.equal(current.contract.revision, delta.nextRevision);
  assert.equal(current.contract.atoms.evidence['kaiwu-workbench-scoped-css']?.digest, digest);
  const cssDir = path.join(dataDir, '.scoped-css');
  const css = await readFile(path.join(cssDir, `${digest.slice('sha256:'.length)}.css`), 'utf8');
  assert.equal(hashCanonical(css), digest);
  assert.match(css, /@layer patch-eu\s*\{\s*@scope\s*\(\[data-eu-id="eu_L2_tm_planner_board"\]\)\s*to\s*\(\[data-eu-mutable="LOCKED"\]\)/);
  const baseline = await exportHtml(client, talmoId, 'csr');
  const directory = await writeOfflineFile(scratch, 'talmo-patched', baseline.html);
  await withArtifactPage(browser, directory, async (page, open) => {
    await open();
    const outline = (id: string) => page.locator(`[data-eu-id="${id}"]`).evaluate((node) => getComputedStyle(node).outlineColor);
    assert.equal(await outline(talmoBoard), 'rgb(4, 5, 6)');
    for (const id of talmoLocks) assert.notEqual(await outline(id), 'rgb(4, 5, 6)', `${id} received the patch`);
  });

  const stylesBeforeDrift = (await readdir(cssDir)).sort();
  const drift = patch(delta.nextRevision, talmoStage, ':scope { margin-block-start: 140px; }');
  const firstDrift = await reject(drift, 'LOCKED_GEOMETRY_DRIFT');
  assert.ok(firstDrift?.drifts.some(({ code, euId, deltaPx }: { code: string; euId: string; deltaPx?: number }) =>
    code === 'LOCKED_RECT_DRIFT' && talmoLocks.includes(euId) && (deltaPx ?? 0) > 0.5));
  const breaker = await reject(drift, 'CIRCUIT_BREAKER_REPEATED_SIGNATURE');
  assert.equal(breaker?.rollbackRevision, delta.nextRevision);
  assert.deepEqual(await store.getLatest(talmoId), current);
  assert.deepEqual((await readdir(cssDir)).sort(), stylesBeforeDrift);
  assert.deepEqual(await exportHtml(client, talmoId, 'csr'), baseline);
  return 'Talmo blocked forbidden CSS, persisted and rendered the open-board scope, then rejected two lock drifts and retained the accepted revision and bytes';
}

async function checkVisualSignoff(client: Client, store: Store, shotsDir: string) {
  // Only exercise review on an explicit, disposable copy of the bundled fixture.
  const fixture = EUContractGraphSchema.parse(JSON.parse(await readFile(path.join(templatesRoot, veltrixId, 'contract.json'), 'utf8')));
  assert.equal(fixture.projectId, veltrixId);
  await store.saveContractAtomic(fixture, null);
  const verified = ScopedProofWitnessSchema.parse(await callTool(client, 'kaiwu_verify_run', {
    projectId: veltrixId, forceRebuild: true, shotsDir,
  }));
  assert.equal(verified.projectId, veltrixId);
  assert.equal(verified.engineering, 'PASS');
  assert.equal(verified.baseObservationTier, 'tier2_full');
  assert.ok(verified.observationHash);
  const observation = await store.readObservationByHash(veltrixId, verified.observationHash);
  assert.ok(observation?.collectorAttestation);
  const report: { artifactHash: string; visualContractHash: string; controlActivated: boolean; shots: NonNullable<RuntimeObservation['visualShots']> } =
    JSON.parse(await readFile(path.join(shotsDir, 'visual-report.json'), 'utf8'));
  assert.equal(report.artifactHash, verified.artifactHash);
  assert.equal(report.visualContractHash, verified.visualContractHash);
  assert.equal(report.controlActivated, true);
  assert.deepEqual(report.shots, observation.visualShots);
  assert.deepEqual(report.shots.map(({ label }) => label).sort(), shotSpecs.map(([label]) => label).sort());
  const digests = new Set<string>();
  for (const [label, width, height] of shotSpecs) {
    const shot = report.shots.find((item) => item.label === label);
    assert.equal(shot?.file, `${label}.png`);
    const png = await readFile(path.join(shotsDir, shot.file));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(png.toString('ascii', 12, 16), 'IHDR');
    assert.equal(png.readUInt32BE(16), width);
    assert.equal(png.readUInt32BE(20), height);
    assert.equal(sha256Hex(png), shot.sha256);
    digests.add(shot.sha256);
  }
  assert.equal(digests.size, 5);
  assert.deepEqual((await readdir(shotsDir)).sort(), [...shotSpecs.map(([label]) => `${label}.png`), 'visual-report.json'].sort());

  const shotsChecked = shotSpecs.map(([label]) => label);
  const result = await callTool(client, 'kaiwu_visual_review_signoff', {
    projectId: veltrixId, reviewer: 'MCP E2E sandbox fixture', decision: 'approved', shotsChecked,
    notes: 'Automated fixture only. Checked five measured PNG dimensions, hashes and their artifact binding.',
  });
  const signed = ScopedProofWitnessSchema.parse(result.witness);
  const review = result.visualReview as { decision?: string; shotsChecked?: string[] } | undefined;
  assert.ok(review);
  assert.equal(review.decision, 'approved');
  assert.deepEqual(review.shotsChecked, shotsChecked);
  assert.equal(signed.adjudicationTier, 'tier0_readjudicate');
  // MCP calls the approval decision "approved". The signed core Witness represents it as SIGNED_OFF.
  assert.equal(signed.visual, 'SIGNED_OFF');
  assert.equal(signed.artifactHash, verified.artifactHash);
  assert.equal(signed.visualContractHash, verified.visualContractHash);
  assert.equal(signed.observationHash, verified.observationHash);
  assert.equal(result.witnessVerifiedOffline, true);
  const saved = await store.getLatest(veltrixId);
  assert.ok(saved && saved.witness?.witnessId === signed.witnessId);
  const offline = await callTool(client, 'kaiwu_witness_verify', { witness: signed, contract: saved.contract, observation, artifactHash: signed.artifactHash });
  assert.equal(offline.ok, true, JSON.stringify(offline.errors));
  return 'Five distinct Veltrix PNGs matched dimensions and SHA-256. Sandbox-only Tier 0 review persisted, reused observation and verified offline';
}

async function readBaselines() {
  // Both snapshots are mandatory for VG-MCP-08. An unavailable external checkout
  // must not prevent the independent local gates from running.
  const [legacy, templates] = await Promise.allSettled([
    legacyState(),
    Promise.all([talmoId, veltrixId].map(async (id) => sha256Hex(await readFile(path.join(templatesRoot, id, 'template.html'))))),
  ]);
  return { legacy, templates };
}

async function seedPublicFixture(trustRootDir: string) {
  // The published manifest can be verified entirely with the repository's public fixture.
  const published = ScopedProofWitnessSchema.parse(JSON.parse(await readFile(talmoBundle, 'utf8')).witness);
  const pem = await readFile(path.join(repoRoot, 'packages', 'mcp-server', 'tests', 'fixtures', 'template-verifier-public.pem'), 'utf8');
  await mkdir(trustRootDir, { mode: 0o700 });
  await writeFile(path.join(trustRootDir, 'verifier-public.pem'), pem.replaceAll('\r\n', '\n'));
  assert.equal(readTrustRootPublicKey(trustRootDir).keyId, published.witnessAttestation?.keyId);
}

async function main() {
  const runtime = process.env.KAIWU_MCP_RUNTIME ?? 'cpp';
  assert.ok(runtime === 'cpp' || runtime === 'native' || runtime === 'ts', 'KAIWU_MCP_RUNTIME must be cpp, native or ts');
  const nativeBinPath = path.resolve(repoRoot, process.env.KAIWU_EXE_PATH ||
    path.join('cpp', 'bin', process.platform === 'win32' ? 'kaiwu.exe' : 'kaiwu'));
  const useNative = runtime !== 'ts';
  const initial = await readBaselines();
  const scratch = await mkdtemp(path.join(tmpdir(), 'kaiwu-mcp-gate-'));
  const cwd = path.join(scratch, 'stdio');
  const dataDir = path.join(cwd, '.kaiwu-data', 'mcp-store');
  const trustRootDir = path.join(scratch, 'trust-root');
  const temp = path.join(scratch, 'stdio-temp');
  const parentTemp = path.join(scratch, 'client-temp');
  const shotsDir = path.join(scratch, 'shots');
  const profile = { HOME: cwd, USERPROFILE: cwd, APPDATA: cwd, LOCALAPPDATA: cwd };
  const tempVars = ['TEMP', 'TMP', 'TMPDIR'] as const;
  const originalEnv = tempVars.map((name) => process.env[name]);
  const client = new Client({ name: 'kaiwu-v36-mcp-gate', version: KAIWU_VERSION });
  const store = createNodeRevisionStore(dataDir);
  let transport: StdioClientTransport | undefined;
  let browser: Browser | undefined;
  let initialized = false;
  let passed = 0;

  async function gate(number: number, check: () => Promise<string>) {
    const id = `VG-MCP-${String(number).padStart(2, '0')}`;
    try {
      console.log(`[${id}] PASS ${await check()}`);
      passed++;
    } catch (error) {
      console.error(`[${id}] FAIL ${error instanceof Error ? error.stack : String(error)}`);
    }
  }

  try {
    await Promise.all([cwd, temp, parentTemp, shotsDir].map((directory) => mkdir(directory)));
    for (const name of tempVars) process.env[name] = parentTemp;
    const chromePath = resolveLocalChromiumPath();
    async function getBrowser() {
      assert.ok(initialized && chromePath, 'Real Stdio and local Chromium are required');
      return browser ??= await chromium.launch({ executablePath: chromePath, headless: true,
        env: { ...process.env, ...profile },
        args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    }
    function createTransport(trust: string, data: string) {
      if (useNative && !statSync(nativeBinPath, { throwIfNoEntry: false })?.isFile()) {
        throw new Error(`[kaiwu] Native C++20 binary not found at ${nativeBinPath}. Run "pnpm build:cpp" first.`);
      }
      const launch = useNative
        ? { command: nativeBinPath, args: ['mcp', '--standalone', '--legacy'] }
        : { command: process.execPath, args: [path.join(repoRoot, 'packages', 'mcp-server', 'src', 'cli.ts'), 'mcp', '--legacy'] };
      return new StdioClientTransport({
        ...launch, cwd,
        env: {
          ...profile, TEMP: temp, TMP: temp, TMPDIR: temp,
          KAIWU_DATA_DIR: data, ...(!useNative && { TSX_DISABLE_CACHE: '1' }),
          KAIWU_REPO_ROOT: repoRoot, KAIWU_TEMPLATES_ROOT: templatesRoot,
          KAIWU_TRUST_ROOT_DIR: trust, ...(chromePath && { PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: chromePath }),
        }, stderr: 'inherit',
      });
    }
    await gate(1, async () => {
      ensureTrustRoot(trustRootDir);
      transport = createTransport(trustRootDir, dataDir);
      await client.connect(transport, { timeout: 30_000 });
      initialized = true;
      assert.ok(chromePath, 'Local Chromium executable is required');
      return checkTools(client);
    });
    await gate(2, () => checkCatalogs(client));
    await gate(3, async () => {
      const publicRoot = path.join(scratch, 'template-public');
      await seedPublicFixture(publicRoot);
      const reader = new Client({ name: 'kaiwu-v36-public-verify', version: KAIWU_VERSION });
      const input = createTransport(publicRoot, path.join(scratch, 'read-only-projects'));
      try {
        await reader.connect(input, { timeout: 30_000 });
        await checkInspectAndWitness(reader, scratch);
      } finally {
        await reader.close();
        await input.close();
      }
      assert.equal(input.pid, null, 'Template Stdio child is still running');
      assert.deepEqual(await readdir(publicRoot), ['verifier-public.pem']);
      await checkAssumptions(client, store);
      return 'Talmo locks, original signature, tamper rejection and lift checked using only the fixture public key. Assumptions read back in the sandbox';
    });
    await gate(4, async () => checkExports(client, scratch, await getBrowser()));
    await gate(5, async () => checkPatches(client, scratch, dataDir, store, await getBrowser()));
    await gate(6, () => checkVisualSignoff(client, store, shotsDir));
    await gate(7, async () => {
      await checkHostSync(repoRoot, scratch);
      await checkVersionSandbox(scratch);
      const versions = checkVersionConsistency(repoRoot);
      assert.ok(versions.ok, JSON.stringify(versions.mismatches));
      assert.equal(versions.expectedVersion, KAIWU_VERSION);
      const check = runSyncScript(repoRoot, scratch, 'bump-version.ts', ['--check']);
      assert.equal(check.status, 0, check.output);
      return `Host check, dry run, backup, upsert and idempotence proven in sandbox. ${versions.versions.length} repository version markers agree`;
    });
    await gate(8, async () => {
      await client.close();
      const final = await readBaselines();
      const failures: string[] = [];
      for (const key of ['templates', 'legacy'] as const) {
        const before = initial[key], after = final[key];
        if (before.status === 'rejected' || after.status === 'rejected') {
          const errors = [before, after].flatMap(result => result.status === 'rejected' ? [String(result.reason)] : []);
          failures.push(`${key} evidence unavailable or invalid: ${[...new Set(errors)].join('\n')}`);
        } else {
          try { assert.deepEqual(after.value, before.value, `${key} changed during the MCP gate`); }
          catch (error) { failures.push(String(error)); }
        }
      }
      try {
        assert.equal(transport?.pid, null, 'Stdio child is still running');
        assert.ok(initialized, 'Stdio child never initialized');
        const tempEntries = await readdir(temp);
        assert.deepEqual(runtime === 'ts' ? tempEntries.filter((file) => !file.startsWith('tsx-')) : tempEntries,
          [], 'Stdio TEMP leaked files');
      } catch (error) { failures.push(String(error)); }
      if (failures.length) throw new Error(failures.join('\n'));
      return 'Stdio TEMP empty and all three historical baselines plus both original flagship HTML SHA-256 digests unchanged';
    });
  } finally {
    try {
      await client.close();
      await transport?.close();
    } finally {
      try {
        await browser?.close();
      } finally {
        for (const [index, name] of tempVars.entries()) {
          const previous = originalEnv[index];
          if (previous === undefined) delete process.env[name];
          else process.env[name] = previous;
        }
        await rm(scratch, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
      }
    }
  }
  console.log(`MCP gates: ${passed}/8 PASSED`);
  if (passed !== 8) process.exitCode = 1;
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
