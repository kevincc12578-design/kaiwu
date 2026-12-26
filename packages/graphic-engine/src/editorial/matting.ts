import { decodePng, encodePng, pixels, type Raster } from '../composite/png.js';

export interface AutoMatteOptions {
  /** Background sensitivity in [0, 1]. Defaults to 0.34. */
  tolerance?: number;
  /** Edge smoothing in [0, 1]. Defaults to 0.28. */
  feather?: number;
  decontaminate?: boolean;
  /** For ink on neutral paper only. Preserve enclosed highlights by default. */
  clearInteriorHoles?: boolean;
  /** Fraction of the input dimensions on each side. Zero disables cropping. */
  cropPaddingRatio?: number;
}

export interface AlphaCoverageReport {
  width: number;
  height: number;
  hasTransparentBorder: boolean;
  borderTransparencyRatio: number;
  overallTransparencyRatio: number;
  likelyOpaqueBox: boolean;
  detectedBgHex: string;
}

export interface AutoMatteResult extends Raster {
  applied: boolean;
  before: AlphaCoverageReport;
  after: AlphaCoverageReport;
}

const unit = (n: number) => Math.max(0, Math.min(1, n));
const byte = (n: number) => Math.round(Math.max(0, Math.min(255, n)));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const luma = (r: number, g: number, b: number) => .2126 * r + .7152 * g + .0722 * b;
function edgeStats(values: number[]) {
  if (!values.length) return { center: 0, sigma: 0 };
  values.sort((a, b) => a - b);
  const center = (values[(values.length - 1) >> 1]! + values[values.length >> 1]!) / 2;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sigma = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
  return { center, sigma };
}

function references(w: number, h: number) {
  const x = w - 1, y = h - 1, u = w >> 1, v = h >> 1;
  return [[0,0], [x,0], [0,y], [x,y], [u,0], [u,y], [0,v], [x,v]] as const;
}

export function inspectRgbaAlpha(width: number, height: number, rgba: Uint8Array): AlphaCoverageReport {
  const count = pixels(width, height);
  if (rgba.length !== count * 4) throw Error('INVALID_IMAGE');
  let transparent = 0, border = 0;
  for (let i = 0; i < count; i++) {
    if (rgba[4 * i + 3]! >= 240) continue;
    transparent++;
    if (i < 2 * width || i >= count - 2 * width || i % width < 2 || i % width >= width - 2) border++;
  }
  const inner = Math.max(0, width - 4) * Math.max(0, height - 4);
  const ratio = border / (count - inner);
  const samples = references(width, height);
  const hex = [0, 1, 2].map(k => {
    const values = samples.map(([x, y]) => rgba[4 * (y * width + x) + k]!);
    const { center, sigma } = edgeStats(values);
    // Report the dominant color even if a corner is covered by the subject.
    const inliers = values.filter(v => Math.abs(v - center) <= 2 * sigma);
    const color = inliers.length ? inliers.reduce((sum, v) => sum + v, 0) / inliers.length : center;
    return byte(color).toString(16).padStart(2, '0');
  }).join('');
  return {
    width, height, borderTransparencyRatio: ratio, overallTransparencyRatio: transparent / count,
    hasTransparentBorder: ratio >= .35, likelyOpaqueBox: ratio < .25, detectedBgHex: '#' + hex.toUpperCase(),
  };
}

// Bilinear corner field with a bounded quadratic correction for curved studio backdrops.
// Ignore transparent RGB and reject isolated foreground samples touching a side.
function background(w: number, h: number, rgba: Uint8Array) {
  const edge: number[] = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) edge.push(y * w, (y + 1) * w - 1);
  const opaque = edge.filter(i => rgba[i * 4 + 3]! >= 240);
  const radius = Math.min(8, Math.floor(Math.min(w, h) / 64));
  const channels = [0, 1, 2].map(k => {
    const { center, sigma } = edgeStats(opaque.map(i => rgba[i * 4 + k]!));
    const samples = references(w, h).map(([x, y]) => {
      const local = [];
      for (let v = Math.max(0, y - radius); v <= Math.min(y + radius, h - 1); v++)
        for (let u = Math.max(0, x - radius); u <= Math.min(x + radius, w - 1); u++) {
          const p = 4 * (v * w + u);
          if (rgba[p + 3]! >= 240) local.push(rgba[p + k]!);
        }
      const value = local.length ? edgeStats(local).center : center;
      return Math.abs(value - center) > Math.max(32, 2.6 * sigma) ? center : value;
    });
    const [a,b,c,d,top,bottom,left,right] = samples as [number,number,number,number,number,number,number,number];
    const curve = (delta: number) => Math.max(-24, Math.min(24, delta));
    const t = curve(top - (a + b) / 2), s = curve(bottom - (c + d) / 2);
    const l = curve(left - (a + c) / 2), r = curve(right - (b + d) / 2);
    return (u: number, v: number) => mix(mix(a,b,u), mix(c,d,u), v)
      + 4 * u * (1 - u) * mix(t,s,v) + 4 * v * (1 - v) * mix(l,r,u);
  });
  return (x: number, y: number, k: number) => channels[k]!(x / Math.max(1, w - 1), y / Math.max(1, h - 1));
}

function sobel(light: Uint8Array, i: number, w: number) {
  const l = i % w ? -1 : 0, r = i % w < w - 1 ? 1 : 0;
  const a = i < w ? i : i - w, b = i + w >= light.length ? i : i + w;
  const dx = light[a+r]! - light[a+l]! + 2 * (light[i+r]! - light[i+l]!) + light[b+r]! - light[b+l]!;
  const dy = light[b+l]! - light[a+l]! + 2 * (light[b]! - light[a]!) + light[b+r]! - light[a+r]!;
  return Math.sqrt(dx * dx + dy * dy) / 4;
}

function flood(w: number, h: number, pass: Uint8Array) {
  const queue = new Uint32Array(pass.length);
  let end = 0;
  function visit(i: number) {
    if (pass[i] !== 1) return;
    pass[i] = 2;
    queue[end++] = i;
  }
  for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { visit(y * w); visit((y + 1) * w - 1); }
  for (let j = 0; j < end; j++) {
    const i = queue[j]!;
    if (i % w) visit(i - 1);
    if (i % w < w - 1) visit(i + 1);
    if (i >= w) visit(i - w);
    if (i + w < pass.length) visit(i + w);
  }
}

function crop(w: number, h: number, data: Uint8Array, padding: number): Raster {
  const original = { width: w, height: h, data };
  if (!padding) return original;
  let left = w, top = h, right = -1, bottom = -1;
  for (let i = 0; i < w * h; i++) {
    if (data[4 * i + 3]! < 16) continue;
    const x = i % w, y = Math.floor(i / w);
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (right < left) return original;
  const dx = Math.ceil(w * padding), dy = Math.ceil(h * padding);
  left = Math.max(0, left - dx); top = Math.max(0, top - dy);
  const width = Math.min(w, right + 1 + dx) - left, height = Math.min(h, bottom + 1 + dy) - top;
  if (w === width && h === height) return original;
  const out = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const start = ((top + y) * w + left) * 4;
    out.set(data.subarray(start, start + width * 4), y * width * 4);
  }
  return { width, height, data: out };
}

export function autoMatteRgba(width: number, height: number, rgba: Uint8Array,
  options: AutoMatteOptions = {}): AutoMatteResult {
  const before = inspectRgbaAlpha(width, height, rgba);
  const data = new Uint8Array(rgba);
  if (before.borderTransparencyRatio >= .8) {
    // A previously matted ink scan can retain opaque paper islands. Do not
    // re-matte or blur the existing contours (transparent RGB may be black).
    if (options.clearInteriorHoles) {
      const cutoff = 255 - Math.min(20, 7 + 44*unit(options.tolerance ?? .34));
      let applied = false;
      for (let y = 1; y < height-1; y++) for (let x = 1; x < width-1; x++) {
        const p = (y*width+x)*4, r = rgba[p]!, g = rgba[p+1]!, b = rgba[p+2]!;
        const min = Math.min(r,g,b);
        if (!rgba[p+3] || min < cutoff || Math.max(r,g,b)-min > 12) continue;
        if (min < 252 && [p-4,p+4,p-4*width,p+4*width].some(q => rgba[q+3]! < 240)) continue;
        data[p+3] = 0;
        applied = true;
      }
      return { width, height, data, applied, before, after: inspectRgbaAlpha(width,height,data) };
    }
    return { width, height, data, applied: false, before, after: before };
  }

  const tolerance = unit(options.tolerance ?? .34), feather = unit(options.feather ?? .28);
  const hard = 7 + 44 * tolerance, soft = hard * (1 + .55 * (.4 + feather));
  const bg = background(width, height, rgba);
  const count = width * height;
  const light = new Uint8Array(count), pass = new Uint8Array(count), ramp = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const p = i * 4;
    light[i] = byte(luma(rgba[p]!, rgba[p+1]!, rgba[p+2]!));
  }
  for (let i = 0; i < count; i++) {
    const p = i * 4, x = i % width, y = Math.floor(i / width);
    const r = rgba[p]!, g = rgba[p+1]!, b = rgba[p+2]!;
    const dr = r - bg(x,y,0), dg = g - bg(x,y,1), db = b - bg(x,y,2);
    const dl = luma(dr,dg,db), chroma = Math.max(r,g,b) - Math.min(r,g,b);
    const shadow = chroma < 18 && dl <= -10 && dl >= -42;
    const dist = Math.sqrt(dl * dl + (dr - dg) ** 2 + (db - dg) ** 2) * (shadow ? .5 : 1);
    const t = unit((dist - hard) / (soft - hard));
    ramp[i] = byte(255 * t * t * (3 - 2 * t));
    if (rgba[p+3]! === 0 || (dist < hard && sobel(light, i, width) < 2.6 + 4 * tolerance)) pass[i] = 1;
  }
  flood(width, height, pass);
  // Seed only low-gradient paper inside closed contours. The existing one-pixel
  // contour pass finishes the edge without flooding across a coloured ink line.
  if (options.clearInteriorHoles) {
    for (let i = width+1; i < count-width-1; i++) {
      if (pass[i] !== 1 || light[i]! < 200) continue;
      const p = 4*i, r = rgba[p]!, g = rgba[p+1]!, b = rgba[p+2]!;
      const x = i % width, y = Math.floor(i / width);
      if (Math.max(r,g,b)-Math.min(r,g,b) <= 12 &&
        Math.max(Math.abs(r-bg(x,y,0)),Math.abs(g-bg(x,y,1)),Math.abs(b-bg(x,y,2))) <= Math.min(20,hard))
        pass[i] = 2;
    }
  }
  // A diffuse contact shadow darkens a neutral floor gradually towards the
  // object. Stop at a sharp step or a second darkening beyond the trough.
  for (let x = 0; x < width; x++) {
    let y = height - 1;
    while (y >= height * .55 && pass[y * width + x] === 2) y--;
    if (y >= height - 2 || y < height * .55) continue;
    const floor = light[(y + 2) * width + x]!;
    if (floor < 100) continue;
    let previous = floor, minimum = floor, rising = false, end = y;
    for (let j = y; j >= y - Math.min(y, Math.ceil(height * .09)); j--) {
      const i = j * width + x, p = 4 * i;
      const r = rgba[p]!, g = rgba[p+1]!, b = rgba[p+2]!;
      const value = light[i]!;
      if (Math.max(r,g,b) - Math.min(r,g,b) > 28 || Math.abs(value - previous) > 45
        || (rising && previous - value > 4) || value > floor + 5) break;
      minimum = Math.min(minimum, value);
      if (value > minimum + 6) rising = true;
      previous = value;
      if (floor - minimum > 145 && rising) break;
      end = j;
    }
    if (y - end >= 3 && floor - minimum >= 8)
      for (let j = y; j >= end; j--) pass[j * width + x] = 2;
  }
  // Mark a single contour ring before updating connectivity, so an isolated
  // speck or the background side of a Sobel edge cannot leave a bright fringe.
  for (let i = width + 1; i < count - width - 1; i++) {
    if (pass[i] === 2 || i % width === 0 || i % width === width - 1) continue;
    let neighbors = 0;
    for (let j = -width; j <= width; j += width)
      for (let k = -1; k <= 1; k++) if (pass[i+j+k] === 2) neighbors++;
    if (neighbors >= 5 || (neighbors && !ramp[i])) pass[i] = 3;
  }
  for (let i = 0; i < count; i++) if (pass[i] === 3) pass[i] = 2;
  // Only soften the connected contour. Enclosed metal highlights keep their original alpha.
  const alpha = light;
  // Even a small feather setting needs subpixel coverage when a low-res cutout is enlarged.
  const smoothing = 1 - (1 - feather) ** 4;
  for (let i = 0; i < count; i++) {
    const a = rgba[4 * i + 3]!;
    const adjacent = (i % width && pass[i-1] === 2) || (i % width < width - 1 && pass[i+1] === 2)
      || pass[i-width] === 2 || pass[i+width] === 2;
    alpha[i] = pass[i] === 2 ? 0 : adjacent ? byte(a * ramp[i]! / 255) : a;
  }
  for (let i = 0; i < count; i++) {
    const p = i * 4, x = i % width, y = Math.floor(i / width);
    let a = alpha[i]!;
    if (feather > 0) {
      const l = x ? -1 : 0, r = x < width - 1 ? 1 : 0;
      const u = y ? i - width : i, d = y < height - 1 ? i + width : i;
      const row = (j: number) => alpha[j+l]! + 2 * alpha[j]! + alpha[j+r]!;
      a = Math.min(rgba[p+3]!, byte(mix(a, (row(u) + 2 * row(i) + row(d)) / 16, smoothing)));
    }
    data[p+3] = a;
    if (options.decontaminate !== false && a > 0 && a <= 245 && a < rgba[p+3]!) {
      const opacity = a / 255;
      for (let k = 0; k < 3; k++) data[p+k] = byte((rgba[p+k]! - (1 - opacity) * bg(x,y,k)) / Math.max(opacity, .22));
    }
  }
  const out = crop(width, height, data, unit(options.cropPaddingRatio ?? .04));
  return { ...out, applied: true, before, after: inspectRgbaAlpha(out.width, out.height, out.data) };
}

const prefix = 'data:image/png;base64,';
function decode(uri: string) {
  if (!uri.startsWith(prefix) || uri.length > 70_000_000) throw Error('INVALID_IMAGE');
  const bytes = Uint8Array.from(atob(uri.slice(prefix.length)), c => c.charCodeAt(0));
  return decodePng(new Blob([bytes], { type: 'image/png' }));
}

export async function autoMattePngDataUri(dataUri: string, options?: AutoMatteOptions) {
  const { width, height, data } = await decode(dataUri);
  const result = autoMatteRgba(width, height, data, options);
  const { applied, before, after } = result;
  if (applied) {
    const bytes = new Uint8Array(await (await encodePng(result)).arrayBuffer());
    const chunks = [];
    for (let i = 0; i < bytes.length; i += 32768)
      chunks.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
    dataUri = prefix + btoa(chunks.join(''));
  }
  return { dataUri, applied, before, after };
}

export async function auditEditorialAssetAlpha(dataUri: string): Promise<{
  ok: boolean; report: AlphaCoverageReport; issue?: { code: 'OPAQUE_SUBJECT_BOX'; message: string };
}> {
  const { width, height, data } = await decode(dataUri);
  const report = inspectRgbaAlpha(width, height, data);
  return report.likelyOpaqueBox ? { ok: false, report, issue: { code: 'OPAQUE_SUBJECT_BOX',
    message: '主体图四边为实心不透明底板，贴入母版会产生矩形方框，请先开启智能去背或提供透明 RGBA 素材' } }
    : { ok: true, report };
}
