import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Browser, Locator, Page } from 'playwright-core';
import ts from 'typescript';
import { DEFAULT_TEMPLATE_ROOT } from '../apps/workbench/server/v34-templates.js';
import { buildSingleFileHtml } from '../packages/compiler/src/index.js';
import { computeVisualContractHash, hashCanonical, sha256Hex, type EUContractGraph } from '../packages/core-contracts/src/index.js';
import { injectInlineFonts } from '../packages/fonts/src/index.js';
import { waitForFrames } from '../packages/verifier/src/interactions.js';
import { writeStandalone, type ArtifactInput, type ArtifactProof } from '../scripts/dual-artifact-evidence.js';
import { dialogLayoutProbes, flagshipProbes, measureFlagshipFlip, phaseAProbes } from '../scripts/dual-export-probes.js';
import type { GateEnvironment } from './v36-gate-entrypoints.js';
import { withArtifactPage } from './v36-phase2-browser.js';
import {
  codeXrId, edithId, havenId, kineticId, quadrupoleId, refractId, talmoId, veltrixId, type FlagshipId, type PhaseAFlagshipId,
} from './v36-rebirth-flagships.js';

const edithStage = '[data-eu-id="eu_L1_ed_stage"]';
const edithInspector = '[data-eu-id="eu_L1_ed_inspector"] [role="dialog"]';
const kineticInspector = '#kl-inspector-drawer';
const specimenCards = '#kl-catalog button[data-loader-id]';
const themeSelectors = {
  [edithId]: 'button[aria-label^="Switch to "][aria-label$=" theme"]',
  [quadrupoleId]: '#qp-theme-toggle',
  [kineticId]: 'button[data-eu-id="eu_L2_kl_theme_btn"]',
  [talmoId]: 'button[data-eu-id="eu_L2_tm_theme_toggle"]',
  [codeXrId]: '#cx-theme-toggle',
  [havenId]: '#hv-theme-toggle',
  [refractId]: '#rf-theme-toggle',
  'v34-defined-aurora': '#df-theme-toggle',
  'flagship-kevin-fde': '#kf-theme-toggle',
  'flagship-atelier-os': '#at-theme-toggle',
  'flagship-kinetix-studio': '#kx-theme-toggle',
  'flagship-spatial-editorial': '#ae-theme-toggle',
  'flagship-scrolltide-3d': '#st-theme-toggle',
  'v34-ui-moments-36': '#um-theme-toggle',
  'v34-linear-workspace': '#ln-theme-toggle',
  'v34-screen-studio': '#ss-theme-toggle',
  'v34-family-fluid': '#fm-theme-toggle',
  'v34-poolsuite-os': '#ps-theme-toggle',
  'v34-axiom-hud': '#ax-theme-toggle',
  'v34-resend-dev': '#rs-theme-toggle',
  'v34-raycast-cmd': '#ry-theme-toggle',
  'v34-nothing-dot': '#nd-theme-toggle',
  'v34-rauno-craft': '#rn-theme-toggle',
  'v34-amie-collab': '#am-theme-toggle',
  'v34-weeksync-paper': '#ws-theme-toggle',
  'v34-daylight-eink': '#dl-theme-toggle',
  'v34-knob-hardware': '#kb-theme-toggle',
  'v34-nogood-brutal': '#ng-theme-toggle',
  'fluxbeam-kinetix': '#fb-theme-toggle',
  'v34-data-charts-12': '#dc-theme-toggle',
  'v34-live-activities': '#la-theme-toggle',
} satisfies Record<Exclude<FlagshipId, typeof veltrixId>, string>;

const batch2Interactions = {
  [codeXrId]: {
    routeDock: '[data-eu-id="eu_L2_cx_route_dock"]',
    routeIds: [
      'eu_L4_cx_route_dashboard', 'eu_L4_cx_route_analytics', 'eu_L4_cx_route_team', 'eu_L4_cx_route_schedule',
      'eu_L4_cx_route_media', 'eu_L4_cx_route_inbox', 'eu_L4_cx_route_activity', 'eu_L4_cx_route_settings',
    ],
    trigger: '[data-eu-id="eu_L2_cx_search_orb"]',
    dialog: 'dialog[data-eu-id="eu_L1_cx_dialog"][open]',
  },
  [havenId]: {
    routeDock: '[data-eu-id="eu_L2_hv_route_dock"]',
    routeIds: [
      'eu_L4_hv_route_overview', 'eu_L4_hv_route_search', 'eu_L4_hv_route_orders',
      'eu_L4_hv_route_products', 'eu_L4_hv_route_customers', 'eu_L4_hv_route_apps',
      'eu_L4_hv_route_messages', 'eu_L4_hv_route_calendar', 'eu_L4_hv_route_analytics',
    ],
    trigger: '[data-eu-id="eu_L3_hv_settings_btn"]',
    dialog: 'dialog[data-eu-id="eu_L1_hv_dialog"][open]',
  },
  [refractId]: {
    routeDock: '[data-eu-id="eu_L2_rf_route_dock"]',
    routeIds: [
      'eu_L4_rf_route_overview', 'eu_L4_rf_route_inbox', 'eu_L4_rf_route_calendar', 'eu_L4_rf_route_tasks',
      'eu_L4_rf_route_pipeline', 'eu_L4_rf_route_leads', 'eu_L4_rf_route_contacts', 'eu_L4_rf_route_quotes',
      'eu_L4_rf_route_reports',
    ],
    trigger: '[data-eu-id="eu_L3_rf_cmd_trigger"]',
    dialog: 'dialog[data-eu-id="eu_L1_rf_dialog"][open]',
  },
} as const;
type Batch2FlagshipId = keyof typeof batch2Interactions;

async function checkEscapeFocus(page: Page, dialog: Locator, opener: Locator) {
  const tabbable = dialog.locator('button, a[href], input, select, textarea, [tabindex]').filter({ visible: true });
  const stops = await tabbable.evaluateAll((nodes) => nodes.filter((node) =>
    node instanceof HTMLElement && node.tabIndex >= 0 && !node.matches(':disabled')).map((node) => nodes.indexOf(node)));
  assert.ok(stops.length >= 2, 'Expected multiple focus boundaries');
  const first = tabbable.nth(stops[0]!);
  const last = tabbable.nth(stops.at(-1)!);
  await first.evaluate((node) => (node as HTMLElement).focus());
  await page.keyboard.press('Shift+Tab');
  assert.equal(await last.evaluate((node) => document.activeElement === node), true);
  await page.keyboard.press('Tab');
  assert.equal(await first.evaluate((node) => document.activeElement === node), true);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await opener.and(page.locator(':focus')).waitFor({ state: 'visible', timeout: 1_500 });
}

export async function checkEdithInteractions(browser: Browser, artifact: ArtifactInput) {
  return withArtifactPage(browser, artifact.artifactDir, async (page, open) => {
    await open();
    await page.locator(edithStage + '[data-state="live"]').waitFor();
    await flagshipProbes[edithId]!.interact(page);
    const channels = page.locator('#ed-channel-list button[data-channel-key]');
    const initialCount = await channels.count();
    assert.ok(initialCount > 1);
    const drift = page.locator('button[data-filter="drift"]');
    await drift.click();
    await page.locator('[data-eu-id="eu_L2_ed_channel_filter"][data-state="drift"]').waitFor();
    assert.equal(await drift.getAttribute('aria-pressed'), 'true');
    assert.ok(await channels.count() > 0 && await channels.count() < initialCount, 'The confidence filter did not narrow the channel list');
    await page.locator('button[data-filter="all"]').click();
    assert.equal(await channels.count(), initialCount);
    await page.locator('button[data-eu-id="eu_L2_ed_stream_toggle"]').click();
    await page.locator(edithStage + '[data-state="live"]').waitFor();
    await measureFlagshipFlip(page, edithId);
    const opener = page.locator('button[data-eu-id="eu_L2_ed_inspect_btn"]');
    const dialog = page.locator(edithInspector);
    await opener.click();
    await dialog.waitFor();
    assert.match(await dialog.getByRole('heading').first().innerText(), /trace inspector/i);
    await checkEscapeFocus(page, dialog, opener);
    return 'stream pause/resume, Drift filter, three WAAPI views and Trace Inspector keyboard loop';
  }, { reducedMotion: 'no-preference' });
}

function specimenSvgs(page: Page) {
  return page.locator(`${specimenCards} svg:has([data-part])`);
}

async function requireSpecimenSet(page: Page) {
  const specimens = specimenSvgs(page);
  await specimens.first().waitFor();
  const ids = await specimens.evaluateAll((elements) => elements.map((svg) => svg.closest('button')?.getAttribute('data-loader-id')));
  assert.deepEqual(ids.sort(), Array.from({ length: 18 }, (_, index) => String(index + 1).padStart(2, '0')));
  assert.equal(await specimens.filter({ visible: true }).count(), 18);
  return specimens;
}

export async function checkKineticInteractions(browser: Browser, artifact: ArtifactInput, contract: EUContractGraph) {
  assert.ok(contract.nodes.every(({ nodeKind }) => nodeKind !== 'region.semantic'));
  const snippetHash = await withArtifactPage(browser, artifact.artifactDir, async (page, open) => {
    await open();
    const specimens = await requireSpecimenSet(page);
    const before = await specimens.evaluateAll((nodes) => nodes.map((node) => node.outerHTML));
    await waitForFrames(page, 6);
    assert.notDeepEqual(await specimens.evaluateAll((nodes) => nodes.map((node) => node.outerHTML)), before, 'Live SVG specimens did not move');
    await measureFlagshipFlip(page, kineticId);
    const opener = page.locator(`${specimenCards}[data-loader-id="01"]`);
    const drawer = page.locator(kineticInspector);
    await opener.click();
    await drawer.waitFor();
    assert.match(await drawer.getByRole('heading').first().innerText(), /^01\s*·/);
    const code = drawer.locator('pre');
    await drawer.getByRole('tab', { name: '64-Frame CSS', exact: true }).click();
    const css = await code.innerText();
    assert.match(css, /@keyframes/);
    assert.doesNotMatch(css, /<script\b|\bjavascript\s*:|@import\b|\burl\s*\(/i);
    const frames = await page.evaluate((text) => {
      const style = new CSSStyleSheet();
      style.replaceSync(text);
      return Array.from(style.cssRules).flatMap((rule) => rule instanceof CSSKeyframesRule ? [
        Array.from(rule.cssRules).flatMap((frame) => frame instanceof CSSKeyframeRule && frame.style.length > 0 ? [frame.keyText] : []),
      ] : []);
    }, css);
    // The 64 time intervals include a closing keyframe at 100% for a seamless loop.
    assert.ok(frames.some((keys) => new Set(keys).size === 65 && keys[0] === '0%' && keys.at(-1) === '100%'),
      'No valid CSS animation contains all 64 intervals');
    await drawer.getByRole('tab', { name: 'React 19 JSX', exact: true }).click();
    const jsx = await code.innerText();
    assert.match(jsx, /export\s+function\s+KineticLoader01\b/);
    assert.match(jsx, /<svg\b/);
    const { outputText, diagnostics } = ts.transpileModule(jsx, {
      fileName: 'specimen.tsx', reportDiagnostics: true, compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022,
      },
    });
    assert.deepEqual(diagnostics, []);
    assert.match(outputText, /jsx(?:s)?\("svg"/);
    await checkEscapeFocus(page, drawer, opener);
    return hashCanonical({ css, jsx });
  }, { reducedMotion: 'no-preference' });
  await withArtifactPage(browser, artifact.artifactDir, async (page, open) => {
    await open();
    await page.locator('[data-loader-mode="still"]').waitFor();
    const specimens = await requireSpecimenSet(page);
    const readPose = () => specimens.evaluateAll((nodes) => nodes.map((node) => node.outerHTML));
    const pose = await readPose();
    await waitForFrames(page, 8);
    assert.deepEqual(await readPose(), pose, 'A reduced-motion specimen changed its SVG pose');
    assert.equal(await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length), 0);
  }, { reducedMotion: 'reduce' });
  return `18 live SVGs and 18 still frames, three WAAPI layouts, parsed 64-frame CSS and transpiled React export ${snippetHash}`;
}

async function openBatch2Dialog(page: Page, id: Batch2FlagshipId) {
  const selectors = batch2Interactions[id];
  const opener = page.locator(selectors.trigger);
  const dialog = page.locator(selectors.dialog);
  await opener.click();
  await dialog.waitFor();
  return { opener, dialog };
}

async function checkRouteButtons(page: Page, id: FlagshipId, routeDock: string, routeIds: readonly string[],
  stageState?: { selector: string; attribute: string },
) {
  const buttons = page.locator(`${routeDock} button[data-route]`);
  await buttons.first().waitFor();
  assert.deepEqual(await buttons.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-eu-id'))),
    routeIds, `${id} sidebar route EU IDs and order`);
  const active = buttons.and(page.locator('[aria-current="page"]'));
  const [defaultRoute, ...otherRoutes] = routeIds;
  assert.ok(defaultRoute);
  assert.equal(await active.getAttribute('data-eu-id'), defaultRoute, `${id} default route`);
  // Click the default route last so every click changes the active route.
  for (const euId of [...otherRoutes, defaultRoute]) {
    const button = buttons.and(page.locator(`[data-eu-id="${euId}"]`));
    await button.click();
    await button.and(active).waitFor();
    assert.equal(await active.count(), 1, `${id} expected only ${euId} to be active`);
    if (stageState) {
      const route = await button.getAttribute('data-route');
      await page.locator(`${stageState.selector}[${stageState.attribute}="${route}"]`).waitFor();
    }
  }
}

async function checkBatch2Interactions(browser: Browser, artifact: ArtifactInput, id: Batch2FlagshipId) {
  const { routeDock, routeIds } = batch2Interactions[id];
  return withArtifactPage(browser, artifact.artifactDir, async (page, open) => {
    await open();
    await checkRouteButtons(page, id, routeDock, routeIds);
    await measureFlagshipFlip(page, id);
    const { opener, dialog } = await openBatch2Dialog(page, id);
    await checkEscapeFocus(page, dialog, opener);
    return `${routeIds.length} L4 route activations, three WAAPI layouts and dialog focus trap and restoration`;
  }, { reducedMotion: 'no-preference' });
}

export function checkCodeXrInteractions(browser: Browser, artifact: ArtifactInput) {
  return checkBatch2Interactions(browser, artifact, codeXrId);
}

export function checkHavenInteractions(browser: Browser, artifact: ArtifactInput) {
  return checkBatch2Interactions(browser, artifact, havenId);
}

export function checkRefractInteractions(browser: Browser, artifact: ArtifactInput) {
  return checkBatch2Interactions(browser, artifact, refractId);
}

async function checkGpuFallback(page: Page, toggle: string, proof: ArtifactProof) {
  const gpu = proof.observation.webgl;
  assert.ok(gpu, 'Tier 2 observation is missing WebGL evidence');
  assert.equal(gpu.activeContexts, 1);
  assert.equal(gpu.maxDrawCallsPerFrame, 1);
  assert.equal(gpu.undisposedResourcesDelta, 0);
  assert.equal(gpu.pausedWhenHidden, true);
  assert.equal(gpu.reducedMotionZeroed, true);
  assert.ok(gpu.maxDomSyncDriftPx <= 0.5, `DOM projection drift: ${gpu.maxDomSyncDriftPx}px`);
  assert.ok(gpu.contextLostFallbackVisible && gpu.contextLostFallbackMs !== null && gpu.contextLostFallbackMs < 15,
    `Native WebGL2 loss to visible fallback: ${gpu.contextLostFallbackMs}ms`);

  const live = page.locator('[data-gpu-fallback="false"]').filter({ has: page.locator('canvas') }).first();
  const host = await live.elementHandle();
  try {
    await page.locator(toggle).click();
    await page.waitForFunction((element) => {
      if (element.getAttribute('data-gpu-fallback') !== 'true') return false;
      const vectors = element.querySelectorAll('svg[data-kaiwu-fallback], [data-kaiwu-fallback] svg');
      return Array.from(vectors).some((svg) => {
        const box = svg.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && svg.checkVisibility({ visibilityProperty: true, opacityProperty: true });
      });
    }, host);
  } finally {
    await host.dispose();
  }
  return `GPU switch revealed SVG, native context loss fallback ${gpu.contextLostFallbackMs}ms`;
}

async function checkScrolltideControls(page: Page) {
  const stage = page.locator(phaseAProbes['flagship-scrolltide-3d'].stage);
  const exhibits = stage.locator('article[data-stage]');
  assert.deepEqual(await exhibits.evaluateAll((cards) => cards.map((card) => card.getAttribute('data-stage'))),
    ['folder', 'bookmark', 'arc', 'slider', 'spotlight', 'ring']);
  for (const exhibit of await exhibits.all()) assert.equal(await exhibit.getByRole('slider').count(), 3);

  const folder = stage.locator('[data-stage="folder"]');
  const expanded = await folder.getAttribute('data-expanded');
  assert.equal(expanded, 'true');
  await folder.locator('button[data-active="true"]').press('Enter');
  assert.equal(await folder.getAttribute('data-expanded'), 'false');
  const arc = stage.locator('[data-stage="arc"]');
  const previous = await arc.getAttribute('data-active-index');
  await arc.locator('#st-arc-next').click();
  assert.notEqual(await arc.getAttribute('data-active-index'), previous);

  const slider = stage.locator('[data-stage="slider"]');
  const radius = slider.getByRole('slider').first();
  const initial = await radius.inputValue();
  await radius.press(initial === await radius.getAttribute('max') ? 'Home' : 'End');
  const changed = await radius.inputValue();
  assert.notEqual(changed, initial);
  assert.equal(await slider.getAttribute('data-radius'), changed);
  await slider.getByRole('button', { name: 'Reset', exact: true }).click();
  assert.equal(await radius.inputValue(), initial);
  assert.equal(await slider.getAttribute('data-radius'), initial);
  return 'six three-slider exhibits, folder toggle, arc advance and radius reset';
}

async function checkMomentControls(page: Page) {
  const stage = page.locator(phaseAProbes['v34-ui-moments-36'].stage);
  const cards = stage.locator('[data-moment-id]').filter({ visible: true });
  const ids = () => cards.evaluateAll((items) => items.map((item) => item.getAttribute('data-moment-id')).sort());
  const expected = Array.from({ length: 36 }, (_, index) => String(index + 1).padStart(2, '0'));
  assert.deepEqual(await ids(), expected);
  const filters = page.locator('[data-eu-id="eu_L2_um_controls"]');
  const tour = filters.locator('#um-auto-cycle');
  if (await tour.getAttribute('aria-pressed') === 'true') await tour.click();
  await filters.getByRole('button', { name: 'Controls', exact: true }).click();
  assert.equal(await cards.count(), 9);
  assert.equal(await cards.and(page.locator('[data-family="controls"]')).count(), 9);
  await filters.getByRole('button', { name: 'All 36', exact: true }).click();
  assert.deepEqual(await ids(), expected);

  const slow = filters.locator('#um-slow-toggle');
  await slow.click();
  assert.equal(await stage.getAttribute('data-speed'), '0.25x');
  assert.equal(await stage.evaluate((node) => getComputedStyle(node).getPropertyValue('--um-slow-scale').trim()), '4');
  const like = stage.locator('#um-like-toggle');
  const next = await like.getAttribute('aria-pressed') !== 'true';
  await like.click();
  assert.equal(await like.getAttribute('aria-pressed'), String(next));
  assert.equal(await stage.locator('[data-moment-id="04"]').getAttribute('data-state'), next ? 'liked' : 'unliked');
  return '36 specimens, nine Controls results, 0.25x motion and Like toggle';
}

export async function checkPhaseAInteraction(id: PhaseAFlagshipId, browser: Browser, artifact: ArtifactInput, proof: ArtifactProof) {
  const probe = phaseAProbes[id];
  return withArtifactPage(browser, artifact.artifactDir, async (page, open) => {
    await open();
    await page.locator(probe.anchor).waitFor();
    await measureFlagshipFlip(page, id);
    let interaction: string;
    if (id === 'flagship-atelier-os' || id === 'flagship-kinetix-studio') {
      const atelier = id === 'flagship-atelier-os';
      const prefix = atelier ? 'at' : 'kx';
      const routes = atelier ? ['overview', 'studio', 'finance', 'team', 'archive', 'settings']
        : ['telemetry', 'pipelines', 'latency', 'nodes', 'logs', 'policy'];
      await checkRouteButtons(page, id, `[data-eu-id="eu_L2_${prefix}_route_dock"]`,
        routes.map((route) => `eu_L4_${prefix}_route_${route}`),
        { selector: probe.stage, attribute: atelier ? 'data-route' : 'data-state' });
      interaction = 'six L4 routes selected and displayed in the stage';
    } else if (id === 'flagship-scrolltide-3d') {
      interaction = await checkScrolltideControls(page);
    } else if (id === 'v34-ui-moments-36') {
      interaction = await checkMomentControls(page);
    } else if (id === 'flagship-spatial-editorial') {
      interaction = await checkGpuFallback(page, '#ae-gpu-toggle', proof);
    } else {
      // Aurora and Kevin expose the GPU control inside their field labs.
      await probe.interact(page);
      interaction = await checkGpuFallback(page, id === 'v34-defined-aurora' ? '#df-gpu-toggle' : '#kf-gpu-toggle', proof);
    }
    const dialog = page.locator(probe.dialog);
    if (!await dialog.isVisible()) await probe.interact(page);
    await checkEscapeFocus(page, dialog, page.locator(probe.trigger));
    return `${interaction}, ${probe.flipSteps.length} WAAPI layouts, dialog focus trap and Escape restoration`;
  }, { reducedMotion: 'no-preference' });
}

const shotSpecs = [
  ['1440_default', 1440, 900], ['1440_interactive', 1440, 900], ['1440_alt_theme', 1440, 900],
  ['768_tablet', 768, 1024], ['390_mobile', 390, 844],
] as const;

async function interactiveShot(page: Page, id: FlagshipId) {
  if (id === veltrixId) {
    await flagshipProbes[id]!.prepareFlip!(page);
  } else if (id === edithId) {
    await page.locator('button[data-eu-id="eu_L2_ed_inspect_btn"]').click();
    await page.locator(edithInspector).waitFor();
  } else if (id === quadrupoleId) {
    await page.locator('button[data-tier-choice="instanced_mesh"]').click();
    await page.locator('button[data-tier-choice="instanced_mesh"][aria-pressed="true"]').waitFor();
    await page.locator('#qp-spec-trigger').click();
    await page.locator('dialog[data-eu-id="eu_L1_qp_spec_dialog"][open]').waitFor();
  } else if (id === kineticId) {
    await flagshipProbes[id]!.interact(page);
  } else if (id === talmoId) {
    await page.locator('button[data-eu-id="eu_L2_tm_book_trigger"]').click();
    await page.locator('[data-eu-id="eu_L1_tm_book_dialog"]').waitFor();
  } else if (id === codeXrId || id === havenId || id === refractId) {
    await openBatch2Dialog(page, id);
  } else {
    const probe = dialogLayoutProbes[id];
    await probe.interact(page);
    assert.equal(await page.locator(probe.dialog).count(), 1, `${id} interactive shot requires one open dialog`);
  }
}

export async function captureFlagshipShots(environment: GateEnvironment, browser: Browser, id: FlagshipId,
  contract: EUContractGraph, artifact: ArtifactInput,
) {
  const probe = flagshipProbes[id]!;
  const legacy = probe.legacy;
  const capture = async (page: Page, label: string, width: number, height: number) => {
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await waitForFrames(page, 2);
    await page.evaluate(async () => {
      const deadline = performance.now() + 950;
      const pending = document.getAnimations()
        .filter((animation) => {
          if (animation.playState !== 'running' && animation.playState !== 'pending') return false;
          const timing = animation.effect?.getComputedTiming();
          return timing !== undefined && Number.isFinite(timing.endTime ?? Infinity);
        })
        .map((animation) => animation.finished.catch(() => undefined));
      if (pending.length) {
        const remaining = Math.max(0, deadline - performance.now());
        await Promise.race([Promise.all(pending), new Promise((resolve) => setTimeout(resolve, remaining))]);
      }
    });
    await waitForFrames(page, 3);
    const image = await page.screenshot({ type: 'png', scale: 'css' });
    return { image, label, file: `${label}.png`, width, height, sha256: sha256Hex(image) };
  };
  const captures = await withArtifactPage(browser, artifact.artifactDir, async (page, open) => {
    const result = [];
    for (const [label, width, height] of shotSpecs) {
      await page.setViewportSize({ width, height });
      await open();
      await page.locator(probe.anchor).waitFor();
      if (label === '1440_interactive') await interactiveShot(page, id);
      if (label === '1440_alt_theme') {
        const initial = await page.locator('html').getAttribute('data-theme');
        assert.ok(initial === 'light' || initial === 'dark', `${id} did not apply an initial theme`);
        const alternate = initial === 'light' ? 'dark' : 'light';
        if (id === veltrixId) {
          const compiled = await buildSingleFileHtml({ contract, fontMode: 'inline', includeBridge: false, mode: alternate });
          const alternateArtifact = await writeStandalone(environment.scratch, compiled.html, compiled.artifactHash);
          result.push(await withArtifactPage(browser, alternateArtifact.artifactDir, async (alternatePage, openAlternate) => {
            await openAlternate();
            await alternatePage.locator(probe.anchor).waitFor();
            assert.equal(await alternatePage.locator('html').getAttribute('data-theme'), alternate);
            assert.equal(await alternatePage.locator('html').evaluate((node) => getComputedStyle(node).colorScheme), alternate);
            return capture(alternatePage, label, width, height);
          }, { viewport: { width, height } }));
          continue;
        }
        await page.locator(themeSelectors[id]).click();
        await page.waitForFunction((mode) => document.documentElement.dataset.theme === mode &&
          getComputedStyle(document.documentElement).colorScheme === mode, alternate);
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.equal(overflow, 0, `${id} ${label} overflow`);
      result.push(await capture(page, label, width, height));
    }
    return result;
  }, { reducedMotion: 'no-preference' });

  let legacyEvidence: { sourceSha256: string; renderHash: string } | undefined;
  if (legacy) {
    const bytes = await readFile(path.join(DEFAULT_TEMPLATE_ROOT, id, 'template.html'));
    const { html } = await injectInlineFonts(bytes.toString('utf8'));
    const comparison = await writeStandalone(environment.scratch, html, hashCanonical(html));
    legacyEvidence = { sourceSha256: sha256Hex(bytes), renderHash: comparison.artifactHash };
    captures.push(await withArtifactPage(browser, comparison.artifactDir, async (page, open) => {
      await open();
      await page.locator(legacy.anchor).waitFor();
      return capture(page, 'legacy_1440', 1440, 900);
    }, { viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' }));
  }

  const archive = path.join(environment.repoRoot, '.kaiwu-data', 'visual-review', id);
  await mkdir(archive, { recursive: true });
  const shotsDir = await mkdtemp(path.join(archive, 'rebirth-'));
  try {
    assert.equal(new Set(captures.map(({ sha256 }) => sha256)).size, legacy ? 6 : 5, `${id} repeated a screenshot`);
    for (const { image, file } of captures) await writeFile(path.join(shotsDir, file), image, { flag: 'wx' });
    const report = {
      projectId: id, artifactHash: artifact.artifactHash, visualContractHash: computeVisualContractHash(contract),
      observedAt: new Date().toISOString(), controlActivated: true, ...(legacyEvidence && { legacy: legacyEvidence }),
      shots: captures.map(({ image: _image, ...metadata }) => metadata),
    };
    const reportPath = path.join(shotsDir, 'visual-report.json');
    await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
    assert.deepEqual(JSON.parse(await readFile(reportPath, 'utf8')), report);
    assert.deepEqual((await readdir(shotsDir)).sort(), ['visual-report.json', ...report.shots.map(({ file }) => file)].sort());
    for (const { file, width, height, sha256 } of report.shots) {
      const png = await readFile(path.join(shotsDir, file));
      assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
      assert.equal(png.toString('ascii', 12, 16), 'IHDR');
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height], file);
      assert.equal(sha256Hex(png), sha256, file);
    }
    return shotsDir;
  } catch (error) {
    await rm(shotsDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
    throw error;
  }
}
