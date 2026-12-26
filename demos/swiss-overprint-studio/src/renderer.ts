import { DEFAULT_AI_POLISH, getExportDimensions } from './types.js';
import type {
  BackdropKeyConfig, BoundaryZone, ConstructionLine, CropFrame, DraggableTarget,
  InkRole, PhotoClipConfig, OverprintShape, PosterDocument, PosterPalette, TitleSpec,
} from './types.js';

export interface RenderOptions {
  width: number;
  height: number;
  aiArtworkImage?: Source | null;
  showGuides?: boolean;
  selectedTarget?: DraggableTarget | null;
  compareSplit?: number | null;
  pixelRatio?: number;
}

export interface PixelSurface {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

type Source = CanvasImageSource & { width: number; height: number };
type Context = CanvasRenderingContext2D;
type Bounds = { x0: number; y0: number; x1: number; y1: number };
type Point = { x: number; y: number };
type RGB = [number, number, number];
const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const W = 1000;
function plateHeight(doc: PosterDocument) {
  return doc.aiPolish?.aspectId === '3:4' ? W * 4 / 3 : W * 1.5;
}

function clamp(x: number, lo = 0, hi = 1) {
  return x < lo ? lo : x > hi ? hi : x;
}

function hexToRgbTuple(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

function resolveColor(palette: PosterPalette, role: InkRole, customHex?: string) {
  return customHex ?? palette[role];
}

function luma(r: number, g: number, b: number) {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function smooth(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function pixels(box: Bounds, width: number, height: number, pad = 0): Bounds {
  return {
    x0: clamp(Math.floor(box.x0) - pad, 0, width),
    y0: clamp(Math.floor(box.y0) - pad, 0, height),
    x1: clamp(Math.ceil(box.x1) + pad, 0, width),
    y1: clamp(Math.ceil(box.y1) + pad, 0, height),
  };
}

// Both masks use source stride and half-open pixel bounds. Read a one-pixel
// halo so moving a crop edge across a twig never changes its classification.
function filterMask(raw: Float32Array, w: number, h: number, box: Bounds,
                    invert: boolean, backdrop: boolean) {
  const out = new Float32Array(raw.length);
  for (let y = box.y0; y < box.y1; y++) {
    const top = y > 0 ? -w : 0;
    const bottom = y + 1 < h ? w : 0;
    for (let x = box.x0, i = y * w + x; x < box.x1; x++, i++) {
      const left = x > 0 ? i - 1 : i;
      const right = x + 1 < w ? i + 1 : i;
      const center = raw[i]!;
      const sum = raw[left + top]! + raw[i + top]! + raw[right + top]!
        + raw[left]! + raw[right]!
        + raw[left + bottom]! + raw[i + bottom]! + raw[right + bottom]!;
      // The box pass is deliberately weak. A median would eat thin branches:
      // discard only isolated extrema, keeping even diagonal neighbours.
      let m: number;
      if (backdrop) m = center * 0.7 + (center + sum) / 30;
      else if (sum < 0.35) m = Math.min(center, sum / 8);
      else if (sum > 7.65) m = Math.max(center, sum / 8);
      else m = center * 0.84 + sum * 0.02;
      out[i] = invert ? 1 - m : m;
    }
  }
  return out;
}

export function computeBackdropMask(rgba: Uint8ClampedArray, width: number, height: number,
                                    key: BackdropKeyConfig, bounds: Bounds): Float32Array {
  const raw = new Float32Array(width * height);
  const box = pixels(bounds, width, height);
  const { x0, y0, x1, y1 } = pixels(box, width, height, 1);
  const [r, g, b] = hexToRgbTuple(key.targetHex);
  const soft = key.softness;
  const targetY = luma(r, g, b);
  const targetCb = (b / 255 - targetY) / 1.8556;
  const targetCr = (r / 255 - targetY) / 1.5748;
  for (let y = y0; y < y1; y++) {
    for (let x = x0, i = y * width + x; x < x1; x++, i++) {
      const j = i * 4;
      const dr = rgba[j]! - r, dg = rgba[j + 1]! - g, db = rgba[j + 2]! - b;
      const dy = luma(dr, dg, db);
      const cb = (db / 255 - dy) / 1.8556;
      const cr = (dr / 255 - dy) / 1.5748;
      // Give chromatic deviations extra weight: bright golden roofs can
      // have exactly the same luma as the sky.
      // Distinguish sunlit warm stone from pale cool clouds. The chroma
      // dot product tends to zero for neutral targets (no arbitrary hue).
      const opposition = -((targetCb + cb) * targetCb + (targetCr + cr) * targetCr);
      const distance = Math.min(1, Math.sqrt(dy * dy + 2.25 * (cb * cb + cr * cr))
        + 0.39 * smooth(0, 0.001, opposition));
      const lum = dy + targetY;
      raw[i] = (1 - smooth(key.tolerance, key.tolerance + soft, distance))
        * smooth(key.minLuminance - soft, key.minLuminance, lum);
    }
  }
  return filterMask(raw, width, height, box, key.invert, true);
}

function colorScorer(hex: string) {
  const [red, green, blue] = hexToRgbTuple(hex);
  const targetL = luma(red, green, blue);
  const u = red - green, v = blue - green;
  const length = Math.hypot(u, v);
  const peak = Math.max(red, green, blue);
  const targetChroma = (peak - Math.min(red, green, blue)) / 255;
  const saturation = targetChroma * 255 / (peak || 1);
  return (r: number, g: number, b: number, lum: number, chroma: number) => {
    const dl = Math.abs(lum - targetL);
    const dc = Math.abs(chroma - targetChroma);
    if (targetChroma < 0.08) return clamp(1 - 2.6 * dl - 2 * dc);
    const a = r - g, bAxis = b - g;
    const cos = (a * u + bAxis * v) / (length * Math.sqrt(a * a + bAxis * bAxis) || 1);
    const hue = smooth(0.82, 0.995, cos);
    const sat = chroma * 255 / (Math.max(r, g, b) || 1);
    const vivid = smooth(saturation * 0.45, saturation * 0.9, sat)
      * smooth(0, targetChroma * 0.55, chroma);
    return hue * vivid * clamp(1 - 0.8 * dc - 1.25 * dl);
  };
}

export function computeBoundaryMask(rgba: Uint8ClampedArray, width: number, height: number,
                                    zone: BoundaryZone, bounds: Bounds): Float32Array {
  const box = pixels(bounds, width, height);
  const { x0, y0, x1, y1 } = pixels(box, width, height, 1);
  const raw = new Float32Array(width * height);
  const colorScore = colorScorer(zone.targetHex);
  const feather = 0.012 + 0.22 * (1 - zone.crispness);
  const lo = zone.threshold - feather, hi = zone.threshold + feather;
  for (let y = y0; y < y1; y++) {
    for (let x = x0, i = width * y + x; x < x1; x++, i++) {
      const j = i * 4;
      const r = rgba[j]!, g = rgba[j + 1]!, b = rgba[j + 2]!;
      const lum = luma(r, g, b);
      let score: number;
      if (zone.targetMode === 'dark-silhouette') score = 1 - lum;
      else if (zone.targetMode === 'bright-highlight') score = lum;
      else {
        const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
        score = zone.targetMode === 'high-chroma'
          ? chroma * (1 - Math.abs(lum - 0.52))
          : colorScore(r, g, b, lum, chroma);
      }
      raw[i] = smooth(lo, hi, score);
    }
  }
  return filterMask(raw, width, height, box, zone.invert, false);
}


// Keep the graph in width-based units, including radii, tracking and strokes.
// One contour serves both Canvas clipping and pointer tests. With 512 samples
// per turn, the chord error at a 1500 px radius is below 0.03 px.
export function buildPhotoClipPath(clip: PhotoClipConfig | undefined, width: number, height: number,
                                   crop?: CropFrame): Point[] {
  const inset = clip && clip.kind !== 'none' ? clip.inset * width : 0;
  const x = Math.max(inset, (crop?.marginLeft ?? 0) * width);
  const y = Math.max(inset, (crop?.marginTop ?? 0) * height);
  const w = width - x - Math.max(inset, (crop?.marginRight ?? 0) * width);
  const h = height - y - Math.max(inset, (crop?.marginBottom ?? 0) * height);
  const points: Point[] = [];
  function point(u: number, v: number) {
    points.push({ x: x + (clip?.flipX ? 1 - u : u) * w, y: y + v * h });
  }
  function ellipse(cy: number, rx: number, ry: number, start: number, end: number) {
    const steps = Math.ceil((end - start) * 512 / TAU);
    for (let i = 0; i <= steps; i++) {
      const angle = start + (end - start) * i / steps;
      point(.5 + rx * Math.cos(angle), cy + ry * Math.sin(angle));
    }
  }
  const cut = clip?.cutStrength ?? 0;
  switch (clip?.kind) {
    case 'arch-portal': {
      const rise = .2 + .32 * cut;
      ellipse(rise, .5, rise, Math.PI, TAU);
      point(1, 1); point(0, 1);
      break;
    }
    case 'twin-disc': {
      // Join at the two exact intersections, without punching out the overlap.
      const ry = .36 - .07 * cut;
      const angle = Math.asin((.5 - ry) / ry);
      ellipse(ry, .5, ry, Math.PI - angle, TAU + angle);
      ellipse(1 - ry, .5, ry, -angle, Math.PI + angle);
      break;
    }
    case 'diagonal-split': {
      const slope = .08 + .18 * cut;
      point(0, 0); point(.43, 0); point(1, slope);
      point(1, 1); point(.57, 1); point(0, 1 - slope);
      break;
    }
    case 'step-frame': {
      const dx = (.28 + .33 * cut) / 3, dy = (.16 + .23 * cut) / 3;
      point(0, 0);
      for (let i = 0; i < 3; i++) {
        point(1 - (3 - i) * dx, i * dy);
        point(1 - (3 - i) * dx, (i + 1) * dy);
      }
      point(1, 3 * dy); point(1, 1); point(0, 1);
      break;
    }
    case 'medallion-oval':
      ellipse(.5, .5 - .01 * cut, .5, 0, TAU);
      break;
    default:
      point(0, 0); point(1, 0); point(1, 1); point(0, 1);
  }
  return points;
}

type Arc = { center: Point; r: number; start: number; sweep: number };
type Outline = { points: Point[] } | Arc;

function sweep(start: number, end: number) {
  const angle = (end - start) * DEG;
  return Math.abs(angle) >= TAU ? TAU : (angle + TAU) % TAU;
}

function onArc(arc: Arc, angle: number): Point {
  return { x: arc.center.x + arc.r * Math.cos(angle), y: arc.center.y + arc.r * Math.sin(angle) };
}

function withinArc(arc: Arc, angle: number) {
  return ((angle - arc.start) % TAU + TAU) % TAU <= arc.sweep + 1e-9;
}

function pointBounds(points: Point[]): Bounds {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

function outlineBounds(shape: Outline, includeCenter = true): Bounds {
  if ('points' in shape) return pointBounds(shape.points);
  const points = [onArc(shape, shape.start), onArc(shape, shape.start + shape.sweep)];
  if (includeCenter) points.push(shape.center);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    if (withinArc(shape, a)) points.push(onArc(shape, a));
  }
  return pointBounds(points);
}

function outline(s: OverprintShape | BoundaryZone, H: number): Outline {
  const kind = 'kind' in s ? s.kind : s.shape;
  const angle = 'rotationDeg' in s ? s.rotationDeg * DEG : 0;
  const x = W * s.x, y = H * s.y, w = W * s.w, h = H * s.h;
  if (kind === 'circle' || kind === 'semicircle' || kind === 'sector') {
    const start = 'startAngleDeg' in s ? s.startAngleDeg : 0;
    const end = 'endAngleDeg' in s ? s.endAngleDeg : 360;
    return { center: { x, y }, r: s.r * W, start: angle + start * DEG,
      sweep: kind === 'circle' ? TAU : kind === 'semicircle' ? Math.PI : sweep(start, end) };
  }
  let points: Point[];
  if (kind === 'polygon' && s.points) {
    points = s.points.map(p => ({ x: p.x * W, y: p.y * H }));
  } else if (kind === 'step-corner' && 'kind' in s) {
    const n = clamp(Math.round(s.steps ?? 3), 2, 5);
    const corner = s.corner ?? 'tl';
    const step = (u: number, v: number) => ({
      x: x + w * (corner.endsWith('r') ? 1 - u / n : u / n),
      y: y + h * (corner.startsWith('b') ? 1 - v / n : v / n),
    });
    points = [step(0, 0), step(n, 0)];
    for (let i = 1; i <= n; i++) points.push(step(n - i + 1, i), step(n - i, i));
  } else {
    points = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
  }
  if (!angle) return { points };
  const box = pointBounds(points);
  const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return { points: points.map(p => ({
    x: cx + (p.x - cx) * cos - (p.y - cy) * sin,
    y: cy + (p.x - cx) * sin + (p.y - cy) * cos,
  })) };
}

function trace(ctx: Context, path: Outline) {
  ctx.beginPath();
  if ('points' in path) {
    for (const p of path.points) ctx.lineTo(p.x, p.y);
  } else {
    const { center, r, start, sweep } = path;
    if (sweep < TAU) ctx.moveTo(center.x, center.y);
    ctx.arc(center.x, center.y, r, start, start + sweep);
  }
  ctx.closePath();
}

function segmentDistance(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

function contains(shape: Outline, p: Point) {
  if (!('points' in shape)) {
    const dx = p.x - shape.center.x, dy = p.y - shape.center.y;
    return Math.hypot(dx, dy) <= shape.r && ((!dx && !dy) || withinArc(shape, Math.atan2(dy, dx)));
  }
  const { points } = shape;
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i]!, b = points[j]!;
    if (segmentDistance(p, a, b) < 1e-7) return true;
    if ((a.y > p.y) !== (b.y > p.y) && p.x < a.x + (b.x - a.x) * (p.y - a.y) / (b.y - a.y)) {
      inside = !inside;
    }
  }
  return inside;
}

function lineGeometry(line: ConstructionLine, H: number) {
  const a = { x: line.x1 * W, y: line.y1 * H };
  const b = { x: line.x2 * W, y: line.y2 * H };
  const segments: [Point, Point][] = [];
  const dots: Point[] = [];
  let arc: Arc | undefined;
  if (line.kind === 'accent-dot') dots.push(a);
  else if (line.kind === 'arc') {
    arc = { center: a, r: line.r * W, start: line.startAngleDeg * DEG,
      sweep: sweep(line.startAngleDeg, line.endAngleDeg) };
    if (line.endDots) dots.push(onArc(arc, arc.start), onArc(arc, arc.start + arc.sweep));
  } else {
    if (line.kind === 'vertical') b.x = a.x;
    if (line.kind === 'horizontal') b.y = a.y;
    if (line.kind === 'radial-bundle') {
      const axis = Math.atan2(b.y - a.y, b.x - a.x);
      const length = Math.hypot(b.y - a.y, b.x - a.x);
      for (let i = 0; i < line.rayCount; i++) {
        const theta = axis + (i - (line.rayCount - 1) / 2) * 6 * DEG;
        segments.push([a, { x: a.x + length * Math.cos(theta), y: a.y + length * Math.sin(theta) }]);
      }
    } else segments.push([a, b]);
    if (line.endDots) dots.push(a, ...segments.map(segment => segment[1]));
  }
  const bounds = arc ? outlineBounds(arc, false) : pointBounds([...segments.flat(), ...dots]);
  const radius = line.dotRadius * W;
  const pad = dots.length ? radius : line.widthPx / 2;
  return { arc, segments, dots, radius, bounds: {
    x0: bounds.x0 - pad, x1: bounds.x1 + pad, y0: bounds.y0 - pad, y1: bounds.y1 + pad,
  } };
}

function drawLine(ctx: Context, line: ConstructionLine, palette: PosterPalette, H: number) {
  const { arc, segments, dots, radius } = lineGeometry(line, H);
  ctx.save();
  ctx.lineWidth = line.widthPx;
  ctx.globalAlpha = line.opacity;
  ctx.fillStyle = ctx.strokeStyle = palette[line.colorRole];
  if (line.dashed) ctx.setLineDash([6, 5]);
  ctx.beginPath();
  if (arc) ctx.arc(arc.center.x, arc.center.y, arc.r, arc.start, arc.start + arc.sweep);
  for (const [a, b] of segments) {
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();
  ctx.beginPath();
  for (const p of dots) {
    ctx.moveTo(p.x + radius, p.y);
    ctx.arc(p.x, p.y, radius, 0, TAU);
  }
  ctx.fill();
  ctx.restore();
}

function hitsLine(line: ConstructionLine, p: Point, H: number) {
  const { arc, segments, dots, radius } = lineGeometry(line, H);
  const slop = 7 + line.widthPx / 2;
  if (dots.some(d => Math.hypot(p.x - d.x, p.y - d.y) <= radius + 3)) return true;
  if (!arc) return segments.some(([a, b]) => segmentDistance(p, a, b) <= slop);
  const dx = p.x - arc.center.x, dy = p.y - arc.center.y;
  return Math.abs(Math.hypot(dx, dy) - arc.r) <= slop && withinArc(arc, Math.atan2(dy, dx));
}

function context(canvas: HTMLCanvasElement, read = false) {
  const ctx = canvas.getContext('2d', { willReadFrequently: read });
  if (!ctx) throw new Error('[CANVAS_2D_UNAVAILABLE]');
  return ctx;
}

function buffer(width: number, height: number, read = false) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return context(canvas, read);
}

function drawPhoto(ctx: Context, source: Source, crop: CropFrame, paper: string, H: number) {
  const x = crop.marginLeft * W, y = crop.marginTop * H;
  const w = W * (1 - crop.marginLeft - crop.marginRight);
  const h = H * (1 - crop.marginTop - crop.marginBottom);
  const sw = 'naturalWidth' in source ? source.naturalWidth : source.width;
  const sh = 'naturalHeight' in source ? source.naturalHeight : source.height;
  if (!sw || !sh) throw new Error('[IMG_DECODE_FAILED]');
  const scale = Math.max(w / sw, h / sh) * crop.scale;
  const dw = sw * scale, dh = sh * scale;
  ctx.save();
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, x + (w - dw) * (0.5 - crop.offsetX), y + (h - dh) * (0.5 - crop.offsetY), dw, dh);
  ctx.restore();
}

export function samplePosterSourceHex(sourceImage: Source, doc: PosterDocument, normX: number,
                                      normY: number, sampleSize = 1): string {
  const H = plateHeight(doc);
  const size = clamp(Math.round(sampleSize), 1, 101);
  const ctx = buffer(size, size, true);
  const x = clamp(Math.floor(normX * W) - Math.floor(size / 2), 0, W - size);
  const y = clamp(Math.floor(normY * H) - Math.floor(size / 2), 0, H - size);
  ctx.translate(-x, -y);
  drawPhoto(ctx, sourceImage, doc.crop, doc.palette.paper, H);
  const { data } = ctx.getImageData(0, 0, size, size);
  return '#' + [0, 1, 2].map(channel => {
    let sum = 0;
    for (let i = channel; i < data.length; i += 4) sum += data[i]!;
    return Math.round(sum / (size * size)).toString(16).padStart(2, '0');
  }).join('').toUpperCase();
}

// A gentle channel-neutral S curve preserves hue and lifts the toe. No blur,
// neighbourhood resampling or tint on the source used for colour selection.
function filmCurve(surface: PixelSurface, strength: number, crispness: number) {
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    lut[i] = i + strength * (6 - 10 * t + (smooth(0, 1, t) - t) * (58 + 65 * crispness));
  }
  const { data } = surface;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = lut[data[i]!]!;
    data[i + 1] = lut[data[i + 1]!]!;
    data[i + 2] = lut[data[i + 2]!]!;
  }
}

interface Photo {
  raw: Context;
  toned: HTMLCanvasElement;
  frame: Bounds;
  scale: number;
}

let lastPhoto: { source: Source; key: string; photo: Photo } | undefined;

function photoPlate(source: Source, doc: PosterDocument, width: number, height: number): Photo {
  const { crop, palette, paper } = doc;
  const immutable = 'naturalWidth' in source || (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap);
  const key = JSON.stringify([width, height, crop, palette.paper, paper.photoFilmTone,
    paper.edgeCrispness, 'currentSrc' in source ? source.currentSrc : '']);
  if (immutable && lastPhoto?.source === source && lastPhoto.key === key) return lastPhoto.photo;
  const raw = buffer(width, height, true);
  const scale = width / W;
  raw.scale(scale, scale);
  drawPhoto(raw, source, crop, palette.paper, height / scale);
  const frame = {
    x0: Math.round(crop.marginLeft * width), y0: Math.round(crop.marginTop * height),
    x1: Math.round((1 - crop.marginRight) * width), y1: Math.round((1 - crop.marginBottom) * height),
  };
  let toned = raw.canvas;
  if (paper.photoFilmTone > 0) {
    const copy = buffer(width, height);
    copy.fillStyle = palette.paper;
    copy.fillRect(0, 0, width, height);
    const data = raw.getImageData(frame.x0, frame.y0, frame.x1 - frame.x0, frame.y1 - frame.y0);
    filmCurve(data, paper.photoFilmTone, paper.edgeCrispness);
    copy.putImageData(data, frame.x0, frame.y0);
    toned = copy.canvas;
  }
  const photo = { raw, toned, scale, frame };
  if (immutable && width <= 1200) lastPhoto = { source, key, photo };
  return photo;
}

// Only transfer pixels in the visible part of a keyed shape, plus the halo.
// All readbacks and putImageData calls are in device pixels, never CSS units.
function region(photo: Photo, shape: Outline, pad = 1) {
  const { raw, frame, scale } = photo;
  const box = outlineBounds(shape);
  const x = Math.max(frame.x0, Math.floor(box.x0 * scale) - pad);
  const y = Math.max(frame.y0, Math.floor(box.y0 * scale) - pad);
  const w = Math.min(frame.x1, Math.ceil(box.x1 * scale) + pad) - x;
  const h = Math.min(frame.y1, Math.ceil(box.y1 * scale) + pad) - y;
  if (w <= 0 || h <= 0) return null;
  const data = raw.getImageData(x, y, w, h);
  return { x, y, w, h, data, bounds: { x0: 0, y0: 0, x1: w, y1: h } };
}

type Region = NonNullable<ReturnType<typeof region>>;

function printPixels(ctx: Context, area: Region, image: ImageData) {
  const plate = buffer(area.w, area.h);
  plate.putImageData(image, 0, 0);
  ctx.save();
  ctx.resetTransform();
  ctx.drawImage(plate.canvas, area.x, area.y);
  ctx.restore();
}

function drawShape(ctx: Context, s: OverprintShape, photo: Photo, palette: PosterPalette) {
  const path = outline(s, photo.raw.canvas.height / photo.scale);
  ctx.save();
  trace(ctx, path);
  ctx.globalAlpha = s.opacity;
  if (s.layer === 'paper-cutout') {
    ctx.fillStyle = palette.paper;
    ctx.fill('evenodd');
    ctx.restore();
    return;
  }
  const color = resolveColor(palette, s.inkRole, s.customHex);
  ctx.globalCompositeOperation = s.blendMode === 'normal' ? 'source-over' : s.blendMode;
  // Normal ink retains a small photographic component even at full density.
  ctx.globalAlpha *= s.blendMode === 'normal' ? 0.97 - 0.23 * s.textureBleed : 1 - (s.blendMode === 'multiply' ? 0.38 : 0.12) * s.textureBleed;
  if (s.layer === 'behind' && s.backdropKey?.enabled) {
    const area = region(photo, path);
    if (area) {
      const { data: image, w, h, bounds } = area;
      const mask = computeBackdropMask(image.data, w, h, s.backdropKey, bounds);
      const [r, g, b] = hexToRgbTuple(color);
      for (let i = 0, j = 0; i < mask.length; i++, j += 4) {
        image.data[j] = r;
        image.data[j + 1] = g;
        image.data[j + 2] = b;
        image.data[j + 3] = 255 * mask[i]!;
      }
      ctx.clip('evenodd');
      printPixels(ctx, area, image);
    }
  } else {
    ctx.fillStyle = color;
    ctx.fill('evenodd');
    if (s.blendMode === 'multiply' && s.textureBleed > 0) {
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = s.opacity * s.textureBleed * 0.20;
      ctx.fillStyle = palette.paper;
      ctx.fill('evenodd');
    }
  }
  ctx.restore();
}

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeTextures() {
  const random = mulberry32(0x53776973);
  const paper = buffer(256, 256), ink = buffer(256, 256);
  const noise = new Float32Array(256 * 256);
  const specks = paper.createImageData(256, 256);
  const grain = ink.createImageData(256, 256);
  for (let i = 0; i < noise.length; i++) {
    const n = random() - 0.5;
    noise[i] = n;
    const value = 128 + 154 * n;
    const j = i * 4;
    grain.data[j] = grain.data[j + 1] = grain.data[j + 2] = value;
    grain.data[j + 3] = 255;
    specks.data[j] = 127;
    specks.data[j + 1] = 100;
    specks.data[j + 2] = 75;
    specks.data[j + 3] = random() < 0.032 ? random() * 34 : random() * 6;
  }
  paper.putImageData(specks, 0, 0);
  ink.putImageData(grain, 0, 0);
  paper.lineCap = 'round';
  for (let i = 0; i < 1750; i++) {
    const x = random() * 256, y = random() * 256;
    const angle = random() * TAU, length = 1 + random() ** 2 * 10;
    const dx = Math.cos(angle) * length, dy = Math.sin(angle) * length;
    const curl = random() * 1.8 - 0.9;
    paper.strokeStyle = random() < 0.5 ? '#99785a' : '#af9679';
    paper.globalAlpha = 0.04 + random() * 0.18;
    paper.lineWidth = 0.32 + random() * 0.72;
    // Wrap crossings onto the opposite edges, including diagonal corners.
    paper.beginPath();
    for (const u of [x - 256, x, x + 256]) {
      for (const v of [y - 256, y, y + 256]) {
        if (u < -13 || u > 269 || v < -13 || v > 269) continue;
        paper.moveTo(u, v);
        paper.quadraticCurveTo(u + dx / 2 + curl, v + dy / 2 - curl, u + dx, v + dy);
      }
    }
    paper.stroke();
  }
  return { paper: paper.canvas, ink: ink.canvas, noise };
}

let tiles: ReturnType<typeof makeTextures> | undefined;

function textures() {
  return tiles ??= makeTextures();
}

function drawPaper(ctx: Context, H: number, fiberStrength: number, inkGrain: number) {
  if (!fiberStrength && !inkGrain) return;
  const { paper, ink } = textures();
  ctx.save();
  if (fiberStrength) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = fiberStrength;
    ctx.fillStyle = ctx.createPattern(paper, 'repeat')!;
    ctx.fillRect(0, 0, W, H);
  }
  if (inkGrain) {
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = inkGrain * 0.23;
    ctx.fillStyle = ctx.createPattern(ink, 'repeat')!;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

let measureContext: Context | undefined;

function titleLayout(spec: TitleSpec, H: number) {
  const size = spec.fontSizeNorm * W;
  const font = (spec.fontWeight ?? 400) + ' ' + size + 'px "' + spec.fontFamily + '", sans-serif';
  const tracking = spec.trackingEm * size;
  const ctx = typeof document === 'undefined' ? undefined : (measureContext ??= buffer(1, 1));
  if (ctx) ctx.font = font;
  const cap = ctx?.measureText('H').actualBoundingBoxAscent || size * 0.72;
  const text = spec.uppercase ? spec.text.toUpperCase() : spec.text;
  const rows = text.split('\n').map((row, index) => {
    let advance = 0;
    const glyphs = Array.from(row, char => {
      const offset = advance;
      // Headless hit tests have no font engine. Browser drawing and pointer
      // events both use the same measured glyph advances at the base size.
      advance += (ctx ? ctx.measureText(char).width : size * (char === ' ' ? 0.3 : 0.63)) + tracking;
      return { char, offset };
    });
    const width = Math.max(0, advance - tracking);
    const x = spec.x * W - width * (spec.align === 'left' ? 0 : spec.align === 'right' ? 1 : 0.5);
    const y = spec.y * H + size * spec.lineHeight * index;
    return { x, y, width, glyphs };
  });
  const x0 = Math.min(...rows.map(row => row.x));
  const x1 = Math.max(...rows.map(row => row.x + row.width));
  const y0 = spec.y * H - cap;
  const y1 = rows[rows.length - 1]!.y;
  const blockX = x0 - cap - size * 0.26;
  const bounds = { x0: spec.ruleStyle === 'accent-block' ? blockX : x0, x1, y0, y1: y1 + size * 0.15 };
  return { rows, font, size, cap, x0, x1, y0, y1, blockX, bounds };
}

function drawTitle(ctx: Context, doc: PosterDocument, spec: TitleSpec, H: number) {
  const { rows, font, size, cap, x0, x1, y0, y1, blockX } = titleLayout(spec, H);
  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = doc.palette[spec.colorRole];
  for (const row of rows) {
    for (const glyph of row.glyphs) ctx.fillText(glyph.char, row.x + glyph.offset, row.y);
  }
  ctx.fillStyle = doc.palette[spec.ruleInkRole];
  if (spec.ruleStyle === 'accent-block') ctx.fillRect(blockX, y0, cap, cap);
  if (spec.ruleStyle === 'underline') ctx.fillRect(x0, y1 + size * 0.2, x1 - x0, 1.2);
  if (spec.ruleStyle === 'flank-lines') {
    const gap = size * 0.42;
    const left = W * Math.max(0.035, doc.crop.marginLeft);
    const right = W * (1 - Math.max(0.035, doc.crop.marginRight));
    const y = (y0 + y1) / 2;
    if (left < x0 - gap) ctx.fillRect(left, y, x0 - gap - left, 1);
    if (right > x1 + gap) ctx.fillRect(x1 + gap, y, right - x1 - gap, 1);
  }
  ctx.restore();
}

function hitsTitle(spec: TitleSpec, p: Point, H: number) {
  const { rows, cap, size, blockX, y0 } = titleLayout(spec, H);
  if (spec.ruleStyle === 'accent-block' && p.x >= blockX && p.x <= blockX + cap
      && p.y >= y0 && p.y <= y0 + cap) return true;
  return rows.some(row => p.x >= row.x - 4 && p.x <= row.x + row.width + 4
    && p.y >= row.y - cap - 4 && p.y <= row.y + size * 0.2 + 4);
}

export function hitTestPosterElement(doc: PosterDocument, normX: number, normY: number,
                                     hasArtwork = doc.studioMode === 'ai-studio'): DraggableTarget | null {
  if (normX < 0 || normX > 1 || normY < 0 || normY > 1) return null;
  const H = plateHeight(doc);
  const p = { x: normX * W, y: normY * H };
  const ai = hasArtwork && doc.studioMode !== 'local-collage';
  const title = ai ? polishedTitle(doc, H) : doc.title;
  if (title.enabled && hitsTitle(title, p, H)) return { kind: 'title' };
  if (ai && !doc.aiPolish?.hairlinesOverlayEnabled) return null;
  for (let i = doc.lines.length - 1; i >= 0; i--) {
    const line = doc.lines[i]!;
    if (line.enabled && hitsLine(line, p, H)) return { kind: 'line', id: line.id };
  }
  if (ai) return null;
  if (doc.photoClip && !contains({ points: buildPhotoClipPath(doc.photoClip, W, H, doc.crop) }, p)) return null;
  // Reverse paint order. Boundary selection is geometric even on gaps in
  // the extracted mask, so the user can drag a sparse silhouette.
  for (const layer of ['paper-cutout', 'boundary', 'overprint', 'behind'] as const) {
    if (layer === 'boundary') {
      for (let i = doc.boundaryZones.length - 1; i >= 0; i--) {
        const zone = doc.boundaryZones[i]!;
        if (zone.enabled && contains(outline(zone, H), p)) return { kind: 'boundary', id: zone.id };
      }
    } else {
      for (let i = doc.shapes.length - 1; i >= 0; i--) {
        const s = doc.shapes[i]!;
        if (s.enabled && s.layer === layer && contains(outline(s, H), p)) return { kind: 'shape', id: s.id };
      }
    }
  }
  return null;
}

function selectedBounds(doc: PosterDocument, target: DraggableTarget, H: number) {
  if (target.kind === 'title') return doc.title.enabled ? titleLayout(doc.title, H).bounds : null;
  if (target.kind === 'line') {
    const line = doc.lines.find(l => l.enabled && l.id === target.id);
    return line ? lineGeometry(line, H).bounds : null;
  }
  const shape = target.kind === 'boundary'
    ? doc.boundaryZones.find(z => z.enabled && z.id === target.id)
    : doc.shapes.find(s => s.enabled && s.id === target.id);
  return shape ? outlineBounds(outline(shape, H)) : null;
}

function drawGuides(ctx: Context, doc: PosterDocument, target: DraggableTarget, H: number) {
  const box = selectedBounds(doc, target, H);
  if (!box) return;
  ctx.save();
  const x = Math.max(2, box.x0 - 5), y = Math.max(2, box.y0 - 5);
  const w = Math.min(W - 2, box.x1 + 5) - x, h = Math.min(H - 2, box.y1 + 5) - y;
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#fffdf2';
  ctx.strokeRect(x, y, w, h);
  ctx.lineDashOffset = 7;
  ctx.strokeStyle = '#202020';
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

function drawCurtain(ctx: Context, split: number, H: number, drawOriginal: () => void) {
  const x = W * clamp(split);
  if (x <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, x, H);
  ctx.clip();
  drawOriginal();
  ctx.restore();
  if (x >= W) return;
  ctx.save();
  ctx.fillStyle = '#fffdf2';
  ctx.fillRect(x - 0.75, 0, 1.5, H);
  ctx.font = '400 17px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  for (const [cx, label] of [[x - 75, 'ORIGINAL'], [x + 75, 'POSTER']] as const) {
    if (cx < 63 || cx > W - 63) continue;
    ctx.fillStyle = 'rgba(26,25,23,0.76)';
    ctx.fillRect(cx - 63, 24, 126, 36);
    ctx.fillStyle = '#fffdf2';
    ctx.fillText(label, cx, 48);
  }
  ctx.restore();
}

function drawCollage(ctx: Context, doc: PosterDocument, photo: Photo, H: number) {
  ctx.save();
  trace(ctx, { points: buildPhotoClipPath(doc.photoClip, W, H, doc.crop) });
  ctx.clip();
  ctx.drawImage(photo.toned, 0, 0, W, H);
  function layer(name: OverprintShape['layer']) {
    for (const shape of doc.shapes) {
      if (shape.enabled && shape.layer === name) drawShape(ctx, shape, photo, doc.palette);
    }
  }
  layer('behind');
  layer('overprint');
  for (const zone of doc.boundaryZones) {
    if (zone.enabled) drawZone(ctx, zone, photo, doc.palette, doc.paper.inkGrain);
  }
  layer('paper-cutout');
  ctx.restore();
  for (const line of doc.lines) if (line.enabled) drawLine(ctx, line, doc.palette, H);
  drawPaper(ctx, H, doc.paper.fiberStrength, doc.paper.inkGrain);
  if (doc.title.enabled) drawTitle(ctx, doc, doc.title, H);
}

function polishedTitle(doc: PosterDocument, H: number): TitleSpec {
  const { footerCoverHeight: footer, titleOverlayEnabled } = doc.aiPolish ?? DEFAULT_AI_POLISH;
  const title = doc.title;
  const enabled = titleOverlayEnabled || (footer > 0 && title.enabled);
  if (!footer || title.anchorPreset === 'custom') return { ...title, enabled };
  // Centre the cap-height block on the replacement strip, respecting a dragged baseline.
  const leading = title.text.includes('\n') ? title.lineHeight : 0;
  const size = Math.min(title.fontSizeNorm, footer * H / W / (1.4 + leading));
  return { ...title, enabled, fontSizeNorm: size,
    y: 1 - footer / 2 + (.72 - leading) * size * W / (2 * H) };
}

function drawArtwork(ctx: Context, doc: PosterDocument, artwork: Source, frame: CropFrame, H: number) {
  const { footerCoverHeight, hairlinesOverlayEnabled, extraPaperGrain } = doc.aiPolish ?? DEFAULT_AI_POLISH;
  drawPhoto(ctx, artwork, frame, doc.palette.paper, H);
  if (footerCoverHeight) {
    const y = H * (1 - footerCoverHeight);
    ctx.fillStyle = doc.palette.paper;
    ctx.fillRect(0, y, W, H - y);
    if (hairlinesOverlayEnabled) {
      ctx.fillStyle = doc.palette.deep;
      ctx.fillRect(frame.marginLeft * W, y, W * (1 - 2 * frame.marginLeft), 1);
    }
  }
  if (hairlinesOverlayEnabled) {
    for (const line of doc.lines) if (line.enabled) drawLine(ctx, line, doc.palette, H);
  }
  drawPaper(ctx, H, extraPaperGrain, extraPaperGrain * .45);
  if (doc.title.enabled) drawTitle(ctx, doc, doc.title, H);
}

export function renderPosterToCanvas(canvas: HTMLCanvasElement, sourceImage: Source,
                                     doc: PosterDocument, options: RenderOptions): void {
  const ratio = options.pixelRatio ?? 1;
  const width = Math.round(options.width * ratio);
  const height = Math.round(options.height * ratio);
  const error = Math.min(Math.abs(options.height - options.width * 1.5),
    Math.abs(options.height - options.width * 4 / 3));
  if (![width, height].every(Number.isSafeInteger) || width < 2 || height < 2 || ratio <= 0 || error > 1) {
    throw new Error('[POSTER_SIZE_INVALID] Expected a 2:3 or 3:4 frame');
  }
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = context(canvas);
  const scale = width / W, H = height / scale;
  const artwork = doc.studioMode === 'local-collage' ? null : options.aiArtworkImage;
  ctx.save();
  try {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    let drawOriginal: () => void;
    if (artwork) {
      const m = doc.aiPolish?.frameMargin ?? 0;
      const frame = { scale: 1, offsetX: 0, offsetY: 0, marginLeft: m, marginRight: m,
        marginTop: m * W / H, marginBottom: m * W / H };
      const polished = { ...doc, title: polishedTitle(doc, H) };
      drawArtwork(ctx, polished, artwork, frame, H);
      drawOriginal = () => drawPhoto(ctx, sourceImage, frame, doc.palette.paper, H);
      const target = options.selectedTarget;
      if (options.showGuides && target && (target.kind === 'title'
          || (target.kind === 'line' && doc.aiPolish?.hairlinesOverlayEnabled))) {
        drawGuides(ctx, polished, target, H);
      }
    } else {
      const photo = photoPlate(sourceImage, doc, width, height);
      ctx.fillStyle = doc.palette.paper;
      ctx.fillRect(0, 0, W, H);
      drawCollage(ctx, doc, photo, H);
      drawOriginal = () => ctx.drawImage(photo.raw.canvas, 0, 0, W, H);
      if (options.showGuides && options.selectedTarget) drawGuides(ctx, doc, options.selectedTarget, H);
    }
    if (options.compareSplit != null) drawCurtain(ctx, options.compareSplit, H, drawOriginal);
  } finally {
    ctx.restore();
  }
}

function hasDetail(canvas: HTMLCanvasElement) {
  // A non-uniform thumbnail proves variation. Check the actual pixels if
  // downsampling could have lost tiny dots or fine hairlines.
  const thumb = buffer(32, 48, true);
  thumb.drawImage(canvas, 0, 0, 32, 48);
  function varied(ctx: Context) {
    const image = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
    const pixels = new Uint32Array(image.data.buffer);
    return pixels.some(pixel => pixel !== pixels[0]);
  }
  return varied(thumb) || varied(context(canvas));
}

export function exportPosterPngDataUrl(sourceImage: Source, doc: PosterDocument,
                                       targetWidth?: number, targetHeight?: number, aiArtworkImage?: Source | null): string {
  const dimensions = getExportDimensions(doc.aiPolish?.aspectId ?? '2:3');
  targetWidth ??= dimensions.width;
  targetHeight ??= dimensions.height;
  try {
    if (!Number.isSafeInteger(targetWidth) || !Number.isSafeInteger(targetHeight)
        || targetWidth < 2 || (targetWidth * 3 !== targetHeight * 2 && targetWidth * 4 !== targetHeight * 3)) {
      throw new Error('Expected integer 2:3 or 3:4 dimensions');
    }
    const canvas = document.createElement('canvas');
    renderPosterToCanvas(canvas, sourceImage, doc, {
      width: targetWidth, height: targetHeight, aiArtworkImage, showGuides: false, compareSplit: null,
    });
    if (canvas.width !== targetWidth || canvas.height !== targetHeight || !hasDetail(canvas)) {
      throw new Error('Invalid dimensions or uniform output');
    }
    const png = canvas.toDataURL('image/png');
    if (!png.startsWith('data:image/png;base64,iVBORw0KGgo') || png.length < 80) {
      throw new Error('Missing PNG data');
    }
    return png;
  } catch (error) {
    throw new Error('[EXPORT_PNG_FAILED] ' + (error instanceof Error ? error.message : String(error)));
  }
}

// A rank clamp between the second lowest and second highest samples removes
// isolated holes and specks. A 3x3 binomial kernel then softens both polarities.
export function smoothPrintMask(mask: Float32Array, width: number, height: number): Float32Array {
  const clean = new Float32Array(mask.length);
  const result = new Float32Array(mask.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0, i = y * width; x < width; x++, i++) {
      let lo = 1, hi = 0;
      for (let v = Math.max(0, y - 1); v <= Math.min(height - 1, y + 1); v++) {
        for (let u = Math.max(0, x - 1); u <= Math.min(width - 1, x + 1); u++) {
          const j = v * width + u;
          if (i === j) continue;
          lo = Math.min(lo, mask[j]!);
          hi = Math.max(hi, mask[j]!);
        }
      }
      clean[i] = lo > hi ? mask[i]! : clamp(mask[i]!, lo, hi);
    }
  }
  for (let y = 0; y < height; y++) {
    const above = y > 0 ? -width : 0;
    const below = y + 1 < height ? width : 0;
    for (let x = 0, i = y * width; x < width; x++, i++) {
      const l = x ? i - 1 : i, r = x + 1 < width ? i + 1 : i;
      result[i] = (clean[l + above]! + 2 * clean[i + above]! + clean[r + above]!
        + 2 * (clean[l]! + 2 * clean[i]! + clean[r]!)
        + clean[l + below]! + 2 * clean[i + below]! + clean[r + below]!) / 16;
    }
  }
  return result;
}

// Preserve detail at both ends of the tonal scale. The linear component
// maintains a non-zero derivative even at the darkest and lightest ink.
export function duotoneCurve(luminance: number, contrast = .65): number {
  const t = clamp(luminance);
  return t + .72 * contrast * (smooth(0, 1, t) - t);
}

function drawZone(ctx: Context, zone: BoundaryZone, photo: Photo, palette: PosterPalette, grain: number) {
  const H = photo.raw.canvas.height / photo.scale;
  const path = outline(zone, H);
  ctx.save();
  trace(ctx, path);
  ctx.clip('evenodd');
  if (zone.fillBackdrop) {
    ctx.globalAlpha = zone.backdropOpacity;
    ctx.fillStyle = palette[zone.backdropInkRole];
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  const area = region(photo, path, zone.effectMode === 'duotone-print' ? 1 : 3);
  if (area && zone.strength > 0) {
    const { x, y, w, h, data: image, bounds } = area;
    const { data } = image;
    // The geometry alone defines duotone coverage. Never threshold the photo
    // or let the selected source hue punch holes in a continuous ink field.
    const mask = zone.effectMode === 'duotone-print' ? null
      : smoothPrintMask(computeBoundaryMask(data, w, h, zone, bounds), w, h);
    const dark = mask ? zone.silhouetteInkRole : zone.duotoneDarkRole;
    const [r, g, b] = hexToRgbTuple(palette[dark]);
    const [lr, lg, lb] = hexToRgbTuple(palette[zone.duotoneLightRole]);
    const noise = !mask && grain ? textures().noise : undefined;
    for (let i = 0, j = 0; i < w * h; i++, j += 4) {
      let t = 0;
      if (!mask) {
        const lum = luma(data[j]!, data[j + 1]!, data[j + 2]!);
        const n = noise?.[(((y + Math.floor(i / w)) & 255) << 8) + ((x + i % w) & 255)] ?? 0;
        t = clamp(duotoneCurve(lum, zone.crispness) + grain * n * .024);
        if (zone.invert) t = 1 - t;
      }
      data[j] = r + (lr - r) * t;
      data[j + 1] = g + (lg - g) * t;
      data[j + 2] = b + (lb - b) * t;
      data[j + 3] = 255 * (mask?.[i] ?? 1) * zone.strength;
    }
    printPixels(ctx, area, image);
  }
  ctx.restore();
}
