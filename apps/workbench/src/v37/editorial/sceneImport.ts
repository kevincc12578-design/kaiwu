import { assertSceneMotionProject, encodeMaskMapPng } from '@kaiwu/live2d-runtime';

// Read the central directory so stored entries and streamed DEFLATE entries both work.
// Never extract paths to disk or resolve them as URLs.
async function archive(file: File) {
  const data = new DataView(await file.arrayBuffer());
  const u16 = (i: number) => data.getUint16(i, true),
    u32 = (i: number) => data.getUint32(i, true);
  const entries = new Map<string, Blob>();
  let end = file.size - 22;
  while (end >= 0 && end >= file.size - 65557 && u32(end) !== 0x06054b50) end--;
  if (end < 0 || end < file.size - 65557 || u16(end + 10) > 256) throw Error('INVALID_ZIP');
  let cursor = u32(end + 16),
    budget = 256 * 1024 * 1024;
  for (let i = 0; i < u16(end + 10); i++) {
    if (u32(cursor) !== 0x02014b50 || u16(cursor + 8) & 1) throw Error('INVALID_ZIP');
    const method = u16(cursor + 10),
      size = u32(cursor + 20),
      length = u16(cursor + 28),
      offset = u32(cursor + 42);
    const name = new TextDecoder().decode(new Uint8Array(data.buffer, cursor + 46, length));
    cursor += 46 + length + u16(cursor + 30) + u16(cursor + 32);
    if (!/(^|\/)project\.json$|\.png$/i.test(name)) continue;
    if (entries.has(name) || u32(offset) !== 0x04034b50 || ![0, 8].includes(method))
      throw Error('INVALID_ZIP');
    const start = offset + 30 + u16(offset + 26) + u16(offset + 28);
    const part = file.slice(start, start + size);
    const reader = (
      method ? part.stream().pipeThrough(new DecompressionStream('deflate-raw')) : part.stream()
    ).getReader();
    const chunks: BlobPart[] = [];
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if ((budget -= value.length) < 0) {
        await reader.cancel();
        throw Error('ZIP_TOO_LARGE');
      }
      chunks.push(new Uint8Array(value));
    }
    entries.set(name, new Blob(chunks, { type: 'image/png' }));
  }
  const paths = [...entries.keys()].filter((k) => /(^|\/)project\.json$/i.test(k));
  if (paths.length !== 1) throw Error('需要唯一的 project.json');
  const path = paths[0]!,
    root = path.slice(0, -12);
  const p = JSON.parse(await entries.get(path)!.text());
  if (!p.assets) {
    p.assets = Object.create(null);
    for (const section of [p, p.eyeKit, p.microExpression]) {
      if (!section) continue;
      for (const [key, name] of Object.entries(section)) {
        if (!key.endsWith('Path') || typeof name !== 'string') continue;
        const blob = entries.get(root + name);
        if (!blob) throw Error('缺少素材 ' + name);
        section[section === p ? key.slice(0, -4) + 'Key' : key.slice(0, -9) + 'AssetKey'] = name;
        p.assets[name] = await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result);
          r.onerror = () => reject(r.error);
          r.readAsDataURL(blob);
        });
      }
    }
  }
  return p;
}

export async function readScene(file: File) {
  if (file.size > 256 * 1024 * 1024) throw Error('PROJECT_TOO_LARGE');
  const p: unknown = /\.zip$/i.test(file.name) ? await archive(file) : JSON.parse(await file.text());
  assertSceneMotionProject(p);
  return p;
}

// Estimate a face centre from warm, skin-like clusters in the upper field.
// Use a conservative central quiet zone for stylised palettes without a match.
export function estimateMask({ data, width: w, height: h }: ImageData) {
  const clamp = (t: number) => Math.max(0, Math.min(1, t));
  const smooth = (t: number) => {
    const u = clamp(t);
    return u * u * (3 - 2 * u);
  };
  const bins = new Float32Array(24 * 16);
  let best = 0,
    cx = 0.5,
    cy = 0.38;
  for (let y = 0; y < h * 0.7; y += 3)
    for (let x = 0; x < w; x += 3) {
      const i = (y * w + x) * 4,
        r = data[i]!,
        g = data[i + 1]!,
        b = data[i + 2]!;
      if (r < 130 || r < g + 6 || g < b - 20 || r - b > 108 || r - b < 10) continue;
      const col = Math.floor((x / w) * 24),
        row = Math.floor((y / h) * 16);
      for (let a = Math.max(0, col - 2); a <= Math.min(23, col + 2); a++)
        for (let j = Math.max(2, row - 2); j <= row + 2; j++) {
          const k = j * 24 + a,
            score = (bins[k] = bins[k]! + 1 - Math.abs(a - 11.5) / 19 - Math.abs(j - 5) / 24);
          if (score > best) {
            best = score;
            cx = (a + 0.5) / 24;
            cy = (j + 0.5) / 16;
          }
        }
    }
  if (best < w * h * 0.0005) {
    cx = 0.5;
    cy = 0.38;
  }
  const mask = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4,
        u = x / w,
        v = y / h;
      const distance = Math.hypot(((u - cx) * w) / h, v - cy);
      const gain =
        smooth((distance - 0.2) / 0.085) * smooth(v / 0.15) * smooth(Math.min(u, 1 - u, 1 - v) / 0.045);
      const light = (data[i]! + 2 * data[i + 1]! + data[i + 2]!) / 1020;
      mask[i] = gain * 165 * (1 - light) * smooth((0.88 - v) / 0.38);
      mask[i + 1] = gain * 135 * smooth((light - 0.52) / 0.35);
      mask[i + 2] = gain * 175 * smooth((v - cy - 0.15) / 0.25) * smooth(1 - Math.abs(u - cx) * 2);
      mask[i + 3] = gain * 225 * smooth((light - 0.77) / 0.23);
    }
  return encodeMaskMapPng(mask, w, h);
}
