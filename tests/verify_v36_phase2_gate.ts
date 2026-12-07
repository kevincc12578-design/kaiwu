import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium, type Browser } from 'playwright-core';
import { DEFAULT_TEMPLATE_ROOT } from '../apps/workbench/server/v34-templates.js';
import { sha256Hex, type EUContractGraph } from '../packages/core-contracts/src/index.js';
import { resolveLocalChromiumPath } from '../packages/verifier/src/index.js';
import { buildDualReact, repoRoot, type ArtifactInput } from '../scripts/dual-artifact-evidence.js';
import { legacyState } from './v36-legacy-evidence.js';
import {
  checkFlagshipScreenshots, checkSharedEngines, checkStandaloneScaffolds, checkTalmoPatchLocks, checkTalmoProofs, flagshipIds,
} from './v36-phase2-flagships.js';
import { checkGlyphStability, checkIndustrialLoaders, checkPrimitiveExtremes, checkSpatialBudgets } from './v36-phase2-primitives.js';

async function readBaselines() {
  const [legacy, templates] = await Promise.all([
    legacyState(),
    Promise.all(flagshipIds.map(async (id) => sha256Hex(await readFile(path.join(DEFAULT_TEMPLATE_ROOT, id, 'template.html'))))),
  ]);
  return { legacy, templates };
}

async function main() {
  const initial = await readBaselines().then((snapshot) => ({ snapshot }), (error: unknown) => ({ error }));
  const scratch = await mkdtemp(path.join(tmpdir(), 'kaiwu-phase2-gate-'));
  const chromePath = resolveLocalChromiumPath();
  const environment = { repoRoot, scratch, chromePath: chromePath ?? '', trustRootDir: path.join(scratch, 'trust-root') };
  const results = new Map<string, boolean>();
  let browser: Browser | undefined;
  const builds = new Map<string, Promise<ArtifactInput>>();
  const build = (contract: EUContractGraph) => {
    if (!builds.has(contract.projectId)) builds.set(contract.projectId, buildDualReact(contract, scratch));
    return builds.get(contract.projectId)!;
  };
  async function getBrowser() {
    assert.ok(chromePath, 'Local Chromium executable is required');
    return browser ??= await chromium.launch({
      executablePath: chromePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
  }
  async function gate(number: number, check: () => Promise<string>) {
    const id = `VG-P2-${String(number).padStart(2, '0')}`;
    try {
      const detail = await check();
      results.set(id, true);
      console.log(`[${id}] PASS ${detail}`);
    } catch (error) {
      results.set(id, false);
      console.error(`[${id}] FAIL ${error instanceof Error ? error.stack : String(error)}`);
    }
  }
  try {
    await gate(2, async () => checkSharedEngines(environment, await getBrowser()));
    await gate(3, () => checkStandaloneScaffolds(environment, build));
    await gate(4, async () => checkPrimitiveExtremes(environment, await getBrowser()));
    await gate(5, async () => checkGlyphStability(environment, await getBrowser()));
    await gate(6, async () => checkIndustrialLoaders(environment, await getBrowser()));
    await gate(7, async () => {
      assert.ok(chromePath, 'Local Chromium executable is required for the isolated WebGL probes');
      return checkSpatialBudgets(environment);
    });
    await gate(8, async () => checkTalmoProofs(environment, await getBrowser(), build));
    await gate(9, async () => checkTalmoPatchLocks(environment, await getBrowser()));
    await gate(10, async () => checkFlagshipScreenshots(environment, await getBrowser()));
  } finally {
    try {
      await browser?.close();
    } finally {
      await rm(scratch, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
    }
  }
  await gate(1, async () => {
    if ('error' in initial) throw initial.error;
    assert.equal(initial.snapshot.legacy.v33.head, '2557835e013e898bf61414165bb83e0811e214d7');
    assert.equal(initial.snapshot.legacy.v35.head, 'bfc3736d81f9789cb39a87677e463c75b5a38828');
    assert.equal(initial.snapshot.legacy.v35.status, '?? docs/KAIWU_V36_KICKOFF.md\0');
    assert.equal(initial.snapshot.legacy.scrolltide, '18dbcd1f3cdd02649ab7cc9efc2b989e1a8d91eec951aa1b8a21cda6df1e43d4');
    assert.deepEqual(await readBaselines(), initial.snapshot);
    return 'Three historical baselines and both original flagship HTML SHA-256 digests matched before and after the gate';
  });
  const passed = [...results.values()].filter(Boolean).length;
  console.log(`Phase 2 gates: ${passed}/10 PASSED`);
  if (passed !== 10 || results.size !== 10) process.exitCode = 1;
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
