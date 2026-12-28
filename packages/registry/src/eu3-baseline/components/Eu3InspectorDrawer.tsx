import {
  EU3_META_SLOTS,
  EU3_META_SLOT_LABELS,
  epistemicToAssemblyTone,
  eu3LevelIndex,
  summarizeEu3EpistemicBucket,
  validateEu3Projection,
  type Eu3MetaSlot,
} from '@kaiwu/core-contracts/eu3';
import { CheckCircle2, Layers, ShieldAlert, X } from 'lucide-react';
import { useId, useMemo, useRef } from 'react';
import type { Eu3InspectorDrawerProps } from '../types.js';
import { StatusBadge } from './StatusBadge.js';
import {
  composeRuntimeEu3Projection,
  cx,
  useDrawerLifecycle,
  useEu3RuntimeNodes,
} from './eu3Runtime.js';

export function Eu3InspectorDrawer({
  inspectorMeta,
  open,
  onClose,
  projection,
  validation,
  runtimeNodes,
  pageTitle = '当前业务工作区',
}: Eu3InspectorDrawerProps) {
  const liveNodes = useEu3RuntimeNodes();
  const effectiveRuntimeNodes = runtimeNodes ?? liveNodes;

  const activeProjection = useMemo(
    () => projection ?? composeRuntimeEu3Projection(pageTitle, effectiveRuntimeNodes),
    [projection, pageTitle, effectiveRuntimeNodes],
  );
  const activeValidation = useMemo(
    () => validation ?? validateEu3Projection(activeProjection),
    [validation, activeProjection],
  );
  const epistemicSummary = useMemo(
    () => summarizeEu3EpistemicBucket(activeProjection),
    [activeProjection],
  );

  const { slotCounts, usageEntries } = useMemo(() => {
    const slots = Object.fromEntries(EU3_META_SLOTS.map((slot) => [slot, 0])) as Record<
      Eu3MetaSlot,
      number
    >;
    const usage: Record<string, number> = {};
    for (const unit of activeProjection.units) {
      if (unit.metaSlot in slots) slots[unit.metaSlot] += 1;
      const compRef = unit.traits.interactionFsm?.componentRef?.registryId ?? unit.domainTag;
      if (compRef && unit.metaSlot !== 'work') {
        usage[compRef] = (usage[compRef] ?? 0) + 1;
      }
    }
    return {
      slotCounts: slots,
      usageEntries: Object.entries(usage).sort((a, b) => b[1] - a[1]),
    };
  }, [activeProjection]);

  const titleId = useId();
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  useDrawerLifecycle(open, onClose, closeBtnRef);

  const stats: ReadonlyArray<readonly [number, string]> = [
    [epistemicSummary.totalUnits, 'EU 单元节点'],
    [usageEntries.length, '复用标准组件种数'],
    [epistemicSummary.lockedUnitCount, '锁死护栏节点'],
  ];

  return (
    <>
      <div
        className={cx('kwb-drawer-backdrop', open && 'kwb-drawer-backdrop--open')}
        aria-hidden="true"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-hidden={!open}
        inert={!open}
        data-eu-inspector="true"
        className={cx('kwb-drawer kwb-drawer--wide', open && 'kwb-drawer--open')}
      >
        <header className="kwb-drawer-header">
          <div className="kwb-drawer-title-group">
            <div className="kwb-inline-row">
              <Layers size={16} aria-hidden="true" />
              <h2 id={titleId} className="kwb-drawer-title">
                EU 3.0 实时合成透视
              </h2>
              <StatusBadge
                tone={activeValidation.ok ? 'verified' : 'blocked'}
                label={activeValidation.ok ? '校验全绿' : `${activeValidation.issues.length} 项违规`}
                size="sm"
              />
            </div>
            <p className="kwb-drawer-subtitle">
              {projection
                ? '来源：EU 3.0 声明式装配单无损投影（SHA-256 真哈希）'
                : `来源：运行态在场组件自动登记（${effectiveRuntimeNodes.length} 个挂载实例）`}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="kwb-btn kwb-btn--ghost kwb-btn--icon"
            aria-label="关闭 EU 3.0 透视抽屉"
            title="关闭检查器"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div className="kwb-drawer-body" tabIndex={0} role="region" aria-labelledby={titleId}>
          {inspectorMeta}
          <div
            className={
              activeValidation.ok
                ? 'kwb-eu-validation-bar kwb-eu-validation-bar--ok'
                : 'kwb-lock-banner'
            }
            role="status"
          >
            {activeValidation.ok ? (
              <CheckCircle2 size={15} aria-hidden="true" />
            ) : (
              <ShieldAlert size={15} aria-hidden="true" />
            )}
            <span>
              {activeValidation.ok
                ? '6 元槽封闭、绝对参照层级 L0..L5 连续、零裸 eu_L* 展示名、零孤立节点。'
                : activeValidation.issues.map((item) => `[${item.code}] ${item.message}`).join('；')}
            </span>
          </div>

          <div className="kwb-eu-stats-grid">
            {stats.map(([num, label]) => (
              <div key={label} className="kwb-eu-stat-box">
                <span className="kwb-eu-stat-num">{num}</span>
                <span className="kwb-eu-stat-label">{label}</span>
              </div>
            ))}
          </div>

          <div className="kwb-stack kwb-stack--sm">
            <div className="kwb-field-label">封闭 6 元槽分布</div>
            <div className="kwb-eu-trait-list">
              {EU3_META_SLOTS.map((slot) => (
                <span key={slot} className="kwb-eu-slot-tag">
                  {slot} · {EU3_META_SLOT_LABELS[slot]} ({slotCounts[slot]})
                </span>
              ))}
            </div>
          </div>

          {usageEntries.length > 0 && (
            <div className="kwb-stack kwb-stack--sm">
              <div className="kwb-field-label">在场基线组件复用统计</div>
              <div className="kwb-eu-trait-list">
                {usageEntries.map(([compId, count]) => (
                  <span key={compId} className="kwb-tag kwb-mono">
                    {compId} ×{count}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="kwb-stack kwb-stack--sm">
            <div className="kwb-field-label">
              L0 → L5 绝对参照骨相树（{activeProjection.edges.length} 条工程边）
            </div>
            <div className="kwb-eu-tree">
              {activeProjection.units.map((unit) => {
                const depth = Math.min(Math.max(0, eu3LevelIndex(unit.level)), 5);
                const traitKeys = Object.keys(unit.traits);
                const badgeLabel =
                  unit.traits.interactionFsm?.componentRef?.registryId?.replace(/^@kaiwu\//, '') ??
                  unit.domainTag;
                return (
                  <div key={unit.identity.eid} className="kwb-eu-node" data-depth={depth}>
                    <div className="kwb-eu-node-head">
                      <span className="kwb-eu-node-title">
                        <span className="kwb-eu-level-pill">{unit.level}</span>
                        <span className="kwb-eu-slot-tag">{unit.metaSlot}</span>
                        <span>{unit.displayName}</span>
                      </span>
                      <StatusBadge
                        tone={epistemicToAssemblyTone(unit.guard.status)}
                        label={badgeLabel}
                        locked={unit.traits.lockGuard?.mutability === 'LOCKED'}
                        dot={false}
                        size="sm"
                      />
                    </div>
                    <div className="kwb-eu-identity-line" title={unit.identity.chash}>
                      {unit.identity.eid} · {unit.identity.rid} · {unit.identity.chash.slice(0, 19)}…
                    </div>
                    {traitKeys.length > 0 && (
                      <div className="kwb-eu-trait-list">
                        {traitKeys.map((trait) => (
                          <span key={trait} className="kwb-eu-trait-chip">
                            {trait}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
