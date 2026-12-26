import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { DEFAULT_AI_POLISH, DEFAULT_PHOTO_CLIP } from '../src/types.js';
import { applyTopologyToDocument, BUILTIN_SAMPLES, createBuiltinSampleDocument, TOPOLOGY_META } from '../src/presets.js';
import type {
  BackdropKeyConfig, BoundaryZone, ConstructionLine, OverprintShape, PosterDocument,
} from '../src/types.js';
import {
  buildPhotoClipPath, computeBackdropMask, computeBoundaryMask, duotoneCurve, smoothPrintMask,
  exportPosterPngDataUrl, hitTestPosterElement,
} from '../src/renderer.js';

function image(w: number, h: number, color: (x: number, y: number) => number) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const rgb = color(x, y);
      data.set([rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255], 4 * (y * w + x));
    }
  }
  return { data, w, h, bounds: { x0: 0, y0: 0, x1: w, y1: h } };
}

function mean(mask: Float32Array, width: number, predicate: (x: number, y: number) => boolean) {
  let sum = 0, count = 0;
  mask.forEach((value, i) => {
    if (predicate(i % width, Math.floor(i / width))) {
      sum += value;
      count++;
    }
  });
  return sum / count;
}

const zone: BoundaryZone = {
  id: 'berries', label: 'berries', enabled: true, shape: 'rect', x: 0.1, y: 0.1, w: 0.3, h: 0.2, r: 0.1,
  effectMode: 'paper-knockout', targetMode: 'color', targetHex: '#C02420', threshold: 0.42,
  crispness: 0.9, invert: false, fillBackdrop: false, backdropInkRole: 'primary', backdropOpacity: 0.9,
  duotoneLightRole: 'paper', duotoneDarkRole: 'deep', silhouetteInkRole: 'paper', strength: 1,
};

const key: BackdropKeyConfig = {
  enabled: true, targetHex: '#3E75B4', tolerance: 0.34, minLuminance: 0.25, softness: 0.1, invert: false,
};

describe('source masks', () => {
  it('separates red fruit from leaves and muted terracotta, with complementary inversion', () => {
    const fruit = (x: number, y: number) => (x - 9) ** 2 + (y - 10) ** 2 <= 36;
    const { data, w, h, bounds } = image(32, 20, (x, y) => fruit(x, y)
      ? (x < 9 ? 0x99131c : 0xc02420) : (x < 20 ? 0x356642 : 0xab6553));
    const original = data.slice();
    const mask = computeBoundaryMask(data, w, h, zone, bounds);
    const inverted = computeBoundaryMask(data, w, h, { ...zone, invert: true }, bounds);
    expect(mean(mask, w, fruit)).toBeGreaterThan(0.75);
    expect(mean(mask, w, (x, y) => !fruit(x, y))).toBeLessThan(0.15);
    expect(inverted.every((v, i) => Math.abs(1 - mask[i]! - v) < 1e-6)).toBe(true);
    expect(data).toEqual(original);
  });

  it('keeps one-pixel diagonal branches, suppresses isolated dust and feathers the edge', () => {
    const { data, w, h, bounds } = image(20, 20, (x, y) => x === y || (x === 2 && y === 12)
      ? 0x201712 : 0xe8e5e3);
    const mask = computeBoundaryMask(data, w, h, { ...zone, targetMode: 'dark-silhouette' }, bounds);
    expect(mask[10 * w + 10]).toBeGreaterThan(0.8);
    expect(mask[10 * w + 11]).toBeGreaterThan(0);
    expect(mask[10 * w + 11]).toBeLessThan(0.15);
    expect(mask[12 * w + 2]).toBe(0);
    expect(mask[3 * w + 14]).toBe(0);
  });

  it('distinguishes white highlights from saturated yellow and mid-grey', () => {
    const { data, w, h, bounds } = image(18, 8, x => x < 6 ? 0xffffff : x < 12 ? 0xffbb00 : 0x888888);
    const highlights = computeBoundaryMask(data, w, h,
      { ...zone, targetMode: 'bright-highlight', threshold: 0.91 }, bounds);
    const chroma = computeBoundaryMask(data, w, h, { ...zone, targetMode: 'high-chroma' }, bounds);
    expect([highlights[3], highlights[8], highlights[14]]).toEqual([1, 0, 0]);
    expect([chroma[3], chroma[8], chroma[14]]).toEqual([0, 1, 0]);
  });

  it('changes transition width with crispness and preserves source stride at clipped bounds', () => {
    const { data, w, h, bounds } = image(12, 6, x => x < 6 ? 0x888888 : 0x121212);
    const options: BoundaryZone = { ...zone, targetMode: 'bright-highlight', threshold: 0.5, crispness: 1 };
    const full = computeBoundaryMask(data, w, h, options, bounds);
    const soft = computeBoundaryMask(data, w, h, { ...options, crispness: 0.1 }, bounds);
    const clipped = computeBoundaryMask(data, w, h, options, { x0: -5, y0: 2, x1: 6, y1: 20 });
    expect(soft[w + 2]).toBeLessThan(full[w + 2]!);
    expect(clipped).toHaveLength(w * h);
    expect(clipped[w + 2]).toBe(0);
    expect(clipped[2 * w + 5]).toBe(full[2 * w + 5]);
    expect(clipped[2 * w + 6]).toBe(0);
  });

  it('allows blue sky behind a dark steeple and excludes golden eaves', () => {
    const sky = (x: number, y: number) => y < 12 && (y < 3 || Math.abs(x - 12) > (y - 2) / 3);
    const { data, w, h, bounds } = image(24, 24, (x, y) => sky(x, y)
      ? 0x477dbb : (y > 17 ? 0xe6b92b : 0x1c2630));
    const mask = computeBackdropMask(data, w, h, key, bounds);
    expect(mean(mask, w, sky)).toBeGreaterThan(0.8);
    expect(mean(mask, w, (x, y) => !sky(x, y))).toBeLessThan(0.15);
    expect(mask[8 * w + 12]).toBeLessThan(0.15);
    expect(mask[20 * w + 12]).toBe(0);
    expect(mask[11 * w + 2]).toBeLessThan(1);
  });

  it('separates pale clouds from warm stone and respects inverted ROI boundaries', () => {
    const { data, w, h, bounds } = image(16, 6, x => x < 8 ? 0xc8d4df : 0xffefdb);
    const sky = { ...key, targetHex: '#C8D4DF', tolerance: 0.42, minLuminance: 0.52 };
    const mask = computeBackdropMask(data, w, h, sky, bounds);
    const inverse = computeBackdropMask(data, w, h, { ...sky, invert: true }, { ...bounds, x1: 14 });
    expect(mask[3]).toBe(1);
    expect(mask[10]).toBeLessThan(0.15);
    expect(inverse[10]! + mask[10]!).toBeCloseTo(1);
    expect(inverse[15]).toBe(0);
  });
});

const shape: OverprintShape = {
  id: 'disc', label: 'disc', enabled: true, kind: 'circle', layer: 'overprint', inkRole: 'primary',
  blendMode: 'multiply', opacity: 0.7, textureBleed: 0.4, x: 0.6, y: 0.45, w: 0.3, h: 0.1, r: 0.15,
  startAngleDeg: 0, endAngleDeg: 90, rotationDeg: 0,
};

const line: ConstructionLine = {
  id: 'arc', label: 'arc', enabled: true, kind: 'arc', colorRole: 'deep', widthPx: 1, opacity: 1,
  dashed: true, x1: 0.6, y1: 0.45, x2: 0.9, y2: 0.45, r: 0.12, startAngleDeg: 315, endAngleDeg: 45,
  rayCount: 3, dotRadius: 0.01, endDots: true,
};

const doc: PosterDocument = {
  schemaVersion: '1.0.0', id: 'test', sourceName: 'test', topologyId: 'arch-disc',
  palette: { primary: '#A83220', secondary: '#24585D', accent: '#C98A2E', deep: '#1F1C19', paper: '#F3E7D1' },
  crop: { scale: 1, offsetX: 0, offsetY: 0, marginLeft: 0, marginRight: 0, marginTop: 0, marginBottom: 0.1 },
  paper: { paperPreset: 'warm-cotton', fiberStrength: 0.42, inkGrain: 0.28, photoFilmTone: 0.25, edgeCrispness: 0.85 },
  shapes: [shape, { ...shape, kind: 'rect', id: 'bar', x: 0.2, y: 0.2 },
    { ...shape, kind: 'step-corner', layer: 'paper-cutout', corner: 'tr', steps: 3,
      id: 'steps', x: 0.7, y: 0.05, w: 0.3, h: 0.3 }],
  lines: [], boundaryZones: [zone],
  title: { enabled: true, text: 'STEEPLE\nAND SNOW', uppercase: true, fontFamily: 'Inter',
    fontWeight: 600, fontSizeNorm: 0.05, trackingEm: 0.1, lineHeight: 1.2, align: 'center',
    anchorPreset: 'custom', x: 0.5, y: 0.91, colorRole: 'deep', ruleStyle: 'none', ruleInkRole: 'primary' },
};

describe('plate-space hit testing', () => {
  it('hits two title rows, topmost zones, rectangles, width-scaled circles, steps and blank paper', () => {
    expect(hitTestPosterElement(doc, 0.5, 0.9)).toEqual({ kind: 'title' });
    expect(hitTestPosterElement(doc, 0.5, 0.94)).toEqual({ kind: 'title' });
    expect(hitTestPosterElement(doc, 0.25, 0.24)).toEqual({ kind: 'boundary', id: 'berries' });
    expect(hitTestPosterElement(doc, 0.45, 0.24)).toEqual({ kind: 'shape', id: 'bar' });
    expect(hitTestPosterElement(doc, 0.6, 0.53)).toEqual({ kind: 'shape', id: 'disc' });
    expect(hitTestPosterElement(doc, 0.6, 0.57)).toBeNull();
    expect(hitTestPosterElement(doc, 0.96, 0.3)).toEqual({ kind: 'shape', id: 'steps' });
    expect(hitTestPosterElement(doc, 0.75, 0.3)).toBeNull();
    expect(hitTestPosterElement(doc, 0.02, 0.98)).toBeNull();
  });

  it('uses actual rotated shapes, polygon edges and angular sectors', () => {
    const rotated: PosterDocument = { ...doc, shapes: [{ ...shape, kind: 'rect', rotationDeg: 90 }] };
    expect(hitTestPosterElement(rotated, 0.75, 0.42)).toEqual({ kind: 'shape', id: 'disc' });
    expect(hitTestPosterElement(rotated, 0.61, 0.52)).toBeNull();
    const poly: BoundaryZone = { ...zone, shape: 'polygon',
      points: [{ x: 0, y: 0 }, { x: 0.4, y: 0 }, { x: 0, y: 0.4 }] };
    const angular: PosterDocument = { ...doc, boundaryZones: [poly], shapes: [{ ...shape, kind: 'sector' }] };
    expect(hitTestPosterElement(angular, 0.18, 0.18)?.kind).toBe('boundary');
    expect(hitTestPosterElement(angular, 0.3, 0.3)).toBeNull();
    expect(hitTestPosterElement(angular, 0.65, 0.48)?.kind).toBe('shape');
    expect(hitTestPosterElement(angular, 0.65, 0.42)).toBeNull();
  });

  it('selects only the visible arc sweep, radial rays and dots over the disc', () => {
    const arc = { ...doc, lines: [line] };
    expect(hitTestPosterElement(arc, 0.72, 0.45)).toEqual({ kind: 'line', id: 'arc' });
    expect(hitTestPosterElement(arc, 0.48, 0.45)?.kind).toBe('shape');
    const rays: ConstructionLine = { ...line, kind: 'radial-bundle', endDots: false };
    expect(hitTestPosterElement({ ...doc, lines: [rays] }, 0.8, 0.464)?.kind).toBe('line');
    const dot: ConstructionLine = { ...line, kind: 'accent-dot', dotRadius: 0.025 };
    expect(hitTestPosterElement({ ...doc, lines: [dot] }, 0.62, 0.45)?.kind).toBe('line');
    expect(hitTestPosterElement({ ...doc, lines: [{ ...dot, enabled: false }] }, 0.62, 0.45)?.kind).toBe('shape');
  });
});

it('rejects fractional and unsupported export frames before allocating a canvas', () => {
  const source = {} as HTMLCanvasElement;
  for (const [w, h] of [[1000, 1000], [101, 151.5], [0, 0]] as const) {
    expect(() => exportPosterPngDataUrl(source, doc, w, h)).toThrow('[EXPORT_PNG_FAILED] Expected integer 2:3');
  }
});

describe('continuous print plates', () => {
  it('preserves the endpoints, midpoint and detail between all 256 grey levels', () => {
    for (const contrast of [.1, .65, 1]) {
      const levels = Array.from({ length: 256 }, (_, i) => duotoneCurve(i / 255, contrast));
      expect(levels[0]).toBe(0);
      expect(levels[255]).toBe(1);
      expect(duotoneCurve(.5, contrast)).toBe(.5);
      expect(duotoneCurve(.25, contrast)).toBeLessThan(.25);
      expect(duotoneCurve(.75, contrast)).toBeGreaterThan(.75);
      for (let i = 1; i < levels.length; i++) {
        const step = levels[i]! - levels[i - 1]!;
        expect(step).toBeGreaterThan(0);
        expect(step).toBeLessThan(1.4 / 255);
      }
    }
  });

  it('suppresses isolated holes and specks before applying a symmetric Gaussian edge', () => {
    const raw = Float32Array.from({ length: 120 }, (_, i) => i % 12 < 6 ? 0 : 1);
    raw[26] = 1;
    raw[33] = 0;
    const result = smoothPrintMask(raw, 12, 10);
    expect(result[26]).toBe(0);
    expect(result[33]).toBe(1);
    expect(Array.from(result.slice(64, 68))).toEqual([0, .25, .75, 1]);
    expect(raw[26]).toBe(1);
    expect(raw[33]).toBe(0);
  });

  it('keeps 20–35% paper on both aspect ratios for all default layouts, including two lines', () => {
    for (const sample of BUILTIN_SAMPLES) {
      const base = createBuiltinSampleDocument(sample.id);
      for (const topology of TOPOLOGY_META) {
        const recipe = applyTopologyToDocument(base, topology.id);
        for (const height of [1500, 4000 / 3]) {
          const path = buildPhotoClipPath(recipe.photoClip, 1000, height, recipe.crop);
          const area = path.reduce((sum, p, i) => {
            const q = path[(i + 1) % path.length]!;
            return sum + p.x * q.y - q.x * p.y;
          }, 0) / 2;
          const paper = 1 - Math.abs(area) / (1000 * height);
          expect(paper).toBeGreaterThanOrEqual(.2);
          expect(paper).toBeLessThanOrEqual(.35);
        }
      }
    }
  });

  it('mirrors the step and changes cut depth without moving the crop or the subject', () => {
    const clip = { ...DEFAULT_PHOTO_CLIP, kind: 'step-frame' as const };
    const left = buildPhotoClipPath(clip, 1000, 1500);
    const right = buildPhotoClipPath({ ...clip, flipX: true }, 1000, 1500);
    expect(left[0]).toEqual({ x: 45, y: 45 });
    left.forEach(({ x, y }, i) => {
      expect(right[i]!.x + x).toBeCloseTo(1000);
      expect(right[i]!.y).toBe(y);
    });
    expect(buildPhotoClipPath({ ...clip, cutStrength: 1 }, 1000, 1500)[1]!.x).toBeLessThan(left[1]!.x);
    expect(buildPhotoClipPath({ ...clip, kind: 'none' }, 10, 15)).toEqual([
      { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 15 }, { x: 0, y: 15 },
    ]);
  });

  it('picks only visible AI overlays, including the centered replacement title', () => {
    const recipe = createBuiltinSampleDocument('bridge-maples');
    expect(hitTestPosterElement(recipe, .38, .28)).toBeNull();
    expect(hitTestPosterElement(recipe, .38, .28, false)?.kind).toBe('line');
    recipe.aiPolish!.hairlinesOverlayEnabled = true;
    expect(hitTestPosterElement(recipe, .38, .28)?.kind).toBe('line');
    recipe.aiPolish!.footerCoverHeight = .2;
    expect(hitTestPosterElement(recipe, .15, .9)).toEqual({ kind: 'title' });
    expect(hitTestPosterElement(recipe, .15, .96)).toBeNull();
  });

  it('uses the 3:4 radius for selection and ignores hidden ink outside a clip', () => {
    const portrait: PosterDocument = { ...doc, studioMode: 'local-collage',
      aiPolish: { ...DEFAULT_AI_POLISH, aspectId: '3:4' } };
    expect(hitTestPosterElement(portrait, .6, .56)).toEqual({ kind: 'shape', id: 'disc' });
    expect(hitTestPosterElement(doc, .6, .56)).toBeNull();
    expect(hitTestPosterElement({ ...portrait, photoClip: DEFAULT_PHOTO_CLIP }, .96, .1)).toBeNull();
  });
});

// Exercise the real Canvas implementation without writing a build or invoking gflow.
const executablePath = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium', '/usr/bin/google-chrome',
].find(path => existsSync(path));

it.skipIf(!executablePath)('renders both modes, compares the source and decodes both default PNG sizes', async () => {
  const { chromium } = await import('playwright-core');
  const ts = await import('typescript');
  const moduleUrl = (file: string, typesUrl = '') => {
    const source = readFileSync(new URL('../src/' + file + '.ts', import.meta.url), 'utf8');
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return 'data:text/javascript;base64,' + Buffer.from(outputText.replace('./types.js', typesUrl)).toString('base64');
  };
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage();
    const url = moduleUrl('renderer', moduleUrl('types'));
    await page.addScriptTag({ content: 'window.renderer = import(' + JSON.stringify(url) + ')' });
    const result = await page.evaluate(async recipe => {
      const api: typeof import('../src/renderer.js') = await Reflect.get(window, 'renderer');
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      const solid = (color: string) => {
        const plate = document.createElement('canvas');
        plate.width = 120;
        plate.height = 180;
        const brush = plate.getContext('2d')!;
        brush.fillStyle = color;
        brush.fillRect(0, 0, 120, 180);
        return plate;
      };
      const source = solid('#ff0000'), artwork = solid('#0000ff');
      const options = { width: 120, height: 180, aiArtworkImage: artwork };
      const rgb = (x: number, y: number) => Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3));
      recipe.aiPolish = { ...recipe.aiPolish!, frameMargin: .05, footerCoverHeight: .2, extraPaperGrain: 0 };
      recipe.palette.paper = '#fffaf0';
      api.renderPosterToCanvas(canvas, source, recipe, { ...options, compareSplit: .5 });
      const compare = [rgb(2, 60), rgb(20, 60), rgb(90, 60), rgb(110, 149)];
      const sizes = [];
      for (const aspect of ['2:3', '3:4'] as const) {
        recipe.aiPolish.aspectId = aspect;
        const png = api.exportPosterPngDataUrl(source, recipe, undefined, undefined, artwork);
        const decoded = new Image();
        decoded.src = png;
        await decoded.decode();
        ctx.drawImage(decoded, 0, 0, 120, 180);
        sizes.push([decoded.width, decoded.height, rgb(20, 60), rgb(60, 60)]);
      }
      recipe.paper.fiberStrength = recipe.paper.inkGrain = 0;
      recipe.aiPolish.aspectId = '2:3';
      api.renderPosterToCanvas(canvas, source, recipe, { ...options, aiArtworkImage: null });
      const fallback = [rgb(10, 10), rgb(65, 86)];
      recipe.studioMode = 'local-collage';
      api.renderPosterToCanvas(canvas, source, recipe, options);
      const offline = [rgb(10, 10), rgb(65, 86)];
      // Red cannot match this saturated blue key. A keyed duotone regression
      // would leave the original red pixel instead of printing continuous ink.
      const crossing = recipe.boundaryZones[0]!;
      Object.assign(crossing, { targetHex: '#0000ff', threshold: .95, strength: 1 });
      recipe.palette.primary = '#000000';
      recipe.palette.paper = '#ffffff';
      api.renderPosterToCanvas(canvas, source, recipe, options);
      return { compare, sizes, fallback, offline, printed: rgb(40, 47) };
    }, createBuiltinSampleDocument('bridge-maples'));
    const paper = [255, 250, 240], blue = [0, 0, 255], red = [255, 0, 0];
    expect(result.compare).toEqual([paper, red, blue, paper]);
    expect(result.sizes).toEqual([[2000, 3000, blue, blue], [1800, 2400, blue, blue]]);
    expect(result.offline).toEqual(result.fallback);
    const grey = Math.round(255 * duotoneCurve(.2126));
    expect(result.printed).toEqual([grey, grey, grey]);
    expect(result.offline[0]).toEqual(paper);
    expect(result.offline[1]![0]).toBeGreaterThan(240);
  } finally {
    await browser.close();
  }
}, 15000);
