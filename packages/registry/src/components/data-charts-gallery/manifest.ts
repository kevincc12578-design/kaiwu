import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';
import { DATA_CHARTS_TOKENS, LAYOUTS, PALETTE_IDS } from './data-charts-theme.js';

export const DATA_CHARTS_TOKENS_REQUIRED = DATA_CHARTS_TOKENS;

export const dataChartsGalleryManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/data-charts-gallery', slug: 'data-charts-gallery', name: 'One Dataset · 十二幅动态图谱',
  version: '3.6.0', category: 'shell-patterns', spatialTier: '2D',
  description: '按昼夜色谱追踪每小时访客在十二种图形间的变形，检视数据与编码并导出图谱索引。', entryFile: 'index.tsx',
  dependencies: ['react'], registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel'],
  tokensRequired: ['--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono'],
  controls: [
    { key: 'theme', label: '明暗模式', type: 'select', options: ['dark', 'light'], defaultValue: 'dark' },
    { key: 'palette', label: '展馆色板', type: 'select', options: PALETTE_IDS, defaultValue: 'midnight-spectrum' },
    { key: 'layout', label: '舞台布局', type: 'select', options: LAYOUTS, defaultValue: 'gallery' },
  ],
  physicsPresets: {
    snappy: { theme: 'dark', palette: 'midnight-spectrum', layout: 'gallery' },
    'heavy-glass': { theme: 'dark', palette: 'ocean-telemetry', layout: 'spotlight' },
    silk: { theme: 'light', palette: 'editorial-print', layout: 'compact' },
  },
  degradation: {
    reducedMotion: '停止帧时钟并即时展示所选状态，保留所有读数、键盘操作、检查器与导出。',
    lowGpu: '保留矢量与实色层次，减去滤镜和投影。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'WB-01', 'WB-02', 'V-01', 'V-02', 'V-03'],
  defaultEuRole: 'application',
  shellMeta: {
    selfContained: true, layered: true, htmlLang: 'en', styleId: 'kaiwu-data-charts-styles', styleFilename: 'data-charts.css',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'midnight-spectrum', 'data-layout': 'gallery' },
  },
});
