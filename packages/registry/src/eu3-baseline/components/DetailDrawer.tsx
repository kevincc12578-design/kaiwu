import { Lock, X } from 'lucide-react';
import { useId, useRef } from 'react';
import type { DetailDrawerProps } from '../types.js';
import { StatusBadge } from './StatusBadge.js';
import { cx, useDrawerLifecycle, useRegisterEu3Component } from './eu3Runtime.js';

export function DetailDrawer({
  open,
  onClose,
  title,
  subtitle,
  badge,
  lockNotice,
  metadata,
  children,
  footer,
  width = 'standard',
  euId,
  euLabel,
  euEvidence,
  euMutability,
  euLevel,
  euMetaSlot,
}: DetailDrawerProps) {
  const euAttrs = useRegisterEu3Component(
    'DetailDrawer',
    {
      euId,
      euLabel: euLabel ?? title,
      euEvidence: euEvidence ?? badge?.tone,
      euMutability,
      euLevel,
      euMetaSlot,
    },
    title,
  );

  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  useDrawerLifecycle(open, onClose, closeButtonRef);

  return (
    <>
      <div
        className={cx('kwb-drawer-backdrop', open && 'kwb-drawer-backdrop--open')}
        aria-hidden="true"
        onClick={onClose}
      />
      <aside
        {...euAttrs}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-hidden={!open}
        inert={!open}
        className={cx('kwb-drawer', open && 'kwb-drawer--open', width === 'wide' && 'kwb-drawer--wide')}
      >
        <header className="kwb-drawer-header">
          <div className="kwb-drawer-title-group">
            <div className="kwb-inline-row">
              <h2 id={titleId} className="kwb-drawer-title">
                {title}
              </h2>
              {badge && (
                <span aria-live="polite" aria-atomic="true">
                  <StatusBadge
                    tone={badge.tone}
                    label={badge.label}
                    locked={badge.locked && !lockNotice?.locked}
                    size="sm"
                  />
                </span>
              )}
            </div>
            {subtitle && <p className="kwb-drawer-subtitle">{subtitle}</p>}
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="kwb-btn kwb-btn--ghost kwb-btn--icon"
            aria-label="关闭详情抽屉"
            title="关闭详情"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div className="kwb-drawer-body" tabIndex={0} role="region" aria-labelledby={titleId}>
          {lockNotice?.locked && (
            <div className="kwb-lock-banner" role="note">
              <Lock size={15} className="kwb-lock-banner-icon" aria-hidden="true" />
              <div className="kwb-stack kwb-stack--sm">
                <strong>{lockNotice.title ?? '记录已锁定'}</strong>
                <span>{lockNotice.rationale}</span>
              </div>
            </div>
          )}

          {metadata && metadata.length > 0 && (
            <dl className="kwb-kv-list">
              {metadata.map((item) => (
                <div key={item.key} className="kwb-kv-pair">
                  <dt className="kwb-kv-key">{item.label}</dt>
                  <dd className={cx('kwb-kv-val', item.mono && 'kwb-mono')}>{item.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {children}
        </div>

        {footer && <footer className="kwb-drawer-footer">{footer}</footer>}
      </aside>
    </>
  );
}

export const EuDetailDrawer = DetailDrawer;
