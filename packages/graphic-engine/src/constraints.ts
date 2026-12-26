import { canonicalJson, sha256Hex, v37 } from '@kaiwu/core-contracts';
import type { GraphicAccess, GraphicInput } from './archive.js';
import {
  editObject, objectBounds, objectRef, openObject, scene,
  type BitmapObject, type Box, type Layer, type ObjectPayload, type SceneNode,
} from './scene.js';
import { openTypography, proposeTypography, type TypographyGuard } from './typography/project.js';
import { frames, inside, solve, type Channel, type Fixed } from './constraints/solve.js';

export type { Channel };
export type Roles = {boardId:string; titleId:string; imageId:string; backgroundId?:string};
export type LayoutGuard = TypographyGuard & {canResize:(boardId:string)=>boolean};

function focusCrop(p:BitmapObject,frame:Box,[fx,fy]:Channel['focus']) {
  const c=p.crop;
  const x=fx*p.pixelWidth, y=fy*p.pixelHeight;
  if (x<c.x || x>c.x+c.width || y<c.y || y>c.y+c.height) return;
  const ratio=frame.width/frame.height;
  const width=Math.max(1,Math.round(Math.min(c.width,c.height*ratio)));
  const height=Math.max(1,Math.round(Math.min(c.height,c.width/ratio)));
  const clamp=(start:number,extent:number,focus:number,size:number)=>
    Math.max(start,Math.min(start+extent-size,Math.round(focus-size/2)));
  return {x:clamp(c.x,c.width,x,width),y:clamp(c.y,c.height,y,height),width,height};
}

/** One independent proposal per channel, always from the authorized master.
 * A conflict returns that same master. Invalid inputs, locks and access errors throw.
 * Never advances revision, certifies print output or requests generated media.
 */
export function proposeChannel(master:GraphicInput,roles:Roles,c:Channel,access:GraphicAccess,guard:LayoutGuard) {
  const {boardId,titleId,imageId,backgroundId}=roles;
  const {identity}=master.doc.project;
  if (identity.projectId!==access.scope.projectId || guard.canResize(boardId)!==true) throw Error('DENIED');
  if (identity.revision!==access.scope.revision) throw Error('STALE_BASE');
  const doc=v37.decode('GraphicProject',canonicalJson(master.doc),access.scope);
  if (doc.project.assets.some(a=>a.retentionUntil && Date.parse(a.retentionUntil)<=Date.now())) throw Error('DENIED');
  const {safe,bleed}=frames(c);
  const targets=new Set([titleId,imageId]);
  if (backgroundId!==undefined) targets.add(backgroundId);
  if (targets.size!==(backgroundId===undefined?2:3)) throw Error('INVALID_SELECTION');
  const objects=new Map<string,ObjectPayload>();
  const title=openTypography(master,titleId,access);
  const tree=scene(doc,boardId,layer=>{
    if (layer.kind==='text') {
      const {layout}=layer.id===titleId ? title : openTypography(master,layer.id,access);
      const {width,height}=layout.text.source;
      return {x:0,y:0,width,height};
    }
    if (layer.kind!=='bitmap' && layer.kind!=='path') throw Error('UNSUPPORTED_LAYER '+layer.id);
    const obj=openObject(doc,layer,canonicalJson(master.payloads.get(layer.payloadRef)));
    if (obj.kind==='bitmap') {
      const bytes=master.assets.get(obj.sha256);
      const asset=doc.project.assets.find(a=>a.id===obj.assetId)!;
      if (!bytes || bytes.length!==asset.bytes || sha256Hex(bytes)!==obj.sha256) throw Error('ASSET_MISMATCH');
    }
    objects.set(layer.id,obj);
    return objectBounds(obj);
  });
  if (guard.protectedIds.has(boardId)) throw Error('LOCKED_TARGET');
  for (const id of targets) {
    const n=tree.nodes.get(id);
    if (!n || n.children.length) throw Error('INVALID_SELECTION');
    if (guard.canEdit(n.layer)!==true) throw Error('DENIED');
    for (let a:SceneNode|undefined=n;a;a=a.parent) {
      if (!a.visible || a.locked || guard.protectedIds.has(a.layer.id)) throw Error('LOCKED_TARGET');
      const [u,v,w,z]=a.layer.matrix;
      if (u!==1 || v!==0 || w!==0 || z!==1) throw Error('UNSUPPORTED_TRANSFORM');
    }
  }
  const bitmap=objects.get(imageId);
  if (bitmap?.kind!=='bitmap') throw Error('INVALID_IMAGE_TARGET');
  const fixed:Fixed[]=[];
  for (const {layer,visible,box} of tree.nodes.values()) {
    if (!visible || layer.kind==='group') continue;
    if (!targets.has(layer.id) && box) fixed.push({id:layer.id,box});
  }
  const background=backgroundId===undefined ? undefined : objects.get(backgroundId);
  if (backgroundId!==undefined) {
    const first=[...tree.nodes.values()].find(n=>n.visible && n.layer.kind!=='group');
    if (first?.layer.id!==backgroundId || !background ||
        (background.kind==='path' && (background.shape!=='rect' || background.stroke!=='none')))
      throw Error('INVALID_BACKGROUND');
  }

  const bounds={safe,bleed,fixed};
  const conflict=(reason:string,layerId:string,attempts:Extract<ReturnType<typeof solve>,{ok:false}>['attempts']=[])=>({
    status:'UNSATISFIABLE' as const,input:master,bounds,
    conflict:{reason,layerId,minSize:c.minSize,minImage:c.minImage,gap:c.gap,attempts},
  });
  if (safe.width<=0 || safe.height<=0) return conflict('EMPTY_SAFE_AREA',boardId);
  // Reinterpreting a fixed mark's numeric coordinates in another unit changes its physical size.
  if (fixed.length && tree.board.unit!==c.unit) return conflict('FIXED_UNIT_CHANGE',fixed[0]!.id);
  for (const f of fixed) if (!inside(f.box,safe)) return conflict('OUTSIDE_SAFE_AREA',f.id);
  const fit=solve(c,safe,fixed,title);
  if (!fit.ok) {
    const clipped=fit.attempts.some(a=>a.issues.every(i=>i==='CLIPPED'));
    if (!fit.attempts.length) return conflict('PROTECTED_SPACE',imageId);
    return conflict(clipped?'MIN_SIZE_VS_PROTECTED_SPACE':'TEXT_ISSUES',titleId,fit.attempts);
  }
  const crop=focusCrop(bitmap,fit.image,c.focus);
  if (!crop) return conflict('FOCUS_OUTSIDE_CROP',imageId);

  // Frames are board-local. Convert back to local coordinates under translated groups.
  function matrix(id:string,b:Box):Layer['matrix'] {
    const parent=tree.nodes.get(id)!.parent?.world;
    return [1,0,0,1,b.x-(parent?.[4]??0),b.y-(parent?.[5]??0)];
  }
  const proposed=proposeTypography(master,title.base,fit.source,title.layout.options,access,guard);
  const payloads=new Map(proposed.payloads);
  let next=proposed.doc;
  function place(id:string,current:ObjectPayload,box:Box,region?:Box) {
    const payload={...current,width:box.width,height:box.height};
    if (payload.kind==='bitmap') payload.crop=region ?? focusCrop(payload,box,[
      (payload.crop.x+payload.crop.width/2)/payload.pixelWidth,
      (payload.crop.y+payload.crop.height/2)/payload.pixelHeight,
    ])!;
    const opacity=tree.nodes.get(id)!.layer.opacity;
    next=editObject(scene(next,boardId,()=>undefined),id,current,
      {payload,opacity,matrix:matrix(id,box)},identity.revision,guard.protectedIds).candidate;
    payloads.set(objectRef(payload),payload);
  }
  place(imageId,bitmap,fit.image,crop);
  if (background && backgroundId!==undefined) place(backgroundId,background,bleed);
  const {width,height,unit,dpi}=c;
  const boards=next.project.boards.map(b=>b.id!==boardId ? b :
    {...b,width,height,unit,dpi,safe:structuredClone(c.safe),bleed:structuredClone(c.bleed)});
  const layers=next.project.layers.map(l=>l.id!==titleId ? l : {...l,matrix:matrix(titleId,fit.title)});
  const input={...proposed,payloads,doc:{...next,project:{...next.project,boards,layers}}};
  return {status:'PROPOSED' as const,input,bounds,mode:fit.mode,title:fit.title,image:fit.image,
    size:fit.source.size,rows:fit.rows,crop,writeSet:[boardId,...targets],base:identity};
}
