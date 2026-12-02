export * from './runtime.js';

import { getComponentManifest } from './runtime.js';

const COMPONENT_SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.css']);

function extractInternalImports(source: string): string[] {
  const matches = new Set<string>();
  const regex = /(?:from|import)\s+['"][^'"]*?internal\/([a-zA-Z0-9_-]+)(?:\.(?:js|ts))?['"]/g;
  for (const match of source.matchAll(regex)) {
    if (match[1]) matches.add(match[1]);
  }
  return Array.from(matches).sort();
}

export async function getComponentSourceFiles(
  idOrSlug: string,
): Promise<Array<{ path: string; content: string }>> {
  const manifest = getComponentManifest(idOrSlug);
  if (!manifest) {
    throw new Error(`Unknown registry component: ${idOrSlug}`);
  }

  const [{ readdir, readFile }, path, url] = await Promise.all([
    import('node:fs/promises'),
    import('node:path'),
    import('node:url'),
  ]);

  const srcDir = path.dirname(url.fileURLToPath(import.meta.url));
  const compDir = path.join(srcDir, 'components', manifest.slug);
  const sharedDir = path.join(srcDir, 'shared');
  const internalDir = path.join(srcDir, 'internal');

  const fileMap = new Map<string, string>();

  async function collectDir(absDir: string, relPrefix: string): Promise<void> {
    const entries = await readdir(absDir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const absPath = path.join(absDir, entry.name);
      const relPath = `${relPrefix}/${entry.name}`;
      if (entry.isDirectory()) {
        await collectDir(absPath, relPath);
      } else if (entry.isFile() && COMPONENT_SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
        fileMap.set(relPath, await readFile(absPath, 'utf8'));
      }
    }
  }

  await collectDir(compDir, `components/${manifest.slug}`);

  const hooksContent = await readFile(path.join(sharedDir, 'hooks.ts'), 'utf8');
  fileMap.set('shared/hooks.ts', hooksContent);

  const combinedComponentSources = Array.from(fileMap.values()).join('\n');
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

    // Check for sibling relative imports inside internal/ modules.
    for (const siblingMatch of content.matchAll(/(?:from|import)\s+['"]\.\/([a-zA-Z0-9_-]+)(?:\.(?:js|ts))?['"]/g)) {
      if (siblingMatch[1] && !visitedInternal.has(siblingMatch[1])) {
        pendingInternal.push(siblingMatch[1]);
      }
    }
  }

  return Array.from(fileMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([filePath, content]) => ({ path: filePath, content }));
}
