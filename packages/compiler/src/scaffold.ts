import {
  DEFAULT_CONTROL_PORT,
  EUContractGraphSchema,
  hashCanonical,
  KAIWU_PROTOCOL_VERSION,
  type EUContractGraph,
  type EUContractNode,
} from '@kaiwu/core-contracts';
import {
  generateRecipeCss,
  getComponentManifest,
} from '@kaiwu/registry';
import { installComponents } from './installer.js';

export interface ExportResult {
  target: 'react-source' | 'single-file-html';
  files: Array<{ path: string; content: string }>;
  artifactHash: string;
}

function toPascalCase(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((p) => p[0]!.toUpperCase() + p.slice(1))
    .join('');
}

function collectContractCssVars(contract: EUContractGraph): string {
  const sections = ['surface', 'typography', 'layout', 'motion', 'spatial3d', 'narrative'] as const;
  const declarations: string[] = [];
  const references: string[] = [];
  let idx = 0;
  for (const section of sections) {
    const entries = Object.values(contract.atoms[section]);
    for (const entry of entries) {
      if (!entry.cssVar || !entry.cssVar.startsWith('--')) continue;
      const val =
        typeof entry.value === 'object'
          ? JSON.stringify(entry.value)
          : entry.unit && typeof entry.value === 'number'
            ? `${entry.value}${entry.unit}`
            : String(entry.value);
      declarations.push(`  ${entry.cssVar}: ${val};`);
      references.push(`  --kw-atom-ref-${idx}: var(${entry.cssVar});`);
      idx += 1;
    }
  }
  if (declarations.length === 0) return '';
  return [
    '\n/* Contract Atom Variables */',
    ':root {',
    ...declarations,
    '}',
    '.kw-contract-stage {',
    ...references,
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
): string {
  if (!node.rendered) return '';

  const childLines = node.childrenIds
    .map((cid) => nodeMap.get(cid))
    .filter((c): c is EUContractNode => Boolean(c && c.rendered))
    .map((c) => generateNodeJsx(c, nodeMap, indent + '  '))
    .filter(Boolean);

  if (node.componentRef) {
    const manifest = getComponentManifest(node.componentRef.registryId);
    if (manifest) {
      const compName = toPascalCase(manifest.slug);
      const propsExpr = `{...(${JSON.stringify(node.componentRef.paramOverrides)})} {...(paramOverrides[${JSON.stringify(node.id)}] ?? {})} euId={${JSON.stringify(node.id)}} reducedMotion={simulation.reducedMotion} lowGpu={simulation.lowGpu}`;
      if (childLines.length > 0 && manifest.slug === 'adaptive-workbench-shell') {
        return `${indent}<${compName} ${propsExpr}>\n${childLines.join('\n')}\n${indent}</${compName}>`;
      }
      return `${indent}<${compName} ${propsExpr} />`;
    }
  }

  if (childLines.length === 0) {
    return `${indent}<section data-eu-id={${JSON.stringify(node.id)}} data-eu-role={${JSON.stringify(node.role)}} style={{ padding: 12, borderRadius: 'var(--kw-radius-md)', border: '1px solid var(--kw-border)', background: 'var(--kw-surface)' }}>${JSON.stringify(node.name)}</section>`;
  }

  return `${indent}<div data-eu-id={${JSON.stringify(node.id)}} data-eu-role={${JSON.stringify(node.role)}} style={{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%', maxWidth: '100%' }}>\n${childLines.join('\n')}\n${indent}</div>`;
}

export async function compileProjectScaffold(
  rawContract: EUContractGraph,
): Promise<ExportResult> {
  const contract = EUContractGraphSchema.parse(rawContract);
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

  const defaultMode = contract.recipeId === 'tactile-editorial' ? 'dark' : 'light';
  const baseCss = generateRecipeCss(contract.recipeId, defaultMode);
  const atomCss = collectContractCssVars(contract);

  const nodeMap = new Map(contract.nodes.map((n) => [n.id, n]));
  const rootNode = nodeMap.get(contract.rootId) ?? contract.nodes[0]!;

  const imports = componentIds.map((id) => {
    const manifest = getComponentManifest(id)!;
    const compName = toPascalCase(manifest.slug);
    return `import { ${compName} } from './components/${manifest.slug}/index.js';`;
  });

  const appSource = `import React, { useEffect, useState } from 'react';
${imports.join('\n')}
import { attachPreviewBridge } from './lib/preview-bridge.js';

export function App(): React.ReactElement {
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
    <div className="kw-root kw-contract-stage" data-kw-mode={simulation.theme} data-kw-reduced-motion={String(simulation.reducedMotion)} style={{ minHeight: '100vh', padding: 16 }}>
${generateNodeJsx(rootNode, nodeMap, '      ')}
    </div>
  );
}

export default App;
`;

  const mainSource = `import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles/kaiwu-tokens.css';
import { App } from './App.js';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<App />);
}
`;

  const indexHtml = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${contract.title}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;

  const pkgJson = JSON.stringify(
    {
      name: contract.projectId,
      version: '0.1.0',
      private: true,
      type: 'module',
      dependencies: Object.fromEntries(installed.npmDependencies.map((d) => [d, 'latest'])),
    },
    null,
    2,
  );

  const fileMap = new Map<string, string>();
  fileMap.set('package.json', pkgJson + '\n');
  fileMap.set('index.html', indexHtml);
  fileMap.set('src/main.tsx', mainSource);
  fileMap.set('src/App.tsx', appSource);
  fileMap.set('src/lib/preview-bridge.ts', buildPreviewBridgeSource(contract.revision));
  fileMap.set('src/styles/kaiwu-tokens.css', baseCss + atomCss + '\n');

  for (const f of installed.files) {
    if (f.path === 'styles/kaiwu-tokens.css') continue;
    fileMap.set(`src/${f.path}`, f.content);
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
