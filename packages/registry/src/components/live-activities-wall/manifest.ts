import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';
import { LIVE_ACTIVITIES_TOKENS, LAYOUTS, PALETTE_IDS } from './live-activities-theme.js';

export const LIVE_ACTIVITIES_TOKENS_REQUIRED = LIVE_ACTIVITIES_TOKENS;

export const liveActivitiesWallManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/live-activities-wall', slug: 'live-activities-wall', name: 'Live Activities · OLED 灵动微件墙',
  version: '3.6.0', category: 'shell-patterns', spatialTier: '2D',
  description: '观察与操作十五个共享时钟的灵动微件，按媒体、配送和健康状态聚焦读数与规格。', entryFile: 'index.tsx',
  dependencies: ['react'], registryDependencies: ['@kaiwu/refractive-glass-dock', '@kaiwu/exact-glyph-reel'],
  tokensRequired: ['--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-border', '--kw-ink',
    '--kw-ink-muted', '--kw-accent', '--kw-accent-ink', '--kw-font-sans', '--kw-font-mono'],
  controls: [
    { key: 'theme', label: '明暗模式', type: 'select', options: ['dark', 'light'], defaultValue: 'dark' },
    { key: 'palette', label: '展馆色板', type: 'select', options: PALETTE_IDS, defaultValue: 'oled-signal' },
    { key: 'layout', label: '舞台布局', type: 'select', options: LAYOUTS, defaultValue: 'wall' },
  ],
  physicsPresets: {
    snappy: { theme: 'dark', palette: 'oled-signal', layout: 'wall' },
    'heavy-glass': { theme: 'dark', palette: 'amber-carbon', layout: 'focus' },
    silk: { theme: 'light', palette: 'ceramic-light', layout: 'compact' },
  },
  degradation: {
    reducedMotion: '停止帧时钟并即时展示所选状态，保留所有读数、键盘操作、检查器与导出。',
    lowGpu: '保留矢量与实色层次，减去滤镜和投影。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'UI-04', 'WB-01', 'WB-02', 'V-01', 'V-02', 'V-03'],
  defaultEuRole: 'application',
  shellMeta: {
    selfContained: true, layered: true, htmlLang: 'en', styleId: 'kaiwu-live-activities-styles', styleFilename: 'live-activities.css',
    htmlAttrMap: { theme: 'data-theme', palette: 'data-palette', layout: 'data-layout' },
    defaultHtmlAttrs: { 'data-theme': 'dark', 'data-palette': 'oled-signal', 'data-layout': 'wall' },
  },
});
