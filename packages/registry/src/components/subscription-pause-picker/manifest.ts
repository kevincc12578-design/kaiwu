import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const subscriptionPausePickerManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/subscription-pause-picker',
  slug: 'subscription-pause-picker',
  name: 'Subscription Pause Picker',
  version: '3.6.0',
  category: 'primitives',
  spatialTier: '2D',
  description:
    '订阅暂停时长联动卡片（1 / 2 / 3 months）：弹簧分段滑块同步驱动顶部扣款日期消融切换、6 个月日历网格绿色高亮框平滑平移、跳过月删除线、节省金额与主按钮文案变形。',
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
      key: 'pauseMonths',
      label: '暂停月数',
      type: 'select',
      options: ['1', '2', '3'],
      defaultValue: '1',
    },
    {
      key: 'monthlyPrice',
      label: '月费金额',
      type: 'range',
      min: 8,
      max: 49,
      step: 1,
      defaultValue: 12,
      unit: '$',
    },
  ],
  physicsPresets: {
    snappy: { pauseMonths: '1', monthlyPrice: 12 },
    'heavy-glass': { pauseMonths: '2', monthlyPrice: 12 },
    silk: { pauseMonths: '3', monthlyPrice: 19 },
  },
  degradation: {
    reducedMotion: '关闭高亮日历框平移、滑块与日期模糊切换，0ms 同步下次扣款月与节省总额。',
    lowGpu: '纯 2D transform 平移与高对比色块，零滤镜消耗。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02', 'M-01', 'M-02', 'M-03', 'M-04'],
  defaultEuRole: 'subscription_pause_picker',
});
