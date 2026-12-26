import { chromium } from 'playwright-core';
import { createHash } from 'node:crypto';
import { tsImport } from 'tsx/esm/api';
import { parseArgs } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, writeFile, realpath } from 'node:fs/promises';
import { resolve, join, dirname, basename, relative, isAbsolute } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { noseReference, sampleSurface, phase6Gates, mutationSuite, backdropGapPx, measureRigQA, syntheticNeckCrack, syntheticPitchChinStretch, syntheticBodyRollGap } from './rig-qa-metrics.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const load = file => tsImport(pathToFileURL(join(repo, file)).href, import.meta.url);
const { HEADRIG_EXPRESSION_PRESETS: poses, createHeadRigPreset } = await load('packages/live2d-runtime/src/headrig-presets.ts');
const { assertHeadRigProject } = await load('packages/live2d-runtime/src/headrig-schema.ts');
const { decodePng } = await load('packages/graphic-engine/src/composite/png.ts');
const bytes = uri => Buffer.from(uri.split(',')[1], 'base64');
const yaw = [-30, -15, 0, 15, 30], pitch = [-23, -12, 0, 12, 23];
const vowels = ['neutral', 'vowel-a', 'vowel-i', 'vowel-u', 'vowel-e', 'vowel-o'];
const pose = (x = 0, y = 0, id = 'neutral') => ({ ...poses[id], angleX: x / 35, angleY: y / 30 });

async function projectFrom(preset, path) {
  assert(['cyber-rain-live2d', 'bald-studio', 'silver-frost', 'cherry-vamp'].includes(preset), 'Unknown preset');
  const project = createHeadRigPreset(preset);
  if (!path && !project.layeredPack) return project;
  const doc = path ? JSON.parse(await readFile(path, 'utf8')) : project;
  path ??= join(repo,'assets/v37/editorial/headrig-cyber/headrig-project.json');
  const p = doc.schemaVersion === '3.7.6-nb3-pack' ? { ...project, width: doc.canvasWidth, height: doc.canvasHeight, ccsAnchors: doc.ccsAnchors, layeredPack: doc } : doc;
  assertHeadRigProject(p);
  const root = await realpath(dirname(resolve(path)));
  for (const part of Object.values(p.layeredPack?.parts ?? {})) {
    if (part.dataUri) continue;
    const file = await realpath(resolve(root, part.path)), rel = relative(root, file);
    assert(!rel.startsWith('..') && !isAbsolute(rel));
    part.dataUri = (/\.jpe?g$/i.test(file)?'data:image/jpeg;base64,':'data:image/png;base64,') + (await readFile(file)).toString('base64');
  }
  assertHeadRigProject(p);
  return p;
}

export async function withStudio(studio, run) {
  const browser = await chromium.launch({ channel: 'chrome' });
  const externalRequests = [], consoleErrors = [], pageErrors = [];
  try {
    const page = await browser.newPage({ offline: true, viewport: { width: 1680, height: 1080 } });
    page.setDefaultTimeout(12000);
    page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) externalRequests.push(r.url()) });
    page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()) });
    page.on('pageerror', e => pageErrors.push(e.message));
    await page.goto(pathToFileURL(studio).href + '?rigQA=1');
    await page.click('[data-action=scene-motion]');
    await page.click('[data-motion-mode=headrig]');
    async function install(project) {
      const title = 'QA · ' + project.title;
      await page.locator('[data-input=headrig]').setInputFiles({ name: 'project.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...project, title })) });
      await page.getByText(title, { exact: true }).waitFor();
      await page.waitForFunction(() => document.querySelector('.hr-layout [data-backend=webgl2]') && document.querySelector('.hr-layout canvas')?.rigQA);
      return page.evaluate(() => {
        const gl = document.querySelector('.hr-layout canvas').getContext('webgl2');
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        return { renderer: gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER), stencilBits: gl.getParameter(gl.STENCIL_BITS) };
      });
    }
    const result = await run(page, install);
    const errors = [...externalRequests, ...consoleErrors, ...pageErrors];
    assert.deepEqual(errors, []);
    return { ...result, chrome: browser.version(), externalRequests, consoleErrors, pageErrors, errors };
  } finally { await browser.close() }
}

async function sheet(page, out, file, items, cols) {
  const { data, samples } = await page.evaluate(({ items, cols }) => {
    const src = document.querySelector('.hr-layout canvas'), c = document.createElement('canvas');
    const w=src.width/src.height>1.6 ? 568 : 320;
    c.width = cols * w; c.height = Math.ceil(items.length / cols) * 354;
    const ctx = c.getContext('2d'), samples = [];
    ctx.fillStyle = '#172139'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = 'white'; ctx.font = 'bold 18px monospace';
    items.forEach(({ p, label, yaw, pitch }, i) => {
      const mesh = src.rigQA(p);
      if (yaw !== undefined) samples.push({ yaw, pitch, mesh: mesh.filter(g =>
        (g.writesMaskId && g.writesMaskId !== 'mouth') || (!yaw && !pitch &&
          (/^(body|collar|background|brow)/.test(g.id) || [24, 25].includes(g.zOrder)))) });
      const x = i % cols * w, y = Math.floor(i / cols) * 354, k = Math.min((w-2)/src.width,318/src.height);
      ctx.fillText(label, x + 12, y + 23);
      ctx.drawImage(src, x + w/2 - src.width * k / 2, y + 193 - src.height * k / 2, src.width * k, src.height * k);
    });
    return { data: c.toDataURL(), samples };
  }, { items, cols });
  await writeFile(join(out, file), bytes(data));
  return samples;
}

export async function closeups(page, out, layeredAudit = false) {
  const file = layeredAudit ? 'p5a_layered_skull_audit-2x.png' : 'qa-closeup-2x.png';
  const frames = [
    ['01 正脸特写', pose()], ['02 左转 30° 侧脸特写', pose(-30)],
    ['03 仰头 +23° 下颌特写', pose(0, 23)], ['04 低头 −23° 特写', pose(0, -23)],
    ['05 左 Wink 眼部特写', poses['wink-l']], ['06 歪头 +22° 含底边特写', { ...pose(), angleZ: 1 }],
  ];
  if (layeredAudit) {
    frames[2] = ['03 仰头 +30° 下颌特写', pose(0, 30)];
    frames[3] = ['04 低头 −30° 特写', pose(0, -30)];
  }
  const { data, rolls } = await page.evaluate(frames => {
    const src = document.querySelector('.hr-layout canvas'), c = document.createElement('canvas');
    const w = Math.min(src.width, 720), h = Math.min(src.height, 1000, Math.ceil(w * .84));
    const tile = 2 * h + 56;
    c.width = 6 * w; c.height = 2 * tile;
    const ctx = c.getContext('2d'), rolls = [];
    ctx.fillStyle = '#172139'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = 'white'; ctx.font = 'bold 28px Microsoft YaHei, sans-serif';
    ctx.imageSmoothingEnabled = false;
    const sample = (mesh, roll) => rolls.push({ yaw: 0, pitch: 0, roll,
      mesh: mesh.filter(g => /^(body|collar|background)/.test(g.texture ?? g.id)) });
    sample(src.rigQA({ ...frames[0][1], angleZ: -1 }), -22);
    frames.forEach(([label, p], i) => {
      const mesh = src.rigQA(p);
      if (i === 5) sample(mesh, 22);
      const points = mesh.filter(g => i === 4 ? /^eye[LR]$/.test(g.writesMaskId) : g.writesMaskId === 'face')
        .flatMap(g => g.points);
      const scale = Math.min(src.width, src.height) / 720;
      function origin(axis, size, span, focus) {
        const a = points.map(v => v[axis]);
        if (!a.length) return Math.round((size - span) / 2);
        const target = Math.min(...a) * (1 - focus) + Math.max(...a) * focus;
        return Math.max(0, Math.min(size - span, Math.round((size - span) / 2 + target * scale)));
      }
      const sx = origin(0, src.width, w, .5);
      const sy = i === 5 ? src.height - h : origin(1, src.height, h, i === 2 ? .68 : .5);
      const x = i % 3 * 2 * w, y = Math.floor(i / 3) * tile;
      ctx.fillText(label, x + 14, y + 38, 2*w - 24);
      ctx.drawImage(src, sx, sy, w, h, x, y + 56, 2*w, 2*h);
    });
    return { data: c.toDataURL(), rolls };
  }, frames);
  await writeFile(join(out, file), bytes(data));
  return { file, rolls };
}

export function chapter(n) {
  const i = Math.floor(n / 120), t = n % 120 / 120, a = 2 * Math.PI * t, s = Math.sin(a);
  const p = pose();
  if (i === 0) p.angleX = (t < .5 ? 15 : 30) * Math.sin(2 * a) / 35;
  if (i === 1) p.angleY = s * (s > 0 ? 29 : 30) / 30;
  if (i === 2) {
    p.eyeBallX = .84*s; p.eyeBallY = .34*Math.sin(2*a);
    // Hold gaze at the extremes. Close each painted lid independently.
    const blink = center => {
      const u=Math.min(1,Math.abs(t-center)/.09);
      return .85*u*u*(3-2*u);
    };
    p.eyeLOpen=blink(.25); p.eyeROpen=blink(.75);
  }
  if (i === 3) {
    const step = Math.floor(t*6), f = Math.min(1,(n%20)/6), k = f*f*(3-2*f);
    const from = poses[vowels[Math.max(0,step-1)]], to = poses[vowels[step]];
    for (const key of ['mouthOpen','mouthForm','mouthPucker','mouthFunnel'])
      p[key]=(1-k)*(from[key]??0)+k*(to[key]??0);
    if (step===5 && n%20>13) {
      const q=(n%20-13)/6, blend=q*q*(3-2*q);
      for (const key of ['mouthOpen','mouthForm','mouthPucker','mouthFunnel']) p[key]+=((poses.neutral[key]??0)-p[key])*blend;
    }
  }
  if (i === 4) { p.angleX = .86 * s; p.angleY = .65 * Math.sin(2 * a); p.angleZ = .55 * s }
  return { p, label: ['01  左右转头   ±15° / ±30°', '02  抬头低头   +29° / −30°', '03  眼神追随与左右 Wink', '04  六口型   ' + ('闭AIUEO'[Math.floor(t * 6)]), '05  三轴联动'][i] };
}

async function record(page, out, phase6=false) {
  const file = join(out, phase6?'p6_cyber_5chapter_60fps.mp4':'p5a_live2d_5chapter_showcase.mp4');
  execFileSync('ffmpeg', ['-version'], { windowsHide: true });
  const enc = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', '60', '-i', 'pipe:0', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] });
  const done = once(enc, 'close');
  let error;
  enc.stdin.on('error', e => error = e);
  try {
    for (let n = 0; n < 600; n++) {
      const data = await page.evaluate(({ p, label, intent }) => {
        const src = document.querySelector('.hr-layout canvas');
        if(intent) src.stepMotionIntent(intent,1/60,p);
        else src.rigQA(p, true);
        const c = window.recordCanvas ??= document.createElement('canvas');
        if (src.width===1280 && src.height===720) {
          if (c.width!==src.width) { c.width=src.width; c.height=src.height; }
          const ctx=c.getContext('2d');
          ctx.drawImage(src,0,0);
          const shade=ctx.createLinearGradient(0,620,0,720);
          shade.addColorStop(0,'#06142900'); shade.addColorStop(1,'#061429b8');
          ctx.fillStyle=shade; ctx.fillRect(0,620,1280,100);
          ctx.fillStyle='#b4faff'; ctx.fillRect(38,665,3,24);
          ctx.fillStyle='white'; ctx.font='20px Microsoft YaHei'; ctx.fillText(label,56,685);
          return c.toDataURL('image/jpeg',.98);
        }
        c.width = 720; c.height = 768;
        const ctx = c.getContext('2d'), k = 720 / Math.max(src.width, src.height);
        ctx.fillStyle = '#162139'; ctx.fillRect(0, 0, 720, 768);
        ctx.drawImage(src, 360 - src.width * k / 2, 360 - src.height * k / 2, src.width * k, src.height * k);
        ctx.fillStyle = 'white'; ctx.font = '22px Microsoft YaHei'; ctx.fillText(label, 24, 752);
        return c.toDataURL('image/jpeg', .98);
      }, phase6?chainChapter(n):chapter(n));
      if (error) throw error;
      if (enc.stdin.destroyed) throw Error('Video pipe closed');
      if (!enc.stdin.write(bytes(data))) await once(enc.stdin, 'drain');
    }
    enc.stdin.end(); assert.equal((await done)[0], 0);
    const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', file])).streams[0];
    assert.equal(info.avg_frame_rate, '60/1'); assert.equal(+info.nb_read_frames, 600);
    execFileSync('ffmpeg',['-v','error','-y','-i',file,'-vf',
      'select=eq(n\\,75)+eq(n\\,150)+eq(n\\,270)+eq(n\\,393)+eq(n\\,510),scale=640:-2,tile=1x5','-frames:v','1',join(out,'qa-5chapter-decoded.png')],{windowsHide:true});
    if (await page.locator('.hr-layout canvas').evaluate(c=>c.width===1280 && c.height===720)) {
      assert.deepEqual([info.width,info.height],[1280,720]);
      if(!phase6) await copyFile(file,join(out,'p5a2_cyber_cinema_5chapter_60fps.mp4'));
    }
    return {fps:60,decodedFrames:+info.nb_read_frames,width:info.width,height:info.height,
      sha256:createHash('sha256').update(await readFile(file)).digest('hex')};
  } finally { if (enc.exitCode === null) enc.kill() }
}

async function checkPixels(page) {
  return page.evaluate(neutral=>{
    const c=document.querySelector('.hr-layout canvas'), gl=c.getContext('webgl2');
    const read=p=>{
      c.rigQA(p);
      const b=new Uint8Array(c.width*c.height*4);
      gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,b);
      return b;
    };
    const base=read(neutral), changed=[], inside=[];
    let winkCrossTalkMax8=0, stencilOutsideMax8=0;
    for (const side of ['L','R']) {
      const wink=read({...neutral,['eye'+side+'Open']:0});
      let moved=0;
      for (let i=0;i<base.length;i+=4) {
        const opposite=(i/4%c.width>=c.width/2)===(side==='L');
        for (let j=i;j<i+3;j++) {
          const diff=Math.abs(base[j]-wink[j]);
          if (opposite) winkCrossTalkMax8=Math.max(winkCrossTalkMax8,diff);
          else moved+=Number(diff!==0);
        }
      }
      changed.push(moved);
      const test=c.inspectApertures({...neutral,angleX:side==='L'?-.55:.55,
        eyeBallX:side==='L'?1:-1,eyeBallY:-.5,mouthOpen:.84});
      stencilOutsideMax8=Math.max(stencilOutsideMax8,test.stencilOutsideMax8);
      inside.push(test.changed);
    }
    c.rigQA(neutral);
    return {winkCrossTalkMax8,stencilOutsideMax8,winkChangedChannels:changed,clippedChannels:inside,
      gates:{winkCrossTalkMax8:winkCrossTalkMax8===0 && changed.every(n=>n>0),
        stencilOutsideMax8:stencilOutsideMax8===0 && inside.every(m=>Object.values(m).every(n=>n>0))}};
  },pose());
}

async function ensureBackground(page,project,images) {
    const bg=project.layeredPack?.parts.background;
    if (bg && !images.background) {
      const decoded=await page.evaluate(async uri=>{
        const img=new Image(); img.src=uri; await img.decode();
        const c=document.createElement('canvas'); c.width=img.width; c.height=img.height;
        c.getContext('2d').drawImage(img,0,0); return c.toDataURL();
      },bg.dataUri);
      images.background=await decodePng(new Blob([bytes(decoded)],{type:'image/png'}));
    }
    return bg;
}

async function main() {
  const { values: v } = parseArgs({ options: { phase6:{type:'boolean'},'static-only':{type:'boolean'},'motion-bin':{type:'string'},preset: { type: 'string', default: 'cyber-rain-live2d' }, project: { type: 'string' }, 'out-dir': { type: 'string' }, standalone: { type: 'string' }, 'record-5ch-mp4': { type: 'boolean' } } });
  if (v.phase6) return phaseSix(v);
  const out = resolve(v['out-dir']); await mkdir(out, { recursive: true });
  const project = await projectFrom(v.preset, v.project);
  const studio = resolve(v.standalone ?? join(out, 'studio.html'));
  if (!v.standalone) execFileSync(process.execPath, [join(repo, 'scripts/v37/build-standalone-editorial-html.mjs'), '--out', studio], { windowsHide: true });
  const images = {};
  for (const key of ['faceBase', 'body', 'background']) {
    const part = project.layeredPack?.parts[key];
    if (part?.dataUri.startsWith('data:image/jpeg;')) continue;
    if (part) images[key] = await decodePng(new Blob([bytes(part.dataUri)], { type: 'image/png' }));
  }
  const report = await withStudio(studio, async (page, install) => {
    const gpu = await install(project);
    assert(gpu.stencilBits > 0);
    if (project.recipe.presetId==='cyber-rain-live2d') assert.match(gpu.renderer,/6800 XT/i);
    const bg=await ensureBackground(page,project,images);
    const samples = await sheet(page, out, 'qa-matrix-5x5.png', pitch.flatMap(y => yaw.map(x => ({ p: pose(x, y), yaw: x, pitch: y, label: 'Yaw ' + x + '°   Pitch ' + y + '°' }))), 5);
    const strip = [pose(), pose(-15), pose(15), pose(0, -23), pose(0, 23), poses['wink-l'], poses['wink-r'], poses['happy-fang'], ...vowels.map(v => poses[v])];
    await sheet(page, out, 'qa-expressions-strip.png', strip.map((p, i) => ({ p, label: ['Neutral', 'Turn -15°', 'Turn +15°', 'Pitch -23°', 'Pitch +23°', 'Wink L', 'Wink R', 'Smile', 'REST', 'A', 'I', 'U', 'E', 'O'][i] })), 7);
    const { file, rolls } = await closeups(page, out);
    const metrics = measureRigQA(project, [...samples, ...rolls], images);
    const negative = syntheticNeckCrack();
    const pitchFault = syntheticPitchChinStretch(), gapFault = syntheticBodyRollGap();
    const selfChecks = { pitchBlocked: !pitchFault.passed && !pitchFault.gates.pitchChinStretchRatio,
      gapBlocked: !gapFault.passed && !gapFault.gates.bodyRollBottomGapPx };
    if (bg && project.width*9===project.height*16) {
      const backgrounds=await page.evaluate(p=>[-1,1].flatMap(angleX=>[-1,1].map(angleY=>
        document.querySelector('.hr-layout canvas').rigQA({...p,angleX,angleY,angleZ:angleX})
          .filter(g=>g.texture==='background'))),pose());
      const gaps=backgrounds.map(mesh=>backdropGapPx(project,mesh,images.background));
      metrics.backgroundGapPx=gaps.every(Number.isFinite)?Math.max(...gaps):null;
      metrics.gates.backgroundGapPx=metrics.backgroundGapPx===0;
      metrics.passed&&=metrics.gates.backgroundGapPx;
    }
    const pixelChecks=await checkPixels(page);
    const passed=metrics.passed && Object.values(pixelChecks.gates).every(Boolean)
      && !negative.passed && Object.values(selfChecks).every(Boolean);
    const video=passed && v['record-5ch-mp4']?await record(page,out):undefined;
    return { ...metrics,...pixelChecks,video,gates:{...metrics.gates,...pixelChecks.gates}, negative, selfChecks, closeup: file,
      passed,
      gpu, projectId: project.projectId, source: v.project ?? v.preset };
  });
  report.studioSha256 = createHash('sha256').update(await readFile(studio)).digest('hex');
  await writeFile(join(out, 'qa-metrics.json'), JSON.stringify(report, null, 2));
  console.log(report.gpu, report.gates);
  if (!report.passed) process.exitCode = 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

function chainChapter(n) {
  const {p,label}=chapter(n),last=n>=480,inside=n<524;
  const intent={targetX:last?(inside?.97:0):p.angleX,targetY:last?(inside?.25:0):p.angleY,pointerInside:inside};
  p.angleX=p.angleY=p.angleZ=0;
  return {intent,p,label:last?(inside?'05  凝视 · 眼先头随':'05  移出 · 停留与缓归'):n<120?'01  左右追踪':n<240?'02  仰俯跟随':label};
}

async function auditBoth(page,out,bin,path) {
  const web=join(out,'p6_cyber_web_audit.png'),cpp=join(out,'p6_cyber_cpp_audit.png');
  const download=page.waitForEvent('download');
  await page.click('[data-export=audit]');
  await (await download).saveAs(web);
  const native=JSON.parse(execFileSync(bin,['headrig-audit-sheet','--project',path,'--out',cpp],{windowsHide:true}));
  const [a,b]=await Promise.all([web,cpp].map(async file=>{
    const image=await decodePng(new Blob([await readFile(file)],{type:'image/png'}));
    assert.deepEqual([image.width,image.height],[1600,900]);
    return image.data;
  }));
  const panelMad8=Array.from({length:12},(_,i)=>{
    const x0=i%4*400+1,y0=Math.floor(i/4)*300+27;
    let sum=0;
    for(let y=y0;y<y0+272;y++) for(let x=x0;x<x0+398;x++) for(let d=0;d<3;d++){
      const j=(1600*y+x)*4+d;
      sum+=Math.abs(a[j]-b[j]);
    }
    return sum/(272*398*3);
  });
  return {native,panelMad8,passed:!!native.isHardwareGpu&&/6800 XT/i.test(native.adapterName)&&panelMad8.every(n=>n<1)};
}

export async function phaseSix(v) {
  const repoDir=resolve(repo), parentDir=dirname(repoDir);
  const buildRoot=basename(repoDir)==='ctrl-kw37'&&(existsSync(join(parentDir,'.git'))||existsSync(join(parentDir,'package.json')))?join(parentDir,'build'):join(repoDir,'build');
  const out=resolve(v['out-dir']??v.out??join(buildRoot,'Kaiwu-v3.7-SurfaceNPR-P6'));
  await mkdir(out,{recursive:true});
  const studio=resolve(v.standalone??join(out,'studio.html'));
  if(!v.standalone) execFileSync(process.execPath,[join(repo,'scripts/v37/build-standalone-editorial-html.mjs'),'--out',studio],{windowsHide:true});
  const bin=resolve(v['motion-bin']??join(repo,'native/kaiwu-motion-engine/bin/kaiwu_motion.exe'));
  const path=resolve(v.project??join(repo,'assets/v37/editorial/headrig-cyber/headrig-project.json'));
  const project=await projectFrom('cyber-rain-live2d',path);
  if(!v.project) project.recipe.presetId='cyber-rain-live2d';
  const {ccsAnchors:a,layeredPack:{canvasWidth:W,canvasHeight:H}}=project;
  assert(a,'Refresh CCS anchors before building the offline studio');
  const report=await withStudio(studio,async(page,install)=>{
    const stage=page.locator('.hr-layout canvas');
    if(!v.project) {
      await page.waitForFunction(()=>document.querySelector('.hr-layout canvas')?.stepMotionIntent);
      assert.deepEqual(await stage.evaluate(src=>src.ccsAnchors),a,'Rebuild studio after refreshing anchors');
    }
    const gpu=await install({...project,title:'Cyber 1280×720',width:1280,height:720});
    const sweep=await stage.evaluate((src,p)=>{
      const c=document.createElement('canvas'),ctx=c.getContext('2d');
      c.width=7*1120;c.height=1160;
      ctx.fillStyle='#101828';ctx.fillRect(0,0,c.width,c.height);
      ctx.fillStyle='white';ctx.font='bold 24px monospace';ctx.imageSmoothingEnabled=false;
      [0,10,15,20,25,30,35].forEach((yaw,i)=>{
        const mesh=src.rigQA({...p,angleX:yaw/35},false);
        const xs=mesh.filter(g=>g.writesMaskId==='face').flatMap(g=>g.points.map(q=>q[0]));
        const x=Math.round((src.width-560+Math.min(...xs)+Math.max(...xs))/2);
        ctx.fillText('YAW  '+(yaw?'+':'')+yaw+'°',i*1120+16,30);
        ctx.drawImage(src,x,32,560,560,i*1120,40,1120,1120);
      });
      return c.toDataURL();
    },pose());
    await writeFile(join(out,'p6_static_yaw_sweep_2x.png'),bytes(sweep));
    console.log('Static sweep ready',out);
    if(v['static-only']) return {gpu};
    const {createCcsSurface}=await load('packages/live2d-runtime/src/ccs-surface.ts');
    const noses=noseReference(a,createCcsSurface,project.ccsSurface);
    const views=[],frames=[];
    const {rolls}=await closeups(page,out);
    await copyFile(join(out,'qa-closeup-2x.png'),join(out,'cyber-closeup-2x.png'));
    const grid=await sheet(page,out,'qa-matrix-5x5.png',pitch.flatMap(y=>yaw.map(x=>({
      p:pose(x,y),yaw:x,pitch:y,label:'Yaw '+x+'°   Pitch '+y+'°'}))),5);
    const images={};
    for(const key of ['faceBase','body']) images[key]=await decodePng(new Blob([bytes(project.layeredPack.parts[key].dataUri)],{type:'image/png'}));
    await ensureBackground(page,project,images);
    const regression=measureRigQA(project,[...grid,...rolls],images);
    const backgrounds=await stage.evaluate((src,p)=>[-1,1].flatMap(angleX=>[-1,1].map(angleY=>
      src.rigQA({...p,angleX,angleY,angleZ:angleX}).filter(g=>g.texture==='background'))),pose());
    const gaps=backgrounds.map(mesh=>backdropGapPx(project,mesh,images.background));
    regression.backgroundGapPx=gaps.every(Number.isFinite)?Math.max(...gaps):null;
    regression.gates.backgroundGapPx=regression.backgroundGapPx===0;
    regression.passed&&=regression.gates.backgroundGapPx;
    const audit=await auditBoth(page,out,bin,path).catch(error=>({passed:false,error:error.message}));
    for(const [width,height] of [[1280,720],[1279,720],[1281,720],[1024,1024],[720,1280]]){
      const first=!views.length;
      if(!first) await install({...project,width,height,title:'Cyber '+width+'×'+height});
      const view=await stage.evaluate(sampleSurface,{a,W,H,noses,neutral:pose(),sweep:first,dynamic:first},{timeout:120000});
      assert.deepEqual([view.w,view.h],[width,height]);
      views.push(view);
      frames.push(await stage.evaluate((src,p)=>{src.rigQA(p,false);return src.toDataURL()},pose(35)));
    }
    const comparison=await page.evaluate(async frames=>{
      const c=document.createElement('canvas'),ctx=c.getContext('2d');
      c.width=3600;c.height=840;
      ctx.fillStyle='#101828';ctx.fillRect(0,0,c.width,c.height);
      ctx.fillStyle='white';ctx.font='bold 23px monospace';
      for(const [i,frame] of frames.entries()){
        const img=new Image();img.src=frame;await img.decode();
        const k=Math.min(710/img.width,780/img.height);
        ctx.fillText(img.width+' × '+img.height+'   +35°',i*720+16,34);
        ctx.drawImage(img,i*720+360-k*img.width/2,440-k*img.height/2,k*img.width,k*img.height);
      }
      return c.toDataURL();
    },frames);
    await writeFile(join(out,'p6_cross_aspect_compare.png'),bytes(comparison));
    const gates=phase6Gates(views),mutations=mutationSuite(views);
    const passed=a.evidenceStatus==='VERIFIED'&&gpu.stencilBits>0&&/6800 XT/i.test(gpu.renderer)&&
      Object.values(gates).every(g=>g.passed)&&mutations.passed&&audit.passed&&regression.passed;
    await install({...project,title:'Cyber 60fps'});
    await stage.evaluate((src,p)=>{src.rigQA(p,false)},pose());
    const video=await record(page,out,true).catch(error=>({error:error.message}));
    return {gpu,anchors:a,...gates,mutations,views,regression,audit,video,passed:passed&&video.decodedFrames===600};
  });
  if(v['static-only']) return;
  const hash=async file=>createHash('sha256').update(await readFile(file)).digest('hex');
  Object.assign(report,{studioSha256:await hash(studio),projectSha256:await hash(path),engineSha256:await hash(bin).catch(()=>null)});
  const json=JSON.stringify(report,null,2);
  for(const file of ['p6-antifake-report.json','p6_antifake_report.json']) await writeFile(join(out,file),json);
  const panels=['p6_static_yaw_sweep_2x','p6_cross_aspect_compare','p6_cyber_web_audit','p6_cyber_cpp_audit','cyber-closeup-2x','qa-5chapter-decoded'];
  await writeFile(join(out,'index.html'),`<!doctype html><html lang="zh"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>开物 · 曲面实拍</title>
    <style>body{margin:4vw auto;width:94%;max-width:1420px;background:#101828;color:#ecf4fa;font:18px/1.6 system-ui}
    a{color:#74efe0}img,video{display:block;width:100%;margin:1rem 0 3rem}video{max-height:85vh}</style>
    <h1>开物 3.7　·　统一曲面实拍</h1><p>工程门禁 ${report.passed?'通过':'未通过'}　人工视觉待签收</p>
    <p>${['G0','G1','G2','G3','G4','mutations','audit'].map(k=>k+(report[k].passed?' ✓':' ×')).join('　')}　<a href="p6-antifake-report.json">逐帧数据</a></p>
    ${panels.map((p,i)=>((i===2||i===3)&&report.audit.error)||(i===5&&report.video.error)?'':'<h2>'+['静态转头 · 点击查看 2× 原图','五种画幅','WebGL2','D3D11','局部特写','独立解码抽帧'][i]+'</h2><a href="'+p+'.png"><img alt="'+p+'" src="'+p+'.png"></a>').join('')}
    ${report.video.decodedFrames===600?'<video controls src="p6_cyber_5chapter_60fps.mp4"></video>':'视频验收失败'}</html>`);
  if(!report.passed) process.exitCode=1;
}
