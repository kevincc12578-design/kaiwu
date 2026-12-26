import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodePng } from '../../../packages/graphic-engine/src/composite/png.js';
import {
  EDITORIAL_DIMENSIONS, EDITORIAL_LAYER_LABELS, roles, applyPolarityPreset, auditEditorialSpec, createEditorialSpec,
  listEditorialTemplates, renderEditorialHtml, renderEditorialSvg,
  type EditorialAspect, type EditorialPosterSpecV1,
} from '../../../packages/graphic-engine/src/editorial.js';

const masters = listEditorialTemplates();
const aspects = Object.keys(EDITORIAL_DIMENSIONS) as EditorialAspect[];
const layer = (svg: string, role: string) => svg.split('data-layer-role="' + role + '"')[1]!.split('<g data-eu-id="eu_L1_')[0]!;
const image = (name: string) => 'data:image/png;base64,' +
  readFileSync(new URL('../../../assets/v37/editorial/' + name, import.meta.url)).toString('base64');
const inline = (s: string) => 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64');
const replacement = inline('<svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="5"/></svg>');

describe('editorial masters', () => {
  it('exposes the frozen catalog, avoiding mutable cross-instance defaults', () => {
    expect(masters.map(m => m.id)).toEqual(['ark-chronos','kinetic-collage','anime-duality']);
    expect(new Set(masters.flatMap(m => m.primitives)).size).toBe(12);
    const first = listEditorialTemplates()[0]!;
    first.euNodes.length = 0;
    first.primitives.length = 0;
    expect(listEditorialTemplates()).toEqual(masters);
  });

  it.each(masters)('renders $id with real RGBA data and ordered semantic depth', m => {
    const spec = createEditorialSpec(m.id);
    const primaryDataUri = image(m.defaultPrimaryAsset);
    const svg = renderEditorialSvg(spec, { primaryDataUri });
    expect(svg.includes(primaryDataUri)).toBe(true);
    expect(spec.aspect).toBe(m.defaultAspect);
    expect(auditEditorialSpec(spec)).toMatchObject({ ok: true, issues: [], externalUrlCount: 0,
      lockedEuIds: expect.arrayContaining(['eu_L1_subject_lock']) });
    expect(Array.from(svg.matchAll(/data-layer-role="([^"]+)"/g), match => match[1])).toEqual(
      ['backdrop', 'bgTypography', 'midSubject', 'fgAccent', 'fgTypography']);
    expect(svg).toContain('data-eu-id="eu_L1_subject_lock" data-layer-role="midSubject" data-eu-mutable="LOCKED"');
    for (const node of m.euNodes) expect(svg).toContain(`data-eu-id="${node.id}"`);
    expect(svg.replace(primaryDataUri, '')).not.toMatch(/https?:\/\/|undefined|NaN|Infinity/);
    const signatures = {
      'ark-chronos': ['#07090F','#1B3BFF','>XII<','>时<','>转<','TIME HAS ITS ORDER','rotate(-8)'],
      'kinetic-collage': ['#FFD400','#0A0B0D','SOLAR FRACTURE','失真重构','NOW PLAYING','id="vinyl"','<clipPath'],
      'anime-duality': ['#9C3B14','チュ','ッ','>CHERRY<','>KISS<','Sweet Obsession','id="jelly0"'],
    };
    for (const feature of signatures[m.id]) expect(svg).toContain(feature);
  });

  it.each(masters)('reflows $id in all aspects with changed content, theme and artwork', m => {
    for (const aspect of aspects) {
      const { width, height } = EDITORIAL_DIMENSIONS[aspect];
      for (const subjectScale of [.7, 1, 1.35]) {
        const spec = createEditorialSpec(m.id, { aspect, knobs: { subjectScale },
          palette: { accent: '#4ADB9C' }, copy: { primaryTitle: '渐变', secondaryTitle: '涟漪',
            tagline: 'SILK & <WAVE>', microNote: 'new material\nphase 02' } });
        const svg = renderEditorialSvg(spec, { primaryDataUri: replacement });
        expect(svg).toContain(replacement);
        expect(svg).toContain('#4ADB9C');
        expect(svg).toContain('SILK &amp; &lt;WAVE&gt;');
        expect(svg).toContain('phase 02');
        expect(svg).toContain('渐');
        expect(svg).toContain(`viewBox="0 0 ${width} ${height}"`);
        const frame = svg.match(/<image id="subject" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/)!;
        const x = Number(frame[1]), y = Number(frame[2]), w = Number(frame[3]), h = Number(frame[4]);
        expect(x + w / 2).toBeCloseTo(width / 2);
        expect(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= width && y + h <= height).toBe(true);
        expect(auditEditorialSpec(spec)).toMatchObject({ ok: true, aspect, width, height });
      }
    }
  });

  it('keeps one intact ark plate behind the wings and preserves portrait scaling', () => {
    const primaryDataUri = image('chronos-wings.png');
    const heights = [1, .9].map(subjectScale => {
      const spec = createEditorialSpec('ark-chronos', { knobs: { subjectScale } });
      const svg = renderEditorialSvg(spec, { primaryDataUri });
      expect(svg.match(/data-plate=/g)).toHaveLength(1);
      const plate = layer(svg, 'bgTypography');
      expect(plate).toContain('<rect width="288" height="158" fill="#1B3BFF"');
      expect(plate).toContain(spec.copy.stampCode);
      expect(plate).toContain('even a falling feather keeps time.');
      expect(layer(svg, 'fgAccent')).not.toMatch(/data-plate=|<rect|H316V170|#1B3BFF/);
      return Number(svg.match(/<image id="subject"[^>]* height="([\d.]+)"/)![1]);
    });
    expect(heights[1]).toBeCloseTo(heights[0]! * .9);
  });

  it('overlaps real feathers only in the blank area below the plate copy', async () => {
    const primaryDataUri = image('chronos-wings.png');
    const png = new Blob([Buffer.from(primaryDataUri.split(',')[1]!, 'base64')], { type: 'image/png' });
    const { width, height, data } = await decodePng(png);
    const svg = renderEditorialSvg(createEditorialSpec('ark-chronos'), { primaryDataUri });
    const plate = layer(svg, 'bgTypography');
    const [, px, py, angle] = plate.match(/translate\(([\d.]+) ([\d.]+)\) rotate\(([-\d.]+)\)/)!.map(Number);
    const [, x, y, w, h] = svg.match(/<image id="subject" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/)!.map(Number);
    const radians = angle! * Math.PI / 180, cos = Math.cos(radians), sin = Math.sin(radians);
    const baseline = Math.max(...[...plate.matchAll(/<text [^>]*y="([\d.]+)"/g)].map(m => Number(m[1])));
    let firstFeather = Infinity;
    for (let v = 0; v < 158; v++) for (let u = 0; u < 288; u++) {
      const sx = Math.floor((px! + cos * u - sin * v - x!) * width / w!);
      const sy = Math.floor((py! + sin * u + cos * v - y!) * height / h!);
      if (sx >= 0 && sx < width && sy >= 0 && sy < height && data[4 * (sy * width + sx) + 3]! > 24)
        firstFeather = Math.min(firstFeather, v);
    }
    expect(firstFeather).toBeGreaterThan(baseline + 3);
    expect(firstFeather).toBeLessThan(158);
  });

  it.each(masters)('orders and hides real $id layers, preserving the subject lock', m => {
    for (const node of m.euNodes.filter(n => n.level === 'L1'))
      expect(node.displayName).toBe(EDITORIAL_LAYER_LABELS[m.id][node.layerRole]);
    const spec = createEditorialSpec(m.id, {
      layerOrder: ['backdrop','midSubject','bgTypography','fgAccent','fgTypography'], hiddenLayers: ['fgAccent'],
    });
    const svg = renderEditorialSvg(spec);
    expect([...svg.matchAll(/data-layer-role="([^"]+)"/g)].map(match => match[1]))
      .toEqual(['backdrop','midSubject','bgTypography','fgTypography']);
    expect(svg).not.toMatch(/eu_L[12]_fgAccent/);
    expect(renderEditorialHtml(spec, {}, { interactiveControls: true })).not.toContain('eu_L1_fgAccent');
    for (const layerOrder of [null, [], [...roles,'backdrop'], [...roles.slice(1),'fgAccent'], [...roles.slice(1),'unknown']]) {
      expect(auditEditorialSpec({ ...spec, layerOrder } as EditorialPosterSpecV1))
        .toMatchObject({ ok: false, issues: [{ code: 'INVALID_LAYER_ORDER' }] });
    }
    for (const hiddenLayers of [null,'fgAccent',['midSubject'],['unknown']]) {
      expect(auditEditorialSpec({ ...spec, hiddenLayers } as EditorialPosterSpecV1))
        .toMatchObject({ ok: false, issues: [{ code: 'LOCKED_LAYER_HIDDEN' }] });
    }
  });

  it('reserves the gesture and limits the foreground to six jelly hearts', () => {
    for (const [stickerCount, near] of [[0,0],[1,1],[15,6],[24,6]] as const) {
      const svg = renderEditorialSvg(createEditorialSpec('anime-duality', { knobs: { stickerCount } }));
      const back = layer(svg, 'bgTypography'), front = layer(svg, 'fgAccent');
      expect(back.match(/data-heart=/g) ?? []).toHaveLength(stickerCount - near);
      expect(back).not.toContain('jelly');
      if (stickerCount > near) expect(back).toContain('translate(6 9)');
      expect(front.match(/data-heart=/g) ?? []).toHaveLength(near);
      expect(front.match(/id="jelly/g) ?? []).toHaveLength(near);
      if (near) expect(front).toContain('data-heart="0" transform="translate(643.456 523.699)');
    }
  });

  it.each(['ark-chronos', 'kinetic-collage'] as const)('keeps %s particles outside the core', id => {
    const ark = id === 'ark-chronos', r = ark ? .285 : .18;
    for (const aspect of aspects) {
      const { width, height } = EDITORIAL_DIMENSIONS[aspect];
      const svg = renderEditorialSvg(createEditorialSpec(id, { aspect, knobs: { stickerCount: 24 } }));
      const marks = [...svg.matchAll(/data-particle="\d+" transform="translate\(([\d.]+) ([\d.]+)\)/g)];
      expect(marks).toHaveLength(24);
      for (const [, x, y] of marks)
        expect(Math.hypot(+x! / width - (ark ? .5 : .44), +y! / height - (ark ? .51 : .44))).toBeGreaterThanOrEqual(r);
    }
  });

  it('keeps the complete glitch bands clear of the bust face', () => {
    for (const aspect of aspects) for (const subjectScale of [.7, 1, 1.35]) {
      const { height } = EDITORIAL_DIMENSIONS[aspect];
      const spec = createEditorialSpec('kinetic-collage', { aspect, knobs: { subjectScale, glitchIntensity: 1 } });
      const bands = [...renderEditorialSvg(spec).matchAll(/<clipPath id="band\d+"><rect width="100%" y="([\d.]+)" height="([\d.]+)"/g)];
      expect(bands).toHaveLength(6);
      for (const [, y, dy] of bands)
        expect(Number(y) + Number(dy) <= .26 * height || Number(y) >= .62 * height).toBe(true);
    }
  });

  it('switches all three palettes without mutating the original', () => {
    for (const m of masters) {
      const base = createEditorialSpec(m.id);
      const variants = m.supportsPolarity.map(p => applyPolarityPreset(base, p));
      expect(new Set(variants.map(s => s.palette.backdrop)).size).toBe(3);
      expect(variants.every(s => auditEditorialSpec(s).ok)).toBe(true);
      expect(base).toEqual(createEditorialSpec(m.id));
      if (m.id === 'kinetic-collage') expect(variants[2]?.palette).toMatchObject({
        backdrop: '#F5F7FB', accent: '#1E3CFF', accentSecondary: '#7B2EFF', ink: '#0E1118',
      });
    }
  });

  it('centers the landscape gear on the dial without cropping its source', () => {
    const gear = image('../showcase/industrial-hero.png');
    const spec = createEditorialSpec('ark-chronos', { knobs: { subjectScale: .70 } });
    const svg = renderEditorialSvg(spec, { primaryDataUri: gear });
    expect(svg).toContain('preserveAspectRatio="xMidYMid meet"');
    expect(svg).toContain(gear);
  });

  it('switches the registered duality pair, keeping placement fixed in both states', () => {
    const sweet = createEditorialSpec('anime-duality');
    const intense = createEditorialSpec('anime-duality', { dualityState: 'intense' });
    const assets = { primaryDataUri: image(sweet.subjectPrimaryRef), secondaryDataUri: image(sweet.subjectSecondaryRef!) };
    const a = renderEditorialSvg(sweet, assets), b = renderEditorialSvg(intense, assets);
    expect(a.includes(assets.primaryDataUri)).toBe(true);
    expect(b.includes(assets.secondaryDataUri)).toBe(true);
    expect(b.includes(assets.primaryDataUri)).toBe(false);
    expect(a.match(/<image [^>]+?preserveAspectRatio="[^"]+"/)?.[0])
      .toEqual(b.match(/<image [^>]+?preserveAspectRatio="[^"]+"/)?.[0]);
    expect(renderEditorialSvg(intense, { primaryDataUri: replacement })).toContain(replacement);
    const html = renderEditorialHtml(intense, assets, { interactiveControls: true });
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html.match(/data:image\/png;base64,/g)).toHaveLength(2);
    expect(html).toContain('prefers-reduced-motion');
    expect(html).toContain('切换极性');
    expect(html).toContain('下载 SVG');
    expect(html).not.toMatch(/https?:\/\//);
    expect(renderEditorialHtml(sweet)).not.toContain('<script>');
  });

  it('is deterministic, supports missing assets and disables effects at zero', () => {
    const a = createEditorialSpec('kinetic-collage');
    const b = createEditorialSpec(a.templateId, { knobs: { seed: 15 } });
    expect(renderEditorialSvg(a)).toEqual(renderEditorialSvg(a));
    expect(renderEditorialSvg(a)).not.toEqual(renderEditorialSvg(b));
    expect(renderEditorialSvg(a).match(/<clipPath/g)?.length).toBe(5);
    expect(renderEditorialSvg(createEditorialSpec('ark-chronos'))).toContain('id="marble"');
    b.knobs = { ...b.knobs, halftoneDensity: 0, glitchIntensity: 0, stickerCount: 0 };
    b.glassCard.enabled = false;
    expect(renderEditorialSvg(b)).not.toMatch(/<clipPath|id="dots"|NOW PLAYING/);
  });

  it('keeps hearts outside the facial ellipse for each frame', () => {
    for (const aspect of aspects) {
      const spec = createEditorialSpec('anime-duality', { aspect, knobs: { stickerCount: 24, seed: 7 } });
      const svg = renderEditorialSvg(spec, { primaryDataUri: replacement });
      const { width } = EDITORIAL_DIMENSIONS[aspect];
      const frame = svg.match(/<image id="subject"[^>]+ y="([\d.]+)"[^>]+ height="([\d.]+)"/)!;
      const h = Number(frame[2]), cy = Number(frame[1]) + h * .421;
      const hearts = [...svg.matchAll(/data-heart="\d+" transform="translate\(([\d.]+) ([\d.]+)\) rotate\([^)]+\) scale\(([\d.]+)\)/g)];
      expect(hearts).toHaveLength(24);
      for (const [, x, y, scale] of hearts) {
        const r = Number(scale) * 50;
        expect(Math.hypot((Number(x) - width / 2) / (.175 * h + r), (Number(y) - cy) / (.189 * h + r))).toBeGreaterThan(1);
      }
    }
  });

  it('escapes XML and refuses external or active image resources', () => {
    const spec = createEditorialSpec('anime-duality', { copy: { tagline: `</script><img onerror="oops"> & '` } });
    const html = renderEditorialHtml(spec, {}, { interactiveControls: true });
    expect(html).toContain('&lt;/script&gt;&lt;img onerror=&quot;oops&quot;&gt; &amp; &apos;');
    expect(html).not.toContain('<img onerror');
    const remote = 'https:' + '//example.invalid/art.png';
    for (const primaryDataUri of [remote, 'data:text/html,bad', inline('<svg><script/></svg>'),
      inline(`<svg><image href="${remote}"/></svg>`), 'data:image/svg+xml,%3Csvg%20onload%3D%22x%22%2F%3E']) {
      expect(() => renderEditorialSvg(spec, { primaryDataUri })).toThrow();
    }
    spec.subjectPrimaryRef = remote;
    expect(auditEditorialSpec(spec)).toMatchObject({ ok: false, externalUrlCount: 1 });
  });

  it('rejects invalid locks, text, contrast, enum values and out-of-range knobs', () => {
    const edits: Array<(s: EditorialPosterSpecV1) => void> = [
      s => { s.euNodes.find(node => node.id === 'eu_L1_subject_lock')!.mutable = 'OPEN'; },
      s => { s.copy.primaryTitle = ' '; }, s => { s.copy.microNote = '\0'; },
      s => { s.palette.stroke = 'red'; }, s => { s.palette.ink = s.palette.backdrop; },
      s => { s.aspect = '4:3' as EditorialAspect; }, s => { s.knobs.stickerCount = 1.4; },
      s => { s.knobs.glitchIntensity = 1.01; }, s => { s.knobs.subjectScale = NaN; },
      s => { s.knobs.seed = 0; }, s => { s.knobs.halftoneDensity = -1; },
    ];
    for (const edit of edits) {
      const spec = createEditorialSpec('ark-chronos');
      edit(spec);
      expect(auditEditorialSpec(spec).ok).toBe(false);
      expect(() => renderEditorialSvg(spec)).toThrow();
    }
    expect(() => createEditorialSpec('kinetic-collage', { knobs: { subjectScale: 2 } })).toThrow();
  });
});
