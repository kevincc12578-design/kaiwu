import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { chromium, type Browser } from 'playwright-core';
import { renderDualStandalone } from '../apps/workbench/server/dual-project-runner.js';
import {
  DEFAULT_TEMPLATE_ROOT, loadTemplateManifestEntries, parseTemplateContract, readTemplateSource, type TemplateManifestEntry,
} from '../apps/workbench/server/v34-templates.js';
import { hashCanonical } from '../packages/core-contracts/src/index.js';
import { injectInlineFonts } from '../packages/fonts/src/index.js';
import { resolveLocalChromiumPath } from '../packages/verifier/src/index.js';
import { repoRoot } from './dual-artifact-evidence.js';
import { flagshipProbes, measureFlagshipFlip } from './dual-export-probes.js';

type Variant = 'legacy-vanilla' | 'v36-react-csr' | 'v36-react-prerender';

declare global {
  interface Window { __kaiwuBenchFirstFold?: number }
}

const viewport = { width: 1440, height: 900, deviceScaleFactor: 1 };
const budget = { firstPaintMs: 2_000, firstInteractiveMs: 2_500, flipP95FrameMs: 40 };

function percentile(values: number[], ratio: number) {
  assert.ok(values.length && values.every((value) => Number.isFinite(value) && value > 0));
  return Number([...values].sort((a, b) => a - b)[Math.ceil(values.length * ratio) - 1]!.toFixed(2));
}

async function measure(browser: Browser, origin: string, projectId: string, variant: Variant) {
  const probe = flagshipProbes[projectId]!;
  const variantProbe = variant === 'legacy-vanilla' ? probe.legacy ?? probe : probe;
  const { deviceScaleFactor, ...size } = viewport;
  const context = await browser.newContext({
    viewport: size, deviceScaleFactor, reducedMotion: 'no-preference', serviceWorkers: 'block',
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
    page.setDefaultTimeout(8_000);
    page.on('console', (entry) => { if (entry.type() === 'error') consoleErrors.push(entry.text()); });
    page.on('pageerror', (error) => consoleErrors.push(error.message));
    await page.addInitScript({
      content: `(() => {
        const selector = ${JSON.stringify(variantProbe.anchor)};
        const firstFold = () => {
          const element = document.querySelector(selector);
          const rect = element?.getBoundingClientRect();
          if (rect && rect.width > 0 && rect.height > 0 && rect.top < innerHeight && rect.bottom > 0 &&
              rect.left < innerWidth && rect.right > 0 && element.checkVisibility({ visibilityProperty: true })) {
            requestAnimationFrame(() => { window.__kaiwuBenchFirstFold = performance.now(); });
            return;
          }
          requestAnimationFrame(firstFold);
        };
        requestAnimationFrame(firstFold);
      })();`,
    });
    const response = await page.goto(`${origin}/${variant}.html`, { waitUntil: 'commit' });
    assert.ok(response?.ok(), `Could not load ${projectId} ${variant}`);
    await page.waitForFunction(() => Boolean(window.__kaiwuBenchFirstFold));
    const firstInteractiveMs = await variantProbe.interact(page);
    const flipSupported = variant !== 'legacy-vanilla' || probe.legacyFlip;
    const flipFramesMs = flipSupported ? await measureFlagshipFlip(page, projectId) : [];
    const firstPaintMs = await page.evaluate(() => {
      const contentfulPaint = performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
      return Math.max(contentfulPaint ?? 0, window.__kaiwuBenchFirstFold!);
    });
    return { firstPaintMs, firstInteractiveMs, flipSupported, flipFramesMs, externalRequests, consoleErrors };
  } finally {
    await context.close();
  }
}

async function benchmark(browser: Browser, entry: TemplateManifestEntry, benchmarkRunId: string, reportDir: string) {
  const id = entry.projectId;
  const probe = flagshipProbes[id];
  assert.ok(probe, `Missing benchmark probe configuration for ${id}`);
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
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const origin = `http://127.0.0.1:${address.port}`;
    const runs = new Map<Variant, Array<Awaited<ReturnType<typeof measure>>>>(variants.map(([name]) => [name, []]));
    for (const round of [0, 1, 2]) {
      for (let offset = 0; offset < variants.length; offset++) {
        const [variant] = variants[(round + offset) % variants.length]!;
        runs.get(variant)!.push(await measure(browser, origin, id, variant));
      }
    }

    const measurements = variants.map(([variant, { html, artifactHash }]) => {
      const samples = runs.get(variant)!;
      const flipSupported = samples.every((sample) => sample.flipSupported);
      return {
        variant, artifactHash, flipSupported,
        rawBytes: Buffer.byteLength(html), gzipBytes: gzipSync(html).length,
        firstPaintMs: percentile(samples.map((sample) => sample.firstPaintMs), 0.5),
        firstInteractiveMs: percentile(samples.map((sample) => sample.firstInteractiveMs), 0.5),
        flipP95FrameMs: flipSupported ? percentile(samples.flatMap((sample) => sample.flipFramesMs), 0.95) : null,
        consoleErrors: samples.flatMap((sample) => sample.consoleErrors),
        externalRequests: samples.flatMap((sample) => sample.externalRequests),
        samples,
      };
    });
    console.table(measurements.map(({ samples, artifactHash, consoleErrors, externalRequests, ...metrics }) => ({
      ...metrics, consoleErrors: consoleErrors.length, externalRequests: externalRequests.length,
    })));
    const report = path.join(reportDir, probe.reportFile);
    await mkdir(path.dirname(report), { recursive: true });
    await writeFile(report, JSON.stringify({
      projectId: id, contractRevision: contract.revision, benchmarkRunId, chromiumVersion: browser.version(), recordedAt: new Date().toISOString(),
      viewport, budget, measurements,
    }, null, 2) + '\n');

    for (const measurement of measurements) {
      const label = `${id} ${measurement.variant}`;
      assert.deepEqual(measurement.consoleErrors, [], label);
      assert.deepEqual(measurement.externalRequests, [], label);
      assert.ok(measurement.firstInteractiveMs >= measurement.firstPaintMs, `${label} interaction preceded first paint`);
      for (const key of Object.keys(budget) as Array<keyof typeof budget>) {
        const value = measurement[key];
        if (key === 'flipP95FrameMs' && !measurement.flipSupported) continue;
        assert.ok(value !== null && value <= budget[key], `${label} ${key}=${value} exceeded ${budget[key]}ms`);
      }
    }
    console.log(`[PASS] ${report}`);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

async function main() {
  const { values } = parseArgs({ options: { project: { type: 'string' }, 'report-dir': { type: 'string' } } });
  const reportDir = values['report-dir'] === undefined
    ? path.join(repoRoot, '.kaiwu-data', 'benchmarks') : path.resolve(values['report-dir']);
  const entries = loadTemplateManifestEntries().filter((entry) => entry.format === 'v36-dual' &&
    (values.project === undefined || entry.projectId === values.project));
  assert.ok(entries.length, values.project === undefined ? 'No v36-dual templates' : `Not a v36-dual project: ${values.project}`);
  const executablePath = resolveLocalChromiumPath();
  assert.ok(executablePath, 'Local Chromium is required');
  const benchmarkRunId = randomUUID();
  // Restart Chromium every 4 templates (<= 8 spec ceiling) to keep SwiftShader frame pacing clean across the template catalog.
  const batchSize = 4;
  const errors: unknown[] = [];
  for (let start = 0; start < entries.length; start += batchSize) {
    const browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-unsafe-swiftshader'] });
    try {
      for (const entry of entries.slice(start, start + batchSize)) {
        try {
          await benchmark(browser, entry, benchmarkRunId, reportDir);
        } catch (error) {
          errors.push(error);
        }
      }
    } finally {
      await browser.close();
    }
  }
  if (errors.length) throw new AggregateError(errors, 'Dual export benchmarks failed');
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
