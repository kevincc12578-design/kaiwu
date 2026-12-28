import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_CONTROL_PORT, hashCanonical } from '@kaiwu/core-contracts';
import { createNodeRevisionStore } from '@kaiwu/kernel/node-store';
import { runEuAssemblyCompile, runEuAssemblyVerify, type EuAssemblyCompileInput } from '../src/eu-assembly-tools.js';
import { createLiveKaiwuRuntimeDeps } from '../src/live-runtime.js';
import { ProjectInspectResultSchema } from '../src/runtime.js';

const source = fileURLToPath(new URL('../../../tests/fixtures/eu3-assemblies/supply-chain-ops.eu3.json', import.meta.url));
const projectId = 'supply-chain-ops';
let root: string, dataDir: string, trustRootDir: string, assemblyFile: string;
let document: Record<string, any>;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'kaiwu-eu-handoff-'));
  dataDir = path.join(root, 'store');
  trustRootDir = path.join(root, 'trust');
  assemblyFile = path.join(dataDir, 'eu-assemblies', projectId + '.eu3.json');
  document = JSON.parse(await readFile(source, 'utf8'));
});
afterEach(() => rm(root, { recursive: true, force: true, maxRetries: 4 }));

function compile(options: Partial<EuAssemblyCompileInput> = {}) {
  return runEuAssemblyCompile({
    document, registerInWorkbench: true, fontMode: 'inline', renderMode: 'prerender',
    target: 'single-file-html', ...options,
  }, { dataDir, trustRootDir });
}

describe('MCP 编译 → 入库 → 读取同一份 EU 装配', () => {
  it('结构、展示文字建议与视觉签收独立报告，保留原文，错型输入不做展示检查', async () => {
    const before = JSON.stringify(document);
    const verified = await runEuAssemblyVerify({ document });
    expect(verified).toMatchObject({
      ok: true, issues: [],
      designReview: { scope: 'declared-content', status: 'review', findings: expect.arrayContaining([
        expect.objectContaining({ path: 'support.metrics[1].delta', code: 'RANGE_AS_TREND' }),
        expect.objectContaining({ path: 'support.metrics[0].caption', code: 'TECHNICAL_COPY' }),
        expect.objectContaining({ path: 'support.header.secondaryActionLabel', code: 'RESET_LABEL' }),
      ]) },
    });
    const compiled = await compile({ registerInWorkbench: false });
    expect(compiled.designReview).toEqual(verified.designReview);
    expect(JSON.stringify(document)).toBe(before);
    const example = fileURLToPath(new URL('../../../skills/kaiwu-workbench/assets/incoming-inspection.eu3.json', import.meta.url));
    expect(await runEuAssemblyVerify({ assemblyPath: example })).toMatchObject({
      ok: true, designReview: { status: 'no-findings', findings: [] },
    });
    document.support.metrics[0] = null;
    expect(await runEuAssemblyVerify({ document })).toMatchObject({
      ok: false, designReview: { status: 'skipped', findings: [] },
    });
  }, 15_000);

  it('带 BOM 的 UTF-8 文件可读。坏单元有明确归因，拒绝编译不落盘', async () => {
    const assemblyPath = path.join(root, '测试.eu3.json');
    await writeFile(assemblyPath, '\uFEFF' + JSON.stringify(document));
    expect(await runEuAssemblyVerify({ assemblyPath })).toMatchObject({ ok: true });
    document.units.push(null);
    const report = await runEuAssemblyVerify({ document });
    expect(report.ok).toBe(false);
    expect(report.issues).toEqual(expect.arrayContaining([expect.objectContaining({ attributionBucket: expect.any(String) })]));
    await expect(compile({ outDir: path.join(root, 'out') })).rejects.toMatchObject({ code: 'EU_ASSEMBLY_REJECTED' });
    expect(await readdir(root)).toEqual(['测试.eu3.json']);
  });

  it('同一份文件多次登记幂等，更换内容复用旧稿版本号不会覆盖旧快照', async () => {
    const first = await compile({ controlOrigin: 'http://127.0.0.1:50123' });
    expect(first.workbenchRegistration).toMatchObject({
      workbenchPath: '/?projectId=supply-chain-ops', workbenchUrl: 'http://127.0.0.1:50123/?projectId=supply-chain-ops',
      revision: 'r1', reused: false,
    });
    expect((await compile()).workbenchRegistration).toMatchObject({ revision: 'r1', reused: true });
    const revs = new Set([first.revision]);
    let previous = String(first.revision);
    for (const title of ['到货复核', '抽检复核', '终检复核']) {
      document.title = title;
      const result = await compile({ expectedBaseRevision: previous });
      expect(revs.has(result.revision)).toBe(false);
      previous = String(result.revision);
      revs.add(previous);
      const saved = JSON.parse(await readFile(assemblyFile, 'utf8'));
      expect(saved.title).toBe(title);
      const store = createNodeRevisionStore(dataDir);
      expect((await store.getLatest(projectId))?.contract).toMatchObject({ title, revision: previous });
      expect((await store.listSummaries())[0]).toMatchObject({
        revision: previous, contentDigest: hashCanonical({ format: 'eu3-assembly', document: saved }),
      });
    }
    const before = await readFile(assemblyFile);
    document.title = '不得覆盖的旧基线';
    const outDir = path.join(root, 'stale');
    await expect(compile({ expectedBaseRevision: 'r1', outDir })).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    expect(await readFile(assemblyFile)).toEqual(before);
    await expect(readdir(outDir)).rejects.toMatchObject({ code: 'ENOENT' });
  }, 25_000);

  it('双根同名 r1 阻断错稿写入，带摘要的回执和检查链接指向各自原稿', async () => {
    const alternate = path.join(root, 'other-store');
    const otherDoc = { ...document, title: '另一工作台的独立工程' };
    const digest = hashCanonical({ format: 'eu3-assembly', document });
    const otherDigest = hashCanonical({ format: 'eu3-assembly', document: otherDoc });
    const workbenchPath = '/?projectId=' + projectId;
    const checkedPath = (value: string) => workbenchPath + '&contentDigest=' + encodeURIComponent(value);
    const origin = 'http://127.0.0.1:50123';
    const first = await compile({ controlOrigin: origin });
    const second = await compile({ document: otherDoc, dataDir: alternate });
    expect(first.workbenchRegistration).toMatchObject({
      revision: 'r1', contentDigest: digest, workbenchPath, workbenchUrl: origin + workbenchPath,
      checkedWorkbenchPath: checkedPath(digest), checkedWorkbenchUrl: origin + checkedPath(digest),
    });
    expect(second.workbenchRegistration).toMatchObject({
      revision: 'r1', contentDigest: otherDigest, checkedWorkbenchPath: checkedPath(otherDigest),
    });
    const inspect = async (directory: string) => ProjectInspectResultSchema.parse(
      await createLiveKaiwuRuntimeDeps({ dataDir: directory, trustRootDir }).projectInspect({ projectId }),
    );
    const a = await inspect(dataDir);
    const b = await inspect(alternate);
    expect(a).toMatchObject({
      revision: 'r1', contentDigest: digest, workbenchPath, checkedWorkbenchPath: checkedPath(digest),
      checkedWorkbenchUrl: `http://127.0.0.1:${DEFAULT_CONTROL_PORT}` + checkedPath(digest),
    });
    expect(b).toMatchObject({ revision: 'r1', contentDigest: otherDigest, checkedWorkbenchPath: checkedPath(otherDigest) });

    const otherSource = path.join(alternate, 'eu-assemblies', projectId + '.eu3.json');
    const otherIndex = path.join(alternate, projectId, 'index.json');
    const before = await Promise.all([readFile(otherSource), readFile(otherIndex)]);
    const outDir = path.join(root, 'rejected-output');
    const shotsDir = path.join(root, 'rejected-shots');
    const stale = {
      dataDir: alternate, outDir, shotsDir, expectedBaseRevision: a.revision, expectedContentDigest: a.contentDigest,
    };
    await expect(compile(stale)).rejects.toMatchObject({
      code: 'REVISION_CONFLICT', details: { expectedContentDigest: digest, currentContentDigest: otherDigest },
    });
    await expect(compile({ ...stale, expectedBaseRevision: 'old', expectedContentDigest: otherDigest }))
      .rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    expect(await Promise.all([readFile(otherSource), readFile(otherIndex)])).toEqual(before);
    for (const dir of [outDir, shotsDir, trustRootDir]) await expect(readdir(dir)).rejects.toMatchObject({ code: 'ENOENT' });

    const updated = { ...otherDoc, title: '本次修订' };
    const nextDigest = hashCanonical({ format: 'eu3-assembly', document: updated });
    const accepted = await compile({
      document: updated, dataDir: alternate, expectedBaseRevision: b.revision, expectedContentDigest: b.contentDigest,
    });
    expect(accepted.workbenchRegistration).toMatchObject({
      reused: false, contentDigest: nextDigest, checkedWorkbenchPath: checkedPath(nextDigest),
    });
    expect(await inspect(alternate)).toMatchObject({ revision: accepted.revision, contentDigest: nextDigest });
    expect(await inspect(dataDir)).toEqual(a);
  }, 20_000);

  it('摘要要求已有工程和匹配的登记原稿，禁用登记时不得静默忽略，旧调用仍兼容', async () => {
    const expectedContentDigest = hashCanonical({ format: 'eu3-assembly', document });
    await expect(compile({ expectedContentDigest })).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    await expect(compile({ expectedContentDigest, registerInWorkbench: false })).rejects.toMatchObject({ code: 'INVALID_ARGUMENT' });
    expect(await readdir(root)).toEqual([]);
    const old = await compile({ controlOrigin: 'https://example.invalid' });
    expect(old.workbenchRegistration).toMatchObject({ reused: false, revision: 'r1', contentDigest: expectedContentDigest });
    expect(old.workbenchRegistration).not.toHaveProperty('workbenchUrl');
    expect(old.workbenchRegistration).not.toHaveProperty('checkedWorkbenchUrl');
    expect(await compile({ expectedContentDigest })).toMatchObject({ workbenchRegistration: { reused: true } });
    const external = { ...document, title: '登记目录的外部改动' };
    await writeFile(assemblyFile, JSON.stringify(external));
    await expect(compile({ document: external, expectedContentDigest })).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    await rm(assemblyFile);
    await expect(compile({ expectedContentDigest })).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    await expect(readFile(assemblyFile)).rejects.toMatchObject({ code: 'ENOENT' });
  }, 15_000);

  it('同一基线的两次并发登记只发布一份完整的装配单与契约', async () => {
    await compile();
    const outDir = path.join(root, 'shared');
    const requests = ['本地版本', '协作版本'].map((title, idx) => compile({
      document: { ...document, title }, expectedBaseRevision: 'r1',
      target: idx ? 'single-file-html' : 'dual',
      outDir: idx ? path.join(outDir, 'single-file-html') : outDir,
    }));
    const settled = await Promise.allSettled(requests);
    expect(settled.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(settled.find(r => r.status === 'rejected')).toMatchObject({ reason: { code: 'REVISION_CONFLICT' } });
    const saved = JSON.parse(await readFile(assemblyFile, 'utf8'));
    const store = createNodeRevisionStore(dataDir);
    expect((await store.getLatest(projectId))?.contract.title).toBe(saved.title);
    for (const name of ['index.html', projectId + '.standalone.html']) {
      const html = await readFile(path.join(outDir, 'single-file-html', name), 'utf8');
      expect(html).toContain('<title>' + saved.title + '</title>');
    }
    expect((await store.listSummaries())[0]?.contentDigest).toBe(hashCanonical({ format: 'eu3-assembly', document: saved }));
  }, 20_000);

  it('拒绝覆盖尚未登记的手工原稿，允许原样首次登记', async () => {
    await mkdir(path.dirname(assemblyFile), { recursive: true });
    const manual = '\uFEFF' + JSON.stringify(document);
    await writeFile(assemblyFile, manual);
    await expect(compile({ document: { ...document, title: '覆盖手工稿' } }))
      .rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    expect(await readFile(assemblyFile, 'utf8')).toBe(manual);
    expect(await compile()).toMatchObject({ ok: true, revision: 'r1' });
  }, 10_000);

  it('写入中途失败还原原有输出，工作台保留上次成功的修订', async () => {
    await compile();
    const outDir = path.join(root, 'old');
    const first = path.join(outDir, projectId + '.standalone.html');
    await mkdir(path.join(outDir, 'index.html'), { recursive: true });
    await writeFile(first, '上一版');
    await expect(compile({ document: { ...document, title: '写入失败' }, outDir }))
      .rejects.toMatchObject({ code: 'INVALID_ARGUMENT' });
    expect(await readFile(first, 'utf8')).toBe('上一版');
    expect(JSON.parse(await readFile(assemblyFile, 'utf8')).title).toBe(document.title);
    expect((await createNodeRevisionStore(dataDir).getLatest(projectId))?.contract.revision).toBe('r1');
  }, 10_000);

  it('模板、不同装配 ID 归一化碰撞以及登记后外部编辑均不能被静默覆盖', async () => {
    await expect(compile({ document: { ...document, assemblyId: 'v34-defined-aurora' } }))
      .rejects.toMatchObject({ code: 'PROJECT_ID_CONFLICT' });
    await compile();
    const before = await readFile(assemblyFile, 'utf8');
    await expect(compile({ document: { ...document, assemblyId: 'SUPPLY-CHAIN-OPS' } }))
      .rejects.toMatchObject({ code: 'PROJECT_ID_CONFLICT' });
    expect(await readFile(assemblyFile, 'utf8')).toBe(before);
    const edited = JSON.stringify({ ...document, title: '外部更新' });
    await writeFile(assemblyFile, edited);
    await expect(compile()).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    expect(await readFile(assemblyFile, 'utf8')).toBe(edited);
  }, 15_000);

  it('皮肤覆盖后，检查、再次导出 HTML、React 和登记时的双轨文件逐项相同', async () => {
    const outDir = path.join(root, 'out');
    const built = await compile({ target: 'dual', skin: 'linear-obsidian', theme: 'dark', outDir });
    const runtime = createLiveKaiwuRuntimeDeps({ dataDir, trustRootDir });
    const inspected = await runtime.projectInspect({ projectId });
    expect(inspected).toMatchObject({
      format: 'eu3-assembly', revision: built.revision, capabilities: { supportsScopedCssPatch: false },
      assemblyFilePath: assemblyFile, workbenchPath: '/?projectId=supply-chain-ops',
      permissions: { productionExport: false }, witnessVerifiedOffline: false,
    });
    const web = await runtime.artifactExport({ projectId, target: 'single-file-html' });
    const source = await runtime.artifactExport({ projectId, target: 'react-source' });
    expect(web.artifactHash).toEqual((built.singleFileHtml as any).artifactHash);
    expect(web.files[0]?.content).toEqual(await readFile((built.singleFileHtml as any).filePath, 'utf8'));
    expect(source.artifactHash).toEqual((built.reactSource as any).artifactHash);
    expect(source.files.find(f => f.path.endsWith('.eu3.json'))?.content).toContain('"linear-obsidian"');
    const original = await readFile(assemblyFile);
    await expect(compile({ registerInWorkbench: false, expectedBaseRevision: 'r1' }))
      .rejects.toMatchObject({ code: 'INVALID_ARGUMENT' });
    expect(await readFile(assemblyFile)).toEqual(original);
  }, 20_000);
});
