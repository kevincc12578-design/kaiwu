import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  KAIWU_FROZEN_SKINS,
  KAIWU_FROZEN_SKIN_CATALOG,
  KAIWU_FROZEN_SKIN_STATIC_TOKENS,
  KAIWU_FROZEN_SKIN_TOKENS,
  KAIWU_WORKBENCH_THEME_CONFIG,
  KAIWU_WORKBENCH_THEME_TOKENS,
  applyDocumentThemeState,
  buildThemeCss,
  computeContrastRatio,
  isKaiwuFrozenSkinId,
  readDocumentThemeState,
  relativeLuminanceHex,
  renderFrozenSkinsCss,
  renderWorkbenchTokensCss,
  verifyFrozenSkinsContrast,
} from '../src/index.js';
import {
  KAIWU_FROZEN_SKINS as FROZEN_SKINS_REEXPORT,
  KAIWU_FROZEN_SKIN_CATALOG as FROZEN_SKIN_CATALOG_REEXPORT,
  KAIWU_FROZEN_SKIN_STATIC_TOKENS as FROZEN_SKIN_STATIC_TOKENS_REEXPORT,
  KAIWU_FROZEN_SKIN_TOKENS as FROZEN_SKIN_TOKENS_REEXPORT,
  KAIWU_WORKBENCH_THEME_TOKENS as WORKBENCH_THEME_TOKENS_REEXPORT,
  renderFrozenSkinsCss as renderFrozenSkinsCssReexport,
  renderWorkbenchTokensCss as renderWorkbenchTokensCssReexport,
  verifyFrozenSkinsContrast as verifyFrozenSkinsContrastReexport,
} from '../src/workbench-theme.js';

const FORBIDDEN_LEGACY_HEXES = [
  '#1358b3',
  '#0e4691',
  '#114e91',
  '#2058e8',
  '#116354',
  '#a72843',
  '#b42135',
  '#b93f26',
] as const;

describe('KAIWU_FROZEN_SKIN_TOKENS · KAIWU_WORKBENCH_THEME_TOKENS 单一事实源', () => {
  it('KAIWU_WORKBENCH_THEME_TOKENS 直接派生自 kaiwu-paper 零副本且零旧冲突色', () => {
    const paper = KAIWU_FROZEN_SKIN_TOKENS['kaiwu-paper'];
    const { light, dark, static: statics } = KAIWU_WORKBENCH_THEME_TOKENS;

    // 单一事实源：工作台全部 Token 严格与 kaiwu-paper / 静态常量同值
    for (const [key, value] of Object.entries(light)) {
      expect(value).toBe(paper.light[key as keyof typeof paper.light]);
    }
    for (const [key, value] of Object.entries(dark)) {
      expect(value).toBe(paper.dark[key as keyof typeof paper.dark]);
    }
    for (const [key, value] of Object.entries(statics)) {
      expect(value).toBe(KAIWU_FROZEN_SKIN_STATIC_TOKENS[key as keyof typeof KAIWU_FROZEN_SKIN_STATIC_TOKENS]);
    }

    // 锚定核心表面、墨色、朱砂主色、焦点色与圆角/字体
    expect(light['--kw-bg']).toBe('#F5F4F0');
    expect(light['--kw-surface']).toBe('#FFFFFF');
    expect(light['--kw-surface-elevated']).toBe('#FAF9F6');
    expect(light['--kw-canvas-stage']).toBe('#EAE8E1');
    expect(light['--kw-border']).toBe('#E2DFD7');
    expect(light['--kw-ink']).toBe('#171513');
    expect(light['--kw-accent']).toBe('#C84B31');
    expect(light['--kw-accent-hover']).toBe('#AD3E27');
    expect(light['--kw-accent-ink']).toBe('#FFFFFF');
    expect(light['--kw-focus-guide']).toBe('#2563EB');
    expect(light['--kw-state-blocked']).toBe('#B42318');

    expect(dark['--kw-bg']).toBe('#0E1014');
    expect(dark['--kw-surface']).toBe('#161922');
    expect(dark['--kw-surface-elevated']).toBe('#1D222E');
    expect(dark['--kw-canvas-stage']).toBe('#090B0F');
    expect(dark['--kw-border']).toBe('#272D3D');
    expect(dark['--kw-border-strong']).toBe('#3A4359');
    expect(dark['--kw-ink']).toBe('#F1F4F9');
    expect(dark['--kw-accent']).toBe('#E8684A');
    expect(dark['--kw-accent-hover']).toBe('#F07C60');
    expect(dark['--kw-accent-ink']).toBe('#120C0A');
    expect(dark['--kw-focus-guide']).toBe('#60A5FA');
    expect(dark['--kw-state-unknown']).toBe('#FBBF24');

    expect(statics['--kw-radius-sm']).toBe('6px');
    expect(statics['--kw-radius-md']).toBe('10px');
    expect(statics['--kw-radius-lg']).toBe('14px');
    expect(statics['--kw-radius-pill']).toBe('999px');
    expect(statics['--kw-font-sans']).toContain('Inter');
    expect(statics['--kw-font-mono']).toContain('JetBrains Mono');
    expect(KAIWU_FROZEN_SKIN_STATIC_TOKENS['--kw-topbar-h']).toBe('48px');
    expect(KAIWU_FROZEN_SKIN_STATIC_TOKENS['--kw-sidebar-w']).toBe('240px');

    const serialized = JSON.stringify(KAIWU_FROZEN_SKIN_TOKENS).toLowerCase();
    for (const badHex of FORBIDDEN_LEGACY_HEXES) {
      expect(serialized).not.toContain(badHex);
    }
  });

  it('3 套冻结皮肤目录与标识校验完整且暗色表面亮度低', () => {
    expect(KAIWU_FROZEN_SKINS).toEqual(['kaiwu-paper', 'linear-obsidian', 'daylight-ink']);
    expect(isKaiwuFrozenSkinId('kaiwu-paper')).toBe(true);
    expect(isKaiwuFrozenSkinId('linear-obsidian')).toBe(true);
    expect(isKaiwuFrozenSkinId('daylight-ink')).toBe(true);
    expect(isKaiwuFrozenSkinId('unknown-skin')).toBe(false);

    for (const skin of KAIWU_FROZEN_SKINS) {
      const meta = KAIWU_FROZEN_SKIN_CATALOG[skin];
      const pair = KAIWU_FROZEN_SKIN_TOKENS[skin];
      expect(meta.id).toBe(skin);
      expect(meta.name.length).toBeGreaterThan(0);
      expect(meta.swatches.length).toBe(3);
      expect(meta.bgHex.light).toBe(pair.light['--kw-bg']);
      expect(meta.bgHex.dark).toBe(pair.dark['--kw-bg']);
      expect(meta.accentHex.light).toBe(pair.light['--kw-accent']);
      expect(meta.accentHex.dark).toBe(pair.dark['--kw-accent']);
      expect(pair.light['--kw-state-pending']).toBe('var(--kw-state-unknown)');
      expect(pair.light['--kw-state-muted']).toBe('var(--kw-state-unevaluated)');
      expect(pair.light['--kw-pass']).toBe('var(--kw-state-verified)');
      expect(pair.light['--kw-warn']).toBe('var(--kw-state-unknown)');
      expect(pair.light['--kw-fail']).toBe('var(--kw-state-blocked)');
      expect(relativeLuminanceHex(pair.dark['--kw-bg'])).toBeLessThan(0.05);
      expect(relativeLuminanceHex(pair.dark['--kw-surface'])).toBeLessThan(0.05);
    }
  });

  it('verifyFrozenSkinsContrast 强制验真全部 6 组核心文字、主/危按钮、激活胶囊、锁区与五态徽章 >= 4.5:1', () => {
    const report = verifyFrozenSkinsContrast(4.5);
    expect(report.totalChecks).toBe(6 * 27);
    expect(report.failures).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.minObservedRatio).toBeGreaterThanOrEqual(4.5);

    // 复核工作台主/辅文字高对比基线
    const { light, dark } = KAIWU_WORKBENCH_THEME_TOKENS;
    expect(computeContrastRatio(light['--kw-ink'], light['--kw-bg'])).toBeGreaterThanOrEqual(12);
    expect(computeContrastRatio(light['--kw-ink'], light['--kw-surface'])).toBeGreaterThanOrEqual(12);
    expect(computeContrastRatio(light['--kw-ink-muted'], light['--kw-bg'])).toBeGreaterThanOrEqual(4.8);
    expect(computeContrastRatio(dark['--kw-ink'], dark['--kw-bg'])).toBeGreaterThanOrEqual(12);
    expect(computeContrastRatio(dark['--kw-ink'], dark['--kw-surface'])).toBeGreaterThanOrEqual(12);
    expect(computeContrastRatio(dark['--kw-ink-muted'], dark['--kw-surface'])).toBeGreaterThanOrEqual(4.8);
  });

  it('renderFrozenSkinsCss 与 renderWorkbenchTokensCss 输出合法 CSS，0 prefers-color-scheme: dark、0 !important', () => {
    const frozenCss = renderFrozenSkinsCss();
    expect(frozenCss).toContain(':root {');
    expect(frozenCss).toContain('--kw-topbar-h: 48px;');
    expect(frozenCss).toContain('[data-skin="kaiwu-paper"][data-theme="dark"]');
    expect(frozenCss).toContain('[data-skin="linear-obsidian"][data-theme="light"]');
    expect(frozenCss).toContain('[data-skin="linear-obsidian"][data-theme="dark"]');
    expect(frozenCss).toContain('[data-skin="daylight-ink"][data-theme="light"]');
    expect(frozenCss).toContain('[data-skin="daylight-ink"][data-theme="dark"]');
    expect(frozenCss).toContain('--kw-accent: #C84B31;');
    expect(frozenCss).toContain('--kw-accent: #4F46E5;');
    expect(frozenCss).toContain('--kw-accent: #1F6E58;');
    expect(frozenCss).toContain('--kw-state-pending: var(--kw-state-unknown);');
    expect(frozenCss).toContain('--kw-state-muted: var(--kw-state-unevaluated);');
    expect(frozenCss).not.toMatch(/prefers-color-scheme\s*:\s*dark/i);
    expect(frozenCss).not.toMatch(/!\s*important/i);

    const layeredFrozen = renderFrozenSkinsCss({
      defaultSkin: 'linear-obsidian',
      defaultMode: 'dark',
      skins: ['linear-obsidian', 'daylight-ink'],
      wrapInTokensLayer: true,
    });
    expect(layeredFrozen).toMatch(/^@layer tokens \{/);
    expect(layeredFrozen).toContain('color-scheme: dark;');
    expect(layeredFrozen).toContain('[data-skin="linear-obsidian"]');
    expect(layeredFrozen).toContain('[data-skin="daylight-ink"]');
    expect(layeredFrozen).not.toContain('[data-skin="kaiwu-paper"]');

    const css = renderWorkbenchTokensCss();
    expect(css).toContain('[data-theme="light"]');
    expect(css).toContain('[data-theme="dark"]');
    expect(css).toContain('--kw-accent: #C84B31;');
    expect(css).toContain('--kw-accent: #E8684A;');
    expect(css).toContain('--kw-pass: var(--kw-state-verified);');
    expect(css).not.toMatch(/prefers-color-scheme\s*:\s*dark/i);
    expect(css).not.toMatch(/!\s*important/i);

    const layered = renderWorkbenchTokensCss({ wrapInTokensLayer: true });
    expect(layered).toMatch(/^@layer tokens \{/);

    const built = buildThemeCss(KAIWU_WORKBENCH_THEME_CONFIG);
    expect(built).toContain('html[data-theme="dark"]');
    expect(built).toContain('--kw-bg: #0E1014;');
    expect(built).not.toMatch(/prefers-color-scheme\s*:\s*dark/i);
  });

  it('applyDocumentThemeState 与 readDocumentThemeState 支持可选 skin 绑定 root.dataset.skin', () => {
    const dataset: DOMStringMap = {};
    const doc = {
      documentElement: {
        dataset,
        setAttribute(name: string, value: string) {
          if (name === 'data-skin') dataset.skin = value;
        },
      },
    } as unknown as Document;

    applyDocumentThemeState(doc, { theme: 'dark', skin: 'linear-obsidian' });
    expect(dataset.skin).toBe('linear-obsidian');
    expect(readDocumentThemeState(doc)).toEqual({
      theme: 'dark',
      palette: '',
      layout: '',
      reducedMotion: false,
      skin: 'linear-obsidian',
    });

    const emptyDoc = { documentElement: { dataset: {} as DOMStringMap } } as unknown as Document;
    expect(readDocumentThemeState(emptyDoc, { theme: 'light', skin: 'daylight-ink' })).toEqual({
      theme: 'light',
      palette: '',
      layout: '',
      reducedMotion: false,
      skin: 'daylight-ink',
    });
  });

  it('index.ts 单文件自包含（0 外部/相对 import 或 export from）且与 workbench-theme.ts 100% 模板中立', () => {
    const indexSource = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8');
    const barrelSource = readFileSync(new URL('../src/workbench-theme.ts', import.meta.url), 'utf8');
    const templatePattern =
      /veltrix|talmo|edith|quadrupole|kinetic[-_]?loaders|code[-_]?xr|haven|refract|defined[-_]?aurora|atelier[-_]?os|kinetix[-_]?(?:compute|studio)|aether[-_]?spatial|scrolltide|ui[-_]?moments|spatial[-_]?editorial|linear[-_]?issue|screen[-_]?studio|family[-_]?wallet|poolsuite|axiom[-_]?telemetry|resend[-_]?dev|raycast[-_]?command|nothing[-_]?dot|rauno[-_]?craft|amie[-_]?collab|weeksync[-_]?paper|daylight[-_]?eink|knob[-_]?hardware|nogood[-_]?brutal|fluxbeam[-_]?kinetix|data[-_]?charts|live[-_]?activities|--(?:vx|tm|ed|qp|kl|cx|hv|rf|df|at|kx|ae|st|um|ln|ss|fm|ps|ax|rs|ry|nd|rn|am|ws|dl|kb|ng|fb|dc|la)-/i;

    expect(indexSource).not.toMatch(templatePattern);
    expect(barrelSource).not.toMatch(templatePattern);
    // 守卫单文件自包含契约（0 import / export ... from）
    expect(indexSource).not.toMatch(/^\s*(?:import|export)\b[^;\n]*\bfrom\s+['"]/m);
    expect(FROZEN_SKINS_REEXPORT).toBe(KAIWU_FROZEN_SKINS);
    expect(FROZEN_SKIN_CATALOG_REEXPORT).toBe(KAIWU_FROZEN_SKIN_CATALOG);
    expect(FROZEN_SKIN_STATIC_TOKENS_REEXPORT).toBe(KAIWU_FROZEN_SKIN_STATIC_TOKENS);
    expect(FROZEN_SKIN_TOKENS_REEXPORT).toBe(KAIWU_FROZEN_SKIN_TOKENS);
    expect(WORKBENCH_THEME_TOKENS_REEXPORT).toBe(KAIWU_WORKBENCH_THEME_TOKENS);
    expect(renderFrozenSkinsCssReexport).toBe(renderFrozenSkinsCss);
    expect(renderWorkbenchTokensCssReexport).toBe(renderWorkbenchTokensCss);
    expect(verifyFrozenSkinsContrastReexport).toBe(verifyFrozenSkinsContrast);
  });
});
