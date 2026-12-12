import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const breadcrumbFileExplorerManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/breadcrumb-file-explorer',
  slug: 'breadcrumb-file-explorer',
  name: 'Breadcrumb File Explorer',
  version: '3.6.0',
  category: 'primitives',
  spatialTier: '2D',
  description:
    '面包屑文件目录穿透浏览器：支持点击文件夹逐层深入与点击面包屑任意层级丝滑返回，带方向感知横向推入过渡与底部文件计数/体积联动。',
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
    '--kw-radius-sm',
    '--kw-radius-md',
    '--kw-radius-lg',
    '--kw-font-sans',
    '--kw-font-mono',
  ],
  controls: [
    {
      key: 'initialPath',
      label: '初始目录',
      type: 'select',
      options: ['root', 'clients', 'final-selects'],
      defaultValue: 'final-selects',
    },
  ],
  physicsPresets: {
    snappy: { initialPath: 'final-selects' },
    'heavy-glass': { initialPath: 'clients' },
    silk: { initialPath: 'root' },
  },
  degradation: {
    reducedMotion: '关闭层级横向滑入过渡，0ms 切换目录列表与底部汇总。',
    lowGpu: '纯 2D transform 位移与零滤镜图标，极速渲染。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02', 'M-01', 'M-02', 'M-03', 'M-04'],
  defaultEuRole: 'breadcrumb_file_explorer',
});
