import { Lock } from 'lucide-react';
import type { StatusBadgeProps } from '../types.js';
import { useRegisterEu3Component } from './eu3Runtime.js';

export function StatusBadge({
  tone,
  label,
  locked = false,
  lockTitle = '受基线锁区保护',
  dot = true,
  size = 'md',
  euId,
  euLabel,
  euEvidence,
  euMutability,
  euLevel,
  euMetaSlot,
}: StatusBadgeProps) {
  const euAttrs = useRegisterEu3Component(
    'StatusBadge',
    {
      euId,
      euLabel: euLabel ?? label,
      euEvidence: euEvidence ?? tone,
      euMutability,
      euLevel,
      euMetaSlot,
    },
    label,
  );

  return (
    <span
      {...euAttrs}
      className={`kwb-badge-group${size === 'sm' ? ' kwb-badge-group--sm' : ''}`}
    >
      <span
        className={`kwb-badge kwb-badge--${tone}${size === 'sm' ? ' kwb-badge--sm' : ''}`}
      >
        {dot && <span className="kwb-badge-dot" aria-hidden="true" />}
        <span>{label}</span>
      </span>
      {locked && (
        <span
          className={`kwb-badge kwb-badge--lock${size === 'sm' ? ' kwb-badge--sm' : ''}`}
          title={lockTitle}
          aria-label={lockTitle}
        >
          <Lock size={size === 'sm' ? 10 : 11} aria-hidden="true" />
          <span>锁定</span>
        </span>
      )}
    </span>
  );
}

export const EuStatusBadge = StatusBadge;
