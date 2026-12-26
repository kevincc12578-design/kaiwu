import { buildMediaBrief, canonicalJson, hashCanonical, type BriefCatalog, type v37 } from '@kaiwu/core-contracts';

export type Review = {
  projectId:string;
  baseRev:number;
  briefHash:string;
  target:string;
  sourceIds:readonly string[];
  current:string|null;
  candidate:string|null;
  action:'confirm'|'reject';
};
export type Decision = Review & {revision:number; decisionRef:string};
export type Destination =
  | {kind:'source'; source:v37.Source; sha256:string}
  | {kind:'layer'; boardId:string; layerId:string}
  | {kind:'old'; revision:number; value:string|null}
  | {kind:'revision'; revision:number; decisionRef:string};

export interface EvidenceHost {
  // Original request and trusted catalog for this batch, with live permissions.
  original:string;
  catalog:BriefCatalog;
  scope:v37.Scope;
  decisions:readonly Decision[];
  canReview:(target:string)=>boolean;
  onReview:(request:Review)=>Promise<void>;
  onLocate:(target:string, destination:Destination)=>void;
  focus?:{sourceId:string} | {decisionRef:string};
}

export function evidenceRows(doc:v37.GraphicProject, host:EvidenceHost) {
  const {original,catalog,scope,decisions} = host;
  const p = doc.project;
  const {projectId,revision:baseRev} = catalog.identity;
  if (projectId!==p.identity.projectId || scope.projectId!==projectId) throw Error('DENIED');
  if (baseRev>p.identity.revision || scope.revision!==baseRev) throw Error('STALE_BASE');
  const brief = buildMediaBrief(original,catalog,scope);
  const briefHash = hashCanonical(brief).slice('sha256:'.length);
  const stale = baseRev!==p.identity.revision;
  if (!stale && canonicalJson([p.identity,p.pinHash,p.assets,p.sources,p.findings,p.unresolved]) !==
      canonicalJson([catalog.identity,brief.pinHash,catalog.assets,brief.sources,brief.findings,brief.unresolved]))
    throw Error('RECHECK_REQUIRED');

  return brief.suggestions.map(({id:target,current,candidate,sourceIds,objectId})=>{
    const anchor = doc.bindings.find(b=>b.id===target && b.objectId===objectId);
    const findings = brief.findings.filter(f=>f.target===target);
    const sources = sourceIds.map(id=>{
      const source = brief.sources.find(s=>s.id===id)!;
      const content = brief.request.observations.find(o=>o.id===id)!.content;
      const receipt = catalog.receipts.find(r=>r.id===id)!;
      const asset = catalog.assets.find(a=>a.id===source.assetId)!;
      const label = source.track==='video' ? '画面' : asset.mime.startsWith('video/') ? '原声' : '语音';
      return {source,content,label,canSuggest:receipt.canSuggest};
    }).sort((a,b)=>a.content.spanUs[0]-b.content.spanUs[0]);
    const request = {projectId,baseRev,briefHash,target,current,candidate,sourceIds};
    const history = decisions.filter(d=>d.target===target);
    const decision = history[0];
    if (decision) {
      const {revision,decisionRef,action,...saved} = decision;
      if (history.length!==1 || canonicalJson(saved)!==canonicalJson(request) ||
          !Number.isSafeInteger(revision) || revision<=baseRev || revision>p.identity.revision ||
          !(action==='reject' || action==='confirm' && candidate!==null)) throw Error('RECHECK_REQUIRED');
      if (!decisionRef.trim() || !scope.authorize('Decision',decisionRef)) throw Error('DENIED');
    }
    const refs = new Set(findings.map(f=>f.id));
    if (decision) for (const f of p.findings) {
      if (f.target===target && f.decisionRef===decision.decisionRef) refs.add(f.id);
    }
    const layers = p.layers.filter(l=>l.euId===anchor?.euId && l.businessRefs.some(id=>refs.has(id)));
    const blocked = decision ? '' : stale ? 'STALE_BASE' : !layers.length ? 'DANGLING_REF' :
      !host.canReview(target) ? 'DENIED' : '';
    return {request,decision,blocked,layers,sources,conflict:findings.some(f=>f.kind==='conflict')};
  });
}

export function reviewRequest(doc:v37.GraphicProject, host:EvidenceHost, target:string, action:Review['action']):Review {
  const row = evidenceRows(doc,host).find(r=>r.request.target===target);
  if (!row || row.decision) throw Error('RECHECK_REQUIRED');
  if (row.blocked) throw Error(row.blocked);
  if (action==='confirm' && row.request.candidate===null) throw Error('NEED_EVIDENCE');
  return {...row.request,action};
}
