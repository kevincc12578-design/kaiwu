import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const sdkCodeSwitcherManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/sdk-code-switcher',
  slug: 'sdk-code-switcher',
  name: 'SDK Code Switcher',
  version: '3.6.0',
  category: 'primitives',
  spatialTier: '2D',
  description:
    '多语言 SDK 代码切换卡片（Node.js / Python / Go / cURL）：物理弹簧滑动胶囊指示器实时跟随选中标签，代码区柔和交叉消融切换，右上角 Copy 按钮原地变形为 Copied 状态。',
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
      key: 'language',
      label: 'SDK 语言',
      type: 'select',
      options: ['node', 'python', 'go', 'curl'],
      defaultValue: 'node',
    },
    {
      key: 'endpoint',
      label: '接口路径',
      type: 'select',
      options: ['POST /v1/track', 'POST /v1/events'],
      defaultValue: 'POST /v1/track',
    },
  ],
  physicsPresets: {
    snappy: { language: 'node', endpoint: 'POST /v1/track' },
    'heavy-glass': { language: 'python', endpoint: 'POST /v1/track' },
    silk: { language: 'go', endpoint: 'POST /v1/events' },
  },
  degradation: {
    reducedMotion: '关闭弹簧滑块位移与代码模糊过渡，0ms 切换对应 SDK 片段与复制状态。',
    lowGpu: '关闭滤镜，仅使用 transform 与 opacity 完成标签指示与复制反馈。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02', 'M-01', 'M-02', 'M-03', 'M-04'],
  defaultEuRole: 'sdk_code_switcher',
});
