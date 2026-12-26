import {createCcsSurface} from '../../../packages/live2d-runtime/src/ccs-surface.js';
import {describe,expect,it} from 'vitest';
import {execFileSync} from 'node:child_process';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {neckSeamCrackPx} from '../../../scripts/v37/motion/rig-qa-metrics.mjs';
import {
  assertHeadRigProject,buildStandaloneHeadRigHtml,createHeadRigPreset,createSkullSurface,
  DEFAULT_SKULL_SURFACE,evaluateHeadRigGeometry,exportHeadRigForCppEngine,
  HEADRIG_EXPRESSION_PRESETS as poses,type HeadRigParamState,type HeadRigPrimitive,
  type HeadRigStage,type Nb3LayeredPackRef,
} from '../../../packages/live2d-runtime/src/index.js';

const bald=createHeadRigPreset(), silver=createHeadRigPreset('silver-frost');
const frame=(delta:Partial<HeadRigParamState>,project=bald) =>
  evaluateHeadRigGeometry(project,{...poses.neutral,...delta});
const get=(mesh:HeadRigPrimitive[],id:string)=>mesh.find(g=>g.id===id)!;
function width(g:HeadRigPrimitive) {
  const xs=g.points.map(p=>p[0]);
  return Math.max(...xs)-Math.min(...xs);
}
describe('SkullSurface',()=>{
  it('samples all sections, mirrors yaw and keeps positive widths even at full downward pitch',()=>{
    for (const angleY of [-1,-.5,0,.5,1]) {
      const skull=createSkullSurface({...poses.neutral,angleX:1,angleY});
      const reverse=createSkullSurface({...poses.neutral,angleX:-1,angleY});
      expect(skull.rows).toHaveLength(15);
      for (let i=0;i<=100;i++) {
        const a=skull.section(i/100),b=reverse.section(i/100);
        expect(a.far).toBeGreaterThanOrEqual(.35);
        expect(a.left).toBeCloseTo(b.right,12);
        expect(a.dx).toBeCloseTo(-b.dx,8);
      }
      const m=frame({angleX:1,angleY}), opposite=frame({angleX:-1,angleY});
      const face=get(m,'face').points,shade=get(m,'profileShade').points;
      face.forEach(([x,y],i)=>{
        const other=get(opposite,'face').points[(48-i)%32]!;
        expect(other[0]).toBeCloseTo(-x,8);
        expect(other[1]).toBeCloseTo(y,8);
      });
      for(let i=0;i<=16;i++) {
        expect(shade[2*i]).toEqual(face[24-i]);
        expect(shade[2*i+1]![0]).toBeGreaterThanOrEqual(shade[2*i]![0]);
      }
      const jaw=createCcsSurface(35,-30*angleY).project(0,(30-251)/206);
      expect(get(m,'jawNeckShadow').points[32]![1]).toBeCloseTo(30-206*jaw[1],8);
      expect(get(m,'jawNeckShadow').clipMaskId).toBe('neck');
    }
  });
  it.each([-1,1])('foreshortens the far eye and follows the upper edge at half blink (%s)',sign=>{
    const side=sign>0?'R':'L',base=get(frame({}),'sclera'+side);
    for (const yaw of [15/35,.5]) {
      const mesh=frame({angleX:sign*yaw,eyeLOpen:.5,eyeROpen:.5});
      const sclera=get(mesh,'sclera'+side),lash=get(mesh,'lash'+side);
      expect(width(sclera)/width(base)).toBeGreaterThan(.85);
      expect(width(sclera)/width(base)).toBeLessThan(1);
      expect(lash.edgeAA).toBe(true);
      expect(lash.points.length).toBeGreaterThanOrEqual(98);
      for(let i=0;i<sclera.points.length;i+=2) {
        const [x,y]=sclera.points[i]!;
        expect(Math.abs(lash.points[i+1]![0]-x)).toBeLessThan(.1);
        expect(Math.abs(lash.points[i+1]![1]-y-1)).toBeLessThan(.05);
      }
    }
  });
  it('uses the actual face and neck masks and preserves the shoulder pivot during roll',()=>{
    const m=frame({angleX:.6,angleZ:1},silver);
    expect(get(m,'bangsShadow-hairCap')).toMatchObject({clipMaskId:'face',opacity:.22});
    expect(get(m,'translucent-browL')).toMatchObject({opacity:.68});
    expect(get(m,'translucent-lashR')).toMatchObject({opacity:.28});
    expect(get(m,'translucent-lashR').zOrder).toBeGreaterThan(get(m,'hairSheen').zOrder);
    expect(frame({}).some(g=>g.id.includes('translucent'))).toBe(false);
    const collar=get(m,'collarInset').points;
    expect((collar[0]![0]+collar[16]![0])/2).toBeCloseTo(1.08);
    expect((collar[0]![1]+collar[16]![1])/2).toBeCloseTo(311);
    expect(get(frame({angleX:.6,angleZ:1,posX:1},silver),'collarInset').points[0]![0]-collar[0]![0]).toBeCloseTo(9);
  });
  it('moves the chin with the eye, nose and mouth at full lift',()=>{
    const up=frame({angleY:1}), base=frame({});
    const ccs=createCcsSurface(0,-30);
    for (const id of ['scleraL','nose','lip','face']) {
      const i=id==='face'?8:0;
      const [x,y]=get(base,id).points[i]!;
      const expected=30-206*ccs.project(x/206,(30-y)/206,id==='scleraL'?'eyeL':'face')[1];
      expect(get(up,id).points[i]![1]).toBeLessThan(y);
      expect(Math.abs(get(up,id).points[i]![1]-expected)).toBeLessThan(id==='lip'?.5:1e-6);
    }
  });
  it.each(['silver-frost','cherry-vamp'] as const)('covers brow centre lines with tapered %s fringe',id=>{
    let minOverlap=1;
    for (const angleY of [-1,0,1]) {
      const mesh=frame({angleY},createHeadRigPreset(id));
      const fringe=mesh.filter(g=>/^bangs-?\d+$/.test(g.id));
      expect(get(mesh,'hairCap').points).toHaveLength(98);
      expect(fringe).toHaveLength(7);
      for (const g of [...fringe,get(mesh,'sideLockL'),get(mesh,'sideLockR')]) {
        expect(g.points.at(-1)).toEqual(g.points.at(-2));
        expect(g.writesMaskId).toBe('bangs');
      }
      for (const side of ['L','R']) {
        const brow=get(mesh,'brow'+side).points;
        expect(get(mesh,'translucent-brow'+side).clipMaskId).toBe('bangs');
        let covered=0;
        for (let i=0;i<brow.length;i+=2) {
          const [x,top]=brow[i]!, y=(top+brow[i+1]![1])/2;
          // Intersect each actual strip with this brow sample's scanline.
          if (fringe.some(({points:p})=>p.some(([l,t],j)=>{
            if (j%2 || j+3>=p.length || y<t || y>p[j+2]![1]) return false;
            const f=(y-t)/(p[j+2]![1]-t);
            return x>=l*(1-f)+p[j+2]![0]*f && x<=p[j+1]![0]*(1-f)+p[j+3]![0]*f;
          }))) covered++;
        }
        const overlap=covered*2/brow.length;
        minOverlap=Math.min(overlap,minOverlap);
        expect(overlap).toBeGreaterThanOrEqual(.25);
      }
    }
    console.info(id,{minOverlap});
  });
  it('preserves normal thickness under all vowels, yaw, roll and skew',()=>{
    const shapes=new Set<string>();
    for (const key of ['neutral','vowel-a','vowel-i','vowel-u','vowel-e','vowel-o'] as const) {
      const m=frame({...poses[key],angleX:.8,angleY:-.65,angleZ:-.6,mouthSkew:.9});
      shapes.add(JSON.stringify(get(m,'lip').points));
      for(const g of m.filter(g=>g.id==='lip'||g.id==='lowerLip')) for(let i=0;i<g.points.length;i+=2) {
        const [x,y]=g.points[i]!, [a,b]=g.points[i+1]!;
        expect(Math.hypot(x-a,y-b)).toBeCloseTo(g.id==='lip'?4.7:3,7);
      }
    }
    expect(shapes.size).toBe(6);
  });
});

const dataUri='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const part={dataUri,pivot:[.5,.5] as const,zBase:0};
const pack:Nb3LayeredPackRef={
  schemaVersion:'3.7.6-nb3-pack',canvasWidth:1,canvasHeight:1,faceCenter:[.5,.5],eyeLCenter:[.36,.49],
  eyeRCenter:[.64,.49],mouthCenter:[.5,.7],collarTopY:.875,parts:{
    faceBase:part,body:part,hairFront:part,rearHair:part,hairSideL:part,hairSideR:part,
    eyeScleraL:part,eyeUpperLashL:part,eyeIrisL:part,eyeHighlightL:part,browL:part,
  },
};
const project={...bald,layeredPack:pack,skullSurface:DEFAULT_SKULL_SURFACE};
const registered={...bald,projectId:'registered',layeredPack:{...pack,canvasWidth:720,canvasHeight:720,
  parts:{...pack.parts,background:part,eyeScleraR:part}}};
const bounds={faceBase:[126,60,594,625],body:[0,525,720,720],
  eyeScleraL:[194,325,324,381],eyeScleraR:[396,325,526,381]};
describe('projection and attachment',()=>{
  it.each([bald,silver,registered])('keeps pitch depth and neck coverage for $projectId',model=>{
    const at=(pitch:number,yaw=0)=>evaluateHeadRigGeometry(model,
      {...poses.neutral,angleY:pitch/30,angleX:yaw/35},undefined,{bounds,edges:{}});
    const alpha={data:new Uint8Array(720*720*4).fill(255),width:720,height:720};
    function depth(pitch:number,yaw=0) {
      const m=at(pitch,yaw);
      const face=m.filter(g=>g.writesMaskId==='face').flatMap(g=>g.points);
      const bottom=Math.max(...face.map(p=>p[1])), edge=face.filter(p=>p[1]===bottom);
      // The far corner of the synthetic rectangular texture can be its
      // lowest point in perspective. Track the chin by the central source UV.
      const last=m.filter(g=>g.writesMaskId==='face').at(-1)!;
      const chin=last.uv ? last.points[last.points.length/2]! :
        [edge.reduce((sum,p)=>sum+p[0],0)/edge.length,bottom];
      expect(neckSeamCrackPx(m,chin,1,{body:alpha,faceBase:alpha})).toBe(0);
      const [left,right]=['L','R'].map(s=>{
        const points=get(m,'sclera'+s).points;
        return [0,1].map(i=>{
          const values=points.map(p=>p[i]!);
          return (Math.min(...values)+Math.max(...values))/2;
        });
      }) as [[number,number],[number,number]];
      expect(Math.abs(Math.atan2(right[1]-left[1],right[0]-left[0])*180/Math.PI)).toBeLessThan(1.5);
      return bottom-(left[1]+right[1])/2;
    }
    const up=depth(23),front=depth(0),stretch=up/depth(-23);
    expect(stretch).toBeGreaterThanOrEqual(.78);
    expect(stretch).toBeLessThanOrEqual(1.15);
    expect(up/front).toBeLessThanOrEqual(1.05);
    expect(depth(30)/front).toBeLessThanOrEqual(1.02);
    for (const sign of [-1,1]) {
      depth(23,sign*30); depth(-23,sign*30);
      const id=sign>0?'scleraR':'scleraL';
      const ratio=width(get(at(0,sign*15),id))/width(get(at(0),id));
      expect(ratio).toBeGreaterThan(.85);
      expect(ratio).toBeLessThan(1);
    }
    console.info(model.projectId,{stretch,upChinRatio:up/front});
  });
  it.each([-1,1])('locks background and the lower garment at roll %s',angleZ=>{
    const m=evaluateHeadRigGeometry(registered,{...poses.neutral,angleZ,posX:1,posY:-1,posZ:1,bodyAngleZ:angleZ},
      undefined,{bounds,edges:{}});
    const top=get(m,'body').points;
    expect(top[0]![1]).toBeCloseTo(top.at(-2)![1],8);
    expect(Math.abs(top[16]![0])).toBeGreaterThan(40);
    for(const g of m.filter(g=>g.texture==='body'||g.texture==='background')) {
      expect(g.world).toBe(true);
      g.uv!.forEach(([u,v],i)=>{
        if (g.texture==='body' && v*720<525+195*.75) return;
        const zoom=g.texture==='background'?1.07:1;
        expect(g.points[i]![0]).toBeCloseTo((u*720-360)*zoom,7);
        expect(g.points[i]![1]).toBeCloseTo((v*720-360)*zoom,7);
      });
    }
    for (const id of ['collar','collarInset','brooch'])
      expect(get(frame({angleZ}),id).points).toEqual(get(frame({}),id).points);
  });
});
describe('NB3 full-canvas skinning',()=>{
  it('pins the rear patch to the same scalp and retains a lid when an eye is a single image',()=>{
    const parts={...pack.parts,hairShadowPatch:part,eyeScleraR:part};
    const m=frame({angleX:1,angleY:.6,eyeROpen:0},{...project,layeredPack:{...pack,parts}});
    expect(get(m,'hairShadowPatch').uv).toEqual(get(m,'rearHair').uv);
    expect(get(m,'hairShadowPatch').points[12]![0]).toBeGreaterThan(get(m,'rearHair').points[12]![0]);
    expect(m.some(g=>g.id==='noseProfileLine')).toBe(false);
    expect(get(m,'lashR')).toMatchObject({fade:'stroke',opacity:.78});
    expect(get(m,'lidCreaseR')).toMatchObject({fade:'stroke',opacity:.28});
    expect(get(m,'lashL').texture).toBe('eyeUpperLashL');
    const mesh=evaluateHeadRigGeometry(registered,poses.neutral,undefined,{bounds,edges:{},lipHex:'#ac6655'});
    const lip=get(mesh,'lip');
    const wash=get(mesh,'lipWash');
    expect(wash).toMatchObject({color:lip.color,fade:'stroke',opacity:.42});
    expect(wash.points[65]![1]-wash.points[64]![1]).toBeGreaterThan(wash.points[1]![1]-wash.points[0]![1]);
    expect(get(mesh,'jawNeckShadow')).toMatchObject({fade:'inside',clipMaskId:'neck'});
    expect(lip).toMatchObject({color:'#ac6655',fade:'stroke',opacity:.72});
    expect(lip.points[65]![1]-lip.points[64]![1]).toBeCloseTo(1.35*201.6/206);
    expect(get(m,'lashR').points[64]).not.toEqual(get(m,'lashR').points[65]);
  });
  it('keeps UVs stationary while deforming the face, hair, lashes and iris independently',()=>{
    const m=frame({},project),turn=frame({angleX:.8,eyeLOpen:.4},project);
    for (const key of ['faceBase','hairFront','hairSideL','rearHair','eyeUpperLashL']) {
      const a=m.filter(g=>g.texture===key && !g.clipMaskId), b=turn.filter(g=>g.texture===key && !g.clipMaskId);
      expect(a.length).toBe(key==='faceBase'?14:key==='eyeUpperLashL'?1:12);
      expect(a.map(g=>g.uv)).toEqual(b.map(g=>g.uv));
      expect(a.map(g=>g.points)).not.toEqual(b.map(g=>g.points));
    }
    expect(get(m,'scleraL').writesMaskId).toBe('eyeL');
    expect(get(m,'irisL').clipMaskId).toBe('eyeL');
    expect(get(m,'glintL').clipMaskId).toBe('eyeL');
    expect(get(m,'translucent-lashL')).toMatchObject({texture:'eyeUpperLashL',clipMaskId:'bangs',uv:get(m,'lashL').uv});
    expect(get(m,'translucent-browL').texture).toBe('browL');
  });
  it('embeds PNGs in the offline player and exports relative C++ assets',()=>{
    const html=buildStandaloneHeadRigHtml(project);
    expect(html).toContain(dataUri);
    expect(html).toContain('fwidth');
    expect(html).not.toMatch(/https?:\/\//);
    const zip=exportHeadRigForCppEngine(project);
    const disk=JSON.parse(zip.projectJson);
    assertHeadRigProject(disk);
    expect(zip.files[disk.layeredPack!.parts.faceBase!.path!]).toBe(dataUri);
    expect(zip.projectJson).not.toContain('data:image');
    expect(buildStandaloneHeadRigHtml(disk,zip.files)).toContain(dataUri);
    expect(disk.layeredPack!.parts.faceBase!.dataUri).toBeUndefined();
  });
  it('rejects out-of-range channels, unsafe paths and malformed anchors',()=>{
    for (const bad of [
      {...project,defaultParams:{...poses.neutral,mouthFunnel:-.01}},
      {...project,skullSurface:{...DEFAULT_SKULL_SURFACE,backRimMaxWidthPx:29}},
      {...project,layeredPack:{...pack,mouthCenter:[-.1,0]}},
      {...project,layeredPack:{...pack,parts:{faceBase:{...part,path:'../input.png'}}}},
    ]) expect(()=>assertHeadRigProject(bad)).toThrow('INVALID_HEADRIG_PROJECT');
  });
});

describe('registered cinema layers',()=>{
  const cyber=createHeadRigPreset('cyber-rain-live2d');
  const at=(delta:Partial<HeadRigParamState>={})=>frame(delta,cyber);
  it('keeps the far iris and aperture on a shared socket at a 30 degree turn',()=>{
    const rest=at();
    for (const side of ['L','R']) {
      const turned=at({angleX:(side==='L'?-30:30)/35});
      const ratio=(id:string)=>width(get(turned,id+side))/width(get(rest,id+side));
      expect(ratio('sclera')).toBeGreaterThan(.55);
      expect(Math.abs(ratio('iris')-ratio('sclera'))).toBeLessThan(.02);
      expect(ratio('iris')).toBeLessThan(1);
    }
  });
  it('accepts background JPEGs without relaxing part or path validation',()=>{
    expect(cyber).toMatchObject({width:1280,height:720,fps:60,recipe:{presetId:'cyber-rain-live2d'}});
    expect(Object.keys(cyber.layeredPack!.parts)).toHaveLength(24);
    const bg={...part,path:'parts/00_background.jpg',dataUri:'data:image/jpeg;base64,/9j/AA=='};
    const candidate={...project,layeredPack:{...pack,parts:{background:bg,mouth:part,headwearL:part,headwearR:part}}};
    assertHeadRigProject(candidate);
    const zip=exportHeadRigForCppEngine(candidate);
    expect(zip.files['parts/background.jpg']).toBe(bg.dataUri);
    for (const parts of [{mouth:bg},{background:{...bg,path:'../parts/00_background.jpg'}},
      {background:{...bg,dataUri:'data:image/jpeg;base64,iVBORw0KGgo='}}]) {
      expect(()=>assertHeadRigProject({...candidate,layeredPack:{...pack,parts}})).toThrow('INVALID_HEADRIG_PROJECT');
    }
  });
  it('renders original lips through the closed threshold and splits the 12 by 4 mesh at the ink seam',()=>{
    for (const mouthOpen of [0,.04,.041,.82]) {
      const m=at({mouthOpen,angleX:.35,mouthForm:.88});
      const lips=m.filter(g=>g.texture==='mouth');
      expect(lips).toHaveLength(4);
      expect(lips.every(g=>g.points.length===26 && g.uv?.length===26)).toBe(true);
      expect(m.some(g=>['lip','lipWash','lowerLip'].includes(g.id))).toBe(false);
      expect(lips[1]!.uv![13]).toEqual(lips[2]!.uv![12]);
      const gap=lips[2]!.points[12]![1]-lips[1]!.points[13]![1];
      expect(gap>0).toBe(mouthOpen>.04);
      if (mouthOpen>.04) {
        expect(get(m,'mouth').writesMaskId).toBe('mouth');
        for (const key of ['tongue','teeth']) expect(get(m,key).clipMaskId).toBe('mouth');
      } else expect(m.some(g=>g.writesMaskId==='mouth')).toBe(false);
    }
    const shapes=new Set(['neutral','vowel-a','vowel-i','vowel-u','vowel-e','vowel-o'].map(key=>
      JSON.stringify(at(poses[key as keyof typeof poses]).filter(g=>g.texture==='mouth').map(g=>g.points))));
    expect(shapes.size).toBe(6);
  });
  it('anchors both hooks, keeps the original lash through closure and overscans all extreme poses',()=>{
    const neutral=at(),roll=at({angleZ:1});
    expect(roll.some(g=>g.texture==='headwear')).toBe(false);
    for (const side of ['L','R'] as const) {
      const e=get(roll,'headwear'+side),a=e.points[0]!,b=e.points[1]!;
      expect(a[0]).toBeCloseTo(b[0],6);
      expect(a).not.toEqual(get(neutral,e.id).points[0]);
      const wink=at({['eye'+side+'Open']:0});
      expect(get(wink,'lash'+side).texture).toBe('eyeUpperLash'+side);
      expect(get(wink,'lash'+side).points).toHaveLength(130);
      expect(get(wink,'lash'+side).points).not.toEqual(get(neutral,'lash'+side).points);
    }
    for (const angleX of [-1,1]) for (const angleY of [-1,1]) {
      const m=at({angleX,angleY,angleZ:1}),bg=get(m,'background');
      expect(bg.world).toBe(true);
      expect(width(bg)).toBeCloseTo(1280*1.07,6);
      const unit=cyber.ccsAnchors!.ipdPx/206;
      expect(bg.points[0]![0]).toBeCloseTo(-640*1.07-16*angleX*unit,6);
      expect(bg.points[0]![1]).toBeCloseTo(-360*1.07+9*angleY*unit,6);
      for (const key of ['hairFront','rearHair','hairShadowPatch','hairSideL','hairSideR']) {
        const hair=get(m,key+'-skirt');
        expect(hair.uv!.every(pt=>pt[1]===0)).toBe(true);
        expect(hair.points.filter((_,i)=>i%2===0).every(pt=>pt[1]<-360)).toBe(true);
      }
    }
  });
});

// Build the local engine first to enable the offline Windows GPU comparison.
const native=resolve(process.env.KAIWU_ENGINE_TESTS ?? 'native/kaiwu-motion-engine/bin/engine_tests.exe');
it.runIf(process.platform==='win32' && existsSync(native))('compares 50 WebGL2 and D3D11 poses with per-frame RGB MAD < 0.5/255',async()=>{
  const {chromium}=await import('playwright-core');
  const browser=await chromium.launch({channel:'chrome'});
  const scratch=await mkdtemp(join(tmpdir(),'kw37-dual-'));
  try {
    const page=await browser.newPage({offline:true});
    await page.setContent(buildStandaloneHeadRigHtml(silver));
    const layers=await page.evaluate(()=>{
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=144;
      const c=canvas.getContext('2d')!;
      function layer(x:number,y:number,w:number,h:number,color:string) {
        c.clearRect(0,0,144,144);
        c.fillStyle=color;
        c.fillRect(x,y,w,h);
        return {dataUri:canvas.toDataURL(),pivot:[.5,.5] as const,zBase:0};
      }
      return {
        background:layer(0,0,144,144,'#dfecff'),body:layer(0,108,144,36,'#64aabe'),
        faceBase:layer(30,8,84,114,'#ffdfd7'),hairFront:layer(25,10,94,50,'#956583'),
        eyeScleraL:layer(40,64,24,12,'#ffffff'),eyeUpperLashL:layer(40,62,24,2,'#45334a'),
        eyeScleraR:layer(80,64,24,12,'#493955'),browL:layer(41,56,21,2,'#512535'),
      };
    });
    const painted={...registered,layeredPack:{...pack,canvasWidth:144,canvasHeight:144,parts:layers}};
    const grid=[-23,-12,0,12,23].flatMap(y=>[-30,-15,0,15,30].map(x=>
      ({...poses.neutral,angleX:x/35,angleY:y/30})));
    const turns=Array.from({length:10},(_,i)=>({...poses.neutral,angleZ:i%2?1:-1,
      angleX:Math.sin(i),angleY:Math.cos(i),eyeROpen:i/10,mouthOpen:(i%5)/5,bodyAngleZ:i/5-1}));
    const lifted=turns.slice(0,5).map((p,i)=>({...p,angleY:[-1,-23/30,0,23/30,1][i]!,angleZ:0}));
    const blinks=turns.map((p,i)=>({...p,angleX:-p.angleX,eyeLOpen:i/10,mouthSkew:i/5-1}));
    let n=0;
    for (const [model,inputs] of [[silver,grid],[createHeadRigPreset('cherry-vamp'),turns],
      [bald,lifted],[painted,blinks]] as const) {
      const frames=await page.evaluate(async({model,inputs})=>{
        const rig=(window as unknown as {__KAIWU_HEADRIG__:{pause():void,stage:HeadRigStage}}).__KAIWU_HEADRIG__;
        rig.pause();
        await rig.stage.setProject(model);
        return inputs.map(p=>{
          if (rig.stage.renderFrame(p).backend!=='webgl2') throw Error('WebGL2 unavailable');
          return rig.stage.capturePngDataUri().split(',')[1]!;
        });
      },{model,inputs});
      for (const [i,p] of inputs.entries()) {
        await writeFile(join(scratch,n+'.png'),Buffer.from(frames[i]!,'base64'));
        await writeFile(join(scratch,n+'.json'),JSON.stringify({...model,defaultParams:p}));
        n++;
      }
    }
    expect(n).toBe(50);
    const result=JSON.parse(execFileSync(native,['--webgl-50',scratch],{windowsHide:true,encoding:'utf8'}));
    console.info(result);
    expect(result.poses).toBe(50);
    expect(result.maxMad8).toBeLessThan(.5);
  } finally {
    await browser.close();
    await rm(scratch,{recursive:true,force:true});
  }
},20000);
