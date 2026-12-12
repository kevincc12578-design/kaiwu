import { ComponentManifestSchema, type ComponentManifest } from '@kaiwu/core-contracts';

export const otpMorphInputManifest: ComponentManifest = ComponentManifestSchema.parse({
  id: '@kaiwu/otp-morph-input',
  slug: 'otp-morph-input',
  name: 'OTP Morph Input',
  version: '3.6.0',
  category: 'primitives',
  spatialTier: '2D',
  description:
    '6 位验证码原地形变输入器：支持键盘逐格输入、粘贴与快捷验错/验对；输错时 6 格红框+弹簧横抖并提示剩余次数，验证通过时 6 格平滑收拢形变为绿色 Verified 药丸。',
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
      key: 'presetState',
      label: '状态预设',
      type: 'select',
      options: ['entering', 'error', 'verified'],
      defaultValue: 'entering',
    },
    {
      key: 'validCode',
      label: '目标核验码',
      type: 'select',
      options: ['204816', '318904'],
      defaultValue: '204816',
    },
  ],
  physicsPresets: {
    snappy: { presetState: 'entering', validCode: '204816' },
    'heavy-glass': { presetState: 'error', validCode: '204816' },
    silk: { presetState: 'verified', validCode: '204816' },
  },
  degradation: {
    reducedMotion: '关闭错误横抖、模糊消融与药丸缩放形变，0ms 切换核验结果与焦点。',
    lowGpu: '关闭 blur 滤镜，仅使用 opacity 与 2D transform 完成药丸收拢。',
  },
  assertions: ['UI-01', 'UI-02', 'UI-03', 'KT-01', 'KT-02', 'M-01', 'M-02', 'M-03', 'M-04'],
  defaultEuRole: 'otp_verification_card',
});
