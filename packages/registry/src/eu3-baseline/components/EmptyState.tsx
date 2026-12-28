import { Inbox } from 'lucide-react';
import type { EmptyStateProps } from '../types.js';
import { ActionButton } from './ActionButton.js';
import { useRegisterEu3Component } from './eu3Runtime.js';

export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
  secondaryAction,
  compact = false,
  euId,
  euLabel,
  euEvidence,
  euMutability,
  euLevel,
  euMetaSlot,
}: EmptyStateProps) {
  const euAttrs = useRegisterEu3Component(
    'EmptyState',
    { euId, euLabel: euLabel ?? title, euEvidence, euMutability, euLevel, euMetaSlot },
    title,
  );

  return (
    <div
      {...euAttrs}
      className={`kwb-empty${compact ? ' kwb-empty--compact' : ''}`}
      role="status"
    >
      <div className="kwb-empty-icon" aria-hidden="true">
        {icon ?? <Inbox size={20} />}
      </div>
      <h3 className="kwb-empty-title">{title}</h3>
      {description && <p className="kwb-empty-desc">{description}</p>}
      {(actionLabel || secondaryAction) && (
        <div className="kwb-inline-row">
          {actionLabel && onAction && (
            <ActionButton
              variant="primary"
              label={actionLabel}
              onClick={onAction}
            />
          )}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}

export const EuEmptyState = EmptyState;
