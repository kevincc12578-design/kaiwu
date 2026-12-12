import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const inlineStackConfirmManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/inline-stack-confirm',
  slug: 'inline-stack-confirm',
  name: 'Inline Stack Confirm',
  version: '3.6.0',
  category: 'primitives',
  spatialTier: '2D',
  description:
    '文件多选与原地叠牌批量删除确认器：选中文件后点击 Delete 不弹 Modal，而是将待删条目原地叠拢压缩为一张深色确认卡，未选中条目稳留下方，确认后支持一键 Undo 恢复。',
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
      key: 'initialSelectedCount',
      label: '默认勾选数',
      type: 'range',
      min: 0,
      max: 4,
      step: 1,
      defaultValue: 3,
    },
    {
      key: 'confirmOpen',
      label: '叠牌确认态',
      type: 'boolean',
      defaultValue: false,
    },
  ],
  physicsPresets: {
    snappy: { initialSelectedCount: 3, confirmOpen: false },
    'heavy-glass': { initialSelectedCount: 3, confirmOpen: true },
    silk: { initialSelectedCount: 1, confirmOpen: false },
  },
  degradation: {
    reducedMotion: '关闭叠牌缩放与位移过渡，0ms 切换待删确认栏与撤销恢复态。',
    lowGpu: '关闭阴影叠层深度，保持清晰高对比度原位确认卡片。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02', 'M-01', 'M-02', 'M-03', 'M-04'],
  defaultEuRole: 'inline_stack_confirm',
});
