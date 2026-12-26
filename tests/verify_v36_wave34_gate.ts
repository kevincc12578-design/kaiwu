import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { statSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import { renderDualStandalone } from '../apps/workbench/server/dual-project-runner.js';
import {
  DEFAULT_TEMPLATE_ROOT, loadTemplateManifestEntries, parseTemplateContract, readTemplateSource,
} from '../apps/workbench/server/v34-templates.js';
import {
  EUContractGraphSchema, RuntimeObservationSchema, ScopedProofWitnessSchema, hashCanonical, sha256Hex,
  type AdjudicatedWitness, type ChangeInputEU, type EUContractGraph,
} from '../packages/core-contracts/src/index.js';
import {
  auditAndScopeStylePatch, createPatchCircuitBreaker, planVerificationTier, recordPatchVerificationAttempt,
} from '../packages/kernel/src/index.js';
import { createWitnessAuthority, createWitnessKernel } from '../packages/mcp-server/src/witness-runtime.js';
import { resolveLocalChromiumPath } from '../packages/verifier/src/index.js';
import {
  buildDualReact, buildDualStandalone, collectArtifactProof, repoRoot, requireEquivalentReplay, requireFullPass, writeStandalone,
  type ArtifactProof,
} from '../scripts/dual-artifact-evidence.js';
import { checkHttpIsolation, type GateEnvironment } from './v36-gate-entrypoints.js';
import { fixtureContract, fixtureHtml } from './v36-gate-fixtures.js';
import { legacyState } from './v36-legacy-evidence.js';
import { checkAssertionTampering, checkDualWorkbenchUi, checkLockedRollback, editFor, veltrixId } from './v36-wave34-workbench.js';

const run = promisify(execFile);
const visualIds = ['V-01', 'V-02', 'V-03'] as const;
const openKpi = 'eu_L2_vx_kpi_primary';
const authorityFor = (environment: GateEnvironment) => createWitnessAuthority(createWitnessKernel(), environment.trustRootDir);

function requireRule(witness: AdjudicatedWitness, ruleId: string, verdict: 'PASS' | 'FAIL' | 'UNKNOWN') {
  const measured = witness.ruleResults.find((rule) => rule.ruleId === ruleId);
  assert.ok(measured, `Missing rule ${ruleId}`);
  assert.equal(measured.verdict, verdict, `${ruleId}: ${measured.detail}`);
  if (verdict === 'FAIL') {
    assert.equal(witness.admission, 'BLOCKED');
    assert.equal(witness.permissions.productionExport, false);
  }
}

async function checkVisualFixtures(environment: GateEnvironment) {
  const authority = authorityFor(environment);
  const app = fixtureContract('wave34-visual');
  app.activeDomains.push('visual');
  const narrative: EUContractGraph = { ...app, primaryBranch: 'NARRATIVE_SITE', activeDomains: ['web', 'visual'] };
  const tallHeader = fixtureHtml().replace('<body>', '<body><header style="height:22vh">Fixture navigation</header>');
  const lowContrast = fixtureHtml().replace('<output id=', '<output style="color:#777;background:#888" id=');
  const clipped = fixtureHtml().replace('<output id=',
    '<output style="height:7px;overflow:hidden;font-size:16px;line-height:20px" id=');
  const zeroControl = fixtureHtml().replace('</output>',
    '</output><button style="width:0;height:0;padding:0;border:0;overflow:hidden">Zero</button>');
  const cases = [
    { contract: app, html: tallHeader, ruleId: 'V-01', verdict: 'FAIL' },
    { contract: narrative, html: tallHeader, ruleId: 'V-01', verdict: 'PASS' },
    { contract: app, html: lowContrast, ruleId: 'V-02', verdict: 'FAIL' },
    { contract: app, html: clipped, ruleId: 'V-03', verdict: 'FAIL' },
    { contract: app, html: zeroControl, ruleId: 'V-03', verdict: 'FAIL' },
  ] as const;
  for (const { contract, html, ruleId, verdict } of cases) {
    const artifact = await writeStandalone(environment.scratch, html, hashCanonical(html));
    const { observation, witness } = await collectArtifactProof(authority, contract, artifact, { executablePath: environment.chromePath });
    requireRule(witness, ruleId, verdict);
    if (html === tallHeader) {
      const measured = observation.visualComposition?.find(({ viewport }) => viewport === '1440x900');
      assert.ok(measured && Math.abs(measured.headerRatio - 0.22) < 0.002);
      if (contract === narrative) {
        assert.equal(witness.engineering, 'PASS');
        assert.equal(witness.permissions.productionExport, true);
      }
    }
    if (html === lowContrast) assert.ok(observation.visualContrast?.violations.some(({ euId }) => euId === 'fixture-result'));
    if (html === clipped) assert.ok(observation.visualComposition?.some(({ clippedTextEuIds }) => clippedTextEuIds.includes('fixture-result')));
    if (html === zeroControl) assert.ok(observation.visualComposition?.some(({ zeroSizeInteractiveCount }) => zeroSizeInteractiveCount > 0));
  }
  const missing = authority.admit({ contract: app, artifactHash: hashCanonical(app), observation: null });
  for (const id of visualIds) requireRule(missing, id, 'UNKNOWN');
  assert.equal(missing.admission, 'BLOCKED');
  return 'Real 22% header failed APP and passed Narrative at the same size. Low contrast, clipping, zero controls and absent evidence blocked';
}

async function checkScopedCss(contract: EUContractGraph, environment: GateEnvironment) {
  const kernel = createWitnessKernel();
  const negative = [
    ':root { color: red; }', '@property --mine { syntax: "<color>"; inherits: false; initial-value: red; }',
    '.vx-card { color: red !important; }', '.vx-card { --vx-accent: red; }',
    '.vx-card { background-image: url(https://external.invalid/image.png); }',
  ];
  for (const css of negative) {
    const outcome = kernel.patch({ baseContract: contract, change: editFor(contract, {
      writeSet: [openKpi], stylePatches: [{ targetEuId: openKpi, css }],
    }) });
    assert.ok(!outcome.ok, css);
    assert.equal(outcome.code, 'STYLE_PATCH_FORBIDDEN', css);
  }
  const targetEuId = 'eu_L1_vx_dashboard';
  const legal = kernel.patch({ baseContract: contract, change: editFor(contract, {
    writeSet: [targetEuId], stylePatches: [{ targetEuId, css: '.vx-card { outline: 2px solid rgb(4, 5, 6); }' }],
  }) });
  assert.ok(legal.ok && legal.scopedPatchCss);
  assert.match(legal.scopedPatchCss, /@layer patch-eu\s*\{\s*@scope\s*\(\[data-eu-id="eu_L1_vx_dashboard"\]\)\s*to\s*\(\[data-eu-mutable="LOCKED"\]\)/);
  assert.equal(auditAndScopeStylePatch({
    contract, targetEuId: 'eu_L2_vx_hero_mrr', css: '.vx-card { color: red; }',
  }).ok, false);
  const artifact = await renderDualStandalone(legal.nextContract, legal.scopedPatchCss);
  assert.match(artifact.html, /@layer\s+reset,\s*tokens,\s*base-layout,\s*patch-eu,\s*locked-eu-guard\s*;/);
  const filename = path.join(environment.scratch, 'scoped-style.html');
  await writeFile(filename, artifact.html);
  const browser = await chromium.launch({ executablePath: environment.chromePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    const external: string[] = [];
    await page.route(/^https?:\/\//i, async (route) => { external.push(route.request().url()); await route.abort(); });
    await page.goto(pathToFileURL(filename).href);
    const outline = (selector: string) => page.locator(selector).first().evaluate((node) => getComputedStyle(node).outlineColor);
    assert.equal(await outline(`[data-eu-id="${openKpi}"] .vx-card`), 'rgb(4, 5, 6)');
    assert.equal(await outline('[data-eu-id="eu_L2_vx_revenue_mix"]'), 'rgb(4, 5, 6)');
    for (const id of ['eu_L2_vx_hero_mrr', 'eu_L2_vx_pipeline']) assert.notEqual(await outline(`[data-eu-id="${id}"]`), 'rgb(4, 5, 6)');
    assert.deepEqual(external, []);
  } finally {
    await browser.close();
  }
  return 'Five forbidden CSS patches and a locked target rejected. Compiled local scope styled the OPEN card and excluded both LOCKED cards';
}

function checkCircuitBreaker(contract: EUContractGraph, draft: AdjudicatedWitness) {
  function runFailures(codes: string[], expected: 'CIRCUIT_BREAKER_REPEATED_SIGNATURE' | 'CIRCUIT_BREAKER_MAX_ROUNDS') {
    let state = createPatchCircuitBreaker({ projectId: contract.projectId, lastPassedContract: contract });
    for (const [index, code] of codes.entries()) {
      const candidate = { ...contract, revision: `wave34-candidate-${index + 1}` };
      const result = recordPatchVerificationAttempt(state, {
        revision: candidate.revision, contract: candidate, witness: draft, extraErrorCodes: [code],
      });
      state = result.nextState;
      if (index < codes.length - 1) {
        assert.equal(result.action, 'CONTINUE_PATCH');
        assert.equal(state.halted, false);
      } else {
        assert.equal(result.action, 'HALT_AND_ROLLBACK');
        assert.equal(state.haltReason, expected);
        assert.deepEqual(result.rollbackContract, contract);
        assert.equal(state.lastPassedRevision, contract.revision);
      }
    }
  }
  runFailures(['LOCKED_GEOMETRY_DRIFT', 'LOCKED_GEOMETRY_DRIFT'], 'CIRCUIT_BREAKER_REPEATED_SIGNATURE');
  runFailures(['CONTRAST', 'CLIPPING', 'COMPOSITION'], 'CIRCUIT_BREAKER_MAX_ROUNDS');
  return 'Same signature halted at 2 and distinct signatures halted at 3. Both recovered the last accepted contract';
}

async function checkTierReuse(environment: GateEnvironment) {
  const kernel = createWitnessKernel();
  const authority = authorityFor(environment);
  const base = fixtureContract('wave34-tier-reuse');
  base.activeDomains.push('visual');
  const isolated = 'fixture-isolated';
  const atomId = 'isolated-ink';
  const makeAtom = (id: string, cssVar: string, value: string) => ({
    ...base.atoms.surface.border!, atomId: id, name: id, cssVar, value, usedBy: [isolated],
  });
  base.nodes[0]!.childrenIds.push(isolated);
  base.nodes.push({
    ...base.nodes[2]!, id: isolated, name: isolated, parentId: base.rootId, level: 'L1', atomRefs: [atomId, 'isolated-shadow', 'isolated-type'],
  });
  base.atoms.surface[atomId] = makeAtom(atomId, '--kw-isolated-ink', '#10163a');
  base.atoms.surface['isolated-shadow'] = makeAtom('isolated-shadow', '--kw-isolated-shadow', '0 0 2px #111');
  base.atoms.typography['isolated-type'] = makeAtom('isolated-type', '--kw-isolated-type', '16px');
  const toHtml = (contract: EUContractGraph) => fixtureHtml().replace('</style>', `
  :root { --kw-isolated-ink: ${contract.atoms.surface[atomId]!.value};
    --kw-isolated-shadow: 0 0 2px #111; --kw-isolated-type: 16px; }
  .isolated { color: var(--kw-isolated-ink); background: #fff; text-shadow: var(--kw-isolated-shadow);
    font-size: var(--kw-isolated-type); }
</style>`).replace('</main>', '<p class="isolated" data-eu-id="fixture-isolated">Isolated text sample</p></main>');
  const build = (contract: EUContractGraph) => {
    const html = toHtml(contract);
    return writeStandalone(environment.scratch, html, hashCanonical(html));
  };
  const options = { executablePath: environment.chromePath };
  const prior = await collectArtifactProof(authority, base, await build(base), options);
  requireFullPass(prior);
  function plan(edit: NonNullable<ChangeInputEU['atomPatches']>[number], isProductionExport = false) {
    const change = editFor(base, { writeSet: [edit.atomId], atomPatches: [edit] });
    const patched = kernel.patch({ baseContract: base, change });
    assert.ok(patched.ok);
    const decision = planVerificationTier({
      baseContract: base, nextContract: patched.nextContract, change, prevObservation: prior.observation, isProductionExport,
    });
    return { decision, contract: patched.nextContract };
  }
  assert.equal(plan({ section: 'typography', atomId: 'isolated-type', value: '17px' }).decision.tier, 'tier2_full');
  assert.equal(plan({ section: 'surface', atomId: 'isolated-shadow', value: '0 0 4px #111' }).decision.tier, 'tier2_full');
  const isolatedEdit = (value: string) => ({ section: 'surface' as const, atomId, value });
  assert.equal(plan(isolatedEdit('#17203a'), true).decision.tier, 'tier2_full');
  let compared = 0;
  for (const [color, visualVerdict] of [['#17203a', 'PASS'], ['#eeeeee', 'FAIL']] as const) {
    const { decision, contract } = plan(isolatedEdit(color));
    assert.equal(decision.tier, 'tier1_partial');
    const candidate = await build(contract);
    const partial = await collectArtifactProof(authority, contract, candidate, {
      ...options, selectedProbes: decision.probesToRun, baseObservation: prior.observation,
    });
    const full = await collectArtifactProof(authority, contract, candidate, options);
    assert.ok(partial.observation.reusedProbes?.length, 'Tier 1 silently ran the full measurement');
    assert.ok(partial.observation.reusedProbes.every((probe) => decision.probesEligibleForReuse.some((eligible) => eligible === probe)));
    assert.deepEqual(partial.witness.reusedProbes, partial.observation.reusedProbes);
    assert.equal(partial.witness.parentObservationHash, prior.observation.observationHash);
    assert.equal(partial.witness.adjudicationTier, 'tier1_partial');
    assert.equal(full.witness.adjudicationTier, 'tier2_full');
    assert.equal(partial.witness.permissions.productionExport, false);
    assert.equal(full.witness.permissions.productionExport, visualVerdict === 'PASS');
    requireRule(partial.witness, 'V-02', visualVerdict);
    requireRule(full.witness, 'V-02', visualVerdict);
    // Compare the complete rule outputs on both the positive and deliberately falsified cases.
    assert.deepEqual(partial.witness.ruleResults, full.witness.ruleResults);
    assert.equal(partial.witness.engineering, full.witness.engineering);
    compared += full.witness.ruleResults.length;
  }
  return `Typography, shadow and production forced Tier 2. ${compared} rule evaluations across two measured color edits agreed, with zero false negatives`;
}

async function checkBenchmark(contract: EUContractGraph, offline: ArtifactProof, html: string) {
  const report = JSON.parse(await readFile(path.join(repoRoot, '.kaiwu-data', 'benchmarks', 'veltrix-dual-bench.json'), 'utf8'));
  assert.equal(report.projectId, veltrixId);
  assert.equal(report.contractRevision, contract.revision);
  assert.deepEqual(report.viewport, { width: 1440, height: 900, deviceScaleFactor: 1 });
  assert.deepEqual(report.measurements.map(({ variant }: { variant: string }) => variant),
    ['legacy-vanilla', 'v36-react-csr', 'v36-react-prerender']);
  const csr = report.measurements[1];
  for (const variants of report.measurements) {
    assert.ok(variants.rawBytes > variants.gzipBytes && variants.gzipBytes > 0);
    assert.ok(variants.firstPaintMs > 0 && variants.firstInteractiveMs >= variants.firstPaintMs);
    assert.ok(variants.flipP95FrameMs > 0 && variants.samples.length === 3);
  }
  assert.equal(csr.artifactHash, offline.artifactHash);
  assert.equal(csr.rawBytes, Buffer.byteLength(html));
  assert.equal(csr.gzipBytes, gzipSync(html).length);
  assert.deepEqual(csr.consoleErrors, []);
  assert.deepEqual(csr.externalRequests, []);
  assert.ok(csr.firstPaintMs <= 2_000 && csr.firstInteractiveMs <= 2_500 && csr.flipP95FrameMs <= 40);
}

async function checkNativeWorkbench(environment: GateEnvironment, executable: string) {
  const child = spawn(executable, ['workbench', '--control-port', '0', '--preview-port', '0'], {
    cwd: environment.repoRoot,
    env: {
      ...process.env,
      KAIWU_REPO_ROOT: environment.repoRoot,
      KAIWU_TEMPLATES_ROOT: DEFAULT_TEMPLATE_ROOT,
      KAIWU_DATA_DIR: path.join(environment.scratch, 'native-workbench-store'),
      KAIWU_TRUST_ROOT_DIR: environment.trustRootDir,
      PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: environment.chromePath,
    },
    stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true,
  });
  const closed = new Promise<void>((resolve) => child.once('close', () => resolve()));
  const close = async () => {
    child.kill();
    await closed;
  };
  const output = createInterface({ input: child.stdout });
  try {
    const { controlUrl, previewOrigin } = await new Promise<{ controlUrl: string; previewOrigin: string }>((resolve, reject) => {
      let controlUrl: string | undefined;
      let previewOrigin: string | undefined;
      const timeout = setTimeout(() => reject(new Error('Native Workbench did not announce both origins within 30 seconds')), 30_000);
      child.once('error', reject);
      child.once('close', (code, signal) => {
        clearTimeout(timeout);
        reject(new Error(`Native Workbench exited during startup (${code ?? signal})`));
      });
      output.on('line', (line) => {
        const match = /^\[kaiwu-workbench\] (Control Server|Preview Origin): (http:\/\/127\.0\.0\.1:\d+)$/.exec(line);
        if (!match) return;
        if (match[1] === 'Control Server') controlUrl = match[2];
        else previewOrigin = match[2];
        if (controlUrl && previewOrigin) {
          clearTimeout(timeout);
          resolve({ controlUrl, previewOrigin });
        }
      });
    });
    const browser = await chromium.launch({ executablePath: environment.chromePath, headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const response = await page.goto(controlUrl);
      assert.equal(response?.status(), 200, 'Built Workbench UI is required');
      const sessionToken = await page.locator('meta[name="kaiwu-session"]').getAttribute('content');
      assert.ok(sessionToken);
      const isolation = await checkHttpIsolation({ controlUrl, previewOrigin, sessionToken, close });
      const previewPath = `/preview/${veltrixId}`;
      const [preview] = await Promise.all([
        page.waitForResponse((response) => {
          const url = new URL(response.url());
          return url.origin === previewOrigin && url.pathname === previewPath;
        }),
        page.getByRole('combobox', { name: '切换项目契约' }).selectOption(veltrixId),
      ]);
      assert.equal(preview.status(), 200);
      assert.match(await preview.headerValue('x-kaiwu-artifact-hash') ?? '', /^sha256:[0-9a-f]{64}$/);
      assert.ok(await preview.headerValue('x-kaiwu-revision'));
      await page.locator(`iframe[src*="${previewPath}"]`).contentFrame()
        .locator('[data-eu-id="eu_L2_vx_hero_mrr"]').waitFor({ state: 'visible' });
      return `Native Workbench rendered the selected Veltrix preview. ${isolation}`;
    } finally {
      await browser.close();
    }
  } finally {
    output.close();
    await close();
  }
}

async function main() {
  const runtime = process.env.KAIWU_WORKBENCH_RUNTIME ?? 'cpp';
  assert.ok(runtime === 'cpp' || runtime === 'native' || runtime === 'ts', 'KAIWU_WORKBENCH_RUNTIME must be cpp, native or ts');
  const nativeBinPath = path.join(repoRoot, 'cpp', 'bin', process.platform === 'win32' ? 'kaiwu.exe' : 'kaiwu');
  if (runtime !== 'ts' && !statSync(nativeBinPath, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`[kaiwu] Native C++20 binary not found at ${nativeBinPath}. Run "pnpm build:cpp" first.`);
  }
  const initial = await legacyState().then((snapshot) => ({ snapshot }), (error: unknown) => ({ error }));
  const results = new Map<string, boolean>();
  async function gate(number: number, check: () => string | Promise<string>) {
    const id = `VG-W34-${String(number).padStart(2, '0')}`;
    try {
      const description = await check();
      results.set(id, true);
      console.log(`[${id}] PASS ${description}`);
    } catch (error) {
      results.set(id, false);
      console.error(`[${id}] FAIL ${error instanceof Error ? error.stack : String(error)}`);
    }
  }
  const scratch = await mkdtemp(path.join(tmpdir(), 'kaiwu-wave34-gate-'));
  try {
    const chromePath = resolveLocalChromiumPath();
    assert.ok(chromePath, 'Local Chromium executable is required');
    const environment = { repoRoot, scratch, chromePath, trustRootDir: path.join(scratch, 'trust-root') };
    const kernel = createWitnessKernel();
    const authority = createWitnessAuthority(kernel, environment.trustRootDir);
    const manifest = loadTemplateManifestEntries();
    const entry = manifest.find(({ projectId }) => projectId === veltrixId);
    assert.equal(entry?.format, 'v36-dual');
    const contract = parseTemplateContract(entry, readTemplateSource(entry).contractJson);
    const options = { executablePath: chromePath };
    let standalone: ReturnType<typeof buildDualStandalone> | undefined;
    let react: ReturnType<typeof buildDualReact> | undefined;
    let offlineProof: Promise<ArtifactProof> | undefined;
    const standaloneArtifact = () => standalone ??= buildDualStandalone(contract, scratch);
    const reactArtifact = () => react ??= buildDualReact(contract, scratch);
    const baselineProof = async () => offlineProof ??= collectArtifactProof(authority, contract, await standaloneArtifact(), options);

    await gate(2, () => checkVisualFixtures(environment));
    await gate(3, async () => {
      const fixture = path.join(repoRoot, 'tests', 'v36-visual-policy-fixture.ts');
      const result = await run(process.execPath, ['--import', 'tsx', fixture, repoRoot, scratch, chromePath, environment.trustRootDir], {
        cwd: repoRoot, timeout: 240_000, maxBuffer: 4 * 1024 * 1024, windowsHide: true,
      });
      return result.stdout.trim();
    });
    await gate(4, () => checkLockedRollback(environment));
    await gate(5, () => checkAssertionTampering(environment));
    await gate(6, () => checkScopedCss(contract, environment));
    await gate(7, () => checkCircuitBreaker(contract, authority.admit({
      contract, artifactHash: hashCanonical(contract), observation: null,
    })));
    await gate(8, async () => {
      const baseline = await baselineProof();
      requireFullPass(baseline);
      const original = await standaloneArtifact();
      const html = await readFile(path.join(original.artifactDir, 'index.html'), 'utf8');
      const changed = html.replace('</body>', '<p>New artifact content</p></body>');
      assert.notEqual(changed, html);
      const artifactHash = hashCanonical({ target: 'single-file-html', html: changed });
      const changedArtifact = authority.verify({ ...baseline, contract, artifactHash });
      assert.equal(changedArtifact.ok, false);
      assert.ok(changedArtifact.errors.some(({ code }) => code === 'ARTIFACT_HASH_MISMATCH'));
      const next = structuredClone(contract);
      next.nodes.find(({ id }) => id === openKpi)!.name += ' · changed';
      EUContractGraphSchema.parse(next);
      const changedGraph = authority.verify({ ...baseline, contract: next });
      assert.equal(changedGraph.ok, false);
      assert.ok(changedGraph.errors.some(({ code }) => code === 'VISUAL_CONTRACT_HASH_MISMATCH'));
      return 'A genuine prior witness rejected after both a byte-level artifact edit and a same-revision visual graph change';
    });
    await gate(9, async () => {
      const offline = await baselineProof();
      const compiled = await collectArtifactProof(authority, contract, await reactArtifact(), options);
      requireEquivalentReplay(contract, offline, compiled);
      const html = await readFile(path.join((await standaloneArtifact()).artifactDir, 'index.html'), 'utf8');
      assert.match(html, /data:font\/woff2/);
      assert.doesNotMatch(html, /(?:src|href)\s*=\s*["']\s*(?:https?:)?\/\//i);
      await checkBenchmark(contract, offline, html);
      return 'Independent tsc/Vite and inline HTML produced equivalent signed Tier 2 replays offline, and CSR matched the measured benchmark report';
    });
    await gate(10, () => checkTierReuse(environment));
    await gate(11, async () => {
      assert.equal(entry.witnessFile, 'witness.json');
      const manifestAuthority = createWitnessAuthority(kernel);
      const bundle = JSON.parse(await readFile(path.join(DEFAULT_TEMPLATE_ROOT, entry.projectId, entry.witnessFile), 'utf8'));
      assert.deepEqual(EUContractGraphSchema.parse(bundle.contract), contract);
      for (const [proof, artifact] of [[bundle, await standaloneArtifact()], [bundle.react, await reactArtifact()]] as const) {
        assert.equal(proof.artifactHash, artifact.artifactHash, 'Manifest proof belongs to different artifact bytes');
        const witness = ScopedProofWitnessSchema.parse(proof.witness);
        const observation = RuntimeObservationSchema.parse(proof.observation);
        requireFullPass({ witness, observation, artifactHash: artifact.artifactHash });
        const signed = manifestAuthority.verify({ witness, observation, contract, artifactHash: artifact.artifactHash });
        assert.equal(signed.ok, true, JSON.stringify(signed.errors));
      }
      requireEquivalentReplay(contract, bundle, bundle.react);
      const archiveRoot = path.join(repoRoot, '.kaiwu-data', 'visual-review', veltrixId);
      await mkdir(archiveRoot, { recursive: true });
      const shotsDir = await mkdtemp(path.join(archiveRoot, 'wave34-'));
      const measured = await collectArtifactProof(authority, contract, await standaloneArtifact(), { ...options, shotsDir });
      requireFullPass(measured);
      const report = JSON.parse(await readFile(path.join(shotsDir, 'visual-report.json'), 'utf8'));
      assert.equal(report.artifactHash, measured.artifactHash);
      assert.equal(report.visualContractHash, measured.witness.visualContractHash);
      assert.equal(report.controlActivated, true);
      assert.deepEqual(report.shots, measured.observation.visualShots);
      const expected = [
        ['1440_default', 1440, 900], ['1440_interactive', 1440, 900], ['1440_alt_theme', 1440, 900],
        ['768_tablet', 768, 1024], ['390_mobile', 390, 844],
      ] as const;
      assert.equal(report.shots.length, expected.length);
      const digests = new Set<string>();
      for (const [label, width, height] of expected) {
        const shot = measured.observation.visualShots?.find((item) => item.label === label);
        assert.equal(shot?.file, `${label}.png`);
        const png = await readFile(path.join(shotsDir, shot.file));
        assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
        assert.equal(png.readUInt32BE(16), width);
        assert.equal(png.readUInt32BE(20), height);
        assert.equal(sha256Hex(png), shot.sha256);
        digests.add(shot.sha256);
      }
      assert.equal(digests.size, expected.length);
      return `Both manifest proofs verified against rebuilt artifacts. Five hashed PNGs and visual-report.json archived at ${shotsDir}`;
    });
    await gate(12, async () => {
      const historical = await checkDualWorkbenchUi(environment);
      if (runtime === 'ts') return historical;
      return `${historical}. ${await checkNativeWorkbench(environment, nativeBinPath)}`;
    });
    await gate(1, async () => {
      if ('error' in initial) throw initial.error;
      assert.equal(initial.snapshot.v33.head, '2557835e013e898bf61414165bb83e0811e214d7');
      assert.equal(initial.snapshot.v35.head, 'bfc3736d81f9789cb39a87677e463c75b5a38828');
      assert.equal(initial.snapshot.v35.status, '?? docs/KAIWU_V36_KICKOFF.md\0');
      assert.equal(initial.snapshot.scrolltide, '18dbcd1f3cdd02649ab7cc9efc2b989e1a8d91eec951aa1b8a21cda6df1e43d4');
      assert.deepEqual(await legacyState(), initial.snapshot);
      assert.equal(kernel.assertIntegrity().totalRules, 24);
      const visual = kernel.getRegisteredDomains().find(({ id }) => id === 'visual');
      assert.deepEqual(visual?.rules.map(({ ruleId }) => ruleId).sort(), [...visualIds]);
      const motion = kernel.getRegisteredDomains().find(({ id }) => id === 'motion');
      assert.deepEqual(motion?.rules.map(({ ruleId }) => ruleId).sort(), ['M-01', 'M-02', 'M-03', 'M-04']);
      assert.equal(manifest.length, 31);
      const dual = manifest.filter(({ format }) => format === 'v36-dual');
      const legacy = manifest.filter(({ format }) => format === 'legacy-html');
      assert.ok(dual.length >= 1);
      assert.equal(dual.length + legacy.length, 31);
      assert.ok(legacy.every(({ format, witnessFile }) => format === 'legacy-html' && witnessFile === null));
      return `All three legacy baselines intact. Twenty-four rules registered, including V-01/02/03 and M-01..04, and ${legacy.length} legacy manifests`;
    });
  } finally {
    await rm(scratch, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
  }
  const passed = [...results.values()].filter(Boolean).length;
  console.log(`Wave 3-4 gates: ${passed}/12 PASSED`);
  if (passed !== 12 || results.size !== 12) process.exitCode = 1;
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
