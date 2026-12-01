import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { RecipeId } from '@kaiwu/core-contracts';
import {
  generateRecipeCss,
  getComponentManifest,
  getComponentSourceFiles,
} from '@kaiwu/registry';

export interface InstallComponentsInput {
  componentIds: string[];
  recipeId: RecipeId;
  outDir?: string;
}

export interface InstallComponentsOutput {
  files: Array<{ path: string; content: string }>;
  npmDependencies: string[];
}

function toPascalCase(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join('');
}

function assertSafeRelativePath(baseDir: string, relPath: string): string {
  const normalized = relPath.replace(/\\/g, '/');
  if (normalized.startsWith('/') || normalized.includes('..')) {
    throw new Error(`Unsafe relative output path: ${relPath}`);
  }
  const abs = path.resolve(baseDir, normalized);
  const rel = path.relative(path.resolve(baseDir), abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Path escapes outDir boundary: ${relPath}`);
  }
  return abs;
}

export async function installComponents(
  input: InstallComponentsInput,
): Promise<InstallComponentsOutput> {
  const resolvedIds: string[] = [];
  const visited = new Set<string>();

  const visit = (idOrSlug: string) => {
    const manifest = getComponentManifest(idOrSlug);
    if (!manifest) {
      throw new Error(`Component not found in @kaiwu/registry: ${idOrSlug}`);
    }
    if (visited.has(manifest.id)) return;
    visited.add(manifest.id);
    for (const depId of manifest.registryDependencies) {
      visit(depId);
    }
    resolvedIds.push(manifest.id);
  };

  for (const idOrSlug of input.componentIds) {
    visit(idOrSlug);
  }

  const fileMap = new Map<string, string>();
  const npmDepSet = new Set<string>(['react', 'react-dom']);
  const barrelExports: string[] = [];

  for (const id of resolvedIds) {
    const manifest = getComponentManifest(id)!;
    for (const dep of manifest.dependencies) {
      npmDepSet.add(dep);
    }
    const sourceFiles = await getComponentSourceFiles(manifest.id);
    for (const file of sourceFiles) {
      if (!fileMap.has(file.path)) {
        fileMap.set(file.path, file.content);
      }
    }
    const compName = toPascalCase(manifest.slug);
    barrelExports.push(
      `export { ${compName} } from './${manifest.slug}/index.js';`,
    );
  }

  const defaultMode = input.recipeId === 'tactile-editorial' ? 'dark' : 'light';
  fileMap.set('styles/kaiwu-tokens.css', generateRecipeCss(input.recipeId, defaultMode));
  fileMap.set('components/index.ts', barrelExports.sort().join('\n') + '\n');

  const files = Array.from(fileMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([filePath, content]) => ({ path: filePath, content }));

  if (input.outDir) {
    const resolvedOutDir = path.resolve(input.outDir);
    await mkdir(resolvedOutDir, { recursive: true });
    for (const file of files) {
      const targetPath = assertSafeRelativePath(resolvedOutDir, file.path);
      await mkdir(path.dirname(targetPath), { recursive: true });
      await writeFile(targetPath, file.content, 'utf8');
    }
  }

  return {
    files,
    npmDependencies: Array.from(npmDepSet).sort(),
  };
}
