import { useMemo } from 'react';
import { canonicalJson, sha256Hex } from '@kaiwu/core-contracts';
import type { WorkbenchApiClient } from '../../../lib/api-client.js';
import { DeliveryButtons, packGraphic, type GraphicAccess, type GraphicInput } from '../delivery/index.js';
import { load, type Poster } from './poster.js';
import { ApiClientError } from '../../../lib/api-client.js';

function bind({view,doc}:Poster) {
  const access:GraphicAccess={
    fonts:[],posterDocumentHash:sha256Hex(canonicalJson(doc)),
    scope:{projectId:view.projectId,revision:view.baseRev,eu:view.eu,
      authorize:(purpose,id)=>view.grants[purpose]?.includes(id)===true},
  };
  const assets=new Map<string,Uint8Array>();
  const product=doc.project.assets.find(a=>a.id==='asset.product.hero')!;
  for(const a of doc.project.assets){
    const note=doc.project.findings.find(f=>'manual.'+f.target===a.sourceRef && f.kind==='observed');
    const bytes=a.id===product.id ? Uint8Array.from(view.pngHex.match(/../g)!,p=>parseInt(p,16))
      : new TextEncoder().encode(note?.value??'');
    if(sha256Hex(bytes)!==a.sha256)throw Error('ASSET_MISMATCH');
    assets.set(a.sha256,bytes);
  }
  const values:Record<string,string>={'brand.mark':view.mark,'event.title':view.title,
    'event.date':view.date,'event.booth':view.booth,'product.hero':product.sha256,accent:view.color};
  const input:GraphicInput={doc,assets,payloads:new Map(doc.project.layers.map(l=>[l.payloadRef,values[l.id]!])),
    extension:{type:'manual.poster.v1',pinHash:doc.project.pinHash}};
  return {access,input,boardId:'poster',canvas:()=>document.querySelector<SVGSVGElement>('.poster-open svg[data-testid="kw37-board"]')};
}

export function PosterDelivery({api,poster,disabled,onOpen}:{
  api:WorkbenchApiClient;poster?:Poster;disabled:boolean;onOpen?:(p:Poster)=>void;
}) {
  const current=useMemo(()=>poster?bind(poster):undefined,[poster?.doc,poster?.view]);
  async function trusted(projectId:string,revision:number){
    if(!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(projectId))throw Error('无效工程编号');
    const next=await load(api,projectId).catch((error:unknown)=>{
      if(error instanceof ApiClientError && error.code==='DENIED')
        throw Error('本机没有对应的授权工程。请在有权访问同一修订的工作区打开，勿转交核准码。');
      throw error;
    });
    if(!next.view || next.view.baseRev!==revision)throw Error('该工程已更新，请重新读取。');
    const result={doc:next.doc,view:next.view};
    const {input,access}=bind(result);
    return {result,access:{...access,expectedSha256:sha256Hex(packGraphic(input,access))}};
  }
  return <section className="space-y-2">
    <h3 className="text-sm font-semibold m-0">工程与交付</h3>
    <fieldset disabled={disabled} className="border-0 p-0 m-0">
      <DeliveryButtons current={current}
        resolveAccess={async hint=>(await trusted(hint.projectId,hint.revision)).access}
        onOpen={async (candidate,hash)=>{
          const {projectId,revision}=candidate.doc.project.identity;
          const {result,access}=await trusted(projectId,revision);
          if(hash!==access.expectedSha256)throw Error('文件与独立授权修订不符。');
          if(!onOpen)throw Error('请先切换工程。');
          onOpen(result);
        }}
        authorize={async ({format,identity,sha256})=>{
          if(!poster || disabled)return false;
          const {projectId,revision}=identity;
          const pinHash=poster.doc.project.pinHash;
          const request={projectId,authoring:{type:'download',baseRev:revision,pinHash,format,outputHash:sha256}};
          const receipt=await api.studioCommand<{projectId:string;revision:number;pinHash:string;format:string;outputHash:string}>(projectId,request);
          return receipt.projectId===projectId && receipt.revision===revision && receipt.pinHash===pinHash &&
            receipt.format===format && receipt.outputHash===sha256;
        }}/>
      {poster?.doc.project.unresolved.length?<p>请先核准待确认的内容。未确认前可以另存工程。</p>:null}
      {!poster && <p>打开原修订需本机保有相应工程及独立授权。工程包不携带审批权限。</p>}
    </fieldset>
  </section>;
}
