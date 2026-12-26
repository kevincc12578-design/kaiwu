import {sha256Hex} from '@kaiwu/core-contracts';
import type {Frames} from './frames.js';

export type Format='poster'|'motion'|'hero'|'screen';

const playback=`
const root=document.querySelector('main'), still=document.querySelector('img'), canvas=document.querySelector('canvas');
const base=new Image(), media=matchMedia('(prefers-reduced-motion: reduce)');
const {samples,crop:[x,y,w,h],duration}=JSON.parse(document.querySelector('#data').textContent);
const low=navigator.hardwareConcurrency<=2 || navigator.deviceMemory<=2 || navigator.connection?.saveData;
let task,ctx,start,last,slow=0,failed=false;
function stop(reason){
  cancelAnimationFrame(task);
  canvas.hidden=true;
  still.hidden=false;
  root.dataset.mode=reason;
}
function tick(now){
  if(now-last>80 && ++slow>=4){failed=true;return stop('slow')}
  last=now;
  const us=Math.floor((now-start)*1000);
  if(us>=duration && root.dataset.format!=='screen')return stop('end');
  const time=us%duration;
  let lo=0,hi=samples.length;
  while(lo+1<hi){
    const mid=(lo+hi)>>1;
    if(samples[mid][0]<=time)lo=mid;else hi=mid;
  }
  const [,dx,dy]=samples[lo];
  ctx.drawImage(base,0,0);
  ctx.drawImage(still,x,y,w,h,x+dx,y+dy,w,h);
  canvas.hidden=false;
  still.hidden=true;
  root.dataset.mode='playing';
  root.dataset.frame=lo;
  task=requestAnimationFrame(tick);
}
function update(){
  stop('still');
  if(media.matches)return stop('reduced');
  if(low)return stop('low');
  if(document.hidden || failed || !base.naturalWidth || !still.naturalWidth)return;
  ctx=canvas.getContext('2d');
  if(!ctx)return;
  start=last=performance.now();
  task=requestAnimationFrame(tick);
}
canvas.addEventListener('contextlost',()=>{failed=true;stop('still')});
media.addEventListener('change',update);
document.addEventListener('visibilitychange',update);
if(!low){
  base.src=document.querySelector('#base').content.querySelector('img').src;
  Promise.all([base.decode(),still.decode()]).then(update,()=>stop('still'));
}
update();`;

export function offlinePage(f:Frames,format:Exclude<Format,'poster'>) {
  const digest=sha256Hex(playback).match(/../g)!;
  const scriptHash=btoa(String.fromCharCode(...digest.map(byte=>parseInt(byte,16))));
  const {width,height}=f.board;
  const label=f.label.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
  const data=JSON.stringify({samples:f.samples,crop:f.crop,duration:f.timeline.durationUs});
  const hero=format==='hero';
  return new Blob([`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'sha256-${scriptHash}'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${label}</title>
<style>body{margin:0;background:${hero?'#fff':'#111'}}
main{display:grid;grid-template-columns:minmax(0,1fr);place-items:center;${hero?'max-width:1440px;margin:auto':'height:100dvh'}}
header{width:100%;line-height:0}
img,canvas{width:100%;height:auto;max-height:100dvh;object-fit:contain}
[hidden]{display:none}</style>
<main data-format="${format}" data-mode="still" data-source="${f.sourceHash}" aria-label="${label}">
${hero?'<header>':''}<img alt="${label}" src="${f.still.toDataURL()}">
<canvas hidden role="img" aria-label="${label}" width="${width}" height="${height}"></canvas>${hero?'</header>':''}
</main><template id="base"><img src="${f.base.toDataURL()}"></template>
<script id="data" type="application/json">${data}</script><script>${playback}</script></html>`],
    {type:'text/html;charset=utf-8'});
}
