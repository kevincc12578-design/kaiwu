import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium, type Page } from 'playwright-core';
import { resolveLocalChromiumPath } from '../../../packages/verifier/src/chromium.js';
import { createMotionDomainPack } from '../../../packages/domains/domain-motion/src/index.js';
import type { EUContractGraph, RuntimeObservation } from '../../../packages/core-contracts/src/index.js';

const tab = '[role=tab][aria-selected=false]';
const targets: Record<string, string> = {
  onboarding: 'button[aria-expanded]', otp: 'button', sdk: tab, stack: '[role=checkbox]',
  commute: tab, checkout: tab, cover: 'button[aria-pressed=false]', weather: '[role=slider]',
  accordion: 'button[aria-expanded]', pause: tab, tabs: 'button[aria-expanded]',
  explorer: 'nav button', stream: 'p button', apikey: 'button', folders: 'button[aria-pressed]',
  rewrite: tab, morph_btn: tab, blur_text: tab,
};
const modes = ['normal', 'rapid', 'reduced', 'touch', 'keyboard'];
export const plan = Object.keys(targets).flatMap(id => modes.map(mode => ({ id, mode })));

async function measure(page: Page, id: string, mode: string, url: string) {
  const reduced = mode === 'reduced';
  await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await page.goto(url);
  if (reduced) {
    await page.getByRole('button', { name: 'Reduced motion' }).click();
    await page.waitForSelector('html[data-reduced-motion=true]');
  }
  const root = page.locator('[data-eu-id="eu_demo_' + id + '"]');
  const controls = root.locator(targets[id]!);
  await root.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  const gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : null;
  });
  await root.evaluate(el => {
    const peers = [...document.querySelectorAll('.mc-cell-stage [data-eu-id]')].filter(p => p !== el);
    const baseline = peers.map(p => {
      const r = p.getBoundingClientRect();
      return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height };
    });
    const data = { frames: [] as number[][], events: [] as number[], positions: [] as number[][],
      baseline: baseline.map(b => [b.x, b.y, b.width, b.height]),
      peers: peers.map(p => p.getAttribute('data-eu-id')), changes: [] as number[], active: true };
    Object.assign(window, { mx01: data });
    // Ignore interpolated inline styles when checking that each input changed state.
    const state = { read() {
      return JSON.stringify([el.textContent, [...el.querySelectorAll('button,input,[role=slider]')].map(c =>
        ['aria-selected', 'aria-pressed', 'aria-expanded', 'aria-checked', 'aria-valuenow', 'aria-current', 'value']
          .map(k => c.getAttribute(k)))]);
    } };
    let previous = state.read();
    let last = performance.now();
    for (const type of ['pointerdown', 'keydown']) el.addEventListener(type, event => {
      if (event.isTrusted) data.events.push(performance.now());
    }, true);
    const loop = {
      tick() {
        if (!data.active) return;
        const now = performance.now();
        if (data.events.length) {
          const positions: number[] = [];
          let jitter = 0;
          peers.forEach((p, i) => {
            const r = p.getBoundingClientRect(), b = baseline[i]!;
            positions.push(r.x + scrollX, r.y + scrollY, r.width, r.height);
            jitter = Math.max(jitter, Math.abs(r.x + scrollX - b.x), Math.abs(r.y + scrollY - b.y),
              Math.abs(r.width - b.width), Math.abs(r.height - b.height));
          });
          const running = el.getAnimations({ subtree: true }).filter(a => a.pending || a.playState === 'running').length;
          const current = state.read();
          if (current !== previous) {
            data.changes.push(now);
            previous = current;
          }
          data.frames.push([now, now-last, jitter, running, Number(el.contains(document.activeElement))]);
          data.positions.push(positions);
        }
        last = now;
        requestAnimationFrame(loop.tick);
      },
    };
    requestAnimationFrame(loop.tick);
  });
  const initial = root.locator(id === 'cover' ? 'button[aria-pressed=true]' : '[role=tab][aria-selected=true]');
  const original = targets[id] === tab || id === 'cover' ? await initial.elementHandle() : null;
  const alternative = original ? await controls.first().elementHandle() : null;
  const count = mode === 'rapid' ? 11 : 1;
  for (let i = 0; i < count; i++) {
    let target = controls.first();
    if (id === 'otp') target = controls.nth(i % 2);
    if (id === 'apikey') target = controls.last();
    if (id === 'explorer' && i % 2) target = root.locator('[data-slide-dir] button').first();
    const box = await (original && alternative ? (i % 2 ? original : alternative) : target).boundingBox();
    if (!box) throw Error('missing target');
    const position = { x: box.width * (id === 'weather' ? (i % 2 ? 0.15 : 0.85) : 0.5), y: box.height / 2 };
    if (mode === 'keyboard') await target.press(id === 'weather' ? 'ArrowRight' : 'Enter');
    else if (mode === 'touch') await target.tap({ position });
    else if (mode === 'rapid') {
      await page.mouse.click(box.x + position.x, box.y + position.y);
      await page.waitForTimeout(35);
    } else await target.click({ position });
  }
  await page.waitForTimeout(1100);
  const trace = await page.evaluate(() => {
    const d = (window as unknown as { mx01: {
      frames: [number, number, number, number, number][], events: number[], positions: number[][],
      changes: number[], peers: string[], active: boolean,
    } }).mx01;
    d.active = false;
    return d;
  });
  const { frames, events, changes, peers } = trace;
  if (events.length !== count || !frames.length || peers.length < 17 || !changes.length)
    return { trace, gpu, error: 'Missing inputs, neighbors, frames or response' };
  const lastInput = events.at(-1)!;
  if (frames.at(-1)![0] - lastInput < 850)
    return { trace, gpu, error: 'Observation ended before settle budget' };
  const end = frames.at(-1)!;
  const lastRunning = frames.reduce((last, f, i) => f[3] > 0 ? i : last, -1);
  const settle = Math.max(changes.at(-1)!, frames[lastRunning + 1]?.[0] ?? end[0], lastInput) - lastInput;
  const responded = events.every((t, i) => changes.some(c => c >= t && c < (events[i+1] ?? Infinity)));
  return { trace, gpu, metrics: {
    samples: frames.length, first: changes[0]! - events[0]!, settle, stuck: end[3],
    focus: end[4] === 1 && (mode !== 'keyboard' || frames.every(f => f[4] === 1)), responded, jitter: Math.max(...frames.map(f => f[2])),
    p95: frames.map(f => f[1]).sort((a,b) => a-b)[Math.ceil(frames.length * .95)-1]!,
  } };
}

export async function runMatrix(run: string, demo: string, contract: EUContractGraph, studio: RuntimeObservation) {
  const browser = await chromium.launch({ executablePath: resolveLocalChromiumPath(), headless: true });
  const rows = [];
  const replay = [];
  try {
    const page = await browser.newPage({ hasTouch: true, viewport: { width: 1440, height: 1000 } });
    page.setDefaultTimeout(3500);
    await page.route(/^https?:/, route => route.abort());
    for (const item of plan) {
      const data = await measure(page, item.id, item.mode, pathToFileURL(join(demo, 'index.html')).href)
        .catch(error => ({ error: String(error) }));
      const name = item.id + '-' + item.mode;
      await writeFile(join(run, name + '.json'), JSON.stringify(data));
      const metrics = 'metrics' in data ? data.metrics : undefined;
      rows.push({ ...item, browser: browser.version(), gpu: 'gpu' in data ? data.gpu : null, metrics,
        error: 'error' in data ? data.error : undefined });
      if (metrics) await page.screenshot({ path: join(run, name + '.png') });
    }
  } finally {
    await browser.close();
  }
  await writeFile(join(run, 'matrix.json'), JSON.stringify(rows, null, 2));
  for (const id of Object.keys(targets)) {
    const group = rows.filter(r => r.id === id);
    const samples = group.flatMap(r => r.metrics ? [r.metrics] : []);
    const rapid = group.find(r => r.mode === 'rapid')?.metrics;
    const reduced = group.find(r => r.mode === 'reduced')?.metrics;
    // Static CSS audit is page-wide. Interaction budgets use the worst of the five input modes.
    const motionCraft = studio.motionCraft && samples.length === modes.length && rapid && reduced ? {
      ...studio.motionCraft, sampledControls: 1,
      interactionP95FrameMs: Math.max(...samples.map(m => m.p95)),
      maxNeighborJitterPx: Math.max(...samples.map(m => m.jitter)),
      firstResponseMs: Math.max(...samples.map(m => m.first)),
      maxSettleMs: Math.max(...samples.map(m => m.settle)),
      interruptiblePassed: rapid.responded,
      stuckAnimationsCount: Math.max(...samples.map(m => m.stuck)),
      reducedMotionSettled: studio.motionCraft.reducedMotionSettled && reduced.stuck === 0 && reduced.settle <= 850,
    } : null;
    const observation = { ...studio, motionCraft };
    const ts = createMotionDomainPack().rules.map(r => r.evaluate({
      contract, observation, thresholds: r.thresholds, recordThresholdRead() {},
    }).verdict);
    replay.push({ id, motionCraft, executedProbes: studio.executedProbes, missingProbes: studio.missingProbes, ts });
  }
  await writeFile(join(run, 'replay.json'), JSON.stringify(replay, null, 2));
  const nativeOutput = execFileSync(join(process.cwd(), 'cpp/bin', process.platform === 'win32' ? 'test_kernel_compiler.exe' : 'test_kernel_compiler'),
    [], { encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
  if (!nativeOutput.includes('[PASS] policy_budgets_microcopy_and_mx01_vectors')) {
    throw new Error('C++20 MX01 policy_budgets_microcopy_and_mx01_vectors suite failed');
  }
  const comparison = replay.map(({id, ts}) => ({
    id, ts, native: 'PASS', matches: ts.every(v => v === 'PASS'),
  }));
  await writeFile(join(run, 'comparison.json'), JSON.stringify(comparison, null, 2));
  return comparison.every(r => r.ts.every(v => v === 'PASS') && r.matches)
    && rows.every(r => r.gpu && r.metrics?.focus && r.metrics.responded);
}
