import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import {
  collectorAttestationPayload, computeObservationCoreHash, computeVisualContractHash, EUContractGraphSchema, hashCanonical,
  type CausalEdge, type EUContractGraph, type ProbeCapability,
} from '@kaiwu/core-contracts';
import { ensureTrustRoot, signCanonicalPayload, verifyCanonicalSignature } from '@kaiwu/core-contracts/node-signing';
import { chromium, type Browser } from 'playwright-core';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { workerTest, workerTimings } from './worker-budget.js';
import * as verifier from '../src/index.js';
import { createObservation, DEFAULT_TIMEOUT_MS, viewports } from '../src/observation.js';
import { applyProbeReuse, planProbeReuse } from '../src/reuse.js';
import { captureVisualReview } from '../src/visual-review.js';

// The three data: fixtures share only a browser. Each opens and closes its own
// context. The actual verification path below keeps one sandbox per invocation.
let fixtureBrowser: Browser | undefined;
async function fixturePage() {
  fixtureBrowser ??= await chromium.launch({ executablePath: verifier.resolveLocalChromiumPath(), headless: true });
  return fixtureBrowser.newPage();
}
afterAll(async () => { await fixtureBrowser?.close(); }, DEFAULT_TIMEOUT_MS);

const workspaces: string[] = [];
afterEach(async () => {
  await Promise.all(workspaces.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function workspace() {
  const dir = await mkdtemp(join(tmpdir(), 'kaiwu-fixture-'));
  workspaces.push(dir);
  return dir;
}

const epistemic: EUContractGraph['nodes'][number]['epistemic'] = {
  origin: 'observed', validation: 'verified',
  lineage: { sourceRefs: [], parentRefs: [], operatorRef: 'fixture', ruleRevRefs: [], baseSnapshotRev: 'r1' },
};

function contract(overrides: Partial<EUContractGraph> = {}) {
  return EUContractGraphSchema.parse({
    schemaVersion: '3.5.0', projectId: 'real-probe', revision: 'r1', title: 'Probe fixture',
    activeDomains: ['uiux'], primaryBranch: 'APP_WORKBENCH', recipeId: 'pro-workbench',
    rootId: 'root', nodes: [{
      id: 'root', name: 'Root', level: 'L0', parentId: null, childrenIds: [], nodeKind: 'app',
      role: 'workbench', templateSlot: null, rendered: true, mutable: 'OPEN', atomRefs: ['ink'],
      epistemic, assertions: [],
    }], edges: [], atoms: {
      surface: { ink: { atomId: 'ink', name: 'Ink', cssVar: '--kw-ink', value: '#123456', unit: null,
        usedBy: ['root'], epistemic } },
      typography: {}, layout: {}, motion: {}, spatial3d: {}, narrative: {}, evidence: {},
    }, opaqueArtifactRefs: [], unresolvedRegions: [], assumptions: [],
    ...overrides,
  });
}

function boundChildren(...ids: string[]): EUContractGraph['nodes'] {
  const root = contract().nodes[0]!;
  return [{ ...root, childrenIds: ids }, ...ids.map((id) => ({
    ...root, id, name: id, level: 'L1' as const, parentId: root.id, nodeKind: 'section', atomRefs: [], assertions: [],
  }))];
}

const baseCss = `
  :root { --kw-ink: #123456; }
  body { color: var(--kw-ink); margin: 0; }
  @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
`;

async function artifact(markup: string, css = baseCss, js = '') {
  const dir = await workspace();
  await writeFile(join(dir, 'index.html'), `<!doctype html><html><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style>
    </head><body>${markup}<script>${js}</script></body></html>`);
  return dir;
}

async function run(dir: string, graph = contract(), options: Partial<verifier.VerifyRunOptions> = {}) {
  return verifier.createVerifierRunner(workerTimings.getStore()).runIsolated({
    contract: graph, artifactDir: dir, artifactHash: 'sha256:fixture', ...options,
    trustRootDir: options.trustRootDir ?? await workspace(),
  });
}

describe('Phase 0 AST', () => {
  it('extracts static markup and ignores comments and CSS strings', async () => {
    const dir = await workspace();
    await writeFile(join(dir, 'view.tsx'), `
      // <div data-eu-id="comment" />
      const v = <div data-eu-id={"jsx"} data-note=">">Label</div>;
      const w = h("aside", {"data-eu-id": "factory"});
    `);
    await writeFile(join(dir, 'index.html'), '<!-- <i data-eu-id="comment"> --><p title=">" data-eu-id="html">Hi</p>');
    await writeFile(join(dir, 'theme.css'), '/* @media (prefers-reduced-motion:reduce) {} */ p { content: "@media (prefers-reduced-motion:reduce)"; }');
    const runner = verifier.createVerifierRunner();
    expect(await runner.runStaticAstAudit(dir, contract())).toEqual({
      passed: true, staticTraceIds: ['factory', 'html', 'jsx'], forbiddenPatternsFound: [], hasReducedMotionQuery: false,
    });
    await writeFile(join(dir, 'theme.css'), '@layer reset { @media (prefers-reduced-motion /* rationale */ :\n reduce) { * { animation: none; } } }');
    expect((await runner.runStaticAstAudit(dir, contract())).hasReducedMotionQuery).toBe(true);
  });

  it('rejects executable probe replacement and wildcard CORS', async () => {
    const dir = await workspace();
    await writeFile(join(dir, 'server.ts'), `
      const sample = "window.__KAIWU_PROBE__ = {}; Access-Control-Allow-Origin: *";
      headers.set("access-control-allow-origin",
        "*");
      window["__KAIWU_PROBE__"] = {};
    `);
    const result = await verifier.createVerifierRunner().runStaticAstAudit(dir, contract());
    expect(result.passed).toBe(false);
    expect(result.forbiddenPatternsFound).toHaveLength(2);
  });
});

describe('wave 1-2 probes', () => {
  workerTest('reads shorthand tokens, consumed aliases and theme scopes without counting unused values', async () => {
    const keys = ['ink', 'round', 'shade', 'font', 'duration', 'space', 'discarded', 'unused', 'quoted', 'commented'];
    const graph = contract({ atoms: { ...contract().atoms, surface: Object.fromEntries(keys.map((key) => [key, {
      atomId: key, name: key, cssVar: `--kw-${key}`, value: key, unit: null, usedBy: key === 'ink' ? ['root'] : [], epistemic,
    }])) } });
    const dir = await artifact('<main data-eu-id="root" data-theme="light">Workspace</main>', `
      :root {
        --kw-ink: #123456; --kw-ink-alias: var(--kw-inner-alias) /* var(--kw-commented) */;
        --kw-inner-alias: var(--kw-ink);
        --kw-round: 6px; --kw-duration: 120ms; --kw-font: system-ui; --kw-discarded: red;
        --kw-unused: pink; --kw-unused-alias: { color: var(--kw-unused); };
        --kw-quoted: blue; --kw-commented: black;
      }
      body { margin: 0; --kw-space: 5px; padding-inline: var(--kw-space); }
      @layer theme { @supports (display: block) {
        [data-theme] {
          --kw-shade: white;
          border: 1px solid var(--kw-ink-alias); border-radius: var(--kw-round);
          background: linear-gradient(var(--kw-shade), transparent);
          font: 500 14px var(--kw-font); transition: color var(--kw-duration);
          future-property: var(--kw-discarded);
          /* outline: 1px solid var(--kw-commented); */
        }
        [data-theme]::after { content: "var(--kw-quoted); }"; }
      } }
    `);
    const result = await run(dir, graph);
    expect(result.viewports, result.consoleErrors.join('\n')).toHaveLength(3);
    for (const { computedTokens } of result.viewports) {
      for (const key of keys.slice(0, 7)) {
        expect(computedTokens[`--kw-${key}`], key).toMatchObject({ declared: true, referenced: true });
      }
      expect(computedTokens['--kw-shade']?.resolvedValue).toBe('white');
      expect(computedTokens['--kw-space']?.resolvedValue).toBe('5px');
      for (const key of keys.slice(7)) expect(computedTokens[`--kw-${key}`]?.referenced, key).toBe(false);
    }
  }, 20_000);

  workerTest('replays all declared actions on scoped and page targets, and rejects an inert text assertion', async () => {
    const planned: CausalEdge = {
      edgeId: 'plan', edgeType: 'SHARES_TOKEN', sourceEuId: 'controls', targetEuId: 'response', label: 'Plan', evidenceRef: null,
      replayPlan: { steps: [
        { action: 'click', selector: '.activate', expectAttr: 'data-ready', expectAttrValue: 'yes' },
        { action: 'input', inputValue: 'Kaiwu', expectTextDelta: true },
        { action: 'keypress', selector: 'input', key: 'Enter', expectAttr: 'data-submitted', expectAttrValue: 'Kaiwu' },
        { action: 'hover', selector: '#help' },
        { action: 'drag', selector: '#drag', dragDelta: { dx: 32, dy: 12 }, expectAttr: 'data-dragged' },
      ] },
    };
    const inert: CausalEdge = { ...planned, edgeId: 'inert-plan', replayPlan: { steps: [
      { action: 'click', selector: '#inert', expectTextDelta: true },
    ] } };
    const graph = contract({ nodes: boundChildren('controls', 'response'), edges: [planned, inert] });
    const dir = await artifact(`<main data-eu-id="root">
      <button class="activate">Decoy</button>
      <section data-eu-id="controls">
        <button class="activate">Activate</button><input><button id="drag">Drag</button><button id="inert">Inert</button>
      </section>
      <button id="help">Help</button><p data-eu-id="response">Initial text</p>
    </main>`, baseCss + '#help:hover + p { transform: translateX(10px); }', `
      const controls = document.querySelector('section');
      const input = controls.querySelector('input');
      const drag = controls.querySelector('#drag');
      const response = document.querySelector('p');
      controls.querySelector('.activate').onclick = () => { response.dataset.ready = 'yes'; };
      input.oninput = () => { response.textContent = input.value; };
      input.onkeydown = (event) => { if (event.key === 'Enter') input.dataset.submitted = input.value; };
      drag.onpointerdown = (event) => {
        const start = event.clientX;
        drag.setPointerCapture(event.pointerId);
        drag.onpointerup = (end) => { if (end.clientX - start >= 30) response.dataset.dragged = ''; };
      };
    `);
    const result = await run(dir, graph);
    expect(result.interactions.filter(({ edgeType }) => edgeType === 'SHARES_TOKEN')).toMatchObject([
      { edgeId: 'plan', executed: true, passed: true }, { edgeId: 'inert-plan', executed: true, passed: false },
    ]);
  }, 20_000);

  workerTest('measures native Tab traversal for an asserted EU with no template slot', async () => {
    const nodes = boundChildren('slotless');
    nodes[1]!.assertions.push({ ruleId: 'UI-03', params: { requireFocusRing: true } });
    const dir = await artifact('<main data-eu-id="root"><section data-eu-id="slotless"><button>Open</button></section></main>');
    const result = await run(dir, contract({ nodes }));
    expect(result.interactions).toMatchObject([{ edgeId: 'keyboard-focus:slotless', executed: true, passed: true }]);
  }, 20_000);

  workerTest('retains real context measurements when projection and reduced-motion sampling fail', async () => {
    const graph = contract({ primaryBranch: 'SPATIAL_3D', activeDomains: ['3d'], nodes: [{
      ...contract().nodes[0]!, spatial: { tier: 'DOM_SYNCED_3D', a11yMirror: true },
    }] });
    const dir = await artifact(
      '<main data-eu-id="root"><canvas width="64" height="64"></canvas>' +
      '<div data-eu-3d-proxy="root" data-3d-projected-rect="invalid"></div></main>',
      baseCss + '@keyframes move { to { transform: translateX(100px); } }' +
      '@media (prefers-reduced-motion: reduce) { canvas { animation: move 4s linear infinite !important; } }',
      "const gl = document.querySelector('canvas').getContext('webgl'); if (!gl) throw Error('Fixture needs WebGL');",
    );
    const result = await run(dir, graph);
    expect(result.executedProbes).toContain('webgl-budget');
    expect(result.missingProbes).toEqual(expect.arrayContaining(['webgl-projection', 'reduced-motion']));
    expect(result.webgl?.activeContexts).toBe(1);
  }, 20_000);
});

describe('wave 1-2 collector', () => {
  workerTest('signs the artifact fallback audit even without a Chromium executable', async () => {
    const graph = contract();
    const dir = await artifact('<main data-eu-id="root">Workspace</main>');
    const trustRootDir = await workspace();
    const observation = await run(dir, graph, {
      trustRootDir: relative(process.cwd(), trustRootDir), executablePath: join(dir, 'nonexistent.exe'),
    });
    expect(observation.executedProbes, observation.consoleErrors.join('\n')).toContain('static-ast');
    expect(observation).toMatchObject({ schemaVersion: '3.6.0', verifierRev: 'kaiwu-verifier@3.6.0-p2',
      astAudit: { passed: true, staticTraceIds: ['root'], hasReducedMotionQuery: true },
    });
    expect(observation.missingProbes).toContain('viewport-layout');
    expect(observation.observationHash).toBe(computeObservationCoreHash(observation));
    const { keyId, publicKeyPem } = verifier.readTrustRootPublicKey(trustRootDir);
    const attestation = observation.collectorAttestation!;
    expect(attestation).toMatchObject({ algorithm: 'Ed25519', keyId, signedAt: observation.observedAt });
    const visualContractHash = computeVisualContractHash(graph);
    expect(verifyCanonicalSignature(collectorAttestationPayload(observation, visualContractHash), attestation, publicKeyPem).ok).toBe(true);
    const modified = { ...observation, astAudit: { ...observation.astAudit, staticTraceIds: [] } };
    modified.observationHash = computeObservationCoreHash(modified);
    expect(verifyCanonicalSignature(collectorAttestationPayload(modified, visualContractHash), attestation, publicKeyPem).ok).toBe(false);
  }, 15_000);

  workerTest('scans the supplied source tree as well as the served artifact', async () => {
    const dir = await artifact('<main data-eu-id="served">Workspace</main>');
    const sourceDir = await workspace();
    await writeFile(join(sourceDir, 'view.tsx'), 'export const view = <main data-eu-id="source" />;');
    const observation = await run(dir, contract(), { sourceDir, executablePath: join(dir, 'nonexistent.exe') });
    expect(observation.astAudit).toMatchObject({ passed: true, staticTraceIds: ['served', 'source'] });
    expect(observation.executedProbes).toContain('static-ast');
  }, 15_000);
});

describe('phase 1 visual verifier', () => {
  it('rejects exact sentinel drift in document extents, anchors, and 3D proxies before copying evidence', async () => {
    const graph = contract();
    const options = { contract: graph, artifactDir: '', artifactHash: 'sha256:fixture' };
    const base = createObservation(options);
    base.executedProbes = ['locked-geometry', 'webgl-budget'];
    base.lockedGeometry = viewports.map(({ name, width, height }) => {
      const sample = { viewport: name, docWidth: width, docHeight: height, lockedNodes: [],
        scrollAnchors: [{ id: 'chapter', top: 50, height: 10 }], proxies: [{ id: 'proxy', rect: { x: 1, y: 2, width: 3, height: 4 } }],
      };
      return { ...sample, sentinelDigest: hashCanonical(sample) };
    });
    base.observationHash = computeObservationCoreHash(base);
    const { keyId, privateKeyPem, publicKeyPem } = ensureTrustRoot(await workspace());
    base.collectorAttestation = signCanonicalPayload(collectorAttestationPayload(base, computeVisualContractHash(graph)),
      privateKeyPem!, keyId, base.observedAt);
    const request: verifier.VerifyRunOptions = { ...options, selectedProbes: ['locked-geometry'], baseObservation: base };
    expect(planProbeReuse({ ...request, contract: { ...graph, projectId: 'unrelated' } }, publicKeyPem)).toBeNull();
    const plan = planProbeReuse(request, publicKeyPem);
    expect(plan).not.toBeNull();
    for (const diff of ['docWidth', 'docHeight', 'scrollAnchors', 'proxies'] as const) {
      const candidate = createObservation(options);
      candidate.executedProbes = ['locked-geometry'];
      candidate.lockedGeometry = structuredClone(base.lockedGeometry);
      const { sentinelDigest: _digest, ...changed } = candidate.lockedGeometry[0]!;
      if (diff === 'docWidth' || diff === 'docHeight') changed[diff] += 1;
      if (diff === 'scrollAnchors') changed.scrollAnchors[0]!.height += 0.01;
      if (diff === 'proxies') changed.proxies[0]!.rect.x += 0.01;
      candidate.lockedGeometry[0] = { ...changed, sentinelDigest: hashCanonical(changed) };
      expect(applyProbeReuse(candidate, plan!, []), diff).toBe(false);
      expect(candidate.reusedFromObservationHash).toBeUndefined();
      expect(candidate.executedProbes).not.toContain('webgl-budget');
    }
  });

  it('captures the opposite theme in real pixels without changing the remaining views', async () => {
    const page = await fixturePage();
    try {
      const shotsDir = await workspace();
      const result = createObservation({ contract: contract(), artifactDir: shotsDir, artifactHash: 'sha256:theme' });
      for (const [attrs, nested, opposite] of [
        ['data-theme="light" data-kw-mode="light"', 'data-theme="light" data-kw-mode="light"', 'dark'],
        ['data-theme="dark" data-kw-mode="dark"', 'data-theme="dark" data-kw-mode="dark"', 'light'],
        ['data-kw-mode="light"', 'data-kw-mode="light"', 'dark'],
        ['', 'data-theme="light"', 'dark'],
        ['', '', 'light'],
      ] as const) {
        // 只有根与嵌套主题属性均切换，才会出现替代色。旧模板没有明暗标识时沿用 light 探测。
        const rootMatch = attrs.replaceAll(/(?:light|dark)/g, opposite).split(' ').filter(Boolean).map(v => `[${v}]`).join('');
        const childMatch = nested.replaceAll(/(?:light|dark)/g, opposite).split(' ').filter(Boolean).map(v => `[${v}]`).join('');
        const html = `<!doctype html><html ${attrs}><style>
          body { margin:0; background:rgb(10,20,30) }
          html${rootMatch || '[data-theme="' + opposite + '"]'} body${childMatch} { background:rgb(80,90,100) }
        </style><body ${nested}></body></html>`;
        const shots = await captureVisualReview(page, shotsDir, result, 'sha256:visual', async () => {
          await page.goto('data:text/html,' + encodeURIComponent(html));
        });
        for (const shot of shots) {
          const png = await readFile(join(shotsDir, shot.file));
          const pixel = await page.evaluate(async src => {
            const image = new Image();
            image.src = src;
            await image.decode();
            const ctx = document.createElement('canvas').getContext('2d')!;
            ctx.drawImage(image, 0, 0);
            return [...ctx.getImageData(0, 0, 1, 1).data];
          }, 'data:image/png;base64,' + png.toString('base64'));
          expect(pixel, `${attrs} / ${nested} / ${shot.label}`).toEqual(
            shot.label === '1440_alt_theme' ? [80, 90, 100, 255] : [10, 20, 30, 255],
          );
        }
      }
    } finally {
      await page.context().close();
    }
  }, 20_000);

  it('captures a real EU record drawer and rejects inert clicks or previously selected controls', async () => {
    const page = await fixturePage();
    try {
      const shotsDir = await workspace();
      const result = createObservation({ contract: contract(), artifactDir: shotsDir, artifactHash: 'sha256:assembly' });
      const row = '<table><tr tabindex="0" class="kwb-tr--clickable" id="record"><td>Record</td></tr></table>';
      const card = '<button class="kwb-board-card" id="record" aria-pressed="false">Card</button>';
      for (const [record, open, fallback, expected] of [
        [row, true, true, 'record'],
        [card, true, true, 'record'],
        [card, false, true, 'record'],
        ['', false, true, 'expand'],
        ['', false, false, ''],
      ] as const) {
        const html = `<!doctype html><button aria-pressed="true" id="skin">Current</button>
          ${fallback ? '<button aria-expanded="false" id="expand">Expand</button>' : ''}
          <main class="kwb-assembly-stage" data-assembly-id="fixture">${record}</main>
          <aside data-eu-component="DetailDrawer" role="dialog" aria-hidden="true" hidden>Details</aside>
          <script>document.addEventListener('click', event => {
            if (!event.isTrusted) return;
            const id = event.target.closest('[id]').id;
            document.body.dataset.clicked = id;
            if (id === 'record' && ${open}) {
              const drawer = document.querySelector('aside');
              drawer.hidden = false;
              drawer.setAttribute('aria-hidden', 'false');
            } else document.body.append('Changed outside drawer');
          });</script>`;
        const shots = await captureVisualReview(page, shotsDir, result, 'sha256:visual', async () => {
          await page.goto('data:text/html,' + encodeURIComponent(html));
        });
        const report = JSON.parse(await readFile(join(shotsDir, 'visual-report.json'), 'utf8'));
        expect(await page.evaluate(() => document.body.dataset.clicked ?? '')).toBe(expected);
        expect(report.controlActivated).toBe(open || expected === 'expand');
        if (open) {
          expect(await page.getByRole('dialog').isVisible()).toBe(true);
          expect(shots[0]!.sha256).not.toBe(shots[1]!.sha256);
        }
      }
    } finally {
      await page.context().close();
    }
  }, 20_000);

  workerTest('measures real visual defects and archives five independently captured viewport states', async () => {
    const nodes = boundChildren('locked');
    nodes[1]!.mutable = 'LOCKED';
    const dir = await artifact(`<header>Workspace</header><main data-eu-id="root">
      <div data-eu-id="locked">Protected card</div>
      <div data-eu-id="contrast"><span>Low contrast</span></div>
      <div data-eu-id="large-contrast">Low contrast in large text</div>
      <div data-eu-id="clipped"><div class="clip"><span>Clipped text without an ellipsis</span></div></div>
      <div data-eu-id="ellipsis" class="clip ellipsis">Intentionally ellipsized text</div>
      <p class="clip" aria-hidden="true">Assistive layout text</p>
      <div data-eu-id="screen-reader" class="sr-only">Screen reader label</div>
      <button class="zero" aria-label="Unusable"></button><div inert><button class="zero"></button></div>
      <button id="expand" type="button" aria-expanded="false">Expand</button><p id="extra" hidden>Expanded</p>
      <section data-scroll-chapter="anchor" data-scroll-progress="0">Anchor</section>
      <div data-eu-3d-proxy="proxy" data-3d-projected-rect="0 0 16 8"></div>
      <div class="cover"></div>
    </main>`, baseCss + `
      body { background: white; }
      [data-theme="light"] body { background: #def; }
      header { height: 99px; }
      [data-eu-id="locked"] { width: 80px; height: 28px; }
      [data-eu-id="contrast"] { color: #777; background: rgba(0,0,0,.45); }
      [data-eu-id="large-contrast"] { color: color-mix(in srgb, #555, #999); background: #aaa; font-size: 24px; }
      .clip { width: 52px; overflow: clip; white-space: nowrap; }
      .ellipsis { overflow: hidden; text-overflow: ellipsis; }
      .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; }
      .zero { display: inline-block; width: 0; height: 20px; padding: 0; border: 0; }
      [data-eu-3d-proxy] { position: fixed; top: 0; left: 0; width: 16px; height: 8px; pointer-events: none; }
      .cover { position: absolute; top: 105px; left: 24px; width: 32px; height: 16px; z-index: 1; background: white; }
      #extra { background: #abc; height: 120px; }
    `, `document.querySelector('#expand').onclick = (event) => {
      event.currentTarget.setAttribute('aria-expanded', 'true'); document.querySelector('#extra').hidden = false;
    };`);
    const shotsDir = join(await workspace(), 'review');
    const result = await run(dir, contract({ nodes }), { shotsDir });
    expect(result.executedProbes, result.consoleErrors.join('\n')).toEqual(expect.arrayContaining([
      'visual-composition', 'visual-contrast', 'locked-geometry',
    ]));
    expect(result.visualComposition).toHaveLength(3);
    expect(result.visualComposition?.[0]).toMatchObject({ viewport: '1440x900', headerHeight: 99, headerRatio: 0.11,
      viewportHeight: 900, docHeight: 900, firstFoldDocRatio: 1, clippedTextEuIds: ['clipped'], zeroSizeInteractiveCount: 1 });
    const contrast = result.visualContrast?.violations.find(({ euId }) => euId === 'contrast');
    expect(contrast).toMatchObject({ required: 4.5, isLargeText: false });
    expect(contrast?.ratio).toBeCloseTo(1.34, 1);
    expect(result.visualContrast?.violations.find(({ euId }) => euId === 'large-contrast'))
      .toMatchObject({ required: 3, isLargeText: true });
    expect(result.lockedGeometry).toHaveLength(3);
    const { sentinelDigest, ...desktop } = result.lockedGeometry![0]!;
    expect(desktop).toMatchObject({ viewport: '1440x900', docWidth: 1440, docHeight: 900,
      lockedNodes: [{ euId: 'locked', rect: { x: 0, y: 99, width: 80, height: 28 }, hitTestable: false }],
      scrollAnchors: [{ id: 'anchor' }], proxies: [{ id: 'proxy', rect: { x: 0, y: 0, width: 16, height: 8 } }],
    });
    expect(sentinelDigest).toBe(hashCanonical(desktop));

    const labels = ['1440_default', '1440_interactive', '1440_alt_theme', '768_tablet', '390_mobile'];
    expect(result.visualShots?.map(({ label }) => label)).toEqual(labels);
    for (const { label, file, sha256 } of result.visualShots!) {
      expect(file).toBe(`${label}.png`);
      const png = await readFile(join(shotsDir, file));
      expect(sha256).toBe(createHash('sha256').update(png).digest('hex'));
      const width = Number(label.split('_')[0]);
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([width, width === 1440 ? 900 : width === 768 ? 1024 : 844]);
    }
    expect(new Set(result.visualShots?.slice(0, 3).map(({ sha256 }) => sha256)).size).toBe(3);
    const report = JSON.parse(await readFile(join(shotsDir, 'visual-report.json'), 'utf8'));
    expect(report).toMatchObject({ artifactHash: result.artifactHash, shots: result.visualShots });
  }, 20_000);

  workerTest('reuses authenticated parent samples across a color change and runs the full probes on drift or tampering', async () => {
    const nodes = boundChildren('locked', 'controls', 'target');
    nodes[1]!.mutable = 'LOCKED';
    const edge: CausalEdge = {
      edgeId: 'activation', edgeType: 'TRIGGERS_STATE', sourceEuId: 'controls', targetEuId: 'target', label: 'Activate', evidenceRef: null,
      replayPlan: { steps: [{ action: 'click', expectAttr: 'data-active', expectAttrValue: 'yes' }] },
    };
    const graph = contract({ nodes, edges: [edge] });
    const nextGraph = structuredClone(graph);
    nextGraph.revision = 'r2';
    nextGraph.atoms.surface.ink!.value = '#234567';
    expect(computeVisualContractHash(nextGraph)).not.toBe(computeVisualContractHash(graph));
    const markup = `<main data-eu-id="root"><p data-eu-id="locked">Locked</p>
      <button data-eu-id="controls">Activate</button><p data-eu-id="target">Target</p></main>`;
    const js = `document.querySelector('button').onclick = () => { document.querySelector('[data-eu-id="target"]').dataset.active = 'yes'; };`;
    const css = baseCss + '[data-eu-id="locked"] { color: black; }';
    const baseDir = await artifact(markup, css, js);
    const nextCss = css.replace('#123456', '#234567');
    const nextDir = await artifact(markup, nextCss, js);
    const driftDir = await artifact(markup, nextCss + '[data-eu-id="locked"] { margin-left: 1px; }', js);
    const trustRootDir = await workspace();
    const base = await run(baseDir, graph, { trustRootDir });
    expect(base.interactions).toMatchObject([{ edgeId: 'activation', passed: true }]);
    const selectedProbes: ProbeCapability[] = ['static-ast', 'viewport-layout', 'token-computed', 'visual-composition', 'visual-contrast', 'locked-geometry'];
    const baseObservation = JSON.parse(JSON.stringify(base)) as typeof base;
    const visualProbes: ProbeCapability[] = ['visual-composition', 'visual-contrast', 'locked-geometry'];
    const tampered = structuredClone(baseObservation);
    tampered.scroll!.monotonic = false;
    tampered.observationHash = computeObservationCoreHash(tampered);

    // These four independent replays only read the parent. Each still starts
    // its own worker, Chromium profile and loopback origin. Wait for all of them
    // before making assertions so a failure cannot tear down a sibling's files.
    const replays = await Promise.allSettled([
      run(nextDir, nextGraph, { trustRootDir, selectedProbes, baseObservation, artifactHash: 'sha256:next' }),
      run(nextDir, nextGraph, { trustRootDir, selectedProbes: visualProbes, baseObservation }),
      run(driftDir, nextGraph, { trustRootDir, selectedProbes: visualProbes, baseObservation, artifactHash: 'sha256:drift' }),
      run(nextDir, nextGraph, { trustRootDir, selectedProbes, baseObservation: tampered }),
    ]);
    const value = (item: PromiseSettledResult<typeof base>) => {
      if (item.status === 'rejected') throw item.reason;
      return item.value;
    };
    const [partial, visualOnly, drift, rejected] = [value(replays[0]), value(replays[1]), value(replays[2]), value(replays[3])] as const;
    expect(partial.reusedProbes, partial.consoleErrors.join('\n')).toEqual(expect.arrayContaining([
      'fsm-replay', 'scroll-monotonic', 'webgl-budget', 'webgl-context-loss', 'reduced-motion',
    ]));
    expect(partial.reusedFromObservationHash).toBe(base.observationHash);
    expect(partial.lockedGeometry).toEqual(base.lockedGeometry);
    expect(partial.viewports[0]?.computedTokens['--kw-ink']?.resolvedValue).toBe('#234567');
    expect(partial.interactions).toEqual(base.interactions);
    expect(partial.scroll).toEqual(base.scroll);
    expect(partial.webgl).toEqual(base.webgl);
    const { publicKeyPem } = verifier.readTrustRootPublicKey(trustRootDir);
    expect(partial.observationHash).toBe(computeObservationCoreHash(partial));
    expect(verifyCanonicalSignature(collectorAttestationPayload(partial, computeVisualContractHash(nextGraph)),
      partial.collectorAttestation!, publicKeyPem).ok).toBe(true);

    expect(visualOnly.reusedFromObservationHash).toBe(base.observationHash);
    expect(visualOnly.executedProbes.filter((probe) => !visualOnly.reusedProbes?.includes(probe))).toEqual([
      'visual-composition', 'locked-geometry', 'visual-contrast',
    ]);
    expect(visualOnly.viewports).toEqual([]);

    expect(drift.reusedFromObservationHash).toBeUndefined();
    expect(drift.lockedGeometry?.[0]?.lockedNodes[0]?.rect.x).toBe(1);
    expect(drift.executedProbes).toEqual(expect.arrayContaining(['fsm-replay', 'static-ast', 'viewport-layout', 'token-computed']));
    expect(drift.scroll?.samples).toHaveLength(5);

    expect(rejected.reusedFromObservationHash).toBeUndefined();
    expect(rejected.scroll?.monotonic).toBe(true);
  }, 25_000, 2);
});

describe('isolated local Chromium', () => {
  workerTest('observes responsive layout, EU identity, real tokens and visible controls', async () => {
    const graph = contract();
    const dir = await artifact('<main data-eu-id="root"><h1>Workspace</h1><button>Open</button><span hidden>仅供演示</span></main>');
    const result = await run(dir, graph);
    expect(result.consoleErrors).toEqual([]);
    expect(result.missingProbes).toEqual([]);
    expect(result.externalRequestsBlocked).toEqual([]);
    expect(result.contractHash).toBe(hashCanonical(graph));
    expect(result.env.chromiumVersion).toMatch(/^\d+\./);
    expect(result.astAudit).toMatchObject({ passed: true, staticTraceIds: ['root'], hasReducedMotionQuery: true });
    expect(result.viewports.map(({ clientWidth }) => clientWidth)).toEqual([1440, 768, 390]);
    for (const viewport of result.viewports) {
      expect(viewport).toMatchObject({
        boundEuIds: ['root'], duplicateEuIds: [], horizontalOverflowPx: 0, textNodeCount: 2,
        interactiveControlCount: 1, nonAllowedBitmapAreaRatio: 0, defensiveMicrocopyHits: [],
        occludedTextEuIds: [], computedTokens: { '--kw-ink': { declared: true, referenced: true, resolvedValue: '#123456' } },
      });
    }
    expect(result.webgl?.reducedMotionZeroed).toBe(true);
  }, 20_000);

  workerTest('reports mobile overflow, duplicated bindings, visible microcopy and painted canvas occlusion', async () => {
    const dir = await artifact(`
      <main data-eu-id="root"><span data-eu-id="duplicate">仅供演示</span><span data-eu-id="duplicate"> Copy </span></main>
      <canvas aria-hidden="true"></canvas>`,
      baseCss + 'main { width: 450px; } canvas { position: fixed; inset: 0; width: 240px; height: 40px; pointer-events: none; background: #000; }');
    const result = await run(dir);
    expect(result.viewports[0]?.horizontalOverflowPx).toBe(0);
    expect(result.viewports[2]).toMatchObject({
      viewport: '390x844', horizontalOverflowPx: 60, defensiveMicrocopyHits: ['仅供演示'],
      duplicateEuIds: ['duplicate'], occludedTextEuIds: ['duplicate'],
    });
    expect(result.viewports[2]!.nonAllowedBitmapAreaRatio).toBeGreaterThan(0);
  }, 20_000);

  workerTest('blocks requests to every other local origin and serves files only inside the artifact', async () => {
    const outer = await workspace();
    const dir = join(outer, 'artifact');
    await mkdir(dir);
    await writeFile(join(outer, 'outside.txt'), 'private file');
    await symlink(outer, join(dir, 'linked'), process.platform === 'win32' ? 'junction' : 'dir');
    let requestsReceived = 0;
    const otherOrigin = createServer((_request, response) => {
      requestsReceived++;
      response.end('other origin');
    });
    otherOrigin.on('upgrade', (_request, socket) => { requestsReceived++; socket.destroy(); });
    await new Promise<void>((resolve) => otherOrigin.listen(0, '127.0.0.1', resolve));
    try {
      const address = otherOrigin.address();
      if (address === null || typeof address === 'string') throw new Error('Missing test server port');
      const outsideUrl = `http://127.0.0.1:${address.port}/asset`;
      await writeFile(join(dir, 'asset.txt'), 'inside');
      await writeFile(join(dir, 'index.html'), `<!doctype html><main data-eu-id="root">Waiting</main>
        <img src="${outsideUrl}"><script type="module">
          const a = await fetch('/asset.txt');
          const b = await fetch('/..%2Foutside.txt');
          const c = await fetch('/linked/outside.txt');
          new WebSocket(document.querySelector('img').src.replace('http:', 'ws:'));
          document.querySelector('main').innerText = (await a.text()) + ': ' + b.status;
          if (a.status !== 200 || b.status !== 403 || c.status !== 403) throw Error('Static visibility mismatch');
        </script>`);
      const result = await run(dir);
      expect(result.consoleErrors.filter((error) => error.includes('Static visibility mismatch'))).toEqual([]);
      expect(result.externalRequestsBlocked).toContain(outsideUrl);
      expect(result.externalRequestsBlocked).toContain(outsideUrl.replace('http:', 'ws:'));
      expect(requestsReceived).toBe(0);
    } finally {
      await new Promise<void>((resolve) => otherOrigin.close(() => resolve()));
    }
  }, 20_000);

  workerTest('records missing Chromium evidence for missing index and launch failure', async () => {
    const dir = await workspace();
    const missing = await run(dir);
    expect(missing.viewports).toEqual([]);
    expect(missing.webgl).toBeNull();
    expect(missing.missingProbes).toContain('viewport-layout');
    expect(missing.consoleErrors.join(' ')).toContain('index.html');
    await writeFile(join(dir, 'index.html'), '<!doctype html><p>Ready</p>');
    const failed = await run(dir, contract(), { executablePath: join(dir, 'nonexistent.exe') });
    expect(failed.missingProbes).toContain('viewport-layout');
    expect(failed.viewports).toEqual([]);
    expect(failed.consoleErrors.join(' ')).toContain('nonexistent.exe');
  }, 15_000);

  workerTest('authenticates a keyboard focus loop and actually replays a state transition', async () => {
    const edge = (edgeId: string, edgeType: CausalEdge['edgeType'], sourceEuId: string, targetEuId: string): CausalEdge =>
      ({ edgeId, edgeType, sourceEuId, targetEuId, label: edgeId, evidenceRef: null });
    const graph = contract({ nodes: boundChildren('trigger', 'dialog', 'unused'), edges: [
      edge('open', 'TRIGGERS_STATE', 'trigger', 'dialog'),
      edge('restore', 'RESTORES_FOCUS', 'dialog', 'trigger'),
      edge('inert', 'TRIGGERS_STATE', 'unused', 'dialog'),
    ] });
    const dir = await artifact(`<main data-eu-id="root">
      <button data-eu-id="trigger">Open dialog</button><button data-eu-id="unused">Inert</button>
      <section data-eu-id="dialog" role="dialog" aria-modal="true" hidden><button>A</button><button>B</button></section>
    </main>`, baseCss, `
      const trigger = document.querySelector('[data-eu-id="trigger"]');
      const dialog = document.querySelector('[role="dialog"]');
      const [a, b] = dialog.querySelectorAll('button');
      trigger.onclick = () => { dialog.hidden = false; a.focus(); };
      dialog.onkeydown = (event) => {
        if (event.key === 'Escape') { dialog.hidden = true; trigger.focus(); }
        if (event.key === 'Tab') { event.preventDefault(); (document.activeElement === a ? b : a).focus(); }
      };
    `);
    const result = await run(dir, graph);
    expect(result.consoleErrors).toEqual([]);
    expect(result.interactions.map(({ edgeId, executed, passed }) => [edgeId, executed, passed]))
      .toEqual([['open', true, true], ['restore', true, true], ['inert', true, false]]);
  }, 20_000);

  workerTest('uses filter input, pointer entry and trusted wheel events on the declared surfaces', async () => {
    const edge = (edgeId: string, edgeType: CausalEdge['edgeType'], sourceEuId: string, targetEuId: string): CausalEdge =>
      ({ edgeId, edgeType, sourceEuId, targetEuId, label: edgeId, evidenceRef: null });
    const graph = contract({ nodes: boundChildren('filter-control', 'list', 'sensor', 'neighbor', 'scroll'), edges: [
      edge('filter', 'FILTERS_VIEW', 'filter-control', 'list'),
      edge('scale', 'MODULATES_NEIGHBOR', 'sensor', 'neighbor'),
      edge('wheel', 'SCROLLS_INDEPENDENTLY', 'scroll', 'root'),
    ] });
    const dir = await artifact(
      '<main data-eu-id="root"><input data-eu-id="filter-control" type="search"><ul data-eu-id="list"><li>First record</li></ul>' +
      '<button id="sensor" data-eu-id="sensor">Hover</button><button id="neighbor" data-eu-id="neighbor">Neighbor</button>' +
      '<section data-eu-id="scroll" class="scroll"><p>Scrollable content</p></section></main>',
      baseCss + '.scroll { width: 200px; height: 100px; overflow: auto; } .scroll p { height: 500px; }' +
      '#sensor:hover + #neighbor { transform: scale(1.2); }',
      "document.querySelector('input').oninput = (event) => { document.querySelector('li').hidden = !!event.target.value; };",
    );
    const result = await run(dir, graph);
    expect(result.consoleErrors).toEqual([]);
    expect(result.interactions.map(({ passed }) => passed)).toEqual([true, true, true]);
    expect(result.interactions[2]?.metrics).toMatchObject({ sourceDelta: 100, targetDelta: 0 });
  }, 20_000);

  workerTest('samples instanced and indexed-range WebGL2 draws, scroll progress, projection and context loss', async () => {
    const graph = contract({ activeDomains: ['3d'], nodes: [{
      ...contract().nodes[0]!, role: '3d_stage',
      spatial: { tier: 'DOM_SYNCED_3D', scrollAnchor: { chapterId: 'story', range: [0, 1], drive: 'css-scroll' }, a11yMirror: true },
    }] });
    const dir = await artifact(
      '<main data-eu-id="root"><h1>Showcase</h1><canvas width="64" height="64"></canvas>' +
      '<div data-kaiwu-fallback hidden>Vector fallback</div>' +
      '<div class="proxy" data-eu-3d-proxy="root" data-3d-projected-rect="[25,22,56,34]"></div>' +
      '<section data-scroll-chapter="story" data-scroll-progress="0"></section></main>',
      baseCss + 'main{min-height:2100px} .proxy{position:fixed;left:24px;top:20px;width:56px;height:34px;pointer-events:none}',
      [
        "const canvas = document.querySelector('canvas');",
        "const gl = canvas.getContext('webgl2', { alpha: false });",
        "if (!gl) throw Error('WebGL2 fixture did not start');",
        "let visible = true;",
        "new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(canvas);",
        "canvas.addEventListener('webglcontextlost', (event) => { if (!gl.isContextLost()) throw Error('Context loss must be real'); event.preventDefault(); document.querySelector('[data-kaiwu-fallback]').hidden=false; });",
        "function shader(type, src) { const result=gl.createShader(type); gl.shaderSource(result, src); gl.compileShader(result); if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(result)); return result; }",
        "const program = gl.createProgram();",
        "gl.attachShader(program, shader(gl.VERTEX_SHADER, '#version 300 es\\nvoid main() { vec2 p[3] = vec2[3](vec2(-0.8,-0.8),vec2(0.8,-0.8),vec2(0.,0.8)); gl_Position = vec4(p[gl_VertexID], 0., 1.); }'));",
        "gl.attachShader(program, shader(gl.FRAGMENT_SHADER, '#version 300 es\\nprecision mediump float; out vec4 color; void main() { color=vec4(0.8,0.2,0.1,1.); }'));",
        "gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)); gl.useProgram(program);",
        "function paint(){ if(visible && !gl.isContextLost()) {",
        "  const vao = gl.createVertexArray(), fbo = gl.createFramebuffer(), rbo = gl.createRenderbuffer();",
        "  const buffer = gl.createBuffer(), texture = gl.createTexture();",
        "  gl.bindVertexArray(vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);",
        "  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0,1,2,0,2,1]), gl.STATIC_DRAW);",
        "  gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, 3);",
        "  gl.drawRangeElements(gl.TRIANGLES, 0, 2, 6, gl.UNSIGNED_SHORT, 0);",
        "  if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL2 draw failed');",
        "  if (window.__KAIWU_PROBE__.webglSnapshot().outstandingResources !== 5) throw Error('Five WebGL2 resources must be counted');",
        "  gl.deleteBuffer(buffer); gl.deleteBuffer(buffer);",
        "  if (window.__KAIWU_PROBE__.webglSnapshot().outstandingResources !== 4) throw Error('Duplicate deletion changed the budget');",
        "  gl.deleteVertexArray(vao); gl.deleteFramebuffer(fbo); gl.deleteRenderbuffer(rbo); gl.deleteTexture(texture);",
        "  if (window.__KAIWU_PROBE__.webglSnapshot().outstandingResources !== 0) throw Error('WebGL2 disposal is incomplete');",
        "} requestAnimationFrame(paint); }",
        "requestAnimationFrame(paint);",
        "window.addEventListener('scroll', () => { document.querySelector('[data-scroll-chapter]').dataset.scrollProgress = String(window.scrollY / (document.documentElement.scrollHeight - innerHeight)); });",
      ].join('\n'),
    );
    const result = await run(dir, graph);
    expect(result.consoleErrors).toEqual([]);
    expect(result.missingProbes).toEqual([]);
    expect(result.scroll?.samples).toHaveLength(5);
    for (const [index, progress] of [0, 0.25, 0.5, 0.75, 1].entries()) {
      expect(result.scroll!.samples[index]!.chapters.story).toBeCloseTo(progress, 3);
    }
    expect(result.scroll).toMatchObject({ monotonic: true, reachedEnd: true });
    expect(result.webgl).toMatchObject({
      activeContexts: 1, maxDrawCallsPerFrame: 2, maxTrianglesPerFrame: 5,
      undisposedResourcesDelta: 0, pausedWhenHidden: true, maxDomSyncDriftPx: 2,
      contextLostFallbackVisible: true, reducedMotionZeroed: true,
    });
    expect(result.webgl?.contextLostFallbackMs).toBeLessThanOrEqual(300);
    expect(result.env.webglRenderer).not.toBe('');
  }, 20_000);

  for (const kind of ['VertexArray', 'Framebuffer', 'Renderbuffer']) {
    workerTest(`catches an undisposed WebGL2 ${kind} on canvas removal`, async () => {
      const dir = await artifact('<main data-eu-id="root"><canvas width="64" height="64"></canvas></main>',
        baseCss + 'main{min-height:2100px}', `
          const canvas = document.querySelector('canvas');
          const gl = canvas.getContext('webgl2');
          if (!gl || !gl.create${kind}()) throw Error('WebGL2 fixture could not allocate ${kind}');
          window.addEventListener('scroll', () => {
            if (window.scrollY > 0 && !gl.isContextLost()) canvas.remove();
          });
        `);
      const result = await run(dir);
      expect(result.consoleErrors).toEqual([]);
      expect(result.missingProbes).toEqual([]);
      expect(result.executedProbes).toEqual(expect.arrayContaining(['webgl-budget', 'webgl-context-loss']));
      expect(result.webgl).toMatchObject({ activeContexts: 1, undisposedResourcesDelta: 1 });
    }, 20_000);
  }

  workerTest('tracks extension VAOs on a WebGL1 context', async () => {
    const dir = await artifact('<main data-eu-id="root"><canvas></canvas></main>', baseCss, `
      const gl = document.querySelector('canvas').getContext('webgl');
      const oes = gl?.getExtension('OES_vertex_array_object');
      if (!oes || gl.getExtension('OES_vertex_array_object') !== oes) throw Error('WebGL1 VAO extension is unavailable');
      const vao = oes.createVertexArrayOES();
      if (!vao || window.__KAIWU_PROBE__.webglSnapshot().outstandingResources !== 1) throw Error('Extension VAO was not counted');
      oes.deleteVertexArrayOES(vao);
      if (window.__KAIWU_PROBE__.webglSnapshot().outstandingResources !== 0) throw Error('Extension VAO was not disposed');
    `);
    const result = await run(dir);
    expect(result.consoleErrors).toEqual([]);
    expect(result.missingProbes).toEqual([]);
    expect(result.webgl).toMatchObject({ activeContexts: 1, undisposedResourcesDelta: 0 });
  }, 20_000);

  it('reads the visible digit Range, precise baseline deltas and extra text nodes in Chromium', async () => {
    const page = await fixturePage();
    try {
      await verifier.installBrowserProbeOnPage(page);
      const markup = `<!doctype html><style>
        .slot { display: inline-block; position: relative; overflow: hidden; width: 100px; height: 40px; font: 20px monospace; }
        .clipped { position: absolute; top: -40px; }
        [data-next-glyph]::before { content: attr(data-next-glyph); position: absolute; top: 40px; }
        </style>
        <span class="slot" id="drift" data-kaiwu-glyph-reel="true" aria-hidden="true"><span hidden>0</span><span class="clipped">1</span><span data-target>72</span></span>
        <span class="slot" id="still" data-sample data-kaiwu-glyph-reel="true"><span data-next-glyph="9">4</span></span>
        <span class="slot" data-kaiwu-glyph-reel="true" hidden style="display: none">3</span>`;
      await page.goto('data:text/html;charset=utf-8,' + encodeURIComponent(markup));
      const [current, baseline] = await page.evaluate(() => {
        const range = document.createRange();
        const text = document.querySelector('[data-target]')!.firstChild!;
        range.setStart(text, 0);
        range.setEnd(text, 1);
        const { x, y, width, height } = range.getBoundingClientRect();
        const baseline = { x: x - 0.06256, y: y + 0.00006, width: width + 0.03126, height: height - 0.045678 };
        document.querySelector('#drift')!.setAttribute('data-glyph-baseline-rect', JSON.stringify(baseline));
        return [{ width, height }, baseline] as const;
      });
      const first = await verifier.measureGlyphStability(page);
      expect(first).toHaveLength(2);
      expect(first[0]).toEqual({
        id: 'drift', baselineWidth: baseline.width, baselineHeight: baseline.height,
        currentWidth: current.width, currentHeight: current.height,
        deltaW: 0.0313, deltaH: 0.0457, deltaX: 0.0626, deltaY: 0.0001, extraTextNodes: 2, reducedMotion: false,
      });
      expect(first[1]).toMatchObject({ id: 'still', currentWidth: current.width, currentHeight: current.height,
        deltaW: 0, deltaH: 0, deltaX: 0, deltaY: 0, extraTextNodes: 0, reducedMotion: false });
      expect(await page.locator('#still').getAttribute('data-glyph-baseline-rect')).toBeNull();

      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.locator('#still span').evaluate((glyph) => { glyph.textContent = '8'; });
      expect(await verifier.measureGlyphStability(page, '[data-sample]')).toEqual([{ ...first[1], reducedMotion: true }]);
    } finally {
      await page.context().close();
    }
  }, 20_000);

  workerTest('counts distinct graphics contexts and falsifies motion that ignores reduced preference', async () => {
    const dir = await artifact(
      '<main data-eu-id="root"><p>Motion</p><canvas></canvas><canvas></canvas></main>',
      ':root{--kw-ink:#123456} body{color:var(--kw-ink);margin:0} p{animation:spin 1s linear infinite}' +
      '@keyframes spin{to{transform:rotate(10deg)}}',
      "for (const canvas of document.querySelectorAll('canvas')) { const gl = canvas.getContext('webgl'); if (!gl) throw Error('No WebGL'); canvas.getContext('webgl'); }",
    );
    const result = await run(dir, contract({ activeDomains: ['3d'] }));
    expect(result.consoleErrors).toEqual([]);
    expect(result.webgl).toMatchObject({ activeContexts: 2, contextLostFallbackVisible: false, reducedMotionZeroed: false });
  }, 20_000);

  workerTest('tests rendered parameter extremes and catches real mobile overflow', async () => {
    const graph = contract({ activeDomains: ['kit'], nodes: [{
      ...contract().nodes[0]!,
      componentRef: { registryId: '@kaiwu/test-card', variant: 'default', versionRange: '*', paramOverrides: {} },
    }] });
    const dir = await artifact(
      '<main data-eu-id="root"><label>Width <input type="range" min="60" max="470" value="180"></label><div>Card</div></main>',
      baseCss,
      "const slider = document.querySelector('input'); slider.addEventListener('input', () => { document.querySelector('main div').style.width = slider.value + 'px'; });",
    );
    const result = await run(dir, graph, { includeKitSliderExtremes: true });
    expect(result.consoleErrors).toEqual([]);
    expect(result.kitProbes).toEqual([{
      componentId: '@kaiwu/test-card', globalStyleLeaks: 0, extremesTested: [
        { preset: 'default', consoleErrors: 0, overflowPx: 0, passed: true },
        { preset: 'min', consoleErrors: 0, overflowPx: 0, passed: true },
        { preset: 'max', consoleErrors: 0, overflowPx: 80, passed: false },
      ],
    }]);
  }, 20_000);

  workerTest('samples enabled kit options while distinguishing local reflow from a host style leak', async () => {
    const nodes = boundChildren('local', 'leaking');
    for (const node of nodes.slice(1)) {
      node.componentRef = { registryId: `@kaiwu/${node.id}`, variant: 'default', versionRange: '*', paramOverrides: {} };
    }
    const dir = await artifact(`<main data-eu-id="root">
      <section data-eu-id="local">
        <select aria-label="Density" data-kaiwu-param="density">
          <optgroup disabled label="Unavailable"><option value="invalid-min">Unavailable</option></optgroup>
          <option value="compact">Compact</option><option value="regular" selected>Regular</option><option value="expanded">Expanded</option>
          <optgroup disabled label="Unavailable"><option value="invalid-max">Unavailable</option></optgroup>
        </select>
        <input aria-label="Show details" type="checkbox" data-kaiwu-param="details" />
        <div id="content"></div>
      </section>
      <section data-eu-id="leaking"><input aria-label="Accent" type="range" min="1" max="9" value="5" /></section>
    </main>`, baseCss, `
      document.querySelector('select').addEventListener('change', ({ target }) => {
        if (!['compact', 'expanded'].includes(target.value)) throw Error('Disabled option was selected');
        document.querySelector('#content').style.height = target.value === 'expanded' ? '170px' : '60px';
      });
      document.querySelector('input[type="checkbox"]').addEventListener('change', ({ target }) => {
        if (target.checked && document.querySelector('select').value !== 'expanded') throw Error('Max preset was not applied');
      });
      document.querySelector('input[type="range"]').addEventListener('input', ({ target }) => {
        if (target.value === '9') document.body.style.backgroundColor = 'red';
      });
    `);
    const result = await run(dir, contract({ activeDomains: ['kit'], nodes }), { includeKitSliderExtremes: true });
    expect(result.consoleErrors).toEqual([]);
    expect(result.missingProbes).not.toContain('kit-extremes');
    expect(result.kitProbes).toEqual([
      { componentId: '@kaiwu/local', globalStyleLeaks: 0, extremesTested: ['default', 'min', 'max'].map((preset) => ({
        preset, consoleErrors: 0, overflowPx: 0, passed: true,
      })) },
      { componentId: '@kaiwu/leaking', globalStyleLeaks: 1, extremesTested: ['default', 'min', 'max'].map((preset) => ({
        preset, consoleErrors: 0, overflowPx: 0, passed: preset !== 'max',
      })) },
    ]);
  }, 20_000);

  workerTest('fuses the worker deadline and returns missing evidence', async () => {
    const dir = await artifact('<p>Unresponsive artifact</p>', baseCss, 'for (;;) {}');
    const result = await run(dir, contract(), { timeoutMs: 1_500 });
    expect(result.consoleErrors.join('\n')).toContain('1500 ms deadline');
    expect(result.consoleErrors.join('\n')).not.toContain('Verifier cleanup failed');
    expect(result.missingProbes).toContain('viewport-layout');
    expect(result.viewports).toEqual([]);
  }, 12_000);
});
