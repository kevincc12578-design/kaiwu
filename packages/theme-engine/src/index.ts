export type ThemeMode = 'dark' | 'light';

type CssTokens = Readonly<Record<`--${string}`, string>>;

export interface ThemeColorPropertyDef {
  readonly name: `--${string}`;
  readonly initialValue: string;
  readonly inherits?: boolean;
}

export interface ThemePaletteDefinition<TId extends string = string> {
  readonly id: TId;
  readonly label: string;
  readonly tokens: CssTokens;
  readonly swatches?: readonly string[];
}

export interface ThemeCompoundOverride {
  readonly selector: string;
  readonly tokens: CssTokens;
}

export interface ThemeConfig<TPaletteId extends string = string> {
  readonly defaultMode: ThemeMode;
  readonly defaultPalette: TPaletteId;
  readonly themeAttr?: string;
  readonly paletteAttr?: string;
  readonly reducedMotionAttr?: string;
  readonly colorProperties: readonly ThemeColorPropertyDef[];
  readonly staticTokens?: CssTokens;
  readonly modes: Readonly<Record<ThemeMode, CssTokens>>;
  readonly palettes: Readonly<Record<TPaletteId, ThemePaletteDefinition<TPaletteId>>>;
  readonly paletteOrder?: readonly TPaletteId[];
  readonly compoundOverrides?: readonly ThemeCompoundOverride[];
  readonly transitionDurationMs?: number;
  readonly transitionEasing?: string;
  readonly wrapInTokensLayer?: boolean;
  readonly includeReducedMotionGuard?: boolean;
}

export interface DocumentThemePatch {
  readonly theme?: ThemeMode;
  readonly palette?: string;
  readonly layout?: string;
  readonly skin?: string;
  readonly reducedMotion?: boolean;
  readonly attrs?: Readonly<Record<string, string | undefined>>;
}

export interface DocumentThemeState {
  readonly theme: ThemeMode;
  readonly palette: string;
  readonly layout: string;
  readonly reducedMotion: boolean;
  readonly skin?: string;
}

const DEFAULT_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const CUSTOM_PROPERTY_NAME = /^--[-\w\u0080-\u{10ffff}]+$/u;
const ATTRIBUTE_NAME = /^[a-z_][-\w]*$/i;
const STILL_TRANSITION_DECLS = ['transition-duration: 0.01ms;'] as const;

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'dark' || value === 'light';
}

export function isPaletteInConfig<TPaletteId extends string>(
  config: ThemeConfig<TPaletteId>,
  value: unknown,
): value is TPaletteId {
  return typeof value === 'string' && Object.hasOwn(config.palettes, value);
}

// Keep config values inside their CSS declaration or selector, including quoted strings and functions.
function cssFragment(input: string, label: string): string {
  const value = typeof input === 'string' ? input.trim() : '';
  const invalid = () => new TypeError(`Invalid CSS ${label}.`);
  if (!value || value.includes('\0')) throw invalid();

  const closing: string[] = [];
  let quote = '';
  for (let index = 0; index < value.length; index += 1) {
    const ch = value[index]!;
    if (ch === '\\') {
      index += 1;
      if (index === value.length) throw invalid();
      continue;
    }
    if (quote) {
      if (ch === quote) quote = '';
      if (ch === '\n' || ch === '\r' || ch === '\f') throw invalid();
      continue;
    }
    if (ch === '/' && value[index + 1] === '*') {
      const end = value.indexOf('*/', index + 2);
      if (end === -1) throw invalid();
      index = end + 1;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    if (ch === '(') closing.push(')');
    if (ch === '[') closing.push(']');
    if ((ch === ')' || ch === ']') && closing.pop() !== ch) throw invalid();
    if (ch === '{' || ch === '}') throw invalid();
    if (closing.length === 0 && (ch === ';' || ch === '@' || ch === '!')) throw invalid();
  }
  if (quote || closing.length > 0) throw invalid();
  return value;
}

function assertPropertyName(name: string): void {
  if (!CUSTOM_PROPERTY_NAME.test(name)) throw new TypeError(`Invalid CSS custom property name: ${name}.`);
}

function tokenDeclarations(tokens: CssTokens): string[] {
  return Object.entries(tokens).map(([name, value]) => {
    assertPropertyName(name);
    return `${name}: ${cssFragment(value, `value for ${name}`)};`;
  });
}

function entriesToDecls(tokens: Readonly<Record<string, string>>): string[] {
  return Object.entries(tokens).map(([name, value]) => `${name}: ${value};`);
}

function cssBlock(selector: string, declarations: readonly string[]): string {
  return [`${selector} {`, ...declarations.map((d) => `  ${d}`), '}'].join('\n');
}

function indentCss(css: string): string {
  return css.replace(/^(.+)$/gm, '  $1');
}

function wrapTokensLayer(css: string, enabled: boolean): string {
  return enabled ? `@layer tokens {\n${indentCss(css)}\n}` : css;
}

function attributeSelector(name: string, value: string): string {
  if (!ATTRIBUTE_NAME.test(name)) throw new TypeError(`Invalid CSS attribute name: ${name}.`);
  const escaped = value.replace(/["\\\u0000-\u001f\u007f]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `);
  return `html[${name}="${escaped}"]`;
}

function getPalette<TPaletteId extends string>(config: ThemeConfig<TPaletteId>, id: string): ThemePaletteDefinition<TPaletteId> {
  if (!id || id.includes('\0') || !isPaletteInConfig(config, id) || config.palettes[id]?.id !== id) {
    throw new TypeError(`Invalid theme palette: ${id}.`);
  }
  return config.palettes[id];
}

export function buildThemeCss<TPaletteId extends string>(config: ThemeConfig<TPaletteId>): string {
  const { defaultMode, defaultPalette } = config;
  if (!isThemeMode(defaultMode)) throw new TypeError('Invalid default theme mode.');
  const duration = config.transitionDurationMs ?? 460;
  if (!Number.isFinite(duration) || duration < 0) throw new TypeError('Invalid theme transition duration.');
  const easing = cssFragment(config.transitionEasing ?? DEFAULT_EASING, 'transition easing');
  const themeAttr = config.themeAttr ?? 'data-theme';
  const paletteAttr = config.paletteAttr ?? 'data-palette';
  const reducedMotionAttr = config.reducedMotionAttr ?? 'data-reduced-motion';
  const alternateMode: ThemeMode = defaultMode === 'dark' ? 'light' : 'dark';

  const propertyNames = new Set<string>();
  const propertyRules = config.colorProperties.map(({ name, initialValue, inherits = true }) => {
    assertPropertyName(name);
    if (propertyNames.has(name)) throw new TypeError(`Duplicate CSS color property: ${name}.`);
    if (typeof inherits !== 'boolean') throw new TypeError(`Invalid inheritance for CSS color property: ${name}.`);
    propertyNames.add(name);
    return `@property ${name} { syntax: "<color>"; inherits: ${inherits}; initial-value: ${cssFragment(initialValue, `initial value for ${name}`)}; }`;
  });

  const root = [
    `color-scheme: ${defaultMode};`,
    ...tokenDeclarations(config.modes[defaultMode]),
    ...tokenDeclarations(getPalette(config, defaultPalette).tokens),
    ...tokenDeclarations(config.staticTokens ?? {}),
    ...(propertyNames.size > 0 ? [`transition-property: ${[...propertyNames].join(', ')};`] : []),
    `transition-duration: ${duration}ms;`,
    `transition-timing-function: ${easing};`,
  ];

  const blocks = [
    ...propertyRules,
    cssBlock(':root', root),
    cssBlock(attributeSelector(themeAttr, alternateMode), [
      `color-scheme: ${alternateMode};`,
      ...tokenDeclarations(config.modes[alternateMode]),
    ]),
    ...(config.paletteOrder ?? Object.keys(config.palettes)).map((id) =>
      cssBlock(attributeSelector(paletteAttr, id), tokenDeclarations(getPalette(config, id).tokens)),
    ),
    ...(config.compoundOverrides ?? []).map(({ selector, tokens }) =>
      cssBlock(cssFragment(selector, 'compound selector'), tokenDeclarations(tokens)),
    ),
  ];

  if (config.includeReducedMotionGuard !== false) {
    blocks.push(
      `@media (prefers-reduced-motion: reduce) {\n${indentCss(cssBlock(':root', STILL_TRANSITION_DECLS))}\n}`,
      cssBlock(attributeSelector(reducedMotionAttr, 'true'), STILL_TRANSITION_DECLS),
    );
  }

  return wrapTokensLayer(blocks.join('\n\n'), config.wrapInTokensLayer !== false);
}

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const DATASET_PATCH_KEYS = ['theme', 'palette', 'layout', 'skin'] as const;

export function applyDocumentThemeState(doc: Document | null | undefined, patch: DocumentThemePatch): void {
  const root = doc?.documentElement;
  if (!root) return;
  for (const key of DATASET_PATCH_KEYS) {
    const val = patch[key];
    if (isNonEmptyString(val)) root.dataset[key] = val;
  }
  if (typeof patch.reducedMotion === 'boolean') root.dataset.reducedMotion = String(patch.reducedMotion);
  for (const [name, value] of Object.entries(patch.attrs ?? {})) {
    if (isNonEmptyString(value)) root.setAttribute(name, value);
  }
}

export function readDocumentThemeState(
  doc: Document | null | undefined,
  defaults?: { theme?: ThemeMode; palette?: string; layout?: string; skin?: string },
): DocumentThemeState {
  const state = doc?.documentElement?.dataset;
  const skin = state?.skin || defaults?.skin;
  return {
    theme: isThemeMode(state?.theme) ? state.theme : defaults?.theme ?? 'dark',
    palette: state?.palette || defaults?.palette || '',
    layout: state?.layout || defaults?.layout || '',
    reducedMotion: state?.reducedMotion === 'true',
    ...(skin ? { skin } : {}),
  };
}

/* ============================================================================
 * 官方 3 套冻结皮肤 × 明暗双模（6 组组合）单一事实源
 * 全量内联于 index.ts，0 外部/相对 import，模板中立，兼容原生单文件收集契约。
 * ========================================================================== */

export const KAIWU_FROZEN_SKINS = ['kaiwu-paper', 'linear-obsidian', 'daylight-ink'] as const;
export type KaiwuFrozenSkinId = (typeof KAIWU_FROZEN_SKINS)[number];

export function isKaiwuFrozenSkinId(value: unknown): value is KaiwuFrozenSkinId {
  return typeof value === 'string' && (KAIWU_FROZEN_SKINS as readonly string[]).includes(value);
}

export interface KaiwuFrozenSkinMeta {
  readonly id: KaiwuFrozenSkinId;
  readonly name: string;
  readonly tagline: string;
  readonly bgHex: Readonly<Record<ThemeMode, string>>;
  readonly surfaceHex: Readonly<Record<ThemeMode, string>>;
  readonly accentHex: Readonly<Record<ThemeMode, string>>;
  readonly swatches: readonly string[];
}

const EU3_PRIMARY_STATE_NAMES = ['verified', 'unknown', 'unevaluated', 'blocked', 'stale'] as const;
type Eu3PrimaryStateName = (typeof EU3_PRIMARY_STATE_NAMES)[number];
type StateTriplet = readonly [fg: string, bg: string, border: string];

const STATE_COMPAT_ALIASES = Object.freeze({
  '--kw-state-pending': 'var(--kw-state-unknown)',
  '--kw-state-pending-bg': 'var(--kw-state-unknown-bg)',
  '--kw-state-pending-border': 'var(--kw-state-unknown-border)',
  '--kw-state-muted': 'var(--kw-state-unevaluated)',
  '--kw-state-muted-bg': 'var(--kw-state-unevaluated-bg)',
  '--kw-state-muted-border': 'var(--kw-state-unevaluated-border)',
  '--kw-pass': 'var(--kw-state-verified)',
  '--kw-pass-bg': 'var(--kw-state-verified-bg)',
  '--kw-warn': 'var(--kw-state-unknown)',
  '--kw-warn-bg': 'var(--kw-state-unknown-bg)',
  '--kw-fail': 'var(--kw-state-blocked)',
  '--kw-fail-bg': 'var(--kw-state-blocked-bg)',
  '--kw-legacy': 'var(--kw-state-unevaluated)',
  '--kw-legacy-bg': 'var(--kw-state-unevaluated-bg)',
  '--kw-specular': 'var(--kw-accent-soft)',
} as const);

const FROZEN_STATIC_TOKENS_RAW = {
  '--kw-font-sans': "'Inter', 'Noto Sans SC', 'PingFang SC', -apple-system, BlinkMacSystemFont, sans-serif",
  '--kw-font-mono': "'JetBrains Mono', 'SFMono-Regular', ui-monospace, Menlo, Consolas, monospace",
  '--kw-text-xs': '11px', '--kw-text-sm': '12px', '--kw-text-base': '13.5px', '--kw-text-md': '15px',
  '--kw-text-lg': '18px', '--kw-text-xl': '22px', '--kw-text-2xl': '28px',
  '--kw-leading-tight': '1.2', '--kw-leading-snug': '1.38', '--kw-leading-normal': '1.55',
  '--kw-space-1': '4px', '--kw-space-2': '8px', '--kw-space-3': '12px', '--kw-space-4': '16px',
  '--kw-space-5': '20px', '--kw-space-6': '24px', '--kw-space-8': '32px', '--kw-space-10': '40px',
  '--kw-topbar-h': '48px', '--kw-sidebar-w': '240px', '--kw-sidebar-collapsed-w': '64px',
  '--kw-drawer-w': '440px', '--kw-content-max-w': '1360px',
  '--kw-radius-sm': '6px', '--kw-radius-md': '10px', '--kw-radius-lg': '14px', '--kw-radius-pill': '999px',
  '--kw-ease-standard': 'cubic-bezier(0.2, 0.8, 0.2, 1)', '--kw-ease-out': 'cubic-bezier(0.16, 1, 0.3, 1)',
  '--kw-duration-fast': '120ms', '--kw-duration-base': '180ms', '--kw-duration-slow': '260ms',
  '--kw-z-base': '1', '--kw-z-sticky': '20', '--kw-z-topbar': '30',
  '--kw-z-drawer': '50', '--kw-z-modal': '70', '--kw-z-toast': '90',
  '--kw-swatch-kaiwu-paper': '#C84B31', '--kw-swatch-linear-obsidian': '#4F46E5', '--kw-swatch-daylight-ink': '#1F6E58',
} as const;

export type FrozenSkinStaticTokenName = keyof typeof FROZEN_STATIC_TOKENS_RAW;
export type FrozenSkinStaticTokens = Readonly<Record<FrozenSkinStaticTokenName, string>>;
export const KAIWU_FROZEN_SKIN_STATIC_TOKENS: FrozenSkinStaticTokens = Object.freeze(FROZEN_STATIC_TOKENS_RAW);

interface ModeTokenSpec {
  readonly surfaces: readonly [bg: string, surface: string, elevated: string, subtle: string, stage: string];
  readonly borders: readonly [border: string, strong: string, subtle: string, gridLine: string];
  readonly inks: readonly [ink: string, muted: string, subtle: string];
  readonly accent: readonly [base: string, hover: string, soft: string, softInk: string, ink: string, border: string];
  readonly danger: readonly [base: string, hover: string, soft: string, ink: string];
  readonly focus: string;
  readonly states: Readonly<Record<Eu3PrimaryStateName, StateTriplet>>;
  readonly lock: StateTriplet;
  readonly shadows: readonly [xs: string, sm: string, md: string, sheet: string, backdrop: string];
}

function defineModeTokens(spec: ModeTokenSpec) {
  const [bg, surface, elevated, surfaceSubtle, stage] = spec.surfaces;
  const [border, borderStrong, borderSubtle, gridLine] = spec.borders;
  const [ink, inkMuted, inkSubtle] = spec.inks;
  const [accent, accentHover, accentSoft, accentSoftInk, accentInk, accentBorder] = spec.accent;
  const [danger, dangerHover, dangerSoft, dangerInk] = spec.danger;
  const { verified, unknown, unevaluated, blocked, stale } = spec.states;
  const [lockInk, lockBg, lockBorder] = spec.lock;
  const [shadowXs, shadowSm, shadowMd, shadowSheet, backdrop] = spec.shadows;

  return Object.freeze({
    '--kw-bg': bg, '--kw-surface': surface, '--kw-surface-elevated': elevated,
    '--kw-surface-subtle': surfaceSubtle, '--kw-canvas-stage': stage,
    '--kw-border': border, '--kw-border-strong': borderStrong, '--kw-border-subtle': borderSubtle, '--kw-grid-line': gridLine,
    '--kw-ink': ink, '--kw-ink-muted': inkMuted, '--kw-ink-subtle': inkSubtle,
    '--kw-accent': accent, '--kw-accent-hover': accentHover, '--kw-accent-soft': accentSoft,
    '--kw-accent-soft-ink': accentSoftInk, '--kw-accent-ink': accentInk, '--kw-accent-border': accentBorder,
    '--kw-danger': danger, '--kw-danger-hover': dangerHover, '--kw-danger-soft': dangerSoft, '--kw-danger-ink': dangerInk,
    '--kw-focus-guide': spec.focus,
    '--kw-state-verified': verified[0], '--kw-state-verified-bg': verified[1], '--kw-state-verified-border': verified[2],
    '--kw-state-unknown': unknown[0], '--kw-state-unknown-bg': unknown[1], '--kw-state-unknown-border': unknown[2],
    '--kw-state-unevaluated': unevaluated[0], '--kw-state-unevaluated-bg': unevaluated[1], '--kw-state-unevaluated-border': unevaluated[2],
    '--kw-state-blocked': blocked[0], '--kw-state-blocked-bg': blocked[1], '--kw-state-blocked-border': blocked[2],
    '--kw-state-stale': stale[0], '--kw-state-stale-bg': stale[1], '--kw-state-stale-border': stale[2],
    ...STATE_COMPAT_ALIASES,
    '--kw-lock-ink': lockInk, '--kw-lock-bg': lockBg, '--kw-lock-border': lockBorder,
    '--kw-shadow-xs': shadowXs, '--kw-shadow-sm': shadowSm, '--kw-shadow-md': shadowMd,
    '--kw-shadow-sheet': shadowSheet, '--kw-backdrop': backdrop,
  });
}

export type FrozenSkinModeTokenName = keyof ReturnType<typeof defineModeTokens>;
export type FrozenSkinModeTokens = Readonly<Record<FrozenSkinModeTokenName, string>>;
export type FrozenSkinTokenPair = Readonly<Record<ThemeMode, FrozenSkinModeTokens>>;

export const KAIWU_FROZEN_SKIN_TOKENS: Readonly<Record<KaiwuFrozenSkinId, FrozenSkinTokenPair>> = Object.freeze({
  'kaiwu-paper': Object.freeze({
    light: defineModeTokens({
      surfaces: ['#F5F4F0', '#FFFFFF', '#FAF9F6', '#EFEDE7', '#EAE8E1'],
      borders: ['#E2DFD7', '#C9C3B8', '#ECE9E2', 'rgba(23, 21, 19, 0.055)'],
      inks: ['#171513', '#544E47', '#635C54'],
      accent: ['#C84B31', '#AD3E27', 'rgba(200, 75, 49, 0.11)', '#A63820', '#FFFFFF', 'rgba(200, 75, 49, 0.34)'],
      danger: ['#B42318', '#911D14', 'rgba(180, 35, 24, 0.10)', '#FFFFFF'],
      focus: '#2563EB',
      states: {
        verified: ['#156942', 'rgba(21, 105, 66, 0.11)', 'rgba(21, 105, 66, 0.30)'],
        unknown: ['#8B5204', 'rgba(139, 82, 4, 0.11)', 'rgba(139, 82, 4, 0.30)'],
        unevaluated: ['#4F4A43', 'rgba(79, 74, 67, 0.10)', 'rgba(79, 74, 67, 0.26)'],
        blocked: ['#B42318', 'rgba(180, 35, 24, 0.11)', 'rgba(180, 35, 24, 0.30)'],
        stale: ['#6425C9', 'rgba(100, 37, 201, 0.11)', 'rgba(100, 37, 201, 0.30)'],
      },
      lock: ['#7D4F06', 'rgba(139, 82, 4, 0.09)', 'rgba(125, 79, 6, 0.36)'],
      shadows: [
        '0 1px 1px rgba(23, 21, 19, 0.04)',
        '0 1px 2px rgba(23, 21, 19, 0.06), 0 1px 3px rgba(23, 21, 19, 0.04)',
        '0 10px 28px rgba(23, 21, 19, 0.10)',
        '0 20px 52px rgba(23, 21, 19, 0.20)',
        'rgba(23, 21, 19, 0.42)',
      ],
    }),
    dark: defineModeTokens({
      surfaces: ['#0E1014', '#161922', '#1D222E', '#12151C', '#090B0F'],
      borders: ['#272D3D', '#3A4359', '#1F2533', 'rgba(241, 244, 249, 0.05)'],
      inks: ['#F1F4F9', '#A6B1C6', '#8D99B2'],
      accent: ['#E8684A', '#F07C60', 'rgba(232, 104, 74, 0.16)', '#F7967E', '#120C0A', 'rgba(232, 104, 74, 0.42)'],
      danger: ['#F87171', '#FCA5A5', 'rgba(248, 113, 113, 0.16)', '#1A0808'],
      focus: '#60A5FA',
      states: {
        verified: ['#4ADE80', 'rgba(74, 222, 128, 0.14)', 'rgba(74, 222, 128, 0.34)'],
        unknown: ['#FBBF24', 'rgba(251, 191, 36, 0.14)', 'rgba(251, 191, 36, 0.34)'],
        unevaluated: ['#AEB9CE', 'rgba(174, 185, 206, 0.14)', 'rgba(174, 185, 206, 0.30)'],
        blocked: ['#FCA5A5', 'rgba(248, 113, 113, 0.15)', 'rgba(248, 113, 113, 0.36)'],
        stale: ['#C4B5FD', 'rgba(167, 139, 250, 0.15)', 'rgba(167, 139, 250, 0.36)'],
      },
      lock: ['#F7CC5E', 'rgba(251, 191, 36, 0.12)', 'rgba(247, 204, 94, 0.40)'],
      shadows: [
        '0 1px 1px rgba(0, 0, 0, 0.24)',
        '0 1px 2px rgba(0, 0, 0, 0.30)',
        '0 12px 32px rgba(0, 0, 0, 0.44)',
        '0 24px 64px rgba(0, 0, 0, 0.62)',
        'rgba(6, 8, 12, 0.66)',
      ],
    }),
  }),
  'linear-obsidian': Object.freeze({
    light: defineModeTokens({
      surfaces: ['#F7F8FA', '#FFFFFF', '#F1F3F7', '#EBEEF5', '#E6E9F0'],
      borders: ['#DDE1EA', '#C3C9D8', '#E9ECF3', 'rgba(17, 19, 24, 0.05)'],
      inks: ['#111318', '#4B5262', '#5D6577'],
      accent: ['#4F46E5', '#4338CA', 'rgba(79, 70, 229, 0.10)', '#3E36C9', '#FFFFFF', 'rgba(79, 70, 229, 0.34)'],
      danger: ['#B91C1C', '#991B1B', 'rgba(185, 28, 28, 0.10)', '#FFFFFF'],
      focus: '#4F46E5',
      states: {
        verified: ['#116B49', 'rgba(17, 107, 73, 0.11)', 'rgba(17, 107, 73, 0.30)'],
        unknown: ['#8B5204', 'rgba(139, 82, 4, 0.11)', 'rgba(139, 82, 4, 0.30)'],
        unevaluated: ['#4A5161', 'rgba(74, 81, 97, 0.10)', 'rgba(74, 81, 97, 0.26)'],
        blocked: ['#B91C1C', 'rgba(185, 28, 28, 0.11)', 'rgba(185, 28, 28, 0.30)'],
        stale: ['#6B21A8', 'rgba(107, 33, 168, 0.11)', 'rgba(107, 33, 168, 0.30)'],
      },
      lock: ['#7C4D07', 'rgba(124, 77, 7, 0.09)', 'rgba(124, 77, 7, 0.34)'],
      shadows: [
        '0 1px 1px rgba(17, 19, 24, 0.04)',
        '0 1px 2px rgba(17, 19, 24, 0.06)',
        '0 10px 28px rgba(17, 19, 24, 0.09)',
        '0 20px 52px rgba(17, 19, 24, 0.18)',
        'rgba(17, 19, 24, 0.42)',
      ],
    }),
    dark: defineModeTokens({
      surfaces: ['#090A0F', '#11131B', '#181B26', '#0D0F16', '#050609'],
      borders: ['#232736', '#353C52', '#1B1F2C', 'rgba(242, 244, 248, 0.048)'],
      inks: ['#F2F4F8', '#A1AABF', '#8C96AE'],
      accent: ['#818CF8', '#98A2FA', 'rgba(129, 140, 248, 0.16)', '#A5AEFC', '#090A0F', 'rgba(129, 140, 248, 0.42)'],
      danger: ['#F87171', '#FCA5A5', 'rgba(248, 113, 113, 0.16)', '#170606'],
      focus: '#818CF8',
      states: {
        verified: ['#4ADE80', 'rgba(74, 222, 128, 0.14)', 'rgba(74, 222, 128, 0.34)'],
        unknown: ['#FBBF24', 'rgba(251, 191, 36, 0.14)', 'rgba(251, 191, 36, 0.34)'],
        unevaluated: ['#AAB3C7', 'rgba(170, 179, 199, 0.14)', 'rgba(170, 179, 199, 0.30)'],
        blocked: ['#FCA5A5', 'rgba(248, 113, 113, 0.15)', 'rgba(248, 113, 113, 0.36)'],
        stale: ['#C4B5FD', 'rgba(196, 181, 253, 0.15)', 'rgba(196, 181, 253, 0.36)'],
      },
      lock: ['#F7CC5E', 'rgba(251, 191, 36, 0.12)', 'rgba(247, 204, 94, 0.40)'],
      shadows: [
        '0 1px 1px rgba(0, 0, 0, 0.32)',
        '0 1px 2px rgba(0, 0, 0, 0.38)',
        '0 12px 32px rgba(0, 0, 0, 0.54)',
        '0 24px 64px rgba(0, 0, 0, 0.72)',
        'rgba(4, 5, 8, 0.72)',
      ],
    }),
  }),
  'daylight-ink': Object.freeze({
    light: defineModeTokens({
      surfaces: ['#FBF8F1', '#FFFDF8', '#F4EFE4', '#EEE8DA', '#EBE4D5'],
      borders: ['#E2DACB', '#C9BEA9', '#EFE9DC', 'rgba(30, 26, 22, 0.055)'],
      inks: ['#1E1A16', '#554D44', '#655B50'],
      accent: ['#1F6E58', '#175846', 'rgba(31, 110, 88, 0.11)', '#165946', '#FFFFFF', 'rgba(31, 110, 88, 0.34)'],
      danger: ['#B3261E', '#8E1D17', 'rgba(179, 38, 30, 0.10)', '#FFFFFF'],
      focus: '#1F6E58',
      states: {
        verified: ['#18684C', 'rgba(24, 104, 76, 0.11)', 'rgba(24, 104, 76, 0.30)'],
        unknown: ['#885004', 'rgba(136, 80, 4, 0.11)', 'rgba(136, 80, 4, 0.30)'],
        unevaluated: ['#534C43', 'rgba(83, 76, 67, 0.10)', 'rgba(83, 76, 67, 0.26)'],
        blocked: ['#B3261E', 'rgba(179, 38, 30, 0.11)', 'rgba(179, 38, 30, 0.30)'],
        stale: ['#662BB8', 'rgba(102, 43, 184, 0.11)', 'rgba(102, 43, 184, 0.30)'],
      },
      lock: ['#7B4D06', 'rgba(123, 77, 6, 0.09)', 'rgba(123, 77, 6, 0.35)'],
      shadows: [
        '0 1px 1px rgba(30, 26, 22, 0.04)',
        '0 1px 2px rgba(30, 26, 22, 0.06)',
        '0 10px 28px rgba(30, 26, 22, 0.09)',
        '0 20px 52px rgba(30, 26, 22, 0.18)',
        'rgba(30, 26, 22, 0.42)',
      ],
    }),
    dark: defineModeTokens({
      surfaces: ['#141210', '#1D1A17', '#26221E', '#181512', '#0F0D0B'],
      borders: ['#332E28', '#4A433B', '#29241F', 'rgba(245, 239, 230, 0.05)'],
      inks: ['#F5EFE6', '#B6ACA0', '#9D9285'],
      accent: ['#52B788', '#6AC69B', 'rgba(82, 183, 136, 0.16)', '#7ED1AA', '#0C1611', 'rgba(82, 183, 136, 0.42)'],
      danger: ['#F87171', '#FCA5A5', 'rgba(248, 113, 113, 0.16)', '#1C0908'],
      focus: '#52B788',
      states: {
        verified: ['#5CD39A', 'rgba(92, 211, 154, 0.14)', 'rgba(92, 211, 154, 0.34)'],
        unknown: ['#F8C146', 'rgba(248, 193, 70, 0.14)', 'rgba(248, 193, 70, 0.34)'],
        unevaluated: ['#BAB0A4', 'rgba(186, 176, 164, 0.14)', 'rgba(186, 176, 164, 0.30)'],
        blocked: ['#FCA5A5', 'rgba(248, 113, 113, 0.15)', 'rgba(248, 113, 113, 0.36)'],
        stale: ['#C9B8FF', 'rgba(201, 184, 255, 0.15)', 'rgba(201, 184, 255, 0.36)'],
      },
      lock: ['#F6CA5B', 'rgba(246, 202, 91, 0.12)', 'rgba(246, 202, 91, 0.40)'],
      shadows: [
        '0 1px 1px rgba(0, 0, 0, 0.28)',
        '0 1px 2px rgba(0, 0, 0, 0.34)',
        '0 12px 32px rgba(0, 0, 0, 0.48)',
        '0 24px 64px rgba(0, 0, 0, 0.66)',
        'rgba(10, 8, 6, 0.68)',
      ],
    }),
  }),
});

function buildSkinMeta(id: KaiwuFrozenSkinId, name: string, tagline: string, swatchBgMode: ThemeMode = 'light'): KaiwuFrozenSkinMeta {
  const pair = KAIWU_FROZEN_SKIN_TOKENS[id];
  const modePair = (token: FrozenSkinModeTokenName) => Object.freeze({ light: pair.light[token], dark: pair.dark[token] });
  return Object.freeze({
    id,
    name,
    tagline,
    bgHex: modePair('--kw-bg'),
    surfaceHex: modePair('--kw-surface'),
    accentHex: modePair('--kw-accent'),
    swatches: Object.freeze([pair[swatchBgMode]['--kw-bg'], pair.light['--kw-ink'], pair.light['--kw-accent']]),
  });
}

export const KAIWU_FROZEN_SKIN_CATALOG: Readonly<Record<KaiwuFrozenSkinId, KaiwuFrozenSkinMeta>> = Object.freeze({
  'kaiwu-paper': buildSkinMeta('kaiwu-paper', '开物宣纸', '宣纸暖白 / 墨夜黑 + 朱砂主色 · 1px 暖灰瑞士网格'),
  'linear-obsidian': buildSkinMeta('linear-obsidian', '深墨冷靛', '极简工程师风 · 锐利细线 + 冷靛主色', 'dark'),
  'daylight-ink': buildSkinMeta('daylight-ink', '纸墨护眼', '暖米纸 / 深咖炭 + 墨绿主色 · 低眩光阅读质感'),
});

const WORKBENCH_MODE_TOKEN_NAMES = [
  '--kw-bg', '--kw-surface', '--kw-surface-elevated', '--kw-canvas-stage',
  '--kw-border', '--kw-border-strong', '--kw-ink', '--kw-ink-muted', '--kw-ink-subtle',
  '--kw-accent', '--kw-accent-hover', '--kw-accent-soft', '--kw-accent-ink', '--kw-focus-guide',
  '--kw-state-verified', '--kw-state-unknown', '--kw-state-unevaluated', '--kw-state-blocked', '--kw-state-stale',
  '--kw-pass', '--kw-warn', '--kw-fail', '--kw-lock-ink', '--kw-lock-bg',
] as const satisfies readonly FrozenSkinModeTokenName[];

const WORKBENCH_STATIC_TOKEN_NAMES = [
  '--kw-font-sans', '--kw-font-mono', '--kw-radius-sm', '--kw-radius-md', '--kw-radius-lg', '--kw-radius-pill',
] as const satisfies readonly FrozenSkinStaticTokenName[];

const WORKBENCH_ACCENT_TOKEN_NAMES = ['--kw-accent', '--kw-accent-hover', '--kw-accent-soft', '--kw-accent-ink'] as const;

export type WorkbenchThemeTokenName = (typeof WORKBENCH_MODE_TOKEN_NAMES)[number];
export type WorkbenchStaticTokenName = (typeof WORKBENCH_STATIC_TOKEN_NAMES)[number];
export type WorkbenchThemeModeTokens = Readonly<Record<WorkbenchThemeTokenName, string>>;
export type WorkbenchStaticTokens = Readonly<Record<WorkbenchStaticTokenName, string>>;

export interface WorkbenchThemeTokens {
  readonly light: WorkbenchThemeModeTokens;
  readonly dark: WorkbenchThemeModeTokens;
  readonly static: WorkbenchStaticTokens;
}

function pickTokens<K extends string>(
  source: Readonly<Record<K, string>>,
  keys: readonly K[],
): Readonly<Record<K, string>> {
  const out = {} as Record<K, string>;
  for (const key of keys) out[key] = source[key];
  return Object.freeze(out);
}

/**
 * 开物工作台唯一事实源视觉 Token 表（直接从 KAIWU_FROZEN_SKIN_TOKENS['kaiwu-paper'] 零副本派生）。
 * 内联于 index.ts 以保持单文件自包含，兼容原生单文件收集契约。
 */
export const KAIWU_WORKBENCH_THEME_TOKENS: WorkbenchThemeTokens = Object.freeze({
  light: pickTokens(KAIWU_FROZEN_SKIN_TOKENS['kaiwu-paper'].light, WORKBENCH_MODE_TOKEN_NAMES),
  dark: pickTokens(KAIWU_FROZEN_SKIN_TOKENS['kaiwu-paper'].dark, WORKBENCH_MODE_TOKEN_NAMES),
  static: pickTokens(KAIWU_FROZEN_SKIN_STATIC_TOKENS, WORKBENCH_STATIC_TOKEN_NAMES),
});

export type WorkbenchPaletteId = 'vermilion';

export const KAIWU_WORKBENCH_THEME_CONFIG: ThemeConfig<WorkbenchPaletteId> = Object.freeze<ThemeConfig<WorkbenchPaletteId>>({
  defaultMode: 'light',
  defaultPalette: 'vermilion',
  themeAttr: 'data-theme',
  paletteAttr: 'data-palette',
  reducedMotionAttr: 'data-reduced-motion',
  colorProperties: (['--kw-bg', '--kw-surface', '--kw-ink', '--kw-accent'] as const).map((name) => ({
    name,
    initialValue: KAIWU_WORKBENCH_THEME_TOKENS.light[name],
  })),
  staticTokens: KAIWU_WORKBENCH_THEME_TOKENS.static,
  modes: {
    light: KAIWU_WORKBENCH_THEME_TOKENS.light,
    dark: KAIWU_WORKBENCH_THEME_TOKENS.dark,
  },
  palettes: {
    vermilion: {
      id: 'vermilion',
      label: '朱砂宣纸',
      tokens: pickTokens(KAIWU_WORKBENCH_THEME_TOKENS.light, WORKBENCH_ACCENT_TOKEN_NAMES),
      swatches: KAIWU_FROZEN_SKIN_CATALOG['kaiwu-paper'].swatches,
    },
  },
  compoundOverrides: [
    {
      selector: 'html[data-theme="dark"][data-palette="vermilion"]',
      tokens: pickTokens(KAIWU_WORKBENCH_THEME_TOKENS.dark, WORKBENCH_ACCENT_TOKEN_NAMES),
    },
  ],
  transitionDurationMs: 180,
  wrapInTokensLayer: false,
  includeReducedMotionGuard: true,
});

export interface RenderWorkbenchTokensCssOptions {
  readonly wrapInTokensLayer?: boolean;
  readonly useEngineBuilder?: boolean;
}

export interface RenderFrozenSkinsCssOptions {
  readonly defaultSkin?: KaiwuFrozenSkinId;
  readonly defaultMode?: ThemeMode;
  readonly skins?: readonly KaiwuFrozenSkinId[];
  readonly wrapInTokensLayer?: boolean;
}

/**
 * 渲染工作台唯一事实源 CSS Token 文本（支持 :root/[data-theme="light"] 与 [data-theme="dark"]）。
 * 严禁包含 prefers-color-scheme: dark 或 !important。
 */
export function renderWorkbenchTokensCss(options: RenderWorkbenchTokensCssOptions = {}): string {
  if (options.useEngineBuilder) {
    return buildThemeCss({ ...KAIWU_WORKBENCH_THEME_CONFIG, wrapInTokensLayer: options.wrapInTokensLayer ?? false });
  }
  const css = [
    cssBlock(':root,\n[data-theme="light"]', [
      'color-scheme: light;',
      ...entriesToDecls(KAIWU_WORKBENCH_THEME_TOKENS.light),
      ...entriesToDecls(KAIWU_WORKBENCH_THEME_TOKENS.static),
    ]),
    cssBlock('[data-theme="dark"]', ['color-scheme: dark;', ...entriesToDecls(KAIWU_WORKBENCH_THEME_TOKENS.dark)]),
    cssBlock('[data-reduced-motion="true"]', STILL_TRANSITION_DECLS),
  ].join('\n\n');
  return wrapTokensLayer(css, Boolean(options.wrapInTokensLayer));
}

/**
 * 渲染官方 3 套冻结皮肤 × 明暗双模完整 CSS Token 表。
 * 0 prefers-color-scheme: dark，0 !important，支持任意根/子容器 [data-skin][data-theme] 独立切换。
 */
export function renderFrozenSkinsCss(options: RenderFrozenSkinsCssOptions = {}): string {
  const defaultSkin = options.defaultSkin ?? 'kaiwu-paper';
  const defaultMode = options.defaultMode ?? 'light';
  if (!isKaiwuFrozenSkinId(defaultSkin)) throw new TypeError(`Invalid default frozen skin: ${String(defaultSkin)}.`);
  if (!isThemeMode(defaultMode)) throw new TypeError(`Invalid default theme mode: ${String(defaultMode)}.`);

  const uniqueSkins: KaiwuFrozenSkinId[] = [];
  for (const skin of options.skins ?? KAIWU_FROZEN_SKINS) {
    if (!isKaiwuFrozenSkinId(skin)) throw new TypeError(`Invalid frozen skin in list: ${String(skin)}.`);
    if (!uniqueSkins.includes(skin)) uniqueSkins.push(skin);
  }
  if (!uniqueSkins.includes(defaultSkin)) uniqueSkins.unshift(defaultSkin);

  const alternateMode: ThemeMode = defaultMode === 'light' ? 'dark' : 'light';
  const modeDecls = (skin: KaiwuFrozenSkinId, mode: ThemeMode) => [
    `color-scheme: ${mode};`,
    ...entriesToDecls(KAIWU_FROZEN_SKIN_TOKENS[skin][mode]),
  ];

  const blocks = [
    cssBlock(':root', [...entriesToDecls(KAIWU_FROZEN_SKIN_STATIC_TOKENS), ...modeDecls(defaultSkin, defaultMode)]),
    cssBlock(`[data-theme="${defaultMode}"]`, modeDecls(defaultSkin, defaultMode)),
    cssBlock(`[data-theme="${alternateMode}"]`, modeDecls(defaultSkin, alternateMode)),
    ...uniqueSkins.flatMap((skin) => [
      cssBlock(`[data-skin="${skin}"],\n[data-skin="${skin}"][data-theme="${defaultMode}"]`, modeDecls(skin, defaultMode)),
      cssBlock(`[data-skin="${skin}"][data-theme="${alternateMode}"]`, modeDecls(skin, alternateMode)),
    ]),
    cssBlock('[data-reduced-motion="true"]', STILL_TRANSITION_DECLS),
  ];

  return wrapTokensLayer(blocks.join('\n\n'), Boolean(options.wrapInTokensLayer));
}

/** 按 WCAG 2.1 规范计算 6 位 Hex 相对亮度（0..1） */
export function relativeLuminanceHex(hex: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) throw new TypeError(`Expected 6-digit hex color, got "${hex}".`);
  const value = match[1]!;
  const linear = (offset: number) => {
    const s = parseInt(value.slice(offset, offset + 2), 16) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(0) + 0.7152 * linear(2) + 0.0722 * linear(4);
}

/** 计算两个 6 位 Hex 颜色之间的 WCAG 2.1 对比度（1..21） */
export function computeContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = relativeLuminanceHex(foregroundHex);
  const l2 = relativeLuminanceHex(backgroundHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

type RgbaTuple = readonly [number, number, number, number];

function parseColorRgba(raw: string): RgbaTuple {
  const value = raw.trim();
  const hex6 = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex6) {
    const h = hex6[1]!;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  const hex3 = /^#([0-9a-f]{3})$/i.exec(value);
  if (hex3) {
    const h = hex3[1]!;
    return [parseInt(h[0]! + h[0]!, 16), parseInt(h[1]! + h[1]!, 16), parseInt(h[2]! + h[2]!, 16), 1];
  }
  const rgba = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9.]+))?\s*\)$/i.exec(value);
  if (rgba) return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), rgba[4] !== undefined ? Number(rgba[4]) : 1];
  throw new TypeError(`Unsupported color expression for contrast check: "${raw}".`);
}

function rgbToHex(r: number, g: number, b: number): string {
  const hexByte = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${hexByte(r)}${hexByte(g)}${hexByte(b)}`;
}

function compositeColorOverHex(colorExpr: string, baseHex: string): string {
  const [r, g, b, a] = parseColorRgba(colorExpr);
  if (a >= 1) return rgbToHex(r, g, b);
  const [br, bg, bb] = parseColorRgba(baseHex);
  return rgbToHex(r * a + br * (1 - a), g * a + bg * (1 - a), b * a + bb * (1 - a));
}

export interface FrozenSkinContrastCheck {
  readonly skin: KaiwuFrozenSkinId;
  readonly mode: ThemeMode;
  readonly pair: string;
  readonly foreground: string;
  readonly background: string;
  readonly ratio: number;
  readonly minRatio: number;
  readonly passed: boolean;
}

export interface FrozenSkinsContrastReport {
  readonly ok: boolean;
  readonly minRatio: number;
  readonly totalChecks: number;
  readonly minObservedRatio: number;
  readonly checks: readonly FrozenSkinContrastCheck[];
  readonly failures: readonly FrozenSkinContrastCheck[];
}

/**
 * 使用内置 computeContrastRatio 强制验真全部 3 套冻结皮肤 × 明暗 6 组组合：
 * 核心三阶文字、主/危按钮、激活胶囊、锁区护栏及 EU 3.0 五态徽章均需 >= minRatio（默认 WCAG AA 4.5:1）。
 */
export function verifyFrozenSkinsContrast(minRatio = 4.5): FrozenSkinsContrastReport {
  if (!Number.isFinite(minRatio) || minRatio <= 0) {
    throw new TypeError(`Invalid contrast threshold: ${String(minRatio)}.`);
  }

  const checks: FrozenSkinContrastCheck[] = [];
  for (const skin of KAIWU_FROZEN_SKINS) {
    for (const mode of ['light', 'dark'] as const) {
      const tokens = KAIWU_FROZEN_SKIN_TOKENS[skin][mode];
      const over = (expr: string, base: string) => compositeColorOverHex(expr, base);
      const record = (pair: string, fgExpr: string, bgHex: string) => {
        const foreground = over(fgExpr, bgHex);
        const ratio = computeContrastRatio(foreground, bgHex);
        checks.push({ skin, mode, pair, foreground, background: bgHex, ratio: Number(ratio.toFixed(2)), minRatio, passed: ratio >= minRatio });
      };

      const bg = over(tokens['--kw-bg'], '#FFFFFF');
      const surface = over(tokens['--kw-surface'], bg);
      const elevated = over(tokens['--kw-surface-elevated'], bg);
      const bases = [['bg', bg], ['surface', surface], ['elevated', elevated]] as const;

      for (const inkKey of ['ink', 'ink-muted', 'ink-subtle'] as const) {
        for (const [baseLabel, baseHex] of bases) {
          record(`${inkKey} / ${baseLabel}`, tokens[`--kw-${inkKey}`], baseHex);
        }
      }

      const pairs: ReadonlyArray<readonly [string, string, string]> = [
        ['accent-ink / accent', tokens['--kw-accent-ink'], over(tokens['--kw-accent'], surface)],
        ['accent-ink / accent-hover', tokens['--kw-accent-ink'], over(tokens['--kw-accent-hover'], surface)],
        ['accent-soft-ink / accent-soft(surface)', tokens['--kw-accent-soft-ink'], over(tokens['--kw-accent-soft'], surface)],
        ['accent-soft-ink / accent-soft(bg)', tokens['--kw-accent-soft-ink'], over(tokens['--kw-accent-soft'], bg)],
        ['danger-ink / danger', tokens['--kw-danger-ink'], over(tokens['--kw-danger'], surface)],
        ['danger-ink / danger-hover', tokens['--kw-danger-ink'], over(tokens['--kw-danger-hover'], surface)],
        ['lock-ink / lock-bg(surface)', tokens['--kw-lock-ink'], over(tokens['--kw-lock-bg'], surface)],
        ['lock-ink / lock-bg(bg)', tokens['--kw-lock-ink'], over(tokens['--kw-lock-bg'], bg)],
        ...EU3_PRIMARY_STATE_NAMES.flatMap((st): ReadonlyArray<readonly [string, string, string]> => [
          [`state-${st} / bg(surface)`, tokens[`--kw-state-${st}`], over(tokens[`--kw-state-${st}-bg`], surface)],
          [`state-${st} / bg(page)`, tokens[`--kw-state-${st}`], over(tokens[`--kw-state-${st}-bg`], bg)],
        ]),
      ];
      for (const [pair, fg, bgHex] of pairs) record(pair, fg, bgHex);
    }
  }

  const failures = checks.filter((item) => !item.passed);
  const minObservedRatio = checks.reduce((min, item) => Math.min(min, item.ratio), Infinity);
  return {
    ok: failures.length === 0,
    minRatio,
    totalChecks: checks.length,
    minObservedRatio: Number.isFinite(minObservedRatio) ? minObservedRatio : 0,
    checks,
    failures,
  };
}
