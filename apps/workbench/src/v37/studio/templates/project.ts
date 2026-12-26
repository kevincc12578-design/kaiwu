import {canonicalJson,v37} from '@kaiwu/core-contracts';
import {scene,type Box,layoutText,objectRef,readOriginal,textRef,type Layer,type ObjectPayload,
  type TextPayload,type GraphicProject} from '@kaiwu/graphic-engine';
import type {GraphicAccess,GraphicInput} from '@kaiwu/graphic-engine/archive';
import {proposeChannel,type LayoutGuard} from '@kaiwu/graphic-engine/constraints';
import {inspectVariants,type VariantLinks,type VariantState} from '@kaiwu/graphic-engine/variants';
import {channelLayout,channels,templates,type TemplateId} from './catalog.js';

export interface TemplateBrand {
  id:string;
  version:number;
  name:string;
  fontHash:string;
  ink:string;
  paper:string;
  /** Fractions of the short edge. */
  clearance:number;
  minTitle:number;
}
export interface TemplateRequest {
  id:TemplateId;
  brand:TemplateBrand;
  title?:string;
  date:string;
  fieldId:string;
  /** Fresh host allocation with one approved local image and a date binding. */
  blank:GraphicProject;
  image:Uint8Array;
}
export function roles(boardId:string) {
  return {boardId,titleId:boardId+'-title',imageId:boardId+'-image',backgroundId:boardId+'-paper',
    brandId:boardId+'-brand',dateId:boardId+'-date'};
}

/** Geometry check for flat template snapshots already decoded by C07 or v37. */
export function checkTemplateLayout(input:GraphicInput) {
  const eps=1e-6;
  for (const [key] of channels) {
    const r=roles(key);
    const {board,nodes}=scene(input.doc,key,l=>{
      const payload=input.payloads.get(l.payloadRef);
      const {width,height}=l.kind==='text'?(payload as TextPayload).source:payload as ObjectPayload;
      return {x:0,y:0,width,height};
    });
    const [t,right,b,left]=board.safe;
    const [bt,br,bb,bl]=board.bleed;
    const bg=nodes.get(r.backgroundId)?.box;
    if (!bg || Math.abs(bg.x+bl)>eps || Math.abs(bg.y+bt)>eps ||
        Math.abs(bg.width-board.width-bl-br)>eps || Math.abs(bg.height-board.height-bt-bb)>eps)
      throw Error('INVALID_BLEED '+key);
    const placed:Box[]=[];
    for (const id of [r.imageId,r.titleId,r.dateId,r.brandId]) {
      const box=nodes.get(id)?.box;
      if (!box || box.x<left-eps || box.y<t-eps || box.x+box.width>board.width-right+eps ||
          box.y+box.height>board.height-b+eps) throw Error('OUTSIDE_SAFE_AREA '+id);
      if (placed.some(a=>a.x<box.x+box.width-eps && box.x<a.x+a.width-eps &&
          a.y<box.y+box.height-eps && box.y<a.y+a.height-eps)) throw Error('OVERLAP '+id);
      placed.push(box);
    }
  }
}

export function templateVariants(input:GraphicInput,access:GraphicAccess):VariantState {
  const {identity,layers}=input.doc.project;
  if (access.scope.projectId!==identity.projectId) throw Error('DENIED');
  if (access.scope.revision!==identity.revision) throw Error('STALE_BASE');
  const links=(input.extension as {variants?:VariantLinks})?.variants;
  if (!links || links.master!==roles('wide').dateId || links.copies.length!==channels.length-1 ||
      channels.slice(1).some(([id],i)=>links.copies[i]?.id!==roles(id).dateId)) throw Error('INVALID_LINKS');
  const texts:Record<string,TextPayload>={};
  for (const layer of layers) if (layer.kind==='text') {
    const text=input.payloads.get(layer.payloadRef) as TextPayload;
    if (!text || !access.scope.authorize('License',text.font.licenseRef)) throw Error('DENIED');
    texts[layer.payloadRef]=text;
  }
  const state={doc:input.doc,links,texts,fonts:access.fonts};
  inspectVariants(state);
  checkTemplateLayout(input);
  return state;
}

/** Candidate only. No allocation, service write, billing or revision change. */
export async function createTemplate(request:TemplateRequest,access:GraphicAccess,guard:LayoutGuard):Promise<GraphicInput> {
  const {id,blank,brand,date,fieldId,image}=structuredClone(request);
  const spec=templates[id];
  const title=request.title??spec.title;
  const p=blank.project;
  if (p.layers.length || p.boards.length || p.timelines.length || p.assets.length!==1)
    throw Error('FRESH_PROJECT_REQUIRED');
  if (access.scope.projectId!==p.identity.projectId) throw Error('DENIED');
  if (access.scope.revision!==p.identity.revision) throw Error('STALE_BASE');
  const field=blank.bindings.find(b=>b.id===fieldId);
  const finding=p.findings.find(f=>f.target===fieldId);
  const manual = fieldId==='local.date' && p.euRoot==='eu.manual.standard.v1' &&
    !blank.bindings.length && !p.findings.length && !p.sources.length &&
    access.scope.authorize('Permission','local.edit');
  if (!manual && (!field || !finding)) throw Error('INVALID_BINDING');
  const font=access.fonts.find(f=>f.pin.sha256===brand.fontHash);
  const asset=p.assets[0]!;
  if (!font || !access.scope.authorize('License',font.pin.licenseRef) ||
      !access.scope.authorize('License',asset.licenseRef)) throw Error('DENIED');
  if (![title,date,brand.name,brand.id].every(s=>s.trim()) || !Number.isSafeInteger(brand.version) ||
      brand.version<1 || !(brand.clearance>=.02 && brand.clearance<=.2) ||
      !(brand.minTitle>0 && brand.minTitle<=.14) || brand.ink.toLowerCase()===brand.paper.toLowerCase())
    throw Error('INVALID_BRAND_OR_COPY');
  const {pixelWidth,pixelHeight}=await readOriginal(asset,image);
  const payloads=new Map<string,unknown>();
  function object(value:ObjectPayload) {
    const ref=objectRef(value);
    payloads.set(ref,value);
    return ref;
  }
  function text(value:string,size:number,width:number,height:number,align:'left'|'center'|'right') {
    const payload=layoutText({text:value,size,width,height,lineHeight:size*1.3,align,tracking:0,
      color:brand.ink,fontHash:brand.fontHash},font!);
    if (payload.issues.length) throw Error('TEXT_ISSUES '+payload.issues[0]!.code);
    payloads.set(textRef(payload),payload);
    return textRef(payload);
  }
  const background=object({version:1,kind:'path',shape:'rect',width:1080,height:1080,
    fill:brand.paper,stroke:'none',strokeWidth:0});
  const bitmap=object({version:1,kind:'bitmap',assetId:asset.id,sha256:asset.sha256,width:800,height:800,
    pixelWidth,pixelHeight,crop:{x:0,y:0,width:pixelWidth,height:pixelHeight}});
  const headline=text(title,48,960,960,spec.align);
  const headers:Layer[]=[], baseLayers:Layer[]=[];
  const boards:GraphicProject['project']['boards'][number][]=[];
  for (const channel of channels) {
    const [boardId,width,height]=channel;
    const r=roles(boardId);
    const c=channelLayout(channel,id,brand.clearance,brand.minTitle);
    const edge=Math.min(width,height), margin=c.safe[3], half=(width-2*margin)/2;
    function layer(key:string,kind:Layer['kind'],order:number,payloadRef:string,x=0,y=0):Layer {
      const l:Layer={id:key,kind,order,payloadRef,boardId,euId:manual?p.euRoot:field!.euId,parentId:null,
        locked:false,visible:true,opacity:1,matrix:[1,0,0,1,x,y],
        businessRefs:!manual&&key===r.dateId?[finding!.id]:[],assetIds:kind==='bitmap'?[asset.id]:[]};
      if (!guard.canEdit(l) || guard.protectedIds.has(key)) throw Error('DENIED');
      return l;
    }
    const layers=[layer(r.backgroundId,'path',0,background),layer(r.imageId,'bitmap',1,bitmap),
      layer(r.titleId,'text',2,headline)];
    baseLayers.push(...layers);
    boards.push({id:boardId,width:1080,height:1080,dpi:96,unit:'px',safe:[0,0,0,0],
      bleed:[0,0,0,0],layerIds:layers.map(l=>l.id)});
    headers.push(layer(r.brandId,'text',3,text(brand.name,edge*.042,half,edge*.06,'left'),margin,margin),
      layer(r.dateId,'text',4,text(date,edge*.038,half,edge*.06,'right'),width/2,margin));
  }
  let input:GraphicInput={doc:{...blank,project:{...p,boards,layers:baseLayers}},payloads,assets:new Map([[asset.sha256,image]])};
  for (const channel of channels) {
    const result=proposeChannel(input,roles(channel[0]),channelLayout(channel,id,brand.clearance,brand.minTitle),access,guard);
    if (result.status!=='PROPOSED') throw Error(channel[0]+' '+result.conflict.reason);
    input=result.input;
  }
  // Restore the true trim safety after reserving the header strip in E03.
  const finalBoards=input.doc.project.boards.map(board=>{
    const local=headers.filter(l=>l.boardId===board.id);
    return {...board,safe:[board.safe[3],...board.safe.slice(1)],
      layerIds:[...board.layerIds,...local.map(l=>l.id)]};
  });
  const doc={...input.doc,project:{...input.doc.project,boards:finalBoards,
    layers:[...input.doc.project.layers,...headers]}};
  const variants:VariantLinks={schema:manual?'kw37.manual-date.1':'kw37.variants.1',projectId:p.identity.projectId,fieldId,
    brand:{id:brand.id,version:brand.version},master:roles('wide').dateId,
    copies:channels.slice(1).map(([key])=>({id:roles(key).dateId,linked:true}))};
  const candidate={...input,doc:v37.decode('GraphicProject',canonicalJson(doc),access.scope),
    extension:{...input.extension as object,variants,template:{id,brand}}};
  templateVariants(candidate,access);
  return candidate;
}