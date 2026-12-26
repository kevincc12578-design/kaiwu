import {
  EUContractGraphSchema,
  type AtomEntry,
  type AtomRegistry,
  type CausalEdge,
  type CausalEdgeType,
  type EUContractGraph,
  type EUContractNode,
  type ReplayPlan,
  type ReplayPlanStep,
} from '../contract.js';
import type { EpistemicState, EpistemicValidation } from '../epistemic.js';
import { hashCanonical } from '../hash.js';
import type { ContentBrief, FlagshipSemantics } from '../semantics.js';
import {
  EU_ARCHETYPE_CATALOG,
  EU_ARCHETYPE_IDS,
  isEuArchetypeId,
  type EuArchetypeId,
} from './archetypes.js';
import {
  assemblyToneToEpistemic,
  isEuAssemblyTone,
  type EuAssemblyDocument,
  type EuAssemblyEdgeSpec,
  type EuAssemblyUnitSpec,
} from './assembly-schema.js';
import { COMPONENT_REGISTRY_ID, pushMapItem, sanitizeEuDisplayName } from './internal.js';
import {
  compileAssemblyToEu3Projection,
  verifyEuAssembly,
  type EuAssemblyVerificationReport,
} from './joint-verifier.js';
import {
  eu3LevelAt,
  isEu3Mutability,
  isKaiwuFrozenSkinId,
  isKaiwuFrozenThemeMode,
  type Eu3EpistemicStatus,
  type Eu3Level,
  type Eu3Mutability,
  type Eu3Projection,
} from './types.js';

/**
 * 开物 EU-First 装配单 ↔ 原版 `EUContractGraph` 确定性桥接器
 * 将合法 `EuAssemblyDocument` 无损编译为标准 v3.6 `EUContractGraph`。
 */

export const EU_ASSEMBLY_RENDERER_REGISTRY_ID = '@kaiwu/eu-assembly-renderer' as const;

/** 16 枚标准 EU 原型 → 29 类标准语义 nodeKind 映射表（0 禁止旧类） */
export const EU_ARCHETYPE_TO_NODE_KIND: Readonly<Record<EuArchetypeId, string>> = Object.freeze({
  'eu.work.app': 'workspace.shell',
  'eu.surface.shell': 'workbench.stage',
  'eu.region.nav': 'chrome.nav',
  'eu.region.header': 'chrome.topbar',
  'eu.region.filter': 'chrome.search',
  'eu.region.section': 'workbench.report_panel',
  'eu.region.detail': 'overlay.drawer',
  'eu.subject.metrics': 'workbench.kpi_strip',
  'eu.subject.table': 'workbench.feed_list',
  'eu.subject.board': 'workbench.timeline_board',
  'eu.content.tabs': 'chrome.action',
  'eu.content.form': 'workbench.inspector_panel',
  'eu.decorator.modal': 'overlay.dialog',
  'eu.decorator.badge': 'feedback.status_bar',
  'eu.decorator.empty': 'workbench.report_panel',
  'eu.decorator.toast': 'feedback.toast',
});

/** 16 枚标准 EU 原型 → 原版注册表合法组件 ID（由原型目录与组件注册表单一事实源派生） */
export const EU_ARCHETYPE_TO_REGISTRY_ID: Readonly<Record<EuArchetypeId, string>> = Object.freeze(
  Object.fromEntries(
    EU_ARCHETYPE_IDS.map((id) => [id, COMPONENT_REGISTRY_ID[EU_ARCHETYPE_CATALOG[id].componentName]]),
  ) as Record<EuArchetypeId, string>,
);

const MAX_CHILDREN_PER_NODE = 7;

export interface CompileAssemblyToContractOptions {
  readonly strictVerify?: boolean;
  readonly skinOverride?: EuAssemblyDocument['skin'];
  readonly themeOverride?: EuAssemblyDocument['theme'];
}

export interface EuAssemblyCompiledBundle {
  readonly report: EuAssemblyVerificationReport;
  readonly projection: Eu3Projection;
  readonly contract: EUContractGraph;
}

function normalizeProjectId(rawId: string): string {
  const cleaned = rawId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  let candidate = !cleaned || !/^[a-z0-9]/.test(cleaned) ? `eu-${cleaned || 'assembly'}` : cleaned;
  if (candidate.length < 2) candidate = `${candidate}-eu`;
  return candidate.slice(0, 64);
}

const EPISTEMIC_VALIDATION_MAP: Readonly<Record<Eu3EpistemicStatus, EpistemicValidation>> = Object.freeze({
  verified: 'verified',
  unknown: 'pending',
  stale: 'pending',
  not_evaluated: 'unknown',
  conflict: 'falsified',
  infeasible: 'falsified',
  action_forbidden: 'falsified',
});

function makeEpistemicState(
  validation: EpistemicValidation,
  sourceRefs: string[],
  parentRefs: string[],
  revision: string,
): EpistemicState {
  return {
    origin: 'observed',
    validation,
    lineage: {
      sourceRefs,
      parentRefs,
      operatorRef: 'compileAssemblyToContractGraph@3.7.0',
      ruleRevRefs: ['eu3-assembly-v3.0.0'],
      baseSnapshotRev: revision,
    },
  };
}

const DENSITY_BY_ARCHETYPE: Partial<Record<EuArchetypeId, ContentBrief['density']>> = {
  'eu.subject.table': 'dense_data',
  'eu.subject.board': 'dense_data',
  'eu.subject.metrics': 'dense_data',
  'eu.work.app': 'hero',
  'eu.surface.shell': 'hero',
  'eu.decorator.toast': 'ambient',
  'eu.decorator.badge': 'ambient',
};

const PRIORITY_BY_ARCHETYPE: Partial<Record<EuArchetypeId, ContentBrief['visualPriority']>> = {
  'eu.subject.table': 'focal',
  'eu.subject.board': 'focal',
  'eu.subject.metrics': 'focal',
  'eu.work.app': 'primary',
  'eu.surface.shell': 'primary',
  'eu.region.header': 'primary',
  'eu.region.section': 'primary',
  'eu.region.nav': 'chrome',
  'eu.region.filter': 'chrome',
  'eu.decorator.badge': 'chrome',
  'eu.decorator.toast': 'chrome',
};

const CONDITIONAL_NON_INITIAL_ARCHETYPES: ReadonlySet<EuArchetypeId> = new Set([
  'eu.decorator.empty',
  'eu.decorator.toast',
]);

const NON_CAUSAL_SHARE_KINDS: ReadonlySet<string> = new Set([
  'reference',
  'account',
  'constrain',
  'joint_verify',
]);

function singleStepPlan(edgeType: CausalEdgeType, step: ReplayPlanStep): {
  readonly edgeType: CausalEdgeType;
  readonly replayPlan: ReplayPlan;
} {
  return { edgeType, replayPlan: { steps: [step] } };
}

function mapEdgeToCausalTypeAndReplay(
  edge: EuAssemblyEdgeSpec,
  doc: EuAssemblyDocument,
  unitByEid: ReadonlyMap<string, EuAssemblyUnitSpec>,
): { readonly edgeType: CausalEdgeType; readonly replayPlan?: ReplayPlan } | null {
  const fromUnit = unitByEid.get(edge.fromEid);
  const toUnit = unitByEid.get(edge.toEid);

  switch (edge.binding?.type) {
    case 'filter_target':
      return singleStepPlan('FILTERS_VIEW', {
        selector: 'input >> nth=0',
        action: 'input',
        inputValue: '__kaiwu_probe_filter__',
        ...(toUnit?.archetypeId === 'eu.subject.table' ? { expectTextDelta: true } : {}),
      });
    case 'tab_filter': {
      const tabs = doc.support?.tabs;
      const inactiveIdx = tabs
        ? tabs.options.findIndex((opt) => opt.value !== tabs.defaultValue && !opt.disabled)
        : -1;
      return singleStepPlan('FILTERS_VIEW', {
        selector: `[role="tab"] >> nth=${inactiveIdx >= 0 ? inactiveIdx : 0}`,
        action: 'click',
        expectAttr: 'aria-selected',
        expectAttrValue: 'true',
      });
    }
    case 'row_opens_drawer':
      return singleStepPlan('TRIGGERS_STATE', {
        selector: fromUnit?.archetypeId === 'eu.subject.board' ? '.kwb-board-card >> nth=0' : 'tbody tr >> nth=0',
        action: 'click',
      });
    case 'header_opens_modal': {
      const variant = fromUnit?.config?.primaryActionVariant;
      const selector =
        variant === 'danger'
          ? 'button.kwb-btn--danger >> nth=0'
          : variant === 'secondary'
            ? '.kwb-page-actions button >> nth=-1'
            : 'button.kwb-btn--primary >> nth=0';
      return singleStepPlan('TRIGGERS_STATE', { selector, action: 'click' });
    }
    case 'modal_appends_record':
    case 'metric_accounts_records':
    case 'lock_protects_record':
      return { edgeType: 'SHARES_TOKEN' };
    default:
      return NON_CAUSAL_SHARE_KINDS.has(edge.kind) ? { edgeType: 'SHARES_TOKEN' } : null;
  }
}

interface TreeDraftNode {
  readonly id: string;
  readonly name: string;
  parentId: string | null;
  childrenIds: string[];
  level: Eu3Level;
  readonly archetypeId: EuArchetypeId | null;
  readonly unit: EuAssemblyUnitSpec | null;
  readonly isSyntheticGroup: boolean;
}

function computeSubtreeHeight(
  id: string,
  draftMap: ReadonlyMap<string, TreeDraftNode>,
  seen = new Set<string>(),
): number {
  if (seen.has(id)) return 0;
  seen.add(id);
  const node = draftMap.get(id);
  if (!node || node.childrenIds.length === 0) return 0;
  return Math.max(...node.childrenIds.map((childId) => 1 + computeSubtreeHeight(childId, draftMap, seen)));
}

/**
 * 保障 `EUContractGraphSchema` 硬约束：单节点 `childrenIds.length <= 7` 且严格 `L0..L5`。
 */
function enforceMaxChildrenAndLevels(rootId: string, draftMap: Map<string, TreeDraftNode>): void {
  const recomputeLevels = (id: string, depth: number, visited: Set<string>) => {
    if (visited.has(id)) return;
    visited.add(id);
    const node = draftMap.get(id);
    if (!node) return;
    node.level = eu3LevelAt(Math.min(depth, 5)) ?? 'L5';
    for (const childId of node.childrenIds) recomputeLevels(childId, depth + 1, visited);
  };

  const splitIfWide = (id: string, depth: number, visited: Set<string>) => {
    if (visited.has(id)) return;
    visited.add(id);
    const node = draftMap.get(id);
    if (!node) return;

    while (node.childrenIds.length > MAX_CHILDREN_PER_NODE) {
      if (depth > 3) {
        for (const removedId of node.childrenIds.slice(MAX_CHILDREN_PER_NODE)) draftMap.delete(removedId);
        node.childrenIds = node.childrenIds.slice(0, MAX_CHILDREN_PER_NODE);
        break;
      }

      const nextChildren: string[] = [];
      let bucketIdx = 1;
      for (let i = 0; i < node.childrenIds.length; i += 6) {
        const bucket = node.childrenIds.slice(i, i + 6);
        const maxBucketHeight = Math.max(0, ...bucket.map((cid) => computeSubtreeHeight(cid, draftMap)));
        if (depth + 2 + maxBucketHeight > 5) {
          for (const cid of bucket) {
            if (nextChildren.length < MAX_CHILDREN_PER_NODE) nextChildren.push(cid);
            else draftMap.delete(cid);
          }
          continue;
        }
        const groupId = `${id}:group:${bucketIdx}`;
        bucketIdx += 1;
        draftMap.set(groupId, {
          id: groupId,
          name: `${node.name} · 逻辑分组 ${bucketIdx - 1}`,
          parentId: id,
          childrenIds: [...bucket],
          level: eu3LevelAt(depth + 1) ?? 'L5',
          archetypeId: null,
          unit: null,
          isSyntheticGroup: true,
        });
        for (const cid of bucket) {
          const child = draftMap.get(cid);
          if (child) child.parentId = groupId;
        }
        nextChildren.push(groupId);
      }

      node.childrenIds = nextChildren;
      if (node.childrenIds.length <= MAX_CHILDREN_PER_NODE) break;
    }

    for (const childId of node.childrenIds) splitIfWide(childId, depth + 1, visited);
  };

  splitIfWide(rootId, 0, new Set());
  recomputeLevels(rootId, 0, new Set());
}

/**
 * 将 `EuAssemblyDocument` 编译为原版 `EUContractGraph`（v3.6.0）。
 */
export function compileAssemblyToContractGraph(
  doc: EuAssemblyDocument,
  options: CompileAssemblyToContractOptions = {},
): EUContractGraph {
  const report = verifyEuAssembly(doc);
  if (options.strictVerify && !report.ok) {
    throw new Error(
      `EU 装配单 "${doc.assemblyId}" 联合验收未通过（${report.stats.verdictLabelZh}）：${report.summary}`,
    );
  }

  const projectId = normalizeProjectId(doc.assemblyId || 'eu-assembly');
  const revision = doc.revision?.trim() || 'r1';
  const skin = options.skinOverride ?? (isKaiwuFrozenSkinId(doc.skin) ? doc.skin : 'kaiwu-paper');
  const theme = options.themeOverride ?? (isKaiwuFrozenThemeMode(doc.theme) ? doc.theme : 'light');
  const sourceRef = `eu-assembly:${projectId}@${revision}`;

  const rootUnit =
    doc.units.find((u) => u.parentEid === null && u.level === 'L0') ??
    doc.units.find((u) => u.parentEid === null) ??
    doc.units[0];
  if (!rootUnit) {
    throw new Error(`EU 装配单 "${doc.assemblyId}" 至少需要一个 L0 根节点。`);
  }

  const rootId = rootUnit.eid;
  const draftMap = new Map<string, TreeDraftNode>();
  for (const unit of doc.units) {
    if (draftMap.has(unit.eid)) continue;
    const archetypeId = isEuArchetypeId(unit.archetypeId) ? unit.archetypeId : null;
    const fallbackName = archetypeId ? EU_ARCHETYPE_CATALOG[archetypeId].displayName : '装配业务单元';
    draftMap.set(unit.eid, {
      id: unit.eid,
      name: sanitizeEuDisplayName(unit.label, fallbackName),
      parentId: unit.eid === rootId ? null : unit.parentEid,
      childrenIds: [],
      level: unit.level,
      archetypeId,
      unit,
      isSyntheticGroup: false,
    });
  }

  for (const node of draftMap.values()) {
    if (node.id === rootId) continue;
    if (!node.parentId || node.parentId === node.id || !draftMap.has(node.parentId)) {
      node.parentId = rootId;
    }
    const parent = draftMap.get(node.parentId);
    if (parent && !parent.childrenIds.includes(node.id)) {
      parent.childrenIds.push(node.id);
    }
  }

  enforceMaxChildrenAndLevels(rootId, draftMap);

  const orderedDrafts: TreeDraftNode[] = [];
  const visited = new Set<string>();
  const collectPreorder = (id: string) => {
    if (visited.has(id)) return;
    const node = draftMap.get(id);
    if (!node) return;
    visited.add(id);
    orderedDrafts.push(node);
    for (const childId of node.childrenIds) collectPreorder(childId);
  };
  collectPreorder(rootId);

  const reachableIds = new Set(orderedDrafts.map((d) => d.id));
  const shellId = orderedDrafts.find((d) => d.archetypeId === 'eu.surface.shell')?.id;

  const nodeAtomRefs = new Map<string, string[]>();
  const baseAtomEpistemic = makeEpistemicState(
    report.ok ? 'verified' : 'falsified',
    [sourceRef],
    [rootId],
    revision,
  );
  const defineAtom = (
    atomId: string,
    name: string,
    cssVar: string | null,
    value: AtomEntry['value'],
    targets: readonly string[],
    unit: string | null = null,
  ): AtomEntry => {
    const usedBy = [...new Set(targets.filter((id) => reachableIds.has(id)))];
    for (const euId of usedBy) pushMapItem(nodeAtomRefs, euId, atomId);
    return {
      atomId,
      name,
      cssVar,
      value,
      unit,
      usedBy: usedBy.length > 0 ? usedBy : [rootId],
      epistemic: baseAtomEpistemic,
    };
  };

  const skinTargets = shellId ? [rootId, shellId] : [rootId];
  const atoms: AtomRegistry = {
    surface: {
      'atom.surface.skin': defineAtom('atom.surface.skin', '冻结官方皮肤标识', '--kw-bg', skin, skinTargets),
      'atom.surface.theme': defineAtom('atom.surface.theme', '明暗主题极性', '--kw-surface', theme, skinTargets),
    },
    typography: {
      'atom.typography.font_sans': defineAtom('atom.typography.font_sans', '冻结基线正文字族', '--kw-font-sans', 'var(--kw-font-sans)', [rootId]),
    },
    layout: {
      'atom.layout.topbar_height': defineAtom('atom.layout.topbar_height', 'L1 骨架顶栏冻结高度', '--kw-topbar-h', 48, [shellId ?? rootId], 'px'),
    },
    motion: {},
    spatial3d: {},
    narrative: {
      'atom.narrative.title': defineAtom('atom.narrative.title', '作品主标题', null, doc.title.trim() || projectId, [rootId]),
      'atom.narrative.domain': defineAtom('atom.narrative.domain', '业务领域标识', null, doc.domainTag.trim() || 'eu3.app', [rootId]),
    },
    evidence: {
      'atom.evidence.assembly_verify': {
        atomId: 'atom.evidence.assembly_verify',
        sourceRef,
        kind: 'ast_static',
        digest: hashCanonical({
          assemblyId: doc.assemblyId,
          revision,
          verdict: report.verdict,
          unitCount: doc.units.length,
          edgeCount: doc.edges.length,
        }),
        usedBy: orderedDrafts.map((d) => d.id),
      },
    },
  };

  const usedTemplateSlots = new Set<string>();
  const slotComposition: FlagshipSemantics['slotComposition'] = [];
  const contractNodes: EUContractNode[] = orderedDrafts.map((draft) => {
    const { unit, archetypeId } = draft;
    const archetype = archetypeId ? EU_ARCHETYPE_CATALOG[archetypeId] : null;
    const nodeKind = archetypeId ? EU_ARCHETYPE_TO_NODE_KIND[archetypeId] : 'workbench.report_panel';
    const mutable: Eu3Mutability =
      unit && isEu3Mutability(unit.mutability) ? unit.mutability : (archetype?.defaultMutability ?? 'OPEN');
    const rendered =
      !draft.isSyntheticGroup && (archetypeId === null || !CONDITIONAL_NON_INITIAL_ARCHETYPES.has(archetypeId));

    const unitStatus: Eu3EpistemicStatus =
      unit?.evidenceState && isEuAssemblyTone(unit.evidenceState)
        ? assemblyToneToEpistemic(unit.evidenceState)
        : report.ok
          ? 'verified'
          : 'infeasible';

    const trimmedRationale = unit?.lockRationale?.trim();
    const lockRationale =
      mutable === 'LOCKED'
        ? trimmedRationale && trimmedRationale.length >= 4
          ? trimmedRationale
          : `受开物 EU 3.0 基线锁区护栏保护（${archetypeId ?? 'synthetic'}）`
        : undefined;

    const contentBrief: ContentBrief = {
      intent: archetype ? `${draft.name}：${archetype.rolePromise}` : `${draft.name} 承载聚合子单元集合`,
      domainEntities: [doc.domainTag, ...(unit?.supportKey ? [unit.supportKey] : [])],
      density: (archetypeId && DENSITY_BY_ARCHETYPE[archetypeId]) ?? 'editorial',
      visualPriority: (archetypeId && PRIORITY_BY_ARCHETYPE[archetypeId]) ?? 'secondary',
      ...(unit?.supportKey ? { dataBindingKey: `support.${unit.supportKey}` } : {}),
      ...(lockRationale ? { lockRationale } : {}),
    };

    const registryId = archetypeId ? EU_ARCHETYPE_TO_REGISTRY_ID[archetypeId] : undefined;
    const isRoot = draft.id === rootId;
    const paramOverrides: Record<string, string | number | boolean> = {
      ...(isRoot || archetypeId === 'eu.surface.shell'
        ? { assemblyId: doc.assemblyId, skin, theme, domainTag: doc.domainTag, rendererMode: 'eu3-assembly' }
        : {}),
      ...(unit?.config ?? {}),
    };

    const componentRef =
      rendered && registryId
        ? { registryId, versionRange: '^3.7.0', variant: skin, paramOverrides }
        : undefined;

    if (rendered && !isRoot && registryId) {
      slotComposition.push({
        slotEuId: draft.id,
        primitiveId: registryId,
        role: archetype?.displayName ?? draft.name,
      });
    }

    const candidateSlot = rendered ? (unit?.supportKey ?? (isRoot ? 'work' : null)) : null;
    let templateSlot: string | null = null;
    if (candidateSlot !== null && !usedTemplateSlots.has(candidateSlot)) {
      usedTemplateSlots.add(candidateSlot);
      templateSlot = candidateSlot;
    }

    return {
      id: draft.id,
      name: draft.name,
      level: draft.level,
      parentId: draft.parentId,
      childrenIds: [...draft.childrenIds],
      nodeKind,
      role: archetype?.metaSlot ?? 'region',
      templateSlot,
      rendered,
      mutable,
      atomRefs: nodeAtomRefs.get(draft.id) ?? [],
      epistemic: makeEpistemicState(
        EPISTEMIC_VALIDATION_MAP[unitStatus],
        [`${sourceRef}#${draft.id}`],
        draft.parentId ? [draft.parentId] : [],
        revision,
      ),
      ...(componentRef ? { componentRef } : {}),
      assertions: [],
      contentBrief,
    };
  });

  const unitByEid = new Map<string, EuAssemblyUnitSpec>(doc.units.map((u) => [u.eid, u]));
  const causalEdges: CausalEdge[] = [];
  const seenEdgeIds = new Set<string>();
  for (const edge of doc.edges) {
    if (!reachableIds.has(edge.fromEid) || !reachableIds.has(edge.toEid)) continue;
    const mapped = mapEdgeToCausalTypeAndReplay(edge, doc, unitByEid);
    if (!mapped) continue;
    const edgeId = seenEdgeIds.has(edge.id) ? `${edge.id}#${causalEdges.length}` : edge.id;
    seenEdgeIds.add(edgeId);
    causalEdges.push({
      edgeId,
      edgeType: mapped.edgeType,
      sourceEuId: edge.fromEid,
      targetEuId: edge.toEid,
      label: edge.label.trim() || edge.id,
      evidenceRef: 'atom.evidence.assembly_verify',
      ...(mapped.replayPlan ? { replayPlan: mapped.replayPlan } : {}),
    });
  }

  const trimmedDomain = doc.domainTag.trim();
  const flagshipSemantics: FlagshipSemantics = {
    domain: trimmedDomain.length >= 2 ? trimmedDomain : 'eu3-app',
    audience: `${trimmedDomain || '业务'}运营与验收工程师`,
    narrativeArc: [
      `L0 作品根（${doc.title.trim() || projectId}）冻结皮肤与联合验收边界`,
      'L1–L3 骨架与核心数据主体确定性投影并执行 ⊥_D / ⊥_A 护栏',
      'L4–L5 交互表单、弹窗与实时核算指标闭环证伪',
    ],
    artDirectionThesis: `基于开物 v3.7 EU-First 声明式装配内核与官方冻结皮肤（${skin}/${theme}）零漂移投影。`,
    contentQualityBar: {
      minInteractiveFlows: Math.max(1, causalEdges.filter((e) => Boolean(e.replayPlan)).length),
      minDistinctStates: 5,
      supportsMultiPalette: true,
      supportsDualTheme: true,
      supportsLayoutFlip: false,
    },
    slotComposition,
  };

  return EUContractGraphSchema.parse({
    schemaVersion: '3.6.0',
    projectId,
    revision,
    title: doc.title.trim() || projectId,
    activeDomains: ['uiux', 'web', 'visual'],
    primaryBranch: 'APP_WORKBENCH',
    recipeId: 'pro-workbench',
    rootId,
    nodes: contractNodes,
    edges: causalEdges,
    atoms,
    opaqueArtifactRefs: [],
    unresolvedRegions: [],
    assumptions: [],
    flagshipSemantics,
  });
}

/** 一次调用同步产出联合验收报告、标准 Eu3Projection 与等价 EUContractGraph */
export function compileAssemblyToContractAndProjection(
  doc: EuAssemblyDocument,
  options: CompileAssemblyToContractOptions = {},
): EuAssemblyCompiledBundle {
  return {
    report: verifyEuAssembly(doc),
    projection: compileAssemblyToEu3Projection(doc),
    contract: compileAssemblyToContractGraph(doc, options),
  };
}
