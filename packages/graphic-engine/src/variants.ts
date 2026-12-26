import { canonicalJson, sha256Hex } from '@kaiwu/core-contracts';
import { edit, layoutText, reopenText, scene, textRef, type GraphicProject, type TextFont, type TextPayload } from './scene.js';

// A project sidecar per business field. Never extend the strict GraphicProject wire.
export interface VariantLinks {
  schema:'kw37.variants.1'|'kw37.manual-date.1';
  projectId:string;
  brand:{id:string;version:number};
  fieldId:string;
  master:string;
  copies:{id:string;linked:boolean}[];
}
export interface VariantState {
  doc:GraphicProject; // decoded, authorized C02 snapshot
  links:VariantLinks;
  texts:Readonly<Record<string,TextPayload>>;
  fonts:readonly TextFont[];
}
export type VariantAction =
  | {type:'write';id:string;value:string}
  | {type:'detach';id:string}
  | {type:'restore';id:string;before:string;after:string};

const digest = (v:unknown)=>sha256Hex(canonicalJson(v));

export function inspectVariants({doc,links,texts,fonts}:VariantState) {
  const p = doc.project;
  const field = doc.bindings.find(b=>b.id===links.fieldId);
  // Manual dates carry no source evidence. Never substitute them for a finding.
  const manual = links.schema==='kw37.manual-date.1' && links.fieldId==='local.date' &&
    p.euRoot==='eu.manual.standard.v1' && !doc.bindings.length && !p.findings.length && !p.sources.length;
  if ((!manual && (links.schema!=='kw37.variants.1' || !field)) || links.projectId!==p.identity.projectId ||
      !Array.isArray(links.copies) || !links.copies.length) throw Error('INVALID_LINKS');
  const refs = new Set(p.findings.filter(f=>f.target===links.fieldId).map(f=>f.id));
  const boards = new Set<string>();
  const targets = [{id:links.master,linked:true},...links.copies].map(({id,linked})=>{
    const layer = p.layers.find(l=>l.id===id);
    if (!layer || layer.kind!=='text' || layer.euId!==(manual?p.euRoot:field!.euId) ||
        (manual ? layer.businessRefs.length!==0 || id!==layer.boardId+'-date' : !layer.businessRefs.some(r=>refs.has(r))) ||
        typeof linked!=='boolean' || boards.has(layer.boardId)) throw Error('INVALID_TARGET '+id);
    boards.add(layer.boardId);
    const payload = reopenText(texts[layer.payloadRef],layer.payloadRef,fonts);
    const tree = scene(doc,layer.boardId,l=>l.id===id ?
      {x:0,y:0,width:payload.source.width,height:payload.source.height}:undefined);
    const node = tree.nodes.get(id)!;
    return {id,linked,board:tree.board,box:node.box!,payload,value:payload.source.text,
      locked:node.locked || node.protectedChild || !node.visible};
  });
  const master = targets[0]!;
  const rows = targets.map(t=>({...t, conflict:t.linked && t.value!==master.value}));
  return {stamp:digest({doc,links}),master,rows};
}

type Row = ReturnType<typeof inspectVariants>['rows'][number];
type Update = Pick<Row,'id'|'value'|'linked'>;
export interface VariantChange {
  doc:GraphicProject;
  links:VariantLinks;
  texts:VariantState['texts'];
  undo:(current:VariantState)=>VariantChange;
}

// Only the service advances the revision. Undo also produces a new candidate,
// never a rollback of identity, unrelated fields or stored source evidence.
function apply(s:VariantState, rows:Row[], updates:Update[]):VariantChange {
  let doc = s.doc;
  const texts = {...s.texts};
  const links = structuredClone(s.links);
  const previous:Update[] = [];
  for (const {id,value,linked} of updates) {
    const row = rows.find(r=>r.id===id)!;
    if (row.value===value && row.linked===linked) continue;
    if (row.locked) throw Error('LOCKED_TARGET '+id);
    previous.push({id,value:row.value,linked:row.linked});
    const copy = links.copies.find(c=>c.id===id);
    if (copy) copy.linked=linked;
    if (row.value===value) continue;
    const source = {...row.payload.source,text:value};
    const payload = layoutText(source,s.fonts.find(f=>f.pin.sha256===source.fontHash)!);
    const issue = payload.issues.find(i=>i.code!=='WORD_SPLIT' && i.code!=='PUNCTUATION');
    if (issue) throw Error(issue.code+' '+id);
    const {box,board}=row;
    const [top,right,bottom,left]=board.safe;
    if (box.x<left || box.y<top || box.x+box.width>board.width-right || box.y+box.height>board.height-bottom)
      throw Error('OUTSIDE_SAFE_AREA '+id);
    doc=edit(scene(doc,board.id,()=>undefined),{type:'text',id,payload});
    texts[textRef(payload)]=payload;
  }
  if (!previous.length) throw Error('NO_CHANGE');
  const expected=digest({doc,links});
  return {doc,links,texts,undo(current) {
    const view=inspectVariants(current);
    const {identity}=current.doc.project;
    const prior=doc.project.identity;
    const normalized={...current.doc,project:{...current.doc.project,identity:{...identity,revision:prior.revision}}};
    if (identity.revision!==prior.revision+1 || digest({doc:normalized,links:current.links})!==expected)
      throw Error('STALE_BASE');
    return apply(current,view.rows,previous);
  }};
}

export function changeVariants(s:VariantState, action:VariantAction, stamp:string) {
  const {rows,master,stamp:current}=inspectVariants(s);
  if (stamp!==current) throw Error('STALE_BASE');
  const row=rows.find(r=>r.id===action.id);
  if (!row) throw Error('INVALID_TARGET');
  if (action.type==='write') {
    if (row.id!==master.id && row.linked) throw Error('DETACH_FIRST');
    const targets=row.id===master.id ? rows.filter(r=>r.linked) : [row];
    const conflict=targets.find(r=>r.conflict);
    if (conflict) throw Error('LINK_CONFLICT '+conflict.id);
    return apply(s,rows,targets.map(r=>({...r,value:action.value})));
  }
  if (row.id===master.id) throw Error('INVALID_TARGET');
  if (action.type==='detach') return apply(s,rows,[{...row,linked:false}]);
  if (action.type!=='restore' || action.before!==row.value || action.after!==master.value)
    throw Error('STALE_PREVIEW');
  return apply(s,rows,[{...row,linked:true,value:master.value}]);
}
