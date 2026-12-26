import { canonicalJson, sha256Hex } from '@kaiwu/core-contracts';
import type { GraphicAccess, GraphicInput } from '../archive.js';
import { edit, scene, type Layer, type SceneNode } from '../scene.js';
import { reopenText, textRef, type TextSource } from '../text.js';
import { defaultTypography, layoutTypography, type Layout, type Typography } from './layout.js';

function record(projectId:string,layerId:string,{text,...layout}:Layout) {
  const data={format:'kw37.typography.1',projectId,layerId,textRef:textRef(text),...layout};
  return {data,ref:sha256Hex(canonicalJson(data))};
}
type RecordEntry=ReturnType<typeof record>;

// A C07 extension, never a replacement for the C03 layer payload or a grant.
function entries(input:GraphicInput) {
  const ext=input.extension;
  if (ext!==undefined && (!ext || typeof ext!=='object' || Array.isArray(ext)))
    throw Error('INCOMPATIBLE_EXTENSION');
  const value=(ext as {typography?:RecordEntry[]}|undefined)?.typography;
  if (value===undefined) return new Map<string,RecordEntry>();
  if (!Array.isArray(value)) throw Error('INVALID_TYPOGRAPHY');
  const map=new Map<string,RecordEntry>();
  const {identity,layers}=input.doc.project;
  const refs=new Map(layers.filter(l=>l.kind==='text').map(l=>[l.id,l.payloadRef]));
  for (const entry of value) {
    const d=entry?.data;
    if (!d || d.format!=='kw37.typography.1' || d.projectId!==identity.projectId ||
        !refs.has(d.layerId) || refs.get(d.layerId)!==d.textRef || map.has(d.layerId) ||
        sha256Hex(canonicalJson(d))!==entry.ref) throw Error('RECHECK_REQUIRED');
    map.set(d.layerId,entry);
  }
  return map;
}

export function openTypography(input:GraphicInput,id:string,access:GraphicAccess) {
  const {identity,layers}=input.doc.project;
  if (identity.projectId!==access.scope.projectId) throw Error('DENIED');
  if (identity.revision!==access.scope.revision) throw Error('STALE_BASE');
  const layer=layers.find(l=>l.id===id && l.kind==='text');
  if (!layer) throw Error('INVALID_TEXT_TARGET');
  const text=reopenText(input.payloads.get(layer.payloadRef),layer.payloadRef,access.fonts);
  const font=access.fonts.find(f=>f.pin.sha256===text.font.sha256)!;
  if (access.scope.authorize('License',text.font.licenseRef)!==true) throw Error('DENIED');
  const saved=entries(input).get(id);
  const options=saved ? saved.data.options : {...defaultTypography(),mode:'horizontal' as const};
  const layout=layoutTypography(text.source,font,options);
  if (saved && canonicalJson(record(identity.projectId,id,layout))!==canonicalJson(saved))
    throw Error('RECHECK_REQUIRED');
  return {layout,font,base:{projectId:identity.projectId,revision:identity.revision,
    layerId:id,textRef:layer.payloadRef,styleRef:saved?.ref ?? null}};
}

export type TypographyBase=ReturnType<typeof openTypography>['base'];
export type TypographyGuard={
  protectedIds:ReadonlySet<string>;
  canEdit:(layer:Layer)=>boolean;
};

// Submit the document and extension together. The project service alone advances revision.
export function proposeTypography(input:GraphicInput,base:TypographyBase,source:TextSource,options:Typography,
  access:GraphicAccess,guard:TypographyGuard):GraphicInput {
  const {layerId:id}=base;
  const {identity,layers}=input.doc.project;
  if (base.projectId!==identity.projectId || base.revision!==identity.revision) throw Error('STALE_BASE');
  const layer=layers.find(l=>l.id===id);
  if (!layer || guard.canEdit(layer)!==true) throw Error('DENIED');
  const tree=scene(input.doc,layer.boardId,()=>undefined);
  for (let n:SceneNode|undefined=tree.nodes.get(id);n;n=n.parent)
    if (guard.protectedIds.has(n.layer.id)) throw Error('LOCKED_TARGET');
  const previous=openTypography(input,id,access);
  if (base.styleRef!==previous.base.styleRef || base.textRef!==previous.base.textRef) throw Error('STALE_BASE');
  const font=access.fonts.find(f=>f.pin.sha256===source.fontHash);
  if (!font) throw Error('MISSING_FONT');
  if (access.scope.authorize('License',font.pin.licenseRef)!==true) throw Error('DENIED');
  const layout=layoutTypography(source,font,options);
  const doc=edit(tree,{type:'text',id,payload:layout.text});
  const records=entries(input);
  records.set(id,record(identity.projectId,id,layout));
  const extension={...input.extension as object,typography:[...records.values()]};
  const payloads=new Map(input.payloads);
  payloads.set(textRef(layout.text),layout.text);
  return {...input,doc,payloads,extension};
}
