import { useEffect, useRef, useState } from 'react';
import {
  useOptionalShellHost,
  type ApprovalDiffItem,
} from '../../../lib/pending-changeset.js';
import { explain, hex, type Input, type Review } from './poster.js';

export function formatReviewValue(v: unknown): string {
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object' && 'value' in v && 'pending' in v && 'matrix' in v) {
    return (
      String(v.value) +
      (v.pending ? ' · 待确认' : '') +
      ' · 坐标 ' +
      (v.matrix as number[]).slice(-2).join(', ')
    );
  }
  if (v && typeof v === 'object' && 'titleNote' in v) {
    const row = v as Record<string, string>;
    return [row.mark, row.booth, row.title, row.date, row.titleNote, row.dateNote, row.license].join(
      ' · ',
    );
  }
  return JSON.stringify(v);
}

export function Intake({
  start,
  busy,
  dirty,
}: {
  start: (input: Input) => void;
  busy: boolean;
  dirty: () => void;
}) {
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  async function submit(data: FormData) {
    const file = data.get('image') as File;
    setError('');
    setReading(true);
    try {
      if (file.size > 1_000_000) throw Error('IMAGE_SIZE');
      const form: Record<string, string> = {};
      for (const [name, v] of data) {
        if (typeof v === 'string' && name !== 'licensed') form[name] = v.trim();
      }
      start({
        type: 'create',
        form,
        pngHex: hex(await file.arrayBuffer()),
        licensed: data.has('licensed'),
      });
    } catch (e) {
      setError(explain(e));
    } finally {
      setReading(false);
    }
  }
  return (
    <form
      className="poster-new"
      onChange={dirty}
      onSubmit={(e) => {
        e.preventDefault();
        void submit(new FormData(e.currentTarget));
      }}
    >
      <fieldset disabled={busy || reading}>
        <legend>展会横版 · 1080 × 600 px</legend>
        <label>
          产品图片 · 静态 PNG，最多 1 MB
          <input name="image" required type="file" accept="image/png" />
        </label>
        <div>
          <label>
            商标文字
            <input name="mark" required maxLength={18} />
          </label>
          <label>
            展位号
            <input name="booth" required maxLength={18} />
          </label>
          <label>
            原始标题
            <input name="title" required maxLength={20} />
          </label>
          <label>
            原始日期
            <input name="date" required maxLength={20} />
          </label>
        </div>
        <label>
          人工意见一 · 标题
          <input name="titleNote" required maxLength={300} />
        </label>
        <label>
          人工意见二 · 日期
          <input name="dateNote" required maxLength={300} />
        </label>
        <label>
          本机使用许可依据
          <input name="license" required maxLength={100} placeholder="授权人或授权记录编号" />
        </label>
        <label>
          <input type="checkbox" name="licensed" required />
          我有权在本机使用并保存以上图片和文字
        </label>
        <p>
          建稿时锁定原图、商标和展位。仅限本机使用，工程访问授权有效期 365 天。两条人工意见需在建稿后逐项确认。
        </p>
        <button className="kw-btn kw-btn-primary">核对首稿</button>
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </form>
  );
}

/**
 * 创作工程边界核准桥接器：
 * - 单壳内：直接调用全局唯一 BoundaryApprovalSheet（0 额外 <dialog>）；
 * - 孤立单测模式（无 ShellHostContext）：回退为页面内联审阅区 <section>（0 <dialog>）。
 */
export function Approval({
  review: { preview, answer },
  preservedLockedIds,
}: {
  review: Review;
  preservedLockedIds?: readonly string[];
}) {
  const shellHost = useOptionalShellHost();
  const hasShellHost = Boolean(shellHost);
  const reviewKey = `${preview.projectId}:${preview.baseRev}:${preview.ticket}:${preview.payloadRef}`;

  const mountedRef = useRef(true);
  const dispatchedRef = useRef<string | null>(null);
  const shellHostRef = useRef(shellHost);
  shellHostRef.current = shellHost;
  const previewRef = useRef(preview);
  previewRef.current = preview;
  const lockedIdsRef = useRef(preservedLockedIds);
  lockedIdsRef.current = preservedLockedIds;
  const answerRef = useRef(answer);
  answerRef.current = answer;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const host = shellHostRef.current;
    if (!hasShellHost || !host) return;
    if (dispatchedRef.current === reviewKey) return;
    dispatchedRef.current = reviewKey;

    const currentPreview = previewRef.current;
    const changes: ApprovalDiffItem[] = currentPreview.diff.map((d) => ({
      target: d.target,
      label: d.target,
      before: d.before !== undefined ? formatReviewValue(d.before) : undefined,
      after: formatReviewValue(d.after),
    }));

    void host
      .requestApproval({
        kind: 'commit',
        title: `人工核准 · ${currentPreview.projectId} / r${currentPreview.baseRev}`,
        projectId: currentPreview.projectId,
        baseRev: currentPreview.baseRev,
        summary:
          currentPreview.baseRev === 0
            ? '首稿仅保存素材和意见，标题与日期仍待确认。'
            : `即将写入 ${changes.length} 项核对变更至工程修订 r${currentPreview.baseRev + 1}。`,
        changes,
        preservedLockedIds: lockedIdsRef.current,
        digest: currentPreview.payloadRef,
        codeLabel: '终端核准码',
        codePattern: '[a-f0-9]{10}',
        codeHint: '核对启动终端中同一工程的摘要，输入该行一次性核准码。有效期 5 分钟。',
        confirmLabel: '确认写入',
        cancelLabel: '取消',
        className: 'poster-review',
      })
      .then((code) => {
        if (mountedRef.current) {
          answerRef.current(code ?? '');
        }
      });
  }, [hasShellHost, reviewKey]);

  // 单壳上下文内由唯一 BoundaryApprovalSheet 承载，不渲染重复 DOM
  if (shellHost) return null;

  return (
    <section
      role="region"
      aria-label="人工核准"
      className="kw-studio-open poster-review kw-inline-approval"
    >
      <h2>
        人工核准 · {preview.projectId} / r{preview.baseRev}
      </h2>
      {preview.diff.map((d) => (
        <p key={d.target}>
          <strong>{d.target}</strong>
          <br />
          {d.before !== undefined && <>{formatReviewValue(d.before)} → </>}
          {formatReviewValue(d.after)}
        </p>
      ))}
      {preview.baseRev === 0 && <p>首稿仅保存素材和意见，标题与日期仍待确认。</p>}
      <p>核对启动终端中同一工程的摘要，输入该行一次性核准码。有效期 5 分钟。</p>
      <code>{preview.payloadRef}</code>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          answer(String(new FormData(e.currentTarget).get('code')).trim());
        }}
      >
        <label>
          终端核准码
          <input name="code" required autoComplete="off" pattern="[a-f0-9]{10}" />
        </label>
        <button type="button" className="kw-btn" onClick={() => answer('')}>
          取消
        </button>
        <button className="kw-btn kw-btn-primary">确认写入</button>
      </form>
    </section>
  );
}
