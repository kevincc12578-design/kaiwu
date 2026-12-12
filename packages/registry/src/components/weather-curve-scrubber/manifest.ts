import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const weatherCurveScrubberManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/weather-curve-scrubber',
  slug: 'weather-curve-scrubber',
  name: 'Weather Curve Scrubber',
  version: '3.6.0',
  category: 'primitives',
  spatialTier: '2D',
  description:
    '24 小时天气温度折线交互卡片：沿温度曲线拖动或键盘微调时刻，物理弹簧同步驱动大字号温度、天空多色天光渐变、天气描述与时间浮标位置。',
  entryFile: 'index.tsx',
  dependencies: ['react'],
  registryDependencies: ['@kaiwu/blur-text-morph'],
  tokensRequired: [
    '--kw-surface',
    '--kw-border',
    '--kw-ink',
    '--kw-ink-muted',
    '--kw-radius-md',
    '--kw-radius-lg',
    '--kw-font-sans',
    '--kw-font-mono',
  ],
  controls: [
    {
      key: 'hourIndex',
      label: '时刻采样点',
      type: 'range',
      min: 0,
      max: 8,
      step: 1,
      defaultValue: 2,
    },
    {
      key: 'city',
      label: '城市',
      type: 'select',
      options: ['Seoul', 'Tokyo', 'Zurich'],
      defaultValue: 'Seoul',
    },
  ],
  physicsPresets: {
    snappy: { hourIndex: 2, city: 'Seoul' },
    'heavy-glass': { hourIndex: 5, city: 'Seoul' },
    silk: { hourIndex: 6, city: 'Tokyo' },
  },
  degradation: {
    reducedMotion: '关闭温度滚转、浮标缓动与背景渐变插值，0ms 切换到选定时刻气候。',
    lowGpu: '纯 SVG 贝塞尔折线与单层 CSS 线性背景渐变，零滤镜开销。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02', 'M-01', 'M-02', 'M-03', 'M-04'],
  defaultEuRole: 'weather_curve_scrubber',
});
