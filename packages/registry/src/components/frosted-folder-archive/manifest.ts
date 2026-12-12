import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const frostedFolderArchiveManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/frosted-folder-archive',
  slug: 'frosted-folder-archive',
  name: 'Frosted Folder Archive',
  version: '3.6.0',
  category: 'primitives',
  spatialTier: '2D',
  description:
    '拟物磨砂彩色文件夹归档台：顶部多选文档支持拖拽或点击归入底部三色半透明磨砂夹（Brand / Clients / Archive），夹口弹簧微张、计数递增并附顶部 Undo 撤销条。',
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
    '--kw-font-mono',
  ],
  controls: [
    {
      key: 'activeFolder',
      label: '高亮目标夹',
      type: 'select',
      options: ['brand', 'clients', 'archive'],
      defaultValue: 'clients',
    },
  ],
  physicsPresets: {
    snappy: { activeFolder: 'clients' },
    'heavy-glass': { activeFolder: 'brand' },
    silk: { activeFolder: 'archive' },
  },
  degradation: {
    reducedMotion: '关闭夹盖张合倾斜与纸张抬升动画，0ms 完成文档归档计数与 Undo 撤销。',
    lowGpu: '关闭 backdrop-filter 磨砂模糊，保留高对比柔和彩色夹面。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02', 'M-01', 'M-02', 'M-03', 'M-04'],
  defaultEuRole: 'frosted_folder_archive',
});
