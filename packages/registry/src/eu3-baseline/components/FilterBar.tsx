import { ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronDown, RotateCcw, Search } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { FilterBarProps } from '../types.js';
import { ActionButton } from './ActionButton.js';
import { useRegisterEu3Component } from './eu3Runtime.js';

function visible(el: Element) {
  return !el.closest('[hidden], [inert], [aria-hidden="true"]') && el.getClientRects().length > 0 &&
    el.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) !== false;
}

function useSearchShortcut() {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = ref.current;
    if (!input) return;
    const doc = input.ownerDocument;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.defaultPrevented || event.repeat || event.isComposing ||
          event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const target = event.composedPath()[0];
      if (!(target instanceof HTMLElement) || target.isContentEditable || doc.designMode === 'on' ||
          (target === doc.body && doc.activeElement !== doc.body) ||
          target.closest('input, textarea, select, [contenteditable], [role="textbox"], [role="searchbox"], [role="combobox"]')) return;

      // Only a standalone export owns the document's initial, unfocused shortcut.
      // In an embedded workspace the focused section must identify one search box.
      if (target === doc.body && !input.closest('body > :is(#kaiwu-app, #root) > .kwb-assembly-root')) return;
      const scope = target === doc.body ? doc.body
        : target.closest('.kwb-filter-bar, .kwb-section-card, .kwb-assembly-stage, .kwb-shell');
      if (!scope?.contains(input)) return;
      const searches = [...scope.querySelectorAll('.kwb-filter-search-input:enabled')].filter(visible);
      if (searches.length !== 1 || searches[0] !== input) return;
      const overlays = doc.querySelectorAll(
        'dialog[open], [role="dialog"], [role="alertdialog"], [role="menu"], [aria-modal="true"], .kwb-skin-picker, [popover]',
      );
      if ([...overlays].some(visible)) return;
      input.focus();
      if (doc.activeElement === input) event.preventDefault();
    };
    doc.addEventListener('keydown', onKeyDown);
    return () => doc.removeEventListener('keydown', onKeyDown);
  }, []);
  return ref;
}

export function FilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder = '搜索关键词…',
  filterOptions,
  activeFilter,
  allFilterValue,
  onFilterChange,
  sortOptions,
  activeSort,
  onSortChange,
  totalCount,
  filteredCount,
  countUnit = '项',
  onReset,
  extraActions,
  euId,
  euLabel,
  euEvidence,
  euMutability,
  euLevel,
  euMetaSlot,
}: FilterBarProps) {
  const euAttrs = useRegisterEu3Component(
    'FilterBar',
    { euId, euLabel: euLabel ?? '筛选工具栏', euEvidence, euMutability, euLevel, euMetaSlot },
    '筛选工具栏',
  );
  const searchRef = useSearchShortcut();
  const sortValue = activeSort ?? sortOptions?.[0]?.value ?? '';
  // Match the renderer's colon, underscore and camel-case sort specifications.
  const descending = /^.+:desc$/i.test(sortValue) || /^.+(?:_desc|Desc)$/.test(sortValue);
  const SortDirection = descending ? ArrowDownWideNarrow : ArrowUpNarrowWide;

  const describe = (option: NonNullable<FilterBarProps['filterOptions']>[number]) => {
    const matchingAll = option.value === allFilterValue && searchValue.trim() &&
      option.count !== undefined && totalCount !== undefined;
    return matchingAll
      ? { label: '匹配', count: `${option.count} / ${totalCount}` }
      : { label: option.label, count: option.count };
  };
  const hasCount = filteredCount !== undefined || totalCount !== undefined;
  const countOnChip = filteredCount !== undefined &&
    filterOptions?.some(option => option.value === activeFilter && option.count === filteredCount);
  const countText =
    filteredCount !== undefined && totalCount !== undefined && filteredCount !== totalCount
      ? `${filteredCount} / ${totalCount} ${countUnit}`
      : `${filteredCount ?? totalCount ?? 0} ${countUnit}`;

  return (
    <div {...euAttrs} className="kwb-filter-bar" role="search">
      <div className="kwb-filter-left">
        {filterOptions && filterOptions.length > 0 && (
          <div className="kwb-filter-chips" role="group" aria-label="状态筛选">
            {filterOptions.map((option) => {
              const isActive = option.value === activeFilter;
              const { label, count } = describe(option);
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isActive}
                  className={`kwb-filter-chip${isActive ? ' kwb-filter-chip--active' : ''}`}
                  onClick={() => onFilterChange?.(option.value)}
                >
                  <span>{label}</span>
                  {count !== undefined && (
                    <span className="kwb-filter-chip-count">
                      {isActive && countOnChip
                        ? <span role="status" aria-label={countText} className="kwb-filter-count">{count}</span>
                        : count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        {filterOptions && filterOptions.length > 0 && (
          <select
            className="kwb-filter-select kwb-filter-compact"
            value={activeFilter}
            aria-label="状态筛选"
            onChange={(e) => onFilterChange?.(e.target.value)}
          >
            {filterOptions.map((option) => {
              const { label, count } = describe(option);
              return (
                <option value={option.value} key={option.value}>
                  {count === undefined ? label : `${label} · ${count} ${countUnit}`}
                </option>
              );
            })}
          </select>
        )}
      </div>

      <div className="kwb-filter-right">
        <label className="kwb-filter-search" data-filled={Boolean(searchValue)}>
          <span className="kwb-filter-search-icon" aria-hidden="true">
            <Search size={15} />
          </span>
          <input
            ref={searchRef}
            type="search"
            className="kwb-filter-search-input"
            value={searchValue}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            aria-keyshortcuts="/"
            onChange={(e) => onSearchChange(e.target.value)}
          />
          <kbd className="kwb-search-key" aria-hidden="true">/</kbd>
        </label>
        {sortOptions && sortOptions.length > 0 && (
          <div className="kwb-sort-choice" data-direction={descending ? 'desc' : 'asc'}>
            <SortDirection className="kwb-sort-direction" size={15} aria-hidden="true" />
            <select
              className="kwb-filter-select"
              value={sortValue}
              aria-label="排序方式"
              onChange={(e) => onSortChange?.(e.target.value)}
            >
              {sortOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown className="kwb-sort-chevron" size={14} aria-hidden="true" />
          </div>
        )}

        {hasCount && !countOnChip && <span role="status" className="kwb-filter-count">{countText}</span>}

        {onReset && (
          <ActionButton
            variant="ghost"
            ariaLabel="重置筛选和排序"
            title="重置筛选和排序"
            icon={<RotateCcw size={15} />}
            onClick={onReset}
          />
        )}

        {extraActions}
      </div>
    </div>
  );
}

export const EuFilterBar = FilterBar;
