import { useRef, useState, type ReactNode } from 'react';
import { inspectVariants, submitVariant, type VariantAction, type VariantChange,
  type VariantHost, type VariantState } from '../v37/studio/variants/index.js';
import '../v37/studio/variants/board.css';

export interface VariantBoardProps extends VariantHost {
  state:VariantState;
  renderBoard:(boardId:string)=>ReactNode;
}

const reason=(e:unknown)=>e instanceof Error ? e.message : '无法读取联动画板';

export function VariantBoard(props:VariantBoardProps) {
  const {workspace,state:{links}}=props;
  try {
    const view=inspectVariants(props.state);
    return <Panel key={JSON.stringify([workspace,links.projectId,links.fieldId,links.brand])} {...props} view={view}/>;
  } catch (error) {
    return <p role="alert">{reason(error)}</p>;
  }
}

function Panel({state,view,renderBoard,...host}:VariantBoardProps & {view:ReturnType<typeof inspectVariants>}) {
  const [last,setLast]=useState<VariantChange>();
  const [busy,setBusy]=useState(false);
  const pending=useRef(false);
  const [error,setError]=useState('');
  const [draft,setDraft]=useState<{id:string;value:string;stamp:string}>();
  const [preview,setPreview]=useState<{stamp:string;action:Extract<VariantAction,{type:'restore'}>}>();
  const {master,rows,stamp}=view;
  const conflict=rows.some(r=>r.conflict);
  const stale=draft && draft.stamp!==stamp;
  async function send(action?:VariantAction) {
    if (pending.current || (!action && !last)) return;
    if (draft && (stale || action?.type!=='write' || action.id!==draft.id)) return;
    pending.current=true;
    setBusy(true);
    setError('');
    try {
      const result=await submitVariant(host,state,action ? {action,stamp} : {undo:last!.undo});
      setLast(action ? result : undefined);
      setDraft(undefined);
      setPreview(undefined);
    } catch (e) {
      setError(reason(e));
    } finally {
      pending.current=false;
      setBusy(false);
    }
  }
  return <section
    className="kw-variants"
    aria-label="联动画板"
    aria-busy={busy}
    style={{
      color: 'var(--kw-ink, #171513)',
      background: 'var(--kw-surface, #FFFFFF)',
      border: '1px solid var(--kw-border, #E2DFD7)',
      borderRadius: 'var(--kw-radius-md, 10px)',
      padding: 12,
      fontFamily: 'var(--kw-font-sans, "Inter", "Noto Sans SC", system-ui, sans-serif)',
    }}
  >
    <header><strong>{state.links.fieldId} · 联动画板</strong>
      <span style={{ color: 'var(--kw-ink-muted, #5C564E)' }}>{state.links.brand.id} v{state.links.brand.version}</span>
      <button disabled={busy || !last || !!draft} onClick={()=>send()} type="button">撤销上一步</button>
    </header>
    {error && <p role="alert" style={{ color: 'var(--kw-state-blocked, #B42318)' }}>未提交 · {error}</p>}
    {draft && <div style={{
      padding: '6px 10px',
      borderRadius: 'var(--kw-radius-sm, 6px)',
      background: 'var(--kw-state-unknown-bg, rgba(154, 91, 6, 0.12))',
      color: 'var(--kw-state-unknown, #9A5B06)',
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      flexWrap: 'wrap',
    }}>
      {stale ? <span role="alert">工程已变化，请复制保留未提交的内容后重新编辑。{draft.value}</span>
        : <span>请先保存 {draft.id} 的修改。</span>}
      <button type="button" disabled={busy} onClick={()=>setDraft(undefined)}>放弃输入</button>
    </div>}
    <div className="kw-variant-grid" key={stamp}>
      {rows.map(({id,board,value,linked,locked,conflict:drift})=>{
        const primary=id===master.id;
        const review=preview?.stamp===stamp && preview.action.id===id ? preview.action : undefined;
        return <fieldset
          key={id}
          disabled={busy || locked || stale || (!!draft && draft.id!==id)}
          data-variant={id}
          data-lock-guard={locked ? 'true' : undefined}
          style={{
            background: locked
              ? 'var(--kw-lock-bg, rgba(154, 91, 6, 0.08))'
              : 'var(--kw-surface-elevated, #FAF9F6)',
            borderColor: locked
              ? 'var(--kw-lock-border, rgba(138, 90, 10, 0.36))'
              : drift
                ? 'var(--kw-state-blocked, #B42318)'
                : 'var(--kw-border, #E2DFD7)',
            borderRadius: 'var(--kw-radius-sm, 6px)',
          }}
        >
          <legend style={{ color: locked ? 'var(--kw-lock-ink, #8A5A0A)' : 'var(--kw-ink, #171513)' }}>
            {board.id} · {primary?'母稿':drift?'内容冲突':linked?'已绑定':'独立'}{locked?' · 已锁定或隐藏':''}
          </legend>
          {renderBoard(board.id)}
          <small style={{ color: 'var(--kw-ink-muted, #5C564E)' }}>{board.width} × {board.height} {board.unit} · {id}</small>
          {primary || !linked ? <form onSubmit={e=>{
            e.preventDefault();
            const next=new FormData(e.currentTarget).get('value');
            if (typeof next==='string') void send({type:'write',id,value:next});
          }}>
            <input aria-label={board.id+' 内容'} name="value" value={draft?.id===id ? draft.value : value}
              disabled={primary && conflict} maxLength={10000} required onChange={e=>{
                setPreview(undefined);
                setDraft(e.target.value===value ? undefined : {id,value:e.target.value,stamp});
              }}/>
            <button disabled={primary && conflict}>{primary?'同步到已绑定画板':'保存本版'}</button>
          </form> : <output>{value}</output>}
          {drift && <p role="alert" style={{ color: 'var(--kw-state-blocked, #B42318)' }}>与母稿不一致，取消绑定可保留本版。</p>}
          {!primary && linked && <button type="button" onClick={()=>send({type:'detach',id})}>取消绑定</button>}
          {!primary && (!linked || drift) && (review ?
            <div role="group" aria-label="覆盖预览" style={{
              background: 'var(--kw-surface, #FFFFFF)',
              border: '1px solid var(--kw-border-strong, #CFCAC0)',
              borderRadius: 'var(--kw-radius-sm, 6px)',
              padding: 8,
            }}>
              <p>将覆盖本版 <del>{review.before}</del> → <ins>{review.after}</ins></p>
              <button type="button" onClick={()=>send(review)}>确认覆盖并绑定</button>
              <button type="button" onClick={()=>setPreview(undefined)}>取消</button>
            </div> :
            <button type="button" disabled={!!draft} onClick={()=>setPreview({stamp,action:{type:'restore',id,before:value,after:master.value}})}>恢复绑定</button>)}
        </fieldset>;
      })}
    </div>
  </section>;
}
