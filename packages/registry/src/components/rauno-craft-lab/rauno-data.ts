export const RAUNO_NARRATIVE = {
  'rn.narrative.hero_title': 'Interaction Craft',
  'rn.narrative.hero_eyebrow': 'RAUNO / DESIGN ENGINEERING',
} as const;

export const RAUNO_MODES = [
  { id: 'radial', label: 'Radial' }, { id: 'precision', label: 'Precision' },
  { id: 'flashlight', label: 'Flashlight' },
] as const;
export type RaunoMode = typeof RAUNO_MODES[number]['id'];

export const RAUNO_SECTORS = [
  { label: 'Play', path: 'm8 5 11 7-11 7z' },
  { label: 'Bookmark', path: 'M6 4h12v16l-6-4-6 4z' },
  { label: 'Inspect', path: 'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0zm-2 5 6 6' },
  { label: 'Split', path: 'M12 20v-7m0 1L5 7V3m7 11 7-7V3M2 6l3-3 3 3m8 0 3-3 3 3' },
  { label: 'Mirror', path: 'M12 2v20M3 6l6 6-6 6zm18 0-6 6 6 6z' },
  { label: 'Export', path: 'M12 15V3m-5 5 5-5 5 5M4 14v6h16v-6' },
  { label: 'Freeze', path: 'M12 2v20M3 7l18 10M3 17 21 7m-12-3 3 2 3-2m-6 16 3-2 3 2' },
  { label: 'Reset', path: 'M5 10a7 7 0 1 1 1 8M4 4v6h6' },
] as const;
export const RAUNO_TIERS = [
  { step: 15, label: 'Coarse' }, { step: 5, label: 'Medium' }, { step: 1, label: 'Fine' },
] as const;
export type RaunoStep = typeof RAUNO_TIERS[number]['step'];
export const RAUNO_CATEGORIES = ['All', 'Gestures', 'Controls'] as const;
export type RaunoCategory = typeof RAUNO_CATEGORIES[number];
export const RAUNO_CARDS = [
  { id: 'combobox', title: 'Combobox', category: 'Controls', detail: 'Keyboard filtering' },
  { id: 'wheel', title: 'Wheel input', category: 'Gestures', detail: 'Inertial detents' },
  { id: 'curve', title: 'Graph slider', category: 'Controls', detail: 'Bézier interpolation' },
  { id: 'fraction', title: 'Fractional slider', category: 'Gestures', detail: 'Magnetic snap points' },
] as const;

export function raunoTime(minute: number): string {
  return [Math.floor(minute / 60), minute % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
