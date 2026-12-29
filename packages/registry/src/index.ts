export * from './runtime.js';
export { WHOLE_WORKS, WholeWorkSchema, readWholeWork, searchWholeWorks, wholeWorkSummary, type WholeWork } from './whole-works.js';

import { getComponentManifest } from './runtime.js';

const COMPONENT_SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.css']);

const ENGINE_PACKAGE_TARGETS: Readonly<Record<string, { relFile: string; sourceSubpath: string }>> = {
  '@kaiwu/theme-engine': {
    relFile: 'engines/theme-engine.ts',
    sourceSubpath: '../../theme-engine/src/index.ts',
  },
  '@kaiwu/layout-engine': {
    relFile: 'engines/layout-engine.ts',
    sourceSubpath: '../../layout-engine/src/index.ts',
  },
};

const SEMANTIC_PAYLOAD_TYPE_TARGET = {
  relFile: 'lib/semantic-content-payload.ts',
  sourceSubpath: '../../core-contracts/src/semantic-content-payload.ts',
};
const SEMANTIC_TYPE_IMPORT_REGEX =
  /(^[ \t]*import\s+(?:type\s+\{\s*|\{\s*type\s+)SemanticContentPayload(?:\s+as\s+[\w$]+)?\s*,?\s*\}\s+from\s*)(['"])@kaiwu\/core-contracts\2/gm;

function extractInternalImports(source: string): string[] {
  const matches = new Set<string>();
  const regex = /(?:from|import)\s+['"][^'"]*?internal\/([a-zA-Z0-9_-]+)(?:\.(?:js|ts))?['"]/g;
  for (const match of source.matchAll(regex)) {
    if (match[1]) matches.add(match[1]);
  }
  return Array.from(matches).sort();
}

function extractSiblingComponentImports(source: string): string[] {
  const slugs = new Set<string>();
  const regex = /(?:from|import)\s+['"]\.\.\/([a-z0-9-]+)(?:\/[^'"]*)?['"]/g;
  for (const match of source.matchAll(regex)) {
    const candidate = match[1];
    if (candidate && getComponentManifest(candidate)) {
      slugs.add(candidate);
    }
  }
  return Array.from(slugs).sort();
}

function detectReferencedEngines(source: string): string[] {
  const engines = new Set<string>();
  const regex = /(?:from|import)\s+['"](@kaiwu\/(?:theme-engine|layout-engine))['"]/g;
  for (const match of source.matchAll(regex)) {
    if (match[1]) engines.add(match[1]);
  }
  return Array.from(engines).sort();
}

function rewriteEngineImports(
  filePath: string,
  content: string,
  posixRelative: (from: string, to: string) => string,
  posixDirname: (p: string) => string,
): string {
  const fromDir = posixDirname(filePath);
  return content.replace(
    /((?:from|import)\s+['"])(@kaiwu\/(?:theme-engine|layout-engine))(['"])/g,
    (_full, prefix: string, pkgName: string, quote: string) => {
      const target = ENGINE_PACKAGE_TARGETS[pkgName];
      if (!target) return _full;
      const jsTarget = target.relFile.replace(/\.ts$/, '.js');
      let rel = posixRelative(fromDir, jsTarget);
      if (!rel.startsWith('.')) {
        rel = `./${rel}`;
      }
      return `${prefix}${rel}${quote}`;
    },
  );
}

export async function getComponentSourceFiles(
  idOrSlug: string,
): Promise<Array<{ path: string; content: string }>> {
  const rootManifest = getComponentManifest(idOrSlug);
  if (!rootManifest) {
    throw new Error(`Unknown registry component: ${idOrSlug}`);
  }

  const [{ readdir, readFile }, path, url] = await Promise.all([
    import('node:fs/promises'),
    import('node:path'),
    import('node:url'),
  ]);

  const srcDir = path.dirname(url.fileURLToPath(import.meta.url));
  const sharedDir = path.join(srcDir, 'shared');
  const internalDir = path.join(srcDir, 'internal');

  const fileMap = new Map<string, string>();
  const visitedSlugs = new Set<string>();
  const pendingSlugs: string[] = [rootManifest.slug];

  async function collectDir(absDir: string, relPrefix: string): Promise<string[]> {
    const collectedContents: string[] = [];
    const entries = await readdir(absDir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const absPath = path.join(absDir, entry.name);
      const relPath = `${relPrefix}/${entry.name}`;
      if (entry.isDirectory()) {
        const nested = await collectDir(absPath, relPath);
        collectedContents.push(...nested);
      } else if (entry.isFile() && COMPONENT_SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
        if (entry.name === 'manifest.ts' && rootManifest?.sourceWorkId) continue;
        const content = await readFile(absPath, 'utf8');
        fileMap.set(relPath, content);
        collectedContents.push(content);
      }
    }
    return collectedContents;
  }

  // Recursively collect root component + registryDependencies + relative sibling component imports.
  while (pendingSlugs.length > 0) {
    const slug = pendingSlugs.shift()!;
    if (visitedSlugs.has(slug)) continue;
    visitedSlugs.add(slug);

    const compManifest = getComponentManifest(slug);
    const compDir = path.join(srcDir, 'components', slug);
    const collected = await collectDir(compDir, `components/${slug}`);

    if (compManifest) {
      for (const depId of compManifest.registryDependencies) {
        const depManifest = getComponentManifest(depId);
        if (depManifest && !visitedSlugs.has(depManifest.slug)) {
          pendingSlugs.push(depManifest.slug);
        }
      }
    }

    for (const content of collected) {
      for (const siblingSlug of extractSiblingComponentImports(content)) {
        if (!visitedSlugs.has(siblingSlug)) {
          pendingSlugs.push(siblingSlug);
        }
      }
    }
  }

  const hooksContent = await readFile(path.join(sharedDir, 'hooks.ts'), 'utf8');
  fileMap.set('shared/hooks.ts', hooksContent);

  const combinedComponentSources = Array.from(fileMap.values()).join('\n');
  if (combinedComponentSources.includes('shared/WorkSurface.js')) {
    fileMap.set('shared/WorkSurface.tsx', await readFile(path.join(sharedDir, 'WorkSurface.tsx'), 'utf8'));
  }
  if (combinedComponentSources.includes('shared/OrbitProgressGraphic.js')) {
    fileMap.set('shared/OrbitProgressGraphic.tsx', await readFile(path.join(sharedDir, 'OrbitProgressGraphic.tsx'), 'utf8'));
  }
  if (combinedComponentSources.includes('webgl-singleton')) {
    const webglContent = await readFile(path.join(sharedDir, 'webgl-singleton.ts'), 'utf8');
    fileMap.set('shared/webgl-singleton.ts', webglContent);
  }

  // Recursively collect any referenced pure-TS internal engine modules.
  const pendingInternal = extractInternalImports(combinedComponentSources);
  const visitedInternal = new Set<string>();
  while (pendingInternal.length > 0) {
    const moduleName = pendingInternal.shift()!;
    if (visitedInternal.has(moduleName)) continue;
    visitedInternal.add(moduleName);
    const absInternal = path.join(internalDir, `${moduleName}.ts`);
    const content = await readFile(absInternal, 'utf8');
    fileMap.set(`internal/${moduleName}.ts`, content);

    for (const siblingMatch of content.matchAll(
      /(?:from|import)\s+['"]\.\/([a-zA-Z0-9_-]+)(?:\.(?:js|ts))?['"]/g,
    )) {
      if (siblingMatch[1] && !visitedInternal.has(siblingMatch[1])) {
        pendingInternal.push(siblingMatch[1]);
      }
    }
  }

  // Detect workspace engine imports across all collected files and inline them into engines/*.ts.
  const allCollectedSources = Array.from(fileMap.values()).join('\n');
  const referencedEngines = detectReferencedEngines(allCollectedSources);
  for (const pkgName of referencedEngines) {
    const target = ENGINE_PACKAGE_TARGETS[pkgName];
    if (!target) continue;
    const engineAbsPath = path.resolve(srcDir, target.sourceSubpath);
    const engineContent = await readFile(engineAbsPath, 'utf8');
    fileMap.set(target.relFile, engineContent);
  }

  // Rewrite @kaiwu/theme-engine and @kaiwu/layout-engine imports to exact POSIX relative paths.
  if (referencedEngines.length > 0) {
    for (const [filePath, content] of Array.from(fileMap.entries())) {
      if (!filePath.endsWith('.ts') && !filePath.endsWith('.tsx')) continue;
      if (filePath.startsWith('engines/')) continue;
      const rewritten = rewriteEngineImports(
        filePath,
        content,
        path.posix.relative,
        path.posix.dirname,
      );
      fileMap.set(filePath, rewritten);
    }
  }

  // Inline SemanticContentPayload type-only imports so installed component sources have zero @kaiwu/* imports.
  let usesSemanticPayloadType = false;
  for (const [filePath, content] of Array.from(fileMap.entries())) {
    if (!filePath.endsWith('.ts') && !filePath.endsWith('.tsx')) continue;
    if (filePath.endsWith('/manifest.ts')) continue;
    const rewritten = content.replace(
      SEMANTIC_TYPE_IMPORT_REGEX,
      (_full, prefix: string, quote: string) => {
        usesSemanticPayloadType = true;
        const jsTarget = SEMANTIC_PAYLOAD_TYPE_TARGET.relFile.replace(/\.ts$/, '.js');
        let rel = path.posix.relative(path.posix.dirname(filePath), jsTarget);
        if (!rel.startsWith('.')) {
          rel = `./${rel}`;
        }
        return `${prefix}${quote}${rel}${quote}`;
      },
    );
    if (rewritten !== content) {
      fileMap.set(filePath, rewritten);
    }
  }
  if (usesSemanticPayloadType) {
    const payloadAbsPath = path.resolve(srcDir, SEMANTIC_PAYLOAD_TYPE_TARGET.sourceSubpath);
    const payloadContent = await readFile(payloadAbsPath, 'utf8');
    fileMap.set(SEMANTIC_PAYLOAD_TYPE_TARGET.relFile, payloadContent);
  }

  return Array.from(fileMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([filePath, content]) => ({ path: filePath, content }));
}
