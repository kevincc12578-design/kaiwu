import { AlertTriangle, CheckCircle2, HelpCircle, Lock, ShieldCheck, X, XCircle } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  useOptionalShellHost,
  type ApprovalKind,
  type ApprovalRequest,
  type ApprovalVisualState,
} from '../lib/pending-changeset.js';

export type {
  ApprovalDiffItem,
  ApprovalJointCheck,
  ApprovalKind,
  ApprovalRequest,
  ApprovalVisualState,
} from '../lib/pending-changeset.js';

export interface BoundaryApprovalSheetProps {
  open: boolean;
  request: ApprovalRequest | null;
  onResolve: (code: string | null) => void;
}

const KIND_TITLES: Record<ApprovalKind, string> = {
  commit: '提交写入核准',
  export: '交付导出核准',
  grant: '外发授权核准',
  adopt: '素材入库核准',
  batch: '批次签发核准',
};

const KIND_BADGES: Record<ApprovalKind, string> = {
  commit: 'COMMIT',
  export: 'EXPORT',
  grant: 'GRANT',
  adopt: 'ADOPT',
  batch: 'BATCH',
};

const CHECK_STATE_LABEL: Record<ApprovalVisualState, string> = {
  verified: '已核对',
  unknown: '待核',
  unevaluated: '未评估',
  blocked: '阻断',
  stale: '已失效',
};

function renderCheckIcon(status: ApprovalVisualState) {
  if (status === 'verified') return <CheckCircle2 size={13} aria-hidden="true" />;
  if (status === 'blocked') return <XCircle size={13} aria-hidden="true" />;
  if (status === 'unknown' || status === 'stale') return <AlertTriangle size={13} aria-hidden="true" />;
  return <HelpCircle size={13} aria-hidden="true" />;
}

interface BoundaryApprovalDialogProps {
  request: ApprovalRequest;
  onResolve: (code: string | null) => void;
}

function BoundaryApprovalDialog({ request, onResolve }: BoundaryApprovalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const resolvedRef = useRef(false);

  const [code, setCode] = useState('');
  const [validationError, setValidationError] = useState('');
  const [detailExpanded, setDetailExpanded] = useState(false);

  const titleId = useId();
  const inputId = useId();

  const restoreFocus = useCallback(() => {
    const prev = previousFocusRef.current;
    previousFocusRef.current = null;
    if (prev && prev.isConnected) {
      queueMicrotask(() => {
        if (prev.isConnected) prev.focus();
      });
    }
  }, []);

  const closeWithResult = useCallback(
    (result: string | null) => {
      if (resolvedRef.current) return;
      resolvedRef.current = true;
      const dialog = dialogRef.current;
      if (dialog && dialog.open && typeof dialog.close === 'function') {
        dialog.close();
      }
      restoreFocus();
      onResolve(result);
    },
    [onResolve, restoreFocus],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    resolvedRef.current = false;
    setCode('');
    setValidationError('');
    setDetailExpanded(false);

    if (
      !previousFocusRef.current &&
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement
    ) {
      previousFocusRef.current = document.activeElement;
    }

    if (dialog && !dialog.open) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    }

    if (request.requireCode !== false) {
      queueMicrotask(() => inputRef.current?.focus());
    }

    return () => {
      if (dialog && dialog.open && typeof dialog.close === 'function') {
        dialog.close();
      }
    };
  }, [request]);

  const requireCode = request.requireCode !== false;
  const headingText =
    request.title ??
    `人工核准 · ${request.projectId ? `${request.projectId}` : KIND_TITLES[request.kind]}${
      request.baseRev !== undefined ? ` / r${request.baseRev}` : ''
    }`;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!requireCode) {
      closeWithResult('CONFIRMED');
      return;
    }
    const trimmed = code.trim();
    if (!trimmed) {
      setValidationError('请输入有效的核准码。');
      inputRef.current?.focus();
      return;
    }
    if (request.codePattern) {
      try {
        const regex = new RegExp(`^(?:${request.codePattern})$`);
        if (!regex.test(trimmed)) {
          setValidationError('核准码格式不匹配，请核对终端显示的完整验证码。');
          inputRef.current?.focus();
          return;
        }
      } catch {
        // 忽略非法正则字符串，由后端做权威校验
      }
    }
    setValidationError('');
    closeWithResult(trimmed);
  };

  return (
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="人工核准"
      data-testid="kw-boundary-approval-sheet"
      data-approval-kind={request.kind}
      className={['kw-approval-sheet', request.className].filter(Boolean).join(' ')}
      onCancel={(event) => {
        event.preventDefault();
        closeWithResult(null);
      }}
    >
      <div className="kw-approval-sheet__inner">
        <header className="kw-approval-sheet__header">
          <div className="kw-approval-sheet__title-wrap">
            <span className="kw-approval-sheet__kind kw-mono">
              <ShieldCheck size={12} aria-hidden="true" />
              {KIND_BADGES[request.kind]}
            </span>
            <h2 id={titleId} className="kw-approval-sheet__title">
              {headingText}
            </h2>
          </div>
          <button
            type="button"
            className="kw-btn kw-approval-sheet__close"
            aria-label="关闭人工核准窗口"
            onClick={() => closeWithResult(null)}
          >
            <X size={14} />
          </button>
        </header>

        <div className="kw-approval-sheet__body kw-scroll">
          {request.summary && <p className="kw-approval-sheet__summary">{request.summary}</p>}

          {request.previewNode && (
            <div className="kw-approval-sheet__preview">{request.previewNode}</div>
          )}

          {request.changes && request.changes.length > 0 && (
            <section className="kw-approval-sheet__section" aria-label="变更清单摘要">
              <div className="kw-approval-sheet__section-title">
                变更摘要（{request.changes.length} 项）
              </div>
              <ul className="kw-approval-sheet__diff-list">
                {request.changes.map((item, idx) => (
                  <li key={`${item.target}-${idx}`} className="kw-approval-sheet__diff-item">
                    <strong className="kw-mono">{item.label ?? item.target}</strong>
                    <div className="kw-approval-sheet__diff-val">
                      {item.before !== undefined && (
                        <>
                          <span className="kw-approval-sheet__before">{item.before}</span>
                          <span aria-hidden="true"> → </span>
                        </>
                      )}
                      <span>{item.after}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {request.preservedLockedIds && request.preservedLockedIds.length > 0 && (
            <section className="kw-approval-sheet__lock-box" aria-label="保留锁区清单">
              <div className="kw-approval-sheet__lock-title">
                <Lock size={12} aria-hidden="true" />
                <span>已保留受保护锁区（{request.preservedLockedIds.length} 项未改写）</span>
              </div>
              <div className="kw-approval-sheet__lock-chips">
                {request.preservedLockedIds.map((lockId) => (
                  <span key={lockId} className="kw-approval-sheet__lock-chip kw-mono">
                    {lockId}
                  </span>
                ))}
              </div>
            </section>
          )}

          {request.jointChecks && request.jointChecks.length > 0 && (
            <section className="kw-approval-sheet__section" aria-label="联合验收检查项">
              <div className="kw-approval-sheet__section-title">EU 3.0 联合验收检查</div>
              <ul className="kw-approval-sheet__checks">
                {request.jointChecks.map((check) => (
                  <li
                    key={check.id}
                    className="kw-approval-sheet__check"
                    data-eu3-state={check.status}
                  >
                    <span className="kw-approval-sheet__check-state">
                      {renderCheckIcon(check.status)}
                      <span>{CHECK_STATE_LABEL[check.status]}</span>
                    </span>
                    <span className="kw-approval-sheet__check-label">{check.label}</span>
                    {check.detail && (
                      <span className="kw-approval-sheet__check-detail">{check.detail}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {request.extraDetail && (
            <div className="kw-approval-sheet__extra">
              <button
                type="button"
                className="kw-btn"
                aria-expanded={detailExpanded}
                onClick={() => setDetailExpanded((v) => !v)}
              >
                {detailExpanded ? '收起完整参数与载荷详情' : '查看完整参数与载荷详情'}
              </button>
              {detailExpanded && (
                <pre className="kw-approval-sheet__pre kw-mono">{request.extraDetail}</pre>
              )}
            </div>
          )}

          {request.digest && (
            <section className="kw-approval-sheet__digest-box" aria-label="核对摘要">
              <p className="kw-approval-sheet__hint">
                {request.codeHint ??
                  '请核对启动终端中同一工程的摘要，输入该行 5 分钟内有效的一次性核准码。'}
              </p>
              <code className="kw-approval-sheet__digest kw-mono">{request.digest}</code>
            </section>
          )}

          {!request.digest && request.codeHint && (
            <p className="kw-approval-sheet__hint">{request.codeHint}</p>
          )}
        </div>

        <form className="kw-approval-sheet__form" onSubmit={handleSubmit}>
          {requireCode && (
            <div className="kw-approval-sheet__field">
              <label htmlFor={inputId} className="kw-approval-sheet__label">
                {request.codeLabel ?? '终端核准码'}
              </label>
              <input
                id={inputId}
                ref={inputRef}
                name="code"
                type="text"
                className="kw-input kw-mono kw-approval-sheet__input"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (validationError) setValidationError('');
                }}
                required
                autoComplete="off"
                spellCheck={false}
                pattern={request.codePattern}
                placeholder={request.codePlaceholder ?? '输入一次性核准码'}
              />
              {validationError && (
                <p role="alert" className="kw-approval-sheet__error">
                  {validationError}
                </p>
              )}
            </div>
          )}

          <div className="kw-approval-sheet__actions">
            <button type="button" className="kw-btn" onClick={() => closeWithResult(null)}>
              {request.cancelLabel ?? '取消'}
            </button>
            <button type="submit" className="kw-btn kw-btn-primary">
              {request.confirmLabel ?? '确认写入'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}

/**
 * 全应用唯一的边界核准 <dialog>（aria-label="人工核准"）。
 * 关闭态返回 null（DOM 中 0 个 <dialog>），打开时挂载并 showModal()，关闭后真实 detach 并恢复焦点。
 */
export function BoundaryApprovalSheet({ open, request, onResolve }: BoundaryApprovalSheetProps) {
  if (!open || !request) return null;
  return <BoundaryApprovalDialog request={request} onResolve={onResolve} />;
}

/**
 * 命令式调用全局唯一 BoundaryApprovalSheet。
 * 若组件在独立单测中未挂载 ShellHostProvider，返回安全降级（返回 null，不抛异常）。
 */
export function useBoundaryApproval() {
  const host = useOptionalShellHost();
  return useCallback(
    async (request: ApprovalRequest): Promise<string | null> => {
      if (!host) return null;
      return host.requestApproval(request);
    },
    [host],
  );
}
