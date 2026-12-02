export const POOLSUITE_COPY = {
  title: 'Poolsuite OS 9.2',
  tagline: 'Summer radio, on your desktop.',
} as const;

export const POOLSUITE_CHANNELS = [
  { id: 'ch-malibu', title: "Malibu Sunset '94", genre: 'Synthwave', bpm: 112, listeners: 5420, frequency: '94.2', side: 'A' },
  { id: 'ch-yacht', title: 'Sausalito Yacht Club', genre: 'Yacht', bpm: 104, listeners: 4180, frequency: '98.6', side: 'B' },
  { id: 'ch-tokyo', title: 'Shibuya VHS Loops', genre: 'Lo-Fi', bpm: 88, listeners: 2940, frequency: '87.7', side: 'A' },
  { id: 'ch-hangover', title: 'Poolside Hangover', genre: 'Synthwave', bpm: 118, listeners: 2280, frequency: '106.4', side: 'B' },
] as const;
export type PoolsuiteChannel = (typeof POOLSUITE_CHANNELS)[number];
export const POOLSUITE_FILTERS = ['All', 'Synthwave', 'Yacht', 'Lo-Fi'] as const;
export const POOLSUITE_SPECTRUM = [24, 42, 58, 36, 64, 52, 32, 68, 54, 40, 60, 44, 30, 56, 38, 26] as const;
export const POOLSUITE_TREND = [8960, 11240, 10580, 13120, 12500, 14100, 13420, 14820] as const;
export const POOLSUITE_GENRES = [
  { label: 'Synthwave', share: 46 }, { label: 'Yacht rock', share: 34 }, { label: 'Lo-Fi tape', share: 20 },
] as const;
export const POOLSUITE_RESOURCES = [
  ['Audio DSP', 78], ['Tape deck', 92], ['Modem 56K', 64], ['VRAM bus', 84],
] as const;
export const POOLSUITE_CACHE = [2, 3, 1, 4, 2, 3, 4, 1, 2, 3, 2, 4, 3, 1, 3, 4, 2, 3, 4, 2, 4] as const;
