import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { describe,expect,it } from 'vitest';
import { buildGridMesh, buildCherryKissMeshLayers, buildWebGLLive2DRuntimeScript, deformMeshVertices,
  evaluateLive2DState, mountWebGLLive2DStage, type Live2DTexturedMeshLayer } from '../../../packages/live2d-runtime/src/index.js';
import { createLive2DCherryKissDoc } from '../../../packages/graphic-engine/src/editorial/packs/live2d-pack.js';
import { cherryKissParts } from '../../../packages/graphic-engine/src/editorial/cherry-kiss-rig.js';
import { createArkPackDoc } from '../../../packages/graphic-engine/src/editorial/packs/ark-pack.js';
import { autoMatteRgba } from '../../../packages/graphic-engine/src/editorial/matting.js';
import { decodePng } from '../../../packages/graphic-engine/src/composite.js';

const doc = createLive2DCherryKissDoc();
const layers = buildCherryKissMeshLayers(doc);
const find = (role: Live2DTexturedMeshLayer['role']) => layers.find(l=>l.role===role)!;
const mesh = buildGridMesh(32,32);
const state = (t: number) => evaluateLive2DState(doc.live2d!,t);

describe('Live2D mesh', () => {
  it('registers every bundled crop at its original position', () => {
    const path = new URL('../../../assets/v37/editorial/live2d-parts/manifest.json', import.meta.url);
    const { parts } = JSON.parse(readFileSync(path, 'utf8'));
    expect(parts).toMatchObject(cherryKissParts);
  });
  it('tessellates without wrapping and rejects oversized Uint16 grids', () => {
    expect(mesh.baseUv.length).toBe(33*33*2);
    expect(mesh.indices).toBeInstanceOf(Uint16Array);
    expect(mesh.indices.length).toBe(2048*3);
    expect(Math.max(...mesh.indices)).toBe(1088);
    expect([...mesh.baseUv.slice(-2)]).toEqual([1,1]);
    expect(()=>buildGridMesh(256,256)).toThrow();
    expect(()=>buildGridMesh(-1,0)).toThrow();
  });
  it('replays the three poses with identical face/eye/lip vertex registration', () => {
    const before = mesh.baseUv.slice();
    const frames = [.14,2.85,5.7].map(t => {
      const xy = deformMeshVertices(mesh,find('face_base'),state(t),t);
      for (const role of ['eyes_state_a','mouth_closed'] as const)
        expect(deformMeshVertices(mesh.baseUv,find(role),state(t),t)).toEqual(xy);
      return xy.join(',');
    });
    expect(new Set(frames).size).toBe(3);
    expect(mesh.baseUv).toEqual(before);
    expect(find('eyes_state_a').softMasks).toHaveLength(2);
    expect(find('mouth_closed').secondaryAssetKey).toBe('duality-fang');
  });
  it('anchors roots while the spring and fine waves move the tips', () => {
    const l = find('hair_front');
    const a = deformMeshVertices(mesh,l,state(1),1);
    const b = deformMeshVertices(mesh,l,{ ...state(1),ParamHairSway:1 },2);
    expect(a.slice(0,66)).toEqual(b.slice(0,66));
    expect(a.at(-2)).not.toEqual(b.at(-2));
  });
  it('embeds both shaders and only offline assets in a syntactically closed script', () => {
    const script = buildWebGLLive2DRuntimeScript(doc,layers.map(l=>({ ...l,name:'</script>' })));
    expect(script.match(/<\/script>/g)).toHaveLength(1);
    expect(script).toContain('uTexSecondary');
    expect(script).toContain('drawElements');
    expect(script).not.toMatch(/fetch\(|XMLHttpRequest|<script src|\beval\(/);
    expect(()=>new Script(script.slice(8,-9))).not.toThrow();
    expect(()=>buildWebGLLive2DRuntimeScript({ ...doc,assets:{} },layers)).toThrow('INVALID_LIVE2D_ASSET');
  });
  it('reports the real fallback backend and does not claim nonexistent triangles', async () => {
    const canvas = { getContext: (kind:string) => kind === '2d' ? { clearRect(){} } : null,
      addEventListener(){},removeEventListener(){} } as unknown as HTMLCanvasElement;
    const stage = mountWebGLLive2DStage(canvas,doc,[]);
    await stage.ready;
    expect(stage.renderFrame(0)).toMatchObject({ backend:'canvas2d-fallback',fallbackReason:'webgl2-unavailable',
      meshTriangleCount:0,activeLayerCount:0 });
    stage.dispose();
    expect(()=>stage.renderFrame(1)).toThrow('STAGE_DISPOSED');
  });
});

describe('ink on cobalt', () => {
  it('removes enclosed paper only when requested and preserves dark and coloured edges', () => {
    const bytes = new Uint8Array(21*21*4).fill(255);
    const p = (x:number,y:number)=>4*(21*y+x);
    for(let i=4;i<=16;i++) for (const j of [4,16]) {
      bytes.set([10,10,10,255],p(i,j)); bytes.set([10,10,10,255],p(j,i));
    }
    bytes.set([170,180,255,255],p(6,6));
    expect(autoMatteRgba(21,21,bytes,{cropPaddingRatio:0}).data[p(10,10)+3]).toBe(255);
    const {data} = autoMatteRgba(21,21,bytes,{clearInteriorHoles:true,cropPaddingRatio:0,feather:0});
    expect(data[p(10,10)+3]).toBe(0);
    expect(data[p(4,4)+3]).toBe(255);
    expect(data[p(6,6)+3]).toBe(255);
    expect(createArkPackDoc('ark-branch-bird').layers.find(l=>l.id==='layer_subject_branch')?.blendMode).toBe('multiply');
  });
  it('cleans opaque white islands even in the already transparent Wave asset', async () => {
    const file = readFileSync(new URL('../../../assets/v37/editorial/packs/ink-branch.png',import.meta.url));
    const {width,height,data} = await decodePng(new Blob([file],{type:'image/png'}));
    const out = autoMatteRgba(width,height,data,{clearInteriorHoles:true});
    expect(out.before.borderTransparencyRatio).toBe(1);
    expect(out.applied).toBe(true);
    expect(out.after.overallTransparencyRatio).toBeGreaterThan(out.before.overallTransparencyRatio);
    let white = 0;
    for(let p=0;p<data.length;p+=4) if (out.data[p+3]!>240 && Math.min(data[p]!,data[p+1]!,data[p+2]!)>=252) white++;
    expect(white).toBe(0);
  });
});
