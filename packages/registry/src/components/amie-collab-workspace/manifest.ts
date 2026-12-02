import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';
import { AMIE_LAYOUTS, AMIE_PALETTE_ORDER } from './amie-theme.js';
export { AMIE_TOKENS_REQUIRED } from './amie-theme.js';

export const amieCollabWorkspaceManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/amie-collab-workspace',
  slug: 'amie-collab-workspace',
  name: 'Amie 协作排程工作台',
  version: '3.6.0',
  category: 'shell-patterns',
  spatialTier: '2D',
  description: '将会议中的行动项排入本周日程，并汇总已承诺的工时。',
  entryFile: 'index.tsx',
  dependencies: ['react'],
  registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel'],
  tokensRequired: ['--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono'],
  controls: [
    { key: 'theme', label: 'Theme', type: 'select', options: ['light', 'dark'], defaultValue: 'light' },
    { key: 'palette', label: 'Palette', type: 'select', options: [...AMIE_PALETTE_ORDER], defaultValue: 'coral-paper' },
    { key: 'layout', label: 'Layout', type: 'select', options: [...AMIE_LAYOUTS], defaultValue: 'split' },
  ],
  physicsPresets: {
    snappy: { theme: 'light', palette: 'coral-paper', layout: 'split' },
    silk: { theme: 'light', palette: 'indigo-calm', layout: 'planner' },
    'heavy-glass': { theme: 'dark', palette: 'meadow-night', layout: 'compact' },
  },
  degradation: {
    reducedMotion: '立即更新布局和读数，停用导航放大与过渡动效。',
    lowGpu: '使用平面纸色并减少阴影合成。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'V-01', 'V-02', 'V-03'],
  defaultEuRole: 'application',
  shellMeta: {
    selfContained: true,
    styleId: 'kaiwu-amie-styles',
    styleFilename: 'amie.css',
    layered: true,
    htmlLang: 'en',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'light', 'data-palette': 'coral-paper', 'data-layout': 'split' },
  },
});
