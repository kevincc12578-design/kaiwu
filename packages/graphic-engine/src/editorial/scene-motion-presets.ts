import type { EditorialLayerDocV2 } from './doc-schema.js';

// Shared by the poster adapter and the runtime. Keeping pixel transforms here
// preserves the one-way dependency from live2d-runtime to graphic-engine.
type Pixels = Uint8Array | Uint8ClampedArray;
// The standalone wallpaper serializes this closure to use the same codec.
export function createScenePngCodec() {
  const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
    return n;
  });

  function checksum(bytes: Uint8Array, start: number, end: number) {
    let c = -1;
    for (let i = start; i < end; i++) c = crcTable[(c ^ bytes[i]!) & 255]! ^ (c >>> 8);
    return ~c >>> 0;
  }

  function size(w: number, h: number) {
    if (![w,h].every(v => Number.isInteger(v) && v > 0 && v <= 16384)) throw Error('INVALID_SCENE_MOTION');
    return w * h;
  }

  function base64(bytes: Uint8Array) {
    const native = (bytes as Uint8Array & { toBase64?(): string }).toBase64;
    if (native) return native.call(bytes);
    const node = (globalThis as typeof globalThis & {
      Buffer?: { from(data: ArrayBufferLike): { toString(format: 'base64'): string } };
    }).Buffer;
    if (node) return node.from(bytes.buffer).toString('base64');
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const parts: string[] = [];
    let part = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const n = bytes[i]! << 16 | bytes[i+1]! << 8 | bytes[i+2]!;
      part += alphabet[n >>> 18]! + alphabet[(n >>> 12) & 63]! +
        (i+1 < bytes.length ? alphabet[(n >>> 6) & 63] : '=') + (i+2 < bytes.length ? alphabet[n & 63] : '=');
      if (part.length >= 8192) { parts.push(part); part = ''; }
    }
    return parts.join('') + part;
  }

  // Synchronous PNG, stored DEFLATE blocks. No alpha premultiplication, including
  // pixels where the fourth mask channel is zero.
  function encodeScenePng(data: Pixels, width: number, height: number, channels: 1 | 4 = 4) {
    if (data.length !== size(width,height)*channels) throw Error('INVALID_SCENE_MOTION');
    const stride = width*channels, raw = new Uint8Array((stride+1)*height);
    for (let y = 0; y < height; y++) raw.set(data.subarray(y*stride,(y+1)*stride),y*(stride+1)+1);
    const len = raw.length + Math.ceil(raw.length/65535)*5 + 6;
    const bytes = new Uint8Array(57+len), dv = new DataView(bytes.buffer);
    bytes.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);
    dv.setUint32(16,width);
    dv.setUint32(20,height);
    bytes.set([8,channels === 4 ? 6 : 0],24);
    dv.setUint32(29,checksum(bytes,12,29));
    dv.setUint32(33,len);
    bytes.set([73,68,65,84,120,1],37);
    let dest = 43, a = 1, b = 0;
    for (let i = 0; i < raw.length;) {
      const n = Math.min(raw.length-i,65535);
      bytes[dest++] = +(i+n === raw.length);
      dv.setUint16(dest,n,true);
      dv.setUint16(dest+2,~n,true);
      bytes.set(raw.subarray(i,i+n),dest+4);
      dest += n+4;
      const end = i+n;
      while (i < end) {
        const stop = Math.min(i+4096,end);
        while (i < stop) { a += raw[i++]!; b += a; }
        a %= 65521; b %= 65521;
      }
    }
    dv.setUint32(dest,b << 16 | a);
    dv.setUint32(dest+4,checksum(bytes,37,dest+4));
    bytes.set([0,0,0,0,73,69,78,68,174,66,96,130],dest+8);
    return 'data:image/png;base64,' + base64(bytes);
  }

  // Bounded RFC 1950/1951 reader for synchronous poster import and depth checks.
  // Decode tables store a symbol in the upper bits and its bit length below.
  function inflatePng(src: Uint8Array, length: number) {
    const invalid = () => { throw Error('INVALID_PNG'); };
    if (src.length < 6 || (src[0]! & 15) !== 8 || (src[1]! & 32) || (src[0]!*256+src[1]!)%31) invalid();
    const out = new Uint8Array(length);
    let pos = 0, bit = 16;
    function peek() {
      const i = bit >>> 3;
      return (src[i]! | src[i+1]! << 8 | src[i+2]! << 16) >>> (bit & 7);
    }
    function read(n: number) {
      const result = peek() & ((1 << n)-1);
      bit += n;
      return result;
    }
    function tree(lens: number[]) {
      const max = Math.max(...lens), table = new Uint16Array(1 << max);
      let code = 0;
      for (let n = 1; n <= max; n++) {
        code <<= 1;
        for (let sym = 0; sym < lens.length; sym++) if (lens[sym] === n) {
          if (code >= (1 << n)) invalid();
          let rev = 0;
          for (let i = 0; i < n; i++) rev = (rev << 1) | ((code >>> i) & 1);
          for (let j = rev; j < table.length; j += 1 << n) table[j] = (sym << 4) | n;
          code++;
        }
      }
      return table;
    }
    function symbol(table: Uint16Array) {
      const entry = table[peek() & (table.length-1)]!;
      if (!entry) invalid();
      bit += entry & 15;
      return entry >>> 4;
    }
    let last = 0;
    do {
      last = read(1);
      const mode = read(2);
      if (bit > (src.length-4)*8 || mode === 3) invalid();
      if (!mode) {
        bit = (bit+7) & ~7;
        const n = read(16);
        if ((n ^ read(16)) !== 65535 || pos+n > length) invalid();
        out.set(src.subarray(bit/8,bit/8+n),pos);
        bit += n*8; pos += n;
        continue;
      }
      let literals: Uint16Array, distances: Uint16Array;
      if (mode === 1) {
        literals = tree(Array.from({length:288},(_,i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8));
        distances = tree(Array(32).fill(5));
      } else {
        const nl = read(5)+257, nd = read(5)+1, nc = read(4)+4;
        const codes = Array(19).fill(0), lens: number[] = [];
        for (const i of [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15].slice(0,nc)) codes[i] = read(3);
        const codeTree = tree(codes);
        while (lens.length < nl+nd) {
          const v = symbol(codeTree);
          if (v < 16) lens.push(v);
          else {
            if (v === 16 && !lens.length) invalid();
            const count = v === 16 ? read(2)+3 : v === 17 ? read(3)+3 : read(7)+11;
            for (let k = 0; k < count; k++) lens.push(v === 16 ? lens[lens.length-1]! : 0);
          }
        }
        if (lens.length !== nl+nd || !lens[256]) invalid();
        literals = tree(lens.slice(0,nl));
        distances = tree(lens.slice(nl));
      }
      for (;;) {
        const v = symbol(literals);
        if (v === 256) break;
        if (pos >= length || v > 285 || bit > (src.length-4)*8) invalid();
        if (v < 256) { out[pos++] = v; continue; }
        const k = v-257, extra = (k >> 2)-1;
        const count = k < 8 ? k+3 : k === 28 ? 258 : ((4+(k&3)) << extra)+3+read(extra);
        const d = symbol(distances), de = (d >> 1)-1;
        const distance = d < 4 ? d+1 : ((2+(d&1)) << de)+1+read(de);
        if (d > 29 || distance > pos || pos+count > length) invalid();
        for (let j = 0; j < count; j++,pos++) out[pos] = out[pos-distance]!;
      }
    } while (!last);
    if (pos !== length || Math.ceil(bit/8) !== src.length-4) invalid();
    let a = 1, b = 0;
    for (let i = 0; i < length; i++) { a = (a+out[i]!) % 65521; b = (b+a) % 65521; }
    if ((b << 16 | a) >>> 0 !== new DataView(src.buffer,src.byteOffset).getUint32(src.length-4)) invalid();
    return out;
  }

  function decodeScenePng(uri: string) {
    if (!uri.startsWith('data:image/png;base64,')) throw Error('INVALID_PNG');
    const binary = atob(uri.slice(22)), bytes = new Uint8Array(binary.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
    const view = new DataView(bytes.buffer);
    if (!binary.startsWith('\x89PNG\r\n\x1a\n\0\0\0\rIHDR') ||
        bytes[26] || bytes[27] || bytes[28]) throw Error('INVALID_PNG');
    const width = view.getUint32(16), height = view.getUint32(20), count = size(width,height);
    const bits = bytes[24]!, colorType = bytes[25]!;
    const channels = [1,0,3,1,2,0,4][colorType]!;
    const bpp = Math.ceil(bits*channels/8);
    if (!channels || count > 32_000_000 || ![1,2,4,8,16].includes(bits) ||
        (bits < 8 && channels !== 1) || (colorType === 3 && bits === 16)) throw Error('INVALID_PNG');
    let end = false, n = 0, palette: Uint8Array | undefined, alpha: Uint8Array | undefined;
    const packed = new Uint8Array(bytes.length);
    for (let i = 8; i < bytes.length;) {
      const len = view.getUint32(i), stop = i+8+len, tag = binary.slice(i+4,i+8);
      if (end || stop+4 > bytes.length || checksum(bytes,i+4,stop) !== view.getUint32(stop)) throw Error('INVALID_PNG');
      const data = bytes.subarray(i+8,stop);
      if (tag === 'IHDR' && i !== 8) throw Error('INVALID_PNG');
      if (tag === 'IDAT') { packed.set(data,n); n += len; }
      if (tag === 'PLTE') palette = data;
      if (tag === 'tRNS') alpha = data;
      if (tag === 'IEND') end = !len;
      i = stop+4;
    }
    if (!end || !n) throw Error('INVALID_PNG');
    const stride = Math.ceil(width*bits*channels/8)+1, raw = inflatePng(packed.subarray(0,n),stride*height);
    const data = new Uint8Array(count*4);
    let dst = 0;
    for (let y = 0; y < height; y++) {
      const filter = raw[y*stride]!;
      if (filter > 4) throw Error('INVALID_PNG');
      for (let x = 1; x < stride; x++) {
        const i = y*stride+x;
        const a = x > bpp ? raw[i-bpp]! : 0, b = y ? raw[i-stride]! : 0;
        const c = x > bpp && y ? raw[i-bpp-stride]! : 0;
        const da = Math.abs(b-c), db = Math.abs(a-c), dc = Math.abs(a+b-2*c);
        const paeth = da <= db && da <= dc ? a : db <= dc ? b : c;
        raw[i] = raw[i]! + (filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a+b) >> 1 : paeth);
      }
      const row = y*stride+1;
      if (bits === 8 && colorType === 6) {
        data.set(raw.subarray(row,row+width*4),dst);
        dst += width*4;
        continue;
      }
      for (let x = 0; x < width; x++) {
        const i = row+Math.floor(x*bits*channels/8), step = bits === 16 ? 2 : 1;
        const v = bits >= 8 ? raw[i]! : (raw[i]! >> (8-bits-x*bits%8)) & ((1 << bits)-1);
        if (colorType === 3) {
          if (!palette || v*3+2 >= palette.length) throw Error('INVALID_PNG');
          data[dst++] = palette[3*v]!; data[dst++] = palette[3*v+1]!; data[dst++] = palette[3*v+2]!;
          data[dst++] = alpha?.[v] ?? 255;
        } else {
          const r = bits >= 8 ? v : v*255/((1 << bits)-1);
          data[dst++] = r;
          data[dst++] = channels >= 3 ? raw[i+step]! : r;
          data[dst++] = channels >= 3 ? raw[i+step*2]! : r;
          let a = channels % 2 ? 255 : raw[i+bpp-step]!;
          if (alpha && channels % 2) {
            let transparent = true;
            for (let c = 0; c < channels; c++) {
              const k = i+c*step;
              const sample = step === 2 ? raw[k]!*256+raw[k+1]! : channels === 1 ? v : raw[k]!;
              if (sample !== alpha[c*2]!*256+alpha[c*2+1]!) transparent = false;
            }
            if (transparent) a = 0;
          }
          data[dst++] = a;
        }
      }
    }
    return { width,height,data };
  }
  return { encodeScenePng, decodeScenePng, size };
}
const { encodeScenePng, decodeScenePng, size } = createScenePngCodec();
export { encodeScenePng, decodeScenePng };

// GenerateHeuristicDepthRgba with a replicated one-pixel border. Evaluate
// the separable Gaussian once per axis and slide column sums for each blur.
export function sceneDepthPng(rgba: Pixels, width: number, height: number) {
  const count = size(width,height), stride = width+2;
  if (rgba.length !== count*4) throw Error('INVALID_SCENE_MOTION');
  let plane = new Float32Array(stride*(height+2));
  const scratch = new Float32Array(plane.length);
  function pad() {
    for (let i = stride; i <= stride*height; i += stride) {
      plane[i] = plane[i+1]!;
      plane[i+width+1] = plane[i+width]!;
    }
    plane.copyWithin(0,stride,2*stride);
    plane.copyWithin(stride*(height+1),stride*height,stride*(height+1));
  }
  const f = Math.fround;
  const prior = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    const dx = ((x+.5)/width-.5)/.34;
    prior[x] = 143*Math.exp(-dx*dx);
  }
  for (let y = 0, k = 0; y < height; y++) {
    const row = (y+1)*stride+1;
    for (let x = 0; x < width; x++, k += 4)
      plane[row+x] = f(f(f(.2126)*rgba[k]!) + f(f(.7152)*rgba[k+1]!)) + f(f(.0722)*rgba[k+2]!);
  }
  pad();
  for (let y = 0; y < height; y++) {
    const v = (y+.5)/height, dy = (v-.48)/.55, scale = Math.exp(-dy*dy);
    for (let x = 0, i = (y+1)*stride+1; x < width; x++, i++) {
      const a = plane[i+stride+1]! - plane[i-stride-1]!, b = plane[i-stride+1]! - plane[i+stride-1]!;
      const gx = a+b+2*(plane[i+1]!-plane[i-1]!), gy = a-b+2*(plane[i+stride]!-plane[i-stride]!);
      scratch[i] = 12+prior[x]!*scale+46*Math.min(1,Math.sqrt(gx*gx+gy*gy)/400)+54*v;
    }
  }
  const gray = new Uint8Array(count);
  const luma = plane, filter = new Float32Array(plane.length);
  for (let pass = 0; pass < 2; pass++) {
    plane = pass ? filter : scratch;
    pad();
    for (let y = 1, k = 0; y <= height; y++) {
      let i = y*stride+1;
      let left = plane[i-stride-1]!+plane[i-1]!+plane[i+stride-1]!;
      let center = plane[i-stride]!+plane[i]!+plane[i+stride]!;
      for (let x = 0; x < width; x++, i++) {
        const right = plane[i-stride+1]!+plane[i+1]!+plane[i+stride+1]!;
        const mean = (left+center+right)/9;
        if (!pass) filter[i] = mean;
        else gray[k++] = Math.abs(mean-Math.floor(mean)-.5) < .0002 ? refine(x,y-1) : mean+.5;
        left = center; center = right;
      }
    }
  }
  // Near a half integer the separable approximation can round to an adjacent byte.
  // Replay the native accumulation order just in those 5x5 neighbourhoods.
  function refine(x: number,y: number) {
    const at = (col: number,row: number) => {
      const u = Math.max(0,Math.min(width-1,col)), v = Math.max(0,Math.min(height-1,row));
      const i = (v+1)*stride+u+1;
      const a = f(luma[i+stride+1]! - luma[i-stride-1]!), b = f(luma[i-stride+1]! - luma[i+stride-1]!);
      const gx = f(f(a+b)+2*f(luma[i+1]!-luma[i-1]!)), gy = f(f(a-b)+2*f(luma[i+stride]!-luma[i-stride]!));
      const edge = Math.min(1,f(f(Math.sqrt(f(f(gx*gx)+f(gy*gy))))/400));
      const t = f((v+.5)/height), dy = f(f(t-f(.48))/f(.55)), dx = f(f(f((u+.5)/width)-.5)/f(.34));
      const ellipse = f(143*f(Math.exp(f(f(-dx*dx)-f(dy*dy)))));
      return f(f(f(12+ellipse)+f(46*edge))+f(54*t));
    };
    let outer = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const u = Math.max(0,Math.min(width-1,x+i)), v = Math.max(0,Math.min(height-1,y+j));
      let inner = 0;
      for (let row = v-1; row <= v+1; row++) for (let col = u-1; col <= u+1; col++)
        inner = f(inner+at(col,row));
      outer = f(outer+f(inner/9));
    }
    return f(f(outer/9)+.5);
  }
  return encodeScenePng(gray,width,height,1);
}

export function sceneDefaults() {
  return {
    schemaVersion: '3.7.4' as const, projectId: 'scene-motion', title: '动态壁纸',
    width: 1280, height: 720, durationSec: 6, fps: 60,
    baseImagePath: 'base.png', depthMapPath: 'depth.png', maskMapPath: 'mask.png',
    baseImageKey: 'base', depthMapKey: 'depth', maskMapKey: 'mask',
    depthSource: 'heuristic-auto' as const,
    depthParallax: {
      enabled: true, strength: .015, mouseFollow: true, cameraBreatheAmp: .018, cameraSwayAmp: .008,
      dofEnabled: true, focusDepth: .6140000224113464, aperture: .3,
    },
    localDynamics: {
      windAmplitude: .01, windFrequency: 3, windCyclesPerLoop: 2, windAngleDeg: -16,
      rippleAmplitude: .0012, rippleCyclesPerLoop: 3,
      breathAmplitude: .015, breathAnchorX: .5, breathAnchorY: .78, breathCyclesPerLoop: 2,
      glowIntensity: .85, godRaysIntensity: .36, godRaysOriginX: .5, godRaysOriginY: .77,
    },
    puppetPins: [] as Array<{
      id: string; label: string; kind: 'fixed' | 'sway'; x: number; y: number; radius: number;
      ampX: number; ampY: number; phaseRad: number; cyclesPerLoop: number;
    }>,
    microExpression: { enabled: false },
    atmosphere: {
      particlePreset: 'amber-dust' as const, particleCount: 48, particleSpeed: 1, particleColor: '#FFD2A6',
      vignette: .26, filmGrain: .022, chromaticAberration: .0011, exposure: 1.03,
    },
    assets: {} as Record<string,string>,
  };
}

export function createCherryKissSceneMotionPreset(assets: Record<string,string>) {
  const key = (name: string, ...aliases: string[]) => {
    const match = [name,...aliases,'cherry-kiss-'+name,'cherry-kiss-'+name+'.png'].find(k => assets[k]);
    if (!match) throw Error(name === 'depth' ? 'INVALID_DEPTH_MAP' : 'INVALID_SCENE_MOTION');
    return match;
  };
  const baseImageKey = key('master','base','baseImage'), depthMapKey = key('depth','depthMap');
  const maskMapKey = key('masks','mask','maskMap');
  const eye = (name: string, file: string) => [name,file,file+'.png'].find(k => assets[k]);
  const sclera = eye('sclera','eye-sclera'), iris = eye('iris','eye-iris');
  const upper = eye('upperLash','eye-upper-lash'), lower = eye('lowerLash','eye-lower-lash');
  const eyeBounds = {x: 0.34375, y: 0.211111, width: 0.314844, height: 0.218056};
  const eyeDepth = 0.6140000224113464;
  return {
    ...sceneDefaults(),
    projectId: 'cherry-kiss-wallpaper-v6', title: '甜蜜的偏执 · CHERRY KISS', depthSource: 'gflow-nano-pro' as const,
    baseImageKey, depthMapKey, maskMapKey, assets: { ...assets },
    physics: { enabled:true, preset:'standard' as const, stiffness:95, damping:9.5,
      pointerInertiaGain:.85, gazeLagSec:.075, maxDisplacement:.028 },
    eyeKit: sclera && iris && upper && lower ? {
      enabled:true, bounds:{...eyeBounds}, depth:eyeDepth, followPointer:true, gazeRangeX:.032, gazeRangeY:.036,
      scleraAssetKey:sclera, scleraImagePath:'eye-sclera.png', irisAssetKey:iris, irisImagePath:'eye-iris.png',
      upperLashAssetKey:upper, upperLashImagePath:'eye-upper-lash.png',
      lowerLashAssetKey:lower, lowerLashImagePath:'eye-lower-lash.png',
    } : undefined,
    baseImagePath: 'cherry-kiss-master.png', depthMapPath: 'cherry-kiss-depth.png', maskMapPath: 'cherry-kiss-masks.png',
    puppetPins: [
      {id: 'pin_face_anchor', label: '面庞固定锚点', kind: 'fixed' as const, x: 0.5, y: 0.38, radius: 0.18, ampX: 0, ampY: 0, phaseRad: 0, cyclesPerLoop: 1},
      {id: 'pin_hands_anchor', label: '掌心比心锚点', kind: 'fixed' as const, x: 0.5, y: 0.77, radius: 0.14, ampX: 0, ampY: 0, phaseRad: 0, cyclesPerLoop: 1},
      {id: 'pin_hair_left', label: '左卷发微风摆动', kind: 'sway' as const, x: 0.3, y: 0.33, radius: 0.16, ampX: 0.011, ampY: 0.005, phaseRad: 0, cyclesPerLoop: 2},
      {id: 'pin_hair_right', label: '右卷发微风摆动', kind: 'sway' as const, x: 0.7, y: 0.33, radius: 0.16, ampX: -0.011, ampY: 0.005, phaseRad: 1.57, cyclesPerLoop: 2},
      {id: 'pin_heart_bl', label: '左下前景心悬浮', kind: 'sway' as const, x: 0.115, y: 0.73, radius: 0.14, ampX: 0.006, ampY: 0.012, phaseRad: 0.8, cyclesPerLoop: 1},
      {id: 'pin_heart_tr', label: '右上前景心悬浮', kind: 'sway' as const, x: 0.88, y: 0.17, radius: 0.16, ampX: -0.007, ampY: -0.011, phaseRad: 2.4, cyclesPerLoop: 1},
    ],
    microExpression: {
      enabled: true,
      blinkAssetKey: key('blink','blinkImage'), blinkImagePath: 'cherry-kiss-blink.png',
      blinkBounds: eyeBounds, blinkDepth: eyeDepth,
      mouthAssetKey: key('mouth','mouthImage'), mouthImagePath: 'cherry-kiss-mouth.png',
      mouthBounds: {x: 0.411719, y: 0.455556, width: 0.180469, height: 0.129167}, mouthDepth: 0.6579999923706055,
    },
  };
}

export function editorialDocToSceneMotionProject(doc: EditorialLayerDocV2, renderedPngDataUri: string,
  pixels?: Pixels | { data: Pixels; width: number; height: number }) {
  if (!renderedPngDataUri.startsWith('data:image/png;base64,'))
    throw Error(/^data:/i.test(renderedPngDataUri) ? 'INVALID_SCENE_MOTION' : 'EXTERNAL_URL');
  const source = pixels === undefined ? decodeScenePng(renderedPngDataUri) :
    'data' in pixels ? pixels : { data: pixels, width: doc.width, height: doc.height };
  const { width,height,data } = source;
  const depth = sceneDepthPng(data,width,height);
  const glow = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]!, g = data[i+1]!, b = data[i+2]!;
    const peak = Math.max(r,g,b), chroma = peak-Math.min(r,g,b);
    // Blue ink has a strong peak even at low perceptual luminance.
    const energy = Math.max((peak-120)/135*Math.min(1,chroma/90), (Math.min(r,g,b)-226)/38);
    glow[i+3] = Math.round(data[i+3]!*Math.max(0,energy));
  }
  const [particlePreset,particleColor,strength] = ({
    ark: ['spark-ember','#7CB6FF',.012],
    collage: ['amber-dust','#FFE380',.009],
    live2d: ['jelly-bokeh','#FFB6D0',.014],
  } as const)[doc.family];
  const defaults = sceneDefaults();
  return {
    ...defaults, projectId: doc.docId+'-motion', title: doc.title, width: doc.width, height: doc.height,
    assets: { base: renderedPngDataUri, depth, mask: encodeScenePng(glow,width,height) },
    depthParallax: { ...defaults.depthParallax,strength,cameraBreatheAmp: .009,cameraSwayAmp: .004,aperture: .1 },
    atmosphere: { ...defaults.atmosphere,particlePreset,particleColor },
  };
}
