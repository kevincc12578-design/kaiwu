import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EUContractGraphSchema, hashCanonical, type CausalEdge, type EUContractGraph } from '@kaiwu/core-contracts';
import { afterEach, describe, expect, it } from 'vitest';
import * as verifier from '../src/index.js';

const workspaces: string[] = [];
afterEach(async () => {
  await Promise.all(workspaces.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function workspace() {
  const dir = await mkdtemp(join(tmpdir(), 'kaiwu-fixture-'));
  workspaces.push(dir);
  return dir;
}

const epistemic = {
  origin: 'observed', validation: 'verified',
  lineage: { sourceRefs: [], parentRefs: [], operatorRef: 'fixture', ruleRevRefs: [], baseSnapshotRev: 'r1' },
} as const;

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

function run(dir: string, graph = contract(), options: Partial<verifier.VerifyRunOptions> = {}) {
  return verifier.createVerifierRunner().runIsolated({
    contract: graph, artifactDir: dir, artifactHash: 'sha256:fixture', ...options,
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

describe('isolated local Chromium', () => {
  it('observes responsive layout, EU identity, real tokens and visible controls', async () => {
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

  it('reports mobile overflow, duplicated bindings, visible microcopy and painted canvas occlusion', async () => {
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

  it('blocks requests to every other local origin and serves files only inside the artifact', async () => {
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

  it('records missing Chromium evidence for missing index and launch failure', async () => {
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

  it('authenticates a keyboard focus loop and actually replays a state transition', async () => {
    const edge = (edgeId: string, edgeType: CausalEdge['edgeType'], sourceEuId: string, targetEuId: string): CausalEdge =>
      ({ edgeId, edgeType, sourceEuId, targetEuId, label: edgeId, evidenceRef: null });
    const graph = contract({ edges: [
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

  it('uses filter input, pointer entry and trusted wheel events on the declared surfaces', async () => {
    const edge = (edgeId: string, edgeType: CausalEdge['edgeType'], sourceEuId: string, targetEuId: string): CausalEdge =>
      ({ edgeId, edgeType, sourceEuId, targetEuId, label: edgeId, evidenceRef: null });
    const graph = contract({ edges: [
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

  it('samples real instanced WebGL draws, scroll progress, projection and context-loss degradation', async () => {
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
        "canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); document.querySelector('[data-kaiwu-fallback]').hidden=false; });",
        "function shader(type, src) { const result=gl.createShader(type); gl.shaderSource(result, src); gl.compileShader(result); if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(result)); return result; }",
        "const program = gl.createProgram();",
        "gl.attachShader(program, shader(gl.VERTEX_SHADER, '#version 300 es\\nvoid main() { vec2 p[3] = vec2[3](vec2(-0.8,-0.8),vec2(0.8,-0.8),vec2(0.,0.8)); gl_Position = vec4(p[gl_VertexID], 0., 1.); }'));",
        "gl.attachShader(program, shader(gl.FRAGMENT_SHADER, '#version 300 es\\nprecision mediump float; out vec4 color; void main() { color=vec4(0.8,0.2,0.1,1.); }'));",
        "gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)); gl.useProgram(program);",
        "const buffer=gl.createBuffer(); const texture=gl.createTexture(); gl.deleteBuffer(buffer); gl.deleteTexture(texture);",
        "function paint(){ if(visible && !gl.isContextLost()) { gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, 2); } requestAnimationFrame(paint); }",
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
      activeContexts: 1, maxDrawCallsPerFrame: 1, maxTrianglesPerFrame: 2,
      undisposedResourcesDelta: 0, pausedWhenHidden: true, maxDomSyncDriftPx: 2,
      contextLostFallbackVisible: true, reducedMotionZeroed: true,
    });
    expect(result.webgl?.contextLostFallbackMs).toBeLessThanOrEqual(300);
    expect(result.env.webglRenderer).not.toBe('');
  }, 20_000);

  it('counts distinct graphics contexts and falsifies motion that ignores reduced preference', async () => {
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

  it('tests rendered parameter extremes and catches real mobile overflow', async () => {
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

  it('fuses the worker deadline and returns missing evidence', async () => {
    const dir = await artifact('<p>Unresponsive artifact</p>', baseCss, 'for (;;) {}');
    const result = await run(dir, contract(), { timeoutMs: 1_500 });
    expect(result.consoleErrors.join('\n')).toContain('1500 ms deadline');
    expect(result.missingProbes).toContain('viewport-layout');
    expect(result.viewports).toEqual([]);
  }, 12_000);
});
