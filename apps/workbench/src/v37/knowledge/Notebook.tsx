import { ReviewActions } from './ReviewActions';
import { Metrics } from './metrics/Metrics';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { hits, logIncident, queryKnowledge, type StagedReport } from './client';
import { canClose, checkOrigin, type NotebookHost, type Origin } from './host';
import './notebook.css';

const labels = {
  frame:'失败帧', ui:'界面检查失败', reject:'人工驳回',
  OPEN:'待处理', TRIAGED:'已归因', RESOLVED:'已修复', CLOSED:'已结案', REOPENED:'复发重开',
  AWAIT_ATTRIBUTION:'待归因', CODE_REGRESSION:'代码回归', ENVIRONMENT_REPAIR:'环境修复',
  HUMAN_CLARIFICATION:'人工澄清', DEIDENTIFY_SAMPLE:'提取脱敏样本', SCOPED_PREFERENCE:'仅限项目偏好',
  UNDETERMINED:'规则待定', NO_PROMOTION:'无需推广', CODE_FIX_REQUIRED:'需代码修复', KNOWLEDGE_GAP:'知识缺口',
  OBJECT:'相同对象', SIMILAR_OBJECT:'类似对象', TAG:'标签', FULL_TEXT:'正文',
  FONT:'字体', CHANNEL:'渠道', MODEL:'模型', CONDITION:'条件', EXCEPTION:'例外',
  HINT:'提示', PREMISE:'前提', CONDITIONAL:'有条件', REFUTES:'反例',
};
const messages = new Map(Object.entries({
  DENIED:'无权访问，请重新核对授权。', UNAUTHORIZED_SESSION:'工作台会话已失效，请重新打开。',
  STALE_BASE:'修订冲突，请刷新项目后核对原证据。', ID_REUSE:'请求编号冲突，请核对历史记录。',
  NEED_EVIDENCE:'证据不完整，请补齐来源和复现步骤。', CAPABILITY_GAP:'当前服务尚未提供此能力。',
  RECHECK_REQUIRED:'回执或授权已变化，请刷新核对。', PENDING:'请求处理中，请用原请求核对。',
  INVALID_WIRE:'服务不支持此请求或数据格式有误，请核对版本。',
}));

export function Notebook({host}:{host:NotebookHost}) {
  const {projectId,baseRev,objectId,viewKey,candidate,issues} = host;
  try {
    for (const origin of [...issues.map(i=>i.origin),...(candidate?[candidate]:[])]) {
      checkOrigin({projectId,baseRev},origin);
      if (origin.objectId!==objectId) throw Error('DENIED');
    }
  } catch {
    return <p role="alert">错题来源与当前项目或对象不符，请重新加载。</p>;
  }
  return <Panel key={JSON.stringify([projectId,baseRev,objectId,viewKey,candidate])} host={host}/>;
}

function Panel({host:h}:{host:NotebookHost}) {
  const {projectId,baseRev,objectId,candidate,issues} = h;
  const ctx = {projectId,baseRev};
  const active = useRef(true);
  const lock = useRef(false);
  const ticket = useRef<StagedReport | undefined>(undefined);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [logged,setLogged] = useState('');
  const [text,setText] = useState('');
  const [rows,setRows] = useState<typeof hits._output>();
  const [openSteps, setOpenSteps] = useState<Record<string, boolean>>({});
  useLayoutEffect(()=>{ active.current=true; return ()=>{active.current=false;}; },[]);

  async function run(fn:()=>void|Promise<void>) {
    if (lock.current) return;
    lock.current=true;
    setBusy(true);
    setError('');
    try { await fn(); }
    catch (e) {
      setRows(undefined);
      setError(messages.get(e instanceof Error?e.message:'')??'未能核对结果。请查阅历史或用原请求重试。');
    } finally { lock.current=false; setBusy(false); }
  }
  async function register() {
    if (!candidate || !h.prepare || logged) return;
    ticket.current ??= await h.prepare(ctx,candidate);
    if (!active.current) return;
    const receipt = await logIncident(ctx,candidate,ticket.current);
    if (!active.current) return;
    setLogged(receipt.refs[0]!);
    await h.onLogged?.(receipt);
  }
  function evidence(o:Origin, keyPrefix: string) {
    const stepKey = `${keyPrefix}:${o.revision}:${o.evidenceRef}`;
    const stepsOpen = Boolean(openSteps[stepKey]);
    return <>
      <b>{labels[o.kind]} · r{o.revision}</b>
      <div>{o.kind==='frame'?o.spanUs.join(' – ')+' μs':o.kind==='ui'?o.checkId:o.target+' · r'+o.decisionRevision}</div>
      <p>预期　{o.expected}<br/>实际　{o.actual}</p>
      <div className="kw-fold-card">
        <button type="button" className="kw-fold-toggle" aria-expanded={stepsOpen}
          onClick={()=>setOpenSteps(prev=>({...prev,[stepKey]:!prev[stepKey]}))}>复现步骤</button>
        {stepsOpen && <ol>{o.steps.map((s,i)=><li key={i}>{s}</li>)}</ol>}
      </div>
      <button type="button" onClick={()=>run(()=>h.onLocate(o,'revision'))}>打开原修订</button>
      <button type="button" onClick={()=>run(()=>h.onLocate(o,'evidence'))}>邻近证据</button>
      {o.sourceIds.map(id=><button type="button" key={id} onClick={()=>run(()=>h.onLocate(o,{sourceId:id}))}>来源 {id}</button>)}
    </>;
  }
  return <section className="kw-notebook" aria-label="错题本">
    <h3>错题本 · {objectId}</h3>
    {h.knowledge && <Metrics context={ctx}/>}
    {error && <p role="alert">{error}</p>}
    <div role="status">{busy?'正在核对…':logged?'已登记 · '+logged:''}</div>
    <fieldset disabled={busy}>
      {candidate && <article>
        {evidence(candidate, 'candidate')}
        {h.prepare ? <button type="button" className="primary" disabled={!!logged} onClick={()=>run(register)}>登记错题</button>
          : <p>登记需要控制面授权及证据暂存。</p>}
      </article>}
      {!issues.length && !candidate && <p>请选择失败帧、失败检查或已驳回的意见。</p>}
      {issues.map(i=><article key={i.eventId}>
        <strong>{i.issueId} · {labels[i.state]}</strong>
        <p>{labels[i.route]} · {labels[i.ruleState]}</p>
        {evidence(i.origin, i.eventId)}
        {i.prior?.map(p=><button type="button" key={p.eventId}
          onClick={()=>run(()=>h.onLocate(p.origin,'revision'))}>回看早期失败 · r{p.origin.revision}</button>)}
        {h.knowledge && <ReviewActions issue={i} host={h} send={h.knowledge}/>}
        {i.state!=='CLOSED' && <div>
          {h.onReplay && <button type="button" onClick={()=>run(()=>h.onReplay!(ctx,i))}>发起复测</button>}
          {!h.knowledge && (!canClose(ctx,i)?<p>结案需新修订的修复记录及对应的通过复测。</p>:
            h.onClose?<button type="button" onClick={()=>run(()=>h.onClose!(ctx,i))}>申请结案</button>:<p>请交授权人核对结案。</p>)}
        </div>}
      </article>)}
      <form onSubmit={e=>{e.preventDefault(); void run(async()=>{
        setRows(undefined);
        const results = await (h.query??queryKnowledge)(ctx,{objectId,text},false);
        setRows(hits.parse(results).slice(0,3));
      });}}>
        <label>同类知识与错题<input value={text} maxLength={512} placeholder="留空查当前对象" onChange={e=>{setText(e.target.value);setRows(undefined);}}/></label>
        <button type="submit">查找</button>
      </form>
      {rows?.length===0 && <p>暂无可见结果，试试其他关键词。</p>}
      {rows?.map(({citation:c,reasons,pending},n)=><article key={n}>
        <b>{c.type==='CLAIM'?c.claimId+' v'+c.version+' · '+labels[c.kind]+' / '+labels[c.mode]:
          c.issueId+' · '+c.eventId+' · '+labels[c.state]}</b>
        <p>匹配　{reasons.map(r=>labels[r]).join('、')}</p>
        {pending.length>0 && <strong>待核　{pending.map(p=>labels[p]).join('、')}</strong>}
        {h.onCitation && <button type="button" onClick={()=>run(()=>h.onCitation!(c))}>查看引用</button>}
      </article>)}
    </fieldset>
  </section>;
}
