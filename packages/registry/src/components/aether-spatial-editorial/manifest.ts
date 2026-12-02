import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const AETHER_TOKENS_REQUIRED = [
  '--ae-bg', '--ae-surface', '--ae-elevated', '--ae-ink',
  '--ae-muted', '--ae-line', '--ae-accent', '--ae-accent-ink',
  '--ae-drawing', '--ae-trace', '--ae-metal', '--ae-core',
  '--ae-font-display', '--ae-font-body', '--ae-font-mono', '--ae-gutter',
  '--ae-gap', '--ae-radius', '--ae-ease', '--ae-flip-duration',
] as const;

export const aetherSpatialEditorialManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/aether-spatial-editorial',
  slug: 'aether-spatial-editorial',
  name: 'Aether Spatial Studio · 空间建筑图册',
  version: '3.6.0',
  category: 'tactile-3d',
  spatialTier: 'DOM_SYNCED_3D',
  description: '折光展厅轴测剖面、镂空双核棱晶、四种表面处理与六座建成空间组成的交互建筑图册。',
  entryFile: 'index.tsx',
  dependencies: ['react'],
  registryDependencies: ['@kaiwu/exact-glyph-reel'],
  tokensRequired: ['--kw-ink', '--kw-ink-muted', '--kw-surface', '--kw-surface-elevated', '--kw-border',
    '--kw-font-sans', '--kw-font-mono', '--kw-radius-sm', '--kw-radius-lg'],
  controls: [
    { key: 'theme', label: '图册明暗', type: 'select', options: ['dark', 'light'], defaultValue: 'dark' },
    { key: 'palette', label: '建筑材质', type: 'select', options: ['obsidian-titanium', 'brushed-brass', 'frosted-silica', 'blueprint-grid'], defaultValue: 'obsidian-titanium' },
    { key: 'layout', label: '图册版式', type: 'select', options: ['monograph', 'matrix', 'compact'], defaultValue: 'monograph' },
  ],
  physicsPresets: {
    snappy: { theme: 'dark', palette: 'blueprint-grid', layout: 'matrix' },
    'heavy-glass': { theme: 'dark', palette: 'obsidian-titanium', layout: 'monograph' },
    silk: { theme: 'light', palette: 'frosted-silica', layout: 'compact' },
  },
  degradation: {
    reducedMotion: '冻结自动旋转与版式补间，可用方向键逐步调整棱晶视角。',
    lowGpu: '在画布原位显示晶壳及内核建筑剖面，材料、搜索和委托书仍可操作。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'WB-01', 'WB-02', 'S3D-01', 'S3D-02', 'S3D-03', 'S3D-04', 'V-01', 'V-02', 'V-03'],
  defaultEuRole: 'document',
  shellMeta: {
    selfContained: true, styleId: 'kaiwu-aether-styles', styleFilename: 'aether.css', layered: true, htmlLang: 'zh-CN',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'obsidian-titanium', 'data-layout': 'monograph' },
  },
});
