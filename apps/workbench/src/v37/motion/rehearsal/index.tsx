import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ApiClientError, WorkbenchApiClient } from '../../../lib/api-client.js';
import { hex, type Poster } from '../../studio/authoring/poster.js';
import { SynchronizedStage, type SyncRow } from '../SynchronizedStage.js';
import { performanceFor, type Approved } from './performance.js';

type Props = { api: WorkbenchApiClient; poster: Poster };
type Review = { ticket: string; digest: string; wavSha256: string };
type Run = Awaited<ReturnType<typeof performanceFor>>;
type Session = { controller: AbortController; ticket?: string };
const labels = ['标题起点', '标题终点', '日期起点', '日期终点'];
const hints: Record<string, string> = {
  STALE_BASE: '工程修订已变化，请重新读取。',
  INVALID_SPAN: '请按顺序填写两个不重叠的时间窗，终点不得超过音频时长。',
  DENIED: '授权已失效或核准码不匹配，请重新核对。',
  CAPABILITY_GAP: '本机缺少 MEDIA_PYTHON 或 PyAV 解码环境。',
  DECODE_FAILED: '无法解码，请检查 WAV 文件。',
  UNSUPPORTED_MEDIA: '请选择单声道或双声道 PCM WAV。',
  MEDIA_LIMIT: '请选择 1 MB 以内的 WAV。',
  RECHECK_REQUIRED: '核准已过期或存在未完成的修改，请重新读取。',
};

export function Rehearsal(props: Props) {
  const { doc, view } = props.poster;
  const ready = !view.pending.length && ['event.title', 'event.date'].every(key =>
    !doc.project.unresolved.includes(key) && doc.project.findings.some(f =>
      f.target === key && f.kind === 'confirmed' && f.decisionRef));
  const [open, setOpen] = useState(false);
  return <details
    onToggle={e => setOpen(e.currentTarget.open)}
    data-testid="kw37-rehearsal"
    className="poster-edit"
    style={{
      overflowWrap: 'anywhere',
      background: 'var(--kw-surface, #FFFFFF)',
      color: 'var(--kw-ink, #171513)',
      border: '1px solid var(--kw-border, #E2DFD7)',
      borderRadius: 'var(--kw-radius-md, 10px)',
      padding: '8px 12px',
    }}
  >
    <summary style={{ cursor: 'pointer', fontWeight: 600 }}>本机讲解演练 · 修订 {view.baseRev}</summary>
    {open && (ready ? <SessionPanel key={JSON.stringify(doc.project.identity)} {...props}/>
      : <p style={{ color: 'var(--kw-ink-muted, #5C564E)' }}>请先确认标题和日期，完成保存后再演练。</p>)}
  </details>;
}

function SessionPanel({ api, poster }: Props) {
  const { projectId, baseRev, title, date, pngHex, mark, booth } = poster.view;
  const [file, setFile] = useState<File>();
  const [license, setLicense] = useState('');
  const [times, setTimes] = useState(['0', '', '', '']);
  const [demo, setDemo] = useState(false);
  const [device, setDevice] = useState(navigator.userAgent);
  const [review, setReview] = useState<Review>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [run, setRun] = useState<Run>();
  const [rows, setRows] = useState<SyncRow[]>([]);
  const current = useRef<Session | undefined>(undefined);
  // Background checks must not supersede a concurrent C08 studioCommand.
  const monitor = useMemo(() => new WorkbenchApiClient(), []);
  function post<T>(op: object, client = api) {
    const body = { projectId, stage: { baseRev, op } };
    return client.studioCommand<T>(projectId, body);
  }
  function release() {
    const session = current.current;
    current.current = undefined;
    session?.controller.abort();
    if (session?.ticket) void post({ type: 'revoke', ticket: session.ticket }, monitor).catch(() => {});
  }
  function reset(message = '') {
    release();
    setReview(undefined);
    setRun(undefined);
    setCode('');
    setBusy(false);
    setError(message);
    setRows([]);
  }
  useLayoutEffect(() => {
    const leave = () => reset();
    window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('pagehide', leave); release(); };
  }, [monitor]);

  async function prepare() {
    if (busy || !file) return;
    const session: Session = current.current ?? { controller: new AbortController() };
    current.current = session;
    const { signal } = session.controller;
    setBusy(true);
    setError('');
    try {
      if (!file.size || file.size > 1_000_000) throw Error('MEDIA_LIMIT');
      if (times.some(t => !/^\d{1,7}$/.test(t))) throw Error('INVALID_SPAN');
      const ms = times.map(t => Number(t) * 1000);
      const bytes = await file.arrayBuffer();
      const wavSha256 = hex(await crypto.subtle.digest('SHA-256', bytes));
      const plan = { wavSha256, license: license.trim(), localDemo: demo, windows: [ms.slice(0, 2), ms.slice(2)] };
      if (signal.aborted) return;
      const result = review
        ? await post<Approved>({ type: 'approve', ticket: review.ticket, code: code.trim(), plan, wavHex: hex(bytes) })
        : await post<Review>({ type: 'preview', plan });
      if (signal.aborted) {
        void post({ type: 'revoke', ticket: result.ticket }, monitor).catch(() => {});
        return;
      }
      session.ticket = result.ticket;
      if (!('audio' in result)) { setReview(result); return; }
      const performance = await performanceFor(poster, result, signal);
      if (signal.aborted) return;
      const ticket = result.ticket;
      let timer = 0, watchdog = 0;
      signal.addEventListener('abort', () => { clearTimeout(timer); clearTimeout(watchdog); }, { once: true });
      async function check() {
        watchdog = window.setTimeout(() => reset('无法复核授权，演练已停止。'), 3000);
        try {
          const status = await post<{ active: boolean }>({ type: 'check', ticket }, monitor);
          if (!status.active) throw Error('DENIED');
          if (!signal.aborted) timer = window.setTimeout(check, 1000);
        } catch {
          if (!signal.aborted) reset('授权已撤回、修订已变化或服务不可达，演练已停止。');
        } finally { clearTimeout(watchdog); }
      }
      await check();
      if (!signal.aborted) { setReview(undefined); setCode(''); setFile(undefined); setRun(performance); }
    } catch (e) {
      const reason = e instanceof ApiClientError ? e.code : e instanceof Error ? e.message : 'INVALID_WIRE';
      if (!signal.aborted) reset(hints[reason] ?? '请重新核对讲解材料（' + reason + '）');
    } finally { if (!signal.aborted) setBusy(false); }
  }

  const image = useMemo(() => {
    if (!run || !pngHex) return '';
    let raw = '';
    for (let i = 0; i < pngHex.length; i += 2) raw += String.fromCharCode(parseInt(pngHex.slice(i, i + 2), 16));
    return 'data:image/png;base64,' + btoa(raw);
  }, [run, pngHex]);

  return <>
    <p>{title} · {date}</p>
    {!run && <>
      <fieldset disabled={busy || !!review}>
        <legend>手动对齐 · 毫秒</legend>
        <label>本机 WAV（PCM，≤ 1 MB）<input type="file" accept=".wav,audio/wav"
          onChange={e => setFile(e.target.files?.[0])}/></label>
        <label>配音本机使用许可依据<input maxLength={100} value={license}
          onChange={e => setLicense(e.target.value)}/></label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          {labels.map((label, i) => <label key={label}>{label}
            <input type="number" min={0} step={1} value={times[i]}
              onChange={e => setTimes(times.map((t, j) => j === i ? e.target.value : t))}/>
          </label>)}
        </div>
        <label>设备标识<input maxLength={200} value={device} onChange={e => setDevice(e.target.value)}/></label>
        <label><input type="checkbox" checked={demo} onChange={e => setDemo(e.target.checked)}/>
          申请小禾本地矢量演练（未使用正式模型或 SDK）</label>
        <p>默认有声静态稿。仅供本次本机演练，最长 10 分钟，音频和时间窗不写入工程。</p>
        {!review && <button type="button" disabled={!file || !license.trim() || !device.trim() || times.includes('')}
          onClick={() => void prepare()}>核对讲解授权</button>}
      </fieldset>
      {review && <>
        <p>请比对启动终端中的 STAGE 摘要和演练范围。</p>
        <p>WAV SHA-256 {review.wavSha256}</p>
        <code>{review.digest}</code>
        <label>讲解核准码<input type="password" autoComplete="off" value={code} disabled={busy}
          onChange={e => setCode(e.target.value)}/></label>
        <button type="button" disabled={busy || !code.trim()} onClick={() => void prepare()}>授权本次演练</button>
      </>}
    </>}
    {(run || review || busy) && <button type="button" onClick={() => reset()}>
      {run ? '撤回演练授权' : '取消核对'}</button>}
    {busy && <p role="status">正在核对本机讲解材料…</p>}
    {error && <p role="alert">{error}</p>}
    {run && <>
      <SynchronizedStage {...run} device={device} onSync={setRows}
        still={<img style={{ width: '100%' }} src={image} alt={title + ' · 产品静态稿'}/>}
        product={<strong>{mark} · {booth}</strong>}/>
      <details><summary>标记偏差 · 首次连续经过</summary>
        <p>{device} · 播放时钟与界面提交的差值</p>
        {rows.map(r => <p key={r.markerId}>{r.markerId === 'date' ? '日期' : '标题'} · {r.expectedUs / 1000} ms · {
          r.observed.deltaUs === null ? '未测' : r.observed.deltaUs / 1000 + ' ms · ' + r.rate + '× · ' + r.observed.status
        }</p>)}
      </details>
    </>}
  </>;
}
