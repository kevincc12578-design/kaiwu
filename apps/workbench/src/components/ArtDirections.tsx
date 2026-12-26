import { useRef, useState } from 'react';
import { SvgObject } from '../v37/studio/ObjectInspector';
import { SvgText } from '../v37/studio/TextInspector';
import { directions, type Brief, type DirectionContext, type DirectionProposal, type Directions } from '../v37/studio/directions';
import type { EvidenceHost } from '../v37/studio/evidence';

export interface ArtDirectionsProps {
  projectId:string;
  revision:number;
  resolveContext:(brief:Brief)=>Promise<DirectionContext>;
  onLocate:EvidenceHost['onLocate'];
  onPropose:(proposal:DirectionProposal)=>Promise<void>;
}

export function ArtDirections(props:ArtDirectionsProps) {
  return <Panel key={JSON.stringify([props.projectId,props.revision])} {...props}/>;
}

function Panel({projectId,revision,resolveContext,onLocate,onPropose}:ArtDirectionsProps) {
  const [brief,setBrief]=useState<Brief>({audience:'采购',medium:'展屏',title:''});
  const [preview,setPreview]=useState<Directions>();
  const [reason,setReason]=useState('');
  const [chosen,setChosen]=useState<number>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [sent,setSent]=useState(false);
  const panel=useRef<HTMLElement>(null);
  const pending=useRef(false);
  function reset(change:Partial<Brief>){
    setBrief({...brief,...change});
    setPreview(undefined);
    setChosen(undefined);
    setReason('');
    setError('');
    setSent(false);
  }
  async function run(submit:boolean){
    if(pending.current || sent) return;
    pending.current=true;
    setBusy(true);
    setError('');
    try{
      const ctx=await resolveContext(brief);
      if(ctx.access.scope.projectId!==projectId) throw Error('DENIED');
      if(ctx.access.scope.revision!==revision) throw Error('STALE_BASE');
      const next=await directions(ctx,brief);
      if(!panel.current) return;
      if(submit && preview && chosen!==undefined){
        await onPropose(next.select(chosen,reason,preview.pin));
        setSent(true);
      } else setPreview(next);
    } catch(e){
      setPreview(undefined);
      setChosen(undefined);
      setError(e instanceof Error?e.message:'RECHECK_REQUIRED');
    } finally {
      pending.current=false;
      setBusy(false);
    }
  }
  return <section
    ref={panel}
    aria-label="艺术指导"
    style={{
      overflowWrap:'anywhere',
      padding:14,
      background:'var(--kw-surface, #FFFFFF)',
      color:'var(--kw-ink, #171513)',
      border:'1px solid var(--kw-border, #E2DFD7)',
      borderRadius:'var(--kw-radius-md, 10px)',
      fontFamily:'var(--kw-font-sans, "Inter", "Noto Sans SC", system-ui, sans-serif)',
    }}
  >
    <h3 style={{margin:'0 0 10px',fontSize:14,fontWeight:600}}>艺术指导</h3>
    <fieldset
      disabled={busy}
      style={{
        minWidth:0,
        display:'flex',
        flexWrap:'wrap',
        gap:12,
        padding:10,
        border:'1px solid var(--kw-border, #E2DFD7)',
        borderRadius:'var(--kw-radius-sm, 6px)',
        background:'var(--kw-surface-elevated, #FAF9F6)',
      }}
    >
      <legend style={{fontSize:12,color:'var(--kw-ink-muted, #5C564E)',padding:'0 6px'}}>同一需求 · 三种构图</legend>
      <label>受众 <select value={brief.audience} onChange={e=>reset({audience:e.target.value as Brief['audience']})}>
        {['采购','工程师','公众'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>媒介 <select value={brief.medium} onChange={e=>reset({medium:e.target.value as Brief['medium']})}>
        {['展屏','方形社媒','竖版海报'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>主标题 <input maxLength={100} value={brief.title} onChange={e=>reset({title:e.target.value})}/></label>
      <button
        type="button"
        disabled={!brief.title.trim() || sent}
        onClick={()=>run(false)}
        style={{
          background:'var(--kw-accent, #C84B31)',
          color:'var(--kw-accent-ink, #FFFFFF)',
          border:'1px solid var(--kw-accent, #C84B31)',
          borderRadius:'var(--kw-radius-sm, 6px)',
          padding:'5px 12px',
          cursor:'pointer',
        }}
      >生成三版草图</button>
    </fieldset>
    {error && <p role="alert" style={{color:'var(--kw-state-blocked, #B42318)',background:'var(--kw-state-blocked-bg, rgba(180,35,24,0.12))',padding:'8px 10px',borderRadius:'var(--kw-radius-sm, 6px)',fontSize:12}}>无法生成或提交，请核对来源、授权、修订与排版。{error}</p>}
    {preview && <>
      <p style={{fontSize:12,color:'var(--kw-ink-muted, #5C564E)'}}>{preview.brand.name} · v{preview.brand.version}　标志 {preview.mark.assetId}　产品 {preview.photo.assetId} ·{' '}
        {preview.target} · {preview.parameter}　{preview.sources.map(source=>
          <button type="button" key={source.id} onClick={()=>onLocate(preview.target,{kind:'source',source,
            sha256:preview.sourceHashes.get(source.id)!})}>查看来源 {source.id}</button>)}</p>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,260px),1fr))',gap:12}}>
        {preview.choices.map(({board,layers,payloads,name,description},i)=>
          <button key={board.id} type="button" disabled={busy||sent} aria-pressed={chosen===i}
            onClick={()=>{setChosen(i);setReason('')}}
            style={{
              background:chosen===i?'var(--kw-accent-soft, rgba(200,75,49,0.10))':'var(--kw-surface-elevated, #FAF9F6)',
              color:'var(--kw-ink, #171513)',
              textAlign:'left',
              whiteSpace:'normal',
              padding:10,
              border:chosen===i?'2px solid var(--kw-accent, #C84B31)':'1px solid var(--kw-border, #E2DFD7)',
              borderRadius:'var(--kw-radius-md, 10px)',
              cursor:'pointer',
            }}>
            <svg aria-label={name} width="100%" viewBox={`0 0 ${board.width} ${board.height}`}>
              {layers.map(l=>{
                const value=payloads.get(l.payloadRef)!;
                return <g key={l.id} transform={`matrix(${l.matrix.join(' ')})`}>
                  {'format' in value?<SvgText payload={value}/>:<SvgObject payload={value}
                    original={l.assetIds[0]===preview.mark.assetId?preview.mark:preview.photo}/>}
                </g>;
              })}
            </svg>
            <h3 style={{margin:'8px 0 4px',fontSize:13}}>{chosen===i?'已选 · ':''}{name}</h3>
            <span style={{fontSize:12,color:'var(--kw-ink-muted, #5C564E)'}}>{description}</span>
          </button>)}
      </div>
      {chosen!==undefined && <p style={{display:'flex',flexWrap:'wrap',gap:10,alignItems:'flex-end',marginTop:12}}><label style={{display:'grid',gap:4,fontSize:12}}>选版理由 <textarea disabled={busy||sent} maxLength={500} value={reason}
        style={{width:'min(100%,420px)',boxSizing:'border-box',background:'var(--kw-surface-elevated, #FAF9F6)',color:'var(--kw-ink, #171513)',border:'1px solid var(--kw-border, #E2DFD7)',borderRadius:'var(--kw-radius-sm, 6px)',padding:6}} onChange={e=>setReason(e.target.value)}/></label>
        <button type="button" disabled={busy||sent||!reason.trim()} onClick={()=>run(true)}
          style={{background:'var(--kw-accent, #C84B31)',color:'var(--kw-accent-ink, #FFFFFF)',border:'1px solid var(--kw-accent, #C84B31)',borderRadius:'var(--kw-radius-sm, 6px)',padding:'6px 14px',cursor:'pointer'}}>提交重构提案</button></p>}
    </>}
    <div role="status" style={{marginTop:10,fontSize:12,color:'var(--kw-ink-muted, #5C564E)'}}>{busy?'正在核对原件与参数…':sent?'提案已提交，等待项目审阅。':'本地构图，保留原始拆层板。'}</div>
  </section>;
}
