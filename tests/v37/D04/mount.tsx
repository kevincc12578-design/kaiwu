import {createRoot} from 'react-dom/client';
import {PathInspector} from '../../../apps/workbench/src/v37/studio/paths/index';
import {openPath,savePath} from '../../../packages/graphic-engine/src/path';
import {scene,saveObject,openObject,readOriginal} from '../../../packages/graphic-engine/src/scene';
import {sha256Hex} from '../../../packages/core-contracts/src/index';

const w=window as any;
w.mount=async ({doc,base64,json}:any)=>{
  const asset=doc.project.assets[0], layer=doc.project.layers[1];
  if(!base64) {
    const canvas=document.createElement('canvas');
    canvas.width=320; canvas.height=240;
    const ctx=canvas.getContext('2d')!;
    ctx.fillStyle='#175265';ctx.fillRect(0,0,320,240);
    ctx.fillStyle='#ef9c49';ctx.fillRect(160,0,160,240);
    ctx.fillStyle='#e2f2f4';ctx.beginPath();ctx.arc(142,118,22,0,Math.PI*2);ctx.fill();
    base64=canvas.toDataURL().split(',')[1];
  }
  const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
  if(!json) {
    asset.sha256=sha256Hex(bytes);asset.bytes=bytes.length;
    const bitmap=saveObject({version:1,kind:'bitmap',width:320,height:240,assetId:asset.id,sha256:asset.sha256,
      pixelWidth:320,pixelHeight:240,crop:{x:0,y:0,width:320,height:240}});
    layer.payloadRef=bitmap.ref;
    json=bitmap.json;
  }
  const original=await readOriginal(asset,bytes);
  const payload=JSON.parse(json).version===2?openPath(doc,layer,json):openObject(doc,layer,json);
  const tree=scene(doc,'main',()=>undefined);
  createRoot(document.querySelector('main')!).render(
    <PathInspector tree={tree} id={layer.id} payload={payload} original={original} protectedIds={new Set()}
      commit={async change=>{
        if(w.deny) throw Error('DENIED');
        if(change.operation.after.version!==2) throw Error('EXPECTED_PATH');
        // Export the proposal to the test runner. No service receipt or revision is issued.
        w.proposal={doc:change.candidate,base64,json:savePath(change.operation.after).json};
      }}/>);
};
