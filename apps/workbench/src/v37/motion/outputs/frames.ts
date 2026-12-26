import {canonicalJson,sha256Hex,v37} from '@kaiwu/core-contracts';
import {scene,requireTextFont,type ObjectPayload,type TextFont,type TextPayload} from '@kaiwu/graphic-engine';
import {packGraphic,openGraphic,type GraphicInput,type GraphicAccess} from '@kaiwu/graphic-engine/archive';
import {inspectVariants} from '@kaiwu/graphic-engine/variants';
import {renderTypographyBoard} from '@kaiwu/graphic-engine/typography';
import {roles,templateVariants} from '../../studio/templates/project.js';
import {inspectMotion} from '../responsive/check.js';

export type Source={input:GraphicInput;access:GraphicAccess;font:TextFont};
export type Channel='wide'|'cover'|'story'|'square'|'feed';

export function pin({input,access,font}:Source) {
  requireTextFont(font);
  if (!access.fonts.some(f=>canonicalJson(f.pin)===canonicalJson(font.pin))) throw Error('DENIED');
  const bytes=packGraphic(input,{...access,fonts:[font]});
  return {bytes,sourceHash:sha256Hex(bytes)};
}

/** E07 has no tracks at creation. Move only the bitmap into the existing gutter. */
function entrance(target:string,property:string,gap:number):v37.Timeline {
  const distance=Math.floor(Math.min(32,gap*.65));
  if (distance<1) throw Error('NO_MOTION_SPACE');
  return {id:'f02-entrance',durationUs:4000000,clock:'offline',fps:{num:30,den:1},markers:[],
    tracks:[{target,property,id:'enter',channel:'visual',priority:0,onReduce:'still',interpolation:'smoothstep',
      keys:[{t:0,v:0},{t:900000,v:distance},{t:2350000,v:0}]}]};
}

export async function prepareFrames(source:Source,boardId:Channel='wide') {
  const {bytes,sourceHash}=pin(source);
  const access={...source.access,fonts:[source.font]};
  const input=openGraphic(bytes,access);
  const {rows}=inspectVariants(templateVariants(input,access));
  if (rows.some(r=>!r.linked || r.conflict)) throw Error('VARIANT_CONFLICT');
  const {identity,timelines}=input.doc.project;
  const {imageId,titleId,brandId,dateId,backgroundId}=roles(boardId);
  const {board,nodes}=scene(input.doc,boardId,l=>{
    const p=input.payloads.get(l.payloadRef);
    const {width,height}=l.kind==='text'?(p as TextPayload).source:p as ObjectPayload;
    return {x:0,y:0,width,height};
  });
  const ids=[imageId,titleId,brandId,dateId];
  if (nodes.size!==5 || board.unit!=='px' || ![board.width,board.height].every(n=>Number.isInteger(n)&&n>0&&n<=4096))
    throw Error('INVALID_LAYOUT');
  for (const id of [backgroundId,...ids]) {
    const l=nodes.get(id)?.layer;
    if (!l || l.kind!==(id===backgroundId?'path':id===imageId?'bitmap':'text') ||
        !l.visible || l.parentId!==null || l.opacity!==1 || l.matrix.slice(0,4).join()!=='1,0,0,1')
      throw Error('INVALID_BINDING '+id);
  }
  if (nodes.get(imageId)!.locked) throw Error('LOCKED_TARGET');
  const boxes=Object.fromEntries(ids.map(id=>[id,nodes.get(id)!.box!]));
  const image=boxes[imageId]!,title=boxes[titleId]!;
  const horizontal=title.x>=image.x+image.width;
  const gap=horizontal?title.x-image.x-image.width:title.y-image.y-image.height;
  const raw=timelines[0]??entrance(imageId,horizontal?'x':'y',gap);
  if (timelines.length>1 || !raw.tracks.length || raw.tracks.some(t=>t.target!==imageId))
    throw Error('UNSUPPORTED_MOTION');
  const timeline=v37.decode('Timeline',canonicalJson(raw),access.scope);
  const report=inspectMotion(board,boxes,[brandId,dateId,titleId],timeline,{},undefined,
    horizontal?[brandId,imageId]:[brandId,imageId,titleId]);
  if (!report.accepted) throw Error('UNSAFE_MOTION');

  async function render(candidate:GraphicInput) {
    const {canvas,issues}=await renderTypographyBoard(candidate,boardId,access);
    if (issues.length) throw Error('TEXT_ISSUES '+issues[0]!.layerId);
    return canvas;
  }
  const still=await render(input);
  const {doc}=input;
  const layers=doc.project.layers.map(l=>l.id===imageId?{...l,visible:false}:l);
  const base=await render({...input,doc:{...doc,project:{...doc.project,layers}}});
  const x=Math.floor(image.x),y=Math.floor(image.y);
  const crop=[x,y,Math.ceil(image.x+image.width)-x,Math.ceil(image.y+image.height)-y] as const;
  const samples=report.frames.map(f=>{
    const p=f.boxes[imageId]!;
    return [f.us!,p.x-image.x,p.y-image.y] as const;
  });
  function frame(index:number|null) {
    const canvas=document.createElement('canvas');
    canvas.width=board.width;
    canvas.height=board.height;
    const ctx=canvas.getContext('2d');
    if (!ctx) throw Error('NO_CONTEXT');
    if (index===null) ctx.drawImage(still,0,0);
    else {
      if (!Number.isSafeInteger(index)||!samples[index]) throw Error('INVALID_FRAME');
      const [,dx,dy]=samples[index]!;
      ctx.drawImage(base,0,0);
      ctx.drawImage(still,...crop,x+dx,y+dy,crop[2],crop[3]);
    }
    return canvas;
  }
  const label=[brandId,titleId,dateId].map(id=>
    (input.payloads.get(nodes.get(id)!.layer.payloadRef) as TextPayload).source.text).join(' · ');
  return {identity,sourceHash,board,timeline,report,frame,label,still,base,crop,samples};
}
export type Frames=Awaited<ReturnType<typeof prepareFrames>>;
