import { sha256Hex } from '@kaiwu/core-contracts';
import { decodePng, pixels } from '../composite/png.js';
import type { CompositionSkeleton, EditorialPackTemplateId, LayerKind, StyleDnaProfileV1, TemplateFamily } from './doc-schema.js';
export type { CompositionSkeleton, StyleDnaProfileV1 } from './doc-schema.js';

type RGB = [number, number, number];
const unit = (v: number) => Math.max(0, Math.min(1, v));
const round = (v: number) => Math.round(v * 1e6) / 1e6;
const hex = (c: RGB) => '#' + c.map(n => n.toString(16).padStart(2, '0')).join('').toUpperCase();
const sat = (c: RGB) => (Math.max(...c) - Math.min(...c)) / (Math.max(...c) || 1);
const light = ([r, g, b]: RGB) => .2126 * r + .7152 * g + .0722 * b;
function luminance(c: RGB) {
  return light(c.map(n => n <= 10 ? n / 3294.6 : ((n / 255 + .055) / 1.055) ** 2.4) as RGB);
}
function distance(a: RGB, b: RGB) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}

// Box filter in premultiplied alpha, compositing transparency over paper.
// Thin rules contribute even when their centres fall between samples.
function sample(width: number, height: number, rgba: Uint8Array) {
  if (pixels(width, height) * 4 !== rgba.length) throw Error('INVALID_IMAGE');
  const scale = Math.min(1, 160 / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
  const colors: RGB[] = [];
  let visible = false, vividPixels = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let count = 0;
    const sum: RGB = [0, 0, 0];
    for (let j = Math.floor(y * height / h); j < Math.floor((y + 1) * height / h); j++)
      for (let i = Math.floor(x * width / w); i < Math.floor((x + 1) * width / w); i++) {
        const p = 4 * (j * width + i), a = rgba[p + 3]!;
        visible ||= a > 0;
        const peak = Math.max(rgba[p]!, rgba[p + 1]!, rgba[p + 2]!);
        const range = peak - Math.min(rgba[p]!, rgba[p + 1]!, rgba[p + 2]!);
        if (range > 50 && range > .45 * peak) vividPixels += a;
        for (let k = 0; k < 3; k++) sum[k] = sum[k]! + a * rgba[p + k]! + (255 - a) * 255;
        count++;
      }
    colors.push(sum.map(n => Math.round(n / (255 * count))) as RGB);
  }
  if (!visible) throw Error('INVALID_IMAGE');
  return { w, h, colors, area: vividPixels / (255 * width * height) };
}

function cluster(colors: RGB[]) {
  // K-means++ with a fixed LCG and stable ties. Stop early on a flat palette.
  let state = 37;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const centers = [colors[Math.floor(random() * colors.length)]!];
  const weights = new Float64Array(colors.length).fill(Infinity);
  while (centers.length < 6) {
    let total = 0;
    for (const [i, c] of colors.entries())
      total += weights[i] = Math.min(weights[i]!, distance(c, centers.at(-1)!));
    if (!total) break;
    let pick = random() * total;
    centers.push(colors[weights.findIndex(n => (pick -= n) < 0)]!);
  }
  const bins = centers.map(color => ({ color, count: 0 }));
  for (let step = 0; step < 18; step++) {
    const sums = bins.map(() => [0, 0, 0]);
    for (const bin of bins) bin.count = 0;
    for (const c of colors) {
      let at = 0, best = Infinity;
      for (let j = 0; j < bins.length; j++) {
        const d = distance(c, bins[j]!.color);
        if (d < best) { best = d; at = j; }
      }
      bins[at]!.count++;
      const s = sums[at]!;
      for (let k = 0; k < 3; k++) s[k] = s[k]! + c[k]!;
    }
    let moved = false;
    bins.forEach((bin, i) => {
      if (!bin.count) return;
      const mean = sums[i]!.map(n => Math.round(n / bin.count)) as RGB;
      moved ||= distance(mean, bin.color) > 0;
      bin.color = mean;
    });
    if (!moved) break;
  }
  return bins.filter(b => b.count).sort((a, b) => b.count - a.count);
}

// Pearson correlation over a pair of scanlines. Constant rows contain no shift evidence.
function correlation(a: number[], b: number[], shift: number) {
  let x = 0, y = 0, xx = 0, yy = 0, xy = 0;
  const start = Math.max(0, -shift), end = Math.min(a.length, a.length - shift), n = end - start;
  for (let i = start; i < end; i++) {
    const u = a[i]!, v = b[i + shift]!;
    x += u; y += v; xx += u * u; yy += v * v; xy += u * v;
  }
  const variance = (n * xx - x * x) * (n * yy - y * y);
  return variance > 1e-6 ? (n * xy - x * y) / Math.sqrt(variance) : 0;
}

function projection(lines: number[]) {
  const mean = lines.reduce((a, b) => a + b, 0) / lines.length;
  const second = lines.reduce((a, b) => a + (b - mean) ** 2, 0) / lines.length;
  if (second < 1e-5) return 0;
  const kurt = lines.reduce((a, b) => a + (b - mean) ** 4, 0) / (lines.length * second ** 2);
  const peaks = lines.filter((v, i) => v > Math.max(mean * 1.2, .025) && v > (lines[i - 1] ?? 0) && v >= (lines[i + 1] ?? 0)).length;
  return unit((peaks - 2) / 5) * unit(kurt / 2);
}

function structure(w: number, h: number, colors: RGB[]) {
  const gray = colors.map(light), low = Math.min(...gray);
  // Bounded gain reveals low-luma blue lines without amplifying flat-field noise.
  const gain = Math.min(8, 255 / (Math.max(...gray) - low || 255));
  const a = gray.map(v => (v - low) * gain), n = a.length;
  const rows = Array<number>(h).fill(0), cols = Array<number>(w).fill(0);
  let axisX = 0, axisY = 0;
  let energy = 0, diagonal = 0, radial = 0, cx = 0, cy = 0, edges = 0, flips = 0, quiet = 0, border = 0;
  let sum = 0, squares = 0, mirror = 0, shift = 0, shift2 = 0, jumps = 0, lastJump = -3;
  let majorJumps = 0;
  let prev: number[] = [], prevMean = 0, prevSd = 0;
  for (let y = 0; y < h; y++) {
    const row = a.slice(y * w, (y + 1) * w);
    let mean = 0, sq = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x, v = a[i]!, l = x ? 1 : 0, r = x + 1 < w ? 1 : 0, t = y ? i - w : i, b = y + 1 < h ? i + w : i;
      mean += v; sq += v * v; mirror += v * row[w - 1 - x]!;
      const gx = (a[t + r]! - a[t - l]! + 2 * (a[i + r]! - a[i - l]!) + a[b + r]! - a[b - l]!) / 4;
      const gy = (a[b - l]! - a[t - l]! + 2 * (a[b]! - a[t]!) + a[b + r]! - a[t + r]!) / 4;
      const e = Math.hypot(gx, gy), u = (x + .5) / w, z = (y + .5) / h;
      if (Math.max(Math.abs(u - .5), Math.abs(z - .5)) > .25) {
        border++;
        if (e < 6 && Math.abs(a[i - l]! - v) + Math.abs(a[t]! - v) < 10) quiet++;
      }
      if ((v - a[i - l]!) * (v - a[i + r]!) > 225 || (v - a[t]!) * (v - a[b]!) > 225) flips++;
      if (e < 8) continue;
      edges++; energy += e; cx += e * u; cy += e * z;
      if (Math.min(Math.abs(gx), Math.abs(gy)) * Math.sqrt(3) >= Math.max(Math.abs(gx), Math.abs(gy))) diagonal += e;
      if (Math.abs(gx) > 3 * Math.abs(gy)) cols[x] = cols[x]! + e / (255 * h);
      if (Math.abs(gy) > 3 * Math.abs(gx)) rows[y] = rows[y]! + e / (255 * w);
      // A ray's edge tangent points at the centre, so its normal is orthogonal.
      const dx = x + .5 - w / 2, dy = y + .5 - h / 2;
      if (Math.abs(dx * gx + dy * gy) < .24 * e * Math.hypot(dx, dy)) {
        radial += e; axisX += (gx * gx - gy * gy) / e; axisY += 2 * gx * gy / e;
      }
    }
    sum += mean; squares += sq; mean /= w;
    const sd = Math.sqrt(Math.max(0, sq / w - mean * mean));
    if (y) {
      if (Math.abs(sd - prevSd) + Math.abs(mean - prevMean) > 42 && y - lastJump >= Math.max(3, h * .09)) {
        jumps++; lastJump = y;
        if (row.filter((v, i) => Math.abs(v - prev[i]!) > 30).length > w * .6) majorJumps++;
      }
      let best = correlation(prev, row, 0) + .08, offset = 0;
      for (let d = 1; d <= Math.min(8, w / 4); d++) for (const s of [-d, d]) {
        const score = correlation(prev, row, s);
        if (score > best && score > .55) { best = score; offset = s; }
      }
      shift += offset; shift2 += offset * offset;
    }
    prev = row; prevSd = sd; prevMean = mean;
  }
  const variance = squares - sum * sum / n;
  const symmetryScore = round(variance < 1e-6 ? 1 : unit((mirror - sum * sum / n) / variance));
  const whitespaceRatio = round(quiet / (border || 1)), diagonalEnergy = round(diagonal / (energy || 1));
  const gridLineScore = round(Math.sqrt(projection(rows) * projection(cols)));
  const edgeDensity = round(edges / n), halftoneScore = round(unit(2 * flips / n));
  const glitchRowVariance = round(unit((shift2 / h - (shift / h) ** 2) / 5));
  const burst = unit((radial / (energy || 1) - .23) * 2.2) * unit(1 - Math.hypot(axisX, axisY) / (radial || 1));
  const bands = (jumps >= 3 || majorJumps >= 2) && jumps <= 8 && gridLineScore < .25 && edgeDensity < .26 ? 1 : 0;
  const scores: Record<CompositionSkeleton, number> = {
    'central-symmetrical': .35 + .42 * symmetryScore + .6 * gridLineScore,
    'framed-editorial': whitespaceRatio * (1 - edgeDensity),
    'diagonal-split': 1.36 * diagonalEnergy,
    'band-collage': 1.18 * bands,
    'radial-burst': 1.6 * burst,
    'depth-character-kv': .28 + .48 * (1 - symmetryScore) + .15 * (1 - whitespaceRatio),
  };
  const skeleton = (Object.keys(scores) as CompositionSkeleton[]).sort((a, b) => scores[b] - scores[a])[0]!;
  return {
    composition: {
      skeleton, symmetryScore, diagonalEnergy, whitespaceRatio,
      focalPoint: { x: energy ? round(cx / energy) : .5, y: energy ? round(cy / energy) : .5 }
    },
    texture: { edgeDensity, halftoneScore, glitchRowVariance, gridLineScore }, burst, bands
  };
}

// Coordinates: backdrop light, mean saturation, accent saturation, symmetry,
// diagonals, margin space, edges, dots, row shifts, grid, rays, bands.
type Vector12 = [number, number, number, number, number, number, number, number, number, number, number, number];
const prototypes: [EditorialPackTemplateId, string, CompositionSkeleton, LayerKind, Vector12][] = [
  ['ark-chronos', '时序流转', 'central-symmetrical', 'astrolabe-dial', [0.04, 0.22, 0.9, 0.86, 0.12, 0.42, 0.27, 0.14, 0.02, 0.55, 0.05, 0]],
  ['ark-crow-spire', '鸦守孤堡', 'framed-editorial', 'mountain-silhouette', [0.12, 0.12, 0.34, 0.5, 0.14, 0.75, 0.13, 0.03, 0.01, 0.13, 0, 0]],
  ['ark-seashell', '拾贝', 'framed-editorial', 'path-ring-text', [0.98, 0.08, 0.95, 0.24, 0.06, 0.93, 0.04, 0.02, 0, 0.08, 0.02, 0]],
  ['ark-branch-bird', '枝头鸟', 'diagonal-split', 'vertical-calligraphy', [0.93, 0.15, 1, 0.12, 0.78, 0.8, 0.09, 0.05, 0, 0.04, 0.02, 0]],
  ['collage-crimson-shrine', '朱砂双联', 'band-collage', 'palace-wave-motif', [0.29, 0.76, 0.96, 0.64, 0.12, 0.45, 0.17, 0.12, 0.03, 0.12, 0, 1]],
  ['collage-cobalt-cosmos', '钴蓝星轨', 'central-symmetrical', 'orbit-stars', [0.04, 0.42, 1, 0.22, 0.04, 0.37, 0.56, 0.53, 0, 0.95, 0.03, 0]],
  ['collage-scarlet-hands', '猩红电青', 'diagonal-split', 'split-plane', [0.16, 0.91, 0.99, 0.15, 0.62, 0.36, 0.38, 0.41, 0.12, 0.05, 0, 0]],
  ['collage-twin-landscape', '双生山水', 'central-symmetrical', 'wave-landscape', [0.31, 0.69, 0.92, 0.82, 0.2, 0.42, 0.31, 0.28, 0.55, 0.02, 0, 0]],
  ['collage-win95-cyber', '弹窗瀑布', 'depth-character-kv', 'win95-cascade', [0.25, 0.48, 0.86, 0.12, 0.11, 0.26, 0.48, 0.37, 0.88, 0.37, 0, 0]],
  ['collage-yellow-vinyl', '明黄黑胶', 'diagonal-split', 'vinyl-disc', [0.8, 0.79, 0.94, 0.2, 0.78, 0.61, 0.14, 0.22, 0.04, 0.03, 0, 0]],
  ['collage-duotone-fish', '双色月相', 'band-collage', 'glitch-bands', [0.72, 0.5, 0.91, 0.19, 0.19, 0.66, 0.13, 0.26, 0.35, 0.05, 0, 1]],
  ['collage-guoshi-palace', '国士无双', 'central-symmetrical', 'palace-wave-motif', [0.4, 0.9, 0.99, 0.9, 0.11, 0.62, 0.21, 0.2, 0.01, 0.18, 0.05, 0]],
  ['collage-mono-dove-grid', '白鸽星图', 'band-collage', 'grid-mesh', [0.12, 0.04, 0.08, 0.42, 0.1, 0.69, 0.12, 0.18, 0, 0.37, 0.02, 1]],
  ['collage-mobius-invert', '反相莫比乌斯', 'band-collage', 'mobius-ribbon', [0.75, 0, 0.02, 0.91, 0.24, 0.79, 0.12, 0.05, 0, 0, 0, 1]],
  ['collage-pop-rays', '波普放射', 'radial-burst', 'pop-rays', [0.24, 0.62, 0.99, 0.64, 0.39, 0.39, 0.29, 0.1, 0.01, 0, 1, 0]],
  ['live2d-cherry-kiss', '甜蜜偏执', 'depth-character-kv', 'stroked-display-type', [0.71, 0.37, 0.76, 0.33, 0.31, 0.3, 0.39, 0.14, 0.03, 0.03, 0.03, 0]],
];

export function styleBlueprint(id: EditorialPackTemplateId) {
  const entry = prototypes.find(p => p[0] === id);
  if (!entry) throw Error('INVALID_STYLE_DNA');
  return { skeleton: entry[2], motif: entry[3] };
}

function cosine(a: Vector12, b: Vector12) {
  const dot = (u: Vector12, v: Vector12) => u.reduce((s, x, i) => s + x * v[i]!, 0);
  return round(unit(dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b) || 1)));
}

export function analyzeReferenceStyle(width: number, height: number, rgba: Uint8Array, sourceSha256?: string): StyleDnaProfileV1 {
  const { w, h, colors, area } = sample(width, height, rgba);
  const digest = sourceSha256 ?? sha256Hex(rgba);
  if (!/^[0-9a-f]{64}$/.test(digest)) throw Error('INVALID_SOURCE_HASH');
  const bins = cluster(colors), bg = bins[0]!.color, alt = bins[1]?.color ?? bg;
  const accents = bins.slice(1).sort((a, b) => sat(b.color) - sat(a.color) || distance(b.color, bg) - distance(a.color, bg));
  const accent = accents[0]?.color ?? bg, second = accents[1]?.color ?? accent;
  const lum = luminance(bg), black = (lum + .05) / .05, white = 1.05 / (lum + .05);
  const ink = black > white ? '#000000' : '#FFFFFF';
  const saturationScore = round(bins.reduce((s, b) => s + sat(b.color) * b.count, 0) / colors.length);
  const polarity = light(bg) / 255 > .65 ? 'inverted' : sat(bg) > .45 || area > .25 ? 'vivid' : 'dark';
  const { composition, texture, burst, bands } = structure(w, h, colors);
  const { symmetryScore, diagonalEnergy, whitespaceRatio, skeleton } = composition;
  const { edgeDensity, halftoneScore, glitchRowVariance, gridLineScore } = texture;
  const vector: Vector12 = [light(bg) / 255, saturationScore, sat(accent), symmetryScore, diagonalEnergy,
    whitespaceRatio, edgeDensity, halftoneScore, glitchRowVariance, gridLineScore, burst, bands];
  const surface = polarity === 'inverted' ? '明亮底面' : polarity === 'vivid' ? '高饱和色域' : '深色底面';
  const detail = gridLineScore > .3 ? '正交细网格' : bands ? '横向分栏' : burst > .4 ? '中心放射' :
    diagonalEnergy > .5 ? '对角切分' : whitespaceRatio > .7 ? '大面积留白' : glitchRowVariance > .3 ? '扫描错位' : symmetryScore > .55 ? '中轴对称' : '偏心重心';
  const topMatches = prototypes.map(([templateId, title, shape, , v]) => {
    const family: TemplateFamily = templateId.startsWith('ark-') ? 'ark' : templateId.startsWith('live2d-') ? 'live2d' : 'collage';
    return {
      templateId, family, similarity: cosine(vector, v), shape,
      reason: surface + '、' + detail + '，' + hex(accent) + (sat(accent) > .45 ? ' 撞色' : ' 灰阶过渡') + '，与《' + title + '》的' +
        (shape === skeleton ? '构图及色调' : '色彩和纹理') + '相近'
    };
  }).sort((a, b) => b.similarity - a.similarity).slice(0, 3).map(({ shape, ...match }) => match);
  const primitives = new Set<LayerKind>([styleBlueprint(topMatches[0]!.templateId).motif, 'accent-plate', 'particle-flock']);
  if (gridLineScore > .22) primitives.add('grid-mesh');
  if (halftoneScore > .25) primitives.add('halftone-field');
  if (glitchRowVariance > .25) primitives.add('glitch-bands');
  const neutral = (c: RGB) => Math.max(...c) - Math.min(...c) < 26;
  const difference = neutral(bg) && neutral(alt) && Math.abs(light(bg) - light(alt)) > 108;
  const aspectHint = (['3:4', '16:9', '1:1', '9:16'] as const).map((name, i) => ({
    name, error: Math.abs(Math.log((width / height) / [.75, 16 / 9, 1, 9 / 16][i]!))
  })).sort((a, b) => a.error - b.error)[0]!.name;
  return {
    schemaVersion: '3.7.2', dnaId: 'dna_' + digest.slice(0, 24), sourceSha256: digest, sourceDimensions: { width, height, aspectHint },
    palette: {
      dominantBackdrop: hex(bg), secondaryBackdrop: hex(alt), primaryAccent: hex(accent), secondaryAccent: hex(second),
      ink, polarity, contrastRatio: round(Math.max(black, white)), saturationScore
    },
    composition, texture, synthesis: {
      topMatches, recommendedPrimitives: [...primitives],
      recommendedBlendMode: difference ? 'difference' : light(bg) < 100 && sat(accent) > .55 ? 'screen' : 'normal'
    }
  };
}

export async function analyzeReferenceStylePng(dataUri: string) {
  const prefix = 'data:image/png;base64,';
  if (!dataUri.startsWith(prefix) || dataUri.length > 70_000_000) throw Error('INVALID_IMAGE');
  let bytes: Uint8Array<ArrayBuffer>;
  try { bytes = Uint8Array.from(atob(dataUri.slice(prefix.length)), c => c.charCodeAt(0)); }
  catch { throw Error('INVALID_IMAGE'); }
  const { width, height, data } = await decodePng(new Blob([bytes], { type: 'image/png' }));
  return analyzeReferenceStyle(width, height, data, sha256Hex(bytes));
}
