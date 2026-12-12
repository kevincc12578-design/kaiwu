import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const commuteRouteSwitcherManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/commute-route-switcher',
  slug: 'commute-route-switcher',
  name: 'Commute Route Switcher',
  version: '3.6.0',
  category: 'primitives',
  spatialTier: '2D',
  description:
    '通勤路线方式联动卡片（Drive / Transit / Walk / Bike）：弹簧滑动药丸分段器实时联动大字号耗时数字滚轮、路线彩条样式、到达时间与路况说明。',
  entryFile: 'index.tsx',
  dependencies: ['react'],
  registryDependencies: ['@kaiwu/blur-text-morph'],
  tokensRequired: [
    '--kw-surface',
    '--kw-surface-elevated',
    '--kw-border',
    '--kw-ink',
    '--kw-ink-muted',
    '--kw-accent',
    '--kw-accent-ink',
    '--kw-radius-sm',
    '--kw-radius-md',
    '--kw-radius-lg',
    '--kw-font-sans',
    '--kw-font-mono',
  ],
  controls: [
    {
      key: 'mode',
      label: '出行方式',
      type: 'select',
      options: ['drive', 'transit', 'walk', 'bike'],
      defaultValue: 'drive',
    },
    {
      key: 'destination',
      label: '目的地',
      type: 'select',
      options: ['Work · 535 Mission St', 'Studio · 240 Brannan St'],
      defaultValue: 'Work · 535 Mission St',
    },
  ],
  physicsPresets: {
    snappy: { mode: 'drive', destination: 'Work · 535 Mission St' },
    'heavy-glass': { mode: 'walk', destination: 'Work · 535 Mission St' },
    silk: { mode: 'bike', destination: 'Studio · 240 Brannan St' },
  },
  degradation: {
    reducedMotion: '关闭药丸滑块与数字过渡动画，0ms 同步通勤耗时、到达时间与路线条。',
    lowGpu: '纯 2D transform 与 SVG 矢量路线条，零滤镜负担。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02', 'M-01', 'M-02', 'M-03', 'M-04'],
  defaultEuRole: 'commute_route_switcher',
});
