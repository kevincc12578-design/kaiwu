import { makeLiteralGuard } from './internal.js';
import type { Eu3Level, Eu3MetaSlot, Eu3Mutability } from './types.js';

/**
 * 开物 EU-First 声明式装配内核 · 16 枚标准 EU 3.0 基线原型池
 * 每个原型声明严格的「支撑 (Support) ⊥ 作用 (Action) ⊥ 表达 (Expression)」最小充分契约。
 */

export const EU3_BASELINE_COMPONENT_IDS = [
  'NavRail',
  'PageHeader',
  'FilterBar',
  'MetricCardStrip',
  'DataTable',
  'BoardColumns',
  'DetailDrawer',
  'SectionCard',
  'TabSwitch',
  'FormField',
  'ActionButton',
  'ConfirmModal',
  'StatusBadge',
  'EmptyState',
  'ToastBar',
] as const;
export type Eu3BaselineComponentId = (typeof EU3_BASELINE_COMPONENT_IDS)[number];

export const EU3_BASELINE_ALL_COMPONENT_IDS = ['AppShell', ...EU3_BASELINE_COMPONENT_IDS] as const;
export type BaselineComponentName = (typeof EU3_BASELINE_ALL_COMPONENT_IDS)[number];
export type EuArchetypeComponentName = BaselineComponentName | 'PageWork';

export const EU_ARCHETYPE_IDS = [
  'eu.work.app',
  'eu.surface.shell',
  'eu.region.nav',
  'eu.region.header',
  'eu.region.filter',
  'eu.region.section',
  'eu.region.detail',
  'eu.subject.metrics',
  'eu.subject.table',
  'eu.subject.board',
  'eu.content.tabs',
  'eu.content.form',
  'eu.decorator.modal',
  'eu.decorator.badge',
  'eu.decorator.empty',
  'eu.decorator.toast',
] as const;
export type EuArchetypeId = (typeof EU_ARCHETYPE_IDS)[number];

export const EU_FUTURE_ACTIONS = [
  'inspect',
  'switch_skin',
  'switch_theme',
  'toggle_nav',
  'navigate',
  'filter',
  'sort',
  'reset_filter',
  'switch_tab',
  'select_record',
  'open_detail',
  'close_detail',
  'open_modal',
  'close_modal',
  'submit_form',
  'append_record',
  'transition_status',
  'move_card',
  'dismiss_toast',
  'read_only',
] as const;
export type EuFutureAction = (typeof EU_FUTURE_ACTIONS)[number];

export interface EuSupportLimits {
  readonly maxTitleChars?: number;
  readonly maxSubtitleChars?: number;
  readonly minMetricItems?: number;
  readonly maxMetricItems?: number;
  readonly minTableColumns?: number;
  readonly maxTableColumns?: number;
  readonly minBoardColumns?: number;
  readonly maxBoardColumns?: number;
  readonly maxTabOptions?: number;
  readonly maxFilterOptions?: number;
  readonly maxFormFields?: number;
  readonly maxMetadataFields?: number;
  readonly maxStatusActions?: number;
  readonly maxNavItems?: number;
}

export interface EuSupportContract {
  readonly requiredKeys: readonly string[];
  readonly allowedKeys: readonly string[];
  readonly allowedConfigKeys: readonly string[];
  readonly limits: EuSupportLimits;
}

export interface EuArchetypeSpec {
  readonly archetypeId: EuArchetypeId;
  readonly displayName: string;
  readonly componentName: EuArchetypeComponentName;
  readonly metaSlot: Eu3MetaSlot;
  readonly defaultLevel: Eu3Level;
  readonly defaultMutability: Eu3Mutability;
  readonly rolePromise: string;
  readonly supportContract: EuSupportContract;
  readonly allowedFutureActions: readonly EuFutureAction[];
  readonly falsifiers: readonly string[];
}

export const EU_BASELINE_LIMITS = Object.freeze({
  maxTitleChars: 36,
  maxSubtitleChars: 72,
  minMetricItems: 1,
  maxMetricItems: 4,
  minTableColumns: 1,
  maxTableColumns: 6,
  minBoardColumns: 1,
  maxBoardColumns: 4,
  maxTabOptions: 5,
  maxFilterOptions: 6,
  maxFormFields: 8,
  maxMetadataFields: 10,
  maxStatusActions: 4,
  maxNavItems: 12,
} as const);

const L = EU_BASELINE_LIMITS;
const TEXT_LIMITS: EuSupportLimits = { maxTitleChars: L.maxTitleChars, maxSubtitleChars: L.maxSubtitleChars };
const MODAL_ALLOWED_KEYS = [
  'title',
  'description',
  'triggerLabel',
  'confirmLabel',
  'cancelLabel',
  'confirmVariant',
  'fields',
  'defaultRecordValues',
  'idPrefix',
] as const;

type ArchetypeDef = Omit<EuArchetypeSpec, 'archetypeId'>;

function buildCatalog(defs: Record<EuArchetypeId, ArchetypeDef>): Readonly<Record<EuArchetypeId, EuArchetypeSpec>> {
  const entries = EU_ARCHETYPE_IDS.map((archetypeId) => [archetypeId, { archetypeId, ...defs[archetypeId] }] as const);
  return Object.freeze(Object.fromEntries(entries) as Record<EuArchetypeId, EuArchetypeSpec>);
}

/** 16 个标准 EU 3.0 基线原型冻结注册表 */
export const EU_ARCHETYPE_CATALOG: Readonly<Record<EuArchetypeId, EuArchetypeSpec>> = buildCatalog({
  'eu.work.app': {
    displayName: '作品根应用',
    componentName: 'PageWork',
    metaSlot: 'work',
    defaultLevel: 'L0',
    defaultMutability: 'SLOT_ONLY',
    rolePromise: '唯一声明整页业务的 L0 作品根边界，统领皮肤、明暗主题与全局联合验收。',
    supportContract: {
      requiredKeys: ['header', 'metrics', 'filters'],
      allowedKeys: ['nav', 'header', 'metrics', 'tabs', 'filters', 'table', 'board', 'detail', 'createModal', 'emptyState'],
      allowedConfigKeys: ['domainSummary', 'defaultRoute', 'layout'],
      limits: TEXT_LIMITS,
    },
    allowedFutureActions: ['inspect', 'switch_skin', 'switch_theme'],
    falsifiers: [
      '缺失唯一 L0 作品根节点或 parentEid 不为 null',
      '作品标题为空或超过 36 字上限',
      '声明了未登记的皮肤或明暗主题',
    ],
  },
  'eu.surface.shell': {
    displayName: '锁死应用骨架',
    componentName: 'AppShell',
    metaSlot: 'surface',
    defaultLevel: 'L1',
    defaultMutability: 'LOCKED',
    rolePromise: '唯一承载 L1 舞台画布、48px 顶栏、导航槽、皮肤令牌与 EU 透视入口，1440/768/390 零横向溢出。',
    supportContract: {
      requiredKeys: ['header'],
      allowedKeys: ['nav', 'header'],
      allowedConfigKeys: ['brandTitle', 'brandSubtitle', 'navCollapsible', 'showEuInspectorTrigger'],
      limits: TEXT_LIMITS,
    },
    allowedFutureActions: ['inspect', 'switch_skin', 'switch_theme', 'toggle_nav'],
    falsifiers: [
      '未挂载在 L0 作品根之下或层级偏离 L1',
      '被声明为 OPEN 或缺少锁定护栏理由',
      '向骨架 config 注入私有 CSS 或色值覆盖',
    ],
  },
  'eu.region.nav': {
    displayName: '左侧分组导航',
    componentName: 'NavRail',
    metaSlot: 'region',
    defaultLevel: 'L2',
    defaultMutability: 'SLOT_ONLY',
    rolePromise: '仅提供受控分组导航定位与折叠控制，不得承担业务数据录入或覆写。',
    supportContract: {
      requiredKeys: ['groups', 'activeId'],
      allowedKeys: ['groups', 'activeId'],
      allowedConfigKeys: ['ariaLabel', 'defaultCollapsed'],
      limits: { maxNavItems: L.maxNavItems },
    },
    allowedFutureActions: ['navigate', 'toggle_nav'],
    falsifiers: ['导航项总数超过 12 项造成侧栏视觉过载', 'activeId 未命中任何已声明导航项'],
  },
  'eu.region.header': {
    displayName: '标准业务页头',
    componentName: 'PageHeader',
    metaSlot: 'region',
    defaultLevel: 'L2',
    defaultMutability: 'SLOT_ONLY',
    rolePromise: '单行清楚宣告页面标题、五态证据徽标与唯一主动作入口，绝不撑爆顶区排版。',
    supportContract: {
      requiredKeys: ['title'],
      allowedKeys: ['title', 'subtitle', 'breadcrumbs', 'status', 'primaryActionLabel', 'secondaryActionLabel'],
      allowedConfigKeys: ['showBreadcrumbs', 'showStatusBadge', 'showPrimaryAction', 'primaryActionVariant'],
      limits: TEXT_LIMITS,
    },
    allowedFutureActions: ['open_modal', 'inspect'],
    falsifiers: [
      '页头 title 为空或超过 36 字撑爆页头行宽',
      '页头 subtitle 超过 72 字导致首屏垂直拥挤',
      '声明了 header_opens_modal 边却缺少目标弹窗节点或 createModal 支撑',
    ],
  },
  'eu.region.filter': {
    displayName: '检索筛选工具栏',
    componentName: 'FilterBar',
    metaSlot: 'region',
    defaultLevel: 'L2',
    defaultMutability: 'SLOT_ONLY',
    rolePromise: '以统一搜索框、≤6 枚筛选胶囊与排序器确定性过滤目标列表或看板，并提供一键重置。',
    supportContract: {
      requiredKeys: ['filterOptions'],
      allowedKeys: ['searchPlaceholder', 'filterOptions', 'defaultFilter', 'allFilterValue', 'sortOptions', 'defaultSort', 'countUnit'],
      allowedConfigKeys: ['searchPlaceholder', 'countUnit', 'showReset'],
      limits: { maxFilterOptions: L.maxFilterOptions },
    },
    allowedFutureActions: ['filter', 'sort', 'reset_filter'],
    falsifiers: ['筛选胶囊数量超过 6 项导致工具栏折行崩坏', '缺少指向数据表或看板的 filter_target 引用边'],
  },
  'eu.region.section': {
    displayName: '结构区块容器',
    componentName: 'SectionCard',
    metaSlot: 'region',
    defaultLevel: 'L2',
    defaultMutability: 'OPEN',
    rolePromise: '以 1px 瑞士网格容器承托下级核心主体，保持统一密度档位与零自由样式。',
    supportContract: {
      requiredKeys: [],
      allowedKeys: ['title', 'subtitle'],
      allowedConfigKeys: ['title', 'subtitle', 'density', 'muted'],
      limits: TEXT_LIMITS,
    },
    allowedFutureActions: ['inspect', 'read_only'],
    falsifiers: ['区块标题超 36 字或副标题超 72 字', '在 config 中写入未登记的私有样式键'],
  },
  'eu.region.detail': {
    displayName: '右侧详情检视抽屉',
    componentName: 'DetailDrawer',
    metaSlot: 'region',
    defaultLevel: 'L2',
    defaultMutability: 'SLOT_ONLY',
    rolePromise: '按需滑出呈现选中记录的完整元数据、锁区护栏提示与受控状态推进动作。',
    supportContract: {
      requiredKeys: ['titleField', 'metadataFields', 'statusActions'],
      allowedKeys: ['titleField', 'subtitleField', 'statusField', 'toneField', 'lockNotice', 'metadataFields', 'statusActions', 'width'],
      allowedConfigKeys: ['width', 'showLockBanner', 'allowStatusTransition'],
      limits: { maxMetadataFields: L.maxMetadataFields, maxStatusActions: L.maxStatusActions },
    },
    allowedFutureActions: ['open_detail', 'close_detail', 'transition_status', 'move_card'],
    falsifiers: [
      '缺少 titleField 或 metadataFields 支撑定义',
      '元数据字段超 10 项或状态动作超 4 项',
      '对 locked 记录绕过 ⊥_A 锁区保护执行状态覆写',
    ],
  },
  'eu.subject.metrics': {
    displayName: 'KPI 指标卡带',
    componentName: 'MetricCardStrip',
    metaSlot: 'subject',
    defaultLevel: 'L3',
    defaultMutability: 'SLOT_ONLY',
    rolePromise: '在单行网格内最多呈现 4 枚等宽数字核心指标，并与 account 核算边保持零重复计账一致。',
    supportContract: {
      requiredKeys: ['metrics'],
      allowedKeys: ['metrics'],
      allowedConfigKeys: ['columns'],
      limits: { minMetricItems: L.minMetricItems, maxMetricItems: L.maxMetricItems },
    },
    allowedFutureActions: ['inspect', 'read_only'],
    falsifiers: [
      '指标卡数量为 0 或超过 4 张导致单行拥挤折行',
      '同一来源向同一指标重复建立 account 核算边造成重复计账',
      '存在指标卡 ID 重复',
    ],
  },
  'eu.subject.table': {
    displayName: '标准业务数据表',
    componentName: 'DataTable',
    metaSlot: 'subject',
    defaultLevel: 'L3',
    defaultMutability: 'OPEN',
    rolePromise: '在 1440px 视口内以 1~6 列清晰呈现结构化记录，支持列排序、行选中联动与空态回落。',
    supportContract: {
      requiredKeys: ['columns', 'rows', 'rowKeyField', 'searchFields', 'filterField', 'statusField'],
      allowedKeys: ['columns', 'rows', 'rowKeyField', 'searchFields', 'filterField', 'statusField', 'lockedField', 'toneField', 'density', 'caption'],
      allowedConfigKeys: ['density', 'caption', 'selectable'],
      limits: { minTableColumns: L.minTableColumns, maxTableColumns: L.maxTableColumns },
    },
    allowedFutureActions: ['sort', 'select_record', 'open_detail', 'filter'],
    falsifiers: [
      '表格列数为 0 或超过 6 列导致 1440px 视口横向撑爆',
      '缺失 rowKeyField / statusField / filterField 等必填数据契约',
      '存在重复的列 key 或重复的行主键',
    ],
  },
  'eu.subject.board': {
    displayName: '多阶段流转看板',
    componentName: 'BoardColumns',
    metaSlot: 'subject',
    defaultLevel: 'L3',
    defaultMutability: 'OPEN',
    rolePromise: '以 1~4 列均衡承载分阶段任务卡片，支持筛选过滤、点击详情与有序阶段推进。',
    supportContract: {
      requiredKeys: ['columns', 'cards', 'searchFields', 'filterField'],
      allowedKeys: ['columns', 'cards', 'searchFields', 'filterField', 'statusField', 'lockedField', 'emptyColumnText'],
      allowedConfigKeys: ['emptyColumnText', 'allowAdvanceStage'],
      limits: { minBoardColumns: L.minBoardColumns, maxBoardColumns: L.maxBoardColumns },
    },
    allowedFutureActions: ['select_record', 'open_detail', 'move_card', 'filter'],
    falsifiers: [
      '看板列数为 0 或超过 4 列导致 1440px 视口水平挤压',
      '存在卡片指向未声明的 columnId',
      '缺失 searchFields 或 filterField',
    ],
  },
  'eu.content.tabs': {
    displayName: '分段页签切换器',
    componentName: 'TabSwitch',
    metaSlot: 'content',
    defaultLevel: 'L4',
    defaultMutability: 'OPEN',
    rolePromise: '以 ≤5 枚分段选项驱动目标数据视图切换，严格遵守 WAI-ARIA tablist 键盘可达性。',
    supportContract: {
      requiredKeys: ['field', 'defaultValue', 'options'],
      allowedKeys: ['field', 'defaultValue', 'allValue', 'options'],
      allowedConfigKeys: ['size', 'ariaLabel'],
      limits: { maxTabOptions: L.maxTabOptions },
    },
    allowedFutureActions: ['switch_tab', 'filter'],
    falsifiers: ['分段选项超过 5 个导致切换栏超宽', 'defaultValue 未落在已声明 options 中'],
  },
  'eu.content.form': {
    displayName: '受控结构化表单',
    componentName: 'FormField',
    metaSlot: 'content',
    defaultLevel: 'L4',
    defaultMutability: 'OPEN',
    rolePromise: '通过封闭的 6 类标准表单域采集新记录并执行提交前必填校验，绝不输出裸 input。',
    supportContract: {
      requiredKeys: ['fields'],
      allowedKeys: MODAL_ALLOWED_KEYS,
      allowedConfigKeys: ['submitLabel', 'cancelLabel', 'validateOnSubmit'],
      limits: { maxFormFields: L.maxFormFields },
    },
    allowedFutureActions: ['submit_form', 'append_record'],
    falsifiers: ['表单字段列表为空或超过 8 项导致弹窗纵向溢出', '字段 key 重复或缺少 label'],
  },
  'eu.decorator.modal': {
    displayName: '受控新建确认弹窗',
    componentName: 'ConfirmModal',
    metaSlot: 'decorator',
    defaultLevel: 'L5',
    defaultMutability: 'SLOT_ONLY',
    rolePromise: '以原生顶层 dialog 承载受控新建或确认动作，严禁绕过锁区约束向 LOCKED 单元写入。',
    supportContract: {
      requiredKeys: ['title', 'triggerLabel', 'confirmLabel', 'fields'],
      allowedKeys: MODAL_ALLOWED_KEYS,
      allowedConfigKeys: ['confirmVariant', 'cancelLabel'],
      limits: { ...TEXT_LIMITS, maxFormFields: L.maxFormFields },
    },
    allowedFutureActions: ['open_modal', 'close_modal', 'submit_form', 'append_record'],
    falsifiers: [
      '缺失 createModal 支撑数据或 title / triggerLabel / confirmLabel 为空',
      'modal_appends_record 写边直接指向 LOCKED 单元且无受控审批通道',
    ],
  },
  'eu.decorator.badge': {
    displayName: '五态证据语义徽章',
    componentName: 'StatusBadge',
    metaSlot: 'decorator',
    defaultLevel: 'L5',
    defaultMutability: 'LOCKED',
    rolePromise: '严格绑定 EU 3.0 五态视觉桶（verified/unknown/unevaluated/blocked/stale 及其兼容别名）与锁区标识，禁止自定义语义色。',
    supportContract: {
      requiredKeys: [],
      allowedKeys: ['label', 'tone', 'locked'],
      allowedConfigKeys: ['size', 'dot'],
      limits: { maxTitleChars: L.maxTitleChars },
    },
    allowedFutureActions: ['read_only'],
    falsifiers: ['使用了五态桶之外的非法 tone 值', '尝试向 badge config 注入自定义颜色或字号'],
  },
  'eu.decorator.empty': {
    displayName: '规范空态引导',
    componentName: 'EmptyState',
    metaSlot: 'decorator',
    defaultLevel: 'L5',
    defaultMutability: 'OPEN',
    rolePromise: '当筛选零命中或数据为空时给出清晰说明与一键重置出口，杜绝死胡同空白页。',
    supportContract: {
      requiredKeys: ['title', 'description'],
      allowedKeys: ['title', 'description', 'actionLabel'],
      allowedConfigKeys: ['compact', 'showResetAction'],
      limits: TEXT_LIMITS,
    },
    allowedFutureActions: ['reset_filter', 'open_modal'],
    falsifiers: ['空态标题超 36 字或说明超 72 字'],
  },
  'eu.decorator.toast': {
    displayName: '轻反馈状态提示条',
    componentName: 'ToastBar',
    metaSlot: 'decorator',
    defaultLevel: 'L5',
    defaultMutability: 'SLOT_ONLY',
    rolePromise: '以非阻断浮层播报新建、推进与阻断反馈，绝不挤动主页面布局几何。',
    supportContract: {
      requiredKeys: [],
      allowedKeys: [],
      allowedConfigKeys: ['maxVisible', 'autoHideMs'],
      limits: {},
    },
    allowedFutureActions: ['dismiss_toast'],
    falsifiers: ['在 config 中写入定位或颜色覆盖破坏固定浮层语义'],
  },
});

export const isEuArchetypeId = makeLiteralGuard(EU_ARCHETYPE_IDS);

export function getEuArchetypeSpec(archetypeId: EuArchetypeId): EuArchetypeSpec {
  return EU_ARCHETYPE_CATALOG[archetypeId];
}

export function listEuArchetypeSpecs(): readonly EuArchetypeSpec[] {
  return EU_ARCHETYPE_IDS.map((id) => EU_ARCHETYPE_CATALOG[id]);
}
