import { X } from 'lucide-react';
import type { ToastBarProps } from '../types.js';
import { ActionButton } from './ActionButton.js';
import { useRegisterEu3Component } from './eu3Runtime.js';

export function ToastBar({
  items,
  onDismiss,
  euId,
  euLabel,
  euEvidence,
  euMutability,
  euLevel,
  euMetaSlot,
}: ToastBarProps) {
  const euAttrs = useRegisterEu3Component(
    'ToastBar',
    { euId, euLabel: euLabel ?? '轻反馈提示条', euEvidence, euMutability, euLevel, euMetaSlot },
    '轻反馈提示条',
  );

  if (items.length === 0) {
    return null;
  }

  return (
    <div
      {...euAttrs}
      className="kwb-toast-slot"
      role="region"
      aria-label="操作反馈通知"
      aria-live="polite"
    >
      {items.map((item) => (
        <div
          key={item.id}
          role="status"
          className={`kwb-toast kwb-toast--${item.tone}`}
        >
          <div className="kwb-toast-body">
            <div className="kwb-toast-title">{item.message}</div>
            {item.detail && <div className="kwb-toast-desc">{item.detail}</div>}
          </div>
          <div className="kwb-inline-row">
            {item.actionLabel && item.onAction && (
              <ActionButton
                variant="ghost"
                size="sm"
                label={item.actionLabel}
                onClick={item.onAction}
              />
            )}
            {onDismiss && (
              <button
                type="button"
                className="kwb-btn kwb-btn--ghost kwb-btn--icon"
                aria-label="关闭通知"
                title="关闭通知"
                onClick={() => onDismiss(item.id)}
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export const EuToastBar = ToastBar;
