import {canonicalJson,sha256Hex,type v37} from '@kaiwu/core-contracts';
import {installTextFont,layoutText,objectRef,openObject,readOriginal,textRef,
  type Layer,type ObjectPayload,type TextFont} from '@kaiwu/graphic-engine';
import {openPath,savePath,type PathPayload} from '@kaiwu/graphic-engine/path';
import {openTypography,renderTypographyBoard} from '@kaiwu/graphic-engine/typography';
import {packGraphic,type GraphicInput,type GraphicAccess} from '../delivery/index.js';
import {hex} from '../authoring/poster.js';

export type Extra={paths?:Record<string,PathPayload>;typography?:{data:{layerId:string}}[]};
type Resources={license:string;fontHash:string;images:Record<string,string>;extension:Extra};
export type View={expires:string;doc:v37.GraphicProject;resources:Resources;payloads:Record<string,unknown>;
  eu:v37.Scope['eu'];grants:Record<string,string[]>;payloadRef:string};
export type Artwork=Awaited<ReturnType<typeof prepare>>;
export type Font=Awaited<ReturnType<typeof installTextFont>>;
export async function loadFont(file:File,expected?:string){
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(expected&&sha256Hex(bytes)!==expected)throw Error('请补齐同一份授权字体 SHA-256 '+expected);
  return installTextFont(bytes,file.name.replace(/\.ttf$/i,''),'local.font',expected??sha256Hex(bytes));
}
export async function create(file:File,font:TextFont,license:string,title:string){
  if(file.size>900000)throw Error('请选择 900 KB 内的 PNG');
  const bytes=await file.arrayBuffer();
  const sha256=sha256Hex(new Uint8Array(bytes));
  const asset={id:'original',sha256,bytes:file.size,mime:'image/png',sourceRef:'local.original',
    licenseRef:'local.art',scope:['local.edit']};
  const {pixelWidth,pixelHeight}=await readOriginal(asset,new Uint8Array(bytes));
  if(pixelWidth*pixelHeight>8000000 || !new Uint8Array(bytes).slice(0,8).every((v,i)=>v===[137,80,78,71,13,10,26,10][i]))
    throw Error('需要 800 万像素内的 PNG');
  const ratio=Math.min(300/pixelWidth,300/pixelHeight);
  const image:ObjectPayload={version:1,kind:'bitmap',assetId:asset.id,sha256,pixelWidth,pixelHeight,
    width:pixelWidth*ratio,height:pixelHeight*ratio,crop:{x:0,y:0,width:pixelWidth,height:pixelHeight}};
  const shape:ObjectPayload={version:1,kind:'path',shape:'rect',width:400,height:96,
    fill:'#1358b3',stroke:'none',strokeWidth:0};
  const text=layoutText({fontHash:font.pin.sha256,text:title,size:38,lineHeight:54,tracking:0,
    width:480,height:180,align:'left',color:'#172338'},font);
  function layer(id:string,kind:Layer['kind'],order:number,x:number,y:number,payloadRef:string):Layer{
    return {id,kind,order,boardId:'main',euId:'eu.manual.standard.v1',parentId:null,matrix:[1,0,0,1,x,y],
      visible:true,opacity:1,locked:false,businessRefs:[],assetIds:kind==='bitmap'?[asset.id]:[],payloadRef};
  }
  const layers=[layer('photo','bitmap',0,600,110,objectRef(image)),layer('accent','path',1,64,320,objectRef(shape)),
    layer('title','text',2,64,96,textRef(text))];
  return {boards:[{id:'main',width:960,height:540,dpi:96,unit:'px',safe:[24,24,24,24],bleed:[0,0,0,0],
    layerIds:layers.map(l=>l.id)}],layers,assets:[asset],
    payloads:{[textRef(text)]:text,[objectRef(image)]:image,[objectRef(shape)]:shape},
    resources:{fontHash:font.pin.sha256,license,extension:{},images:{[sha256]:hex(bytes)}}};
}
export function draft(input:GraphicInput,current:Artwork){
  const {boards,layers,assets,identity}=input.doc.project;
  if(canonicalJson(identity)!==canonicalJson(current.input.doc.project.identity))throw Error('STALE_BASE');
  const images=Object.fromEntries(assets.map(a=>[a.sha256,hex(new Uint8Array(input.assets.get(a.sha256)!).buffer)]));
  return {boards,layers,assets,payloads:Object.fromEntries(layers.filter(l=>l.kind!=='group')
    .map(l=>[l.payloadRef,input.payloads.get(l.payloadRef)])),
    resources:{...current.view.resources,images,extension:input.extension}};
}
export async function prepare(view:View,font:TextFont){
  const {doc,resources,eu,grants}=view;
  const {projectId,revision}=doc.project.identity;
  if(resources.fontHash!==font.pin.sha256)throw Error('请补齐字体 '+resources.fontHash);
  const access:GraphicAccess={fonts:[font],scope:{projectId,revision,eu,
    authorize:(kind,key)=>grants[kind]?.includes(key)===true}};
  const assets=new Map(Object.entries(resources.images).map(([hash,s])=>{
    const bytes=new Uint8Array(s.length/2);
    for(let i=0;i<bytes.length;i++)bytes[i]=parseInt(s.slice(i*2,i*2+2),16);
    return [hash,bytes] as const;
  }));
  const input:GraphicInput={doc,assets,payloads:new Map(Object.entries(view.payloads)),extension:resources.extension};
  const expectedSha256=sha256Hex(packGraphic(input,access));
  const originals=new Map(await Promise.all(doc.project.assets.map(async a=>
    [a.id,await readOriginal(a,assets.get(a.sha256)!)] as const)));
  const objects=new Map<string,ObjectPayload>();
  const paths=new Map<string,PathPayload>();
  for(const l of doc.project.layers){
    if(l.kind==='text'&&resources.extension.typography?.length)openTypography(input,l.id,access);
    if(l.kind!=='path'&&l.kind!=='bitmap')continue;
    const p=openObject(doc,l,canonicalJson(input.payloads.get(l.payloadRef)));
    const original=p.kind==='bitmap'?originals.get(p.assetId):undefined;
    if(p.kind==='bitmap'&&(!original||original.pixelHeight!==p.pixelHeight||original.pixelWidth!==p.pixelWidth))
      throw Error('ASSET_MISMATCH');
    objects.set(l.id,p);
    const curve=resources.extension.paths?.[l.id];
    if(curve){
      if(objectRef(curve.source)!==l.payloadRef)throw Error('SOURCE_MISMATCH');
      paths.set(l.id,openPath(doc,{...l,payloadRef:savePath(curve).ref},canonicalJson(curve)));
    }
  }
  // Do not show the approval control until every advanced board has rendered.
  const previews=new Map<string,string>();
  for(const board of doc.project.boards){
    if(resources.extension.typography?.some(row=>board.layerIds.includes(row.data.layerId))){
      if(paths.size)throw Error('曲线蒙版与高级排版暂不支持混合保存');
      const {canvas}=await renderTypographyBoard(input,board.id,access);
      const png=canvas.toDataURL();
      if(!png.startsWith('data:image/png;'))throw Error('预览生成失败');
      previews.set(board.id,png);
    }
  }
  return {view,input,access,expectedSha256,originals,objects,paths,font,previews};
}
