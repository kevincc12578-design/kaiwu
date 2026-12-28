import type { EuArchetypeId } from './archetypes.js';
import { makeLiteralGuard } from './internal.js';
import {
  toEu3VisualBucket,
  type Eu3EdgeKind,
  type Eu3EpistemicStatus,
  type Eu3Level,
  type Eu3Mutability,
  type Eu3VisualBucket,
  type KaiwuFrozenSkinId,
  type KaiwuFrozenThemeMode,
} from './types.js';

/**
 * 开物 EU-First 声明式装配单协议（EuAssemblyDocument v3.0.0-eu-assembly）
 * 100% 纯 JSON 数据协议、零 React、零 DOM、零 CSS 表达泄漏。
 */

export const EU_ASSEMBLY_SCHEMA_VERSION = '3.0.0-eu-assembly' as const;

/* ============================================================================
 * 1. 装配单五态语义 Tone ↔ EU 3.0 七细态无损双向映射
 * ========================================================================== */

export const EU_ASSEMBLY_CANONICAL_TONES = ['verified', 'pending', 'muted', 'blocked', 'stale'] as const;
export type EuAssemblyCanonicalTone = (typeof EU_ASSEMBLY_CANONICAL_TONES)[number];

export const EU_ASSEMBLY_TONES = [...EU_ASSEMBLY_CANONICAL_TONES, 'unknown', 'unevaluated'] as const;
export type EuAssemblyTone = (typeof EU_ASSEMBLY_TONES)[number];
export const isEuAssemblyTone = makeLiteralGuard(EU_ASSEMBLY_TONES);

export function normalizeAssemblyTone(tone: EuAssemblyTone): EuAssemblyCanonicalTone {
  return tone === 'unknown' ? 'pending' : tone === 'unevaluated' ? 'muted' : tone;
}

const TONE_TO_EPISTEMIC: Readonly<Record<EuAssemblyTone, Eu3EpistemicStatus>> = Object.freeze({
  verified: 'verified',
  pending: 'unknown',
  unknown: 'unknown',
  muted: 'not_evaluated',
  unevaluated: 'not_evaluated',
  blocked: 'infeasible',
  stale: 'stale',
});

const EPISTEMIC_TO_TONE: Readonly<Record<Eu3EpistemicStatus, EuAssemblyCanonicalTone>> = Object.freeze({
  verified: 'verified',
  unknown: 'pending',
  not_evaluated: 'muted',
  conflict: 'blocked',
  infeasible: 'blocked',
  action_forbidden: 'blocked',
  stale: 'stale',
});

export function assemblyToneToEpistemic(tone: EuAssemblyTone): Eu3EpistemicStatus {
  return TONE_TO_EPISTEMIC[tone];
}

export function epistemicToAssemblyTone(status: Eu3EpistemicStatus): EuAssemblyCanonicalTone {
  return EPISTEMIC_TO_TONE[status];
}

export function assemblyToneToVisualBucket(tone: EuAssemblyTone): Eu3VisualBucket {
  return toEu3VisualBucket(TONE_TO_EPISTEMIC[tone]);
}

/* ============================================================================
 * 2. 支撑键与工程边绑定契约
 * ========================================================================== */

export const EU_ASSEMBLY_SUPPORT_KEYS = [
  'nav',
  'header',
  'metrics',
  'tabs',
  'filters',
  'table',
  'board',
  'detail',
  'createModal',
  'emptyState',
] as const;
export type EuAssemblySupportKey = (typeof EU_ASSEMBLY_SUPPORT_KEYS)[number];
export const isEuAssemblySupportKey = makeLiteralGuard(EU_ASSEMBLY_SUPPORT_KEYS);

export const EU_ASSEMBLY_BINDING_TYPES = [
  'filter_target',
  'tab_filter',
  'row_opens_drawer',
  'header_opens_modal',
  'modal_appends_record',
  'metric_accounts_records',
  'lock_protects_record',
] as const;
export type EuAssemblyBindingType = (typeof EU_ASSEMBLY_BINDING_TYPES)[number];
export const isEuAssemblyBindingType = makeLiteralGuard(EU_ASSEMBLY_BINDING_TYPES);

export const EU_ACCOUNT_FORMULAS = ['count', 'sum', 'verified_ratio', 'pending_count', 'blocked_count'] as const;
export type EuAccountFormula = (typeof EU_ACCOUNT_FORMULAS)[number];
export const isEuAccountFormula = makeLiteralGuard(EU_ACCOUNT_FORMULAS);

export interface EuAssemblyEdgeBinding {
  readonly type: EuAssemblyBindingType;
  readonly field?: string;
  readonly formula?: EuAccountFormula;
  readonly matchValue?: string;
  readonly metricId?: string;
  readonly approvalChannel?: string;
  readonly supportKey?: EuAssemblySupportKey;
}

/* ============================================================================
 * 3. EU 单元节点与 5 类工程边声明
 * ========================================================================== */

export type EuAssemblyConfigPrimitive = string | number | boolean;
export type EuAssemblyUnitConfig = Readonly<Record<string, EuAssemblyConfigPrimitive>>;

export interface EuAssemblyUnitSpec {
  readonly eid: string;
  readonly archetypeId: EuArchetypeId;
  readonly label: string;
  readonly level: Eu3Level;
  readonly parentEid: string | null;
  readonly mutability: Eu3Mutability;
  readonly lockRationale?: string;
  readonly supportKey?: EuAssemblySupportKey;
  readonly evidenceState?: EuAssemblyTone;
  readonly evidenceReason?: string;
  readonly config?: EuAssemblyUnitConfig;
}

export interface EuAssemblyEdgeSpec {
  readonly id: string;
  readonly kind: Eu3EdgeKind;
  readonly fromEid: string;
  readonly toEid: string;
  readonly label: string;
  readonly binding?: EuAssemblyEdgeBinding;
  readonly evidenceState?: EuAssemblyTone;
  readonly reason?: string;
}

/* ============================================================================
 * 4. 纯 JSON 业务支撑数据（Support 维度，100% 脱离 React/DOM）
 * ========================================================================== */

export type EuSupportRecordValue = string | number | boolean | readonly string[] | null | undefined;
export type EuSupportRecord = Readonly<Record<string, EuSupportRecordValue>>;

export type EuSupportColumnFormat = 'text' | 'mono' | 'number' | 'currency' | 'percent' | 'badge' | 'tags';
export type EuSupportColumnWidth = 'auto' | 'compact' | 'wide' | 'numeric';
export type EuSupportActionVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type EuSupportBoardCardPriority = 'low' | 'medium' | 'high' | 'critical';
export type EuSupportMetricTrend = 'up' | 'down' | 'flat';
export type EuSupportFormFieldKind = 'text' | 'number' | 'search' | 'textarea' | 'select' | 'switch';

export interface EuSupportStatusDescriptor {
  readonly label: string;
  readonly tone: EuAssemblyTone;
  readonly locked?: boolean;
}

export interface EuSupportFilterOption {
  readonly value: string;
  readonly label: string;
  readonly count?: number;
  readonly tone?: EuAssemblyTone;
}

export interface EuSupportSortOption {
  readonly value: string;
  readonly label: string;
}

export interface EuSupportFormSelectOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

export interface EuSupportNavItem {
  readonly id: string;
  readonly label: string;
  readonly badge?: string | number;
  readonly tone?: EuAssemblyTone;
  readonly disabled?: boolean;
  readonly locked?: boolean;
}

export interface EuSupportNavGroup {
  readonly id: string;
  readonly label: string;
  readonly items: readonly EuSupportNavItem[];
}

export interface EuSupportNavData {
  readonly groups: readonly EuSupportNavGroup[];
  readonly activeId: string;
}

export interface EuSupportBreadcrumb {
  readonly id: string;
  readonly label: string;
}

export interface EuSupportHeaderData {
  readonly title: string;
  readonly subtitle?: string;
  readonly breadcrumbs?: readonly EuSupportBreadcrumb[];
  readonly status?: EuSupportStatusDescriptor;
  readonly primaryActionLabel?: string;
  readonly secondaryActionLabel?: string;
}

export interface EuSupportMetricItem {
  readonly id: string;
  readonly label: string;
  readonly value: string | number;
  readonly unit?: string;
  readonly delta?: string;
  readonly trend?: EuSupportMetricTrend;
  readonly tone?: EuAssemblyTone;
  readonly progress?: number;
  readonly caption?: string;
  readonly formula?: EuAccountFormula;
  readonly field?: string;
  readonly matchValue?: string;
}

export interface EuSupportTabOption {
  readonly value: string;
  readonly label: string;
  readonly count?: number;
  readonly disabled?: boolean;
}

export interface EuSupportTabsData {
  readonly field: string;
  readonly defaultValue: string;
  readonly allValue?: string;
  readonly options: readonly EuSupportTabOption[];
}

export interface EuSupportFiltersData {
  readonly searchPlaceholder?: string;
  readonly filterOptions: readonly EuSupportFilterOption[];
  readonly defaultFilter?: string;
  readonly allFilterValue?: string;
  readonly sortOptions?: readonly EuSupportSortOption[];
  readonly defaultSort?: string;
  readonly countUnit?: string;
}

export interface EuSupportTableColumn {
  readonly key: string;
  /** Optional second line, bound to a declared, readable detail field of the same record. */
  readonly secondaryField?: string;
  readonly header: string;
  readonly align?: 'left' | 'center' | 'right';
  readonly width?: EuSupportColumnWidth;
  readonly sortable?: boolean;
  readonly mono?: boolean;
  readonly format?: EuSupportColumnFormat;
  readonly toneField?: string;
  readonly lockedField?: string;
  readonly unit?: string;
}

export interface EuSupportTableData {
  readonly columns: readonly EuSupportTableColumn[];
  readonly rows: readonly EuSupportRecord[];
  readonly rowKeyField: string;
  readonly searchFields: readonly string[];
  readonly filterField: string;
  readonly statusField: string;
  readonly lockedField?: string;
  readonly toneField?: string;
  readonly density?: 'compact' | 'comfortable';
  readonly caption?: string;
}

export interface EuSupportBoardColumn {
  readonly id: string;
  readonly title: string;
  readonly tone?: EuAssemblyTone;
  readonly limit?: number;
}

export interface EuSupportBoardCard {
  readonly id: string;
  readonly columnId: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly code?: string;
  readonly priority?: EuSupportBoardCardPriority;
  readonly tone?: EuAssemblyTone;
  readonly status?: string;
  readonly statusLabel?: string;
  readonly timestamp?: string;
  readonly assignee?: string;
  readonly tags?: readonly string[];
  readonly locked?: boolean;
  readonly lockRationale?: string;
  readonly [key: string]: EuSupportRecordValue;
}

export interface EuSupportBoardData {
  readonly columns: readonly EuSupportBoardColumn[];
  readonly cards: readonly EuSupportBoardCard[];
  readonly searchFields: readonly string[];
  readonly filterField: string;
  readonly statusField?: string;
  readonly lockedField?: string;
  readonly emptyColumnText?: string;
}

export interface EuSupportDetailMetadataField {
  readonly key: string;
  readonly label: string;
  readonly mono?: boolean;
  readonly format?: EuSupportColumnFormat;
  readonly unit?: string;
}

export interface EuSupportStatusAction {
  readonly id: string;
  readonly label: string;
  readonly targetStatus: string;
  readonly targetTone?: EuAssemblyTone;
  readonly targetColumnId?: string;
  readonly variant?: EuSupportActionVariant;
  readonly blockedWhenLocked?: boolean;
}

export interface EuSupportDetailLockNotice {
  readonly title?: string;
  readonly rationale: string;
  readonly recordLockedField?: string;
}

export interface EuSupportDetailData {
  readonly titleField: string;
  readonly subtitleField?: string;
  readonly statusField?: string;
  readonly toneField?: string;
  readonly lockNotice?: EuSupportDetailLockNotice;
  readonly metadataFields: readonly EuSupportDetailMetadataField[];
  readonly statusActions: readonly EuSupportStatusAction[];
  readonly width?: 'standard' | 'wide';
}

export interface EuSupportFormFieldSpec {
  readonly key: string;
  readonly label: string;
  readonly kind: EuSupportFormFieldKind;
  readonly min?: number;
  readonly max?: number;
  readonly integer?: boolean;
  readonly placeholder?: string;
  readonly hint?: string;
  readonly required?: boolean;
  readonly defaultValue?: string;
  readonly defaultChecked?: boolean;
  readonly options?: readonly EuSupportFormSelectOption[];
  readonly rows?: number;
  readonly mono?: boolean;
}

export interface EuSupportCreateModalData {
  readonly title: string;
  readonly description?: string;
  readonly triggerLabel: string;
  readonly confirmLabel: string;
  readonly cancelLabel?: string;
  readonly confirmVariant?: 'primary' | 'danger';
  readonly fields: readonly EuSupportFormFieldSpec[];
  readonly defaultRecordValues?: EuSupportRecord;
  readonly idPrefix?: string;
}

export interface EuSupportEmptyStateData {
  readonly title: string;
  readonly description: string;
  readonly actionLabel?: string;
}

export interface EuAssemblySupportData {
  readonly nav?: EuSupportNavData;
  readonly header: EuSupportHeaderData;
  readonly metrics: readonly EuSupportMetricItem[];
  readonly tabs?: EuSupportTabsData;
  readonly filters: EuSupportFiltersData;
  readonly table?: EuSupportTableData;
  readonly board?: EuSupportBoardData;
  readonly detail?: EuSupportDetailData;
  readonly createModal?: EuSupportCreateModalData;
  readonly emptyState?: EuSupportEmptyStateData;
}

/* ============================================================================
 * 5. 顶层声明式 EU 装配单文档
 * ========================================================================== */

export interface EuAssemblyDocument {
  readonly schemaVersion: typeof EU_ASSEMBLY_SCHEMA_VERSION;
  readonly assemblyId: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly revision: string;
  readonly skin: KaiwuFrozenSkinId;
  readonly theme: KaiwuFrozenThemeMode;
  readonly domainTag: string;
  readonly units: readonly EuAssemblyUnitSpec[];
  readonly edges: readonly EuAssemblyEdgeSpec[];
  readonly support: EuAssemblySupportData;
}
