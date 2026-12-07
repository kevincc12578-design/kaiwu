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
  readonly reducedMotion?: boolean;
  readonly attrs?: Readonly<Record<string, string | undefined>>;
}

const DEFAULT_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const CUSTOM_PROPERTY_NAME = /^--[-\w\u0080-\u{10ffff}]+$/u;
const ATTRIBUTE_NAME = /^[a-z_][-\w]*$/i;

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
  const invalid = () => new TypeError('Invalid CSS ' + label + '.');
  if (!value || value.includes('\0')) throw invalid();

  const closing: string[] = [];
  let quote = '';
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (character === '\\') {
      index += 1;
      if (index === value.length) throw invalid();
      continue;
    }
    if (quote) {
      if (character === quote) quote = '';
      if (character === '\n' || character === '\r' || character === '\f') throw invalid();
      continue;
    }
    if (character === '/' && value[index + 1] === '*') {
      const end = value.indexOf('*/', index + 2);
      if (end === -1) throw invalid();
      index = end + 1;
      continue;
    }
    if (character === '"' || character === "'") quote = character;
    if (character === '(') closing.push(')');
    if (character === '[') closing.push(']');
    if ((character === ')' || character === ']') && closing.pop() !== character) throw invalid();
    if (character === '{' || character === '}') throw invalid();
    if (closing.length === 0 && (character === ';' || character === '@' || character === '!')) throw invalid();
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

function cssBlock(selector: string, declarations: readonly string[]): string {
  return [`${selector} {`, ...declarations.map((declaration) => `  ${declaration}`), '}'].join('\n');
}

function indentCss(css: string): string {
  return css.replace(/^(.+)$/gm, '  $1');
}

function attributeSelector(name: string, value: string): string {
  if (!ATTRIBUTE_NAME.test(name)) throw new TypeError(`Invalid CSS attribute name: ${name}.`);
  const escaped = value.replace(/["\\\u0000-\u001f\u007f]/g, (character) => `\\${character.charCodeAt(0).toString(16)} `);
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
  const alternateMode = defaultMode === 'dark' ? 'light' : 'dark';

  const propertyNames = new Set<string>();
  const propertyRules = config.colorProperties.map(({ name, initialValue, inherits = true }) => {
    assertPropertyName(name);
    if (propertyNames.has(name)) throw new TypeError(`Duplicate CSS color property: ${name}.`);
    if (typeof inherits !== 'boolean') throw new TypeError(`Invalid inheritance for CSS color property: ${name}.`);
    propertyNames.add(name);
    const initialColor = cssFragment(initialValue, `initial value for ${name}`);
    return `@property ${name} { syntax: "<color>"; inherits: ${inherits}; initial-value: ${initialColor}; }`;
  });

  const root = [
    `color-scheme: ${defaultMode};`,
    ...tokenDeclarations(config.modes[defaultMode]),
    ...tokenDeclarations(getPalette(config, defaultPalette).tokens),
    ...tokenDeclarations(config.staticTokens ?? {}),
  ];
  if (propertyNames.size > 0) root.push(`transition-property: ${[...propertyNames].join(', ')};`);
  root.push(`transition-duration: ${duration}ms;`, `transition-timing-function: ${easing};`);

  const blocks = [
    ...propertyRules,
    cssBlock(':root', root),
    cssBlock(attributeSelector(themeAttr, alternateMode), [
      `color-scheme: ${alternateMode};`,
      ...tokenDeclarations(config.modes[alternateMode]),
    ]),
  ];
  for (const id of config.paletteOrder ?? Object.keys(config.palettes)) {
    blocks.push(cssBlock(attributeSelector(paletteAttr, id), tokenDeclarations(getPalette(config, id).tokens)));
  }
  for (const { selector, tokens } of config.compoundOverrides ?? []) {
    blocks.push(cssBlock(cssFragment(selector, 'compound selector'), tokenDeclarations(tokens)));
  }
  if (config.includeReducedMotionGuard !== false) {
    const still = ['transition-duration: 0.01ms;'];
    blocks.push(
      `@media (prefers-reduced-motion: reduce) {\n${indentCss(cssBlock(':root', still))}\n}`,
      cssBlock(attributeSelector(reducedMotionAttr, 'true'), still),
    );
  }

  const css = blocks.join('\n\n');
  return config.wrapInTokensLayer !== false ? `@layer tokens {\n${indentCss(css)}\n}` : css;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

export function applyDocumentThemeState(doc: Document | null | undefined, patch: DocumentThemePatch): void {
  const root = doc?.documentElement;
  if (!root) return;
  if (isNonEmptyString(patch.theme)) root.dataset.theme = patch.theme;
  if (isNonEmptyString(patch.palette)) root.dataset.palette = patch.palette;
  if (isNonEmptyString(patch.layout)) root.dataset.layout = patch.layout;
  if (typeof patch.reducedMotion === 'boolean') root.dataset.reducedMotion = String(patch.reducedMotion);
  for (const [name, value] of Object.entries(patch.attrs ?? {})) {
    if (isNonEmptyString(value)) root.setAttribute(name, value);
  }
}

export function readDocumentThemeState(
  doc: Document | null | undefined,
  defaults?: { theme?: ThemeMode; palette?: string; layout?: string },
): { theme: ThemeMode; palette: string; layout: string; reducedMotion: boolean } {
  const state = doc?.documentElement?.dataset;
  return {
    theme: isThemeMode(state?.theme) ? state.theme : defaults?.theme ?? 'dark',
    palette: state?.palette || defaults?.palette || '',
    layout: state?.layout || defaults?.layout || '',
    reducedMotion: state?.reducedMotion === 'true',
  };
}
