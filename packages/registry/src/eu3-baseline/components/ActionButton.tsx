import type { ActionButtonProps } from '../types.js';
import { cx, useRegisterEu3Component } from './eu3Runtime.js';

export function ActionButton({
  label,
  children,
  variant = 'secondary',
  size = 'md',
  icon,
  iconPosition = 'start',
  type = 'button',
  disabled = false,
  loading = false,
  fullWidth = false,
  ariaLabel,
  title,
  onClick,
  euId,
  euLabel,
  euEvidence,
  euMutability,
  euLevel,
  euMetaSlot,
}: ActionButtonProps) {
  const resolvedLabel = label ?? (typeof children === 'string' ? children : ariaLabel ?? '操作按钮');
  const euAttrs = useRegisterEu3Component(
    'ActionButton',
    { euId, euLabel: euLabel ?? resolvedLabel, euEvidence, euMutability, euLevel, euMetaSlot },
    resolvedLabel,
  );

  const content = label ?? children;
  const classes = cx(
    'kwb-btn',
    `kwb-btn--${variant}`,
    size !== 'md' && `kwb-btn--${size}`,
    !content && Boolean(icon) && 'kwb-btn--icon',
    fullWidth && 'kwb-btn--full',
  );

  return (
    <button
      {...euAttrs}
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      aria-label={ariaLabel}
      title={title}
      onClick={onClick}
    >
      {loading ? (
        <span className="kwb-spinner" aria-hidden="true" />
      ) : (
        icon &&
        iconPosition === 'start' && (
          <span className="kwb-btn-icon" aria-hidden="true">
            {icon}
          </span>
        )
      )}
      {content && <span>{content}</span>}
      {!loading && icon && iconPosition === 'end' && (
        <span className="kwb-btn-icon" aria-hidden="true">
          {icon}
        </span>
      )}
    </button>
  );
}

export const EuActionButton = ActionButton;
