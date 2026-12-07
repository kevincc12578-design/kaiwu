import { readFileSync, realpathSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fontSources, type KaiwuFontId } from './catalog.js';

export interface ResolvedFontAsset {
  readonly content: Buffer;
  readonly contentType: 'text/css; charset=utf-8' | 'font/woff2';
  readonly cacheControl: string;
}

interface FontFace {
  readonly family: string;
  readonly script: 'latin' | 'cjk';
  readonly filename: string;
  readonly format: string;
  readonly style: string;
  readonly weight: string;
  readonly unicodeRange?: string;
}

const require = createRequire(import.meta.url);
const fonts = new Map(fontSources.map((source) => [
  source.id,
  { ...source, directory: path.dirname(require.resolve(`${source.packageName}/package.json`)) },
] as const));
const facesByFamily = new Map<KaiwuFontId, readonly FontFace[]>();
const defaultBasePath = '/fonts';
let defaultCss: string | undefined;

export function getFontFaces(fontId: KaiwuFontId): readonly FontFace[] {
  const cached = facesByFamily.get(fontId);
  if (cached) return cached;

  const font = fonts.get(fontId);
  if (!font) throw new Error(`Unknown font family ID: ${fontId}`);

  const faces = font.cssEntries.flatMap((entry) => {
    const css = readFileSync(path.join(font.directory, entry), 'utf8');
    return Array.from(css.matchAll(/@font-face\s*\{([^}]*)\}/gi), ([, body]) => {
      const declarations = new Map(Array.from(
        (body ?? '').matchAll(/([\w-]+)\s*:\s*([^;]+);/g),
        ([, property, value]) => [property?.toLowerCase(), value?.trim()],
      ));
      const woff2 = declarations.get('src')?.match(
        /url\(\s*['"]?\.\/files\/([a-z0-9._-]+\.woff2)['"]?\s*\)\s*format\(\s*['"](woff2(?:-variations)?)['"]\s*\)/i,
      );
      const style = declarations.get('font-style');
      const weight = declarations.get('font-weight');
      if (!woff2?.[1] || !woff2[2] || !style || !weight) {
        throw new Error(`Invalid font face in ${font.packageName}/${entry}`);
      }
      return {
        family: font.family,
        script: font.script,
        filename: woff2[1],
        format: woff2[2],
        style,
        weight,
        unicodeRange: declarations.get('unicode-range'),
      };
    });
  });
  facesByFamily.set(fontId, faces);
  return faces;
}

export function formatFontFace(face: FontFace, url: string): string {
  const unicodeRange = face.unicodeRange ? `\n  unicode-range: ${face.unicodeRange};` : '';
  return `@font-face {
  font-family: '${face.family}';
  font-style: ${face.style};
  font-weight: ${face.weight};
  font-display: swap;
  src: url(${url}) format('${face.format}');${unicodeRange}
}`;
}

export function getFontsCss(basePath = defaultBasePath): string {
  if (basePath.startsWith('//') || /[^a-z0-9._/%~-]/i.test(basePath)) {
    throw new TypeError('Font CSS base path must be a local path.');
  }
  const base = basePath.replace(/\/+$/, '');
  if (base === defaultBasePath && defaultCss !== undefined) return defaultCss;

  const css = fontSources.flatMap(({ id }) =>
    getFontFaces(id).map((face) => formatFontFace(face, `${base}/${id}/${face.filename}`)),
  ).join('\n');
  if (base === defaultBasePath) defaultCss = css;
  return css;
}

function readFontFile(fontId: KaiwuFontId, filename: string): Buffer | null {
  const font = fonts.get(fontId);
  if (!font || filename.includes('..')) return null;

  try {
    const filesDir = path.join(realpathSync(font.directory), 'files');
    const file = realpathSync(path.join(filesDir, filename));
    const fromFilesDir = path.relative(filesDir, file);
    if (!fromFilesDir || fromFilesDir.startsWith('..') || path.isAbsolute(fromFilesDir)) {
      return null;
    }
    if (path.extname(file).toLowerCase() !== '.woff2' || !statSync(file).isFile()) return null;
    return readFileSync(file);
  } catch {
    return null;
  }
}

export function resolveFontAsset(requestPathname: string): ResolvedFontAsset | null {
  if (requestPathname === '/fonts/kaiwu-fonts.css') {
    return {
      content: Buffer.from(getFontsCss()),
      contentType: 'text/css; charset=utf-8',
      cacheControl: 'public, max-age=86400',
    };
  }

  const match = /^\/fonts\/([a-z0-9-]+)\/([a-z0-9._-]+\.woff2)$/i.exec(requestPathname);
  if (!match?.[1] || !match[2] || match[0] !== requestPathname) return null;

  const content = readFontFile(match[1] as KaiwuFontId, match[2]);
  if (!content) return null;
  return { content, contentType: 'font/woff2', cacheControl: 'public, max-age=31536000, immutable' };
}
