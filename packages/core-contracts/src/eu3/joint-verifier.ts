import { RAW_EU_ID_NAME_PATTERN } from '../eu-level.js';
import {
  EU_ARCHETYPE_CATALOG,
  EU_BASELINE_LIMITS,
  isEuArchetypeId,
  type BaselineComponentName,
  type EuArchetypeComponentName,
  type EuArchetypeId,
  type EuArchetypeSpec,
} from './archetypes.js';
import {
  EU_ASSEMBLY_SCHEMA_VERSION,
  EU_ASSEMBLY_SUPPORT_KEYS,
  assemblyToneToEpistemic,
  isEuAccountFormula,
  isEuAssemblyBindingType,
  isEuAssemblySupportKey,
  isEuAssemblyTone,
  type EuAccountFormula,
  type EuAssemblyBindingType,
  type EuAssemblyDocument,
  type EuAssemblyEdgeSpec,
  type EuAssemblySupportKey,
  type EuAssemblyUnitSpec,
  type EuSupportRecord,
} from './assembly-schema.js';
import { checkSupportShapes } from './assembly-support-checks.js';
import {
  COMPONENT_REGISTRY_ID,
  EPISTEMIC_SEVERITY_RANK,
  buildEu3Unit,
  isNonEmptyString,
  isPlainObject,
  pushMapItem,
  recomputeEu3Unit,
  worstEpistemicStatus,
} from './internal.js';
import {
  EU3_PROJECTION_SCHEMA_VERSION,
  createEu3Guard,
  eu3LevelAt,
  eu3LevelIndex,
  isEu3EdgeKind,
  isEu3Level,
  isEu3Mutability,
  isKaiwuFrozenSkinId,
  isKaiwuFrozenThemeMode,
  type Eu3Edge,
  type Eu3EpistemicStatus,
  type Eu3MigrationGap,
  type Eu3Mutability,
  type Eu3Projection,
  type Eu3TraitKey,
  type Eu3TraitMap,
  type Eu3Unit,
} from './types.js';

/**
 * 开物 EU-First 声明式装配内核 · 联合验收器、精准归因与 EU 3.0 自动投影引擎
 * 100% 纯 TypeScript、零 React、零 DOM、零反向包依赖。
 */

export type EuAssemblyVerdict =
  | 'verified'
  | 'unknown'
  | 'infeasible'
  | 'action_forbidden'
  | 'conflict'
  | 'stale';

export type EuAttributionKind =
  | 'H_cut'
  | 'H_bind'
  | 'support_infeasible'
  | 'action_forbidden'
  | 'update_pollution'
  | 'joint_infeasible';

export type EuAssemblyIssueSeverity = 'error' | 'warning';

export type EuAssemblyIssueCode =
  | 'INVALID_SCHEMA_VERSION'
  | 'UNKNOWN_ARCHETYPE'
  | 'DUPLICATE_UNIT_EID'
  | 'DUPLICATE_EDGE_ID'
  | 'INVALID_EDGE_KIND'
  | 'RAW_EU_LABEL'
  | 'LEVEL_CONTINUITY_VIOLATION'
  | 'COMPOSE_CYCLE'
  | 'INFEASIBLE_SUPPORT'
  | 'LOCKED_WRITE_FORBIDDEN'
  | 'DANGLING_BINDING'
  | 'ACCOUNT_DOUBLE_COUNT'
  | 'UPDATE_POLLUTION'
  | 'JOINT_LAYOUT_INFEASIBLE';

export interface EuAssemblyIssue {
  readonly code: EuAssemblyIssueCode;
  readonly severity: EuAssemblyIssueSeverity;
  readonly epistemicStatus: EuAssemblyVerdict;
  readonly attribution: EuAttributionKind;
  readonly nodeEid?: string;
  readonly edgeId?: string;
  readonly message: string;
  readonly suggestion: string;
}

export interface EuAssemblyVerificationStats {
  readonly totalUnits: number;
  readonly totalEdges: number;
  readonly errorCount: number;
  readonly warningCount: number;
  readonly attributionCounts: Readonly<Record<EuAttributionKind, number>>;
  readonly verdictLabelZh: string;
  readonly primaryAttribution: EuAttributionKind | null;
}

export interface EuAssemblyVerificationReport {
  readonly ok: boolean;
  readonly verdict: EuAssemblyVerdict;
  readonly summary: string;
  readonly stats: EuAssemblyVerificationStats;
  readonly issues: readonly EuAssemblyIssue[];
}

/* ============================================================================
 * 1. 白名单、视觉污染正则与组件特征表
 * ========================================================================== */

const ALLOWED_UNIT_TOP_KEYS = new Set<string>([
  'eid',
  'archetypeId',
  'label',
  'level',
  'parentEid',
  'mutability',
  'lockRationale',
  'supportKey',
  'evidenceState',
  'evidenceReason',
  'config',
]);

const ALLOWED_SUPPORT_TOP_KEYS = new Set<string>(EU_ASSEMBLY_SUPPORT_KEYS);
const DATA_SUBJECT_ARCHETYPES = new Set<string>(['eu.subject.table', 'eu.subject.board']);
const UNIT_SUPPORT_KEYS: Partial<Record<EuArchetypeId, EuAssemblySupportKey>> = {
  'eu.region.nav': 'nav',
  'eu.region.header': 'header',
  'eu.region.filter': 'filters',
  'eu.region.detail': 'detail',
  'eu.subject.metrics': 'metrics',
  'eu.subject.table': 'table',
  'eu.subject.board': 'board',
  'eu.content.tabs': 'tabs',
  'eu.content.form': 'createModal',
  'eu.decorator.modal': 'createModal',
  'eu.decorator.empty': 'emptyState',
};

// 来源和工程边必须与真实交互一致，禁止用其他类型的边冒充已连接的控件。
const BINDING_SOURCES: Record<EuAssemblyBindingType, readonly EuArchetypeId[]> = {
  header_opens_modal: ['eu.region.header'],
  modal_appends_record: ['eu.decorator.modal'],
  filter_target: ['eu.region.filter'],
  tab_filter: ['eu.content.tabs'],
  row_opens_drawer: ['eu.subject.table', 'eu.subject.board'],
  metric_accounts_records: ['eu.subject.table', 'eu.subject.board'],
  lock_protects_record: [],
};

const VISUAL_POLLUTION_KEY_RE =
  /^(?:customCss|css|style|inlineStyle|className|hexColor|color|background|backgroundColor|bgColor|fontSize|fontFamily|fontWeight|lineHeight|padding|margin|border|borderColor|borderRadius|boxShadow|textShadow|widthPx|heightPx|minWidth|maxWidth|zIndex|opacity|themeOverride|customTokens|gradient)$/i;

const LITERAL_COLOR_VALUE_RE =
  /(?:^|[^a-zA-Z0-9_$/])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![0-9a-fA-F_])|\b(?:rgba?|hsla?|oklch|oklab)\s*\(/i;

const INLINE_CSS_DECL_RE =
  /\b(?:font-size|background-color|border-radius|box-shadow|padding|margin)\s*:/i;

const VERDICT_PRIORITY: Readonly<Record<EuAssemblyVerdict, number>> = Object.freeze({
  verified: 0,
  unknown: 1,
  stale: 2,
  infeasible: 3,
  conflict: 4,
  action_forbidden: 5,
});

const ALL_ATTRIBUTIONS: readonly EuAttributionKind[] = [
  'H_cut',
  'H_bind',
  'support_infeasible',
  'action_forbidden',
  'update_pollution',
  'joint_infeasible',
];

const ATTRIBUTION_VERDICT_LABELS: Partial<Record<EuAttributionKind, string>> = {
  H_cut: 'H_cut 切分越界',
  H_bind: 'H_bind 绑定冲突',
  update_pollution: '⊥_A 更新污染禁止',
  joint_infeasible: '⊥_D 搭配不可行',
  support_infeasible: '⊥_D 支撑越界不可行',
};

const FALLBACK_VERDICT_LABELS: Readonly<Record<EuAssemblyVerdict, string>> = Object.freeze({
  verified: '已核验 · 联合验收通过',
  action_forbidden: '⊥_A 动作禁止',
  conflict: 'H_bind 绑定冲突',
  infeasible: '⊥_D 搭配不可行',
  unknown: '证据未知 · 缺失锁定依据',
  stale: '契约版本已失效',
});

const COMPONENT_DEFAULT_TRAITS: Readonly<Record<BaselineComponentName, readonly Eu3TraitKey[]>> =
  Object.freeze({
    AppShell: ['geometry', 'appearance', 'lockGuard', 'variantLink', 'interactionFsm'],
    NavRail: ['geometry', 'appearance', 'lockGuard', 'interactionFsm'],
    PageHeader: ['geometry', 'typography', 'appearance', 'lockGuard'],
    FilterBar: ['geometry', 'appearance', 'interactionFsm'],
    MetricCardStrip: ['geometry', 'typography', 'appearance', 'motionRig'],
    DataTable: ['geometry', 'typography', 'appearance', 'interactionFsm'],
    BoardColumns: ['geometry', 'appearance', 'motionRig', 'interactionFsm'],
    DetailDrawer: ['geometry', 'appearance', 'lockGuard', 'motionRig', 'interactionFsm'],
    SectionCard: ['geometry', 'typography', 'appearance'],
    TabSwitch: ['geometry', 'typography', 'motionRig', 'interactionFsm'],
    FormField: ['geometry', 'typography', 'appearance', 'interactionFsm'],
    ActionButton: ['typography', 'appearance', 'motionRig', 'interactionFsm'],
    ConfirmModal: ['geometry', 'appearance', 'lockGuard', 'motionRig', 'interactionFsm'],
    StatusBadge: ['typography', 'appearance', 'lockGuard', 'provenance'],
    EmptyState: ['geometry', 'typography', 'appearance'],
    ToastBar: ['geometry', 'appearance', 'motionRig'],
  });

function formatVerdictLabelZh(verdict: EuAssemblyVerdict, primaryAttribution: EuAttributionKind | null): string {
  if (verdict === 'verified') return FALLBACK_VERDICT_LABELS.verified;
  return (primaryAttribution && ATTRIBUTION_VERDICT_LABELS[primaryAttribution]) || FALLBACK_VERDICT_LABELS[verdict];
}

/* ============================================================================
 * 2. EU 3.0 联合验收引擎：verifyEuAssembly(doc)
 * ========================================================================== */

type IssueTarget = { readonly nodeEid?: string; readonly edgeId?: string };

// 外部 JSON 尚未通过校验。仅对具有可用标识的项做图遍历，原始索引和总数留给诊断。
function hasUnitId(value: unknown): value is EuAssemblyUnitSpec {
  return isPlainObject(value) && isNonEmptyString(value.eid);
}

function hasEdgeId(value: unknown): value is EuAssemblyEdgeSpec {
  return isPlainObject(value) && isNonEmptyString(value.id);
}

function hasLockRationale(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length >= 4;
}

/** 错型 JSON 不应触发对象到字符串的隐式转换。 */
function diagnosticValue(value: unknown): string {
  return Array.isArray(value) ? '数组' : isPlainObject(value) ? '对象' : String(value);
}

export function verifyEuAssembly(doc: EuAssemblyDocument): EuAssemblyVerificationReport {
  const issues: EuAssemblyIssue[] = [];
  const fail = (
    code: EuAssemblyIssueCode,
    epistemicStatus: EuAssemblyVerdict,
    attribution: EuAttributionKind,
    message: string,
    suggestion: string,
    target?: IssueTarget,
  ) => {
    issues.push({
      code,
      severity: 'error',
      epistemicStatus,
      attribution,
      ...(target?.nodeEid !== undefined ? { nodeEid: target.nodeEid } : {}),
      ...(target?.edgeId !== undefined ? { edgeId: target.edgeId } : {}),
      message,
      suggestion,
    });
  };

  const failSupport = (message: string, suggestion: string, nodeEid?: string, edgeId?: string) =>
    fail('INFEASIBLE_SUPPORT', 'infeasible', 'support_infeasible', message, suggestion, { nodeEid, edgeId });
  const failDangling = (message: string, suggestion: string, target?: IssueTarget) =>
    fail('DANGLING_BINDING', 'conflict', 'H_bind', message, suggestion, target);
  const failPollution = (message: string, suggestion: string, nodeEid?: string) =>
    fail('UPDATE_POLLUTION', 'action_forbidden', 'update_pollution', message, suggestion, { nodeEid });
  const failLevel = (message: string, suggestion: string, nodeEid?: string, edgeId?: string) =>
    fail('LEVEL_CONTINUITY_VIOLATION', 'infeasible', 'H_cut', message, suggestion, { nodeEid, edgeId });
  const failCycle = (message: string, suggestion: string, nodeEid?: string, edgeId?: string) =>
    fail('COMPOSE_CYCLE', 'infeasible', 'H_cut', message, suggestion, { nodeEid, edgeId });
  const failLocked = (
    message: string,
    suggestion: string,
    target?: IssueTarget,
    epistemicStatus: EuAssemblyVerdict = 'action_forbidden',
  ) => fail('LOCKED_WRITE_FORBIDDEN', epistemicStatus, 'action_forbidden', message, suggestion, target);
  const failJoint = (message: string, suggestion: string, nodeEid?: string, edgeId?: string) =>
    fail('JOINT_LAYOUT_INFEASIBLE', 'infeasible', 'joint_infeasible', message, suggestion, { nodeEid, edgeId });

  const checkMaxChars = (
    value: unknown,
    limit: number,
    formatMessage: (len: number) => string,
    suggestion: string,
    nodeEid?: string,
  ) => {
    if (typeof value === 'string' && value.trim().length > limit) {
      failSupport(formatMessage(value.trim().length), suggestion, nodeEid);
    }
  };

  const checkRange = (len: number, min: number, max: number, msg: string, sug: string, nodeEid?: string) => {
    if (len < min || len > max) failSupport(msg, sug, nodeEid);
  };

  const rawUnits: readonly unknown[] = Array.isArray(doc?.units) ? doc.units : [];
  const rawEdges: readonly unknown[] = Array.isArray(doc?.edges) ? doc.edges : [];
  if (!Array.isArray(doc?.units)) failSupport('document.units 必须是数组。', '将单元声明放入 units 数组。');
  if (!Array.isArray(doc?.edges)) failDangling('document.edges 必须是数组。', '将工程边声明放入 edges 数组，无显式边时使用 []。');
  const units = rawUnits.filter((unit, i): unit is EuAssemblyUnitSpec => {
    if (hasUnitId(unit)) return true;
    failSupport(`units[${i}] 必须为含非空 eid 的单元对象。`, '为每个 EU 单元分配唯一非空字符串 eid。');
    return false;
  });
  const edges = rawEdges.filter((edge, i): edge is EuAssemblyEdgeSpec => {
    if (hasEdgeId(edge)) return true;
    failDangling(`edges[${i}] 必须为含非空 id 的工程边对象。`, '为每条工程边分配全局唯一非空字符串 id。');
    return false;
  });
  const support = isPlainObject(doc?.support) ? doc.support : undefined;
  const L = EU_BASELINE_LIMITS;

  // --- 0. 顶层契约版本、皮肤、明暗与基础元数据校验 ---
  if (doc?.schemaVersion !== EU_ASSEMBLY_SCHEMA_VERSION) {
    fail(
      'INVALID_SCHEMA_VERSION',
      'stale',
      'H_cut',
      `装配单 schemaVersion 必须为 "${EU_ASSEMBLY_SCHEMA_VERSION}"，实际收到 "${diagnosticValue(doc?.schemaVersion)}"。`,
      `将顶层 schemaVersion 升级为 "${EU_ASSEMBLY_SCHEMA_VERSION}"。`,
    );
  }

  for (const [val, msg, sug] of [
    [doc?.assemblyId, '装配单缺少非空 assemblyId 标识。', '提供稳定的短横线业务标识符作为 assemblyId（例如 "order-workbench"）。'],
    [doc?.revision, '装配单缺少非空 revision 版本号。', '填写 revision（例如 "r1"）以支持四维身份追溯。'],
    [doc?.domainTag, '装配单缺少非空 domainTag 领域标签。', '填写业务领域标签（例如 "finance"、"engineering" 或 "operations"）。'],
  ] as const) {
    if (!isNonEmptyString(val)) failSupport(msg, sug);
  }

  if (!isKaiwuFrozenSkinId(doc?.skin)) {
    failSupport(
      `皮肤 "${diagnosticValue(doc?.skin)}" 不在冻结三皮肤目录（kaiwu-paper / linear-obsidian / daylight-ink）内。`,
      '将 skin 修改为官方冻结皮肤之一。',
    );
  }
  if (!isKaiwuFrozenThemeMode(doc?.theme)) {
    failSupport(`明暗主题 "${diagnosticValue(doc?.theme)}" 非法，仅允许 "light" 或 "dark"。`, '将 theme 设置为 "light" 或 "dark"。');
  }

  if (!isNonEmptyString(doc?.title)) {
    failSupport('装配单顶层 title 不能为空。', '填写 1~36 字的简洁业务标题。');
  } else {
    checkMaxChars(
      doc.title,
      L.maxTitleChars,
      (len) => `装配单顶层标题长度 ${len} 字超过 ${L.maxTitleChars} 字上限。`,
      `精简顶层标题至 ${L.maxTitleChars} 字以内，将补充说明移至 subtitle。`,
    );
  }
  if (doc?.subtitle !== undefined && typeof doc.subtitle !== 'string') {
    failSupport('装配单顶层 subtitle 必须是字符串。', '补充副标题文本或移除 subtitle。');
  }
  checkMaxChars(
    doc?.subtitle,
    L.maxSubtitleChars,
    (len) => `装配单顶层副标题长度 ${len} 字超过 ${L.maxSubtitleChars} 字上限。`,
    `精简顶层副标题至 ${L.maxSubtitleChars} 字以内。`,
  );

  // --- 1. 单元注册、原型白名单、更新污染与锁区理由 ---
  const unitMap = new Map<string, EuAssemblyUnitSpec>();
  const unitsByArchetype = new Map<string, EuAssemblyUnitSpec[]>();

  for (const unit of units) {
    const eid = unit.eid.trim();
    if (eid !== unit.eid) failDangling(`单元 "${unit.eid}" 的 eid 包含首尾空白。`, '移除 eid 首尾空白并同步引用端点。', { nodeEid: unit.eid });

    if (unitMap.has(eid)) {
      fail('DUPLICATE_UNIT_EID', 'conflict', 'H_cut', `检测到重复的单元标识 eid "${eid}"。`, '确保装配单中每个 EU 单元的 eid 全局唯一。', { nodeEid: eid });
    } else {
      unitMap.set(eid, unit);
    }

    if (isPlainObject(unit)) {
      for (const rawKey of Object.keys(unit)) {
        if (!ALLOWED_UNIT_TOP_KEYS.has(rawKey)) {
          const kind = VISUAL_POLLUTION_KEY_RE.test(rawKey) ? '视觉样式' : '私有冗余';
          failPollution(
            `单元 "${eid}" 注入了契约外${kind}键 "${rawKey}"，违反更新零污染原则。`,
            `移除单元 "${eid}" 上的非法键 "${rawKey}"，仅保留 EU 最小充分声明字段。`,
            eid,
          );
        }
      }
    }

    let archetypeSpec: EuArchetypeSpec | null = null;
    const rawArchetypeId: unknown = unit.archetypeId;
    if (!isEuArchetypeId(rawArchetypeId)) {
      fail(
        'UNKNOWN_ARCHETYPE',
        'action_forbidden',
        'H_cut',
        `单元 "${eid}" 使用了未登记的 EU 原型 "${diagnosticValue(rawArchetypeId)}"（严禁私造原型）。`,
        '将 archetypeId 替换为 16 个标准 EU 3.0 基线原型之一（如 eu.subject.table / eu.region.section）。',
        { nodeEid: eid },
      );
    } else {
      archetypeSpec = EU_ARCHETYPE_CATALOG[rawArchetypeId];
      pushMapItem(unitsByArchetype, rawArchetypeId, unit);
    }

    if (!isNonEmptyString(unit.label)) {
      failSupport(`单元 "${eid}" 的人类可读名称 label 不能为空。`, '提供清晰的简体中文业务名称作为 label。', eid);
    } else if (RAW_EU_ID_NAME_PATTERN.test(unit.label)) {
      fail(
        'RAW_EU_LABEL',
        'infeasible',
        'support_infeasible',
        `单元 "${eid}" 的展示名 "${unit.label}" 暴露了裸 eu_L* 内部标识符。`,
        '将 label 改为面向人类的业务名称，严禁暴露 eu_L* 标识。',
        { nodeEid: eid },
      );
    }

    if (!isEu3Mutability(unit.mutability)) {
      failSupport(`单元 "${eid}" 的可变性 mutability "${diagnosticValue(unit.mutability)}" 非法。`, '仅允许 "LOCKED" | "SLOT_ONLY" | "OPEN"。', eid);
    } else if (unit.archetypeId === 'eu.surface.shell' && unit.mutability !== 'LOCKED') {
      failLocked(`应用骨架 "${eid}" 必须保持 LOCKED。`, '恢复 mutability 为 LOCKED 并保留明确的 lockRationale。', { nodeEid: eid });
    } else if (unit.mutability === 'LOCKED' && !hasLockRationale(unit.lockRationale)) {
      failLocked(
        `锁定单元 "${eid}" (mutability=LOCKED) 缺少合法的锁定依据 lockRationale（至少 4 字）。`,
        '补充明确的 lockRationale 说明锁区保护原因，以便前端护栏条与审计清晰呈现。',
        { nodeEid: eid },
        'unknown',
      );
    }

    if (unit.evidenceState !== undefined && !isEuAssemblyTone(unit.evidenceState)) {
      failSupport(
        `单元 "${eid}" 的 evidenceState "${diagnosticValue(unit.evidenceState)}" 不属于五态视觉证据桶。`,
        '使用 verified / pending / muted / blocked / stale（或 unknown / unevaluated）之一。',
        eid,
      );
    }

    if (unit.config !== undefined) {
      if (!isPlainObject(unit.config)) {
        failPollution(`单元 "${eid}" 的 config 必须为键值对象。`, '移除非法 config 或改写为该原型白名单允许的纯语义键值。', eid);
      } else {
        const allowedCfg = archetypeSpec?.supportContract.allowedConfigKeys ?? [];
        for (const [cfgKey, cfgVal] of Object.entries(unit.config)) {
          if (archetypeSpec && !allowedCfg.includes(cfgKey)) {
            const kind = VISUAL_POLLUTION_KEY_RE.test(cfgKey) ? '视觉/CSS 污染' : '非白名单';
            failPollution(
              `单元 "${eid}" (${diagnosticValue(unit.archetypeId)}) 的 config 含非法${kind}键 "${cfgKey}"。`,
              allowedCfg.length > 0
                ? `移除 "${cfgKey}"；该原型仅允许配置键：${allowedCfg.join(', ')}。`
                : `移除 "${cfgKey}"；该原型不允许扩展 config 键。`,
              eid,
            );
          } else if (typeof cfgVal !== 'string' && typeof cfgVal !== 'number' && typeof cfgVal !== 'boolean') {
            failPollution(`单元 "${eid}" 的 config.${cfgKey} 值类型非法。`, '配置值仅允许字符串、数值或布尔值。', eid);
          } else if (typeof cfgVal === 'string' && (LITERAL_COLOR_VALUE_RE.test(cfgVal) || INLINE_CSS_DECL_RE.test(cfgVal))) {
            failPollution(
              `单元 "${eid}" 的 config.${cfgKey} 夹带硬编码色值或 CSS 片段 "${cfgVal}"，违反冻结皮肤隔离红线。`,
              '删除硬编码颜色或内联样式片段，所有视觉样式由冻结皮肤 tokens 统一驱动。',
              eid,
            );
          }
        }
      }
    }

    if (unit.supportKey !== undefined) {
      if (!isEuAssemblySupportKey(unit.supportKey)) {
        failDangling(
          `单元 "${eid}" 绑定了未登记的支撑键 supportKey="${diagnosticValue(unit.supportKey)}"。`,
          `仅可绑定标准支撑键：${EU_ASSEMBLY_SUPPORT_KEYS.join(', ')}。`,
          { nodeEid: eid },
        );
      } else if (archetypeSpec && UNIT_SUPPORT_KEYS[archetypeSpec.archetypeId] && UNIT_SUPPORT_KEYS[archetypeSpec.archetypeId] !== unit.supportKey) {
        failDangling(
          `单元 "${eid}" (${diagnosticValue(unit.archetypeId)}) 与 supportKey="${diagnosticValue(unit.supportKey)}" 不匹配。`,
          `将 supportKey 指向 "${UNIT_SUPPORT_KEYS[archetypeSpec.archetypeId]}" 并核对该段支撑数据。`,
          { nodeEid: eid },
        );
      } else if (!support || support[unit.supportKey] == null) {
        failDangling(
          `单元 "${eid}" 引用的支撑键 support.${diagnosticValue(unit.supportKey)} 不存在。`,
          `在 document.support 中补充 "${diagnosticValue(unit.supportKey)}" 数据段，或移除悬空的 supportKey 绑定。`,
          { nodeEid: eid },
        );
      }
    }
  }

  if (support) {
    for (const rawKey of Object.keys(support)) {
      if (!ALLOWED_SUPPORT_TOP_KEYS.has(rawKey)) {
        failPollution(
          `document.support 注入了契约外冗余键 "${rawKey}"，违反最小充分支撑契约。`,
          `删除 support.${rawKey}，仅允许标准支撑键：${EU_ASSEMBLY_SUPPORT_KEYS.join(', ')}。`,
        );
      }
    }
  }

  // --- 2. 绝对参照层级连续性与组合环检测 ---
  const roots: EuAssemblyUnitSpec[] = [];
  const composeCycleReportedNodes = new Set<string>();

  for (const unit of units) {
    const { eid } = unit;
    if (!isEu3Level(unit.level)) {
      failLevel(`单元 "${eid}" 使用了非法绝对参照层级 "${diagnosticValue(unit.level)}"（仅允许 L0..L5）。`, '按父节点深度 +1 设置合法层级 L0..L5。', eid);
    }

    if (unit.parentEid === null) {
      roots.push(unit);
      if (unit.level !== 'L0') {
        failLevel(`根节点 "${eid}" 的绝对参照层级必须严格为 L0，实际声明为 "${diagnosticValue(unit.level)}"。`, '将作品根节点 level 修正为 "L0"。', eid);
      }
      if (isEuArchetypeId(unit.archetypeId) && unit.archetypeId !== 'eu.work.app') {
        failLevel(`L0 作品根 "${eid}" 必须使用原型 "eu.work.app"，实际为 "${diagnosticValue(unit.archetypeId)}"。`, '将根节点 archetypeId 设为 "eu.work.app" 并将其余单元挂载在其下。', eid);
      }
      continue;
    }

    if (unit.archetypeId === 'eu.work.app') {
      failLevel(`作品根原型 "eu.work.app" (${eid}) 不得挂载于父节点 "${diagnosticValue(unit.parentEid)}" 之下。`, '将 "eu.work.app" 设为唯一 L0 根节点（parentEid: null）。', eid);
    }
    if (unit.archetypeId === 'eu.surface.shell' && unit.level !== 'L1') {
      failLevel(`应用骨架 "eu.surface.shell" (${eid}) 必须位于绝对层级 L1，实际为 "${diagnosticValue(unit.level)}"。`, '将 "eu.surface.shell" 直接挂载于 L0 作品根下并设置 level: "L1"。', eid);
    }

    if (unit.parentEid === eid) {
      composeCycleReportedNodes.add(eid);
      failCycle(`单元 "${eid}" 的 parentEid 指向自身，形成组合自环。`, '修正 parentEid 指向合法的上一级父单元。', eid);
      continue;
    }

    const parent = unitMap.get(unit.parentEid);
    if (!parent) {
      failLevel(`单元 "${eid}" 声明的父节点 parentEid="${diagnosticValue(unit.parentEid)}" 不存在，导致树骨架断裂。`, '将 parentEid 修正为已声明的合法上级节点 eid。', eid);
    } else if (isEu3Level(parent.level) && isEu3Level(unit.level)) {
      const expectedLevel = eu3LevelAt(eu3LevelIndex(parent.level) + 1);
      if (expectedLevel === null) {
        failLevel(`单元 "${eid}" 挂载于 ${parent.level} 父节点 "${parent.eid}" 下，超出 L5 最大深度上限。`, '将层级压平至 L0..L5 范围内。', eid);
      } else if (unit.level !== expectedLevel) {
        failLevel(
          `单元 "${eid}" 绝对参照层级不连续：父节点 "${parent.eid}" 为 ${parent.level}，子节点应严格为 ${expectedLevel}，实际声明为 ${unit.level}。`,
          `将 "${eid}" 的 level 调整为 "${expectedLevel}"，或插入对应的中间层级容器节点。`,
          eid,
        );
      }
    }
  }

  for (const extraRoot of roots.slice(1)) {
    failLevel(
      `检测到多个 L0 根节点（多余根 "${extraRoot.eid}"），EU 装配树只允许唯一作品根。`,
      `将 "${extraRoot.eid}" 挂载到唯一作品根 "${roots[0]!.eid}" 之下。`,
      extraRoot.eid,
    );
  }

  for (const unit of units) {
    if (composeCycleReportedNodes.has(unit.eid)) continue;
    const pathSet = new Set<string>();
    const chain: string[] = [];
    let cursor: EuAssemblyUnitSpec | undefined = unit;
    while (cursor && cursor.parentEid !== null) {
      if (pathSet.has(cursor.eid)) {
        const cycleNodes = chain.slice(chain.indexOf(cursor.eid));
        for (const n of cycleNodes) composeCycleReportedNodes.add(n);
        failCycle(
          `在 parentEid 层级链中检测到组合环路：${[...cycleNodes, cursor.eid].join(' -> ')}。`,
          '打破父子循环引用，确保所有节点均可从唯一 L0 作品根无环抵达。',
          cursor.eid,
        );
        break;
      }
      pathSet.add(cursor.eid);
      chain.push(cursor.eid);
      cursor = unitMap.get(cursor.parentEid);
    }
  }

  // --- 3. 工程边校验 ---
  const edgeIds = new Set<string>();
  const composeGraph = new Map<string, Array<{ readonly to: string; readonly edgeId?: string }>>();
  const accountGraph = new Map<string, Array<{ readonly to: string; readonly edgeId: string }>>();
  const accountSeenSlots = new Map<string, string>();

  for (const unit of units) {
    if (unit.parentEid && unitMap.has(unit.parentEid) && unit.parentEid !== unit.eid) {
      pushMapItem(composeGraph, unit.parentEid, { to: unit.eid });
    }
  }

  for (const edge of edges) {
    const edgeId = edge.id.trim();
    if (!isNonEmptyString(edge.label)) {
      failSupport(`工程边 "${edgeId}" 的 label 不能为空。`, '补充清晰的工程边名称。', undefined, edgeId);
    }
    if (edgeIds.has(edgeId)) {
      fail('DUPLICATE_EDGE_ID', 'conflict', 'H_bind', `检测到重复的工程边标识 id "${edgeId}"。`, '确保每条工程边的 id 唯一。', { edgeId });
    } else {
      edgeIds.add(edgeId);
    }

    if (!isEu3EdgeKind(edge.kind)) {
      fail(
        'INVALID_EDGE_KIND',
        'action_forbidden',
        'H_bind',
        `工程边 "${edgeId}" 使用了非法边类型 "${diagnosticValue(edge.kind)}"（仅允许 5 类标准边）。`,
        '仅可使用 compose / constrain / reference / account / joint_verify。',
        { edgeId },
      );
      continue;
    }

    const fromUnit = unitMap.get(edge.fromEid);
    const toUnit = unitMap.get(edge.toEid);
    if (!fromUnit || !toUnit) {
      failDangling(
        `工程边 "${edgeId}" (${edge.kind}) 存在悬空端点：from="${diagnosticValue(edge.fromEid)}"(${fromUnit ? '存在' : '缺失'}) -> to="${diagnosticValue(edge.toEid)}"(${toUnit ? '存在' : '缺失'})。`,
        '修正边的 fromEid 与 toEid，确保两端均指向已声明的 EU 单元。',
        { edgeId, nodeEid: !fromUnit ? edge.fromEid : edge.toEid },
      );
      continue;
    }

    if (edge.evidenceState !== undefined && !isEuAssemblyTone(edge.evidenceState)) {
      failSupport(
        `工程边 "${edgeId}" 的 evidenceState "${diagnosticValue(edge.evidenceState)}" 非法。`,
        '使用五态证据枚举之一（verified / pending / muted / blocked / stale / unknown / unevaluated）。',
        undefined,
        edgeId,
      );
    }

    if (edge.kind === 'compose') {
      pushMapItem(composeGraph, edge.fromEid, { to: edge.toEid, edgeId });
      if (edge.fromEid === edge.toEid) {
        failCycle(`显式 compose 边 "${edgeId}" 指向自身 "${edge.fromEid}"，形成自环。`, '删除自环组合边。', edge.fromEid, edgeId);
      } else if (edge.fromEid !== toUnit.parentEid) {
        failLevel(
          `显式 compose 边 "${edgeId}" 的来源 "${edge.fromEid}" 与 "${toUnit.eid}" 的 parentEid="${diagnosticValue(toUnit.parentEid)}" 冲突。`,
          '每个非根单元只允许一个父节点。将 fromEid 与子节点 parentEid 对齐或移除冲突边。',
          edge.toEid, edgeId,
        );
      } else if (
        isEu3Level(fromUnit.level) &&
        isEu3Level(toUnit.level) &&
        eu3LevelIndex(toUnit.level) !== eu3LevelIndex(fromUnit.level) + 1
      ) {
        failLevel(
          `显式 compose 边 "${edgeId}" 违反绝对参照层级连续性：${fromUnit.eid} (${fromUnit.level}) -> ${toUnit.eid} (${toUnit.level})。`,
          'compose 边两端层级必须满足严格连续（父级深度 + 1）。',
          edge.toEid,
          edgeId,
        );
      }
    }

    if (edge.binding !== undefined && !isPlainObject(edge.binding)) {
      failDangling(`工程边 "${edgeId}" 的 binding 必须为对象。`, '使用含标准 type 的绑定对象，或移除不需要的 binding。', { edgeId });
    } else if (edge.binding) {
      const { binding } = edge;
      const targetRef = { nodeEid: toUnit.eid, edgeId };

      if (binding.field !== undefined && !isNonEmptyString(binding.field)) {
        failDangling(`工程边 "${edgeId}" 的 binding.field 不是有效字段名。`, '填写非空字段名或移除该可选字段。', { edgeId });
      }
      if (!isEuAssemblyBindingType(binding.type)) {
        failDangling(`工程边 "${edgeId}" 使用了未登记的绑定类型 "${diagnosticValue(binding.type)}"。`, '改用标准 EuAssemblyBindingType 之一。', { edgeId });
      } else {
        const expectedKind = binding.type === 'metric_accounts_records' ? 'account'
          : binding.type === 'lock_protects_record' ? 'constrain' : 'reference';
        const sources = BINDING_SOURCES[binding.type];
        if (edge.kind !== expectedKind) {
          failDangling(`工程边 "${edgeId}" 的 kind="${edge.kind}" 与 ${binding.type} 不匹配。`, `将 kind 修改为 "${expectedKind}"。`, { edgeId });
        }
        if (sources.length > 0 && !sources.includes(fromUnit.archetypeId)) {
          failDangling(
            `工程边 "${edgeId}" (${binding.type}) 的来源 "${fromUnit.eid}" 使用了不匹配的原型。`,
            `将 fromEid 指向 ${sources.join(' 或 ')} 单元。`,
            { nodeEid: fromUnit.eid, edgeId },
          );
        }
      }
      if (binding.supportKey !== undefined && (!isEuAssemblySupportKey(binding.supportKey) || !support || support[binding.supportKey] == null)) {
        failDangling(
          `工程边 "${edgeId}" 绑定的支撑键 support.${diagnosticValue(binding.supportKey)} 不存在。`,
          `补充 document.support.${diagnosticValue(binding.supportKey)} 或修正边绑定。`,
          { edgeId },
        );
      }

      switch (binding.type) {
        case 'modal_appends_record':
          if (toUnit.mutability === 'LOCKED' && !isNonEmptyString(binding.approvalChannel)) {
            failLocked(
              `写动作边 "${edgeId}" (modal_appends_record) 在无受控审批通道情况下直接写入 LOCKED 锁定单元 "${toUnit.eid}"（⊥_A 动作禁止）。`,
              '将写入目标改为 OPEN / SLOT_ONLY 数据单元，或在 binding.approvalChannel 中配置受控审批通道。',
              targetRef,
            );
          } else if (!DATA_SUBJECT_ARCHETYPES.has(toUnit.archetypeId)) {
            failDangling(
              `写动作边 "${edgeId}" (modal_appends_record) 的目标单元 "${toUnit.eid}" (${diagnosticValue(toUnit.archetypeId)}) 不是数据表或看板。`,
              '将 modal_appends_record 的 toEid 指向 eu.subject.table 或 eu.subject.board 单元。',
              targetRef,
            );
          }
          break;
        case 'lock_protects_record':
        case 'filter_target':
        case 'tab_filter':
          if (!DATA_SUBJECT_ARCHETYPES.has(toUnit.archetypeId)) {
            failDangling(
              `绑定边 "${edgeId}" (${binding.type}) 指向了非数据主体单元 "${toUnit.eid}" (${diagnosticValue(toUnit.archetypeId)})。`,
              '将 toEid 指向 eu.subject.table 或 eu.subject.board。',
              targetRef,
            );
          }
          break;
        case 'row_opens_drawer':
          if (toUnit.archetypeId !== 'eu.region.detail' || !support?.detail) {
            failDangling(
              `详情联动边 "${edgeId}" (row_opens_drawer) 目标 "${toUnit.eid}" 不是详情抽屉或缺少 support.detail 支撑。`,
              '将 toEid 指向 eu.region.detail 并在 document.support 中补充 detail 配置。',
              targetRef,
            );
          }
          break;
        case 'header_opens_modal':
          if (toUnit.archetypeId !== 'eu.decorator.modal' || !support?.createModal) {
            failDangling(
              `弹窗触发边 "${edgeId}" (header_opens_modal) 目标 "${toUnit.eid}" 不是弹窗单元或缺少 support.createModal 支撑。`,
              '将 toEid 指向 eu.decorator.modal 并在 document.support 中补充 createModal 配置。',
              targetRef,
            );
          }
          break;
        case 'metric_accounts_records': {
          if (toUnit.archetypeId !== 'eu.subject.metrics') {
            failDangling(
              `指标核算边 "${edgeId}" (metric_accounts_records) 指向了非指标卡带单元 "${toUnit.eid}" (${diagnosticValue(toUnit.archetypeId)})。`,
              '将 metric_accounts_records 边的 toEid 指向 eu.subject.metrics 单元。',
              targetRef,
            );
          }
          if (binding.formula !== undefined && !isEuAccountFormula(binding.formula)) {
            failDangling(`指标核算边 "${edgeId}" 使用了未知聚合公式 "${diagnosticValue(binding.formula)}"。`, '仅可使用 count / sum / verified_ratio / pending_count / blocked_count。', { edgeId });
          }
          if (binding.metricId !== undefined) {
            const metricsArr = Array.isArray(support?.metrics) ? support.metrics : [];
            if (!metricsArr.some((m) => isPlainObject(m) && m.id === binding.metricId)) {
              failDangling(
                `指标核算边 "${edgeId}" 绑定的目标指标 metricId="${diagnosticValue(binding.metricId)}" 在 support.metrics 中不存在。`,
                `在 support.metrics 中定义 id="${diagnosticValue(binding.metricId)}" 的指标项，或修正 binding.metricId。`,
                targetRef,
              );
            }
          }
          break;
        }
      }
    }

    if (edge.kind === 'account') {
      pushMapItem(accountGraph, edge.fromEid, { to: edge.toEid, edgeId });
      const targetSlot = edge.binding?.metricId ? `${edge.toEid}#${diagnosticValue(edge.binding.metricId)}` : edge.toEid;
      const doubleCountKey = `${edge.fromEid}->${targetSlot}`;
      const existingEdgeId = accountSeenSlots.get(doubleCountKey);
      if (existingEdgeId) {
        fail(
          'ACCOUNT_DOUBLE_COUNT',
          'conflict',
          'H_bind',
          `检测到重复计账：来源 "${edge.fromEid}" 通过边 "${existingEdgeId}" 与 "${edgeId}" 向同一指标目标 "${targetSlot}" 重复建立 account 核算边。`,
          '删除重复的 account 核算边，或为不同指标卡显式指定互异的 binding.metricId。',
          { nodeEid: edge.toEid, edgeId },
        );
      } else {
        accountSeenSlots.set(doubleCountKey, edgeId);
      }
    }
  }

  detectDirectedCycles(composeGraph, (cycleEdgeId, nodeEid, pathNodes) => {
    if (composeCycleReportedNodes.has(nodeEid)) return;
    composeCycleReportedNodes.add(nodeEid);
    failCycle(`组合关系图中检测到闭环：${pathNodes.join(' -> ')}。`, '移除导致循环依赖的 compose 边，保持树形无环结构。', nodeEid, cycleEdgeId);
  });

  detectDirectedCycles(accountGraph, (cycleEdgeId, nodeEid, pathNodes) => {
    fail(
      'ACCOUNT_DOUBLE_COUNT',
      'conflict',
      'H_bind',
      `account 核算边形成循环计账闭环：${pathNodes.join(' -> ')}。`,
      '打破核算闭环，确保业务记录单向流向 KPI 指标卡带。',
      { nodeEid, ...(cycleEdgeId ? { edgeId: cycleEdgeId } : {}) },
    );
  });

  // --- 4. 最小充分支撑约束校验（INFEASIBLE_SUPPORT / ⊥_D） ---
  const firstUnit = (arch: string) => unitsByArchetype.get(arch)?.[0];
  const headerUnit = firstUnit('eu.region.header');
  const metricsUnit = firstUnit('eu.subject.metrics');
  const tableUnit = firstUnit('eu.subject.table');
  const boardUnit = firstUnit('eu.subject.board');
  const tabsUnit = firstUnit('eu.content.tabs');
  const filterUnit = firstUnit('eu.region.filter');
  const detailUnit = firstUnit('eu.region.detail');
  const modalUnit = firstUnit('eu.decorator.modal');
  const formUnit = firstUnit('eu.content.form');
  const navUnit = firstUnit('eu.region.nav');
  const emptyUnit = firstUnit('eu.decorator.empty');
  const work = firstUnit('eu.work.app');
  if (work?.config?.layout !== undefined && (work.config.layout !== 'ledger' || !tableUnit || boardUnit)) {
    failSupport('台账布局仅支持以表格为主体的工作台。', '将作品根的 layout 设为 ledger 并提供表格，或省略该键沿用原布局。', work.eid);
  }

  if (!support) {
    failSupport('装配单缺少 document.support 业务支撑数据对象。', '提供完整的 support（至少包含 header、metrics、filters 与数据主体）。');
  } else {
    const supportOwner = (path: string) => {
      const key = path.split(/[.\[]/)[1];
      return units.find(u => u.supportKey === key || (isEuArchetypeId(u.archetypeId) && UNIT_SUPPORT_KEYS[u.archetypeId] === key))?.eid;
    };
    checkSupportShapes(
      support,
      (path, expected) => failSupport(`${path} 必须为${expected}。`, `将 ${path} 修正为${expected}。`, supportOwner(path)),
      path => failPollution(`${path} 注入了视觉样式键。`, `移除 ${path}，使用冻结皮肤的样式。`, supportOwner(path)),
      VISUAL_POLLUTION_KEY_RE,
    );
    const checkUniqueItems = (
      items: readonly unknown[],
      keyProp: string,
      labelProp: string,
      missingMsg: string,
      missingSug: string,
      dupMsg: (key: string) => string,
      dupSug: string,
      nodeEid?: string,
      onValidItem?: (item: Record<string, unknown>) => void,
    ) => {
      const seen = new Set<string>();
      for (const item of items) {
        if (!isPlainObject(item) || !isNonEmptyString(item[keyProp]) || !isNonEmptyString(item[labelProp])) {
          failSupport(missingMsg, missingSug, nodeEid);
          continue;
        }
        const k = item[keyProp] as string;
        if (seen.has(k)) failSupport(dupMsg(k), dupSug, nodeEid);
        else seen.add(k);
        onValidItem?.(item);
      }
    };

    // 4.1 header
    const header = isPlainObject(support.header) ? support.header : undefined;
    if (!header) {
      failSupport('缺少必填支撑段 support.header。', '补充 support.header（至少包含 1~36 字的 title）。', headerUnit?.eid);
    } else {
      if (!isNonEmptyString(header.title)) {
        failSupport('support.header.title 不能为空。', '提供 1~36 字的页头主标题。', headerUnit?.eid);
      } else {
        checkMaxChars(
          header.title,
          L.maxTitleChars,
          (len) => `页头标题长度 ${len} 字超过 ${L.maxTitleChars} 字上限，将撑爆页头排版。`,
          `将 support.header.title 精简至 ${L.maxTitleChars} 字以内。`,
          headerUnit?.eid,
        );
      }
      checkMaxChars(
        header.subtitle,
        L.maxSubtitleChars,
        (len) => `页头副标题长度 ${len} 字超过 ${L.maxSubtitleChars} 字上限。`,
        `将 support.header.subtitle 精简至 ${L.maxSubtitleChars} 字以内。`,
        headerUnit?.eid,
      );
      if (isPlainObject(header.status) && !isEuAssemblyTone(header.status.tone)) {
        failSupport(
          `页头状态徽标 tone="${diagnosticValue(header.status.tone)}" 不在 EU 3.0 五态视觉桶内。`,
          '改为 verified / pending / muted / blocked / stale（或 unknown / unevaluated）之一。',
          headerUnit?.eid,
        );
      }
    }

    // 4.2 metrics
    if (!Array.isArray(support.metrics)) {
      failSupport('缺少必填支撑段 support.metrics 数组。', '提供 1~4 张 KPI 指标项。', metricsUnit?.eid);
    } else {
      checkRange(
        support.metrics.length,
        metricsUnit ? L.minMetricItems : 0,
        L.maxMetricItems,
        `KPI 指标卡数量为 ${support.metrics.length}，超出标准单行容量区间 [${L.minMetricItems}..${L.maxMetricItems}]。`,
        `将 support.metrics 维持在 ${L.minMetricItems}~${L.maxMetricItems} 张以内。`,
        metricsUnit?.eid,
      );
      checkUniqueItems(
        support.metrics,
        'id',
        'label',
        'support.metrics 中存在缺少 id 或 label 的指标项。',
        '为每张 KPI 卡提供非空 id、label 与 value。',
        (id) => `support.metrics 中存在重复的指标 ID "${id}"。`,
        '确保每张指标卡的 id 全局唯一。',
        metricsUnit?.eid,
        (item) => {
          const id = item.id as string;
          if (typeof item.value !== 'string' && typeof item.value !== 'number') {
            failSupport(`指标项 "${id}" 缺少合法数值 value。`, '为指标项设置字符串或数字 value。', metricsUnit?.eid);
          }
          if (item.progress !== undefined && (typeof item.progress !== 'number' || item.progress < 0 || item.progress > 100)) {
            failSupport(`指标项 "${id}" 的 progress=${diagnosticValue(item.progress)} 超出 0~100 范围。`, '将 progress 限制在 0 到 100 之间。', metricsUnit?.eid);
          }
        },
      );
    }

    // 4.3 filters
    const filters = isPlainObject(support.filters) ? support.filters : undefined;
    if (!filters || !Array.isArray(filters.filterOptions)) {
      failSupport('缺少必填支撑段 support.filters 或 filterOptions 数组。', '补充 support.filters.filterOptions（最多 6 枚筛选胶囊）。', filterUnit?.eid);
    } else {
      checkRange(
        filters.filterOptions.length,
        0,
        L.maxFilterOptions,
        `筛选胶囊数量为 ${filters.filterOptions.length}，超过 ${L.maxFilterOptions} 项上限。`,
        `收敛筛选胶囊至 ${L.maxFilterOptions} 项以内。`,
        filterUnit?.eid,
      );
    }

    // 挂载单元与可选支撑段存在性表驱动校验
    const table = isPlainObject(support.table) ? support.table : undefined;
    const board = isPlainObject(support.board) ? support.board : undefined;
    const tabs = isPlainObject(support.tabs) ? support.tabs : undefined;
    const detail = isPlainObject(support.detail) ? support.detail : undefined;
    const createModal = isPlainObject(support.createModal) ? support.createModal : undefined;
    const nav = isPlainObject(support.nav) ? support.nav : undefined;
    const modalTargetUnit = modalUnit ?? formUnit;
    const formTargetUnit = formUnit ?? modalUnit;

    const requiredSupportBindings: ReadonlyArray<readonly [EuAssemblyUnitSpec | undefined, unknown, string, EuAssemblySupportKey, string]> = [
      [tableUnit, table, '数据表单元', 'table', 'columns、rows、rowKeyField、searchFields、filterField、statusField'],
      [boardUnit, board, '看板单元', 'board', 'columns、cards、searchFields、filterField'],
      [tabsUnit, tabs, '分段切换器', 'tabs', 'field、defaultValue、options'],
      [detailUnit, detail, '详情抽屉', 'detail', 'titleField、metadataFields、statusActions'],
      [modalTargetUnit, createModal, '弹窗/表单单元', 'createModal', 'title、triggerLabel、confirmLabel、fields'],
      [navUnit, nav, '左侧导航栏', 'nav', 'groups 与 activeId'],
    ];
    for (const [mountedUnit, sectionObj, unitLabel, supKey, fieldsDesc] of requiredSupportBindings) {
      if (mountedUnit && !sectionObj) {
        failSupport(`挂载了${unitLabel} "${mountedUnit.eid}"，但缺少 support.${supKey} 支撑数据。`, `补充 support.${supKey}（${fieldsDesc}）。`, mountedUnit.eid);
      }
    }

    // 4.4 table
    if (table) {
      const cols = Array.isArray(table.columns) ? table.columns : null;
      const rows = Array.isArray(table.rows) ? table.rows : null;
      if (!cols || !rows) {
        failSupport('support.table 缺少必填的 columns 或 rows 数组。', '为 support.table 提供合法的 columns 与 rows 数组。', tableUnit?.eid);
      } else {
        checkRange(
          cols.length,
          L.minTableColumns,
          L.maxTableColumns,
          `数据表列数为 ${cols.length}，超出 1440px 基线列数上限 [${L.minTableColumns}..${L.maxTableColumns}]。`,
          `精简数据表主列至 ${L.maxTableColumns} 列以内，次要属性下沉至 DetailDrawer。`,
          tableUnit?.eid,
        );
        checkUniqueItems(
          cols,
          'key',
          'header',
          'support.table.columns 存在缺少 key 或 header 的列定义。',
          '为每列设置非空 key 与 header。',
          (key) => `support.table.columns 存在重复列键 "${key}"。`,
          '确保数据表列 key 唯一。',
          tableUnit?.eid,
        );
      }

      // A column may bring one already-exposed detail next to its primary value.
      // It cannot reveal private record properties or duplicate another column.
      const shown = new Set(cols?.map((column) => column?.key));
      for (const [i, column] of (cols ?? []).entries()) {
        if (column?.secondaryField === undefined) continue;
        const key = column.secondaryField;
        const declared = Array.isArray(support.detail?.metadataFields) &&
          support.detail.metadataFields.some((item) => item?.key === key && (!item.format || item.format === 'text' || item.format === 'mono'));
        if (!isNonEmptyString(key) || !declared || shown.has(key) ||
            (column.format && column.format !== 'text' && column.format !== 'mono')) {
          failSupport(`support.table.columns[${i}].secondaryField 需引用未在表内展示的文本详情字段。`,
            '选用已声明的名称、日期或规格字段，不重复显示主列。', tableUnit?.eid);
        }
        shown.add(key);
      }

      for (const reqKey of ['rowKeyField', 'filterField', 'statusField'] as const) {
        if (!isNonEmptyString(table[reqKey])) {
          failSupport(`support.table 缺少必填契约字段 "${reqKey}"。`, `在 support.table 中显式声明非空字符串字段 "${reqKey}"。`, tableUnit?.eid);
        }
      }
      if (!Array.isArray(table.searchFields)) {
        failSupport('support.table 缺少必填字段 "searchFields"（数组）。', '指定可被关键词检索的字段名数组 searchFields。', tableUnit?.eid);
      }

      if (rows && isNonEmptyString(table.rowKeyField)) {
        const keyField = table.rowKeyField;
        const seenRowKeys = new Set<string>();
        for (const [idx, row] of rows.entries()) {
          const rawKey = isPlainObject(row) ? row[keyField] : undefined;
          const rowKey = rawKey == null || typeof rawKey === 'object' ? '' : String(rawKey).trim();
          if (!rowKey) {
            failSupport(`support.table.rows[${idx}] 缺少非空主键字段 "${keyField}"。`, `为每行记录补齐唯一主键 "${keyField}"。`, tableUnit?.eid);
          } else if (seenRowKeys.has(rowKey)) {
            failSupport(`support.table.rows 存在重复主键 "${rowKey}"。`, '确保每条表格记录主键唯一。', tableUnit?.eid);
          } else {
            seenRowKeys.add(rowKey);
          }
        }
      }
    }

    // 4.5 board
    if (board) {
      const bCols = Array.isArray(board.columns) ? board.columns : null;
      const bCards = Array.isArray(board.cards) ? board.cards : null;
      if (!bCols || !bCards) {
        failSupport('support.board 缺少必填的 columns 或 cards 数组。', '补充合法的 columns 与 cards 数组。', boardUnit?.eid);
      } else {
        checkRange(
          bCols.length,
          L.minBoardColumns,
          L.maxBoardColumns,
          `看板列数为 ${bCols.length}，超出基线列数上限 [${L.minBoardColumns}..${L.maxBoardColumns}]。`,
          `将看板阶段收敛至 ${L.maxBoardColumns} 列以内。`,
          boardUnit?.eid,
        );
        const validColIds = new Set<string>();
        for (const col of bCols) {
          if (!isPlainObject(col) || !isNonEmptyString(col.id) || !isNonEmptyString(col.title)) {
            failSupport('support.board.columns 存在缺少 id 或 title 的列定义。', '为每列提供唯一 id 与清晰标题。', boardUnit?.eid);
          } else if (validColIds.has(col.id)) {
            failSupport(`support.board.columns 存在重复列标识 "${col.id}"。`, '为每列提供唯一 id 并同步卡片和状态动作的引用。', boardUnit?.eid);
          } else {
            validColIds.add(col.id);
          }
        }
        if (boardUnit && Array.isArray(detail?.statusActions)) {
          for (const [i, action] of detail.statusActions.entries()) {
            const id = action?.targetColumnId;
            if (id !== undefined && id !== '__next__' && !validColIds.has(id)) {
              failDangling(
                `support.detail.statusActions[${i}].targetColumnId 未命中任何看板列。`,
                '使用 support.board.columns 中的列 id，推进到下一列时使用 "__next__"。',
                { nodeEid: detailUnit?.eid },
              );
            }
          }
        }
        checkUniqueItems(
          bCards,
          'id',
          'title',
          'support.board.cards 存在缺少 id 或 title 的卡片。',
          '为每张看板卡片补齐非空 id 与 title。',
          (id) => `support.board.cards 存在重复卡片 ID "${id}"。`,
          '确保每张卡片的 id 全局唯一。',
          boardUnit?.eid,
          (card) => {
            if (!isNonEmptyString(card.columnId) || !validColIds.has(card.columnId)) {
              failDangling(
                `看板卡片 "${diagnosticValue(card.id)}" 的 columnId="${diagnosticValue(card.columnId)}" 未命中任何已声明看板列。`,
                '将卡片 columnId 修正为 support.board.columns 中的合法列 ID。',
                { nodeEid: boardUnit?.eid },
              );
            }
          },
        );
      }
      if (!Array.isArray(board.searchFields) || !isNonEmptyString(board.filterField)) {
        failSupport('support.board 缺少必填字段 searchFields 或 filterField。', '声明 searchFields 数组与 filterField 字段名。', boardUnit?.eid);
      }
    }

    // 4.6 tabs
    if (tabs) {
      const opts = Array.isArray(tabs.options) ? tabs.options : null;
      if (!isNonEmptyString(tabs.field) || !isNonEmptyString(tabs.defaultValue) || !opts) {
        failSupport('support.tabs 缺少必填字段 field / defaultValue / options。', '补齐 support.tabs 的 field、defaultValue 与 options 数组。', tabsUnit?.eid);
      } else {
        checkRange(
          opts.length,
          1,
          L.maxTabOptions,
          `分段切换器选项数量为 ${opts.length}，超出上限 [1..${L.maxTabOptions}]。`,
          `精简页签选项至 ${L.maxTabOptions} 项以内。`,
          tabsUnit?.eid,
        );
        if (!opts.some((o) => isPlainObject(o) && o.value === tabs.defaultValue)) {
          failSupport(`support.tabs.defaultValue="${tabs.defaultValue}" 未命中 options 列表。`, '将 defaultValue 设置为 options 中已存在的选项 value。', tabsUnit?.eid);
        }
      }
    }

    // 4.7 detail + 锁区状态覆写保护
    if (detail) {
      const metaFields = Array.isArray(detail.metadataFields) ? detail.metadataFields : null;
      const actions = Array.isArray(detail.statusActions) ? detail.statusActions : null;
      if (!isNonEmptyString(detail.titleField) || !metaFields || !actions) {
        failSupport('support.detail 缺少必填字段 titleField / metadataFields / statusActions。', '补齐详情抽屉的标题字段、元数据列表与状态动作配置。', detailUnit?.eid);
      } else {
        checkRange(
          metaFields.length,
          0,
          L.maxMetadataFields,
          `详情抽屉元数据字段数 ${metaFields.length} 超过上限 ${L.maxMetadataFields}。`,
          `精简详情元数据至 ${L.maxMetadataFields} 项以内。`,
          detailUnit?.eid,
        );
        checkRange(
          actions.length,
          0,
          L.maxStatusActions,
          `详情抽屉状态动作数 ${actions.length} 超过上限 ${L.maxStatusActions}。`,
          `将抽屉底部动作收敛至 ${L.maxStatusActions} 项以内。`,
          detailUnit?.eid,
        );

        // 与详情抽屉的字段优先级保持一致，防止错误引用把已有锁定记录变成可写。
        const lockEdges = edges.filter(e => e.binding?.type === 'lock_protects_record');
        const lockEdge = lockEdges.find(e => isNonEmptyString(e.binding?.field));
        const noticeField = detail.lockNotice?.recordLockedField;
        let hasLockProtection = Boolean(table?.lockedField || board?.lockedField || noticeField || lockEdges.length);
        for (const [unit, data, records] of [
          [tableUnit, table, table?.rows],
          [boardUnit, board, board?.cards],
        ] as const) {
          if (!unit || !Array.isArray(records)) continue;
          const effective = lockEdge?.binding?.field ?? noticeField ?? data?.lockedField ?? 'locked';
          if (!isNonEmptyString(effective)) {
            failDangling(`单元 "${unit.eid}" 的锁定字段无效。`, '填写锁定字段名或使用默认字段 locked。', { nodeEid: unit.eid });
            continue;
          }
          const declared = [noticeField, data?.lockedField ?? 'locked'].filter(isNonEmptyString);
          if (records.some(row => isPlainObject(row) && Boolean(row[effective]))) hasLockProtection = true;
          const ignored = declared.find(key => key !== effective && records.some(
            row => isPlainObject(row) && Boolean(row[key]) && !row[effective],
          ));
          if (ignored && actions.length > 0) {
            failLocked(
              `单元 "${unit.eid}" 使用 "${effective}" 判断锁定，将遗漏由 "${ignored}" 锁定的记录。`,
              '核对 lock_protects_record 的 field、详情 recordLockedField 和数据主体 lockedField，确保受保护记录仍然锁定。',
              { nodeEid: unit.eid, edgeId: lockEdge?.id },
            );
          }
        }
        if (hasLockProtection) {
          for (const action of actions) {
            if (isPlainObject(action) && action.blockedWhenLocked === false) {
              failLocked(
                `详情状态覆写动作 "${diagnosticValue(action.id ?? action.label)}" 显式设置 blockedWhenLocked=false，试图绕过锁区保护修改锁定记录（⊥_A）。`,
                '将 blockedWhenLocked 保持为 true 或移除对锁定记录的直写覆写权限。',
                { nodeEid: detailUnit?.eid },
              );
            }
          }
        }

        if (detailUnit && actions.length > 0) {
          for (const edge of edges) {
            if (edge.binding?.type !== 'row_opens_drawer' || edge.toEid !== detailUnit.eid) continue;
            const sourceUnit = unitMap.get(edge.fromEid);
            if (sourceUnit?.mutability === 'LOCKED' && !isNonEmptyString(edge.binding.approvalChannel)) {
              failLocked(
                `详情抽屉 "${detailUnit.eid}" 对 LOCKED 锁定数据主体 "${sourceUnit.eid}" 配置了 ${actions.length} 项状态覆写动作且无受控审批通道（⊥_A）。`,
                '清空锁定数据主体的 statusActions 使其保持只读，或在边上声明受控审批通道 approvalChannel。',
                { nodeEid: sourceUnit.eid, edgeId: edge.id },
              );
            }
          }
        }
      }
    }

    // 4.8 createModal / form
    if (createModal) {
      const mTitle = typeof createModal.title === 'string' ? createModal.title.trim() : '';
      const fields = Array.isArray(createModal.fields) ? createModal.fields : null;
      if (!mTitle || !isNonEmptyString(createModal.triggerLabel) || !isNonEmptyString(createModal.confirmLabel) || !fields) {
        failSupport('support.createModal 缺少必填字段 title / triggerLabel / confirmLabel / fields。', '补齐弹窗标题、按钮文案与表单字段定义。', modalUnit?.eid);
      } else {
        checkMaxChars(
          mTitle,
          L.maxTitleChars,
          (len) => `新建弹窗标题长度 ${len} 字超过 ${L.maxTitleChars} 字上限。`,
          `精简弹窗标题至 ${L.maxTitleChars} 字以内。`,
          modalUnit?.eid,
        );
        checkMaxChars(
          createModal.description,
          L.maxSubtitleChars,
          (len) => `新建弹窗说明长度 ${len} 字超过 ${L.maxSubtitleChars} 字上限。`,
          `精简弹窗说明至 ${L.maxSubtitleChars} 字以内。`,
          modalUnit?.eid,
        );
        checkRange(
          fields.length,
          1,
          L.maxFormFields,
          `新建表单字段数为 ${fields.length}，超出标准区间 [1..${L.maxFormFields}]。`,
          `将表单字段控制在 1~${L.maxFormFields} 项之间。`,
          formTargetUnit?.eid,
        );
        checkUniqueItems(
          fields,
          'key',
          'label',
          'support.createModal.fields 存在缺少 key 或 label 的表单域。',
          '为每个表单字段补充非空 key 与 label。',
          (key) => `support.createModal.fields 存在重复字段键 "${key}"。`,
          '确保表单字段 key 唯一。',
          formTargetUnit?.eid,
          (f) => {
            if (f.kind === 'select' && (!Array.isArray(f.options) || f.options.length === 0)) {
              failSupport(`下拉表单域 "${diagnosticValue(f.key)}" 缺少非空 options 选项列表。`, '为 select 类型字段提供至少 1 个选项。', formTargetUnit?.eid);
            }
          },
        );
      }
    }

    // 4.9 nav
    if (nav) {
      const groups = Array.isArray(nav.groups) ? nav.groups : [];
      let totalNavItems = 0;
      let activeFound = false;
      for (const grp of groups) {
        if (!isPlainObject(grp) || !Array.isArray(grp.items)) continue;
        totalNavItems += grp.items.length;
        if (grp.items.some((item) => isPlainObject(item) && item.id === nav.activeId)) activeFound = true;
      }
      checkRange(
        totalNavItems,
        0,
        L.maxNavItems,
        `左侧导航项总数 ${totalNavItems} 超过上限 ${L.maxNavItems}。`,
        `精简导航分组与条目至 ${L.maxNavItems} 项以内。`,
        navUnit?.eid,
      );
      if (totalNavItems > 0 && !activeFound) {
        failSupport(`support.nav.activeId="${diagnosticValue(nav.activeId)}" 未命中任何已声明导航项。`, '将 activeId 设为 support.nav.groups 中存在的导航项 ID。', navUnit?.eid);
      }
    }

    // 4.10 emptyState & section 文案上限
    if (isPlainObject(support.emptyState)) {
      checkMaxChars(support.emptyState.title, L.maxTitleChars, () => `空态标题长度超过 ${L.maxTitleChars} 字上限。`, `将 support.emptyState.title 精简至 ${L.maxTitleChars} 字以内。`, emptyUnit?.eid);
      checkMaxChars(support.emptyState.description, L.maxSubtitleChars, () => `空态说明长度超过 ${L.maxSubtitleChars} 字上限。`, `将 support.emptyState.description 精简至 ${L.maxSubtitleChars} 字以内。`, emptyUnit?.eid);
    }

    for (const secUnit of unitsByArchetype.get('eu.region.section') ?? []) {
      checkMaxChars(secUnit.config?.title, L.maxTitleChars, () => `区块容器 "${secUnit.eid}" 标题长度超过 ${L.maxTitleChars} 字上限。`, `精简 config.title 至 ${L.maxTitleChars} 字以内。`, secUnit.eid);
      checkMaxChars(secUnit.config?.subtitle, L.maxSubtitleChars, () => `区块容器 "${secUnit.eid}" 副标题长度超过 ${L.maxSubtitleChars} 字上限。`, `精简 config.subtitle 至 ${L.maxSubtitleChars} 字以内。`, secUnit.eid);
    }
  }

  // --- 5. 父级联合验收（JOINT_LAYOUT_INFEASIBLE / ⊥_D joint_infeasible） ---
  const jointEdgeId = edges.find((e) => e.kind === 'joint_verify')?.id;
  const workUnits = unitsByArchetype.get('eu.work.app') ?? [];
  const shellUnits = unitsByArchetype.get('eu.surface.shell') ?? [];
  const headerUnits = unitsByArchetype.get('eu.region.header') ?? [];
  const metricsUnits = unitsByArchetype.get('eu.subject.metrics') ?? [];
  const tableUnits = unitsByArchetype.get('eu.subject.table') ?? [];
  const boardUnits = unitsByArchetype.get('eu.subject.board') ?? [];
  const rootEidRef = workUnits[0]?.eid ?? roots[0]?.eid;

  const missingSkeleton = (
    [
      ['eu.work.app', workUnits],
      ['eu.surface.shell', shellUnits],
      ['eu.region.header', headerUnits],
    ] as const
  )
    .filter(([, list]) => list.length === 0)
    .map(([id]) => id);

  if (missingSkeleton.length > 0) {
    failJoint(
      `父级联合验收否决：页面缺失必需的根骨架单元（${missingSkeleton.join(' / ')}）。`,
      '补齐 eu.work.app (L0) -> eu.surface.shell (L1) -> eu.region.header (L2) 标准根骨架。',
      rootEidRef,
      jointEdgeId,
    );
  }
  if (tableUnits.length === 0 && boardUnits.length === 0) {
    failJoint('父级联合验收否决：页面未挂载任何核心业务数据主体（eu.subject.table 或 eu.subject.board）。', '在主内容区块下至少挂载一个标准数据表或流转看板。', rootEidRef, jointEdgeId);
  }
  if (shellUnits.length > 1 || headerUnits.length > 1 || metricsUnits.length > 1) {
    failJoint(
      `父级联合验收否决：独占结构槽位重复堆叠（shell=${shellUnits.length}、header=${headerUnits.length}、metrics=${metricsUnits.length}），单节点虽合法但联合密度超载。`,
      '每页仅保留单一应用骨架、单一页头与单一指标卡带（≤4 卡）。',
      rootEidRef,
      jointEdgeId,
    );
  }

  if (tableUnits.length > 0 && boardUnits.length > 0) {
    const metricCount = Array.isArray(support?.metrics) ? support.metrics.length : 0;
    const tableColCount = isPlainObject(support?.table) && Array.isArray(support.table.columns) ? support.table.columns.length : 0;
    const boardColCount = isPlainObject(support?.board) && Array.isArray(support.board.columns) ? support.board.columns.length : 0;
    if (metricCount + tableColCount + boardColCount >= 10 || (tableColCount >= 4 && boardColCount >= 3)) {
      failJoint(
        `父级联合验收否决：同页同时挂载超载指标(${metricCount}卡)+宽数据表(${tableColCount}列)+多列看板(${boardColCount}列)，单节点虽在各自上限内，但 1440px 联合布局密度超载。`,
        '拆分为独立页面装配单，或每页仅保留单一核心数据主体（数据表或看板二选一）。',
        rootEidRef,
        jointEdgeId,
      );
    }
  }

  const hasBoundEdge = (bindingType: EuAssemblyBindingType, endpoint: { readonly fromEid?: string; readonly toEid?: string }) =>
    edges.some(
      (e) =>
        e.binding?.type === bindingType &&
        (endpoint.fromEid ? e.fromEid === endpoint.fromEid && unitMap.has(e.toEid) : true) &&
        (endpoint.toEid ? e.toEid === endpoint.toEid && unitMap.has(e.fromEid) : true),
    );

  for (const [u, bindingType, dir, msg, sug] of [
    [
      filterUnit,
      'filter_target',
      'from',
      `父级联合验收否决：筛选栏 "${filterUnit?.eid}" 缺少指向数据表或看板的 filter_target 联动边，筛选交互目标缺失。`,
      '添加一条 reference 边并声明 binding: { type: "filter_target" } 指向数据表或看板单元。',
    ],
    [
      tabsUnit,
      'tab_filter',
      'from',
      `父级联合验收否决：分段切换器 "${tabsUnit?.eid}" 缺少指向数据主体的 tab_filter 联动边，切换交互目标缺失。`,
      '添加一条 reference 边并声明 binding: { type: "tab_filter" } 指向数据表或看板单元。',
    ],
    [
      detailUnit,
      'row_opens_drawer',
      'to',
      `父级联合验收否决：详情抽屉 "${detailUnit?.eid}" 缺少 row_opens_drawer 触发边，处于永远不可达状态。`,
      '从数据表或看板建立 reference 边（binding: { type: "row_opens_drawer" }）指向该详情抽屉。',
    ],
  ] as const) {
    if (u && !hasBoundEdge(bindingType, dir === 'from' ? { fromEid: u.eid } : { toEid: u.eid })) {
      failJoint(msg, sug, u.eid, jointEdgeId);
    }
  }

  if (modalUnit) {
    const hasOpen = hasBoundEdge('header_opens_modal', { toEid: modalUnit.eid });
    const hasAppend = hasBoundEdge('modal_appends_record', { fromEid: modalUnit.eid });
    if (!hasOpen || !hasAppend) {
      failJoint(
        `父级联合验收否决：新建弹窗 "${modalUnit.eid}" 交互闭环不完整（触发边 header_opens_modal=${hasOpen ? '已接' : '缺失'}，写入边 modal_appends_record=${hasAppend ? '已接' : '缺失'}）。`,
        '同时补齐页头到弹窗的 header_opens_modal 边与弹窗到数据主体的 modal_appends_record 边。',
        modalUnit.eid,
        jointEdgeId,
      );
    }
  }

  // --- 6. 汇总裁决态与归因计数 ---
  const attributionCounts = Object.fromEntries(ALL_ATTRIBUTIONS.map((k) => [k, 0])) as Record<EuAttributionKind, number>;
  let errorCount = 0;
  let warningCount = 0;
  let verdict: EuAssemblyVerdict = 'verified';
  let primaryAttribution: EuAttributionKind | null = null;
  let primaryPriority = -1;

  for (const issue of issues) {
    attributionCounts[issue.attribution] += 1;
    if (issue.severity === 'error') {
      errorCount += 1;
      const rank = VERDICT_PRIORITY[issue.epistemicStatus];
      if (rank > primaryPriority) {
        primaryPriority = rank;
        verdict = issue.epistemicStatus;
        primaryAttribution = issue.attribution;
      }
    } else {
      warningCount += 1;
    }
  }

  const verdictLabelZh = formatVerdictLabelZh(verdict, primaryAttribution);
  const summary =
    errorCount === 0
      ? `已核验：${units.length} 个 EU 单元与 ${edges.length} 条工程边全部通过 EU 3.0 联合验收。`
      : `联合验收阻断（${verdictLabelZh}）：检出 ${errorCount} 项阻断错误${warningCount > 0 ? `、${warningCount} 项警告` : ''}，首要归因 ${primaryAttribution ?? 'unknown'}。`;

  return {
    ok: errorCount === 0,
    verdict,
    summary,
    stats: {
      totalUnits: rawUnits.length,
      totalEdges: rawEdges.length,
      errorCount,
      warningCount,
      attributionCounts,
      verdictLabelZh,
      primaryAttribution,
    },
    issues,
  };
}

function detectDirectedCycles(
  graph: ReadonlyMap<string, ReadonlyArray<{ readonly to: string; readonly edgeId?: string }>>,
  onCycle: (edgeId: string | undefined, nodeEid: string, cyclePath: readonly string[]) => void,
): void {
  const color = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const reportedPairs = new Set<string>();

  const dfs = (node: string) => {
    color.set(node, 1);
    stack.push(node);
    for (const edge of graph.get(node) ?? []) {
      const targetState = color.get(edge.to) ?? 0;
      if (targetState === 1) {
        const cyclePath = [...stack.slice(stack.indexOf(edge.to)), edge.to];
        const sig = `${edge.edgeId ?? ''}::${cyclePath.join('->')}`;
        if (!reportedPairs.has(sig)) {
          reportedPairs.add(sig);
          onCycle(edge.edgeId, edge.to, cyclePath);
        }
      } else if (targetState === 0) {
        dfs(edge.to);
      }
    }
    stack.pop();
    color.set(node, 2);
  };

  for (const node of graph.keys()) {
    if ((color.get(node) ?? 0) === 0) dfs(node);
  }
}

/* ============================================================================
 * 3. 自动编译为原版标准 Eu3Projection（100% 通过 validateEu3Projection）
 * ========================================================================== */

function buildAssemblyUnitTraitsBase(
  componentId: EuArchetypeComponentName,
  mutability: Eu3Mutability,
  lockRationale: string | undefined,
  doc: EuAssemblyDocument,
): Omit<Partial<Eu3TraitMap>, 'provenance'> {
  const skin = isKaiwuFrozenSkinId(doc.skin) ? doc.skin : 'kaiwu-paper';
  const theme = isKaiwuFrozenThemeMode(doc.theme) ? doc.theme : 'light';
  const componentRef = { registryId: COMPONENT_REGISTRY_ID[componentId], versionRange: '^3.7.0', variant: skin };
  const variantLink: Eu3TraitMap['variantLink'] = {
    linkState: 'linked',
    dualState: theme,
    supportsDualTheme: true,
    supportsMultiPalette: true,
    supportsMultiSkin: true,
    activeSkin: skin,
  };

  if (componentId === 'PageWork') {
    return {
      lockGuard: {
        mutability,
        protectedBaseline: mutability !== 'OPEN',
        rationale: lockRationale ?? '作品根受 EU 3.0 六元槽封闭协议保护',
      },
      variantLink,
      interactionFsm: {
        initialState: 'ready',
        states: ['ready', 'inspecting'],
        componentRef,
        spatialTier: '2D',
        keyboardAccessible: true,
      },
    };
  }

  const defaultLockGuard: Eu3TraitMap['lockGuard'] = {
    mutability,
    protectedBaseline: mutability !== 'OPEN',
    ...(lockRationale ? { rationale: lockRationale } : {}),
  };
  const isMono = componentId === 'MetricCardStrip';
  const traitCatalog: Record<Exclude<Eu3TraitKey, 'provenance'>, unknown> = {
    geometry: {
      coordinateSpace: componentId === 'AppShell' ? 'viewport' : 'grid',
      responsiveBreakpoints: [1440, 768, 390],
      visible: true,
    },
    typography: {
      fontFamily: isMono ? 'var(--kw-font-mono)' : 'var(--kw-font-sans)',
      numericTabular: isMono || componentId === 'DataTable' || componentId === 'FilterBar',
      tokenRefs: [isMono ? '--kw-font-mono' : '--kw-font-sans'],
    },
    appearance: {
      polarity: theme,
      skinAware: true,
      dualTheme: true,
      tokenRefs: ['--kw-bg', '--kw-surface', '--kw-ink', '--kw-accent'],
    },
    lockGuard: defaultLockGuard,
    motionRig: { kind: 'spring_physics', stiffness: 320, damping: 30 },
    variantLink,
    interactionFsm: {
      states: ['idle', 'active'],
      initialState: 'idle',
      keyboardAccessible: true,
      focusReturnOnClose: componentId === 'DetailDrawer' || componentId === 'ConfirmModal',
      componentRef,
      spatialTier: '2D',
    },
  };

  const traits: Record<string, unknown> = {};
  for (const key of COMPONENT_DEFAULT_TRAITS[componentId]) {
    if (key !== 'provenance') traits[key] = traitCatalog[key];
  }
  traits.lockGuard ??= defaultLockGuard;
  return traits as Omit<Partial<Eu3TraitMap>, 'provenance'>;
}

export function compileAssemblyToEu3Projection(doc: EuAssemblyDocument): Eu3Projection {
  const report = verifyEuAssembly(doc);
  // 无标识的坏项无法投影，但其阻断状态仍由原单报告传播到根节点。
  const units: readonly EuAssemblyUnitSpec[] = Array.isArray(doc?.units) ? doc.units.filter(
    u => hasUnitId(u) && typeof u.level === 'string' && (u.parentEid === null || typeof u.parentEid === 'string'),
  ) : [];
  const edges: readonly EuAssemblyEdgeSpec[] = Array.isArray(doc?.edges) ? doc.edges.filter(
    e => hasEdgeId(e) && typeof e.kind === 'string' && typeof e.fromEid === 'string' && typeof e.toEid === 'string',
  ) : [];
  const revision = isNonEmptyString(doc?.revision) ? doc.revision.trim() : 'r1';
  const pageId = isNonEmptyString(doc?.assemblyId) ? doc.assemblyId.trim() : 'eu-assembly';
  const sourceRef = `eu-assembly:${pageId}@${revision}`;

  const nodeIssues = new Map<string, EuAssemblyIssue[]>();
  const edgeIssues = new Map<string, EuAssemblyIssue[]>();
  for (const issue of report.issues) {
    if (issue.nodeEid) pushMapItem(nodeIssues, issue.nodeEid, issue);
    if (issue.edgeId) pushMapItem(edgeIssues, issue.edgeId, issue);
  }

  const specByEid = new Map<string, EuAssemblyUnitSpec>();
  const childrenMap = new Map<string, string[]>();
  for (const unit of units) {
    if (!specByEid.has(unit.eid)) specByEid.set(unit.eid, unit);
  }
  for (const unit of units) {
    if (unit.parentEid && specByEid.has(unit.parentEid) && unit.parentEid !== unit.eid) {
      const list = childrenMap.get(unit.parentEid) ?? [];
      if (!list.includes(unit.eid)) list.push(unit.eid);
      childrenMap.set(unit.parentEid, list);
    }
  }

  const rootSpec =
    units.find((u) => u.parentEid === null && u.level === 'L0') ??
    units.find((u) => u.parentEid === null) ??
    units[0];
  const rootEid = rootSpec?.eid ?? `eu:work:${pageId}`;

  const computeOidPath = (eid: string): string => {
    const segments: string[] = [];
    const seen = new Set<string>();
    let cur = specByEid.get(eid);
    while (cur && !seen.has(cur.eid)) {
      seen.add(cur.eid);
      segments.push(cur.eid);
      cur = cur.parentEid ? specByEid.get(cur.parentEid) : undefined;
    }
    return `${pageId}/${segments.reverse().join('/')}`;
  };

  const migrationGaps: Eu3MigrationGap[] = [];
  const unitMap = new Map<string, Eu3Unit>();

  for (const unit of units) {
    if (unitMap.has(unit.eid)) continue;
    const archetype = isEuArchetypeId(unit.archetypeId) ? EU_ARCHETYPE_CATALOG[unit.archetypeId] : null;
    const componentId: EuArchetypeComponentName = archetype?.componentName ?? 'SectionCard';
    const metaSlot = archetype?.metaSlot ?? 'region';
    const mutability: Eu3Mutability = isEu3Mutability(unit.mutability)
      ? unit.mutability
      : (archetype?.defaultMutability ?? 'OPEN');
    const childrenEids = childrenMap.get(unit.eid) ?? [];

    const ownIssues = nodeIssues.get(unit.eid) ?? [];
    const baseStatus: Eu3EpistemicStatus =
      unit.evidenceState && isEuAssemblyTone(unit.evidenceState)
        ? assemblyToneToEpistemic(unit.evidenceState)
        : 'verified';
    const issueStatus: Eu3EpistemicStatus =
      ownIssues.length > 0 ? worstEpistemicStatus(ownIssues.map((i) => i.epistemicStatus)) : 'verified';
    const epistemicStatus = worstEpistemicStatus([baseStatus, issueStatus]);

    const rationale = typeof unit.lockRationale === 'string' ? unit.lockRationale : undefined;
    if (mutability === 'LOCKED' && !hasLockRationale(rationale)) {
      migrationGaps.push({
        eid: unit.eid,
        field: 'lockGuard.rationale',
        status: 'unknown',
        detail: `锁定单元 "${unit.eid}" 缺少显式 lockRationale，按 EU 3.0 诚实原则标为 unknown`,
      });
    }

    const firstMissingKind = ownIssues.find((i) => i.attribution === 'H_cut' || i.attribution === 'H_bind')?.attribution;
    const evidenceReason =
      ownIssues.length > 0
        ? ownIssues.map((i) => `[${i.code}] ${i.message}`).join('；')
        : (unit.evidenceReason ??
          (archetype ? `${archetype.displayName}（${archetype.archetypeId}）：${archetype.rolePromise}` : `单元 ${unit.eid}`));
    const sourceRefs = [`${sourceRef}#${unit.eid}`, ...(unit.supportKey ? [`${sourceRef}#support.${diagnosticValue(unit.supportKey)}`] : [])];

    unitMap.set(
      unit.eid,
      buildEu3Unit({
        eid: unit.eid,
        rid: revision,
        oid: computeOidPath(unit.eid),
        displayName: unit.label,
        metaSlot,
        level: unit.level,
        parentEid: unit.parentEid,
        childrenEids,
        domainSource: 'eu3_assembly',
        domainTag: `${diagnosticValue(doc.domainTag)}.${diagnosticValue(unit.archetypeId)}`,
        guard: createEu3Guard(epistemicStatus, evidenceReason, {
          sourceRefs,
          ...(firstMissingKind === 'H_cut' || firstMissingKind === 'H_bind' ? { missingKind: firstMissingKind } : {}),
        }),
        traits: buildAssemblyUnitTraitsBase(componentId, mutability, rationale, doc),
        provenanceOrigin: 'generated',
        provenanceExtra: { generatorMode: 'eu3-assembly' },
      }),
    );
  }

  const orderedUnits: Eu3Unit[] = [];
  const visited = new Set<string>();
  const appendPreorder = (eid: string) => {
    if (visited.has(eid)) return;
    const unit = unitMap.get(eid);
    if (!unit) return;
    visited.add(eid);
    orderedUnits.push(unit);
    for (const childEid of unit.childrenEids) appendPreorder(childEid);
  };
  appendPreorder(rootEid);
  for (const unit of unitMap.values()) {
    if (!visited.has(unit.identity.eid)) orderedUnits.push(unit);
  }

  const overallStatus = worstEpistemicStatus([...orderedUnits.map((u) => u.guard.status), report.verdict]);
  if (orderedUnits.length > 0 && orderedUnits[0]!.identity.eid === rootEid && !report.ok) {
    const root = orderedUnits[0]!;
    if (EPISTEMIC_SEVERITY_RANK[overallStatus] > EPISTEMIC_SEVERITY_RANK[root.guard.status]) {
      const nextGuard = createEu3Guard(
        overallStatus,
        `联合验收未通过（${report.stats.verdictLabelZh}）：共 ${report.stats.errorCount} 项错误`,
        {
          sourceRefs: root.guard.sourceRefs,
          ...(report.stats.primaryAttribution === 'H_cut' || report.stats.primaryAttribution === 'H_bind'
            ? { missingKind: report.stats.primaryAttribution }
            : {}),
        },
      );
      orderedUnits[0] = recomputeEu3Unit({ ...root, guard: nextGuard });
    }
  }

  const compiledEdges: Eu3Edge[] = [];
  const seenComposePairs = new Set<string>();
  const seenConstrainPairs = new Set<string>();
  let hasJointVerifyEdge = false;

  for (const edge of edges) {
    if (edge.kind === 'compose') seenComposePairs.add(`${edge.fromEid}->${edge.toEid}`);
    else if (edge.kind === 'constrain') seenConstrainPairs.add(`${edge.fromEid}->${edge.toEid}`);
    else if (edge.kind === 'joint_verify') hasJointVerifyEdge = true;

    const ownEdgeIssues = edgeIssues.get(edge.id) ?? [];
    const baseStatus: Eu3EpistemicStatus =
      edge.evidenceState && isEuAssemblyTone(edge.evidenceState)
        ? assemblyToneToEpistemic(edge.evidenceState)
        : 'verified';
    const issueStatus: Eu3EpistemicStatus =
      ownEdgeIssues.length > 0 ? worstEpistemicStatus(ownEdgeIssues.map((i) => i.epistemicStatus)) : 'verified';
    const reason =
      ownEdgeIssues.length > 0 ? ownEdgeIssues.map((i) => `[${i.code}] ${i.message}`).join('；') : (edge.reason ?? edge.label);

    compiledEdges.push({
      id: edge.id,
      kind: edge.kind,
      fromEid: edge.fromEid,
      toEid: edge.toEid,
      label: edge.label,
      guard: createEu3Guard(worstEpistemicStatus([baseStatus, issueStatus]), reason, {
        sourceRefs: [`${sourceRef}#edge:${edge.id}`],
      }),
    });
  }

  for (const unit of orderedUnits) {
    if (!unit.parentEid || !unitMap.has(unit.parentEid)) continue;
    const pairKey = `${unit.parentEid}->${unit.identity.eid}`;
    if (!seenComposePairs.has(pairKey)) {
      seenComposePairs.add(pairKey);
      compiledEdges.push({
        id: `edge:compose:${pairKey}`,
        kind: 'compose',
        fromEid: unit.parentEid,
        toEid: unit.identity.eid,
        label: `装配 ${unit.displayName}`,
        guard: createEu3Guard(unit.guard.status, `父级组合子单元 ${unit.domainTag}`, { sourceRefs: [sourceRef] }),
      });
    }
    const mutability = unit.traits.lockGuard?.mutability;
    if ((mutability === 'LOCKED' || mutability === 'SLOT_ONLY') && !seenConstrainPairs.has(pairKey)) {
      seenConstrainPairs.add(pairKey);
      compiledEdges.push({
        id: `edge:constrain:${pairKey}`,
        kind: 'constrain',
        fromEid: unit.parentEid,
        toEid: unit.identity.eid,
        label: mutability === 'LOCKED' ? '锁区只读护栏' : '受控槽位边界',
        guard: createEu3Guard(
          'verified',
          unit.traits.lockGuard?.rationale ?? `受 EU 3.0 契约约束为 ${mutability}`,
          { sourceRefs: [`eu-kernel:archetype#${unit.domainTag}`] },
        ),
      });
    }
  }

  const rootUnit = unitMap.get(rootEid);
  if (!hasJointVerifyEdge && rootUnit) {
    for (const childEid of rootUnit.childrenEids) {
      compiledEdges.push({
        id: `edge:joint_verify:${rootEid}->${childEid}`,
        kind: 'joint_verify',
        fromEid: rootEid,
        toEid: childEid,
        label: '作品根 ↔ 骨架联合验收',
        guard: createEu3Guard(
          overallStatus,
          report.ok
            ? '联合验收 6 元槽、绝对层级、最小支撑与 5 类工程边全部通过'
            : `联合验收阻断：${report.stats.verdictLabelZh}`,
          { sourceRefs: [sourceRef] },
        ),
      });
    }
  }

  return {
    schemaVersion: EU3_PROJECTION_SCHEMA_VERSION,
    rootEid,
    units: orderedUnits,
    edges: compiledEdges,
    migrationGaps,
  };
}

/** `compileAssemblyToEu3Projection` 规范别名，与其余 9 路 `project*ToEu3` 命名体系对齐 */
export const projectAssemblyToEu3 = compileAssemblyToEu3Projection;

/* ============================================================================
 * 4. 确定性指标核算公式求值器（account 边共享纯函数）
 * ========================================================================== */

export interface EvaluateAccountOptions {
  readonly field?: string;
  readonly matchValue?: string;
  readonly statusField?: string;
  readonly toneField?: string;
}

/** Resolve the same semantic state for a computed value and its visible breakdown. */
export function accountRecordState(rec: EuSupportRecord, options: EvaluateAccountOptions = {}): string {
  for (const key of [options.field, options.toneField ?? 'tone', options.statusField ?? 'status']) {
    const val = key ? rec[key] : undefined;
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return '';
}

export function evaluateAccountFormula(
  records: readonly EuSupportRecord[],
  formula: EuAccountFormula,
  options: EvaluateAccountOptions = {},
): number {
  const getSemanticState = (rec: EuSupportRecord) => accountRecordState(rec, options);

  switch (formula) {
    case 'count':
      return options.field && options.matchValue !== undefined
        ? records.filter((rec) => String(rec[options.field!] ?? '') === options.matchValue).length
        : records.length;
    case 'sum': {
      if (!options.field) return 0;
      let total = 0;
      for (const rec of records) {
        const raw = rec[options.field];
        const num = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
        if (Number.isFinite(num)) total += num;
      }
      return Math.round(total * 100) / 100;
    }
    case 'verified_ratio': {
      if (records.length === 0) return 0;
      const target = options.matchValue ?? 'verified';
      const hit = records.filter((rec) => getSemanticState(rec) === target).length;
      return Math.round((hit / records.length) * 100);
    }
    case 'pending_count':
      return options.matchValue !== undefined
        ? records.filter((rec) => getSemanticState(rec) === options.matchValue).length
        : records.filter((rec) => {
            const s = getSemanticState(rec);
            return s === 'pending' || s === 'unknown';
          }).length;
    case 'blocked_count': {
      const target = options.matchValue ?? 'blocked';
      return records.filter((rec) => getSemanticState(rec) === target).length;
    }
  }
}
