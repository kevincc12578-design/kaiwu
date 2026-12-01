import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FORBIDDEN_PHRASES,
  EUContractGraphSchema,
  type EUContractGraph,
} from '@kaiwu/core-contracts';
import { createCompilerService } from '../src/index.js';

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
        level: 'L2',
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

describe('@kaiwu/compiler', () => {
  const compiler = createCompilerService();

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

  it('compileProjectScaffold generates React scaffold with strict 127.0.0.1:4360 MessageChannel bridge and deterministic hash', async () => {
    const contract = createSampleContract();
    const res1 = await compiler.compileProjectScaffold(contract);
    const res2 = await compiler.compileProjectScaffold(contract);

    expect(res1.target).toBe('react-source');
    expect(res1.artifactHash).toBe(res2.artifactHash);
    expect(res1.artifactHash).toMatch(/^sha256:[0-9a-f]{64}$/);

    const bridge = res1.files.find((f) => f.path === 'src/lib/preview-bridge.ts');
    expect(bridge).toBeDefined();
    expect(bridge!.content).toContain('http://127.0.0.1:4360');
    expect(bridge!.content).toContain('kaiwu-3.6');
    expect(bridge!.content).toContain('event.origin !== ALLOWED_CONTROL_ORIGIN');
    expect(bridge!.content).not.toContain("postMessage('*',");
    expect(bridge!.content).not.toContain('postMessage("*",');

    const appFile = res1.files.find((f) => f.path === 'src/App.tsx');
    expect(appFile).toBeDefined();
    expect(appFile!.content).toContain('SyncedPrismStage');
    expect(appFile!.content).toContain('MagneticFolderCard');
  });

  it('buildSingleFileHtml outputs deterministic offline HTML with zero external http(s) resource links and zero forbidden copy', async () => {
    const contract = createSampleContract();
    const build1 = await compiler.buildSingleFileHtml({ contract, mode: 'dark' });
    const build2 = await compiler.buildSingleFileHtml({ contract, mode: 'dark' });
    const buildLowGpu = await compiler.buildSingleFileHtml({
      contract,
      mode: 'dark',
      lowGpu: true,
    });

    expect(build1.artifactHash).toBe(build2.artifactHash);
    expect(build1.artifactHash).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(build1.artifactHash).not.toBe(buildLowGpu.artifactHash);

    expect(build1.html).toContain('<!doctype html>');
    expect(build1.html).toContain('@media (prefers-reduced-motion: reduce)');
    expect(build1.html).toContain('--kw-accent');
    expect(build1.html).toContain('eu_prism_stage');
    expect(build1.html).toContain('kaiwu-bootstrap');

    // Zero external http(s):// resource URLs
    expect(build1.html).not.toMatch(/<(?:script|link|img|iframe)[^>]+(?:src|href)=["']https?:\/\//i);
    expect(build1.html).not.toMatch(/url\(\s*['"]?https?:\/\//i);

    for (const phrase of DEFAULT_FORBIDDEN_PHRASES) {
      expect(build1.html).not.toContain(phrase);
    }
  });
});
