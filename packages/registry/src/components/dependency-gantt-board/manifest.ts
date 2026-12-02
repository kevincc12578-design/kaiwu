import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const dependencyGanttBoardManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/dependency-gantt-board',
  slug: 'dependency-gantt-board',
  name: 'Dependency Gantt Board',
  version: '3.6.0',
  category: 'shell-patterns',
  spatialTier: '2D',
  description:
    '多成员多子泳道甘特排程与 SVG 贝塞尔依赖引擎：贪心防重叠泳道、双向 BFS 祖先/后代高亮、级联拖拽与键盘 ±15m 微调、Undo/Redo 历史栈与 390px 零溢出适配。',
  entryFile: 'index.tsx',
  dependencies: ['react'],
  registryDependencies: [],
  tokensRequired: [
    '--kw-bg',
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
      label: '排程视图',
      type: 'select',
      options: ['timeline', 'agenda'],
      defaultValue: 'timeline',
    },
    {
      key: 'expanded',
      label: '展开时段明细',
      type: 'boolean',
      defaultValue: false,
    },
    {
      key: 'showDependencies',
      label: '显示依赖连线',
      type: 'boolean',
      defaultValue: true,
    },
  ],
  physicsPresets: {
    snappy: { mode: 'timeline', expanded: false, showDependencies: true },
    'heavy-glass': { mode: 'timeline', expanded: true, showDependencies: true },
    silk: { mode: 'agenda', expanded: false, showDependencies: true },
  },
  degradation: {
    reducedMotion: '关闭排程胶囊与依赖高亮过渡，保持瞬时键盘 ±15m 微调与撤销重做。',
    lowGpu: '去除任务胶囊投影与背景混合，保留高对比实色线条。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02'],
  defaultEuRole: 'region',
});
