import { renderFrozenSkinsCss } from '@kaiwu/theme-engine';

export interface Eu3BaselineSourceFile {
  readonly path: string;
  readonly content: string;
}

const COLLECT_EXTENSIONS = new Set(['.ts', '.tsx', '.css']);
const ORBIT_SOURCE = 'eu3-baseline/shared/OrbitProgressGraphic.tsx';
const EU3_KERNEL_SEEDS = [
  'types.ts',
  'validator.ts',
  'archetypes.ts',
  'assembly-schema.ts',
  'joint-verifier.ts',
] as const;

function toRelativeImport(
  posixRelative: (from: string, to: string) => string,
  posixDirname: (p: string) => string,
  fromFile: string,
  targetFile: string,
): string {
  const jsTarget = targetFile.replace(/\.tsx?$/, '.js');
  const rel = posixRelative(posixDirname(fromFile), jsTarget);
  return rel.startsWith('.') ? rel : `./${rel}`;
}

function rewriteWorkspaceImports(
  filePath: string,
  content: string,
  posixRelative: (from: string, to: string) => string,
  posixDirname: (p: string) => string,
): string {
  return content
    .replace(
      /((?:from|import)\s+['"])(?:\.\.\/)+shared\/OrbitProgressGraphic\.js(['"])/g,
      (_full, prefix: string, quote: string) =>
        `${prefix}${toRelativeImport(posixRelative, posixDirname, filePath, ORBIT_SOURCE)}${quote}`,
    )
    .replace(
      /((?:from|import)\s+['"])@kaiwu\/theme-engine(?:\/[^'"]*)?(['"])/g,
      (_full, prefix: string, quote: string) =>
        `${prefix}${toRelativeImport(posixRelative, posixDirname, filePath, 'engines/theme-engine.ts')}${quote}`,
    )
    .replace(
      /((?:from|import)\s+['"])@kaiwu\/core-contracts\/eu3(['"])/g,
      (_full, prefix: string, quote: string) =>
        `${prefix}${toRelativeImport(posixRelative, posixDirname, filePath, 'eu3/index.ts')}${quote}`,
    );
}

function rewriteEu3KernelImports(content: string): string {
  return content
    .replace(/(['"])\.\.\/hash\.js\1/g, '$1./hash.js$1')
    .replace(/(['"])\.\.\/eu-level\.js\1/g, '$1./eu-level.js$1');
}

function stripNodeOnlyExportsFromBarrel(content: string): string {
  return content.replace(
    /\/\*\s*NODE_ONLY_BUNDLE_START\s*\*\/[\s\S]*?\/\*\s*NODE_ONLY_BUNDLE_END\s*\*\//g,
    '',
  );
}

/**
 * 收集供 @kaiwu/compiler 轨道 A（独立零 @kaiwu/* React 源码包）与轨道 B（离线单文件 HTML）
 * 使用的完整自包含源文件映射。所有返回文件严格保证 0 `@kaiwu/*` 导入与 0 `node:*` 导入。
 */
export async function collectEu3BaselineSourceFiles(): Promise<Eu3BaselineSourceFile[]> {
  const [{ readdir, readFile }, path, url] = await Promise.all([
    import('node:fs/promises'),
    import('node:path'),
    import('node:url'),
  ]);

  const baselineDir = path.dirname(url.fileURLToPath(import.meta.url));
  const packagesDir = path.resolve(baselineDir, '../../..');
  const coreContractsSrcDir = path.join(packagesDir, 'core-contracts', 'src');
  const coreEu3Dir = path.join(coreContractsSrcDir, 'eu3');
  const fileMap = new Map<string, string>();

  async function collectBaselineDir(absDir: string, relPrefix: string): Promise<void> {
    const entries = (await readdir(absDir, { withFileTypes: true })).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    for (const entry of entries) {
      const absPath = path.join(absDir, entry.name);
      const relPath = `${relPrefix}/${entry.name}`;
      if (entry.isDirectory()) {
        await collectBaselineDir(absPath, relPath);
      } else if (
        entry.isFile() &&
        relPath !== 'eu3-baseline/source-bundle.ts' &&
        COLLECT_EXTENSIONS.has(path.extname(entry.name))
      ) {
        let content = await readFile(absPath, 'utf8');
        if (relPath === 'eu3-baseline/index.ts') {
          content = stripNodeOnlyExportsFromBarrel(content);
        }
        if (relPath.endsWith('.ts') || relPath.endsWith('.tsx')) {
          content = rewriteWorkspaceImports(relPath, content, path.posix.relative, path.posix.dirname);
        }
        fileMap.set(relPath, content);
      }
    }
  }

  const [, themeEngineContent, cryptoBrowserSrc, hashSrc, euLevelSrc, orbitSrc] = await Promise.all([
    collectBaselineDir(baselineDir, 'eu3-baseline'),
    readFile(path.join(packagesDir, 'theme-engine', 'src', 'index.ts'), 'utf8'),
    readFile(path.join(coreContractsSrcDir, 'crypto-browser.ts'), 'utf8'),
    readFile(path.join(coreContractsSrcDir, 'hash.ts'), 'utf8'),
    readFile(path.join(coreContractsSrcDir, 'eu-level.ts'), 'utf8'),
    readFile(path.join(baselineDir, '..', 'shared', 'OrbitProgressGraphic.tsx'), 'utf8'),
  ]);

  // Ship the shared graphic inside the existing baseline lock, without the dock demo or its CSS.
  fileMap.set(ORBIT_SOURCE, orbitSrc);
  fileMap.set('eu3-baseline/tokens.css', `${renderFrozenSkinsCss()}\n`);
  fileMap.set('engines/theme-engine.ts', themeEngineContent);

  const rawPatternMatch = euLevelSrc.match(/export\s+const\s+RAW_EU_ID_NAME_PATTERN\s*=\s*[^;]+;/);
  fileMap.set('eu3/crypto-browser.ts', cryptoBrowserSrc);
  fileMap.set('eu3/hash.ts', hashSrc.replace(/(['"])#platform-crypto\1/g, '$1./crypto-browser.js$1'));
  fileMap.set(
    'eu3/eu-level.ts',
    [
      '// Standalone EU raw-identifier guard extracted from @kaiwu/core-contracts.',
      rawPatternMatch
        ? rawPatternMatch[0]
        : 'export const RAW_EU_ID_NAME_PATTERN = /\\beu_L\\d+_[a-zA-Z0-9_]+/;',
      '',
    ].join('\n'),
  );

  // 从核心种子沿同目录相对导入自动收集零依赖 EU 3.0 内核闭包
  const queue: string[] = [...EU3_KERNEL_SEEDS];
  const visitedKernelFiles = new Set<string>();
  while (queue.length > 0) {
    const filename = queue.shift()!;
    if (visitedKernelFiles.has(filename)) continue;
    visitedKernelFiles.add(filename);

    const rewritten = rewriteEu3KernelImports(
      await readFile(path.join(coreEu3Dir, filename), 'utf8'),
    );
    fileMap.set(`eu3/${filename}`, rewritten);

    for (const match of rewritten.matchAll(/(?:from|import)\s+['"]\.\/([^'"]+)\.js['"]/g)) {
      const depFile = `${match[1]!}.ts`;
      if (depFile !== 'hash.ts' && depFile !== 'eu-level.ts' && depFile !== 'crypto-browser.ts') {
        queue.push(depFile);
      }
    }
  }

  fileMap.set(
    'eu3/index.ts',
    [
      "export * from './hash.js';",
      "export * from './eu-level.js';",
      ...EU3_KERNEL_SEEDS.map((name) => `export * from './${name.replace(/\.ts$/, '.js')}';`),
      '',
    ].join('\n'),
  );

  return Array.from(fileMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([filePath, content]) => ({ path: filePath, content }));
}
