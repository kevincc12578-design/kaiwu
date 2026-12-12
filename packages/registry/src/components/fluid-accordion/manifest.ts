import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const fluidAccordionManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/fluid-accordion',
  slug: 'fluid-accordion',
  name: 'Fluid Accordion',
  version: '3.6.0',
  category: 'primitives',
  spatialTier: '2D',
  description:
    '丝滑计费 FAQ 手风琴：采用 CSS Grid 行轨道 + 物理弹簧箭头旋转与内容微位移淡入，全程零 height 属性重排动画，支持单开/多开模式与键盘导航。',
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
    '--kw-radius-sm',
    '--kw-radius-md',
    '--kw-radius-lg',
    '--kw-font-sans',
  ],
  controls: [
    {
      key: 'defaultOpenIndex',
      label: '默认展开项',
      type: 'range',
      min: 0,
      max: 4,
      step: 1,
      defaultValue: 1,
    },
    {
      key: 'allowMultiple',
      label: '允许同时多开',
      type: 'boolean',
      defaultValue: false,
    },
  ],
  physicsPresets: {
    snappy: { defaultOpenIndex: 1, allowMultiple: false },
    'heavy-glass': { defaultOpenIndex: 2, allowMultiple: true },
    silk: { defaultOpenIndex: 0, allowMultiple: false },
  },
  degradation: {
    reducedMotion: '关闭箭头旋转与内容位移过渡，0ms 展开/收起答案区域。',
    lowGpu: '纯 CSS Grid 轨道与 transform 旋转，零滤镜消耗。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02', 'M-01', 'M-02', 'M-03', 'M-04'],
  defaultEuRole: 'fluid_accordion',
});
