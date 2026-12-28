import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import type { ConfirmModalProps } from '../types.js';
import { ActionButton } from './ActionButton.js';
import { useRegisterEu3Component } from './eu3Runtime.js';

export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = '确认',
  cancelLabel = '取消',
  confirmVariant = 'primary',
  confirmDisabled = false,
  loading = false,
  children,
  euId,
  euLabel,
  euEvidence,
  euMutability,
  euLevel,
  euMetaSlot,
}: ConfirmModalProps) {
  const euAttrs = useRegisterEu3Component(
    'ConfirmModal',
    { euId, euLabel: euLabel ?? title, euEvidence, euMutability, euLevel, euMetaSlot },
    title,
  );

  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        previousFocusRef.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
        dialog.querySelector<HTMLElement>('.kwb-modal-body :is(input, select, textarea, button):enabled')?.focus();
      }
    } else if (dialog.open) {
      dialog.close();
      previousFocusRef.current?.focus();
      previousFocusRef.current = null;
    }
  }, [open]);

  return (
    <dialog
      {...euAttrs}
      ref={dialogRef}
      className="kwb-modal-dialog"
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          onClose();
        }
      }}
    >
      <div className="kwb-modal-panel">
        <header className="kwb-modal-header">
          <div>
            <h2 id={titleId} className="kwb-modal-title">
              {title}
            </h2>
            {description && (
              <p id={descId} className="kwb-modal-desc">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            className="kwb-btn kwb-btn--ghost kwb-btn--icon"
            aria-label="关闭弹窗"
            title="关闭弹窗"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        {children && <div className="kwb-modal-body">{children}</div>}

        <footer className="kwb-modal-footer">
          <ActionButton
            variant="secondary"
            label={cancelLabel}
            disabled={loading}
            onClick={onClose}
          />
          <ActionButton
            variant={confirmVariant}
            label={confirmLabel}
            disabled={confirmDisabled}
            loading={loading}
            onClick={onConfirm}
          />
        </footer>
      </div>
    </dialog>
  );
}

export const EuConfirmModal = ConfirmModal;
