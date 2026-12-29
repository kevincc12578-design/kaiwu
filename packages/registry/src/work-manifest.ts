import { ComponentManifestSchema, type ComponentCategory, type ParamSliderSchema } from '@kaiwu/core-contracts';

const works = {
  'mo-crm-dashboard': 'Mo CRM · 液态玻璃工作台',
  'financial-strength-dashboard': '雕塑金融驾驶舱',
  'glassmorphic-studio-menu': '毛玻璃导航工作室',
} as const;

export function range(key: string, label: string, value: number, min: number, max: number, step: number, unit?: string): ParamSliderSchema {
  return { key, label, type: 'range', min, max, step, defaultValue: value, ...(unit ? { unit } : {}) };
}
export function choice(key: string, label: string, value: string, options: string[]): ParamSliderSchema {
  return { key, label, type: 'select', defaultValue: value, options };
}
export function toggle(key: string, label: string, value: boolean): ParamSliderSchema {
  return { key, label, type: 'boolean', defaultValue: value };
}

/** Presets alter presentation only. Amounts, scores, time windows and selections are data. */
export function piece(spec: {
  source: keyof typeof works; slug: string; name: string; description: string;
  role: string; category: ComponentCategory; controls: ParamSliderSchema[];
}) {
  const { slug, name, category, source, role, description } = spec;
  const controls = [...spec.controls, choice('finish', '表面质感', '原作', ['原作', '清透', '实色'])];
  const preset = (finish: string) => ({ finish });
  return ComponentManifestSchema.parse({
    id: '@kaiwu/' + slug, slug, name, sourceWorkId: source, version: '3.6.0', category,
    spatialTier: category === 'tactile-3d' ? 'CSS_3D' : '2D',
    description: works[source] + ' · ' + description, entryFile: 'index.tsx',
    dependencies: ['react', 'lucide-react'], registryDependencies: [],
    tokensRequired: ['--kw-bg', '--kw-ink', '--kw-ink-muted', '--kw-surface', '--kw-border',
      '--kw-pass', '--kw-fail', '--kw-accent', '--kw-font-sans', '--kw-radius-md'],
    controls, physicsPresets: { snappy: preset('实色'), 'heavy-glass': preset('清透'), silk: preset('原作') },
    degradation: { reducedMotion: '移除动效，直接呈现选中与展开结果。', lowGpu: '以实色表面替代模糊和大范围投影。' },
    assertions: ['UI-01', 'UI-02', 'KT-01', 'KT-02'], defaultEuRole: role,
  });
}
