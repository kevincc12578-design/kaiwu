import {
  EU3_META_SLOT_LABELS,
  EU3_VISUAL_BUCKETS,
  EU3_VISUAL_BUCKET_META,
  projectContractToEu3,
  summarizeEu3EpistemicBucket,
  toEu3VisualBucket,
  type ComponentCategory,
  type ComponentManifest,
  type EUContractGraph,
  type EUContractNode,
  type Eu3MetaSlot,
  type Eu3Projection,
  type Eu3Unit,
} from '@kaiwu/core-contracts';
import {
  ChevronDown,
  ChevronRight,
  FolderOpen,
  Layers,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sparkles,
} from 'lucide-react';
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Eu3BaselineManifestDto } from '../lib/api-client.js';
import { useOptionalShellHost } from '../lib/pending-changeset.js';
import type { WorkbenchMode } from './TopBar.js';

export type RegistryCategoryFilter = ComponentCategory | 'all' | 'eu3-baseline' | 'work-parts';

export interface LeftExplorerProps {
  mode: WorkbenchMode;
  collapsed: boolean;
  onToggleCollapse: () => void;
  contract: EUContractGraph | null;
  selectedEuId: string | null;
  onSelectEu: (euId: string) => void;
  components: ComponentManifest[];
  totalComponentsCount?: number;
  onOpenLibrary?: () => void;
  workCount?: number;
  parts?: {
    sources: readonly { projectId: string; title: string; count: number }[];
    source: string;
    onFilter: (projectId: string) => void;
  };
  selectedComponentId: string | null;
  onSelectComponent: (componentId: string) => void;
  registryCategory: RegistryCategoryFilter;
  onRegistryCategoryChange: (cat: RegistryCategoryFilter) => void;
  registryQuery: string;
  onRegistryQueryChange: (q: string) => void;
  eu3BaselineManifests?: readonly Eu3BaselineManifestDto[];
  selectedEu3BaselineId?: string | null;
  onSelectEu3Baseline?: (baselineId: string) => void;
  eu3Projection?: Eu3Projection | null;
  defaultViewMode?: 'tree' | 'skeleton';
}

interface FlatTreeRow {
  node: EUContractNode;
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
}

interface FlatEu3Row {
  unit: Eu3Unit;
  depth: number;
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

const EU3_SLOT_SHORT: Record<Eu3MetaSlot, string> = {
  work: '作品',
  surface: '画布',
  region: '分区',
  subject: '主体',
  content: '内容',
  decorator: '饰件',
};

const EU3_TRAIT_SHORT: Record<string, { short: string; label: string }> = {
  geometry: { short: '几', label: '几何 geometry' },
  typography: { short: '排', label: '排版 typography' },
  appearance: { short: '外', label: '外观 appearance' },
  lockGuard: { short: '锁', label: '锁区 lockGuard' },
  provenance: { short: '溯', label: '溯源 provenance' },
  motionRig: { short: '动', label: '动效 motionRig' },
  variantLink: { short: '变', label: '变体 variantLink' },
  interactionFsm: { short: '态', label: '状态机 interactionFsm' },
};

const CATEGORY_LABELS: ReadonlyArray<{ id: RegistryCategoryFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'work-parts', label: '作品组件' },
  { id: 'primitives', label: '原语' },
  { id: 'tactile-3d', label: '触感 3D' },
  { id: 'narrative-blocks', label: '叙事块' },
  { id: 'shell-patterns', label: '外壳' },
  { id: 'eu3-baseline', label: 'EU 基线' },
];

const ATOM_SECTION_LABELS: ReadonlyArray<{ key: keyof EUContractGraph['atoms']; label: string }> = [
  { key: 'surface', label: '表层' },
  { key: 'typography', label: '排版' },
  { key: 'layout', label: '布局' },
  { key: 'motion', label: '动效' },
  { key: 'spatial3d', label: '3D' },
  { key: 'narrative', label: '叙事' },
  { key: 'evidence', label: '证据' },
];

export interface Eu3OutlineListProps {
  projection: Eu3Projection | null;
  selectedEid: string | null;
  onSelect: (unit: Eu3Unit) => void;
}

export function Eu3OutlineList({ projection, selectedEid, onSelect }: Eu3OutlineListProps) {
  const flatUnits = useMemo<FlatEu3Row[]>(() => {
    if (!projection || projection.units.length === 0) return [];
    const byEid = new Map(projection.units.map((u) => [u.identity.eid, u]));
    const rows: FlatEu3Row[] = [];
    const visited = new Set<string>();

    const walk = (eid: string, depth: number) => {
      const unit = !visited.has(eid) ? byEid.get(eid) : undefined;
      if (!unit) return;
      visited.add(eid);
      rows.push({ unit, depth });
      for (const childEid of unit.childrenEids) walk(childEid, depth + 1);
    };

    if (projection.rootEid) walk(projection.rootEid, 0);
    for (const unit of projection.units) {
      if (!visited.has(unit.identity.eid)) rows.push({ unit, depth: 0 });
    }
    return rows;
  }, [projection]);

  const epistemicSummary = useMemo(
    () => (projection ? summarizeEu3EpistemicBucket(projection) : null),
    [projection],
  );

  if (!projection || flatUnits.length === 0) {
    return (
      <div className="p-3 text-xs text-[var(--kw-ink-muted)]">
        当前镜头暂无可投影的 EU 3.0 骨相单元。
      </div>
    );
  }

  const gapCount = projection.migrationGaps.length;

  return (
    <div className="kw-eu3-outline kw-scroll flex-1" role="listbox" aria-label="EU 3.0 骨相大纲">
      <div className="kw-eu3-summary-strip">
        <span className="kw-mono">6 槽骨相</span>
        <div className="flex items-center gap-1.5">
          {epistemicSummary && (
            <span className="inline-flex items-center gap-1" aria-label="五态证据统计">
              {EU3_VISUAL_BUCKETS.map((bucket) => {
                const count = epistemicSummary.counts[bucket];
                return count > 0 ? (
                  <span
                    key={bucket}
                    className="inline-flex items-center gap-0.5 kw-mono text-[10px]"
                    title={`${EU3_VISUAL_BUCKET_META[bucket].labelZh}: ${count}`}
                  >
                    <span className="kw-eu3-dot" data-eu3-state={bucket} aria-hidden="true" />
                    <span>{EU3_VISUAL_BUCKET_META[bucket].labelZh} {count}</span>
                  </span>
                ) : null;
              })}
            </span>
          )}
          {gapCount > 0 && (
            <span
              className="kw-badge kw-badge-warn kw-mono"
              style={{ padding: '1px 5px', fontSize: '9.5px' }}
              title={projection.migrationGaps
                .slice(0, 8)
                .map((g) => `[${g.status}] ${g.eid}.${g.field}: ${g.detail}`)
                .join('\n')}
            >
              缺口 {gapCount}
            </span>
          )}
        </div>
      </div>

      {flatUnits.map(({ unit, depth }) => {
        const selected = selectedEid === unit.identity.eid || selectedEid === unit.identity.oid;
        const bucket = toEu3VisualBucket(unit.guard.status);
        const lockGuard = unit.traits.lockGuard;
        const traitKeys = Object.keys(unit.traits).filter(
          (k) => unit.traits[k as keyof typeof unit.traits] !== undefined && k !== 'lockGuard',
        );

        return (
          <button
            key={unit.identity.eid}
            type="button"
            role="option"
            aria-selected={selected}
            className="kw-eu3-row"
            data-eu-id={unit.identity.oid}
            data-eu3-eid={unit.identity.eid}
            data-meta-slot={unit.metaSlot}
            style={{ paddingLeft: `${8 + Math.min(depth, 5) * 12}px` }}
            onClick={() => onSelect(unit)}
          >
            <span
              className="kw-eu3-dot"
              data-eu3-state={bucket}
              title={`${EU3_VISUAL_BUCKET_META[bucket].labelZh} · ${unit.guard.reason}`}
            />
            <span
              className="kw-eu3-slot-tag"
              data-meta-slot={unit.metaSlot}
              title={`元槽位 ${unit.metaSlot} (${EU3_META_SLOT_LABELS[unit.metaSlot]}) · ${unit.level} · ${unit.domainTag}`}
            >
              {EU3_SLOT_SHORT[unit.metaSlot]}
            </span>
            <span
              className="truncate flex-1 font-medium"
              title={`${unit.displayName} · ${unit.domainTag} (${unit.identity.oid})`}
            >
              {unit.displayName}
            </span>
            {traitKeys.length > 0 && (
              <span className="kw-eu3-trait-strip" aria-hidden="true">
                {traitKeys.slice(0, 3).map((key) => {
                  const meta = EU3_TRAIT_SHORT[key] ?? {
                    short: key.slice(0, 1).toUpperCase(),
                    label: key,
                  };
                  return (
                    <span key={key} className="kw-eu3-trait-chip" title={meta.label}>
                      {meta.short}
                    </span>
                  );
                })}
              </span>
            )}
            {lockGuard?.mutability === 'LOCKED' && (
              <span
                className="kw-eu3-lock-badge"
                title={`锁区保护：${lockGuard.rationale?.trim() || '存量受保护锁区'}`}
              >
                <Lock size={9} aria-hidden="true" />
                <span>锁</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function RegistryOptionCard({
  active,
  baselineId,
  title,
  badgeRight,
  subtitle,
  metaLeft,
  metaRight,
  onClick,
}: {
  readonly active: boolean;
  readonly baselineId?: string;
  readonly title: string;
  readonly badgeRight: ReactNode;
  readonly subtitle: string;
  readonly metaLeft: ReactNode;
  readonly metaRight: ReactNode;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      data-eu3-baseline-id={baselineId}
      onClick={onClick}
      className="w-full text-left p-2.5 rounded-[var(--kw-radius-sm)] border transition-colors cursor-pointer"
      style={{
        background: active ? 'var(--kw-specular)' : 'var(--kw-surface-elevated)',
        borderColor: active ? 'var(--kw-accent)' : 'var(--kw-border)',
      }}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-xs font-semibold truncate">{title}</span>
        {badgeRight}
      </div>
      <div className="kw-mono text-[10px] text-[var(--kw-ink-muted)] truncate mt-0.5">{subtitle}</div>
      <div className="flex items-center justify-between text-[10px] text-[var(--kw-ink-muted)] mt-1.5">
        {metaLeft}
        {metaRight}
      </div>
    </button>
  );
}

export function LeftExplorer({
  mode,
  collapsed,
  onToggleCollapse,
  contract,
  selectedEuId,
  onSelectEu,
  components,
  totalComponentsCount,
  onOpenLibrary,
  workCount,
  parts,
  selectedComponentId,
  onSelectComponent,
  registryCategory,
  onRegistryCategoryChange,
  registryQuery,
  onRegistryQueryChange,
  eu3BaselineManifests = [],
  selectedEu3BaselineId = null,
  onSelectEu3Baseline,
  eu3Projection,
  defaultViewMode = 'tree',
}: LeftExplorerProps) {
  const shellHost = useOptionalShellHost();
  const [viewMode, setViewMode] = useState<'tree' | 'skeleton'>(defaultViewMode);
  const [collapsedNodes, setCollapsedNodes] = useState<Set<string>>(() => new Set());
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const localContractProjection = useMemo<Eu3Projection | null>(
    () => (contract ? projectContractToEu3(contract) : null),
    [contract],
  );

  const activeProjection =
    eu3Projection ?? shellHost?.activeEu3Projection ?? localContractProjection;
  const isEu3AssemblyProjection = Boolean(
    activeProjection?.units.some((unit) => unit.domainSource === 'eu3_assembly'),
  );

  const filteredEu3Baseline = useMemo(() => {
    const q = registryQuery.trim().toLowerCase();
    if (!q) return eu3BaselineManifests;
    return eu3BaselineManifests.filter((item) =>
      `${item.id} ${item.displayName} ${item.exportName} ${item.aliasName} ${item.layer} ${item.metaSlot} ${item.archetypeId ?? ''} ${item.description}`
        .toLowerCase()
        .includes(q),
    );
  }, [eu3BaselineManifests, registryQuery]);

  const eu3UnitByOid = useMemo(() => {
    const map = new Map<string, Eu3Unit>();
    for (const unit of activeProjection?.units ?? []) {
      map.set(unit.identity.oid, unit);
      map.set(unit.identity.eid, unit);
    }
    return map;
  }, [activeProjection]);

  const flatRows = useMemo<FlatTreeRow[]>(() => {
    if (!contract) return [];
    const nodeMap = new Map(contract.nodes.map((n) => [n.id, n]));
    const rows: FlatTreeRow[] = [];
    const visited = new Set<string>();

    const walk = (id: string, depth: number, visible: boolean) => {
      const node = !visited.has(id) ? nodeMap.get(id) : undefined;
      if (!node) return;
      visited.add(id);
      const hasChildren = node.childrenIds.length > 0;
      const expanded = !collapsedNodes.has(node.id);
      if (visible) rows.push({ node, depth, hasChildren, expanded });
      for (const childId of node.childrenIds) walk(childId, depth + 1, visible && expanded);
    };

    walk(contract.rootId, 0, true);
    for (const node of contract.nodes) {
      if (!visited.has(node.id)) {
        rows.push({ node, depth: 0, hasChildren: false, expanded: false });
      }
    }
    return rows;
  }, [contract, collapsedNodes]);

  const tabStopId = flatRows.some(({ node }) => node.id === selectedEuId)
    ? selectedEuId
    : flatRows[0]?.node.id;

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
    itemRefs.current.get(row.node.id)?.focus();
  };

  const handleTreeKeyDown = (
    event: KeyboardEvent<HTMLDivElement>,
    index: number,
    row: FlatTreeRow,
  ) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        focusRowAt(Math.min(flatRows.length - 1, index + 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        focusRowAt(Math.max(0, index - 1));
        break;
      case 'Home':
        event.preventDefault();
        focusRowAt(0);
        break;
      case 'End':
        event.preventDefault();
        focusRowAt(flatRows.length - 1);
        break;
      case 'ArrowRight':
        event.preventDefault();
        if (row.hasChildren) {
          if (!row.expanded) toggleExpand(row.node.id);
          else focusRowAt(Math.min(flatRows.length - 1, index + 1));
        }
        break;
      case 'ArrowLeft':
        event.preventDefault();
        if (row.hasChildren && row.expanded) {
          toggleExpand(row.node.id);
        } else if (row.node.parentId) {
          const parentIdx = flatRows.findIndex((r) => r.node.id === row.node.parentId);
          if (parentIdx >= 0) focusRowAt(parentIdx);
        }
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        onSelectEu(row.node.id);
        if (row.hasChildren) toggleExpand(row.node.id);
        break;
    }
  };

  const resultCount = registryCategory === 'eu3-baseline' ? filteredEu3Baseline.length : components.length;
  const hasFilter = registryCategory !== 'all' || Boolean(registryQuery.trim());
  const resolvedComponentCount = totalComponentsCount ?? components.length;

  const domainSummaryTooltip = useMemo(() => {
    if (!contract) return '';
    const atoms = ATOM_SECTION_LABELS.map(
      (sec) => `${sec.label}:${Object.keys(contract.atoms[sec.key]).length}`,
    ).join(' · ');
    return `激活领域包：${contract.activeDomains.join(', ')}\n原子统计：${atoms}`;
  }, [contract]);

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
          <span className="kw-compact-label">{mode === 'projects' ? '展开 EU 大纲' : '展开组件库'}</span>
        </button>
      </aside>
    );
  }

  return (
    <aside
      className="kw-pane-left"
      aria-label={mode === 'projects' ? '语义骨架浏览器' : '活体组件浏览器'}
    >
      <div className="kw-left-header" data-testid="kw-left-header">
        <div className="kw-left-header__title">
          {mode === 'projects' ? <Layers size={13} /> : <Sparkles size={13} />}
          <span className="truncate">
            {mode === 'projects' ? 'EU 大纲' : registryQuery.trim() || (registryCategory !== 'all' && registryCategory !== 'eu3-baseline')
              ? `筛选结果 (${resultCount})` : registryCategory === 'eu3-baseline' ? '基线组件' : '活体组件'}
          </span>
          {mode === 'projects' && contract && contract.activeDomains.length > 0 && (
            <span className="kw-left-domain-chip kw-mono" title={domainSummaryTooltip}>
              {contract.activeDomains[0]}
              {contract.activeDomains.length > 1 ? `+${contract.activeDomains.length - 1}` : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {mode === 'projects' && (
            <div className="kw-pill-group kw-left-view-switch" role="group" aria-label="EU 视图切换">
              {(
                [
                  ['skeleton', '骨相', 'EU 3.0 封闭六元槽骨相大纲'],
                  ['tree', '树', 'L0~L5 绝对参照层次树'],
                ] as const
              ).map(([id, label, title]) => (
                <button
                  key={id}
                  type="button"
                  className="kw-pill-btn"
                  aria-pressed={viewMode === id}
                  onClick={() => setViewMode(id)}
                  title={title}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            className="kw-btn p-1"
            onClick={onToggleCollapse}
            aria-label="折叠左侧面板"
            title="折叠左侧面板"
          >
            <PanelLeftClose size={13} />
          </button>
        </div>
      </div>

      {mode === 'projects' ? (
        contract || activeProjection ? (
          <div className="flex flex-col flex-1 min-h-0">
            {contract && (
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
            )}

            {viewMode === 'skeleton' || !contract ? (
              <Eu3OutlineList
                projection={activeProjection}
                selectedEid={shellHost?.selectedEu3Eid ?? selectedEuId}
                onSelect={(unit) => {
                  shellHost?.setSelectedEu3Eid(unit.identity.eid);
                  onSelectEu(isEu3AssemblyProjection ? unit.identity.eid : unit.identity.oid);
                }}
              />
            ) : (
              <div className="kw-scroll flex-1 p-2" role="tree" aria-label="EU 语义投影树">
                {flatRows.map((row, idx) => {
                  const selected = row.node.id === selectedEuId;
                  const level = row.node.level;
                  const expectedLevel = row.depth <= 5 ? `L${row.depth}` : 'OVERFLOW';
                  const mismatch = level !== expectedLevel;
                  const projected = eu3UnitByOid.get(row.node.id);
                  const bucket = projected ? toEu3VisualBucket(projected.guard.status) : null;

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
                      onClick={() => {
                        if (projected) shellHost?.setSelectedEu3Eid(projected.identity.eid);
                        onSelectEu(row.node.id);
                      }}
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
                          row.expanded ? (
                            <ChevronDown size={12} />
                          ) : (
                            <ChevronRight size={12} />
                          )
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

                      {isEu3AssemblyProjection && projected && (
                        <span
                          className="kw-eu3-slot-tag"
                          data-meta-slot={projected.metaSlot}
                          title={`元槽位 ${projected.metaSlot} (${EU3_META_SLOT_LABELS[projected.metaSlot]})`}
                        >
                          {EU3_SLOT_SHORT[projected.metaSlot]}
                        </span>
                      )}

                      <span
                        className="truncate flex-1 font-medium"
                        title={`${row.node.name} · ${row.node.nodeKind} (${row.node.id})`}
                      >
                        {row.node.name}
                      </span>

                      {bucket && projected && (
                        <span
                          className="kw-eu3-dot"
                          data-eu3-state={bucket}
                          title={`${EU3_VISUAL_BUCKET_META[bucket].labelZh} · ${projected.guard.reason}`}
                        />
                      )}

                      {row.node.mutable === 'LOCKED' && (
                        <span className="kw-eu3-lock-badge" data-mutability={row.node.mutable} title={projected?.traits.lockGuard?.rationale || '此单元已锁定，仅可查看'}>
                          <Lock size={9} />
                          已锁定
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="p-4 text-xs text-[var(--kw-ink-muted)]">正在载入项目契约…</div>
        )
      ) : (
        <div className="flex flex-col flex-1 min-h-0">
          <div className="p-2.5 border-b border-[var(--kw-border)] space-y-2 shrink-0">
            {onOpenLibrary && (
              <button type="button" className="kw-btn w-full" onClick={onOpenLibrary}>
                <FolderOpen size={14} aria-hidden="true" />整页作品
                <span className="kw-mono ml-auto">{workCount}</span>
              </button>
            )}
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
              {CATEGORY_LABELS.filter(cat => cat.id !== 'work-parts' || parts?.sources.length).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className="kw-pill-btn border border-[var(--kw-border)]"
                  data-registry-category={cat.id}
                  aria-pressed={registryCategory === cat.id}
                  onClick={() => onRegistryCategoryChange(cat.id)}
                >
                  {cat.id === 'work-parts'
                    ? `${cat.label} (${parts?.sources.reduce((sum, entry) => sum + entry.count, 0)})`
                    : cat.id === 'all'
                    ? `${cat.label} (${resolvedComponentCount})`
                    : cat.id === 'eu3-baseline' && eu3BaselineManifests.length > 0
                      ? `${cat.label} (${eu3BaselineManifests.length})`
                      : cat.label}
                </button>
              ))}
              {hasFilter && (
                <button
                  type="button"
                  className="kw-btn"
                  onClick={() => {
                    onRegistryQueryChange('');
                    onRegistryCategoryChange('all');
                  }}
                >
                  重置筛选
                </button>
              )}
            </div>
            {parts && registryCategory === 'work-parts' && (
              <div className="kw-work-source">
                <select className="kw-select" aria-label="按原作筛选" value={parts.source}
                  onChange={event => parts.onFilter(event.currentTarget.value)}>
                  <option value="">全部作品来源</option>
                  {parts.sources.map(entry => <option key={entry.projectId} value={entry.projectId}>
                    {entry.title} ({entry.count})
                  </option>)}
                </select>

              </div>
            )}
          </div>

          <div
            className="kw-scroll flex-1 p-2 space-y-1.5"
            role="listbox"
            aria-label={registryCategory === 'eu3-baseline' ? 'EU 基线组件列表' : '活体组件列表'}
          >
            {registryCategory === 'eu3-baseline' ? (
              filteredEu3Baseline.length > 0 ? (
                filteredEu3Baseline.map((item) => (
                  <RegistryOptionCard
                    key={item.id}
                    active={item.id === selectedEu3BaselineId}
                    baselineId={item.id}
                    title={item.displayName}
                    badgeRight={
                      <span className="inline-flex items-center gap-1 shrink-0">
                        <span className="kw-eu3-slot-tag" data-meta-slot={item.metaSlot}>
                          {EU3_SLOT_SHORT[item.metaSlot]}
                        </span>
                        <span className="kw-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--kw-bg)] border border-[var(--kw-border)]">
                          {item.layer}
                        </span>
                      </span>
                    }
                    subtitle={`${item.exportName} · ${item.id}`}
                    metaLeft={<span className="kw-mono truncate">{item.archetypeId ?? '通用原子原语'}</span>}
                    metaRight={<span className="shrink-0">{item.defaultMutability}</span>}
                    onClick={() => onSelectEu3Baseline?.(item.id)}
                  />
                ))
              ) : (
                <div className="p-3 text-center text-xs text-[var(--kw-ink-muted)]">无匹配 EU 基线组件</div>
              )
            ) : components.length > 0 ? (
              components.map((comp) => (
                <RegistryOptionCard
                  key={comp.id}
                  active={comp.id === selectedComponentId}
                  title={comp.name}
                  badgeRight={
                    <span className="kw-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--kw-bg)] border border-[var(--kw-border)] shrink-0">
                      {comp.spatialTier}
                    </span>
                  }
                  subtitle={comp.id}
                  metaLeft={<span>{comp.category}</span>}
                  metaRight={<span>{comp.controls.length} 个参数</span>}
                  onClick={() => onSelectComponent(comp.id)}
                />
              ))
            ) : (
              <div className="p-3 text-center text-xs text-[var(--kw-ink-muted)]">无匹配活体组件</div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
