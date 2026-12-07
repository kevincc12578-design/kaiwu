export const RAUNO_NARRATIVE = {
  'rn.narrative.hero_title': 'Tactile interfaces built with spring physics and zero latency.',
  'rn.narrative.hero_eyebrow': 'VERCEL DESIGN ENGINEERING · INTERACTION PROTOTYPES',
} as const;

export const RAUNO_MODES = [
  { id: 'radial', label: 'Radial Menu' }, { id: 'precision', label: 'Adaptive Precision' },
  { id: 'flashlight', label: 'Flashlight' },
] as const;
export type RaunoMode = typeof RAUNO_MODES[number]['id'];

export const RAUNO_SECTORS = ['Play', 'Bookmark', 'Inspect', 'Split', 'Mirror', 'Export', 'Freeze', 'Reset'] as const;
export const RAUNO_TIERS = [
  { step: 15, label: 'Coarse' }, { step: 5, label: 'Medium' }, { step: 1, label: 'Fine' },
] as const;
export type RaunoStep = typeof RAUNO_TIERS[number]['step'];
export const RAUNO_CATEGORIES = ['All', 'Gestures', 'Controls'] as const;
export type RaunoCategory = typeof RAUNO_CATEGORIES[number];
export const RAUNO_CARDS = [
  { id: 'combobox', number: '01', type: 'Combobox', title: 'Fluid Keyboard Filtering', category: 'Controls',
    detail: 'Type-ahead spring list transitions with height morphing and instant focus restoration.' },
  { id: 'wheel', number: '02', type: 'Wheel Input', title: 'Inertia Detent Physics', category: 'Gestures',
    detail: 'Scroll-velocity quantized ticks with subtle tactile overshoot at boundary stops.' },
  { id: 'curve', number: '03', type: 'Graph Slider', title: 'Bezier Curve Scrubber', category: 'Controls',
    detail: 'Continuous path evaluation synced directly with the numeric readout.' },
  { id: 'fraction', number: '04', type: 'Fractional Slider', title: 'Sub-pixel Damped Rail', category: 'Gestures',
    detail: 'Magnetic snap-points that yield smoothly when dragged past threshold velocity.' },
] as const;

export function raunoTime(minute: number): string {
  return [Math.floor(minute / 60), minute % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
