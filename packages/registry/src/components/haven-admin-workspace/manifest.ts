import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const HAVEN_TOKENS_REQUIRED = [
  '--hv-room-from',
  '--hv-room-to',
  '--hv-glass-window',
  '--hv-glass-card',
  '--hv-border',
  '--hv-ink',
  '--hv-muted',
  '--hv-accent',
  '--hv-accent-ink',
  '--hv-positive',
  '--hv-danger',
  '--hv-dock-bg',
  '--hv-dock-border',
  '--hv-dock-active-bg',
  '--hv-dock-backplate-bg',
  '--hv-dock-w',
  '--hv-font-sans',
  '--hv-radius',
  '--hv-gap',
  '--hv-ease',
] as const;

export const havenAdminWorkspaceManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/haven-admin-workspace',
  slug: 'haven-admin-workspace',
  name: 'Haven Spatial Glass Admin',
  version: '3.6.0',
  category: 'shell-patterns',
  spatialTier: '2D',
  description: '空间玻璃运营工作台，包含九路磁吸导航、季度目标表盘、商业审批、实时遥测与通话波形。',
  entryFile: 'index.tsx',
  dependencies: ['react'],
  registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel'],
  tokensRequired: [
    '--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono',
  ],
  controls: [
    { key: 'theme', label: '明暗模式', type: 'select', options: ['dark', 'light'], defaultValue: 'dark' },
    {
      key: 'palette', label: '空间玻璃色板', type: 'select',
      options: ['glacier-glass', 'obsidian-mint', 'alabaster-ice'], defaultValue: 'glacier-glass',
    },
    { key: 'layout', label: '工作台布局', type: 'select', options: ['bento', 'focus', 'ops'], defaultValue: 'bento' },
  ],
  physicsPresets: {
    snappy: { theme: 'dark', palette: 'glacier-glass', layout: 'bento' },
    'heavy-glass': { theme: 'dark', palette: 'obsidian-mint', layout: 'focus' },
    silk: { theme: 'light', palette: 'alabaster-ice', layout: 'ops' },
  },
  degradation: {
    reducedMotion: '关闭 FLIP、边缘追光、磁吸缩放及数字滚动，保留完整功能。',
    lowGpu: '关闭背景模糊和大面积阴影，保留色板与对比度。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'V-01', 'V-02', 'V-03'],
  defaultEuRole: 'application',
  shellMeta: {
    selfContained: true,
    styleId: 'kaiwu-haven-styles',
    styleFilename: 'haven.css',
    layered: true,
    htmlLang: 'en',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'glacier-glass', 'data-layout': 'bento' },
  },
});
