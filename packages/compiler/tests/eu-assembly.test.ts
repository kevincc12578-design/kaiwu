import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { EUContractGraphSchema } from '@kaiwu/core-contracts';
import { validateEu3Projection, type EuAssemblyDocument } from '@kaiwu/core-contracts/eu3';
import {
  assertNoWorkspaceImports,
  buildEuAssemblySingleFileHtml,
  compileEuAssemblyProject,
  EuAssemblyCompileError,
  isEuAssemblyCompileError,
} from '../src/index.js';

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const FIXTURES_DIR = path.join(REPO_ROOT, 'tests', 'fixtures', 'eu3-assemblies');
const WORKSPACE_IMPORT_RE = /\b(?:from\s*|import\s*\(?\s*|require\s*\(\s*)['"]@kaiwu(?:\/[^'"]*)?['"]/;

async function loadGoldenAssembly(name: string): Promise<EuAssemblyDocument> {
  const filePath = path.join(FIXTURES_DIR, `${name}.eu3.json`);
  return JSON.parse(await readFile(filePath, 'utf8')) as EuAssemblyDocument;
}

async function writeFilesToDir(
  outDir: string,
  files: ReadonlyArray<{ readonly path: string; readonly content: string }>,
): Promise<void> {
  for (const file of files) {
    const abs = path.join(outDir, ...file.path.split('/'));
    await mkdir(path.dirname(abs), { recursive: true });
    await writeFile(abs, file.content, 'utf8');
  }
}

describe('@kaiwu/compiler EU-First 双轨装配编译器', () => {
  it('双轨编译 Golden 装配单：产出合法 Contract/Projection、0 @kaiwu/* 独立 React 工程与离线单文件 HTML', async () => {
    const doc = await loadGoldenAssembly('supply-chain-ops');
    const result = await compileEuAssemblyProject(doc, {
      target: 'dual',
      renderMode: 'prerender',
      fontMode: 'inline',
      includeBridge: false,
    });

    expect(result.ok).toBe(true);
    expect(result.target).toBe('dual');
    expect(result.assemblyId).toBe('supply-chain-ops');
    expect(result.projectId).toBe('supply-chain-ops');
    expect(result.report.ok).toBe(true);
    expect(result.artifactHash).toMatch(/^sha256:[0-9a-f]{64}$/);

    // 校验等价 Contract 与 Eu3Projection
    expect(() => EUContractGraphSchema.parse(result.contract)).not.toThrow();
    const projCheck = validateEu3Projection(result.projection);
    expect(projCheck.ok).toBe(true);

    // 校验轨道 A react-source
    const reactOut = result.reactSource!;
    expect(reactOut).toBeDefined();
    expect(reactOut.artifactHash).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(reactOut.lockFileCount).toBeGreaterThanOrEqual(20);

    const fileMap = new Map(reactOut.files.map((f) => [f.path, f.content]));
    for (const required of [
      'package.json',
      'index.html',
      'vite.config.ts',
      'tsconfig.json',
      'AGENTS.md',
      'src/main.tsx',
      'src/App.tsx',
      'src/assemblies/supply-chain-ops.eu3.json',
      'src/baseline/index.ts',
      'src/baseline/tokens.css',
      'src/baseline/baseline.css',
      'src/baseline/baseline.lock.json',
      'src/eu3/index.ts',
      'src/engines/theme-engine.ts',
      'scripts/check-eu-lock.mjs',
    ]) {
      expect(fileMap.has(required), `missing ${required}`).toBe(true);
    }

    // 0 @kaiwu/* 隔离检查
    expect(() => assertNoWorkspaceImports(reactOut.files)).not.toThrow();
    for (const file of reactOut.files) {
      if (/\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(file.path)) {
        expect(file.content, `${file.path} leaked @kaiwu/*`).not.toMatch(WORKSPACE_IMPORT_RE);
      }
    }
    const pkg = JSON.parse(fileMap.get('package.json')!);
    expect(Object.keys(pkg.dependencies)).not.toContain('@kaiwu/core-contracts');
    expect(Object.keys(pkg.dependencies)).not.toContain('@kaiwu/registry');
    expect(pkg.scripts['check:eu-lock']).toBe('node scripts/check-eu-lock.mjs');

    // 锁文件结构检查
    const lockJson = JSON.parse(fileMap.get('src/baseline/baseline.lock.json')!);
    expect(lockJson.fileCount).toBe(Object.keys(lockJson.files).length);
    expect(lockJson.files['src/baseline/index.ts']).toMatch(/^[0-9a-f]{64}$/);
    expect(lockJson.files['src/eu3/index.ts']).toMatch(/^[0-9a-f]{64}$/);
    expect(lockJson.files['src/engines/theme-engine.ts']).toMatch(/^[0-9a-f]{64}$/);

    // 校验轨道 B single-file-html（SSR 首屏 + 内联字体 + 0 外链）
    const htmlOut = result.singleFileHtml!;
    expect(htmlOut).toBeDefined();
    expect(htmlOut.artifactHash).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(htmlOut.html).toContain('<!doctype html>');
    expect(htmlOut.html).toContain('data-skin="kaiwu-paper"');
    expect(htmlOut.html).toContain('data-theme="light"');
    expect(htmlOut.html).toContain('data-kaiwu-fonts="inline"');
    expect(htmlOut.html).toContain('data:font/woff2;base64,');
    expect(htmlOut.html).toContain('id="kaiwu-eu-assembly-bootstrap"');
    expect(htmlOut.html).toContain('data-eu-id="eu:work:supply-chain"');
    expect(htmlOut.html).toContain('data-eu-id="eu:surface:sc-shell"');
    expect(htmlOut.html).not.toContain('<!-- KAIWU_V35_BRIDGE_SCRIPT -->');

    const markupOnly = htmlOut.html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    expect(markupOnly).not.toMatch(/\b(?:src|href)\s*=\s*['"]\s*(?:https?:)?\/\//i);
    expect(markupOnly).not.toMatch(/url\(\s*['"]?(?:https?:)?\/\//i);

    // 确认 SSR 输出 0 重复 data-eu-id
    const renderedIds = Array.from(
      markupOnly.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '').matchAll(/\bdata-eu-id="([^"]+)"/g),
      (m) => m[1]!,
    );
    expect(renderedIds.length).toBeGreaterThanOrEqual(5);
    expect(new Set(renderedIds).size).toBe(renderedIds.length);
  });

  it('轨道 A 落盘后通过独立 check-eu-lock.mjs 守卫，且篡改锁文件或注入内联样式时立即报红拦截', async () => {
    const doc = await loadGoldenAssembly('ai-eval-console');
    const result = await compileEuAssemblyProject(doc, { target: 'react-source' });
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'kaiwu-eu-react-src-'));

    try {
      await writeFilesToDir(tmpDir, result.reactSource!.files);

      // 1. 合规包绿灯通过 check-eu-lock.mjs
      const passOutput = execFileSync(process.execPath, [path.join(tmpDir, 'scripts', 'check-eu-lock.mjs')], {
        cwd: tmpDir,
        encoding: 'utf8',
      });
      expect(passOutput).toContain('PASS');

      // 2. 故意向开放区 App.tsx 注入内联样式与硬编码色值 → 立刻报红拦截
      const appPath = path.join(tmpDir, 'src', 'App.tsx');
      const origApp = await readFile(appPath, 'utf8');
      await writeFile(
        appPath,
        origApp.replace('<EuAssemblyRenderer', '<div style={{ color: "#ff0000" }}><EuAssemblyRenderer').replace('/>;', '/></div>;'),
        'utf8',
      );
      expect(() =>
        execFileSync(process.execPath, [path.join(tmpDir, 'scripts', 'check-eu-lock.mjs')], {
          cwd: tmpDir,
          stdio: 'pipe',
        }),
      ).toThrow();
      await writeFile(appPath, origApp, 'utf8');

      // 3. 故意篡改锁死区 1 字节 → 立刻报红拦截
      const lockedFile = path.join(tmpDir, 'src', 'baseline', 'tokens.css');
      const origTokens = await readFile(lockedFile, 'utf8');
      await writeFile(lockedFile, `${origTokens}\n/* tampered */\n`, 'utf8');
      expect(() =>
        execFileSync(process.execPath, [path.join(tmpDir, 'scripts', 'check-eu-lock.mjs')], {
          cwd: tmpDir,
          stdio: 'pipe',
        }),
      ).toThrow();
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('轨道 B 支持 bridge 预览模式、皮肤/主题覆盖与 csr/external/none 字体切换', async () => {
    const doc = await loadGoldenAssembly('customer-success-hub');

    const preview = await buildEuAssemblySingleFileHtml(doc, {
      includeBridge: true,
      controlOrigin: 'http://127.0.0.1:4360',
      renderMode: 'csr',
      fontMode: 'external',
      skin: 'linear-obsidian',
      mode: 'dark',
    });

    expect(preview.skin).toBe('linear-obsidian');
    expect(preview.theme).toBe('dark');
    expect(preview.renderMode).toBe('csr');
    expect(preview.html).toContain('<div id="kaiwu-app"></div>');
    expect(preview.html).toContain('data-skin="linear-obsidian"');
    expect(preview.html).toContain('data-theme="dark"');
    expect(preview.html).toContain('<!-- KAIWU_V35_BRIDGE_SCRIPT -->');
    expect(preview.html).toContain('"includeBridge":true');
    expect(preview.html).toContain('"controlOrigin":"http://127.0.0.1:4360"');
    expect(preview.html).toContain('href="/fonts/kaiwu-fonts.css"');

    const noFont = await buildEuAssemblySingleFileHtml(doc, {
      includeBridge: false,
      renderMode: 'prerender',
      fontMode: 'none',
    });
    expect(noFont.html).not.toContain('kaiwu-fonts.css');
    expect(noFont.html).not.toContain('data:font/woff2;base64,');
    expect(noFont.html).not.toContain('<!-- KAIWU_V35_BRIDGE_SCRIPT -->');
  });

  it('违规装配单强制触发联合验收短路：抛出 EU_ASSEMBLY_REJECTED 并附精确归因', async () => {
    const base = await loadGoldenAssembly('supply-chain-ops');

    // 违规 A：私造未登记原型（H_cut）
    const hCutDoc: EuAssemblyDocument = {
      ...base,
      units: [
        ...base.units,
        {
          eid: 'eu:subject:illegal-custom',
          archetypeId: 'eu.subject.custom_chart' as EuAssemblyDocument['units'][number]['archetypeId'],
          label: '非法私造图表',
          level: 'L3',
          parentEid: 'eu:region:sc-ledger-section',
          mutability: 'OPEN',
        },
      ],
    };

    try {
      await compileEuAssemblyProject(hCutDoc, { target: 'dual' });
      expect.unreachable('should reject unknown archetype');
    } catch (error) {
      expect(isEuAssemblyCompileError(error)).toBe(true);
      expect(error).toBeInstanceOf(EuAssemblyCompileError);
      const compileErr = error as EuAssemblyCompileError;
      expect(compileErr.code).toBe('EU_ASSEMBLY_REJECTED');
      expect(compileErr.report.ok).toBe(false);
      expect(compileErr.report.issues.some((i) => i.attribution === 'H_cut')).toBe(true);
    }

    // 违规 B：config 偷塞视觉样式（⊥_A update_pollution）
    const pollutedDoc: EuAssemblyDocument = {
      ...base,
      units: base.units.map((u) =>
        u.eid === 'eu:subject:sc-table'
          ? { ...u, config: { ...(u.config ?? {}), color: '#ff00aa', customCss: '.x{color:red}' } }
          : u,
      ),
    };

    await expect(buildEuAssemblySingleFileHtml(pollutedDoc)).rejects.toMatchObject({
      code: 'EU_ASSEMBLY_REJECTED',
    });
  });

  it('assertNoWorkspaceImports 拦截任何 @kaiwu/* 源码导入或 package.json 依赖', () => {
    expect(() =>
      assertNoWorkspaceImports([
        { path: 'src/App.tsx', content: "import { x } from '@kaiwu/theme-engine';\n" },
      ]),
    ).toThrow(/0 @kaiwu\/\*/);

    expect(() =>
      assertNoWorkspaceImports([
        {
          path: 'package.json',
          content: JSON.stringify({ dependencies: { react: '^19.0.0', '@kaiwu/registry': 'workspace:*' } }),
        },
      ]),
    ).toThrow(/0 @kaiwu\/\*/);
  });
});
