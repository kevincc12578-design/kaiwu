import type { SectionCardProps } from '../types.js';
import { StatusBadge } from './StatusBadge.js';
import { cx, useRegisterEu3Component } from './eu3Runtime.js';

export function SectionCard({
  title,
  subtitle,
  badge,
  actions,
  toolbar,
  flush = false,
  density = 'comfortable',
  muted = false,
  children,
  footer,
  euId,
  euLabel,
  euEvidence,
  euMutability,
  euLevel,
  euMetaSlot,
}: SectionCardProps) {
  const euAttrs = useRegisterEu3Component(
    'SectionCard',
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

  return (
    <section
      {...euAttrs}
      className={cx(
        'kwb-section-card',
        flush && 'kwb-section-card--flush',
        density === 'compact' && 'kwb-section-card--compact',
        muted && 'kwb-section-card--muted',
      )}
    >
      <header className="kwb-section-card-header">
        <div className="kwb-section-card-titles">
          <div className="kwb-inline-row">
            <h2 className="kwb-section-card-title">{title}</h2>
            {badge && (
              <StatusBadge tone={badge.tone} label={badge.label} locked={badge.locked} size="sm" />
            )}
          </div>
          {subtitle && <p className="kwb-section-card-subtitle">{subtitle}</p>}
        </div>
        {actions && <div className="kwb-section-card-actions">{actions}</div>}
        {toolbar}
      </header>
      <div className="kwb-section-card-body">{children}</div>
      {footer && <footer className="kwb-section-card-footer">{footer}</footer>}
    </section>
  );
}

export const EuSectionCard = SectionCard;
