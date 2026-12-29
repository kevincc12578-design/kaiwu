import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SESSION_HEADER_NAME,
  compileAssemblyToContractAndProjection,
  type EuAssemblyDocument,
} from '@kaiwu/core-contracts';
import { createNodeRevisionStore } from '@kaiwu/kernel/node-store';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEuAssemblyStore } from '../server/eu-assembly-store.js';
import { runNativeEuWorkbench } from '../server/native-eu-bridge.js';
import {
  createRealWorkbenchBackend,
  startWorkbenchServers,
  type RunningWorkbench,
} from '../server/index.js';
import { LeftExplorer } from '../src/components/LeftExplorer.js';
import { RightInspector } from '../src/components/RightInspector.js';
import { TopBar } from '../src/components/TopBar.js';
import {
  DEFAULT_BLOCKED_PERMISSIONS,
  type Eu3BaselineManifestDto,
  type ProjectDetailDto,
  type ProjectSummaryDto,
  type RegistryListDto,
} from '../src/lib/api-client.js';

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const SUPPLY_CHAIN_FIXTURE_PATH = path.join(
  REPO_ROOT,
  'tests',
  'fixtures',
  'eu3-assemblies',
  'supply-chain-ops.eu3.json',
);

describe('工作台 EU 装配项目直开验收与 EU 基线组件清单', () => {
  let tempRoot = '';
  let dataDir = '';
  let trustRootDir = '';
  let fixtureRaw = '';
  let fixtureDoc: EuAssemblyDocument;
  let running: RunningWorkbench | null = null;

  beforeAll(async () => {
    tempRoot = await mkdtemp(path.join(tmpdir(), 'kaiwu-eu3-workbench-'));
    dataDir = path.join(tempRoot, 'workbench-store');
    trustRootDir = path.join(tempRoot, 'trust-root');
    const assembliesDir = path.join(dataDir, 'eu-assemblies');
    await mkdir(assembliesDir, { recursive: true });

    fixtureRaw = await readFile(SUPPLY_CHAIN_FIXTURE_PATH, 'utf8');
    fixtureDoc = JSON.parse(fixtureRaw) as EuAssemblyDocument;
    await writeFile(path.join(assembliesDir, 'supply-chain-ops.eu3.json'), fixtureRaw, 'utf8');

    const deps = createRealWorkbenchBackend({ dataDir, trustRootDir });
    running = await startWorkbenchServers({
      controlPort: 0,
      previewPort: 0,
      deps,
    });
  }, 60_000);

  afterAll(async () => {
    if (running) {
      await running.close();
      running = null;
    }
    if (tempRoot) {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });

  it('工作台读到旧缓存后不得回写覆盖刚登记的修订', async () => {
    const dir = path.join(tempRoot, 'stale-reader');
    const assemblies = createEuAssemblyStore(dir);
    const revisions = createNodeRevisionStore(dir);
    const stale = await assemblies.saveDocument(fixtureDoc);
    const fresh = await assemblies.saveDocument({ ...fixtureDoc, title: '质检核对' });
    await expect(assemblies.syncToRevisionStore(revisions, stale)).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    expect((await assemblies.getRecord(fresh.projectId))?.contentDigest).toBe(fresh.contentDigest);
    const current = await revisions.getLatest(fresh.projectId);
    expect(current?.contract.title).toBe('质检核对');
    const reader = createRealWorkbenchBackend({ dataDir: dir, trustRootDir });
    expect((await reader.listEuProjects())[0]?.revision).toBe(current?.contract.revision);
    expect((await reader.getProject(fresh.projectId))?.contract.revision).toBe(current?.contract.revision);
    await expect(reader.exportArtifact({ projectId: fresh.projectId, target: 'single-file-html' }))
      .rejects.toMatchObject({ code: 'PRODUCTION_EXPORT_BLOCKED' });
  });

  it('已登记装配缺稿时禁止通用导出、补丁和预览，恢复原稿后沿用登记修订', async () => {
    const dir = path.join(tempRoot, 'missing-source');
    const context = { dataDir: dir, trustRootDir };
    const assemblies = createEuAssemblyStore(dir);
    const { projectId, filePath, contract } = await assemblies.saveDocument(fixtureDoc);
    const reader = createRealWorkbenchBackend(context);
    const request = { projectId, controlOrigin: running!.controlUrl, previewOrigin: running!.previewOrigin, body: {} };
    const moved = path.join(dir, 'moved');
    await rename(assemblies.dir, moved);
    const missing = { statusCode: 422, code: 'EU_ASSEMBLY_SOURCE_REQUIRED', message: expect.stringContaining('恢复') };
    for (const target of ['react-source', 'single-file-html'] as const) {
      await expect(reader.exportArtifact({ projectId, target })).rejects.toMatchObject(missing);
      await expect(runNativeEuWorkbench('workbench:export', { ...request, body: { target } }, context))
        .rejects.toMatchObject(missing);
    }
    await expect(reader.patchProject(projectId, {
      projectId, expectedBaseRevision: contract.revision, writeSet: [], impactRefs: [],
      advisoryReferences: [], nodePatches: [], atomPatches: [],
    })).rejects.toMatchObject(missing);
    await expect(reader.getProject(projectId)).rejects.toMatchObject(missing);
    await expect(reader.renderPreviewHtml(projectId)).rejects.toMatchObject(missing);
    await expect(runNativeEuWorkbench('workbench:detail', request, context)).rejects.toMatchObject(missing);
    const listed = (await reader.listProjects()).filter(item => item.projectId === projectId);
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({
      format: 'eu3-assembly', admission: 'BLOCKED', witnessVerifiedOffline: false,
      permissions: { productionExport: false }, revision: contract.revision,
    });
    await rename(moved, assemblies.dir);
    const alt = path.join(assemblies.dir, 'other.eu3.json');
    await rename(filePath, alt);
    await writeFile(alt, JSON.stringify({ ...fixtureDoc, title: '另一份同名稿' }));
    await expect(reader.getProject(projectId)).rejects.toMatchObject(missing);
    expect((await reader.listProjects()).find(item => item.projectId === projectId)?.title).toBe(contract.title);
    await writeFile(filePath, fixtureRaw);
    await writeFile(alt, JSON.stringify({ ...fixtureDoc, title: '较新的备份' }));
    expect((await reader.listEuProjects())[0]?.title).toBe(contract.title);
    await expect(runNativeEuWorkbench('workbench:detail', request, context)).resolves.toMatchObject({
      format: 'eu3-assembly', assemblyDocument: fixtureDoc, contract: { revision: contract.revision },
    });
  }, 30_000);

  it('未登记的旧文件名仍能首次载入，普通模板及不存在的工程沿用原接口', async () => {
    const dir = path.join(tempRoot, 'source-only');
    const reader = createRealWorkbenchBackend({ dataDir: dir, trustRootDir });
    const sources = createEuAssemblyStore(dir).dir;
    await mkdir(sources, { recursive: true });
    await writeFile(path.join(sources, 'legacy-name.eu3.json'), fixtureRaw);
    await expect(reader.getProject('supply-chain-ops')).resolves.toMatchObject({
      format: 'eu3-assembly', assemblyDocument: fixtureDoc,
    });
    await expect(reader.getProject('flagship-talmo-studio')).resolves.toMatchObject({ format: 'v36-dual' });
    await expect(reader.getProject('absent-project')).resolves.toBeNull();
    await expect(reader.renderPreviewHtml('absent-project')).resolves.toBeNull();
  });

  it('eu-assembly-store 正确扫描并编译置顶的 AI 装配工程摘要与权威投影', async () => {
    const store = createEuAssemblyStore(dataDir);
    const records = await store.listRecords();
    expect(records).toHaveLength(1);

    const record = records[0]!;
    expect(record.projectId).toBe('supply-chain-ops');
    expect(record.eu3Report.ok).toBe(true);
    expect(record.eu3Report.verdict).toBe('verified');
    expect(record.eu3Projection.units.length).toBe(fixtureDoc.units.length);
    expect(record.eu3Projection.units.every((u) => u.domainSource === 'eu3_assembly')).toBe(true);
    expect(record.contract.projectId).toBe('supply-chain-ops');

    const items = await store.listProjectItems();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      projectId: 'supply-chain-ops',
      group: 'AI 装配工程',
      sortOrder: 0,
      format: 'eu3-assembly',
      admission: 'BLOCKED',
    });
  });

  it('GET /api/v1/projects 置顶返回 AI 装配工程且无重复，详情接口携带权威 eu3Projection 与 eu3Report', async () => {
    expect(running).not.toBeNull();
    const auth = { [SESSION_HEADER_NAME]: running!.sessionToken };

    const listRes = await fetch(`${running!.controlUrl}/api/v1/projects`, { headers: auth });
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      ok: true;
      data: { projects: ProjectSummaryDto[] };
    };
    const projects = listJson.data.projects;
    expect(projects.length).toBeGreaterThanOrEqual(32);

    const lead = projects[0]!;
    expect(lead.projectId).toBe('supply-chain-ops');
    expect(lead.group).toBe('AI 装配工程');
    expect(lead.sortOrder).toBe(0);
    expect(lead.format).toBe('eu3-assembly');
    expect(projects.filter((p) => p.projectId === 'supply-chain-ops')).toHaveLength(1);

    const detailRes = await fetch(`${running!.controlUrl}/api/v1/projects/supply-chain-ops`, {
      headers: auth,
    });
    expect(detailRes.status).toBe(200);
    const detailJson = (await detailRes.json()) as { ok: true; data: ProjectDetailDto };
    expect(detailJson.data.format).toBe('eu3-assembly');
    expect(detailJson.data.contract.projectId).toBe('supply-chain-ops');
    expect(detailJson.data.eu3Report?.ok).toBe(true);
    expect(detailJson.data.eu3Projection?.rootEid).toBe('eu:work:supply-chain');
    expect(detailJson.data.eu3Projection?.units.length).toBe(fixtureDoc.units.length);
    expect(detailJson.data.assemblyDocument?.assemblyId).toBe('supply-chain-ops');

    // 同步入 RevisionStore 后再次 listProjects 仍无重复项
    const listAgainRes = await fetch(`${running!.controlUrl}/api/v1/projects`, { headers: auth });
    const listAgainJson = (await listAgainRes.json()) as {
      ok: true;
      data: { projects: ProjectSummaryDto[] };
    };
    expect(listAgainJson.data.projects.filter((p) => p.projectId === 'supply-chain-ops')).toHaveLength(1);
  });

  it('GET /api/v1/registry 返回 68 枚原组件与 20 枚作品组件并增量返回 17 枚 eu3Baseline，独立 /api/v1/eu3-baseline 同步可用', async () => {
    expect(running).not.toBeNull();
    const auth = { [SESSION_HEADER_NAME]: running!.sessionToken };

    const regRes = await fetch(`${running!.controlUrl}/api/v1/registry`, { headers: auth });
    expect(regRes.status).toBe(200);
    const regJson = (await regRes.json()) as { ok: true; data: RegistryListDto };
    expect(regJson.data.components).toHaveLength(88);
    expect(regJson.data.recipes).toHaveLength(2);
    expect(regJson.data.eu3Baseline).toHaveLength(17);

    const baselineRes = await fetch(`${running!.controlUrl}/api/v1/eu3-baseline`, { headers: auth });
    expect(baselineRes.status).toBe(200);
    const baselineJson = (await baselineRes.json()) as {
      ok: true;
      data: { components: Eu3BaselineManifestDto[]; skinIds: string[] };
    };
    expect(baselineJson.data.components).toHaveLength(17);
    expect(baselineJson.data.skinIds).toEqual(['kaiwu-paper', 'linear-obsidian', 'daylight-ink']);
  });

  it('4361 沙箱预览编译 supply-chain-ops 产出含 data-eu-id 且零报错与零外链', async () => {
    expect(running).not.toBeNull();
    const previewRes = await fetch(
      `${running!.previewOrigin}/preview/supply-chain-ops?skin=linear-obsidian&mode=dark`,
    );
    expect(previewRes.status).toBe(200);
    const csp = previewRes.headers.get('content-security-policy') ?? '';
    expect(csp).toContain("connect-src 'none'");

    const html = await previewRes.text();
    expect(html).toContain('data-eu-id="eu:work:supply-chain"');
    expect(html).toContain('data-eu-id="eu:surface:sc-shell"');
    expect(html).toContain('data-eu-id="eu:subject:sc-table"');
    expect(html).not.toMatch(/<(?:script|link|img)[^>]+(?:src|href)="https?:\/\//i);
  }, 60_000);

  it('前端 TopBar / LeftExplorer / RightInspector 原生消费 AI 装配工程、权威投影与 17 枚 EU 基线元数据', async () => {
    expect(running).not.toBeNull();
    const auth = { [SESSION_HEADER_NAME]: running!.sessionToken };
    const regRes = await fetch(`${running!.controlUrl}/api/v1/registry`, { headers: auth });
    const regJson = (await regRes.json()) as { ok: true; data: RegistryListDto };
    const eu3Baseline = regJson.data.eu3Baseline ?? [];
    expect(eu3Baseline).toHaveLength(17);

    const compiled = compileAssemblyToContractAndProjection(fixtureDoc);

    // 1. TopBar：AI 装配工程置顶于参考旗舰之前
    const topBarHtml = renderToStaticMarkup(
      React.createElement(TopBar, {
        mode: 'projects',
        onModeChange: () => {},
        projects: [
          {
            projectId: 'flagship-demo',
            title: '参考旗舰演示',
            revision: 'rev-1',
            primaryBranch: 'APP_WORKBENCH',
            activeDomains: ['uiux'],
            admission: 'BLOCKED',
            openAssumptions: 0,
            updatedAt: '2026-06-18T00:00:00.000Z',
            group: '首席旗舰基线',
            sortOrder: 1,
            format: 'v36-dual',
          },
          {
            projectId: 'supply-chain-ops',
            title: fixtureDoc.title,
            revision: fixtureDoc.revision,
            primaryBranch: 'APP_WORKBENCH',
            activeDomains: ['uiux', 'web', 'visual'],
            admission: 'BLOCKED',
            openAssumptions: 0,
            updatedAt: '2026-06-18T00:00:00.000Z',
            group: 'AI 装配工程',
            sortOrder: 0,
            format: 'eu3-assembly',
          },
        ],
        selectedProjectId: 'supply-chain-ops',
        onSelectProject: () => {},
        selectedPolicyId: 'standard_v36',
        onSelectPolicyId: () => {},
        viewport: '1440',
        onViewportChange: () => {},
        theme: 'light',
        onToggleTheme: () => {},
        previewSkin: 'linear-obsidian',
        onPreviewSkinChange: () => {},
        reducedMotion: false,
        onToggleReducedMotion: () => {},
        lowGpu: false,
        onToggleLowGpu: () => {},
        latestWitness: null,
        engineering: 'UNKNOWN',
        visual: 'PENDING',
        isVerifying: false,
        onRunVerify: () => {},
        onOpenGates: () => {},
        onOpenExport: () => {},
      }),
    );
    const aiGroupPos = topBarHtml.indexOf('<optgroup label="AI 装配工程">');
    const flagshipGroupPos = topBarHtml.indexOf('<optgroup label="首席旗舰基线">');
    expect(aiGroupPos).toBeGreaterThan(-1);
    expect(flagshipGroupPos).toBeGreaterThan(aiGroupPos);
    expect(topBarHtml).toContain('data-testid="kw-env-prefs-trigger"');

    // 2. LeftExplorer：消费权威 eu3Projection（树 + 6 槽标），以及组件库镜头「EU 基线」17 枚清单
    const explorerTreeHtml = renderToStaticMarkup(
      React.createElement(LeftExplorer, {
        mode: 'projects',
        collapsed: false,
        onToggleCollapse: () => {},
        contract: compiled.contract,
        eu3Projection: compiled.projection,
        selectedEuId: 'eu:surface:sc-shell',
        onSelectEu: () => {},
        components: [],
        selectedComponentId: null,
        onSelectComponent: () => {},
        registryCategory: 'all',
        onRegistryCategoryChange: () => {},
        registryQuery: '',
        onRegistryQueryChange: () => {},
      }),
    );
    expect(explorerTreeHtml).toContain('kw-eu-legend');
    expect(explorerTreeHtml).toContain('data-meta-slot="surface"');
    expect(explorerTreeHtml).toContain('供应链质检锁死应用骨架');

    const explorerBaselineHtml = renderToStaticMarkup(
      React.createElement(LeftExplorer, {
        mode: 'registry',
        collapsed: false,
        onToggleCollapse: () => {},
        contract: null,
        selectedEuId: null,
        onSelectEu: () => {},
        components: [],
        totalComponentsCount: 88,
        selectedComponentId: null,
        onSelectComponent: () => {},
        registryCategory: 'eu3-baseline',
        onRegistryCategoryChange: () => {},
        registryQuery: '',
        onRegistryQueryChange: () => {},
        eu3BaselineManifests: eu3Baseline,
        selectedEu3BaselineId: eu3Baseline[0]?.id ?? null,
        onSelectEu3Baseline: () => {},
      }),
    );
    expect(explorerBaselineHtml).toContain('EU 基线 (17)');
    expect(explorerBaselineHtml).toContain('data-eu3-baseline-id="@kaiwu/eu-app-shell"');
    expect(explorerBaselineHtml).toContain('data-eu3-baseline-id="@kaiwu/eu-data-table"');
    expect(explorerBaselineHtml).not.toContain('kw-eu-legend');

    // 3. RightInspector：展示联合验收态、四维身份、6 元槽、Traits 及锁区理由
    const lockedNode = compiled.contract.nodes.find((n) => n.id === 'eu:surface:sc-shell') ?? null;
    const inspectorHtml = renderToStaticMarkup(
      React.createElement(RightInspector, {
        mode: 'projects',
        activeTab: 'params',
        onTabChange: () => {},
        contract: compiled.contract,
        selectedNode: lockedNode,
        activeManifest: null,
        currentParams: {},
        hasUnsavedChanges: false,
        isPatching: false,
        lastLedger: null,
        onParamChange: () => {},
        onApplyPhysicsPreset: () => {},
        onCommitPatch: () => {},
        latestWitness: null,
        witnessVerifiedOffline: false,
        selectedPolicyId: 'standard_v36',
        trustRootKeyId: null,
        projectFormat: 'eu3-assembly',
        eu3Projection: compiled.projection,
        eu3Report: compiled.report,
        assemblyDocument: fixtureDoc,
        previewSkin: 'kaiwu-paper',
        engineering: 'UNKNOWN',
        visual: 'PENDING',
        permissions: DEFAULT_BLOCKED_PERMISSIONS,
        tier0Feedback: null,
        isVerifying: false,
        onRunVerify: () => {},
        isSubmittingVisualReview: false,
        onSubmitVisualReview: () => {},
        isManagingAssumptions: false,
        onManageAssumption: () => {},
        exportResult: null,
        isExporting: false,
        onRunExport: () => {},
      }),
    );
    expect(inspectorHtml).toContain('data-testid="kw-eu3-joint-verdict"');
    expect(inspectorHtml).toContain('已核验 · 联合验收通过');
    expect(inspectorHtml).toContain('data-testid="kw-eu3-trait-stack"');
    expect(inspectorHtml).toContain('eu:surface:sc-shell');
    expect(inspectorHtml).toContain('L1 应用骨架与三套官方皮肤令牌处于冻结锁区');
  });
});
