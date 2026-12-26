import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodePng } from '../../../packages/graphic-engine/src/composite/png.js';
import { ARK_PACK_ENTRIES, createArkPackDoc } from '../../../packages/graphic-engine/src/editorial/packs/ark-pack.js';
import baseManifest from '../../../assets/v37/editorial/manifest.json';
import packManifest from '../../../assets/v37/editorial/packs/manifest.json';

const cases = [
  { id: 'ark-chronos', key: 'chronos-wings', layers: [
    'bg_grad:backdrop-gradient', 'split_plane:split-plane', 'pocket_watch:astrolabe-dial',
    'snow_mountains:mountain-silhouette', 'star_chain_back:orbit-stars', 'subject_angel:subject-image',
    'star_chain_front:orbit-stars', 'text_bird_clip:clipped-text-silhouette', 'flock_birds:particle-flock',
    'title_left:vertical-calligraphy', 'title_right:vertical-calligraphy',
  ] },
  { id: 'ark-crow-spire', key: 'crow-wings', layers: [
    'paper_white:backdrop-gradient', 'spire_watermark:palace-wave-motif', 'cobalt_bottom:split-plane',
    'star_frame:accent-plate', 'cross_back:orbit-stars', 'subject_crow:subject-image',
    'orbit_beads:orbit-stars', 'blue_flowers:particle-flock', 'titles_top:text-block',
    'script_bottom:stroked-display-type',
  ] },
  { id: 'ark-seashell', key: 'seashell-line', layers: [
    'white_canvas:backdrop-gradient', 'blue_block:accent-plate', 'ring_text:path-ring-text',
    'subject_shell:subject-image', 'hollow_stars:orbit-stars', 'inset_crop:accent-plate',
    'title_cn:vertical-calligraphy', 'footer_serif:stroked-display-type',
  ] },
  { id: 'ark-branch-bird', key: 'ink-branch', layers: [
    'mist_paper:backdrop-gradient', 'mist_mountains:mountain-silhouette', 'cobalt_square:accent-plate',
    'subject_branch:subject-image', 'white_birds:particle-flock', 'diagonal_poem:text-block',
    'title_cn:vertical-calligraphy', 'micro_stamp:text-block',
  ] },
] as const;

function subjectFile(key: typeof cases[number]['key']) {
  const info = key === 'chronos-wings' ? baseManifest.assets.find(a => a.id === key)! : packManifest.assets[key];
  const path = key === 'chronos-wings' ? info.file : 'assets/v37/editorial/packs/' + info.file;
  const bytes = readFileSync(new URL('../../../' + path, import.meta.url));
  return { info, bytes, uri: 'data:image/png;base64,' + bytes.toString('base64') };
}

describe('舟式美学 · 可编辑母版', () => {
  it('exposes only the four Ark entries, in gallery order', () => {
    expect(ARK_PACK_ENTRIES.map(entry => entry.meta.id)).toEqual(cases.map(c => c.id));
    expect(() => createArkPackDoc('collage-pop-rays')).toThrow(RangeError);
  });

  it.each(cases)('$id preserves the complete bottom-to-top stack and lock boundary', ({ id, key, layers }) => {
    const entry = ARK_PACK_ENTRIES.find(e => e.meta.id === id)!;
    expect(entry.meta).toMatchObject({ family: 'ark', assetKeys: [key], defaultAspect: '3:4' });
    const doc = entry.create();
    expect(doc).toEqual(createArkPackDoc(id));
    expect(doc).toMatchObject({ schemaVersion: '3.7.2', templateId: id, family: 'ark', title: entry.meta.title,
      width: 900, height: 1200, aspect: '3:4' });
    expect(doc.layers.map(l => l.id + ':' + l.kind)).toEqual(layers.map(s => 'layer_' + s));
    expect(new Set(doc.layers.map(l => l.id)).size).toBe(layers.length);
    expect(doc.layers.filter(l => l.locked)).toEqual([
      expect.objectContaining({ kind: 'subject-image', euRole: 'midSubject', props: expect.objectContaining({ assetKey: key }) }),
    ]);
    for (const l of doc.layers) {
      expect(l.visible).toBe(true);
      expect(Object.values(l.transform).every(Number.isFinite)).toBe(true);
      expect(l.transform.width).toBeGreaterThanOrEqual(.02);
      expect(l.transform.height).toBeGreaterThanOrEqual(.02);
      if (l.kind.includes('text') || l.kind === 'vertical-calligraphy' || l.kind === 'stroked-display-type')
        expect(l.props.text).toEqual(expect.stringMatching(/\S/));
    }
    expect(JSON.parse(JSON.stringify(doc))).toEqual(doc);
  });

  it.each(cases)('$id binds a real transparent PNG and falls back to a passive drawing', async ({ id, key }) => {
    const { bytes, info, uri } = subjectFile(key);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(info.sha256);
    const raster = await decodePng(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    expect([raster.width, raster.height]).toEqual([info.width, info.height]);
    expect(raster.data.some((v, i) => i % 4 === 3 && v === 0)).toBe(true);
    expect(raster.data.some((v, i) => i % 4 === 3 && v === 255)).toBe(true);
    const assets = { [key]: uri };
    const doc = createArkPackDoc(id, { assets });
    expect(doc.assets[key] === uri).toBe(true);
    expect(doc.assets).not.toBe(assets);
    const fallback = createArkPackDoc(id, { assets: {} }).assets[key]!;
    expect(fallback).toMatch(/^data:image\/svg\+xml;base64,/);
    const svg = atob(fallback.split(',')[1]!);
    expect(svg).toContain('<path');
    expect(svg).not.toMatch(/<image|href=|<script|<foreignObject/i);
    const custom = 'data:image/svg+xml;base64,' + btoa(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>');
    const edited = ARK_PACK_ENTRIES.find(e => e.meta.id === id)!.create({ assets: { [key]: custom, original: uri } });
    expect(edited.assets[key]).toBe(custom);
    expect(edited.assets.original === uri).toBe(true);
    expect(createArkPackDoc(id).assets[key]).toBe(fallback);
  });

  it('keeps transforms, nested props, overrides and layer order independent across edits', () => {
    const original = createArkPackDoc('ark-chronos');
    const copy = createArkPackDoc('ark-chronos', { layers: original.layers, title: '更漏', aspect: '9:16' });
    expect(copy).toMatchObject({ title: '更漏', width: 900, height: 1600 });
    copy.layers[4]!.transform.x += .1;
    expect(copy.layers[6]!.transform).toEqual(original.layers[4]!.transform);
    copy.layers[5]!.outline!.strokeWidth = 0;
    copy.layers[7]!.props.text = '几度寒暑';
    copy.layers[2]!.blendMode = 'screen';
    (copy.layers[8]!.props.colors as string[]).reverse();
    copy.layers.reverse();
    expect(original).toEqual(createArkPackDoc('ark-chronos'));
  });

  it('places the two star arcs on opposite sides of the outlined sculpture and keeps the flock off its face', () => {
    const { layers } = createArkPackDoc('ark-chronos');
    expect(layers[0]!.props).toMatchObject({ color: '#07090F', color2: '#111623' });
    expect(layers[1]!.props).toMatchObject({ color: '#7B7F87', split: .54, slope: .3 });
    expect(layers[2]).toMatchObject({ blendMode: 'difference', props: { crown: true, roman: true } });
    expect(layers[3]!.props.snowColor).toBe('#FFFFFF');
    expect(layers[4]!.props.arc).toBe('back');
    expect(layers[6]!.props.arc).toBe('front');
    expect(layers[4]!.transform).toEqual(layers[6]!.transform);
    expect(layers[5]!.outline).toMatchObject({ enabled: true, color: '#0B28FF', offsetX: -6, offsetY: 5, strokeWidth: 5 });
    expect(layers[7]!.props.shape).toBe('bird');
    const birds = layers[8]!.transform;
    expect(birds.x + Math.hypot(birds.width, birds.height * 4 / 3) / 2).toBeLessThan(.47);
    expect(layers[9]!.props.subtitle).toBe('TIME HAS ITS ORDER');
    expect(layers[10]!.props).toMatchObject({ text: '流转', caption: expect.any(String), captionBackground: '#07090F' });
  });

  it('keeps the spires, star chart, orbital details and staggered multilingual titles', () => {
    const crow = createArkPackDoc('ark-crow-spire').layers;
    expect(crow[1]).toMatchObject({ opacity: .28, props: { variant: 'spire' } });
    expect(crow[2]!.transform).toMatchObject({ width: 1, height: .38, y: .81 });
    expect(crow[2]!.props).toMatchObject({ split: 0, texture: 'spire', color: '#0B28FF' });
    expect(crow[3]!.props).toMatchObject({ variant: 'star-map', grid: true, moon: true, color: '#1D6BFF' });
    expect(crow[4]!.props.variant).toBe('cross');
    expect(crow[5]!.outline).toMatchObject({ enabled: true, color: '#FFFFFF', strokeWidth: 7 });
    expect(crow[6]!.props.variant).toBe('beads');
    expect(crow[7]!.props).toMatchObject({ count: 3, shape: 'flower' });
    expect(crow[8]!.props).toMatchObject({ variant: 'spire', text: '鸦守孤\n堡静静而立',
      subtitle: 'CROW CIRCLES\nTHE SPIRE', caption: '暮色\n渐浓渐深', captionColor: '#FFFFFF' });
    expect(crow[9]!.props).toMatchObject({ text: 'High Wall', variant: 'script', subtitle: expect.any(String) });
  });

  it('binds both the shell and its square inset to the same replaceable image', () => {
    const shell = createArkPackDoc('ark-seashell').layers;
    expect(shell[2]!.props).toMatchObject({ rings: 2, innerText: expect.any(String) });
    expect(shell[3]!.outline!.glowBlur).toBeGreaterThan(0);
    expect(shell[4]!.props.hollow).toBe(true);
    expect(shell[5]!.props).toMatchObject({ variant: 'crop', assetKey: shell[3]!.props.assetKey,
      cropX: .47, cropY: .36, zoom: 3.5 });
    expect(shell[6]!.props).toMatchObject({ text: '拾贝', subtitle: '海 贝\n小 壳', caption: '海风轻轻吹了过来' });
    expect(shell[7]!.props).toMatchObject({ hollow: true, text: 'SEASHELL' });
  });

  it('preserves the square, ink wash, diagonal rule and both corner inscriptions', () => {
    const branch = createArkPackDoc('ark-branch-bird');
    expect(branch.layers[1]!.props.variant).toBe('ink');
    expect(branch.layers[2]!.props).toMatchObject({ frame: true, color: '#1638FF' });
    const square = branch.layers[2]!.transform;
    expect(square.width * branch.width).toBeCloseTo(square.height * branch.height);
    expect(branch.layers[5]).toMatchObject({ transform: { rotation: -32 }, props: { rule: true } });
    expect(branch.layers[6]!.props.subtitle).toBe('BIRD ON THE TREE');
    expect(branch.layers[7]!.props).toMatchObject({ variant: 'stamp', text: '飞鸟\n恋树', caption: '枝头飞鸟 自在鸣唱' });
  });
});

// Wave 1 publishes the kernel separately. Run its actual audit and renderer
// as soon as 01 lands, without substituting a local implementation for either.
const core = '../../../packages/graphic-engine/src/editorial/';
const hasKernel = existsSync(new URL(core + 'doc-schema.ts', import.meta.url));
describe.skipIf(!hasKernel)('舟式美学 · 01 内核联测', () => {
  it.each(cases)('$id passes the V2 audit and draws with and without the PNG', async ({ id, key }) => {
    const { auditEditorialDocV2 } = await import(core + 'doc-schema.ts');
    const { renderEditorialDocSvg } = await import(core + 'doc-renderer.ts');
    const { uri } = subjectFile(key);
    for (const doc of [createArkPackDoc(id), createArkPackDoc(id, { assets: { [key]: uri } })]) {
      expect(auditEditorialDocV2(doc)).toMatchObject({ ok: true, externalUrlCount: 0 });
      const svg: string = renderEditorialDocSvg(doc);
      expect(svg.includes(doc.assets[key]!)).toBe(true);
      for (const l of doc.layers) expect(svg.includes(`data-layer-id="${l.id}"`)).toBe(true);
      if (id === 'ark-chronos') {
        expect(svg).toMatch(/mix-blend-mode:\s*difference/);
        expect(svg).toContain('<clipPath');
        expect(svg).toContain('<feMorphology');
      }
      if (id === 'ark-seashell') expect(svg.match(/<textPath\b/g)).toHaveLength(2);
    }
  });
});
