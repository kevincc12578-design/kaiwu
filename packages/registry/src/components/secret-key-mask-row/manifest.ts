import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const secretKeyMaskRowManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/secret-key-mask-row',
  slug: 'secret-key-mask-row',
  name: 'Secret Key Mask Row',
  version: '3.6.0',
  category: 'primitives',
  spatialTier: '2D',
  description:
    'API Key 复制与自动脱敏行：点击 Copy 原地变形为深色 ✓ Copied，同时将明文密钥中间字符原地模糊收缩隐藏为圆点掩码（demo_kaiwu •••• 00001），支持新建与吊销密钥。',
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
      key: 'initiallyMasked',
      label: '默认脱敏态',
      type: 'boolean',
      defaultValue: false,
    },
  ],
  physicsPresets: {
    snappy: { initiallyMasked: false },
    'heavy-glass': { initiallyMasked: true },
    silk: { initiallyMasked: false },
  },
  degradation: {
    reducedMotion: '关闭密钥字符模糊收缩过渡与按钮态滑移，0ms 完成脱敏显示。',
    lowGpu: '关闭 blur 滤镜，仅使用 opacity 切换明文与脱敏掩码。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02', 'M-01', 'M-02', 'M-03', 'M-04'],
  defaultEuRole: 'secret_key_mask_row',
});
