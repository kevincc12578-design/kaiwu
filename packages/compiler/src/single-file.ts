import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import {
  EUContractGraphSchema,
  hashCanonical,
  type EUContractGraph,
} from '@kaiwu/core-contracts';
import { generateRecipeCss } from '@kaiwu/registry';

export interface BuildSingleFileHtmlInput {
  contract: EUContractGraph;
  paramOverridesByEuId?: Record<string, Record<string, number | string | boolean>>;
  mode?: 'light' | 'dark';
  lowGpu?: boolean;
}

export interface BuildSingleFileHtmlOutput {
  html: string;
  artifactHash: string;
}

let cachedBundleJsPromise: Promise<string> | null = null;

async function getRuntimeBundleJs(): Promise<string> {
  if (!cachedBundleJsPromise) {
    const srcDir = path.dirname(fileURLToPath(import.meta.url));
    const entryPath = path.join(srcDir, 'runtime-entry.tsx');

    cachedBundleJsPromise = esbuild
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
              const registryRuntimePath = path.resolve(srcDir, '../../registry/src/runtime.ts');
              build.onResolve({ filter: /^@kaiwu\/registry$/ }, () => ({
                path: registryRuntimePath,
              }));
              build.onResolve({ filter: /^node:/ }, (args) => ({
                path: args.path,
                namespace: 'kaiwu-node-stub',
              }));
              build.onLoad({ filter: /.*/, namespace: 'kaiwu-node-stub' }, () => ({
                contents: [
                  'export default {};',
                  'export const readFile = async () => "";',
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
        // Escape </script> sequences so inline script tag can never prematurely close
        return js.replace(/<\/script/gi, '<\\/script');
      });
  }
  return cachedBundleJsPromise;
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeJsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function buildContractAtomCss(contract: EUContractGraph): string {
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
      const val =
        typeof entry.value === 'object'
          ? JSON.stringify(entry.value)
          : entry.unit && typeof entry.value === 'number'
            ? `${entry.value}${entry.unit}`
            : String(entry.value);
      decls.push(`  ${entry.cssVar}: ${val};`);
      refs.push(`  --kw-bound-atom-${idx}: var(${entry.cssVar});`);
      idx += 1;
    }
  }

  if (decls.length === 0) return '';
  return [
    ':root {',
    ...decls,
    '}',
    '.kw-contract-stage {',
    ...refs,
    '}',
  ].join('\n');
}

export async function buildSingleFileHtml(
  input: BuildSingleFileHtmlInput,
): Promise<BuildSingleFileHtmlOutput> {
  const contract = EUContractGraphSchema.parse(input.contract);
  const resolvedMode: 'light' | 'dark' =
    input.mode ?? (contract.recipeId === 'tactile-editorial' ? 'dark' : 'light');
  const lowGpu = Boolean(input.lowGpu);

  const [bundleJs] = await Promise.all([getRuntimeBundleJs()]);

  const recipeCss = generateRecipeCss(contract.recipeId, resolvedMode);
  const atomCss = buildContractAtomCss(contract);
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

  const payload = {
    contract,
    paramOverridesByEuId: input.paramOverridesByEuId ?? {},
    mode: resolvedMode,
    lowGpu,
  };

  const html = [
    '<!doctype html>',
    `<html lang="zh-CN" data-kw-mode="${resolvedMode}">`,
    '<head>',
    '  <meta charset="utf-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    `  <title>${escapeHtmlText(contract.title)}</title>`,
    '  <style id="kaiwu-tokens">',
    recipeCss,
    atomCss,
    pageResetCss,
    '  </style>',
    '</head>',
    '<body>',
    '  <div id="kaiwu-app"></div>',
    `  <script id="kaiwu-bootstrap" type="application/json">${safeJsonForScript(payload)}</script>`,
    `  <script>${bundleJs}</script>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');

  const artifactHash = hashCanonical({
    target: 'single-file-html',
    html,
  });

  return { html, artifactHash };
}
