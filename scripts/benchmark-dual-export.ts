import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium, type Browser, type Page } from 'playwright-core';
import { renderDualStandalone } from '../apps/workbench/server/dual-project-runner.js';
import {
  DEFAULT_TEMPLATE_ROOT, getTemplateManifestEntry, parseTemplateContract, readTemplateSource,
} from '../apps/workbench/server/v34-templates.js';
import { hashCanonical } from '../packages/core-contracts/src/index.js';
import { injectInlineFonts } from '../packages/fonts/src/index.js';
import { resolveLocalChromiumPath } from '../packages/verifier/src/index.js';
import { repoRoot } from './dual-artifact-evidence.js';

type Variant = 'legacy-vanilla' | 'v36-react-csr' | 'v36-react-prerender';
type Timings = { firstPaintMs: number; firstInteractiveMs: number; flipFramesMs: number[] };
declare global {
  interface Window {
    __kaiwuBenchFirstFold?: number;
    __kaiwuBenchFlip?: Promise<number[]>;
  }
}

const hero = '[data-eu-id="eu_L2_vx_hero_mrr"]';
const metric = `${hero} .vx-kpi-val`;
const budget = { firstPaintMs: 2_000, firstInteractiveMs: 2_500, flipP95FrameMs: 40 };

function percentile(values: number[], ratio: number) {
  assert.ok(values.length && values.every((value) => Number.isFinite(value) && value > 0));
  return Number([...values].sort((a, b) => a - b)[Math.ceil(values.length * ratio) - 1]!.toFixed(2));
}

async function measureFlip(page: Page, layout: 'spotlight' | 'analyst') {
  const choiceJson = JSON.stringify(layout);
  await page.evaluate(`(() => {
    const choice = ${choiceJson};
    window.__kaiwuBenchFlip = new Promise((resolve, reject) => {
      const selector = 'button[data-layout-choice="' + choice + '"]';
      const onClick = (event) => {
        if (!(event.target instanceof Element) || !event.target.closest(selector)) return;
        document.removeEventListener('click', onClick, true);
        const start = performance.now();
        const frames = [];
        let last = start;
        const tick = (now) => {
          const dashboard = document.querySelector('.vx-dashboard');
          const active = Array.from(dashboard?.children ?? []).some((child) =>
            child.getAnimations().some((animation) => (animation.playState === 'running' || animation.pending) &&
              !(animation instanceof CSSAnimation || animation instanceof CSSTransition) &&
              animation.effect instanceof KeyframeEffect &&
              animation.effect.getKeyframes().some((frame) => typeof frame.transform === 'string' && frame.transform !== 'none')));
          if (active && document.documentElement.dataset.layout === choice) {
            if (now > last) frames.push(now - last);
            last = now;
          } else if (frames.length) {
            resolve(frames);
            return;
          }
          if (now - start > 2000) {
            reject(new Error('No complete FLIP animation observed for ' + choice));
            return;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      };
      document.addEventListener('click', onClick, true);
    });
    void window.__kaiwuBenchFlip.catch(() => undefined);
  })()`);
  await page.locator(`button[data-layout-choice="${layout}"]`).click();
  const frames = await page.evaluate(() => window.__kaiwuBenchFlip!);
  assert.ok(frames.length >= 3, `Insufficient displayed FLIP frames for ${layout}`);
  assert.equal(await page.locator('html').getAttribute('data-layout'), layout);
  return frames;
}

async function measure(browser: Browser, origin: string, variant: Variant) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1,
    reducedMotion: 'no-preference', serviceWorkers: 'block',
  });
  const externalRequests: string[] = [];
  const consoleErrors: string[] = [];
  try {
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === origin || url.protocol === 'data:' || url.protocol === 'blob:') await route.continue();
      else {
        externalRequests.push(url.href);
        await route.abort();
      }
    });
    const page = await context.newPage();
    page.on('console', (entry) => { if (entry.type() === 'error') consoleErrors.push(entry.text()); });
    page.on('pageerror', (error) => consoleErrors.push(error.message));
    await page.addInitScript({
      content: `(() => {
        const selector = ${JSON.stringify(hero)};
        const firstFold = () => {
          const element = document.querySelector(selector);
          if (element?.checkVisibility({ checkVisibilityCSS: true }) && element.getBoundingClientRect().height > 0) {
            requestAnimationFrame(() => { window.__kaiwuBenchFirstFold = performance.now(); });
            return;
          }
          requestAnimationFrame(firstFold);
        };
        requestAnimationFrame(firstFold);
      })();`,
    });
    const response = await page.goto(`${origin}/${variant}.html`, { waitUntil: 'commit' });
    assert.ok(response?.ok(), `Could not load ${variant}`);
    await page.waitForFunction(() => Boolean(window.__kaiwuBenchFirstFold));
    const before = await page.locator(metric).innerText();
    assert.ok(before.trim());
    await page.getByRole('tab', { name: '7D', exact: true }).click();
    const responseTime = await page.waitForFunction(({ selector, previous }) => {
      const active = document.querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim();
      const text = document.querySelector(selector)?.textContent?.trim();
      return active === '7D' && text && text !== previous.trim() ? performance.now() : false;
    }, { selector: metric, previous: before });
    const firstInteractiveMs = await responseTime.jsonValue() as number;
    await responseTime.dispose();
    await page.getByRole('button', { name: 'Customize', exact: true }).click();
    await page.getByRole('dialog', { name: 'Customize', exact: true }).waitFor({ state: 'visible' });
    const flipFramesMs = [...await measureFlip(page, 'spotlight'), ...await measureFlip(page, 'analyst')];
    const firstPaintMs = await page.evaluate(() => {
      const contentfulPaint = performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
      return Math.max(contentfulPaint ?? 0, window.__kaiwuBenchFirstFold!);
    });
    return { firstPaintMs, firstInteractiveMs, flipFramesMs, externalRequests, consoleErrors };
  } finally {
    await context.close();
  }
}

async function main() {
  const id = 'flagship-veltrix-revenue';
  const entry = getTemplateManifestEntry(id);
  assert.equal(entry?.format, 'v36-dual');
  const contract = parseTemplateContract(entry, readTemplateSource(entry).contractJson);
  const original = await readFile(path.join(DEFAULT_TEMPLATE_ROOT, id, 'template.html'), 'utf8');
  const legacy = (await injectInlineFonts(original)).html;
  const variants: Array<[Variant, { html: string; artifactHash: string }]> = [
    ['legacy-vanilla', { html: legacy, artifactHash: hashCanonical(legacy) }],
    ['v36-react-csr', await renderDualStandalone(contract, undefined, 'csr')],
    ['v36-react-prerender', await renderDualStandalone(contract, undefined, 'prerender')],
  ];
  const routes = new Map(variants.map(([name, { html }]) => [`/${name}.html`, html]));
  const server = createServer((request, response) => {
    const html = routes.get(request.url ?? '');
    if (request.url === '/favicon.ico') response.writeHead(204).end();
    else if (request.method !== 'GET' || html === undefined) response.writeHead(404).end();
    else response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(html);
  });
  const executablePath = resolveLocalChromiumPath();
  assert.ok(executablePath, 'Local Chromium is required');
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  let browser: Browser | undefined;
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const origin = `http://127.0.0.1:${address.port}`;
    browser = await chromium.launch({ executablePath, headless: true });
    const runs = new Map<Variant, Array<Awaited<ReturnType<typeof measure>>>>();
    for (let round = 0; round < variants.length; round++) {
      for (let offset = 0; offset < variants.length; offset++) {
        const [variant] = variants[(round + offset) % variants.length]!;
        const previous = runs.get(variant) ?? [];
        previous.push(await measure(browser, origin, variant));
        runs.set(variant, previous);
      }
    }
    const measurements = variants.map(([variant, { html, artifactHash }]) => {
      const samples: (Timings & { externalRequests: string[]; consoleErrors: string[] })[] = runs.get(variant)!;
      return {
        variant, artifactHash,
        rawBytes: Buffer.byteLength(html), gzipBytes: gzipSync(html).length,
        firstPaintMs: percentile(samples.map((sample) => sample.firstPaintMs), 0.5),
        firstInteractiveMs: percentile(samples.map((sample) => sample.firstInteractiveMs), 0.5),
        flipP95FrameMs: percentile(samples.flatMap((sample) => sample.flipFramesMs), 0.95),
        consoleErrors: samples.flatMap((sample) => sample.consoleErrors),
        externalRequests: samples.flatMap((sample) => sample.externalRequests),
        samples,
      };
    });
    console.table(measurements.map(({ samples, artifactHash, consoleErrors, externalRequests, ...metrics }) => ({
      ...metrics, consoleErrors: consoleErrors.length, externalRequests: externalRequests.length,
    })));
    const report = path.join(repoRoot, '.kaiwu-data', 'benchmarks', 'veltrix-dual-bench.json');
    await mkdir(path.dirname(report), { recursive: true });
    await writeFile(report, JSON.stringify({
      projectId: id, contractRevision: contract.revision, chromiumVersion: browser.version(), recordedAt: new Date().toISOString(),
      viewport: { width: 1440, height: 900, deviceScaleFactor: 1 }, budget, measurements,
    }, null, 2) + '\n');
    const csr = measurements.find(({ variant }) => variant === 'v36-react-csr')!;
    assert.deepEqual(csr.consoleErrors, []);
    assert.deepEqual(csr.externalRequests, []);
    for (const key of Object.keys(budget) as Array<keyof typeof budget>) {
      assert.ok(csr[key] <= budget[key], `CSR ${key}=${csr[key]} exceeded the ${budget[key]} ms budget`);
    }
    console.log(`[PASS] ${report}`);
  } finally {
    try {
      await browser?.close();
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
