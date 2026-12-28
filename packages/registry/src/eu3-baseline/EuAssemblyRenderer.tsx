import {
  EU_ARCHETYPE_CATALOG,
  accountRecordState,
  assemblyToneToVisualBucket,
  compileAssemblyToEu3Projection,
  evaluateAccountFormula,
  isEuAssemblyTone,
  verifyEuAssembly,
  type Eu3MetaSlot,
  type Eu3Projection,
  type EuArchetypeId,
  type EuAssemblyBindingType,
  type EuAssemblyDocument,
  type EuAssemblyEdgeSpec,
  type EuAssemblyIssue,
  type EuAssemblyTone,
  type EuAssemblyUnitSpec,
  type EuAssemblyVerificationReport,
  type EuSupportBoardCard,
  type EuSupportColumnFormat,
  type EuSupportFormFieldSpec,
  type EuSupportMetricItem,
  type EuSupportRecord,
  type EuSupportRecordValue,
  type EuSupportStatusAction,
  type EuSupportTableColumn,
  type KaiwuFrozenSkinId,
  type KaiwuFrozenThemeMode,
} from '@kaiwu/core-contracts/eu3';
import { KAIWU_FROZEN_SKIN_CATALOG } from '@kaiwu/theme-engine';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FolderKanban,
  Inbox,
  Layers,
  Lock,
  Plus,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppShell } from './AppShell.js';
import { ActionButton } from './components/ActionButton.js';
import { BoardColumns } from './components/BoardColumns.js';
import { ConfirmModal } from './components/ConfirmModal.js';
import { DataTable } from './components/DataTable.js';
import { DetailDrawer } from './components/DetailDrawer.js';
import { EmptyState } from './components/EmptyState.js';
import { FilterBar } from './components/FilterBar.js';
import { FormField } from './components/FormField.js';
import { MetricCardStrip } from './components/MetricCardStrip.js';
import { NavRail } from './components/NavRail.js';
import { PageHeader } from './components/PageHeader.js';
import { SectionCard } from './components/SectionCard.js';
import { StatusBadge } from './components/StatusBadge.js';
import { TabSwitch } from './components/TabSwitch.js';
import { ToastBar } from './components/ToastBar.js';
import { cx } from './components/eu3Runtime.js';
import type {
  BaselineEuBindProps,
  BaselineStatusTone,
  BoardColumnSpec,
  DataTableColumn,
  DataTableSortState,
  DetailKeyValue,
  FilterOption,
  MetricItem,
  NavRailGroup,
  TabSwitchOption,
  ToastItem,
} from './types.js';

/* ============================================================================
 * 公开 Props 接口
 * ========================================================================== */

export interface EuAssemblyRendererProps {
  readonly document: EuAssemblyDocument;
  /** true = 嵌入外层工作台主区（不重复嵌套 AppShell）；false = 独立撑起整套 AppShell 应用 */
  readonly embedded?: boolean;
  /** 可选外部受控皮肤（工作台 4361 沙箱或编译器桥接切换时传入） */
  readonly skin?: KaiwuFrozenSkinId;
  /** 可选外部受控明暗模式 */
  readonly theme?: KaiwuFrozenThemeMode;
  readonly onSkinChange?: (skin: KaiwuFrozenSkinId) => void;
  readonly onThemeChange?: (theme: KaiwuFrozenThemeMode) => void;
  /** 每次装配单校验或编译后向宿主同步最新 EU 3.0 投影树与联合验收报告 */
  readonly onProjectionChange?: (
    projection: Eu3Projection,
    report: EuAssemblyVerificationReport,
  ) => void;
  /** 可选外部轻反馈通道（传入时由宿主承接 ToastBar，未传时由引擎自带 ToastBar 承接） */
  readonly onToast?: (message: string, tone?: EuAssemblyTone) => void;
}

/* ============================================================================
 * 静态语义映射表与纯工具函数（零 React 副作用）
 * ========================================================================== */

const PRIORITY_RANK: Readonly<Record<string, number>> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

interface VerdictTagInfo {
  readonly key: string;
  readonly label: string;
  readonly tone: BaselineStatusTone;
}

const ATTRIBUTION_META: Readonly<
  Record<string, { readonly label: string; readonly tone: BaselineStatusTone }>
> = {
  support_infeasible: { label: '⊥_D 搭配不可行 · 支撑越界', tone: 'blocked' },
  joint_infeasible: { label: '⊥_D 搭配不可行 · 联合超载', tone: 'blocked' },
  action_forbidden: { label: '⊥_A 动作禁止 · 越权写入', tone: 'blocked' },
  update_pollution: { label: '⊥_A 动作禁止 · 更新污染', tone: 'blocked' },
  H_cut: { label: 'H_cut 切分越界', tone: 'blocked' },
  H_bind: { label: 'H_bind 绑定冲突', tone: 'stale' },
};

const ATTRIBUTION_TO_TAG: Readonly<Record<string, VerdictTagInfo>> = {
  support_infeasible: { key: 'perp_d', label: '⊥_D 搭配不可行', tone: 'blocked' },
  joint_infeasible: { key: 'perp_d', label: '⊥_D 搭配不可行', tone: 'blocked' },
  action_forbidden: { key: 'perp_a', label: '⊥_A 动作禁止', tone: 'blocked' },
  update_pollution: { key: 'perp_a', label: '⊥_A 动作禁止', tone: 'blocked' },
  H_cut: { key: 'h_cut', label: 'H_cut 切分越界', tone: 'blocked' },
  H_bind: { key: 'h_bind', label: 'H_bind 绑定冲突', tone: 'stale' },
};

const VERDICT_FALLBACK_TAG: Readonly<Record<string, VerdictTagInfo>> = {
  infeasible: { key: 'perp_d', label: '⊥_D 搭配不可行', tone: 'blocked' },
  action_forbidden: { key: 'perp_a', label: '⊥_A 动作禁止', tone: 'blocked' },
  conflict: { key: 'h_bind', label: 'H_bind 绑定冲突', tone: 'stale' },
  stale: { key: 'stale', label: '证据已过期', tone: 'stale' },
  unknown: { key: 'unknown', label: '证据不足 (unknown)', tone: 'pending' },
};

const DEFAULT_BLOCKED_TAG: VerdictTagInfo = {
  key: 'blocked',
  label: '联合验收阻断',
  tone: 'blocked',
};

const EPISTEMIC_FALLBACK_TONE: Readonly<Record<string, BaselineStatusTone>> = {
  infeasible: 'blocked',
  action_forbidden: 'blocked',
  conflict: 'stale',
  unknown: 'pending',
};

const EPISTEMIC_LABEL: Readonly<Record<string, string>> = {
  verified: '已核对',
  infeasible: '不可行 (⊥_D)',
  action_forbidden: '动作禁止 (⊥_A)',
  conflict: '冲突 (H_bind)',
  unknown: '证据不足',
  stale: '已失效',
  blocked: '阻断',
  pending: '待核实',
};

const MONO_FORMATS = new Set<EuSupportColumnFormat | undefined>([
  'mono',
  'number',
  'currency',
  'percent',
]);

function collectVerdictTags(report: EuAssemblyVerificationReport): readonly VerdictTagInfo[] {
  const seen = new Map<string, VerdictTagInfo>();
  for (const issue of report.issues) {
    const tag = ATTRIBUTION_TO_TAG[issue.attribution];
    if (tag && !seen.has(tag.key)) seen.set(tag.key, tag);
  }
  if (seen.size === 0) {
    const fallback = VERDICT_FALLBACK_TAG[report.verdict] ?? DEFAULT_BLOCKED_TAG;
    seen.set(fallback.key, fallback);
  }
  return Array.from(seen.values());
}

function mapEpistemicToTone(status: string): BaselineStatusTone {
  return isEuAssemblyTone(status) ? status : (EPISTEMIC_FALLBACK_TONE[status] ?? 'muted');
}

function toSafeTone(value: unknown, fallback: BaselineStatusTone = 'muted'): BaselineStatusTone {
  return isEuAssemblyTone(value) ? value : fallback;
}

function stringifyRecordValue(value: EuSupportRecordValue): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.join('、');
  if (typeof value === 'boolean') return value ? '是' : '否';
  return String(value);
}

function parseNumericValue(value: EuSupportRecordValue): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[¥￥$,，%\s]/g, '').trim();
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function formatComputedNumber(value: number): string | number {
  if (!Number.isFinite(value)) return 0;
  if (Number.isInteger(value)) return value.toLocaleString('zh-CN');
  return Number(value.toFixed(2)).toLocaleString('zh-CN', { maximumFractionDigits: 2 });
}

function compareValues(a: EuSupportRecordValue, b: EuSupportRecordValue): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return -1;
  if (b === null || b === undefined) return 1;

  if (typeof a === 'string' && typeof b === 'string') {
    const rankA = PRIORITY_RANK[a.toLowerCase()];
    const rankB = PRIORITY_RANK[b.toLowerCase()];
    if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
  }

  const numA = parseNumericValue(a);
  const numB = parseNumericValue(b);
  if (numA !== null && numB !== null) return numA - numB;

  return stringifyRecordValue(a).localeCompare(stringifyRecordValue(b), 'zh-CN', {
    numeric: true,
    sensitivity: 'base',
  });
}

function parseSortSpec(sortValue: string): { readonly field: string; readonly direction: 'asc' | 'desc' } {
  const colonMatch = sortValue.match(/^(.+):(asc|desc)$/i);
  if (colonMatch) {
    return { field: colonMatch[1]!, direction: colonMatch[2]!.toLowerCase() === 'desc' ? 'desc' : 'asc' };
  }
  const suffixDesc = sortValue.match(/^(.+?)(?:_desc|Desc)$/);
  if (suffixDesc) return { field: suffixDesc[1]!, direction: 'desc' };
  const suffixAsc = sortValue.match(/^(.+?)(?:_asc|Asc)$/);
  if (suffixAsc) return { field: suffixAsc[1]!, direction: 'asc' };
  return { field: sortValue, direction: 'asc' };
}

function matchesKeyword(
  record: EuSupportRecord,
  searchFields: readonly string[],
  keyword: string,
): boolean {
  if (!keyword) return true;
  const fields = searchFields.length > 0 ? searchFields : Object.keys(record);
  return fields.some((field) => {
    const raw = record[field];
    if (raw === null || raw === undefined) return false;
    return Array.isArray(raw)
      ? raw.some((tag) => String(tag).toLowerCase().includes(keyword))
      : String(raw).toLowerCase().includes(keyword);
  });
}

function formatCellValue(
  record: EuSupportRecord,
  key: string,
  format: EuSupportColumnFormat | undefined,
  options?: { readonly unit?: string; readonly toneField?: string; readonly lockedField?: string },
): ReactNode {
  const raw = record[key];
  const unitSuffix = options?.unit ? ` ${options.unit}` : '';

  if (format === 'badge') {
    const toneCandidate = options?.toneField ? record[options.toneField] : (record.tone ?? raw);
    const lockedCandidate = options?.lockedField ? record[options.lockedField] : record.locked;
    const lockTitle =
      typeof record.lockRationale === 'string'
        ? record.lockRationale
        : typeof record.lockReason === 'string'
          ? record.lockReason
          : '受锁区护栏保护';
    return (
      <StatusBadge
        tone={toSafeTone(toneCandidate, 'muted')}
        label={stringifyRecordValue(raw) || '未标注'}
        locked={Boolean(lockedCandidate)}
        lockTitle={lockTitle}
        size="sm"
      />
    );
  }

  if (format === 'tags') {
    const list = Array.isArray(raw)
      ? raw
      : typeof raw === 'string' && raw.trim()
        ? raw.split(/[,，、]/).map((item) => item.trim()).filter(Boolean)
        : [];
    if (list.length === 0) return <span className="kwb-subtle">—</span>;
    return (
      <div className="kwb-inline-row">
        {list.map((tag) => (
          <span key={tag} className="kwb-tag">
            {tag}
          </span>
        ))}
      </div>
    );
  }

  if (MONO_FORMATS.has(format)) {
    const text = stringifyRecordValue(raw);
    if (format === 'mono') {
      return <span className="kwb-mono">{text ? `${text}${unitSuffix}` : '—'}</span>;
    }
    const num = parseNumericValue(raw);
    if (num === null) {
      const fallback = format === 'percent' ? text || '—' : text ? `${text}${unitSuffix}` : '—';
      return <span className="kwb-mono">{fallback}</span>;
    }
    const formatted = formatComputedNumber(num);
    const display =
      format === 'currency'
        ? `¥${formatted}${unitSuffix}`
        : format === 'percent'
          ? `${formatted}%`
          : `${formatted}${unitSuffix}`;
    return <span className="kwb-mono">{display}</span>;
  }

  const text = stringifyRecordValue(raw);
  return text ? `${text}${unitSuffix}` : <span className="kwb-subtle">—</span>;
}

interface FormDraftState {
  readonly values: Record<string, string>;
  readonly switches: Record<string, boolean>;
  readonly errors: Record<string, string>;
}

function buildInitialFormDraft(fields: readonly EuSupportFormFieldSpec[]): FormDraftState {
  const values: Record<string, string> = {};
  const switches: Record<string, boolean> = {};
  for (const field of fields) {
    if (field.kind === 'switch') {
      switches[field.key] = Boolean(field.defaultChecked);
    } else if (field.kind === 'select') {
      values[field.key] = field.defaultValue ?? field.options?.[0]?.value ?? '';
    } else {
      values[field.key] = field.defaultValue ?? '';
    }
  }
  return { values, switches, errors: {} };
}

function resolveFilterDefaults(doc: EuAssemblyDocument) {
  return {
    tab: doc.support.tabs?.defaultValue ?? doc.support.tabs?.allValue ?? 'all',
    filter:
      doc.support.filters?.defaultFilter ??
      doc.support.filters?.allFilterValue ??
      doc.support.filters?.filterOptions?.[0]?.value ??
      'all',
    sort: doc.support.filters?.defaultSort ?? doc.support.filters?.sortOptions?.[0]?.value ?? '',
  };
}

function generateNextRecordCode(
  prefix: string,
  existingRecords: readonly EuSupportRecord[],
  keyField: string,
): string {
  let maxSeq = 100 + existingRecords.length;
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escaped}-(\\d+)$`);
  for (const rec of existingRecords) {
    for (const candidate of [rec[keyField], rec.code, rec.id]) {
      const matched = typeof candidate === 'string' ? candidate.match(pattern) : null;
      if (matched) {
        const parsed = Number(matched[1]);
        if (Number.isFinite(parsed) && parsed >= maxSeq) maxSeq = parsed + 1;
      }
    }
  }
  return `${prefix}-${maxSeq}`;
}

function buildUnitDomAttrs(unit: EuAssemblyUnitSpec | undefined) {
  if (!unit) return {};
  const slot = EU_ARCHETYPE_CATALOG[unit.archetypeId]?.metaSlot ?? 'work';
  return {
    'data-eu-id': unit.eid,
    'data-meta-slot': slot,
    'data-eu-slot': slot,
    'data-eu-level': unit.level,
    'data-eu-mutable': unit.mutability,
    'data-eu-evidence': assemblyToneToVisualBucket(unit.evidenceState ?? 'verified'),
  } as const;
}

function bindUnitProps(
  unit: EuAssemblyUnitSpec | undefined,
  euMetaSlot: Eu3MetaSlot,
): BaselineEuBindProps {
  return unit
    ? {
        euId: unit.eid,
        euLabel: unit.label,
        euEvidence: unit.evidenceState,
        euMutability: unit.mutability,
        euLevel: unit.level,
        euMetaSlot,
      }
    : { euMetaSlot };
}

interface IndexedAssembly {
  readonly unitByEid: ReadonlyMap<string, EuAssemblyUnitSpec>;
  readonly firstUnit: Readonly<Partial<Record<EuArchetypeId, EuAssemblyUnitSpec>>>;
  readonly sectionUnits: readonly EuAssemblyUnitSpec[];
  readonly edgesByBinding: Readonly<Partial<Record<EuAssemblyBindingType, readonly EuAssemblyEdgeSpec[]>>>;
  readonly accountEdges: readonly EuAssemblyEdgeSpec[];
}

function indexAssemblyDocument(document: EuAssemblyDocument): IndexedAssembly {
  const unitByEid = new Map<string, EuAssemblyUnitSpec>();
  const firstUnit: Partial<Record<EuArchetypeId, EuAssemblyUnitSpec>> = {};
  const sectionUnits: EuAssemblyUnitSpec[] = [];

  for (const unit of document.units) {
    unitByEid.set(unit.eid, unit);
    if (!firstUnit[unit.archetypeId]) firstUnit[unit.archetypeId] = unit;
    if (unit.archetypeId === 'eu.region.section') sectionUnits.push(unit);
  }

  const edgesByBinding: Partial<Record<EuAssemblyBindingType, EuAssemblyEdgeSpec[]>> = {};
  const accountEdges: EuAssemblyEdgeSpec[] = [];

  for (const edge of document.edges) {
    const bType = edge.binding?.type;
    if (bType) {
      (edgesByBinding[bType] ??= []).push(edge);
    }
    if (edge.kind === 'account' || bType === 'metric_accounts_records') {
      accountEdges.push(edge);
    }
  }

  return { unitByEid, firstUnit, sectionUnits, edgesByBinding, accountEdges };
}

function doesEdgeTargetUnit(
  edges: readonly EuAssemblyEdgeSpec[],
  hasTarget: boolean,
  controlUnit: EuAssemblyUnitSpec | undefined,
  targetUnit: EuAssemblyUnitSpec | undefined,
  isPrimary: boolean,
): boolean {
  if (!hasTarget || !controlUnit) return false;
  if (edges.length === 0) return isPrimary;
  return edges.some((e) => e.toEid === targetUnit?.eid || e.fromEid === targetUnit?.eid);
}

function searchRecords<TRecord extends EuSupportRecord>(
  records: readonly TRecord[],
  searchFields: readonly string[],
  searchValue: string,
): readonly TRecord[] {
  const keyword = searchValue.trim().toLowerCase();
  return keyword ? records.filter((record) => matchesKeyword(record, searchFields, keyword)) : records;
}

function queryRecords<TRecord extends EuSupportRecord>(options: {
  readonly records: readonly TRecord[];
  readonly filterEnabled: boolean;
  readonly activeFilter: string;
  readonly allFilterValue: string;
  readonly filterField: string;
  readonly activeSort: string;
  readonly explicitSort?: DataTableSortState | null;
}): readonly TRecord[] {
  const applyFieldFilter =
    options.filterEnabled && options.activeFilter !== options.allFilterValue && Boolean(options.filterField);

  const filtered = applyFieldFilter
    ? options.records.filter((rec) => stringifyRecordValue(rec[options.filterField]) === options.activeFilter)
    : options.records;

  if (options.explicitSort) {
    const { columnKey, direction } = options.explicitSort;
    const dir = direction === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => compareValues(a[columnKey], b[columnKey]) * dir);
  }
  if (options.filterEnabled && options.activeSort) {
    const { field, direction } = parseSortSpec(options.activeSort);
    const dir = direction === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => compareValues(a[field], b[field]) * dir);
  }
  return filtered;
}

function withDynamicCounts<TOpt extends { readonly value: string; readonly count?: number }>(
  options: readonly TOpt[],
  records: readonly EuSupportRecord[],
  allValue: string,
  fieldName: string,
): readonly TOpt[] {
  return options.map((opt) => ({
    ...opt,
    count:
      opt.value === allValue
        ? records.length
        : fieldName
          ? records.filter((rec) => stringifyRecordValue(rec[fieldName]) === opt.value).length
          : opt.count,
  }));
}

/* ============================================================================
 * 内部子视图：阻断裁决单 / 抽屉动作底栏 / 受控新建弹窗
 * ========================================================================== */

function VerificationVerdictCard({
  document,
  report,
}: {
  readonly document: EuAssemblyDocument;
  readonly report: EuAssemblyVerificationReport;
}) {
  const verdictTags = useMemo(() => collectVerdictTags(report), [report]);
  const { errorCount, warningCount, verdictLabelZh } = report.stats;
  const metaCells: ReadonlyArray<readonly [string, string, string?]> = [
    ['装配单标识', document.assemblyId, document.assemblyId],
    ['协议修订 / 领域', `${document.revision} · ${document.domainTag}`],
    ['阻断错误项', `${errorCount} 项`],
    ['提示警告项', `${warningCount} 项`],
  ];

  return (
    <div
      className="kwb-assembly-stage"
      data-assembly-id={document.assemblyId}
      data-assembly-verdict={report.verdict}
      data-assembly-blocked="true"
    >
      <SectionCard
        euId={`verdict:${document.assemblyId}`}
        euLabel="EU 3.0 联合验收阻断裁决单"
        euEvidence="blocked"
        euMutability="LOCKED"
        title="EU 3.0 联合验收阻断裁决单"
        subtitle={`装配单「${document.title || document.assemblyId}」未通过联合验收，已短路中止 UI 投影以防破损界面流出。`}
        badge={{ label: `${verdictLabelZh} · ${errorCount} 项错误`, tone: 'blocked', locked: true }}
      >
        <div className="kwb-stack">
          <div className="kwb-verdict-banner" role="alert">
            <div className="kwb-verdict-banner-main">
              <ShieldAlert size={20} className="kwb-verdict-banner-icon" aria-hidden="true" />
              <div className="kwb-stack kwb-stack--sm">
                <h3 className="kwb-verdict-banner-title">联合验收裁决：{verdictLabelZh}</h3>
                <p className="kwb-verdict-banner-summary">{report.summary}</p>
              </div>
            </div>
            <div className="kwb-inline-row">
              {verdictTags.map((tag) => (
                <StatusBadge
                  key={tag.key}
                  tone={tag.tone}
                  label={tag.label}
                  locked={tag.key === 'perp_a'}
                  size="sm"
                />
              ))}
            </div>
          </div>

          <div className="kwb-verdict-meta-grid">
            {metaCells.map(([label, val, title]) => (
              <div key={label} className="kwb-verdict-meta-cell">
                <span className="kwb-verdict-meta-label">{label}</span>
                <span className="kwb-verdict-meta-value" title={title}>
                  {val}
                </span>
              </div>
            ))}
          </div>

          <div className="kwb-verdict-list" role="list" aria-label="联合验收阻断明细">
            {report.issues.map((issue: EuAssemblyIssue, index: number) => {
              const attrMeta = ATTRIBUTION_META[issue.attribution] ?? {
                label: issue.attribution,
                tone: 'pending' as const,
              };
              const isActionLock =
                issue.attribution === 'action_forbidden' || issue.attribution === 'update_pollution';

              return (
                <article
                  key={`${issue.code}-${issue.nodeEid ?? 'none'}-${issue.edgeId ?? 'none'}-${index}`}
                  role="listitem"
                  className={cx('kwb-verdict-item', issue.severity === 'warning' && 'kwb-verdict-item--warning')}
                >
                  <div className="kwb-verdict-item-head">
                    <div className="kwb-inline-row">
                      <span className="kwb-verdict-code">{issue.code}</span>
                      <StatusBadge
                        tone={attrMeta.tone}
                        label={attrMeta.label}
                        locked={isActionLock}
                        size="sm"
                      />
                      <StatusBadge
                        tone={mapEpistemicToTone(issue.epistemicStatus)}
                        label={EPISTEMIC_LABEL[issue.epistemicStatus] ?? issue.epistemicStatus}
                        dot={false}
                        size="sm"
                      />
                    </div>
                    <div className="kwb-verdict-anchors">
                      {issue.nodeEid && (
                        <span className="kwb-verdict-anchor" title="出错 EU 单元节点">
                          node: {issue.nodeEid}
                        </span>
                      )}
                      {issue.edgeId && (
                        <span className="kwb-verdict-anchor" title="出错工程关系边">
                          edge: {issue.edgeId}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="kwb-verdict-message">{issue.message}</p>
                  <div className="kwb-verdict-suggestion">
                    <span className="kwb-verdict-suggestion-label">建议修复：</span>
                    <span>{issue.suggestion}</span>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="kwb-lock-action-note" role="note">
            <AlertTriangle size={14} aria-hidden="true" />
            <span>
              EU 3.0 确定性渲染守卫已拒绝投影当前破损配置。修正上述装配单 JSON 项后，引擎将自动重新验真并恢复完整业务界面。
            </span>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

function DrawerStatusFooter({
  selectedRecord,
  selectedSource,
  detailSupport,
  allowTransition,
  isLocked,
  lockRationale,
  showLockReason,
  drawerStatusField,
  nextBoardColumnTitle,
  onAction,
}: {
  readonly selectedRecord: EuSupportRecord;
  readonly selectedSource: 'table' | 'board' | null;
  readonly detailSupport: NonNullable<EuAssemblyDocument['support']['detail']>;
  readonly allowTransition: boolean;
  readonly isLocked: boolean;
  readonly lockRationale: string;
  readonly showLockReason: boolean;
  readonly drawerStatusField: string;
  readonly nextBoardColumnTitle?: string;
  readonly onAction: (action: EuSupportStatusAction) => void;
}) {
  return (
    <>
      {isLocked && showLockReason && (
        <div className="kwb-lock-action-note" role="note">
          <Lock size={13} aria-hidden="true" />
          <span>{lockRationale}</span>
        </div>
      )}
      {allowTransition &&
        detailSupport.statusActions.map((action) => {
          const isLockedDisabled = isLocked && action.blockedWhenLocked !== false;
          let isAlreadyInTarget = false;
          let dynamicLabel = action.label;

          if (selectedSource === 'board' && action.targetColumnId === '__next__') {
            if (!nextBoardColumnTitle) {
              isAlreadyInTarget = true;
            } else if (!dynamicLabel.includes(nextBoardColumnTitle)) {
              dynamicLabel = `${action.label}（${nextBoardColumnTitle}）`;
            }
          } else if (selectedSource === 'board' && action.targetColumnId) {
            isAlreadyInTarget = selectedRecord.columnId === action.targetColumnId;
          } else {
            isAlreadyInTarget =
              stringifyRecordValue(selectedRecord[drawerStatusField]) === action.targetStatus;
          }

          return (
            <ActionButton
              key={action.id}
              variant={action.variant ?? 'primary'}
              label={dynamicLabel}
              icon={
                isLockedDisabled ? (
                  <Lock size={13} />
                ) : action.targetTone === 'verified' ? (
                  <CheckCircle2 size={14} />
                ) : (
                  <ArrowRight size={14} />
                )
              }
              disabled={isLockedDisabled || isAlreadyInTarget}
              title={
                isLockedDisabled
                  ? lockRationale
                  : isAlreadyInTarget
                    ? '当前记录已处于目标状态'
                    : undefined
              }
              onClick={() => onAction(action)}
            />
          );
        })}
    </>
  );
}

function AssemblyCreateModal({
  assemblyId,
  modalUnit,
  formUnit,
  support,
  open,
  draft,
  onClose,
  onSubmit,
  onValueChange,
  onSwitchChange,
}: {
  readonly assemblyId: string;
  readonly modalUnit: EuAssemblyUnitSpec;
  readonly formUnit: EuAssemblyUnitSpec | undefined;
  readonly support: NonNullable<EuAssemblyDocument['support']['createModal']>;
  readonly open: boolean;
  readonly draft: FormDraftState;
  readonly onClose: () => void;
  readonly onSubmit: () => void;
  readonly onValueChange: (key: string, value: string) => void;
  readonly onSwitchChange: (key: string, checked: boolean) => void;
}) {
  const cancelLabel =
    typeof modalUnit.config?.cancelLabel === 'string'
      ? modalUnit.config.cancelLabel
      : (support.cancelLabel ?? '取消');
  const confirmVariant =
    modalUnit.config?.confirmVariant === 'danger' || support.confirmVariant === 'danger'
      ? 'danger'
      : 'primary';
  const formRef = useRef<HTMLDivElement>(null);

  return (
    <ConfirmModal
      {...bindUnitProps(modalUnit, 'decorator')}
      open={open}
      onClose={onClose}
      onConfirm={() => {
        onSubmit();
        requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      }}
      title={support.title}
      description={support.description}
      confirmLabel={support.confirmLabel}
      cancelLabel={cancelLabel}
      confirmVariant={confirmVariant}
    >
      <div ref={formRef} className="kwb-stack" {...buildUnitDomAttrs(formUnit)}>
        {support.fields.map((field) => {
          const isSwitch = field.kind === 'switch';
          return (
            <FormField
              key={field.key}
              id={`eu-field-${assemblyId}-${field.key}`}
              euId={`${formUnit?.eid ?? modalUnit.eid}:field:${field.key}`}
              euLabel={field.label}
              euLevel={formUnit?.level ?? 'L4'}
              euMetaSlot="content"
              label={field.label}
              kind={field.kind}
              min={field.min}
              max={field.max}
              integer={field.integer}
              value={isSwitch ? undefined : (draft.values[field.key] ?? '')}
              checked={isSwitch ? Boolean(draft.switches[field.key]) : undefined}
              onChange={isSwitch ? undefined : (val) => onValueChange(field.key, val)}
              onCheckedChange={isSwitch ? (chk) => onSwitchChange(field.key, chk) : undefined}
              options={field.options}
              placeholder={field.placeholder}
              hint={field.hint}
              error={draft.errors[field.key]}
              required={field.required}
              rows={field.rows}
              mono={field.mono}
            />
          );
        })}
      </div>
    </ConfirmModal>
  );
}

/* ============================================================================
 * 主渲染引擎：EuAssemblyRenderer
 * ========================================================================== */

export function EuAssemblyRenderer({
  document,
  embedded = false,
  skin: controlledSkin,
  theme: controlledTheme,
  onSkinChange,
  onThemeChange,
  onProjectionChange,
  onToast,
}: EuAssemblyRendererProps) {
  /* 1. 先验收、后投影（铁律） */
  const report = useMemo(() => verifyEuAssembly(document), [document]);
  const projection = useMemo(() => compileAssemblyToEu3Projection(document), [document]);

  const onProjectionChangeRef = useRef(onProjectionChange);
  onProjectionChangeRef.current = onProjectionChange;

  useEffect(() => {
    onProjectionChangeRef.current?.(projection, report);
  }, [projection, report]);

  /* 2. 单次解析单元索引与工程边绑定 */
  const indexed = useMemo(() => indexAssemblyDocument(document), [document]);
  const { unitByEid, firstUnit, sectionUnits, edgesByBinding, accountEdges } = indexed;

  const workUnit = firstUnit['eu.work.app'];
  const shellUnit = firstUnit['eu.surface.shell'];
  const navUnit = firstUnit['eu.region.nav'];
  const headerUnit = firstUnit['eu.region.header'];
  const metricsUnit = firstUnit['eu.subject.metrics'];
  const tabsUnit = firstUnit['eu.content.tabs'];
  const filterUnit = firstUnit['eu.region.filter'];
  const tableUnit = firstUnit['eu.subject.table'];
  const boardUnit = firstUnit['eu.subject.board'];
  const detailUnit = firstUnit['eu.region.detail'];
  const formUnit = firstUnit['eu.content.form'];
  const modalUnit = firstUnit['eu.decorator.modal'];
  const badgeUnit = firstUnit['eu.decorator.badge'];
  const emptyUnit = firstUnit['eu.decorator.empty'];
  const toastUnit = firstUnit['eu.decorator.toast'];

  const headerOpensModalEdges = edgesByBinding.header_opens_modal ?? [];
  const tabFilterEdges = edgesByBinding.tab_filter ?? [];
  const filterTargetEdges = edgesByBinding.filter_target ?? [];
  const rowOpensDrawerEdges = edgesByBinding.row_opens_drawer ?? [];
  const modalAppendsEdges = edgesByBinding.modal_appends_record ?? [];
  const lockProtectsEdges = edgesByBinding.lock_protects_record ?? [];

  /* 3. 壳层状态、Toast 队列与业务运行态 */
  const [localSkin, setLocalSkin] = useState<KaiwuFrozenSkinId>(controlledSkin ?? document.skin);
  const [localTheme, setLocalTheme] = useState<KaiwuFrozenThemeMode>(
    controlledTheme ?? document.theme,
  );
  const [navCollapsed, setNavCollapsed] = useState<boolean>(() =>
    Boolean(navUnit?.config?.defaultCollapsed),
  );
  const [activeNavId, setActiveNavId] = useState<string>(document.support.nav?.activeId ?? '');
  const [localToasts, setLocalToasts] = useState<readonly ToastItem[]>([]);

  const effectiveSkin = controlledSkin ?? localSkin;
  const effectiveTheme = controlledTheme ?? localTheme;

  useEffect(() => {
    if (!controlledSkin) setLocalSkin(document.skin);
    if (!controlledTheme) setLocalTheme(document.theme);
  }, [document.assemblyId, document.skin, document.theme, controlledSkin, controlledTheme]);

  const defaults = useMemo(() => resolveFilterDefaults(document), [document]);
  const [tableRows, setTableRows] = useState<readonly EuSupportRecord[]>(
    () => document.support.table?.rows ?? [],
  );
  const [boardCards, setBoardCards] = useState<readonly EuSupportBoardCard[]>(
    () => document.support.board?.cards ?? [],
  );
  const [activeTab, setActiveTab] = useState<string>(defaults.tab);
  const [searchValue, setSearchValue] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<string>(defaults.filter);
  const [activeSort, setActiveSort] = useState<string>(defaults.sort);
  const [tableSort, setTableSort] = useState<DataTableSortState | null>(null);
  const [selectedSource, setSelectedSource] = useState<'table' | 'board' | null>(null);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [formDraft, setFormDraft] = useState<FormDraftState>(() =>
    buildInitialFormDraft(document.support.createModal?.fields ?? []),
  );

  useEffect(() => {
    const nextDefaults = resolveFilterDefaults(document);
    const nextNav = document.units.find((u) => u.archetypeId === 'eu.region.nav');
    setNavCollapsed(Boolean(nextNav?.config?.defaultCollapsed));
    setActiveNavId(document.support.nav?.activeId ?? '');
    setTableRows(document.support.table?.rows ?? []);
    setBoardCards(document.support.board?.cards ?? []);
    setActiveTab(nextDefaults.tab);
    setSearchValue('');
    setActiveFilter(nextDefaults.filter);
    setActiveSort(nextDefaults.sort);
    setTableSort(null);
    setSelectedSource(null);
    setSelectedRecordId(null);
    setDrawerOpen(false);
    setModalOpen(false);
    setFormDraft(buildInitialFormDraft(document.support.createModal?.fields ?? []));
  }, [document]);

  const dismissToast = useCallback((id: string) => {
    setLocalToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const emitToast = useCallback(
    (message: string, tone: EuAssemblyTone = 'verified', detail?: string) => {
      if (onToast) {
        onToast(detail ? `${message} · ${detail}` : message, tone);
        return;
      }
      const id = `eu-toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const maxRaw = toastUnit?.config?.maxVisible;
      const maxVisible =
        typeof maxRaw === 'number' && maxRaw > 0 ? Math.min(5, Math.floor(maxRaw)) : 3;
      const hideRaw = toastUnit?.config?.autoHideMs;
      const autoHideMs = typeof hideRaw === 'number' && hideRaw >= 1200 ? hideRaw : 4000;

      setLocalToasts((prev) => [...prev, { id, message, detail, tone }].slice(-maxVisible));
      if (typeof window !== 'undefined') {
        window.setTimeout(() => dismissToast(id), autoHideMs);
      }
    },
    [onToast, toastUnit, dismissToast],
  );

  /* 4. 数据源解析、实时过滤、排序与动态计数 */
  const {
    table: tableSupport,
    board: boardSupport,
    filters: filtersSupport,
    tabs: tabsSupport,
    detail: detailSupport,
    createModal: createModalSupport,
    emptyState: emptyStateSupport,
    header: headerData,
  } = document.support;

  const hasTable = Boolean(tableUnit && tableSupport);
  const hasBoard = Boolean(boardUnit && boardSupport);
  const ledger = workUnit?.config?.layout === 'ledger' && hasTable && !hasBoard;
  const primarySource: 'table' | 'board' | null = hasTable ? 'table' : hasBoard ? 'board' : null;
  const allTabValue = tabsSupport?.allValue ?? 'all';
  const allFilterValue = filtersSupport?.allFilterValue ?? 'all';

  const tabTargetsTable = doesEdgeTargetUnit(
    tabFilterEdges,
    hasTable,
    tabsUnit,
    tableUnit,
    primarySource === 'table',
  );
  const tabTargetsBoard = doesEdgeTargetUnit(
    tabFilterEdges,
    hasBoard,
    tabsUnit,
    boardUnit,
    primarySource === 'board',
  );
  const filterTargetsTable = doesEdgeTargetUnit(
    filterTargetEdges,
    hasTable,
    filterUnit,
    tableUnit,
    primarySource === 'table',
  );
  const filterTargetsBoard = doesEdgeTargetUnit(
    filterTargetEdges,
    hasBoard,
    filterUnit,
    boardUnit,
    primarySource === 'board',
  );

  const tabFieldName =
    tabFilterEdges.find((e) => e.binding?.field)?.binding?.field ?? tabsSupport?.field ?? '';
  const filterFieldForTable =
    filterTargetEdges.find((e) => e.toEid === tableUnit?.eid && e.binding?.field)?.binding?.field ??
    tableSupport?.filterField ??
    tableSupport?.statusField ??
    '';
  const filterFieldForBoard =
    filterTargetEdges.find((e) => e.toEid === boardUnit?.eid && e.binding?.field)?.binding?.field ??
    boardSupport?.filterField ??
    boardSupport?.statusField ??
    '';

  // 页签显示搜索范围，状态选项再叠加当前页签。结果分母保留该页签的未搜索总量。
  const searchedTableRows = useMemo(
    () => filterTargetsTable && tableSupport
      ? searchRecords(tableRows, tableSupport.searchFields, searchValue)
      : tableRows,
    [filterTargetsTable, tableSupport, tableRows, searchValue],
  );
  const searchedBoardCards = useMemo(
    () => filterTargetsBoard && boardSupport
      ? searchRecords(boardCards, boardSupport.searchFields, searchValue)
      : boardCards,
    [filterTargetsBoard, boardSupport, boardCards, searchValue],
  );
  const tabScopedTableRows = useMemo(
    () =>
      !hasTable
        ? []
        : !tabTargetsTable || !tabFieldName || activeTab === allTabValue
          ? searchedTableRows
          : searchedTableRows.filter((row) => stringifyRecordValue(row[tabFieldName]) === activeTab),
    [hasTable, tabTargetsTable, tabFieldName, activeTab, allTabValue, searchedTableRows],
  );

  const tabScopedBoardCards = useMemo(
    () =>
      !hasBoard
        ? []
        : !tabTargetsBoard || !tabFieldName || activeTab === allTabValue
          ? searchedBoardCards
          : searchedBoardCards.filter((card) => stringifyRecordValue(card[tabFieldName]) === activeTab),
    [hasBoard, tabTargetsBoard, tabFieldName, activeTab, allTabValue, searchedBoardCards],
  );

  const filteredTableRows = useMemo(
    () =>
      !hasTable || !tableSupport
        ? []
        : queryRecords({
            records: tabScopedTableRows,
            filterEnabled: filterTargetsTable,
            activeFilter,
            allFilterValue,
            filterField: filterFieldForTable,
            activeSort,
            explicitSort: tableSort,
          }),
    [
      hasTable,
      tableSupport,
      tabScopedTableRows,
      filterTargetsTable,
      activeFilter,
      allFilterValue,
      filterFieldForTable,
      activeSort,
      tableSort,
    ],
  );

  const filteredBoardCards = useMemo(
    () =>
      !hasBoard || !boardSupport
        ? []
        : queryRecords({
            records: tabScopedBoardCards,
            filterEnabled: filterTargetsBoard,
            activeFilter,
            allFilterValue,
            filterField: filterFieldForBoard,
            activeSort,
          }),
    [
      hasBoard,
      boardSupport,
      tabScopedBoardCards,
      filterTargetsBoard,
      activeFilter,
      allFilterValue,
      filterFieldForBoard,
      activeSort,
    ],
  );

  const useTableForTabs = tabTargetsTable || (!tabTargetsBoard && primarySource === 'table');
  const useTableForFilter =
    filterTargetsTable || (!filterTargetsBoard && primarySource === 'table');

  const computedTabOptions = useMemo((): readonly TabSwitchOption[] => {
    if (!tabsSupport) return [];
    const records = useTableForTabs ? searchedTableRows : searchedBoardCards;
    return withDynamicCounts(tabsSupport.options, records, allTabValue, tabFieldName).map(
      (opt) => ({
        value: opt.value,
        label: opt.label,
        count: opt.count,
        disabled: opt.disabled,
      }),
    );
  }, [tabsSupport, useTableForTabs, searchedTableRows, searchedBoardCards, allTabValue, tabFieldName]);

  const computedFilterOptions = useMemo((): readonly FilterOption[] => {
    if (!filtersSupport) return [];
    const records = useTableForFilter ? tabScopedTableRows : tabScopedBoardCards;
    const field = useTableForFilter ? filterFieldForTable : filterFieldForBoard;
    return withDynamicCounts(filtersSupport.filterOptions, records, allFilterValue, field);
  }, [
    filtersSupport,
    useTableForFilter,
    tabScopedTableRows,
    tabScopedBoardCards,
    filterFieldForTable,
    filterFieldForBoard,
    allFilterValue,
  ]);

  /* 5. account 核算边动态 KPI 重算 */
  const computedMetrics = useMemo((): readonly MetricItem[] => {
    const rawMetrics = document.support.metrics ?? [];
    if (rawMetrics.length === 0) return [];

    const tableCtx = {
      records: tableRows,
      statusField: tableSupport?.statusField ?? 'status',
      toneField: tableSupport?.toneField ?? 'tone',
    };
    const boardCtx = {
      records: boardCards,
      statusField: boardSupport?.statusField ?? 'status',
      toneField: 'tone',
    };

    const resolveContext = (edge: EuAssemblyEdgeSpec | undefined) => {
      const endpoints = edge ? [edge.fromEid, edge.toEid] : [];
      if (tableUnit && endpoints.includes(tableUnit.eid) && hasTable) return tableCtx;
      if (boardUnit && endpoints.includes(boardUnit.eid) && hasBoard) return boardCtx;
      return primarySource === 'table' ? tableCtx : boardCtx;
    };

    const wildcardEdge = accountEdges.find((e) => !e.binding?.metricId);

    const accounts = rawMetrics.map((item: EuSupportMetricItem) => {
      const specific = accountEdges.find((e) => e.binding?.metricId === item.id);
      const ctx = resolveContext(specific ?? wildcardEdge);
      return {
        item, ctx,
        formula: specific?.binding?.formula ?? item.formula ?? wildcardEdge?.binding?.formula,
        options: {
          field: specific?.binding?.field ?? item.field ?? wildcardEdge?.binding?.field,
          matchValue: specific?.binding?.matchValue ?? item.matchValue ?? wildcardEdge?.binding?.matchValue,
          statusField: ctx.statusField, toneField: ctx.toneField,
        },
      };
    });
    // A subtotal is meaningful only if the record set has a single unambiguous
    // additive measure. Use the same account and unit as the primary reading.
    const sums = accounts.filter(a => a.formula === 'sum' && a.ctx === tableCtx && a.options.field);
    const sum = sums.length === 1 ? sums[0] : undefined;
    const rowUnit = filtersSupport?.countUnit ?? '条';
    return accounts.map(({ item, ctx, formula, options }): MetricItem => {
      const base: MetricItem = {
        id: item.id,
        label: item.label,
        value: item.value,
        unit: item.unit,
        delta: item.delta,
        trend: item.trend,
        tone: item.tone,
        progress: item.progress,
        caption: item.caption,
      };
      if (!formula) return base;

      const numericResult = evaluateAccountFormula(ctx.records, formula, options);
      if (ledger && ctx === tableCtx) {
        const scoped = { ...base, formula };
        const records = ctx.records;
        if (formula === 'verified_ratio') {
          if (!records.length) {
            return { ...scoped, value: '—', unit: undefined, progress: undefined, caption: item.caption ?? '暂无样本' };
          }
          const matched = records.filter(r => accountRecordState(r, options) === (options.matchValue ?? 'verified')).length;
          return {
            ...scoped, value: numericResult, unit: '%', progress: numericResult,
            ratio: { matched, total: records.length, unit: rowUnit },
          };
        }
        if (formula === 'sum') {
          const key = options.field;
          const values = key ? records.map(record => {
            const value = record[key];
            return typeof value === 'number' || (typeof value === 'string' && value.trim())
              ? Number(value) : NaN;
          }) : [];
          const usable = values.length > 0 && values.every(value => Number.isFinite(value) && value >= 0);
          const largest = usable ? values.reduce((hi, n) => Math.max(hi, n), 0) : undefined;
          return {
            ...scoped, value: formatComputedNumber(numericResult),
            // Don't invent a time series, truncate the sample, or draw negative quantities as positive.
            samples: usable && values.length > 1 && values.length <= 16 && largest ? values : undefined,
            caption: item.caption ?? (largest !== undefined
              ? `单${rowUnit.length === 1 ? rowUnit : '条'}最高 ${formatComputedNumber(largest)} ${item.unit ?? ''}`.trim() : undefined),
          };
        }
        if (formula === 'count' && tableSupport?.lockedField && options.matchValue === undefined) {
          const key = tableSupport.lockedField;
          const locked = records.filter(record => record[key] === true).length;
          return { ...scoped, value: numericResult, caption: item.caption ?? `已锁定 ${locked} ${item.unit ?? rowUnit}` };
        }
        if (formula === 'blocked_count' && sum) {
          const blocked = records.filter(r => accountRecordState(r, options) === (options.matchValue ?? 'blocked'));
          const quantity = evaluateAccountFormula(blocked, 'sum', sum.options);
          return {
            ...scoped, value: numericResult,
            caption: item.caption ?? `涉及 ${formatComputedNumber(quantity)} ${sum.item.unit ?? ''}`.trim(),
          };
        }
        return { ...scoped, value: numericResult };
      }
      if (formula === 'sum') return { ...base, value: formatComputedNumber(numericResult) };
      if (formula === 'verified_ratio') {
        return {
          ...base,
          value: item.unit === '%' ? numericResult : `${numericResult}%`,
          progress: numericResult,
        };
      }
      return { ...base, value: numericResult };
    });
  }, [
    document.support.metrics,
    ledger,
    tableSupport?.lockedField,
    filtersSupport?.countUnit,
    accountEdges,
    tableUnit,
    boardUnit,
    hasTable,
    hasBoard,
    primarySource,
    tableRows,
    boardCards,
    tableSupport?.statusField,
    tableSupport?.toneField,
    boardSupport?.statusField,
  ]);

  /* 6. 看板列与数据表列投影 */
  const projectedBoardColumns = useMemo((): readonly BoardColumnSpec<EuSupportBoardCard>[] => {
    if (!hasBoard || !boardSupport) return [];
    return boardSupport.columns.map((col) => ({
      id: col.id,
      title: col.title,
      tone: col.tone,
      limit: col.limit,
      cards: filteredBoardCards.filter((card) => card.columnId === col.id),
    }));
  }, [hasBoard, boardSupport, filteredBoardCards]);

  const projectedTableColumns = useMemo((): readonly DataTableColumn<EuSupportRecord>[] => {
    if (!hasTable || !tableSupport) return [];
    return tableSupport.columns.map(
      (col: EuSupportTableColumn): DataTableColumn<EuSupportRecord> => ({
        key: col.key,
        header: col.header,
        align: col.align,
        width: col.width,
        sortable: col.sortable,
        mono: col.mono ?? MONO_FORMATS.has(col.format),
        render: (row) => {
          const cell = formatCellValue(row, col.key, col.format, {
            unit: col.unit,
            toneField: col.toneField ?? tableSupport.toneField ?? 'tone',
            lockedField: col.lockedField ?? tableSupport.lockedField ?? 'locked',
          });
          if (!col.secondaryField) return cell;
          const secondary = stringifyRecordValue(row[col.secondaryField]).trim();
          const description = detailSupport?.metadataFields.find(item => item.key === col.secondaryField);
          return (
            <span className="kwb-ledger-cell">
              <span className="kwb-ledger-cell-primary">{cell}</span>
              {secondary && secondary !== stringifyRecordValue(row[col.key]).trim() && (
                <span className="kwb-ledger-cell-secondary" title={description?.label}>{secondary}</span>
              )}
            </span>
          );
        },
      }),
    );
  }, [hasTable, tableSupport, detailSupport]);

  // A table with its own filter bar has one sort state, including after a resize.
  // Keep the declared aliases (quantityDesc etc.) and expose every sortable header
  // in the picker so a narrow record list never loses a sorting operation.
  const pairedSort = Boolean(
    filterUnit && filterTargetsTable && !filterTargetsBoard && filtersSupport?.sortOptions?.length,
  );
  const sortChoices = useMemo(() => {
    const declared = filtersSupport?.sortOptions;
    if (!pairedSort || !declared) return declared;
    const options = [...declared];
    for (const column of projectedTableColumns) {
      if (!column.sortable) continue;
      for (const direction of ['asc', 'desc'] as const) {
        if (options.some(({ value }) => {
          const spec = parseSortSpec(value);
          return spec.field === column.key && spec.direction === direction;
        })) continue;
        options.push({
          value: `${column.key}:${direction}`,
          label: `${column.header}${direction === 'asc' ? '升序' : '降序'}`,
        });
      }
    }
    return options;
  }, [pairedSort, filtersSupport, projectedTableColumns]);
  const activeSpec = filterTargetsTable && activeSort ? parseSortSpec(activeSort) : null;
  const visibleSort = tableSort ?? (activeSpec
    ? { columnKey: activeSpec.field, direction: activeSpec.direction }
    : null);
  const onHeaderSort = (next: DataTableSortState) => {
    const choice = pairedSort && sortChoices?.find(({ value }) => {
      const sort = parseSortSpec(value);
      return sort.field === next.columnKey && sort.direction === next.direction;
    });
    if (choice) {
      setActiveSort(choice.value);
      setTableSort(null);
    } else {
      setTableSort(next);
    }
  };

  /* 7. 详情抽屉选中记录、锁区护栏与状态推进 */
  const canRowOpenDrawer = Boolean(
    detailUnit &&
      detailSupport &&
      (rowOpensDrawerEdges.length === 0 ||
        rowOpensDrawerEdges.some((edge) => edge.toEid === detailUnit.eid)),
  );

  const selectedRecord = useMemo((): EuSupportRecord | null => {
    if (!selectedRecordId) return null;
    if (selectedSource === 'board' || (!selectedSource && primarySource === 'board')) {
      return boardCards.find((card) => card.id === selectedRecordId) ?? null;
    }
    if (!tableSupport) return null;
    return (
      tableRows.find(
        (row) => stringifyRecordValue(row[tableSupport.rowKeyField]) === selectedRecordId,
      ) ?? null
    );
  }, [selectedRecordId, selectedSource, primarySource, boardCards, tableSupport, tableRows]);

  const effectiveLockField =
    lockProtectsEdges.find((e) => e.binding?.field)?.binding?.field ??
    detailSupport?.lockNotice?.recordLockedField ??
    (selectedSource === 'board' ? boardSupport?.lockedField : tableSupport?.lockedField) ??
    'locked';

  const isSelectedRecordLocked = Boolean(
    selectedRecord &&
      (Boolean(selectedRecord[effectiveLockField]) ||
        (selectedSource === 'table' && tableUnit?.mutability === 'LOCKED') ||
        (selectedSource === 'board' && boardUnit?.mutability === 'LOCKED')),
  );

  const selectedLockRationale = useMemo(() => {
    if (!selectedRecord) return '';
    for (const candidate of [selectedRecord.lockRationale, selectedRecord.lockReason]) {
      if (typeof candidate === 'string' && candidate.trim()) return candidate;
    }
    const sourceUnit = selectedSource === 'board' ? boardUnit : tableUnit;
    return (
      detailSupport?.lockNotice?.rationale ??
      sourceUnit?.lockRationale ??
      detailUnit?.lockRationale ??
      '这条记录已锁定，无法直接修改。'
    );
  }, [
    selectedRecord,
    detailSupport?.lockNotice?.rationale,
    selectedSource,
    boardUnit,
    tableUnit,
    detailUnit?.lockRationale,
  ]);

  // 保留装配单的原始锁定依据，业务视图只替换工程符号。
  const lockTitle = detailSupport?.lockNotice?.title ?? '记录已锁定';
  const displayLockTitle = lockTitle.replace(/⊥_A\s*/g, '').replace(/锁区保护/g, '锁定').trim() || '记录已锁定';
  const displayLockRationale = selectedLockRationale
    .replace(/依据\s*⊥_A\s*(?:锁区|保护)规则/g, '按锁定规则')
    .replace(/受\s*⊥_A\s*(?:锁区保护|护栏锁死)(?=禁止)/g, '已锁定，')
    .replace(/受\s*⊥_A\s*(?:锁区保护|护栏锁死)/g, '已锁定')
    .replace(/\s*⊥_A\s*/g, '操作限制');

  const handleResetFilters = useCallback(() => {
    setSearchValue('');
    setActiveFilter(defaults.filter);
    setActiveTab(defaults.tab);
    setActiveSort(defaults.sort);
    setTableSort(null);
    const stage = stageRef.current;
    (stage?.querySelector<HTMLElement>('.kwb-filter-search-input')
      ?? stage?.querySelector<HTMLElement>('.kwb-tab--active'))?.focus();
  }, [defaults]);

  const isFilterDirty =
    searchValue.trim().length > 0 ||
    activeFilter !== defaults.filter ||
    activeTab !== defaults.tab ||
    activeSort !== defaults.sort ||
    tableSort !== null;

  const handleStatusAction = useCallback(
    (action: EuSupportStatusAction) => {
      if (!selectedRecord || !selectedRecordId) return;
      if (isSelectedRecordLocked && action.blockedWhenLocked !== false) {
        emitToast('记录已锁定，无法修改状态', 'blocked', displayLockRationale);
        return;
      }

      const titleText =
        detailSupport?.titleField && selectedRecord[detailSupport.titleField]
          ? stringifyRecordValue(selectedRecord[detailSupport.titleField])
          : selectedRecordId;

      if (selectedSource === 'board' && boardSupport) {
        const currentCard = boardCards.find((card) => card.id === selectedRecordId);
        if (!currentCard) return;

        let targetColumnId = currentCard.columnId;
        let targetColTitle = '';
        let targetColTone: BaselineStatusTone | undefined;

        if (action.targetColumnId === '__next__') {
          const idx = boardSupport.columns.findIndex((c) => c.id === currentCard.columnId);
          const nextCol = idx >= 0 ? boardSupport.columns[idx + 1] : undefined;
          if (!nextCol) {
            emitToast(`「${titleText}」已处于最终阶段列`, 'muted');
            return;
          }
          targetColumnId = nextCol.id;
          targetColTitle = nextCol.title;
          targetColTone = nextCol.tone;
        } else if (action.targetColumnId) {
          const targetCol = boardSupport.columns.find((c) => c.id === action.targetColumnId);
          targetColumnId = action.targetColumnId;
          targetColTitle = targetCol?.title ?? action.targetStatus;
          targetColTone = targetCol?.tone;
        }

        const nextTone = action.targetTone ?? targetColTone ?? currentCard.tone ?? 'verified';
        const statusField = detailSupport?.statusField ?? boardSupport.statusField ?? 'status';
        const nextStatus = action.targetStatus || targetColTitle || currentCard.statusLabel || '';

        setBoardCards((prev) =>
          prev.map((card) =>
            card.id === selectedRecordId
              ? {
                  ...card,
                  columnId: targetColumnId,
                  tone: nextTone,
                  status: nextStatus,
                  statusLabel: nextStatus,
                  [statusField]: nextStatus,
                }
              : card,
          ),
        );
        emitToast(`${titleText} 已转为「${targetColTitle || nextStatus}」`, nextTone);
        return;
      }

      if (tableSupport) {
        const keyField = tableSupport.rowKeyField;
        const statusField = detailSupport?.statusField ?? tableSupport.statusField;
        const toneField = detailSupport?.toneField ?? tableSupport.toneField ?? 'tone';
        const nextTone =
          action.targetTone ??
          (isEuAssemblyTone(action.targetStatus) ? action.targetStatus : 'verified');

        setTableRows((prev) =>
          prev.map((row) => {
            if (stringifyRecordValue(row[keyField]) !== selectedRecordId) return row;
            return {
              ...row,
              [statusField]: action.targetStatus,
              [toneField]: nextTone,
              ...('statusLabel' in row && statusField !== 'statusLabel'
                ? { statusLabel: action.targetStatus }
                : {}),
            };
          }),
        );
        // The current result is already visible and announced by the open drawer.
        // Keep the optional host event without painting a second confirmation.
        onToast?.(`${titleText} 已转为「${action.targetStatus}」`, nextTone);
      }
    },
    [
      selectedRecord,
      selectedRecordId,
      isSelectedRecordLocked,
      displayLockRationale,
      detailSupport,
      selectedSource,
      boardSupport,
      boardCards,
      tableSupport,
      emitToast,
      onToast,
    ],
  );

  /* 8. 新建弹窗触发判断与受控提交 */
  const canOpenCreateModal = Boolean(
    modalUnit &&
      createModalSupport &&
      headerUnit?.config?.showPrimaryAction !== false &&
      (headerOpensModalEdges.length === 0 ||
        headerOpensModalEdges.some((edge) => edge.toEid === modalUnit.eid)),
  );

  const modalAppendTarget = useMemo((): 'table' | 'board' | null => {
    for (const edge of modalAppendsEdges) {
      const target = unitByEid.get(edge.toEid);
      if (target?.archetypeId === 'eu.subject.table' && hasTable) return 'table';
      if (target?.archetypeId === 'eu.subject.board' && hasBoard) return 'board';
    }
    return primarySource;
  }, [modalAppendsEdges, unitByEid, hasTable, hasBoard, primarySource]);

  const openCreateModal = useCallback(() => {
    if (!createModalSupport) return;
    setFormDraft(buildInitialFormDraft(createModalSupport.fields));
    setModalOpen(true);
  }, [createModalSupport]);

  const finishRecordCreation = useCallback(
    (source: 'table' | 'board', recordId: string, toastTitle: string, toastDetail?: string) => {
      setSelectedSource(source);
      setSelectedRecordId(recordId);
      setDrawerOpen(false);
      setModalOpen(false);
      setSearchValue('');
      setActiveFilter(defaults.filter);
      setActiveTab(defaults.tab);
      emitToast(toastTitle, 'verified', toastDetail);
    },
    [defaults, emitToast],
  );

  const handleCreateSubmit = useCallback(() => {
    if (!createModalSupport || !modalAppendTarget) return;

    const errors: Record<string, string> = {};
    for (const field of createModalSupport.fields) {
      if (field.kind === 'switch') continue;
      const rawVal = (formDraft.values[field.key] ?? '').trim();
      if (field.required && rawVal.length === 0) {
        errors[field.key] = `请填写「${field.label}」`;
      } else if (field.kind === 'number' && rawVal.length > 0) {
        const value = Number(rawVal);
        if (!Number.isFinite(value)) errors[field.key] = '请输入有效数字';
        else if (field.integer && !Number.isInteger(value)) errors[field.key] = '请输入整数';
        else if (field.integer && !Number.isSafeInteger(value)) errors[field.key] = '数值过大，无法准确记录';
        else if (field.min !== undefined && value < field.min) errors[field.key] = `不能小于 ${field.min}`;
        else if (field.max !== undefined && value > field.max) errors[field.key] = `不能大于 ${field.max}`;
      }
      if (rawVal && (modalAppendTarget === 'table' && field.key === tableSupport?.rowKeyField
        ? tableRows.some(row => stringifyRecordValue(row[field.key]) === rawVal)
        : modalAppendTarget === 'board' && field.key === 'id' && boardCards.some(card => card.id === rawVal))) {
        errors[field.key] = `「${field.label}」已存在，请换一个编号`;
      }
    }
    if (Object.keys(errors).length > 0) {
      setFormDraft((prev) => ({ ...prev, errors }));
      return;
    }

    const baseRecord: Record<string, EuSupportRecordValue> = {
      ...(createModalSupport.defaultRecordValues ?? {}),
    };
    for (const field of createModalSupport.fields) {
      if (field.kind === 'switch') {
        baseRecord[field.key] = Boolean(formDraft.switches[field.key]);
      } else if (field.kind === 'number') {
        const raw = (formDraft.values[field.key] ?? '').trim();
        baseRecord[field.key] = raw === '' ? 0 : Number(raw);
      } else {
        const raw = (formDraft.values[field.key] ?? '').trim();
        baseRecord[field.key] =
          field.key === 'tags'
            ? raw
              ? raw.split(/[,，、]/).map((t) => t.trim()).filter(Boolean)
              : []
            : raw;
      }
    }

    if (modalAppendTarget === 'board' && boardSupport) {
      const prefix = createModalSupport.idPrefix ?? 'CARD';
      const generatedCode = generateNextRecordCode(prefix, boardCards, 'id');
      const firstColumn = boardSupport.columns[0];
      const requestedColumnId =
        typeof baseRecord.columnId === 'string' &&
        boardSupport.columns.some((col) => col.id === baseRecord.columnId)
          ? baseRecord.columnId
          : (firstColumn?.id ?? 'planned');
      const targetColumn =
        boardSupport.columns.find((col) => col.id === requestedColumnId) ?? firstColumn;
      const trimStr = (val: EuSupportRecordValue) =>
        typeof val === 'string' && val.trim() ? val.trim() : '';

      const cardCode = trimStr(baseRecord.code) || generatedCode;
      const cardStatusLabel =
        trimStr(baseRecord.statusLabel) ||
        trimStr(baseRecord.status) ||
        targetColumn?.title ||
        '待处理';

      const newCard: EuSupportBoardCard = {
        ...baseRecord,
        id: trimStr(baseRecord.id) || `${prefix.toLowerCase()}-${Date.now()}`,
        code: cardCode,
        columnId: requestedColumnId,
        title: trimStr(baseRecord.title) || cardCode,
        tone: toSafeTone(baseRecord.tone ?? targetColumn?.tone, 'pending'),
        status: cardStatusLabel,
        statusLabel: cardStatusLabel,
      };

      setBoardCards((prev) => [newCard, ...prev]);
      finishRecordCreation(
        'board',
        newCard.id,
        `已新建「${newCard.title}」`,
        `已加入「${targetColumn?.title ?? requestedColumnId}」`,
      );
      return;
    }

    if (modalAppendTarget === 'table' && tableSupport) {
      const keyField = tableSupport.rowKeyField;
      const generatedCode = generateNextRecordCode(
        createModalSupport.idPrefix ?? 'REC',
        tableRows,
        keyField,
      );
      const existingKey = baseRecord[keyField];
      const recordKey =
        typeof existingKey === 'string' && existingKey.trim() ? existingKey.trim() : generatedCode;

      baseRecord[keyField] = recordKey;
      if (tableSupport.columns.some((c) => c.key === 'code') && !baseRecord.code) {
        baseRecord.code = generatedCode;
      }

      const statusField = tableSupport.statusField;
      const toneField = tableSupport.toneField ?? 'tone';
      if (baseRecord[statusField] === undefined) baseRecord[statusField] = '待核实';
      if (!isEuAssemblyTone(baseRecord[toneField])) {
        baseRecord[toneField] = isEuAssemblyTone(baseRecord[statusField])
          ? baseRecord[statusField]
          : 'pending';
      }

      setTableRows((prev) => [baseRecord, ...prev]);
      finishRecordCreation(
        'table',
        recordKey,
        `已新建 ${recordKey}`,
      );
    }
  }, [
    createModalSupport,
    modalAppendTarget,
    formDraft,
    boardSupport,
    boardCards,
    tableSupport,
    tableRows,
    finishRecordCreation,
  ]);

  /* 9. 壳层包装与唯一 badge eid 分配 */
  const headerHasStatusBadge = Boolean(
    report.ok &&
      headerUnit &&
      headerData &&
      headerUnit.config?.showStatusBadge !== false &&
      headerData.status,
  );
  const badgeEuIdForHeader = headerHasStatusBadge ? badgeUnit?.eid : undefined;
  const assemblyStatus = (
    <StatusBadge
      {...(!headerHasStatusBadge && badgeUnit ? bindUnitProps(badgeUnit, 'decorator') : {})}
      tone={report.ok ? 'verified' : 'blocked'}
      label={report.ok ? '装配校验通过' : '装配校验未通过'}
      size="sm"
    />
  );

  const handleSkinChange = useCallback(
    (nextSkin: KaiwuFrozenSkinId) => {
      if (!controlledSkin) setLocalSkin(nextSkin);
      onSkinChange?.(nextSkin);
      onToast?.(`已切换皮肤：${KAIWU_FROZEN_SKIN_CATALOG[nextSkin].name}`, 'verified');
    },
    [controlledSkin, onSkinChange, onToast],
  );

  const handleThemeChange = useCallback(
    (nextTheme: KaiwuFrozenThemeMode) => {
      if (!controlledTheme) setLocalTheme(nextTheme);
      onThemeChange?.(nextTheme);
      onToast?.(nextTheme === 'dark' ? '已切换至暗色模式' : '已切换至亮色模式', 'verified');
    },
    [controlledTheme, onThemeChange, onToast],
  );

  const toastBarNode = !onToast ? (
    <ToastBar
      {...bindUnitProps(toastUnit, 'decorator')}
      items={localToasts}
      onDismiss={dismissToast}
    />
  ) : undefined;

  const wrapWithShell = (content: ReactNode, drawerNode?: ReactNode): ReactNode => {
    if (embedded) {
      return (
        <>
          {content}
          {drawerNode}
          {toastBarNode}
        </>
      );
    }

    const navItemIcon = hasBoard && !hasTable ? <FolderKanban size={15} /> : <Layers size={15} />;
    const navGroups: readonly NavRailGroup[] =
      document.support.nav?.groups.map((group) => ({
        id: group.id,
        label: group.label,
        items: group.items.map((item) => ({
          id: item.id,
          label: item.label,
          icon: navItemIcon,
          badge: item.badge,
          tone: item.tone,
          disabled: item.disabled,
          locked: item.locked,
        })),
      })) ?? [];

    const navRailNode =
      navUnit && navGroups.length > 0 ? (
        <NavRail
          {...bindUnitProps(navUnit, 'region')}
          groups={navGroups}
          activeId={activeNavId || document.support.nav?.activeId || ''}
          onSelect={(nextId) => {
            setActiveNavId(nextId);
            const item = navGroups.flatMap((g) => g.items).find((i) => i.id === nextId);
            if (item) emitToast(`已定位导航项：${item.label}`, 'verified');
          }}
          collapsed={navCollapsed}
          onToggleCollapse={() => setNavCollapsed((prev) => !prev)}
          ariaLabel={
            typeof navUnit.config?.ariaLabel === 'string'
              ? navUnit.config.ariaLabel
              : `${document.title} 导航`
          }
        />
      ) : undefined;

    const brandSubtitle = typeof shellUnit?.config?.brandSubtitle === 'string'
      ? shellUnit.config.brandSubtitle
      : undefined;
    const engineeringTag = brandSubtitle && /^EU\s*3\.0(?:\s|·|$)/i.test(brandSubtitle);
    const shellElement = (
      <AppShell
        euId={shellUnit?.eid}
        euLabel={shellUnit?.label ?? `${document.title} · 应用骨架`}
        euEvidence={report.ok ? 'verified' : 'blocked'}
        euMutability={shellUnit?.mutability ?? 'LOCKED'}
        euLevel={shellUnit?.level ?? 'L1'}
        euMetaSlot="surface"
        brandTitle={
          typeof shellUnit?.config?.brandTitle === 'string'
            ? shellUnit.config.brandTitle
            : document.title
        }
        brandSubtitle={engineeringTag ? undefined : brandSubtitle}
        skin={effectiveSkin}
        onSkinChange={handleSkinChange}
        theme={effectiveTheme}
        onThemeChange={handleThemeChange}
        navRail={navRailNode}
        navCollapsed={navCollapsed}
        onNavCollapsedChange={setNavCollapsed}
        inspectorMeta={
          <div className="kwb-inline-row">
            {assemblyStatus}
            <span className="kwb-drawer-subtitle">
              {document.domainTag} · {document.revision}{engineeringTag && ` · ${brandSubtitle}`}
            </span>
          </div>
        }
        drawer={drawerNode}
        toastSlot={toastBarNode}
        euProjection={projection}
        showEuInspectorTrigger={shellUnit?.config?.showEuInspectorTrigger !== false}
      >
        {content}
      </AppShell>
    );

    return workUnit ? (
      <div
        className="kwb-assembly-root"
        data-layout={ledger && report.ok ? 'ledger' : undefined}
        {...buildUnitDomAttrs(workUnit)}
        data-assembly-id={document.assemblyId}
      >
        {shellElement}
      </div>
    ) : (
      shellElement
    );
  };

  /* 10. 联合验收未通过：短路呈现阻断裁决单 */
  if (!report.ok) {
    return wrapWithShell(<VerificationVerdictCard document={document} report={report} />);
  }

  /* 11. 联合验收通过：确定性投影全部标准组件 */
  const primarySectionUnit =
    sectionUnits.find(
      (sec) =>
        tableUnit?.parentEid === sec.eid ||
        boardUnit?.parentEid === sec.eid ||
        filterUnit?.parentEid === sec.eid,
    ) ?? sectionUnits[0];

  const metricsSectionUnit = metricsUnit?.parentEid
    ? sectionUnits.find(
        (sec) => sec.eid === metricsUnit.parentEid && sec.eid !== primarySectionUnit?.eid,
      )
    : undefined;

  const colsCfg = metricsUnit?.config?.columns;
  const metricsColumns: 2 | 3 | 4 =
    colsCfg === 2 || colsCfg === 3 || colsCfg === 4
      ? colsCfg
      : computedMetrics.length <= 2
        ? 2
        : computedMetrics.length === 3
          ? 3
          : 4;

  const filterSource = useTableForFilter ? tableRows : boardCards;
  const filterTotalCount = (useTableForFilter ? tabTargetsTable : tabTargetsBoard)
    && tabFieldName && activeTab !== allTabValue
    ? filterSource.filter((rec) => stringifyRecordValue(rec[tabFieldName]) === activeTab).length
    : filterSource.length;
  const filterMatchedCount = useTableForFilter
    ? filteredTableRows.length
    : filteredBoardCards.length;

  const tabsNode =
    tabsUnit && tabsSupport ? (
      <TabSwitch
        {...bindUnitProps(tabsUnit, 'content')}
        options={computedTabOptions}
        value={activeTab}
        onChange={(nextTab) => {
          setActiveTab(nextTab);
          setActiveFilter(defaults.filter);
        }}
        size={tabsUnit.config?.size === 'md' ? 'md' : 'sm'}
        ariaLabel={
          typeof tabsUnit.config?.ariaLabel === 'string' ? tabsUnit.config.ariaLabel : tabsUnit.label
        }
      />
    ) : null;

  const filterBarNode =
    filterUnit && filtersSupport ? (
      <FilterBar
        {...bindUnitProps(filterUnit, 'region')}
        searchValue={searchValue}
        onSearchChange={setSearchValue}
        searchPlaceholder={
          typeof filterUnit.config?.searchPlaceholder === 'string'
            ? filterUnit.config.searchPlaceholder
            : (filtersSupport.searchPlaceholder ?? '检索关键词…')
        }
        filterOptions={computedFilterOptions}
        activeFilter={activeFilter}
        allFilterValue={allFilterValue}
        onFilterChange={setActiveFilter}
        sortOptions={sortChoices}
        activeSort={activeSort}
        onSortChange={(nextSort) => {
          setActiveSort(nextSort);
          setTableSort(null);
        }}
        totalCount={filterTotalCount}
        filteredCount={filterMatchedCount}
        countUnit={
          typeof filterUnit.config?.countUnit === 'string'
            ? filterUnit.config.countUnit
            : (filtersSupport.countUnit ?? '条记录')
        }
        onReset={
          filterUnit.config?.showReset !== false && isFilterDirty && filterMatchedCount > 0
            ? handleResetFilters
            : undefined
        }
      />
    ) : null;

  const emptyTitleText = emptyStateSupport?.title ?? '暂无匹配记录';
  const emptyDescText = emptyStateSupport?.description ?? '请调整搜索词或筛选条件。';
  const emptyActionText = emptyStateSupport?.actionLabel ?? '重置筛选';
  const recoverResults = () => {
    handleResetFilters();
    if (tabsSupport?.options.some((opt) => opt.value === allTabValue && !opt.disabled)) {
      setActiveTab(allTabValue);
    }
    if (filtersSupport?.filterOptions.some((opt) => opt.value === allFilterValue)) {
      setActiveFilter(allFilterValue);
    }
  };
  const tableUsesEmptyEuId = hasTable && filteredTableRows.length === 0;
  const boardUsesEmptyEuId = !tableUsesEmptyEuId && hasBoard && filteredBoardCards.length === 0;

  const createTriggerBtn =
    canOpenCreateModal && createModalSupport ? (
      <ActionButton
        variant="secondary"
        label={createModalSupport.triggerLabel}
        icon={<Plus size={14} />}
        onClick={openCreateModal}
      />
    ) : undefined;

  const tableNode =
    hasTable && tableUnit && tableSupport ? (
      <DataTable
        {...bindUnitProps(tableUnit, 'subject')}
        emptyEuId={tableUsesEmptyEuId ? emptyUnit?.eid : undefined}
        columns={projectedTableColumns}
        rows={filteredTableRows}
        getRowKey={(row) => stringifyRecordValue(row[tableSupport.rowKeyField])}
        selectedRowKey={selectedSource === 'table' ? selectedRecordId : null}
        onSelectRow={
          canRowOpenDrawer && tableUnit.config?.selectable !== false
            ? (row) => {
                setSelectedSource('table');
                setSelectedRecordId(stringifyRecordValue(row[tableSupport.rowKeyField]));
                setDrawerOpen(true);
              }
            : undefined
        }
        sortState={visibleSort}
        onSortChange={onHeaderSort}
        compactRecords={pairedSort && tableSupport.columns.at(-1)?.format === 'badge'}
        density={
          tableUnit.config?.density === 'compact' || tableSupport.density === 'compact'
            ? 'compact'
            : 'comfortable'
        }
        caption={
          typeof tableUnit.config?.caption === 'string'
            ? tableUnit.config.caption
            : (tableSupport.caption ?? tableUnit.label)
        }
        emptyTitle={tableRows.length ? emptyTitleText : '暂无记录'}
        emptyDescription={tableRows.length ? emptyDescText : ''}
        emptyAction={
          <div className="kwb-inline-row">
            {tableRows.length > 0 && (
              <ActionButton variant="primary" label={emptyActionText} onClick={recoverResults} />
            )}
            {modalAppendTarget === 'table' && (!headerUnit || !headerData) && createTriggerBtn}
          </div>
        }
      />
    ) : null;

  const boardNode =
    hasBoard && boardUnit && boardSupport ? (
      filteredBoardCards.length === 0 ? (
        <div {...buildUnitDomAttrs(boardUnit)}>
        <EmptyState
          euId={boardUsesEmptyEuId ? (emptyUnit?.eid ?? `${boardUnit.eid}:empty`) : `${boardUnit.eid}:empty`}
          euLabel={emptyUnit?.label ?? '看板空态引导'}
          euEvidence={emptyUnit?.evidenceState}
          euMutability={emptyUnit?.mutability}
          euLevel={emptyUnit?.level ?? 'L5'}
          euMetaSlot="decorator"
          title={boardCards.length ? emptyTitleText : '暂无任务'}
          description={boardCards.length ? emptyDescText : ''}
          icon={<Inbox size={20} />}
          actionLabel={boardCards.length ? emptyActionText : undefined}
          onAction={recoverResults}
          compact={Boolean(emptyUnit?.config?.compact)}
          secondaryAction={modalAppendTarget === 'board' && (!headerUnit || !headerData) && createTriggerBtn}
        />
        </div>
      ) : (
        <BoardColumns
          {...bindUnitProps(boardUnit, 'subject')}
          columns={projectedBoardColumns}
          selectedCardId={selectedSource === 'board' ? selectedRecordId : null}
          onSelectCard={
            canRowOpenDrawer
              ? (card) => {
                  setSelectedSource('board');
                  setSelectedRecordId(card.id);
                  setDrawerOpen(true);
                }
              : undefined
          }
          emptyColumnText={
            typeof boardUnit.config?.emptyColumnText === 'string'
              ? boardUnit.config.emptyColumnText
              : (boardSupport.emptyColumnText ?? '本列暂无条目')
          }
        />
      )
    ) : null;

  /* 详情抽屉节点 */
  const drawerStatusField =
    detailSupport?.statusField ??
    (selectedSource === 'board' ? boardSupport?.statusField : tableSupport?.statusField) ??
    'status';
  const drawerToneField =
    detailSupport?.toneField ??
    (selectedSource === 'board' ? 'tone' : tableSupport?.toneField) ??
    'tone';

  const drawerMetadata: readonly DetailKeyValue[] =
    selectedRecord && detailSupport
      ? detailSupport.metadataFields.map((metaField) => ({
          key: metaField.key,
          label: metaField.label,
          mono: metaField.mono ?? MONO_FORMATS.has(metaField.format),
          value: formatCellValue(selectedRecord, metaField.key, metaField.format, {
            unit: metaField.unit,
            toneField: detailSupport.toneField ?? 'tone',
            lockedField: effectiveLockField,
          }),
        }))
      : [];

  const currentColIdx =
    selectedSource === 'board' && selectedRecord && boardSupport
      ? boardSupport.columns.findIndex((col) => col.id === selectedRecord.columnId)
      : -1;
  const nextBoardColumnTitle =
    boardSupport && currentColIdx >= 0 ? boardSupport.columns[currentColIdx + 1]?.title : undefined;

  const detailDrawerNode =
    detailUnit && detailSupport ? (
      <DetailDrawer
        {...bindUnitProps(detailUnit, 'region')}
        open={drawerOpen && Boolean(selectedRecord)}
        onClose={() => setDrawerOpen(false)}
        title={
          (selectedRecord && stringifyRecordValue(selectedRecord[detailSupport.titleField])) ||
          '记录详情'
        }
        subtitle={
          selectedRecord && detailSupport.subtitleField
            ? stringifyRecordValue(selectedRecord[detailSupport.subtitleField]) || undefined
            : undefined
        }
        badge={
          selectedRecord
            ? {
                label:
                  stringifyRecordValue(
                    selectedRecord[drawerStatusField] ?? selectedRecord.statusLabel,
                  ) || '状态未标注',
                tone: toSafeTone(selectedRecord[drawerToneField] ?? selectedRecord.tone, 'muted'),
                locked: isSelectedRecordLocked,
              }
            : undefined
        }
        width={
          detailUnit.config?.width === 'wide' || detailSupport.width === 'wide'
            ? 'wide'
            : 'standard'
        }
        lockNotice={
          isSelectedRecordLocked && detailUnit.config?.showLockBanner !== false
            ? {
                locked: true,
                title: displayLockTitle,
                rationale: displayLockRationale,
              }
            : undefined
        }
        metadata={drawerMetadata}
        footer={
          selectedRecord && (
            (detailUnit.config?.allowStatusTransition !== false && detailSupport.statusActions.length > 0) ||
            (isSelectedRecordLocked && detailUnit.config?.showLockBanner === false)
          ) ? (
            <DrawerStatusFooter
              selectedRecord={selectedRecord}
              selectedSource={selectedSource}
              detailSupport={detailSupport}
              allowTransition={detailUnit.config?.allowStatusTransition !== false}
              isLocked={isSelectedRecordLocked}
              lockRationale={displayLockRationale}
              showLockReason={detailUnit.config?.showLockBanner === false}
              drawerStatusField={drawerStatusField}
              nextBoardColumnTitle={nextBoardColumnTitle}
              onAction={handleStatusAction}
            />
          ) : undefined
        }
      >
        {isSelectedRecordLocked && (lockTitle !== displayLockTitle || selectedLockRationale !== displayLockRationale) && (
          <details className="kwb-drawer-subtitle">
            <summary>查看锁定原文</summary>
            <strong>{lockTitle}</strong>
            <div>{selectedLockRationale}</div>
          </details>
        )}
      </DetailDrawer>
    ) : null;

  const metricStripNode =
    metricsUnit && computedMetrics.length > 0 ? (
      <MetricCardStrip
        {...bindUnitProps(metricsUnit, 'subject')}
        columns={metricsColumns}
        items={computedMetrics}
      />
    ) : null;

  const workspaceContent = (
    <div
      {...(embedded ? buildUnitDomAttrs(workUnit) : {})}
      ref={stageRef}
      className="kwb-assembly-stage"
      data-layout={embedded && ledger ? 'ledger' : undefined}
      data-assembly-id={document.assemblyId}
      data-assembly-verdict={report.verdict}
      data-assembly-schema={document.schemaVersion}
    >
      {!headerHasStatusBadge && badgeUnit &&
        (embedded || shellUnit?.config?.showEuInspectorTrigger === false) && (
          <div className="kwb-sr-only">{assemblyStatus}</div>
        )}
      {headerUnit && headerData && (
        <PageHeader
          {...bindUnitProps(headerUnit, 'region')}
          title={headerData.title}
          subtitle={headerData.subtitle}
          breadcrumbs={
            headerUnit.config?.showBreadcrumbs !== false ? headerData.breadcrumbs : undefined
          }
          status={
            headerUnit.config?.showStatusBadge !== false && headerData.status
              ? {
                  ...headerData.status,
                  locked: headerData.status.locked ?? headerUnit.mutability === 'LOCKED',
                }
              : undefined
          }
          statusEuId={badgeEuIdForHeader}
          secondaryActions={
            headerData.secondaryActionLabel && isFilterDirty && filterMatchedCount > 0 &&
            (!filterUnit || !filtersSupport || filterUnit.config?.showReset === false) ? (
              <ActionButton
                variant="secondary"
                label={/同步|刷新/.test(headerData.secondaryActionLabel) ? '重置视图' : headerData.secondaryActionLabel}
                icon={<RotateCcw size={14} />}
                onClick={handleResetFilters}
                title="恢复默认筛选和排序"
              />
            ) : undefined
          }
          primaryAction={
            canOpenCreateModal && createModalSupport ? (
              <ActionButton
                variant={
                  headerUnit.config?.primaryActionVariant === 'secondary' ||
                  headerUnit.config?.primaryActionVariant === 'danger'
                    ? headerUnit.config.primaryActionVariant
                    : 'primary'
                }
                label={headerData.primaryActionLabel ?? createModalSupport.triggerLabel}
                icon={<Plus size={14} />}
                onClick={openCreateModal}
              />
            ) : undefined
          }
        />
      )}

      {metricStripNode &&
        (metricsSectionUnit ? (
          <section
            {...buildUnitDomAttrs(metricsSectionUnit)}
            className="kwb-stack"
            aria-label={metricsSectionUnit.label}
          >
            {metricStripNode}
          </section>
        ) : (
          metricStripNode
        ))}

      {(filterBarNode || tableNode || boardNode || tabsNode) &&
        (primarySectionUnit ? (
          <SectionCard
            {...bindUnitProps(primarySectionUnit, 'region')}
            title={
              typeof primarySectionUnit.config?.title === 'string'
                ? primarySectionUnit.config.title
                : primarySectionUnit.label
            }
            subtitle={
              typeof primarySectionUnit.config?.subtitle === 'string'
                ? primarySectionUnit.config.subtitle
                : undefined
            }
            density={
              primarySectionUnit.config?.density === 'compact' ? 'compact' : 'comfortable'
            }
            muted={Boolean(primarySectionUnit.config?.muted)}
            badge={!filterBarNode && !tabsNode ? {
              label: `${filterMatchedCount} 条记录`,
              tone: 'muted',
            } : undefined}
            actions={tabsNode}
            toolbar={tableNode && !tabsNode ? filterBarNode : undefined}
            flush={Boolean(tableNode)}
          >
            <div className="kwb-stack">
              {(!tableNode || tabsNode) && filterBarNode}
              {tableNode}
              {boardNode}
            </div>
          </SectionCard>
        ) : (
          <div className="kwb-stack">
            {tabsNode}
            {filterBarNode}
            {tableNode}
            {boardNode}
          </div>
        ))}

      {modalUnit && createModalSupport && (
        <AssemblyCreateModal
          assemblyId={document.assemblyId}
          modalUnit={modalUnit}
          formUnit={formUnit}
          support={createModalSupport}
          open={modalOpen}
          draft={formDraft}
          onClose={() => setModalOpen(false)}
          onSubmit={handleCreateSubmit}
          onValueChange={(key, nextValue) =>
            setFormDraft((prev) => {
              const nextErrors = { ...prev.errors };
              delete nextErrors[key];
              return { ...prev, values: { ...prev.values, [key]: nextValue }, errors: nextErrors };
            })
          }
          onSwitchChange={(key, checked) =>
            setFormDraft((prev) => ({
              ...prev,
              switches: { ...prev.switches, [key]: checked },
            }))
          }
        />
      )}
    </div>
  );

  return wrapWithShell(workspaceContent, detailDrawerNode);
}
