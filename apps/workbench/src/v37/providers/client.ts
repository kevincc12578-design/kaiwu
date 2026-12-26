import type { WorkbenchApiClient } from '../../lib/api-client.js';
import type { AssetTrayService, Selection } from '../../components/AssetTray.js';

type Params = {prompt:string; aspect:string};
export type Props = {api:WorkbenchApiClient; projectId:string; baseRev:number};

function png(hex:string) {
  if (hex.length%2 || !/^[a-f0-9]+$/.test(hex)) throw Error('INVALID_IMAGE');
  const bytes=new Uint8Array(hex.length/2);
  for(let i=0;i<bytes.length;i++) bytes[i]=parseInt(hex.slice(2*i,2*i+2),16);
  return new Blob([bytes],{type:'image/png'});
}

export function connect({api,projectId,baseRev}:Props) {
  // The workbench rejects stale responses on the studioCommand lane. Serialize
  // parallel thumbnail reads and actions without retrying failed writes.
  let tail:Promise<unknown>=Promise.resolve();
  function call<T>(op:Record<string,unknown>):Promise<T> {
    const body={projectId,provider:{baseRev,op}};
    const next=tail.then(()=>api.studioCommand<T>(projectId,body));
    tail=next.catch(()=>undefined);
    return next;
  }
  async function upload(file:File,mime:string) {
    const chunk=768*1024, upload=crypto.randomUUID();
    if (!file.size || file.size>64*1024*1024) throw Error('MEDIA_LIMIT');
    for(let offset=0;offset<file.size;offset+=chunk){
      const buf=new Uint8Array(await file.slice(offset,offset+chunk).arrayBuffer());
      const data=Array.from(buf,n=>n.toString(16).padStart(2,'0')).join('');
      const last=offset+buf.length===file.size;
      const reply=await call<{asset?:{id:string;sha256:string;bytes:number};pending?:boolean}>({
        type:'import',licensed:true,upload,offset,mime,data,last
      });
      if(last && reply.asset?.bytes===file.size) {
        const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
        if(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')===reply.asset.sha256)
          return reply.asset;
      }
      if(!reply.pending) throw Error('RECHECK_REQUIRED');
    }
    throw Error('RECHECK_REQUIRED');
  }
  function tray(params:()=>Params):AssetTrayService {
    return {
      projectId, revision:baseRev, requiresCode:true,
      list:()=>call({type:'list'}),
      read:async assetId=>png((await call<{png:string}>({type:'read',assetId})).png),
      preview:async (candidate,replaces)=>{
        const p=await call<{ticket:string;selection:Selection;png:string}>({
          type:'preview',...candidate,replaces,params:params()
        });
        return {selection:p.selection,ticket:p.ticket,bytes:png(p.png)};
      },
      confirm:(ticket,code)=>call({type:'confirm',ticket,code})
    };
  }
  return {call,upload,tray};
}
