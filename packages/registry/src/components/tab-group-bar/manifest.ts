import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const tabGroupBarManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/tab-group-bar',
  slug: 'tab-group-bar',
  name: 'Tab Group Bar',
  version: '3.6.0',
  category: 'primitives',
  spatialTier: '2D',
  description:
    '浏览器多标签归组交互条：支持多选标签页并按 Group（⌘G）一键将选中标签平滑收拢折叠进彩色胶囊分组，支持点击胶囊再次展开或取消分组。',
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
    '--kw-font-mono',
  ],
  controls: [
    {
      key: 'defaultGrouped',
      label: '默认折叠分组',
      type: 'boolean',
      defaultValue: false,
    },
    {
      key: 'groupTone',
      label: '分组胶囊色',
      type: 'select',
      options: ['cobalt', 'emerald', 'amber'],
      defaultValue: 'cobalt',
    },
  ],
  physicsPresets: {
    snappy: { defaultGrouped: false, groupTone: 'cobalt' },
    'heavy-glass': { defaultGrouped: true, groupTone: 'cobalt' },
    silk: { defaultGrouped: false, groupTone: 'emerald' },
  },
  degradation: {
    reducedMotion: '关闭标签收拢位移与胶囊缩放过渡，0ms 展开/折叠标签组。',
    lowGpu: '纯 2D transform 与高对比胶囊色，零模糊滤镜。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02', 'M-01', 'M-02', 'M-03', 'M-04'],
  defaultEuRole: 'tab_group_bar',
});
