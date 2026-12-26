import { SESSION_HEADER_NAME, type v37 } from '@kaiwu/core-contracts';
import { z } from 'zod';
import { readBootstrapMeta } from '../../lib/api-client';
import { checkOrigin, type Origin } from './host';

const id = z.string().min(1).max(128).regex(/^[^\x00-\x1f]+$/).refine(s=>!!s.trim());
const revision = z.number().int().safe().nonnegative();
const context = z.object({
  projectId:z.string().regex(/^[a-z0-9][a-z0-9_-]{1,63}$/), baseRev:revision,
}).strict();
export type Context = z.infer<typeof context>;

// Retain the same request and event across retries, including a lost HTTP reply.
// Only the control plane can create a staged payload. Never send raw records.
const staged = context.extend({
  requestId:id, eventId:id, evidenceRef:id, objectId:id,
  payloadRef:z.string().regex(/^[0-9a-f]{64}$/),
});
export type StagedReport = z.infer<typeof staged>;
const reply = z.object({
  requestId:id, revision, status:z.enum(['OK','PENDING','REJECTED']), code:id, refs:z.array(id),
}).strict();

export async function logIncident(current:Context, source:{objectId:string; evidenceRef:string}, ticket:StagedReport) {
  if (!context.safeParse(current).success || !staged.safeParse(ticket).success) throw Error('INVALID_WIRE');
  const {projectId,baseRev,requestId,payloadRef,eventId,objectId,evidenceRef} = ticket;
  if (projectId!==current.projectId ||
      objectId!==source.objectId || evidenceRef!==source.evidenceRef) throw Error('DENIED');
  if (baseRev!==current.baseRev) throw Error('STALE_BASE');
  const body:v37.Command = {projectId,baseRev,requestId,payloadRef,action:'LOG_INCIDENT'};
  const result = reply.safeParse(await post(current,body));
  if (!result.success || result.data.requestId!==requestId) throw Error('RECHECK_REQUIRED');
  const receipt = result.data;
  if (receipt.status!=='OK') throw Error(receipt.status==='PENDING'?'PENDING':receipt.code);
  if (receipt.code!=='OK' || receipt.revision!==baseRev || receipt.refs.length!==1 ||
      receipt.refs[0]!==eventId) throw Error('RECHECK_REQUIRED');
  return receipt;
}

async function post(current:Context, body:unknown):Promise<unknown> {
  if (!context.safeParse(current).success) throw Error('INVALID_WIRE');
  const {projectId} = current;
  const {sessionToken} = readBootstrapMeta();
  if (!sessionToken) throw Error('DENIED');
  const response = await fetch('/api/v1/studio/projects/'+projectId+'/commands',{
    method:'POST', credentials:'same-origin', mode:'same-origin', redirect:'error', cache:'no-store',
    headers:{[SESSION_HEADER_NAME]:sessionToken,'Content-Type':'application/json',Accept:'application/json'},
    body:JSON.stringify(body),
  });
  const wire = await response.json();
  if (!response.ok || wire?.ok!==true) throw Error(wire?.error?.code ?? 'RECHECK_REQUIRED');
  return wire.data;
}

export async function readMetrics(ctx:Context) {
  return post(ctx,{projectId:ctx.projectId,knowledge:{metrics:{baseRev:ctx.baseRev}}});
}

export async function stageReport(ctx:Context, origin:Origin) {
  checkOrigin(ctx,origin);
  return staged.parse(await post(ctx,{...ctx,stageReport:originSchema.parse(origin)}));
}

export async function queryKnowledge(ctx:Context, request:{objectId:string;text:string}) {
  const queryKnowledge = z.object({objectId:id,text:z.string().max(512)}).strict().parse(request);
  const data = z.object({projectId:id,revision,hits}).strict().parse(await post(ctx,{...ctx,queryKnowledge}));
  if (data.projectId!==ctx.projectId) throw Error('DENIED');
  if (data.revision!==ctx.baseRev) throw Error('STALE_BASE');
  return data.hits.slice(0,3);
}

export const states = z.enum(['OPEN','TRIAGED','RESOLVED','CLOSED','REOPENED']);
const input = z.object({
  projectId:id, revision, objectId:id, evidenceRef:id, sourceIds:z.array(id),
  expected:z.string().min(1), actual:z.string().min(1), steps:z.array(z.string()).min(1),
}).strict();
const originSchema = z.discriminatedUnion('kind',[
  input.extend({kind:z.literal('frame'),spanUs:z.tuple([revision,revision]),verdict:z.literal('FAIL')}),
  input.extend({kind:z.literal('ui'),checkId:id,verdict:z.literal('FAIL')}),
  input.extend({kind:z.literal('reject'),decisionRef:id,target:id,decisionRevision:revision}),
]);
const issueSchema = z.object({
  issueId:id, eventId:id, origin:originSchema, state:states,
  route:z.enum(['AWAIT_ATTRIBUTION','CODE_REGRESSION','ENVIRONMENT_REPAIR','HUMAN_CLARIFICATION','DEIDENTIFY_SAMPLE','SCOPED_PREFERENCE']),
  ruleState:z.enum(['UNDETERMINED','NO_PROMOTION','CODE_FIX_REQUIRED','KNOWLEDGE_GAP']),
  prior:z.array(z.object({eventId:id,origin:originSchema}).strict()).optional(),
  cause:z.enum(['UNRESOLVED','CODE','ENV','CONFLICT','KNOWLEDGE','PREFERENCE']).optional(),
  epoch:revision.optional(),sequence:revision.optional(),trialEventId:id.optional(),
  card:z.object({eventId:id,withdrawn:z.boolean()}).strict().optional(),
  fix:z.object({ref:id,revision}).strict().optional(),
  replay:z.object({ref:id,revision,fixRef:id,eventId:id,verdict:z.enum(['PASS','FAIL','UNKNOWN'])}).strict().optional(),
}).strict();
export type IncidentView = z.infer<typeof issueSchema>;

export async function incidentList(ctx:Context, objectId:string):Promise<IncidentView[]> {
  const wire = await post(ctx,{...ctx,incidentList:{objectId:id.parse(objectId)}});
  const data = z.object({projectId:id,revision,issues:z.array(issueSchema)}).strict().parse(wire);
  if (data.projectId!==ctx.projectId) throw Error('DENIED');
  if (data.revision!==ctx.baseRev) throw Error('STALE_BASE');
  for (const issue of data.issues) {
    for (const {origin} of [issue,...(issue.prior??[])]) {
      checkOrigin(ctx,origin);
      if (origin.objectId!==objectId) throw Error('DENIED');
    }
  }
  return data.issues;
}
const citation = z.discriminatedUnion('type',[
  z.object({type:z.literal('CLAIM'),claimId:id,version:revision.positive(),
    kind:z.enum(['HINT','CONDITIONAL','REFUTES']),mode:z.enum(['HINT','PREMISE'])}).strict(),
  z.object({type:z.literal('INCIDENT'),issueId:id,eventId:id,state:states}).strict(),
]);
export type Citation = z.infer<typeof citation>;
export const hits = z.array(z.object({
  citation,
  reasons:z.array(z.enum(['OBJECT','SIMILAR_OBJECT','TAG','FULL_TEXT'])).min(1),
  pending:z.array(z.enum(['FONT','CHANNEL','MODEL','CONDITION','EXCEPTION'])),
}).strict());
