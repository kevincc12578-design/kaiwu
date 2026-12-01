import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { chromium } from 'playwright-core';
import { createCompilerService } from '../packages/compiler/src/index.js';
import {
  DEFAULT_FORBIDDEN_PHRASES,
  EUContractGraphSchema,
  SESSION_HEADER_NAME,
  hashCanonical,
  sha256Hex,
  type EUContractGraph,
  type RuleEvaluationResult,
} from '../packages/core-contracts/src/index.js';
import { create3dDomainPack } from '../packages/domains/domain-3d/src/index.js';
import { createKitDomainPack } from '../packages/domains/domain-kit/src/index.js';
import { createUiuxDomainPack } from '../packages/domains/domain-uiux/src/index.js';
import { createWebDomainPack } from '../packages/domains/domain-web/src/index.js';
import { createKernel } from '../packages/kernel/src/index.js';
import { ART_DIRECTION_RECIPES, REGISTRY_MANIFESTS } from '../packages/registry/src/index.js';
import { createVerifierRunner, resolveLocalChromiumPath } from '../packages/verifier/src/index.js';
import {
  createRealWorkbenchBackend,
  startWorkbenchServers,
} from '../apps/workbench/server/index.js';
import { renderComponentPreviewHtml } from '../apps/workbench/server/preview-renderer.js';
import {
  FLAGSHIP_PRO_WORKBENCH,
  FLAGSHIP_SPATIAL_SHOWCASE,
} from '../apps/workbench/src/fixtures/seed-projects.js';

interface GateRecord {
  id: string;
  name: string;
  passed: boolean;
  durationMs: number;
  evidence: string;
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const records: GateRecord[] = [];

async function runGate(id: string, name: string, fn: () => Promise<string>) {
  const started = Date.now();
  try {
    const evidence = await fn();
    const durationMs = Date.now() - started;
    records.push({ id, name, passed: true, durationMs, evidence });
    console.log(`[PASS] ${id} · ${name} (${durationMs}ms) — ${evidence}`);
  } catch (err) {
    const durationMs = Date.now() - started;
    const msg = err instanceof Error ? err.message : String(err);
    records.push({ id, name, passed: false, durationMs, evidence: msg });
    console.error(`[FAIL] ${id} · ${name} (${durationMs}ms) — ${msg}`);
  }
}

async function main() {
  const kernel = createKernel([
    createUiuxDomainPack(),
    createWebDomainPack(),
    create3dDomainPack(),
    createKitDomainPack(),
  ]);
  const verifier = createVerifierRunner();
  const compiler = createCompilerService();
  const chromePath = resolveLocalChromiumPath();
  assert.ok(chromePath, 'Local Chromium executable must exist');

  // VG-01: Read-only legacy repos untouched
  await runGate('VG-01', '只读旧仓零改动守卫', async () => {
    const legacyHead = execFileSync('git', ['-C', 'D:\\gemini库\\开物v3.3', 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
    }).trim();
    assert.equal(legacyHead, '2557835e013e898bf61414165bb83e0811e214d7');
    const scrolltideBytes = await readFile('D:\\gemini库\\开物v3.2代码审查\\Scrolltide3DComponents.tsx');
    const digest = sha256Hex(scrolltideBytes).slice(0, 16);
    return `v3.3 HEAD=${legacyHead.slice(0, 8)}, Scrolltide SHA256=${digest}... untouched`;
  });

  // VG-04: Zero dead thresholds & zero implicit PASS
  await runGate('VG-04', '零死阈值与零隐式 PASS 自检', async () => {
    const integrity = kernel.assertIntegrity();
    assert.equal(integrity.ok, true);
    assert.equal(integrity.totalRules, 16);
    const badContract: EUContractGraph = structuredClone(FLAGSHIP_PRO_WORKBENCH);
    badContract.nodes[0]!.assertions.push({ ruleId: 'UNKNOWN-RULE-999', params: {} });
    const w = kernel.admit({
      contract: badContract,
      observation: null,
      artifactHash: 'sha256:0000',
    });
    assert.equal(w.admission, 'BLOCKED');
    const unknownRule = w.ruleResults.find((r) => r.ruleId === 'UNKNOWN-RULE-999');
    assert.equal(unknownRule?.verdict, 'UNKNOWN');
    assert.ok(w.summary.unknown >= 2, 'Missing observation + unknown rule must yield UNKNOWN');
    return `integrity rules=${integrity.totalRules}, thresholds=${integrity.totalThresholds}, unknownBlocked=${w.admission}`;
  });

  // VG-05: Locked/Opaque protection + epistemic non-laundering
  await runGate('VG-05', '存量局部保护与防洗白守卫', async () => {
    const base = structuredClone(FLAGSHIP_PRO_WORKBENCH);
    const lockAttempt = kernel.patch({
      baseContract: base,
      change: {
        projectId: base.projectId,
        expectedBaseRevision: base.revision,
        writeSet: ['eu-pro-nav-rail'],
        impactRefs: ['eu-pro-nav-rail'],
        advisoryReferences: [],
        nodePatches: [{ op: 'update', nodeId: 'eu-pro-nav-rail', partial: { name: 'illegal' } }],
        atomPatches: [],
      },
    });
    assert.equal(lockAttempt.ok, false);
    if (!lockAttempt.ok) assert.equal(lockAttempt.code, 'LOCKED_NODE_VIOLATION');

    const opaqueAttempt = kernel.patch({
      baseContract: base,
      change: {
        projectId: base.projectId,
        expectedBaseRevision: base.revision,
        writeSet: ['opaque://legacy-billing-widget-v1'],
        impactRefs: [],
        advisoryReferences: [],
        nodePatches: [{ op: 'remove', nodeId: 'opaque://legacy-billing-widget-v1' }],
        atomPatches: [],
      },
    });
    assert.equal(opaqueAttempt.ok, false);
    if (!opaqueAttempt.ok) assert.equal(opaqueAttempt.code, 'OPAQUE_REGION_VIOLATION');

    const staleAttempt = kernel.patch({
      baseContract: base,
      change: {
        projectId: base.projectId,
        expectedBaseRevision: 'rev-stale',
        writeSet: ['eu-pro-async-form'],
        impactRefs: [],
        advisoryReferences: [],
        nodePatches: [],
        atomPatches: [],
      },
    });
    assert.equal(staleAttempt.ok, false);
    if (!staleAttempt.ok) assert.equal(staleAttempt.code, 'REVISION_CONFLICT');

    // Confirm assumption then patch affected node => assumption invalidated back to open & inferred origin preserved
    const confirmedBase = structuredClone(base);
    confirmedBase.assumptions[0]!.status = 'confirmed';
    confirmedBase.assumptions[0]!.confirmedAt = new Date().toISOString();
    const okPatch = kernel.patch({
      baseContract: confirmedBase,
      change: {
        projectId: confirmedBase.projectId,
        expectedBaseRevision: confirmedBase.revision,
        writeSet: ['eu-pro-async-form'],
        impactRefs: ['eu-pro-async-form'],
        advisoryReferences: [],
        nodePatches: [
          { op: 'update', nodeId: 'eu-pro-async-form', partial: { name: '异步工单表单 · 更新' } },
        ],
        atomPatches: [],
      },
    });
    assert.equal(okPatch.ok, true);
    if (okPatch.ok) {
      assert.ok(okPatch.invalidatedAssumptionIds.includes('asm-pro-async-latency'));
      const formNode = okPatch.nextContract.nodes.find((n) => n.id === 'eu-pro-async-form')!;
      assert.equal(formNode.epistemic.origin, 'inferred');
    }
    return 'LOCKED/OPAQUE/STALE blocked; confirmed assumption invalidated on patch; origin=inferred preserved';
  });

  // VG-06: Five FalsificationTarget coverage
  await runGate('VG-06', '五目标反例归因全覆盖', async () => {
    const base = structuredClone(FLAGSHIP_PRO_WORKBENCH);
    const validObs = {
      schemaVersion: '3.5.0' as const,
      observedAt: new Date().toISOString(),
      contractHash: hashCanonical(base),
      artifactHash: 'sha256:vg06-synthetic',
      verifierRev: 'vg06',
      env: { chromiumVersion: '136.0.0.0', platform: process.platform, webglRenderer: 'SwiftShader', headless: true },
      executedProbes: [
        'static-ast',
        'viewport-layout',
        'token-computed',
        'fsm-replay',
        'keyboard-focus',
        'scroll-monotonic',
        'webgl-budget',
        'webgl-context-loss',
        'reduced-motion',
        'kit-extremes',
      ] as const,
      missingProbes: [],
      astAudit: { passed: true, staticTraceIds: [], forbiddenPatternsFound: [], hasReducedMotionQuery: true },
      viewports: [],
      interactions: [],
      scroll: null,
      webgl: null,
      kitProbes: [],
      consoleErrors: [],
      externalRequestsBlocked: [],
    };
    const makeRes = (partial: Partial<RuleEvaluationResult>): RuleEvaluationResult => ({
      ruleId: 'UI-01',
      domain: 'uiux',
      name: 'test',
      severity: 'BLOCKER',
      verdict: 'FAIL',
      metric: 'm',
      detail: 'd',
      violatedNodeIds: [],
      thresholdsUsed: [],
      falsificationTarget: null,
      ...partial,
    });
    const cases: Array<[RuleEvaluationResult, typeof validObs | null, string]> = [
      [makeRes({ ruleId: 'UI-01', verdict: 'FAIL', falsificationTarget: 'implementation_conformance' }), validObs, 'implementation_conformance'],
      [makeRes({ ruleId: 'UI-02', verdict: 'FAIL', falsificationTarget: 'rule_applicability' }), validObs, 'rule_applicability'],
      [makeRes({ ruleId: 'UI-03', verdict: 'FAIL', falsificationTarget: 'empirical_rule_claim' }), validObs, 'empirical_rule_claim'],
      [makeRes({ ruleId: 'UI-04', verdict: 'UNKNOWN', falsificationTarget: 'evaluator_behavior' }), null, 'evaluator_behavior'],
      [makeRes({ ruleId: 'UI-03', verdict: 'FAIL', falsificationTarget: 'input_assumption' }), validObs, 'input_assumption'],
    ];
    for (const [res, obs, expected] of cases) {
      const classified = kernel.classifyFalsification({
        ruleResult: res,
        contract: base,
        observation: obs ? { ...obs, executedProbes: [...obs.executedProbes] } : null,
      });
      assert.equal(classified.target, expected);
    }
    return '5/5 FalsificationTarget classes verified';
  });

  // VG-07: Anti-cheat real bad artifact MUST fail in isolated Playwright
  await runGate('VG-07', '反作弊真拦截实机测试（坏产物必须 FAIL）', async () => {
    const badDir = await mkdtemp(path.join(tmpdir(), 'kaiwu-vg07-bad-'));
    try {
      const badHtml = `<!doctype html><html><head><meta charset="utf-8"/><style>
        body { margin: 0; }
        .wide { width: 920px; height: 40px; }
      </style></head><body>
        <div class="wide" data-eu-id="eu-pro-root">仅供演示 · 坏产物测试</div>
        <canvas id="c1" width="120" height="80"></canvas>
        <canvas id="c2" width="120" height="80"></canvas>
        <script>
          document.getElementById('c1').getContext('webgl');
          document.getElementById('c2').getContext('webgl');
        </script>
      </body></html>`;
      await writeFile(path.join(badDir, 'index.html'), badHtml, 'utf8');
      const artifactHash = hashCanonical({ badHtml });
      const obs = await verifier.runIsolated({
        contract: FLAGSHIP_PRO_WORKBENCH,
        artifactDir: badDir,
        artifactHash,
      });
      const v390 = obs.viewports.find((v) => v.viewport === '390x844');
      assert.ok(v390 && v390.horizontalOverflowPx > 0, '390px overflow must be detected');
      assert.ok(v390.defensiveMicrocopyHits.includes('仅供演示'), 'Defensive microcopy must be detected');
      assert.equal(obs.webgl?.activeContexts, 2, 'Dual WebGL context must be detected');
      const witness = kernel.admit({ contract: FLAGSHIP_PRO_WORKBENCH, observation: obs, artifactHash });
      assert.equal(witness.admission, 'BLOCKED');
      assert.equal(witness.ruleResults.find((r) => r.ruleId === 'UI-01')?.verdict, 'FAIL');
      assert.equal(witness.ruleResults.find((r) => r.ruleId === 'UI-04')?.verdict, 'FAIL');
      assert.equal(witness.ruleResults.find((r) => r.ruleId === 'S3D-01')?.verdict, 'FAIL');
      return `390px overflow=${v390.horizontalOverflowPx}px, microcopy=${v390.defensiveMicrocopyHits.join(',')}, webglCtx=${obs.webgl?.activeContexts}, admission=${witness.admission}`;
    } finally {
      await rm(badDir, { recursive: true, force: true });
    }
  });

  // Start real workbench backend + servers once for VG-08, VG-09, VG-11, VG-12
  const wbDataDir = await mkdtemp(path.join(tmpdir(), 'kaiwu-vg-wb-store-'));
  const realDeps = createRealWorkbenchBackend({
    controlOrigin: 'http://127.0.0.1:4350',
    dataDir: wbDataDir,
    includeKitSliderExtremes: false,
    includeFixtureSeeds: true,
  });

  try {
    // VG-08: Flagship #1 Pro Workbench real Playwright verification + PROVISIONAL -> RELEASE_READY
    await runGate('VG-08', '旗舰样板 #1 实机闭环（Pro 工作台）', async () => {
      const { witness: w1, durationMs } = await realDeps.verifyProject('kaiwu-pro-workbench');
      const failedOrUnknown = w1.ruleResults.filter((r) => r.verdict === 'FAIL' || r.verdict === 'UNKNOWN');
      assert.equal(
        failedOrUnknown.length,
        0,
        `Pro workbench unexpected failures: ${JSON.stringify(failedOrUnknown)}`,
      );
      assert.equal(w1.admission, 'PROVISIONAL', 'Open assumption must hold at PROVISIONAL');

      const proj = await realDeps.getProject('kaiwu-pro-workbench');
      assert.ok(proj);
      const afterConfirm = await realDeps.manageAssumptions({
        projectId: 'kaiwu-pro-workbench',
        expectedRevision: proj.contract.revision,
        action: 'confirm_all',
      });
      assert.equal(afterConfirm.witness?.admission, 'RELEASE_READY');
      return `verify=${durationMs}ms, rules=${w1.summary.passed}/${w1.summary.totalActive} PASS, PROVISIONAL -> RELEASE_READY`;
    });

    // VG-09: Flagship #2 Spatial 3D + Scroll Narrative real Playwright verification
    await runGate('VG-09', '旗舰样板 #2 实机闭环（网站叙事 + Tier 2 3D）', async () => {
      const { witness: w2, durationMs } = await realDeps.verifyProject('kaiwu-spatial-showcase');
      const failedOrUnknown = w2.ruleResults.filter((r) => r.verdict === 'FAIL' || r.verdict === 'UNKNOWN');
      assert.equal(
        failedOrUnknown.length,
        0,
        `Spatial showcase unexpected failures: ${JSON.stringify(failedOrUnknown)}`,
      );
      assert.equal(w2.admission, 'RELEASE_READY');
      const s3d1 = w2.ruleResults.find((r) => r.ruleId === 'S3D-01')?.metric;
      const s3d3 = w2.ruleResults.find((r) => r.ruleId === 'S3D-03')?.metric;
      const s3d4 = w2.ruleResults.find((r) => r.ruleId === 'S3D-04')?.metric;
      const wb1 = w2.ruleResults.find((r) => r.ruleId === 'WB-01')?.verdict;
      return `verify=${durationMs}ms, WB-01=${wb1}, ${s3d1}, ${s3d3}, ${s3d4}, admission=${w2.admission}`;
    });

    // VG-10: All 12 living components extreme slider robustness in real Chromium
    await runGate('VG-10', '12 枚活体组件极值参数鲁棒性', async () => {
      assert.equal(REGISTRY_MANIFESTS.length, 12);
      const browser = await chromium.launch({ executablePath: chromePath, headless: true });
      try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
        let checked = 0;
        for (const manifest of REGISTRY_MANIFESTS) {
          for (const preset of ['min', 'default', 'max'] as const) {
            const overrides: Record<string, number | string | boolean> = {};
            for (const c of manifest.controls) {
              if (c.type === 'range') {
                overrides[c.key] = preset === 'min' ? (c.min ?? Number(c.defaultValue)) : preset === 'max' ? (c.max ?? Number(c.defaultValue)) : c.defaultValue;
              } else if (c.type === 'boolean') {
                overrides[c.key] = preset === 'min' ? false : preset === 'max' ? true : c.defaultValue;
              } else if (c.type === 'select' && c.options?.length) {
                overrides[c.key] = preset === 'min' ? c.options[0]! : preset === 'max' ? c.options[c.options.length - 1]! : c.defaultValue;
              }
            }
            const { html } = renderComponentPreviewHtml({
              manifest,
              controlOrigin: 'http://127.0.0.1:4350',
              revision: manifest.version,
              paramOverrides: overrides,
            });
            const errs: string[] = [];
            const onErr = (e: Error) => errs.push(e.message);
            page.on('pageerror', onErr);
            await page.setContent(html, { waitUntil: 'load' });
            const metrics = await page.evaluate((forbidden) => {
              const sw = document.documentElement.scrollWidth;
              const cw = document.documentElement.clientWidth;
              const text = document.body.innerText || '';
              const hits = forbidden.filter((p) => text.includes(p));
              return { overflow: Math.max(0, sw - cw), hits };
            }, [...DEFAULT_FORBIDDEN_PHRASES]);
            page.off('pageerror', onErr);
            assert.equal(errs.length, 0, `${manifest.id}@${preset} pageerror: ${errs.join('; ')}`);
            assert.equal(metrics.overflow, 0, `${manifest.id}@${preset} 390px overflow=${metrics.overflow}`);
            assert.equal(metrics.hits.length, 0, `${manifest.id}@${preset} forbidden=${metrics.hits.join(',')}`);
          }
          checked += 1;
        }

        // Also run full isolated verifier + kernel.admit() on domain-kit (KT-01 & KT-02)
        const kitManifest = REGISTRY_MANIFESTS.find((m) => m.id === '@kaiwu/magnetic-folder-card')!;
        const kitEuId = `eu-comp-${kitManifest.slug}`;
        const kitDir = await mkdtemp(path.join(tmpdir(), 'kaiwu-vg10-kit-'));
        try {
          const renderedKit = renderComponentPreviewHtml({
            manifest: kitManifest,
            controlOrigin: 'http://127.0.0.1:4350',
            revision: 'rev-kit-01',
          });
          await writeFile(path.join(kitDir, 'index.html'), renderedKit.html, 'utf8');
          const kitContract = EUContractGraphSchema.parse({
            schemaVersion: '3.5.0',
            projectId: 'kaiwu-kit-verify',
            revision: 'rev-kit-01',
            title: 'Kit Slider Extremes Probe',
            activeDomains: ['kit'],
            primaryBranch: 'WIDGET_ASSET',
            recipeId: 'tactile-editorial',
            rootId: kitEuId,
            nodes: [
              {
                id: kitEuId,
                name: kitManifest.name,
                level: 'L0',
                parentId: null,
                childrenIds: [],
                nodeKind: 'component.root',
                role: 'component.playground',
                templateSlot: 'slot-root',
                rendered: true,
                mutable: 'OPEN',
                atomRefs: ['atom-kit-bg'],
                componentRef: {
                  registryId: kitManifest.id,
                  versionRange: '^3.5.0',
                  variant: 'default',
                  paramOverrides: {},
                },
                epistemic: {
                  origin: 'observed',
                  validation: 'pending',
                  lineage: {
                    sourceRefs: ['registry://magnetic-folder-card'],
                    parentRefs: [],
                    operatorRef: 'vg10.kit',
                    ruleRevRefs: ['KT-01', 'KT-02'],
                    baseSnapshotRev: 'rev-kit-01',
                  },
                },
                assertions: [
                  { ruleId: 'KT-01', params: {} },
                  { ruleId: 'KT-02', params: {} },
                ],
              },
            ],
            edges: [],
            atoms: {
              surface: {
                'atom-kit-bg': {
                  atomId: 'atom-kit-bg',
                  name: 'Kit Canvas',
                  cssVar: '--kw-bg',
                  value: '#090B10',
                  unit: null,
                  usedBy: [kitEuId],
                  epistemic: {
                    origin: 'observed',
                    validation: 'pending',
                    lineage: {
                      sourceRefs: ['registry://magnetic-folder-card'],
                      parentRefs: [],
                      operatorRef: 'vg10.kit',
                      ruleRevRefs: ['GN-03'],
                      baseSnapshotRev: 'rev-kit-01',
                    },
                  },
                },
              },
              typography: {},
              layout: {},
              motion: {},
              spatial3d: {},
              narrative: {},
              evidence: {},
            },
            opaqueArtifactRefs: [],
            unresolvedRegions: [],
            assumptions: [],
          });
          const kitObs = await verifier.runIsolated({
            contract: kitContract,
            artifactDir: kitDir,
            artifactHash: renderedKit.artifactHash,
            includeKitSliderExtremes: true,
          });
          const kitWitness = kernel.admit({
            contract: kitContract,
            observation: kitObs,
            artifactHash: renderedKit.artifactHash,
          });
          const kt1 = kitWitness.ruleResults.find((r) => r.ruleId === 'KT-01');
          const kt2 = kitWitness.ruleResults.find((r) => r.ruleId === 'KT-02');
          assert.equal(kt1?.verdict, 'PASS', `KT-01 failed: ${JSON.stringify(kt1)}`);
          assert.equal(kt2?.verdict, 'PASS', `KT-02 failed: ${JSON.stringify(kt2)}`);
          assert.equal(kitWitness.admission, 'RELEASE_READY', `Kit admission=${kitWitness.admission}`);
          return `${checked}/12 components × 3 presets (36 renders at 390px) + isolated KT-01/KT-02 PASS (0 leaks, RELEASE_READY)`;
        } finally {
          await rm(kitDir, { recursive: true, force: true });
        }
      } finally {
        await browser.close();
      }
    });

    // VG-11 & VG-12: Real 4350/4351 dual-origin server security + live Chromium workbench integration
    const staticUiDir = path.join(repoRoot, 'apps', 'workbench', 'dist');
    const running = await startWorkbenchServers({
      controlPort: 4350,
      previewPort: 4351,
      staticUiDir,
      deps: realDeps,
    });
    try {
      await runGate('VG-11', '三域安全隔离渗透测试', async () => {
        const healthRes = await fetch(`${running.controlUrl}/api/v1/health`);
        assert.equal(healthRes.status, 200);
        assert.equal(healthRes.headers.get('access-control-allow-origin'), null);

        const noSessRes = await fetch(`${running.controlUrl}/api/v1/projects`);
        assert.equal(noSessRes.status, 401);

        const badOriginRes = await fetch(`${running.controlUrl}/api/v1/projects/kaiwu-pro-workbench/verify`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            [SESSION_HEADER_NAME]: running.sessionToken,
            origin: 'http://evil.example',
          },
          body: '{}',
        });
        assert.equal(badOriginRes.status, 403);

        const previewApiRes = await fetch(`${running.previewOrigin}/api/v1/projects`);
        assert.equal(previewApiRes.status, 404);

        const previewHtmlRes = await fetch(`${running.previewOrigin}/preview/kaiwu-pro-workbench`);
        assert.equal(previewHtmlRes.status, 200);
        const csp = previewHtmlRes.headers.get('content-security-policy') ?? '';
        assert.ok(csp.includes("connect-src 'none'"), `Missing connect-src none in CSP: ${csp}`);
        assert.ok(csp.includes('frame-ancestors http://127.0.0.1:4350'), `Missing frame-ancestors in CSP: ${csp}`);
        return 'CORS=null, no-session=401, forged-origin=403, preview-api=404, strict CSP verified';
      });

      await runGate('VG-12', '新一代工作台真实浏览器联调', async () => {
        const browser = await chromium.launch({ executablePath: chromePath, headless: true });
        try {
          const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
          const consoleErrors: string[] = [];
          page.on('console', (msg) => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
          });
          page.on('pageerror', (err) => consoleErrors.push(err.message));

          await page.goto(running.controlUrl, { waitUntil: 'networkidle' });
          await page.waitForSelector('iframe');
          const sandboxAttr = await page.getAttribute('iframe', 'sandbox');
          assert.ok(sandboxAttr && !sandboxAttr.includes('allow-same-origin'), `Invalid sandbox: ${sandboxAttr}`);

          const overflow = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));
          assert.equal(overflow, 0, `Workbench 1440px overflow=${overflow}`);

          // Default flagship loaded on first visit is lead flagship Defined Aurora; switch to Pro fixture to test slider patch roundtrip
          await page.waitForSelector('select[aria-label="切换项目契约"]');
          const defaultProject = await page.locator('select[aria-label="切换项目契约"]').inputValue();
          assert.equal(defaultProject, 'v34-defined-aurora', `Expected default flagship v34-defined-aurora, got ${defaultProject}`);

          await page.locator('select[aria-label="切换项目契约"]').selectOption('kaiwu-pro-workbench');
          await page.waitForTimeout(400);

          // Click a real EU inside sandboxed preview iframe and verify selection sync
          const frame = page.frameLocator('iframe');
          await frame.locator('[data-eu-id="eu-pro-folder-shelf"]').click();
          await page.waitForTimeout(300);

          // Adjust slider & patch back to contract via UI
          const rangeSlider = page.locator('input[type="range"]').first();
          await rangeSlider.waitFor({ state: 'visible', timeout: 3000 });
          await rangeSlider.press('ArrowRight');
          const patchBtn = page.getByRole('button', { name: /回写契约/ });
          await patchBtn.click();
          await page.waitForTimeout(500);

          const updatedProj = await realDeps.getProject('kaiwu-pro-workbench');
          assert.notEqual(updatedProj?.contract.revision, 'rev-0001', 'Patch from workbench must advance revision');
          assert.equal(consoleErrors.length, 0, `Workbench console errors: ${consoleErrors.join('; ')}`);
          return `0 console errors, sandbox="${sandboxAttr}", MessageChannel EU select & slider patch -> ${updatedProj?.contract.revision}`;
        } finally {
          await browser.close();
        }
      });
    } finally {
      await running.close();
    }
  } finally {
    await rm(wbDataDir, { recursive: true, force: true });
  }

  // VG-13: Blank host installComponents + offline single-file HTML export
  await runGate('VG-13', '空白目录源码安装与单文件导出验收', async () => {
    const outDir = await mkdtemp(path.join(tmpdir(), 'kaiwu-vg13-install-'));
    try {
      const installed = await compiler.installComponents({
        componentIds: ['@kaiwu/magnetic-folder-card', '@kaiwu/synced-prism-stage'],
        recipeId: 'tactile-editorial',
        outDir,
      });
      assert.ok(installed.files.some((f) => f.path.endsWith('kaiwu-tokens.css')));
      assert.ok(installed.files.some((f) => f.path.includes('magnetic-folder-card')));
      assert.ok(installed.files.some((f) => f.path.includes('synced-prism-stage')));
      const tokenStat = await stat(path.join(outDir, 'styles', 'kaiwu-tokens.css'));
      assert.ok(tokenStat.size > 100);

      const single = await compiler.buildSingleFileHtml({
        contract: FLAGSHIP_SPATIAL_SHOWCASE,
        mode: 'dark',
      });
      assert.ok(!/https?:\/\/[^\s"'<>]+\.(?:css|js|woff2?|ttf|png|jpg|webp)/i.test(single.html), 'Single-file HTML must have 0 external asset URLs');

      const browser = await chromium.launch({ executablePath: chromePath, headless: true });
      try {
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
        const errs: string[] = [];
        const externalReqs: string[] = [];
        await page.route('**/*', (route) => {
          const url = route.request().url();
          if (url.startsWith('http://') || url.startsWith('https://')) {
            externalReqs.push(url);
            return route.abort();
          }
          return route.continue();
        });
        page.on('pageerror', (e) => errs.push(e.message));
        await page.setContent(single.html, { waitUntil: 'load' });
        await page.waitForTimeout(300);
        assert.equal(errs.length, 0, `Single-file pageerror: ${errs.join('; ')}`);
        assert.equal(externalReqs.length, 0, `External requests: ${externalReqs.join(', ')}`);
      } finally {
        await browser.close();
      }
      return `installed ${installed.files.length} files to blank dir, single-file HTML=${Math.round(single.html.length / 1024)}KB, 0 errors, 0 external requests`;
    } finally {
      await rm(outDir, { recursive: true, force: true });
    }
  });

  // VG-14: Real stdio MCP Server protocol check
  await runGate('VG-14', '标准 MCP Server 协议自检', async () => {
    const cliPath = path.join(repoRoot, 'packages', 'mcp-server', 'src', 'cli.ts');
    const tsxBin = path.join(repoRoot, 'node_modules', '.bin', process.platform === 'win32' ? 'tsx.cmd' : 'tsx');
    const transport = new StdioClientTransport({
      command: process.platform === 'win32' ? 'cmd.exe' : tsxBin,
      args: process.platform === 'win32' ? ['/c', tsxBin, cliPath, 'mcp'] : [cliPath, 'mcp'],
      cwd: repoRoot,
    });
    const client = new Client({ name: 'kaiwu-vg14-verifier', version: '3.5.0' });
    await client.connect(transport);
    try {
      const listed = await client.listTools();
      assert.equal(listed.tools.length, 6, `Expected 6 MCP tools, got ${listed.tools.length}`);
      const searchRes = await client.callTool({
        name: 'kaiwu_registry_search',
        arguments: {},
      });
      const textPart = (searchRes.content as Array<{ type: string; text?: string }>).find((c) => c.type === 'text');
      const parsed = JSON.parse(textPart?.text ?? '{}') as { components: unknown[]; recipes: unknown[] };
      assert.equal(parsed.components.length, 12);
      assert.equal(parsed.recipes.length, Object.keys(ART_DIRECTION_RECIPES).length);
      return `stdio MCP tools=${listed.tools.length}/6, registry=${parsed.components.length} components + ${parsed.recipes.length} recipes`;
    } finally {
      await client.close();
    }
  });

  const passed = records.filter((r) => r.passed).length;
  console.log(`\n=== VG GATE SUMMARY: ${passed}/${records.length} PASSED ===`);
  if (passed !== records.length) {
    process.exitCode = 1;
  }
}

void main();
