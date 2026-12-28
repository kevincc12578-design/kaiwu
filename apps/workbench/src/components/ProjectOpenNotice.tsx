import { FileQuestion, FolderOpen, RefreshCw } from 'lucide-react';

interface ProjectOpenNoticeProps {
  failure: { id: string | null; reason: string };
  compact: boolean;
  busy: boolean;
  connected: boolean;
  canSwitch: boolean;
  onRetry: () => void;
}

function chooseProject() {
  const list = document.getElementById('kw-project-picker') as HTMLSelectElement | null;
  if (!list || list.disabled) return;
  list.focus();
  // Some embedded browsers only support keyboard navigation of the native list.
  try { list.showPicker?.(); } catch { /* keep focus on the selector */ }
}

/** Keep an open editor visible on a failed switch. A failed first open gets a
 * recovery view instead of an empty canvas and a distant status bar. */
export function ProjectOpenNotice({
  failure, compact, busy, connected, canSwitch, onRetry,
}: ProjectOpenNoticeProps) {
  const { id, reason } = failure;
  const identifier = id && <bdi className="kw-mono">{id.slice(0, 64)}{id.length > 64 ? '…' : ''}</bdi>;
  const retry = (
    <button type="button" className={compact ? 'kw-btn' : 'kw-btn kw-btn-primary'} disabled={busy} onClick={onRetry}>
      <RefreshCw size={14} aria-hidden="true" />
      {connected ? '重新读取' : '重新连接'}
    </button>
  );
  if (compact) {
    return (
      <div role="alert" className="kw-project-error" aria-busy={busy}>
        <span>{identifier}{id && ' · '}{reason}</span>
        {retry}
      </div>
    );
  }
  return (
    <div className="kw-project-recovery">
      <section role="alert" aria-busy={busy} aria-labelledby="kw-project-open-heading">
        <FileQuestion size={28} strokeWidth={1.6} aria-hidden="true" />
        <h1 id="kw-project-open-heading">工程未打开</h1>
        {identifier}
        <p>{reason}</p>
        <div className="kw-project-recovery-actions">
          {retry}
          {canSwitch && (
            <button type="button" className="kw-btn" aria-controls="kw-project-picker" disabled={busy} onClick={chooseProject}>
              <FolderOpen size={14} aria-hidden="true" />选择其他工程
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
