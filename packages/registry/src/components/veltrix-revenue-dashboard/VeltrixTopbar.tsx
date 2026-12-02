import React, { useRef } from 'react';
import type { VeltrixRangeId } from '../../internal/veltrix-metrics.js';
import { VeltrixBrandMark, VeltrixProfileAvatar } from './VeltrixIcons.js';

const NAV_ITEMS = [
  { id: 'Overview', icon: '#vx-icon-home' },
  { id: 'Customers', icon: '#vx-icon-customers' },
  { id: 'Funnel', icon: '#vx-icon-funnel' },
  { id: 'Analytics', icon: '#vx-icon-analytics' },
  { id: 'Calendar', icon: '#vx-icon-calendar' },
  { id: 'Workflows', icon: '#vx-icon-workflows' },
] as const;

const RANGE_OPTIONS: readonly { id: VeltrixRangeId; elementId: string }[] = [
  { id: '7D', elementId: 'vx-range-7d' },
  { id: '30D', elementId: 'vx-range-30d' },
  { id: '90D', elementId: 'vx-range-90d' },
] as const;

export interface VeltrixTopbarProps {
  topbarRef: React.RefObject<HTMLElement | null>;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  customizeTriggerRef: React.RefObject<HTMLButtonElement | null>;
  brandLabel?: string;
  activeNav: string;
  range: VeltrixRangeId;
  searchQuery: string;
  dialogOpen: boolean;
  hasUnreadNotification: boolean;
  onSelectNav: (navId: string) => void;
  onSelectRange: (range: VeltrixRangeId) => void;
  onSearchChange: (query: string) => void;
  onExportSnapshot: () => void;
  onOpenNotifications: () => void;
  onToggleCustomize: () => void;
}

export function VeltrixTopbar({
  topbarRef,
  searchInputRef,
  customizeTriggerRef,
  brandLabel = 'Veltrix',
  activeNav,
  range,
  searchQuery,
  dialogOpen,
  hasUnreadNotification,
  onSelectNav,
  onSelectRange,
  onSearchChange,
  onExportSnapshot,
  onOpenNotifications,
  onToggleCustomize,
}: VeltrixTopbarProps): React.ReactElement {
  const rangeTabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleRangeKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = RANGE_OPTIONS.findIndex((item) => item.id === range);
    const count = RANGE_OPTIONS.length;
    let nextIndex: number | null = null;
    if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = count - 1;
    else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + count) % count;
    else if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % count;
    if (nextIndex === null) return;
    event.preventDefault();
    const chosen = RANGE_OPTIONS[nextIndex]!;
    onSelectRange(chosen.id);
    rangeTabRefs.current[nextIndex]?.focus();
  };

  return (
    <header
      ref={topbarRef}
      className="vx-topbar"
      data-eu-id="eu_L1_vx_topbar"
      data-eu-role="banner"
      data-eu-mutable="OPEN"
    >
      <div className="vx-brand" data-eu-id="eu_L2_vx_brand" data-eu-mutable="OPEN">
        <VeltrixBrandMark />
        <span>{brandLabel}</span>
      </div>

      <nav
        className="vx-nav"
        aria-label="Workspace views"
        data-eu-id="eu_L2_vx_nav"
        data-eu-mutable="OPEN"
      >
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-label={item.id}
            aria-pressed={activeNav === item.id}
            onClick={() => onSelectNav(item.id)}
          >
            <svg className="vx-icon" aria-hidden="true">
              <use href={item.icon} />
            </svg>
            <span className="vx-nav-label">{item.id}</span>
          </button>
        ))}
      </nav>

      <div className="vx-controls">
        <div
          className="vx-range vx-segmented"
          id="vx-range"
          role="tablist"
          aria-label="Time range"
          data-state={range}
          data-eu-id="eu_L2_vx_range_tabs"
          data-eu-mutable="OPEN"
          onKeyDown={handleRangeKeyDown}
        >
          {RANGE_OPTIONS.map((item, index) => {
            const selected = range === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  rangeTabRefs.current[index] = el;
                }}
                className="vx-pill"
                id={item.elementId}
                type="button"
                role="tab"
                data-range={item.id}
                aria-controls="vx-dashboard"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => onSelectRange(item.id)}
              >
                {item.id}
              </button>
            );
          })}
        </div>

        <div
          className="vx-search"
          role="search"
          aria-label="Recent movements"
          data-state={searchQuery.trim() ? 'filtered' : 'all'}
          data-eu-id="eu_L2_vx_search"
          data-eu-mutable="OPEN"
          title="Filter recent movements"
        >
          <svg className="vx-icon" aria-hidden="true">
            <use href="#vx-icon-search" />
          </svg>
          <input
            ref={searchInputRef}
            id="vx-search-field"
            type="search"
            aria-label="Filter recent movements"
            aria-controls="vx-feed"
            autoComplete="off"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </div>

        <div className="vx-toolbar">
          <button
            className="vx-icon-button"
            id="vx-export"
            type="button"
            aria-label="Export revenue snapshot"
            onClick={onExportSnapshot}
          >
            <svg className="vx-icon" aria-hidden="true">
              <use href="#vx-icon-export" />
            </svg>
          </button>
          <button
            className="vx-icon-button"
            id="vx-notifications"
            type="button"
            aria-label="Notifications"
            onClick={onOpenNotifications}
          >
            <svg className="vx-icon" aria-hidden="true">
              <use href="#vx-icon-bell" />
            </svg>
            <span className="vx-notification-dot" aria-hidden="true" hidden={!hasUnreadNotification} />
          </button>
          <div
            data-state={dialogOpen ? 'open' : 'closed'}
            data-eu-id="eu_L2_vx_customize_btn"
            data-eu-mutable="OPEN"
          >
            <button
              ref={customizeTriggerRef}
              className="vx-icon-button"
              id="vx-customize"
              type="button"
              aria-label="Customize"
              aria-haspopup="dialog"
              aria-controls="vx-customize-dialog"
              aria-expanded={dialogOpen}
              onClick={onToggleCustomize}
            >
              <svg className="vx-icon" aria-hidden="true">
                <use href="#vx-icon-customize" />
              </svg>
            </button>
          </div>
          <VeltrixProfileAvatar />
        </div>
      </div>
    </header>
  );
}
