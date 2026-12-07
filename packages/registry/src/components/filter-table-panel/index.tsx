import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { clamp } from '../../shared/hooks.js';

export interface TableRecord {
  id: string;
  name: string;
  domain: string;
  status: 'pass' | 'review' | 'blocked';
  latencyMs: number;
}

export interface FilterTablePanelProps {
  euId?: string;
  density?: 'compact' | 'default' | 'relaxed';
  pageSize?: number;
  rows?: TableRecord[];
  onExportCsv?: (csvContent: string, rowCount: number) => void;
}

const DEFAULT_ROWS: TableRecord[] = [
  { id: 'EU-101', name: '主导航磁吸侧轨', domain: 'uiux', status: 'pass', latencyMs: 14 },
  { id: 'EU-102', name: '单 Canvas 3D 棱镜舞台', domain: '3d', status: 'pass', latencyMs: 19 },
  { id: 'EU-103', name: '滚动叙事视差头图', domain: 'web', status: 'pass', latencyMs: 11 },
  { id: 'EU-104', name: '全局命令面板焦点回路', domain: 'uiux', status: 'review', latencyMs: 16 },
  { id: 'EU-105', name: '弥散光增益旋钮控件', domain: 'kit', status: 'pass', latencyMs: 9 },
  { id: 'EU-106', name: '3D 折叠文件夹卡片组', domain: 'kit', status: 'pass', latencyMs: 12 },
  { id: 'EU-107', name: '圆柱环面深度轮播', domain: '3d', status: 'review', latencyMs: 21 },
  { id: 'EU-108', name: '离线单文件 HTML 导出器', domain: 'uiux', status: 'pass', latencyMs: 38 },
  { id: 'EU-109', name: '高密指标折线卡', domain: 'kit', status: 'pass', latencyMs: 8 },
  { id: 'EU-110', name: '外部未签认假设项', domain: 'uiux', status: 'blocked', latencyMs: 27 },
];

export function buildFilteredCsv(records: TableRecord[]): string {
  const header = ['id', 'name', 'domain', 'status', 'latency_ms'];
  const lines = [
    header.join(','),
    ...records.map((r) =>
      [r.id, r.name, r.domain, r.status, String(r.latencyMs)]
        .map((cell) => `"${cell.replace(/"/g, '""')}"`)
        .join(','),
    ),
  ];
  return lines.join('\n');
}

const STATUS_META: Record<TableRecord['status'], { label: string; color: string }> = {
  pass: { label: '已通过', color: 'var(--kw-pass)' },
  review: { label: '待核查', color: 'var(--kw-warn)' },
  blocked: { label: '已阻断', color: 'var(--kw-fail)' },
};

export function FilterTablePanel({
  euId = 'eu_filter_table_panel',
  density = 'default',
  pageSize = 6,
  rows = DEFAULT_ROWS,
  onExportCsv,
}: FilterTablePanelProps): React.ReactElement {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TableRecord['status']>('all');
  const [page, setPage] = useState(0);
  const [exportedCount, setExportedCount] = useState<number | null>(null);

  const safePageSize = Math.round(clamp(Number(pageSize) || 6, 4, 12));
  const cellPad = density === 'compact' ? '6px 10px' : density === 'relaxed' ? '14px 12px' : '10px 12px';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      const matchStatus = statusFilter === 'all' || r.status === statusFilter;
      const matchQuery =
        !q ||
        r.id.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.domain.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [rows, query, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / safePageSize));
  const safePage = Math.min(page, totalPages - 1);
  const visibleRows = filtered.slice(safePage * safePageSize, (safePage + 1) * safePageSize);

  const handleExport = () => {
    const csv = buildFilteredCsv(filtered);
    setExportedCount(filtered.length);
    onExportCsv?.(csv, filtered.length);
    if (typeof window !== 'undefined' && typeof Blob !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kaiwu-table-${statusFilter}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 400);
    }
  };

  return (
    <section
      data-eu-id={euId}
      data-filter-status={statusFilter}
      data-filtered-count={String(filtered.length)}
      className="kw-root"
      aria-label="合约条目筛选表"
      style={{
        width: '100%',
        maxWidth: '100%',
        padding: 16,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flex: '1 1 180px',
            minWidth: 0,
            padding: '7px 10px',
            borderRadius: 'var(--kw-radius-md)',
            border: '1px solid var(--kw-border)',
            background: 'var(--kw-surface-elevated)',
          }}
        >
          <Search size={14} aria-hidden="true" style={{ color: 'var(--kw-ink-muted)', flexShrink: 0 }} />
          <input
            type="search"
            aria-label="关键词搜索表格"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder="搜索 ID、名称或领域..."
            style={{
              width: '100%',
              minWidth: 0,
              border: 'none',
              background: 'transparent',
              color: 'var(--kw-ink)',
              fontSize: 13,
              outline: 'none',
            }}
          />
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          {(['all', 'pass', 'review', 'blocked'] as const).map((st) => {
            const active = statusFilter === st;
            const label = st === 'all' ? '全部' : STATUS_META[st].label;
            return (
              <button
                key={st}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setStatusFilter(st);
                  setPage(0);
                }}
                style={{
                  padding: '6px 10px',
                  borderRadius: 'var(--kw-radius-sm)',
                  border: '1px solid var(--kw-border)',
                  background: active ? 'var(--kw-accent)' : 'var(--kw-surface-elevated)',
                  color: active ? 'var(--kw-accent-ink)' : 'var(--kw-ink)',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={handleExport}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 12px',
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-surface-elevated)',
              color: 'var(--kw-ink)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Download size={13} aria-hidden="true" />
            <span>导出 CSV ({filtered.length})</span>
          </button>
        </div>
      </div>

      <div style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, minWidth: 300 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--kw-border)', color: 'var(--kw-ink-muted)', textAlign: 'left' }}>
              <th style={{ padding: cellPad, fontFamily: 'var(--kw-font-mono)', fontSize: 11 }}>ID</th>
              <th style={{ padding: cellPad, fontSize: 12 }}>模块名称</th>
              <th style={{ padding: cellPad, fontSize: 12 }}>赛道</th>
              <th style={{ padding: cellPad, fontSize: 12 }}>门禁状态</th>
              <th style={{ padding: cellPad, fontSize: 12, textAlign: 'right' }}>耗时</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => {
              const meta = STATUS_META[row.status];
              return (
                <tr key={row.id} style={{ borderBottom: '1px solid var(--kw-border)' }}>
                  <td style={{ padding: cellPad, fontFamily: 'var(--kw-font-mono)', fontSize: 12, whiteSpace: 'nowrap' }}>
                    {row.id}
                  </td>
                  <td style={{ padding: cellPad, fontWeight: 600 }}>{row.name}</td>
                  <td style={{ padding: cellPad, fontFamily: 'var(--kw-font-mono)', fontSize: 12, color: 'var(--kw-ink-muted)' }}>
                    {row.domain}
                  </td>
                  <td style={{ padding: cellPad, whiteSpace: 'nowrap' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 12,
                        fontWeight: 600,
                        color: meta.color,
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{ width: 7, height: 7, borderRadius: '50%', background: meta.color }}
                      />
                      {meta.label}
                    </span>
                  </td>
                  <td
                    style={{
                      padding: cellPad,
                      textAlign: 'right',
                      fontFamily: 'var(--kw-font-mono)',
                      fontVariantNumeric: 'tabular-nums',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {row.latencyMs}ms
                  </td>
                </tr>
              );
            })}
            {visibleRows.length === 0 && (
              <tr>
                <td colSpan={5} style={{ padding: 20, textAlign: 'center', color: 'var(--kw-ink-muted)' }}>
                  当前筛选条件下无匹配记录
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <footer
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          fontSize: 12,
          color: 'var(--kw-ink-muted)',
        }}
      >
        <span style={{ fontFamily: 'var(--kw-font-mono)', fontVariantNumeric: 'tabular-nums' }}>
          共 {filtered.length} 条 · 第 {safePage + 1}/{totalPages} 页
          {exportedCount !== null ? ` · 已导出 ${exportedCount} 行` : ''}
        </span>
        <div style={{ display: 'inline-flex', gap: 6 }}>
          <button
            type="button"
            disabled={safePage <= 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            style={{
              padding: '4px 10px',
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-surface-elevated)',
              color: 'var(--kw-ink)',
              cursor: safePage <= 0 ? 'not-allowed' : 'pointer',
              opacity: safePage <= 0 ? 0.45 : 1,
            }}
          >
            上一页
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            style={{
              padding: '4px 10px',
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-surface-elevated)',
              color: 'var(--kw-ink)',
              cursor: safePage >= totalPages - 1 ? 'not-allowed' : 'pointer',
              opacity: safePage >= totalPages - 1 ? 0.45 : 1,
            }}
          >
            下一页
          </button>
        </div>
      </footer>
    </section>
  );
}

export default FilterTablePanel;
