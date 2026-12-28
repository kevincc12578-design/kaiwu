import {
  EU3_META_SLOT_LABELS,
  EU3_VISUAL_BUCKET_META,
  toEu3VisualBucket,
  type Eu3Action,
  type Eu3EpistemicStatus,
  type Eu3Projection,
  type Eu3ProvenanceTrait,
  type Eu3TraitKey,
  type Eu3Unit,
} from '@kaiwu/core-contracts';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  ExternalLink,
  FileSearch,
  GitBranch,
  HelpCircle,
  Layers,
  Lock,
  Move,
  Palette,
  Sparkles,
  Type,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useOptionalShellHost, type GovernanceTab } from '../lib/pending-changeset.js';

export interface TraitCardStackProps {
  projection?: Eu3Projection | null;
  selectedEid?: string | null;
  onSelectEid?: (eid: string) => void;
  onOpenGovernance?: (tab?: GovernanceTab, focusEid?: string) => void;
  maxExpanded?: number;
  compact?: boolean;
}

const TRAIT_ORDER: readonly Eu3TraitKey[] = [
  'lockGuard',
  'provenance',
  'geometry',
  'typography',
  'appearance',
  'variantLink',
  'motionRig',
  'interactionFsm',
];

const TRAIT_META: Record<Eu3TraitKey, { label: string; Icon: typeof Lock }> = {
  lockGuard: { label: '锁区与护栏', Icon: Lock },
  provenance: { label: '来源与证据', Icon: FileSearch },
  geometry: { label: '几何与空间', Icon: Move },
  typography: { label: '排版与字体', Icon: Type },
  appearance: { label: '外观与色板', Icon: Palette },
  motionRig: { label: '动效与骨骼', Icon: Sparkles },
  variantLink: { label: '变体与联动', Icon: GitBranch },
  interactionFsm: { label: '状态机与组件', Icon: Cpu },
};

const EPISTEMIC_DETAIL_LABEL: Record<Eu3EpistemicStatus, string> = {
  verified: '已核对',
  unknown: '待核实',
  not_evaluated: '未评估',
  conflict: '冲突',
  infeasible: '不可行 (⊥_D)',
  action_forbidden: '动作禁止 (⊥_A)',
  stale: '已失效',
};

const ACTION_LABEL: Record<Eu3Action, string> = {
  preview: '预览',
  draft_edit: '草稿编辑',
  commit: '提交写入',
  export: '交付导出',
};

const ORIGIN_LABEL: Record<Eu3ProvenanceTrait['origin'], string> = {
  observed: '实测观测',
  inferred: '契约推演',
  hypothesis: '待证假设',
  generated: '模型生成',
  unknown: '来源未知',
};

function shortHash(value: string, head = 14): string {
  if (!value) return '—';
  return value.length > head ? `${value.slice(0, head)}…` : value;
}

function renderBucketIcon(status: Eu3EpistemicStatus): ReactNode {
  const bucket = toEu3VisualBucket(status);
  if (bucket === 'verified') return <CheckCircle2 size={11} aria-hidden="true" />;
  if (bucket === 'blocked') return <XCircle size={11} aria-hidden="true" />;
  if (bucket === 'unknown' || bucket === 'stale') return <AlertTriangle size={11} aria-hidden="true" />;
  return <HelpCircle size={11} aria-hidden="true" />;
}

interface KvEntry {
  readonly label: string;
  readonly value: ReactNode;
  readonly mono?: boolean;
  readonly title?: string;
}

function KvList({ items }: { readonly items: ReadonlyArray<KvEntry | false | null | undefined> }) {
  return (
    <>
      {items.map((item) =>
        item ? (
          <div key={item.label} className="flex items-start justify-between gap-2 text-[11px] leading-snug">
            <span className="text-[var(--kw-ink-muted)] shrink-0">{item.label}</span>
            <span
              className={`text-right text-[var(--kw-ink)] min-w-0 break-all ${item.mono ? 'kw-mono' : ''}`}
              title={item.title}
            >
              {item.value}
            </span>
          </div>
        ) : null,
      )}
    </>
  );
}

function renderTraitContent(
  key: Eu3TraitKey,
  unit: Eu3Unit,
  onOpenGovernance?: (tab?: GovernanceTab, focusEid?: string) => void,
): ReactNode {
  const { traits } = unit;

  switch (key) {
    case 'lockGuard': {
      const t = traits.lockGuard;
      if (!t) return null;
      const isLocked = t.mutability === 'LOCKED';
      return (
        <div className="space-y-1.5">
          <div
            className="flex items-center justify-between gap-2 px-2 py-1 rounded-[var(--kw-radius-sm)] text-[11px] border"
            style={
              isLocked
                ? { color: 'var(--kw-lock-ink)', background: 'var(--kw-lock-bg)', borderColor: 'var(--kw-lock-border)' }
                : { color: 'var(--kw-ink)', background: 'var(--kw-bg)', borderColor: 'var(--kw-border)' }
            }
          >
            <span className="font-semibold">可变性</span>
            <span className="kw-mono" title={t.mutability}>{isLocked ? '已锁定，仅可查看' : t.mutability}</span>
          </div>
          {t.rationale ? (
            <p className="m-0 text-[11px] leading-relaxed text-[var(--kw-ink)]">理由：{t.rationale}</p>
          ) : isLocked ? (
            <p className="m-0 text-[11px] text-[var(--kw-state-unknown)]">未提供锁定原因，请向工程负责人核实。</p>
          ) : null}
          <KvList
            items={[
              t.protectedSubject && { label: '焦点保护', value: '核心受保护主体' },
              Boolean(t.backingStatus) && { label: '补底状态', value: t.backingStatus, mono: true },
              t.maxAllowedSwingScale !== undefined && { label: '摆角上限', value: `${t.maxAllowedSwingScale}`, mono: true },
              Boolean(t.safeEnvelopeDeg) && {
                label: '安全偏航包络',
                value: `yaw ±${t.safeEnvelopeDeg?.yawMaxDeg ?? '—'}°`,
                mono: true,
              },
            ]}
          />
        </div>
      );
    }

    case 'provenance': {
      const t = traits.provenance;
      if (!t) return null;
      const incidentCount = t.incidentRuleRefs?.length ?? 0;
      return (
        <div className="space-y-1.5">
          <KvList
            items={[
              { label: '来源类型', value: ORIGIN_LABEL[t.origin] },
              { label: '证据状态', value: EPISTEMIC_DETAIL_LABEL[t.epistemicStatus] },
              Boolean(t.assetIds?.length) && { label: '授权原件', value: t.assetIds!.join(', '), mono: true },
              t.sourceRefs.length > 0 && {
                label: '来源引用',
                value: t.sourceRefs.slice(0, 3).join(' · '),
                mono: true,
                title: t.sourceRefs.join('\n'),
              },
              Boolean(t.findingRefs?.length) && {
                label: '业务发现',
                value: t.findingRefs!.slice(0, 3).join(', '),
                mono: true,
              },
              Boolean(t.generatorMode) && { label: '生成方式', value: t.generatorMode },
              Boolean(t.styleDnaSha256) && {
                label: '风格 DNA',
                value: shortHash(t.styleDnaSha256!, 12),
                mono: true,
                title: t.styleDnaSha256,
              },
            ]}
          />
          {onOpenGovernance && (
            <div className="pt-1 flex justify-end">
              <button
                type="button"
                className="kw-btn py-0.5 px-2 text-[10px]"
                onClick={() => onOpenGovernance('notebook', t.identity.eid)}
              >
                <ExternalLink size={10} aria-hidden="true" />
                {incidentCount > 0 ? `查看关联错题 (${incidentCount})` : '前往治理中心'}
              </button>
            </div>
          )}
        </div>
      );
    }

    case 'geometry': {
      const t = traits.geometry;
      return t ? (
        <div className="space-y-1">
          <KvList
            items={[
              { label: '坐标空间', value: t.coordinateSpace, mono: true },
              (t.x !== undefined || t.y !== undefined) && {
                label: '位置',
                value: `(${Math.round(t.x ?? 0)}, ${Math.round(t.y ?? 0)})`,
                mono: true,
              },
              (t.width !== undefined || t.height !== undefined) && {
                label: '尺寸',
                value: `${Math.round(t.width ?? 0)} × ${Math.round(t.height ?? 0)}`,
                mono: true,
              },
              t.rotationDeg !== undefined && t.rotationDeg !== 0 && {
                label: '旋转',
                value: `${t.rotationDeg.toFixed(1)}°`,
                mono: true,
              },
              Boolean(t.matrix) && {
                label: '变换矩阵',
                value: `[${t.matrix!.map((n) => Number(n.toFixed(2))).join(', ')}]`,
                mono: true,
              },
              t.zIndex !== undefined && { label: '层级序', value: `z=${t.zIndex}`, mono: true },
              t.visible !== undefined && { label: '可见性', value: t.visible ? '显示' : '隐藏' },
              t.dpi !== undefined && { label: '分辨率', value: `${t.dpi} dpi`, mono: true },
              Boolean(t.aspect) && { label: '画幅', value: t.aspect, mono: true },
            ]}
          />
        </div>
      ) : null;
    }

    case 'typography': {
      const t = traits.typography;
      return t ? (
        <div className="space-y-1">
          {t.textPreview && (
            <p className="m-0 px-2 py-1 rounded-[var(--kw-radius-sm)] bg-[var(--kw-bg)] border border-[var(--kw-border)] text-[11px] text-[var(--kw-ink)] line-clamp-2">
              {t.textPreview}
            </p>
          )}
          <KvList
            items={[
              Boolean(t.fontFamily) && { label: '字族', value: t.fontFamily },
              (t.fontSize !== undefined || t.fontWeight !== undefined) && {
                label: '字号 / 字重',
                value: `${t.fontSize ?? '—'} / ${t.fontWeight ?? '—'}`,
                mono: true,
              },
              Boolean(t.align) && { label: '对齐', value: t.align, mono: true },
              Boolean(t.writingMode) && { label: '排向', value: t.writingMode, mono: true },
              Boolean(t.fontHash) && {
                label: '授权字纹',
                value: shortHash(t.fontHash!, 12),
                mono: true,
                title: t.fontHash,
              },
              Boolean(t.tokenRefs?.length) && {
                label: '排版 Token',
                value: t.tokenRefs!.slice(0, 3).join(', '),
                mono: true,
              },
            ]}
          />
        </div>
      ) : null;
    }

    case 'appearance': {
      const t = traits.appearance;
      return t ? (
        <div className="space-y-1">
          <KvList
            items={[
              Boolean(t.polarity) && { label: '极性', value: t.polarity, mono: true },
              t.opacity !== undefined && { label: '不透明度', value: `${Math.round(t.opacity * 100)}%`, mono: true },
              Boolean(t.blendMode) && { label: '混合模式', value: t.blendMode, mono: true },
              Boolean(t.inkRole) && { label: '墨色角色', value: t.inkRole, mono: true },
              Boolean(t.customHex) && {
                label: '指定色值',
                mono: true,
                value: (
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="inline-block w-2.5 h-2.5 rounded-full border border-[var(--kw-border-strong)]"
                      style={{ background: t.customHex }}
                    />
                    {t.customHex}
                  </span>
                ),
              },
              Boolean(t.styleDnaId) && { label: '风格 DNA', value: t.styleDnaId, mono: true },
              Boolean(t.styleRecipeId) && { label: '美学配方', value: t.styleRecipeId, mono: true },
              Boolean(t.tokenRefs?.length) && {
                label: '表面 Token',
                value: t.tokenRefs!.slice(0, 3).join(', '),
                mono: true,
              },
            ]}
          />
        </div>
      ) : null;
    }

    case 'motionRig': {
      const t = traits.motionRig;
      return t ? (
        <div className="space-y-1">
          <KvList
            items={[
              { label: '绑定类型', value: t.kind, mono: true },
              t.durationSec !== undefined && {
                label: '时长',
                value: `${t.durationSec}s${t.fps ? ` · ${t.fps}fps` : ''}`,
                mono: true,
              },
              t.trackCount !== undefined && { label: '轨道数', value: t.trackCount, mono: true },
              t.parallaxDepth !== undefined && { label: '视差深度', value: t.parallaxDepth, mono: true },
              t.stiffness !== undefined && {
                label: '弹簧刚度/阻尼',
                value: `${t.stiffness} / ${t.damping ?? '—'}`,
                mono: true,
              },
              Boolean(t.maskChannels?.length) && {
                label: '遮罩通道',
                value: t.maskChannels!.join(', '),
                mono: true,
              },
            ]}
          />
        </div>
      ) : null;
    }

    case 'variantLink': {
      const t = traits.variantLink;
      return t ? (
        <div className="space-y-1">
          <KvList
            items={[
              { label: '链接状态', value: t.linkState, mono: true },
              Boolean(t.channelSpec) && { label: '通道规格', value: t.channelSpec, mono: true },
              Boolean(t.aspect) && { label: '画幅', value: t.aspect, mono: true },
              Boolean(t.dualState) && { label: '双态', value: t.dualState, mono: true },
              Boolean(t.primaryTargetEid) && { label: '主源锚点', value: t.primaryTargetEid, mono: true },
            ]}
          />
        </div>
      ) : null;
    }

    case 'interactionFsm': {
      const t = traits.interactionFsm;
      return t ? (
        <div className="space-y-1">
          <KvList
            items={[
              Boolean(t.componentRef) && {
                label: '绑定组件',
                value: `${t.componentRef!.registryId} (${t.componentRef!.variant})`,
                mono: true,
              },
              Boolean(t.initialState) && { label: '初始状态', value: t.initialState, mono: true },
              Boolean(t.states?.length) && { label: '状态集', value: t.states!.join(' · '), mono: true },
              t.transitionCount !== undefined && { label: '状态转移', value: `${t.transitionCount} 条`, mono: true },
              Boolean(t.spatialTier) && { label: '空间层级', value: t.spatialTier, mono: true },
              t.maxDrawCalls !== undefined && {
                label: '渲染预算',
                value: `${t.maxDrawCalls} dc / ${t.maxTriangles ?? '—'} tris`,
                mono: true,
              },
            ]}
          />
        </div>
      ) : null;
    }
  }
}

export function TraitCardStack({
  projection: propProjection,
  selectedEid: propSelectedEid,
  onOpenGovernance: propOpenGovernance,
  maxExpanded = 3,
  compact = false,
}: TraitCardStackProps) {
  const shellHost = useOptionalShellHost();
  const projection =
    propProjection !== undefined ? propProjection : (shellHost?.activeEu3Projection ?? null);
  const openGovernance = propOpenGovernance ?? shellHost?.openGovernance;
  const effectiveLimit = Math.max(1, Math.min(3, maxExpanded));
  const targetEid = propSelectedEid ?? shellHost?.selectedEu3Eid ?? projection?.rootEid ?? null;

  const unit = useMemo<Eu3Unit | null>(() => {
    if (!projection || projection.units.length === 0) return null;
    return (
      (targetEid ? projection.units.find((u) => u.identity.eid === targetEid) : undefined) ??
      projection.units.find((u) => u.identity.eid === projection.rootEid) ??
      projection.units[0] ??
      null
    );
  }, [projection, targetEid]);

  const mountedTraits = useMemo<Eu3TraitKey[]>(
    () => (unit ? TRAIT_ORDER.filter((key) => unit.traits[key] !== undefined) : []),
    [unit],
  );

  const unitGaps = useMemo(
    () =>
      projection && unit
        ? projection.migrationGaps.filter((gap) => gap.eid === unit.identity.eid)
        : [],
    [projection, unit],
  );

  const [expanded, setExpanded] = useState<Eu3TraitKey[]>([]);

  useEffect(() => {
    setExpanded(mountedTraits.slice(0, effectiveLimit));
  }, [unit?.identity.eid, mountedTraits.join(','), effectiveLimit]);

  if (!unit) return null;

  const bucket = toEu3VisualBucket(unit.guard.status);
  const bucketMeta = EU3_VISUAL_BUCKET_META[bucket];

  const toggleTrait = (key: Eu3TraitKey) => {
    setExpanded((prev) => {
      if (prev.includes(key)) return prev.filter((item) => item !== key);
      const next = [...prev, key];
      return next.length > effectiveLimit ? next.slice(next.length - effectiveLimit) : next;
    });
  };

  return (
    <section
      aria-label="EU 3.0 单元身份与特征检视"
      data-testid="kw-eu3-trait-stack"
      data-eu3-eid={unit.identity.eid}
      data-eu3-slot={unit.metaSlot}
      data-eu3-bucket={bucket}
      className={compact ? 'space-y-2' : 'space-y-2.5'}
    >
      <div className="p-2.5 rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--kw-ink)] truncate" title={unit.displayName}>
              {unit.displayName}
            </div>
            <div className="flex items-center gap-1 flex-wrap mt-1">
              <span className="kw-mono text-[10px] px-1.5 py-0.5 rounded-[var(--kw-radius-sm)] bg-[var(--kw-bg)] border border-[var(--kw-border)] text-[var(--kw-ink)]">
                {unit.level} · {EU3_META_SLOT_LABELS[unit.metaSlot]}
              </span>
              <span
                className="kw-mono text-[10px] text-[var(--kw-ink-muted)] truncate max-w-[140px]"
                title={unit.domainTag}
              >
                {unit.domainTag}
              </span>
            </div>
          </div>

          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--kw-radius-pill)] text-[10px] font-semibold shrink-0 border"
            style={{
              color: `var(${bucketMeta.cssVar})`,
              background: `var(${bucketMeta.cssVar}-bg)`,
              borderColor: `color-mix(in srgb, var(${bucketMeta.cssVar}) 32%, transparent)`,
            }}
            title={`${EPISTEMIC_DETAIL_LABEL[unit.guard.status]}：${unit.guard.reason}`}
          >
            {renderBucketIcon(unit.guard.status)}
            <span>{bucketMeta.labelZh}</span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 pt-1.5 border-t border-[var(--kw-border)] kw-mono text-[10px] text-[var(--kw-ink-muted)]">
          <div className="truncate" title={`eid: ${unit.identity.eid}`}>
            eid: <span className="text-[var(--kw-ink)]">{unit.identity.eid}</span>
          </div>
          <div className="truncate text-right" title={`rid: ${unit.identity.rid}`}>
            rid: <span className="text-[var(--kw-ink)]">{unit.identity.rid}</span>
          </div>
          <div className="truncate" title={`oid: ${unit.identity.oid}`}>
            oid: <span className="text-[var(--kw-ink)]">{unit.identity.oid}</span>
          </div>
          <div className="truncate text-right" title={`chash: ${unit.identity.chash}`}>
            chash: <span className="text-[var(--kw-ink)]">{shortHash(unit.identity.chash, 12)}</span>
          </div>
        </div>

        <div className="text-[11px] leading-snug text-[var(--kw-ink-muted)] pt-1 border-t border-[var(--kw-border)] space-y-1">
          <p className="m-0">{unit.guard.reason}</p>
          {unit.guard.blockedActions.length > 0 && (
            <div className="flex items-center gap-1 flex-wrap text-[10px]">
              <span className="text-[var(--kw-state-blocked)] font-medium">受限边界：</span>
              {unit.guard.blockedActions.map((act) => (
                <span
                  key={act}
                  className="px-1.5 py-0.5 rounded-[var(--kw-radius-sm)] bg-[var(--kw-state-blocked-bg)] text-[var(--kw-state-blocked)]"
                >
                  {ACTION_LABEL[act]}
                </span>
              ))}
            </div>
          )}
        </div>

        {unitGaps.length > 0 && (
          <div
            className="px-2 py-1.5 rounded-[var(--kw-radius-sm)] border text-[10px] space-y-0.5"
            style={{
              background: 'var(--kw-state-unknown-bg)',
              borderColor: 'color-mix(in srgb, var(--kw-state-unknown) 35%, transparent)',
              color: 'var(--kw-ink)',
            }}
          >
            <div className="font-semibold text-[var(--kw-state-unknown)]">
              诚实迁移提示（{unitGaps.length} 项待核）
            </div>
            {unitGaps.slice(0, 2).map((gap, idx) => (
              <div key={`${gap.field}-${idx}`} className="text-[var(--kw-ink)]">
                <span className="kw-mono text-[var(--kw-ink)]">{gap.field}</span>：{gap.detail}
              </div>
            ))}
          </div>
        )}
      </div>

      {mountedTraits.length > 0 && (
        <div className="space-y-1.5" aria-label="已挂载特征卡片">
          <div className="flex items-center justify-between text-[10px] text-[var(--kw-ink-muted)] px-0.5">
            <span className="inline-flex items-center gap-1 font-semibold">
              <Layers size={11} aria-hidden="true" />
              已挂载特征 ({mountedTraits.length})
            </span>
            <span>
              展开 {expanded.length}/{Math.min(effectiveLimit, mountedTraits.length)}
            </span>
          </div>

          {mountedTraits.map((key) => {
            const isOpen = expanded.includes(key);
            const { label, Icon } = TRAIT_META[key];
            return (
              <div
                key={key}
                data-eu3-trait={key}
                className="rounded-[var(--kw-radius-sm)] border border-[var(--kw-border)] bg-[var(--kw-surface)] overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleTrait(key)}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] font-medium text-[var(--kw-ink)] bg-[var(--kw-surface-elevated)] hover:text-[var(--kw-accent)] cursor-pointer border-0 text-left"
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <Icon size={12} aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </span>
                  {isOpen ? (
                    <ChevronDown size={12} aria-hidden="true" />
                  ) : (
                    <ChevronRight size={12} aria-hidden="true" />
                  )}
                </button>
                {isOpen && (
                  <div className="p-2.5 border-t border-[var(--kw-border)]">
                    {renderTraitContent(key, unit, openGovernance)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
