import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const coverDropImporterManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/cover-drop-importer',
  slug: 'cover-drop-importer',
  name: 'Cover Drop Importer',
  version: '3.6.0',
  category: 'primitives',
  spatialTier: '2D',
  description:
    '项目封面拖拽导入器：左侧 4 张纯矢量胶片摄影缩略图支持拖拽或点选导入右侧画布，平滑展开封面并驱动底部进度条从 Importing 收敛至 Saved 状态。',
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
      key: 'activePhotoId',
      label: '封面胶片',
      type: 'select',
      options: ['coast-street', 'kyoto-alley', 'shibuya-dusk', 'kamakura-rail'],
      defaultValue: 'coast-street',
    },
    {
      key: 'simulateProgress',
      label: '导入进度',
      type: 'range',
      min: 0,
      max: 100,
      step: 5,
      defaultValue: 100,
      unit: '%',
    },
  ],
  physicsPresets: {
    snappy: { activePhotoId: 'coast-street', simulateProgress: 100 },
    'heavy-glass': { activePhotoId: 'kyoto-alley', simulateProgress: 45 },
    silk: { activePhotoId: 'shibuya-dusk', simulateProgress: 100 },
  },
  degradation: {
    reducedMotion: '关闭画布缩放展开与进度条缓动，0ms 替换目标封面并落定进度。',
    lowGpu: '纯离线 SVG 胶片场景与 2D transform，零外部图片与滤镜负载。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02', 'M-01', 'M-02', 'M-03', 'M-04'],
  defaultEuRole: 'cover_drop_importer',
});
