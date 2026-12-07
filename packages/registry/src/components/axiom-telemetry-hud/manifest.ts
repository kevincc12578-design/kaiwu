import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';
import { AXIOM_LAYOUTS, AXIOM_PALETTE_ORDER, AXIOM_TOKENS_REQUIRED } from './axiom-theme.js';

export { AXIOM_TOKENS_REQUIRED };

export const axiomTelemetryHudManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/axiom-telemetry-hud', slug: 'axiom-telemetry-hud', name: 'Axiom 遥测查询工作台', version: '3.6.0',
  category: 'shell-patterns', spatialTier: '2D', entryFile: 'index.tsx',
  description: '在暗色坐标纸上用刻度、细线和单一橙色标出时间分布、查询状态与异常事件。',
  dependencies: ['react'],
  registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel'],
  tokensRequired: ['--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono'],
  controls: [
    { key: 'theme', label: 'Theme', type: 'select', options: ['light', 'dark'], defaultValue: 'dark' },
    { key: 'palette', label: 'Palette', type: 'select', options: [...AXIOM_PALETTE_ORDER], defaultValue: 'void-ember' },
    { key: 'layout', label: 'Layout', type: 'select', options: [...AXIOM_LAYOUTS], defaultValue: 'console' },
  ],
  physicsPresets: {
    snappy: { theme: 'dark', palette: 'void-ember', layout: 'console' },
    'heavy-glass': { theme: 'dark', palette: 'cobalt-trace', layout: 'stream' },
    silk: { theme: 'light', palette: 'paper-console', layout: 'compact' },
  },
  degradation: { reducedMotion: '静态切换布局、指标与控件状态。', lowGpu: '使用静态材质与读数。' },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'V-01', 'V-02', 'V-03'], defaultEuRole: 'application',
  shellMeta: {
    selfContained: true, styleId: 'kaiwu-axiom-styles', styleFilename: 'axiom.css', layered: true, htmlLang: 'en',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'void-ember', 'data-layout': 'console' },
  },
});
