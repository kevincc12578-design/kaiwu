import { ApiClientError, type WorkbenchApiClient } from '../../../lib/api-client.js';
import type { v37 } from '@kaiwu/core-contracts';
import type { SceneChange } from '../GraphicStudio.js';

type Values = {title:string; date:string; color:string};
type View = Values & {projectId:string; baseRev:number; mark:string; booth:string; pngHex:string; pending:string[];
  eu:v37.Scope['eu']; grants:Record<string,string[]>};
export type Poster = {doc:v37.GraphicProject; view:View};
export type Input =
  | {type:'discard';baseRev:number}
  | {type:'create'; form:Record<string,string>; licensed:boolean; pngHex:string}
  | {type:'edit'; baseRev:number; change:({type:'revise'; confirm:string[]} & Values) | {type:'undo'} | {type:'reject';target:string;reason:string}}
  | {type:'scene'; baseRev:number; sceneChange:SceneChange};
type Preview = {projectId:string; baseRev:number; ticket:string; payloadRef:string; staged:boolean;
  diff:{target:string; before?:unknown; after:unknown}[]};
export type Review = {preview:Preview; answer:(code:string)=>void};

export function explain(e:unknown) {
  const code=e instanceof ApiClientError ? e.code : e instanceof Error ? e.message : '';
  const hints:Record<string,string>={
    PROJECT_EXISTS:'编号已占用，请读取原工程或换一个编号。',
    DENIED:'无权操作或核准码有误。请核对编号、会话与本机授权。',
    INVALID_WIRE:'请检查工程编号、字段长度和格式。编号不能是路径。',
    STALE_BASE:'其他窗口已更新工程。请先复制未保存内容，再重新读取，逐项合并。',
    REQUEST_ABORTED:'工程已切换，请重新读取。',
    LOCKED_TARGET:'仅允许在标题上方的横带内移动装饰条。商标、产品和展位已保护。',
    NO_CHANGE:'请先修改内容或勾选待确认字段。',
    INVALID_IMAGE:'请选择可解码的静态 PNG。',
    IMAGE_SIZE:'请选择 1 MB 以内、最多 800 万像素的静态 PNG。',
    RECHECK_REQUIRED:'核准已失效或有待完成的提交，请重新读取工程。',
    NEED_EVIDENCE:'缺少授权素材或工程快照，请检查工程编号。',
    CANCELLED:'已取消，本次修改未提交。',
  };
  return hints[code] ?? ('未能确认保存状态，请重读工程。 '+code);
}

export async function load(api:WorkbenchApiClient,id:string) {
  const doc=await api.studioSnapshot(id);
  if (doc.project.euRoot!=='eu.manual.poster.v1') return {doc};
  const baseRev=doc.project.identity.revision;
  const body={projectId:id,authoring:{type:'view',baseRev}};
  const view=await api.studioCommand<View>(id,body);
  if(view.projectId!==id || view.baseRev!==baseRev) throw Error('STALE_BASE');
  const image=doc.project.assets.find(a=>a.id==='asset.product.hero');
  const binary=new Uint8Array(view.pngHex.length/2);
  for(let i=0;i<binary.length;i++) binary[i]=parseInt(view.pngHex.slice(2*i,2*i+2),16);
  const hash=await crypto.subtle.digest('SHA-256',binary);
  if(!image || image.sha256!==hex(hash) || binary.length!==image.bytes) throw Error('RECHECK_REQUIRED');
  return {doc,view};
}

export function hex(buffer:ArrayBuffer) {
  const lookup=Array.from({length:256},(_,i)=>i.toString(16).padStart(2,'0'));
  let out='';
  for(const n of new Uint8Array(buffer)) out+=lookup[n];
  return out;
}

export async function save(api:WorkbenchApiClient,projectId:string,input:Input,review:(r:Review)=>void) {
  const post=<T>(fields:object)=>api.studioCommand<T>(projectId,{projectId,...fields});
  const local=<T>(authoring:object)=>post<T>({authoring});
  const scene=input.type==='scene'?await post<Preview>({sceneChange:input.sceneChange}):undefined;
  const intent=scene?{...input,payloadRef:scene.payloadRef}:input;
  const preview=await local<Preview>({type:'preview',input:intent});
  const baseRev=input.type==='create'?0:input.baseRev;
  if(preview.baseRev!==baseRev || preview.projectId!==projectId || preview.staged ||
    (scene && (scene.staged || scene.payloadRef!==preview.payloadRef))) throw Error('STALE_BASE');
  if(scene) preview.diff=scene.diff;
  const code=await new Promise<string>(answer=>review({preview,answer}));
  if(!code) throw Error('CANCELLED');
  const receipt=await local<{revision?:number; propose:v37.Command; commit:v37.Command}>({
    type:'approve',input:intent,code,ticket:preview.ticket,confirmed:true,
  });
  const revision=baseRev+Number(input.type!=='discard');
  if(input.type==='create'||input.type==='discard') {
    if(receipt.revision!==revision) throw Error('RECHECK_REQUIRED');
  } else {
    if(input.type==='scene'){
      const staged=await post<Preview>({sceneChange:input.sceneChange,payloadRef:preview.payloadRef});
      if(!staged.staged || staged.payloadRef!==preview.payloadRef) throw Error('RECHECK_REQUIRED');
    }
    for(const cmd of [receipt.propose,receipt.commit]){
      if(cmd.projectId!==projectId || cmd.baseRev!==baseRev || cmd.payloadRef!==preview.payloadRef)
        throw Error('RECHECK_REQUIRED');
      const reply=await post<v37.Reply>(cmd);
      if(reply.status!=='OK') throw Error(reply.code);
      if(reply.requestId!==cmd.requestId || reply.revision!==baseRev+Number(cmd.action==='COMMIT'))
        throw Error('STALE_BASE');
    }
  }
  const result=await load(api,projectId);
  if(!result.view || result.view.baseRev!==revision) throw Error('STALE_BASE');
  return {doc:result.doc,view:result.view};
}
