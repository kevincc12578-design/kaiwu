import { hashCanonical } from '../hash.js';
import { makeLiteralGuard } from './internal.js';

export const EU3_PROJECTION_SCHEMA_VERSION = '3.0.0-eu3-projection' as const;

/** 永久封闭的 6 元槽位：禁止任何新模板/新领域自造 EU 槽位类型 */
export const EU3_META_SLOTS = [
  'work',
  'surface',
  'region',
  'subject',
  'content',
  'decorator',
] as const;

export type Eu3MetaSlot = (typeof EU3_META_SLOTS)[number];

export const EU3_META_SLOT_SET: ReadonlySet<string> = new Set<string>(EU3_META_SLOTS);
export const isEu3MetaSlot = makeLiteralGuard(EU3_META_SLOTS);

export const EU3_META_SLOT_LABELS: Readonly<Record<Eu3MetaSlot, string>> = Object.freeze({
  work: '作品根',
  surface: '舞台画布',
  region: '结构分区',
  subject: '核心主体',
  content: '内容单元',
  decorator: '饰件与徽标',
});

export const EU3_META_SLOT_DEFAULT_LEVEL: Readonly<Record<Eu3MetaSlot, Eu3Level>> = Object.freeze({
  work: 'L0',
  surface: 'L1',
  region: 'L2',
  subject: 'L3',
  content: 'L4',
  decorator: 'L5',
});

export const EU3_LEVELS = ['L0', 'L1', 'L2', 'L3', 'L4', 'L5'] as const;
export type Eu3Level = (typeof EU3_LEVELS)[number];
export const isEu3Level = makeLiteralGuard(EU3_LEVELS);

export function eu3LevelIndex(level: Eu3Level): number {
  return EU3_LEVELS.indexOf(level);
}

export function eu3LevelAt(depth: number): Eu3Level | null {
  return depth >= 0 && depth < EU3_LEVELS.length ? EU3_LEVELS[depth]! : null;
}

export const EU3_EDGE_KINDS = ['compose', 'constrain', 'reference', 'account', 'joint_verify'] as const;
export type Eu3EdgeKind = (typeof EU3_EDGE_KINDS)[number];
export type Eu3EdgeOperator = 'all_of' | 'one_of' | 'at_least_k';
export const isEu3EdgeKind = makeLiteralGuard(EU3_EDGE_KINDS);

/** EU 3.0 显式 7 细态证据状态（严禁混同未知、未评估、不可行与动作禁止） */
export const EU3_EPISTEMIC_STATUSES = [
  'verified',         // 已核对：在声明范围内成立
  'unknown',          // 待核/缺证：不得静默当作通过或禁止
  'not_evaluated',    // 未评估：当前检查器缺对应能力
  'conflict',         // 冲突：保留双方原文与来源
  'infeasible',       // ⊥_D：搭配本身不可行
  'action_forbidden', // ⊥_A：当前状态明确禁止某动作
  'stale',            // 已失效：依赖版本/绑定已变更
] as const;
export type Eu3EpistemicStatus = (typeof EU3_EPISTEMIC_STATUSES)[number];
export const isEu3EpistemicStatus = makeLiteralGuard(EU3_EPISTEMIC_STATUSES);

/** 面向 UI 平静护栏的 5 态视觉桶（直接对应 --kw-state-* Token） */
export const EU3_VISUAL_BUCKETS = ['verified', 'unknown', 'unevaluated', 'blocked', 'stale'] as const;
export type Eu3VisualBucket = (typeof EU3_VISUAL_BUCKETS)[number];

export interface Eu3VisualBucketMeta {
  readonly bucket: Eu3VisualBucket;
  readonly labelZh: string;
  readonly cssVar: `--kw-state-${Eu3VisualBucket}`;
  readonly severityRank: number;
}

export const EU3_VISUAL_BUCKET_META: Readonly<Record<Eu3VisualBucket, Eu3VisualBucketMeta>> = Object.freeze({
  verified: { bucket: 'verified', labelZh: '已核对', cssVar: '--kw-state-verified', severityRank: 0 },
  unevaluated: { bucket: 'unevaluated', labelZh: '未评估', cssVar: '--kw-state-unevaluated', severityRank: 1 },
  unknown: { bucket: 'unknown', labelZh: '待核实', cssVar: '--kw-state-unknown', severityRank: 2 },
  stale: { bucket: 'stale', labelZh: '已失效', cssVar: '--kw-state-stale', severityRank: 3 },
  blocked: { bucket: 'blocked', labelZh: '阻断', cssVar: '--kw-state-blocked', severityRank: 4 },
});

const EPISTEMIC_TO_BUCKET: Readonly<Record<Eu3EpistemicStatus, Eu3VisualBucket>> = Object.freeze({
  verified: 'verified',
  unknown: 'unknown',
  not_evaluated: 'unevaluated',
  conflict: 'blocked',
  infeasible: 'blocked',
  action_forbidden: 'blocked',
  stale: 'stale',
});

export function toEu3VisualBucket(status: Eu3EpistemicStatus): Eu3VisualBucket {
  return EPISTEMIC_TO_BUCKET[status];
}

export const EU3_ACTIONS = ['preview', 'draft_edit', 'commit', 'export'] as const;
export type Eu3Action = (typeof EU3_ACTIONS)[number];

export const EU3_MUTABILITIES = ['LOCKED', 'SLOT_ONLY', 'OPEN'] as const;
export type Eu3Mutability = (typeof EU3_MUTABILITIES)[number];
export const isEu3Mutability = makeLiteralGuard(EU3_MUTABILITIES);

/** 开物 v3.7 官方冻结三皮肤 × 明暗双模（单一事实源标识，供内核、主题引擎与组件库共用） */
export const KAIWU_FROZEN_SKINS = ['kaiwu-paper', 'linear-obsidian', 'daylight-ink'] as const;
export type KaiwuFrozenSkinId = (typeof KAIWU_FROZEN_SKINS)[number];
export const isKaiwuFrozenSkinId = makeLiteralGuard(KAIWU_FROZEN_SKINS);

export const KAIWU_FROZEN_THEMES = ['light', 'dark'] as const;
export type KaiwuFrozenThemeMode = (typeof KAIWU_FROZEN_THEMES)[number];
export const isKaiwuFrozenThemeMode = makeLiteralGuard(KAIWU_FROZEN_THEMES);

export type Eu3MissingKind = 'H_cut' | 'H_bind' | 'missing_evidence' | 'capability_gap';

/** EU 3.0 四维身份：(eid, rid, chash, oid) */
export interface Eu3Identity {
  readonly eid: string;   // 持续身份（跨修订追踪同一概念对象）
  readonly rid: string;   // 修订号（如 "r12" 或 revision string）
  readonly chash: string; // 规范内容摘要（sha256:...）
  readonly oid: string;   // 出现位置（如 boardId/layerId 或 nodeId）
}

export interface Eu3EpistemicGuard {
  readonly status: Eu3EpistemicStatus;
  readonly reason: string;
  readonly allowedActions: readonly Eu3Action[];
  readonly blockedActions: readonly Eu3Action[];
  readonly sourceRefs: readonly string[];
  readonly missingKind?: Eu3MissingKind;
}

export interface Eu3GuardOverrides {
  readonly allowedActions?: readonly Eu3Action[];
  readonly blockedActions?: readonly Eu3Action[];
  readonly sourceRefs?: readonly string[];
  readonly missingKind?: Eu3MissingKind;
}

const DEFAULT_ACTION_POLICY: Readonly<
  Record<Eu3EpistemicStatus, { readonly allowed: readonly Eu3Action[]; readonly blocked: readonly Eu3Action[] }>
> = Object.freeze({
  verified: { allowed: ['preview', 'draft_edit', 'commit', 'export'], blocked: [] },
  unknown: { allowed: ['preview', 'draft_edit'], blocked: ['commit', 'export'] },
  not_evaluated: { allowed: ['preview', 'draft_edit'], blocked: ['commit', 'export'] },
  conflict: { allowed: ['preview', 'draft_edit'], blocked: ['commit', 'export'] },
  infeasible: { allowed: ['preview'], blocked: ['draft_edit', 'commit', 'export'] },
  action_forbidden: { allowed: ['preview'], blocked: ['draft_edit', 'commit', 'export'] },
  stale: { allowed: ['preview', 'draft_edit'], blocked: ['commit', 'export'] },
});

export function createEu3Guard(
  status: Eu3EpistemicStatus,
  reason: string,
  overrides: Eu3GuardOverrides = {},
): Eu3EpistemicGuard {
  const defaults = DEFAULT_ACTION_POLICY[status];
  const allowedActions = overrides.allowedActions ? [...new Set(overrides.allowedActions)] : [...defaults.allowed];
  const rawBlocked = overrides.blockedActions ? [...new Set(overrides.blockedActions)] : defaults.blocked;
  const blockedActions = rawBlocked.filter((action) => !allowedActions.includes(action));
  const sourceRefs = overrides.sourceRefs ? [...new Set(overrides.sourceRefs)] : [];
  const missingKind =
    overrides.missingKind ??
    (status === 'unknown' ? 'missing_evidence' : status === 'not_evaluated' ? 'capability_gap' : undefined);
  return {
    status,
    reason,
    allowedActions,
    blockedActions,
    sourceRefs,
    ...(missingKind !== undefined ? { missingKind } : {}),
  };
}

export function createEu3Identity(eid: string, rid: string, oid: string, canonicalPayload: unknown): Eu3Identity {
  return { eid, rid, chash: hashCanonical(canonicalPayload), oid };
}

/** 8 组正交特征（Traits），驱动检视器动态卡片与校验器 */
export const EU3_TRAIT_KEYS = [
  'geometry',
  'typography',
  'appearance',
  'lockGuard',
  'provenance',
  'motionRig',
  'variantLink',
  'interactionFsm',
] as const;
export type Eu3TraitKey = (typeof EU3_TRAIT_KEYS)[number];

export interface Eu3GeometryTrait {
  readonly coordinateSpace: 'normalized' | 'px' | 'mm' | 'ccs' | 'viewport' | 'grid';
  readonly x?: number;
  readonly y?: number;
  readonly width?: number;
  readonly height?: number;
  readonly rotationDeg?: number;
  readonly scaleX?: number;
  readonly scaleY?: number;
  readonly matrix?: readonly [number, number, number, number, number, number];
  readonly bboxPx?: readonly [number, number, number, number];
  readonly safeInset?: readonly [number, number, number, number];
  readonly bleedInset?: readonly [number, number, number, number];
  readonly pivot?: readonly [number, number] | readonly [number, number, number];
  readonly zIndex?: number;
  readonly visible?: boolean;
  readonly dpi?: number;
  readonly aspect?: string;
  readonly responsiveBreakpoints?: readonly number[];
}

export interface Eu3TypographyTrait {
  readonly textPreview?: string;
  readonly fontFamily?: string;
  readonly fontWeight?: number | string;
  readonly fontSize?: number | string;
  readonly lineHeight?: number;
  readonly trackingEm?: number;
  readonly align?: 'left' | 'center' | 'right' | 'justify';
  readonly uppercase?: boolean;
  readonly writingMode?: 'horizontal' | 'vertical' | 'path';
  readonly fontHash?: string;
  readonly tokenRefs?: readonly string[];
  readonly numericTabular?: boolean;
}

export interface Eu3AppearanceTrait {
  readonly palette?: Readonly<Record<string, string>>;
  readonly polarity?: 'dark' | 'vivid' | 'inverted' | 'light';
  readonly opacity?: number;
  readonly blendMode?: string;
  readonly inkRole?: string;
  readonly customHex?: string;
  readonly outline?: {
    readonly enabled: boolean;
    readonly color: string;
    readonly strokeWidth: number;
    readonly glowBlur?: number;
  };
  readonly styleDnaId?: string;
  readonly styleRecipeId?: string;
  readonly paperPreset?: string;
  readonly tokenRefs?: readonly string[];
  readonly skinAware?: boolean;
  readonly dualTheme?: boolean;
}

export interface Eu3LockGuardTrait {
  readonly mutability: Eu3Mutability;
  readonly rationale?: string;
  readonly protectedSubject?: boolean;
  readonly protectedBaseline?: boolean;
  readonly canExplicitUnlock?: boolean;
  readonly maxAllowedSwingScale?: number;
  readonly safeEnvelopeDeg?: {
    readonly yawMaxDeg?: number;
    readonly pitchUpMaxDeg?: number;
    readonly pitchDownMaxDeg?: number;
  };
  readonly backingStatus?: 'VERIFIED_CLEAN' | 'INPAINTED_CLEAN' | 'NEEDS_INPAINT';
  readonly holeRisk?: boolean;
}

export interface Eu3ProvenanceTrait {
  readonly identity: Eu3Identity;
  readonly origin: 'observed' | 'inferred' | 'hypothesis' | 'generated' | 'unknown';
  readonly assetIds?: readonly string[];
  readonly sourceRefs: readonly string[];
  readonly findingRefs?: readonly string[];
  readonly incidentRuleRefs?: readonly string[];
  readonly styleDnaSha256?: string;
  readonly generatorMode?: string;
  readonly promptHint?: string;
  readonly epistemicStatus: Eu3EpistemicStatus;
}

export interface Eu3MotionRigTrait {
  readonly kind: 'timeline' | 'live2d' | 'scene_motion' | 'headrig' | 'layered_wallpaper' | 'spring_physics';
  readonly durationSec?: number;
  readonly fps?: number;
  readonly loop?: boolean;
  readonly trackCount?: number;
  readonly parallaxDepth?: number;
  readonly pinKind?: 'fixed' | 'sway';
  readonly motionBindingKind?: string;
  readonly maxAngleDeg?: number;
  readonly stiffness?: number;
  readonly damping?: number;
  readonly expressionPreset?: string;
  readonly maskChannels?: readonly ('wind' | 'ripple' | 'breath' | 'glow')[];
  readonly partBindings?: Readonly<Record<string, string>>;
}

export interface Eu3VariantLinkTrait {
  readonly channelSpec?: string;
  readonly aspect?: string;
  readonly linkState: 'linked' | 'detached' | 'conflict' | 'standalone';
  readonly primaryTargetEid?: string;
  readonly dualState?: 'sweet' | 'intense' | 'light' | 'dark';
  readonly supportsDualTheme?: boolean;
  readonly supportsMultiPalette?: boolean;
  readonly supportsMultiSkin?: boolean;
  readonly supportsLayoutFlip?: boolean;
  readonly activeSkin?: KaiwuFrozenSkinId;
  readonly studioMode?: string;
}

export interface Eu3InteractionFsmTrait {
  readonly initialState?: string;
  readonly states?: readonly string[];
  readonly transitionCount?: number;
  readonly causalEdgeRefs?: readonly string[];
  readonly componentRef?: {
    readonly registryId: string;
    readonly versionRange: string;
    readonly variant: string;
  };
  readonly spatialTier?: '2D' | 'CSS_3D' | 'DOM_SYNCED_3D' | 'SCROLL_STAGE_3D';
  readonly renderBudgetTier?: 'shader_single_pass' | 'instanced_mesh';
  readonly maxDrawCalls?: number;
  readonly maxTriangles?: number;
  readonly keyboardAccessible?: boolean;
  readonly focusReturnOnClose?: boolean;
}

export interface Eu3TraitMap {
  readonly geometry: Eu3GeometryTrait;
  readonly typography: Eu3TypographyTrait;
  readonly appearance: Eu3AppearanceTrait;
  readonly lockGuard: Eu3LockGuardTrait;
  readonly provenance: Eu3ProvenanceTrait;
  readonly motionRig: Eu3MotionRigTrait;
  readonly variantLink: Eu3VariantLinkTrait;
  readonly interactionFsm: Eu3InteractionFsmTrait;
}

export const EU3_DOMAIN_SOURCES = [
  'v36_contract',
  'v37_graphic',
  'editorial_v1',
  'editorial_v2',
  'scene_motion',
  'headrig',
  'layered_wallpaper',
  'swiss_overprint',
  'workbench_shell',
  'eu3_assembly',
] as const;
export type Eu3DomainSource = (typeof EU3_DOMAIN_SOURCES)[number];

export interface Eu3Unit {
  readonly identity: Eu3Identity;
  readonly displayName: string; // 严禁裸 eu_L* 标识符
  readonly metaSlot: Eu3MetaSlot;
  readonly level: Eu3Level; // 保留绝对参照，严禁只存相对层差 gap
  readonly parentEid: string | null;
  readonly childrenEids: readonly string[];
  readonly domainSource: Eu3DomainSource;
  readonly domainTag: string; // 保留原领域细类（如 "astrolabe-dial" / "hair_left"）
  readonly guard: Eu3EpistemicGuard;
  readonly traits: Partial<Eu3TraitMap>;
}

export interface Eu3Edge {
  readonly id: string;
  readonly kind: Eu3EdgeKind;
  readonly fromEid: string;
  readonly toEid: string;
  readonly label: string;
  readonly operator?: Eu3EdgeOperator;
  readonly guard: Eu3EpistemicGuard;
}

export interface Eu3MigrationGap {
  readonly eid: string;
  readonly field: string;
  readonly status: 'unknown' | 'not_evaluated';
  readonly detail: string;
}

export interface Eu3Projection {
  readonly schemaVersion: typeof EU3_PROJECTION_SCHEMA_VERSION;
  readonly rootEid: string;
  readonly units: readonly Eu3Unit[];
  readonly edges: readonly Eu3Edge[];
  /** EU 3.0 迁移诚实性记录：列出旧类映射时的分裂缺口与未对齐项 */
  readonly migrationGaps: readonly Eu3MigrationGap[];
}

export interface Eu3ValidationIssue {
  readonly code:
    | 'INVALID_SCHEMA_VERSION'
    | 'INVALID_META_SLOT'
    | 'INVALID_LEVEL'
    | 'INVALID_IDENTITY'
    | 'DUPLICATE_EID'
    | 'MISSING_ROOT'
    | 'ROOT_LEVEL_INVALID'
    | 'ROOT_HAS_PARENT'
    | 'MISSING_PARENT'
    | 'PARENT_CHILD_MISMATCH'
    | 'LEVEL_HIERARCHY_VIOLATION'
    | 'DEPTH_OVERFLOW'
    | 'CYCLE_DETECTED'
    | 'UNREACHABLE_UNIT'
    | 'RAW_EU_DISPLAY_NAME'
    | 'EMPTY_DISPLAY_NAME'
    | 'INVALID_EDGE_KIND'
    | 'DANGLING_EDGE_ENDPOINT'
    | 'INVALID_EPISTEMIC_STATUS'
    | 'CONFLICTING_GUARD_ACTIONS'
    | 'DISHONEST_VERIFIED_WITH_GAP';
  readonly eid?: string;
  readonly edgeId?: string;
  readonly message: string;
}

export interface Eu3ValidationResult {
  readonly ok: boolean;
  readonly issues: readonly Eu3ValidationIssue[];
}

export interface Eu3EpistemicSummary {
  readonly totalUnits: number;
  readonly counts: Readonly<Record<Eu3VisualBucket, number>>;
  readonly statusCounts: Readonly<Record<Eu3EpistemicStatus, number>>;
  readonly overallBucket: Eu3VisualBucket;
  readonly migrationGapCount: number;
  readonly lockedUnitCount: number;
}
