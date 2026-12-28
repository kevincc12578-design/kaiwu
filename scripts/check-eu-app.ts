#!/usr/bin/env tsx
/**
 * 开物 v3.7 导出独立 EU-First 应用包统一看门狗（check-eu-app）
 * - Gate 1 · 锁死区 LF SHA-256 指纹锁（baseline.lock.json）
 * - Gate 2 · 开放区词法感知 6 类越权扫描（0 CSS / 0 @kaiwu/* / 0 深层导入 / 0 <style> / 0 硬编码色 / 0 内联 style）
 * - Gate 3 · 3×2 官方冻结皮肤 & 0 transition: all & EuAssemblyRenderer 接入检查
 * - Gate 5 · 唯一内核 @kaiwu/core-contracts/eu3 执行 verifyEuAssembly + validateEu3Projection
 * - 可选 --browser · 复用 @kaiwu/verifier（runIsolated）执行三断点 0 溢出实机证伪
 * - 无 --root 默认全仓门禁模式 · 自动将 Golden EU 装配单编译至隔离临时目录执行端到端 Gate 1/2/3/5 实测
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  KAIWU_FROZEN_SKINS,
  KAIWU_FROZEN_THEMES,
  compileAssemblyToContractGraph,
  compileAssemblyToEu3Projection,
  validateEu3Projection,
  verifyEuAssembly,
  type EuAssemblyDocument,
} from '../packages/core-contracts/src/eu3/index.js';

type GateId = 'gate1_lock' | 'gate2_open_zone' | 'gate3_skins_contract' | 'gate4_browser' | 'gate5_eu_assembly';

export interface EuAppGuardIssue {
  readonly gate: GateId;
  readonly code: string;
  readonly severity: 'error' | 'warning';
  readonly file: string;
  readonly line: number | null;
  readonly column: number | null;
  readonly message: string;
  readonly snippet: string | null;
}

export interface EuAppGuardOptions {
  readonly root: string;
  readonly json?: boolean;
  readonly browser?: boolean;
  readonly distDir?: string | null;
  readonly shotsDir?: string | null;
}

export interface EuAppGuardReport {
  readonly ok: boolean;
  readonly root: string;
  readonly gates: {
    readonly gate1_lock: {
      readonly ok: boolean;
      readonly lockFile: string | null;
      readonly checkedFiles: number;
      readonly actualFiles: number;
      readonly issueCount: number;
    };
    readonly gate2_open_zone: {
      readonly ok: boolean;
      readonly scannedFiles: number;
      readonly issueCount: number;
    };
    readonly gate3_skins_contract: {
      readonly ok: boolean;
      readonly checkedCssFiles: number;
      readonly hasRendererIntegration: boolean;
      readonly issueCount: number;
    };
    readonly gate5_eu_assembly: {
      readonly ok: boolean;
      readonly scannedAssemblies: number;
      readonly passedAssemblies: number;
      readonly issueCount: number;
    };
    readonly gate4_browser?: {
      readonly ok: boolean;
      readonly executed: boolean;
      readonly artifactDir: string | null;
      readonly issueCount: number;
    };
  };
  readonly issues: readonly EuAppGuardIssue[];
}

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));
const REQUIRED_SKIN_TOKENS = ['--kw-bg', '--kw-surface', '--kw-ink', '--kw-accent', '--kw-border'];
const STYLE_FILE_EXT_RE = /\.(?:css|scss|sass|less|styl|stylus)$/i;
const STYLE_SPECIFIER_RE = /\.(?:css|scss|sass|less|styl|stylus)(?:[?#].*)?$/i;
const SOURCE_CODE_EXT_RE = /\.(?:ts|tsx|js|jsx|mts|cts|mjs|cjs)$/i;
const TRANSITION_ALL_RE = /\btransition(?:-property)?\s*:\s*[^;{}]*\ball\b/gi;

const FORBIDDEN_INLINE_STYLE_PROPS = [
  'color', 'background', 'backgroundColor', 'backgroundImage',
  'fontSize', 'fontFamily', 'fontWeight', 'lineHeight', 'letterSpacing',
  'borderRadius', 'padding', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'paddingInline', 'paddingBlock', 'margin', 'marginTop', 'marginRight', 'marginBottom',
  'marginLeft', 'marginInline', 'marginBlock', 'border', 'borderTop', 'borderRight',
  'borderBottom', 'borderLeft', 'borderColor', 'borderWidth', 'outline',
  'boxShadow', 'textShadow', 'width', 'minWidth', 'maxWidth', 'height', 'minHeight', 'maxHeight',
  'gap', 'display', 'position', 'zIndex', 'opacity', 'fill', 'stroke',
  'gridTemplateColumns', 'flex', 'transition', 'animation',
];

const INLINE_VISUAL_PROP_RE = new RegExp(
  `(?:['"]?(--kw-[a-z0-9-]+)['"]?|\\b(${FORBIDDEN_INLINE_STYLE_PROPS.join('|')})\\b)\\s*:`,
  'g',
);
const DOM_STYLE_MUTATION_RE =
  /\.style\.(?:cssText|setProperty|color|background|backgroundColor|fontSize|fontFamily|borderRadius|padding|margin|border|boxShadow|width|height)\b/g;
const COLOR_FN_RE = /\b(?:rgba?|hsla?|oklch|oklab)\s*\(/gi;
const HEX_COLOR_RE = /(?<![a-zA-Z0-9_$/])#([0-9a-fA-F]{3,8})(?![0-9a-fA-F_])/g;
const CSS_COLOR_CONTEXT_RE =
  /\b(?:color|background|backgroundColor|bg|fill|stroke|border|borderColor|shadow|boxShadow|style|solid|dashed|gradient|rgb|rgba|hsl|hsla|palette|swatch|accent|hex)\b/i;
const ISSUE_REF_PREFIX_RE =
  /(?:议题|工单|编号|单号|批次|需求|任务|缺陷|问题|关联|修复|第|issue|pr|bug|ticket|ref|order|task)\s*$/i;

function printHelp(): void {
  console.log(`开物 v3.7 独立 EU-First 应用包统一守卫（check-eu-app）

用法：
  pnpm check:eu-app [--root <dir>] [选项]

选项：
  --root <dir>       待检独立应用包根目录（省略时默认编译 Golden EU 装配单执行端到端自检）
  --json             以纯 JSON 格式输出完整报告
  --browser          启用原版 @kaiwu/verifier 实机三断点证伪（需产物目录）
  --dist-dir <dir>   浏览器验收产物目录（默认：<root>/dist）
  --shots-dir <dir>  浏览器验收截图输出目录
  -h, --help         显示帮助
`);
}

interface ParsedCliArgs {
  readonly help: boolean;
  readonly root: string | null;
  readonly json: boolean;
  readonly browser: boolean;
  readonly distDir: string | null;
  readonly shotsDir: string | null;
}

function parseArgs(argv: readonly string[]): ParsedCliArgs {
  let root: string | null = null;
  let json = false;
  let browser = false;
  let distDir: string | null = null;
  let shotsDir: string | null = null;
  let help = false;

  const readDirFlag = (token: string, flag: string, index: number): [string, number] | null => {
    if (token !== flag && !token.startsWith(`${flag}=`)) return null;
    const nextIdx = token === flag ? index + 1 : index;
    const value = token === flag ? argv[nextIdx] : token.slice(flag.length + 1);
    if (!value || value.startsWith('--')) throw new Error(`参数 ${flag} 缺少目录路径。`);
    return [path.resolve(process.cwd(), value), nextIdx];
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]!;
    if (token === '-h' || token === '--help') {
      help = true;
      break;
    }
    if (token === '--json') { json = true; continue; }
    if (token === '--browser') { browser = true; continue; }

    const rootArg = readDirFlag(token, '--root', i);
    if (rootArg) { [root, i] = rootArg; continue; }
    const distArg = readDirFlag(token, '--dist-dir', i);
    if (distArg) { [distDir, i] = distArg; continue; }
    const shotsArg = readDirFlag(token, '--shots-dir', i);
    if (shotsArg) { [shotsDir, i] = shotsArg; continue; }

    throw new Error(`未知参数：${token}（使用 --help 查看用法）`);
  }

  return { help, root, json, browser, distDir, shotsDir };
}

const toPosixRelative = (rootDir: string, targetPath: string): string =>
  path.relative(rootDir, targetPath).split(path.sep).join('/');

const normalizeLf = (text: string): string => text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

const errText = (err: unknown): string => (err instanceof Error ? err.message : String(err));

function hashFileNormalizedLf(filePath: string): string {
  const buf = fs.readFileSync(filePath);
  if (buf.includes(0)) return createHash('sha256').update(buf).digest('hex');
  return createHash('sha256').update(normalizeLf(buf.toString('utf8')), 'utf8').digest('hex');
}

function collectFilesRecursive(dir: string, excludeDirs = new Set(['node_modules', '.git', 'dist'])): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  const walk = (current: string) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (!excludeDirs.has(entry.name)) walk(fullPath);
      } else if (entry.isFile()) {
        results.push(fullPath);
      }
    }
  };
  walk(dir);
  return results.sort((a, b) => a.localeCompare(b));
}

function buildLineStarts(source: string): number[] {
  const starts = [0];
  for (let i = 0; i < source.length; i += 1) {
    if (source.charCodeAt(i) === 10) starts.push(i + 1);
  }
  return starts;
}

function indexToLineCol(lineStarts: readonly number[], index: number): { line: number; column: number } {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lineStarts[mid]! <= index) low = mid + 1;
    else high = mid - 1;
  }
  const lineIdx = Math.max(0, high);
  return { line: lineIdx + 1, column: index - lineStarts[lineIdx]! + 1 };
}

function getLineText(source: string, lineStarts: readonly number[], lineNumber: number): string {
  const start = lineStarts[lineNumber - 1] ?? 0;
  const nextStart = lineStarts[lineNumber] ?? source.length;
  return source.slice(start, nextStart).replace(/\r?\n$/, '');
}

interface IssueSink {
  readonly issues: EuAppGuardIssue[];
  add(
    gate: GateId,
    code: string,
    file: string,
    message: string,
    extra?: { severity?: 'error' | 'warning'; line?: number | null; column?: number | null; snippet?: string | null },
  ): void;
  addAt(
    gate: GateId,
    code: string,
    file: string,
    rawSource: string,
    lineStarts: readonly number[],
    offset: number,
    message: string,
  ): void;
  countSince(start: number, errorsOnly?: boolean): number;
}

function createIssueSink(): IssueSink {
  const issues: EuAppGuardIssue[] = [];
  return {
    issues,
    add(gate, code, file, message, extra = {}) {
      issues.push({
        gate,
        code,
        severity: extra.severity ?? 'error',
        file,
        line: extra.line ?? null,
        column: extra.column ?? null,
        message,
        snippet: extra.snippet ?? null,
      });
    },
    addAt(gate, code, file, rawSource, lineStarts, offset, message) {
      const loc = indexToLineCol(lineStarts, offset);
      issues.push({
        gate,
        code,
        severity: 'error',
        file,
        line: loc.line,
        column: loc.column,
        message,
        snippet: getLineText(rawSource, lineStarts, loc.line).trim(),
      });
    },
    countSince(start, errorsOnly = false) {
      const slice = issues.slice(start);
      return errorsOnly ? slice.filter((i) => i.severity === 'error').length : slice.length;
    },
  };
}

/** 词法感知源码预处理：移除注释（保索引对齐），并生成抹除静态文本的 codeOnly 视图 */
function preprocessSource(source: string): { noComments: string; codeOnly: string } {
  const len = source.length;
  const noComments = new Array<string>(len);
  const codeOnly = new Array<string>(len);
  const templateBraceDepths: number[] = [];
  let inTemplateText = false;
  let braceDepth = 0;
  let i = 0;

  const emitBoth = (ch: string) => { noComments[i] = ch; codeOnly[i] = ch; i += 1; };
  const emitMasked = (keepNoComment: boolean) => {
    const ch = source[i]!;
    const mask = ch === '\n' ? '\n' : ' ';
    noComments[i] = keepNoComment ? ch : mask;
    codeOnly[i] = mask;
    i += 1;
  };

  while (i < len) {
    const ch = source[i]!;
    const next = i + 1 < len ? source[i + 1]! : '';

    if (inTemplateText) {
      if (ch === '\\' && i + 1 < len) { emitMasked(true); emitMasked(true); continue; }
      if (ch === '`') { inTemplateText = false; emitBoth(ch); continue; }
      if (ch === '$' && next === '{') {
        templateBraceDepths.push(braceDepth);
        braceDepth += 1;
        inTemplateText = false;
        emitBoth(ch);
        emitBoth(next);
        continue;
      }
      emitMasked(true);
      continue;
    }

    if (ch === '/' && next === '/') {
      const prev = i > 0 ? source[i - 1]! : '';
      const isUrlScheme = prev === ':' && i > 1 && /[a-zA-Z0-9+.-]/.test(source[i - 2]!);
      if (!isUrlScheme && prev !== '\\') {
        while (i < len && source[i] !== '\n') emitMasked(false);
        continue;
      }
    }

    if (ch === '/' && next === '*' && (i === 0 || source[i - 1] !== '\\')) {
      emitMasked(false);
      emitMasked(false);
      while (i < len) {
        if (source[i] === '*' && source[i + 1] === '/') {
          emitMasked(false);
          emitMasked(false);
          break;
        }
        emitMasked(false);
      }
      continue;
    }

    if (ch === '\'' || ch === '"') {
      const quote = ch;
      emitBoth(ch);
      while (i < len) {
        const c = source[i]!;
        if (c === '\\' && i + 1 < len) { emitMasked(true); emitMasked(true); continue; }
        if (c === quote) { emitBoth(c); break; }
        emitMasked(true);
      }
      continue;
    }

    if (ch === '`') { inTemplateText = true; emitBoth(ch); continue; }

    if (ch === '{') {
      braceDepth += 1;
    } else if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
      if (templateBraceDepths.at(-1) === braceDepth) {
        templateBraceDepths.pop();
        inTemplateText = true;
        emitBoth(ch);
        continue;
      }
    }
    emitBoth(ch);
  }

  return { noComments: noComments.join(''), codeOnly: codeOnly.join('') };
}

function extractBalancedBraces(source: string, openBraceIndex: number): string {
  let depth = 0;
  for (let i = openBraceIndex; i < source.length; i += 1) {
    const ch = source[i]!;
    if (ch === '\'' || ch === '"' || ch === '`') {
      const quote = ch;
      for (i += 1; i < source.length && source[i] !== quote; i += 1) {
        if (source[i] === '\\') i += 1;
      }
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}' && --depth === 0) return source.slice(openBraceIndex, i + 1);
  }
  return source.slice(openBraceIndex);
}

function extractModuleImports(noComments: string, codeOnly: string): Array<{ specifier: string; index: number }> {
  const results: Array<{ specifier: string; index: number }> = [];
  const collectQuoted = (re: RegExp, fromEnd = false) => {
    for (const match of codeOnly.matchAll(re)) {
      const quote = match[1]!;
      const len = match[2]!.length;
      const start = fromEnd
        ? match.index! + match[0].length - 1 - len
        : match.index! + match[0].indexOf(quote) + 1;
      if (fromEnd && codeOnly[start - 1] !== quote) continue;
      const specifier = noComments.slice(start, start + len);
      if (specifier) results.push({ specifier, index: start });
    }
  };
  collectQuoted(/\bimport\s+(['"])([^'"\n]*)\1/g);
  collectQuoted(/\b(?:import|export)\s+(?:type\s+)?(?:[^;'"]*?(?:\{[^;]*?\}[^;'"]*?)?)\s+from\s+(['"])([^'"\n]*)\1/g, true);
  collectQuoted(/\b(?:import|require)\s*\(\s*(['"])([^'"\n]*)\1\s*\)/g);
  return results;
}

function runGate1Lock(rootDir: string, sink: IssueSink) {
  const start = sink.issues.length;
  const failLock = (lockFile: string | null, code: string, file: string, message: string) => {
    sink.add('gate1_lock', code, file, message);
    return { ok: false, lockFile, checkedFiles: 0, actualFiles: 0, issueCount: 1, lockedRoots: [] as string[] };
  };

  const lockPath = [
    path.join(rootDir, 'src', 'baseline', 'baseline.lock.json'),
    path.join(rootDir, 'baseline.lock.json'),
  ].find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile()) ?? null;

  if (!lockPath) {
    return failLock(null, 'LOCK_FILE_MISSING', 'baseline.lock.json',
      '缺少锁死区指纹清单 baseline.lock.json（期望位于 src/baseline/baseline.lock.json 或项目根）。');
  }

  const lockRel = toPosixRelative(rootDir, lockPath);
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(fs.readFileSync(lockPath, 'utf8')) as Record<string, unknown>;
  } catch (error) {
    return failLock(lockRel, 'LOCK_FILE_INVALID', lockRel, `baseline.lock.json 解析失败：${errText(error)}`);
  }

  const filesObj = parsed.files;
  if (!filesObj || typeof filesObj !== 'object' || Array.isArray(filesObj)) {
    return failLock(lockRel, 'LOCK_FILE_INVALID', lockRel, 'baseline.lock.json 缺少合法的 files 哈希映射对象。');
  }

  const expectedFiles = new Map<string, string>();
  const inferredRoots = new Set<string>();
  for (const [rawKey, hash] of Object.entries(filesObj as Record<string, unknown>)) {
    const normalized = rawKey.replace(/\\/g, '/').replace(/^\.\//, '');
    const canonical = normalized.startsWith('src/') ? normalized : `src/baseline/${normalized}`;
    expectedFiles.set(canonical, String(hash));
    const segments = canonical.split('/');
    if (segments.length >= 2 && segments[0] === 'src') inferredRoots.add(`src/${segments[1]}`);
  }

  if (typeof parsed.fileCount === 'number' && parsed.fileCount !== expectedFiles.size) {
    sink.add('gate1_lock', 'LOCK_FILE_INVALID', lockRel,
      `baseline.lock.json 声明 fileCount=${parsed.fileCount}，但 files 实际条目数为 ${expectedFiles.size}。`);
  }

  const lockedRoots = [...inferredRoots].sort();
  const actualFiles = new Map<string, string>();
  for (const lockedRoot of lockedRoots) {
    for (const fullPath of collectFilesRecursive(path.join(rootDir, ...lockedRoot.split('/')))) {
      const rel = toPosixRelative(rootDir, fullPath);
      if (rel !== lockRel) actualFiles.set(rel, hashFileNormalizedLf(fullPath));
    }
  }

  for (const relPath of [...new Set([...expectedFiles.keys(), ...actualFiles.keys()])].sort()) {
    const expectedHash = expectedFiles.get(relPath);
    const actualHash = actualFiles.get(relPath);
    if (expectedHash && !actualHash) {
      sink.add('gate1_lock', 'LOCK_MISSING_FILE', relPath, `锁死区文件缺失或被删除：${relPath}`);
    } else if (!expectedHash && actualHash) {
      sink.add('gate1_lock', 'LOCK_UNEXPECTED_FILE', relPath, `检测到未登记的新增锁死区文件：${relPath}`);
    } else if (expectedHash !== actualHash) {
      sink.add('gate1_lock', 'LOCK_HASH_MISMATCH', relPath,
        `锁死区文件被篡改（SHA-256 不匹配）：${relPath}（期望 ${expectedHash!.slice(0, 12)}…，实际 ${actualHash!.slice(0, 12)}…）`);
    }
  }

  const issueCount = sink.countSince(start);
  return {
    ok: issueCount === 0,
    lockFile: lockRel,
    checkedFiles: expectedFiles.size,
    actualFiles: actualFiles.size,
    issueCount,
    lockedRoots,
  };
}

function isDeepLockedImport(
  rootDir: string,
  currentFileAbs: string,
  specifier: string,
  lockedRoots: readonly string[],
): boolean {
  if (!specifier.startsWith('.')) return false;
  const rel = toPosixRelative(rootDir, path.resolve(path.dirname(currentFileAbs), specifier));
  return lockedRoots.some((root) => {
    const isBarrel = rel === root || ['', '.ts', '.tsx', '.js'].some((ext) => rel === `${root}/index${ext}`);
    return !isBarrel && rel.startsWith(`${root}/`);
  });
}

function isHexColorLiteral(noComments: string, lineStarts: readonly number[], match: RegExpExecArray): boolean {
  const hexDigits = match[1]!;
  const hexLen = hexDigits.length;
  if (hexLen !== 3 && hexLen !== 4 && hexLen !== 6 && hexLen !== 8) return false;
  if (hexLen === 6 || hexLen === 8 || /[a-fA-F]/.test(hexDigits)) return true;

  const idx = match.index;
  const beforeChar = idx > 0 ? noComments[idx - 1]! : '';
  const afterChar = idx + match[0].length < noComments.length ? noComments[idx + match[0].length]! : '';
  const isQuote = (c: string) => c === '\'' || c === '"' || c === '`';
  if (isQuote(beforeChar) && isQuote(afterChar)) return true;

  const loc = indexToLineCol(lineStarts, idx);
  const beforeText = getLineText(noComments, lineStarts, loc.line).slice(0, Math.max(0, loc.column - 1));
  if (ISSUE_REF_PREFIX_RE.test(beforeText)) return false;
  const isGrayHex = hexLen === 3 && hexDigits[0] === hexDigits[1] && hexDigits[1] === hexDigits[2];
  return CSS_COLOR_CONTEXT_RE.test(beforeText.slice(-28)) || isGrayHex;
}

function runGate2OpenZone(rootDir: string, lockedRoots: readonly string[], sink: IssueSink) {
  const start = sink.issues.length;
  const openTargets = collectFilesRecursive(path.join(rootDir, 'src')).filter((absPath) => {
    const rel = toPosixRelative(rootDir, absPath);
    const underLock = lockedRoots.some((root) => rel === root || rel.startsWith(`${root}/`));
    return !underLock && rel !== 'src/main.tsx' && rel !== 'src/main.ts';
  });

  let hasRendererIntegration = false;

  for (const absPath of openTargets) {
    const relPath = toPosixRelative(rootDir, absPath);
    if (STYLE_FILE_EXT_RE.test(relPath)) {
      sink.add('gate2_open_zone', 'FORBIDDEN_PAGE_CSS', relPath, `开放区禁止放置样式表文件：${relPath}`);
      continue;
    }
    if (!SOURCE_CODE_EXT_RE.test(relPath)) continue;

    const source = normalizeLf(fs.readFileSync(absPath, 'utf8'));
    const lineStarts = buildLineStarts(source);
    const { noComments, codeOnly } = preprocessSource(source);
    const reportAt = (code: string, offset: number, message: string) =>
      sink.addAt('gate2_open_zone', code, relPath, source, lineStarts, offset, message);

    if (/\b(?:EuAssemblyRenderer|composePageEu3|compileAssemblyToEu3Projection)\b/.test(noComments)) {
      hasRendererIntegration = true;
    }

    for (const { specifier, index } of extractModuleImports(noComments, codeOnly)) {
      if (STYLE_SPECIFIER_RE.test(specifier)) {
        reportAt('FORBIDDEN_PAGE_CSS', index, `开放区禁止导入样式表 "${specifier}"。`);
      }
      if (
        specifier === '@kaiwu' ||
        specifier.startsWith('@kaiwu/') ||
        /^(?:\.\.\/){2,}(?:packages|apps|rust)\//.test(specifier)
      ) {
        reportAt('FORBIDDEN_PRIVATE_IMPORT', index, `导出独立包严禁导入工作区私有包 "${specifier}"（须 0 @kaiwu/* 依赖）。`);
      }
      if (isDeepLockedImport(rootDir, absPath, specifier, lockedRoots)) {
        reportAt('FORBIDDEN_DEEP_IMPORT', index, `禁止深层导入锁死区内部路径 "${specifier}"，请统一从锁死区入口导入。`);
      }
    }

    const patternChecks: ReadonlyArray<{
      readonly target: string;
      readonly re: RegExp;
      readonly code: string;
      readonly format: (hit: string) => string;
    }> = [
      { target: noComments, re: /<style(?:\s|>|\/)/gi, code: 'FORBIDDEN_STYLE_TAG', format: () => '开放区禁止使用 <style> 标签注入自定义样式。' },
      { target: noComments, re: /createElement\s*\(\s*['"]style['"]\s*\)/gi, code: 'FORBIDDEN_STYLE_TAG', format: () => '开放区禁止动态创建 <style> 节点。' },
      { target: noComments, re: COLOR_FN_RE, code: 'FORBIDDEN_HARDCODED_COLOR', format: (hit) => `开放区禁止硬编码颜色函数 "${hit}"。` },
      { target: codeOnly, re: DOM_STYLE_MUTATION_RE, code: 'FORBIDDEN_INLINE_STYLE', format: (hit) => `开放区禁止通过 DOM "${hit}" 动态写入内联视觉样式。` },
    ];
    for (const { target, re, code, format } of patternChecks) {
      for (const m of target.matchAll(re)) reportAt(code, m.index!, format(m[0]));
    }

    HEX_COLOR_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = HEX_COLOR_RE.exec(noComments)) !== null) {
      if (isHexColorLiteral(noComments, lineStarts, match)) {
        reportAt('FORBIDDEN_HARDCODED_COLOR', match.index, `开放区禁止硬编码色值 "${match[0]}"（必须使用基线语义 tone/variant）。`);
      }
    }

    for (const m of codeOnly.matchAll(/(?:^|[\s\n])style\s*=\s*\{/g)) {
      const styleWordOffset = m.index! + m[0].indexOf('style');
      const beforeSlice = codeOnly.slice(Math.max(0, styleWordOffset - 24), styleWordOffset);
      if (/(?:\b(?:const|let|var|type|interface)\s+|\.\s*)$/.test(beforeSlice)) continue;
      const exprText = extractBalancedBraces(noComments, m.index! + m[0].length - 1);
      const matchedProps = [...new Set(
        Array.from(exprText.matchAll(INLINE_VISUAL_PROP_RE), (pm) => pm[1] || pm[2]).filter(Boolean),
      )];
      reportAt(
        'FORBIDDEN_INLINE_STYLE',
        styleWordOffset,
        `开放区禁止内联样式（${matchedProps.length > 0 ? `命中：${matchedProps.join(', ')}` : '禁止 JSX style={...}'}）。`,
      );
    }
  }

  const pkgPath = path.join(rootDir, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      for (const depName of [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})]) {
        if (depName.startsWith('@kaiwu/')) {
          sink.add('gate2_open_zone', 'FORBIDDEN_PRIVATE_IMPORT', 'package.json',
            `导出独立包 package.json 禁止依赖工作区私有包 "${depName}"。`);
        }
      }
    } catch { /* ignore non-JSON package.json handled elsewhere */ }
  }

  const issueCount = sink.countSince(start);
  return { ok: issueCount === 0, scannedFiles: openTargets.length, issueCount, hasRendererIntegration };
}

function runGate3SkinsContract(
  rootDir: string,
  lockedRoots: readonly string[],
  hasRendererIntegration: boolean,
  sink: IssueSink,
) {
  const start = sink.issues.length;
  const cssFiles = lockedRoots.flatMap((lockedRoot) =>
    collectFilesRecursive(path.join(rootDir, ...lockedRoot.split('/'))).filter((f) => f.endsWith('.css')),
  );

  let combinedCss = '';
  for (const file of cssFiles) {
    const rel = toPosixRelative(rootDir, file);
    const raw = fs.readFileSync(file, 'utf8');
    const clean = raw.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
    combinedCss += `\n${clean}`;
    const lineStarts = buildLineStarts(clean);
    for (const match of clean.matchAll(TRANSITION_ALL_RE)) {
      sink.addAt('gate3_skins_contract', 'FORBIDDEN_TRANSITION_ALL', rel, raw, lineStarts, match.index!,
        '锁死基线样式禁止使用 transition: all。');
    }
  }

  if (cssFiles.length > 0) {
    const cssFileList = cssFiles.map((f) => toPosixRelative(rootDir, f)).join(', ');
    const hasRootDefaultTokens = /:root\s*\{[\s\S]*?--kw-bg\s*:/.test(combinedCss);
    for (const skin of KAIWU_FROZEN_SKINS) {
      for (const theme of KAIWU_FROZEN_THEMES) {
        const pairRe = new RegExp(
          `\\[data-skin=["']${skin}["']\\]\\[data-theme=["']${theme}["']\\]|\\[data-theme=["']${theme}["']\\]\\[data-skin=["']${skin}["']\\]`,
        );
        if (!pairRe.test(combinedCss) && !(skin === 'kaiwu-paper' && theme === 'light' && hasRootDefaultTokens)) {
          sink.add('gate3_skins_contract', 'MISSING_FROZEN_SKIN_PAIR', cssFileList,
            `缺少冻结皮肤组合 [data-skin="${skin}"][data-theme="${theme}"] 定义。`);
        }
      }
    }
    for (const token of REQUIRED_SKIN_TOKENS) {
      if (!combinedCss.includes(`${token}:`)) {
        sink.add('gate3_skins_contract', 'MISSING_SKIN_TOKEN', cssFileList, `缺少核心皮肤令牌 ${token}。`);
      }
    }
  }

  if (!hasRendererIntegration) {
    sink.add('gate3_skins_contract', 'MISSING_EU_RENDERER_INTEGRATION', 'src',
      '未在开放区源码中检测到 EuAssemblyRenderer / composePageEu3 接入。', { severity: 'warning' });
  }

  const issueCount = sink.countSince(start, true);
  return { ok: issueCount === 0, checkedCssFiles: cssFiles.length, hasRendererIntegration, issueCount };
}

function runGate5EuAssemblies(rootDir: string, sink: IssueSink) {
  const start = sink.issues.length;
  const assemblyFiles = collectFilesRecursive(rootDir).filter((f) => f.endsWith('.eu3.json'));
  const validDocs: EuAssemblyDocument[] = [];

  for (const filePath of assemblyFiles) {
    const rel = toPosixRelative(rootDir, filePath);
    let doc: EuAssemblyDocument;
    try {
      doc = JSON.parse(fs.readFileSync(filePath, 'utf8')) as EuAssemblyDocument;
    } catch (error) {
      sink.add('gate5_eu_assembly', 'INVALID_ASSEMBLY_JSON', rel, `装配单 JSON 解析失败：${errText(error)}`);
      continue;
    }

    const report = verifyEuAssembly(doc);
    const projValidation = validateEu3Projection(compileAssemblyToEu3Projection(doc));
    if (!report.ok) {
      for (const issue of report.issues) {
        sink.add('gate5_eu_assembly', issue.code, rel, `[${issue.attribution}/${issue.epistemicStatus}] ${issue.message}`, {
          severity: issue.severity,
          snippet: issue.suggestion,
        });
      }
    }
    if (!projValidation.ok) {
      for (const issue of projValidation.issues) {
        sink.add('gate5_eu_assembly', issue.code, rel, `Eu3Projection 校验失败：${issue.message}`);
      }
    }

    let ok = report.ok && projValidation.ok;
    if (ok) {
      try {
        compileAssemblyToContractGraph(doc, { strictVerify: true });
      } catch (err) {
        ok = false;
        sink.add('gate5_eu_assembly', 'CONTRACT_BRIDGE_FAILED', rel, `EUContractGraph 桥接失败：${errText(err)}`);
      }
    }
    if (ok) validDocs.push(doc);
  }

  const issueCount = sink.countSince(start);
  return {
    ok: issueCount === 0,
    scannedAssemblies: assemblyFiles.length,
    passedAssemblies: validDocs.length,
    issueCount,
    validDocs,
  };
}

async function runGate4BrowserWithVerifier(
  rootDir: string,
  validDocs: readonly EuAssemblyDocument[],
  options: EuAppGuardOptions,
  sink: IssueSink,
) {
  const start = sink.issues.length;
  const artifactDir = options.distDir ?? path.join(rootDir, 'dist');
  const artifactRel = toPosixRelative(rootDir, artifactDir);

  if (!fs.existsSync(artifactDir) || !fs.statSync(artifactDir).isDirectory()) {
    sink.add('gate4_browser', 'DIST_DIR_MISSING', artifactRel,
      `未找到浏览器验收产物目录：${artifactDir}（请先构建或通过 --dist-dir 指定）`);
    return { ok: false, executed: false, artifactDir, issueCount: 1 };
  }

  const primaryDoc = validDocs[0];
  if (!primaryDoc) {
    sink.add('gate4_browser', 'NO_VALID_ASSEMBLY_FOR_BROWSER', '.', '未找到通过 Gate 5 的 .eu3.json 装配单，无法构建真机证伪契约。');
    return { ok: false, executed: false, artifactDir, issueCount: 1 };
  }

  const { createVerifierRunner } = await import('../packages/verifier/src/index.js');
  const contract = compileAssemblyToContractGraph(primaryDoc, { strictVerify: true });
  const { hashArtifactDirectory } = await import('../packages/mcp-server/src/runtime.js');
  const artifactHash = await hashArtifactDirectory(artifactDir);
  const observation = await createVerifierRunner().runIsolated({
    contract,
    artifactDir,
    sourceDir: path.join(rootDir, 'src'),
    artifactHash,
    ...(options.shotsDir ? { shotsDir: options.shotsDir } : {}),
  });

  const reportBrowser = (code: string, message: string, snippet: string | null = null) =>
    sink.add('gate4_browser', code, artifactRel, message, { snippet });

  if (observation.consoleErrors.length > 0) {
    reportBrowser('BROWSER_RUNTIME_ERROR', `浏览器运行期报错：consoleErrors=${observation.consoleErrors.length}`,
      observation.consoleErrors[0] ?? null);
  }
  for (const vp of observation.viewports) {
    if (vp.horizontalOverflowPx > 0) {
      reportBrowser('BROWSER_HORIZONTAL_OVERFLOW', `视口 ${vp.viewport} 出现横向溢出：${vp.horizontalOverflowPx}px`);
    }
    if (vp.duplicateEuIds.length > 0) {
      reportBrowser('BROWSER_DUPLICATE_EU_IDS', `视口 ${vp.viewport} 存在重复 data-eu-id：${vp.duplicateEuIds.join(', ')}`);
    }
  }
  for (const comp of observation.visualComposition ?? []) {
    if (comp.headerHeight > 0 && (comp.headerHeight < 47 || comp.headerHeight > 49)) {
      reportBrowser('BROWSER_HEADER_HEIGHT_DRIFT', `视口 ${comp.viewport} 顶栏高度漂移为 ${comp.headerHeight}px（要求 48±1px）`);
    }
  }
  for (const cv of observation.visualContrast?.violations ?? []) {
    reportBrowser('BROWSER_CONTRAST_VIOLATION',
      `元素 ${cv.euId}（"${cv.textPreview}"）对比度 ${cv.ratio.toFixed(2)}:1 低于门槛 ${cv.required}:1`,
      `${cv.foreground} on ${cv.background}`);
  }

  const issueCount = sink.countSince(start);
  return { ok: issueCount === 0, executed: true, artifactDir, issueCount };
}

export async function runCheckEuApp(options: EuAppGuardOptions): Promise<EuAppGuardReport> {
  const rootDir = path.resolve(options.root);
  if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
    throw new Error(`指定的 --root 目录不存在：${rootDir}`);
  }

  const sink = createIssueSink();
  const gate1 = runGate1Lock(rootDir, sink);
  const gate2 = runGate2OpenZone(rootDir, gate1.lockedRoots, sink);
  const gate3 = runGate3SkinsContract(rootDir, gate1.lockedRoots, gate2.hasRendererIntegration, sink);
  const gate5 = runGate5EuAssemblies(rootDir, sink);
  const gate4 = options.browser ? await runGate4BrowserWithVerifier(rootDir, gate5.validDocs, options, sink) : undefined;

  return {
    ok: gate1.ok && gate2.ok && gate3.ok && gate5.ok && (gate4 ? gate4.ok : true),
    root: rootDir,
    gates: {
      gate1_lock: {
        ok: gate1.ok, lockFile: gate1.lockFile, checkedFiles: gate1.checkedFiles,
        actualFiles: gate1.actualFiles, issueCount: gate1.issueCount,
      },
      gate2_open_zone: { ok: gate2.ok, scannedFiles: gate2.scannedFiles, issueCount: gate2.issueCount },
      gate3_skins_contract: {
        ok: gate3.ok, checkedCssFiles: gate3.checkedCssFiles,
        hasRendererIntegration: gate3.hasRendererIntegration, issueCount: gate3.issueCount,
      },
      gate5_eu_assembly: {
        ok: gate5.ok, scannedAssemblies: gate5.scannedAssemblies,
        passedAssemblies: gate5.passedAssemblies, issueCount: gate5.issueCount,
      },
      ...(gate4 ? { gate4_browser: gate4 } : {}),
    },
    issues: sink.issues,
  };
}

function formatText(report: EuAppGuardReport): string {
  const badge = (ok: boolean) => (ok ? 'PASS' : 'FAIL');
  const { gate1_lock: g1, gate2_open_zone: g2, gate3_skins_contract: g3, gate5_eu_assembly: g5, gate4_browser: g4 } = report.gates;
  const lines = [
    `=== 开物 v3.7 独立 EU 应用包看门狗 (${report.root}) ===`,
    `[${badge(g1.ok)}] Gate 1 锁哈希: ${g1.checkedFiles} 锁文件 / 实测 ${g1.actualFiles}`,
    `[${badge(g2.ok)}] Gate 2 开放区 0 污染: 扫描 ${g2.scannedFiles} 文件 / 违规 ${g2.issueCount}`,
    `[${badge(g3.ok)}] Gate 3 冻结皮肤与契约: 扫描 ${g3.checkedCssFiles} CSS / 违规 ${g3.issueCount}`,
    `[${badge(g5.ok)}] Gate 5 唯一内核 EU 装配联检: ${g5.passedAssemblies}/${g5.scannedAssemblies} 通过`,
    ...(g4 ? [`[${badge(g4.ok)}] Gate 4 真机证伪 (@kaiwu/verifier): 违规 ${g4.issueCount}`] : []),
  ];
  if (report.issues.length > 0) {
    lines.push('', ...report.issues.map((issue) => {
      const loc = issue.line ? `:${issue.line}:${issue.column ?? 1}` : '';
      return `  * [${issue.severity.toUpperCase()}][${issue.gate}/${issue.code}] ${issue.file}${loc} — ${issue.message}`;
    }));
  }
  lines.push('', `结论: ${badge(report.ok)}`);
  return lines.join('\n');
}

async function runGoldenWorkspaceSelfCheck(jsonOutput: boolean): Promise<boolean> {
  const goldenDir = path.join(REPO_ROOT, 'tests', 'fixtures', 'eu3-assemblies');
  const fixtures = collectFilesRecursive(goldenDir).filter((f) => f.endsWith('.eu3.json'));
  if (fixtures.length === 0) throw new Error(`未找到 Golden EU 装配单夹具：${goldenDir}`);

  const { compileEuAssemblyProject } = await import('../packages/compiler/src/index.js');
  const scratchBase = fs.mkdtempSync(path.join(os.tmpdir(), 'kaiwu-check-eu-app-'));
  try {
    const reports: Array<{ fixture: string; report: EuAppGuardReport }> = [];
    for (const fixturePath of fixtures) {
      const name = path.basename(fixturePath, '.eu3.json');
      const doc = JSON.parse(fs.readFileSync(fixturePath, 'utf8')) as EuAssemblyDocument;
      const compiled = await compileEuAssemblyProject(doc, { target: 'react-source' });
      const appDir = path.join(scratchBase, name);
      for (const file of compiled.reactSource!.files) {
        const dest = path.join(appDir, ...file.path.split('/'));
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, file.content, 'utf8');
      }
      reports.push({ fixture: name, report: await runCheckEuApp({ root: appDir }) });
    }
    const allOk = reports.every(({ report }) => report.ok);
    if (jsonOutput) {
      console.log(JSON.stringify({ ok: allOk, checkedFixtures: reports.length, reports }, null, 2));
    } else {
      for (const { fixture, report } of reports) {
        console.log(`[${report.ok ? 'PASS' : 'FAIL'}] Golden EU 应用导出联检 (${fixture}): 锁文件 ${report.gates.gate1_lock.checkedFiles} / 开放区 ${report.gates.gate2_open_zone.scannedFiles} / 违规 ${report.issues.length}`);
        if (!report.ok) console.log(formatText(report));
      }
    }
    return allOk;
  } finally {
    fs.rmSync(scratchBase, { recursive: true, force: true });
  }
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  try {
    const parsed = parseArgs(process.argv.slice(2));
    if (parsed.help) {
      printHelp();
    } else if (parsed.root === null) {
      if (!(await runGoldenWorkspaceSelfCheck(parsed.json))) process.exitCode = 1;
    } else {
      const report = await runCheckEuApp({ ...parsed, root: parsed.root });
      console.log(parsed.json ? JSON.stringify(report, null, 2) : formatText(report));
      if (!report.ok) process.exitCode = 1;
    }
  } catch (error) {
    console.error(errText(error));
    process.exitCode = 1;
  }
}
