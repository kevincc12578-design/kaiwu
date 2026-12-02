import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';
import { POOLSUITE_LAYOUTS, POOLSUITE_PALETTE_ORDER, POOLSUITE_TOKENS_REQUIRED } from './poolsuite-theme.js';

export { POOLSUITE_TOKENS_REQUIRED };

export const poolsuiteRetroDesktopManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/poolsuite-retro-desktop', slug: 'poolsuite-retro-desktop', name: 'Poolsuite OS 9 复古夏日桌面', version: '3.6.0',
  category: 'shell-patterns', spatialTier: '2D', entryFile: 'index.tsx',
  description: '以奶油色点阵桌布、条纹标题栏与实心蓝色传输键组织一张夏日广播桌面。',
  dependencies: ['react'],
  registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel', '@kaiwu/segmented-arc-gauge'],
  tokensRequired: ['--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono'],
  controls: [
    { key: 'theme', label: 'Theme', type: 'select', options: ['light', 'dark'], defaultValue: 'light' },
    { key: 'palette', label: 'Palette', type: 'select', options: [...POOLSUITE_PALETTE_ORDER], defaultValue: 'malibu-peach' },
    { key: 'layout', label: 'Layout', type: 'select', options: [...POOLSUITE_LAYOUTS], defaultValue: 'desktop' },
  ],
  physicsPresets: {
    snappy: { theme: 'light', palette: 'malibu-peach', layout: 'desktop' },
    'heavy-glass': { theme: 'dark', palette: 'tokyo-mint', layout: 'deck' },
    silk: { theme: 'light', palette: 'platinum-nine', layout: 'compact' },
  },
  degradation: { reducedMotion: '静态切换布局、指标与控件状态。', lowGpu: '使用静态材质与读数。' },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'V-01', 'V-02', 'V-03'], defaultEuRole: 'application',
  shellMeta: {
    selfContained: true, styleId: 'kaiwu-poolsuite-styles', styleFilename: 'poolsuite.css', layered: true, htmlLang: 'en',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'light', 'data-palette': 'malibu-peach', 'data-layout': 'desktop' },
  },
});
