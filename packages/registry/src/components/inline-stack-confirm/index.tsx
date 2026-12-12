import React, { useEffect, useState } from 'react';
import { clamp, useReducedMotion, useSpringCss } from '../../shared/hooks.js';

export interface StackFileItem {
  readonly id: string;
  readonly ext: 'PDF' | 'FIG' | 'PNG' | 'XLS';
  readonly badgeBg: string;
  readonly badgeInk: string;
  readonly name: string;
  readonly meta: string;
}

export interface InlineStackConfirmProps {
  euId?: string;
  initialSelectedCount?: number;
  confirmOpen?: boolean;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const DEFAULT_FILES: readonly StackFileItem[] = [
  { id: 'brand-pdf', ext: 'PDF', badgeBg: '#fee2e2', badgeInk: '#b91c1c', name: 'Brand guidelines.pdf', meta: '2.4 MB · Edited by Mia' },
  { id: 'landing-fig', ext: 'FIG', badgeBg: '#ede9fe', badgeInk: '#6d28d9', name: 'Landing page v3.fig', meta: '18.2 MB · Edited by Leo · 2h ago' },
  { id: 'moodboard-png', ext: 'PNG', badgeBg: '#dbeafe', badgeInk: '#1d4ed8', name: 'Moodboard.png', meta: '5.1 MB · Edited by you' },
  { id: 'budget-xlsx', ext: 'XLS', badgeBg: '#dcfce7', badgeInk: '#15803d', name: 'Q4 budget.xlsx', meta: '86 KB · Yesterday' },
];

export function InlineStackConfirm({
  euId = 'eu_inline_stack_confirm',
  initialSelectedCount = 3,
  confirmOpen = false,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: InlineStackConfirmProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const spring = useSpringCss('snappy', reducedMotion);
  const safeInit = clamp(Math.trunc(Number(initialSelectedCount) || 0), 0, DEFAULT_FILES.length);

  const [files, setFiles] = useState<StackFileItem[]>(() => [...DEFAULT_FILES]);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    DEFAULT_FILES.slice(0, safeInit).map((f) => f.id),
  );
  const [confirming, setConfirming] = useState<boolean>(confirmOpen && safeInit > 0);
  const [deletedBackup, setDeletedBackup] = useState<StackFileItem[] | null>(null);

  useEffect(() => {
    const nextSel = DEFAULT_FILES.slice(0, safeInit).map((f) => f.id);
    setFiles([...DEFAULT_FILES]);
    setSelectedIds(nextSel);
    setConfirming(confirmOpen && nextSel.length > 0);
    setDeletedBackup(null);
  }, [safeInit, confirmOpen]);

  const selectedSet = new Set(selectedIds);
  const toggleSelect = (id: string) => {
    if (confirming) return;
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectedFiles = files.filter((f) => selectedSet.has(f.id));
  const unselectedFiles = files.filter((f) => !selectedSet.has(f.id));

  const confirmDelete = () => {
    setDeletedBackup(selectedFiles);
    setFiles(unselectedFiles);
    setSelectedIds([]);
    setConfirming(false);
  };

  const handleUndo = () => {
    if (!deletedBackup) return;
    setFiles([...DEFAULT_FILES]);
    setSelectedIds(deletedBackup.map((f) => f.id));
    setDeletedBackup(null);
  };

  const transition = reducedMotion
    ? 'none'
    : `transform ${spring.durationMs}ms ${spring.easing}, opacity 200ms ease`;

  return (
    <section
      data-eu-id={euId}
      data-state={confirming ? 'confirm-stack' : 'list'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="多选文件原地叠牌批量删除确认器"
      style={{
        width: '100%',
        maxWidth: 420,
        boxSizing: 'border-box',
        padding: 16,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        fontFamily: 'var(--kw-font-sans)',
        color: 'var(--kw-ink)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 30, gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--kw-ink-muted)' }}>
          {deletedBackup
            ? `Deleted ${deletedBackup.length} file${deletedBackup.length > 1 ? 's' : ''}`
            : `${selectedIds.length} selected`}
        </span>
        {deletedBackup ? (
          <button
            type="button"
            onClick={handleUndo}
            style={{
              padding: '5px 11px',
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-surface-elevated)',
              color: 'var(--kw-ink)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Undo
          </button>
        ) : (
          <button
            type="button"
            disabled={selectedIds.length === 0 || confirming}
            onClick={() => setConfirming(true)}
            style={{
              padding: '5px 11px',
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid color-mix(in srgb, #dc2626 32%, var(--kw-border))',
              background: selectedIds.length > 0 ? 'color-mix(in srgb, #dc2626 10%, var(--kw-surface))' : 'var(--kw-surface-elevated)',
              color: selectedIds.length > 0 ? '#dc2626' : 'var(--kw-ink-muted)',
              fontSize: 12,
              fontWeight: 600,
              cursor: selectedIds.length > 0 && !confirming ? 'pointer' : 'default',
              opacity: selectedIds.length > 0 ? 1 : 0.55,
              transition: reducedMotion ? 'none' : 'opacity 180ms ease, background-color 180ms ease',
            }}
          >
            Delete
          </button>
        )}
      </header>

      {/* In-place stacked confirmation deck: selected rows collapse into one dark tactile card */}
      {confirming && (
        <div
          role="region"
          aria-label="确认删除选中文件"
          style={{
            position: 'relative',
            paddingBottom: selectedFiles.length > 1 ? 10 : 0,
          }}
        >
          {selectedFiles.length > 2 && (
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: 14,
                right: 14,
                bottom: 0,
                height: 22,
                borderRadius: 'var(--kw-radius-md)',
                background: 'color-mix(in srgb, var(--kw-ink) 35%, var(--kw-surface-elevated))',
                transform: 'scale(0.94)',
                transition,
              }}
            />
          )}
          {selectedFiles.length > 1 && (
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: 7,
                right: 7,
                bottom: 5,
                height: 24,
                borderRadius: 'var(--kw-radius-md)',
                background: 'color-mix(in srgb, var(--kw-ink) 62%, var(--kw-surface-elevated))',
                transform: 'scale(0.97)',
                transition,
              }}
            />
          )}
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              padding: '13px 14px',
              borderRadius: 'var(--kw-radius-md)',
              background: '#18181b',
              color: '#fafafa',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              boxShadow: lowGpu ? 'none' : '0 10px 24px rgba(0, 0, 0, 0.22)',
              transition,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                {selectedFiles.length} {selectedFiles.length === 1 ? 'file' : 'files'} stacked
              </div>
              <div style={{ fontSize: 11.5, color: '#a1a1aa', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {selectedFiles.map((f) => f.name).join(', ')}
              </div>
            </div>
            <div style={{ display: 'inline-flex', gap: 6, flex: 'none' }}>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                style={{
                  padding: '6px 10px',
                  borderRadius: 'var(--kw-radius-sm)',
                  border: '1px solid #3f3f46',
                  background: '#27272a',
                  color: '#fafafa',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                style={{
                  padding: '6px 10px',
                  borderRadius: 'var(--kw-radius-sm)',
                  border: '1px solid #dc2626',
                  background: '#dc2626',
                  color: '#ffffff',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {(confirming ? unselectedFiles : files).map((file) => {
          const checked = selectedSet.has(file.id);
          return (
            <button
              key={file.id}
              type="button"
              role="checkbox"
              aria-checked={checked}
              onClick={() => toggleSelect(file.id)}
              style={{
                width: '100%',
                textAlign: 'left',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '9px 10px',
                borderRadius: 'var(--kw-radius-md)',
                border: checked ? '1px solid var(--kw-border)' : '1px solid transparent',
                background: checked ? 'var(--kw-surface-elevated)' : 'transparent',
                color: 'var(--kw-ink)',
                cursor: 'pointer',
                transition: reducedMotion ? 'none' : 'background-color 180ms ease, border-color 180ms ease, transform 180ms ease',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 17,
                  height: 17,
                  borderRadius: 5,
                  border: checked ? '1.5px solid var(--kw-ink)' : '1.5px solid var(--kw-border)',
                  background: checked ? 'var(--kw-ink)' : 'var(--kw-surface)',
                  color: 'var(--kw-surface)',
                  display: 'grid',
                  placeItems: 'center',
                  flex: 'none',
                  transition: reducedMotion ? 'none' : 'background-color 160ms ease, border-color 160ms ease',
                }}
              >
                {checked && (
                  <svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2.4 6.2 5 8.8 9.6 3.5" />
                  </svg>
                )}
              </span>
              <span
                style={{
                  width: 30,
                  height: 22,
                  borderRadius: 5,
                  background: file.badgeBg,
                  color: file.badgeInk,
                  fontSize: 10,
                  fontWeight: 700,
                  display: 'grid',
                  placeItems: 'center',
                  flex: 'none',
                }}
              >
                {file.ext}
              </span>
              <span style={{ minWidth: 0, flex: 1 }}>
                <span style={{ display: 'block', fontSize: 13.5, fontWeight: 600, color: 'var(--kw-ink)' }}>{file.name}</span>
                <span style={{ display: 'block', fontSize: 11.5, color: 'var(--kw-ink-muted)' }}>{file.meta}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
