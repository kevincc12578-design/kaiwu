import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';
import { KINETIX_COLOR_TOKENS, KINETIX_STATIC_TOKENS, LAYOUT_IDS, PALETTE_IDS } from './kinetix-theme.js';

export const KINETIX_TOKENS_REQUIRED = [...KINETIX_COLOR_TOKENS, ...Object.keys(KINETIX_STATIC_TOKENS)] as const;

export const kinetixComputeStudioManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/kinetix-compute-studio',
  slug: 'kinetix-compute-studio',
  name: 'Kinetix Compute Studio',
  version: '3.6.0',
  category: 'shell-patterns',
  spatialTier: '2D',
  description: '东亚推理集群的暗金光学工作台，连接六路算力导航、Token 遥测、缓存显存仪表与压测队列。',
  entryFile: 'index.tsx',
  dependencies: ['react'],
  registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel'],
  tokensRequired: [
    '--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono',
  ],
  controls: [
    { key: 'theme', label: '明暗模式', type: 'select', options: ['dark', 'light'], defaultValue: 'dark' },
    { key: 'palette', label: '仪表色板', type: 'select', options: PALETTE_IDS, defaultValue: 'obsidian-amber' },
    { key: 'layout', label: '仪表布局', type: 'select', options: LAYOUT_IDS, defaultValue: 'telemetry' },
  ],
  physicsPresets: {
    snappy: { theme: 'dark', palette: 'obsidian-amber', layout: 'telemetry' },
    'heavy-glass': { theme: 'dark', palette: 'jade-cryo', layout: 'focus' },
    silk: { theme: 'light', palette: 'ceramic-gold', layout: 'compact' },
  },
  degradation: {
    reducedMotion: '使用静态读数、即时布局与静态刻度，保留键盘操作和任务结果。',
    lowGpu: '使用实色仪表表面、静态数字与单层图表。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'V-01', 'V-02', 'V-03'],
  defaultEuRole: 'application',
  shellMeta: {
    selfContained: true, styleId: 'kaiwu-kinetix-styles', styleFilename: 'kinetix.css', layered: true,
    htmlLang: 'zh-CN', htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'obsidian-amber', 'data-layout': 'telemetry' },
  },
});
