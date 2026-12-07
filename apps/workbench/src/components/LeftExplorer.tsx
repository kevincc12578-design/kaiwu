import type { ComponentCategory, ComponentManifest, EUContractGraph, EUContractNode } from '@kaiwu/core-contracts';
import {
  ChevronDown,
  ChevronRight,
  Layers,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sparkles,
} from 'lucide-react';
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { WorkbenchMode } from './TopBar.js';

export interface LeftExplorerProps {
  mode: WorkbenchMode;
  collapsed: boolean;
  onToggleCollapse: () => void;
  contract: EUContractGraph | null;
  selectedEuId: string | null;
  onSelectEu: (euId: string) => void;
  components: ComponentManifest[];
  totalComponentsCount?: number;
  selectedComponentId: string | null;
  onSelectComponent: (componentId: string) => void;
  registryCategory: ComponentCategory | 'all';
  onRegistryCategoryChange: (cat: ComponentCategory | 'all') => void;
  registryQuery: string;
  onRegistryQueryChange: (q: string) => void;
}

interface FlatTreeRow {
  node: EUContractNode;
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
}

const EU_LEVEL_ORDER = ['L0', 'L1', 'L2', 'L3', 'L4', 'L5'] as const;

const EU_LEVEL_LABELS: Record<EUContractNode['level'], string> = {
  L0: '产品',
  L1: '分区',
  L2: '区域',
  L3: '组件',
  L4: '功能',
  L5: '原子',
};

const CATEGORY_LABELS: Array<{ id: ComponentCategory | 'all'; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'primitives', label: '原语' },
  { id: 'tactile-3d', label: '触感 3D' },
  { id: 'narrative-blocks', label: '叙事块' },
  { id: 'shell-patterns', label: '外壳' },
];

const ATOM_SECTION_LABELS: Array<{ key: keyof EUContractGraph['atoms']; label: string }> = [
  { key: 'surface', label: '表层' },
  { key: 'typography', label: '排版' },
  { key: 'layout', label: '布局' },
  { key: 'motion', label: '动效' },
  { key: 'spatial3d', label: '3D' },
  { key: 'narrative', label: '叙事' },
  { key: 'evidence', label: '证据' },
];

export function LeftExplorer(props: LeftExplorerProps) {
  const {
    mode,
    collapsed,
    onToggleCollapse,
    contract,
    selectedEuId,
    onSelectEu,
    components,
    totalComponentsCount,
    selectedComponentId,
    onSelectComponent,
    registryCategory,
    onRegistryCategoryChange,
    registryQuery,
    onRegistryQueryChange,
  } = props;

  const [collapsedNodes, setCollapsedNodes] = useState<Set<string>>(() => new Set());
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const flatRows = useMemo<FlatTreeRow[]>(() => {
    if (!contract) return [];
    const nodeMap = new Map(contract.nodes.map((n) => [n.id, n]));
    const rows: FlatTreeRow[] = [];
    const visited = new Set<string>();

    const walk = (id: string, depth: number, visible: boolean) => {
      if (visited.has(id)) return;
      const node = nodeMap.get(id);
      if (!node) return;
      visited.add(id);
      const hasChildren = node.childrenIds.length > 0;
      const expanded = !collapsedNodes.has(node.id);
      if (visible) rows.push({ node, depth, hasChildren, expanded });
      for (const childId of node.childrenIds) {
        walk(childId, depth + 1, visible && expanded);
      }
    };

    walk(contract.rootId, 0, true);
    // 兜底挂载任何未挂入 root 的孤立节点，保证用户可见
    for (const node of contract.nodes) {
      if (!visited.has(node.id)) {
        rows.push({ node, depth: 0, hasChildren: false, expanded: false });
      }
    }
    return rows;
  }, [contract, collapsedNodes]);

  const tabStopId = flatRows.some(({ node }) => node.id === selectedEuId) ? selectedEuId : flatRows[0]?.node.id;

  const toggleExpand = (nodeId: string) => {
    setCollapsedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const focusRowAt = (index: number) => {
    const row = flatRows[index];
    if (!row) return;
    onSelectEu(row.node.id);
    const el = itemRefs.current.get(row.node.id);
    if (el) el.focus();
  };

  const handleTreeKeyDown = (event: KeyboardEvent<HTMLDivElement>, index: number, row: FlatTreeRow) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusRowAt(Math.min(flatRows.length - 1, index + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusRowAt(Math.max(0, index - 1));
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusRowAt(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusRowAt(flatRows.length - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (row.hasChildren && !row.expanded) {
        toggleExpand(row.node.id);
      } else if (row.hasChildren && row.expanded) {
        focusRowAt(Math.min(flatRows.length - 1, index + 1));
      }
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (row.hasChildren && row.expanded) {
        toggleExpand(row.node.id);
      } else if (row.node.parentId) {
        const parentIdx = flatRows.findIndex((r) => r.node.id === row.node.parentId);
        if (parentIdx >= 0) focusRowAt(parentIdx);
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelectEu(row.node.id);
      if (row.hasChildren) toggleExpand(row.node.id);
    }
  };

  const resolvedComponentCount = totalComponentsCount ?? components.length;

  if (collapsed) {
    return (
      <aside className="kw-pane-left items-center py-2.5" aria-label="语义骨架浏览器（已折叠）">
        <button
          type="button"
          className="kw-btn p-1.5"
          onClick={onToggleCollapse}
          aria-label="展开左侧语义面板"
          title="展开左侧语义面板"
        >
          <PanelLeftOpen size={15} />
        </button>
      </aside>
    );
  }

  return (
    <aside className="kw-pane-left" aria-label={mode === 'projects' ? '语义骨架浏览器' : '活体组件浏览器'}>
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--kw-border)] shrink-0">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          {mode === 'projects' ? <Layers size={14} /> : <Sparkles size={14} />}
          <span>
            {mode === 'projects' ? 'EU 语义骨架 (L0~L5)' : `${resolvedComponentCount} 枚活体组件库`}
          </span>
        </div>
        <button
          type="button"
          className="kw-btn p-1"
          onClick={onToggleCollapse}
          aria-label="折叠左侧面板"
          title="折叠左侧面板"
        >
          <PanelLeftClose size={14} />
        </button>
      </div>

      {mode === 'projects' ? (
        contract ? (
          <div className="flex flex-col flex-1 min-h-0">
            {/* activeDomains + 7 区段原子计数 */}
            <div className="px-3 py-2.5 border-b border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] space-y-2 shrink-0">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-[var(--kw-ink-muted)]">激活领域包</span>
                <div className="flex flex-wrap gap-1">
                  {contract.activeDomains.map((dom) => (
                    <span
                      key={dom}
                      className="kw-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--kw-bg)] border border-[var(--kw-border)]"
                    >
                      {dom}
                    </span>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {ATOM_SECTION_LABELS.map((sec) => {
                  const count = Object.keys(contract.atoms[sec.key]).length;
                  return (
                    <div
                      key={sec.key}
                      className="flex items-center justify-between px-1.5 py-1 rounded text-[10px] bg-[var(--kw-bg)] border border-[var(--kw-border)]"
                      title={`${sec.key}: ${count}`}
                    >
                      <span className="text-[var(--kw-ink-muted)]">{sec.label}</span>
                      <span className="kw-mono font-semibold">{count}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* L0~L5 语义层级色阶图例 */}
            <div className="kw-eu-legend" aria-label="EU 层级色阶说明">
              {EU_LEVEL_ORDER.map((lv) => (
                <span
                  key={lv}
                  className="kw-eu-level kw-mono text-[9.5px] font-semibold px-1 py-0.25 rounded border"
                  data-level={lv}
                  title={`${lv} · ${EU_LEVEL_LABELS[lv]}`}
                >
                  {lv} {EU_LEVEL_LABELS[lv]}
                </span>
              ))}
            </div>

            {/* L0~L5 投影树 */}
            <div className="kw-scroll flex-1 p-2" role="tree" aria-label="EU 语义投影树">
              {flatRows.map((row, idx) => {
                const selected = row.node.id === selectedEuId;
                const level = row.node.level;
                const expectedLevel = row.depth <= 5 ? `L${row.depth}` : 'OVERFLOW';
                const mismatch = level !== expectedLevel;
                return (
                  <div
                    key={row.node.id}
                    ref={(el) => {
                      if (el) itemRefs.current.set(row.node.id, el);
                      else itemRefs.current.delete(row.node.id);
                    }}
                    role="treeitem"
                    aria-selected={selected}
                    aria-expanded={row.hasChildren ? row.expanded : undefined}
                    aria-level={row.depth + 1}
                    tabIndex={row.node.id === tabStopId ? 0 : -1}
                    onClick={() => onSelectEu(row.node.id)}
                    onKeyDown={(e) => handleTreeKeyDown(e, idx, row)}
                    className="flex items-center gap-1.5 px-2 py-1.5 rounded-[var(--kw-radius-sm)] cursor-pointer text-xs select-none mb-0.5"
                    style={{
                      paddingLeft: `${8 + row.depth * 14}px`,
                      background: selected ? 'var(--kw-specular)' : 'transparent',
                      border: selected ? '1px solid var(--kw-accent)' : '1px solid transparent',
                    }}
                  >
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label={row.expanded ? '收起子节点' : '展开子节点'}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (row.hasChildren) toggleExpand(row.node.id);
                      }}
                      className="w-4 h-4 inline-flex items-center justify-center text-[var(--kw-ink-muted)] shrink-0"
                    >
                      {row.hasChildren ? (
                        row.expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />
                      ) : (
                        <span className="w-1 h-1 rounded-full bg-[var(--kw-border)]" />
                      )}
                    </button>

                    <span
                      className="kw-eu-level kw-mono min-w-6 text-center text-[10px] font-semibold px-1 rounded border shrink-0"
                      data-level={level}
                      data-level-mismatch={mismatch ? 'true' : undefined}
                      title={
                        mismatch
                          ? `EU 等级异常：深度 ${row.depth}，实际 ${level}，预期 ${expectedLevel} | ${row.node.nodeKind} | ${row.node.id}`
                          : `${level} · ${EU_LEVEL_LABELS[level]} | ${row.node.nodeKind} | ${row.node.id}`
                      }
                    >
                      {mismatch ? `${level}≠${expectedLevel}` : level}
                    </span>

                    <span
                      className="truncate flex-1 font-medium"
                      title={`${row.node.name} · ${row.node.nodeKind} (${row.node.id})`}
                    >
                      {row.node.name}
                    </span>

                    {row.node.mutable === 'LOCKED' && (
                      <span
                        className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1 py-0.5 rounded bg-[var(--kw-bg)] text-[var(--kw-warn)] border border-[var(--kw-border)] shrink-0"
                        title="LOCKED 存量受保护节点"
                      >
                        <Lock size={9} />
                        LOCK
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="p-4 text-xs text-[var(--kw-ink-muted)]">正在载入项目契约…</div>
        )
      ) : (
        <div className="flex flex-col flex-1 min-h-0">
          <div className="p-2.5 border-b border-[var(--kw-border)] space-y-2 shrink-0">
            <div className="relative">
              <Search
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--kw-ink-muted)] pointer-events-none"
              />
              <input
                type="search"
                value={registryQuery}
                onChange={(e) => onRegistryQueryChange(e.target.value)}
                placeholder="检索组件名、ID 或空间层…"
                aria-label="检索活体组件"
                className="kw-input w-full"
                style={{ paddingLeft: '28px' }}
              />
            </div>

            <div className="flex flex-wrap gap-1" role="group" aria-label="按组件族筛选">
              {CATEGORY_LABELS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className="kw-pill-btn border border-[var(--kw-border)]"
                  aria-pressed={registryCategory === cat.id}
                  onClick={() => onRegistryCategoryChange(cat.id)}
                >
                  {cat.id === 'all' ? `${cat.label} (${resolvedComponentCount})` : cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="kw-scroll flex-1 p-2 space-y-1.5" role="listbox" aria-label="活体组件列表">
            {components.map((comp) => {
              const active = comp.id === selectedComponentId;
              return (
                <button
                  key={comp.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => onSelectComponent(comp.id)}
                  className="w-full text-left p-2.5 rounded-[var(--kw-radius-sm)] border transition-colors cursor-pointer"
                  style={{
                    background: active ? 'var(--kw-specular)' : 'var(--kw-surface-elevated)',
                    borderColor: active ? 'var(--kw-accent)' : 'var(--kw-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold truncate">{comp.name}</span>
                    <span className="kw-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--kw-bg)] border border-[var(--kw-border)] shrink-0">
                      {comp.spatialTier}
                    </span>
                  </div>
                  <div className="kw-mono text-[10px] text-[var(--kw-ink-muted)] truncate mt-0.5">
                    {comp.id}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-[var(--kw-ink-muted)] mt-1.5">
                    <span>{comp.category}</span>
                    <span>{comp.controls.length} 个实时滑块</span>
                  </div>
                </button>
              );
            })}
            {components.length === 0 && (
              <div className="p-3 text-center text-xs text-[var(--kw-ink-muted)]">无匹配活体组件</div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
