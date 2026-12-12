import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const morphActionButtonManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/morph-action-button',
  slug: 'morph-action-button',
  name: 'Morph Action Button',
  version: '3.6.0',
  category: 'primitives',
  spatialTier: '2D',
  description:
    '原地多态形变按钮（Idle / Loading / Success / Error）：采用零布局抖动固定锚槽、blur-dissolve 文本消融与物理弹簧反馈，严格遵守 Motion Craft Gate 合成层规范。',
  entryFile: 'index.tsx',
  dependencies: ['react'],
  registryDependencies: [],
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
  ],
  controls: [
    {
      key: 'phase',
      label: '交互状态',
      type: 'select',
      options: ['idle', 'loading', 'success', 'error'],
      defaultValue: 'idle',
    },
    {
      key: 'springPreset',
      label: '弹簧阻尼',
      type: 'select',
      options: ['snappy', 'tactile', 'smooth', 'bouncy'],
      defaultValue: 'snappy',
    },
    {
      key: 'pill',
      label: '药丸造型',
      type: 'boolean',
      defaultValue: false,
    },
  ],
  physicsPresets: {
    snappy: { phase: 'idle', springPreset: 'snappy', pill: false },
    'heavy-glass': { phase: 'loading', springPreset: 'smooth', pill: true },
    silk: { phase: 'success', springPreset: 'tactile', pill: true },
  },
  degradation: {
    reducedMotion: '关闭加载旋转、错误横抖与模糊消融，0ms 瞬时切换目标状态与清晰文案。',
    lowGpu: '关闭 blur 滤镜，仅保留 opacity 交叉切换与纯 2D transform 反馈。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02', 'M-01', 'M-02', 'M-03', 'M-04'],
  defaultEuRole: 'morph_action_button',
});
