import { readFile } from 'node:fs/promises';
import { posix } from 'node:path';
import {
  DEFAULT_CONTROL_PORT,
  EUContractGraphSchema,
  extractSemanticContent,
  hashCanonical,
  KAIWU_PROTOCOL_VERSION,
  type EUContractGraph,
  type EUContractNode,
} from '@kaiwu/core-contracts';
import {
  ART_DIRECTION_RECIPES,
  SELF_CONTAINED_SHELL_IDS,
  generateRecipeCss,
  getComponentManifest,
  getShellStyleBundle,
} from '@kaiwu/registry';
import { installComponents } from './installer.js';
import { buildHtmlOpenTag, collectShellStyleBundles, escapeHtmlText, resolveShellMode } from './shell-styles.js';

export interface ExportResult {
  target: 'react-source' | 'single-file-html';
  files: Array<{ path: string; content: string }>;
  artifactHash: string;
}

export interface CompileProjectScaffoldOptions {
  includeBridge?: boolean;
  scopedPatchCss?: string;
}

const KNOWN_DEP_VERSIONS: Record<string, string> = {
  react: '^19.0.0',
  'react-dom': '^19.0.0',
  'lucide-react': '^0.483.0',
  motion: '^12.5.0',
  three: '^0.174.0',
  '@react-three/fiber': '^9.1.0',
};

const semanticTypePath = 'src/lib/semantic-content-payload.ts';
const semanticTypeImport = /(^[ \t]*import\s+(?:type\s+\{\s*|\{\s*type\s+)SemanticContentPayload(?:\s+as\s+[\w$]+)?\s*,?\s*\}\s+from\s*)(['"])@kaiwu\/core-contracts\2/gm;

function toPascalCase(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((p) => p[0]!.toUpperCase() + p.slice(1))
    .join('');
}

function collectContractCssVars(contract: EUContractGraph, layered: boolean): string {
  const sections = ['surface', 'typography', 'layout', 'motion', 'spatial3d', 'narrative'] as const;
  const declarations: string[] = [];
  const references: string[] = [];
  let idx = 0;
  for (const section of sections) {
    const entries = Object.values(contract.atoms[section]).sort((a, b) =>
      a.atomId.localeCompare(b.atomId),
    );
    for (const entry of entries) {
      if (!entry.cssVar || !entry.cssVar.startsWith('--')) continue;
      // Never JSON.stringify object-valued theme maps into invalid CSS declarations.
      if (typeof entry.value !== 'string' && typeof entry.value !== 'number') continue;
      const val =
        entry.unit && typeof entry.value === 'number'
          ? `${entry.value}${entry.unit}`
          : String(entry.value);
      declarations.push(`  ${entry.cssVar}: ${val};`);
      references.push(`  --kw-atom-ref-${idx}: var(${entry.cssVar});`);
      idx += 1;
    }
  }
  if (declarations.length === 0) return '';
  const body = [
    ':root {',
    ...declarations,
    '}',
    '.kw-contract-stage {',
    ...references,
    '}',
  ].join('\n');

  if (!layered) {
    return `\n/* Contract Atom Variables */\n${body}`;
  }
  return `\n@layer tokens {\n${body
    .split('\n')
    .map((line) => `  ${line}`)
    .join('\n')}\n}`;
}

function buildLayeredRecipeTokensCss(
  recipeId: EUContractGraph['recipeId'],
  mode: 'light' | 'dark',
): string {
  const recipe = ART_DIRECTION_RECIPES[recipeId];
  const formatDecls = (tokens: Record<string, string>) =>
    Object.entries(tokens)
      .map(([key, value]) => `    ${key}: ${value};`)
      .join('\n');

  return [
    '@layer tokens {',
    '  :root {',
    formatDecls(recipe.modes[mode]),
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

function buildPreviewBridgeSource(revision: string): string {
  return `// Kaiwu v3.6 Preview MessageChannel Bridge (Strict Origin + Revision Guard)
const ALLOWED_CONTROL_ORIGIN = "http://127.0.0.1:${DEFAULT_CONTROL_PORT}";
const PROTO = ${JSON.stringify(KAIWU_PROTOCOL_VERSION)};
const CONTRACT_REV = ${JSON.stringify(revision)};

export interface BridgeHandlers {
  onHighlightEu?: (euId: string | null) => void;
  onSetParams?: (euId: string, params: Record<string, number | string | boolean>) => void;
  onSetSimulation?: (sim: { theme: 'light' | 'dark'; reducedMotion: boolean; lowGpu: boolean }) => void;
}

export function findEuElement(euId: string): HTMLElement | null {
  const all = Array.from(document.querySelectorAll<HTMLElement>('[data-eu-id]'));
  return all.find((el) => el.dataset.euId === euId) ?? null;
}

export function attachPreviewBridge(handlers: BridgeHandlers): {
  selectEu: (euId: string) => void;
  sendTelemetry: (activeWebGLContexts: number, scrollProgress: number) => void;
  dispose: () => void;
} {
  let port: MessagePort | null = null;

  const onPortMessage = (evt: MessageEvent) => {
    const msg = evt.data;
    if (!msg || typeof msg !== 'object' || msg.proto !== PROTO) return;
    if (msg.type === 'HIGHLIGHT_EU') {
      for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-kaiwu-active]'))) {
        el.removeAttribute('data-kaiwu-active');
      }
      if (typeof msg.euId === 'string') {
        const target = findEuElement(msg.euId);
        target?.setAttribute('data-kaiwu-active', 'true');
      }
      handlers.onHighlightEu?.(msg.euId ?? null);
    } else if (msg.type === 'SET_PARAMS' && typeof msg.euId === 'string' && msg.params) {
      handlers.onSetParams?.(msg.euId, msg.params);
    } else if (msg.type === 'SET_SIMULATION') {
      handlers.onSetSimulation?.({
        theme: msg.theme === 'dark' ? 'dark' : 'light',
        reducedMotion: Boolean(msg.reducedMotion),
        lowGpu: Boolean(msg.lowGpu),
      });
    }
  };

  const onWindowMessage = (event: MessageEvent) => {
    if (event.origin !== ALLOWED_CONTROL_ORIGIN) return;
    const msg = event.data;
    if (!msg || typeof msg !== 'object' || msg.proto !== PROTO || msg.type !== 'HANDSHAKE_INIT') {
      return;
    }
    const transferredPort = event.ports[0];
    if (!transferredPort) return;
    port?.close();
    port = transferredPort;
    port.onmessage = onPortMessage;
    port.start();
    port.postMessage({ proto: PROTO, rev: CONTRACT_REV, type: 'HANDSHAKE_ACK' });
  };

  window.addEventListener('message', onWindowMessage);

  return {
    selectEu(euId: string) {
      port?.postMessage({ proto: PROTO, rev: CONTRACT_REV, type: 'SELECT_EU', euId });
    },
    sendTelemetry(activeWebGLContexts: number, scrollProgress: number) {
      port?.postMessage({
        proto: PROTO,
        rev: CONTRACT_REV,
        type: 'RUNTIME_TELEMETRY',
        activeWebGLContexts,
        scrollProgress,
      });
    },
    dispose() {
      window.removeEventListener('message', onWindowMessage);
      port?.close();
      port = null;
    },
  };
}
`;
}

function generateNodeJsx(
  node: EUContractNode,
  nodeMap: Map<string, EUContractNode>,
  indent: string,
  includeBridge: boolean,
): string {
  if (!node.rendered) return '';

  if (node.componentRef) {
    const manifest = getComponentManifest(node.componentRef.registryId);
    if (manifest) {
      const compName = toPascalCase(manifest.slug);
      const baseProps = JSON.stringify(node.componentRef.paramOverrides);
      const propsExpr = includeBridge
        ? `{...(${baseProps})} {...(paramOverrides[${JSON.stringify(node.id)}] ?? {})} euId={${JSON.stringify(node.id)}} reducedMotion={simulation.reducedMotion} lowGpu={simulation.lowGpu}`
        : `{...(${baseProps})} euId={${JSON.stringify(node.id)}}`;

      if (SELF_CONTAINED_SHELL_IDS.has(manifest.id)) {
        return `${indent}<${compName} ${propsExpr} semanticContent={SEMANTIC_CONTENT} />`;
      }

      const childLines = node.childrenIds
        .map((cid) => nodeMap.get(cid))
        .filter((c): c is EUContractNode => Boolean(c && c.rendered))
        .map((c) => generateNodeJsx(c, nodeMap, indent + '  ', includeBridge))
        .filter(Boolean);

      if (childLines.length > 0 && manifest.slug === 'adaptive-workbench-shell') {
        return `${indent}<${compName} ${propsExpr}>\n${childLines.join('\n')}\n${indent}</${compName}>`;
      }
      return `${indent}<${compName} ${propsExpr} />`;
    }
  }

  const childLines = node.childrenIds
    .map((cid) => nodeMap.get(cid))
    .filter((c): c is EUContractNode => Boolean(c && c.rendered))
    .map((c) => generateNodeJsx(c, nodeMap, indent + '  ', includeBridge))
    .filter(Boolean);

  if (childLines.length === 0) {
    return `${indent}<section data-eu-id={${JSON.stringify(node.id)}} data-eu-role={${JSON.stringify(node.role)}} data-eu-mutable={${JSON.stringify(node.mutable)}} style={{ padding: 12, borderRadius: 'var(--kw-radius-md)', border: '1px solid var(--kw-border)', background: 'var(--kw-surface)' }}>${JSON.stringify(node.name)}</section>`;
  }

  return `${indent}<div data-eu-id={${JSON.stringify(node.id)}} data-eu-role={${JSON.stringify(node.role)}} data-eu-mutable={${JSON.stringify(node.mutable)}} style={{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%', maxWidth: '100%' }}>\n${childLines.join('\n')}\n${indent}</div>`;
}

function buildAppSource(input: {
  imports: string[];
  shellBindings: string[];
  rootJsx: string;
  defaultMode: 'light' | 'dark';
  isFullBleed: boolean;
  includeBridge: boolean;
}): string {
  const { imports, shellBindings, rootJsx, defaultMode, isFullBleed, includeBridge } = input;
  const stagePadding = isFullBleed ? 0 : 16;
  const declarations = shellBindings.length > 0 ? `${shellBindings.join('\n\n')}\n\n` : '';

  if (!includeBridge) {
    if (isFullBleed) {
      return `import React from 'react';
${imports.join('\n')}

${declarations}export function App(): React.ReactElement {
  return (
    <div className="kw-root kw-contract-stage" style={{ minHeight: '100vh', width: '100%', padding: 0 }}>
${rootJsx}
    </div>
  );
}

export default App;
`;
    }

    return `import React from 'react';
${imports.join('\n')}

${declarations}export function App(): React.ReactElement {
  return (
    <div className="kw-root kw-contract-stage" data-kw-mode=${JSON.stringify(defaultMode)} style={{ minHeight: '100vh', padding: ${stagePadding} }}>
${rootJsx}
    </div>
  );
}

export default App;
`;
  }

  return `import React, { useEffect, useState } from 'react';
${imports.join('\n')}
import { attachPreviewBridge } from './lib/preview-bridge.js';

${declarations}export function App(): React.ReactElement {
  const [paramOverrides, setParamOverrides] = useState<Record<string, Record<string, number | string | boolean>>>({});
  const [simulation, setSimulation] = useState<{ theme: 'light' | 'dark'; reducedMotion: boolean; lowGpu: boolean }>({
    theme: ${JSON.stringify(defaultMode)},
    reducedMotion: false,
    lowGpu: false,
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-kw-mode', simulation.theme);
    document.documentElement.setAttribute('data-kw-reduced-motion', String(simulation.reducedMotion));
  }, [simulation.theme, simulation.reducedMotion]);

  useEffect(() => {
    const bridge = attachPreviewBridge({
      onSetParams(euId, params) {
        setParamOverrides((prev) => ({ ...prev, [euId]: { ...(prev[euId] ?? {}), ...params } }));
      },
      onSetSimulation(sim) {
        setSimulation(sim);
      },
    });
    const onClick = (evt: MouseEvent) => {
      const target = (evt.target as HTMLElement | null)?.closest<HTMLElement>('[data-eu-id]');
      if (target?.dataset.euId) {
        bridge.selectEu(target.dataset.euId);
      }
    };
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('click', onClick);
      bridge.dispose();
    };
  }, []);

  return (
    <div className="kw-root kw-contract-stage" data-kw-mode={simulation.theme} data-kw-reduced-motion={String(simulation.reducedMotion)} style={{ minHeight: '100vh', padding: ${stagePadding} }}>
${rootJsx}
    </div>
  );
}

export default App;
`;
}

export async function compileProjectScaffold(
  rawContract: EUContractGraph,
  options: CompileProjectScaffoldOptions = {},
): Promise<ExportResult> {
  const contract = EUContractGraphSchema.parse(rawContract);
  const includeBridge = options.includeBridge ?? false;
  const scopedPatchCss = options.scopedPatchCss?.trim() ?? '';

  const componentIds = Array.from(
    new Set(
      contract.nodes
        .map((n) => n.componentRef?.registryId)
        .filter((id): id is string => Boolean(id && getComponentManifest(id))),
    ),
  ).sort();

  const installed = await installComponents({
    componentIds,
    recipeId: contract.recipeId,
  });

  const nodeMap = new Map(contract.nodes.map((n) => [n.id, n]));
  const rootNode = nodeMap.get(contract.rootId) ?? contract.nodes[0]!;
  const rootShellBundle = rootNode.componentRef ? getShellStyleBundle(rootNode.componentRef.registryId) : undefined;
  const shellBundles = collectShellStyleBundles(componentIds);
  const hasLayeredShell = shellBundles.some((bundle) => bundle.layered);
  const rootParams = rootNode.componentRef?.paramOverrides ?? {};
  const defaultMode = resolveShellMode(contract.recipeId, rootParams, rootShellBundle);

  const shellBindings: string[] = [];
  const imports = componentIds.map((id) => {
    const manifest = getComponentManifest(id)!;
    const compName = toPascalCase(manifest.slug);
    const source = `'./components/${manifest.slug}/index.js'`;
    if (!SELF_CONTAINED_SHELL_IDS.has(manifest.id)) return `import { ${compName} } from ${source};`;

    // Allow the semantic prop on shells authored before this contract field.
    const sourceName = `${compName}Source`;
    shellBindings.push([
      `const ${compName}: React.ComponentType<`,
      `  React.ComponentProps<typeof ${sourceName}> & { semanticContent: typeof SEMANTIC_CONTENT }`,
      `> = ${sourceName};`,
    ].join('\n'));
    return `import { ${compName} as ${sourceName} } from ${source};`;
  });
  const hasSelfContainedShell = shellBindings.length > 0;
  if (hasSelfContainedShell) {
    imports.push("import { SEMANTIC_CONTENT } from './lib/semantic-content.js';");
  }

  const rootJsx = generateNodeJsx(rootNode, nodeMap, '      ', includeBridge);
  const appSource = buildAppSource({
    imports,
    shellBindings,
    rootJsx,
    defaultMode,
    isFullBleed: Boolean(rootShellBundle),
    includeBridge,
  });

  const mainStyleImports = shellBundles.map((bundle) => `import './styles/${bundle.styleFilename}';`);
  mainStyleImports.push("import './styles/kaiwu-tokens.css';");
  if (scopedPatchCss) {
    mainStyleImports.push("import './styles/kaiwu-patch.css';");
  }

  const mainSource = `import React from 'react';
import { createRoot } from 'react-dom/client';
${mainStyleImports.join('\n')}
import { App } from './App.js';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<App />);
}
`;

  const htmlTag = buildHtmlOpenTag(rootShellBundle, rootParams, defaultMode);

  const indexHtml = `<!doctype html>
${htmlTag}
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtmlText(contract.title)}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;

  const devDependencies: Record<string, string> = {
    '@types/react': '^19.0.10',
    '@types/react-dom': '^19.0.4',
    '@vitejs/plugin-react': '^4.3.4',
    typescript: '^5.8.2',
    vite: '^6.2.2',
  };
  if (installed.npmDependencies.includes('three')) {
    devDependencies['@types/three'] = '^0.174.0';
  }

  const pkgJson = JSON.stringify(
    {
      name: contract.projectId,
      version: '0.1.0',
      private: true,
      type: 'module',
      scripts: {
        dev: 'vite',
        build: 'vite build',
        typecheck: 'tsc --noEmit',
      },
      dependencies: Object.fromEntries(
        installed.npmDependencies.map((dep) => [dep, KNOWN_DEP_VERSIONS[dep] ?? 'latest']),
      ),
      devDependencies,
    },
    null,
    2,
  );

  const tsconfigJson = JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2022',
        lib: ['ES2022', 'DOM', 'DOM.Iterable'],
        module: 'ESNext',
        moduleResolution: 'Bundler',
        jsx: 'react-jsx',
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

  const viteConfigSource = `import { defineConfig } from 'vite';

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

  const tokensCss = hasLayeredShell
    ? buildLayeredRecipeTokensCss(contract.recipeId, defaultMode) +
      collectContractCssVars(contract, true) +
      '\n'
    : generateRecipeCss(contract.recipeId, defaultMode) +
      collectContractCssVars(contract, false) +
      '\n';

  const fileMap = new Map<string, string>();
  fileMap.set('package.json', pkgJson + '\n');
  fileMap.set('tsconfig.json', tsconfigJson + '\n');
  fileMap.set('vite.config.ts', viteConfigSource);
  fileMap.set('index.html', indexHtml);
  fileMap.set('src/main.tsx', mainSource);
  fileMap.set('src/App.tsx', appSource);
  fileMap.set('src/styles/kaiwu-tokens.css', tokensCss);
  if (hasSelfContainedShell) {
    const semanticContent = JSON.stringify(extractSemanticContent(contract), null, 2);
    fileMap.set('src/lib/semantic-content.ts', `export const SEMANTIC_CONTENT = ${semanticContent} as const;\n`);
  }

  for (const bundle of shellBundles) {
    fileMap.set(`src/styles/${bundle.styleFilename}`, bundle.css + '\n');
  }
  if (scopedPatchCss) {
    fileMap.set('src/styles/kaiwu-patch.css', scopedPatchCss + '\n');
  }
  if (includeBridge) {
    fileMap.set('src/lib/preview-bridge.ts', buildPreviewBridgeSource(contract.revision));
  }

  let usesSemanticType = false;
  for (const f of installed.files) {
    if (f.path === 'styles/kaiwu-tokens.css') continue;
    // Exclude registry manifest metadata files so exported apps stay 100% free of @kaiwu/core-contracts.
    if (/^components\/[^/]+\/manifest\.ts$/.test(f.path)) continue;
    const filePath = `src/${f.path}`;
    const content = f.content.replace(semanticTypeImport, (_match, prefix: string, quote: string) => {
      usesSemanticType = true;
      const relative = posix.relative(posix.dirname(filePath), semanticTypePath).replace(/\.ts$/, '.js');
      const specifier = relative.startsWith('.') ? relative : `./${relative}`;
      return `${prefix}${quote}${specifier}${quote}`;
    });
    fileMap.set(filePath, content);
  }
  if (usesSemanticType) {
    const typeSource = new URL('./semantic-content-payload.ts', import.meta.resolve('@kaiwu/core-contracts'));
    fileMap.set(semanticTypePath, await readFile(typeSource, 'utf8'));
  }

  const files = Array.from(fileMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([filePath, content]) => ({ path: filePath, content }));

  const artifactHash = hashCanonical({
    target: 'react-source',
    projectId: contract.projectId,
    revision: contract.revision,
    files,
  });

  return {
    target: 'react-source',
    files,
    artifactHash,
  };
}
