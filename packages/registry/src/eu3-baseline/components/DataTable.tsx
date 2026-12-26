import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { KeyboardEvent } from 'react';
import type { DataTableColumn, DataTableProps } from '../types.js';
import { EmptyState } from './EmptyState.js';
import { cx, useRegisterEu3Component } from './eu3Runtime.js';

export function DataTable<TRow>({
  columns,
  rows,
  getRowKey,
  selectedRowKey = null,
  onSelectRow,
  sortState = null,
  onSortChange,
  density = 'comfortable',
  emptyTitle = '暂无匹配记录',
  emptyDescription = '当前条件下未找到数据，请调整筛选条件或新建条目。',
  emptyAction,
  emptyEuId,
  caption,
  euId,
  euLabel,
  euEvidence,
  euMutability,
  euLevel,
  euMetaSlot,
}: DataTableProps<TRow>) {
  const fallbackLabel = caption ?? '标准数据表';
  const euAttrs = useRegisterEu3Component(
    'DataTable',
    { euId, euLabel: euLabel ?? fallbackLabel, euEvidence, euMutability, euLevel, euMetaSlot },
    fallbackLabel,
  );

  const handleSort = (column: DataTableColumn<TRow>) => {
    if (!column.sortable || !onSortChange) return;
    const direction =
      sortState?.columnKey === column.key && sortState.direction === 'asc' ? 'desc' : 'asc';
    onSortChange({ columnKey: column.key, direction });
  };

  const handleRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, row: TRow) => {
    if (onSelectRow && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      onSelectRow(row);
    }
  };

  if (rows.length === 0) {
    return (
      <div {...euAttrs}>
        <EmptyState
          euId={emptyEuId}
          title={emptyTitle}
          description={emptyDescription}
          secondaryAction={emptyAction}
          compact={density === 'compact'}
        />
      </div>
    );
  }

  return (
    <div {...euAttrs} className="kwb-table-wrap">
      <div className="kwb-table-scroll">
        <table className="kwb-table">
          {caption && <caption className="kwb-sr-only">{caption}</caption>}
          <thead>
            <tr>
              {columns.map((col) => {
                const isSorted = sortState?.columnKey === col.key;
                const isAsc = sortState?.direction === 'asc';
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={isSorted ? (isAsc ? 'ascending' : 'descending') : undefined}
                    className={cx(
                      'kwb-th',
                      col.align && col.align !== 'left' && `kwb-th--${col.align}`,
                      col.width && col.width !== 'auto' && `kwb-col--${col.width}`,
                    )}
                  >
                    {col.sortable && onSortChange ? (
                      <button type="button" className="kwb-th-btn" onClick={() => handleSort(col)}>
                        <span>{col.header}</span>
                        {isSorted ? (
                          isAsc ? (
                            <ArrowUp size={12} aria-hidden="true" />
                          ) : (
                            <ArrowDown size={12} aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown size={12} aria-hidden="true" className="kwb-subtle" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const rowKey = getRowKey(row);
              const isSelected = selectedRowKey !== null && rowKey === selectedRowKey;
              return (
                <tr
                  key={rowKey}
                  className={cx(
                    'kwb-tr',
                    onSelectRow && 'kwb-tr--clickable',
                    isSelected && 'kwb-tr--selected',
                  )}
                  tabIndex={onSelectRow ? 0 : undefined}
                  aria-selected={onSelectRow ? isSelected : undefined}
                  onClick={onSelectRow ? () => onSelectRow(row) : undefined}
                  onKeyDown={onSelectRow ? (e) => handleRowKeyDown(e, row) : undefined}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cx(
                        'kwb-td',
                        density === 'compact' && 'kwb-td--compact',
                        col.mono && 'kwb-td--mono',
                        col.align && col.align !== 'left' && `kwb-td--${col.align}`,
                      )}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export const EuDataTable = DataTable;
