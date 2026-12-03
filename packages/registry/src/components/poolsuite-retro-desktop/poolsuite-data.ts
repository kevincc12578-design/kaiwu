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
export const POOLSUITE_PAUSED_SPECTRUM = [10, 14, 12, 16, 12, 10, 14, 12, 10, 14, 12, 10, 12, 10, 12, 10] as const;
export const POOLSUITE_TREND = [[14, 72], [68, 58], [122, 62], [176, 40], [230, 32], [284, 24], [338, 16]] as const;
export const POOLSUITE_GENRES = [
  { label: 'Synthwave', share: 46, color: 'var(--ps-tint)' },
  { label: 'Yacht Rock', share: 34, color: 'var(--ps-accent)' },
  { label: 'Lo-Fi Tape', share: 20, color: 'var(--ps-muted)' },
] as const;
export const POOLSUITE_RESOURCES = [
  ['AUDIO DSP', 78, 'var(--ps-accent)'], ['TAPE DECK', 92, 'var(--ps-tint)'],
  ['MODEM 56K', 64, 'var(--ps-accent)'], ['VRAM BUS', 84, 'var(--ps-line)'],
] as const;
export const POOLSUITE_CACHE = [2, 3, 2, 1, 3, 2, 3, 3, 2, 3, 3, 2, 1, 2, 2, 3, 3, 2, 3, 3, 2] as const;
