// Read the two isolated stencil writers, never the composited opaque background.
// Rasterize at pixel centres, interpolating UVs as in the WebGL triangle strips.
function coverage(g, x, y, image) {
  const p = g.points;
  for (let i = 2; i < p.length; i++) {
    const j = g.topology === 'fan' ? 0 : i - 2, k = i - 1;
    const [ax, ay] = p[j], [bx, by] = p[k], [cx, cy] = p[i];
    const det = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!det) continue;
    const b = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / det;
    const c = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / det;
    if (b < -1e-8 || c < -1e-8 || b + c > 1.00000001) continue;
    if (!g.texture) return true;
    if (!image) throw Error('Missing alpha plane ' + g.texture);
    const uv = d => g.uv[j][d] * (1 - b - c) + g.uv[k][d] * b + g.uv[i][d] * c;
    const pixel = (d, n) => Math.min(n - 1, Math.max(0, Math.floor(uv(d) * n)));
    return image.data[4 * (pixel(1, image.height) * image.width + pixel(0, image.width)) + 3] >= 8;
  }
  return false;
}

export function neckSeamCrackPx(mesh, chin, scale = 1, images = {}) {
  const layers = mesh.filter(g => ['face', 'neck'].includes(g.writesMaskId) && g.opacity > 0)
    .map(g => ({ g, top: Math.min(...g.points.map(p => p[1])), bottom: Math.max(...g.points.map(p => p[1])) }));
  let cracks = 0;
  for (let i = -4; i <= 4; i++) {
    const x = (Math.floor(chin[0] * scale) + i + .5) / scale;
    let lastFace = -Infinity, firstNeck = Infinity;
    for (let j = Math.floor((chin[1] - 120) * scale); j <= Math.ceil((chin[1] + 80) * scale); j++) {
      const y = (j + .5) / scale;
      for (const { g, top, bottom } of layers) {
        if (y < top || y > bottom || !coverage(g, x, y, images[g.texture])) continue;
        if (g.writesMaskId === 'face') lastFace = j;
        else firstNeck = Math.min(firstNeck, j);
      }
    }
    if (!Number.isFinite(lastFace + firstNeck)) throw Error('Missing face/neck coverage');
    cracks += Math.max(0, firstNeck - lastFace - 1);
  }
  return cracks;
}

export function syntheticNeckCrack(gap = 4) {
  const rect = (id, y) => ({ writesMaskId: id, opacity: 1, topology: 'strip', points: [[-10, y], [10, y], [-10, y + 20], [10, y + 20]] });
  const neck = rect('neck', 0);
  for (const p of neck.points) p[1] += gap;
  const count = neckSeamCrackPx([rect('face', -20), neck], [0, 0]);
  return { neckSeamCrackPx: count, passed: count === 0 };
}

// Distinguish a newly exposed background pixel from a lost background pixel.
// The studio's opaque clear color would conceal both in a final alpha readback.
function bottomGap(project, samples, images, scale) {
  const y = (project.height / 2 - .5) / scale;
  function row(roll) {
    const sample = samples.find(s => s.yaw === 0 && s.pitch === 0 && (s.roll ?? 0) === roll);
    if (!sample) return null;
    const layers = sample.mesh.filter(g => g.opacity > 0 && /^(body|collar|background)/.test(g.texture ?? g.id)
      && g.points.some(p => p[1] >= y) && g.points.some(p => p[1] <= y));
    return Uint8Array.from({ length: project.width }, (_, i) => {
      const x = (i + .5 - project.width / 2) / scale;
      let level = 0;
      for (const g of layers) if (coverage(g, x, y, images[g.texture])) {
        if ((g.texture ?? g.id).startsWith('background')) level = 1;
        else return 2;
      }
      return level;
    });
  }
  const rest = row(0), left = row(-22), right = row(22);
  if (!rest?.some(Boolean) || !left || !right) return null;
  // A background-only bottom row cannot prove the garment stayed pinned.
  if (project.layeredPack?.parts.body && !rest.includes(2)) return null;
  const loss = pixels => rest.reduce((n, v, i) => n + Number(pixels[i] < v), 0);
  return Math.max(loss(left), loss(right));
}

// Check the actual backdrop texture at the viewport perimeter. An opaque
// clear colour or a foreground lock must never conceal a missing texel.
export function backdropGapPx(project, mesh, image) {
  const bg=mesh.find(g=>g.texture==='background' && g.opacity===1);
  if (!bg || !image) return null;
  const {width:w,height:h}=project, scale=Math.min(w,h)/720;
  const missing=(x,y)=>Number(!coverage(bg,(x+.5-w/2)/scale,(y+.5-h/2)/scale,image));
  let gap=0;
  for (let x=0;x<w;x++) gap+=missing(x,0)+missing(x,h-1);
  for (let y=1;y<h-1;y++) gap+=missing(0,y)+missing(w-1,y);
  return gap;
}

function browOverlap(mesh) {
  const bangs = mesh.filter(g => !g.texture && g.opacity > 0 && (g.zOrder === 24 || g.zOrder === 25)
    && !/side|^lock-?4$/i.test(g.id));
  // Follow the centre of each strip, weighting by horizontal extent, not vertex count.
  return Math.min(...['browL', 'browR'].map(id => {
    const p = mesh.find(g => g.id === id && g.opacity > 0)?.points ?? [];
    let total = 0, covered = 0;
    for (let i = 3; i < p.length; i += 2) {
      const mid = (j, d) => (p[j][d] + p[j - 1][d]) / 2;
      const x = mid(i - 2, 0), y = mid(i - 2, 1);
      const dx = mid(i, 0) - x, dy = mid(i, 1) - y;
      const steps = Math.ceil(Math.abs(dx));
      for (let j = 0; j < steps; j++) {
        const t = (j + .5) / steps;
        total++;
        if (bangs.some(g => coverage(g, x + dx*t, y + dy*t))) covered++;
      }
    }
    return total ? covered / total : 0;
  }));
}

export function measureRigQA(project, samples, images = {}) {
  const scale = Math.min(project.width, project.height) / 720;
  const frontal = samples.filter(s => !s.roll);
  const rows = frontal.map(({ yaw, pitch, mesh }) => {
    const points = id => mesh.filter(g => g.writesMaskId === id).flatMap(g => g.points);
    function bounds(id) {
      const p = points(id), x = p.map(v => v[0]), y = p.map(v => v[1]);
      const width = Math.max(...x) - Math.min(...x);
      if (!(width > 0)) throw Error('Missing mask ' + id);
      return { width, x: Math.min(...x) + width / 2, y: (Math.max(...y) + Math.min(...y)) / 2 };
    }
    const l = bounds('eyeL'), r = bounds('eyeR'), face = bounds('face');
    const bottom = Math.max(...points('face').map(p => p[1]));
    const edge = points('face').filter(p => p[1] === bottom);
    const chin = [edge.reduce((a, p) => a + p[0], 0) / edge.length, bottom];
    // The gate uses the screen-space eye line at zero roll, independent of the deformer.
    const tilt = Math.abs(Math.atan2(r.y - l.y, r.x - l.x) * 180 / Math.PI);
    return {
      tiltError: tilt, yaw, pitch, l, r, chin, width: face.width, depth: bottom - (l.y + r.y) / 2, tilt,
      crack: neckSeamCrackPx(mesh, chin, scale, images)
    };
  });
  const at = (x, y) => rows.find(r => r.yaw === x && r.pitch === y);
  const base = at(0, 0);
  const turns = [at(-15, 0), at(15, 0)].map((r, i) => {
    const far = i ? 'r' : 'l', near = i ? 'l' : 'r';
    return {
      yaw: r.yaw, far: r[far].width / base[far].width, near: r[near].width / base[near].width,
      shift: Math.abs(r.chin[0] - base.chin[0]) / base.width
    };
  });
  const mean = k => (turns[0][k] + turns[1][k]) / 2;
  const proceduralBangs = !project.layeredPack && project.recipe.hairStyle !== 'bald'
    && !project.customTextures?.hairFrontDataUri && !project.customTextures?.hairFrontPath;

  const metrics = {
    farEyeWidthRatio: mean('far'), nearEyeWidthRatio: mean('near'), jawShiftRatio: mean('shift'),
    pitchChinStretchRatio: at(0, 23).depth / at(0, -23).depth,
    upChinRatio: at(0, 23).depth / base.depth,
    bodyRollBottomGapPx: bottomGap(project, samples, images, scale),
    bangsOverlapBrowRatio: proceduralBangs
      ? browOverlap(frontal.find(s => s.yaw === 0 && s.pitch === 0).mesh) : null,
    eyeLineTiltErrorDeg: Math.max(...rows.map(r => r.tiltError)),
    neckSeamCrackPx: rows.reduce((n, r) => n + r.crack, 0)
  };
  const farRange = [.85, 1];
  const gates = {
    pitchChinStretchRatio: metrics.pitchChinStretchRatio >= .72 && metrics.pitchChinStretchRatio <= 1.18,
    upChinRatio: metrics.upChinRatio > 0 && metrics.upChinRatio <= 1.06,
    bodyRollBottomGapPx: metrics.bodyRollBottomGapPx === 0,
    bangsOverlapBrowRatio: !proceduralBangs || metrics.bangsOverlapBrowRatio > .15,
    farEyeWidthRatio: turns.every(t => t.far >= farRange[0] && t.far < farRange[1]),
    eyeLineTiltErrorDeg: metrics.eyeLineTiltErrorDeg < 1.5, neckSeamCrackPx: metrics.neckSeamCrackPx === 0
  };
  const thresholds = { farEyeWidthRatio: farRange, eyeLineTiltErrorDeg: '< 1.5', neckSeamCrackPx: 0,
    pitchChinStretchRatio: [.72, 1.18], upChinRatio: '<= 1.06', bodyRollBottomGapPx: 0,
    bangsOverlapBrowRatio: proceduralBangs ? '> 0.15' : 'not applicable' };
  const finite = Object.entries(metrics).every(([key, n]) =>
    (key === 'bangsOverlapBrowRatio' && !proceduralBangs) || Number.isFinite(n));
  return { ...metrics, turns, rows, thresholds, gates, passed: finite && Object.values(gates).every(Boolean) };
}

// Independent rectangular stencil fixtures exercise the same sampler and gates as live meshes.
function syntheticMatrix(stretch, up, gap) {
  const project = { width: 720, height: 720, recipe: { hairStyle: 'bald' } };
  const rect = (id, x, y, w, h) => ({ id, writesMaskId: id, opacity: 1, topology: 'strip',
    points: [[x,y], [x+w,y], [x,y+h], [x+w,y+h]] });
  const samples = [[0,0], [-15,0], [15,0], [0,-23], [0,23], [0,0,-22], [0,0,22]]
    .map(([yaw, pitch, roll = 0]) => {
      const depth = pitch === 23 ? 100 * up : pitch === -23 ? 100 * up / stretch : 100;
      return { yaw, pitch, roll, mesh: [
        rect('face', -90, -80, 180, depth + 80), rect('neck', -30, depth - 12, 60, 140),
        rect('eyeL', -50, -10, yaw < 0 ? 19 : 20, 20), rect('eyeR', 30, -10, yaw > 0 ? 19 : 20, 20),
        rect('background', -360, -360, 720, 720), rect('body', -360, 200, 720 - (roll > 0 ? gap : 0), 160),
      ] };
    });
  return measureRigQA(project, samples);
}

export const syntheticPitchChinStretch = (stretch = 1.64, up = 1) => syntheticMatrix(stretch, up, 0);
export const syntheticBodyRollGap = (gap = 6) => syntheticMatrix(1, 1, gap);

// This function also runs directly in Chrome via locator.evaluate. Sample the
// submitted strips in source UV space, before reducing them to screen metrics.
// The painted nose has no separate primitive. Compare its actual triangle
// interpolation against a continuous reference independent of the submitted mesh.
export function noseReference(a,createSurface,config) {
  return Array.from({length:141},(_,i)=>createSurface(i/2-35,0,0,a,config).project(...a.noseTipCcs));
}

export function sampleSurface(canvas, { a, W, H, neutral, sweep, dynamic, noses }) {
  const w=canvas.width,h=canvas.height,k=Math.min(w,h)/720,fit=Math.min(w/W,h/H);
  const c=Math.cos(a.eyeAxisRad),s=Math.sin(a.eyeAxisRad);
  const asset=([x,y])=>[a.eyeMidAsset[0]*W+a.ipdPx*(c*x+s*y),a.eyeMidAsset[1]*H+a.ipdPx*(s*x-c*y)];
  const anchors={left:asset([-.5,0]),right:asset([.5,0]),nose:asset(a.noseTipCcs),mouth:asset(a.mouthCenterCcs)};
  const textures={left:'eyeIrisL',right:'eyeIrisR',nose:'faceBase',mouth:'mouth'};
  const screen=([x,y])=>[x*k,y*k];
  const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
  const rest=canvas.rigQA(neutral,false);
  const strips=mesh=>mesh.filter(g=>g.uv && g.opacity>0 && (g.texture!=='faceBase'||g.writesMaskId==='face'));
  const base=strips(rest);
  function locate(texture,[x,y]) {
    for (const [j,g] of base.entries()) if(g.texture===texture) {
      for(let i=2;i<g.uv.length;i++) {
        const [u,v]=g.uv[i-2],b=g.uv[i-1],d=g.uv[i];
        const X=x/W-u,Y=y/H-v,dx=b[0]-u,dy=b[1]-v,ex=d[0]-u,ey=d[1]-v;
        const det=dx*ey-dy*ex;
        if(!det) continue;
        const m=(X*ey-Y*ex)/det,n=(dx*Y-dy*X)/det;
        if(Math.min(m,n,1-m-n)<-1e-8) continue;
        return mesh=>{
          const p=mesh.find(t=>t.id===base[j].id && t.texture===texture).points;
          return screen([0,1].map(t=>p[i-2][t]*(1-m-n)+p[i-1][t]*m+p[i][t]*n));
        };
      }
    }
    throw Error('Uncovered UV anchor '+texture+' '+[x,y]);
  }
  const names=Object.keys(anchors);
  const actual=names.map(key=>locate(textures[key],anchors[key]));
  const skin=names.map(key=>locate('faceBase',anchors[key]));
  skin[2]=(_,yaw)=>{
    const [x,y]=asset(noses[70+2*yaw]);
    return [(x-W/2)*fit,(y-H/2)*fit];
  };
  const xy=actual.map(fn=>fn(rest)),ipd=dist(xy[0],xy[1]);
  const errors=names.map((key,i)=>dist(xy[i],[(anchors[key][0]-W/2)*fit,(anchors[key][1]-H/2)*fit]));
  let uvDrift=0;
  const core=base.filter(g=>Object.values(textures).includes(g.texture));
  function sample(yaw) {
    const mesh=canvas.rigQA({...neutral,angleX:yaw/35},false);
    let minDetJ=Infinity,maxKappa=0,count=0;
    for(const g of core) {
      const moved=mesh.find(t=>t.id===g.id&&t.texture===g.texture);
      if(moved.uv.length!==g.uv.length) throw Error('UV topology changed');
      g.uv.forEach(([x,y],i)=>{uvDrift=Math.max(uvDrift,dist([x,y],moved.uv[i]))});
      if(g.texture!=='faceBase') continue;
      for(let i=2;i<g.points.length;i++) {
        const edges=p=>[p[i-1][0]-p[i-2][0],p[i][0]-p[i-2][0],p[i-1][1]-p[i-2][1],p[i][1]-p[i-2][1]];
        const [a,b,c,d]=edges(g.points),D=a*d-b*c;
        if(Math.abs(D)<1e-9) continue; // clipped jaw strip has repeated seam vertices
        const [e,f,l,r]=edges(moved.points);
        const det=(e*r-f*l)/D;
        const norm=((e*d-f*c)**2+(f*a-e*b)**2+(l*d-r*c)**2+(r*a-l*b)**2)/(D*D);
        minDetJ=Math.min(det,minDetJ);
        maxKappa=Math.max(maxKappa,(norm+Math.sqrt(Math.max(0,norm*norm-4*det*det)))/(2*Math.abs(det)));
        count++;
      }
    }
    const size=side=>{
      const span=(id,i)=>{
        const values=mesh.filter(g=>g.texture===id+side).flatMap(g=>g.points.map(p=>p[i]));
        return k*(Math.max(...values)-Math.min(...values));
      };
      return {width:span('eyeSclera',0),height:span('eyeSclera',1),irisWidth:span('eyeIris',0)};
    };
    const rear=mesh.filter(g=>g.texture==='rearHair').flatMap(g=>g.points);
    return {yaw,actual:actual.map(fn=>fn(mesh)),skin:skin.map(fn=>fn(mesh,yaw)),
      rear:screen([0,1].map(i=>rear.reduce((sum,p)=>sum+p[i],0)/rear.length)),
      L:size('L'),R:size('R'),minDetJ,maxKappa,count};
  }
  const rows=(sweep?Array.from({length:141},(_,i)=>i/2-35):[0,35]).map(sample);
  const report={w,h,ipd,errors,uvDrift,rows};
  if(dynamic) {
    canvas.rigQA(neutral,false);
    function frame(inside,dt) {
      const {state,mesh}=canvas.stepMotionIntent({targetX:inside?.85:0,targetY:0,pointerInside:inside},dt,neutral);
      return {state,nose:actual[2](mesh)};
    }
    const step=Array.from({length:240},()=>frame(true,1/120));
    const event=frame(false,0),exit=Array.from({length:120},()=>frame(false,1/60));
    report.motion={step,event,exit};
  }
  return report;
}

const distance=(p,q)=>Math.hypot(...p.map((v,i)=>v-q[i]));
export function phase6Gates(views) {
  const {rows,errors,uvDrift,ipd,motion}=views[0];
  const maxErrorPx=Math.max(...errors),rmsPx=Math.hypot(...errors)/Math.sqrt(errors.length);
  const G0={maxErrorPx,rmsPx,uvDrift,passed:errors.length===4&&maxErrorPx<=.5&&uvDrift===0};
  const slips=rows.filter(r=>Math.abs(r.yaw)<=30&&r.yaw%2===0).map(r=>({
    yaw:r.yaw,slip:r.actual.map((p,i)=>distance(p,r.skin[i])/ipd)}));
  const maxSlipIpd=Math.max(...slips.flatMap(r=>r.slip));
  const G1={slips,maxSlipIpd,passed:slips.length===31&&slips.every(r=>r.slip.length===4)&&maxSlipIpd<=.015};
  const minDetJ=Math.min(...rows.map(r=>r.minDetJ)),maxKappa=Math.max(...rows.map(r=>r.maxKappa));
  const sides=['L','R'].map((side,i)=>{
    const path=rows.filter(r=>i?r.yaw>=0:r.yaw<=0).map(r=>r[side]);
    if(!i) path.reverse();
    const widths=path.map(r=>r.width/path[0].width),heights=path.map(r=>r.height/path[0].height);
    const tailDrop=widths[50]-widths[70],heightRatio=heights[60];
    const curvature=Math.max(...[widths,heights].flatMap(v=>v.slice(2).map((x,i)=>Math.abs(x-2*v[i+1]+v[i]))));
    return {side,tailDrop,heightRatio,curvature,passed:tailDrop>.015&&heightRatio>=.85&&heightRatio<=.99&&
      curvature<.005&&heights.slice(1).every((x,j)=>x>0&&x/heights[j]>.99)&&widths.slice(31).every((x,j)=>x>0&&x<widths[j+30])};
  });
  const G2={minDetJ,maxKappa,sides,passed:rows.length===141&&rows.every((r,i)=>r.yaw===i/2-35&&r.count>0)&&
    minDetJ>0&&Number.isFinite(maxKappa)&&maxKappa<=2.2&&sides.every(s=>s.passed)};
  const aspects=views.map(({w,h,rows,ipd})=>{
    const first=rows.find(r=>!r.yaw),last=rows.at(-1);
    const track=r=>[...r.actual.flat(),...r.rear,r.R.irisWidth].map(x=>x/ipd);
    return {w,h,ipd,yaw:last.yaw,trace:[...track(first),...track(last)],
      rearDx:(last.rear[0]-first.rear[0])/ipd,irisDx:(last.actual[1][0]-first.actual[1][0])/ipd};
  });
  for(const a of aspects) a.diff=Math.max(...aspects.flatMap(b=>a.trace.map((v,i)=>Math.abs(v-b.trace[i]))));
  const maxAspectDiffIpd=Math.max(...aspects.map(a=>a.diff));
  const sameSign=aspects.every(a=>a.rearDx*aspects[0].rearDx>0&&a.irisDx*aspects[0].irisDx>0);
  const G3={aspects,maxAspectDiffIpd,sameSign,passed:sameSign&&maxAspectDiffIpd<1e-4&&aspects.length===5&&
    ['1280x720','1279x720','1281x720','1024x1024','720x1280'].every(size=>aspects.some(a=>
      a.w+'x'+a.h===size&&a.yaw===35&&a.ipd>0&&a.trace.length===22))};
  const {step,event,exit}=motion,before=step.at(-1);
  const jump=Math.max(distance(before.nose,event.nose),...Object.keys(before.state).map(k=>Math.abs(before.state[k]-event.state[k])));
  const displacements=exit.map((f,i)=>distance(f.nose,(i?exit[i-1]:event).nose)/ipd);
  const approach=step.slice(-21).filter((_,i)=>i%2===0);
  const beforeIpd=approach.slice(1).map((f,i)=>distance(f.nose,approach[i].nose)/ipd);
  const velocityPxPerSec=exit.map((f,i)=>f.nose.map((v,j)=>60*(v-(i?exit[i-1]:event).nose[j])));
  const tau=['eyeWorldX','angleX','bodyAngleX','hairAngleX'].map(key=>{
    const i=step.findIndex(f=>f.state[key]>=.63*before.state[key]);
    return i<0?NaN:(i+1)/120;
  });
  const returnRatio=Math.abs(exit.at(-1).state.angleX/before.state.angleX);
  const noseTravelIpd=distance(before.nose,exit.at(-1).nose)/ipd;
  const G4={jump,tau,beforeIpd,velocityPxPerSec,returnRatio,noseTravelIpd,displacements,firstFrameIpd:displacements[0],passed:jump===0&&returnRatio<.05&&noseTravelIpd>.1&&step.length===240&&exit.length>=10&&
    ['eyeVelX','headVelX','bodyVelX','hairVelX'].every(key=>Number.isFinite(event.state[key]))&&
    Math.max(...displacements)<.04&&tau.every((t,i)=>t>0&&(!i||t>tau[i-1]))};
  return {G0,G1,G2,G3,G4};
}

export function mutationSuite(views) {
  const clean=phase6Gates(views);
  const attacks={
    G3:v=>{const rows=v.find(r=>r.w===1279).rows;rows.at(-1).rear[0]=2*rows[0].rear[0]-rows.at(-1).rear[0]},
    G2:([{rows}])=>{for(const r of rows) if(r.yaw>25) r.R.width=rows[120].R.width},
    G4:([{motion}])=>{motion.event.state.angleX=0},
    G1:([{rows}])=>{rows[90].actual[2][0]+=5},
  };
  const results=Object.entries(attacks).map(([gate,attack])=>{
    const copy=structuredClone(views);attack(copy);
    const {passed}=phase6Gates(copy)[gate];
    return {gate,passed,blocked:clean[gate].passed&&!passed};
  });
  return {results,passed:results.every(r=>r.blocked)};
}
