import {describe,expect,it} from 'vitest';
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync} from 'node:fs';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createCcsSurface,projectCcsPoint} from '../../../packages/live2d-runtime/src/ccs-surface.js';
import {createCcsRegistration,DEFAULT_CCS_SURFACE,assertHeadRigProject,buildStandaloneHeadRigHtml,createHeadRigPreset,evaluateHeadRigGeometry,
  type CcsAnchorsV1,type CcsSurfaceConfigV1,type HeadRigPrimitive,type HeadRigStage} from '../../../packages/live2d-runtime/src/index.js';

const native=resolve(process.env.KAIWU_ENGINE_TESTS??'native/kaiwu-motion-engine/bin/engine_tests.exe');
const windows=process.platform==='win32' && existsSync(native);
const cyber=createHeadRigPreset('cyber-rain-live2d');
const customAnchors:CcsAnchorsV1={
  schemaVersion:'3.7.7-ccs-anchors',ipdPx:185,eyeMidAsset:[.501,.389],eyeAxisRad:.062,
  pivotHeadCcs:[.02,-.21,-.72],pivotNeckCcs:[.05,-1.08,-.54],
  noseTipCcs:[.01,-.42],mouthCenterCcs:[.03,-.87],chinBottomCcs:[.06,-1.27],
  cheekHalfWidthCcs:1.14,jawHalfWidthCcs:.81,isTopBleed:true,evidenceStatus:'VERIFIED',
  yawMaxSafeDeg:26,pitchUpMaxSafeDeg:20,pitchDownMaxSafeDeg:23,
};
const customSurface:CcsSurfaceConfigV1={
  enabled:true,superEllipsePower:2.55,skullDepthRz:.77,noseReliefMax:.085,eyeSocketDepth:-.045,
  mouthProtrusion:.06,maxHeightGradient:.36,animeEyeDamping:.66,farEyeHeightCompress:.2,
  noseShadowMaxOpacity:.13,topBleedSkirtIpd:.33,
  hairShellOffsets:{shadowPatch:.022,hairSide:.079,hairFront:.12,rearHair:-.54},
};
const configured={...cyber,ccsAnchors:customAnchors,ccsSurface:customSurface};
const studio=createHeadRigPreset();
studio.recipe.eyeScale=1;
const views=[[1280,720],[1279,720],[1281,720],[1024,1024],[720,1280]] as const;
const get=(mesh:HeadRigPrimitive[],id:string)=>mesh.find(g=>g.id===id)!;
const span=(g:HeadRigPrimitive,d:number)=>{
  const values=g.points.map(p=>p[d]!);
  return Math.max(...values)-Math.min(...values);
};

describe('CCS projection in IPD',()=>{
  it('preserves every registered vertex and original UV at rest, including optional anchors',()=>{
    const {anchors}=createCcsRegistration(cyber,true);
    const model={...cyber,ccsAnchors:anchors,ccsSurface:DEFAULT_CCS_SURFACE};
    assertHeadRigProject(model);
    expect(()=>assertHeadRigProject({...model,ccsSurface:{rootLock:1}})).toThrow();
    expect(()=>assertHeadRigProject({...model,ccsAnchors:{...model.ccsAnchors,ipdPx:0}})).toThrow();
    const mesh=evaluateHeadRigGeometry(model);
    expect(mesh).toEqual(evaluateHeadRigGeometry(cyber));
    let worst=0;
    for(const g of mesh) if(g.texture && g.texture!=='background' && !g.id.startsWith('bangsShadow-') && !g.id.endsWith('-skirt')) {
      for(const [i,[u,v]] of g.uv!.entries()) {
        const [a,b]=g.points[i]!;
        worst=Math.max(worst,Math.hypot(a-(u-.5)*1280,b-(v-.5)*720));
      }
    }
    console.info({maxRestErrorPx:worst});
    expect(worst).toBeLessThan(1e-6);
    expect(projectCcsPoint(.123,-.44,-1.9)).toEqual([.123,-.44]);
    expect(mesh.some(g=>g.id==='noseRelief')).toBe(false);
    const turn=evaluateHeadRigGeometry(model,{...model.defaultParams,angleX:1});
    expect(get(turn,'noseRelief')).toMatchObject({feather:true,clipMaskId:'face'});
    expect(get(turn,'noseRelief').opacity).toBeLessThanOrEqual(.11);
  });
  it('registers legacy and tilted eyes in IPD and inverts the original basis',()=>{
    const fallback=createCcsRegistration({layeredPack:cyber.layeredPack});
    expect(fallback.anchors).toMatchObject({schemaVersion:'3.7.7-ccs-anchors',yawMaxSafeDeg:28,
      pitchUpMaxSafeDeg:22,pitchDownMaxSafeDeg:24,pivotHeadCcs:[0,-.15,-.82],pivotNeckCcs:[0,-1.18,-.62]});
    expect(fallback.anchors.ipdPx).toBeCloseTo(Math.hypot(181,.5),10);
    expect(fallback.anchors.eyeAxisRad).toBeCloseTo(Math.atan2(.5,181),10);
    expect(DEFAULT_CCS_SURFACE).toEqual({enabled:true,superEllipsePower:2.35,skullDepthRz:.88,
      noseReliefMax:.11,eyeSocketDepth:-.05,mouthProtrusion:.07,maxHeightGradient:.45,
      animeEyeDamping:.62,farEyeHeightCompress:.16,noseShadowMaxOpacity:.12,topBleedSkirtIpd:.25,
      hairShellOffsets:{shadowPatch:.015,hairSide:.055,hairFront:.095,rearHair:-.42}});
    assertHeadRigProject(configured);
    const a=createCcsRegistration(configured);
    const {eyeAxisRad:t,ipdPx,eyeMidAsset:mid}=customAnchors;
    const canonical=a.toCcs(a.X(mid[0]*1280+Math.cos(t)*ipdPx/2),a.Y(mid[1]*720+Math.sin(t)*ipdPx/2));
    expect(canonical[0]).toBeCloseTo(.5,12);
    expect(canonical[1]).toBeCloseTo(0,12);
    const source=a.fromCcs(...a.toCcs(-191,83));
    expect(source[0]).toBeCloseTo(-191,10); expect(source[1]).toBeCloseTo(83,10);
    const rest=evaluateHeadRigGeometry(configured);
    const skirt=get(rest,'hairFront-skirt');
    expect(skirt.points[1]![1]-skirt.points[0]![1]).toBeCloseTo(.33*ipdPx,8);
    const off=evaluateHeadRigGeometry({...configured,ccsAnchors:{...customAnchors,isTopBleed:false}});
    expect(off.some(g=>g.id.endsWith('-skirt'))).toBe(false);
    const pose={...cyber.defaultParams,angleX:.75,angleY:.65,angleZ:.25};
    const mesh=evaluateHeadRigGeometry(configured,pose);
    // The procedural neck is an explicit strip. The painted fixture only
    // acquires its articulated neck after the stage scans the source pixels.
    const neck=(pivotNeckCcs:CcsAnchorsV1['pivotNeckCcs'])=>get(evaluateHeadRigGeometry(
      {...studio,ccsAnchors:{...customAnchors,pivotNeckCcs},ccsSurface:customSurface},pose),'neck');
    expect(neck(customAnchors.pivotNeckCcs).points).not.toEqual(neck([0,-1.18,-.62]).points);
    for(const [field,value,id] of [
      ['eyeAxisRad',0,'scleraL'],['ipdPx',193,'faceBase'],['eyeMidAsset',[.52,.39],'irisR'],
      ['pivotHeadCcs',[0,-.15,-.82],'faceBase'],
      ['mouthCenterCcs',[.14,-.77],'mouthMesh'],['noseTipCcs',[.09,-.31],'noseRelief'],
      ['chinBottomCcs',[.14,-1.04],'faceBase-10'],['cheekHalfWidthCcs',1.32,'faceBase-5'],
      ['jawHalfWidthCcs',.65,'faceBase-12'],
    ] as const) {
      const alternative=evaluateHeadRigGeometry({...configured,ccsAnchors:{...customAnchors,[field]:value}},pose);
      expect(get(mesh,id).points,field).not.toEqual(get(alternative,id).points);
    }
  });
  it('honours the caps, shell offsets, disabled projection and invalidates both cached fields',()=>{
    const make=(cfg=customSurface)=>createCcsSurface(35,-30,9,customAnchors,cfg);
    const original=make(),down=createCcsSurface(35,30,9,customAnchors,customSurface);
    expect(original.theta).toBeCloseTo(26*Math.tanh(35/26)*Math.PI/180,12);
    expect(original.tilt).toBeCloseTo(-20*Math.tanh(30/20)*Math.PI/180,12);
    expect(down.tilt).toBeCloseTo(23*Math.tanh(30/23)*Math.PI/180,12);
    expect(original.shadowGain).toBeCloseTo(.13*Math.sin(original.theta)/Math.sin(26*Math.PI/180),12);
    const disabled=make({...customSurface,enabled:false});
    expect(disabled.project(.34,-.75,'eyeR')).toEqual([.34,-.75]);
    expect(disabled.shadowGain).toBe(0);
    const samples=(c:typeof original)=>Array.from({length:41},(_,i)=>c.height((i-20)/20,-i/40));
    const before=samples(original);
    for(const [field,value] of Object.entries({superEllipsePower:2.2,skullDepthRz:.52,
      noseReliefMax:.03,eyeSocketDepth:-.015,mouthProtrusion:.01,maxHeightGradient:.2})) {
      const changed=make({...customSurface,[field]:value});
      const point=field==='eyeSocketDepth'?[.5,0]:field==='mouthProtrusion'?[.03,-.87]:[.01,-.42];
      expect([...samples(changed),changed.height(point[0]!,point[1]!)],field)
        .not.toEqual([...before,original.height(point[0]!,point[1]!)]);
      expect(samples(make())).toEqual(before);
    }
    for(const [field,layer] of [['shadowPatch','shadow'],['hairFront','front'],['hairSide','side'],['rearHair','rear']] as const) {
      const offsets=customSurface.hairShellOffsets;
      const other=make({...customSurface,hairShellOffsets:{...offsets,[field]:offsets[field]*1.2}});
      expect(other.project(.25,.4,layer)).not.toEqual(original.project(.25,.4,layer));
    }
    for(const cfg of [{animeEyeDamping:.55},{farEyeHeightCompress:.11}])
      expect(make({...customSurface,...cfg}).project(.75,.11,'eyeR')).not.toEqual(original.project(.75,.11,'eyeR'));
  });
  it('rejects malformed registrations and out-of-contract parameters',()=>{
    for(const fields of [{ipdPx:0},{eyeAxisRad:NaN},{eyeMidAsset:[1.01,.5]},{pivotHeadCcs:[0,-.2]},
      {chinBottomCcs:[0,Infinity]},{yawMaxSafeDeg:29},{pitchUpMaxSafeDeg:23},{pitchDownMaxSafeDeg:25},
      {evidenceStatus:'verified'},{jawHalfWidthCcs:0},{isTopBleed:1},{schemaVersion:'3.7.6-nb3-pack'}])
      expect(()=>assertHeadRigProject({...configured,ccsAnchors:{...customAnchors,...fields}})).toThrow();
    for(const fields of [{superEllipsePower:2.61},{maxHeightGradient:.451},{animeEyeDamping:.54},
      {farEyeHeightCompress:.23},{noseShadowMaxOpacity:.141},{hairShellOffsets:{rearHair:-.2}},{enabled:0}])
      expect(()=>assertHeadRigProject({...configured,ccsSurface:{...customSurface,...fields}})).toThrow();
  });
  it('bounds the reconstructed gradient, orientation and condition number through 141 yaw samples',()=>{
    let minDet=Infinity,maxK=0,gradient=0;
    const h=1e-5;
    const {height}=createCcsSurface();
    for(let i=-120;i<=120;i++) for(let j=-145;j<=120;j++) {
      const x=i/87,y=j/87;
      gradient=Math.max(gradient,Math.hypot(height(x+h,y)-height(x-h,y),height(x,y+h)-height(x,y-h))/(2*h));
    }
    for(let j=-70;j<=70;j++) {
      const ccs=createCcsSurface(j/2);
      for(let a=-12;a<=12;a++) for(let b=-13;b<=10;b++) {
        const x=a/10,y=b/10;
        const [u,v]=ccs.project(x,y),[r,s]=ccs.project(x+h,y),[m,n]=ccs.project(x,y+h);
        const xx=(r-u)/h,yx=(s-v)/h,xy=(m-u)/h,yy=(n-v)/h;
        const det=xx*yy-xy*yx,q=(xx*xx+xy*xy+yx*yx+yy*yy)/(2*det);
        minDet=Math.min(minDet,det);
        maxK=Math.max(maxK,q+Math.sqrt(Math.max(0,q*q-1)));
      }
    }
    console.info({gradient,minDet,maxK});
    expect(gradient).toBeLessThanOrEqual(.45);
    expect(minDet).toBeGreaterThan(0);
    expect(maxK).toBeLessThanOrEqual(2.2);
  });
  it('smoothly narrows the actual far aperture with eyelid height and cheek clearance',()=>{
    for(const model of [studio,cyber]) for(const s of [-1,1]) {
      let prevW=Infinity,prevH=Infinity,frontW=0,frontH=0,width25=0;
      for(let j=0;j<=70;j++) {
        const mesh=evaluateHeadRigGeometry(model,{...model.defaultParams,angleX:s*j/70});
        const eye=get(mesh,s<0?'scleraL':'scleraR'),w=span(eye,0),h=span(eye,1);
        if(j===0) {frontW=w;frontH=h;}
        if(j===50) width25=w;
        if(j===60) {
          expect(h/frontH).toBeGreaterThanOrEqual(.85);
          expect(h/frontH).toBeLessThanOrEqual(.99);
        }
        if(j===70) expect(width25-w).toBeGreaterThan(.015*frontW);
        expect(w).toBeLessThan(prevW);
        expect(h).toBeLessThan(prevH);
        if(j) expect(h/prevH).toBeGreaterThan(.99);
        const edge=Math.max(...mesh.filter(g=>g.writesMaskId==='face').flatMap(g=>g.points.map(p=>p[0]*s)));
        expect(edge-Math.max(...eye.points.map(p=>p[0]*s))).toBeGreaterThan(10);
        prevW=w; prevH=h;
      }
    }
  });
  it('matches all character trajectories under continuous contain and cover framing',()=>{
    const ipd=cyber.ccsAnchors!.ipdPx;
    let worst=0;
    for(const angleX of [-1,-.7,-.2,0,.2,.7,1]) {
      let reference:number[]|undefined,source:Float64Array|undefined;
      for(const [width,height] of views) {
        const model={...cyber,width,height},pose={...model.defaultParams,angleX};
        const inputs:number[]=[];
        const capture:typeof createCcsSurface=(...args)=>{
          const surface=createCcsSurface(...args);
          return {...surface,project:(x,y,layer)=>{
            inputs.push(x,y);
            return surface.project(x,y,layer);
          }};
        };
        const mesh=evaluateHeadRigGeometry(model,pose,undefined,undefined,undefined,capture);
        const raw=Float64Array.from(inputs);
        source??=raw;
        expect(Buffer.from(raw.buffer).equals(Buffer.from(source.buffer))).toBe(true);
        const scale=720/Math.min(width,height),fit=Math.min(width/1280,height/720)*scale;
        const bg=get(mesh,'background');
        expect(span(bg,0)).toBeCloseTo(1280*Math.max(width/1280,height/720)*1.07*scale,7);
        const points=mesh.filter(g=>g.texture!=='background'&&!g.id.startsWith('bokeh'))
          .flatMap(g=>g.points.flat()).map(x=>x/(fit*ipd));
        reference??=points;
        expect(points.length).toBe(reference.length);
        for(let i=0;i<points.length;i++) worst=Math.max(worst,Math.abs(points[i]!-reference[i]!));
        if(angleX) for(const id of ['rearHair',angleX<0?'irisL':'irisR']) {
          const g=get(mesh,id),dx=g.points[12]![0]/fit-(g.uv![12]![0]-.5)*1280;
          expect(Math.sign(dx)).toBe(Math.sign(angleX)*(id==='rearHair'?-1:1));
        }
      }
    }
    console.info({maxTrajectoryErrorIPD:worst});
    expect(worst).toBeLessThan(1e-4);
  });
  it('locks the hair root and generates a clamped skirt only for measured bleed',()=>{
    const measured={bounds:{},edges:{},isTopBleed:{hairFront:true,rearHair:false}};
    const state={earringAngleRad:0,earringVelRad:0,irisJellyX:0,irisJellyY:0,irisVelX:0,irisVelY:0,lashLagL:0,lashLagR:0};
    // Per-layer measurements supply the fallback only for unregistered packs.
    const {ccsAnchors,...legacy}=cyber;
    const registered=evaluateHeadRigGeometry(cyber,cyber.defaultParams,state,measured);
    const top=get(registered,'hairFront-skirt');
    expect(top.points[1]![1]-top.points[0]![1]).toBeCloseTo(.25*ccsAnchors!.ipdPx,8);
    const mesh=evaluateHeadRigGeometry(legacy,legacy.defaultParams,state,measured);
    const moved=evaluateHeadRigGeometry(legacy,legacy.defaultParams,{...state,earringVelRad:2},measured);
    expect(get(mesh,'hairFront').points).toEqual(get(moved,'hairFront').points);
    expect(get(mesh,'hairFront-12').points).not.toEqual(get(moved,'hairFront-12').points);
    const skirt=get(mesh,'hairFront-skirt');
    expect(skirt.points[1]![1]-skirt.points[0]![1]).toBeCloseTo(.25*Math.hypot(181,.5),8);
    expect(skirt.uv!.every(p=>p[1]===0)).toBe(true);
    expect(mesh.some(g=>g.id==='rearHair-skirt')).toBe(false);
  });
  it.runIf(windows)('reads all 141 far apertures from the WebGL2 VBO and compares submitted C++ triangles',async()=>{
    const vertices:number[][]=JSON.parse(execFileSync(native,['--ccs-vertices'],{encoding:'utf8',windowsHide:true,maxBuffer:4e6}));
    expect(vertices).toHaveLength(141);
    const {chromium}=await import('playwright-core');
    const browser=await chromium.launch({channel:'chrome'});
    try {
      const page=await browser.newPage({offline:true});
      await page.setContent(buildStandaloneHeadRigHtml(studio));
      const web=await page.evaluate(async()=>{
        const rig=(window as unknown as {__KAIWU_HEADRIG__:{pause():void,stage:HeadRigStage}}).__KAIWU_HEADRIG__;
        rig.pause(); await rig.stage.ready;
        const gl=rig.stage.canvas.getContext('webgl2')!;
        const draw=gl.drawArrays.bind(gl);
        const result:number[][]=[];
        let target=0;
        // Each sclera is a 65-column strip writing its own stencil ID. Read
        // the submitted coordinates, including float32 conversion and framing.
        gl.drawArrays=(mode,first,count)=>{
          if(mode===gl.TRIANGLE_STRIP && count===130 && target &&
            gl.getParameter(gl.STENCIL_REF)===target && gl.getParameter(gl.STENCIL_PASS_DEPTH_PASS)===gl.REPLACE) {
            const data=new Float32Array(count*8),points:number[]=[];
            gl.getBufferSubData(gl.ARRAY_BUFFER,first*32,data);
            for(let i=0;i<count;i++) points.push(data[8*i]!*360/206,-data[8*i+1]!*360/206);
            result.push(points);
            target=0;
          }
          draw(mode,first,count);
        };
        const base=rig.stage.getProject().defaultParams;
        for(let j=-70;j<=70;j++) {
          target=j<0?1:2;
          rig.stage.renderFrame({...base,angleX:j/70});
        }
        return result;
      });
      expect(web).toHaveLength(141);
      let worst=0;
      for(const [j,actual] of vertices.entries()) {
        expect(actual).toHaveLength(260);
        actual.forEach((a,i)=>{worst=Math.max(worst,Math.abs(a-web[j]![i]!));});
      }
      console.info({maxVertexErrorIPD:worst});
      expect(worst).toBeLessThan(1e-5);
    } finally {
      await browser.close();
    }
  },15000);
  it.runIf(windows)('independently decodes and compares the 12 offline WebGL2 and D3D11 cyber panels',async()=>{
    const {chromium}=await import('playwright-core');
    const files:Record<string,string>={};
    for(const part of Object.values(cyber.layeredPack!.parts)) {
      const file=part.path!;
      files[file]='data:image/png;base64,'+readFileSync(join('assets/v37/editorial/headrig-cyber',file)).toString('base64');
    }
    const browser=await chromium.launch({channel:'chrome'});
    const scratch=await mkdtemp(join(tmpdir(),'kw37-ccs-'));
    try {
      const page=await browser.newPage({offline:true});
      for(const model of [cyber,configured]) {
        await page.setContent(buildStandaloneHeadRigHtml(model,files));
        const png=await page.evaluate(async()=>{
          const rig=(window as unknown as {__KAIWU_HEADRIG__:{pause():void,stage:HeadRigStage}}).__KAIWU_HEADRIG__;
          rig.pause(); await rig.stage.ready;
          if(rig.stage.telemetry.backend!=='webgl2') throw Error('WebGL2 unavailable');
          return rig.stage.renderAuditSheetDataUri().split(',')[1]!;
        });
        const file=join(scratch,'web.png');
        await writeFile(file,Buffer.from(png,'base64'));
        const args=['--ccs-sheet',file];
        if(model===configured) {
          const input=structuredClone(configured);
          for(const part of Object.values(input.layeredPack!.parts)) part.dataUri=files[part.path!]!;
          const path=join(scratch,'configured.json');
          await writeFile(path,JSON.stringify(input));
          args.push(path);
        }
        const mad:number[]=JSON.parse(execFileSync(native,args,{encoding:'utf8',windowsHide:true}));
        console.info({configured:model===configured,panelMad8:mad});
        expect(mad).toHaveLength(12);
        expect(Math.max(...mad)).toBeLessThan(1);
      }
    } finally {
      await browser.close();
      await rm(scratch,{recursive:true,force:true});
    }
  },20000);
});
