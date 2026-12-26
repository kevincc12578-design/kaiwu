import { RotateCcw, Search } from 'lucide-react';
import type { FilterBarProps } from '../types.js';
import { ActionButton } from './ActionButton.js';
import { useRegisterEu3Component } from './eu3Runtime.js';

export function FilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder = '搜索关键词…',
  filterOptions,
  activeFilter,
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

  const hasCount = filteredCount !== undefined || totalCount !== undefined;
  const countText =
    filteredCount !== undefined && totalCount !== undefined && filteredCount !== totalCount
      ? `${filteredCount} / ${totalCount} ${countUnit}`
      : `${filteredCount ?? totalCount ?? 0} ${countUnit}`;

  return (
    <div {...euAttrs} className="kwb-filter-bar" role="search">
      <div className="kwb-filter-left">
        <div className="kwb-filter-search">
          <span className="kwb-filter-search-icon" aria-hidden="true">
            <Search size={15} />
          </span>
          <input
            type="search"
            className="kwb-filter-search-input"
            value={searchValue}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>

        {filterOptions && filterOptions.length > 0 && (
          <div className="kwb-filter-chips" role="group" aria-label="状态筛选">
            {filterOptions.map((option) => {
              const isActive = option.value === activeFilter;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isActive}
                  className={`kwb-filter-chip${isActive ? ' kwb-filter-chip--active' : ''}`}
                  onClick={() => onFilterChange?.(option.value)}
                >
                  <span>{option.label}</span>
                  {option.count !== undefined && (
                    <span className="kwb-filter-chip-count">{option.count}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="kwb-filter-right">
        {sortOptions && sortOptions.length > 0 && (
          <select
            className="kwb-filter-select"
            value={activeSort ?? sortOptions[0]?.value ?? ''}
            aria-label="排序方式"
            onChange={(e) => onSortChange?.(e.target.value)}
          >
            {sortOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        {hasCount && <span className="kwb-filter-count">{countText}</span>}

        {onReset && (
          <ActionButton
            variant="ghost"
            size="sm"
            label="重置"
            icon={<RotateCcw size={13} />}
            onClick={onReset}
          />
        )}

        {extraActions}
      </div>
    </div>
  );
}

export const EuFilterBar = FilterBar;
