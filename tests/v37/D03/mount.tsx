import { createRoot } from 'react-dom/client';
import { RedrawPanel, prepareRedraw } from '../../../apps/workbench/src/v37/studio/redraw';
import { cropReference, rectangle, digest, inspectRedraw, decodePng } from '../../../packages/graphic-engine/src/composite';
import { saveObject } from '../../../packages/graphic-engine/src/objects';
import { sha256Hex } from '../../../packages/core-contracts/src';

const win=window as any;
win.checkHole = () => {
  const data = new Uint8Array(5*3*4).fill(199);
  const mask = Uint8Array.from([0,0,0,0,0,0,255,0,255,0,0,0,0,0,0]);
  return [...cropReference({width:5,height:3,data},mask).data];
};

const png=(b:number[])=>new Blob([new Uint8Array(b)],{type:'image/png'});
async function exportPreview(crop:Blob,preview:any) {
  const {maskPng,diffPng,result,evidence,change}=preview;
  const bytes=async(b:Blob)=>[...new Uint8Array(await b.arrayBuffer())];
  return {crop:await bytes(crop),mask:await bytes(maskPng),diff:await bytes(diffPng),
    final:await bytes(result),evidence,change};
}

win.mount=async({docs:{Project:project,Job},eu,source,candidate,reopen}:any)=>{
  const original=png(source),patch=png(candidate);
  const asset=project.assets[0];
  const [,image]=project.layers;
  delete asset.retentionUntil;
  Object.assign(asset,{sha256:sha256Hex(new Uint8Array(source)),bytes:source.length});
  const bitmap=saveObject({kind:'bitmap',version:1,assetId:asset.id,sha256:asset.sha256,
    width:128,height:96,pixelWidth:64,pixelHeight:48,crop:{x:2,y:2,width:60,height:44}});
  project.unresolved=['event.date'];
  project.layers.push({...image,id:'protected',locked:true,order:2});
  project.boards[0].layerIds.push('protected');
  image.payloadRef=bitmap.ref;
  const doc={project,ruleDomain:'graphic',bindings:[{id:'event.date',objectId:'event',euId:image.euId}]};
  const allow=new Set(['origin','license','local','permit','redraw']);
  const scope={projectId:project.identity.projectId,revision:7,eu,authorize:(_:string,id:string)=>allow.has(id)};
  const allowed=rectangle(64,48,{x:14,y:10,width:20,height:16});
  const ctx={doc,scope,allowed,permissionRef:'redraw',protectedIds:new Set<string>(),target:image.id,objectJson:bitmap.json};
  const current=()=>ctx;
  if(reopen) {
    const result=png(reopen.bytes);
    project.assets.push({...asset,id:reopen.assetId,sha256:sha256Hex(new Uint8Array(reopen.bytes)),bytes:result.size});
    image.assetIds=[reopen.assetId];
    image.payloadRef=reopen.to;
    ctx.objectJson=reopen.objectJson;
    return {inspect:inspectRedraw(ctx).lockedHash,decoded:(await decodePng(result)).width};
  }
  const before=digest(doc);
  const mask=rectangle(64,48,{x:16,y:12,width:16,height:12});
  const session=await prepareRedraw(current,original,mask,2);
  const input={kind:'manual' as const,png:patch,licensed:true};
  const preview=await session.compose(input);
  const rect=await exportPreview(session.reference.png,preview);
  const rejected:string[]=[];
  async function reject(test:string,code:string,action:()=>unknown) {
    try {await action()} catch(e) {
      if(e instanceof Error&&e.message===code) {rejected.push(test+' '+code);return;}
      throw e;
    }
    throw Error(test+' expected '+code);
  }
  await reject('unauthorized fringe','DENIED',()=>prepareRedraw(current,original,mask,3));
  const full=()=>({...ctx,allowed:new Uint8Array(64*48).fill(255)});
  await reject('outside visible crop','DENIED',()=>prepareRedraw(full,original,rectangle(64,48,{x:0,y:0,width:4,height:4}),0));
  await reject('empty','INVALID_MASK',()=>prepareRedraw(current,original,new Uint8Array(mask.length),2));
  await reject('original','ASSET_MISMATCH',()=>prepareRedraw(current,patch,mask,2));
  await reject('consent','DENIED',()=>session.compose({...input,licensed:false}));
  await reject('ratio','SIZE_MISMATCH',()=>session.compose({...input,png:original}));
  const corrupt=candidate.slice();corrupt[46]^=1;
  await reject('crc','INVALID_IMAGE',()=>session.compose({...input,png:png(corrupt)}));
  allow.delete('redraw');
  await reject('revocation','DENIED',()=>preview.verify());
  allow.add('redraw');
  asset.retentionUntil='2000-01-01T00:00:00Z';
  await reject('expired source','DENIED',()=>preview.verify());
  delete asset.retentionUntil;
  image.locked=true;
  await reject('locked product','LOCKED_TARGET',()=>prepareRedraw(current,original,mask,0));
  image.locked=false;
  ctx.protectedIds.add('group');
  await reject('protected parent','LOCKED_TARGET',()=>session.compose(input));
  ctx.protectedIds.clear();
  project.layers[0].locked=true;
  await reject('locked ancestor','LOCKED_TARGET',()=>session.compose(input));
  project.layers[0].locked=false;
  project.layers[2].opacity=0.39;
  await reject('lock drift','LOCKED_TARGET',()=>preview.verify());
  project.layers[2].opacity=image.opacity;
  scope.revision++;
  await reject('late','STALE_BASE',()=>session.compose(input));
  scope.revision--;
  const payloadRef=digest({prompt:'test',aspect:'1:1'});
  const job={...Job,provider:'gflow',model:'nano3',scopeRef:'redraw',state:'RECEIVED',
    usageRef:'bill',outputHashes:[sha256Hex(new Uint8Array(candidate))],
    inputHash:digest(['IMAGE_GENERATE',payloadRef,[session.reference.delivery.sourceHash]])};
  let charge='UNKNOWN',reads=0;
  const selection={projectId:scope.projectId,requestId:job.requestId,baseRev:7,width:40,height:32,
    asset:{...asset,id:'output',sha256:job.outputHashes[0],bytes:candidate.length}};
  const existing:any={inspect:async()=>({job,payloadRef,charge}),candidate:{requestId:job.requestId,outputId:'output'},
    tray:{projectId:scope.projectId,revision:7,preview:async()=>{reads++;return {selection,bytes:patch,ticket:'fixture'};}}};
  const fromTray=()=>session.compose({kind:'gflow',existing});
  await reject('unknown charge','RECONCILE',fromTray);
  charge='NOT_CHARGED';
  job.state='SENT';
  await reject('in flight','RECONCILE',fromTray);
  job.state='RECEIVED';
  const hash=job.inputHash;
  job.inputHash=digest(['IMAGE_GENERATE',payloadRef,[asset.sha256]]);
  await reject('full image job','DENIED',fromTray);
  job.inputHash=hash;
  if(reads!==0) throw Error('unexpected preview');
  selection.projectId='wrong';
  await reject('wrong project','ASSET_MISMATCH',fromTray);
  selection.projectId=scope.projectId;
  const fromJob=await fromTray();
  if(fromJob.change.to!==preview.change.to||digest(doc)!==before) throw Error('unexpected change');
  for(let y=15;y<=20;y++) mask.fill(0,y*64+21,y*64+27);
  allowed[17*64+23]=0;
  await reject('authority changed','RECHECK_REQUIRED',()=>preview.verify());
  const holeSession=await prepareRedraw(current,original,mask,2);
  const hole=await exportPreview(holeSession.reference.png,await holeSession.compose(input));
  allowed[17*64+23]=255;
  createRoot(document.getElementById('root')!).render(<RedrawPanel current={current} read={async()=>original}
    onReview={async(p)=>{win.review=p.evidence}}/>);
  return {rect,hole,rejected};
};
