import { ChevronRight } from 'lucide-react';
import type { PageHeaderProps } from '../types.js';
import { StatusBadge } from './StatusBadge.js';
import { useRegisterEu3Component } from './eu3Runtime.js';

export function PageHeader({
  title,
  subtitle,
  breadcrumbs,
  status,
  statusEuId,
  primaryAction,
  secondaryActions,
  metaSlot,
  euId,
  euLabel,
  euEvidence,
  euMutability,
  euLevel,
  euMetaSlot,
}: PageHeaderProps) {
  const euAttrs = useRegisterEu3Component(
    'PageHeader',
    {
      euId,
      euLabel: euLabel ?? title,
      euEvidence: euEvidence ?? status?.tone,
      euMutability,
      euLevel,
      euMetaSlot,
    },
    title,
  );

  return (
    <header {...euAttrs} className="kwb-page-header">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="面包屑导航">
          <ol className="kwb-breadcrumbs">
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <li key={crumb.id} className="kwb-breadcrumb-item">
                  {index > 0 && (
                    <ChevronRight size={13} aria-hidden="true" className="kwb-subtle" />
                  )}
                  {crumb.onClick && !isLast ? (
                    <button
                      type="button"
                      className="kwb-breadcrumb-link"
                      onClick={crumb.onClick}
                    >
                      {crumb.label}
                    </button>
                  ) : (
                    <span
                      className={isLast ? 'kwb-breadcrumb-current' : undefined}
                      aria-current={isLast ? 'page' : undefined}
                    >
                      {crumb.label}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      <div className="kwb-page-header-row">
        <div className="kwb-page-title-group">
          <div className="kwb-page-title-line">
            <h1 className="kwb-page-title">{title}</h1>
            {status && (
              <StatusBadge
                euId={statusEuId}
                tone={status.tone}
                label={status.label}
                locked={status.locked}
              />
            )}
          </div>
          {subtitle && <p className="kwb-page-subtitle">{subtitle}</p>}
          {metaSlot && <div className="kwb-inline-row">{metaSlot}</div>}
        </div>

        {(secondaryActions || primaryAction) && (
          <div className="kwb-page-actions">
            {secondaryActions}
            {primaryAction}
          </div>
        )}
      </div>
    </header>
  );
}

export const EuPageHeader = PageHeader;
