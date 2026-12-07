export const NOTHING_NARRATIVE = {
  'nd.narrative.os_header': 'NOTHING // OS (3.2)',
  'nd.narrative.node_subtitle': '[NODE: GLYPH-LAB-01 · 120HZ]',
} as const;

export const NOTHING_MODES = [
  { id: 'glyph', label: 'GLYPH' }, { id: 'studio', label: 'STUDIO' }, { id: 'quiet', label: 'QUIET' },
] as const;
export type NothingMode = typeof NOTHING_MODES[number]['id'];

export const NOTHING_PROFILES = {
  glyph: {
    minute: 14 * 60 + 7, freq: '48.0', load: 38, temp: 41, steps: 8420, threshold: -6,
    heat: [1, 2, 3, 2, 1, 2, 1, 2, 3, 4, 2, 3, 2, 1, 1, 3, 3, 4, 2, 2, 1, 2, 3, 2, 3, 4, 2, 1],
    zones: [true, true, true, false],
    wave: [22, 34, 28, 45, 58, 42, 36, 62, 74, 52, 46, 38],
    spectrum: [28, 44, 68, 52, 84, 72, 48, 64, 92, 76, 54, 42, 66, 82, 48, 32],
  },
  studio: {
    minute: 20 * 60 + 48, freq: '96.0', load: 64, temp: 49, steps: 9180, threshold: -3,
    heat: [2, 3, 4, 3, 2, 3, 1, 3, 4, 4, 2, 3, 4, 2, 2, 3, 4, 3, 3, 2, 1, 3, 4, 3, 4, 3, 2, 2],
    zones: [true, true, true, true],
    wave: [40, 56, 48, 72, 68, 84, 78, 91, 82, 74, 88, 64],
    spectrum: [52, 78, 90, 82, 96, 88, 72, 86, 94, 84, 76, 68, 82, 92, 74, 58],
  },
  quiet: {
    minute: 7 * 60 + 20, freq: '24.0', load: 14, temp: 34, steps: 4210, threshold: -18,
    heat: [0, 1, 1, 0, 1, 0, 0, 1, 1, 2, 1, 0, 1, 0, 0, 1, 1, 2, 1, 0, 0, 1, 2, 1, 1, 1, 0, 0],
    zones: [false, true, false, false],
    wave: [12, 16, 14, 20, 18, 22, 16, 18, 24, 16, 14, 14],
    spectrum: [14, 22, 30, 24, 36, 28, 20, 26, 32, 24, 18, 16, 22, 28, 18, 12],
  },
} as const;

export const NOTHING_DIGITS: Readonly<Record<string, string>> = {
  '0': '111101101101111', '1': '010110010010111', '2': '111001111100111',
  '3': '111001111001111', '4': '101101111001001', '5': '111100111001111',
  '6': '111100111101111', '7': '111001010010010', '8': '111101111101111',
  '9': '111101111001111', ':': '01010',
};
export const NOTHING_ZONES = ['Top arc', 'Camera halo', 'Battery', 'USB line'] as const;
export const NOTHING_CATEGORIES = ['ALL', 'SYSTEM', 'AUDIO', 'SENSOR'] as const;
export type NothingCategory = typeof NOTHING_CATEGORIES[number];
export const NOTHING_WIDGETS = [
  { id: 'core', title: 'CORE.SCHED', category: 'SYSTEM', description: 'NPU scheduler', armed: true },
  { id: 'dac', title: 'DAC.48K', category: 'AUDIO', description: 'Audio converter', armed: true },
  { id: 'bus', title: 'GLYPH.BUS', category: 'SYSTEM', description: 'Light controller', armed: false },
  { id: 'therm', title: 'THERM.CH0', category: 'SENSOR', description: 'Thermal sensor', armed: true },
] as const;
