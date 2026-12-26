import { sha256Hex, v37 } from '@kaiwu/core-contracts';
import type { AssetTrayService, Candidate } from '../../../components/AssetTray.js';
import {
  checkAsset, composite, cropReference, decodePng, digest, encodePng, inspectRedraw,
  replacement, weights, type RedrawContext,
} from '@kaiwu/graphic-engine/composite';

export type Current=()=>RedrawContext;
// Read-only projection from the local ledger and the B05 parameter digest.
// Never accept these values from an uploaded file or an untrusted preview.
export type Existing={
  tray:Pick<AssetTrayService,'projectId'|'revision'|'preview'>;
  candidate:Candidate;
  inspect:()=>Promise<{job:v37.Job;payloadRef:string;charge:'UNKNOWN'|'CHARGED'|'NOT_CHARGED'}>;
};
export type Input={kind:'manual';png:Blob;licensed:boolean}|{kind:'gflow';existing:Existing};
function check(value:unknown,reason:string):asserts value {
  if(!value) throw Error(reason);
}
async function hash(file:Blob) {
  check(file.size<=50*1024*1024,'INVALID_IMAGE');
  return sha256Hex(new Uint8Array(await file.arrayBuffer()));
}
function mono(width:number,height:number,values:Uint8Array) {
  const data=new Uint8Array(values.length*4);
  for(let i=0;i<values.length;i++) {
    data.fill(values[i]!,i*4,i*4+3);
    data[i*4+3]=255;
  }
  return encodePng({width,height,data});
}

async function readExisting(existing:Existing,current:Current,sourceHash:string) {
  const {tray,candidate}=existing;
  const {requestId,outputId}=candidate;
  async function checked() {
    const {job:raw,payloadRef,charge}=await existing.inspect();
    const {scope,permissionRef}=current();
    const job=v37.decode('Job',JSON.stringify(raw),scope);
    check(tray.projectId===scope.projectId&&tray.revision===scope.revision,'STALE_BASE');
    check(['RECEIVED','CHECKED'].includes(job.state)&&job.usageRef&&
      (charge==='CHARGED'||charge==='NOT_CHARGED'),'RECONCILE');
    check(job.provider==='gflow'&&job.model==='nano3'&&job.scopeRef===permissionRef&&
      job.requestId===requestId&&job.outputHashes.length===1&&/^[0-9a-f]{64}$/.test(payloadRef)&&
      job.inputHash===digest(['IMAGE_GENERATE',payloadRef,[sourceHash]]),'DENIED');
    return {job,charge};
  }
  const record=await checked();
  const {selection:s,bytes}=await tray.preview({requestId,outputId});
  const {scope}=current();
  checkAsset(s.asset,scope);
  check(s.projectId===scope.projectId&&s.baseRev===scope.revision&&s.requestId===requestId&&
    s.replaces===undefined&&s.asset.id===outputId&&s.asset.sha256===record.job.outputHashes[0]&&
    bytes.size===s.asset.bytes&&await hash(bytes)===s.asset.sha256,'ASSET_MISMATCH');
  return {png:bytes,selection:s,record,recheck:async()=>{
    check(digest(await checked())===digest(record),'RECHECK_REQUIRED');
    checkAsset(s.asset,current().scope);
  }};
}

// All inputs and full-resolution results stay local. The reference is the
// sole derivative eligible for a separate B07 review. No dispatch or adoption.
export async function prepareRedraw(current:Current,original:Blob,mask:Uint8Array,feather:number) {
  const ctx=current();
  const {base,p,asset,lockedHash}=inspectRedraw(ctx);
  const {projectId,revision:baseRev}=ctx.scope;
  function fresh() {
    const latest=current();
    check(latest.scope.projectId===projectId,'DENIED');
    check(latest.scope.revision===baseRev,'STALE_BASE');
    const now=inspectRedraw(latest);
    check(now.lockedHash===lockedHash,'LOCKED_TARGET');
    check(now.base===base,'RECHECK_REQUIRED');
    return latest;
  }
  const alpha=weights(ctx,mask,feather);
  const maskHash=sha256Hex(mask);
  check(original.size===asset.bytes&&await hash(original)===asset.sha256,'ASSET_MISMATCH');
  const source=await decodePng(original);
  const {width,height}=source;
  check(width===p.pixelWidth&&height===p.pixelHeight,'ASSET_MISMATCH');
  const crop=cropReference(source,alpha);
  const png=await encodePng(crop);
  const sourceHash=await hash(png);
  const maskPng=await mono(width,height,alpha);
  const binding={projectId,baseRev,target:ctx.target,base,lockedHash,original:asset.sha256,
    box:{...crop.box},maskHash,alphaHash:sha256Hex(alpha),feather,sourceHash};
  fresh();
  return {
    reference:{png,delivery:{kind:'REFERENCE' as const,sourceHash}},
    maskPng,box:{...crop.box},fresh,
    async compose(input:Input) {
      fresh();
      check(input.kind==='gflow'||(input.kind==='manual'&&input.licensed===true),'DENIED');
      const remote=input.kind==='gflow'?await readExisting(input.existing,()=>fresh(),sourceHash):undefined;
      const file=input.kind==='manual'?input.png:remote!.png;
      const patch=await decodePng(file);
      if(remote) check(remote.selection.width===patch.width&&remote.selection.height===patch.height,'ASSET_MISMATCH');
      const {image,diff,changed}=composite(source,alpha,patch);
      const result=await encodePng(image);
      const diffPng=await mono(width,height,diff);
      const resultHash=await hash(result);
      const evidence={...binding,kind:input.kind,candidate:await hash(file),resultHash,
        changed,diffHash:sha256Hex(diff),requestId:remote?.record.job.requestId,
        usageRef:remote?.record.job.usageRef,outputId:remote?.selection.asset.id};
      async function verify() {
        if(remote) await remote.recheck();
        return fresh();
      }
      const change=replacement(await verify(),'redraw-'+resultHash,resultHash);
      return {result,maskPng,diffPng,evidence,change,verify};
    },
  };
}
export type RedrawSession=Awaited<ReturnType<typeof prepareRedraw>>;
export type RedrawPreview=Awaited<ReturnType<RedrawSession['compose']>>;
