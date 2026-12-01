export type KaiwuFontId =
  | 'inter'
  | 'space-grotesk'
  | 'instrument-serif'
  | 'jetbrains-mono'
  | 'noto-sans-sc'
  | 'noto-serif-sc';

export interface KaiwuFontEntry {
  readonly id: KaiwuFontId;
  readonly family: string;
  readonly displayName: string;
  readonly packageName: string;
  readonly category: 'sans' | 'display' | 'serif' | 'mono';
  readonly script: 'latin' | 'cjk';
  readonly license: 'SIL OFL 1.1';
  readonly weights: string;
  readonly variable: boolean;
}

interface FontSource extends KaiwuFontEntry {
  readonly cssEntries: readonly string[];
}

export const fontSources: readonly FontSource[] = [
  {
    id: 'inter',
    family: 'Inter',
    displayName: 'Inter',
    packageName: '@fontsource-variable/inter',
    category: 'sans',
    script: 'latin',
    license: 'SIL OFL 1.1',
    weights: '100–900',
    variable: true,
    cssEntries: ['wght.css', 'wght-italic.css'],
  },
  {
    id: 'space-grotesk',
    family: 'Space Grotesk',
    displayName: 'Space Grotesk',
    packageName: '@fontsource-variable/space-grotesk',
    category: 'display',
    script: 'latin',
    license: 'SIL OFL 1.1',
    weights: '300–700',
    variable: true,
    cssEntries: ['wght.css'],
  },
  {
    id: 'instrument-serif',
    family: 'Instrument Serif',
    displayName: 'Instrument Serif',
    packageName: '@fontsource/instrument-serif',
    category: 'serif',
    script: 'latin',
    license: 'SIL OFL 1.1',
    weights: '400',
    variable: false,
    cssEntries: ['400.css', '400-italic.css'],
  },
  {
    id: 'jetbrains-mono',
    family: 'JetBrains Mono',
    displayName: 'JetBrains Mono',
    packageName: '@fontsource-variable/jetbrains-mono',
    category: 'mono',
    script: 'latin',
    license: 'SIL OFL 1.1',
    weights: '100–800',
    variable: true,
    cssEntries: ['wght.css', 'wght-italic.css'],
  },
  {
    id: 'noto-sans-sc',
    family: 'Noto Sans SC',
    displayName: 'Noto Sans SC（思源黑体）',
    packageName: '@fontsource-variable/noto-sans-sc',
    category: 'sans',
    script: 'cjk',
    license: 'SIL OFL 1.1',
    weights: '100–900',
    variable: true,
    cssEntries: ['wght.css'],
  },
  {
    id: 'noto-serif-sc',
    family: 'Noto Serif SC',
    displayName: 'Noto Serif SC（思源宋体）',
    packageName: '@fontsource-variable/noto-serif-sc',
    category: 'serif',
    script: 'cjk',
    license: 'SIL OFL 1.1',
    weights: '200–900',
    variable: true,
    cssEntries: ['wght.css'],
  },
];

export const KAIWU_FONT_CATALOG: readonly KaiwuFontEntry[] =
  fontSources.map(({ cssEntries: _cssEntries, ...entry }) => entry);
