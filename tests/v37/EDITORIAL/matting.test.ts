import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  auditEditorialAssetAlpha, auditEditorialSpec, autoMattePngDataUri, autoMatteRgba,
  createEditorialSpec, inspectRgbaAlpha, renderEditorialSvg,
} from '../../../packages/graphic-engine/src/editorial.js';
import { decodePng } from '../../../packages/graphic-engine/src/composite/png.js';

const file = (path: string) => readFileSync(new URL('../../../assets/v37/' + path, import.meta.url));
const uri = (path: string) => 'data:image/png;base64,' + file(path).toString('base64');

describe('offline editorial matting', () => {
  it('removes the real studio backdrop, crops and audits the re-encoded PNG', async () => {
    const source = uri('showcase/industrial-hero.png');
    const result = await autoMattePngDataUri(source);
    expect(result.before).toMatchObject({ width: 440, height: 330, likelyOpaqueBox: true, borderTransparencyRatio: 0 });
    expect(result.applied).toBe(true);
    expect(result.after).toMatchObject({ likelyOpaqueBox: false, hasTransparentBorder: true });
    expect(result.after.borderTransparencyRatio).toBeGreaterThanOrEqual(.95);
    expect(result.after.overallTransparencyRatio).toBeGreaterThanOrEqual(.35);
    expect(result.after.overallTransparencyRatio).toBeLessThanOrEqual(.78);
    expect(result.after.width).toBeLessThan(440);
    expect(result.after.height).toBeLessThan(330);
    expect(await auditEditorialAssetAlpha(source)).toMatchObject({
      ok: false, issue: { code: 'OPAQUE_SUBJECT_BOX' }, report: result.before,
    });
    expect(await auditEditorialAssetAlpha(result.dataUri)).toEqual({ ok: true, report: result.after });
  });

  it('keeps the silver shell and blue ring, strips the foot shadow and respects crop disable', async () => {
    const { width, height, data } = await decodePng(new Blob([file('showcase/industrial-hero.png')], { type: 'image/png' }));
    const raw = autoMatteRgba(width, height, data, { cropPaddingRatio: 0 });
    expect([raw.width, raw.height]).toEqual([width, height]);
    for (const [x, y] of [[130, 140], [160, 80], [220, 80], [220, 110], [270, 165]] as const) {
      const p = 4 * (width * y + x);
      expect(raw.data.subarray(p, p + 4)).toEqual(data.subarray(p, p + 4));
    }
    expect(raw.data[4 * (width * 282 + 145) + 3]).toBe(0);
    expect(raw.data.some((a, i) => i % 4 === 3 && a > 0 && a < 245)).toBe(true);
  });

  it.each(['chronos-wings', 'duality-sweet', 'duality-obsess', 'fracture-bust'])(
    'preserves every byte of %s including hidden RGB', async name => {
      const source = uri('editorial/' + name + '.png');
      const result = await autoMattePngDataUri(source, { tolerance: 1 });
      expect(result.applied).toBe(false);
      expect(result.before.borderTransparencyRatio).toBeGreaterThanOrEqual(.8);
      expect(result.after).toEqual(result.before);
      expect(result.dataUri === source).toBe(true);
    });

  it('counts each rim pixel once and uses strict alpha < 240 on both sides of the threshold', () => {
    const data = new Uint8Array(6 * 6 * 4).fill(240);
    for (let i = 0; i < 8; i++) data[i * 4 + 3] = 239;
    data[4 * (2 * 6 + 2) + 3] = 0;
    expect(inspectRgbaAlpha(6, 6, data)).toEqual({
      width: 6, height: 6, borderTransparencyRatio: .25, overallTransparencyRatio: .25,
      hasTransparentBorder: false, likelyOpaqueBox: false, detectedBgHex: '#F0F0F0',
    });
    const tiny = Buffer.from([1,2,3,0]);
    const clone = autoMatteRgba(1, 1, tiny);
    clone.data[0] = 99;
    expect(tiny[0]).toBe(1);
    expect(() => inspectRgbaAlpha(2, 2, tiny)).toThrow();
  });

  it('leaves enclosed background-colored highlights intact and controls edge decontamination', () => {
    const data = new Uint8Array(21 * 21 * 4).fill(255);
    for (let y = 5; y <= 15; y++) for (let x = 5; x <= 15; x++) {
      if (x >= 9 && x <= 11 && y >= 9 && y <= 11) continue;
      data.set([64, 96, 128, 255], 4 * (y * 21 + x));
    }
    const input = data.slice();
    const opts = { cropPaddingRatio: 0, feather: .6 };
    const clean = autoMatteRgba(21, 21, data, opts);
    const raw = autoMatteRgba(21, 21, data, { ...opts, decontaminate: false });
    expect(data).toEqual(input);
    expect(clean.data[3]).toBe(0);
    expect(clean.data[4 * (10 * 21 + 10) + 3]).toBe(255);
    const edge = 4 * (10 * 21 + 5);
    expect(clean.data[edge + 3]).toBe(raw.data[edge + 3]);
    expect(clean.data[edge]).toBeLessThan(raw.data[edge]!);
    expect(autoMatteRgba(21, 21, data, opts).data).toEqual(clean.data);
  });
});

describe('ark-chronos rulers', () => {
  it('renders escaped custom labels, four inset sights and dark-only shadows', () => {
    const copy = { primaryTitle: '精密度', secondaryTitle: '新纪元', coordLabel: 'R & D', footerCode: 'GEAR <01>' };
    for (const polarity of ['dark', 'vivid', 'inverted'] as const) {
      const spec = createEditorialSpec('ark-chronos', { copy, polarity });
      expect(auditEditorialSpec(spec).ok).toBe(true);
      const svg = renderEditorialSvg(spec);
      expect(svg).toContain('R &amp; D');
      expect(svg).toContain('GEAR &lt;01&gt;');
      expect(svg).not.toContain('139°41′');
      expect(svg).not.toContain('00:00:00');
      expect(svg.match(/\+\d{3}°/g)).toEqual(['+000°', '+090°', '+180°', '+270°']);
      for (const x of [-248, 248]) for (const y of [-248, 248])
        expect(svg).toContain(`transform="translate(${x} ${y})"`);
      expect(svg.includes('drop-shadow(0 18px 28px rgba(0,0,0,0.68))')).toBe(polarity !== 'inverted');
    }
    expect(renderEditorialSvg(createEditorialSpec('ark-chronos'))).toContain('139°41′');
  });

  it.each(['coordLabel', 'footerCode'] as const)('audits invalid or external %s', key => {
    const spec = createEditorialSpec('ark-chronos');
    spec.copy[key] = ' ';
    expect(auditEditorialSpec(spec).ok).toBe(false);
    spec.copy[key] = 'https://example.invalid/';
    expect(auditEditorialSpec(spec)).toMatchObject({ ok: false, externalUrlCount: 1 });
  });
});
