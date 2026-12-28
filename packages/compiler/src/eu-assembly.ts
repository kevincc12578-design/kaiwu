import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToString } from 'react-dom/server';
import esbuild from 'esbuild';
import {
  DEFAULT_CONTROL_PORT,
  hashCanonical,
  type EUContractGraph,
} from '@kaiwu/core-contracts';
import {
  compileAssemblyToContractAndProjection,
  isKaiwuFrozenSkinId,
  isKaiwuFrozenThemeMode,
  verifyEuAssembly,
  type Eu3Projection,
  type EuAssemblyDocument,
  type EuAssemblyVerificationReport,
  type KaiwuFrozenSkinId,
  type KaiwuFrozenThemeMode,
} from '@kaiwu/core-contracts/eu3';
import {
  KAIWU_FONTS_ANCHOR,
  injectFontsLink,
  injectInlineFonts,
} from '@kaiwu/fonts';
import {
  EU3_BASELINE_STYLE_ID,
  buildEu3BaselineFullCss,
  collectEu3BaselineSourceFiles,
} from '@kaiwu/registry/eu3-baseline';
import {
  EuAssemblyRuntimeApp,
  type EuAssemblyBootstrapPayload,
} from './eu-assembly-runtime-entry.js';
import { escapeHtmlAttr, escapeHtmlText } from './shell-styles.js';

// 兼容裸 tsx / classic JSX 运行时下 SSR 渲染未显式 import React 的基线 TSX 组件
if (typeof (globalThis as { React?: typeof React }).React === 'undefined') {
  (globalThis as { React?: typeof React }).React = React;
}

export type EuAssemblyCompileTarget = 'react-source' | 'single-file-html' | 'dual';
export type EuAssemblyFontMode = 'inline' | 'link' | 'external' | 'none';
export type EuAssemblyRenderMode = 'csr' | 'prerender';

export interface EuAssemblyBuildSingleFileOptions {
  readonly includeBridge?: boolean;
  readonly renderMode?: EuAssemblyRenderMode;
  readonly fontMode?: EuAssemblyFontMode;
  readonly controlOrigin?: string;
  readonly mode?: KaiwuFrozenThemeMode;
  readonly theme?: KaiwuFrozenThemeMode;
  readonly skin?: KaiwuFrozenSkinId;
  readonly reducedMotion?: boolean;
  readonly scopedPatchCss?: string;
}

export interface CompileEuAssemblyProjectOptions extends EuAssemblyBuildSingleFileOptions {
  readonly target?: EuAssemblyCompileTarget;
}

export interface EuAssemblyReactSourceOutput {
  readonly target: 'react-source';
  readonly files: Array<{ path: string; content: string }>;
  readonly artifactHash: string;
  readonly lockFileCount: number;
}

export interface EuAssemblySingleFileOutput {
  readonly target: 'single-file-html';
  readonly html: string;
  readonly artifactHash: string;
  readonly skin: KaiwuFrozenSkinId;
  readonly theme: KaiwuFrozenThemeMode;
  readonly renderMode: EuAssemblyRenderMode;
  readonly fontMode: EuAssemblyFontMode;
}

export interface EuAssemblyCompileResult {
  readonly ok: true;
  readonly target: EuAssemblyCompileTarget;
  readonly assemblyId: string;
  readonly projectId: string;
  readonly revision: string;
  readonly skin: KaiwuFrozenSkinId;
  readonly theme: KaiwuFrozenThemeMode;
  readonly report: EuAssemblyVerificationReport;
  readonly projection: Eu3Projection;
  readonly contract: EUContractGraph;
  readonly reactSource?: EuAssemblyReactSourceOutput;
  readonly singleFileHtml?: EuAssemblySingleFileOutput;
  readonly files?: Array<{ path: string; content: string }>;
  readonly html?: string;
  readonly artifactHash: string;
}

export class EuAssemblyCompileError extends Error {
  readonly code = 'EU_ASSEMBLY_REJECTED' as const;
  readonly assemblyId: string;
  readonly report: EuAssemblyVerificationReport;

  constructor(doc: Partial<EuAssemblyDocument> | null | undefined, report: EuAssemblyVerificationReport) {
    const assemblyId = typeof doc?.assemblyId === 'string' && doc.assemblyId.trim()
      ? doc.assemblyId.trim()
      : 'unknown-assembly';
    super(
      `EU_ASSEMBLY_REJECTED: 装配单 "${assemblyId}" 未通过联合验收（${report.stats.verdictLabelZh}）：${report.summary}`,
    );
    this.name = 'EuAssemblyCompileError';
    this.assemblyId = assemblyId;
    this.report = report;
  }
}

export function isEuAssemblyCompileError(error: unknown): error is EuAssemblyCompileError {
  return (
    error instanceof EuAssemblyCompileError ||
    (typeof error === 'object' &&
      error !== null &&
      (error as { code?: unknown }).code === 'EU_ASSEMBLY_REJECTED')
  );
}

const WORKSPACE_IMPORT_RE = /\b(?:from\s*|import\s*\(?\s*|require\s*\(\s*)['"]@kaiwu(?:\/[^'"]*)?['"]/;
const SOURCE_EXT_RE = /\.(?:ts|tsx|js|jsx|mts|cts|mjs|cjs)$/i;

let euAssemblyRuntimeBundlePromise: Promise<string> | null = null;

/**
 * 强断言：导出独立包中严禁出现任何 `@kaiwu/*` 工作区私有导入或依赖（红线 R8）。
 */
export function assertNoWorkspaceImports(
  files: ReadonlyArray<{ readonly path: string; readonly content: string }>,
): void {
  const violations: string[] = [];

  for (const file of files) {
    if (SOURCE_EXT_RE.test(file.path) && WORKSPACE_IMPORT_RE.test(file.content)) {
      violations.push(`${file.path}: 检测到工作区私有导入 @kaiwu/*`);
    }
    if (file.path === 'package.json') {
      try {
        const parsed = JSON.parse(file.content) as {
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
        };
        for (const dep of [
          ...Object.keys(parsed.dependencies ?? {}),
          ...Object.keys(parsed.devDependencies ?? {}),
        ]) {
          if (dep === '@kaiwu' || dep.startsWith('@kaiwu/')) {
            violations.push(`package.json: 检测到工作区私有依赖 ${dep}`);
          }
        }
      } catch {
        violations.push('package.json: JSON 语法非法');
      }
    }
  }

  if (violations.length > 0) {
    throw new Error(`导出独立包违反 0 @kaiwu/* 隔离红线：\n- ${violations.join('\n- ')}`);
  }
}

function hashTextNormalizedLf(content: string): string {
  const normalized = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  return createHash('sha256').update(normalized, 'utf8').digest('hex');
}

function safeJsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function sanitizeInlineStyleContent(css: string): string {
  return css.replace(/<\/style/gi, '<\\/style');
}

function toSafeAssemblySlug(rawId: string): string {
  const cleaned = rawId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'eu-assembly';
}

function resolveSkinAndTheme(
  doc: EuAssemblyDocument,
  options?: Pick<EuAssemblyBuildSingleFileOptions, 'skin' | 'mode' | 'theme'>,
): { readonly skin: KaiwuFrozenSkinId; readonly theme: KaiwuFrozenThemeMode } {
  const skin: KaiwuFrozenSkinId = isKaiwuFrozenSkinId(options?.skin)
    ? options.skin
    : isKaiwuFrozenSkinId(doc.skin)
      ? doc.skin
      : 'kaiwu-paper';
  const requestedTheme = options?.mode ?? options?.theme;
  const theme: KaiwuFrozenThemeMode = isKaiwuFrozenThemeMode(requestedTheme)
    ? requestedTheme
    : isKaiwuFrozenThemeMode(doc.theme)
      ? doc.theme
      : 'light';
  return { skin, theme };
}

function normalizeControlOrigin(rawOrigin?: string): string {
  const fallback = `http://127.0.0.1:${DEFAULT_CONTROL_PORT}`;
  const trimmed = rawOrigin?.trim();
  if (!trimmed || trimmed === '*') return fallback;
  return trimmed.replace(/\/+$/, '');
}

function mapCollectedSourcePath(sourcePath: string): string {
  if (sourcePath.startsWith('eu3-baseline/')) {
    return `src/baseline/${sourcePath.slice('eu3-baseline/'.length)}`;
  }
  return `src/${sourcePath}`;
}

function buildStandaloneAgentsMd(doc: EuAssemblyDocument, assemblyRelPath: string): string {
  return `# AGENTS.md · 开物 EU-First 独立应用包作业宪章

> 本项目由开物 v3.7 原版双轨编译器（\`@kaiwu/compiler\`）从声明式 EU 3.0 装配单 \`${assemblyRelPath}\` 零漂移生成。
> 全部代码 100% 脱离工作区私有依赖（0 \`@kaiwu/*\`），可独立运行 \`npm install && npm run build\`。

## 不可逾越的 4 条工程铁律

1. **严禁修改锁死基线区**：\`src/baseline/**\`、\`src/eu3/**\`、\`src/engines/**\` 受 \`src/baseline/baseline.lock.json\` LF SHA-256 指纹锁保护，任何增删改都会被 \`npm run check:eu-lock\` 直接拦截。
2. **EU-First 纯声明式演进**：业务界面调整优先在 \`${assemblyRelPath}\` 中增改标准 16 原型 \`units\`、5 类工程边 \`edges\` 与纯业务 \`support\` 数据，0 手写业务 CSS。
3. **开放区零样式污染**：严禁在开放区新建或导入 \`.css/.scss/.less\`、严禁使用 \`<style>\`、严禁硬编码 \`#hex/rgb/hsl/oklch\` 色值或 JSX \`style={{ ... }}\`、严禁深层导入锁死区内部文件（仅可从 \`./baseline/index.js\` 与 \`./eu3/index.js\` 顶层入口导入）。
4. **交付前必跑门禁**：
   \`\`\`bash
   npm run check:eu-lock
   npm run typecheck
   npm run build
   \`\`\`

## 装配单摘要

- 标识：\`${doc.assemblyId}\`（修订 \`${doc.revision}\`）
- 标题：${doc.title}
- 默认冻结皮肤 / 主题：\`${doc.skin}\` / \`${doc.theme}\`
`;
}

function buildCheckEuLockScript(): string {
  return `#!/usr/bin/env node
/**
 * 开物 v3.7 导出独立包 · 极简零依赖离线锁守卫（scripts/check-eu-lock.mjs）
 * 校验：
 * 1. src/baseline/baseline.lock.json LF SHA-256 完整性（缺文件 / 多余文件 / 篡改即阻断）；
 * 2. 开放区 0 CSS、0 @kaiwu/*、0 深层锁导入、0 <style>、0 硬编码色值、0 内联 style；
 * 3. package.json 0 @kaiwu/* 工作区私有依赖。
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCK_REL = 'src/baseline/baseline.lock.json';
const LOCK_PATH = path.join(ROOT, LOCK_REL);
const STYLE_EXT_RE = /\\.(?:css|scss|sass|less|styl|stylus)$/i;
const SOURCE_EXT_RE = /\\.(?:ts|tsx|js|jsx|mts|cts|mjs|cjs)$/i;
const WORKSPACE_RE = /\\b(?:from\\s*|import\\s*\\(?\\s*|require\\s*\\(\\s*)['"]@kaiwu(?:\\/[^'"]*)?['"]/;
const STYLE_IMPORT_RE = /\\b(?:from\\s*|import\\s*)['"][^'"\\n]+\\.(?:css|scss|sass|less|styl|stylus)(?:[?#][^'"]*)?['"]/;
const HEX_COLOR_RE = /(?<![a-zA-Z0-9_$/])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![0-9a-fA-F_])/;
const COLOR_FN_RE = /\\b(?:rgba?|hsla?|oklch|oklab)\\s*\\(/i;
const JSX_STYLE_RE = /(?:^|[\\s\\n])style\\s*=\\s*\\{/;

function toPosix(p) {
  return path.relative(ROOT, p).split(path.sep).join('/');
}

function hashLf(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.includes(0)) return createHash('sha256').update(buf).digest('hex');
  const norm = buf.toString('utf8').replace(/\\r\\n/g, '\\n').replace(/\\r/g, '\\n');
  return createHash('sha256').update(norm, 'utf8').digest('hex');
}

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (entry.isFile()) out.push(full);
  }
  return out.sort((a, b) => a.localeCompare(b));
}

const errors = [];

if (!fs.existsSync(LOCK_PATH)) {
  errors.push('缺少锁清单 ' + LOCK_REL);
} else {
  const lock = JSON.parse(fs.readFileSync(LOCK_PATH, 'utf8'));
  const expected = new Map(Object.entries(lock.files ?? {}));
  const lockedRoots = [...new Set([...expected.keys()].map((k) => k.split('/').slice(0, 2).join('/')))].sort();
  const actual = new Map();

  for (const lr of lockedRoots) {
    for (const abs of walkFiles(path.join(ROOT, lr))) {
      const rel = toPosix(abs);
      if (rel === LOCK_REL) continue;
      actual.set(rel, hashLf(abs));
    }
  }

  for (const key of [...new Set([...expected.keys(), ...actual.keys()])].sort()) {
    const exp = expected.get(key);
    const act = actual.get(key);
    if (exp && !act) errors.push('[LOCK_MISSING_FILE] ' + key);
    else if (!exp && act) errors.push('[LOCK_UNEXPECTED_FILE] ' + key);
    else if (exp !== act) errors.push('[LOCK_HASH_MISMATCH] ' + key);
  }

  for (const abs of walkFiles(path.join(ROOT, 'src'))) {
    const rel = toPosix(abs);
    if (rel === 'src/main.tsx' || rel === 'src/main.ts') continue;
    if (lockedRoots.some((lr) => rel === lr || rel.startsWith(lr + '/'))) continue;
    if (STYLE_EXT_RE.test(rel)) {
      errors.push('[FORBIDDEN_PAGE_CSS] ' + rel);
      continue;
    }
    if (!SOURCE_EXT_RE.test(rel)) continue;
    const raw = fs.readFileSync(abs, 'utf8');
    const clean = raw.replace(/\\/\\*[\\s\\S]*?\\*\\//g, '').replace(/(^|[^:\\\\])\\/\\/.*$/gm, '$1');
    if (WORKSPACE_RE.test(clean)) errors.push('[FORBIDDEN_PRIVATE_IMPORT] ' + rel);
    if (STYLE_IMPORT_RE.test(clean)) errors.push('[FORBIDDEN_PAGE_CSS] ' + rel);
    if (/<style(?:\\s|>|\\/)/i.test(clean)) errors.push('[FORBIDDEN_STYLE_TAG] ' + rel);
    if (JSX_STYLE_RE.test(clean)) errors.push('[FORBIDDEN_INLINE_STYLE] ' + rel);
    if (COLOR_FN_RE.test(clean) || HEX_COLOR_RE.test(clean)) {
      errors.push('[FORBIDDEN_HARDCODED_COLOR] ' + rel);
    }
  }
}

const pkgPath = path.join(ROOT, 'package.json');
if (fs.existsSync(pkgPath)) {
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  for (const dep of [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})]) {
    if (dep === '@kaiwu' || dep.startsWith('@kaiwu/')) {
      errors.push('[FORBIDDEN_PRIVATE_IMPORT] package.json -> ' + dep);
    }
  }
}

if (errors.length > 0) {
  console.error('[check-eu-lock] FAIL (' + errors.length + ' 项违规):');
  for (const err of errors) console.error('  * ' + err);
  process.exit(1);
}
console.log('[check-eu-lock] PASS · 锁死基线指纹与开放区隔离校验全部通过。');
`;
}

async function getEuAssemblyRuntimeBundleJs(): Promise<string> {
  if (euAssemblyRuntimeBundlePromise) {
    return euAssemblyRuntimeBundlePromise;
  }

  const srcDir = path.dirname(fileURLToPath(import.meta.url));
  const entryPath = path.join(srcDir, 'eu-assembly-runtime-entry.tsx');

  const buildPromise = esbuild
    .build({
      entryPoints: [entryPath],
      bundle: true,
      format: 'iife',
      platform: 'browser',
      target: 'es2022',
      minify: true,
      write: false,
      jsx: 'automatic',
      define: {
        'process.env.NODE_ENV': '"production"',
      },
      plugins: [
        {
          name: 'kaiwu-eu-assembly-browser-resolve',
          setup(build) {
            // 浏览器单文件运行时不打包 node-only source-bundle.ts
            build.onResolve({ filter: /source-bundle(?:\.js|\.ts)?$/ }, (args) => ({
              path: args.path,
              namespace: 'kaiwu-eu-node-only-stub',
            }));
            build.onLoad({ filter: /.*/, namespace: 'kaiwu-eu-node-only-stub' }, () => ({
              contents: 'export async function collectEu3BaselineSourceFiles() { return []; }\n',
              loader: 'js',
            }));

            build.onResolve({ filter: /^node:/ }, (args) => ({
              path: args.path,
              namespace: 'kaiwu-node-stub',
            }));
            build.onLoad({ filter: /.*/, namespace: 'kaiwu-node-stub' }, () => ({
              contents: [
                'export default {};',
                'export const readFile = async () => "";',
                'export const readdir = async () => [];',
                'export const dirname = () => "";',
                'export const join = (...p) => p.join("/");',
                'export const fileURLToPath = () => "";',
                'export const createHash = () => ({ update() { return this; }, digest() { return ""; } });',
              ].join('\n'),
              loader: 'js',
            }));
          },
        },
      ],
    })
    .then((result) => {
      const js = result.outputFiles?.[0]?.text ?? '';
      return js.replace(/<\/script/gi, '<\\/script');
    });

  euAssemblyRuntimeBundlePromise = buildPromise;
  try {
    return await buildPromise;
  } catch (error) {
    if (euAssemblyRuntimeBundlePromise === buildPromise) {
      euAssemblyRuntimeBundlePromise = null;
    }
    throw error;
  }
}

async function compileEuAssemblyReactSourceTrack(
  doc: EuAssemblyDocument,
  projectId: string,
  skin: KaiwuFrozenSkinId,
  theme: KaiwuFrozenThemeMode,
): Promise<EuAssemblyReactSourceOutput> {
  const baselineFiles = await collectEu3BaselineSourceFiles();
  const slug = toSafeAssemblySlug(doc.assemblyId);
  const assemblyRelPath = `src/assemblies/${slug}.eu3.json`;

  const fileMap = new Map<string, string>();
  const lockFiles: Record<string, string> = {};

  // 1. 写入锁死基线区（src/baseline/** + src/eu3/** + src/engines/**）并计算 LF SHA-256 指纹
  for (const item of baselineFiles) {
    const destPath = mapCollectedSourcePath(item.path);
    fileMap.set(destPath, item.content);
    lockFiles[destPath] = hashTextNormalizedLf(item.content);
  }

  const sortedLockEntries = Object.entries(lockFiles).sort(([a], [b]) => a.localeCompare(b));
  const sortedLockMap = Object.fromEntries(sortedLockEntries);
  const lockManifest = JSON.stringify(
    {
      schemaVersion: '1.0.0',
      hashAlgorithm: 'sha256',
      lineEnding: 'lf',
      fileCount: sortedLockEntries.length,
      files: sortedLockMap,
    },
    null,
    2,
  );
  fileMap.set('src/baseline/baseline.lock.json', `${lockManifest}\n`);

  // 2. 写入开放区纯声明式装配单与极简 0 样式 App / main 入口
  const normalizedDoc: EuAssemblyDocument = {
    ...doc,
    skin,
    theme,
  };
  fileMap.set(assemblyRelPath, `${JSON.stringify(normalizedDoc, null, 2)}\n`);

  const appTsx = `import { EuAssemblyRenderer } from './baseline/index.js';
import type { EuAssemblyDocument } from './eu3/index.js';
import assemblyJson from './assemblies/${slug}.eu3.json';

const ASSEMBLY_DOCUMENT = assemblyJson as unknown as EuAssemblyDocument;

export function App() {
  return <EuAssemblyRenderer document={ASSEMBLY_DOCUMENT} />;
}

export default App;
`;
  fileMap.set('src/App.tsx', appTsx);

  const mainTsx = `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './baseline/tokens.css';
import './baseline/baseline.css';
import { App } from './App.js';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
`;
  fileMap.set('src/main.tsx', mainTsx);

  // 3. 写入独立 React + Vite 工程骨架与离线锁脚本
  const indexHtml = `<!doctype html>
<html lang="zh-CN" data-skin="${escapeHtmlAttr(skin)}" data-theme="${escapeHtmlAttr(theme)}" data-kw-mode="${escapeHtmlAttr(theme)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtmlText(doc.title || doc.assemblyId)}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;
  fileMap.set('index.html', indexHtml);

  const packageJson = JSON.stringify(
    {
      name: projectId,
      version: '0.1.0',
      private: true,
      type: 'module',
      scripts: {
        dev: 'vite',
        build: 'vite build',
        preview: 'vite preview',
        typecheck: 'tsc -p tsconfig.json --noEmit',
        'check:eu-lock': 'node scripts/check-eu-lock.mjs',
      },
      dependencies: {
        'lucide-react': '^0.483.0',
        react: '^19.0.0',
        'react-dom': '^19.0.0',
      },
      devDependencies: {
        '@types/react': '^19.0.10',
        '@types/react-dom': '^19.0.4',
        '@vitejs/plugin-react': '^4.3.4',
        typescript: '^5.8.2',
        vite: '^6.2.2',
      },
    },
    null,
    2,
  );
  fileMap.set('package.json', `${packageJson}\n`);

  const tsconfigJson = JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2022',
        lib: ['ES2022', 'DOM', 'DOM.Iterable'],
        module: 'ESNext',
        moduleResolution: 'Bundler',
        jsx: 'react-jsx',
        resolveJsonModule: true,
        strict: true,
        noUncheckedIndexedAccess: true,
        isolatedModules: true,
        esModuleInterop: true,
        skipLibCheck: true,
        noEmit: true,
      },
      include: ['src'],
    },
    null,
    2,
  );
  fileMap.set('tsconfig.json', `${tsconfigJson}\n`);

  const viteConfigTs = `import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  esbuild: {
    jsx: 'automatic',
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
  },
});
`;
  fileMap.set('vite.config.ts', viteConfigTs);
  fileMap.set('AGENTS.md', buildStandaloneAgentsMd(normalizedDoc, assemblyRelPath));
  fileMap.set('scripts/check-eu-lock.mjs', buildCheckEuLockScript());

  const files = Array.from(fileMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([filePath, content]) => ({ path: filePath, content }));

  // 强断言：严格 0 @kaiwu/* 工作区私有导入与依赖
  assertNoWorkspaceImports(files);

  const artifactHash = hashCanonical({
    target: 'react-source',
    assemblyId: doc.assemblyId,
    projectId,
    revision: doc.revision,
    files,
  });

  return {
    target: 'react-source',
    files,
    artifactHash,
    lockFileCount: sortedLockEntries.length,
  };
}

/**
 * 轨道 B：将合法 `EuAssemblyDocument` 编译为零外链离线单文件 HTML
 * - 强制先跑 `verifyEuAssembly(doc)`，不通过立即抛出 `EU_ASSEMBLY_REJECTED`（短路零输出）；
 * - 支持 `renderMode: 'prerender' | 'csr'`、`fontMode: 'inline' | 'link' | 'external' | 'none'`；
 * - 支持 `includeBridge: true` 接入原版 `preview-channel` 协议，供 4361 沙箱双向点选与实时换肤。
 */
export async function buildEuAssemblySingleFileHtml(
  doc: EuAssemblyDocument,
  options: EuAssemblyBuildSingleFileOptions = {},
): Promise<EuAssemblySingleFileOutput> {
  const report = verifyEuAssembly(doc);
  if (!report.ok) {
    throw new EuAssemblyCompileError(doc, report);
  }

  const { skin, theme } = resolveSkinAndTheme(doc, options);
  const renderMode: EuAssemblyRenderMode = options.renderMode ?? 'prerender';
  const fontMode: EuAssemblyFontMode = options.fontMode ?? 'inline';
  const includeBridge = Boolean(options.includeBridge);
  const reducedMotion = Boolean(options.reducedMotion);
  const controlOrigin = includeBridge ? normalizeControlOrigin(options.controlOrigin) : undefined;
  const scopedPatchCss = options.scopedPatchCss?.trim() ?? '';

  const payload: EuAssemblyBootstrapPayload = {
    document: { ...doc, skin, theme },
    revision: doc.revision?.trim() || 'r1',
    skin,
    theme,
    includeBridge,
    ...(controlOrigin ? { controlOrigin } : {}),
    ...(reducedMotion ? { reducedMotion: true } : {}),
  };

  const bundleJs = await getEuAssemblyRuntimeBundleJs();

  const prerenderedHtml =
    renderMode === 'prerender'
      ? renderToString(React.createElement(EuAssemblyRuntimeApp, { payload }))
      : '';

  const baselineFullCss = buildEu3BaselineFullCss({
    defaultSkin: skin,
    defaultMode: theme,
  });

  const mountStageCss = [
    '#kaiwu-app {',
    '  height: 100%;',
    '  min-height: 100vh;',
    '  width: 100%;',
    '  max-width: 100%;',
    '}',
    ...(includeBridge
      ? [
          '[data-kaiwu-active="true"] {',
          '  outline: 2px solid var(--kw-accent);',
          '  outline-offset: 2px;',
          '}',
        ]
      : []),
  ].join('\n');

  const styleBlocks: string[] = [
    `  <style id="${escapeHtmlAttr(EU3_BASELINE_STYLE_ID)}">`,
    sanitizeInlineStyleContent(baselineFullCss),
    sanitizeInlineStyleContent(mountStageCss),
    '  </style>',
  ];

  if (scopedPatchCss) {
    styleBlocks.push(
      '  <style id="kaiwu-patch-eu">',
      sanitizeInlineStyleContent(scopedPatchCss),
      '  </style>',
    );
  }

  const htmlOpenTag = `<html lang="zh-CN" data-skin="${escapeHtmlAttr(skin)}" data-theme="${escapeHtmlAttr(theme)}" data-kw-mode="${escapeHtmlAttr(theme)}"${reducedMotion ? ' data-reduced-motion="true" data-kw-reduced-motion="true"' : ''}>`;

  const bridgeAnchorLine = includeBridge ? '  <!-- KAIWU_V35_BRIDGE_SCRIPT -->' : null;
  const rawHtml = [
    '<!doctype html>',
    htmlOpenTag,
    '<head>',
    '  <meta charset="utf-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    `  <title>${escapeHtmlText(doc.title || doc.assemblyId)}</title>`,
    `  ${KAIWU_FONTS_ANCHOR}`,
    ...styleBlocks,
    '</head>',
    '<body>',
    `  <div id="kaiwu-app">${prerenderedHtml}</div>`,
    `  <script id="kaiwu-eu-assembly-bootstrap" type="application/json">${safeJsonForScript(payload)}</script>`,
    ...(bridgeAnchorLine ? [bridgeAnchorLine] : []),
    `  <script>${bundleJs}</script>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');

  let html = rawHtml;
  if (fontMode === 'inline') {
    const inlined = await injectInlineFonts(rawHtml);
    html = inlined.html;
  } else if (fontMode === 'link' || fontMode === 'external') {
    html = injectFontsLink(rawHtml);
  } else {
    html = rawHtml.replace(`  ${KAIWU_FONTS_ANCHOR}\n`, '').replace(KAIWU_FONTS_ANCHOR, '');
  }

  const artifactHash = hashCanonical({
    target: 'single-file-html',
    assemblyId: doc.assemblyId,
    revision: payload.revision,
    html,
  });

  return {
    target: 'single-file-html',
    html,
    artifactHash,
    skin,
    theme,
    renderMode,
    fontMode,
  };
}

/**
 * 双轨 EU 3.0 装配单总编译器：
 * 1. 强制先跑唯一内核 `verifyEuAssembly(doc)`，不通过立即抛出 `EU_ASSEMBLY_REJECTED` 短路零输出；
 * 2. 同步产出等价 `contract: EUContractGraph`、`projection: Eu3Projection`、`report`；
 * 3. 按 `target` 产出：
 *    - `'react-source'`：独立可运行 React + Vite 源码工程（0 `@kaiwu/*` + 真 SHA-256 `baseline.lock.json` + 离线 `check-eu-lock.mjs`）；
 *    - `'single-file-html'`：零外链离线单文件 HTML（支持 SSR 首屏直出、离线字体内联与 4361 `preview-channel` 桥接）；
 *    - `'dual'`：双轨同步输出。
 */
export async function compileEuAssemblyProject(
  doc: EuAssemblyDocument,
  options: CompileEuAssemblyProjectOptions = {},
): Promise<EuAssemblyCompileResult> {
  const report = verifyEuAssembly(doc);
  if (!report.ok) {
    throw new EuAssemblyCompileError(doc, report);
  }

  const target: EuAssemblyCompileTarget = options.target ?? 'dual';
  const { skin, theme } = resolveSkinAndTheme(doc, options);
  const compiledBundle = compileAssemblyToContractAndProjection(doc, {
    strictVerify: true,
    skinOverride: skin,
    themeOverride: theme,
  });

  const projectId = compiledBundle.contract.projectId;
  const revision = compiledBundle.contract.revision;

  let reactSource: EuAssemblyReactSourceOutput | undefined;
  let singleFileHtml: EuAssemblySingleFileOutput | undefined;

  if (target === 'react-source' || target === 'dual') {
    reactSource = await compileEuAssemblyReactSourceTrack(doc, projectId, skin, theme);
  }

  if (target === 'single-file-html' || target === 'dual') {
    singleFileHtml = await buildEuAssemblySingleFileHtml(doc, {
      ...options,
      skin,
      mode: theme,
    });
  }

  const artifactHash =
    target === 'react-source'
      ? reactSource!.artifactHash
      : target === 'single-file-html'
        ? singleFileHtml!.artifactHash
        : hashCanonical({
            target: 'dual',
            assemblyId: doc.assemblyId,
            projectId,
            revision,
            reactSourceHash: reactSource!.artifactHash,
            singleFileHtmlHash: singleFileHtml!.artifactHash,
          });

  const files =
    target === 'single-file-html'
      ? [{ path: `${toSafeAssemblySlug(doc.assemblyId)}.standalone.html`, content: singleFileHtml!.html }]
      : reactSource?.files;

  return {
    ok: true,
    target,
    assemblyId: doc.assemblyId,
    projectId,
    revision,
    skin,
    theme,
    report: compiledBundle.report,
    projection: compiledBundle.projection,
    contract: compiledBundle.contract,
    ...(reactSource ? { reactSource } : {}),
    ...(singleFileHtml ? { singleFileHtml } : {}),
    ...(files ? { files } : {}),
    ...(singleFileHtml ? { html: singleFileHtml.html } : {}),
    artifactHash,
  };
}
