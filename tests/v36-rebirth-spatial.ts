import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import type { Browser, Locator, Page } from 'playwright-core';
import ts from 'typescript';
import { loadKaiwuPolicy, type EUContractGraph, type RenderBudgetTier, type WebGLProbeResult } from '../packages/core-contracts/src/index.js';
import { create3dDomainPack } from '../packages/domains/domain-3d/src/index.js';
import { waitForFrames } from '../packages/verifier/src/interactions.js';
import { measureHiddenDraws, readWebGL } from '../packages/verifier/src/phase-probes.js';
import type { ArtifactInput, ArtifactProof } from '../scripts/dual-artifact-evidence.js';
import { withArtifactPage } from './v36-phase2-browser.js';

declare global {
  interface Window {
    __kaiwuStageCounters(): { instancedDraws: number; programs: number; shaders: number };
  }
}

async function installStageProbes(page: Page) {
  const source = await readFile(new URL('../packages/verifier/src/browser-probe.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: 'browser-probe.ts',
  });
  // Install the extra native counters before the verifier freezes and checks its own wrappers.
  await page.addInitScript({ content: `(() => {
    const gl = WebGL2RenderingContext.prototype;
    let instancedDraws = 0;
    const live = { Program: new Set(), Shader: new Set() };
    const wrap = (method, observe) => {
      const descriptor = Object.getOwnPropertyDescriptor(gl, method);
      const original = gl[method];
      Object.defineProperty(gl, method, { configurable: true, writable: true, ...descriptor, value: function (...args) {
        const result = Reflect.apply(original, this, args);
        observe(result, args);
        return result;
      } });
    };
    for (const method of ['drawArraysInstanced', 'drawElementsInstanced']) wrap(method, () => { instancedDraws++; });
    for (const kind of Object.keys(live)) {
      wrap('create' + kind, (resource) => { if (resource) live[kind].add(resource); });
      wrap('delete' + kind, (_result, [resource]) => { live[kind].delete(resource); });
    }
    Object.defineProperty(window, '__kaiwuStageCounters', { value: () => ({
      instancedDraws, programs: live.Program.size, shaders: live.Shader.size,
    }) });
    const exports = {};
    ${outputText}
    exports.installBrowserProbe();
  })();` });
}

function requireStageBudget(contract: EUContractGraph, proof: ArtifactProof, tier: RenderBudgetTier, webgl: WebGLProbeResult) {
  const stageContract = structuredClone(contract);
  for (const { spatial } of stageContract.nodes) {
    if (spatial?.tier === 'DOM_SYNCED_3D' || spatial?.tier === 'SCROLL_STAGE_3D') spatial.renderBudgetTier = tier;
  }
  const rule = create3dDomainPack().rules.find(({ ruleId }) => ruleId === 'S3D-02')!;
  const limits = loadKaiwuPolicy(proof.witness.policyId).policy.spatialBudgetsByTier[tier];
  const result = rule.evaluate({
    contract: stageContract,
    observation: { ...proof.observation, webgl, collectorAttestation: undefined, observationHash: undefined },
    thresholds: { ...rule.thresholds, ...limits },
    recordThresholdRead: () => undefined,
  });
  assert.equal(result.verdict, 'PASS', result.metric);
  assert.match(result.metric, new RegExp(`^tier=${tier},`));
}

function measureSvgFallback(canvas: Locator) {
  return canvas.evaluate((node) => {
    const gl = (node as HTMLCanvasElement).getContext('webgl2');
    const lose = gl?.getExtension('WEBGL_lose_context');
    const layer = document.querySelector('[data-kaiwu-fallback="true"]');
    const svg = layer?.querySelector('svg');
    if (!lose || !layer || !svg || svg.checkVisibility({ visibilityProperty: true })) {
      throw new Error('Expected a live WebGL2 canvas and a hidden SVG fallback');
    }
    return new Promise<number>((resolve, reject) => {
      let eventAt: number | undefined;
      const cleanup = (() => {
        clearTimeout(deadline);
        observer.disconnect();
        node.removeEventListener('webglcontextlost', onLost, true);
      }).bind(null);
      const measure = (() => {
        if (eventAt === undefined || !svg.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return;
        const elapsed = performance.now() - eventAt;
        cleanup();
        resolve(elapsed);
      }).bind(null);
      const onLost = (() => {
        eventAt = performance.now();
        queueMicrotask(measure);
      }).bind(null);
      const observer = new MutationObserver(measure);
      // GPU command submission can block loseContext(). The fallback budget starts at the delivered event.
      const deadline = setTimeout(() => {
        cleanup();
        reject(new Error(eventAt === undefined ? 'WebGL2 context-loss event was not delivered' : 'SVG fallback did not appear'));
      }, 2_500);
      observer.observe(layer, { attributes: true, subtree: true, childList: true });
      node.addEventListener('webglcontextlost', onLost, { once: true, capture: true });
      lose.loseContext();
    });
  });
}

export async function checkQuadrupoleStages(browser: Browser, artifact: ArtifactInput, contract: EUContractGraph, proof: ArtifactProof) {
  assert.ok(proof.observation.webgl, 'Tier 2 capture omitted WebGL evidence');
  const attested = proof.observation.webgl;
  assert.equal(attested.activeContexts, 1);
  assert.equal(attested.undisposedResourcesDelta, 0);
  assert.equal(attested.pausedWhenHidden, true);
  assert.ok(attested.maxDomSyncDriftPx <= 1, JSON.stringify(attested));
  assert.ok(attested.contextLostFallbackVisible && attested.contextLostFallbackMs !== null && attested.contextLostFallbackMs < 20,
    JSON.stringify(attested));
  for (const id of ['S3D-01', 'S3D-02', 'S3D-03', 'S3D-04', 'V-01', 'V-02', 'V-03']) {
    assert.equal(proof.witness.ruleResults.find(({ ruleId }) => ruleId === id)?.verdict, 'PASS', id);
  }
  return withArtifactPage(browser, artifact.artifactDir, async (page, open) => {
    await installStageProbes(page);
    const canvas = page.locator('[data-eu-id="eu_L2_qp_webgl_stage"] canvas');
    async function openLiveStage() {
      await open();
      await canvas.waitFor();
      assert.equal(await page.locator('canvas').count(), 1);
      await page.waitForFunction(() => window.__KAIWU_PROBE__.webglSnapshot().drawCalls > 0);
    }
    await openLiveStage();
    const fallbackMs = await measureSvgFallback(canvas);
    assert.ok(fallbackMs < 20, `SVG fallback took ${fallbackMs}ms after context loss`);
    const svg = page.locator('[data-kaiwu-fallback="true"] svg').filter({ visible: true });
    await svg.waitFor();
    assert.ok(await svg.locator('path[d]').count() >= 4, 'The fallback SVG omitted its contours');

    // A new document separates the induced GPU fault from the live tier lifecycle measurements.
    await openLiveStage();
    const context = await canvas.evaluateHandle((element) => (element as HTMLCanvasElement).getContext('webgl2'));
    async function sample(tier: RenderBudgetTier) {
      assert.equal(await page.locator(`button[data-tier-choice="${tier}"]`).getAttribute('aria-pressed'), 'true');
      assert.equal(await canvas.evaluate((node, expected) => expected instanceof WebGL2RenderingContext &&
        (node as HTMLCanvasElement).getContext('webgl2') === expected, context), true, 'The WebGL2 context changed during a tier switch');
      await waitForFrames(page, 5);
      const baseline = await readWebGL(page);
      const pausedWhenHidden = await measureHiddenDraws(page);
      await page.waitForFunction((count) => window.__KAIWU_PROBE__.webglSnapshot().drawCalls > count, baseline.drawCalls);
      const final = await readWebGL(page);
      const { programs, shaders, instancedDraws } = await page.evaluate(() => window.__kaiwuStageCounters());
      assert.equal(final.activeContexts, 1);
      assert.equal(final.webglContexts, 1);
      assert.equal(final.unmonitoredCanvases, 0);
      assert.equal(pausedWhenHidden, true, `${tier} drew while hidden`);
      const undisposedResourcesDelta = Math.max(final.outstandingResources - baseline.outstandingResources, final.detachedResources);
      assert.equal(undisposedResourcesDelta, 0, tier);
      requireStageBudget(contract, proof, tier, { ...attested, activeContexts: final.activeContexts,
        maxDrawCallsPerFrame: final.maxDrawCallsPerFrame, maxTrianglesPerFrame: final.maxTrianglesPerFrame,
        undisposedResourcesDelta, pausedWhenHidden });
      return { draws: final.maxDrawCallsPerFrame, triangles: final.maxTrianglesPerFrame, instancedDraws,
        resources: { buffersAndVaos: final.outstandingResources, programs, shaders } };
    }
    try {
      const stage0 = await sample('shader_single_pass');
      assert.ok(stage0.draws > 0 && stage0.triangles > 0, JSON.stringify(stage0));
      assert.equal(stage0.instancedDraws, 0, 'The shader tier issued an instanced draw');
      await page.locator('button[data-tier-choice="instanced_mesh"]').click();
      await page.waitForFunction(() => window.__kaiwuStageCounters().instancedDraws > 0);
      const stage1 = await sample('instanced_mesh');
      assert.ok(stage1.draws > 1 && stage1.draws <= 4 && stage1.triangles > 1 && stage1.triangles <= 20_000, JSON.stringify(stage1));
      assert.ok(stage1.instancedDraws > 0);
      await page.locator('button[data-tier-choice="shader_single_pass"]').click();
      assert.deepEqual((await sample('shader_single_pass')).resources, stage0.resources, 'Stage 1 resources survived the switch back');
      await page.locator('button[data-tier-choice="instanced_mesh"]').click();
      const resumed = await sample('instanced_mesh');
      assert.deepEqual(resumed.resources, stage1.resources, 'Resources accumulated across tier switches');
      assert.ok(resumed.instancedDraws > stage1.instancedDraws);

      const projection = await page.evaluate(() => window.__KAIWU_PROBE__.measureProjection());
      const proxies = contract.nodes.filter(({ rendered, spatial }) => rendered && spatial?.tier === 'DOM_SYNCED_3D');
      assert.ok(proxies.length > 0);
      for (const { id } of proxies) {
        const drift = projection.find((probe) => probe.id === id)?.drift;
        assert.ok(drift != null && drift <= 1, `${id} projection drift ${drift}`);
      }
      return `Stage 0 ${stage0.draws} draws/${stage0.triangles} tris, Stage 1 ${stage1.draws} draws/${stage1.triangles} tris, SVG fallback ${fallbackMs.toFixed(1)}ms`;
    } finally {
      await context.dispose();
    }
  }, { reducedMotion: 'no-preference' });
}
