import { makeCcsKernel } from './ccs-surface.js';
import { createCcsRegistration, assertHeadRigProject, type HeadRigProjectV1, type HeadRigCustomTextures } from './headrig-schema.js';
import { createSkullSurface, evaluateHeadRigGeometry } from './headrig-deformer.js';
import { createHeadRigPendulumSolver } from './headrig-pendulum.js';
import { HEADRIG_EXPRESSION_PRESETS, type HeadRigExpression } from './headrig-presets.js';
import { createHeadRigStage } from './headrig-stage.js';

const slots = ['faceSkin','irisLeft','irisRight','hairBack','hairFront'] as const;
function requireImages(project: HeadRigProjectV1, files?: Record<string,string>) {
  assertHeadRigProject(project);
  if (files) {
    project=structuredClone(project);
    for (const part of Object.values(project.layeredPack?.parts??{}))
      if (part.path) part.dataUri ??= files[part.path];
    const custom=project.customTextures;
    if (custom) for (const key of slots) {
      const path=custom[`${key}Path`];
      if (path && files[path]) custom[`${key}DataUri`] ??= files[path];
    }
  }
  for (const [key,part] of Object.entries(project.layeredPack?.parts??{}))
    if (!part.dataUri) throw Error('MISSING_HEADRIG_TEXTURE '+key);
  const t = project.customTextures;
  if (t) for (const key of slots) {
    if (t[`${key}Path`] && !t[`${key}DataUri`]) throw Error('MISSING_HEADRIG_TEXTURE '+key);
  }
  if (files) assertHeadRigProject(project);
  return project;
}

// One directly downloadable ZIP Blob, with the same JSON and asset map
// available to hosts using the SceneMotion bundle interface.
export function exportHeadRigForCppEngine(project: HeadRigProjectV1, assets?: Record<string,string>) {
  project = requireImages(project,assets);
  const customTextures: HeadRigCustomTextures = {}, files: Record<string,string> = {};
  for (const key of slots) {
    const uri = project.customTextures?.[`${key}DataUri`];
    if (uri) {
      const file = key+'.'+uri.slice(11,uri.indexOf(';'));
      files[file] = uri;
      customTextures[`${key}Path`] = file;
    }
  }
  const layeredPack = project.layeredPack && structuredClone(project.layeredPack);
  if (layeredPack) {
    delete layeredPack.manifestPath;
    layeredPack.parts = Object.fromEntries(Object.entries(layeredPack.parts).map(([key,{dataUri,...part}]) => {
      const path = 'parts/'+key+(dataUri!.startsWith('data:image/jpeg;')?'.jpg':'.png');
      files[path] = dataUri!;
      return [key,{...part,path}];
    }));
  }
  const disk = {...project,layeredPack,customTextures:project.customTextures && customTextures};
  assertHeadRigProject(disk);
  const projectJson = JSON.stringify(disk,null,2);
  const encoder = new TextEncoder();
  const entries = new Map([['project.json',encoder.encode(projectJson)]]);
  for (const [path,uri] of Object.entries(files))
    entries.set(path,Uint8Array.from(atob(uri.slice(uri.indexOf(',')+1)),c => c.charCodeAt(0)));
  // ZIP STORE with fixed DOS epoch, UTF-8 and CRC32. Names are generated above.
  const crc = Uint32Array.from({length:256},(_,v) => {
    for (let i=0;i<8;i++) v = (v>>>1)^((v&1)?0xedb88320:0);
    return v;
  });
  const local: BlobPart[] = [], directory: BlobPart[] = [];
  let offset = 0, size = 0;
  for (const [path,bytes] of entries) {
    const name = encoder.encode(path);
    let checksum = -1;
    for (const b of bytes) checksum = (checksum>>>8)^crc[(checksum^b)&255]!;
    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0,0x04034b50,true); header.setUint16(4,20,true);
    header.setUint16(6,0x800,true); header.setUint16(12,33,true);
    header.setUint32(14,~checksum,true); header.setUint32(18,bytes.length,true);
    header.setUint32(22,bytes.length,true); header.setUint16(26,name.length,true);
    local.push(header,name,bytes);
    const record = new DataView(new ArrayBuffer(46));
    record.setUint32(0,0x02014b50,true); record.setUint16(4,20,true);
    new Uint8Array(record.buffer,6,26).set(new Uint8Array(header.buffer,4));
    record.setUint32(42,offset,true);
    directory.push(record,name);
    offset += 30+name.length+bytes.length; size += 46+name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true); end.setUint16(8,entries.size,true); end.setUint16(10,entries.size,true);
  end.setUint32(12,size,true); end.setUint32(16,offset,true);
  return Object.assign(new Blob([...local,...directory,end],{type:'application/zip'}),{projectJson,files});
}

function play(project: HeadRigProjectV1, mount: typeof createHeadRigStage, geometry: typeof evaluateHeadRigGeometry,
  solver: typeof createHeadRigPendulumSolver, presets: typeof HEADRIG_EXPRESSION_PRESETS, validate: typeof assertHeadRigProject, register: typeof createCcsRegistration) {
  const status = document.querySelector('output')!, roll = document.querySelector('input')!;
  const stage = mount(document.querySelector('canvas')!,project,{
    onBackendChange:backend => { status.textContent = backend === 'webgl2' ? 'WebGL2' : 'Canvas2D 降级'; },
  },geometry,solver,presets,validate);
  let expression = {...project.defaultParams}, time = performance.now(), playing = true;
  let x = expression.angleX, y = expression.angleY;
  roll.value = String(expression.angleZ);
  const names: Record<HeadRigExpression,string> = {
    'vowel-a':'A','vowel-i':'I','vowel-u':'U','vowel-e':'E','vowel-o':'O',
    neutral:'默认','happy-fang':'大笑','wink-l':'左 Wink','wink-r':'右 Wink','smug-skew':'歪嘴笑',
    'surprised-o':'惊讶','pout-angry':'撇嘴','sleepy-smile':'弯月笑',
  };
  for (const key of Object.keys(names) as HeadRigExpression[]) {
    const button = document.createElement('button');
    button.textContent = names[key]; button.dataset.expression = key;
    button.onclick = () => {
      expression = {...presets[key]};
      if (key==='neutral') { x = y = 0; roll.value = '0'; }
      playing = true;
    };
    document.querySelector('nav')!.append(button);
  }
  const clamp = (a: number) => Math.max(-1,Math.min(1,a));
  document.querySelector('main')!.addEventListener('pointermove',e => {
    const box = stage.canvas.getBoundingClientRect();
    const model=stage.getProject(),asset=register(model);
    const scale=Math.min(box.width/model.width,box.height/model.height)*
      Math.min(model.width/asset.W,model.height/asset.H);
    if (!(scale>0)) return;
    const [u,v]=asset.toCcs(asset.X(asset.W/2+(e.clientX-box.left-box.width/2)/scale),
      asset.Y(asset.H/2+(e.clientY-box.top-box.height/2)/scale));
    x=clamp(u/1.5); y=clamp(v/1.5);
    playing = true;
  });
  function frame(now: number) {
    if (playing) {
      const p = {...expression,angleX:x,angleY:y,angleZ:Number(roll.value),
        eyeBallX:clamp(expression.eyeBallX+x*.52),eyeBallY:clamp(expression.eyeBallY+y*.48)};
      stage.renderFrame(p,stage.stepPhysics((now-time)/1000,p));
    }
    time = now; requestAnimationFrame(frame);
  }
  Object.assign(window,{__KAIWU_HEADRIG__:{stage,ready:stage.ready,pause:() => { playing = false; },
    play:() => { playing = true; },renderAuditSheetDataUri:stage.renderAuditSheetDataUri}});
  stage.ready.then(() => requestAnimationFrame(frame)).catch(() => { status.textContent = '贴图解码失败'; });
}

export function buildStandaloneHeadRigHtml(project: HeadRigProjectV1, assets?: Record<string,string>): string {
  project = requireImages(project,assets);
  const literal = (x: unknown) => JSON.stringify(x).replace(/</g,'\\u003c')
    .replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  // Pass the factory explicitly so bundlers can rename imports safely.
  const geometry = `((evaluate,surface,kernel,register)=>(p,a,b,m)=>evaluate(p,a,b,m,surface,kernel,register))(${evaluateHeadRigGeometry.toString()},${createSkullSurface.toString()},(${makeCcsKernel.toString()})().createCcsSurface,${createCcsRegistration.toString()})`;
  const args = [literal(project),createHeadRigStage.toString(),geometry,
    createHeadRigPendulumSolver.toString(),literal(HEADRIG_EXPRESSION_PRESETS),assertHeadRigProject.toString(),createCcsRegistration.toString()];
  const title = project.title.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:">
<title>${title}</title><style>
*{box-sizing:border-box}body{margin:0;color:#21233b;background:#f8f8fc;font:14px system-ui;display:grid;
grid-template-rows:auto minmax(0,1fr) auto;height:100dvh}header,footer{display:flex;align-items:center;
justify-content:space-between;padding:12px 4vw;gap:12px;flex-wrap:wrap}main{background:${project.backgroundHex};
display:grid;place-items:center;overflow:hidden;touch-action:none}canvas{display:block;width:100%;height:100%;
object-fit:contain;min-height:0}nav,label{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
button{background:#fff;color:inherit;border:1px solid #aab0c3;border-radius:6px;padding:7px 11px;cursor:pointer}
button:hover,button:focus{background:#252849;color:white}input{accent-color:#434888}</style>
<body><header><b>${title}</b><output></output></header><main><canvas></canvas></main>
<footer><nav></nav><label>歪头<input type="range" min="-1" max="1" step="0.01"></label></footer>
<script>(function(){var __name=function(f){return f};(${play.toString()})(${args.join(',')});})();</script></body></html>`;
}
