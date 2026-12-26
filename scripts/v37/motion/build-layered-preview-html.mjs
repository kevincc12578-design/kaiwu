import {readFileSync,writeFileSync,realpathSync,mkdirSync} from 'node:fs';
import {resolve,dirname,relative,isAbsolute,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import ts from 'typescript';

// Bundle precisely the two runtime modules. No dependency on the workbench or a dev server.
function compile(name){
  const file=new URL('../../../packages/live2d-runtime/src/layered-wallpaper-'+name+'.ts',import.meta.url);
  return ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS
  }}).outputText;
}
const bundle=`const schema={},runtime={};
((exports)=>{${compile('schema')}})(schema);
((exports,require)=>{${compile('stage')}})(runtime,()=>schema);
Object.assign(runtime,schema);`;
export const runtime=Function(bundle+'return runtime')();

function preview(project,runtime){
  const $=id=>document.getElementById(id);
  const layers=project.layers, ids=filter=>layers.filter(filter).map(l=>l.id);
  const hair=ids(l=>l.motion.kind==='ribbon_chain');
  const earrings=ids(l=>l.motion.kind==='pendulum_rigid');
  const byRole=r=>ids(l=>l.role===r);
  document.title=project.title;
  const canvas=$('view'),panel=$('panel');
  const choices=new Map();
  for(const l of layers){
    const input=document.createElement('input'),label=document.createElement('label');
    input.type='checkbox';input.checked=l.visibleByDefault;
    label.append(input,l.label);$('layers').append(label);
    choices.set(l.id,input);
  }
  function warn(){
    $('warning').hidden=!layers.some(l=>l.backingAudit.status==='NEEDS_INPAINT');
  }
  warn();
  function toggle(){panel.hidden=!panel.hidden}
  $('toggle').onclick=toggle;
  addEventListener('keydown',e=>{
    if(e.code==='KeyD'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey)toggle();
  });
  const modes=[null,earrings,byRole('hair_left'),byRole('hair_right'),[...earrings,...hair]];
  function sync(){
    const manual=$('drive').selectedIndex===4;
    $('manual').hidden=!manual;
    $('degrees').textContent=$('angle').value+'°';
    const solo=modes[$('drive').selectedIndex];
    const legacy=$('legacy').checked;
    $('note').hidden=!legacy;
    $('layers').disabled=legacy;
    stage.setIsolationOptions({hiddenLayerIds:legacy?[]:ids(l=>!choices.get(l.id).checked),
      soloDrivenLayerIds:solo,overrideAnglesDeg:manual?Object.fromEntries(solo.map(id=>[id,+$('angle').value])):{},
      renderMode:legacy?'legacy-single-uv-compare':'layered'});
  }
  panel.oninput=sync;
  for(const [key,hide] of Object.entries({
    bg:l=>l.role!=='background_clean',nohair:l=>hair.includes(l.id),noear:l=>earrings.includes(l.id),all:()=>false
  }))$(key).onclick=()=>{
    $('legacy').checked=false;
    for(const l of layers)choices.get(l.id).checked=!hide(l);
    sync();
  };
  for(const b of document.querySelectorAll('[data-zoom]')){
    const roi=project.isolationRois.find(r=>r.id===b.dataset.zoom);
    b.disabled=!!b.dataset.zoom&&!roi;
    b.onclick=()=>{
      if(!roi){canvas.style.transform='';return}
      const [x,y,w,h]=roi.rectPx;
      const shift=(c,len)=>Math.min(100,Math.max(-100,300*(.5-c/len)));
      canvas.style.transform='translate('+shift(x+w/2,project.width)+'%,'+shift(y+h/2,project.height)+'%) scale(3)';
    };
  }
  let stage,frame;
  window.ready=runtime.mountLayeredWallpaperStage(canvas,project).then(s=>{
    stage=s;sync();
    const start=performance.now();
    function play(t){stage.render((t-start)/1000);frame=requestAnimationFrame(play)}
    play(start);
    window.inspector={stage,project,runtime,warn,stop:()=>cancelAnimationFrame(frame)};
    return true;
  }).catch(e=>{$('error').textContent=String(e);return false});
}

export function buildPreview(input,output){
  if(!/\.html?$/i.test(output)||resolve(output)===resolve(input))throw Error('Expected a separate HTML output');
  const root=realpathSync(dirname(resolve(input)));
  const p=JSON.parse(readFileSync(input,'utf8'));
  runtime.assertLayeredWallpaperProject(p);
  const assets=Object.create(null);
  function embed(key,path){
    if(Object.hasOwn(assets,key))throw Error('Duplicate asset '+key);
    let bytes;
    if(Object.hasOwn(p.assets??{},key))bytes=Buffer.from(p.assets[key].split(',')[1],'base64');
    else {
      const file=realpathSync(resolve(root,path)),rel=relative(root,file);
      if(isAbsolute(rel)||rel.startsWith('..'))throw Error('Outside project '+path);
      bytes=readFileSync(file);
    }
    if(bytes.length<33||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||
      bytes.readUInt32BE(16)!==p.width||bytes.readUInt32BE(20)!==p.height)throw Error('Bad PNG '+path);
    assets[key]='data:image/png;base64,'+bytes.toString('base64');
    return createHash('sha256').update(bytes).digest('hex');
  }
  const hash=embed(p.sourceAssetKey??p.sourceImagePath,p.sourceImagePath);
  if(hash!==p.provenance.sourceSha256.toLowerCase())throw Error('Source hash mismatch');
  for(const l of p.layers)embed(l.assetKey??l.imagePath,l.imagePath);
  p.assets=assets;
  mkdirSync(dirname(output),{recursive:true});
  writeFileSync(output,previewHtml(p));
  return output;
}

export function previewHtml(p){
  runtime.assertLayeredWallpaperProject(p);
  const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<title>开物 · 分层壁纸</title><style>
*{box-sizing:border-box}body{margin:0;color:#eef4f8;background:#0b1118;font:14px/1.6 system-ui}
main{position:fixed;inset:0;overflow:hidden;display:grid;place-items:center}
canvas{width:min(100vw,100vh * ${p.width/p.height});height:auto}
aside,#toggle,#error{position:fixed;top:16px;right:16px}
aside{top:64px;width:min(356px,94vw);max-height:calc(100vh - 78px);overflow:auto;padding:18px;background:#111c2af5;border:1px solid #425061;border-radius:16px}
button,select,fieldset{font:inherit;border:1px solid #48596d;background:#213044;color:inherit;border-radius:8px;padding:6px 10px;margin:3px 0}
button{cursor:pointer}button:hover,#toggle{color:#122127;background:#96eddb}button:disabled{opacity:.4}
fieldset,select{width:100%}label{display:block}input{accent-color:#66e9ca;vertical-align:middle}
h3{font-size:13px;letter-spacing:2px;color:#93d7ce;margin:12px 0 4px}
#warning{background:#ffda78;color:#452d06;padding:8px;border-radius:8px}#error{left:12px;right:auto;color:#ff9494}
</style><main><canvas id="view"></canvas></main><div id="error"></div>
<button id="toggle">隔离检视 [D]</button><aside id="panel" hidden>
<div id="warning" hidden>待补绘 · 摆幅已限 &lt;= 25%</div>
<h3>01　图层可见性</h3><fieldset id="layers"></fieldset>
<button id="bg">纯干净背景</button> <button id="all">恢复全层</button><br>
<button id="nohair">隐藏全部发束</button> <button id="noear">隐藏耳坠</button>
<h3>02　驱动范围</h3><select id="drive"><option>全场景自然播放</option><option>仅摆左右耳坠</option><option>仅摆左侧发束</option><option>仅摆右侧发束</option><option>手动滑杆扫角</option></select>
<div id="manual" hidden>−30° <input id="angle" type="range" min="-30" max="30" value="0"> +30°　<output id="degrees"></output></div>
<h3>03　分层补底版</h3><label><input id="legacy" type="checkbox">旧版单图 UV 对照</label><small id="note" hidden>原画已合成，无法单独隐藏部件。</small>
<h3>04　局部放大 ×3</h3><button data-zoom="cheek_left">耳坠特写</button> <button data-zoom="">全图</button><br>
<button data-zoom="hair_hole_left">左发环孔洞</button> <button data-zoom="hair_hole_right">右发环孔洞</button>
</aside><script>${bundle}
(${preview.toString()})(JSON.parse(document.getElementById('data').textContent),runtime)
</script></html>`;
  const data='<script type="application/json" id="data">'+JSON.stringify(p).replaceAll('<','\\u003c')+'</script>';
  return html.replace('<script>',()=>data+'<script>');
}

export function paths(args=process.argv.slice(2)){
  const flag=k=>args.includes(k)?args[args.indexOf(k)+1]:undefined;
  const input=resolve(flag('--project')??flag('--input')??args[0]??'layered-wallpaper.json');
  const dir=resolve(flag('--out-dir')??dirname(input));
  const output=resolve(flag('--html')??flag('--out')??flag('--output')??
    (args[1]?.endsWith('.html')?args[1]:join(dir,'p7a_layered_preview.html')));
  return {input,output,dir};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const {input,output}=paths();
  console.log(buildPreview(input,output));
}
