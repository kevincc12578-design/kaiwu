import { execFileSync } from 'node:child_process';
import { access, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import type { EuAssemblyDocument } from '@kaiwu/core-contracts/eu3';
import { createNodeRevisionStore } from '@kaiwu/kernel/node-store';
import * as kaiwu from '../src/index.js';

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const FIXTURES_DIR = path.join(REPO_ROOT, 'tests', 'fixtures', 'eu3-assemblies');
const SUPPLY_CHAIN_PATH = path.join(FIXTURES_DIR, 'supply-chain-ops.eu3.json');
const WORKSPACE_IMPORT_RE = /\b(?:from\s*|import\s*\(?\s*|require\s*\(\s*)['"]@kaiwu(?:\/[^'"]*)?['"]/;

async function loadSupplyChainDoc(): Promise<EuAssemblyDocument> {
  return JSON.parse(await readFile(SUPPLY_CHAIN_PATH, 'utf8')) as EuAssemblyDocument;
}

async function withFullMcpClient<T>(
  dataDir: string,
  run: (client: Client) => Promise<T>,
): Promise<T> {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'eu-assembly-mcp-test', version: '3.7.0' });
  const server = kaiwu.createKaiwuMcpServer(
    kaiwu.createKaiwuRuntimeDeps({
      dataDir,
      studioCommand: async () => ({ ok: true }),
    }),
  );
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    return await run(client);
  } finally {
    await client.close();
    await server.close();
  }
}

async function walkFilesRecursive(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walkFilesRecursive(full)));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

describe('Kaiwu MCP v3.7 EU-First 工具集', () => {
  it('红线 R3：KAIWU_MCP_TOOL_NAMES 严格保持 10 工具不变，v3.7 完整模式暴露 3 枚 EU 工具', async () => {
    expect(kaiwu.KAIWU_MCP_TOOL_NAMES).toHaveLength(10);
    expect(kaiwu.KAIWU_V37_EU_ASSEMBLY_TOOL_NAMES).toEqual([
      'kaiwu_eu_archetypes_list',
      'kaiwu_eu_assembly_verify',
      'kaiwu_eu_assembly_compile',
    ]);

    const scratch = await mkdtemp(path.join(tmpdir(), 'kaiwu-mcp-eu-list-'));
    try {
      await withFullMcpClient(scratch, async (client) => {
        const { tools } = await client.listTools();
        const names = tools.map((t) => t.name);
        expect(names).toHaveLength(22);
        for (const name of kaiwu.KAIWU_MCP_TOOL_NAMES) {
          expect(names).toContain(name);
        }
        for (const name of kaiwu.KAIWU_V37_EU_ASSEMBLY_TOOL_NAMES) {
          expect(names).toContain(name);
        }
        const archTool = tools.find((t) => t.name === 'kaiwu_eu_archetypes_list');
        const verifyTool = tools.find((t) => t.name === 'kaiwu_eu_assembly_verify');
        const compileTool = tools.find((t) => t.name === 'kaiwu_eu_assembly_compile');
        expect(archTool?.annotations?.readOnlyHint).toBe(true);
        expect(verifyTool?.annotations?.readOnlyHint).toBe(true);
        expect(compileTool?.annotations?.readOnlyHint).toBe(false);
      });

      // legacy: true 显式兼容模式严格返回 10 枚工具（即使注入了 studioCommand）
      const [legacyClientTransport, legacyServerTransport] = InMemoryTransport.createLinkedPair();
      const legacyClient = new Client({ name: 'eu-legacy-check', version: '3.6.0' });
      const legacyServer = kaiwu.createKaiwuMcpServer(
        kaiwu.createKaiwuRuntimeDeps({ studioCommand: async () => ({ ok: true }) }),
        { legacy: true },
      );
      await legacyServer.connect(legacyServerTransport);
      await legacyClient.connect(legacyClientTransport);
      try {
        const { tools: legacyTools } = await legacyClient.listTools();
        expect(legacyTools.map((t) => t.name).sort()).toEqual([...kaiwu.KAIWU_MCP_TOOL_NAMES]);
      } finally {
        await legacyClient.close();
        await legacyServer.close();
      }
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  });

  it('kaiwu_eu_archetypes_list 返回 16 枚封闭原型、密度上限、3 套冻结皮肤与 5 类工程边', async () => {
    const scratch = await mkdtemp(path.join(tmpdir(), 'kaiwu-mcp-eu-arch-'));
    try {
      await withFullMcpClient(scratch, async (client) => {
        const res = await client.callTool({
          name: 'kaiwu_eu_archetypes_list',
          arguments: { mediaFamily: 'APP_WORKBENCH', includeSkinCatalog: true, includeLimits: true },
        });
        expect(res.isError).not.toBe(true);
        const body = res.structuredContent as Record<string, unknown>;
        expect(body.totalArchetypes).toBe(16);
        expect(Array.isArray(body.archetypes)).toBe(true);
        expect((body.archetypes as unknown[]).length).toBe(16);
        expect(body.limits).toMatchObject({
          maxTitleChars: 36,
          maxMetricItems: 4,
          maxTableColumns: 6,
          maxBoardColumns: 4,
        });
        expect((body.skins as Array<{ id: string }>).map((s) => s.id)).toEqual([
          'kaiwu-paper',
          'linear-obsidian',
          'daylight-ink',
        ]);
        expect((body.edgeKinds as Array<{ kind: string }>).map((e) => e.kind)).toEqual([
          'compose',
          'constrain',
          'reference',
          'account',
          'joint_verify',
        ]);
        expect((body.baselineComponents as unknown[]).length).toBe(17);
        const [ledger] = body.layoutPresets as Array<{
          examplePath: string; root: { config: { layout: string } };
          references: Array<{ projectId: string; reuse: string; component?: string }>;
        }>;
        expect(ledger).toMatchObject({
          id: 'ledger', root: { archetypeId: 'eu.work.app', config: { layout: 'ledger' } },
          requires: 'eu.subject.table', excludes: 'eu.subject.board',
          secondaryField: { formats: ['text', 'mono'], allowDuplicate: false },
        });
        const example = JSON.parse(await readFile(path.join(REPO_ROOT, ledger!.examplePath), 'utf8'));
        expect(example.units).toEqual(expect.arrayContaining([expect.objectContaining({
          archetypeId: 'eu.work.app', config: expect.objectContaining(ledger!.root.config),
        })]));
        expect(ledger!.references.filter(({ reuse }) => reuse === 'shared')).toEqual([
          expect.objectContaining({ projectId: 'v34-refract-crm', component: 'OrbitProgressGraphic' }),
        ]);
        for (const ref of ledger!.references) {
          await access(path.join(REPO_ROOT, 'apps/workbench/templates/v34', ref.projectId, 'template.html'));
        }

        // 按 metaSlot 精准筛选
        const subjectOnly = await client.callTool({
          name: 'kaiwu_eu_archetypes_list',
          arguments: { metaSlot: 'subject' },
        });
        const subjectBody = subjectOnly.structuredContent as { totalArchetypes: number; archetypes: Array<{ archetypeId: string }> };
        expect(subjectBody.totalArchetypes).toBe(3);
        expect(subjectBody).not.toHaveProperty('layoutPresets');
        expect(subjectBody.archetypes.map((a) => a.archetypeId).sort()).toEqual([
          'eu.subject.board',
          'eu.subject.metrics',
          'eu.subject.table',
        ]);
      });
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  });

  it('kaiwu_eu_assembly_verify 红绿双测：合法装配单绿灯，4 类违规精准归因 H_cut / ⊥_D / H_bind / ⊥_A', async () => {
    const scratch = await mkdtemp(path.join(tmpdir(), 'kaiwu-mcp-eu-verify-'));
    try {
      const baseDoc = await loadSupplyChainDoc();

      await withFullMcpClient(scratch, async (client) => {
        // 1. 绿灯：通过文件路径验收
        const passRes = await client.callTool({
          name: 'kaiwu_eu_assembly_verify',
          arguments: { assemblyPath: SUPPLY_CHAIN_PATH },
        });
        expect(passRes.isError).not.toBe(true);
        const passBody = passRes.structuredContent as Record<string, unknown>;
        expect(passBody.ok).toBe(true);
        expect(passBody.verdict).toBe('verified');
        expect(passBody.issues).toEqual([]);
        expect(passBody.projectionSummary).toMatchObject({
          rootEid: 'eu:work:supply-chain',
          unitCount: baseDoc.units.length,
        });

        // 2. 违规 A（私造未登记原型）→ H_cut
        const hCutDoc: EuAssemblyDocument = {
          ...baseDoc,
          units: [
            ...baseDoc.units,
            {
              eid: 'eu:subject:custom-radar',
              archetypeId: 'eu.subject.custom_radar' as EuAssemblyDocument['units'][number]['archetypeId'],
              label: '私造雷达图',
              level: 'L3',
              parentEid: 'eu:region:sc-ledger-section',
              mutability: 'OPEN',
            },
          ],
        };
        const hCutRes = await client.callTool({
          name: 'kaiwu_eu_assembly_verify',
          arguments: { document: hCutDoc as unknown as Record<string, unknown> },
        });
        const hCutBody = hCutRes.structuredContent as { ok: boolean; issues: Array<{ attribution: string; attributionBucket: string }> };
        expect(hCutBody.ok).toBe(false);
        expect(hCutBody.issues.some((i) => i.attribution === 'H_cut' && i.attributionBucket === 'H_cut')).toBe(true);

        // 3. 违规 B（超长 60 字标题 + 8 列数据表）→ ⊥_D (support_infeasible)
        const overflowDoc: EuAssemblyDocument = {
          ...baseDoc,
          title: '这是一个故意超过三十六个字符硬上限的超级冗长供应链交付与质检总控台标题用来触发不可行支撑检查',
          support: {
            ...baseDoc.support,
            table: {
              ...baseDoc.support.table!,
              columns: [
                ...baseDoc.support.table!.columns,
                { key: 'extra1', header: '扩展列1' },
                { key: 'extra2', header: '扩展列2' },
                { key: 'extra3', header: '扩展列3' },
              ],
            },
          },
        };
        const overflowRes = await client.callTool({
          name: 'kaiwu_eu_assembly_verify',
          arguments: { document: overflowDoc as unknown as Record<string, unknown> },
        });
        const overflowBody = overflowRes.structuredContent as { ok: boolean; issues: Array<{ attribution: string; attributionBucket: string }> };
        expect(overflowBody.ok).toBe(false);
        expect(overflowBody.issues.some((i) => i.attribution === 'support_infeasible' && i.attributionBucket === '⊥_D')).toBe(true);

        // 4. 违规 C（悬空 supportKey + 重复 account 边双计）→ H_bind
        const existingAccountEdge = baseDoc.edges.find((e) => e.kind === 'account')!;
        const bindConflictDoc: EuAssemblyDocument = {
          ...baseDoc,
          units: baseDoc.units.map((u) =>
            u.eid === 'eu:region:sc-filter'
              ? { ...u, supportKey: 'nonexistentKey' as EuAssemblyDocument['units'][number]['supportKey'] }
              : u,
          ),
          edges: [
            ...baseDoc.edges,
            {
              ...existingAccountEdge,
              id: `${existingAccountEdge.id}:dup`,
              label: '故意重复双计指标边',
            },
          ],
        };
        const bindRes = await client.callTool({
          name: 'kaiwu_eu_assembly_verify',
          arguments: { document: bindConflictDoc as unknown as Record<string, unknown> },
        });
        const bindBody = bindRes.structuredContent as { ok: boolean; issues: Array<{ code: string; attribution: string }> };
        expect(bindBody.ok).toBe(false);
        expect(bindBody.issues.some((i) => i.attribution === 'H_bind')).toBe(true);
        expect(bindBody.issues.some((i) => i.code === 'ACCOUNT_DOUBLE_COUNT')).toBe(true);

        // 5. 违规 D（无审批直写 LOCKED 节点 + config 偷塞 #ff00aa / customCss）→ ⊥_A
        const lockedPollutionDoc: EuAssemblyDocument = {
          ...baseDoc,
          units: baseDoc.units.map((u) =>
            u.eid === 'eu:subject:sc-table'
              ? { ...u, config: { ...(u.config ?? {}), color: '#ff00aa', customCss: '.bad { color: red; }' } }
              : u,
          ),
          edges: [
            ...baseDoc.edges,
            {
              id: 'edge:illegal-write-locked-shell',
              kind: 'reference',
              fromEid: 'eu:subject:sc-table',
              toEid: 'eu:surface:sc-shell',
              label: '越权直写锁死骨架',
              binding: { type: 'modal_appends_record', supportKey: 'table' },
            },
          ],
        };
        const lockedRes = await client.callTool({
          name: 'kaiwu_eu_assembly_verify',
          arguments: { document: lockedPollutionDoc as unknown as Record<string, unknown> },
        });
        const lockedBody = lockedRes.structuredContent as { ok: boolean; issues: Array<{ attribution: string; attributionBucket: string }> };
        expect(lockedBody.ok).toBe(false);
        expect(lockedBody.issues.some((i) => i.attribution === 'update_pollution' && i.attributionBucket === '⊥_A')).toBe(true);
        expect(lockedBody.issues.some((i) => i.attribution === 'action_forbidden' && i.attributionBucket === '⊥_A')).toBe(true);
      });
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  });

  it('kaiwu_eu_assembly_compile 红灯短路拦截：返回 isError:true + EU_ASSEMBLY_REJECTED，0 文件落盘', async () => {
    const scratch = await mkdtemp(path.join(tmpdir(), 'kaiwu-mcp-eu-reject-'));
    const outDir = path.join(scratch, 'should-not-exist-out');
    const dataDir = path.join(scratch, 'should-not-exist-data');
    try {
      const baseDoc = await loadSupplyChainDoc();
      const badDoc: EuAssemblyDocument = {
        ...baseDoc,
        units: baseDoc.units.map((u) =>
          u.eid === 'eu:subject:sc-table'
            ? { ...u, config: { ...(u.config ?? {}), backgroundColor: '#123456' } }
            : u,
        ),
      };

      await withFullMcpClient(dataDir, async (client) => {
        const res = await client.callTool({
          name: 'kaiwu_eu_assembly_compile',
          arguments: {
            document: badDoc as unknown as Record<string, unknown>,
            target: 'dual',
            outDir,
            registerInWorkbench: true,
            dataDir,
          },
        });
        expect(res.isError).toBe(true);
        const textBlock = (res.content as Array<{ type: string; text: string }>)[0]!;
        const parsed = JSON.parse(textBlock.text) as {
          ok: boolean;
          error: { code: string; details: { issues: Array<{ attribution: string }> } };
        };
        expect(parsed.ok).toBe(false);
        expect(parsed.error.code).toBe('EU_ASSEMBLY_REJECTED');
        expect(parsed.error.details.issues.length).toBeGreaterThan(0);

        // 严格确认 0 文件落盘
        await expect(access(outDir)).rejects.toMatchObject({ code: 'ENOENT' });
        await expect(access(path.join(dataDir, 'eu-assemblies'))).rejects.toMatchObject({ code: 'ENOENT' });
      });
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  });

  it('kaiwu_eu_assembly_compile 绿灯双轨编译：0 @kaiwu/* 源码落盘 + 离线单文件 HTML + 原子写入工作台 eu-assemblies 与 RevisionStore', async () => {
    const scratch = await mkdtemp(path.join(tmpdir(), 'kaiwu-mcp-eu-compile-'));
    const outDir = path.join(scratch, 'compiled-out');
    const dataDir = path.join(scratch, 'workbench-data');
    try {
      await withFullMcpClient(dataDir, async (client) => {
        const res = await client.callTool({
          name: 'kaiwu_eu_assembly_compile',
          arguments: {
            assemblyPath: SUPPLY_CHAIN_PATH,
            target: 'dual',
            outDir,
            fontMode: 'none',
            renderMode: 'prerender',
            registerInWorkbench: true,
            dataDir,
          },
        });
        expect(res.isError).not.toBe(true);
        const body = res.structuredContent as {
          ok: boolean;
          assemblyId: string;
          projectId: string;
          artifactHash: string;
          reactSource: { outDir: string; fileCount: number; lockFileCount: number };
          singleFileHtml: { filePath: string; bytes: number };
          workbenchRegistration: {
            assemblyFilePath: string;
            projectId: string;
            revision: string;
            contentDigest: string;
          };
        };

        expect(body.ok).toBe(true);
        expect(body.assemblyId).toBe('supply-chain-ops');
        expect(body.projectId).toBe('supply-chain-ops');
        expect(body.artifactHash).toMatch(/^sha256:[0-9a-f]{64}$/);
        expect(body.reactSource.fileCount).toBeGreaterThanOrEqual(25);
        expect(body.singleFileHtml.bytes).toBeGreaterThan(10_000);

        // 校验轨道 A 全部落盘源码 0 @kaiwu/* 且离线锁脚本 PASS
        const reactDir = body.reactSource.outDir;
        const reactFiles = await walkFilesRecursive(reactDir);
        for (const absPath of reactFiles) {
          if (/\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(absPath)) {
            const text = await readFile(absPath, 'utf8');
            expect(text, absPath).not.toMatch(WORKSPACE_IMPORT_RE);
          }
        }
        const lockCheckOut = execFileSync(process.execPath, [path.join(reactDir, 'scripts', 'check-eu-lock.mjs')], {
          cwd: reactDir,
          encoding: 'utf8',
        });
        expect(lockCheckOut).toContain('PASS');

        // 校验轨道 B 单文件 HTML
        const htmlContent = await readFile(body.singleFileHtml.filePath, 'utf8');
        expect(htmlContent).toContain('<!doctype html>');
        expect(htmlContent).toContain('data-eu-id="eu:work:supply-chain"');
        const markup = htmlContent.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
        expect(markup).not.toMatch(/\b(?:src|href)\s*=\s*['"]\s*(?:https?:)?\/\//i);

        // 校验原子写入 <dataDir>/eu-assemblies/<projectId>.eu3.json 与 RevisionStore
        const expectedEuPath = path.join(dataDir, 'eu-assemblies', 'supply-chain-ops.eu3.json');
        expect(body.workbenchRegistration.assemblyFilePath).toBe(expectedEuPath);
        const savedAssembly = JSON.parse(await readFile(expectedEuPath, 'utf8')) as EuAssemblyDocument;
        expect(savedAssembly.assemblyId).toBe('supply-chain-ops');

        const store = createNodeRevisionStore(dataDir);
        const latest = await store.getLatest('supply-chain-ops');
        expect(latest).not.toBeNull();
        expect(latest!.contract.projectId).toBe('supply-chain-ops');
        expect(latest!.contract.rootId).toBe('eu:work:supply-chain');
        const summary = (await store.listSummaries()).find((s) => s.projectId === 'supply-chain-ops');
        expect(summary?.contentDigest).toBe(body.workbenchRegistration.contentDigest);
      });
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  });

  it('CLI 路由 kaiwu eu archetypes|verify|compile 正常产出结构化 JSON', async () => {
    const scratch = await mkdtemp(path.join(tmpdir(), 'kaiwu-cli-eu-'));
    const outDir = path.join(scratch, 'cli-out');
    const dataDir = path.join(scratch, 'cli-data');
    try {
      const outputs: string[] = [];
      const write = (line: string) => outputs.push(line);
      const deps = kaiwu.createKaiwuRuntimeDeps({ dataDir });

      await kaiwu.runKaiwuCli(['eu', 'archetypes', '--meta-slot', 'surface'], deps, write);
      await kaiwu.runKaiwuCli(['eu', 'verify', '--file', SUPPLY_CHAIN_PATH], deps, write);
      await kaiwu.runKaiwuCli(
        ['eu', 'compile', '--file', SUPPLY_CHAIN_PATH, '--target', 'single-file-html', '--out', outDir, '--font-mode', 'none', '--register'],
        deps,
        write,
      );

      const archOut = JSON.parse(outputs[0]!) as { totalArchetypes: number };
      expect(archOut.totalArchetypes).toBe(1);

      const verifyOut = JSON.parse(outputs[1]!) as { ok: boolean; verdict: string };
      expect(verifyOut.ok).toBe(true);
      expect(verifyOut.verdict).toBe('verified');

      const compileOut = JSON.parse(outputs[2]!) as {
        ok: boolean;
        workbenchRegistration: { assemblyFilePath: string };
      };
      expect(compileOut.ok).toBe(true);
      expect(compileOut.workbenchRegistration.assemblyFilePath).toBe(
        path.join(dataDir, 'eu-assemblies', 'supply-chain-ops.eu3.json'),
      );
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  });
});
