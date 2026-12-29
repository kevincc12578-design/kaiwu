import React, { useId, useRef, useState } from 'react';
import { Check, PencilLine } from 'lucide-react';
import { Heading, Tabs, WorkSurface, money, useSetting, type WorkProps } from '../../shared/WorkSurface.js';

export interface DealDraft { name: string; company: string; amount: number; currency: string; stage: string; notes?: string }
export interface MoDealEditorProps extends WorkProps {
  initialDeal?: Partial<DealDraft>;
  defaultStage?: string;
  currency?: string;
  showNotes?: boolean;
  stages?: readonly string[];
  onSave?: (record: DealDraft) => void | Promise<void>;
  onCancel?: () => void;
}
const stagesDemo = ['意向','确认','提案','谈判','赢单'];
const styles = `
.kw-piece .mo-form {display:grid;gap:16px}
.kw-piece .mo-fields {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:14px}
.kw-piece .mo-form label {display:grid;gap:6px;font-size:13.5px}
.kw-piece .mo-form textarea {resize:vertical}
.kw-piece .mo-form [aria-invalid=true]{border-color:var(--kw-fail,#bb3535)}
.kw-piece .mo-error{color:var(--kw-fail,#bb3535);font-size:12px}
.kw-piece .mo-form .wp-tabs {width:fit-content}
`;
export function MoDealEditor({ title = '新建商机', initialDeal, defaultStage = '意向',
  currency = initialDeal?.currency ?? 'USD', showNotes = true, stages = stagesDemo, onSave, onCancel, ...host }: MoDealEditorProps) {
  const [name, setName] = useState(initialDeal?.name ?? '');
  const [company, setCompany] = useState(initialDeal?.company ?? '');
  const [amount, setAmount] = useState(initialDeal?.amount?.toString() ?? '');
  const [notes, setNotes] = useState(initialDeal?.notes ?? '');
  const [choice, setChoice] = useSetting(initialDeal?.stage ?? defaultStage);
  const stage = stages.includes(choice) ? choice : (stages[0] ?? '');
  const [attempt, setAttempt] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<DealDraft | null>(null);
  const [error, setError] = useState('');
  const inFlight = useRef(false);
  const uid = useId();
  const invalid = !Number.isFinite(Number(amount)) || Number(amount) <= 0;
  function reset() {
    setName(initialDeal?.name ?? ''); setCompany(initialDeal?.company ?? '');
    setAmount(initialDeal?.amount?.toString() ?? ''); setNotes(initialDeal?.notes ?? '');
    setChoice(initialDeal?.stage ?? defaultStage); setSaved(null); setAttempt(false); setError(''); onCancel?.();
  }
  return <WorkSurface {...host} title={title} kind="mo-deal-editor" width={580} styles={styles}>
    <Heading title={title}><PencilLine size={18} /></Heading>
    {saved ? <div className="wp-list" role="status">
      <b className="wp-value">{money(saved.amount, saved.currency)}</b>
      <span>{saved.name} · {saved.company} · {saved.stage}</span>
      <div className="wp-row"><span className="wp-inline"><Check size={16} />{onSave ? '已保存' : '已生成本次预览'}</span>
        <button type="button" className="wp-action" onClick={() => setSaved(null)}>继续编辑</button></div>
    </div> :
    <form className="mo-form" noValidate onSubmit={async event => {
      event.preventDefault();
      if (inFlight.current) return;
      setAttempt(true); setError('');
      if (!name.trim() || !company.trim() || invalid || !stage) {
        const form = event.currentTarget;
        requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid=true]')?.focus());
        return;
      }
      const record: DealDraft = { name: name.trim(), company: company.trim(), amount: Number(amount), stage,
        currency, ...(notes.trim() ? { notes: notes.trim() } : {}) };
      inFlight.current = true; setSaving(true);
      try { await onSave?.(record); setSaved(record); }
      catch { setError('商机未保存，输入已保留，请重试。'); }
      finally { inFlight.current = false; setSaving(false); }
    }}>
      <label>商机名称<input required disabled={saving} value={name} placeholder="例如，门店年度续约"
        onChange={e => setName(e.currentTarget.value)} aria-invalid={attempt && !name.trim()} aria-describedby={uid+'-name'} />
        <span id={uid+'-name'} className="mo-error" hidden={!attempt || !!name.trim()}>请输入商机名称</span></label>
      <div className="mo-fields">
        <label>客户<input required disabled={saving} value={company} onChange={e => setCompany(e.currentTarget.value)}
          aria-invalid={attempt && !company.trim()} aria-describedby={uid+'-client'} />
          <span id={uid+'-client'} className="mo-error" hidden={!attempt || !!company.trim()}>请输入客户名称</span></label>
        <label>金额（{currency}）<input type="number" inputMode="decimal" min="0.01" step="0.01" required
          disabled={saving} value={amount} onChange={e => setAmount(e.currentTarget.value)}
          aria-invalid={attempt && invalid} aria-describedby={uid+'-amount'} />
          <span id={uid+'-amount'} className="mo-error" hidden={!attempt || !invalid}>金额须大于零</span></label>
      </div>
      <div className="wp-list"><span>销售阶段</span>
        {stages.length ? <Tabs label="销售阶段" choices={stages} value={stage} onChange={setChoice} /> :
          <span className="mo-error" role="alert">没有可用销售阶段</span>}
      </div>
      {showNotes && <label>备注（可选）<textarea rows={2} disabled={saving} value={notes} onChange={e => setNotes(e.currentTarget.value)} /></label>}
      {error && <span className="mo-error" role="alert">{error}</span>}
      <div className="wp-row">
        <button type="button" className="wp-action" disabled={saving} onClick={reset}>{onCancel ? '取消' : '重置'}</button>
        <button type="submit" className="wp-action wp-primary" disabled={saving || !stage}>{saving ? '保存中…' : onSave ? '保存商机' : '预览商机'}</button>
      </div>
    </form>}
  </WorkSurface>;
}
