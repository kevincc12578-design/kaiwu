import type { v37 } from '@kaiwu/core-contracts';
import { evidenceRows, type EvidenceHost } from '../studio/evidence';
import type { Citation, Context, StagedReport, IncidentView } from './client';

export type Origin = {
  projectId:string; revision:number; objectId:string; evidenceRef:string;
  sourceIds:readonly string[]; expected:string; actual:string; steps:readonly string[];
} & (
  | {kind:'frame'; spanUs:readonly [number,number]; verdict:'FAIL'}
  | {kind:'ui'; checkId:string; verdict:'FAIL'}
  | {kind:'reject'; decisionRef:string; target:string; decisionRevision:number}
);

export function rejection(doc:v37.GraphicProject, evidence:EvidenceHost, target:string):Origin {
  const row = evidenceRows(doc,evidence).find(item=>item.request.target===target);
  const decision = row?.decision;
  const binding = doc.bindings.find(b=>b.id===target);
  if (!decision || decision.action!=='reject' || !binding) throw Error('NEED_EVIDENCE');
  return {
    projectId:decision.projectId, revision:decision.baseRev, objectId:binding.objectId,
    kind:'reject', decisionRef:decision.decisionRef, decisionRevision:decision.revision,
    evidenceRef:decision.decisionRef, sourceIds:decision.sourceIds, target,
    expected:'保留原值 '+(decision.current??'（空）'),
    actual:'人工驳回 '+(decision.candidate??'（候选未定）'),
    steps:['打开 '+target,'核对原始意见与驳回记录'],
  };
}

export function checkOrigin(ctx:Context, origin:Origin) {
  if (origin.projectId!==ctx.projectId) throw Error('DENIED');
  const validRev = (n:number)=>Number.isSafeInteger(n) && n>=0 && n<=ctx.baseRev;
  if (!validRev(origin.revision)) throw Error('STALE_BASE');
  const ok = origin.kind==='reject'
    ? origin.decisionRef===origin.evidenceRef && validRev(origin.decisionRevision) &&
      origin.decisionRevision>origin.revision && origin.sourceIds.length>0 && origin.target.trim()
    : origin.verdict==='FAIL' && (origin.kind==='ui' ? origin.checkId.trim() :
      origin.kind==='frame' && origin.spanUs.every(n=>Number.isSafeInteger(n) && n>=0) &&
        origin.spanUs[0]<origin.spanUs[1]);
  if (!ok || !origin.steps.length ||
      ![origin.objectId,origin.evidenceRef,origin.expected,origin.actual,...origin.steps,...origin.sourceIds]
        .every(s=>s.trim())) throw Error('NEED_EVIDENCE');
}

export type Issue = Omit<IncidentView,'origin'> & {origin:Origin};

export function canClose(ctx:Context, issue:Issue) {
  const {fix,replay,origin} = issue;
  return !!(issue.state==='RESOLVED' && origin.projectId===ctx.projectId &&
    fix?.ref.trim() && Number.isSafeInteger(fix.revision) && fix.revision>origin.revision &&
    fix.revision<=ctx.baseRev && replay?.ref.trim() && replay.ref!==fix.ref &&
    replay.eventId===issue.eventId && replay.fixRef===fix.ref &&
    replay.revision===fix.revision && replay.verdict==='PASS');
}

export interface NotebookHost extends Context {
  // Change on grant/session, source or history changes, even at the same HEAD.
  viewKey:string;
  objectId:string;
  candidate?:Origin;
  issues:readonly Issue[];
  onLocate:(origin:Origin, destination:'revision'|'evidence'|{sourceId:string})=>void|Promise<void>;
  prepare?:(ctx:Context, origin:Origin)=>Promise<StagedReport>;
  onLogged?:(receipt:v37.Reply)=>void|Promise<void>;
  query?:(ctx:Context, request:{objectId:string;text:string}, expanded:boolean)=>Promise<unknown>;
  onCitation?:(citation:Citation)=>void|Promise<void>;
  onReplay?:(ctx:Context, issue:Issue)=>Promise<void>;
  knowledge?:import("./ReviewActions").Knowledge;
  onClose?:(ctx:Context, issue:Issue)=>Promise<void>;
}
