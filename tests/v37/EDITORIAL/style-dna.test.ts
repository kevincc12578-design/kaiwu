import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { encodePng } from '../../../packages/graphic-engine/src/composite/png.js';
import { analyzeReferenceStyle, analyzeReferenceStylePng, styleBlueprint } from '../../../packages/graphic-engine/src/editorial/style-dna.js';
import { composeFromStyleDna } from '../../../packages/graphic-engine/src/editorial/style-composer.js';
import { auditEditorialAssetAlpha } from '../../../packages/graphic-engine/src/editorial/matting.js';

const blue = [0, 70, 255], white = [255, 255, 255], black = [6, 7, 10];
function image(pixel: (x: number, y: number) => number[], side = 128) {
  const data = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) data.set([...pixel(x, y), 255], 4 * (y * side + x));
  return data;
}
const grid = image((x, y) => x % 12 && y % 12 ? black : blue);
const paper = image((x, y) => x > 90 && y < 32 ? blue : white);
const analyze = (data: Uint8Array) => analyzeReferenceStyle(128, 128, data);
const png = async (data: Uint8Array) => 'data:image/png;base64,' + Buffer.from(await (await encodePng({ width: 128, height: 128, data })).arrayBuffer()).toString('base64');
const variants = async () => Promise.all([1, 2, 3].map(seed => composeFromStyleDna(analyze(grid), { seed, title: '离岸', subtitle: '潮汐', backdropWord: 'TIDE' })));

describe('offline reference DNA', () => {
  it('separates a dark grid from a white margin and retains the original file hash', async () => {
    const a = analyze(grid), b = analyze(paper);
    expect(a).toEqual(analyze(grid));
    expect(a.palette.polarity).toBe('dark');
    expect(a.texture.gridLineScore).toBeGreaterThan(.5);
    expect(a.synthesis.recommendedBlendMode).toBe('screen');
    expect(b.palette.polarity).toBe('inverted');
    expect(b.synthesis.topMatches[0]!.templateId).toBe('ark-seashell');
    const centered = analyze(image((x, y) => Math.abs(x - 64) < 20 && Math.abs(y - 64) < 20 ? blue : white));
    expect(centered.composition.skeleton).toBe('framed-editorial');
    expect(centered.synthesis.topMatches[0]!.templateId).toBe('ark-seashell');
    const large = analyzeReferenceStyle(256, 256, image((x, y) => x % 10 && y % 10 ? black : blue, 256));
    expect(large.palette.polarity).toBe('dark');
    expect(large.texture.gridLineScore).toBeGreaterThan(.4);
    expect(b.synthesis.recommendedBlendMode).toBe('normal');
    expect(b.composition.whitespaceRatio).toBeGreaterThan(a.composition.whitespaceRatio);
    expect(a.composition.skeleton).not.toBe(b.composition.skeleton);
    for (const d of [a, b]) {
      expect(d.palette.contrastRatio).toBeGreaterThanOrEqual(4.5);
      expect(d.synthesis.topMatches).toHaveLength(3);
      expect(styleBlueprint(d.synthesis.topMatches[0]!.templateId).skeleton).toBe(d.composition.skeleton);
      expect(d.synthesis.topMatches.map(m => m.similarity)).toEqual(d.synthesis.topMatches.map(m => m.similarity).sort((x, y) => y - x));
    }
    const uri = await png(grid);
    expect((await analyzeReferenceStylePng(uri)).sourceSha256).toBe(createHash('sha256').update(Buffer.from(uri.split(',')[1]!, 'base64')).digest('hex'));
  });
  it('measures rays independently of diagonal cuts, bands, dots and row shifts', () => {
    const cut = analyze(image((x, y) => x < y ? black : white));
    expect(cut.composition.skeleton).toBe('diagonal-split');
    expect(cut.synthesis.recommendedBlendMode).toBe('difference');
    expect(analyze(image((x, y) => Math.cos(16 * Math.atan2(y - 63.5, x - 63.5)) > 0 ? white : blue)).composition.skeleton).toBe('radial-burst');
    expect(analyze(image((_, y) => y % 42 < 22 ? white : black)).composition.skeleton).toBe('band-collage');
    expect(analyze(image((x, y) => (x + y) % 2 ? white : black)).texture.halftoneScore).toBeGreaterThan(.8);
    expect(analyze(image((x, y) => (x + (y % 2) * 4) % 17 < 7 ? white : black)).texture.glitchRowVariance).toBeGreaterThan(.5);
    expect(analyzeReferenceStyle(1, 1, Uint8Array.of(255, 0, 0, 255)).palette.polarity).toBe('vivid');
  });
  it('changes geometric layout, type, ornament and density with seed', async () => {
    const docs = await variants();
    expect(docs).toEqual(await variants());
    for (const id of ['plate', 'title', 'ornament', 'particles']) {
      const nodes = docs.map(d => d.layers.find(l => l.id === id)!);
      expect(new Set(nodes.map(l => JSON.stringify(id === 'particles' ? l.props.count : id === 'ornament' ? l.kind : l.transform))).size).toBe(3);
    }
    for (const doc of docs) {
      expect(doc.templateId).toBe('custom-style-created');
      expect(doc.sourceStyleDna).toEqual(analyze(grid));
      expect(doc.layers.filter(l => l.locked).map(l => l.id)).toEqual(['hero']);
      expect(doc.layers.map(l => l.props.text)).toEqual(expect.arrayContaining(['离岸', '潮汐', 'TIDE']));
    }
  });
  it('mattes the embedded subject and flags an explicit opt-out', async () => {
    const subjectDataUri = await png(image((x, y) => Math.hypot(x - 64, y - 64) < 40 ? blue : white));
    const doc = await composeFromStyleDna(analyze(paper), { subjectDataUri, title: '潮' });
    expect((await auditEditorialAssetAlpha(doc.assets.subject!)).ok).toBe(true);
    const raw = await composeFromStyleDna(analyze(paper), { subjectDataUri, title: '潮', autoMatte: false });
    expect(raw.assets.subject).toBe(subjectDataUri);
    expect(raw.layers.find(l => l.id === 'hero')!.props.warning).toBe('OPAQUE_SUBJECT_BOX');
  });
  it('fails closed on corrupt input, fully transparent data and invalid dimensions', async () => {
    expect(() => analyze(grid.slice(4))).toThrow('INVALID_IMAGE');
    expect(() => analyze(new Uint8Array(grid.length))).toThrow('INVALID_IMAGE');
    for (const data of ['data:image/png;base64,%%%%', 'data:image/png;base64,AAAA', 'file:///x.txt'])
      await expect(analyzeReferenceStylePng(data)).rejects.toThrow('INVALID_IMAGE');
    await expect(composeFromStyleDna(analyze(paper), { title: '<script>' })).rejects.toThrow('UNSAFE_CONTENT');
    const edited = analyze(grid);
    edited.synthesis.topMatches[0]!.reason = 'https://example.test/asset';
    await expect(composeFromStyleDna(edited, { title: '潮汐' })).rejects.toThrow('INVALID_STYLE_DNA');
  });
  const kernel = new URL('../../../packages/graphic-engine/src/editorial/doc-schema.ts', import.meta.url);
  it.skipIf(!existsSync(kernel))('passes the actual V2 document audit after kernel integration', async () => {
    const { auditEditorialDocV2 } = await import(/* @vite-ignore */ kernel.href);
    for (const doc of await variants()) expect(auditEditorialDocV2(doc).ok).toBe(true);
  });
});
