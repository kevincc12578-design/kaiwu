import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToString } from 'react-dom/server';
import esbuild from 'esbuild';
import {
  EUContractGraphSchema,
  hashCanonical,
  type EUContractGraph,
} from '@kaiwu/core-contracts';
import {
  KAIWU_FONTS_ANCHOR,
  injectFontsLink,
  injectInlineFonts,
} from '@kaiwu/fonts';
import {
  ART_DIRECTION_RECIPES,
  COMPONENT_EXPORTS,
  VELTRIX_STYLES_CSS,
  generateRecipeCss,
  getComponentManifest,
} from '@kaiwu/registry';
import { KaiwuRuntimeApp, type BootstrapPayload } from './runtime-entry.js';

export interface BuildSingleFileOptions {
  contract: EUContractGraph;
  paramOverridesByEuId?: Record<string, Record<string, number | string | boolean>>;
  mode?: 'light' | 'dark';
  lowGpu?: boolean;
  renderMode?: 'csr' | 'prerender';
  fontMode?: 'inline' | 'link' | 'none';
  includeBridge?: boolean;
  scopedPatchCss?: string;
  controlOrigin?: string;
}

export type BuildSingleFileHtmlInput = BuildSingleFileOptions;

export interface BuildSingleFileHtmlOutput {
  html: string;
  artifactHash: string;
}

const VELTRIX_REGISTRY_ID = '@kaiwu/veltrix-revenue-dashboard';
const WEBGL_REGISTRY_IDS = new Set([
  '@kaiwu/cylinder-3d-carousel',
  '@kaiwu/synced-prism-stage',
]);

const bundleCache = new Map<string, Promise<string>>();

function toPascalCase(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join('');
}

function buildRegistrySubsetModule(componentIds: readonly string[]): string {
  const imports: string[] = [];
  const entries: string[] = [];

  for (const id of componentIds) {
    const manifest = getComponentManifest(id);
    if (!manifest) continue;
    const compName = toPascalCase(manifest.slug);
    imports.push(`import { ${compName} } from './components/${manifest.slug}/${manifest.entryFile}';`);
    entries.push(`  ${JSON.stringify(manifest.id)}: ${compName},`);
  }

  const needsWebgl = componentIds.some((id) => WEBGL_REGISTRY_IDS.has(id));
  if (needsWebgl) {
    imports.push(`export { getSharedWebGLManager } from './shared/webgl-singleton.ts';`);
  } else {
    imports.push('export const getSharedWebGLManager = () => ({ getActiveContextCount: () => 0 });');
  }

  return [
    ...imports,
    'export const COMPONENT_EXPORTS = {',
    ...entries,
    '};',
  ].join('\n');
}

async function getRuntimeBundleJs(componentIds: readonly string[]): Promise<string> {
  const sortedIds = [...new Set(componentIds)].sort();
  const cacheKey = sortedIds.join(',') || '__generic__';
  const existing = bundleCache.get(cacheKey);
  if (existing) return existing;

  const srcDir = path.dirname(fileURLToPath(import.meta.url));
  const entryPath = path.join(srcDir, 'runtime-entry.tsx');
  const registrySrcDir = path.resolve(srcDir, '../../registry/src');
  const subsetModuleContents = buildRegistrySubsetModule(sortedIds);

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
          name: 'kaiwu-browser-resolve',
          setup(build) {
            build.onResolve({ filter: /^@kaiwu\/registry$/ }, () => ({
              path: 'kaiwu-registry-subset',
              namespace: 'kaiwu-registry-subset',
            }));
            build.onLoad({ filter: /.*/, namespace: 'kaiwu-registry-subset' }, () => ({
              contents: subsetModuleContents,
              resolveDir: registrySrcDir,
              loader: 'ts',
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

  bundleCache.set(cacheKey, buildPromise);
  try {
    return await buildPromise;
  } catch (error) {
    if (bundleCache.get(cacheKey) === buildPromise) {
      bundleCache.delete(cacheKey);
    }
    throw error;
  }
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeHtmlAttr(value: string): string {
  return escapeHtmlText(value).replace(/'/g, '&#39;');
}

function safeJsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function buildContractAtomCss(contract: EUContractGraph, layered: boolean): string {
  const sections = ['surface', 'typography', 'layout', 'motion', 'spatial3d', 'narrative'] as const;
  const decls: string[] = [];
  const refs: string[] = [];
  let idx = 0;

  for (const section of sections) {
    const entries = Object.values(contract.atoms[section]).sort((a, b) =>
      a.atomId.localeCompare(b.atomId),
    );
    for (const entry of entries) {
      if (!entry.cssVar || !entry.cssVar.startsWith('--')) continue;
      // Only emit primitive CSS values (string | number); never JSON.stringify structured token maps.
      if (typeof entry.value !== 'string' && typeof entry.value !== 'number') continue;
      const val =
        entry.unit && typeof entry.value === 'number'
          ? `${entry.value}${entry.unit}`
          : String(entry.value);
      decls.push(`  ${entry.cssVar}: ${val};`);
      refs.push(`  --kw-bound-atom-${idx}: var(${entry.cssVar});`);
      idx += 1;
    }
  }

  if (decls.length === 0) return '';
  const body = [
    ':root {',
    ...decls,
    '}',
    '.kw-contract-stage {',
    ...refs,
    '}',
  ].join('\n');

  if (!layered) return body;
  return `@layer tokens {\n${body
    .split('\n')
    .map((line) => `  ${line}`)
    .join('\n')}\n}`;
}

function buildLayeredRecipeTokensCss(
  recipeId: EUContractGraph['recipeId'],
  mode: 'light' | 'dark',
): string {
  const recipe = ART_DIRECTION_RECIPES[recipeId];
  const primary = recipe.modes[mode];
  const formatDecls = (tokens: Record<string, string>) =>
    Object.entries(tokens)
      .map(([key, value]) => `    ${key}: ${value};`)
      .join('\n');

  return [
    '@layer tokens {',
    '  :root {',
    formatDecls(primary),
    `    --kw-ease-standard: ${recipe.motion.easingStandard};`,
    `    --kw-dur-fast: ${recipe.motion.durationFastMs}ms;`,
    `    --kw-dur-base: ${recipe.motion.durationBaseMs}ms;`,
    '  }',
    '  [data-kw-mode="light"] {',
    formatDecls(recipe.modes.light),
    '  }',
    '  [data-kw-mode="dark"] {',
    formatDecls(recipe.modes.dark),
    '  }',
    '}',
  ].join('\n');
}

function sanitizeInlineStyleContent(css: string): string {
  return css.replace(/<\/style/gi, '<\\/style');
}

export async function buildSingleFileHtml(
  input: BuildSingleFileOptions,
): Promise<BuildSingleFileHtmlOutput> {
  const contract = EUContractGraphSchema.parse(input.contract);
  const componentIds = Array.from(
    new Set(
      contract.nodes
        .map((n) => n.componentRef?.registryId)
        .filter((id): id is string => Boolean(id && getComponentManifest(id))),
    ),
  ).sort();

  const hasVeltrix = componentIds.includes(VELTRIX_REGISTRY_ID);
  const rootNode = contract.nodes.find((n) => n.id === contract.rootId) ?? contract.nodes[0];
  const rootParams: Record<string, number | string | boolean> = {
    ...(rootNode?.componentRef?.paramOverrides ?? {}),
    ...(input.paramOverridesByEuId?.[contract.rootId] ?? {}),
  };

  const resolvedMode: 'light' | 'dark' =
    input.mode ??
    (rootParams.theme === 'light' || rootParams.theme === 'dark'
      ? rootParams.theme
      : contract.recipeId === 'tactile-editorial'
        ? 'dark'
        : 'light');
  const initialPalette =
    typeof rootParams.palette === 'string' && rootParams.palette.trim()
      ? rootParams.palette.trim()
      : 'ember';
  const initialLayout =
    typeof rootParams.layout === 'string' && rootParams.layout.trim()
      ? rootParams.layout.trim()
      : 'classic';

  const lowGpu = Boolean(input.lowGpu);
  const renderMode = input.renderMode ?? 'csr';
  const fontMode = input.fontMode ?? 'inline';
  const includeBridge = input.includeBridge ?? false;
  const scopedPatchCss = input.scopedPatchCss?.trim() ?? '';

  const bundleJs = await getRuntimeBundleJs(componentIds);

  const payload: BootstrapPayload = {
    contract,
    paramOverridesByEuId: input.paramOverridesByEuId ?? {},
    mode: resolvedMode,
    lowGpu,
    includeBridge,
    ...(includeBridge && input.controlOrigin ? { controlOrigin: input.controlOrigin } : {}),
  };

  const prerenderedHtml =
    renderMode === 'prerender'
      ? renderToString(
          React.createElement(KaiwuRuntimeApp, {
            payload,
            components: COMPONENT_EXPORTS,
          }),
        )
      : '';

  const styleBlocks: string[] = [];

  if (hasVeltrix) {
    const layeredRecipeTokens = buildLayeredRecipeTokensCss(contract.recipeId, resolvedMode);
    const layeredAtoms = buildContractAtomCss(contract, true);
    styleBlocks.push(
      '  <style id="kaiwu-veltrix-styles">',
      sanitizeInlineStyleContent(VELTRIX_STYLES_CSS),
      layeredRecipeTokens,
      layeredAtoms,
      '  </style>',
    );
  } else {
    const recipeCss = generateRecipeCss(contract.recipeId, resolvedMode);
    const atomCss = buildContractAtomCss(contract, false);
    const pageResetCss = [
      'html, body {',
      '  margin: 0;',
      '  padding: 0;',
      '  width: 100%;',
      '  max-width: 100%;',
      '  overflow-x: clip;',
      '  background-color: var(--kw-bg);',
      '  color: var(--kw-ink);',
      '  font-family: var(--kw-font-sans);',
      '}',
    ].join('\n');
    styleBlocks.push(
      '  <style id="kaiwu-tokens">',
      sanitizeInlineStyleContent(recipeCss),
      sanitizeInlineStyleContent(atomCss),
      pageResetCss,
      '  </style>',
    );
  }

  if (scopedPatchCss) {
    styleBlocks.push(
      '  <style id="kaiwu-patch-eu">',
      sanitizeInlineStyleContent(scopedPatchCss),
      '  </style>',
    );
  }

  const htmlOpenTag = hasVeltrix
    ? `<html lang="en" data-kw-mode="${resolvedMode}" data-theme="${resolvedMode}" data-palette="${escapeHtmlAttr(initialPalette)}" data-layout="${escapeHtmlAttr(initialLayout)}">`
    : `<html lang="zh-CN" data-kw-mode="${resolvedMode}">`;

  const rawHtml = [
    '<!doctype html>',
    htmlOpenTag,
    '<head>',
    '  <meta charset="utf-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    `  <title>${escapeHtmlText(contract.title)}</title>`,
    `  ${KAIWU_FONTS_ANCHOR}`,
    ...styleBlocks,
    '</head>',
    '<body>',
    `  <div id="kaiwu-app">${prerenderedHtml}</div>`,
    `  <script id="kaiwu-bootstrap" type="application/json">${safeJsonForScript(payload)}</script>`,
    `  <script>${bundleJs}</script>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');

  let html = rawHtml;
  if (fontMode === 'inline') {
    const inlined = await injectInlineFonts(rawHtml);
    html = inlined.html;
  } else if (fontMode === 'link') {
    html = injectFontsLink(rawHtml);
  } else {
    html = rawHtml.replace(`  ${KAIWU_FONTS_ANCHOR}\n`, '').replace(KAIWU_FONTS_ANCHOR, '');
  }

  const artifactHash = hashCanonical({
    target: 'single-file-html',
    html,
  });

  return { html, artifactHash };
}
