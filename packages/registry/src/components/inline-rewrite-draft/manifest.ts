import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const inlineRewriteDraftManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/inline-rewrite-draft',
  slug: 'inline-rewrite-draft',
  name: 'Inline Rewrite Draft',
  version: '3.6.0',
  category: 'primitives',
  spatialTier: '2D',
  description:
    'AI 文档行内改写建议卡片：在原始草稿与 3 档 AI 润色建议间切换或一键采纳，采用 blur-dissolve 文本消融变形替代生硬重排，底部字数统计物理弹簧同步滚动。',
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
      key: 'tone',
      label: '改写风格',
      type: 'select',
      options: ['original', 'concise', 'executive', 'metrics'],
      defaultValue: 'concise',
    },
  ],
  physicsPresets: {
    snappy: { tone: 'concise' },
    'heavy-glass': { tone: 'executive' },
    silk: { tone: 'metrics' },
  },
  degradation: {
    reducedMotion: '关闭段落高斯模糊过渡与字数滚转，0ms 替换目标版本与词数。',
    lowGpu: '关闭 blur 滤镜，仅执行 opacity 交叉替换。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02', 'M-01', 'M-02', 'M-03', 'M-04'],
  defaultEuRole: 'inline_rewrite_draft',
});
