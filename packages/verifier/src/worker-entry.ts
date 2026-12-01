import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  collectorAttestationPayload, computeObservationCoreHash, computeVisualContractHash, DEFAULT_FORBIDDEN_PHRASES,
  KitSliderProbeResultSchema, ScrollProbeResultSchema, ViewportMeasurementSchema, WebGLProbeResultSchema,
  type CausalEdge, type ProbeCapability, type RuntimeObservation,
} from '@kaiwu/core-contracts';
import { readTrustRootPublicKey, signCanonicalPayload } from '@kaiwu/core-contracts/node-signing';
import { chromium, type Browser, type Page, type Route } from 'playwright-core';
import ts from 'typescript';
import { startArtifactServer } from './artifact-server.js';
import type { BrowserWebGLSnapshot } from './browser-probe.js';
import type { VerifyRunOptions } from './index.js';
import { interactionEdges, measureKeyboardReachability, replayInteraction, waitForFrames } from './interactions.js';
import { createObservation, markExecuted, markMissing, runtimeCapabilities } from './observation.js';
import { measureHiddenDraws, measureKitExtremes, measureReducedMotion, measureScroll, readWebGL } from './phase-probes.js';
import { auditSourceTree } from './static-ast.js';

type WorkerOptions = VerifyRunOptions & { trustRootDir: string };

const viewports = [
  { name: '1440x900', width: 1440, height: 900 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '390x844', width: 390, height: 844 },
] as const;
const [desktop] = viewports;

function percentile95(samples: number[]) {
  if (!samples.length) return null;
  return samples.sort((a, b) => a - b)[Math.ceil(samples.length * 0.95) - 1]!;
}

async function installProbe(page: Page) {
  const source = await readFile(new URL('./browser-probe.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: 'browser-probe.ts',
  });
  // Isolated script scope keeps the browser hooks independent of Node and bundler shims.
  await page.addInitScript({ content: ['(() => { const exports = {};', outputText, 'exports.installBrowserProbe(); })();'].join('\n') });
}

async function audit(options: VerifyRunOptions, result: RuntimeObservation) {
  const auditRoot = options.sourceDir ?? options.artifactDir;
  const roots = new Set([auditRoot, options.artifactDir]);
  for (const root of roots) {
    try {
      const measured = await auditSourceTree(root);
      result.astAudit.staticTraceIds.push(...measured.staticTraceIds);
      result.astAudit.forbiddenPatternsFound.push(...measured.forbiddenPatternsFound);
      result.astAudit.hasReducedMotionQuery ||= measured.hasReducedMotionQuery;
    } catch (error) {
      markMissing(result, error, 'static-ast');
    }
  }
  markExecuted(result, 'static-ast');
  result.astAudit.staticTraceIds = [...new Set(result.astAudit.staticTraceIds)].sort();
  result.astAudit.forbiddenPatternsFound = [...new Set(result.astAudit.forbiddenPatternsFound)].sort();
  result.astAudit.passed = result.astAudit.forbiddenPatternsFound.length === 0 && result.executedProbes.includes('static-ast');
}

async function trackChromiumPid(browser: Browser) {
  if (process.platform === 'win32') return;
  const session = await browser.newBrowserCDPSession();
  try {
    const { processInfo } = await session.send('SystemInfo.getProcessInfo') as {
      processInfo: Array<{ type: string; id: number }>;
    };
    const browserPid = processInfo.find(({ type }) => type === 'browser')?.id;
    if (browserPid) process.send?.({ browserPid });
  } finally {
    await session.detach();
  }
}

async function exerciseBrowser(
  page: Page, origin: string, options: VerifyRunOptions, result: RuntimeObservation, consoleErrorCount: () => number,
) {
  const { contract } = options;
  const { evidence: _evidence, ...tokenSections } = contract.atoms;
  const cssVars = [...new Set(Object.values(tokenSections).flatMap((section) =>
    Object.values(section).flatMap(({ cssVar }) => cssVar === null ? [] : [cssVar])))];
  const roles: Array<[string, string]> = contract.nodes.map(({ id, role }) => [id, role]);
  const stats: BrowserWebGLSnapshot[] = [];
  const proxyDrifts: number[] = [];
  const requiredProxies = new Set(contract.nodes.filter(({ rendered, spatial }) => rendered && spatial?.tier === 'DOM_SYNCED_3D').map(({ id }) => id));
  for (const edge of contract.edges) if (edge.edgeType === 'SYNCS_3D_PROXY') requiredProxies.add(edge.targetEuId);
  const sampledProxies = new Set<string>();
  let projectionError: unknown;

  async function reload() {
    const response = await page.goto(origin + '/', { waitUntil: 'load', timeout: 8_000 });
    if (!response?.ok() || new URL(page.url()).origin !== origin) throw new Error('Could not load artifact index.html');
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await waitForFrames(page, 4);
  }

  async function probe<T>(capabilities: ProbeCapability[], sample: () => Promise<T>): Promise<T | undefined> {
    try {
      const value = await sample();
      markExecuted(result, ...capabilities);
      return value;
    } catch (error) {
      markMissing(result, error, ...capabilities);
    }
  }

  async function readViewport(name: typeof viewports[number]['name']) {
    const measured = await page.evaluate(({ name, cssVars, roles, forbidden }) =>
      window.__KAIWU_PROBE__.measureViewport(name, cssVars, roles, forbidden), { name, cssVars, roles, forbidden: DEFAULT_FORBIDDEN_PHRASES });
    return ViewportMeasurementSchema.parse(measured);
  }

  async function sampleProjection() {
    try {
      for (const item of await page.evaluate(() => window.__KAIWU_PROBE__.measureProjection())) {
        if (item.drift === null) throw new Error('Invalid or missing data-3d-projected-rect for ' + item.id);
        sampledProxies.add(item.id);
        proxyDrifts.push(item.drift);
      }
    } catch (error) {
      projectionError ??= error;
    }
  }

  async function sampleWebGL() {
    const metrics = await readWebGL(page);
    stats.push(metrics);
    if (metrics.renderer) result.env.webglRenderer = metrics.renderer;
    return metrics;
  }

  await reload();
  for (const { name, width, height } of viewports) {
    const measured = await probe(['viewport-layout', 'token-computed'], async () => {
      await page.setViewportSize({ width, height });
      await waitForFrames(page, 4);
      return readViewport(name);
    });
    if (measured) result.viewports.push(measured);
    await probe(['webgl-budget'], sampleWebGL);
    await sampleProjection();
  }
  await page.setViewportSize({ width: desktop.width, height: desktop.height });

  const edges = interactionEdges(contract);
  const replaysFocusLoop = (edge: CausalEdge) => edge.edgeType === 'RESTORES_FOCUS' && !edge.replayPlan?.steps.length;
  for (const edge of edges) {
    const capabilities: ProbeCapability[] = replaysFocusLoop(edge) ? ['fsm-replay', 'keyboard-focus'] : ['fsm-replay'];
    try {
      await reload();
      result.interactions.push(await replayInteraction(page, edge, contract));
      markExecuted(result, ...capabilities);
      await probe(['webgl-budget'], sampleWebGL);
    } catch (error) {
      markMissing(result, error, ...capabilities);
      result.interactions.push({
        edgeId: edge.edgeId, edgeType: edge.edgeType, executed: false, passed: false,
        detail: error instanceof Error ? error.message : String(error), metrics: {},
      });
    }
  }
  if (!edges.some(replaysFocusLoop)) {
    try {
      await reload();
      const keyboard = await measureKeyboardReachability(page, contract);
      if (keyboard.sampled) {
        result.interactions.push(...keyboard.results);
        markExecuted(result, 'keyboard-focus');
      }
    } catch (error) {
      markMissing(result, error, 'keyboard-focus');
    }
  }

  const baseline = await probe(['webgl-budget'], async () => { await reload(); return sampleWebGL(); });
  result.scroll = await probe(['scroll-monotonic'], async () =>
    ScrollProbeResultSchema.parse(await measureScroll(page, contract, sampleProjection))) ?? null;
  const afterScroll = await probe(['webgl-budget'], sampleWebGL);
  await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' }));
  await waitForFrames(page, 4);

  const pausedWhenHidden = await probe(['webgl-budget'], () => measureHiddenDraws(page));
  await waitForFrames(page, 4);
  const beforeLoss = await probe(['webgl-budget'], sampleWebGL);
  const requiresWebGL = contract.nodes.some(
    ({ rendered, spatial }) => rendered && (spatial?.tier === 'DOM_SYNCED_3D' || spatial?.tier === 'SCROLL_STAGE_3D'),
  );
  const contextLoss = await probe(['webgl-context-loss'], async () => {
    const evidence = await page.evaluate(() => window.__KAIWU_PROBE__.triggerContextLost());
    if ((beforeLoss?.webglContexts ?? 0) > evidence.observedEvents) throw new Error('WebGL context did not deliver a context-loss event');
    if (requiresWebGL && evidence.observedEvents === 0) throw new Error('No live WebGL context to lose');
    return evidence;
  });
  const reducedMotionZeroed = await probe(['reduced-motion'], () => measureReducedMotion(page, reload));

  const missingProjection = [...requiredProxies].filter((id) => !sampledProxies.has(id));
  if (missingProjection.length) projectionError ??= new Error('No measured projection for ' + missingProjection.join(', '));
  if (projectionError !== undefined) markMissing(result, projectionError, 'webgl-projection');
  if (stats.some(({ webgpuContexts }) => webgpuContexts > 0)) {
    markMissing(result, new Error('WebGPU contexts are counted, but their draw budgets cannot be read by WebGL hooks'), 'webgl-budget');
  }
  if (stats.some(({ unmonitoredCanvases }) => unmonitoredCanvases > 0)) {
    markMissing(result, new Error('Transferred canvases require a rendering context observable by the verifier'), 'webgl-budget');
  }
  // Keep the core GPU measurements when a secondary probe is missing. Probe status guards the unmeasured fields.
  if (baseline && afterScroll && beforeLoss) {
    result.webgl = WebGLProbeResultSchema.parse({
      activeContexts: Math.max(...stats.map(({ activeContexts }) => activeContexts)),
      maxDrawCallsPerFrame: Math.max(...stats.map(({ maxDrawCallsPerFrame }) => maxDrawCallsPerFrame)),
      maxTrianglesPerFrame: Math.max(...stats.map(({ maxTrianglesPerFrame }) => maxTrianglesPerFrame)),
      // Measure resource growth after a settled mount and retain detached contexts with undisposed resources.
      undisposedResourcesDelta: Math.max(
        afterScroll.outstandingResources - baseline.outstandingResources,
        beforeLoss.outstandingResources - baseline.outstandingResources,
        ...stats.map(({ detachedResources }) => detachedResources),
      ),
      pausedWhenHidden: pausedWhenHidden ?? false,
      maxDomSyncDriftPx: Math.max(0, ...proxyDrifts),
      contextLostFallbackMs: contextLoss?.fallbackMs ?? null,
      contextLostFallbackVisible: contextLoss?.fallbackVisible ?? false,
      reducedMotionZeroed: reducedMotionZeroed ?? false,
      telemetryP95FrameMs: percentile95(beforeLoss.frameTimesMs),
    });
  }

  if (options.includeKitSliderExtremes) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    const components = contract.nodes.filter(({ rendered, componentRef }) => rendered && componentRef);
    if (!components.length) markMissing(result, 'No rendered component references for parameter extremes', 'kit-extremes');
    for (const { id, componentRef } of components) {
      const measured = await probe(['kit-extremes'], async () => KitSliderProbeResultSchema.parse(await measureKitExtremes(
        page, id, componentRef!.registryId, reload,
        async () => {
          const { horizontalOverflowPx, defensiveMicrocopyHits } = await readViewport('390x844');
          return { overflowPx: horizontalOverflowPx, defensiveMicrocopyHits };
        },
        consoleErrorCount,
      )));
      if (measured) result.kitProbes.push(measured);
    }
  }
}

async function verify(options: WorkerOptions): Promise<RuntimeObservation> {
  const result = createObservation(options);
  await audit(options, result);
  let server: Awaited<ReturnType<typeof startArtifactServer>> | undefined;
  let browser: Browser | undefined;
  let pageConsoleErrorCount = 0;
  const blocked = new Set<string>();
  const block = (url: string) => { if (url) blocked.add(url); };
  try {
    // The proxy still hard-blocks every non-artifact connection with 403 at the transport layer.
    // Page-level external request auditing is attributed strictly to BrowserContext routes/requests
    // so desktop Chrome's own browser-process background services never cause false GN-05 failures.
    server = await startArtifactServer(options.artifactDir, () => {});
    if (!options.executablePath) throw new Error('No installed Chromium found in the environment or Playwright cache');
    const { origin, host } = server;
    browser = await chromium.launch({
      executablePath: options.executablePath,
      headless: true,
      chromiumSandbox: true,
      timeout: 8_000,
      args: [
        '--proxy-server=' + origin, '--proxy-bypass-list=<-loopback>;' + host,
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        '--disable-quic', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
        '--disable-background-networking', '--disable-component-update', '--disable-sync',
        '--disable-default-apps', '--disable-domain-reliability', '--metrics-recording-only', '--no-first-run',
        '--disable-features=AutofillServerCommunication,OptimizationHints,MediaRouter,DialMediaRouteProvider',
        '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      ],
    });
    result.env.chromiumVersion = browser.version();
    await trackChromiumPid(browser);
    const context = await browser.newContext({
      viewport: { width: desktop.width, height: desktop.height }, acceptDownloads: false, serviceWorkers: 'block',
    });
    const intercept = async (route: Route) => {
      const requestedUrl = route.request().url();
      if (new URL(requestedUrl).origin === origin) await route.continue();
      else {
        block(requestedUrl);
        await route.fulfill({ status: 403, body: 'Verifier origin policy' });
      }
    };
    await context.route('**/*', intercept);
    context.on('request', (request) => {
      try {
        const parsed = new URL(request.url());
        if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.origin !== origin) {
          block(request.url());
        }
      } catch {
        // Ignore non-standard/opaque URLs.
      }
    });
    await context.routeWebSocket('**/*', async (socket) => {
      const url = new URL(socket.url());
      if (url.protocol === 'ws:' && url.host === host) socket.connectToServer();
      else {
        block(socket.url());
        await socket.close({ code: 1008, reason: 'Verifier origin policy' });
      }
    });
    context.on('page', (page) => {
      page.on('console', (message) => {
        if (message.type() !== 'error') return;
        pageConsoleErrorCount++;
        result.consoleErrors.push(message.text());
      });
      page.on('pageerror', (error) => {
        pageConsoleErrorCount++;
        result.consoleErrors.push(error.message);
      });
    });
    const page = await context.newPage();
    await page.route('**/*', intercept);
    await installProbe(page);
    await exerciseBrowser(page, origin, options, result, () => pageConsoleErrorCount);
  } catch (error) {
    const unavailable = runtimeCapabilities(options).filter((probe) => !result.executedProbes.includes(probe));
    markMissing(result, error, ...(unavailable.length ? unavailable : runtimeCapabilities(options)));
  } finally {
    try {
      await browser?.close();
    } finally {
      await server?.close();
    }
  }
  result.consoleErrors = [...new Set(result.consoleErrors)];
  result.externalRequestsBlocked = [...blocked].sort();
  result.observationHash = computeObservationCoreHash(result);
  const visualContractHash = computeVisualContractHash(options.contract);
  const { keyId } = readTrustRootPublicKey(options.trustRootDir);
  const privateKeyPem = await readFile(join(options.trustRootDir, 'verifier-private.pem'), 'utf8');
  result.collectorAttestation = signCanonicalPayload(collectorAttestationPayload(result, visualContractHash),
    privateKeyPem, keyId, result.observedAt);
  return result;
}

process.once('message', (options: WorkerOptions) => {
  void verify(options).then((observation) => {
    process.send?.({ observation }, (error) => {
      if (error) process.exitCode = 1;
      if (process.connected) process.disconnect();
    });
  }, (error: unknown) => {
    console.error(error);
    process.exitCode = 1;
    if (process.connected) process.disconnect();
  });
});
