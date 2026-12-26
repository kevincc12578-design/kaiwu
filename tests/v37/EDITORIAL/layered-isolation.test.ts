import {it,expect} from 'vitest';
import {chromium} from 'playwright-core';
import {assertLayeredWallpaperProject,type LayeredWallpaperV1} from '../../../packages/live2d-runtime/src/layered-wallpaper-schema.js';
import {evaluateLayerMotion} from '../../../packages/live2d-runtime/src/layered-wallpaper-stage.js';
import {comparePixels,staticPass,hasHole} from '../../../scripts/v37/motion/verify-layered-isolation.mjs';
import {previewHtml} from '../../../scripts/v37/motion/build-layered-preview-html.mjs';

function fixture():LayeredWallpaperV1{
  const kinds=['camera_bg','head_base','pendulum_rigid','ribbon_chain'] as const;
  return {
    schemaVersion:'3.7.7-layered-wallpaper-v1',projectId:'test',title:'</script> isolation',
    width:64,height:64,durationSec:6,fps:60,sourceImagePath:'source.png',isolationRois:[],
    provenance:{mode:'stub-offline',gflowVersion:'stub',sourceMode:'external-image',sourceSha256:'a'.repeat(64),
      stageTimingsSec:{},gflowCallCount:{t2i:0,layers:0,i2i:0},warnings:[]},
    layers:(['background_clean','subject_body','pendant_left','hair_left'] as const).map((role,i)=>({
      role,id:role,label:role,zIndex:i,imagePath:role+'.png',visibleByDefault:true,bboxPx:[0,0,64,64],
      alphaCoverageRatio:.3,registrationResidualPx:.2,
      anchor:{parentLayerId:i>1?'subject_body':null,pivotPx:[32,12],tipPx:[32,54],inheritParentMotion:i>1?1:0},
      motion:{kind:kinds[i]!,maxAngleDeg:12,stiffness:36,damping:.65,phaseOffsetRad:0,segments:i===3?6:1,cyclesPerLoop:2},
      holeAudit:{evaluated:false,externalContours:0,interiorHoleCount:0,interiorHolePixels:0,filledHoleRisk:false,edgeSpillScore:0},
      backingAudit:{status:'VERIFIED_CLEAN',maxAllowedSwingScale:1,occlusionCoveragePx:0,
        backingResidualScore:0,inpaintTriggered:false,inpaintColorDeltaMad:0}
    }))
  };
}
it('rejects cycles, dangling anchors, bounds, duplicate ids and invalid audit values',()=>{
  assertLayeredWallpaperProject(fixture());
  for(const mutate of [
    (p:LayeredWallpaperV1)=>p.layers[1]!.anchor.parentLayerId='pendant_left',
    (p:LayeredWallpaperV1)=>p.layers[2]!.anchor.parentLayerId='missing',
    (p:LayeredWallpaperV1)=>p.layers[2]!.anchor.pivotPx[0]=64,
    (p:LayeredWallpaperV1)=>p.layers[2]!.id='subject_body',
    (p:LayeredWallpaperV1)=>p.layers[1]!.registrationResidualPx=NaN,
    (p:LayeredWallpaperV1)=>p.layers[2]!.backingAudit.maxAllowedSwingScale=-1
  ]){
    const p=fixture();mutate(p);expect(()=>assertLayeredWallpaperProject(p)).toThrow();
  }
});
it('inherits the head once, freezes the rest, clamps even a manual override',()=>{
  const p=fixture(),child=p.layers[2]!,pose={headDx:7,headDy:2,headRollDeg:5};
  const overrideAnglesDeg={[child.id]:30};
  expect(evaluateLayerMotion(p,child,0,{overrideAnglesDeg},pose)).toMatchObject({dx:7,dy:2,roll:5,swing:30});
  const opts={overrideAnglesDeg,soloDrivenLayerIds:[child.id]};
  for(const l of p.layers.filter(l=>l!==child)){
    expect(evaluateLayerMotion(p,l,1,opts,pose)).toMatchObject({dx:0,dy:0,roll:0,swing:0});
  }
  child.backingAudit.status='NEEDS_INPAINT';
  expect(evaluateLayerMotion(p,child,0,opts,pose)).toMatchObject({dx:0,dy:0,roll:0,swing:7.5});
  child.backingAudit.maxAllowedSwingScale=.1;
  expect(evaluateLayerMotion(p,child,0,opts).swing).toBe(3);
});
it('excludes only true occlusion in either frame, rejects empty samples and solid hair',()=>{
  const a=new Uint8Array(16),b=a.map(()=>9);b[8]=b[9]=b[10]=1;
  expect(comparePixels(a,b,[5,0,4,0],[0,5,0,0])).toEqual({changed:1,total:2});
  expect(staticPass({total:0,changed:0})).toBe(false);
  const mask=new Uint8Array(25).fill(255);
  expect(hasHole(mask,5,5)).toBe(false);mask[12]=0;
  expect(hasHole(mask,5,5)).toBe(true);
});
it('renders an offline D inspector and detects real single-image UV drag on the same angle',async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
  try{
    const page=await browser.newPage({offline:true});
    const errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
    const p=fixture();
    p.assets=await page.evaluate(()=>{
      const c=document.createElement('canvas');c.width=c.height=64;
      const g=c.getContext('2d')!;
      for(let x=0;x<64;x++){g.fillStyle='rgb('+x*4+',30,60)';g.fillRect(x,0,1,64)}
      const bg=c.toDataURL();
      g.fillStyle='white';g.fillRect(30,12,4,42);
      const source=c.toDataURL();
      g.clearRect(0,0,64,64);const blank=c.toDataURL();
      g.fillRect(30,12,4,42);
      const pendant=c.toDataURL();
      g.clearRect(0,0,64,64);
      g.strokeStyle='white';g.lineWidth=3;
      g.strokeRect(20,12,24,42);
      // A CLI cutout whose tips continue below the bottom of the canvas.
      g.fillRect(4,42,8,22);
      g.fillRect(52,40,12,10);
      return {'source.png':source,'background_clean.png':bg,'subject_body.png':blank,
        'pendant_left.png':pendant,'hair_left.png':c.toDataURL()};
    });
    await page.setContent(previewHtml(p));
    expect(errors).toEqual([]);
    expect(await page.evaluate(()=>(window as any).ready)).toBe(true);
    await page.keyboard.press('d');
    expect(await page.locator('#panel').isVisible()).toBe(true);
    const hair=await page.evaluate(()=>{
      const {stage:s,stop,project,warn}=(window as any).inspector;stop();
      const id='hair_left';
      s.setIsolationOptions({soloDrivenLayerIds:[id],hiddenLayerIds:['pendant_left']});
      s.render(0);
      const base=s.readPixels(),rest=s.renderAlphaMaskForLayer(id);
      project.layers[3].backingAudit.status='NEEDS_INPAINT';warn();
      s.setIsolationOptions({overrideAnglesDeg:{[id]:20}});
      s.render(0);
      const limited=s.readPixels(),current=s.renderAlphaMaskForLayer(id);
      project.layers[3].backingAudit.status='VERIFIED_CLEAN';warn();
      s.setIsolationOptions({overrideAnglesDeg:{[id]:5}});
      s.render(0);
      const reference=s.readPixels();
      s.setIsolationOptions({overrideAnglesDeg:{[id]:12}});
      s.render(0);
      const tail=s.renderAlphaMaskForLayer(id);
      const retainsEdge=tail.slice(63*64).some((a:number)=>a>200);
      const retainsSide=tail.some((a:number,i:number)=>i%64===63&&a>200);
      // Scan interpolated edges as well as the center of the hole.
      let bleed=0;
      for(let angle=-12;angle<=12;angle++){
        s.setIsolationOptions({overrideAnglesDeg:{[id]:angle}});
        s.render(0);
        const rgba=s.readPixels(),mask=s.renderAlphaMaskForLayer(id);
        for(let i=0;i<mask.length;i++){
          if(rest[i]>4||mask[i]>4)continue;
          for(let j=i*4;j<i*4+3;j++)if(Math.abs(base[j]-rgba[j])>1){bleed++;break}
        }
      }
      s.setIsolationOptions({hiddenLayerIds:['hair_left'],overrideAnglesDeg:{}});
      return {retainsEdge,retainsSide,bleed,clamped:limited.every((v:number,i:number)=>v===reference[i]),
        moved:current.some((a:number,i:number)=>a!==rest[i]),hole:rest[32*64+32],
        through:base[4*(32*64+32)]===limited[4*(32*64+32)]};
    });
    expect(hair).toEqual({retainsEdge:true,retainsSide:true,bleed:0,clamped:true,moved:true,hole:0,through:true});
    const frames=await page.evaluate(()=>{
      const {stage:s,stop}=(window as any).inspector;stop();
      const roi=[8,20,16,30],id='pendant_left';
      function draw(angle:number,renderMode='layered'){
        s.setIsolationOptions({soloDrivenLayerIds:[id],overrideAnglesDeg:{[id]:angle},renderMode});
        s.render(0);
        return {rgb:Array.from(s.readPixels(roi)),mask:Array.from(s.renderAlphaMaskForLayer(id,roi))};
      }
      return [draw(0),draw(-20),draw(0,'legacy-single-uv-compare'),draw(-20,'legacy-single-uv-compare')] as const;
    });
    const [a,b,c,d]=frames;
    expect(staticPass(comparePixels(a.rgb,b.rgb,a.mask,b.mask))).toBe(true);
    expect(comparePixels(c.rgb,d.rgb,a.mask,b.mask).changed).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  }finally{await browser.close()}
},10000);
