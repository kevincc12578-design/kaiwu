import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const holographicCheckoutCardManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/holographic-checkout-card',
  slug: 'holographic-checkout-card',
  name: 'Holographic Checkout Card',
  version: '3.6.0',
  category: 'primitives',
  spatialTier: '2D',
  description:
    '全息镭射结账卡片：支持月付/年付切换、指针驱动虹彩光谱光泽、卡面切换翻转微交互，以及 4242 拒付弹簧震颤与 8819 成功订阅状态流转。',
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
      key: 'billingCycle',
      label: '计费周期',
      type: 'select',
      options: ['yearly', 'monthly'],
      defaultValue: 'yearly',
    },
    {
      key: 'selectedCard',
      label: '支付卡片',
      type: 'select',
      options: ['visa-4242', 'mc-8819'],
      defaultValue: 'visa-4242',
    },
  ],
  physicsPresets: {
    snappy: { billingCycle: 'yearly', selectedCard: 'visa-4242' },
    'heavy-glass': { billingCycle: 'yearly', selectedCard: 'mc-8819' },
    silk: { billingCycle: 'monthly', selectedCard: 'mc-8819' },
  },
  degradation: {
    reducedMotion: '冻结卡片倾斜与拒付横抖，保留清晰卡面切换与支付结果提示。',
    lowGpu: '关闭全息渐变高光叠加，使用纯色高对比卡片表面。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02', 'M-01', 'M-02', 'M-03', 'M-04'],
  defaultEuRole: 'holographic_checkout_card',
});
