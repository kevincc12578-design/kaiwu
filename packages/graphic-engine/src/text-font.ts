import { sha256Hex } from '@kaiwu/core-contracts';

export interface FontPin {
  sha256: string;
  version: number; // head.fontRevision, raw 16.16
  licenseRef: string;
}

export interface TextFont {
  pin: FontPin;
  label: string;
  family: string;
  units: number;
  ascent: number;
  descent: number;
  glyph(codePoint: number): {
    id: number;
    advance: number;
    ink?: [number, number, number, number];
  };
}

function check(ok: boolean): asserts ok {
  if (!ok) throw Error('INVALID_TEXT_FONT');
}

function slice(view: DataView, offset: number, length: number) {
  check(offset + length <= view.byteLength);
  return new DataView(view.buffer, view.byteOffset + offset, length);
}

// Unicode cmap only. In particular, never count a browser fallback as coverage.
function characterMap(table: DataView) {
  let best = 0, start = 0;
  for (let i = 0; i < table.getUint16(2); i++) {
    const p = 4 + i * 8;
    const platform = table.getUint16(p), encoding = table.getUint16(p + 2);
    if (platform !== 0 && !(platform === 3 && (encoding === 1 || encoding === 10))) continue;
    const offset = table.getUint32(p + 4);
    const format = table.getUint16(offset);
    if ((format === 4 || format === 12) && format > best) {
      best = format;
      start = offset;
    }
  }
  check(best !== 0);
  const full = best === 12;
  const map = slice(table, start, full ? table.getUint32(start + 4) : table.getUint16(start + 2));
  const count = full ? map.getUint32(12) : map.getUint16(6) / 2;
  check(Number.isInteger(count) && count > 0 &&
    (full ? 16 + 12 * count : 16 + 8 * count) <= map.byteLength);
  return (cp: number) => {
    let low = 0, high = count;
    while (low < high) {
      const mid = (low + high) >>> 1;
      const end = full ? map.getUint32(20 + 12 * mid) : map.getUint16(14 + 2 * mid);
      if (cp > end) low = mid + 1;
      else high = mid;
    }
    if (low === count) return 0;
    if (full) {
      const pos = 16 + 12 * low;
      const first = map.getUint32(pos);
      return cp < first ? 0 : map.getUint32(pos + 8) + cp - first;
    }
    const pos = 16 + 2 * (count + low);
    const first = map.getUint16(pos);
    if (cp < first || cp === 0xffff) return 0;
    const delta = map.getInt16(pos + 2 * count);
    const ptr = pos + 4 * count;
    const offset = map.getUint16(ptr);
    const id = offset ? map.getUint16(ptr + offset + 2 * (cp - first)) : cp;
    return offset && !id ? 0 : (id + delta) & 0xffff;
  };
}

// Input is a permission-checked, single static TrueType face supplied by the host.
export function readTextFont(bytes: Uint8Array, label: string, licenseRef: string, expected: string): TextFont {
  check(bytes.length <= 64 * 1024 * 1024 && !!label.trim() &&
    /^[^/\\\x00-\x1f]{1,128}$/u.test(licenseRef) && !!licenseRef.trim());
  const data = new Uint8Array(bytes);
  if (sha256Hex(data) !== expected) throw Error('FONT_HASH_MISMATCH');
  const file = new DataView(data.buffer, data.byteOffset, data.length);
  check(file.getUint32(0) === 0x10000);
  const tables = new Map<string, DataView>();
  for (let i = 0; i < file.getUint16(4); i++) {
    const p = 12 + i * 16;
    const name = String.fromCharCode(...data.subarray(p, p + 4));
    check(!tables.has(name));
    tables.set(name, slice(file, file.getUint32(p + 8), file.getUint32(p + 12)));
  }
  function get(tag: string) {
    const table = tables.get(tag);
    check(!!table);
    return table;
  }
  check(!tables.has('fvar'));
  const lookup = characterMap(get('cmap'));
  const head = get('head'), hhea = get('hhea'), hmtx = get('hmtx');
  const loca = get('loca'), glyf = get('glyf');
  const units = head.getUint16(18), count = get('maxp').getUint16(4);
  const metrics = hhea.getUint16(34), format = head.getInt16(50);
  check(units >= 16 && units <= 16384 && metrics > 0 && metrics <= count &&
    hmtx.byteLength >= 4 * metrics && (format === 0 || format === 1));
  const offset = (i: number) => format ? loca.getUint32(i * 4) : loca.getUint16(i * 2) * 2;
  check(offset(count) <= glyf.byteLength);
  return {
    label, family: 'kw37_' + expected, units,
    pin: {sha256: expected, licenseRef, version: head.getInt32(4)},
    ascent: hhea.getInt16(4), descent: hhea.getInt16(6),
    glyph(cp) {
      const id = lookup(cp);
      check(id < count);
      const advance = hmtx.getUint16(4 * Math.min(id, metrics - 1));
      const start = offset(id), end = offset(id + 1);
      check(start <= end && end <= glyf.byteLength);
      if (start === end) return {id, advance};
      check(end - start >= 10);
      return {id, advance, ink: [glyf.getInt16(start + 2), glyf.getInt16(start + 4),
        glyf.getInt16(start + 6), glyf.getInt16(start + 8)]};
    },
  };
}

const installed = new WeakMap<TextFont, FontFace>();

export function requireTextFont(font: TextFont) {
  const face = installed.get(font);
  if (!face || face.status !== 'loaded' || !document.fonts.has(face)) throw Error('FONT_NOT_LOADED');
}

export async function installTextFont(bytes: Uint8Array, label: string, licenseRef: string, expected: string) {
  const copy = new Uint8Array(bytes);
  const font = readTextFont(copy, label, licenseRef, expected);
  const face = await new FontFace(font.family, copy).load();
  document.fonts.add(face);
  installed.set(font, face);
  return {font, dispose: () => document.fonts.delete(face)};
}
