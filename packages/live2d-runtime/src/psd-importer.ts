export interface ParsedPsdLayer {
  index: number;
  name: string;
  left: number;
  top: number;
  width: number;
  height: number;
  opacity: number;        // 0..1
  visible: boolean;
  blendModeKey: string;   // PSD 4-char key，如 'norm' / 'mul ' / 'scrn' / 'diff'
  inferredRole: Live2DPartRole;
  pngDataUri: string;     // 转换后的标准 8-bit straight RGBA PNG
}

export interface ParsedPsdDocument {
  width: number;
  height: number;
  bitDepth: 8;
  colorMode: 'RGB';
  layers: ParsedPsdLayer[];
  skippedUnsupportedLayers: Array<{ name: string; reason: string }>;
}

import { encodePng } from '@kaiwu/graphic-engine/composite';
import type { Live2DPartRole, Live2DTexturedMeshLayer } from './mesh-deform.js';

function invalid(reason: string): never { throw new Error('INVALID_PSD: ' + reason); }

/** A length-delimited section cannot consume the next record even on corrupt input. */
class Reader {
  view: DataView;
  pos = 0;
  constructor(readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  }
  get left() { return this.bytes.length-this.pos; }
  advance(n: number) {
    if (n > this.left || n < 0) invalid('truncated section');
    this.pos += n;
    return this.pos-n;
  }
  u8() { return this.bytes[this.advance(1)]!; }
  u16() { return this.view.getUint16(this.advance(2)); }
  i16() { return this.view.getInt16(this.advance(2)); }
  u32() { return this.view.getUint32(this.advance(4)); }
  i32() { return this.view.getInt32(this.advance(4)); }
  take(n: number) { return this.bytes.subarray(this.advance(n), this.pos); }
  block(n = this.u32()) { return new Reader(this.take(n)); }
  key() { return String.fromCharCode(...this.take(4)); }
}

function readName(info: Reader) {
  info.advance(info.u32()); // user mask
  info.advance(info.u32()); // blending ranges
  const size = info.u8(), bytes = info.take(size);
  let name: string;
  try { name = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { name = new TextDecoder('gb18030').decode(bytes); }
  info.advance((3-size)&3);
  while (info.left >= 12) {
    if (!['8BIM','8B64'].includes(info.key())) invalid('layer additional info');
    const tag = info.key(), len = info.u32(), data = info.block(len);
    if (tag === 'luni') {
      const chars = data.u32();
      if (chars > 65536) invalid('oversized layer name');
      name = new TextDecoder('utf-16be').decode(data.take(chars*2)).replace(/\0+$/, '');
    }
    if ((len&1) && info.left && info.bytes[info.pos] === 0) info.advance(1);
  }
  if (info.take(info.left).some(Boolean)) invalid('layer padding');
  return name;
}

function roleFor(name: string): Live2DPartRole {
  const n = name.toLowerCase().replace(/[ -]+/g, '_');
  if (/hair_back|back_hair|后发|後髪/.test(n)) return 'hair_back';
  if (/hair_left|left_hair|左发/.test(n)) return 'hair_left';
  if (/hair_right|right_hair|右发/.test(n)) return 'hair_right';
  if (/hair_front|bangs|hair|刘海|前发|前髪/.test(n)) return 'hair_front';
  if (/eye|眼/.test(n)) return /closed|sweet|state_a|闭/.test(n) ? 'eyes_state_a' : 'eyes_state_b';
  if (/hand|手/.test(n)) return 'hands_gesture';
  if (/collar|衣领|袖口/.test(n)) return 'collar_clothes';
  if (/mouth|lip|嘴|口|虎牙/.test(n)) return /open|fang|开|张|牙/.test(n) ? 'mouth_open' : 'mouth_closed';
  if (/face|head|脸|面部/.test(n)) return 'face_base';
  if (/body|torso|cloth|衣|躯干|身体/.test(n)) return 'body_torso';
  if (/background|^bg|背景/.test(n)) return 'bg_backdrop';
  return 'accessory';
}

function readRecord(data: Reader, index: number) {
  const top = data.i32(), left = data.i32(), height = data.i32()-top, width = data.i32()-left;
  const count = data.u16();
  if (count > 56 || width < 0 || height < 0 || width > 30000 || height > 30000) invalid('invalid layer bounds');
  const channels = Array.from({ length: count }, () => ({ id: data.i16(), size: data.u32() }));
  if (new Set(channels.map(c => c.id)).size !== count) invalid('duplicate channel');
  if (data.key() !== '8BIM') invalid('blend signature');
  const blendModeKey = data.key(), opacity = data.u8()/255;
  data.advance(1);
  const visible = !(data.u8() & 2);
  data.advance(1);
  const name = readName(data.block()) || 'Layer ' + (index+1);
  return { channels, index, top, left, width, height, blendModeKey, opacity, visible, name,
    inferredRole: roleFor(name) };
}

function unpack(channel: Reader, width: number, height: number, rgba: Uint8Array, offset: number) {
  const mode = channel.u16();
  if (!mode) {
    const raw = channel.take(width*height);
    for (let i = 0; i < raw.length; i++) rgba[i*4+offset] = raw[i]!;
  } else if (mode === 1) {
    const lengths = channel.block(height*2);
    let pixel = 0;
    for (let y = 0; y < height; y++) {
      const row = channel.block(lengths.u16()), end = pixel+width;
      while (row.left) {
        const code = row.u8();
        if (code === 128) continue;
        const count = code < 128 ? code+1 : 257-code;
        if (pixel+count > end) invalid('PackBits row overrun');
        const repeat = code > 128 ? row.u8() : 0;
        for (let j = 0; j < count; j++) rgba[pixel++*4+offset] = code < 128 ? row.u8() : repeat;
      }
      if (pixel !== end) invalid('short PackBits row');
    }
  } else invalid('unsupported compression ' + mode);
  if (channel.left) invalid('channel length mismatch');
}

export async function parsePsdBuffer(bytes: Uint8Array): Promise<ParsedPsdDocument> {
  if (!(bytes instanceof Uint8Array)) invalid('expected bytes');
  const file = new Reader(bytes);
  if (file.key() !== '8BPS' || file.u16() !== 1 || file.take(6).some(Boolean)) invalid('signature or version');
  const count = file.u16(), height = file.u32(), width = file.u32();
  if (count < 3 || count > 56 || !width || !height || width > 30000 || height > 30000
    || file.u16() !== 8 || file.u16() !== 3) invalid('expected 8-bit RGB');
  file.advance(file.u32());
  file.advance(file.u32());
  const section = file.block(), data = section.block(), n = Math.abs(data.i16());
  if (!n || n > 4096) invalid('layer count');
  const records = Array.from({ length: n }, (_, i) => readRecord(data, i));
  const result: ParsedPsdDocument = { width, height, bitDepth: 8, colorMode: 'RGB',
    layers: [], skippedUnsupportedLayers: [] };
  let total = 0;
  for (const { channels, ...layer } of records) {
    const { width: w, height: h, name } = layer;
    if (!w || !h || !channels.length) {
      for (const c of channels) data.advance(c.size);
      result.skippedUnsupportedLayers.push({ name, reason: 'Empty or non-raster layer' });
      continue;
    }
    if (w*h > 8_000_000 || (total += w*h) > 64_000_000) invalid('raster budget exceeded');
    if (![0,1,2].every(id => channels.some(c => c.id === id))) invalid('missing RGB channel');
    const rgba = new Uint8Array(w*h*4);
    if (!channels.some(c => c.id === -1)) for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
    for (const { id, size } of channels) {
      const channel = data.block(size);
      if (id >= -1 && id <= 2) unpack(channel, w, h, rgba, id === -1 ? 3 : id);
    }
    const png = new Uint8Array(await (await encodePng({ width: w, height: h, data: rgba })).arrayBuffer());
    const parts = [];
    for (let i = 0; i < png.length; i += 32768) parts.push(String.fromCharCode(...png.subarray(i,i+32768)));
    result.layers.push({ ...layer, pngDataUri: 'data:image/png;base64,' + btoa(parts.join('')) });
  }
  if (data.left > 3 || data.take(data.left).some(Boolean)) invalid('layer data length mismatch');
  // Some layered-only writers omit the flattened preview. If supplied it must be complete.
  if (file.left) {
    const compression = file.u16();
    if (compression === 0) file.advance(count*width*height);
    else if (compression === 1) {
      let size = 0;
      for (let i = 0; i < count*height; i++) size += file.u16();
      file.advance(size);
    } else if (compression > 3) invalid('composite compression');
  }
  return result;
}

type Mesh = Live2DTexturedMeshLayer;
export function rigMeshPart(role: Live2DPartRole, assetKey: string, bounds: Mesh['bounds'], zIndex: number): Mesh {
  const hair = role.startsWith('hair_'), eyes = role.startsWith('eyes_'), mouth = role.startsWith('mouth_');
  const torso = role === 'body_torso' || role === 'collar_clothes';
  const size = hair || eyes || mouth || role === 'face_base' ? 32 : 24;
  return { id: assetKey, name: role, role, assetKey, zIndex, visible: true, opacity: 1, blendMode: 'normal',
    gridCols: size, gridRows: size, bounds, anchorX: .5, anchorY: hair ? .22 : torso ? .95 : .6,
    parallaxDepth: role === 'bg_backdrop' ? -.25 : torso ? .04 : role === 'hands_gesture' ? .15 : .1,
    deformPreset: hair ? 'hair-pendulum' : eyes ? 'eye-morph' : mouth ? 'mouth-morph'
      : torso ? 'breath-torso' : role === 'hands_gesture' ? 'hand-pulse' : role === 'face_base' ? 'head-25d' : 'static',
    swayAmplitude: hair ? .65 : 0 };
}

export function psdToLive2DMeshLayers(psd: ParsedPsdDocument) {
  const assets: Record<string,string> = {};
  const layers = psd.layers.map((p, i) => {
    const key = 'psd_' + p.index;
    assets[key] = p.pngDataUri;
    const layer = rigMeshPart(p.inferredRole, key, { x: p.left/psd.width, y: p.top/psd.height,
      width: p.width/psd.width, height: p.height/psd.height }, i);
    layer.name = p.name;
    layer.opacity = p.opacity;
    layer.visible = p.visible;
    layer.blendMode = p.blendModeKey === 'mul ' ? 'multiply' : p.blendModeKey === 'scrn' ? 'screen'
      : p.blendModeKey === 'lddg' ? 'add' : 'normal';
    layer.canvasAspect = psd.width/psd.height;
    return layer;
  });
  const head = layers.find(l => l.role === 'face_base')?.bounds;
  for (const l of layers) if (['eye-morph','mouth-morph','hair-pendulum'].includes(l.deformPreset)) l.headBounds = head;
  return { layers, assets };
}

/** Retain a single lossless source. The stage mattes after browser decoding and
 * interpolates the three zones before rasterization to prevent seams. */
export function singleImageToLive2DMeshLayers(dataUri: string, width: number, height: number) {
  if (!/^data:image\/(png|jpe?g|webp);base64,/i.test(dataUri) ||
    ![width,height].every(n => Number.isInteger(n) && n > 0)) throw Error('INVALID_IMAGE');
  const layers = (['body_torso','face_base','hair_front'] as const).map((role,i) => ({
    ...rigMeshPart(role, 'illustration', { x: 0, y: 0, width: 1, height: 1 }, i),
    id: role, canvasAspect: width/height, gridCols: 32, gridRows: 32,
    anchorY: [1,.43,.14][i]!, singleImageZone: (['body','face','hair'] as const)[i]!,
  }));
  return { layers, assets: { illustration: dataUri } };
}
