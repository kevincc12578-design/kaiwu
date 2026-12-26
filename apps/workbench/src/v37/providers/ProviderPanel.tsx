import { useEffect, useMemo, useRef, useState } from 'react';
import { AssetTray } from '../../components/AssetTray.js';
import { ApiClientError } from '../../lib/api-client.js';
import { useOptionalShellHost } from '../../lib/pending-changeset.js';
import { connect, type Props } from './client.js';
import './providers.css';

type Terms = {
  maxCost: number;
  budgetLimit: number;
  retentionUntil: string;
  delivery: {
    kind: string;
    spanUs?: number[];
    quantity?: number;
    clipHash?: string;
    sourceHash?: string;
  };
};
type Status = {
  media: boolean;
  image: boolean;
  decoder: boolean;
  events: {
    approval: string;
    at: string;
    revoked?: boolean;
    model: string;
    requestId: string;
    baseRev: number;
    terms: Terms;
  }[];
};
type Review = {
  ticket: string | null;
  terms: Terms;
  model: string;
  grantHash: string;
  accountRef: string;
  budgetRef: string;
};
type Receipt = {
  requestId: string;
  model: string;
  state: string;
  charge: string;
  outputs: string[];
};

const hints: Record<string, string> = {
  DENIED: '请核对项目权限、授权范围及核准码。',
  CAPABILITY_GAP: '未配置受支持的 SKU、账号或本机解码器。',
  NEED_EVIDENCE: '未找到回执、报价或可信供给记录。',
  BUDGET_REQUIRED: '请核对可信报价、单次上限和项目余额。',
  RECONCILE: '费用或结果待核对，请先查回执，勿重复提交。',
  INVALID_SPAN: '请核对起止时间和原片时长。',
  STALE_BASE: '修订已变化，请重新读取工程。',
  ID_REUSE: '请求号已绑定其他内容，请先核对历史。',
  MEDIA_LIMIT: '文件上限 64 MiB。请缩短片段或降低分辨率。',
  RECHECK_REQUIRED: '请重新读取并核对原件、授权或入库结果。',
  INVALID_WIRE: '请检查素材、提示词、金额及时间。',
};

export function ProviderPanel(props: Props) {
  return (
    <section className="kw-providers" aria-label="本机素材与外发授权">
      <Panel key={JSON.stringify([props.projectId, props.baseRev])} {...props} />
    </section>
  );
}

function Panel({ api, projectId, baseRev }: Props) {
  const shellHost = useOptionalShellHost();
  const client = useMemo(() => connect({ api, projectId, baseRev }), [api, projectId, baseRev]);
  const [status, setStatus] = useState<Status>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [image, setImage] = useState(false);
  const [file, setFile] = useState<File>();
  const [url, setUrl] = useState('');
  const [licensed, setLicensed] = useState(false);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(1000);
  const [audio, setAudio] = useState(true);
  const [field, setField] = useState('event.date');
  const [aspect, setAspect] = useState('16:9');
  const [prompt, setPrompt] = useState('');
  const [maxCost, setMax] = useState(1);
  const [budgetLimit, setLimit] = useState(1);
  const [hours, setHours] = useState(24);
  const [review, setReview] = useState<Review & { plan: Record<string, unknown>; approval?: string }>();
  const [code, setCode] = useState('');
  const [requestId, setRequest] = useState('');
  const [receipt, setReceipt] = useState<Receipt>();
  const [showSummary, setShowSummary] = useState(false);
  const [openTerms, setOpenTerms] = useState<Record<string, boolean>>({});
  const [pendingInlineSend, setPendingInlineSend] = useState(false);
  const params = useRef({ prompt, aspect });
  params.current = { prompt, aspect };
  const tray = useMemo(() => client.tray(() => params.current), [client]);
  const player = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!file) {
      setUrl('');
      return;
    }
    const src = URL.createObjectURL(file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      await fn();
    } catch (e) {
      const key = e instanceof ApiClientError ? e.code : e instanceof Error ? e.message : '';
      setMessage((hints[key] ?? '状态未确认，请刷新记录后核对。') + ' ' + key);
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    setStatus(await client.call<Status>({ type: 'status' }));
  }
  useEffect(() => {
    void run(refresh);
  }, [client]);

  function reset() {
    setReview(undefined);
    setCode('');
    setShowSummary(false);
    setPendingInlineSend(false);
  }
  async function prepare() {
    reset();
    const mime = file?.name.toLowerCase().endsWith('.wav') ? 'audio/wav' : file?.type;
    if ((file && (!licensed || !mime)) || (!image && !file)) throw Error('INVALID_WIRE');
    const asset = file && mime ? await client.upload(file, mime) : undefined;
    const nextRequestId = crypto.randomUUID();
    setRequest(nextRequestId);
    setReceipt(undefined);
    const task = image
      ? { sku: 'gflow/nano3', params: { prompt, aspect }, reference: asset?.id }
      : {
          sku: 'openai/gpt-6.3-astra',
          assetId: asset?.id,
          spanUs: [start * 1000, end * 1000],
          audio,
          field,
        };
    const plan = {
      requestId: nextRequestId,
      task,
      maxCost,
      budgetLimit,
      retentionUntil: new Date(Date.now() + hours * 3600000).toISOString(),
    };
    const result = await client.call<Review>({ type: 'review', plan });
    setReview({ ...result, plan });
  }
  async function revoke(approval?: string) {
    reset();
    await client.call({ type: 'revoke', approval });
    await refresh();
  }
  async function query(type: string, catalog = false) {
    setReceipt(undefined);
    setReceipt(
      await client.call<Receipt>({ type, requestId, params: catalog ? params.current : undefined }),
    );
  }

  async function executeGrant() {
    if (!review?.ticket) return;
    let grantCode = code.trim();
    if (!grantCode && shellHost) {
      const input = await shellHost.requestApproval({
        kind: 'grant',
        title: `外发授权核准 · ${review.model}`,
        projectId,
        baseRev,
        summary: `将授权向 ${review.model} 发送请求（单次上限 ${review.terms.maxCost} / 总额 ${review.terms.budgetLimit}，保留至 ${review.terms.retentionUntil}）。`,
        digest: review.grantHash || review.ticket,
        codeLabel: '终端核准码',
        codeHint: `对照控制台 GRANT ${review.ticket}，输入一次性外发核准码。`,
        confirmLabel: '确认写入',
        extraDetail: JSON.stringify(review, null, 2),
      });
      if (!input) return;
      grantCode = input;
    }
    if (!grantCode) return;
    const r = await client.call<{ approval: string }>({
      type: 'grant',
      plan: review.plan,
      ticket: review.ticket,
      code: grantCode,
    });
    setReview({ ...review, ...r });
    setCode('');
    await refresh();
  }

  async function executeSend() {
    if (!review?.approval) return;
    if (shellHost) {
      const ok = await shellHost.requestApproval({
        kind: 'grant',
        requireCode: false,
        title: `确认外发至 ${review.model}？`,
        projectId,
        baseRev,
        summary: `确认向 ${review.model} 发送核准内容并承担额度内的费用？（单次上限 ${review.terms.maxCost} / 总额 ${review.terms.budgetLimit}）`,
        digest: review.grantHash,
        confirmLabel: '确认外发',
        cancelLabel: '取消',
      });
      if (!ok) return;
    } else if (!pendingInlineSend) {
      setPendingInlineSend(true);
      return;
    }
    const plan = review.plan;
    const approval = review.approval;
    reset();
    setReceipt(undefined);
    setRequest(String(plan.requestId));
    setReceipt(await client.call<Receipt>({ type: 'send', plan, approval }));
  }

  const revoked = new Set(status?.events.filter((e) => e.revoked).map((e) => e.approval));
  const delivery = review?.terms.delivery;
  const active = status?.events.filter((e) => !e.revoked && !revoked.has(e.approval)) ?? [];

  return (
    <>
      <p>
        {projectId} · 修订 {baseRev} · {active.length} 条未撤销授权。授权只适用于核对过的请求，入库不会改动画板。
      </p>
      <fieldset disabled={busy}>
        <button type="button" onClick={() => void run(refresh)}>
          刷新记录
        </button>
        <button type="button" onClick={() => void run(() => revoke())}>
          撤销全部外发授权
        </button>
        <div className="kw-provider-grid">
          <section onChange={reset}>
            <h3>1　选择本机素材</h3>
            <label>
              服务
              <select
                value={image ? 'image' : 'media'}
                onChange={(e) => {
                  setImage(e.target.value === 'image');
                  setFile(undefined);
                  setLicensed(false);
                  setAudio(true);
                }}
              >
                <option value="media">OpenAI · GPT-6.3 Astra 视听</option>
                <option value="image">本机 gflow · nano3 单图</option>
              </select>
            </label>
            {status && !(image ? status.image : status.media) && (
              <p>此工程仅可本机核对，缺少对应外发权限。</p>
            )}
            {!image && status && !status.decoder && <p>缺少本机 MEDIA_PYTHON 解码环境。</p>}
            <label>
              {image ? '参考 PNG（可选）' : 'MP4、WAV 或 MP3'} · 最多 64 MiB
              <input
                key={String(image)}
                type="file"
                accept={image ? 'image/png' : '.wav,.mp3,.mp4'}
                onChange={(e) => {
                  setFile(e.target.files?.[0]);
                  setLicensed(false);
                  setAudio(true);
                }}
              />
            </label>
            {file &&
              url &&
              (image ? (
                <img src={url} alt="本机参考图" />
              ) : (
                <video
                  className={file.type.startsWith('audio/') ? 'audio-preview' : ''}
                  ref={player}
                  src={url}
                  controls
                  preload="metadata"
                  onTimeUpdate={(e) => {
                    if (e.currentTarget.currentTime * 1000 >= end) e.currentTarget.pause();
                  }}
                />
              ))}
            {file && (
              <label>
                <input
                  type="checkbox"
                  checked={licensed}
                  onChange={(e) => setLicensed(e.target.checked)}
                />
                有权将原件保存在本机工程台账，核准前不会发给供应商
              </label>
            )}
            {image ? (
              <>
                <label>
                  提示词
                  <input value={prompt} onChange={(e) => setPrompt(e.target.value)} />
                </label>
                <label>
                  比例
                  <select value={aspect} onChange={(e) => setAspect(e.target.value)}>
                    {['16:9', '9:16', '1:1', '4:3', '3:4'].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <>
                <label>
                  核对字段
                  <select value={field} onChange={(e) => setField(e.target.value)}>
                    <option value="event.date">日期</option>
                    <option value="event.title">标题</option>
                  </select>
                </label>
                <label>
                  开始（毫秒）
                  <input type="number" min="0" value={start} onChange={(e) => setStart(+e.target.value)} />
                </label>
                <label>
                  结束（毫秒）
                  <input type="number" min="1" value={end} onChange={(e) => setEnd(+e.target.value)} />
                </label>
                {file?.type === 'video/mp4' && (
                  <label>
                    <input
                      type="checkbox"
                      checked={audio}
                      onChange={(e) => setAudio(e.target.checked)}
                    />
                    包含音轨 · 视频最多三轮
                  </label>
                )}
                <button
                  type="button"
                  disabled={!file || start >= end}
                  onClick={() => {
                    const v = player.current;
                    if (v) {
                      v.currentTime = start / 1000;
                      v.muted = !audio;
                      void v.play();
                    }
                  }}
                >
                  从原片试看区间
                </button>
              </>
            )}
          </section>

          <section>
            <h3>2　范围与预算</h3>
            <div onChange={reset}>
              <label>
                单次上限（计费单位）
                <input
                  type="number"
                  min="1"
                  value={maxCost}
                  onChange={(e) => setMax(+e.target.value)}
                />
              </label>
              <label>
                项目 studio 总额（首笔授权后固定）
                <input
                  type="number"
                  min="1"
                  value={budgetLimit}
                  onChange={(e) => setLimit(+e.target.value)}
                />
              </label>
              <label>
                允许保留小时数
                <input
                  type="number"
                  min="1"
                  value={hours}
                  onChange={(e) => setHours(+e.target.value)}
                />
              </label>
            </div>
            <button
              className="provider-primary"
              type="button"
              disabled={(!!file && !licensed) || (!image && !file) || hours <= 0}
              onClick={() => void run(prepare)}
            >
              本机核对范围
            </button>
            {review && delivery && (
              <>
                <p>
                  {review.model} · {review.accountRef} · {delivery.kind} · 数量{' '}
                  {delivery.quantity ?? 1}
                </p>
                {delivery.spanUs && <p>实际切片 {delivery.spanUs.join(' – ')} 微秒</p>}
                <p>
                  保留至 {review.terms.retentionUntil} · 单次 {review.terms.maxCost} / 总额{' '}
                  {review.terms.budgetLimit}
                </p>
                <div className="kw-fold-card">
                  <button
                    type="button"
                    className="kw-fold-toggle"
                    aria-expanded={showSummary}
                    onClick={() => setShowSummary((v) => !v)}
                  >
                    核对摘要
                  </button>
                  {showSummary && <pre>{JSON.stringify(review, null, 2)}</pre>}
                </div>
                {review.ticket && !review.approval && (
                  <>
                    <label>
                      对照控制台 GRANT {review.ticket}，输入核准码
                      <input
                        autoComplete="off"
                        value={code}
                        onChange={(e) => setCode(e.target.value.trim())}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={!code && !shellHost}
                      onClick={() => void run(executeGrant)}
                    >
                      授权此请求
                    </button>
                  </>
                )}
                {review.approval && !revoked.has(review.approval) && (
                  <>
                    <button
                      type="button"
                      className="provider-primary"
                      onClick={() => void run(executeSend)}
                    >
                      {pendingInlineSend ? '再次点击确认外发（计费）' : '确认外发（可能计费）'}
                    </button>
                    {pendingInlineSend && (
                      <button type="button" onClick={() => setPendingInlineSend(false)}>
                        取消外发
                      </button>
                    )}
                  </>
                )}
              </>
            )}
          </section>

          <section>
            <h3>3　回执与对账</h3>
            <label>
              请求号
              <input
                value={requestId}
                onChange={(e) => {
                  setRequest(e.target.value);
                  setReceipt(undefined);
                }}
              />
            </label>
            <button type="button" disabled={!requestId} onClick={() => void run(() => query('receipt'))}>
              查回执
            </button>
            <button
              type="button"
              disabled={!requestId}
              onClick={() => void run(() => query('reconcile'))}
            >
              核对账单
            </button>
            {image && (
              <button
                type="button"
                disabled={!requestId || !prompt}
                onClick={() => void run(() => query('reconcile', true))}
              >
                核对 gflow 本机目录
              </button>
            )}
            {receipt && (
              <>
                <p>
                  {receipt.state} ·{' '}
                  {receipt.charge === 'UNKNOWN' ? '费用未知，请勿重发' : receipt.charge}
                </p>
                <pre>{JSON.stringify(receipt, null, 2)}</pre>
                {receipt.model === 'nano3' && (
                  <p>请填写原提示词和比例，再核对本机目录或预览入库。</p>
                )}
              </>
            )}
            {status?.events
              .slice()
              .reverse()
              .map((e) => {
                const rowKey = e.approval + e.at;
                const termsOpen = Boolean(openTerms[rowKey]);
                return (
                  <div key={rowKey}>
                    <small>
                      {e.at} · {e.revoked ? '已撤销' : e.model + ' · 修订 ' + e.baseRev} ·{' '}
                      {e.approval.slice(0, 12)}
                    </small>
                    {!e.revoked && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setRequest(e.requestId);
                            setReceipt(undefined);
                          }}
                        >
                          {e.requestId}
                        </button>
                        {!revoked.has(e.approval) && (
                          <button type="button" onClick={() => void run(() => revoke(e.approval))}>
                            撤权
                          </button>
                        )}
                        <button
                          type="button"
                          aria-expanded={termsOpen}
                          onClick={() =>
                            setOpenTerms((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }))
                          }
                        >
                          授权范围
                        </button>
                        {termsOpen && <pre>{JSON.stringify(e.terms, null, 2)}</pre>}
                      </>
                    )}
                  </div>
                );
              })}
          </section>
        </div>
      </fieldset>
      {busy && <p role="status">正在核对，请勿重复提交。</p>}
      {message && <p role="alert">{message}</p>}
      <AssetTray
        service={tray}
        candidates={
          receipt?.model === 'nano3'
            ? receipt.outputs.map((outputId) => ({ requestId: receipt.requestId, outputId }))
            : []
        }
      />
    </>
  );
}
