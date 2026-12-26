import {createHash} from 'node:crypto';
import {existsSync,lstatSync,mkdtempSync,mkdirSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const hash=b=>createHash('sha256').update(b).digest('hex');
const roles={'guide.wav':'voice','guide.vtt':'captions','product.txt':'copy','performance.json':'performance','standby.png':'still'};

// Input is an L11 Staged directory plus current service pins. Do not execute
// index.html, walk manifest paths, or accept credentials from the bundle.
export function readRuntime(dir,pins) {
  function read(name,sha) {
    const path=join(dir,name);
    if (!lstatSync(path).isFile()) throw Error('DENIED');
    const data=readFileSync(path);
    if (hash(data)!==sha) throw Error('RECHECK_REQUIRED '+name);
    return data;
  }
  const manifest=JSON.parse(read('manifest.json',pins.manifestSha256));
  read('index.html',pins.indexSha256);
  if (manifest.route!=='static' || manifest.entry!=='index.html' ||
      manifest.recipient!==pins.recipient || manifest.channel!==pins.channel) throw Error('DENIED');
  const files={};
  for (const [name,role] of Object.entries(roles)) {
    const item=manifest.files.find(x=>x.path===name && x.role===role);
    if (!item) throw Error('NEED_EVIDENCE '+name);
    files[name]=read(name,item.sha256);
    if (files[name].length!==item.bytes) throw Error('RECHECK_REQUIRED '+name);
  }
  if (manifest.files.length!==Object.keys(roles).length) throw Error('INVALID_MANIFEST');
  const score=JSON.parse(files['performance.json']);
  if (!score.track || !score.cues.length) throw Error('NEED_EVIDENCE');
  return {files,runtime:{manifestSha256:pins.manifestSha256,identity:manifest.identity,
    copy:files['product.txt'].toString(),score,replay:files['guide.wav'].toString('base64'),
    standby:files['standby.png'].toString('base64')}};
}

function player(copy,cues) {
  const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'">
<title>开物 · 本地回放</title>
<style>
body{margin:0 auto;max-width:72rem;background:#101724;color:#f2f5fa;font:1rem/1.6 system-ui}
video,img,audio{width:100%}section{padding:0 1rem;overflow-wrap:anywhere}
button{color:#101724;background:#82bcff;border:0;border-radius:.4rem;font:inherit;padding:.4rem 1rem}
</style>
<main><video controls hidden playsinline poster="still.png" src="movie.webm"></video>
<div><img src="still.png" alt="静态画板"><audio controls src="guide.wav"></audio></div>
<section><button hidden>切到有声静帧</button><h1>${escape(copy.replaceAll('\n',' · '))}</h1>
<details open><summary>讲解全文</summary>${cues.map(c=>'<p>'+escape(c.text)+'</p>').join('')}</details></section></main>
<script>
const v=document.querySelector('video'), a=document.querySelector('audio'), fallback=document.querySelector('div'), button=document.querySelector('button');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
let manual=false;
function update(){
  const still=manual||reduce.matches||!!v.error||navigator.hardwareConcurrency<=2||!v.canPlayType('video/webm; codecs="vp9, opus"');
  const from=still?v:a, to=still?a:v;
  if(v.hidden!==still){from.pause();to.currentTime=from.currentTime}
  v.hidden=button.hidden=still;fallback.hidden=!still;
}
button.onclick=()=>{manual=true;update()};
reduce.onchange=v.onerror=update;
document.onvisibilitychange=()=>{if(document.hidden){a.pause();v.pause()}};
update();
</script></html>`;
}

const active=new Set();
// prepare returns a Playwright JSHandle to prepareMovie in a private, offline
// browser context. authorize is a host policy check, never a network job.
export async function exportMovie({destination,dir,pins,prepare,authorize,signal}) {
  const dest=resolve(destination);
  if (active.has(dest) || existsSync(dest)) throw Error('ID_REUSE');
  active.add(dest);
  let stage,handle;
  try {
    const request=structuredClone(pins);
    async function allow(phase,data) {
      if (await authorize(structuredClone({phase,pins:request,...data}))!==true) throw Error('DENIED');
    }
    await allow('read',{});
    const {files,runtime}=readRuntime(dir,request);
    handle=await prepare(runtime);
    const meta=await handle.evaluate(m=>m.meta);
    await allow('render',{meta});
    // The destination parent must be private to this host. Nothing is
    // handed out until verification and the final policy check succeed.
    stage=mkdtempSync(dest+'.partial-');
    mkdirSync(join(stage,'png'));
    mkdirSync(join(stage,'web'));
    const digests={};
    function write(name,data) {
      writeFileSync(join(stage,name),data,{flag:'wx'});
      digests[name]=hash(data);
    }
    for (const name of ['guide.wav','guide.vtt','performance.json']) write('web/'+name,files[name]);
    write('web/index.html',player(runtime.copy,runtime.score.cues));
    const png=async i=>Buffer.from(await handle.evaluate((m,n)=>m.png(n),i),'base64');
    write('web/still.png',await png(null));
    for (let i=0;i<meta.frames.length;i++)
      write('png/'+String(i).padStart(6,'0')+'.png',await png(i));
    const {num,den}=meta.fps;
    execFileSync('ffmpeg',['-nostdin','-v','error','-xerror','-n',
      '-framerate',num+'/'+den,'-start_number','0','-i','png/%06d.png',
      '-i','web/guide.wav','-i','web/guide.vtt','-map','0:v','-map','1:a','-map','2:s',
      '-c:v','libvpx-vp9','-threads','2','-row-mt','1','-speed','5','-lossless','1',
      '-pix_fmt','yuv420p','-fps_mode','passthrough','-c:a','libopus','-b:a','128k',
      '-ar','48000','-c:s','webvtt','web/movie.webm'],{cwd:stage,windowsHide:true});
    digests['web/movie.webm']=hash(readFileSync(join(stage,'web/movie.webm')));
    const raw=Buffer.from(JSON.stringify({version:'kw37.movie.1',meta,digests},null,2));
    const sha256=hash(raw);
    writeFileSync(join(stage,'manifest.json'),raw,{flag:'wx'});
    const decoder=fileURLToPath(new URL('./verify.py',import.meta.url));
    execFileSync('python',['-B','-X','utf8',decoder,stage,sha256],{windowsHide:true,stdio:['ignore','ignore','pipe']});
    await allow('handoff',{meta,sha256,digests});
    await handle.evaluate(m=>m.check());
    readRuntime(dir,request);
    for (const [name,sha] of Object.entries({...digests,'manifest.json':sha256}))
      if (hash(readFileSync(join(stage,name)))!==sha) throw Error('RECHECK_REQUIRED');
    if (signal?.aborted) throw Error('DENIED');
    if (existsSync(dest)) throw Error('ID_REUSE');
    renameSync(stage,dest);
    stage=undefined;
    return {dest,sha256};
  } finally {
    active.delete(dest);
    if (stage) rmSync(stage,{recursive:true,force:true});
    if (handle) {
      await handle.evaluate(m=>m.close()).catch(()=>{});
      await handle.dispose().catch(()=>{});
    }
  }
}
