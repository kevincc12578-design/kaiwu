import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodePng } from '../../../packages/graphic-engine/src/composite.js';
import { parsePsdBuffer, psdToLive2DMeshLayers, singleImageToLive2DMeshLayers } from '../../../packages/live2d-runtime/src/index.js';

const ascii = (s: string) => Array.from(new TextEncoder().encode(s));
const u16 = (n: number) => [n >>> 8 & 255,n & 255];
const u32 = (n: number) => [...u16(n >>> 16), ...u16(n)];
const section = (b: number[]) => [...u32(b.length),...b];
function fixture(raw = false) {
  const channels: number[] = [];
  const records = ['hair_back','face','eye','hand'].flatMap((name,i) => {
    const pascal = [name.length,...ascii(name)];
    while (pascal.length%4) pascal.push(0);
    const unicode = i === 2 ? [...ascii('8BIMluni'),...section([...u32(2),...u16(0x5de6),...u16(0x773c)])] : [];
    const ids = [-1,2,1,0].flatMap((id,k) => {
      const a = k*10;
      const plane = raw ? [0,0,a,a,a,a+1,a+2,a+3] :
        [0,1,0,2,0,5,254,a,128,2,a+1,a+2,a+3];
      channels.push(...plane);
      return [...u16(id),...u32(plane.length)];
    });
    return [...u32(1),...u32(-1),...u32(3),...u32(2),...u16(4),...ids,...ascii('8BIM'),
      ...ascii(i ? 'norm' : 'mul '),170,0,i === 2 ? 2 : 0,0,
      ...section([...u32(0),...u32(0),...pascal,...unicode])];
  });
  const info = section([...u16(-4),...records,...channels]);
  return Uint8Array.from([...ascii('8BPS'),0,1,0,0,0,0,0,0,0,4,...u32(4),...u32(4),0,8,0,3,
    ...u32(0),...u32(0),...section([...info,...u32(0)]),0,0,...Array(64).fill(0)]);
}

describe('PSD import', () => {
  it.each([true,false])('keeps unassociated RGBA and signed bounds, raw=%s', async raw => {
    const psd = await parsePsdBuffer(fixture(raw));
    expect(psd.layers).toHaveLength(4);
    expect(psd.layers[2]).toMatchObject({ left:-1,top:1,name:'左眼',visible:false,width:3,height:2,opacity:170/255 });
    const { assets,layers } = psdToLive2DMeshLayers(psd);
    expect(layers.map(l=>l.deformPreset)).toEqual(['hair-pendulum','head-25d','eye-morph','hand-pulse']);
    expect(layers[0]!.blendMode).toBe('multiply');
    expect(layers[2]!.headBounds).toEqual(layers[1]!.bounds);
    const png = await decodePng(new Blob([Uint8Array.from(atob(assets.psd_0!.split(',')[1]!),c=>c.charCodeAt(0))],
      { type:'image/png' }));
    expect([...png.data]).toEqual([30,20,10,0,30,20,10,0,30,20,10,0,31,21,11,1,32,22,12,2,33,23,13,3]);
  });
  it('rejects invalid signatures, versions, colour modes, truncation, corrupt channel sizes and PackBits', async () => {
    const good = fixture();
    // Last row table is followed by seven PackBits bytes, a four-byte
    // global mask length and the 66-byte flattened preview.
    for (const i of [0,5,23,25,37,69,good.length-77]) {
      const damaged = good.slice();
      damaged[i] = 255;
      await expect(parsePsdBuffer(damaged)).rejects.toThrow(/^INVALID_PSD:/);
    }
    await expect(parsePsdBuffer(good.slice(0,-1))).rejects.toThrow(/^INVALID_PSD:/);
    await expect(parsePsdBuffer(Uint8Array.of(1,2,3))).rejects.toThrow(/^INVALID_PSD:/);
  });
  it('binds the actual Wave 0 PSD including its hidden expression layers', async () => {
    const bytes = readFileSync(new URL('../../../assets/v37/editorial/live2d-parts/sample-seethrough.psd',import.meta.url));
    const psd = await parsePsdBuffer(bytes);
    const { layers } = psdToLive2DMeshLayers(psd);
    expect(psd).toMatchObject({ width:960,height:536,skippedUnsupportedLayers:[] });
    expect(layers.map(l=>l.role)).toEqual(['hair_back','body_torso','face_base','eyes_state_b','eyes_state_a',
      'mouth_closed','mouth_open','hair_front','hands_gesture']);
    expect(layers.filter(l=>!l.visible).map(l=>l.name)).toEqual(['eyes_sweet','mouth_open']);
  });
  it('binds a single source to three continuous 32×32 zones', () => {
    const { layers,assets } = singleImageToLive2DMeshLayers('data:image/png;base64,AAAA',1280,720);
    expect(layers.map(l=>l.singleImageZone)).toEqual(['body','face','hair']);
    expect(layers.every(l=>l.gridCols===32 && l.gridRows===32)).toBe(true);
    expect(Object.keys(assets)).toHaveLength(1);
    expect(()=>singleImageToLive2DMeshLayers('https://example.org/art.png',1,1)).toThrow('INVALID_IMAGE');
  });
});
