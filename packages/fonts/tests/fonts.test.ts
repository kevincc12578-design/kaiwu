import { describe, expect, it } from 'vitest';
import {
  KAIWU_FONT_CATALOG,
  KAIWU_FONTS_ANCHOR,
  buildInlineFontsStyleTag,
  detectReferencedFontIds,
  getFontsCss,
  injectFontsLink,
  injectInlineFonts,
  resolveFontAsset,
} from '../src/index.js';

const standardFamilies = [
  'Inter', 'Space Grotesk', 'Instrument Serif', 'JetBrains Mono', 'Noto Sans SC', 'Noto Serif SC',
];
const mixedHtml = '<!doctype html><html><head><style>body{font-family:Inter,"Noto Sans SC",sans-serif}</style></head>'
  + '<body><p>Kaiwu Engineering · 机械设计与产品开发</p>'
  + '<p>参数化建模涵盖曲面、装配、运动仿真和生产制造。工程师协作评估材料选择、制造工艺、结构强度、'
  + '尺寸公差与质量检验，并记录各阶段的技术决策、试验结果、改进计划及验证证据。</p>'
  + '<script>const status = "离线验证已完成，报告即将生成。";</script></body></html>';

describe('Kaiwu font library', () => {
  it('lists the six standard families with their SIL OFL 1.1 license', () => {
    expect(KAIWU_FONT_CATALOG.map(({ family }) => family)).toEqual(standardFamilies);
    expect(KAIWU_FONT_CATALOG.every(({ license }) => license === 'SIL OFL 1.1')).toBe(true);
  });

  it('serves standard CSS family names, variable weights and Instrument Serif italics', () => {
    const css = getFontsCss();
    for (const family of standardFamilies) {
      expect(css).toContain("font-family: '" + family + "';");
    }
    expect(css).toMatch(/font-family: 'Inter';[^}]*font-weight: 100 900;/);
    expect(css).toMatch(/font-family: 'Instrument Serif';[^}]*font-style: italic;/);
    expect(css).toContain('font-display: swap;');
    expect(css).toContain('unicode-range:');
    expect(css).not.toMatch(/Variable'|https?:\/\/|\.woff\b/);
    expect(getFontsCss('/assets/fonts/')).toContain('url(/assets/fonts/inter/inter-latin-wght-normal.woff2)');
  });

  it('resolves the CSS and a real WOFF2 file for every family', () => {
    const css = resolveFontAsset('/fonts/kaiwu-fonts.css');
    expect(css?.contentType).toBe('text/css; charset=utf-8');
    expect(css?.cacheControl).toBe('public, max-age=86400');
    expect(css?.content.toString()).toBe(getFontsCss());

    const assetPaths = [
      '/fonts/inter/inter-latin-wght-normal.woff2',
      '/fonts/space-grotesk/space-grotesk-latin-wght-normal.woff2',
      '/fonts/instrument-serif/instrument-serif-latin-400-italic.woff2',
      '/fonts/jetbrains-mono/jetbrains-mono-latin-wght-normal.woff2',
      '/fonts/noto-sans-sc/noto-sans-sc-100-wght-normal.woff2',
      '/fonts/noto-serif-sc/noto-serif-sc-100-wght-normal.woff2',
    ];
    for (const pathname of assetPaths) {
      const asset = resolveFontAsset(pathname);
      expect(asset?.contentType, pathname).toBe('font/woff2');
      expect(asset?.cacheControl).toBe('public, max-age=31536000, immutable');
      expect(asset?.content.length).toBeGreaterThan(4);
      expect(asset?.content.toString('ascii', 0, 4)).toBe('wOF2');
    }
  });

  it('rejects traversal, foreign assets, unsupported extensions and missing files', () => {
    for (const pathname of [
      '/fonts/inter/../../package.json',
      '/fonts/inter/%2e%2e/space-grotesk/space-grotesk-latin-wght-normal.woff2',
      '/fonts/inter/../inter/inter-latin-wght-normal.woff2',
      '/fonts/inter/..\\inter-latin-wght-normal.woff2',
      '/fonts/inter/%69nter-latin-wght-normal.woff2',
      '/fonts/unknown/inter-latin-wght-normal.woff2',
      '/fonts/inter/inter-latin-wght-normal.woff',
      '/fonts/space-grotesk/inter-latin-wght-normal.woff2',
      '/fonts/inter/absent.woff2',
      '/fonts/inter/..woff2',
      '/fonts/',
    ]) {
      expect(resolveFontAsset(pathname), pathname).toBeNull();
    }
  });

  it('detects case-insensitive font references and adds defaults and Chinese coverage', () => {
    expect(detectReferencedFontIds('<style>:root{--title:"sPaCe GrOtEsK","Noto Serif SC"}</style><p>中文</p>'))
      .toEqual(['space-grotesk', 'noto-serif-sc']);
    expect(detectReferencedFontIds('<p style="font-family: Instrument Serif">中文</p>'))
      .toEqual(['instrument-serif', 'noto-sans-sc']);
    expect(detectReferencedFontIds('<p>International engineering</p>')).toEqual(['inter', 'jetbrains-mono']);
    expect(detectReferencedFontIds('<script>const title = "技术规格";</script>'))
      .toEqual(['inter', 'jetbrains-mono', 'noto-sans-sc']);
  });

  it('inlines compact local WOFF2 subsets for a mixed-language page', async () => {
    const subset = await buildInlineFontsStyleTag(mixedHtml);
    const originalFaces = await buildInlineFontsStyleTag(mixedHtml, { subsetCjk: false });
    const buffers = [...subset.css.matchAll(/data:font\/woff2;base64,([A-Za-z0-9+/=]+)/g)]
      .map((match) => Buffer.from(match[1]!, 'base64'));
    const inlineBytes = Buffer.byteLength(subset.styleTag);

    expect(subset.families).toEqual(['inter', 'noto-sans-sc']);
    expect(subset.styleTag).toContain('<style data-kaiwu-fonts="inline">');
    expect(subset.css).not.toMatch(/https?:\/\/|\/fonts\//);
    expect(subset.faceCount).toBeGreaterThan(0);
    expect(buffers).toHaveLength(subset.faceCount);
    expect(buffers.every((buffer) => buffer.toString('ascii', 0, 4) === 'wOF2')).toBe(true);
    expect(subset.totalBytes).toBe(buffers.reduce((sum, buffer) => sum + buffer.length, 0));
    expect(subset.totalBytes).toBeGreaterThan(0);
    expect(subset.totalBytes).toBeLessThan(originalFaces.totalBytes);
    expect(inlineBytes).toBeLessThan(800_000);
    console.info(
      `Mixed-language fixture: ${subset.faceCount} faces, ${subset.totalBytes} WOFF2 bytes from ${originalFaces.totalBytes}, ${inlineBytes} inline style bytes.`,
    );
  });

  it('includes characters that appear only in inline scripts when subsetting an explicit family', async () => {
    const options = { families: ['noto-sans-sc'] as const };
    const staticOnly = await buildInlineFontsStyleTag('<p>Geometry</p><script>const title = "";</script>', options);
    const withScript = await buildInlineFontsStyleTag('<p>Geometry</p><script>const title = "龍";</script>', options);
    expect(withScript.faceCount).toBe(staticOnly.faceCount + 1);
    expect(withScript.families).toEqual(['noto-sans-sc']);
  });

  it('places the linked stylesheet at the anchor or before the head close without changing dollar signs', () => {
    const script = '<script>const marker = "$$";</script>';
    const href = '/test/$$/fonts.css';
    const link = '<link rel="stylesheet" href="/test/$$/fonts.css" data-kaiwu-fonts="link">';
    expect(injectFontsLink('<head>' + KAIWU_FONTS_ANCHOR + script + '</head>', href))
      .toBe('<head>' + link + script + '</head>');
    expect(injectFontsLink('<head>' + script + '</HEAD>', href)).toBe('<head>' + script + link + '</HEAD>');
    expect(injectFontsLink('<head></head>'))
      .toBe('<head><link rel="stylesheet" href="/fonts/kaiwu-fonts.css" data-kaiwu-fonts="link"></head>');
  });

  it('places the inline stylesheet at the anchor or before the head close without changing dollar signs', async () => {
    const head = '<head>';
    const script = '<script>const marker = "$$";</script>';
    const anchored = await injectInlineFonts(head + KAIWU_FONTS_ANCHOR + script + '</head>');
    const noAnchor = await injectInlineFonts(head + script + '</head>');
    expect(anchored.html).toBe(head + anchored.stats.styleTag + script + '</head>');
    expect(noAnchor.html).toBe(head + script + noAnchor.stats.styleTag + '</head>');
  });
});
