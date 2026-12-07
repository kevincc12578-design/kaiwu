import { applyDocumentThemeState, type ThemeMode } from '@kaiwu/theme-engine';

export const AURORA_LAYOUTS = ['editorial', 'matrix', 'compact'] as const;
export type AuroraLayout = typeof AURORA_LAYOUTS[number];

export const SPECTRA = [
  { id: 'magnetic-aurora', label: 'Magnetic Aurora',
    dark: ['#bbf698', '#132518', '#68dceb', '#f29acb'], light: ['#28562b', '#ffffff', '#005466', '#893568'],
    inks: ['#0a206b', '#1665ee', '#22d7f3', '#efad2a', '#f56ab8'] },
  { id: 'orchid-plasma', label: 'Orchid Plasma',
    dark: ['#e5b3ff', '#291039', '#ff9dc8', '#a2c2ff'], light: ['#703189', '#ffffff', '#902c57', '#324d91'],
    inks: ['#25164c', '#9441d4', '#ff8ed8', '#f2c378', '#7e97ff'] },
  { id: 'thermal-amber', label: 'Thermal Amber',
    dark: ['#ffcf80', '#301f09', '#ffab95', '#b8e59e'], light: ['#744408', '#ffffff', '#8e3624', '#315b28'],
    inks: ['#41142e', '#be391b', '#ff9336', '#ffe769', '#ef5d8a'] },
  { id: 'glacial-ice', label: 'Glacial Ice',
    dark: ['#b4deff', '#0c2132', '#87eced', '#cbbaff'], light: ['#20547b', '#ffffff', '#165960', '#563987'],
    inks: ['#102350', '#356cd0', '#78dfef', '#e0f6fe', '#c9b4ef'] },
] as const;
export type AuroraPalette = typeof SPECTRA[number]['id'];
export type AuroraSpectrum = typeof SPECTRA[number];

export function spectrumFor(id: unknown): AuroraSpectrum {
  return SPECTRA.find(preset => preset.id === id) ?? SPECTRA[0];
}

export function layoutFor(value: unknown): AuroraLayout {
  return value === 'matrix' || value === 'compact' ? value : 'editorial';
}

export function applyAuroraTheme(doc: Document, theme: ThemeMode, palette: AuroraPalette, layout: AuroraLayout) {
  applyDocumentThemeState(doc, { theme, palette, layout, attrs: { 'data-kw-mode': theme } });
}

const paletteProperties = ['accent', 'accent-ink', 'secondary', 'tertiary'] as const;
export const AURORA_PALETTE_CSS = SPECTRA.map(preset => (['dark', 'light'] as const).map(mode => {
  const tokens = paletteProperties.map((key, i) => `--df-${key}: ${preset[mode][i]};`).join(' ');
  return `html[data-theme="${mode}"][data-palette="${preset.id}"] { ${tokens} }`;
}).join('\n')).join('\n');
