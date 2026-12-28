import type { ReactNode } from 'react';
import type {
  BaselineComponentName,
  Eu3Level,
  Eu3MetaSlot,
  Eu3Mutability,
  Eu3Projection,
  Eu3TraitKey,
  Eu3ValidationResult,
  EuAccountFormula,
  EuArchetypeId,
  EuAssemblyTone,
  EuSupportActionVariant,
  EuSupportBoardCardPriority,
  EuSupportColumnWidth,
  EuSupportFormFieldKind,
  EuSupportFormSelectOption,
  EuSupportMetricTrend,
  EuSupportSortOption,
  KaiwuFrozenSkinId,
  KaiwuFrozenThemeMode,
} from '@kaiwu/core-contracts/eu3';

export type BaselineSkinId = KaiwuFrozenSkinId;
export type BaselineThemeMode = KaiwuFrozenThemeMode;
export type BaselineStatusTone = EuAssemblyTone;
export type BaselineRegisteredComponentId = BaselineComponentName;
export type Eu3EvidenceState = EuAssemblyTone;

export type Eu3BaselineLayer = 'L1' | 'L2' | 'L3' | 'L4';

export type Eu3BaselineMediaFamily =
  | 'APP_WORKBENCH'
  | 'NARRATIVE_SITE'
  | 'SPATIAL_3D'
  | 'GRAPHIC_DESIGN'
  | 'EDITORIAL'
  | 'MOTION'
  | 'LIVE2D';

export interface Eu3ComponentMeta {
  readonly componentId: BaselineComponentName;
  readonly displayName: string;
  readonly metaSlot: Eu3MetaSlot;
  readonly defaultLevel: Eu3Level;
  readonly defaultMutability: Eu3Mutability;
  readonly traits: readonly Eu3TraitKey[];
  readonly assertions: readonly string[];
  readonly description: string;
}

export interface Eu3BaselineComponentManifest {
  readonly id: string;
  readonly slug: string;
  readonly exportName: string;
  readonly aliasName: string;
  readonly componentName: BaselineComponentName | 'EuAssemblyRenderer';
  readonly displayName: string;
  readonly layer: Eu3BaselineLayer;
  readonly metaSlot: Eu3MetaSlot;
  readonly defaultLevel: Eu3Level;
  readonly defaultMutability: Eu3Mutability;
  readonly archetypeId: EuArchetypeId | null;
  readonly mediaFamilies: readonly Eu3BaselineMediaFamily[];
  readonly traits: readonly Eu3TraitKey[];
  readonly assertions: readonly string[];
  readonly description: string;
  readonly cssPrefix: 'kwb';
  readonly tokensRequired: readonly string[];
}

export interface Eu3RuntimeNodeRecord {
  readonly runtimeId: string;
  readonly componentId: BaselineComponentName;
  readonly displayName: string;
  readonly metaSlot: Eu3MetaSlot;
  readonly level: Eu3Level;
  readonly mutability: Eu3Mutability;
  readonly evidenceState: EuAssemblyTone;
  readonly traits: readonly Eu3TraitKey[];
  readonly mountedAt: number;
}

/** 所有标准组件共享的只读 EU 3.0 挂载绑定属性（不暴露 inline style / 自由 className） */
export interface BaselineEuBindProps {
  readonly euId?: string;
  readonly euLabel?: string;
  readonly euEvidence?: EuAssemblyTone;
  readonly euMutability?: Eu3Mutability;
  readonly euLevel?: Eu3Level;
  readonly euMetaSlot?: Eu3MetaSlot;
}

/** L1 锁死应用骨架 */
export interface AppShellProps extends BaselineEuBindProps {
  readonly brandTitle: string;
  readonly brandSubtitle?: string;
  readonly brandMark?: ReactNode;
  readonly skin: KaiwuFrozenSkinId;
  readonly onSkinChange?: (skin: KaiwuFrozenSkinId) => void;
  readonly theme: KaiwuFrozenThemeMode;
  readonly onThemeChange?: (theme: KaiwuFrozenThemeMode) => void;
  readonly topBarCenter?: ReactNode;
  readonly topBarActions?: ReactNode;
  readonly navRail?: ReactNode;
  readonly navCollapsed?: boolean;
  readonly onNavCollapsedChange?: (collapsed: boolean) => void;
  readonly drawer?: ReactNode;
  readonly toastSlot?: ReactNode;
  readonly euProjection?: Eu3Projection | null;
  readonly inspectorMeta?: ReactNode;
  readonly showEuInspectorTrigger?: boolean;
  readonly children: ReactNode;
}

/* --- 01. NavRail --- */
export interface NavRailItem {
  readonly id: string;
  readonly label: string;
  readonly icon?: ReactNode;
  readonly badge?: string | number;
  readonly tone?: BaselineStatusTone;
  readonly disabled?: boolean;
  readonly locked?: boolean;
}

export interface NavRailGroup {
  readonly id: string;
  readonly label: string;
  readonly items: readonly NavRailItem[];
}

export interface NavRailProps extends BaselineEuBindProps {
  readonly groups: readonly NavRailGroup[];
  readonly activeId: string;
  readonly onSelect: (id: string) => void;
  readonly collapsed?: boolean;
  readonly onToggleCollapse?: () => void;
  readonly footer?: ReactNode;
  readonly ariaLabel?: string;
}

/* --- 02. PageHeader --- */
export interface BreadcrumbItem {
  readonly id: string;
  readonly label: string;
  readonly onClick?: () => void;
}

export interface StatusDescriptor {
  readonly label: string;
  readonly tone: BaselineStatusTone;
  readonly locked?: boolean;
}

export interface PageHeaderProps extends BaselineEuBindProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly breadcrumbs?: readonly BreadcrumbItem[];
  readonly status?: StatusDescriptor;
  readonly statusEuId?: string;
  readonly primaryAction?: ReactNode;
  readonly secondaryActions?: ReactNode;
  readonly metaSlot?: ReactNode;
}

/* --- 03. FilterBar --- */
export interface FilterOption {
  readonly value: string;
  readonly label: string;
  readonly count?: number;
  readonly tone?: BaselineStatusTone;
}

export type SortOption = EuSupportSortOption;

export interface FilterBarProps extends BaselineEuBindProps {
  readonly searchValue: string;
  readonly onSearchChange: (value: string) => void;
  readonly searchPlaceholder?: string;
  readonly filterOptions?: readonly FilterOption[];
  readonly activeFilter?: string;
  readonly allFilterValue?: string;
  readonly onFilterChange?: (value: string) => void;
  readonly sortOptions?: readonly SortOption[];
  readonly activeSort?: string;
  readonly onSortChange?: (value: string) => void;
  readonly totalCount?: number;
  readonly filteredCount?: number;
  readonly countUnit?: string;
  readonly onReset?: () => void;
  readonly extraActions?: ReactNode;
}

/* --- 04. MetricCardStrip --- */
export type MetricTrendDirection = EuSupportMetricTrend;

export interface MetricItem {
  readonly id: string;
  readonly label: string;
  readonly value: string | number;
  readonly unit?: string;
  readonly delta?: string;
  readonly trend?: MetricTrendDirection;
  /** Only supplied for a ledger account. No values are guessed from the visible label or tone. */
  readonly formula?: EuAccountFormula;
  readonly samples?: readonly number[];
  readonly ratio?: { readonly matched: number; readonly total: number; readonly unit: string };
  readonly tone?: BaselineStatusTone;
  /** 0 到 100 之间的进度百分比（可选渲染迷你进度条） */
  readonly progress?: number;
  readonly caption?: string;
  readonly active?: boolean;
}

export interface MetricCardStripProps extends BaselineEuBindProps {
  readonly items: readonly MetricItem[];
  readonly columns?: 2 | 3 | 4;
  readonly onSelectItem?: (item: MetricItem) => void;
}

/* --- 05. DataTable --- */
export type DataTableSortDirection = 'asc' | 'desc';

export interface DataTableSortState {
  readonly columnKey: string;
  readonly direction: DataTableSortDirection;
}

export type DataTableColumnWidth = EuSupportColumnWidth;

export interface DataTableColumn<TRow> {
  readonly key: string;
  readonly header: string;
  readonly align?: 'left' | 'center' | 'right';
  readonly width?: DataTableColumnWidth;
  readonly sortable?: boolean;
  readonly mono?: boolean;
  readonly render: (row: TRow) => ReactNode;
}

export interface DataTableProps<TRow> extends BaselineEuBindProps {
  readonly columns: readonly DataTableColumn<TRow>[];
  readonly rows: readonly TRow[];
  readonly getRowKey: (row: TRow) => string;
  readonly selectedRowKey?: string | null;
  readonly onSelectRow?: (row: TRow) => void;
  readonly sortState?: DataTableSortState | null;
  /** All column sorts must also be available through a separate visible control. */
  readonly compactRecords?: boolean;
  readonly onSortChange?: (next: DataTableSortState) => void;
  readonly density?: 'compact' | 'comfortable';
  readonly emptyTitle?: string;
  readonly emptyDescription?: string;
  readonly emptyAction?: ReactNode;
  readonly emptyEuId?: string;
  readonly caption?: string;
}

/* --- 06. BoardColumns --- */
export type BoardCardPriority = EuSupportBoardCardPriority;

export interface BoardCardItem {
  readonly id: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly code?: string;
  readonly priority?: BoardCardPriority;
  readonly tone?: BaselineStatusTone;
  readonly statusLabel?: string;
  readonly timestamp?: string;
  readonly assignee?: string;
  readonly tags?: readonly string[];
  readonly locked?: boolean;
}

export interface BoardColumnSpec<TCard extends BoardCardItem = BoardCardItem> {
  readonly id: string;
  readonly title: string;
  readonly tone?: BaselineStatusTone;
  readonly cards: readonly TCard[];
  readonly limit?: number;
}

export interface BoardColumnsProps<TCard extends BoardCardItem = BoardCardItem> extends BaselineEuBindProps {
  readonly columns: readonly BoardColumnSpec<TCard>[];
  readonly selectedCardId?: string | null;
  readonly onSelectCard?: (card: TCard, columnId: string) => void;
  readonly emptyColumnText?: string;
}

/* --- 07. DetailDrawer --- */
export interface DetailKeyValue {
  readonly key: string;
  readonly label: string;
  readonly value: ReactNode;
  readonly mono?: boolean;
}

export interface DetailLockNotice {
  readonly locked: boolean;
  readonly title?: string;
  readonly rationale: string;
}

export interface DetailDrawerProps extends BaselineEuBindProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly subtitle?: string;
  readonly badge?: StatusDescriptor;
  readonly lockNotice?: DetailLockNotice;
  readonly metadata?: readonly DetailKeyValue[];
  readonly children?: ReactNode;
  readonly footer?: ReactNode;
  readonly width?: 'standard' | 'wide';
}

/* --- 08. SectionCard --- */
export interface SectionCardProps extends BaselineEuBindProps {
  /** One header and one shared surface for a table and its controls. */
  readonly toolbar?: ReactNode;
  readonly flush?: boolean;
  readonly title: string;
  readonly subtitle?: string;
  readonly badge?: StatusDescriptor;
  readonly actions?: ReactNode;
  readonly density?: 'compact' | 'comfortable';
  readonly muted?: boolean;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
}

/* --- 09. TabSwitch --- */
export interface TabSwitchOption {
  readonly value: string;
  readonly label: string;
  readonly count?: number;
  readonly icon?: ReactNode;
  readonly disabled?: boolean;
}

export interface TabSwitchProps extends BaselineEuBindProps {
  readonly options: readonly TabSwitchOption[];
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly size?: 'sm' | 'md';
  readonly ariaLabel?: string;
}

/* --- 10. FormField --- */
export type FormFieldKind = EuSupportFormFieldKind;
export type FormSelectOption = EuSupportFormSelectOption;

export interface FormFieldProps extends BaselineEuBindProps {
  readonly id: string;
  readonly label: string;
  readonly kind?: FormFieldKind;
  readonly min?: number;
  readonly max?: number;
  readonly integer?: boolean;
  readonly value?: string;
  readonly checked?: boolean;
  readonly onChange?: (value: string) => void;
  readonly onCheckedChange?: (checked: boolean) => void;
  readonly options?: readonly FormSelectOption[];
  readonly placeholder?: string;
  readonly hint?: string;
  readonly error?: string;
  readonly required?: boolean;
  readonly disabled?: boolean;
  readonly readOnly?: boolean;
  readonly rows?: number;
  readonly mono?: boolean;
}

/* --- 11. ActionButton --- */
export type ActionButtonVariant = EuSupportActionVariant;
export type ActionButtonSize = 'sm' | 'md' | 'lg';

export interface ActionButtonProps extends BaselineEuBindProps {
  readonly label?: string;
  readonly children?: ReactNode;
  readonly variant?: ActionButtonVariant;
  readonly size?: ActionButtonSize;
  readonly icon?: ReactNode;
  readonly iconPosition?: 'start' | 'end';
  readonly type?: 'button' | 'submit' | 'reset';
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly fullWidth?: boolean;
  readonly ariaLabel?: string;
  readonly title?: string;
  readonly onClick?: () => void;
}

/* --- 12. ConfirmModal --- */
export interface ConfirmModalProps extends BaselineEuBindProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly title: string;
  readonly description?: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly confirmVariant?: 'primary' | 'danger';
  readonly confirmDisabled?: boolean;
  readonly loading?: boolean;
  readonly children?: ReactNode;
}

/* --- 13. StatusBadge --- */
export interface StatusBadgeProps extends BaselineEuBindProps {
  readonly tone: BaselineStatusTone;
  readonly label: string;
  readonly locked?: boolean;
  readonly lockTitle?: string;
  readonly dot?: boolean;
  readonly size?: 'sm' | 'md';
}

/* --- 14. EmptyState --- */
export interface EmptyStateProps extends BaselineEuBindProps {
  readonly title: string;
  readonly description: string;
  readonly icon?: ReactNode;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly secondaryAction?: ReactNode;
  readonly compact?: boolean;
}

/* --- 15. ToastBar --- */
export interface ToastItem {
  readonly id: string;
  readonly message: string;
  readonly detail?: string;
  readonly tone: BaselineStatusTone;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
}

export interface ToastBarProps extends BaselineEuBindProps {
  readonly items: readonly ToastItem[];
  readonly onDismiss?: (id: string) => void;
}

/* --- 辅助只读面板：EU 3.0 实时合成透视抽屉 --- */
export interface Eu3InspectorDrawerProps {
  readonly inspectorMeta?: ReactNode;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly projection?: Eu3Projection | null;
  readonly validation?: Eu3ValidationResult | null;
  readonly runtimeNodes?: readonly Eu3RuntimeNodeRecord[];
  readonly pageTitle?: string;
}
