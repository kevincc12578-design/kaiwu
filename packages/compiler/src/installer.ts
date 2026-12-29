import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ComponentManifest, ParamValue, RecipeId } from '@kaiwu/core-contracts';
import { validWorkControls } from './component-contract.js';
import {
  generateRecipeCss,
  getComponentManifest,
  getComponentSourceFiles,
} from '@kaiwu/registry';

export interface InstallComponentsInput {
  componentIds: string[];
  recipeId: RecipeId;
  paramOverrides?: Record<string, ParamValue>;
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

function safeRelativePath(relPath: string): string {
  const normalized = relPath.replace(/\\/g, '/');
  if (/[:\0]/.test(normalized) || normalized.includes('..') || normalized.split('/').some((part) => !part || part === '.')) {
    throw new Error(`Unsafe relative output path: ${relPath}`);
  }
  return normalized;
}

export function resolveComponentManifests(componentIds: readonly string[]): ComponentManifest[] {
  const resolved: ComponentManifest[] = [];
  const visited = new Set<string>();

  const visit = (idOrSlug: string) => {
    const manifest = getComponentManifest(idOrSlug);
    if (!manifest) {
      throw new Error(`Component not found in @kaiwu/registry: ${idOrSlug}`);
    }
    if (visited.has(manifest.id)) return;
    visited.add(manifest.id);
    for (const depId of manifest.registryDependencies) visit(depId);
    resolved.push(manifest);
  };

  for (const idOrSlug of componentIds) visit(idOrSlug);
  return resolved;
}

export async function installComponents(
  input: InstallComponentsInput,
): Promise<InstallComponentsOutput> {
  const fileMap = new Map<string, string>();
  const npmDepSet = new Set<string>(['react', 'react-dom']);
  const barrelExports: string[] = [];
  const barrelImports: string[] = [];

  for (const manifest of resolveComponentManifests(input.componentIds)) {
    for (const dep of manifest.dependencies) {
      npmDepSet.add(dep);
    }
    const sourceFiles = await getComponentSourceFiles(manifest.id);
    for (const file of sourceFiles) {
      const filePath = safeRelativePath(file.path);
      if (!fileMap.has(filePath)) fileMap.set(filePath, file.content);
    }
    const compName = toPascalCase(manifest.slug);
    const overrides = input.paramOverrides;
    if (manifest.sourceWorkId && overrides && Object.keys(overrides).length &&
        input.componentIds.some(key => key === manifest.id || key === manifest.slug)) {
      if (!validWorkControls(manifest, overrides)) throw Error('INVALID_COMPONENT_PARAM');
      if (!barrelImports.length) barrelImports.push("import { createElement, type ComponentProps } from 'react';");
      barrelImports.push(`import { ${compName} as ${compName}Source } from './${manifest.slug}/index.js';`);
      barrelExports.push(`export function ${compName}(props: ComponentProps<typeof ${compName}Source>) {
  return createElement(${compName}Source, { ...(${JSON.stringify(overrides)}), ...props });
}`);
    } else {
      barrelExports.push(`export { ${compName} } from './${manifest.slug}/index.js';`);
    }
  }

  const defaultMode = input.recipeId === 'tactile-editorial' ? 'dark' : 'light';
  fileMap.set('styles/kaiwu-tokens.css', generateRecipeCss(input.recipeId, defaultMode));
  fileMap.set('components/index.ts', [...barrelImports, ...barrelExports.sort()].join('\n') + '\n');

  const files = Array.from(fileMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([filePath, content]) => ({ path: filePath, content }));

  if (input.outDir) {
    const resolvedOutDir = path.resolve(input.outDir);
    await mkdir(resolvedOutDir, { recursive: true });
    for (const file of files) {
      const targetPath = path.join(resolvedOutDir, file.path);
      await mkdir(path.dirname(targetPath), { recursive: true });
      await writeFile(targetPath, file.content, 'utf8');
    }
  }

  return {
    files,
    npmDependencies: Array.from(npmDepSet).sort(),
  };
}
