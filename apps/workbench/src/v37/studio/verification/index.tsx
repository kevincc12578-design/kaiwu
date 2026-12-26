import {useState} from 'react';
import {ApiClientError, type WorkbenchApiClient} from '../../../lib/api-client.js';

type Props = {api:WorkbenchApiClient; projectId:string; baseRev:number; boardId?:string};
type Reply = {
  projectId:string; revision:number; boardId:string; code:string; outputHash:string;
  readback?:{code:string; width?:number; height?:number};
  checks:{id:string; verdict:string; reason:string}[];
  measurements?:{id:string; labelMatch?:boolean; plateApproved?:boolean; sameOriginal?:boolean;
    inches?:number[]; pixels?:number[]; minPpi?:number}[];
};
const rules:Record<string,string> = {
  GD01:'越界与遮挡', GD02:'缺字与断行', GD03:'锁区与品牌', GD04:'图像可用性',
  GD05:'业务字段', GD06:'二维码', GD07:'页面与出血', GD08:'重开与格式兼容',
};
const hints:Record<string,string> = {
  DENIED:'请核对本机 VERIFY 授权及会话。',
  STALE_BASE:'工程已更新，请重读快照并重新导出。',
  RECHECK_REQUIRED:'文件与绑定记录不一致或授权已变更，请重新评审。',
  NEED_EVIDENCE:'缺少来源、测量或独立证据授权。',
  OUTPUT_UNBOUND:'此修订尚未独立绑定交付文件。',
  NEED_DECISION:'核验计划尚未独立授权。',
  CAPABILITY_GAP:'未能运行独立读回，请检查同目录的 kaiwu-readback 和 Chromium。',
  MEASURED:'已按授权逐项核验。未测项保留未知。'
};
const verdicts:Record<string,string>={UNKNOWN:'未知',PASS:'通过',FAIL:'未通过'};

async function encode(file:File) {
  const bytes=new Uint8Array(await file.arrayBuffer());
  let content='';
  for(let i=0;i<bytes.length;i+=24576)content+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
  return content;
}

export function VerificationPanel(props:Props) {
  return <Panel key={JSON.stringify([props.projectId,props.baseRev,props.boardId])} {...props}/>;
}

function Panel({api,projectId,baseRev,boardId='poster'}:Props) {
  const [open,setOpen]=useState(false);
  const [showRaw,setShowRaw]=useState(false);
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState<Reply>();
  const [error,setError]=useState('');
  async function verify(file:File) {
    setResult(undefined);
    setError('');
    const format=file.name.split('.').pop()?.toLowerCase().replace(/^jpeg$/,'jpg');
    if(!format || !['png','jpg','svg'].includes(format) || !file.size || file.size>1500000) {
      setError('请选择 1.5 MB 以内的 PNG、JPG 或基础 SVG。');
      return;
    }
    setBusy(true);
    try {
      const body={projectId,graphicVerify:{baseRev,boardId,format,content:await encode(file)}};
      const r=await api.studioCommand<Reply>(projectId,body);
      if(r.projectId!==projectId || r.revision!==baseRev || r.boardId!==boardId || r.checks.length!==8)
        throw Error('RECHECK_REQUIRED');
      setResult(r);
    } catch(e) {
      const code=e instanceof ApiClientError?e.code:'RECHECK_REQUIRED';
      setError(code+' · '+(hints[code]??'请重读当前修订。'));
    } finally {setBusy(false)}
  }
  return <section className="kw-fold-card kw-verify-panel" style={{overflowWrap:'anywhere',maxHeight:'50vh',overflow:'auto',flexShrink:0}}>
    <button type="button" className="kw-fold-toggle" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>独立核验 · {boardId} · r{baseRev}</button>
    {open && <div className="kw-fold-body">
    <p>仅核对所选文件的本机副本。基础 SVG 可测原图与字段，PNG、JPG 仅读回。核验不代替签收。</p>
    <label>选择交付文件核验 <input type="file" accept=".png,.jpg,.jpeg,.svg" disabled={busy}
      onChange={e=>{
        const f=e.currentTarget.files?.[0];
        e.currentTarget.value='';
        if(f)void verify(f);
      }}/></label>
    {error && <p role="alert">{error}</p>}
    <div aria-live="polite">
      {busy && <p>正在独立读回…</p>}
      {result && <>
        <p>{hints[result.code]??result.code}</p>
        <p>读回 {result.readback?.code??'未知'} {result.readback?.width && result.readback.width+' × '+result.readback.height}
          <br/>SHA-256 <code>{result.outputHash}</code></p>
        {result.measurements?.map(m=><p key={m.id}>{m.id} · {m.labelMatch!==undefined
          ? (m.labelMatch?'标签一致':'标签不符')+(m.plateApproved?'，字图已核准':'，字图待核准')
          : (m.sameOriginal?'原图一致':'原图不符')+'，'+m.pixels?.join(' × ')+' px，目标 '+m.minPpi+' ppi'}</p>)}
        <ol>{result.checks.map(c=><li key={c.id}>{c.id} {rules[c.id]} · {verdicts[c.verdict]??c.verdict}
          {c.reason!=='OK' && ' · '+c.reason}</li>)}</ol>
        <div className="kw-fold-card">
          <button type="button" className="kw-fold-toggle" aria-expanded={showRaw} onClick={()=>setShowRaw(v=>!v)}>修订绑定与证据编号</button>
          {showRaw && <pre style={{whiteSpace:'pre-wrap'}}>{JSON.stringify(result,null,2)}</pre>}
        </div>
      </>}
    </div>
    </div>}
  </section>;
}
