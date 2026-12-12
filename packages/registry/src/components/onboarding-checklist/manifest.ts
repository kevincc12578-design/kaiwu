import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const onboardingChecklistManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/onboarding-checklist',
  slug: 'onboarding-checklist',
  name: 'Onboarding Checklist',
  version: '3.6.0',
  category: 'primitives',
  spatialTier: '2D',
  description:
    '分段弧形进度环启动清单：右上角 5 段 SVG 弧环随完成项动态充能，点击 Start 原地切换 Publishing 状态并可中断地收纳至 Completed 折叠区，支持一键 Reset。',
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
  ],
  controls: [
    {
      key: 'initialCompletedCount',
      label: '初始已完成项',
      type: 'range',
      min: 0,
      max: 5,
      step: 1,
      defaultValue: 3,
    },
    {
      key: 'showCompletedByDefault',
      label: '展开已完成列表',
      type: 'boolean',
      defaultValue: true,
    },
  ],
  physicsPresets: {
    snappy: { initialCompletedCount: 3, showCompletedByDefault: true },
    'heavy-glass': { initialCompletedCount: 2, showCompletedByDefault: true },
    silk: { initialCompletedCount: 4, showCompletedByDefault: true },
  },
  degradation: {
    reducedMotion: '关闭弧环进度过渡、按钮发布动画与折叠区位移，0ms 同步列表与进度状态。',
    lowGpu: '纯 SVG stroke-dashoffset 与 2D transform，零滤镜开销。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02', 'M-01', 'M-02', 'M-03', 'M-04'],
  defaultEuRole: 'onboarding_checklist',
});
