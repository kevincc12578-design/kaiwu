import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';
import { DAYLIGHT_LAYOUTS, DAYLIGHT_PALETTE_ORDER } from './daylight-theme.js';
export { DAYLIGHT_TOKENS_REQUIRED } from './daylight-theme.js';

export const daylightEinkWorkspaceManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/daylight-eink-workspace',
  slug: 'daylight-eink-workspace',
  name: 'Daylight 墨水屏研读台',
  version: '3.6.0',
  category: 'shell-patterns',
  spatialTier: '2D',
  description: '在可调琥珀纸面上研读、剪藏摘录，回顾阅读时长与专注分布。',
  entryFile: 'index.tsx',
  dependencies: ['react'],
  registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel'],
  tokensRequired: ['--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono'],
  controls: [
    { key: 'theme', label: 'Theme', type: 'select', options: ['light', 'dark'], defaultValue: 'light' },
    { key: 'palette', label: 'Palette', type: 'select', options: [...DAYLIGHT_PALETTE_ORDER], defaultValue: 'amber-paper' },
    { key: 'layout', label: 'Layout', type: 'select', options: [...DAYLIGHT_LAYOUTS], defaultValue: 'reader' },
  ],
  physicsPresets: {
    snappy: { theme: 'light', palette: 'amber-paper', layout: 'reader' },
    silk: { theme: 'light', palette: 'snow-ink', layout: 'analytics' },
    'heavy-glass': { theme: 'dark', palette: 'inverted-obsidian', layout: 'compact' },
  },
  degradation: {
    reducedMotion: '立即更新布局和读数，停用导航放大与过渡动效。',
    lowGpu: '使用平面纸色并减少阴影合成。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'V-01', 'V-02', 'V-03'],
  defaultEuRole: 'application',
  shellMeta: {
    selfContained: true,
    styleId: 'kaiwu-daylight-styles',
    styleFilename: 'daylight.css',
    layered: true,
    htmlLang: 'en',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'light', 'data-palette': 'amber-paper', 'data-layout': 'reader' },
  },
});
