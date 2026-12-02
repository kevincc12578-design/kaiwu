import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FORBIDDEN_PHRASES,
  EUContractGraphSchema,
  type EUContractGraph,
  type SemanticContentPayload,
} from '@kaiwu/core-contracts';
import { COMPONENT_EXPORTS } from '@kaiwu/registry';
import { createCompilerService } from '../src/index.js';

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const VELTRIX_CONTRACT_PATH = path.join(
  REPO_ROOT,
  'apps/workbench/templates/v34/flagship-veltrix-revenue/contract.json',
);
const TALMO_CONTRACT_PATH = path.join(
  REPO_ROOT,
  'apps/workbench/templates/v34/flagship-talmo-studio/contract.json',
);
const narrativeHeadingId = 'test_narrative_heading';
const workspaceImport = /\b(?:from\s*|import\s*\(?\s*|require\s*\(\s*)['"]@kaiwu\//;

function expectPortableSources(files: ReadonlyArray<{ path: string; content: string }>) {
  expect(files.map((f) => f.path)).toEqual(expect.arrayContaining([
    'src/engines/theme-engine.ts', 'src/engines/layout-engine.ts',
  ]));
  for (const file of files) {
    expect(file.content, `${file.path} leaked a workspace import`).not.toMatch(workspaceImport);
  }
}

function createSampleContract(): EUContractGraph {
  const lineage = {
    sourceRefs: ['spec://phase1'],
    parentRefs: [],
    operatorRef: 'test-fixture',
    ruleRevRefs: ['v3.5.0'],
    baseSnapshotRev: 'rev-001',
  };

  return EUContractGraphSchema.parse({
    schemaVersion: '3.5.0',
    projectId: 'kaiwu-demo-stage',
    revision: 'rev-001',
    title: '开物 v3.5 空间与工作台复合舞台',
    activeDomains: ['uiux', 'web', '3d', 'kit'],
    primaryBranch: 'APP_WORKBENCH',
    recipeId: 'tactile-editorial',
    rootId: 'eu_root_shell',
    nodes: [
      {
        id: 'eu_root_shell',
        name: '自适应工作台壳层',
        level: 'L0',
        parentId: null,
        childrenIds: ['eu_hero_story', 'eu_prism_stage', 'eu_folder_deck'],
        nodeKind: 'shell.workbench',
        role: 'app_shell',
        templateSlot: 'root',
        rendered: true,
        mutable: 'LOCKED',
        atomRefs: ['atom_accent'],
        epistemic: { origin: 'observed', validation: 'verified', lineage },
        componentRef: {
          registryId: '@kaiwu/adaptive-workbench-shell',
          versionRange: '^3.5.0',
          variant: 'default',
          paramOverrides: { railExpandedPx: 224, proximityGain: 0.34 },
        },
        assertions: [{ ruleId: 'UI-01', params: {} }],
      },
      {
        id: 'eu_hero_story',
        name: '滚动叙事头图',
        level: 'L1',
        parentId: 'eu_root_shell',
        childrenIds: [],
        nodeKind: 'block.narrative',
        role: 'scroll_narrative_hero',
        templateSlot: 'hero',
        rendered: true,
        mutable: 'OPEN',
        atomRefs: ['atom_accent'],
        epistemic: { origin: 'observed', validation: 'verified', lineage },
        componentRef: {
          registryId: '@kaiwu/scroll-story-hero',
          versionRange: '^3.5.0',
          variant: 'default',
          paramOverrides: { parallaxDepth: 24, chapterCount: 3 },
        },
        assertions: [{ ruleId: 'WB-01', params: {} }],
      },
      {
        id: 'eu_prism_stage',
        name: '单画布 3D 棱镜舞台',
        level: 'L1',
        parentId: 'eu_root_shell',
        childrenIds: [],
        nodeKind: 'stage.spatial3d',
        role: 'synced_3d_stage',
        templateSlot: 'prism',
        rendered: true,
        mutable: 'OPEN',
        atomRefs: ['atom_accent'],
        epistemic: { origin: 'observed', validation: 'verified', lineage },
        spatial: {
          tier: 'DOM_SYNCED_3D',
          a11yMirror: true,
          maxDrawCalls: 4,
          maxTriangles: 512,
          maxSyncDriftPx: 2,
        },
        componentRef: {
          registryId: '@kaiwu/synced-prism-stage',
          versionRange: '^3.5.0',
          variant: 'default',
          paramOverrides: { metalness: 0.72, roughness: 0.24, rotationSpeed: 0.65 },
        },
        assertions: [{ ruleId: 'S3D-01', params: {} }],
      },
      {
        id: 'eu_folder_deck',
        name: '3D 折叠文件夹',
        level: 'L1',
        parentId: 'eu_root_shell',
        childrenIds: [],
        nodeKind: 'widget.folder',
        role: 'tactile_folder_group',
        templateSlot: 'folders',
        rendered: true,
        mutable: 'OPEN',
        atomRefs: ['atom_accent'],
        epistemic: { origin: 'observed', validation: 'verified', lineage },
        componentRef: {
          registryId: '@kaiwu/magnetic-folder-card',
          versionRange: '^3.5.0',
          variant: 'default',
          paramOverrides: { flapTilt: -18, sheetLift: 22 },
        },
        assertions: [{ ruleId: 'UI-03', params: {} }],
      },
    ],
    edges: [],
    atoms: {
      surface: {
        atom_accent: {
          atomId: 'atom_accent',
          name: '主高亮电蓝',
          cssVar: '--kw-accent',
          value: '#3B82F6',
          unit: null,
          usedBy: ['eu_root_shell', 'eu_hero_story', 'eu_prism_stage', 'eu_folder_deck'],
          epistemic: { origin: 'observed', validation: 'verified', lineage },
        },
      },
      typography: {},
      layout: {},
      motion: {},
      spatial3d: {},
      narrative: {},
      evidence: {},
    },
    opaqueArtifactRefs: [],
    unresolvedRegions: [],
    assumptions: [],
  });
}

async function loadVeltrixContractForCompiler(): Promise<{
  raw: Record<string, unknown>;
  parsed: EUContractGraph;
}> {
  const raw = JSON.parse(await readFile(VELTRIX_CONTRACT_PATH, 'utf8')) as Record<string, unknown>;
  const direct = EUContractGraphSchema.safeParse(raw);
  if (direct.success) {
    return { raw, parsed: direct.data };
  }
  const compat = {
    ...raw,
    activeDomains: (raw.activeDomains as string[]).filter((d) => d !== 'visual'),
  };
  return { raw, parsed: EUContractGraphSchema.parse(compat) };
}

async function loadNarrativeShellFixture() {
  const contract = EUContractGraphSchema.parse(JSON.parse(await readFile(TALMO_CONTRACT_PATH, 'utf8')));
  const root = contract.nodes.find(({ id }) => id === contract.rootId)!;
  const atom = {
    atomId: narrativeHeadingId, name: 'Heading', cssVar: null, value: 'Original headline', unit: null,
    usedBy: [root.id], epistemic: root.epistemic,
  };
  root.atomRefs.push(narrativeHeadingId);
  contract.atoms.narrative[narrativeHeadingId] = atom;
  return { contract, atom, shellId: root.componentRef!.registryId };
}

describe('@kaiwu/compiler', () => {
  const compiler = createCompilerService();

  it('uses registry metadata in every compiler source instead of flagship or WebGL ID lists', async () => {
    const src = path.join(REPO_ROOT, 'packages/compiler/src');
    const files = (await readdir(src, { recursive: true })).filter((file) => /\.tsx?$/.test(file));
    for (const file of files) {
      expect(await readFile(path.join(src, file), 'utf8'), file).not.toMatch(/veltrix|talmo|WEBGL_REGISTRY_IDS/i);
    }
  });

  it('installComponents resolves dependencies cleanly and writes complete files to an empty outDir', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'kaiwu-install-test-'));
    try {
      const result = await compiler.installComponents({
        componentIds: ['@kaiwu/magnetic-folder-card', '@kaiwu/synced-prism-stage'],
        recipeId: 'tactile-editorial',
        outDir: tmpDir,
      });

      const paths = result.files.map((f) => f.path);
      expect(paths).toContain('components/magnetic-folder-card/index.tsx');
      expect(paths).toContain('components/synced-prism-stage/index.tsx');
      expect(paths).toContain('shared/webgl-singleton.ts');
      expect(paths).toContain('shared/hooks.ts');
      expect(paths).toContain('styles/kaiwu-tokens.css');
      expect(paths).toContain('components/index.ts');
      expect(result.npmDependencies).toContain('react');
      expect(result.npmDependencies).toContain('three');

      const tokensDisk = await readFile(path.join(tmpDir, 'styles/kaiwu-tokens.css'), 'utf8');
      expect(tokensDisk).toContain('--kw-bg: #090B10;');
      expect(tokensDisk).toContain('@media (prefers-reduced-motion: reduce)');
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('compileProjectScaffold defaults to clean production source (no bridge) and supports optional strict bridge mode', async () => {
    const contract = createSampleContract();
    const prod1 = await compiler.compileProjectScaffold(contract);
    const prod2 = await compiler.compileProjectScaffold(contract);

    expect(prod1.target).toBe('react-source');
    expect(prod1.artifactHash).toBe(prod2.artifactHash);
    expect(prod1.artifactHash).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(prod1.files.find((f) => f.path === 'src/lib/preview-bridge.ts')).toBeUndefined();
    expect(prod1.files.find((f) => f.path === 'src/lib/semantic-content.ts')).toBeUndefined();
    expect(prod1.files.find((f) => f.path === 'tsconfig.json')).toBeDefined();
    expect(prod1.files.find((f) => f.path === 'vite.config.ts')).toBeDefined();

    const pkg = JSON.parse(prod1.files.find((f) => f.path === 'package.json')!.content);
    expect(pkg.scripts).toEqual({ dev: 'vite', build: 'vite build', typecheck: 'tsc --noEmit' });
    expect(pkg.devDependencies.vite).toBeDefined();
    expect(pkg.devDependencies.typescript).toBeDefined();

    const withBridge = await compiler.compileProjectScaffold(contract, { includeBridge: true });
    const bridge = withBridge.files.find((f) => f.path === 'src/lib/preview-bridge.ts');
    expect(bridge).toBeDefined();
    expect(bridge!.content).toContain('http://127.0.0.1:4360');
    expect(bridge!.content).toContain('kaiwu-3.6');
    expect(bridge!.content).toContain('event.origin !== ALLOWED_CONTROL_ORIGIN');
    expect(bridge!.content).not.toContain("postMessage('*',");
    expect(bridge!.content).not.toContain('postMessage("*",');

    const appFile = prod1.files.find((f) => f.path === 'src/App.tsx');
    expect(appFile).toBeDefined();
    expect(appFile!.content).toContain('SyncedPrismStage');
    expect(appFile!.content).toContain('MagneticFolderCard');
  });

  it('buildSingleFileHtml outputs deterministic offline HTML with zero external http(s) resource links and zero forbidden copy', async () => {
    const contract = createSampleContract();
    const build1 = await compiler.buildSingleFileHtml({ contract, mode: 'dark', fontMode: 'none' });
    const build2 = await compiler.buildSingleFileHtml({ contract, mode: 'dark', fontMode: 'none' });
    const buildLowGpu = await compiler.buildSingleFileHtml({
      contract,
      mode: 'dark',
      lowGpu: true,
      fontMode: 'none',
    });

    expect(build1.artifactHash).toBe(build2.artifactHash);
    expect(build1.artifactHash).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(build1.artifactHash).not.toBe(buildLowGpu.artifactHash);

    expect(build1.html).toContain('<!doctype html>');
    expect(build1.html).toContain('@media (prefers-reduced-motion: reduce)');
    expect(build1.html).toContain('--kw-accent');
    expect(build1.html).toContain('eu_prism_stage');
    expect(build1.html).toContain('kaiwu-bootstrap');
    expect(build1.html).not.toMatch(/<(?:script|link|img|iframe)[^>]+(?:src|href)=["']https?:\/\//i);
    expect(build1.html).not.toMatch(/url\(\s*['"]?https?:\/\//i);

    for (const phrase of DEFAULT_FORBIDDEN_PHRASES) {
      expect(build1.html).not.toContain(phrase);
    }
  });

  it('generates a portable shell prop from the latest narrative atoms', async () => {
    const { contract, atom } = await loadNarrativeShellFixture();
    for (const headline of ['Original headline', 'Revised headline']) {
      atom.value = headline;
      const scaffold = await compiler.compileProjectScaffold(contract);
      const files = new Map(scaffold.files.map(({ path, content }) => [path, content]));
      const semanticSource = files.get('src/lib/semantic-content.ts');
      expect(semanticSource).toBeDefined();
      const json = semanticSource?.match(/^export const SEMANTIC_CONTENT = ([\s\S]+) as const;\s*$/)?.[1];
      expect(JSON.parse(json!)).toMatchObject({
        title: contract.title, narrativeAtoms: { [narrativeHeadingId]: headline },
      });
      expect(files.get('src/App.tsx')).toContain("import { SEMANTIC_CONTENT } from './lib/semantic-content.js';");
      expect(files.get('src/App.tsx')).toContain('semanticContent={SEMANTIC_CONTENT}');
      expectPortableSources(scaffold.files);
      const { dependencies } = JSON.parse(files.get('package.json')!);
      expect(Object.keys(dependencies).some((name) => name.startsWith('@kaiwu/'))).toBe(false);
    }
  });

  it('prerenders revised narrative atoms through the offline runtime shell prop', async () => {
    const { contract, atom, shellId } = await loadNarrativeShellFixture();
    const originalShell = COMPONENT_EXPORTS[shellId]!;
    // Observe the compiler-provided prop independently of the registered shell's copy.
    COMPONENT_EXPORTS[shellId] = ({ semanticContent }: { semanticContent?: SemanticContentPayload }) => {
      const heading = semanticContent?.narrativeAtoms[narrativeHeadingId];
      return createElement('p', { 'data-narrative-probe': '' }, typeof heading === 'string' ? heading : '');
    };

    try {
      for (const headline of ['Original headline', 'Revised headline']) {
        atom.value = headline;
        const { html } = await compiler.buildSingleFileHtml({ contract, renderMode: 'prerender', fontMode: 'none' });
        expect(html.match(/<p data-narrative-probe="">([^<]*)<\/p>/)?.[1]).toBe(headline);
        expect(html).not.toMatch(workspaceImport);
      }
    } finally {
      COMPONENT_EXPORTS[shellId] = originalShell;
    }
  });

  it('compiles flagship-veltrix-revenue into both clean React 19 source project and offline CSR/prerender single-file HTML', async () => {
    const { raw, parsed: veltrixContract } = await loadVeltrixContractForCompiler();

    expect(raw.schemaVersion).toBe('3.6.0');
    expect(raw.revision).toBe('v36-0001');
    expect(raw.activeDomains).toEqual(['uiux', 'visual']);
    expect(veltrixContract.nodes).toHaveLength(17);
    expect(veltrixContract.nodes.find((n) => n.id === 'eu_L2_vx_hero_mrr')?.mutable).toBe('LOCKED');
    expect(veltrixContract.nodes.find((n) => n.id === 'eu_L2_vx_pipeline')?.mutable).toBe('LOCKED');
    expect(veltrixContract.edges.filter((e) => (e.replayPlan?.steps.length ?? 0) > 0).length).toBeGreaterThanOrEqual(2);

    const scopedPatch = '@layer patch-eu {\n@scope ([data-eu-id="eu_L2_vx_kpi_primary"]) to ([data-eu-mutable="LOCKED"]) {\n  .vx-card { border-radius: 18px; }\n}\n}';

    const scaffold = await compiler.compileProjectScaffold(veltrixContract, {
      includeBridge: false,
      scopedPatchCss: scopedPatch,
    });
    const scaffoldPaths = scaffold.files.map((f) => f.path);
    expect(scaffoldPaths).toContain('package.json');
    expect(scaffoldPaths).toContain('tsconfig.json');
    expect(scaffoldPaths).toContain('vite.config.ts');
    expect(scaffoldPaths).toContain('src/styles/veltrix.css');
    expect(scaffoldPaths).toContain('src/styles/kaiwu-tokens.css');
    expect(scaffoldPaths).toContain('src/styles/kaiwu-patch.css');
    expect(scaffoldPaths).toContain('src/internal/theme-engine.ts');
    expect(scaffoldPaths).toContain('src/internal/layout-engine.ts');
    expect(scaffoldPaths).toContain('src/internal/veltrix-metrics.ts');
    expect(scaffoldPaths).toContain('src/components/veltrix-revenue-dashboard/index.tsx');
    expect(scaffoldPaths).toContain('src/components/segmented-arc-gauge/index.tsx');
    expect(scaffoldPaths).toContain('src/components/rounded-stacked-bars/index.tsx');
    expect(scaffoldPaths).not.toContain('src/lib/preview-bridge.ts');
    expect(scaffoldPaths.some((p) => p.endsWith('/manifest.ts'))).toBe(false);

    expectPortableSources(scaffold.files);

    const tokensCss = scaffold.files.find((f) => f.path === 'src/styles/kaiwu-tokens.css')!.content;
    expect(tokensCss).not.toContain('{"dark":');
    const appTsx = scaffold.files.find((f) => f.path === 'src/App.tsx')!.content;
    expect(appTsx).toContain('VeltrixRevenueDashboard');
    expect(appTsx).toContain('padding: 0');
    expect(appTsx).not.toContain('preview-bridge');

    const csrHtml = await compiler.buildSingleFileHtml({
      contract: veltrixContract,
      renderMode: 'csr',
      fontMode: 'inline',
      includeBridge: false,
    });
    expect(csrHtml.html).toContain('<div id="kaiwu-app"></div>');
    expect(csrHtml.html).toContain('data-kaiwu-fonts="inline"');
    expect(csrHtml.html).toContain('data:font/woff2;base64,');
    expect(csrHtml.html).toContain('@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;');
    const allCsrStyles = Array.from(
      csrHtml.html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi),
      (m) => m[1] ?? '',
    ).join('\n');
    expect(allCsrStyles).not.toContain('{"dark":');
    expect(csrHtml.html).not.toMatch(/<(?:script|link|img|iframe)[^>]+(?:src|href)=["']https?:\/\//i);
    expect(csrHtml.html).not.toMatch(/url\(\s*['"]?https?:\/\//i);
    const styleMatch = csrHtml.html.match(/<style id="kaiwu-veltrix-styles">([\s\S]*?)<\/style>/);
    expect(styleMatch).toBeTruthy();
    expect(styleMatch![1]).not.toMatch(/!important/i);

    const prerenderHtml = await compiler.buildSingleFileHtml({
      contract: veltrixContract,
      renderMode: 'prerender',
      fontMode: 'none',
      includeBridge: false,
      scopedPatchCss: scopedPatch,
    });
    expect(prerenderHtml.html).toContain('data-eu-id="eu_L0_vx_workspace"');
    expect(prerenderHtml.html).toContain('data-eu-id="eu_L2_vx_hero_mrr"');
    expect(prerenderHtml.html).toContain('data-eu-mutable="LOCKED"');
    expect(prerenderHtml.html).toContain('id="kaiwu-patch-eu"');
    expect(prerenderHtml.html).toContain('@scope ([data-eu-id="eu_L2_vx_kpi_primary"])');

    const previewHtml = await compiler.buildSingleFileHtml({
      contract: veltrixContract,
      renderMode: 'csr',
      fontMode: 'link',
      includeBridge: true,
      controlOrigin: 'http://127.0.0.1:4360',
    });
    expect(previewHtml.html).toContain('href="/fonts/kaiwu-fonts.css"');
    expect(previewHtml.html).toContain('"includeBridge":true');
  });

  it('exports the Talmo shell, shared engines and offline CSR/prerender without losing EU ownership', async () => {
    const contract = EUContractGraphSchema.parse(JSON.parse(await readFile(TALMO_CONTRACT_PATH, 'utf8')));
    expect(contract.activeDomains).toEqual(expect.arrayContaining(['uiux', 'visual']));
    const scaffold = await compiler.compileProjectScaffold(contract);
    const files = new Map(scaffold.files.map(({ path: filename, content }) => [filename, content]));
    expectPortableSources(scaffold.files);
    expect(files.has('src/components/dependency-gantt-board/index.tsx')).toBe(true);
    expect(files.get('src/main.tsx')).toContain("import './styles/talmo.css';");
    expect(files.get('src/styles/talmo.css')).toContain('@property');
    expect(files.get('src/styles/kaiwu-tokens.css')).toContain('@layer tokens');
    expect(files.get('src/App.tsx')).toContain('padding: 0');
    expect(files.has('src/lib/preview-bridge.ts')).toBe(false);
    const initialAttrs = ['data-theme="light"', 'data-palette="studio-sage"', 'data-view="studio"', 'data-board-mode="timeline"'];
    const indexTag = files.get('index.html')?.match(/<html\b[^>]*>/)?.[0];
    expect(indexTag).toContain('lang="en"');
    for (const attr of initialAttrs) expect(indexTag).toContain(attr);

    for (const renderMode of ['csr', 'prerender'] as const) {
      const { html } = await compiler.buildSingleFileHtml({ contract, renderMode, fontMode: 'inline' });
      expect(html).toContain('<style id="kaiwu-talmo-styles">');
      expect(html).toContain('data:font/woff2;base64,');
      const htmlTag = html.match(/<html\b[^>]*>/)?.[0];
      expect(htmlTag).toContain('data-kw-mode="light"');
      for (const attr of initialAttrs) expect(htmlTag).toContain(attr);
      const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
      expect(markup).not.toMatch(/\b(?:src|href)\s*=\s*['"]\s*(?:https?:)?\/\//i);
      expect(markup).not.toMatch(/url\(\s*['"]?(?:https?:)?\/\//i);
      expect(markup).not.toMatch(/!important/i);

      if (renderMode === 'csr') {
        expect(markup).toContain('<div id="kaiwu-app"></div>');
      } else {
        const rendered = markup.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
        const renderedIds = Array.from(rendered.matchAll(/\bdata-eu-id="([^"]+)"/g), (match) => match[1]);
        expect(renderedIds).toHaveLength(14);
        expect(renderedIds.sort()).toEqual(contract.nodes.filter((node) => node.rendered).map((node) => node.id).sort());
        const lockedIds = (rendered.match(/<[^>]+\bdata-eu-mutable="LOCKED"[^>]*>/g) ?? [])
          .map((tag) => tag.match(/\bdata-eu-id="([^"]+)"/)?.[1]);
        expect(lockedIds.sort()).toEqual(['eu_L2_tm_kpi_strip', 'eu_L2_tm_next_up']);
      }
    }
  });
});
