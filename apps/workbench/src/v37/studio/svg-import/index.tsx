import { useState } from 'react';
import { sha256Hex, type v37 } from '@kaiwu/core-contracts';
import { importSvg, importD01, type ImportNote, type ImportTarget, type LayerCandidate } from
  '@kaiwu/graphic-engine/import-svg';

export * from '@kaiwu/graphic-engine/import-svg';

export interface SvgImportProps {
  identity:v37.Identity;
  /** Resolve the current snapshot and independent grant for the exact bytes. */
  resolveTarget:(identity:v37.Identity,kind:'svg'|'d01',sha256:string)=>Promise<ImportTarget>;
  /** Present a proposal. The project service must recheck, authorize and commit separately. */
  onPropose:(candidate:LayerCandidate)=>Promise<void>;
}

const messages:Record<string,string>={
  UNSAFE_SVG:'文件含脚本、外部引用或不安全的样式，请移除后重试。',
  MISSING_FONT:'请先加载可用的授权字体。',
  DENIED:'未获得此文件的本地使用许可。',
  RECONCILE:'请先通过项目服务核对作业和费用，不能作为本地拆层导入。',
  STALE_BASE:'工程已更新，请重新读取。',
  UNSUPPORTED_PROJECT:'此工程使用专用海报格式，请在标准图形工程中导入。',
  ASSET_MISMATCH:'原件或图层摘要不匹配，请检查交接文件。',
};

export function SvgImport(props:SvgImportProps) {
  return <ImportForm key={JSON.stringify(props.identity)} {...props}/>;
}

function Notes({notes}:{notes:ImportNote[]}) {
  return <ul style={{maxHeight:'12rem',overflow:'auto',overflowWrap:'anywhere'}}>
    {notes.map(({layerId,reason,readOnly},index)=>
      <li key={index}>{layerId} {readOnly?'只读 · ':''}{reason}</li>)}
  </ul>;
}

/** Informational only. Package metadata cannot grant a license or unlock a layer. */
export function SvgImportNotes({input,boardId}:{input:ImportTarget['input'];boardId:string}) {
  const [open,setOpen]=useState(false);
  const extension=input.extension as Record<string,unknown>|undefined;
  const record=extension?.['kw37.import.'+boardId] as
    {version?:unknown;boardId?:unknown;notes?:unknown}|undefined;
  if(!record) return null;
  const ids=new Set(input.doc.project.boards.find(b=>b.id===boardId)?.layerIds);
  if(record.version!==1 || record.boardId!==boardId || !Array.isArray(record.notes) ||
    record.notes.length>16384 || !record.notes.every(n=>n && ids.has(n.layerId) &&
      typeof n.readOnly==='boolean' && typeof n.reason==='string'))
    return <p role="alert">导入记录与当前画板不匹配，请复核原件。</p>;
  return record.notes.length ? <section className="kw-fold-card">
    <button type="button" className="kw-fold-toggle" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>导入时的字体与图层提示</button>
    {open && <div className="kw-fold-body"><Notes notes={record.notes}/></div>}
  </section> : null;
}

function ImportForm({identity,resolveTarget,onPropose}:SvgImportProps) {
  const [candidate,setCandidate]=useState<LayerCandidate>();
  const [error,setError]=useState('');
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  async function run(action:()=>Promise<void>) {
    setBusy(true);
    setCandidate(undefined);
    setError('');
    setStatus('');
    try { await action(); }
    catch(e) {
      const code=e instanceof Error ? e.message : '';
      setError(Object.hasOwn(messages,code) ? messages[code]! : '导入未确认，请核对文件和工程状态。'+code);
    } finally { setBusy(false); }
  }
  async function select(files:File[]) {
    const kind=files.length===1 && /\.svg$/i.test(files[0]!.name) ? 'svg' : 'd01';
    const file=kind==='svg' ? files[0] : files.find(f=>f.name==='layers.json');
    if(!file || file.size>(kind==='svg'?12:1)*1024*1024) throw Error('INVALID_FILE');
    const bytes=new Uint8Array(await file.arrayBuffer());
    const target=await resolveTarget(identity,kind,sha256Hex(bytes));
    const base=target.input.doc.project.identity;
    if(base.projectId!==identity.projectId || base.revision!==identity.revision ||
       base.inputRoot!==identity.inputRoot) throw Error('STALE_BASE');
    if(kind==='svg') return setCandidate(await importSvg(bytes,target));
    const planes=new Map<string,Uint8Array>();
    let budget=128<<20;
    for(const f of files){
      if(f===file) continue;
      if(!/^\d{3}\.png$/.test(f.name) || planes.has(f.name) || f.size>50<<20 ||
        (budget-=f.size)<0 || planes.size>=64) throw Error('INVALID_FILE');
      planes.set(f.name,new Uint8Array(await f.arrayBuffer()));
    }
    setCandidate(await importD01(bytes,planes,target));
  }
  return <section aria-label="分层导入" style={{overflowWrap:'anywhere'}}>
    <label>选择 SVG 或拆层清单与编号 PNG
      <input type="file" multiple accept=".svg,.json,.png" disabled={busy} style={{maxWidth:'100%'}}
        onChange={event=>{
          const files=Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value='';
          if(files.length) void run(()=>select(files));
        }}/>
    </label>
    {error && <p role="alert">{error}</p>}
    <div role="status">{busy?'正在核对…':status}</div>
    {candidate && <>
      <p>新画板 {candidate.boardId} · {candidate.input.doc.project.boards.at(-1)?.layerIds.length} 层，尚未写入</p>
      <Notes notes={candidate.notes}/>
      <button type="button" onClick={()=>void run(async()=>{
        await onPropose(candidate);
        setStatus('已交给工程审核，请核对提交结果。');
      })}>提交导入提案</button>
      <button type="button" onClick={()=>setCandidate(undefined)}>放弃候选</button>
    </>}
  </section>;
}
