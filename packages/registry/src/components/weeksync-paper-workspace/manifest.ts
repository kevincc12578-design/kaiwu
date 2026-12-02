import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';
import { WEEKSYNC_LAYOUTS, WEEKSYNC_PALETTE_ORDER } from './weeksync-theme.js';
export { WEEKSYNC_TOKENS_REQUIRED } from './weeksync-theme.js';

export const weeksyncPaperWorkspaceManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/weeksync-paper-workspace',
  slug: 'weeksync-paper-workspace',
  name: 'WeekSync 纸感团队排班台',
  version: '3.6.0',
  category: 'shell-patterns',
  spatialTier: '2D',
  description: '按成员分配三个项目的工作块，并核对个人负荷和团队余量。',
  entryFile: 'index.tsx',
  dependencies: ['react'],
  registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel'],
  tokensRequired: ['--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono'],
  controls: [
    { key: 'theme', label: 'Theme', type: 'select', options: ['light', 'dark'], defaultValue: 'light' },
    { key: 'palette', label: 'Palette', type: 'select', options: [...WEEKSYNC_PALETTE_ORDER], defaultValue: 'oat-cream' },
    { key: 'layout', label: 'Layout', type: 'select', options: [...WEEKSYNC_LAYOUTS], defaultValue: 'weeks' },
  ],
  physicsPresets: {
    snappy: { theme: 'light', palette: 'oat-cream', layout: 'weeks' },
    silk: { theme: 'light', palette: 'sage-linen', layout: 'days' },
    'heavy-glass': { theme: 'dark', palette: 'charcoal-vellum', layout: 'compact' },
  },
  degradation: {
    reducedMotion: '立即更新布局和读数，停用导航放大与过渡动效。',
    lowGpu: '使用平面纸色并减少阴影合成。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'V-01', 'V-02', 'V-03'],
  defaultEuRole: 'application',
  shellMeta: {
    selfContained: true,
    styleId: 'kaiwu-weeksync-styles',
    styleFilename: 'weeksync.css',
    layered: true,
    htmlLang: 'en',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'light', 'data-palette': 'oat-cream', 'data-layout': 'weeks' },
  },
});
