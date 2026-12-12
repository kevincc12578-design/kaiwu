import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const aiStreamCitationsManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/ai-stream-citations',
  slug: 'ai-stream-citations',
  name: 'AI Stream Citations',
  version: '3.6.0',
  category: 'primitives',
  spatialTier: '2D',
  description:
    'AI 流式模糊消融引用回答卡：模拟多源网页检索（Kept 6 of 9 pages）与逐段 blur-dissolve 柔和流式显隐，内嵌可点击行内来源胶囊展开摘要，支持随时中断/重播。',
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
      key: 'revealedSegments',
      label: '已显隐句段',
      type: 'range',
      min: 1,
      max: 4,
      step: 1,
      defaultValue: 4,
    },
    {
      key: 'activeSource',
      label: '展开引用源',
      type: 'select',
      options: ['none', 'japan-guide', 'inside-kyoto'],
      defaultValue: 'none',
    },
  ],
  physicsPresets: {
    snappy: { revealedSegments: 4, activeSource: 'none' },
    'heavy-glass': { revealedSegments: 3, activeSource: 'japan-guide' },
    silk: { revealedSegments: 4, activeSource: 'inside-kyoto' },
  },
  degradation: {
    reducedMotion: '关闭逐段 blur-dissolve 流式显隐定时器，0ms 完整呈现回答与可交互来源胶囊。',
    lowGpu: '关闭文字高斯模糊过渡，保留纯 opacity 柔和渐显。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02', 'M-01', 'M-02', 'M-03', 'M-04'],
  defaultEuRole: 'ai_stream_citations',
});
