import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  collectorAttestationPayload, computeObservationCoreHash, computeVisualContractHash, DEFAULT_FORBIDDEN_PHRASES,
  hashCanonical, KitSliderProbeResultSchema, LockedGeometrySnapshotSchema, MotionCraftProbeSchema, ScrollProbeResultSchema,
  ViewportMeasurementSchema, VisualCompositionProbeSchema, VisualContrastProbeSchema, WebGLProbeResultSchema,
  type CausalEdge, type ProbeCapability, type RuntimeObservation,
} from '@kaiwu/core-contracts';
import { readTrustRootPublicKey, signCanonicalPayload } from '@kaiwu/core-contracts/node-signing';
import { chromium, type Browser, type Page, type Route } from 'playwright-core';
import { startArtifactServer } from './artifact-server.js';
import type { BrowserWebGLSnapshot } from './browser-probe.js';
import type { VerifyRunOptions } from './index.js';
import { interactionEdges, measureKeyboardReachability, replayInteraction, waitForFrames } from './interactions.js';
import { createObservation, failureDetail, markExecuted, markMissing, runtimeCapabilities, viewports } from './observation.js';
import { installBrowserProbeOnPage, measureHiddenDraws, measureKitExtremes, measureReducedMotion, measureScroll, readWebGL } from './phase-probes.js';
import { applyProbeReuse, planProbeReuse } from './reuse.js';
import { auditSourceTree } from './static-ast.js';
import { captureVisualReview } from './visual-review.js';

type WorkerOptions = VerifyRunOptions & { trustRootDir: string };

const [desktop] = viewports;

function percentile95(samples: number[]) {
  if (!samples.length) return null;
  return samples.sort((a, b) => a - b)[Math.ceil(samples.length * 0.95) - 1]!;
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

async function loadArtifact(page: Page, origin: string) {
  const response = await page.goto(origin + '/', { waitUntil: 'load', timeout: 8_000 });
  if (!response?.ok() || new URL(page.url()).origin !== origin) throw new Error('Could not load artifact index.html');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await waitForFrames(page, 4);
  await page.evaluate((budget) => {
    const pending = document.getAnimations()
      .filter((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().activeDuration ?? Infinity))
      .map((a) => a.finished.catch(() => undefined));
    if (!pending.length) return;
    return Promise.race([Promise.all(pending), new Promise((r) => setTimeout(r, budget))]).then(() => undefined);
  }, 850);
  await waitForFrames(page, 2);
}

async function exerciseBrowser(
  page: Page, origin: string, options: VerifyRunOptions, result: RuntimeObservation, consoleErrorCount: () => number,
  reuse: ReturnType<typeof planProbeReuse>,
) {
  const { contract } = options;
  const { evidence: _evidence, ...tokenSections } = contract.atoms;
  const cssVars = [...new Set(Object.values(tokenSections).flatMap((section) =>
    Object.values(section).flatMap(({ cssVar }) => cssVar === null ? [] : [cssVar])))];
  const roles: Array<[string, string]> = contract.nodes.map(({ id, role }) => [id, role]);
  const lockedNodes = contract.nodes.filter(({ mutable }) => mutable === 'LOCKED');
  const lockedEuIds = lockedNodes.map(({ id }) => id);
  const stats: BrowserWebGLSnapshot[] = [];
  const proxyDrifts: number[] = [];
  const requiredProxies = new Set(contract.nodes.filter(({ rendered, spatial }) => rendered && spatial?.tier === 'DOM_SYNCED_3D').map(({ id }) => id));
  for (const edge of contract.edges) if (edge.edgeType === 'SYNCS_3D_PROXY') requiredProxies.add(edge.targetEuId);
  const sampledProxies = new Set<string>();
  let projectionError: unknown;

  const reload = () => loadArtifact(page, origin);

  async function probe<T>(capabilities: ProbeCapability[], sample: () => Promise<T>): Promise<T | undefined> {
    try {
      const value = await sample();
      markExecuted(result, ...capabilities);
      return value;
    } catch (error) {
      markMissing(result, error, ...capabilities);
    }
  }

  async function readViewport(name: typeof viewports[number]['name'], measureTokens = true) {
    const measured = await page.evaluate(({ name, cssVars, roles, forbidden }) =>
      window.__KAIWU_PROBE__.measureViewport(name, cssVars, roles, forbidden),
    { name, cssVars: measureTokens ? cssVars : [], roles, forbidden: DEFAULT_FORBIDDEN_PHRASES });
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

  async function resize({ width, height }: typeof viewports[number]) {
    await page.setViewportSize({ width, height });
    await waitForFrames(page, 4);
  }

  async function sampleViewports(selected: (probe: ProbeCapability) => boolean, withScene: boolean) {
    const layoutProbes = (['viewport-layout', 'token-computed'] as const).filter(selected);
    if (selected('visual-composition')) result.visualComposition ??= [];
    if (selected('locked-geometry')) result.lockedGeometry ??= [];
    if (selected('visual-contrast')) result.visualContrast ??= null;
    for (const viewport of viewports) {
      const { name } = viewport;
      try {
        await resize(viewport);
      } catch (error) {
        const visualProbes = (['visual-composition', 'locked-geometry', 'visual-contrast'] as const)
          .filter((probe) => selected(probe) && (probe !== 'visual-contrast' || name === desktop.name));
        markMissing(result, error, ...layoutProbes, ...visualProbes, ...(withScene ? ['webgl-budget'] as const : []));
        if (withScene) projectionError ??= error;
        continue;
      }
      if (layoutProbes.length) {
        const tokens = selected('token-computed');
        const measured = await probe(layoutProbes, () => readViewport(name, tokens));
        if (measured) {
          const index = result.viewports.findIndex((view) => view.viewport === name);
          if (index < 0) result.viewports.push(measured);
          else if (tokens) result.viewports[index]!.computedTokens = measured.computedTokens;
          else result.viewports[index] = { ...measured, computedTokens: result.viewports[index]!.computedTokens };
        }
      }
      if (selected('visual-composition')) {
        const composition = await probe(['visual-composition'], async () => VisualCompositionProbeSchema.parse(
          await page.evaluate((viewportName) => window.__KAIWU_PROBE__.measureVisualComposition(viewportName), name),
        ));
        if (composition) result.visualComposition!.push(composition);
      }
      if (selected('locked-geometry')) {
        const geometry = await probe(['locked-geometry'], async () => {
          const sample = await page.evaluate(({ viewportName, euIds }) =>
            window.__KAIWU_PROBE__.measureLockedGeometry(viewportName, euIds), { viewportName: name, euIds: lockedEuIds });
          return LockedGeometrySnapshotSchema.parse({ ...sample, sentinelDigest: hashCanonical(sample) });
        });
        if (geometry) result.lockedGeometry!.push(geometry);
      }
      if (name === desktop.name && selected('visual-contrast')) {
        result.visualContrast = await probe(['visual-contrast'], async () => VisualContrastProbeSchema.parse(
          await page.evaluate(() => window.__KAIWU_PROBE__.measureVisualContrast()),
        )) ?? null;
      }
      if (withScene) {
        await probe(['webgl-budget'], sampleWebGL);
        await sampleProjection();
      }
    }
    await page.setViewportSize({ width: desktop.width, height: desktop.height });
  }

  await reload();
  await sampleViewports((probe) => reuse?.selected.has(probe) ?? true, !reuse);
  const reused = reuse && applyProbeReuse(result, reuse, lockedNodes.filter(({ rendered }) => rendered).map(({ id }) => id));
  if (reuse && !reused) {
    // Collect the remaining full-run probes after a failed sentinel comparison.
    await reload();
    await sampleViewports((probe) => !reuse.selected.has(probe), true);
  }

  if (!reused || reuse?.replayInteractions) {
    const edges = interactionEdges(contract);
    const replaysFocusLoop = (edge: CausalEdge) => edge.edgeType === 'RESTORES_FOCUS' && !edge.replayPlan?.steps.length;
    for (const edge of edges) {
      const capabilities: ProbeCapability[] = replaysFocusLoop(edge) ? ['fsm-replay', 'keyboard-focus'] : ['fsm-replay'];
      try {
        await reload();
        result.interactions.push(await replayInteraction(page, edge, contract));
        markExecuted(result, ...capabilities);
        if (!reused) await probe(['webgl-budget'], sampleWebGL);
      } catch (error) {
        markMissing(result, error, ...capabilities);
        result.interactions.push({
          edgeId: edge.edgeId, edgeType: edge.edgeType, executed: false, passed: false,
          detail: failureDetail(error), metrics: {},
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
  }

  if (!reused) {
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
    const needsMotionCraft = contract.activeDomains.includes('motion') ||
      contract.nodes.some((n) => n.assertions.some((a) => a.ruleId.startsWith('M-'))) ||
      options.selectedProbes?.includes('motion-craft');
    if (needsMotionCraft) {
      result.motionCraft = await probe(['motion-craft'], async () => {
        await reload();
        const sample = await page.evaluate(() => window.__KAIWU_PROBE__.measureMotionCraft());
        return MotionCraftProbeSchema.parse({
          ...sample,
          reducedMotionSettled: Boolean(reducedMotionZeroed),
        });
      }) ?? null;
    }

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
  }

  if (options.includeKitSliderExtremes && (!reused || reuse?.selected.has('kit-extremes'))) {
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

async function openIsolatedPage(browser: Browser, origin: string, host: string,
  onBlocked: (url: string) => void, onConsoleError?: (detail: string) => void) {
  const context = await browser.newContext({
    viewport: { width: desktop.width, height: desktop.height }, acceptDownloads: false, serviceWorkers: 'block',
  });
  const intercept = async (route: Route) => {
    const requestedUrl = route.request().url();
    if (new URL(requestedUrl).origin === origin) await route.continue();
    else {
      onBlocked(requestedUrl);
      await route.fulfill({ status: 403, body: 'Verifier origin policy' });
    }
  };
  await context.route('**/*', intercept);
  context.on('request', (request) => {
    try {
      const parsed = new URL(request.url());
      if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.origin !== origin) onBlocked(request.url());
    } catch {
      // Ignore non-standard/opaque URLs.
    }
  });
  await context.routeWebSocket('**/*', async (socket) => {
    const url = new URL(socket.url());
    if (url.protocol === 'ws:' && url.host === host) socket.connectToServer();
    else {
      onBlocked(socket.url());
      await socket.close({ code: 1008, reason: 'Verifier origin policy' });
    }
  });
  if (onConsoleError) context.on('page', (page) => {
    page.on('console', (message) => { if (message.type() === 'error') onConsoleError(message.text()); });
    page.on('pageerror', (error) => onConsoleError(error.message));
  });
  const page = await context.newPage();
  await page.route('**/*', intercept);
  return page;
}

async function verify(options: WorkerOptions): Promise<RuntimeObservation> {
  const result = createObservation(options);
  const visualContractHash = computeVisualContractHash(options.contract);
  const { keyId, publicKeyPem } = readTrustRootPublicKey(options.trustRootDir);
  const reuse = planProbeReuse(options, publicKeyPem);
  const auditImmediately = !reuse || reuse.selected.has('static-ast');
  if (auditImmediately) await audit(options, result);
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
    const page = await openIsolatedPage(browser, origin, host, block, (detail) => {
      pageConsoleErrorCount++;
      result.consoleErrors.push(detail);
    });
    try {
      await installBrowserProbeOnPage(page);
      await exerciseBrowser(page, origin, options, result, () => pageConsoleErrorCount, reuse);
    } finally {
      if (options.shotsDir) {
        try {
          await page.context().close();
          const review = await openIsolatedPage(browser, origin, host, () => {});
          result.visualShots = await captureVisualReview(review, options.shotsDir, result, visualContractHash, () => loadArtifact(review, origin));
        } catch (error) {
          console.warn('Visual review capture failed: ' + failureDetail(error));
        }
      }
    }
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
  if (!auditImmediately && !result.reusedFromObservationHash) await audit(options, result);
  result.consoleErrors = [...new Set(result.consoleErrors)];
  result.externalRequestsBlocked = [...new Set([...result.externalRequestsBlocked, ...blocked])].sort();
  result.observationHash = computeObservationCoreHash(result);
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
