import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Browser, Page } from 'playwright-core';
import {
  createRealWorkbenchBackend, startWorkbenchServers, type ProjectListItem, type RunningWorkbench,
} from '../apps/workbench/server/index.js';
import { renderDualStandalone } from '../apps/workbench/server/dual-project-runner.js';
import {
  DEFAULT_TEMPLATE_ROOT, getTemplateManifestEntry, loadTemplateManifestEntries, parseTemplateContract, readTemplateSource,
} from '../apps/workbench/server/v34-templates.js';
import {
  computeVisualContractHash, EUContractGraphSchema, hashCanonical, KAIWU_VERSION, RuntimeObservationSchema, ScopedProofWitnessSchema,
  SESSION_HEADER_NAME, sha256Hex, type EUContractGraph,
} from '../packages/core-contracts/src/index.js';
import { injectInlineFonts } from '../packages/fonts/src/index.js';
import { createWitnessAuthority, createWitnessKernel } from '../packages/mcp-server/src/witness-runtime.js';
import { createVerifierRunner } from '../packages/verifier/src/index.js';
import { waitForFrames } from '../packages/verifier/src/interactions.js';
import { buildDualStandalone, collectArtifactProof, requireEquivalentReplay, type ArtifactInput } from '../scripts/dual-artifact-evidence.js';
import { flagshipProbes, measureFlagshipFlip } from '../scripts/dual-export-probes.js';
import { assertTemplateAgnostic, compilerTemplateIdentifiers, engineTemplateIdentifiers } from '../scripts/template-agnostic.js';
import { assertInternalResources, withArtifactPage, withLocalPage } from './v36-phase2-browser.js';
import type { GateEnvironment } from './v36-gate-entrypoints.js';
import { editFor } from './v36-wave34-workbench.js';

const veltrixId = 'flagship-veltrix-revenue';
const talmoId = 'flagship-talmo-studio';
export const flagshipIds = [veltrixId, talmoId] as const;
const talmoStage = 'eu_L1_tm_stage';
const talmoBoard = 'eu_L2_tm_planner_board';
const talmoLocks = ['eu_L2_tm_kpi_strip', 'eu_L2_tm_next_up'];
const selector = (id: string) => `[data-eu-id="${id}"]`;

type BuildReact = (contract: EUContractGraph) => Promise<ArtifactInput>;

function flagship(id: string) {
  const entry = getTemplateManifestEntry(id);
  assert.equal(entry?.format, 'v36-dual', `${id} is not a dual artifact template`);
  return { entry, contract: parseTemplateContract(entry, readTemplateSource(entry).contractJson) };
}

function createBackend(environment: GateEnvironment, name: string) {
  const verifier = createVerifierRunner();
  return createRealWorkbenchBackend({
    dataDir: path.join(environment.scratch, name), trustRootDir: environment.trustRootDir,
    verifier: { ...verifier, runIsolated(input) {
      return verifier.runIsolated({ ...input, executablePath: environment.chromePath, timeoutMs: 90_000 });
    } },
  });
}

function callControl(running: RunningWorkbench, route: string, body?: unknown) {
  return fetch(`${running.controlUrl}/api/v1${route}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { [SESSION_HEADER_NAME]: running.sessionToken, origin: running.controlUrl, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function readToken(page: Page, property: string) {
  return page.locator('html').evaluate((root, key) => getComputedStyle(root).getPropertyValue(key).trim(), property);
}

async function waitForFiniteMotion(page: Page) {
  await waitForFrames(page, 3);
  await page.waitForFunction(() => !document.getAnimations().some((animation) => (animation.pending || animation.playState === 'running') &&
    Number.isFinite(animation.effect?.getComputedTiming().activeDuration)), undefined, { timeout: 2_000 });
}

export async function checkSharedEngines(environment: GateEnvironment, browser: Browser) {
  await assertTemplateAgnostic(environment.repoRoot, ['packages/theme-engine/src', 'packages/layout-engine/src'], engineTemplateIdentifiers);
  const running = await startWorkbenchServers({ controlPort: 0, previewPort: 0, deps: createBackend(environment, 'phase2-engine-store') });
  try {
    const ports = [running.controlUrl, running.previewOrigin].map((url) => Number(new URL(url).port));
    assert.equal(new Set(ports).size, 2);
    assert.ok(ports.every((port) => port > 0 && ![4360, 4361].includes(port)));
    const response = await fetch(`${running.controlUrl}/api/v1/health`);
    assert.equal(response.status, 200);
    const { data: health } = await response.json();
    assert.equal(health.version, KAIWU_VERSION);
    assert.equal(health.registeredRules, 20);
    assert.ok(Number.isInteger(health.registryCount) && health.registryCount >= 20);
    const projectsResponse = await callControl(running, '/projects');
    assert.equal(projectsResponse.status, 200);
    const { data: { projects } } = await projectsResponse.json() as { data: { projects: ProjectListItem[] } };
    assert.equal(projects.length, 31);
    const formats = ({ projectId, format }: Pick<ProjectListItem, 'projectId' | 'format'>) => `${projectId}:${format}`;
    assert.deepEqual(projects.map(formats).sort(), loadTemplateManifestEntries().map(formats).sort());
    const dual = projects.filter(({ format }) => format === 'v36-dual');
    assert.ok(dual.length >= 2);
    for (const id of flagshipIds) assert.ok(dual.some(({ projectId }) => projectId === id), id);

    for (const [id, property, palette, initialMode] of [
      [veltrixId, '--vx-accent', 'glacier', 'dark'], [talmoId, '--tm-accent', 'blueprint-cobalt', 'light'],
    ] as const) {
      const url = `${running.previewOrigin}/preview/${id}`;
      await withLocalPage(browser, url, async (page, open) => {
        const preview = await open();
        const csp = (preview?.headers()['content-security-policy'] ?? '').split(';').map((part) => part.trim());
        assert.ok(csp.includes("default-src 'self' 'unsafe-inline' blob: data:"));
        assert.ok(csp.includes("connect-src 'none'") && csp.includes(`frame-ancestors ${running.controlUrl}`));
        await page.locator(flagshipProbes[id]!.anchor).waitFor({ state: 'visible' });
        const registration = await page.evaluate((name) => {
          const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]);
          while (rules.length) {
            const rule = rules.shift()!;
            if (rule instanceof CSSPropertyRule && rule.name === name) return { syntax: rule.syntax, inherits: rule.inherits };
            if (rule instanceof CSSGroupingRule) rules.push(...rule.cssRules);
          }
          return null;
        }, property);
        assert.equal(registration?.syntax, '<color>', `${id} missing registered color token ${property}`);
        assert.equal(await page.locator('html').getAttribute('data-theme'), initialMode);
        const initialToken = await readToken(page, property);
        assert.ok(initialToken);

        await flagshipProbes[id]!.prepareFlip?.(page);
        await page.locator(`button[data-palette-choice="${palette}"]`).click();
        assert.equal(await page.locator('html').getAttribute('data-palette'), palette);
        await waitForFiniteMotion(page);
        assert.notEqual(await readToken(page, property), initialToken, `${id} palette did not change the computed color`);
        assert.ok((await measureFlagshipFlip(page, id)).length >= 3);

        const alternate = initialMode === 'dark' ? 'light' : 'dark';
        if (id === talmoId) {
          await flagshipProbes[id]!.interact(page);
        } else {
          // This dashboard receives the mode from the real Workbench preview request.
          await open(`${url}?mode=${alternate}`);
          await page.locator(flagshipProbes[id]!.anchor).waitFor({ state: 'visible' });
        }
        assert.equal(await page.locator('html').getAttribute('data-theme'), alternate);
        assert.equal(await page.locator('html').evaluate((root) => getComputedStyle(root).colorScheme), alternate);
      }, { reducedMotion: 'no-preference' });
    }
  } finally {
    await running.close();
  }
  return 'Both real HTTP previews passed CSP and used registered color tokens, selectable palettes, alternate modes and measured WAAPI layout transitions';
}

export async function checkStandaloneScaffolds(environment: GateEnvironment, build: BuildReact) {
  await assertTemplateAgnostic(environment.repoRoot, ['packages/compiler/src'], compilerTemplateIdentifiers);
  for (const id of flagshipIds) {
    const { contract } = flagship(id);
    const { sourceDir, artifactDir } = await build(contract);
    assert.ok(sourceDir);
    const fromRepo = path.relative(environment.repoRoot, sourceDir);
    assert.ok(path.isAbsolute(fromRepo) || fromRepo.startsWith(`..${path.sep}`), `${id} scaffold was built inside the monorepo`);
    const source = path.join(sourceDir, 'src');
    const files = await readdir(source, { recursive: true, withFileTypes: true });
    for (const engine of ['theme-engine', 'layout-engine']) {
      assert.ok((await readFile(path.join(source, 'engines', `${engine}.ts`), 'utf8')).trim(), `${id} missing ${engine}`);
    }
    for (const file of files.filter((entry) => entry.isFile())) {
      const absolute = path.join(file.parentPath, file.name);
      assert.doesNotMatch(await readFile(absolute, 'utf8'), /\bfrom\s*['"]@kaiwu\//, absolute);
    }
    assert.match(await readFile(path.join(artifactDir, 'index.html'), 'utf8'), /<script[^>]+type="module"/);
  }
  return 'Compiler source is template-neutral and both detached scaffolds passed tsc --noEmit and Vite build with local engine sources and zero @kaiwu imports';
}

function nearestRank(values: number[], rank: number) {
  assert.ok(values.length && values.every((value) => Number.isFinite(value) && value > 0));
  return Number([...values].sort((a, b) => a - b)[Math.ceil(values.length * rank) - 1]!.toFixed(2));
}

interface BenchSample {
  firstPaintMs: number;
  firstInteractiveMs: number;
  flipSupported: boolean;
  flipFramesMs: number[];
  consoleErrors: string[];
  externalRequests: string[];
}

export async function checkBenchmark(environment: GateEnvironment, id: string, chromiumVersion?: string) {
  const { contract } = flagship(id);
  const probe = flagshipProbes[id]!;
  const report = JSON.parse(await readFile(path.join(environment.repoRoot, '.kaiwu-data/benchmarks', probe.reportFile), 'utf8'));
  assert.equal(report.projectId, id);
  assert.equal(report.contractRevision, contract.revision);
  assert.match(report.chromiumVersion, /^\d+(?:\.\d+){3}$/);
  if (chromiumVersion !== undefined) assert.equal(report.chromiumVersion, chromiumVersion);
  assert.equal(new Date(report.recordedAt).toISOString(), report.recordedAt);
  assert.deepEqual(report.viewport, { width: 1440, height: 900, deviceScaleFactor: 1 });
  assert.deepEqual(report.budget, { firstPaintMs: 2_000, firstInteractiveMs: 2_500, flipP95FrameMs: 40 });
  const legacy = (await injectInlineFonts(await readFile(path.join(DEFAULT_TEMPLATE_ROOT, id, 'template.html'), 'utf8'))).html;
  const expected = [
    ['legacy-vanilla', { html: legacy, artifactHash: hashCanonical(legacy) }],
    ['v36-react-csr', await renderDualStandalone(contract, undefined, 'csr')],
    ['v36-react-prerender', await renderDualStandalone(contract, undefined, 'prerender')],
  ] as const;
  assert.equal(report.measurements.length, expected.length);
  for (const [index, [variant, { html, artifactHash }]] of expected.entries()) {
    const run = report.measurements[index];
    const description = `${id} ${variant}`;
    assert.equal(run.variant, variant, description);
    assert.equal(run.artifactHash, artifactHash, description);
    assert.equal(run.rawBytes, Buffer.byteLength(html), description);
    assert.equal(run.gzipBytes, gzipSync(html).length, description);
    assert.ok(run.rawBytes > run.gzipBytes && run.gzipBytes > 0, description);
    assert.deepEqual(run.consoleErrors, [], description);
    assert.deepEqual(run.externalRequests, [], description);
    const samples: BenchSample[] = run.samples;
    assert.equal(samples.length, 3, description);
    const flipSupported = variant !== 'legacy-vanilla' || probe.legacyFlip;
    assert.equal(run.flipSupported, flipSupported, description);
    for (const sample of samples) {
      assert.equal(sample.flipSupported, flipSupported, description);
      assert.ok(sample.firstInteractiveMs >= sample.firstPaintMs && sample.firstPaintMs > 0, description);
      assert.deepEqual(sample.consoleErrors, [], description);
      assert.deepEqual(sample.externalRequests, [], description);
      assert.ok(flipSupported ? sample.flipFramesMs.length >= 3 : sample.flipFramesMs.length === 0, description);
    }
    assert.equal(run.firstPaintMs, nearestRank(samples.map(({ firstPaintMs }) => firstPaintMs), 0.5), description);
    assert.equal(run.firstInteractiveMs, nearestRank(samples.map(({ firstInteractiveMs }) => firstInteractiveMs), 0.5), description);
    assert.equal(run.flipP95FrameMs, flipSupported ? nearestRank(samples.flatMap(({ flipFramesMs }) => flipFramesMs), 0.95) : null, description);
    assert.ok(run.firstPaintMs <= 2_000 && run.firstInteractiveMs <= 2_500 && (!flipSupported || run.flipP95FrameMs <= 40), description);
  }
  return report.benchmarkRunId as string | undefined;
}

async function replayScheduleEdit(browser: Browser, artifact: ArtifactInput) {
  return withArtifactPage(browser, artifact.artifactDir, async (page, open) => {
    await open();
    const tasks = page.locator(`${selector(talmoBoard)} button[data-session-id][data-start]`).filter({ visible: true });
    await tasks.first().waitFor();
    assert.equal(await page.locator('[data-eu-id]').count(), 14);
    assert.deepEqual(await page.locator('[data-eu-mutable="LOCKED"]').evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute('data-eu-id')).sort()), talmoLocks);
    const original = await tasks.evaluateAll((items) => items.map((task) => [task.getAttribute('data-session-id'), task.getAttribute('data-start')]));
    for (const task of (await tasks.all()).slice(0, 8)) {
      const id = await task.getAttribute('data-session-id');
      const before = await task.getAttribute('data-start');
      assert.ok(id && before && /^\d\d:\d\d$/.test(before));
      await task.press('ArrowRight');
      await waitForFrames(page, 3);
      const after = await task.getAttribute('data-start');
      if (after === before) continue;
      assert.ok(after && /^\d\d:\d\d$/.test(after));
      const [h1, m1] = before.split(':').map(Number);
      const [h2, m2] = after.split(':').map(Number);
      assert.equal((h2! - h1!) * 60 + m2! - m1!, 15);
      const undo = page.getByRole('button', { name: 'Undo', exact: true }).filter({ visible: true }).last();
      await undo.click();
      assert.deepEqual(await tasks.evaluateAll((items) => items.map((node) => [node.getAttribute('data-session-id'), node.getAttribute('data-start')])), original);
      return { id, before, after };
    }
    assert.fail('No Talmo task accepted a 15-minute keyboard move');
  });
}

export async function checkTalmoProofs(environment: GateEnvironment, browser: Browser, build: BuildReact) {
  const { entry, contract } = flagship(talmoId);
  const policyId = entry.tier === 'chief_flagship' ? 'flagship_strict_v36' : 'standard_v36';
  const offline = await buildDualStandalone(contract, environment.scratch);
  const react = await build(contract);
  const html = await readFile(path.join(offline.artifactDir, 'index.html'), 'utf8');
  assert.match(html, /data:font\/woff2;base64,/);
  assertInternalResources(html);
  const kernel = createWitnessKernel();
  const authority = createWitnessAuthority(kernel, environment.trustRootDir);
  const options = { executablePath: environment.chromePath, policyId } as const;
  const offlineProof = await collectArtifactProof(authority, contract, offline, options);
  const reactProof = await collectArtifactProof(authority, contract, react, options);
  requireEquivalentReplay(contract, offlineProof, reactProof);
  const planIds = contract.edges.filter((edge) => edge.replayPlan?.steps.length).map(({ edgeId }) => edgeId);
  for (const expected of ['edge-tm-switch-view', 'edge-tm-filter-board', 'edge-tm-dialog-open', 'edge-tm-dialog-focus']) {
    assert.ok(planIds.includes(expected), `Missing Talmo causal replay ${expected}`);
  }
  assert.deepEqual(await replayScheduleEdit(browser, offline), await replayScheduleEdit(browser, react));

  assert.equal(entry.witnessFile, 'witness.json');
  const published = JSON.parse(await readFile(path.join(DEFAULT_TEMPLATE_ROOT, talmoId, entry.witnessFile), 'utf8'));
  assert.deepEqual(EUContractGraphSchema.parse(published.contract), contract);
  const manifestAuthority = createWitnessAuthority(kernel);
  for (const [data, artifact] of [[published, offline], [published.react, react]] as const) {
    const witness = ScopedProofWitnessSchema.parse(data.witness);
    const observation = RuntimeObservationSchema.parse(data.observation);
    assert.equal(data.artifactHash, artifact.artifactHash, 'Witness is stale for the rebuilt artifact');
    assert.equal(witness.summary.passed, 12);
    assert.equal(witness.summary.totalActive - witness.summary.notApplicable, 12);
    const verified = manifestAuthority.verify({ witness, observation, contract, artifactHash: artifact.artifactHash, expectedPolicyId: policyId });
    assert.equal(verified.ok, true, JSON.stringify(verified.errors));
  }
  requireEquivalentReplay(contract, published, published.react);
  for (const id of flagshipIds) await checkBenchmark(environment, id);
  return 'Talmo React and offline HTML replay matched, including a real task move and undo. Both Ed25519 proofs and every benchmark variant matched rebuilt bytes';
}

export async function checkTalmoPatchLocks(environment: GateEnvironment, browser: Browser) {
  const { contract } = flagship(talmoId);
  assert.equal(contract.nodes.find(({ id }) => id === talmoStage)?.mutable, 'OPEN');
  for (const id of talmoLocks) assert.equal(contract.nodes.find((node) => node.id === id)?.mutable, 'LOCKED');
  const store = 'phase2-talmo-locks';
  const deps = createBackend(environment, store);
  const running = await startWorkbenchServers({ controlPort: 0, previewPort: 0, deps });
  const endpoint = `/projects/${talmoId}`;
  const previewUrl = `${running.previewOrigin}/preview/${talmoId}`;
  try {
    const marker = 'rgb(4, 5, 6)';
    const patched = await callControl(running, `${endpoint}/patch`, editFor(contract, {
      writeSet: [talmoStage], stylePatches: [{ targetEuId: talmoStage, css: '[data-eu-id], button { outline: 2px solid rgb(4, 5, 6); }' }],
    }));
    const accepted = await patched.json();
    assert.equal(patched.status, 200, JSON.stringify(accepted.error));
    const revision = EUContractGraphSchema.parse(accepted.data.contract);
    assert.notEqual(revision.revision, contract.revision);
    await withLocalPage(browser, previewUrl, async (page, open) => {
      const response = await open();
      const html = await response!.text();
      assert.match(html, /@scope\s*\(\[data-eu-id="eu_L1_tm_stage"\]\)\s*to\s*\(\[data-eu-mutable="LOCKED"\]\)/);
      const outline = (target: string) => page.locator(target).evaluate((node) => getComputedStyle(node).outlineColor);
      assert.equal(await outline(selector(talmoBoard)), marker, 'Patch never affected the open board');
      for (const id of talmoLocks) {
        const lock = page.locator(selector(id));
        assert.equal(await lock.getAttribute('data-eu-mutable'), 'LOCKED');
        assert.notEqual(await outline(selector(id)), marker, `Scoped patch crossed the ${id} boundary`);
        const outlines = await lock.locator('button').evaluateAll((buttons) => buttons.map((button) => getComputedStyle(button).outlineColor));
        assert.ok(outlines.every((color) => color !== marker), `Scoped patch crossed into ${id} descendants`);
      }
    });

    const verified = await callControl(running, `${endpoint}/verify`, { forceRebuild: true });
    const proof = await verified.json();
    assert.equal(verified.status, 200, JSON.stringify(proof.error));
    assert.equal(proof.data.witnessVerifiedOffline, true);
    assert.equal(proof.data.witness.engineering, 'PASS');
    const baselineHash = (await fetch(previewUrl, { method: 'HEAD' })).headers.get('x-kaiwu-artifact-hash');
    assert.ok(baselineHash);
    const rejected = await callControl(running, `${endpoint}/patch`, editFor(revision, {
      writeSet: [talmoStage], stylePatches: [{ targetEuId: talmoStage, css: ':scope { margin-block-start: 140px; }' }],
    }));
    const failure = await rejected.json();
    assert.equal(rejected.status, 422, JSON.stringify(failure));
    assert.equal(failure.error.code, 'LOCKED_GEOMETRY_DRIFT');
    assert.ok(failure.error.details.drifts.some(({ code, euId, deltaPx }: { code: string; euId: string; deltaPx: number }) =>
      code === 'LOCKED_RECT_DRIFT' && talmoLocks.includes(euId) && deltaPx > 0.5));
    const persisted = await createBackend(environment, store).getProject(talmoId);
    assert.deepEqual(persisted?.contract, revision);
    assert.equal(persisted?.latestWitness?.witnessId, proof.data.witness.witnessId);
    assert.equal((await fetch(previewUrl, { method: 'HEAD' })).headers.get('x-kaiwu-artifact-hash'), baselineHash);
  } finally {
    await running.close();
  }
  return 'Real HTTP accepted a scoped Talmo patch, excluded both locked cards and rejected geometry drift with 422 while preserving the revision and witness';
}

const shotSpecs = [
  ['1440_default', 1440, 900], ['1440_interactive', 1440, 900], ['1440_alt_theme', 1440, 900],
  ['768_tablet', 768, 1024], ['390_mobile', 390, 844],
] as const;

export async function checkFlagshipScreenshots(environment: GateEnvironment, browser: Browser) {
  const directories: string[] = [];
  for (const id of flagshipIds) {
    const { contract } = flagship(id);
    const artifact = await buildDualStandalone(contract, environment.scratch);
    const images = await withArtifactPage(browser, artifact.artifactDir, async (page, open) => {
      const captures = [];
      const initialMode = id === veltrixId ? 'dark' : 'light';
      for (const [label, width, height] of shotSpecs) {
        await page.setViewportSize({ width, height });
        await open();
        await page.locator(flagshipProbes[id]!.anchor).waitFor({ state: 'visible' });
        assert.equal(await page.locator('html').getAttribute('data-theme'), initialMode);
        if (label === '1440_interactive') {
          if (id === veltrixId) {
            await flagshipProbes[id]!.prepareFlip?.(page);
          } else {
            const trigger = selector('eu_L2_tm_book_trigger');
            await page.locator(`button${trigger}, ${trigger} button`).click();
            await page.locator(selector('eu_L1_tm_book_dialog')).waitFor({ state: 'visible' });
          }
        } else if (label === '1440_alt_theme') {
          if (id === talmoId) await flagshipProbes[id]!.interact(page);
          else await page.locator('html').evaluate((root) => root.setAttribute('data-theme', 'light'));
          const alternate = initialMode === 'dark' ? 'light' : 'dark';
          assert.equal(await page.locator('html').getAttribute('data-theme'), alternate);
          assert.equal(await page.locator('html').evaluate((root) => getComputedStyle(root).colorScheme), alternate);
        }
        await waitForFiniteMotion(page);
        const image = await page.screenshot({ type: 'png', scale: 'css' });
        captures.push({ image, label, file: `${label}.png`, width, height, sha256: sha256Hex(image) });
      }
      return captures;
    }, { reducedMotion: 'no-preference' });

    const archive = path.join(environment.repoRoot, '.kaiwu-data', 'visual-review', id);
    await mkdir(archive, { recursive: true });
    const shotsDir = await mkdtemp(path.join(archive, 'phase2-'));
    try {
      const shots = images.map(({ image, ...shot }) => shot);
      for (const { file, image } of images) await writeFile(path.join(shotsDir, file), image, { flag: 'wx' });
      const report = {
        projectId: id, artifactHash: artifact.artifactHash, visualContractHash: computeVisualContractHash(contract),
        observedAt: new Date().toISOString(), controlActivated: true, shots,
      };
      const reportPath = path.join(shotsDir, 'visual-report.json');
      await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
      const published: typeof report = JSON.parse(await readFile(reportPath, 'utf8'));
      assert.deepEqual(published, report);
      assert.deepEqual((await readdir(shotsDir)).sort(), [...shots.map(({ file }) => file), 'visual-report.json'].sort());
      const hashes = new Set<string>();
      for (const [index, [label, width, height]] of shotSpecs.entries()) {
        const shot = published.shots[index]!;
        assert.deepEqual([shot.label, shot.file, shot.width, shot.height], [label, `${label}.png`, width, height]);
        const png = await readFile(path.join(shotsDir, shot.file));
        assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
        assert.equal(png.toString('ascii', 12, 16), 'IHDR');
        assert.equal(png.readUInt32BE(16), width);
        assert.equal(png.readUInt32BE(20), height);
        assert.equal(sha256Hex(png), shot.sha256);
        hashes.add(shot.sha256);
      }
      assert.equal(hashes.size, shotSpecs.length, `${id} has repeated visual states`);
      directories.push(shotsDir);
    } catch (error) {
      await rm(shotsDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
      throw error;
    }
  }
  return `Five distinct, dimension- and SHA-256-checked PNGs per flagship at ${directories.join(' and ')}`;
}
