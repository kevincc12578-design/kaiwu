import {useEffect, useRef, useState} from 'react';
import {z} from 'zod';
import {readMetrics, type Context} from '../client';
import './metrics.css';

const n = z.number().int().nonnegative().safe();
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const id = z.string().min(1).max(128);
const rate = z.object({
  numerator:n, denominator:n, missing:n, status:z.enum(['NEED_EVIDENCE','MEASURED']),
}).strict().refine(r=>r.numerator<=r.denominator &&
  (r.status==='MEASURED')===(r.denominator>0 && r.missing===0));
const pair = z.object({baseline:rate,candidate:rate}).strict();
const arm = z.object({recurrence:rate,recall:rate,adoption:rate}).strict();
const task = z.object({rank:n.nullable(),presented:z.boolean().nullable(),adopted:z.boolean().nullable()}).strict().nullable();
const truth = z.boolean().nullable();
const outcome = z.enum(['PASS','FAIL','UNBOUND','EXEMPT','HINT']);
const version = z.object({
  claim:id,version:n,revision:n,binding:hash,baseline:hash,candidate:hash,report:hash,review:id,fieldReview:id.nullable(),
  withdrawal:z.object({sequence:n,epoch:n,binding:hash,review:id,pending:n,delivered:n,hints:n}).strict().nullable(),
  field:z.object({baseline:arm,candidate:arm,samples:z.array(z.discriminatedUnion('kind',[
    z.object({kind:z.literal('task'),arms:z.tuple([task,task])}).strict(),
    z.object({kind:z.literal('cluster'),arms:z.tuple([truth,truth])}).strict(),
  ]))}).strict(),
  holdout:z.object({real:pair,synthetic:pair,samples:z.array(z.object({
    project:hash,master:hash,synthetic:z.boolean(),label:z.enum(['ALLOW','BLOCK','UNREVIEWED']),
    baseline:outcome,candidate:outcome,regression:z.boolean(),
  }).strict())}).strict(),
}).strict();
const response = z.object({projectId:id,revision:n,versions:z.array(version),trace:z.array(z.never())}).strict();

function Cell({value:r}:{value:z.infer<typeof rate>}) {
  return <td>{r.status==='MEASURED' ? (r.numerator*100/r.denominator).toFixed(1)+'%' : '待测'}
    <small>{r.numerator} / {r.denominator}{r.missing>0 && ' · 缺 '+r.missing}</small></td>;
}
function Report({v}:{v:z.infer<typeof version>}) {
  const [detailTab, setDetailTab] = useState<'none' | 'basis' | 'field' | 'holdout'>('none');
  const {field:f,holdout:h,withdrawal:w}=v;
  const rows = [
    ['30 天复发',f.baseline.recurrence,f.candidate.recurrence],
    ['前三项召回',f.baseline.recall,f.candidate.recall],
    ['采用',f.baseline.adoption,f.candidate.adoption],
    ['误拦 · 留出',h.real.baseline,h.real.candidate],
    ['误拦 · 合成',h.synthetic.baseline,h.synthetic.candidate],
  ] as const;
  const yn = (v:boolean|null)=>v===null?'待测':v?'是':'否';
  const describe = (t:z.infer<typeof task>)=>!t?'待测':
    (t.rank===null?'排名待测':t.rank===0?'未命中':'第 '+t.rank+' 项')+'，展示 '+yn(t.presented)+'，采用 '+yn(t.adopted);
  const labels = {PASS:'通过',FAIL:'拦截',EXEMPT:'豁免',HINT:'提示',UNBOUND:'未绑定',
    ALLOW:'正例',BLOCK:'负例',UNREVIEWED:'未评'};
  return <article>
    <strong>规则 {v.claim.length>16?v.claim.slice(0,12)+'…':v.claim} · v{v.version} · {w?'已停用':'发布记录'}</strong>
    <p>来源 r{v.revision} · 签批 {v.review}</p>
    {w && <p className="kw-stop">撤回单 #{w.sequence} · epoch {w.epoch} · {w.review}<br/>
      在途复核 {w.pending} · 交付提示 {w.delivered} · 提示留档 {w.hints}</p>}
    <table><thead><tr><th>指标</th><th>基线</th><th>对照版 v{v.version}</th></tr></thead>
      <tbody>{rows.map(([name,a,b])=><tr key={name}><th scope="row">{name}</th><Cell value={a}/><Cell value={b}/></tr>)}</tbody>
    </table>
    <div className="kw-metrics-tabs" role="tablist" aria-label="指标详情切换">
      <button type="button" role="tab" aria-selected={detailTab==='basis'}
        onClick={()=>setDetailTab(detailTab==='basis'?'none':'basis')}>口径和版本依据</button>
      <button type="button" role="tab" aria-selected={detailTab==='field'}
        onClick={()=>setDetailTab(detailTab==='field'?'none':'field')}>配对观察 · {f.samples.length} · {v.fieldReview??'待测'}</button>
      <button type="button" role="tab" aria-selected={detailTab==='holdout'}
        onClick={()=>setDetailTab(detailTab==='holdout'?'none':'holdout')}>留出审查样本 · {h.samples.length}</button>
    </div>
    {detailTab==='basis' && <div className="kw-metrics-detail">
      <p>分子 / 分母。按完整观察 30 天的关单根因簇计算复发，按已标适用任务计算前三项召回，按已展示任务计算明确采用。误拦仅计独立判对的正例。缺测或分母为零时不算百分比。</p>
      <p>规则 {v.claim}<br/>基线 {v.baseline}<br/>对照版 {v.candidate}<br/>发布绑定 {v.binding}<br/>留出报告 {v.report}
        {w && <><br/>撤回绑定 {w.binding}</>}</p>
    </div>}
    {detailTab==='field' && <div className="kw-metrics-detail">
      <ol>{f.samples.map((s,i)=><li key={i}>{s.kind==='task'?s.arms.map(describe).join(' → '):'复发 '+s.arms.map(yn).join(' → ')}</li>)}</ol>
    </div>}
    {detailTab==='holdout' && <div className="kw-metrics-detail">
      <ol>{h.samples.map((s,i)=><li key={i}>项目 {s.project.slice(0,8)} · 母稿 {s.master.slice(0,8)}<br/>
        {s.synthetic?'合成 · ':''}{labels[s.label]} · {labels[s.baseline]} → {labels[s.candidate]}{s.regression?' · 新增失败':''}</li>)}</ol>
    </div>}
  </article>;
}

export function Metrics({context}:{context:Context}) {
  const [data,setData]=useState<z.infer<typeof response>>();
  const [status,setStatus]=useState('');
  const generation=useRef(0);
  function clear() { generation.current++; setData(undefined); setStatus(''); }
  useEffect(()=>{
    document.addEventListener('visibilitychange',clear);
    return ()=>{generation.current++;document.removeEventListener('visibilitychange',clear);};
  },[]);
  async function load() {
    clear();
    const token=generation.current;
    setStatus('核对中…');
    try {
      const result=response.parse(await readMetrics(context));
      if(token!==generation.current)return;
      if(result.projectId!==context.projectId || result.revision!==context.baseRev)throw Error('STALE_BASE');
      setData(result);
      setStatus(result.versions.length?'':'暂无获准查看的版本。');
    } catch(e) {
      if(token!==generation.current)return;
      const code=e instanceof Error?e.message:'';
      setStatus(code==='DENIED'?'当前无权查看统计。':code==='STALE_BASE'?'修订已变化，请重新打开工程。':'待测，请核对授权和统计证据。');
    }
  }
  return <section className="kw-metrics" aria-label="知识效果">
    <button type="button" onClick={load}>{data?'刷新统计':'知识效果统计'}</button>
    {data && <button type="button" onClick={clear}>收起统计</button>}
    <div role="status">{status}</div>
    {data?.versions.map(v=><Report key={v.binding} v={v}/>)}
  </section>;
}
