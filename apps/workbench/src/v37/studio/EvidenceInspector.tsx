import { useEffect, useRef, useState } from 'react';
import type { GraphicProject } from '@kaiwu/graphic-engine';
import { evidenceRows, reviewRequest, type EvidenceHost, type Review } from './evidence.js';
import './evidence.css';

const tones = {statement:'陈述',negation:'否定',correction:'改口',uncertain:'待定'};
const reasons:Record<string,string> = {
  DENIED:'缺少授权，请联系项目负责人。',
  STALE_BASE:'修订已变化，请重新读取证据。',
  DANGLING_REF:'未找到关联图层，请核对字段绑定。',
  NEED_EVIDENCE:'请补充已授权的明确意见。',
  RECHECK_REQUIRED:'证据与修订不一致，请重新核对。'
};
function reason(error:unknown) {
  const code = error instanceof Error ? error.message : '';
  return reasons[code] ?? '无法核验证据或保存审核，请刷新后重试。';
}
const seconds = (us:number)=>(us/1e6).toFixed(6).replace(/0{1,3}$/,'');
interface Props {
  doc:GraphicProject;
  host:EvidenceHost;
  ids:readonly string[];
  select:(board:string,id:string)=>void;
  pending:boolean;
}

export function EvidenceInspector(props:Props) {
  let rows;
  try { rows = evidenceRows(props.doc,props.host); }
  catch (error) { return <p role="alert">{reason(error)}</p>; }
  return <Panel key={rows[0]?.request.briefHash} {...props} rows={rows}/>;
}

function Panel({doc,host,ids,select,pending,rows}:Props & {rows:ReturnType<typeof evidenceRows>}) {
  const [target,setTarget] = useState('');
  const [sourceId,setSource] = useState('');
  const [error,setError] = useState('');
  const [saving,setSaving] = useState(false);
  const [submitted,setSubmitted] = useState(false);
  const lock = useRef(false);
  const focus = host.focus;
  const selection = JSON.stringify(ids);
  useEffect(()=>{
    const match = rows.find(r=>r.layers.some(l=>ids.includes(l.id)));
    if (match) { setTarget(match.request.target); setSource(''); }
  },[selection]);
  useEffect(()=>{
    if (!focus) return;
    const match = rows.find(r=>'sourceId' in focus ? r.request.sourceIds.includes(focus.sourceId)
      : r.decision?.decisionRef===focus.decisionRef);
    if (match) {
      setTarget(match.request.target);
      setSource('sourceId' in focus ? focus.sourceId : '');
    }
  },[JSON.stringify(focus)]);
  const row = rows.find(r=>r.request.target===target) ?? rows[0];
  if (!row) return <p>请先导入已授权的视听片段。</p>;
  const {request,decision,blocked,layers,sources,conflict} = row;
  async function submit(action:Review['action']) {
    if (lock.current || pending) return;
    lock.current = true;
    setSaving(true);
    setError('');
    try {
      await host.onReview(reviewRequest(doc,host,request.target,action));
      setSubmitted(true);
    } catch (e) {
      lock.current=false;
      setError(reason(e));
    } finally { setSaving(false); }
  }
  return <section className="gs-evidence" aria-label="制作证据">
    <header><strong>制作证据</strong><span>{rows.filter(r=>!r.decision).length} 项未决</span></header>
    <select aria-label="业务字段" value={request.target} onChange={e=>{
      setTarget(e.target.value); setSource(''); setError('');
    }}>
      {rows.map(r=><option key={r.request.target} value={r.request.target}>
        {r.request.target} · {r.decision ? r.decision.action==='confirm'?'已确认':'已驳回' : r.conflict?'冲突未决':'未决'}
      </option>)}
    </select>
    <div className="gs-links">
      {layers.map(l=><button key={l.id} aria-pressed={ids.includes(l.id)} onClick={()=>{
        select(l.boardId,l.id);
        host.onLocate(request.target,{kind:'layer',boardId:l.boardId,layerId:l.id});
      }}>图层 · {l.id}</button>)}
      <button onClick={()=>host.onLocate(request.target,{kind:'old',revision:request.baseRev,value:request.current})}>
        r{request.baseRev} 旧值 · {request.current ?? '未知'}</button>
    </div>
    <strong>原片时间线 · 秒</strong>
    {sources.map(({source,content:c,label,canSuggest})=>
      <button key={source.id} aria-pressed={source.id===sourceId} onClick={()=>{
        setSource(source.id);
        host.onLocate(request.target,{kind:'source',source,sha256:c.sha256});
      }}>
        <small>{label} · {tones[c.tone]}{label==='语音' && !canSuggest && ' · 无建议权'}</small>
        {c.quote}
        <small>{source.assetId} · [{seconds(c.spanUs[0])}, {seconds(c.spanUs[1])})</small>
      </button>)}
    <div aria-live="polite">{conflict && '来源冲突 · '}候选值 {request.candidate ?? '未决，需补证'}</div>
    {decision ? <button onClick={()=>host.onLocate(request.target,{kind:'revision',
      revision:decision.revision,decisionRef:decision.decisionRef})}>
      {decision.action==='confirm'?'已确认':'已驳回'} · r{decision.revision} · {decision.decisionRef}</button>
      : blocked ? <div role="alert">{reasons[blocked]}</div> :
      submitted ? <div role="status">已提交，等候工程更新。</div> :
      <div className="gs-links">
        {request.candidate!==null && <button disabled={saving || pending} onClick={()=>void submit('confirm')}>确认采纳</button>}
        <button disabled={saving || pending} onClick={()=>void submit('reject')}>驳回</button>
      </div>}
    {error && <div role="alert">{error}</div>}
  </section>;
}
