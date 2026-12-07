import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const ATELIER_TOKENS_REQUIRED = [
  '--at-canvas',
  '--at-paper',
  '--at-wash',
  '--at-edge',
  '--at-ink',
  '--at-muted',
  '--at-lacquer',
  '--at-lacquer-ink',
  '--at-cinnabar',
  '--at-jade',
  '--at-bronze',
  '--at-gold',
  '--at-mist',
  '--at-rose',
  '--at-font-body',
  '--at-font-display',
  '--at-panel-radius',
  '--at-dock-width',
  '--at-gap',
  '--at-ease',
] as const;

export const atelierOsWorkspaceManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/atelier-os-workspace',
  slug: 'atelier-os-workspace',
  name: '霁云 Atelier OS 暖玉折光工作台',
  version: '3.6.0',
  category: 'shell-patterns',
  spatialTier: '2D',
  description: '以宣纸、朱漆和青玉呈现设计事务所的委任、审稿日历、账务与交付档案。',
  entryFile: 'index.tsx',
  dependencies: ['react'],
  registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel'],
  tokensRequired: [
    '--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono',
  ],
  controls: [
    { key: 'theme', label: '明暗模式', type: 'select', options: ['light', 'dark'], defaultValue: 'light' },
    { key: 'palette', label: '材质色板', type: 'select', options: ['warm-jade', 'cinnabar-porcelain', 'celadon-ink'], defaultValue: 'warm-jade' },
    { key: 'layout', label: '案台布局', type: 'select', options: ['studio', 'focus', 'compact'], defaultValue: 'studio' },
  ],
  physicsPresets: {
    snappy: { theme: 'light', palette: 'warm-jade', layout: 'studio' },
    'heavy-glass': { theme: 'dark', palette: 'cinnabar-porcelain', layout: 'focus' },
    silk: { theme: 'light', palette: 'celadon-ink', layout: 'compact' },
  },
  degradation: {
    reducedMotion: '静态呈现轨道与数值，布局和日期选择立即更新。',
    lowGpu: '关闭折光滤镜、投影和数字滚动。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'V-01', 'V-02', 'V-03'],
  defaultEuRole: 'application',
  shellMeta: {
    selfContained: true, styleId: 'kaiwu-atelier-styles', styleFilename: 'atelier.css',
    layered: true, htmlLang: 'zh-CN',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'light', 'data-palette': 'warm-jade', 'data-layout': 'studio' },
  },
});
