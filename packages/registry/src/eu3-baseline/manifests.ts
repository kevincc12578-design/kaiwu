import type { BaselineComponentName, Eu3MetaSlot } from '@kaiwu/core-contracts/eu3';
import type {
  Eu3BaselineComponentManifest,
  Eu3BaselineLayer,
  Eu3BaselineMediaFamily,
  Eu3ComponentMeta,
} from './types.js';

const CORE_SURFACE_TOKENS = Object.freeze([
  '--kw-bg',
  '--kw-surface',
  '--kw-surface-elevated',
  '--kw-border',
  '--kw-ink',
  '--kw-ink-muted',
  '--kw-accent',
  '--kw-accent-ink',
]);

const STATE_BADGE_TOKENS = Object.freeze([
  '--kw-state-verified',
  '--kw-state-verified-bg',
  '--kw-state-unknown',
  '--kw-state-unknown-bg',
  '--kw-state-unevaluated',
  '--kw-state-unevaluated-bg',
  '--kw-state-blocked',
  '--kw-state-blocked-bg',
  '--kw-state-stale',
  '--kw-state-stale-bg',
  '--kw-lock-ink',
  '--kw-lock-bg',
]);

function freezeManifest(manifest: Eu3BaselineComponentManifest): Eu3BaselineComponentManifest {
  return Object.freeze(manifest);
}

/**
 * 17 枚 L1–L4 EU-First 冻结基线组件权威清单（永久独立于既有的 68 枚 REGISTRY_MANIFESTS）。
 * 分层构成：L1 媒介骨架壳 (2) + L2 区域功能件 (8) + L3 原子微交互原语 (4) + L4 护栏与治理饰件 (3) = 17。
 */
export const EU3_BASELINE_MANIFESTS: readonly Eu3BaselineComponentManifest[] = Object.freeze([
  /* ==================== L1 · 媒介骨架壳 (2) ==================== */
  freezeManifest({
    id: '@kaiwu/eu-app-shell',
    slug: 'eu-app-shell',
    exportName: 'EuAppShell',
    aliasName: 'AppShell',
    componentName: 'AppShell',
    displayName: '锁死应用骨架',
    layer: 'L1',
    metaSlot: 'surface',
    defaultLevel: 'L1',
    defaultMutability: 'LOCKED',
    archetypeId: 'eu.surface.shell',
    mediaFamilies: ['APP_WORKBENCH', 'GRAPHIC_DESIGN', 'EDITORIAL', 'MOTION', 'LIVE2D'],
    traits: ['geometry', 'appearance', 'lockGuard', 'variantLink', 'interactionFsm'],
    assertions: [
      '顶栏固定高度 48px，单行不折行且 1440/768/390 零水平溢出',
      '唯一负责绑定 data-skin 与 data-theme 皮肤状态并内置 Eu3InspectorDrawer 入口',
    ],
    description: 'L1 全局应用骨架：48px 顶栏 + 240px 可折叠左侧栏 + 主内容区 + 右侧抽屉槽 + 底部反馈槽。',
    cssPrefix: 'kwb',
    tokensRequired: [...CORE_SURFACE_TOKENS, '--kw-topbar-h', '--kw-sidebar-w'],
  }),
  freezeManifest({
    id: '@kaiwu/eu-assembly-renderer',
    slug: 'eu-assembly-renderer',
    exportName: 'EuAssemblyRenderer',
    aliasName: 'EuAssemblyRenderer',
    componentName: 'EuAssemblyRenderer',
    displayName: 'EU 声明式总装配引擎',
    layer: 'L1',
    metaSlot: 'work',
    defaultLevel: 'L0',
    defaultMutability: 'SLOT_ONLY',
    archetypeId: 'eu.work.app',
    mediaFamilies: ['APP_WORKBENCH'],
    traits: ['geometry', 'appearance', 'lockGuard', 'provenance', 'variantLink', 'interactionFsm'],
    assertions: [
      '先运行 verifyEuAssembly 联合验收，红灯短路呈现阻断裁决单绝不流出破损 UI',
      '将每个 unit.eid 原样唯一透传至 data-eu-id，确保整页 0 duplicateEuIds',
    ],
    description: '消费纯 JSON EuAssemblyDocument 的确定性投影渲染引擎，驱动 5 类工程边实时联动与 ⊥_A 锁区保护。',
    cssPrefix: 'kwb',
    tokensRequired: [...CORE_SURFACE_TOKENS, ...STATE_BADGE_TOKENS],
  }),

  /* ==================== L2 · 区域功能件 (8) ==================== */
  freezeManifest({
    id: '@kaiwu/eu-nav-rail',
    slug: 'eu-nav-rail',
    exportName: 'EuNavRail',
    aliasName: 'NavRail',
    componentName: 'NavRail',
    displayName: '左侧导航栏',
    layer: 'L2',
    metaSlot: 'region',
    defaultLevel: 'L2',
    defaultMutability: 'SLOT_ONLY',
    archetypeId: 'eu.region.nav',
    mediaFamilies: ['APP_WORKBENCH'],
    traits: ['geometry', 'appearance', 'lockGuard', 'interactionFsm'],
    assertions: [
      '支持分组导航、数量徽标、折叠态与键盘焦点可达',
      '激活态对比度满足 WCAG AA >= 4.5:1',
    ],
    description: '标准左侧分组导航区，支持折叠图标态、计数徽标与锁定指示。',
    cssPrefix: 'kwb',
    tokensRequired: [...CORE_SURFACE_TOKENS, '--kw-accent-soft', '--kw-accent-soft-ink'],
  }),
  freezeManifest({
    id: '@kaiwu/eu-page-header',
    slug: 'eu-page-header',
    exportName: 'EuPageHeader',
    aliasName: 'PageHeader',
    componentName: 'PageHeader',
    displayName: '标准页头区',
    layer: 'L2',
    metaSlot: 'region',
    defaultLevel: 'L2',
    defaultMutability: 'SLOT_ONLY',
    archetypeId: 'eu.region.header',
    mediaFamilies: ['APP_WORKBENCH', 'GRAPHIC_DESIGN', 'EDITORIAL'],
    traits: ['geometry', 'typography', 'appearance', 'lockGuard'],
    assertions: [
      '包含主标题与清晰层级，支持面包屑、五态徽章与主次动作槽',
      '窄屏自动折行而不挤压主操作按钮',
    ],
    description: '页面顶部信息与动作锚点：面包屑、标题、副标题、状态徽章与主/次操作槽。',
    cssPrefix: 'kwb',
    tokensRequired: [...CORE_SURFACE_TOKENS],
  }),
  freezeManifest({
    id: '@kaiwu/eu-filter-bar',
    slug: 'eu-filter-bar',
    exportName: 'EuFilterBar',
    aliasName: 'FilterBar',
    componentName: 'FilterBar',
    displayName: '筛选工具栏',
    layer: 'L2',
    metaSlot: 'region',
    defaultLevel: 'L2',
    defaultMutability: 'SLOT_ONLY',
    archetypeId: 'eu.region.filter',
    mediaFamilies: ['APP_WORKBENCH'],
    traits: ['geometry', 'appearance', 'interactionFsm'],
    assertions: [
      '提供搜索输入、状态筛选胶囊、排序选择与实时结果计数',
      '激活态计数徽标固定 opacity: 1 满足 >= 4.5:1 对比度且采用 tabular-nums 对齐',
    ],
    description: '统一列表/看板检索与状态过滤工具栏。',
    cssPrefix: 'kwb',
    tokensRequired: [...CORE_SURFACE_TOKENS],
  }),
  freezeManifest({
    id: '@kaiwu/eu-metric-card-strip',
    slug: 'eu-metric-card-strip',
    exportName: 'EuMetricCardStrip',
    aliasName: 'MetricCardStrip',
    componentName: 'MetricCardStrip',
    displayName: 'KPI 指标卡带',
    layer: 'L2',
    metaSlot: 'subject',
    defaultLevel: 'L3',
    defaultMutability: 'SLOT_ONLY',
    archetypeId: 'eu.subject.metrics',
    mediaFamilies: ['APP_WORKBENCH', 'NARRATIVE_SITE'],
    traits: ['geometry', 'typography', 'appearance', 'motionRig'],
    assertions: [
      '大号 KPI 数字强制启用 font-variant-numeric: tabular-nums',
      '进度条使用 transform: scaleX 合成动画而非 width 过渡',
    ],
    description: '多列响应式 KPI 摘要卡带，支持趋势徽标与迷你进度条。',
    cssPrefix: 'kwb',
    tokensRequired: [...CORE_SURFACE_TOKENS, ...STATE_BADGE_TOKENS],
  }),
  freezeManifest({
    id: '@kaiwu/eu-data-table',
    slug: 'eu-data-table',
    exportName: 'EuDataTable',
    aliasName: 'DataTable',
    componentName: 'DataTable',
    displayName: '标准数据表',
    layer: 'L2',
    metaSlot: 'subject',
    defaultLevel: 'L3',
    defaultMutability: 'OPEN',
    archetypeId: 'eu.subject.table',
    mediaFamilies: ['APP_WORKBENCH'],
    traits: ['geometry', 'typography', 'appearance', 'interactionFsm'],
    assertions: [
      '紧凑列固定 148px 且等宽单号列强制 white-space: nowrap 防折行',
      '零数据时自动回退至规范 EmptyState 占位',
    ],
    description: '强类型通用数据表，内置列排序、选中高亮、密度切换与空态回退。',
    cssPrefix: 'kwb',
    tokensRequired: [...CORE_SURFACE_TOKENS, '--kw-accent-soft'],
  }),
  freezeManifest({
    id: '@kaiwu/eu-board-columns',
    slug: 'eu-board-columns',
    exportName: 'EuBoardColumns',
    aliasName: 'BoardColumns',
    componentName: 'BoardColumns',
    displayName: '分组看板列',
    layer: 'L2',
    metaSlot: 'subject',
    defaultLevel: 'L3',
    defaultMutability: 'OPEN',
    archetypeId: 'eu.subject.board',
    mediaFamilies: ['APP_WORKBENCH'],
    traits: ['geometry', 'appearance', 'motionRig', 'interactionFsm'],
    assertions: [
      '每列清晰呈现标题、计数与可选上限，卡片支持优先级与状态徽',
      '卡片点击焦点清晰并联动详情抽屉',
    ],
    description: '分组看板/排程列视图，适配工单、排期、审核与多阶段流转。',
    cssPrefix: 'kwb',
    tokensRequired: [...CORE_SURFACE_TOKENS, ...STATE_BADGE_TOKENS],
  }),
  freezeManifest({
    id: '@kaiwu/eu-detail-drawer',
    slug: 'eu-detail-drawer',
    exportName: 'EuDetailDrawer',
    aliasName: 'DetailDrawer',
    componentName: 'DetailDrawer',
    displayName: '右侧详情抽屉',
    layer: 'L2',
    metaSlot: 'region',
    defaultLevel: 'L2',
    defaultMutability: 'SLOT_ONLY',
    archetypeId: 'eu.region.detail',
    mediaFamilies: ['APP_WORKBENCH', 'MOTION', 'LIVE2D'],
    traits: ['geometry', 'appearance', 'lockGuard', 'motionRig', 'interactionFsm'],
    assertions: [
      '使用 transform 滑出，支持 Escape 关闭并恢复触发前焦点',
      '支持锁区平静琥珀护栏条与元数据键值表',
    ],
    description: '右侧按需滑出详情检视面板，承载元数据键值表、锁定说明与底部动作区。',
    cssPrefix: 'kwb',
    tokensRequired: [...CORE_SURFACE_TOKENS, '--kw-drawer-w', '--kw-lock-ink', '--kw-lock-bg', '--kw-backdrop'],
  }),
  freezeManifest({
    id: '@kaiwu/eu-section-card',
    slug: 'eu-section-card',
    exportName: 'EuSectionCard',
    aliasName: 'SectionCard',
    componentName: 'SectionCard',
    displayName: '标准区块卡片',
    layer: 'L2',
    metaSlot: 'region',
    defaultLevel: 'L2',
    defaultMutability: 'OPEN',
    archetypeId: 'eu.region.section',
    mediaFamilies: ['APP_WORKBENCH', 'GRAPHIC_DESIGN', 'EDITORIAL', 'NARRATIVE_SITE'],
    traits: ['geometry', 'typography', 'appearance'],
    assertions: [
      '提供一致的 1px 瑞士网格边框、标题头与 compact/comfortable 密度档',
      '内部零硬编码视觉样式，可作为专业图表与领域组件通用容器槽',
    ],
    description: '结构化内容容器，统一标题、副标题、右上动作位与底部扩展区。',
    cssPrefix: 'kwb',
    tokensRequired: [...CORE_SURFACE_TOKENS],
  }),

  /* ==================== L3 · 原子微交互原语 (4) ==================== */
  freezeManifest({
    id: '@kaiwu/eu-tab-switch',
    slug: 'eu-tab-switch',
    exportName: 'EuTabSwitch',
    aliasName: 'TabSwitch',
    componentName: 'TabSwitch',
    displayName: '分段切换器',
    layer: 'L3',
    metaSlot: 'content',
    defaultLevel: 'L4',
    defaultMutability: 'OPEN',
    archetypeId: 'eu.content.tabs',
    mediaFamilies: ['APP_WORKBENCH', 'GRAPHIC_DESIGN', 'EDITORIAL', 'MOTION', 'LIVE2D'],
    traits: ['geometry', 'typography', 'motionRig', 'interactionFsm'],
    assertions: [
      '完整遵循 WAI-ARIA role="tablist" / role="tab" 与方向键导航',
      '激活态胶囊与计数徽标固定 opacity: 1 且对比度 >= 4.5:1',
    ],
    description: '带计数与无障碍键盘导航的滑动分段切换器。',
    cssPrefix: 'kwb',
    tokensRequired: [...CORE_SURFACE_TOKENS],
  }),
  freezeManifest({
    id: '@kaiwu/eu-form-field',
    slug: 'eu-form-field',
    exportName: 'EuFormField',
    aliasName: 'FormField',
    componentName: 'FormField',
    displayName: '标准表单域',
    layer: 'L3',
    metaSlot: 'content',
    defaultLevel: 'L4',
    defaultMutability: 'OPEN',
    archetypeId: 'eu.content.form',
    mediaFamilies: ['APP_WORKBENCH', 'GRAPHIC_DESIGN', 'EDITORIAL'],
    traits: ['geometry', 'typography', 'appearance', 'interactionFsm'],
    assertions: [
      '覆盖 text/number/search/textarea/select/switch 六类输入形态',
      '通过 aria-invalid 与 aria-describedby 关联校验错误提示',
    ],
    description: '统一表单控件家族：输入框、文本域、下拉选择、开关与错误提示。',
    cssPrefix: 'kwb',
    tokensRequired: [...CORE_SURFACE_TOKENS, '--kw-state-blocked'],
  }),
  freezeManifest({
    id: '@kaiwu/eu-action-button',
    slug: 'eu-action-button',
    exportName: 'EuActionButton',
    aliasName: 'ActionButton',
    componentName: 'ActionButton',
    displayName: '标准动作按钮',
    layer: 'L3',
    metaSlot: 'content',
    defaultLevel: 'L4',
    defaultMutability: 'OPEN',
    archetypeId: null,
    mediaFamilies: ['APP_WORKBENCH', 'NARRATIVE_SITE', 'GRAPHIC_DESIGN', 'EDITORIAL', 'MOTION', 'LIVE2D'],
    traits: ['typography', 'appearance', 'motionRig', 'interactionFsm'],
    assertions: [
      '固定 primary/secondary/ghost/danger 四态语义，覆盖禁用与加载态',
      '全部 3×2 冻结皮肤模式下对比度 >= 4.5:1',
    ],
    description: '全局唯一标准动作触发器，冻结尺寸、四态外观与加载反馈。',
    cssPrefix: 'kwb',
    tokensRequired: [...CORE_SURFACE_TOKENS, '--kw-accent-hover', '--kw-danger', '--kw-danger-ink'],
  }),
  freezeManifest({
    id: '@kaiwu/eu-empty-state',
    slug: 'eu-empty-state',
    exportName: 'EuEmptyState',
    aliasName: 'EmptyState',
    componentName: 'EmptyState',
    displayName: '规范空状态',
    layer: 'L3',
    metaSlot: 'decorator',
    defaultLevel: 'L5',
    defaultMutability: 'OPEN',
    archetypeId: 'eu.decorator.empty',
    mediaFamilies: ['APP_WORKBENCH', 'GRAPHIC_DESIGN', 'EDITORIAL'],
    traits: ['geometry', 'typography', 'appearance'],
    assertions: [
      '呈现清晰图标、标题、说明及明确的下一步主操作按钮',
      '消除空白页面与死胡同体验',
    ],
    description: '数据为空或筛选零结果时的规范引导占位块。',
    cssPrefix: 'kwb',
    tokensRequired: [...CORE_SURFACE_TOKENS],
  }),

  /* ==================== L4 · 护栏与治理饰件 (3) ==================== */
  freezeManifest({
    id: '@kaiwu/eu-status-badge',
    slug: 'eu-status-badge',
    exportName: 'EuStatusBadge',
    aliasName: 'StatusBadge',
    componentName: 'StatusBadge',
    displayName: '五态语义徽章',
    layer: 'L4',
    metaSlot: 'decorator',
    defaultLevel: 'L5',
    defaultMutability: 'LOCKED',
    archetypeId: 'eu.decorator.badge',
    mediaFamilies: ['APP_WORKBENCH', 'NARRATIVE_SITE', 'GRAPHIC_DESIGN', 'EDITORIAL', 'MOTION', 'LIVE2D'],
    traits: ['typography', 'appearance', 'lockGuard', 'provenance'],
    assertions: [
      '严格绑定 EU 3.0 五态视觉桶 verified/unknown/unevaluated/blocked/stale 及兼容别名',
      '可选叠加平静琥珀锁区徽标',
    ],
    description: '统一五态状态语义徽章与可选锁区护栏指示器。',
    cssPrefix: 'kwb',
    tokensRequired: [...STATE_BADGE_TOKENS],
  }),
  freezeManifest({
    id: '@kaiwu/eu-toast-bar',
    slug: 'eu-toast-bar',
    exportName: 'EuToastBar',
    aliasName: 'ToastBar',
    componentName: 'ToastBar',
    displayName: '轻反馈提示条',
    layer: 'L4',
    metaSlot: 'decorator',
    defaultLevel: 'L5',
    defaultMutability: 'SLOT_ONLY',
    archetypeId: 'eu.decorator.toast',
    mediaFamilies: ['APP_WORKBENCH', 'GRAPHIC_DESIGN', 'EDITORIAL', 'MOTION'],
    traits: ['geometry', 'appearance', 'motionRig'],
    assertions: [
      '固定定位浮层渲染，绝不挤动主布局几何',
      '通过 role="status" / aria-live="polite" 播报反馈',
    ],
    description: '非阻断式轻量操作反馈条，支持五态边框语义与快捷动作。',
    cssPrefix: 'kwb',
    tokensRequired: [...CORE_SURFACE_TOKENS, ...STATE_BADGE_TOKENS, '--kw-z-toast'],
  }),
  freezeManifest({
    id: '@kaiwu/eu-confirm-modal',
    slug: 'eu-confirm-modal',
    exportName: 'EuConfirmModal',
    aliasName: 'ConfirmModal',
    componentName: 'ConfirmModal',
    displayName: '标准确认弹窗',
    layer: 'L4',
    metaSlot: 'decorator',
    defaultLevel: 'L5',
    defaultMutability: 'SLOT_ONLY',
    archetypeId: 'eu.decorator.modal',
    mediaFamilies: ['APP_WORKBENCH'],
    traits: ['geometry', 'appearance', 'lockGuard', 'motionRig', 'interactionFsm'],
    assertions: [
      '基于原生 <dialog> showModal() 顶层渲染，支持 Escape 关闭与焦点回落',
      '严格单层不嵌套，绝不调用 window.confirm',
    ],
    description: '全局唯一原生 <dialog> 确认/新建弹窗，自动管理焦点的捕获与归还。',
    cssPrefix: 'kwb',
    tokensRequired: [...CORE_SURFACE_TOKENS, '--kw-backdrop', '--kw-shadow-sheet'],
  }),
]);

export const EU3_BASELINE_MANIFEST_BY_ID: Readonly<Record<string, Eu3BaselineComponentManifest>> =
  Object.freeze(
    Object.fromEntries(EU3_BASELINE_MANIFESTS.map((manifest) => [manifest.id, manifest])),
  );

export const BASELINE_COMPONENT_META: Readonly<Record<BaselineComponentName, Eu3ComponentMeta>> =
  Object.freeze(
    Object.fromEntries(
      EU3_BASELINE_MANIFESTS.filter(
        (manifest): manifest is Eu3BaselineComponentManifest & { componentName: BaselineComponentName } =>
          manifest.componentName !== 'EuAssemblyRenderer',
      ).map((manifest) => [
        manifest.componentName,
        Object.freeze<Eu3ComponentMeta>({
          componentId: manifest.componentName,
          displayName: manifest.displayName,
          metaSlot: manifest.metaSlot,
          defaultLevel: manifest.defaultLevel,
          defaultMutability: manifest.defaultMutability,
          traits: manifest.traits,
          assertions: manifest.assertions,
          description: manifest.description,
        }),
      ]),
    ) as Record<BaselineComponentName, Eu3ComponentMeta>,
  );

export function getEu3BaselineManifest(idOrName: string): Eu3BaselineComponentManifest | undefined {
  const key = idOrName.trim();
  if (!key) return undefined;
  return (
    EU3_BASELINE_MANIFEST_BY_ID[key] ??
    EU3_BASELINE_MANIFESTS.find(
      (item) =>
        item.slug === key ||
        item.exportName === key ||
        item.aliasName === key ||
        item.componentName === key ||
        item.archetypeId === key,
    )
  );
}

export interface ListEu3BaselineManifestsFilter {
  readonly layer?: Eu3BaselineLayer;
  readonly metaSlot?: Eu3MetaSlot;
  readonly mediaFamily?: Eu3BaselineMediaFamily;
}

export function listEu3BaselineManifests(
  filter: ListEu3BaselineManifestsFilter = {},
): readonly Eu3BaselineComponentManifest[] {
  return EU3_BASELINE_MANIFESTS.filter((item) => {
    if (filter.layer && item.layer !== filter.layer) return false;
    if (filter.metaSlot && item.metaSlot !== filter.metaSlot) return false;
    if (filter.mediaFamily && !item.mediaFamilies.includes(filter.mediaFamily)) return false;
    return true;
  });
}

export function getBaselineComponentMeta(componentId: BaselineComponentName): Eu3ComponentMeta {
  return BASELINE_COMPONENT_META[componentId];
}

export function listBaselineComponentMetas(): readonly Eu3ComponentMeta[] {
  return Object.values(BASELINE_COMPONENT_META);
}
