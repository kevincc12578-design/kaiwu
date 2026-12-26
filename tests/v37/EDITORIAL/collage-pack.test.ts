import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLLAGE_PACK_ENTRIES as entries, createCollagePackDoc as create } from
  '../../../packages/graphic-engine/src/editorial/packs/collage-pack.js';

const expected = [
  ['collage-crimson-shrine', '3:4', 'buddha', 'vertical-calligraphy'],
  ['collage-cobalt-cosmos', '9:16', 'statue', 'mountain-silhouette'],
  ['collage-scarlet-hands', '16:9', 'hands', 'glitch-bands'],
  ['collage-twin-landscape', '3:4', 'nucleus', 'wave-landscape'],
  ['collage-win95-cyber', '16:9', 'ribs', 'win95-cascade'],
  ['collage-yellow-vinyl', '3:4', 'bust', 'vinyl-disc', 'glitch-bands', 'glass-player-card'],
  ['collage-duotone-fish', '3:4', 'face', 'astrolabe-dial'],
  ['collage-guoshi-palace', '16:9', 'palace', 'pop-rays', 'palace-wave-motif'],
  ['collage-mono-dove-grid', '9:16', 'angel', 'grid-mesh', 'accent-plate'],
  ['collage-mobius-invert', '3:4', 'flight', 'mobius-ribbon'],
  ['collage-pop-rays', '3:4', 'silence', 'pop-rays'],
] as const;
const aspects = ['3:4', '16:9', '1:1', '9:16'] as const;
const modes = ['dark', 'vivid', 'inverted'] as const;
const root = new URL('../../../assets/v37/editorial/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('packs/manifest.json', root), 'utf8'));
const legacy = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8'));
const keys = new Set([...Object.keys(manifest.assets), ...legacy.assets.map((a: { id: string }) => a.id)]);

describe('concept collage albums', () => {
  it('registers all eleven works in album order with a single independently locked subject', () => {
    expect(entries.map(e => e.meta.id)).toEqual(expected.map(row => row[0]));
    for (const [id, aspect, subject, ...kinds] of expected) {
      const entry = entries.find(e => e.meta.id === id)!;
      const doc = entry.create();
      expect(doc).toMatchObject({ schemaVersion: '3.7.2', family: 'collage', templateId: id, aspect, title: entry.meta.title });
      expect(doc.layers.filter(l => l.locked)).toMatchObject([
        { id: 'layer_' + subject, kind: 'subject-image', euRole: 'midSubject', visible: true },
      ]);
      expect(doc.layers.map(l => l.kind)).toEqual(expect.arrayContaining(kinds));
      expect(doc.layers.length).toBeGreaterThanOrEqual(8);
      expect(doc.layers.length).toBeLessThanOrEqual(14);
      expect(new Set(doc.layers.map(l => l.id)).size).toBe(doc.layers.length);
      const images = doc.layers.filter(l => l.kind === 'subject-image');
      expect(new Set(images.map(l => l.props.assetKey)).size).toBe(images.length);
      for (const layer of images) {
        const key = String(layer.props.assetKey);
        expect(key.startsWith('cut-') || keys.has(key)).toBe(true);
        const uri = doc.assets[key]!;
        expect(uri.startsWith('data:image/svg+xml;base64,')).toBe(true);
        const svg = Buffer.from(uri.split(',')[1]!, 'base64').toString('ascii');
        expect(svg.startsWith('<svg ')).toBe(true);
        expect(/(?:href|url\(|script|onload|NaN|Infinity|undefined|https?:\/\/)/i.test(
          svg.replace('xmlns="http://www.w3.org/2000/svg"', ''))).toBe(false);
      }
    }
  });

  it('fits every canvas at three distinct polarities with stable, finite transforms', () => {
    for (const { create: make } of entries) {
      const defaults = make();
      const ids = defaults.layers.map(l => l.id);
      expect(new Set(modes.map(polarity => make({ polarity }).palette.backdrop)).size).toBe(3);
      for (const aspect of aspects) for (const polarity of modes) {
        const doc = make({ aspect, polarity });
        const [w, h] = aspect.split(':').map(Number);
        expect(doc.width * h!).toBe(doc.height * w!);
        expect(doc.aspect).toBe(aspect);
        expect(doc.polarity).toBe(polarity);
        expect(doc.layers.map(l => l.id)).toEqual(ids);
        expect(/https?:\/\/|file:\/\/|scratch[\\/]|\.webp/i.test(JSON.stringify(doc))).toBe(false);
        for (const { transform: t } of doc.layers) {
          expect(Object.values(t).every(Number.isFinite) && t.width >= .02 && t.width <= 2 &&
            t.height >= .02 && t.height <= 2 && Math.abs(t.rotation) <= 360 &&
            [t.x, t.y].every(v => v >= -.5 && v <= 1.5)).toBe(true);
        }
      }
    }
  });

  it('keeps the editable controls, layering and dual polarity of the references', () => {
    const nodes = (suffix: string) => create('collage-' + suffix).layers;
    const layer = (suffix: string, name: string) => nodes(suffix).find(l => l.id === 'layer_' + name)!;
    expect(layer('crimson-shrine', 'smoke').blendMode).toBe('screen');
    expect(layer('crimson-shrine', 'scroll').props.text).toBe('囍');
    expect(layer('scarlet-hands', 'halo').blendMode).toBe('screen');
    expect(layer('scarlet-hands', 'signature').props.text).toBe('Sample');
    expect(layer('win95-cyber', 'errors').props).toMatchObject({ count: 8, title: 'Windows 95', text: 'Not found.' });
    expect(layer('win95-cyber', 'warning').props.text).toBe('NOT WORTH IT.');
    expect(layer('yellow-vinyl', 'player').props).toMatchObject({ text: 'iPhone Love Me', subtitle: 'Soft Spot' });
    expect(layer('guoshi-palace', 'seal').props.text).toBe('国士无双');
    expect(layer('guoshi-palace', 'slash').blendMode).toBe('difference');
    expect(layer('mono-dove-grid', 'band')).toMatchObject({ euRole: 'backdrop', props: { color: '#143BFF' } });
    const mono = nodes('mono-dove-grid');
    expect(mono.findIndex(l => l.id === 'layer_band')).toBeLessThan(mono.findIndex(l => l.locked));
    expect(layer('pop-rays', 'rays').transform.x).toBeGreaterThan(.5);
    expect(layer('pop-rays', 'crack').props.text).toBe('CRACK!');
    const dark = create('collage-mobius-invert').palette;
    const light = create('collage-mobius-invert', { polarity: 'inverted' }).palette;
    expect([dark.backdrop, light.backdrop]).toEqual(['#090B10', '#F2F4F8']);
    expect([light.ink, dark.ink]).toEqual([dark.backdrop, light.backdrop]);
  });

  it('merges the seven manifest cutouts without dropping generated layers', () => {
    const used = new Set<string>();
    for (const entry of entries) {
      const doc = entry.create();
      const assets: Record<string, string> = {};
      for (const key of Object.keys(doc.assets).filter(k => keys.has(k))) {
        const file = manifest.assets[key] ? 'packs/' + manifest.assets[key].file : key + '.png';
        assets[key] = 'data:image/png;base64,' + readFileSync(new URL(file, root)).toString('base64');
        used.add(key);
      }
      const replaced = entry.create({ assets });
      for (const key of Object.keys(doc.assets)) {
        expect(replaced.assets[key] === (assets[key] ?? doc.assets[key])).toBe(true);
      }
    }
    expect(used.size).toBe(7);
  });

  it('isolates nested layer edits, local replacements and user-supplied artwork', () => {
    const id = 'collage-win95-cyber';
    const original = create(id);
    const doc = create(id, { layers: original.layers, docId: 'proof', title: 'proof' });
    const cascade = doc.layers.find(l => l.kind === 'win95-cascade')!;
    cascade.props.text = 'Retry';
    cascade.visible = false;
    cascade.transform.x += .1;
    cascade.blendMode = 'multiply';
    const ribs = doc.layers.find(l => l.locked)!;
    const key = String(ribs.props.assetKey);
    const assets = {
      [key]: 'data:image/png;base64,' +
        readFileSync(new URL('packs/statue-hands.png', root)).toString('base64')
    };
    const changed = create(id, { assets, layers: doc.layers });
    expect(changed.assets[key] === assets[key]).toBe(true);
    expect(Object.keys(changed.assets)).toEqual(Object.keys(original.assets));
    expect(changed.layers).toEqual(doc.layers);
    expect(original).toEqual(create(id));
    expect(() => create('collage-cover')).toThrow(RangeError);
    expect(() => create(id, { palette: { ...doc.palette, accent: 'url(remote)' } })).toThrow(RangeError);
  });
});

// Wave 1 branches are intentionally disjoint. Once 01 is merged, a missing export
// or an audit failure must fail the suite, never silently downgrade to a local stub.
const kernel = new URL('../../../packages/graphic-engine/src/editorial/doc-schema.ts', import.meta.url);
it.skipIf(!existsSync(kernel))('passes the real V2 audit for all 132 variants', async () => {
  const { auditEditorialDocV2 } = await import('../../../packages/graphic-engine/src/editorial.js');
  for (const { create: make } of entries) for (const aspect of aspects) for (const polarity of modes) {
    const doc = make({ aspect, polarity });
    expect(auditEditorialDocV2(doc), [doc.templateId, aspect, polarity].join(' ')).toMatchObject({ ok: true });
  }
});
