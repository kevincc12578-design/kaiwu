import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fontSources, type KaiwuFontId } from './catalog.js';
import { formatFontFace, getFontFaces, resolveFontAsset } from './css.js';

export interface InlineFontsOptions {
  readonly families?: readonly KaiwuFontId[];
  readonly subsetCjk?: boolean;
}

export interface InlineFontsResult {
  readonly css: string;
  readonly styleTag: string;
  readonly families: KaiwuFontId[];
  readonly faceCount: number;
  readonly totalBytes: number;
}

interface CodePointRange {
  readonly start: number;
  readonly end: number;
}

export const KAIWU_FONTS_ANCHOR = '<!-- KAIWU_V35_FONTS -->';
const engineeringPunctuation = '±°×·—–…©®™≤≥≠→←↑↓⌘“”‘’、，。；：！？（）【】《》';
const alwaysIncluded = [
  ...Array.from({ length: 95 }, (_, index) => 0x20 + index),
  ...Array.from(engineeringPunctuation, (character) => character.codePointAt(0)!),
];
const familyPatterns = fontSources.map(({ id, family }) => ({
  id,
  pattern: new RegExp(`(?<![\\w-])${family.split(' ').join('\\s+')}(?![\\w-])`, 'i'),
}));

const require = createRequire(import.meta.url);
const subsetFont = require('subset-font') as (
  font: Buffer,
  text: string,
  options: { targetFormat: 'woff2'; preserveNameIds: number[] },
) => Promise<Buffer>;
// OpenType name records for copyright, license description and license URL.
const licenseNameIds = [0, 13, 14];
const maxConcurrentSubsets = 6;
const waitingSubsets: Array<() => void> = [];
let activeSubsets = 0;

const maxCachedPages = 32;
const inlineCache = new Map<string, Promise<InlineFontsResult>>();

export function detectReferencedFontIds(html: string): KaiwuFontId[] {
  const families = familyPatterns.filter(({ pattern }) => pattern.test(html)).map(({ id }) => id);
  if (families.length === 0) families.push('inter', 'jetbrains-mono');
  if (/[\u4e00-\u9fff]/.test(html) && !families.includes('noto-sans-sc') && !families.includes('noto-serif-sc')) {
    families.push('noto-sans-sc');
  }
  return families;
}

function collectCodePoints(html: string): number[] {
  const codePoints = new Set(alwaysIncluded);
  for (const character of html) codePoints.add(character.codePointAt(0)!);
  return Array.from(codePoints).sort((left, right) => left - right);
}

function parseUnicodeRanges(value: string): CodePointRange[] {
  return value.split(',').map((part) => {
    const match = /^U\+([\da-f?]{1,6})(?:-([\da-f]{1,6}))?$/i.exec(part.trim());
    if (!match?.[1]) throw new Error(`Invalid font unicode-range: ${part}`);

    const first = match[1];
    return {
      start: Number.parseInt(first.replaceAll('?', '0'), 16),
      end: Number.parseInt(match[2] ?? first.replaceAll('?', 'F'), 16),
    };
  }).sort((left, right) => left.start - right.start);
}

function intersectCodePoints(codePoints: readonly number[], unicodeRange?: string): readonly number[] {
  if (!unicodeRange) return codePoints;

  const ranges = parseUnicodeRanges(unicodeRange);
  const intersection: number[] = [];
  let rangeIndex = 0;
  let range = ranges[rangeIndex];
  for (const codePoint of codePoints) {
    while (range && range.end < codePoint) range = ranges[++rangeIndex];
    if (!range) break;
    if (range.start <= codePoint) intersection.push(codePoint);
  }
  return intersection;
}

async function subsetCjkFont(original: Buffer, codePoints: readonly number[]): Promise<Buffer> {
  if (activeSubsets < maxConcurrentSubsets) {
    activeSubsets++;
  } else {
    await new Promise<void>((resolve) => waitingSubsets.push(resolve));
  }

  try {
    const text = codePoints.map((codePoint) => String.fromCodePoint(codePoint)).join('');
    const subset = await subsetFont(original, text, { targetFormat: 'woff2', preserveNameIds: licenseNameIds });
    return subset.length < original.length ? subset : original;
  } catch {
    return original;
  } finally {
    const next = waitingSubsets.shift();
    if (next) next();
    else activeSubsets--;
  }
}

async function renderInlineFonts(
  families: KaiwuFontId[],
  subsetCjk: boolean,
  codePoints: readonly number[],
): Promise<InlineFontsResult> {
  const tasks = families.flatMap((id) => getFontFaces(id).flatMap((face) => {
    const intersection = intersectCodePoints(codePoints, face.unicodeRange);
    if (intersection.length === 0) return [];

    const filename = `/fonts/${id}/${face.filename}`;
    const asset = resolveFontAsset(filename);
    if (!asset) throw new Error(`Missing local font asset: ${filename}`);
    const bytes = face.script === 'cjk' && subsetCjk
      ? subsetCjkFont(asset.content, intersection)
      : Promise.resolve(asset.content);
    return [bytes.then((buffer) => ({
      css: formatFontFace(face, `data:font/woff2;base64,${buffer.toString('base64')}`),
      size: buffer.length,
    }))];
  }));

  const faces = await Promise.all(tasks);
  const css = faces.map((face) => face.css).join('\n');
  return {
    css,
    styleTag: `<style data-kaiwu-fonts="inline">${css}</style>`,
    families,
    faceCount: faces.length,
    totalBytes: faces.reduce((sum, face) => sum + face.size, 0),
  };
}

export async function buildInlineFontsStyleTag(
  html: string,
  options?: InlineFontsOptions,
): Promise<InlineFontsResult> {
  const families = [...new Set(options?.families ?? detectReferencedFontIds(html))];
  const subsetCjk = options?.subsetCjk !== false;
  const codePoints = collectCodePoints(html);
  const key = createHash('sha256').update(JSON.stringify([families, subsetCjk, codePoints])).digest('hex');
  let result = inlineCache.get(key);
  if (result) inlineCache.delete(key);
  else result = renderInlineFonts(families, subsetCjk, codePoints);
  inlineCache.set(key, result);
  if (inlineCache.size > maxCachedPages) {
    const oldest = inlineCache.keys().next().value;
    if (oldest !== undefined) inlineCache.delete(oldest);
  }

  try {
    const cached = await result;
    return { ...cached, families: [...cached.families] };
  } catch (error) {
    if (inlineCache.get(key) === result) inlineCache.delete(key);
    throw error;
  }
}

function insertFontsTag(html: string, tag: string): string {
  if (html.includes(KAIWU_FONTS_ANCHOR)) return html.replace(KAIWU_FONTS_ANCHOR, () => tag);
  return html.replace(/<\/head\s*>/i, (closingHead) => `${tag}${closingHead}`);
}

export function injectFontsLink(html: string, href = '/fonts/kaiwu-fonts.css'): string {
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)|[\\\x00-\x1f]/i.test(href.trim())) {
    throw new TypeError('Font stylesheet href must be a local path.');
  }
  const escapedHref = href.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  return insertFontsTag(html, `<link rel="stylesheet" href="${escapedHref}" data-kaiwu-fonts="link">`);
}

export async function injectInlineFonts(
  html: string,
  options?: InlineFontsOptions,
): Promise<{ html: string; stats: InlineFontsResult }> {
  const stats = await buildInlineFontsStyleTag(html, options);
  return { html: insertFontsTag(html, stats.styleTag), stats };
}
