import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import type { Browser, Page } from 'playwright-core';
import ts from 'typescript';
import { buildSingleFileHtml } from '../packages/compiler/src/index.js';
import {
  DEFAULT_FORBIDDEN_PHRASES, hashCanonical,
  type AdjudicatedWitness, type ComponentManifest, type ParamValue, type RenderBudgetTier,
} from '../packages/core-contracts/src/index.js';
import { createWitnessAuthority, createWitnessKernel } from '../packages/mcp-server/src/witness-runtime.js';
import { REGISTRY_MANIFESTS, getComponentManifest } from '../packages/registry/src/index.js';
import type { BrowserProbe } from '../packages/verifier/src/browser-probe.js';
import { waitForFrames } from '../packages/verifier/src/interactions.js';
import { collectArtifactProof, writeStandalone } from '../scripts/dual-artifact-evidence.js';
import { assertInternalResources, withArtifactPage } from './v36-phase2-browser.js';
import { fixtureContract } from './v36-gate-fixtures.js';
import type { GateEnvironment } from './v36-gate-entrypoints.js';

const componentIds = [
  '@kaiwu/exact-glyph-reel', '@kaiwu/segmented-arc-gauge', '@kaiwu/rounded-stacked-bars',
  '@kaiwu/dependency-gantt-board', '@kaiwu/industrial-kinetic-loaders', '@kaiwu/single-pass-webgl2-stage',
] as const;
const glyphId = componentIds[0];
const loadersId = componentIds[4];
const stageId = componentIds[5];
const euId = 'fixture-board';
const scope = `[data-eu-id="${euId}"]`;
const mobile = { width: 390, height: 844 };
const sentinel = `<div id="phase2-style-sentinel" class="kw-root" style="position:fixed;inset:0 auto auto 0;width:160px;visibility:hidden" aria-hidden="true">
  <main><p><a href="#">Fixture text</a><span>Text</span></p><input type="search"><button type="button">Sample</button><svg viewBox="0 0 2 2"><path d="M0 0h2v2z"/></svg></main>
</div>`;

function componentContract(id: string, props: Record<string, ParamValue> = {}, renderBudgetTier?: RenderBudgetTier) {
  const manifest = getComponentManifest(id);
  assert.ok(manifest, `No manifest for ${id}`);
  const contract = fixtureContract(manifest.slug, { noEdges: true });
  const node = contract.nodes.find((candidate) => candidate.id === euId)!;
  contract.nodes = contract.nodes.filter((candidate) => candidate.level !== 'L2');
  node.childrenIds = [];
  node.name = manifest.name;
  node.role = manifest.defaultEuRole;
  node.componentRef = { registryId: id, versionRange: manifest.version, variant: 'default', paramOverrides: props };
  contract.primaryBranch = renderBudgetTier ? 'SPATIAL_3D' : 'WIDGET_ASSET';
  contract.activeDomains = renderBudgetTier ? ['3d'] : ['kit'];
  if (renderBudgetTier) node.spatial = { tier: 'DOM_SYNCED_3D', renderBudgetTier, a11yMirror: true, maxSyncDriftPx: 0.5 };
  return contract;
}

function presetParams(manifest: ComponentManifest, preset: 'min' | 'default' | 'max'): Record<string, ParamValue> {
  assert.ok(manifest.controls.length, `${manifest.id} has no parameter controls`);
  return Object.fromEntries(manifest.controls.map((control) => {
    if (preset === 'default') return [control.key, control.defaultValue];
    if (control.type === 'boolean') return [control.key, preset === 'max'];
    if (control.type === 'select') {
      const value = control.options?.at(preset === 'min' ? 0 : -1);
      assert.notEqual(value, undefined, `Empty select ${manifest.id}/${control.key}`);
      return [control.key, value!];
    }
    const value = control[preset];
    assert.ok(typeof value === 'number' && Number.isFinite(value), `Missing ${preset} for ${manifest.id}/${control.key}`);
    return [control.key, value];
  }));
}

async function outsideStyles(page: Page) {
  return page.evaluate(() => {
    const hostStyles = [document.documentElement, document.body, document.querySelector('.kw-contract-stage')!].map((node) => {
      const style = getComputedStyle(node);
      return ['display', 'position', 'overflow-x', 'overflow-y', 'box-sizing', 'padding', 'margin', 'font', 'color',
        'background', 'direction', 'transform', 'visibility', 'opacity', '--kw-bg', '--kw-ink', '--kw-accent']
        .map((property) => style.getPropertyValue(property));
    });
    const externalStyles = Array.from(document.querySelectorAll('#phase2-style-sentinel, #phase2-style-sentinel *'), (node) => {
      const style = getComputedStyle(node);
      return Array.from(style, (property) => style.getPropertyValue(property));
    });
    return [...hostStyles, ...externalStyles];
  });
}

async function writePrimitiveHtml(scratch: string, html: string) {
  assertInternalResources(html);
  return writeStandalone(scratch, html, hashCanonical({ target: 'single-file-html', html }));
}

export async function checkPrimitiveExtremes(environment: GateEnvironment, browser: Browser) {
  assert.ok(REGISTRY_MANIFESTS.length >= 20);
  assert.equal(new Set(REGISTRY_MANIFESTS.map(({ id }) => id)).size, REGISTRY_MANIFESTS.length);
  assert.ok(getComponentManifest('@kaiwu/talmo-studio-workspace'));
  const options = { viewport: mobile };
  const baselineContract = componentContract(glyphId);
  delete baselineContract.nodes.find((node) => node.id === euId)!.componentRef;
  const baseline = await buildSingleFileHtml({ contract: baselineContract });
  const baselineArtifact = await writePrimitiveHtml(environment.scratch, baseline.html.replace('</body>', `${sentinel}\n</body>`));
  const clean = await withArtifactPage(browser, baselineArtifact.artifactDir, async (page, open) => {
    await open();
    return outsideStyles(page);
  }, options);

  const failures: string[] = [];
  for (const id of componentIds) {
    const manifest = getComponentManifest(id);
    assert.ok(manifest, id);
    for (const preset of ['min', 'default', 'max'] as const) {
      try {
        const contract = componentContract(id, presetParams(manifest, preset));
        const { html } = await buildSingleFileHtml({ contract });
        const artifact = await writePrimitiveHtml(environment.scratch, html.replace('</body>', `${sentinel}\n</body>`));
        await withArtifactPage(browser, artifact.artifactDir, async (page, open) => {
          await open();
          await page.locator(scope).waitFor({ state: 'visible' });
          await waitForFrames(page, 4);
          const measured = await page.locator(scope).evaluate((element) => {
            const root = document.documentElement;
            const rect = element.getBoundingClientRect();
            return {
              width: innerWidth, height: innerHeight, componentWidth: rect.width,
              overflow: Math.max(0, -rect.left, rect.right - root.clientWidth, root.scrollWidth - root.clientWidth,
                document.body.scrollWidth - root.clientWidth, element.scrollWidth - element.clientWidth),
              text: document.body.innerText,
            };
          });
          assert.deepEqual([measured.width, measured.height], [390, 844]);
          assert.ok(measured.componentWidth > 0, 'Component has no rendered width');
          assert.equal(measured.overflow, 0, `KT-01 horizontal overflow: ${measured.overflow}px`);
          for (const copy of DEFAULT_FORBIDDEN_PHRASES) assert.ok(!measured.text.includes(copy), `Forbidden copy: ${copy}`);
          const computed = await outsideStyles(page);
          const leaks = computed.filter((style, index) => JSON.stringify(style) !== JSON.stringify(clean[index])).length;
          assert.equal(leaks, 0, `KT-02 computed styles changed outside ${scope}`);
        }, options);
      } catch (error) {
        failures.push(`${id} ${preset}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }
  assert.deepEqual(failures, [], 'Primitive failures at 390×844');
  return `${REGISTRY_MANIFESTS.length} unique registry entries and 18 real mobile renders with zero overflow, forbidden text, external requests, errors or styles leaking into the host`;
}

async function installGlyphProbe(page: Page) {
  const source = await readFile(new URL('../packages/verifier/src/browser-probe.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: 'browser-probe.ts',
  });
  await page.addInitScript({ content: `(() => { const exports = {};\n${outputText}\nexports.installBrowserProbe(); })();` });
}

async function setParams(page: Page, params: Record<string, ParamValue>) {
  await page.evaluate((detail) => window.dispatchEvent(new CustomEvent('kaiwu:set-params', { detail })), { euId, params });
}

async function checkGlyphSamples(page: Page, reducedMotion: boolean) {
  const measured = await page.evaluate(() => {
    const probe: BrowserProbe = window.__KAIWU_PROBE__;
    return {
      slots: [...document.querySelectorAll('[data-kaiwu-glyph-reel]')].map((slot) => slot.getAttribute('data-glyph-baseline-rect')),
      samples: probe.measureGlyphStability(),
    };
  });
  assert.ok(measured.slots.length > 0);
  assert.equal(measured.samples.length, measured.slots.length, 'Missing measured digit geometry');
  for (const raw of measured.slots) {
    const rect = JSON.parse(raw ?? 'null');
    assert.ok(rect && [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite), 'Missing measured baseline rect');
  }
  for (const sample of measured.samples) {
    assert.ok(sample.currentWidth > 0 && sample.currentHeight > 0);
    for (const delta of [sample.deltaW, sample.deltaH, sample.deltaX, sample.deltaY]) {
      assert.ok(Number.isFinite(delta) && delta >= 0 && delta <= 0.05, JSON.stringify(sample));
    }
    assert.equal(sample.extraTextNodes, 0, JSON.stringify(sample));
    assert.equal(sample.reducedMotion, reducedMotion);
  }
}

export async function checkGlyphStability(environment: GateEnvironment, browser: Browser) {
  const contract = componentContract(glyphId, { value: '1111', durationMs: 620, tabularMono: true });
  const { html } = await buildSingleFileHtml({ contract, includeBridge: true });
  const artifact = await writePrimitiveHtml(environment.scratch, html);
  for (const reducedMotion of [false, true]) {
    await withArtifactPage(browser, artifact.artifactDir, async (page, open) => {
      await installGlyphProbe(page);
      await open();
      const display = page.locator(`${scope}[data-glyph-value], ${scope} [data-glyph-value]`);
      const glyphs = display.locator('[data-kaiwu-glyph-reel]');
      await display.locator('[data-glyph-baseline-rect]:not([data-glyph-baseline-rect=""])').first().waitFor();
      await waitForFrames(page, 4);
      assert.equal((await glyphs.allTextContents()).join(''), '1111');
      await checkGlyphSamples(page, reducedMotion);
      await setParams(page, { value: '8888' });
      if (reducedMotion) {
        await waitForFrames(page, 3);
        const motion = await page.evaluate(() => window.__KAIWU_PROBE__.measureMotion());
        assert.equal(motion.enabled, true);
        assert.equal(motion.animated, 0);
        assert.equal(await page.locator(`${scope} [data-glyph-settled="false"]`).count(), 0);
      } else {
        const rolling = glyphs.and(page.locator('[data-glyph-settled="false"]')).first();
        await rolling.waitFor({ timeout: 1_200 });
        await checkGlyphSamples(page, false);
        await rolling.waitFor({ state: 'detached', timeout: 1_500 });
      }
      assert.equal(await display.getAttribute('data-glyph-value'), '8888');
      assert.equal((await glyphs.allTextContents()).join(''), '8888');
      await checkGlyphSamples(page, reducedMotion);
    }, { reducedMotion: reducedMotion ? 'reduce' : 'no-preference' });
  }
  return 'Browser Range probe measured the initial, rolling, settled and reduced-motion digits at ≤0.05px with zero extra text nodes';
}

const loaderSvg = `${scope} svg[viewBox="0 0 96 72"]`;

async function assertLoaderTiles(page: Page, count: number, still = false) {
  await page.waitForFunction(({ selector, count }) => document.querySelectorAll(selector).length === count, { selector: loaderSvg, count });
  const states = await page.locator(loaderSvg).evaluateAll((tiles) => tiles.map((tile) => ({
    visible: tile.checkVisibility({ checkVisibilityCSS: true }) && tile.getBoundingClientRect().width > 0 && tile.getBoundingClientRect().height > 0,
    mode: tile.closest('[data-loader-mode]')?.getAttribute('data-loader-mode'),
  })));
  assert.equal(states.length, count);
  assert.ok(states.every(({ visible, mode }) => visible && (!still || mode === 'still')), JSON.stringify(states));
}

async function trackLoaderClock(page: Page) {
  await page.addInitScript({ content: `(() => {
    const raf = requestAnimationFrame.bind(window);
    const cancel = cancelAnimationFrame.bind(window);
    const pending = new Set();
    window.requestAnimationFrame = (callback) => {
      const id = raf((time) => { pending.delete(id); callback(time); });
      pending.add(id);
      return id;
    };
    window.cancelAnimationFrame = (id) => { pending.delete(id); cancel(id); };
    window.__kaiwuLoaderSamples = async (selector) => {
      const samples = [];
      for (let frame = 0; frame < 6; frame++) {
        await new Promise(raf);
        samples.push({ pending: pending.size, markup: document.querySelector(selector)?.outerHTML });
      }
      return samples;
    };
  })();` });
}

declare global {
  interface Window {
    __kaiwuLoaderSamples(selector: string): Promise<Array<{ pending: number; markup: string }>>;
  }
}

export async function checkIndustrialLoaders(environment: GateEnvironment, browser: Browser) {
  const { html } = await buildSingleFileHtml({ contract: componentContract(loadersId, { group: 'all', speed: 1 }) });
  const artifact = await writePrimitiveHtml(environment.scratch, html);
  await withArtifactPage(browser, artifact.artifactDir, async (page, open) => {
    await trackLoaderClock(page);
    await open();
    await assertLoaderTiles(page, 18);
    const live = await page.evaluate((selector) => window.__kaiwuLoaderSamples(selector), loaderSvg);
    assert.ok(live.every(({ pending }) => pending === 1), 'Loaders did not share one pending rAF callback');
    assert.ok(new Set(live.map(({ markup }) => markup)).size > 1, 'SVG remained static under normal motion');
    const groups = page.getByRole('group', { name: '物理分组筛选' });
    await groups.getByRole('button', { name: 'Dynamics', exact: true }).click();
    await assertLoaderTiles(page, 6);
    await groups.getByRole('button', { name: 'All 18', exact: true }).click();
    await assertLoaderTiles(page, 18);

    await page.locator(`${scope} button[data-loader-id]`).first().click();
    const output = page.locator(`${scope} pre`);
    const initialCss = await output.innerText();
    const speed = page.getByRole('group', { name: '时钟倍速' }).getByRole('button', { name: '1.5×', exact: true });
    await speed.click();
    assert.equal(await speed.getAttribute('aria-pressed'), 'true');
    const css = await output.innerText();
    assert.notEqual(css, initialCss, 'Export did not reflect the speed control');
    await page.getByRole('button', { name: '导出 64 帧 CSS', exact: true }).click();
    await page.getByText(/已复制 64 帧|已生成 64 帧/).waitFor();
    assert.doesNotMatch(css, /url\s*\(|@import\b|!important\b/i);
    const parsed = await page.evaluate((text) => {
      const style = new CSSStyleSheet();
      style.replaceSync(text);
      const animations = [...style.cssRules].filter((rule): rule is CSSKeyframesRule => rule instanceof CSSKeyframesRule);
      return animations.map((rule) => [...rule.cssRules]
        .filter((frame): frame is CSSKeyframeRule => frame instanceof CSSKeyframeRule)
        .map(({ keyText, style }) => ({ keyText, css: style.cssText })));
    }, css);
    const sampled = parsed.filter((frames) => frames.length > 1);
    assert.ok(sampled.length > 0, 'Browser rejected the exported sampled motion');
    for (const frames of sampled) {
      assert.equal(frames[0]?.keyText, '0%');
      assert.equal(frames.at(-1)?.keyText, '100%');
      // A cyclic export may duplicate 0% at 100% to close the loop.
      const closure = frames.length === 65 && frames[0]?.css === frames.at(-1)?.css ? 1 : 0;
      assert.equal(frames.length - closure, 64);
      assert.ok(frames.every(({ css }) => css.length > 0));
      assert.ok(new Set(frames.map(({ css }) => css)).size > 1, 'Export contains no motion');
    }

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open();
    await assertLoaderTiles(page, 18, true);
    const still = await page.evaluate((selector) => window.__kaiwuLoaderSamples(selector), loaderSvg);
    assert.ok(still.every(({ pending }) => pending === 0));
    assert.equal(new Set(still.map(({ markup }) => markup)).size, 1);
    assert.equal(await page.evaluate(() => document.getAnimations().filter(({ playState, pending }) => playState === 'running' || pending).length), 0);
  });
  return '18 visible industrial SVGs share one live rAF, support filtering, export 64 browser-parsed CSS frames and stop completely in still mode';
}

function requireSpatialRule(witness: AdjudicatedWitness, id: string, verdict: 'PASS' | 'FAIL') {
  const rule = witness.ruleResults.find(({ ruleId }) => ruleId === id);
  assert.equal(rule?.verdict, verdict, JSON.stringify(rule));
  if (verdict === 'FAIL') {
    assert.equal(witness.admission, 'BLOCKED');
    assert.equal(witness.permissions.productionExport, false);
  }
}

export async function checkSpatialBudgets(environment: GateEnvironment) {
  const authority = createWitnessAuthority(createWitnessKernel(), environment.trustRootDir);
  async function measure(tier: RenderBudgetTier, extraPassCount: number, verdict: 'PASS' | 'FAIL') {
    const contract = componentContract(stageId, { budgetTier: tier, instanceCount: 24, extraPassCount }, tier);
    const { html, artifactHash } = await buildSingleFileHtml({ contract });
    assertInternalResources(html);
    const proof = await collectArtifactProof(authority, contract, await writeStandalone(environment.scratch, html, artifactHash), {
      executablePath: environment.chromePath, policyId: 'flagship_strict_v36',
    });
    const { observation, witness } = proof;
    const gpu = observation.webgl;
    assert.ok(gpu, 'No isolated WebGL measurement');
    assert.equal(gpu.activeContexts, 1);
    assert.equal(gpu.pausedWhenHidden, true);
    assert.equal(gpu.undisposedResourcesDelta, 0);
    assert.equal(gpu.contextLostFallbackVisible, true);
    assert.ok(gpu.contextLostFallbackMs !== null && gpu.contextLostFallbackMs <= 50, JSON.stringify(gpu));
    assert.deepEqual(observation.consoleErrors, []);
    assert.deepEqual(observation.externalRequestsBlocked, []);
    for (const id of ['S3D-01', 'S3D-03', 'S3D-04']) requireSpatialRule(witness, id, 'PASS');
    requireSpatialRule(witness, 'S3D-02', verdict);
    return gpu.maxDrawCallsPerFrame;
  }
  const shader = await measure('shader_single_pass', 0, 'PASS');
  const instanced = await measure('instanced_mesh', 0, 'PASS');
  assert.equal(shader, 1);
  assert.ok(instanced >= 1 && instanced <= 4, `Unexpected baseline instanced draws: ${instanced}`);
  assert.equal(await measure('shader_single_pass', 8 - shader, 'FAIL'), 8);
  assert.equal(await measure('instanced_mesh', 8 - instanced, 'PASS'), 8);
  assert.equal(await measure('instanced_mesh', 25 - instanced, 'FAIL'), 25);
  return 'Both real WebGL2 stages passed S3D-01/02/03/04 at baseline. Draw calls 8/8/25 adjudicated FAIL/PASS/FAIL under the declared tiers';
}
