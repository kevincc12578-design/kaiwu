/**
 * 开物 v3.7 EU-First 原版可复用组件库子入口（@kaiwu/registry/eu3-baseline）
 * ---------------------------------------------------------------------------
 * 独立于既有的 68 枚 REGISTRY_MANIFESTS（严格遵守红线 R2 计数零污染）。
 * 全量使用 .kwb-* 隔离前缀 + @layer kaiwu-baseline，100% 消费 @kaiwu/theme-engine 的 --kw-* 变量。
 */

/* 1. 样式常量与组合工具（0 node:fs 依赖，兼容浏览器与 SSR） */
export {
  EU3_BASELINE_CSS,
  EU3_BASELINE_STYLE_ID,
  buildEu3BaselineFullCss,
} from './styles.js';

/* 2. 17 枚 L1–L4 基线组件权威元数据清单 */
export {
  BASELINE_COMPONENT_META,
  EU3_BASELINE_MANIFESTS,
  EU3_BASELINE_MANIFEST_BY_ID,
  getBaselineComponentMeta,
  getEu3BaselineManifest,
  listBaselineComponentMetas,
  listEu3BaselineManifests,
} from './manifests.js';
export type { ListEu3BaselineManifestsFilter } from './manifests.js';

/* 3. EU 3.0 运行态挂载登记与自动投影 */
export {
  Eu3RuntimeProvider,
  composeRuntimeEu3Projection,
  createEu3RuntimeRegistry,
  useEu3RuntimeNodes,
  useRegisterEu3Component,
} from './components/eu3Runtime.js';
export type {
  Eu3DomAttributes,
  Eu3RuntimeProviderProps,
  Eu3RuntimeRegistry,
} from './components/eu3Runtime.js';

/* 4. L1 媒介骨架壳 + 总装配引擎（2 枚，同时导出简洁名与 Eu* 前缀名） */
export { AppShell, EuAppShell } from './AppShell.js';
export { EuAssemblyRenderer } from './EuAssemblyRenderer.js';
export type { EuAssemblyRendererProps } from './EuAssemblyRenderer.js';

/* 5. L2 区域功能件（8 枚） */
export { EuNavRail, NavRail } from './components/NavRail.js';
export { EuPageHeader, PageHeader } from './components/PageHeader.js';
export { EuFilterBar, FilterBar } from './components/FilterBar.js';
export { EuMetricCardStrip, MetricCardStrip } from './components/MetricCardStrip.js';
export { DataTable, EuDataTable } from './components/DataTable.js';
export { BoardColumns, EuBoardColumns } from './components/BoardColumns.js';
export { DetailDrawer, EuDetailDrawer } from './components/DetailDrawer.js';
export { EuSectionCard, SectionCard } from './components/SectionCard.js';

/* 6. L3 原子微交互原语（4 枚） */
export { EuTabSwitch, TabSwitch } from './components/TabSwitch.js';
export { EuFormField, FormField } from './components/FormField.js';
export { ActionButton, EuActionButton } from './components/ActionButton.js';
export { EmptyState, EuEmptyState } from './components/EmptyState.js';

/* 7. L4 护栏与治理饰件（3 枚） + 只读 EU 3.0 透视抽屉 */
export { EuStatusBadge, StatusBadge } from './components/StatusBadge.js';
export { EuToastBar, ToastBar } from './components/ToastBar.js';
export { ConfirmModal, EuConfirmModal } from './components/ConfirmModal.js';
export { Eu3InspectorDrawer } from './components/Eu3InspectorDrawer.js';

/* 8. 全部基线组件 Props 与清单类型 */
export type {
  ActionButtonProps,
  ActionButtonSize,
  ActionButtonVariant,
  AppShellProps,
  BaselineEuBindProps,
  BaselineRegisteredComponentId,
  BaselineSkinId,
  BaselineStatusTone,
  BaselineThemeMode,
  BoardCardItem,
  BoardCardPriority,
  BoardColumnSpec,
  BoardColumnsProps,
  BreadcrumbItem,
  ConfirmModalProps,
  DataTableColumn,
  DataTableColumnWidth,
  DataTableProps,
  DataTableSortDirection,
  DataTableSortState,
  DetailDrawerProps,
  DetailKeyValue,
  DetailLockNotice,
  EmptyStateProps,
  Eu3BaselineComponentManifest,
  Eu3BaselineLayer,
  Eu3BaselineMediaFamily,
  Eu3ComponentMeta,
  Eu3EvidenceState,
  Eu3InspectorDrawerProps,
  Eu3RuntimeNodeRecord,
  FilterBarProps,
  FilterOption,
  FormFieldKind,
  FormFieldProps,
  FormSelectOption,
  MetricCardStripProps,
  MetricItem,
  MetricTrendDirection,
  NavRailGroup,
  NavRailItem,
  NavRailProps,
  PageHeaderProps,
  SectionCardProps,
  SortOption,
  StatusBadgeProps,
  StatusDescriptor,
  TabSwitchOption,
  TabSwitchProps,
  ToastBarProps,
  ToastItem,
} from './types.js';

/* NODE_ONLY_BUNDLE_START */
export { collectEu3BaselineSourceFiles } from './source-bundle.js';
export type { Eu3BaselineSourceFile } from './source-bundle.js';
/* NODE_ONLY_BUNDLE_END */
