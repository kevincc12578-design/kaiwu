import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyDocumentThemeState, buildThemeCss, isPaletteInConfig, isThemeMode, readDocumentThemeState } from '../src/index.js';
import type { ThemeConfig } from '../src/index.js';

const alpha: ThemeConfig<'ink' | 'fog'> = {
  defaultMode: 'dark',
  defaultPalette: 'ink',
  colorProperties: [{ name: '--alpha-accent', initialValue: '#ffe580' }],
  staticTokens: { '--alpha-font': '"Example Sans", system-ui' },
  modes: { dark: { '--alpha-bg': '#121212' }, light: { '--alpha-bg': '#fafafa' } },
  palettes: {
    ink: { id: 'ink', label: 'Ink', tokens: { '--alpha-accent': '#ffe580' } },
    fog: { id: 'fog', label: 'Fog', tokens: { '--alpha-accent': '#a9bcdf' } },
  },
  paletteOrder: ['fog', 'ink'],
  compoundOverrides: [{ selector: 'html[data-theme="light"][data-palette="fog"]', tokens: { '--alpha-accent': '#546491' } }],
};

const beta: ThemeConfig<'paper' | 'moss'> = {
  defaultMode: 'light',
  defaultPalette: 'paper',
  themeAttr: 'data-scheme',
  paletteAttr: 'data-colorway',
  reducedMotionAttr: 'data-still',
  colorProperties: [{ name: '--beta-highlight', initialValue: 'rgb(12 80 160)', inherits: false }],
  staticTokens: { '--beta-gap': '16px', '--beta-easing': 'ease-in-out' },
  modes: { light: { '--beta-surface': 'white' }, dark: { '--beta-surface': 'black' } },
  palettes: {
    paper: { id: 'paper', label: 'Paper', tokens: { '--beta-highlight': 'rgb(12 80 160)' } },
    moss: { id: 'moss', label: 'Moss', tokens: { '--beta-highlight': 'darkgreen' } },
  },
  compoundOverrides: [{ selector: 'html[data-scheme="dark"][data-colorway="paper"]', tokens: { '--beta-highlight': 'lightblue' } }],
  transitionDurationMs: 180,
  transitionEasing: 'var(--beta-easing)',
};

function documentFixture() {
  const attributes = new Map<string, string>();
  const dataset: DOMStringMap = {};
  const datasetKey = (name: string) => name.slice(5).replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
  const root = {
    dataset,
    setAttribute(name: string, value: string) {
      if (name.startsWith('data-')) dataset[datasetKey(name)] = value;
      else attributes.set(name, value);
    },
    getAttribute(name: string) {
      return (name.startsWith('data-') ? dataset[datasetKey(name)] : attributes.get(name)) ?? null;
    },
  };
  return { doc: { documentElement: root } as unknown as Document, root };
}

describe('theme CSS', () => {
  it('generates mode, palette and compound rules for a dark-default theme', () => {
    const css = buildThemeCss(alpha);
    expect(css).toMatch(/^@layer tokens \{/);
    expect(css).toContain('@property --alpha-accent { syntax: "<color>"; inherits: true; initial-value: #ffe580; }');
    expect(css).toMatch(/:root \{\s+color-scheme: dark;\s+--alpha-bg: #121212;\s+--alpha-accent: #ffe580;/);
    expect(css).toContain('--alpha-font: "Example Sans", system-ui;');
    expect(css).toContain('transition-property: --alpha-accent;');
    expect(css).toContain('transition-duration: 460ms;');
    expect(css).toContain('transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1);');
    expect(css).toMatch(/html\[data-theme="light"\] \{\s+color-scheme: light;\s+--alpha-bg: #fafafa;/);
    expect(css).toMatch(/html\[data-palette="fog"\] \{\s+--alpha-accent: #a9bcdf;/);
    expect(css.indexOf('html[data-palette="fog"]')).toBeLessThan(css.indexOf('html[data-palette="ink"]'));
    expect(css).toMatch(/html\[data-theme="light"\]\[data-palette="fog"\] \{\s+--alpha-accent: #546491;/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*:root\s*\{\s*transition-duration: 0\.01ms;/);
    expect(css).toMatch(/html\[data-reduced-motion="true"\]\s*\{\s*transition-duration: 0\.01ms;/);
    expect(css).not.toMatch(/!\s*important/i);
  });

  it('generates independent light-default rules with custom attributes and timing', () => {
    const css = buildThemeCss(beta);
    expect(css).toMatch(/^@layer tokens \{/);
    expect(css).toContain('@property --beta-highlight { syntax: "<color>"; inherits: false; initial-value: rgb(12 80 160); }');
    expect(css).toMatch(/:root \{\s+color-scheme: light;\s+--beta-surface: white;\s+--beta-highlight: rgb\(12 80 160\);/);
    expect(css).toMatch(/html\[data-scheme="dark"\] \{\s+color-scheme: dark;\s+--beta-surface: black;/);
    expect(css).toMatch(/html\[data-colorway="moss"\] \{\s+--beta-highlight: darkgreen;/);
    expect(css.indexOf('html[data-colorway="paper"]')).toBeLessThan(css.indexOf('html[data-colorway="moss"]'));
    expect(css).toMatch(/html\[data-scheme="dark"\]\[data-colorway="paper"\] \{\s+--beta-highlight: lightblue;/);
    expect(css).toContain('transition-duration: 180ms;');
    expect(css).toContain('transition-timing-function: var(--beta-easing);');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toMatch(/html\[data-still="true"\]\s*\{\s*transition-duration: 0\.01ms;/);
    expect(css).not.toMatch(/!\s*important/i);
  });

  it('omits optional wrappers and guards and avoids an empty transition-property declaration', () => {
    const css = buildThemeCss({ ...beta, colorProperties: [], wrapInTokensLayer: false, includeReducedMotionGuard: false });
    expect(css).toMatch(/^:root \{/);
    expect(css).toContain('transition-duration: 180ms;');
    expect(css).not.toMatch(/@layer|@property|prefers-reduced-motion|data-still|transition-property/);
  });

  it('rejects malformed property declarations and declarations that break out of their block', () => {
    expect(() => buildThemeCss({ ...alpha, colorProperties: [{ name: '--alpha color', initialValue: '#000' }] })).toThrow();
    expect(() => buildThemeCss({ ...alpha, colorProperties: [{ name: '--alpha-color', initialValue: ' ' }] })).toThrow();
    expect(() => buildThemeCss({ ...alpha, colorProperties: [{ name: '--alpha-color', initialValue: 'rgb(1 2 3' }] })).toThrow();
    expect(() => buildThemeCss({ ...alpha, staticTokens: { '--alpha-gap': '12px; color: red' } })).toThrow();
    expect(() => buildThemeCss({ ...alpha, staticTokens: { '--alpha-gap': '12px !important' } })).toThrow();
  });

  it('checks modes and only recognizes own palette IDs', () => {
    expect(isThemeMode('dark')).toBe(true);
    expect(isThemeMode('light')).toBe(true);
    expect(isThemeMode('system')).toBe(false);
    expect(isPaletteInConfig(alpha, 'fog')).toBe(true);
    expect(isPaletteInConfig(beta, 'fog')).toBe(false);
    expect(isPaletteInConfig(alpha, 'toString')).toBe(false);
    expect(isPaletteInConfig(alpha, null)).toBe(false);
  });

  it('keeps the portable source free of template namespaces', () => {
    const source = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/veltrix|talmo|--vx-|--tm-/i);
  });
});

describe('document theme state', () => {
  it('writes dataset state and extra attributes while skipping empty patch values', () => {
    const { doc, root } = documentFixture();
    applyDocumentThemeState(doc, {
      theme: 'light', palette: 'paper', layout: 'grid', reducedMotion: true,
      attrs: { 'data-view': 'planner', 'data-board-mode': 'agenda', lang: 'en' },
    });
    expect(readDocumentThemeState(doc)).toEqual({ theme: 'light', palette: 'paper', layout: 'grid', reducedMotion: true });
    expect(root.getAttribute('data-view')).toBe('planner');
    expect(root.getAttribute('data-board-mode')).toBe('agenda');
    expect(root.getAttribute('data-reduced-motion')).toBe('true');
    expect(root.getAttribute('lang')).toBe('en');
    applyDocumentThemeState(doc, { palette: '', layout: '', reducedMotion: false, attrs: { 'data-view': '', lang: undefined } });
    expect(readDocumentThemeState(doc)).toEqual({ theme: 'light', palette: 'paper', layout: 'grid', reducedMotion: false });
    expect(root.getAttribute('data-reduced-motion')).toBe('false');
    expect(root.getAttribute('data-view')).toBe('planner');
    expect(root.getAttribute('lang')).toBe('en');
  });

  it('reads existing attributes and uses caller defaults for absent or invalid state', () => {
    const { doc, root } = documentFixture();
    root.setAttribute('data-theme', 'system');
    root.setAttribute('data-palette', 'moss');
    expect(readDocumentThemeState(doc, { theme: 'light', palette: 'paper', layout: 'stack' })).toEqual({
      theme: 'light', palette: 'moss', layout: 'stack', reducedMotion: false,
    });
  });

  it.each([null, undefined])('is safe in SSR with a %s document', (doc) => {
    expect(() => applyDocumentThemeState(doc, { theme: 'light', attrs: { 'data-view': 'planner' } })).not.toThrow();
    expect(readDocumentThemeState(doc)).toEqual({ theme: 'dark', palette: '', layout: '', reducedMotion: false });
    expect(readDocumentThemeState(doc, { theme: 'light', palette: 'ink', layout: 'split' })).toEqual({
      theme: 'light', palette: 'ink', layout: 'split', reducedMotion: false,
    });
  });
});
