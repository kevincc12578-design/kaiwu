import type { EUContractGraph, EUContractNode } from '../contract.js';
import { DISALLOWED_LEGACY_NODE_KINDS } from '../semantics.js';
import type {
  EditorialLayerRoleInput,
  EditorialV1EuNodeInput,
  EditorialV1Input,
  EditorialV1ProjectionOptions,
  EditorialV2Input,
  EditorialV2ProjectionOptions,
  GraphicProjectInput,
  GraphicProjectProjectionOptions,
  HeadRigInput,
  HeadRigPackPartInput,
  HeadRigProjectionOptions,
  LayeredWallpaperInput,
  LayeredWallpaperLayerInput,
  LayeredWallpaperProjectionOptions,
  SceneMotionInput,
  SceneMotionProjectionOptions,
  ShellLensId,
  ShellLensProjectionInput,
  SwissOverprintInput,
  SwissOverprintProjectionOptions,
} from './inputs.js';
import {
  EPISTEMIC_SEVERITY_RANK,
  buildEu3Unit,
  makeComposeEdge,
  pushMapItem,
  sanitizeEuDisplayName,
  type Eu3ProvenanceExtra,
} from './internal.js';
import {
  EU3_PROJECTION_SCHEMA_VERSION,
  createEu3Guard,
  eu3LevelAt,
  type Eu3DomainSource,
  type Eu3Edge,
  type Eu3EdgeKind,
  type Eu3EdgeOperator,
  type Eu3EpistemicGuard,
  type Eu3EpistemicStatus,
  type Eu3GeometryTrait,
  type Eu3Level,
  type Eu3MetaSlot,
  type Eu3MigrationGap,
  type Eu3Projection,
  type Eu3ProvenanceTrait,
  type Eu3TraitMap,
  type Eu3Unit,
} from './types.js';
import {
  computeEu3UnitChash,
  mapEu3UnitLock,
  mapEu3UnitName,
  summarizeEu3EpistemicBucket,
  validateEu3Projection,
} from './validator.js';

export {
  computeEu3UnitChash,
  mapEu3UnitLock,
  mapEu3UnitName,
  summarizeEu3EpistemicBucket,
  validateEu3Projection,
};

interface ProjectionUnitDraft {
  readonly eid: string;
  readonly oid: string;
  readonly displayName: string | readonly [string | undefined, string];
  readonly metaSlot: Eu3MetaSlot;
  readonly level: Eu3Level;
  readonly parentEid: string | null;
  readonly childrenEids?: readonly string[];
  readonly domainTag: string;
  readonly status: Eu3EpistemicStatus;
  readonly reason: string;
  readonly sourceRefs?: readonly string[];
  readonly traits?: Partial<Eu3TraitMap>;
  readonly provenanceOrigin?: Eu3ProvenanceTrait['origin'];
  readonly provenanceExtra?: Eu3ProvenanceExtra;
  readonly composeReason?: string;
}

function createProjectionBuilder(domainSource: Eu3DomainSource, rid: string, rootEid: string) {
  const units: Eu3Unit[] = [];
  const edges: Eu3Edge[] = [];
  const migrationGaps: Eu3MigrationGap[] = [];

  const makeUnit = (draft: ProjectionUnitDraft): Eu3Unit =>
    buildEu3Unit({
      eid: draft.eid,
      rid,
      oid: draft.oid,
      displayName:
        typeof draft.displayName === 'string'
          ? draft.displayName
          : sanitizeEuDisplayName(draft.displayName[0], draft.displayName[1]),
      metaSlot: draft.metaSlot,
      level: draft.level,
      parentEid: draft.parentEid,
      childrenEids: draft.childrenEids ?? [],
      domainSource,
      domainTag: draft.domainTag,
      guard: createEu3Guard(
        draft.status,
        draft.reason,
        draft.sourceRefs ? { sourceRefs: draft.sourceRefs } : undefined,
      ),
      traits: draft.traits ?? {},
      provenanceOrigin: draft.provenanceOrigin ?? 'observed',
      provenanceExtra: draft.provenanceExtra,
    });

  const compose = (fromEid: string, toEid: string, reason: string) => {
    edges.push(makeComposeEdge(fromEid, toEid, createEu3Guard('verified', reason)));
  };

  const addUnit = (draft: ProjectionUnitDraft): Eu3Unit => {
    const unit = makeUnit(draft);
    units.push(unit);
    if (draft.composeReason && draft.parentEid !== null) {
      compose(draft.parentEid, draft.eid, draft.composeReason);
    }
    return unit;
  };

  const addEdge = (
    id: string,
    kind: Eu3EdgeKind,
    fromEid: string,
    toEid: string,
    label: string,
    guard: Eu3EpistemicGuard,
    operator?: Eu3EdgeOperator,
  ) => {
    edges.push({ id, kind, fromEid, toEid, label, ...(operator ? { operator } : {}), guard });
  };

  const constrain = (
    id: string,
    fromEid: string,
    toEid: string,
    label: string,
    reason: string,
    status: Eu3EpistemicStatus = 'verified',
  ) => addEdge(id, 'constrain', fromEid, toEid, label, createEu3Guard(status, reason));

  const joint = (
    id: string,
    fromEid: string,
    toEid: string,
    label: string,
    status: Eu3EpistemicStatus,
    reason: string,
  ) => addEdge(id, 'joint_verify', fromEid, toEid, label, createEu3Guard(status, reason), 'all_of');

  const gap = (eid: string, field: string, status: 'unknown' | 'not_evaluated', detail: string) => {
    migrationGaps.push({ eid, field, status, detail });
  };

  const checkLockGap = (eid: string, locked: boolean, rationale: string | undefined, detail: string): boolean => {
    if (locked && !rationale) {
      gap(eid, 'lockGuard.rationale', 'unknown', detail);
      return true;
    }
    return false;
  };

  const finish = (customUnits?: readonly Eu3Unit[]): Eu3Projection => ({
    schemaVersion: EU3_PROJECTION_SCHEMA_VERSION,
    rootEid,
    units: customUnits ?? units,
    edges,
    migrationGaps,
  });

  return { units, edges, migrationGaps, makeUnit, addUnit, compose, addEdge, constrain, joint, gap, checkLockGap, finish };
}

/* -------------------------------------------------------------------------- */
/* 1. v3.6 EUContractGraph -> EU 3.0                                          */
/* -------------------------------------------------------------------------- */

const LEGACY_KIND_SET: ReadonlySet<string> = new Set<string>(DISALLOWED_LEGACY_NODE_KINDS);

const CONTRACT_KIND_TO_SLOT: Readonly<Record<string, Eu3MetaSlot>> = Object.freeze({
  'workspace.shell': 'surface',
  'chrome.topbar': 'region',
  'chrome.brand': 'content',
  'chrome.nav': 'region',
  'chrome.search': 'content',
  'chrome.action': 'content',
  'workbench.stage': 'surface',
  'workbench.kpi_strip': 'region',
  'workbench.focal_metric': 'subject',
  'workbench.chart_panel': 'content',
  'workbench.timeline_board': 'region',
  'workbench.feed_list': 'region',
  'workbench.inspector_panel': 'region',
  'workbench.report_panel': 'region',
  'narrative.stage': 'surface',
  'narrative.hero': 'subject',
  'narrative.chapter': 'region',
  'narrative.manifesto': 'content',
  'narrative.specimen_grid': 'region',
  'narrative.specimen_card': 'content',
  'narrative.comparison_deck': 'region',
  'spatial.webgl_stage': 'subject',
  'spatial.dom_proxy': 'content',
  'spatial.parameter_console': 'content',
  'spatial.fallback_stage': 'surface',
  'overlay.dialog': 'region',
  'overlay.drawer': 'region',
  'feedback.toast': 'decorator',
  'feedback.status_bar': 'decorator',
});

const LEVEL_FALLBACK_SLOT: Readonly<Record<Eu3Level, Eu3MetaSlot>> = Object.freeze({
  L0: 'work',
  L1: 'surface',
  L2: 'region',
  L3: 'subject',
  L4: 'content',
  L5: 'decorator',
});

function resolveContractMetaSlot(node: EUContractNode, isRoot: boolean, gaps: Eu3MigrationGap[]): Eu3MetaSlot {
  if (isRoot || node.level === 'L0') return 'work';
  const mapped = CONTRACT_KIND_TO_SLOT[node.nodeKind];
  if (mapped) return mapped;
  gaps.push(
    LEGACY_KIND_SET.has(node.nodeKind)
      ? {
          eid: node.id,
          field: 'metaSlot',
          status: 'unknown',
          detail: `旧类 nodeKind "${node.nodeKind}" 已按层级兜底映射，待迁移至标准语义类型`,
        }
      : {
          eid: node.id,
          field: 'metaSlot',
          status: 'not_evaluated',
          detail: `扩展 nodeKind "${node.nodeKind}" 未在 29 类标准表中，已按层级 ${node.level} 归入封闭元槽`,
        },
  );
  return LEVEL_FALLBACK_SLOT[node.level];
}

function resolveContractNodeStatus(
  node: EUContractNode,
  unresolved: EUContractGraph['unresolvedRegions'][number] | undefined,
  openAssumptions: readonly string[],
  unknownGapDetail: string | undefined,
): { readonly status: Eu3EpistemicStatus; readonly reason: string } {
  if (unresolved) return { status: unresolved.blocksRelease ? 'action_forbidden' : 'unknown', reason: unresolved.reason };
  if (node.epistemic.validation === 'falsified') return { status: 'conflict', reason: '节点在证伪检验中失败，存在规则或行为冲突' };
  if (node.epistemic.validation === 'unknown') return { status: 'unknown', reason: '节点验证状态为 unknown，缺少充分证据' };
  if (node.epistemic.validation === 'pending') return { status: 'not_evaluated', reason: '节点尚未完成证伪评估（pending）' };
  if (openAssumptions.length > 0) return { status: 'unknown', reason: `存在 ${openAssumptions.length} 条未确认开放假设，禁止静默判绿` };
  if (unknownGapDetail) return { status: 'unknown', reason: unknownGapDetail };
  return { status: 'verified', reason: '节点已通过声明范围内证伪与契约核对' };
}

export function projectContractToEu3(graph: EUContractGraph): Eu3Projection {
  const ctx = createProjectionBuilder('v36_contract', graph.revision, graph.rootId);
  const openAssumptionsByEu = new Map<string, string[]>();
  for (const assumption of graph.assumptions) {
    if (assumption.status === 'open') pushMapItem(openAssumptionsByEu, assumption.euId, assumption.assumptionId);
  }
  const unresolvedById = new Map(graph.unresolvedRegions.map((region) => [region.regionId, region]));
  const evidenceRefsByEu = new Map<string, string[]>();
  for (const entry of Object.values(graph.atoms.evidence)) {
    for (const euId of entry.usedBy) pushMapItem(evidenceRefsByEu, euId, entry.sourceRef);
  }
  const causalEdgesByEu = new Map<string, string[]>();
  for (const edge of graph.edges) pushMapItem(causalEdgesByEu, edge.sourceEuId, edge.edgeId);

  for (const node of graph.nodes) {
    const isRoot = node.id === graph.rootId;
    const nodeGaps: Eu3MigrationGap[] = [];
    const metaSlot = resolveContractMetaSlot(node, isRoot, nodeGaps);
    const rationale = node.contentBrief?.lockRationale?.trim() || undefined;
    if (node.mutable === 'LOCKED' && !rationale) {
      nodeGaps.push({
        eid: node.id,
        field: 'lockGuard.rationale',
        status: 'unknown',
        detail: '锁定节点缺少显式锁定理由（lockRationale），按 EU 3.0 诚实原则标记为 unknown',
      });
    }
    ctx.migrationGaps.push(...nodeGaps);

    const sourceRefs = [...node.epistemic.lineage.sourceRefs, ...(evidenceRefsByEu.get(node.id) ?? [])];
    const { status, reason } = resolveContractNodeStatus(
      node,
      unresolvedById.get(node.id),
      openAssumptionsByEu.get(node.id) ?? [],
      nodeGaps.find((g) => g.status === 'unknown')?.detail,
    );

    const surfaceRefs = node.atomRefs.filter((ref) => Object.hasOwn(graph.atoms.surface, ref));
    const typographyRefs = node.atomRefs.filter(
      (ref) => Object.hasOwn(graph.atoms.typography, ref) || Object.hasOwn(graph.atoms.narrative, ref),
    );
    const hasLayout = node.atomRefs.some((ref) => Object.hasOwn(graph.atoms.layout, ref));
    const hasMotion = node.atomRefs.some((ref) => Object.hasOwn(graph.atoms.motion, ref));
    const nodeCausalRefs = causalEdgesByEu.get(node.id) ?? [];
    const bar = graph.flagshipSemantics?.contentQualityBar;

    ctx.addUnit({
      eid: node.id,
      oid: `${graph.projectId}/${node.id}`,
      displayName: node.name,
      metaSlot,
      level: node.level,
      parentEid: node.parentId,
      childrenEids: node.childrenIds,
      domainTag: node.nodeKind,
      status,
      reason,
      sourceRefs,
      traits: {
        lockGuard: {
          mutability: node.mutable,
          ...(rationale !== undefined ? { rationale } : {}),
          ...(metaSlot === 'subject' && node.mutable === 'LOCKED' ? { protectedSubject: true } : {}),
        },
        ...(hasLayout || node.spatial ? { geometry: { coordinateSpace: 'viewport', visible: node.rendered } } : {}),
        ...(surfaceRefs.length > 0 ? { appearance: { tokenRefs: surfaceRefs } } : {}),
        ...(typographyRefs.length > 0 ? { typography: { tokenRefs: typographyRefs } } : {}),
        ...(hasMotion ? { motionRig: { kind: 'spring_physics' } } : {}),
        ...(node.fsm || node.componentRef || node.spatial || nodeCausalRefs.length > 0
          ? {
              interactionFsm: {
                ...(node.fsm
                  ? { initialState: node.fsm.initial, states: [...node.fsm.states], transitionCount: node.fsm.transitions.length }
                  : {}),
                ...(nodeCausalRefs.length > 0 ? { causalEdgeRefs: nodeCausalRefs } : {}),
                ...(node.componentRef
                  ? {
                      componentRef: {
                        registryId: node.componentRef.registryId,
                        versionRange: node.componentRef.versionRange,
                        variant: node.componentRef.variant,
                      },
                    }
                  : {}),
                ...(node.spatial
                  ? {
                      spatialTier: node.spatial.tier,
                      ...(node.spatial.renderBudgetTier ? { renderBudgetTier: node.spatial.renderBudgetTier } : {}),
                      ...(node.spatial.maxDrawCalls !== undefined ? { maxDrawCalls: node.spatial.maxDrawCalls } : {}),
                      ...(node.spatial.maxTriangles !== undefined ? { maxTriangles: node.spatial.maxTriangles } : {}),
                    }
                  : {}),
              },
            }
          : {}),
        ...(isRoot && bar
          ? {
              variantLink: {
                linkState: 'standalone',
                supportsDualTheme: bar.supportsDualTheme,
                supportsMultiPalette: bar.supportsMultiPalette,
                supportsLayoutFlip: bar.supportsLayoutFlip,
              },
            }
          : {}),
      },
      provenanceOrigin: node.epistemic.origin,
    });
  }

  const unitIds = new Set(ctx.units.map((unit) => unit.identity.eid));
  for (const node of graph.nodes) {
    if (!unitIds.has(node.id)) continue;
    for (const childId of node.childrenIds) {
      if (unitIds.has(childId)) ctx.compose(node.id, childId, '契约树显式父子组合边');
    }
  }

  for (const causal of graph.edges) {
    if (!unitIds.has(causal.sourceEuId) || !unitIds.has(causal.targetEuId)) continue;
    ctx.addEdge(
      `causal:${causal.edgeId}`,
      causal.edgeType === 'SHARES_TOKEN' ? 'reference' : 'constrain',
      causal.sourceEuId,
      causal.targetEuId,
      causal.label,
      causal.evidenceRef
        ? createEu3Guard('verified', `因果边具备证据引用 ${causal.evidenceRef}`, { sourceRefs: [causal.evidenceRef] })
        : createEu3Guard('not_evaluated', '因果边尚无运行时回放证据引用'),
    );
  }

  if (graph.flagshipSemantics?.slotComposition?.length && unitIds.has(graph.rootId)) {
    for (const slot of graph.flagshipSemantics.slotComposition) {
      if (!unitIds.has(slot.slotEuId)) continue;
      ctx.addEdge(
        `slot:${slot.slotEuId}:${slot.primitiveId}`,
        'account',
        graph.rootId,
        slot.slotEuId,
        `槽位装配 · ${slot.primitiveId} (${slot.role})`,
        createEu3Guard('verified', '旗舰槽位声明核算边'),
      );
    }
  }

  return ctx.finish();
}

/* -------------------------------------------------------------------------- */
/* 2. v3.7 GraphicProject Wire -> EU 3.0                                      */
/* -------------------------------------------------------------------------- */

const GRAPHIC_LAYER_KIND_TO_SLOT: Readonly<Record<string, Eu3MetaSlot>> = Object.freeze({
  group: 'region',
  character: 'subject',
  spatial: 'subject',
  text: 'content',
  path: 'content',
  bitmap: 'content',
  mask: 'decorator',
});

const GRAPHIC_LAYER_KIND_ZH: Readonly<Record<string, string>> = Object.freeze({
  group: '图层编组',
  text: '文本图层',
  path: '矢量路径',
  bitmap: '位图图像',
  mask: '遮罩层',
  character: '角色主体',
  spatial: '空间舞台',
});

function resolveGraphicRootStatus(project: GraphicProjectInput['project']): {
  readonly status: Eu3EpistemicStatus;
  readonly reason: string;
} {
  if (project.findings.some((f) => f.kind === 'conflict')) {
    return { status: 'conflict', reason: '图形工程存在冲突的业务 Finding，需人工裁决' };
  }
  if (project.unresolved.length > 0) {
    return { status: 'unknown', reason: `存在 ${project.unresolved.length} 处未决项或未确认 Finding` };
  }
  if (project.findings.length === 0) return { status: 'not_evaluated', reason: '图形工程尚未产出核验 Finding' };
  if (project.findings.every((f) => f.kind === 'confirmed')) return { status: 'verified', reason: '全部 Finding 已确认且无未决项' };
  return { status: 'unknown', reason: `存在 ${project.unresolved.length} 处未决项或未确认 Finding` };
}

function resolveGraphicLayerStatus(
  relatedFindings: ReadonlyArray<GraphicProjectInput['project']['findings'][number]>,
  isUnresolved: boolean,
  missingLockRationale: boolean,
): { readonly status: Eu3EpistemicStatus; readonly reason: string } {
  if (relatedFindings.some((f) => f.kind === 'conflict')) return { status: 'conflict', reason: '图层关联的业务 Finding 存在冲突' };
  if (isUnresolved) return { status: 'unknown', reason: '图层存在未决证据项（unresolved）' };
  if (missingLockRationale) return { status: 'unknown', reason: '图层已锁定但 Wire 契约缺失锁定理由，待核实' };
  if (relatedFindings.length === 0) return { status: 'not_evaluated', reason: '图层尚无关联业务 Finding，未评估' };
  if (relatedFindings.every((f) => f.kind === 'confirmed')) return { status: 'verified', reason: '图层关联 Finding 已全部人工确认' };
  return { status: 'unknown', reason: '图层存在 observed/inferred 级 Finding，尚待确认' };
}

export function projectGraphicToEu3(
  doc: GraphicProjectInput,
  options: GraphicProjectProjectionOptions = {},
): Eu3Projection {
  const { project, bindings } = doc;
  const rootEid = project.euRoot;
  const ctx = createProjectionBuilder('v37_graphic', `r${project.identity.revision}`, rootEid);

  const unresolvedSet = new Set(project.unresolved);
  const findingsById = new Map(project.findings.map((f) => [f.id, f]));
  const findingsByTarget = new Map<string, (typeof project.findings)[number][]>();
  for (const finding of project.findings) pushMapItem(findingsByTarget, finding.target, finding);

  const sourcesByAssetId = new Map<string, string[]>();
  for (const source of project.sources) pushMapItem(sourcesByAssetId, source.assetId, source.id);

  const tracksByTarget = new Map<string, number>();
  for (const timeline of project.timelines) {
    for (const track of timeline.tracks) tracksByTarget.set(track.target, (tracksByTarget.get(track.target) ?? 0) + 1);
  }

  const euIdCounts = new Map<string, number>();
  for (const layer of project.layers) euIdCounts.set(layer.euId, (euIdCounts.get(layer.euId) ?? 0) + 1);

  const layerEidByLayerId = new Map<string, string>(
    project.layers.map((layer) => {
      const duplicate = (euIdCounts.get(layer.euId) ?? 0) > 1 || layer.euId === rootEid;
      return [layer.id, duplicate ? `${layer.boardId}/${layer.id}` : layer.euId];
    }),
  );
  const boardEidByBoardId = new Map(project.boards.map((board) => [board.id, `board:${board.id}`]));
  const layerById = new Map(project.layers.map((layer) => [layer.id, layer]));

  const resolveLayerDepth = (layerId: string, stack = new Set<string>()): number => {
    const layer = layerById.get(layerId);
    if (!layer || layer.parentId === null) return 2;
    const parentLayer = layerById.get(layer.parentId);
    if (!parentLayer || parentLayer.boardId !== layer.boardId || stack.has(layerId)) return 2;
    stack.add(layerId);
    return resolveLayerDepth(parentLayer.id, stack) + 1;
  };

  const layerChildrenByParentEid = new Map<string, string[]>();
  const resolvedParentByLayerId = new Map<string, string>();
  const resolvedLevelByLayerId = new Map<string, Eu3Level>();

  for (const layer of project.layers) {
    const boardEid = boardEidByBoardId.get(layer.boardId) ?? rootEid;
    const rawDepth = resolveLayerDepth(layer.id);
    const parentLayer = layer.parentId ? layerById.get(layer.parentId) : undefined;
    const validParent = parentLayer?.boardId === layer.boardId ? parentLayer : undefined;
    const parentEid = rawDepth <= 5 && validParent ? layerEidByLayerId.get(validParent.id)! : boardEid;
    const level: Eu3Level = eu3LevelAt(rawDepth <= 5 ? Math.min(rawDepth, 5) : 2) ?? 'L2';
    const layerEid = layerEidByLayerId.get(layer.id)!;

    if (rawDepth > 5) {
      ctx.gap(layerEid, 'level', 'unknown', `图层 "${layer.id}" 嵌套深度 ${rawDepth} 超出 L5，已挂回画板并标记待核`);
    }
    resolvedParentByLayerId.set(layer.id, parentEid);
    resolvedLevelByLayerId.set(layer.id, level);
    pushMapItem(layerChildrenByParentEid, parentEid, layerEid);
  }

  const boardEids = project.boards.map((board) => boardEidByBoardId.get(board.id)!);
  const { status: rootStatus, reason: rootReason } = resolveGraphicRootStatus(project);

  ctx.addUnit({
    eid: rootEid,
    oid: `${project.identity.projectId}/root`,
    displayName: [`平面工程 · ${project.identity.projectId}`, '平面创作工程'],
    metaSlot: 'work',
    level: 'L0',
    parentEid: null,
    childrenEids: boardEids,
    domainTag: 'GraphicProject',
    status: rootStatus,
    reason: rootReason,
    sourceRefs: [project.identity.inputRoot, project.pinHash],
    traits: {
      lockGuard: { mutability: 'SLOT_ONLY', rationale: '工程根壳由后端版本修订守卫' },
      ...(project.timelines.length > 0
        ? {
            motionRig: {
              kind: 'timeline',
              durationSec: project.timelines[0]!.durationUs / 1_000_000,
              fps: project.timelines[0]!.fps.num / Math.max(1, project.timelines[0]!.fps.den),
              trackCount: project.timelines.reduce((acc, tl) => acc + tl.tracks.length, 0),
            },
          }
        : {}),
    },
    provenanceExtra: {
      assetIds: project.assets.map((asset) => asset.id),
      findingRefs: project.findings.map((finding) => finding.id),
    },
  });

  for (const board of project.boards) {
    const boardEid = boardEidByBoardId.get(board.id)!;
    const boardUnresolved = unresolvedSet.has(board.id);
    const variantMeta = options.variantLinksByBoardId?.[board.id];

    ctx.addUnit({
      eid: boardEid,
      oid: `${project.identity.projectId}/${board.id}`,
      displayName: [options.boardLabels?.[board.id], `画板 · ${board.id} (${board.width}×${board.height}${board.unit})`],
      metaSlot: 'surface',
      level: 'L1',
      parentEid: rootEid,
      childrenEids: layerChildrenByParentEid.get(boardEid) ?? [],
      domainTag: 'Board',
      status: boardUnresolved ? 'unknown' : rootStatus === 'verified' ? 'verified' : 'not_evaluated',
      reason: boardUnresolved ? '画板位于未决项清单，待补充证据' : '画板尺寸与出血安全区已加载',
      traits: {
        geometry: {
          coordinateSpace: board.unit,
          width: board.width,
          height: board.height,
          dpi: board.dpi,
          safeInset: board.safe,
          bleedInset: board.bleed,
        },
        ...(variantMeta
          ? {
              variantLink: {
                channelSpec: variantMeta.channelSpec,
                linkState: variantMeta.linkState,
                ...(variantMeta.primaryBoardId ? { primaryTargetEid: boardEidByBoardId.get(variantMeta.primaryBoardId) } : {}),
              },
            }
          : {}),
      },
      composeReason: '工程包含画板',
    });
  }

  for (const layer of project.layers) {
    const layerEid = layerEidByLayerId.get(layer.id)!;
    const parentEid = resolvedParentByLayerId.get(layer.id)!;
    const metaSlot = GRAPHIC_LAYER_KIND_TO_SLOT[layer.kind] ?? 'content';
    const rationale = options.lockRationales?.[layer.id]?.trim() || options.lockRationales?.[layerEid]?.trim();
    const missingLockRationale = ctx.checkLockGap(
      layerEid,
      layer.locked,
      rationale,
      `Wire Layer "${layer.id}" 已锁定但契约字节未携带 lockRationale，标记为 unknown`,
    );

    const relatedFindings = [
      ...layer.businessRefs
        .map((ref) => findingsById.get(ref))
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
      ...(findingsByTarget.get(layer.id) ?? []),
      ...(findingsByTarget.get(layer.euId) ?? []),
    ];
    const { status, reason } = resolveGraphicLayerStatus(
      relatedFindings,
      unresolvedSet.has(layer.id) || unresolvedSet.has(layer.euId),
      missingLockRationale,
    );

    const sourceRefs = [layer.payloadRef, ...layer.assetIds.flatMap((assetId) => sourcesByAssetId.get(assetId) ?? [])];
    const trackCount = (tracksByTarget.get(layer.id) ?? 0) + (tracksByTarget.get(layer.euId) ?? 0);

    ctx.addUnit({
      eid: layerEid,
      oid: `${layer.boardId}/${layer.id}`,
      displayName: [
        options.layerDisplayNames?.[layer.id] ?? options.layerDisplayNames?.[layerEid],
        `${GRAPHIC_LAYER_KIND_ZH[layer.kind] ?? '图形图层'} · ${layer.id}`,
      ],
      metaSlot,
      level: resolvedLevelByLayerId.get(layer.id)!,
      parentEid,
      childrenEids: layerChildrenByParentEid.get(layerEid) ?? [],
      domainTag: layer.kind,
      status,
      reason,
      sourceRefs,
      traits: {
        geometry: { coordinateSpace: 'px', matrix: layer.matrix, zIndex: layer.order, visible: layer.visible },
        appearance: { opacity: layer.opacity },
        lockGuard: {
          mutability: layer.locked ? 'LOCKED' : 'OPEN',
          ...(rationale ? { rationale } : {}),
          canExplicitUnlock: true,
          ...(metaSlot === 'subject' && layer.locked ? { protectedSubject: true } : {}),
        },
        ...(layer.kind === 'text' ? { typography: { writingMode: 'horizontal' } } : {}),
        ...(trackCount > 0 ? { motionRig: { kind: 'timeline', trackCount } } : {}),
      },
      provenanceOrigin: relatedFindings.some((f) => f.kind === 'inferred') ? 'inferred' : 'observed',
      provenanceExtra: {
        assetIds: layer.assetIds,
        findingRefs: [...new Set(relatedFindings.map((f) => f.id))],
        ...(options.incidentRulesByEuId?.[layerEid] ? { incidentRuleRefs: options.incidentRulesByEuId[layerEid] } : {}),
      },
      composeReason: '图层树组合边',
    });

    if (layer.kind === 'mask') {
      ctx.constrain(`constrain:mask:${layerEid}->${parentEid}`, layerEid, parentEid, '遮罩裁剪约束', '遮罩图层裁剪约束关系');
    }
  }

  const unitEidSet = new Set(ctx.units.map((unit) => unit.identity.eid));
  for (const binding of bindings) {
    const targetEid = layerEidByLayerId.get(binding.objectId) ?? binding.euId;
    if (unitEidSet.has(targetEid) && targetEid !== rootEid) {
      ctx.addEdge(
        `ref:binding:${binding.id}`,
        'reference',
        rootEid,
        targetEid,
        `简报字段绑定 · ${binding.id}`,
        createEu3Guard('verified', 'Wire FieldBinding 字段绑定引用'),
      );
    }
  }

  if (project.findings.length > 0 || project.unresolved.length > 0) {
    for (const boardEid of boardEids) {
      ctx.joint(`joint:${rootEid}->${boardEid}`, rootEid, boardEid, '画板联合验收', rootStatus, rootReason);
    }
  }

  return ctx.finish();
}

/* -------------------------------------------------------------------------- */
/* 3. EditorialPosterSpecV1 -> EU 3.0                                         */
/* -------------------------------------------------------------------------- */

const EDITORIAL_ROLE_LABEL_ZH: Readonly<Record<EditorialLayerRoleInput, string>> = Object.freeze({
  backdrop: '舞台底景',
  bgTypography: '后景穿插字',
  midSubject: '核心主体锁区',
  fgAccent: '前景装饰饰件',
  fgTypography: '前景排版文案',
});

const EDITORIAL_ROLE_L1_SLOT: Readonly<Record<EditorialLayerRoleInput, Eu3MetaSlot>> = Object.freeze({
  backdrop: 'surface',
  bgTypography: 'region',
  midSubject: 'subject',
  fgAccent: 'region',
  fgTypography: 'region',
});

const EDITORIAL_ROLE_L2_SLOT: Readonly<Record<EditorialLayerRoleInput, Eu3MetaSlot>> = Object.freeze({
  backdrop: 'content',
  bgTypography: 'content',
  midSubject: 'subject',
  fgAccent: 'decorator',
  fgTypography: 'content',
});

export function projectEditorialV1ToEu3(
  spec: EditorialV1Input,
  options: EditorialV1ProjectionOptions = {},
): Eu3Projection {
  const rid = options.revision ?? `v1-${spec.schemaVersion}-seed${spec.knobs.seed}`;
  const rootNode = spec.euNodes.find((node) => node.level === 'L0');
  const rootEid = rootNode?.id ?? `editorial_v1:${spec.templateId}`;
  const ctx = createProjectionBuilder('editorial_v1', rid, rootEid);

  const l1Nodes = spec.euNodes.filter((node) => node.level === 'L1');
  const l2Nodes = spec.euNodes.filter((node) => node.level === 'L2');
  const l1ByRole = new Map<EditorialLayerRoleInput, string>(l1Nodes.map((n) => [n.layerRole, n.id]));
  const l2ByParent = new Map<string, string[]>();
  for (const node of l2Nodes) pushMapItem(l2ByParent, l1ByRole.get(node.layerRole) ?? rootEid, node.id);

  const baseAuditStatus: Eu3EpistemicStatus =
    options.audit === undefined ? 'not_evaluated' : options.audit.ok ? 'verified' : 'conflict';
  const baseAuditReason =
    options.audit === undefined
      ? '平面母版 V1 尚未接入 auditEditorialSpec 审计结果'
      : options.audit.ok
        ? '已通过 auditEditorialSpec 静态与安全区审计'
        : `审计发现 ${options.audit.issues.length} 项违规`;

  ctx.gap(rootEid, 'parentEid', 'not_evaluated', 'EditorialPosterSpecV1.euNodes 缺失显式 parentId，已依据 layerRole 重建绝对参照父子链');

  ctx.addUnit({
    eid: rootEid,
    oid: `${spec.templateId}/root`,
    displayName: [rootNode?.displayName, `平面母版 · ${spec.copy.primaryTitle}`],
    metaSlot: 'work',
    level: 'L0',
    parentEid: null,
    childrenEids: l1Nodes.map((n) => n.id),
    domainTag: spec.templateId,
    status: baseAuditStatus,
    reason: baseAuditReason,
    sourceRefs: [spec.subjectPrimaryRef, ...(spec.subjectSecondaryRef ? [spec.subjectSecondaryRef] : [])],
    traits: {
      geometry: { coordinateSpace: 'normalized', aspect: spec.aspect },
      appearance: { palette: spec.palette, polarity: spec.polarity },
      lockGuard: { mutability: rootNode?.mutable ?? 'OPEN' },
      variantLink: { aspect: spec.aspect, linkState: 'standalone', dualState: spec.dualityState },
    },
  });

  const hiddenSet = new Set(spec.hiddenLayers ?? []);
  const addRoleNode = (
    node: EditorialV1EuNodeInput,
    level: 'L1' | 'L2',
    parentEid: string,
    childrenEids: readonly string[],
    metaSlot: Eu3MetaSlot,
    fallbackName: string,
    domainTag: string,
    lockedReason: string,
    extraGeometry: Partial<Eu3GeometryTrait>,
    extraTraits: Partial<Eu3TraitMap>,
    provenanceExtra: Eu3ProvenanceExtra | undefined,
    composeReason: string,
  ) => {
    const isLocked = node.mutable === 'LOCKED';
    ctx.checkLockGap(node.id, isLocked, undefined, 'EditorialEuNode 缺少显式 lockRationale 字段，已按 EU 3.0 诚实标为 unknown');
    ctx.addUnit({
      eid: node.id,
      oid: `${spec.templateId}/${node.id}`,
      displayName: [node.displayName, fallbackName],
      metaSlot,
      level,
      parentEid,
      childrenEids,
      domainTag,
      status: baseAuditStatus === 'conflict' ? 'conflict' : isLocked ? 'unknown' : baseAuditStatus,
      reason: baseAuditStatus === 'conflict' ? baseAuditReason : isLocked ? lockedReason : baseAuditReason,
      traits: {
        geometry: { coordinateSpace: 'normalized', visible: !hiddenSet.has(node.layerRole), ...extraGeometry },
        lockGuard: { mutability: node.mutable, protectedSubject: node.layerRole === 'midSubject' },
        ...extraTraits,
      },
      provenanceExtra,
      composeReason,
    });
  };

  for (const node of l1Nodes) {
    addRoleNode(
      node,
      'L1',
      rootEid,
      l2ByParent.get(node.id) ?? [],
      EDITORIAL_ROLE_L1_SLOT[node.layerRole],
      EDITORIAL_ROLE_LABEL_ZH[node.layerRole],
      node.layerRole,
      '主体锁区在 V1 契约中未携带显式锁定理由（lockRationale）',
      {},
      node.layerRole === 'backdrop' ? { appearance: { palette: spec.palette, polarity: spec.polarity } } : {},
      undefined,
      '母版层级组合边',
    );
  }

  for (const node of l2Nodes) {
    const isTypography = node.layerRole === 'bgTypography' || node.layerRole === 'fgTypography';
    addRoleNode(
      node,
      'L2',
      l1ByRole.get(node.layerRole) ?? rootEid,
      [],
      EDITORIAL_ROLE_L2_SLOT[node.layerRole],
      `${EDITORIAL_ROLE_LABEL_ZH[node.layerRole]}内容`,
      `${node.layerRole}:content`,
      '主体锁区内容缺少显式锁定理由（lockRationale）',
      node.layerRole === 'midSubject' ? { scaleX: spec.knobs.subjectScale, scaleY: spec.knobs.subjectScale } : {},
      isTypography
        ? {
            typography: {
              textPreview:
                node.layerRole === 'bgTypography'
                  ? spec.copy.backdropDisplay
                  : `${spec.copy.primaryTitle} · ${spec.copy.secondaryTitle}`,
            },
          }
        : {},
      { sourceRefs: node.layerRole === 'midSubject' ? [spec.subjectPrimaryRef] : [] },
      '母版角色内容组合边',
    );
  }

  return ctx.finish();
}

/* -------------------------------------------------------------------------- */
/* 4. EditorialLayerDocV2 -> EU 3.0                                           */
/* -------------------------------------------------------------------------- */

const EDITORIAL_V2_KIND_TO_SLOT: Readonly<Record<string, Eu3MetaSlot>> = Object.freeze({
  'backdrop-gradient': 'surface',
  'split-plane': 'surface',
  'grid-mesh': 'surface',
  'subject-image': 'subject',
  'live2d-character': 'subject',
  'text-block': 'content',
  'vertical-calligraphy': 'content',
  'path-ring-text': 'content',
  'clipped-text-silhouette': 'content',
  'stroked-display-type': 'content',
  'mountain-silhouette': 'content',
  'wave-landscape': 'content',
  'vinyl-disc': 'content',
  'win95-cascade': 'content',
  'glass-player-card': 'content',
  'halftone-field': 'decorator',
  'astrolabe-dial': 'decorator',
  'orbit-stars': 'decorator',
  'particle-flock': 'decorator',
  'glitch-bands': 'decorator',
  'mobius-ribbon': 'decorator',
  'pop-rays': 'decorator',
  'palace-wave-motif': 'decorator',
  'accent-plate': 'decorator',
});

const EDITORIAL_V2_TEXT_KINDS: ReadonlySet<string> = new Set([
  'text-block',
  'vertical-calligraphy',
  'path-ring-text',
  'clipped-text-silhouette',
  'stroked-display-type',
]);

function resolveEditorialV2RootAudit(audit: EditorialV2ProjectionOptions['audit']): {
  readonly status: Eu3EpistemicStatus;
  readonly reason: string;
} {
  if (!audit) return { status: 'not_evaluated', reason: 'EditorialLayerDocV2 尚未执行 auditEditorialDocV2 审计' };
  if (!audit.ok) return { status: 'conflict', reason: `文档审计发现 ${audit.issues.length} 项错误` };
  const warnCount = audit.warnings?.length ?? 0;
  return warnCount > 0
    ? { status: 'unknown', reason: `文档审计存在 ${warnCount} 项待核警告` }
    : { status: 'verified', reason: '文档审计全部通过' };
}

function resolveEditorialV2LayerStatus(
  layerIssues: readonly string[],
  layerWarnings: readonly string[],
  hasUnknownGap: boolean,
  auditOk: boolean | undefined,
): { readonly status: Eu3EpistemicStatus; readonly reason: string } {
  if (layerIssues.length > 0) return { status: 'conflict', reason: layerIssues.join('；') };
  if (layerWarnings.length > 0) return { status: 'unknown', reason: layerWarnings.join('；') };
  if (hasUnknownGap) return { status: 'unknown', reason: '锁定图层缺少显式锁定理由（lockRationale）' };
  return auditOk
    ? { status: 'verified', reason: '图层通过 Editorial V2 文档审计' }
    : { status: 'not_evaluated', reason: '图层尚未执行文档审计' };
}

export function projectEditorialV2ToEu3(
  doc: EditorialV2Input,
  options: EditorialV2ProjectionOptions = {},
): Eu3Projection {
  const rootEid = `doc:${doc.docId}`;
  const ctx = createProjectionBuilder('editorial_v2', options.revision ?? `v2-${doc.schemaVersion}`, rootEid);

  const issuesByLayer = new Map<string, string[]>();
  const warningsByLayer = new Map<string, string[]>();
  if (options.audit) {
    for (const issue of options.audit.issues) if (issue.layerId) pushMapItem(issuesByLayer, issue.layerId, issue.message);
    for (const warning of options.audit.warnings ?? []) if (warning.layerId) pushMapItem(warningsByLayer, warning.layerId, warning.message);
  }

  const roleOrder: EditorialLayerRoleInput[] = [];
  const layersByRole = new Map<EditorialLayerRoleInput, (typeof doc.layers)[number][]>();
  for (const layer of doc.layers) {
    if (!layersByRole.has(layer.euRole)) roleOrder.push(layer.euRole);
    pushMapItem(layersByRole, layer.euRole, layer);
  }

  const { status: rootAuditStatus, reason: rootAuditReason } = resolveEditorialV2RootAudit(options.audit);
  const docOrigin = doc.sourceStyleDna ? 'generated' : 'observed';

  ctx.addUnit({
    eid: rootEid,
    oid: `${doc.docId}/root`,
    displayName: [doc.title, `平面母版文档 · ${doc.docId}`],
    metaSlot: 'work',
    level: 'L0',
    parentEid: null,
    childrenEids: roleOrder.map((role) => `${rootEid}:role:${role}`),
    domainTag: doc.templateId,
    status: rootAuditStatus,
    reason: rootAuditReason,
    sourceRefs: doc.sourceStyleDna ? [doc.sourceStyleDna.sourceSha256] : [],
    traits: {
      geometry: { coordinateSpace: 'px', width: doc.width, height: doc.height, aspect: doc.aspect },
      appearance: {
        palette: doc.palette,
        polarity: doc.polarity,
        ...(doc.sourceStyleDna ? { styleDnaId: doc.sourceStyleDna.dnaId } : {}),
      },
      variantLink: { aspect: doc.aspect, linkState: 'standalone' },
      ...(doc.live2d
        ? {
            motionRig: {
              kind: 'live2d',
              durationSec: doc.live2d.durationSec,
              fps: doc.live2d.fps,
              loop: doc.live2d.loop,
              trackCount: doc.live2d.tracks.length,
              stiffness: doc.live2d.springStiffness,
              damping: doc.live2d.springDamping,
              expressionPreset: doc.live2d.expressionPreset,
              partBindings: Object.fromEntries(
                Object.entries(doc.live2d.partBindings).filter(
                  (entry): entry is [string, string] => typeof entry[1] === 'string',
                ),
              ),
            },
          }
        : {}),
    },
    provenanceOrigin: docOrigin,
    provenanceExtra: {
      assetIds: Object.keys(doc.assets),
      ...(doc.sourceStyleDna ? { styleDnaSha256: doc.sourceStyleDna.sourceSha256 } : {}),
    },
  });

  const layerEidByLayerId = new Map<string, string>();
  for (const role of roleOrder) {
    const groupEid = `${rootEid}:role:${role}`;
    const roleLayers = layersByRole.get(role) ?? [];
    const childEids = roleLayers.map((layer) => {
      const eid = `${doc.docId}:${layer.id}`;
      layerEidByLayerId.set(layer.id, eid);
      return eid;
    });

    ctx.addUnit({
      eid: groupEid,
      oid: `${doc.docId}/role/${role}`,
      displayName: EDITORIAL_ROLE_LABEL_ZH[role],
      metaSlot: EDITORIAL_ROLE_L1_SLOT[role],
      level: 'L1',
      parentEid: rootEid,
      childrenEids: childEids,
      domainTag: `role:${role}`,
      status: rootAuditStatus === 'conflict' ? 'conflict' : 'not_evaluated',
      reason: '基于 Editorial V2 euRole 重建的绝对参照分组',
      traits: { lockGuard: { mutability: role === 'midSubject' ? 'SLOT_ONLY' : 'OPEN', protectedSubject: role === 'midSubject' } },
      provenanceOrigin: 'inferred',
      composeReason: '文档角色分组组合边',
    });

    for (const [zIndex, layer] of roleLayers.entries()) {
      const layerEid = layerEidByLayerId.get(layer.id)!;
      const rationale = options.lockRationales?.[layer.id]?.trim();
      const hasUnknownGap = ctx.checkLockGap(
        layerEid,
        layer.locked,
        rationale,
        `EditorialLayerNodeV2 "${layer.id}" 缺失显式 lockRationale 字段，按 EU 3.0 诚实标为 unknown`,
      );
      const { status, reason } = resolveEditorialV2LayerStatus(
        issuesByLayer.get(layer.id) ?? [],
        warningsByLayer.get(layer.id) ?? [],
        hasUnknownGap,
        options.audit?.ok,
      );

      const assetKey = typeof layer.props.assetKey === 'string' ? layer.props.assetKey : undefined;
      const textPreview =
        typeof layer.props.text === 'string'
          ? layer.props.text
          : typeof layer.props.title === 'string'
            ? layer.props.title
            : undefined;

      ctx.addUnit({
        eid: layerEid,
        oid: `${doc.docId}/${layer.id}`,
        displayName: [layer.name, `图层 · ${layer.id}`],
        metaSlot: EDITORIAL_V2_KIND_TO_SLOT[layer.kind] ?? EDITORIAL_ROLE_L2_SLOT[role],
        level: 'L2',
        parentEid: groupEid,
        domainTag: layer.kind,
        status,
        reason,
        sourceRefs: assetKey ? [`asset:${assetKey}`] : [],
        traits: {
          geometry: {
            coordinateSpace: 'normalized',
            x: layer.transform.x,
            y: layer.transform.y,
            width: layer.transform.width,
            height: layer.transform.height,
            scaleX: layer.transform.scaleX,
            scaleY: layer.transform.scaleY,
            rotationDeg: layer.transform.rotation,
            zIndex,
            visible: layer.visible,
          },
          appearance: {
            opacity: layer.opacity,
            blendMode: layer.blendMode,
            ...(layer.outline
              ? {
                  outline: {
                    enabled: layer.outline.enabled,
                    color: layer.outline.color,
                    strokeWidth: layer.outline.strokeWidth,
                    glowBlur: layer.outline.glowBlur,
                  },
                }
              : {}),
            ...(doc.sourceStyleDna ? { styleDnaId: doc.sourceStyleDna.dnaId } : {}),
          },
          lockGuard: {
            mutability: layer.locked ? 'LOCKED' : 'OPEN',
            ...(rationale ? { rationale } : {}),
            protectedSubject: layer.euRole === 'midSubject',
            canExplicitUnlock: true,
          },
          ...(EDITORIAL_V2_TEXT_KINDS.has(layer.kind)
            ? {
                typography: {
                  ...(textPreview !== undefined ? { textPreview } : {}),
                  writingMode:
                    layer.kind === 'vertical-calligraphy'
                      ? 'vertical'
                      : layer.kind === 'path-ring-text'
                        ? 'path'
                        : 'horizontal',
                },
              }
            : {}),
          ...(layer.parallaxDepth !== undefined || layer.kind === 'live2d-character'
            ? {
                motionRig: {
                  kind: 'live2d',
                  ...(layer.parallaxDepth !== undefined ? { parallaxDepth: layer.parallaxDepth } : {}),
                  ...(doc.live2d ? { durationSec: doc.live2d.durationSec, fps: doc.live2d.fps } : {}),
                },
              }
            : {}),
        },
        provenanceOrigin: docOrigin,
        provenanceExtra: {
          ...(assetKey ? { assetIds: [assetKey] } : {}),
          ...(doc.sourceStyleDna ? { styleDnaSha256: doc.sourceStyleDna.sourceSha256 } : {}),
        },
        composeReason: '角色分组包含图层',
      });
    }
  }

  if (doc.live2d) {
    const headEid = layerEidByLayerId.get(doc.live2d.partBindings.headLayerId ?? '');
    for (const [partName, boundLayerId] of Object.entries(doc.live2d.partBindings)) {
      if (!boundLayerId || partName === 'headLayerId') continue;
      const childEid = layerEidByLayerId.get(boundLayerId);
      if (headEid && childEid && headEid !== childEid) {
        ctx.constrain(`live2d:bind:${partName}:${childEid}`, headEid, childEid, `Live2D 部位跟随 · ${partName}`, 'Live2D 部件绑定单向跟随约束');
      }
    }
  }

  return ctx.finish();
}

/* -------------------------------------------------------------------------- */
/* 5. SceneMotionProjectV1 -> EU 3.0                                          */
/* -------------------------------------------------------------------------- */

const SCENE_MASK_CHANNELS = ['wind', 'ripple', 'breath', 'glow'] as const;

export function projectSceneMotionToEu3(
  project: SceneMotionInput,
  options: SceneMotionProjectionOptions = {},
): Eu3Projection {
  const rootEid = `scene:${project.projectId}`;
  const stageEid = `${rootEid}:stage`;
  const dynamicsEid = `${rootEid}:dynamics`;
  const ctx = createProjectionBuilder('scene_motion', options.revision ?? `scene-${project.schemaVersion}`, rootEid);

  const isHeuristicDepth = project.depthSource === 'heuristic-auto';
  if (isHeuristicDepth) {
    ctx.gap(stageEid, 'depthSource', 'unknown', '深度图来源于 heuristic-auto 启发式推演，缺少真实深度标定证据');
  }
  ctx.gap(rootEid, 'lockGuard', 'not_evaluated', 'SceneMotionProjectV1 未定义独立锁区模型');

  const verifiedOrPending: Eu3EpistemicStatus = options.depthVerified ? 'verified' : 'not_evaluated';
  const stageStatus: Eu3EpistemicStatus = isHeuristicDepth ? 'unknown' : verifiedOrPending;
  const stageReason = isHeuristicDepth
    ? '深度图基于启发式自动估算，需核验边缘视差'
    : options.depthVerified
      ? '深度图与四通道遮罩已通过校验'
      : '场景动效深度与遮罩尚未执行实机验收';

  const dynamicsChildren: string[] = [
    `${rootEid}:mask_field`,
    ...project.puppetPins.map((pin) => `${rootEid}:pin:${pin.id}`),
    ...(project.microExpression.enabled ? [`${rootEid}:micro_expression`] : []),
    ...(project.eyeKit?.enabled ? [`${rootEid}:eye_kit`] : []),
    ...(project.atmosphere.particlePreset !== 'none' ? [`${rootEid}:atmosphere`] : []),
  ];

  const stageOrigin = isHeuristicDepth ? 'inferred' : 'observed';

  ctx.addUnit({
    eid: rootEid,
    oid: `${project.projectId}/root`,
    displayName: [project.title, `场景动效 · ${project.projectId}`],
    metaSlot: 'work',
    level: 'L0',
    parentEid: null,
    childrenEids: [stageEid, dynamicsEid],
    domainTag: 'SceneMotionProjectV1',
    status: stageStatus,
    reason: stageReason,
    sourceRefs: [project.baseImagePath, project.depthMapPath, project.maskMapPath],
    traits: {
      geometry: { coordinateSpace: 'px', width: project.width, height: project.height },
      motionRig: {
        kind: 'scene_motion',
        durationSec: project.durationSec,
        fps: project.fps,
        loop: true,
        maskChannels: SCENE_MASK_CHANNELS,
        ...(project.physics?.stiffness !== undefined ? { stiffness: project.physics.stiffness } : {}),
        ...(project.physics?.damping !== undefined ? { damping: project.physics.damping } : {}),
      },
    },
    provenanceOrigin: stageOrigin,
    provenanceExtra: { assetIds: Object.keys(project.assets), generatorMode: project.depthSource },
  });

  ctx.addUnit({
    eid: stageEid,
    oid: `${project.projectId}/stage`,
    displayName: '深度视差底图舞台',
    metaSlot: 'surface',
    level: 'L1',
    parentEid: rootEid,
    domainTag: `depth:${project.depthSource}`,
    status: stageStatus,
    reason: stageReason,
    sourceRefs: [project.baseImagePath, project.depthMapPath],
    traits: {
      geometry: { coordinateSpace: 'px', width: project.width, height: project.height },
      motionRig: { kind: 'scene_motion', parallaxDepth: project.depthParallax.strength },
    },
    provenanceOrigin: stageOrigin,
    provenanceExtra: { assetIds: [project.baseImageKey, project.depthMapKey], generatorMode: project.depthSource },
    composeReason: '场景包含主舞台',
  });

  ctx.addUnit({
    eid: dynamicsEid,
    oid: `${project.projectId}/dynamics`,
    displayName: '局部动效与操控点分组',
    metaSlot: 'region',
    level: 'L1',
    parentEid: rootEid,
    childrenEids: dynamicsChildren,
    domainTag: 'local-dynamics-group',
    status: verifiedOrPending,
    reason: '局部动效操控与四通道遮罩编组',
    traits: { motionRig: { kind: 'scene_motion', maskChannels: SCENE_MASK_CHANNELS } },
    composeReason: '场景包含局部动效组',
  });

  ctx.addUnit({
    eid: `${rootEid}:mask_field`,
    oid: `${project.projectId}/mask_field`,
    displayName: '四通道动态遮罩场',
    metaSlot: 'decorator',
    level: 'L2',
    parentEid: dynamicsEid,
    domainTag: 'rgba-mask-field',
    status: verifiedOrPending,
    reason: '风/波纹/呼吸/辉光四通道遮罩',
    sourceRefs: [project.maskMapPath],
    traits: { motionRig: { kind: 'scene_motion', maskChannels: SCENE_MASK_CHANNELS } },
    provenanceExtra: { assetIds: [project.maskMapKey] },
    composeReason: '动效组包含遮罩场',
  });

  for (const pin of project.puppetPins) {
    const pinEid = `${rootEid}:pin:${pin.id}`;
    ctx.addUnit({
      eid: pinEid,
      oid: `${project.projectId}/pin/${pin.id}`,
      displayName: [pin.label, `操控引脚 · ${pin.id}`],
      metaSlot: 'decorator',
      level: 'L2',
      parentEid: dynamicsEid,
      domainTag: `puppet-pin:${pin.kind}`,
      status: verifiedOrPending,
      reason: `操控引脚（${pin.kind}）驱动舞台网格变形`,
      traits: {
        geometry: { coordinateSpace: 'normalized', x: pin.x, y: pin.y },
        motionRig: { kind: 'scene_motion', pinKind: pin.kind },
      },
      composeReason: '动效组包含操控引脚',
    });
    ctx.constrain(`constrain:pin:${pin.id}`, pinEid, stageEid, `引脚网格约束 · ${pin.kind}`, '操控引脚作用于深度舞台网格');
  }

  if (project.microExpression.enabled) {
    const bounds = project.microExpression.blinkBounds;
    ctx.addUnit({
      eid: `${rootEid}:micro_expression`,
      oid: `${project.projectId}/micro_expression`,
      displayName: '微表情叠加层',
      metaSlot: 'content',
      level: 'L2',
      parentEid: dynamicsEid,
      domainTag: 'micro-expression',
      status: verifiedOrPending,
      reason: '眨眼与口型微表情局部叠加',
      traits: {
        ...(bounds ? { geometry: { coordinateSpace: 'normalized', x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height } } : {}),
        motionRig: { kind: 'scene_motion' },
      },
      composeReason: '动效组包含微表情层',
    });
  }

  if (project.eyeKit?.enabled) {
    const eyeEid = `${rootEid}:eye_kit`;
    const { bounds, depth } = project.eyeKit;
    ctx.addUnit({
      eid: eyeEid,
      oid: `${project.projectId}/eye_kit`,
      displayName: '视线追踪眼部组件',
      metaSlot: 'subject',
      level: 'L2',
      parentEid: dynamicsEid,
      domainTag: 'eye-kit',
      status: verifiedOrPending,
      reason: '分层眼白/虹膜/睫毛视线追踪组件',
      traits: {
        geometry: { coordinateSpace: 'normalized', x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
        motionRig: { kind: 'scene_motion', parallaxDepth: depth },
      },
      composeReason: '动效组包含眼部组件',
    });
    ctx.constrain(`constrain:eyekit:${eyeEid}`, eyeEid, stageEid, '眼部深度锚定约束', '眼部组件锚定于舞台深度');
  }

  if (project.atmosphere.particlePreset !== 'none') {
    ctx.addUnit({
      eid: `${rootEid}:atmosphere`,
      oid: `${project.projectId}/atmosphere`,
      displayName: `氛围粒子 · ${project.atmosphere.particlePreset}`,
      metaSlot: 'decorator',
      level: 'L2',
      parentEid: dynamicsEid,
      domainTag: `atmosphere:${project.atmosphere.particlePreset}`,
      status: 'not_evaluated',
      reason: '氛围粒子与后期滤镜',
      traits: {
        appearance: { customHex: project.atmosphere.particleColor },
        motionRig: { kind: 'scene_motion' },
      },
      composeReason: '动效组包含氛围粒子',
    });
  }

  return ctx.finish();
}

/* -------------------------------------------------------------------------- */
/* 6. HeadRigProjectV1 -> EU 3.0                                              */
/* -------------------------------------------------------------------------- */

const HEADRIG_PART_META: Readonly<Record<string, { readonly slot: Eu3MetaSlot; readonly labelZh: string }>> =
  Object.freeze({
    background: { slot: 'surface', labelZh: '背景底图' },
    body: { slot: 'subject', labelZh: '人物躯干' },
    faceBase: { slot: 'subject', labelZh: '面部基底' },
    rearHair: { slot: 'content', labelZh: '后发图层' },
    hairFront: { slot: 'content', labelZh: '前发刘海' },
    hairSideL: { slot: 'content', labelZh: '左侧鬓发' },
    hairSideR: { slot: 'content', labelZh: '右侧鬓发' },
    browL: { slot: 'content', labelZh: '左眉' },
    browR: { slot: 'content', labelZh: '右眉' },
    eyeScleraL: { slot: 'content', labelZh: '左眼白' },
    eyeScleraR: { slot: 'content', labelZh: '右眼白' },
    eyeIrisL: { slot: 'content', labelZh: '左虹膜' },
    eyeIrisR: { slot: 'content', labelZh: '右虹膜' },
    eyeUpperLashL: { slot: 'content', labelZh: '左上睫毛' },
    eyeUpperLashR: { slot: 'content', labelZh: '右上睫毛' },
    eyeLowerLashL: { slot: 'content', labelZh: '左下睫毛' },
    eyeLowerLashR: { slot: 'content', labelZh: '右下睫毛' },
    mouth: { slot: 'content', labelZh: '嘴部' },
    hairShadowPatch: { slot: 'decorator', labelZh: '发丝投影补片' },
    eyeHighlightL: { slot: 'decorator', labelZh: '左眼高光' },
    eyeHighlightR: { slot: 'decorator', labelZh: '右眼高光' },
    headwear: { slot: 'decorator', labelZh: '主头饰' },
    headwearL: { slot: 'decorator', labelZh: '左侧头饰' },
    headwearR: { slot: 'decorator', labelZh: '右侧头饰' },
  });

const CCS_EVIDENCE_MAP: Readonly<
  Record<'VERIFIED' | 'LIMITED' | 'AMBIGUOUS' | 'REJECTED', { readonly status: Eu3EpistemicStatus; readonly reason: string }>
> = Object.freeze({
  VERIFIED: { status: 'verified', reason: 'CCS 头骨锚点与安全偏航包络已核验通过' },
  LIMITED: { status: 'unknown', reason: 'CCS 曲面证据处于 LIMITED 受限态，需在安全角内谨慎试算' },
  AMBIGUOUS: { status: 'conflict', reason: 'CCS 五官锚点存在歧义冲突（AMBIGUOUS）' },
  REJECTED: { status: 'infeasible', reason: 'CCS 曲面几何验证被拒绝（⊥_D 不可行）' },
});

const HEADRIG_L1_KEYS = new Set<string>(['background', 'body', 'faceBase']);

function buildHeadRigPartGeometry(part: HeadRigPackPartInput): Eu3GeometryTrait {
  return {
    coordinateSpace: 'ccs',
    pivot: part.pivot,
    zIndex: part.zBase,
    ...(part.bbox && part.bbox.length === 4 ? { bboxPx: [part.bbox[0]!, part.bbox[1]!, part.bbox[2]!, part.bbox[3]!] } : {}),
  };
}

export function projectHeadRigToEu3(
  project: HeadRigInput,
  options: HeadRigProjectionOptions = {},
): Eu3Projection {
  const rootEid = `headrig:${project.projectId}`;
  const ctx = createProjectionBuilder('headrig', options.revision ?? `headrig-${project.schemaVersion}`, rootEid);

  const ccsMapped = project.ccsAnchors?.evidenceStatus
    ? CCS_EVIDENCE_MAP[project.ccsAnchors.evidenceStatus]
    : { status: 'not_evaluated' as const, reason: '未提供 CCS 锚点标定数据（not_evaluated）' };

  if (!project.ccsAnchors) {
    ctx.gap(rootEid, 'ccsAnchors', 'not_evaluated', 'HeadRigProjectV1 缺少 ccsAnchors，无法确定安全偏航/俯仰包络');
  } else if (project.ccsAnchors.evidenceStatus === 'LIMITED') {
    ctx.gap(rootEid, 'ccsAnchors.evidenceStatus', 'unknown', 'CCS 锚点证据等级为 LIMITED，缺少完整多角度实证');
  }

  const safeEnvelope = project.ccsAnchors
    ? {
        yawMaxDeg: project.ccsAnchors.yawMaxSafeDeg,
        pitchUpMaxDeg: project.ccsAnchors.pitchUpMaxSafeDeg,
        pitchDownMaxDeg: project.ccsAnchors.pitchDownMaxSafeDeg,
      }
    : undefined;
  const sourceRefs = project.sourceProvenance?.sourceImageSha256
    ? [`sha256:${project.sourceProvenance.sourceImageSha256}`]
    : [];
  const origin = project.sourceProvenance ? 'generated' : 'observed';

  const addRootUnit = (
    childrenEids: readonly string[],
    fallbackTitle: string,
    width: number,
    height: number,
    appearance: Eu3TraitMap['appearance'],
  ) =>
    ctx.addUnit({
      eid: rootEid,
      oid: `${project.projectId}/root`,
      displayName: [project.title, fallbackTitle],
      metaSlot: 'work',
      level: 'L0',
      parentEid: null,
      childrenEids,
      domainTag: 'HeadRigProjectV1',
      status: ccsMapped.status,
      reason: ccsMapped.reason,
      sourceRefs,
      traits: {
        geometry: { coordinateSpace: 'ccs', width, height },
        appearance,
        lockGuard: { mutability: 'SLOT_ONLY', ...(safeEnvelope ? { safeEnvelopeDeg: safeEnvelope } : {}) },
        motionRig: {
          kind: 'headrig',
          durationSec: project.durationSec,
          fps: project.fps,
          stiffness: project.pendulum.stiffness,
          damping: project.pendulum.damping,
        },
      },
      provenanceOrigin: origin,
      provenanceExtra: { generatorMode: project.sourceProvenance?.mode, promptHint: project.sourceProvenance?.prompt },
    });

  const packParts = project.layeredPack?.parts ?? {};
  const presentPartKeys = Object.keys(packParts).filter((key) => Boolean(packParts[key]));

  if (presentPartKeys.length === 0) {
    const bgEid = `${rootEid}:background`;
    const faceEid = `${rootEid}:procedural_head`;
    addRootUnit([bgEid, faceEid], `角色头部骨骼 · ${project.projectId}`, project.width, project.height, {
      styleRecipeId: project.recipe.presetId,
      palette: {
        background: project.backgroundHex,
        skin: project.recipe.skinBaseHex,
        iris: project.recipe.irisPrimaryHex,
        hair: project.recipe.hairHex,
        lip: project.recipe.lipHex,
      },
    });

    ctx.addUnit({
      eid: bgEid,
      oid: `${project.projectId}/background`,
      displayName: '角色背景底色',
      metaSlot: 'surface',
      level: 'L1',
      parentEid: rootEid,
      domainTag: 'background',
      status: 'verified',
      reason: '纯色背景画布',
      traits: { appearance: { customHex: project.backgroundHex } },
      composeReason: '角色工程包含背景',
    });

    ctx.addUnit({
      eid: faceEid,
      oid: `${project.projectId}/procedural_head`,
      displayName: '程序化头骨与五官主体',
      metaSlot: 'subject',
      level: 'L1',
      parentEid: rootEid,
      domainTag: `recipe:${project.recipe.presetId}`,
      status: ccsMapped.status,
      reason: ccsMapped.reason,
      sourceRefs,
      traits: {
        geometry: { coordinateSpace: 'ccs', ...(project.ccsAnchors ? { pivot: project.ccsAnchors.pivotHeadCcs } : {}) },
        lockGuard: {
          mutability: 'LOCKED',
          rationale: '核心五官与头骨曲面受 CCS 安全偏航包络保护',
          protectedSubject: true,
          ...(safeEnvelope ? { safeEnvelopeDeg: safeEnvelope } : {}),
        },
        motionRig: { kind: 'headrig', durationSec: project.durationSec, fps: project.fps },
      },
      provenanceOrigin: origin,
      composeReason: '角色工程包含头骨主体',
    });

    ctx.joint(`joint:ccs:${faceEid}`, rootEid, faceEid, 'CCS 安全包络联检', ccsMapped.status, ccsMapped.reason);
    return ctx.finish();
  }

  const l1PartKeys = presentPartKeys.filter((key) => HEADRIG_L1_KEYS.has(key));
  const l2PartKeys = presentPartKeys.filter((key) => !HEADRIG_L1_KEYS.has(key));
  const l2Eids = l2PartKeys.map((key) => `${rootEid}:part:${key}`);
  const hasFaceBase = l1PartKeys.includes('faceBase');
  const headParentEid = hasFaceBase ? `${rootEid}:part:faceBase` : `${rootEid}:head_group`;
  const rootChildrenEids = [
    ...l1PartKeys.map((key) => `${rootEid}:part:${key}`),
    ...(!hasFaceBase && l2PartKeys.length > 0 ? [headParentEid] : []),
  ];

  addRootUnit(
    rootChildrenEids,
    `分层角色骨骼 · ${project.projectId}`,
    project.layeredPack!.canvasWidth,
    project.layeredPack!.canvasHeight,
    { styleRecipeId: project.recipe.presetId },
  );

  for (const partKey of l1PartKeys) {
    const part = packParts[partKey]!;
    const meta = HEADRIG_PART_META[partKey]!;
    ctx.addUnit({
      eid: `${rootEid}:part:${partKey}`,
      oid: `${project.projectId}/parts/${partKey}`,
      displayName: meta.labelZh,
      metaSlot: meta.slot,
      level: 'L1',
      parentEid: rootEid,
      childrenEids: partKey === 'faceBase' ? l2Eids : [],
      domainTag: partKey,
      status: ccsMapped.status,
      reason: ccsMapped.reason,
      sourceRefs: part.path ? [part.path] : [],
      traits: {
        geometry: buildHeadRigPartGeometry(part),
        lockGuard: {
          mutability: partKey === 'faceBase' ? 'LOCKED' : 'OPEN',
          ...(partKey === 'faceBase' ? { rationale: '面部基底锚定全部五官与发丝骨骼枢轴', protectedSubject: true } : {}),
          ...(safeEnvelope ? { safeEnvelopeDeg: safeEnvelope } : {}),
        },
        motionRig: { kind: 'headrig' },
      },
      composeReason: '分层角色包含部件',
    });
  }

  if (!hasFaceBase && l2PartKeys.length > 0) {
    ctx.addUnit({
      eid: headParentEid,
      oid: `${project.projectId}/head_group`,
      displayName: '头部部件骨骼分组',
      metaSlot: 'region',
      level: 'L1',
      parentEid: rootEid,
      childrenEids: l2Eids,
      domainTag: 'head-parts-group',
      status: ccsMapped.status,
      reason: ccsMapped.reason,
      traits: { motionRig: { kind: 'headrig' } },
      provenanceOrigin: 'inferred',
      composeReason: '角色包含头部部件组',
    });
  }

  for (const partKey of l2PartKeys) {
    const part = packParts[partKey]!;
    const partEid = `${rootEid}:part:${partKey}`;
    const knownMeta = HEADRIG_PART_META[partKey];
    const meta = knownMeta ?? { slot: 'content' as Eu3MetaSlot, labelZh: `角色部件 · ${partKey}` };
    if (!knownMeta) {
      ctx.gap(partEid, 'metaSlot', 'unknown', `未知 HeadRig 部件 "${partKey}" 未在 24 类 NB3 部件清单内`);
    }
    const partStatus: Eu3EpistemicStatus = !knownMeta && ccsMapped.status === 'verified' ? 'unknown' : ccsMapped.status;

    ctx.addUnit({
      eid: partEid,
      oid: `${project.projectId}/parts/${partKey}`,
      displayName: meta.labelZh,
      metaSlot: meta.slot,
      level: 'L2',
      parentEid: headParentEid,
      domainTag: partKey,
      status: partStatus,
      reason: ccsMapped.reason,
      sourceRefs: part.path ? [part.path] : [],
      traits: { geometry: buildHeadRigPartGeometry(part), motionRig: { kind: 'headrig' } },
      composeReason: '头部骨骼包含部件',
    });
    ctx.constrain(`constrain:bone:${headParentEid}->${partEid}`, headParentEid, partEid, '骨骼单向跟随链', ccsMapped.reason, partStatus);
  }

  ctx.joint(`joint:ccs:${headParentEid}`, rootEid, headParentEid, 'CCS 安全偏航包络联合校验', ccsMapped.status, ccsMapped.reason);
  return ctx.finish();
}

/* -------------------------------------------------------------------------- */
/* 7. LayeredWallpaperV1 -> EU 3.0                                            */
/* -------------------------------------------------------------------------- */

const WALLPAPER_ROLE_TO_SLOT: Readonly<Record<string, Eu3MetaSlot>> = Object.freeze({
  background_clean: 'surface',
  subject_body: 'subject',
  hair_back: 'content',
  hair_left: 'content',
  hair_right: 'content',
  pendant_left: 'decorator',
  pendant_right: 'decorator',
  foreground_deco: 'decorator',
});

function auditWallpaperLayer(
  layer: LayeredWallpaperLayerInput,
  eid: string,
  isStubOffline: boolean,
  addGap: (eid: string, field: string, status: 'unknown' | 'not_evaluated', detail: string) => void,
): { readonly status: Eu3EpistemicStatus; readonly reason: string } {
  if (!layer.holeAudit.evaluated) {
    addGap(eid, 'holeAudit', 'not_evaluated', `图层 "${layer.id}" 尚未完成内部透孔拓扑审计`);
  }
  if (layer.holeAudit.filledHoleRisk) {
    return { status: 'conflict', reason: '检测到发束/饰件内部透明孔洞被填堵风险（filledHoleRisk）' };
  }
  if (layer.backingAudit.backingResidualScore > 0.18) {
    return { status: 'conflict', reason: `底层被遮挡区存在残留鬼影（残影分 ${layer.backingAudit.backingResidualScore.toFixed(2)} > 0.18）` };
  }
  if (layer.backingAudit.status === 'NEEDS_INPAINT') {
    const reason = `底层尚需干净补底（NEEDS_INPAINT），摆幅已限幅至 ${layer.backingAudit.maxAllowedSwingScale}`;
    addGap(eid, 'backingAudit', 'unknown', reason);
    return { status: 'unknown', reason };
  }
  if (!layer.holeAudit.evaluated) return { status: 'not_evaluated', reason: '透孔拓扑审计尚未执行' };
  if (layer.registrationResidualPx > 1.5) {
    return { status: 'conflict', reason: `亚像素配准误差 ${layer.registrationResidualPx.toFixed(2)}px 超出 1.5px 门禁` };
  }
  if (isStubOffline) {
    const reason = '离线桩模式生成图层，未获实机补底证据';
    addGap(eid, 'provenance.mode', 'unknown', reason);
    return { status: 'unknown', reason };
  }
  return { status: 'verified', reason: '透孔审计、干净补底与亚像素配准全部达标' };
}

export function projectLayeredWallpaperToEu3(
  project: LayeredWallpaperInput,
  options: LayeredWallpaperProjectionOptions = {},
): Eu3Projection {
  const rootEid = `wallpaper:${project.projectId}`;
  const ctx = createProjectionBuilder('layered_wallpaper', options.revision ?? `wp-${project.schemaVersion}`, rootEid);

  const isStubOffline = project.provenance.mode === 'stub-offline';
  if (isStubOffline) {
    ctx.gap(rootEid, 'provenance.mode', 'unknown', '分层壁纸生成管线为 stub-offline 离线桩模式，缺少实机 gflow 证据');
  }

  const layerEid = (id: string) => `${rootEid}:layer:${id}`;
  const layerIds = new Set(project.layers.map((layer) => layer.id));
  const childrenByParentEid = new Map<string, string[]>();
  const parentEidByLayerId = new Map<string, string>();
  const levelByLayerId = new Map<string, Eu3Level>();

  for (const layer of project.layers) {
    const hasValidParent = layer.anchor.parentLayerId !== null && layerIds.has(layer.anchor.parentLayerId);
    const parentEid = hasValidParent ? layerEid(layer.anchor.parentLayerId!) : rootEid;
    parentEidByLayerId.set(layer.id, parentEid);
    levelByLayerId.set(layer.id, hasValidParent ? 'L2' : 'L1');
    pushMapItem(childrenByParentEid, parentEid, layerEid(layer.id));
  }

  const origin = isStubOffline ? 'hypothesis' : 'generated';
  const sourceShaRef = `sha256:${project.provenance.sourceSha256}`;
  let worstLayerStatus: Eu3EpistemicStatus = isStubOffline ? 'unknown' : 'verified';

  for (const layer of project.layers) {
    const eid = layerEid(layer.id);
    const parentEid = parentEidByLayerId.get(layer.id)!;
    const { status, reason } = auditWallpaperLayer(layer, eid, isStubOffline, ctx.gap);
    if (EPISTEMIC_SEVERITY_RANK[status] > EPISTEMIC_SEVERITY_RANK[worstLayerStatus]) {
      worstLayerStatus = status;
    }

    const isProtectedBase = layer.role === 'subject_body' || layer.role === 'background_clean';
    ctx.addUnit({
      eid,
      oid: `${project.projectId}/${layer.id}`,
      displayName: [layer.label, `壁纸图层 · ${layer.id}`],
      metaSlot: WALLPAPER_ROLE_TO_SLOT[layer.role] ?? 'content',
      level: levelByLayerId.get(layer.id)!,
      parentEid,
      childrenEids: childrenByParentEid.get(eid) ?? [],
      domainTag: layer.role,
      status,
      reason,
      sourceRefs: [layer.imagePath],
      traits: {
        geometry: {
          coordinateSpace: 'px',
          bboxPx: layer.bboxPx,
          pivot: layer.anchor.pivotPx,
          zIndex: layer.zIndex,
          visible: layer.visibleByDefault,
        },
        lockGuard: {
          mutability: isProtectedBase ? 'LOCKED' : 'OPEN',
          ...(isProtectedBase
            ? {
                rationale:
                  layer.role === 'subject_body'
                    ? '静体主体层禁止被子部件反向拉扯脸颊'
                    : '干净补底背景层独立响应镜头视差，禁止被前景部件形变',
              }
            : {}),
          protectedSubject: layer.role === 'subject_body',
          maxAllowedSwingScale: layer.backingAudit.maxAllowedSwingScale,
          backingStatus: layer.backingAudit.status,
          holeRisk: layer.holeAudit.filledHoleRisk,
        },
        motionRig: {
          kind: 'layered_wallpaper',
          durationSec: project.durationSec,
          fps: project.fps,
          loop: true,
          motionBindingKind: layer.motion.kind,
          maxAngleDeg: layer.motion.maxAngleDeg,
          stiffness: layer.motion.stiffness,
          damping: layer.motion.damping,
        },
      },
      provenanceOrigin: origin,
      provenanceExtra: {
        sourceRefs: [layer.imagePath, sourceShaRef],
        ...(layer.assetKey ? { assetIds: [layer.assetKey] } : {}),
        generatorMode: project.provenance.mode,
      },
      composeReason: '分层壁纸层级组合边',
    });

    if (layer.anchor.parentLayerId !== null && layerIds.has(layer.anchor.parentLayerId)) {
      ctx.constrain(`constrain:anchor:${layer.anchor.parentLayerId}->${layer.id}`, layerEid(layer.anchor.parentLayerId), eid, `单向枢轴锚定 · ${layer.motion.kind}`, reason, status);
    }
  }

  const rootReason =
    worstLayerStatus === 'conflict'
      ? '存在透孔风险、鬼影残留或配准超限图层'
      : worstLayerStatus === 'unknown'
        ? '存在待补底图层或离线桩模式缺证'
        : worstLayerStatus === 'not_evaluated'
          ? '存在未完成透孔审计的图层'
          : '全部壁纸分层透孔与补底门禁通过';

  const rootUnit = ctx.makeUnit({
    eid: rootEid,
    oid: `${project.projectId}/root`,
    displayName: [project.title, `分层动态壁纸 · ${project.projectId}`],
    metaSlot: 'work',
    level: 'L0',
    parentEid: null,
    childrenEids: childrenByParentEid.get(rootEid) ?? [],
    domainTag: 'LayeredWallpaperV1',
    status: worstLayerStatus,
    reason: rootReason,
    sourceRefs: [project.sourceImagePath, sourceShaRef],
    traits: {
      geometry: { coordinateSpace: 'px', width: project.width, height: project.height },
      motionRig: { kind: 'layered_wallpaper', durationSec: project.durationSec, fps: project.fps, loop: true },
    },
    provenanceOrigin: origin,
    provenanceExtra: { generatorMode: project.provenance.mode, promptHint: project.provenance.sourcePrompt },
  });

  for (const roi of project.isolationRois) {
    if (!layerIds.has(roi.targetLayerId)) continue;
    ctx.joint(`joint:roi:${roi.id}`, rootEid, layerEid(roi.targetLayerId), `隔离审片 ROI · ${roi.label}`, worstLayerStatus, `单部件隔离驱动验证区（${roi.kind}）`);
  }

  return ctx.finish([rootUnit, ...ctx.units]);
}

/* -------------------------------------------------------------------------- */
/* 8. Swiss Overprint Studio v2 (PosterDocument) -> EU 3.0                    */
/* -------------------------------------------------------------------------- */

function resolveSwissRootStatus(options: SwissOverprintProjectionOptions): {
  readonly status: Eu3EpistemicStatus;
  readonly reason: string;
} {
  if (options.validation && !options.validation.ok) {
    return { status: 'conflict', reason: `文档校验发现 ${options.validation.errors.length} 项错误` };
  }
  if (options.bridgeState === 'auth-expired') return { status: 'stale', reason: 'gflow 生图桥接登录态已过期，需重新授权' };
  if (options.bridgeState === 'offline' || options.bridgeState === 'unknown') {
    return { status: 'unknown', reason: '生图桥接当前离线或状态未知，仅保留本地拼贴试算' };
  }
  if (options.validation?.ok) return { status: 'verified', reason: '套印文档通过离线无外链校验' };
  return { status: 'not_evaluated', reason: '套印工坊尚未传入文档校验或桥接状态' };
}

export function projectSwissToEu3(
  doc: SwissOverprintInput,
  options: SwissOverprintProjectionOptions = {},
): Eu3Projection {
  const rootEid = `swiss:${doc.id}`;
  const stageEid = `${rootEid}:paper_stage`;
  const shapesGroupEid = `${rootEid}:shapes`;
  const boundariesGroupEid = `${rootEid}:boundaries`;
  const linesGroupEid = `${rootEid}:lines`;
  const titleEid = `${rootEid}:title`;

  const ctx = createProjectionBuilder('swiss_overprint', options.revision ?? `swiss-${doc.schemaVersion}`, rootEid);
  ctx.gap(rootEid, 'lockGuard', 'not_evaluated', 'Swiss Overprint v2 静态套印文档不包含原生锁区字段（N/A）');
  ctx.gap(rootEid, 'motionRig', 'not_evaluated', 'Swiss Overprint v2 为静态印刷海报工坊，动效维度不适用');

  const { status: rootStatus, reason: rootReason } = resolveSwissRootStatus(options);
  const rootChildren: string[] = [
    stageEid,
    shapesGroupEid,
    ...(doc.boundaryZones.length > 0 ? [boundariesGroupEid] : []),
    ...(doc.lines.length > 0 ? [linesGroupEid] : []),
    titleEid,
  ];

  ctx.addUnit({
    eid: rootEid,
    oid: `${doc.id}/root`,
    displayName: [doc.sourceName, `套印海报 · ${doc.id}`],
    metaSlot: 'work',
    level: 'L0',
    parentEid: null,
    childrenEids: rootChildren,
    domainTag: `topology:${doc.topologyId}`,
    status: rootStatus,
    reason: rootReason,
    sourceRefs: [doc.sourceName, ...(doc.sampleId ? [`sample:${doc.sampleId}`] : [])],
    traits: {
      appearance: { palette: doc.palette, paperPreset: doc.paper.paperPreset },
      variantLink: {
        aspect: doc.aiPolish?.aspectId ?? '2:3',
        linkState: 'standalone',
        studioMode: doc.studioMode ?? 'local-collage',
      },
    },
    provenanceOrigin: doc.studioMode === 'ai-studio' ? 'generated' : 'observed',
    provenanceExtra: { generatorMode: doc.studioMode ?? 'local-collage' },
  });

  ctx.addUnit({
    eid: stageEid,
    oid: `${doc.id}/paper_stage`,
    displayName: `纸基与照片画幅 · ${doc.paper.paperPreset}`,
    metaSlot: 'surface',
    level: 'L1',
    parentEid: rootEid,
    domainTag: `paper:${doc.paper.paperPreset}`,
    status: rootStatus,
    reason: '暖纸材质与底片裁剪框',
    traits: {
      geometry: {
        coordinateSpace: 'normalized',
        scaleX: doc.crop.scale,
        scaleY: doc.crop.scale,
        x: doc.crop.offsetX,
        y: doc.crop.offsetY,
        safeInset: [doc.crop.marginTop, doc.crop.marginRight, doc.crop.marginBottom, doc.crop.marginLeft],
      },
      appearance: { palette: doc.palette, paperPreset: doc.paper.paperPreset },
    },
    composeReason: '海报包含纸基画幅',
  });

  ctx.addUnit({
    eid: shapesGroupEid,
    oid: `${doc.id}/shapes`,
    displayName: '几何叠印色块组',
    metaSlot: 'region',
    level: 'L1',
    parentEid: rootEid,
    childrenEids: doc.shapes.map((shape) => `${rootEid}:shape:${shape.id}`),
    domainTag: 'overprint-shapes',
    status: rootStatus,
    reason: '瑞士叠印几何色块集合',
    traits: { appearance: { palette: doc.palette } },
    composeReason: '海报包含色块组',
  });

  for (const shape of doc.shapes) {
    const eid = `${rootEid}:shape:${shape.id}`;
    ctx.addUnit({
      eid,
      oid: `${doc.id}/shapes/${shape.id}`,
      displayName: [shape.label, `叠印色块 · ${shape.id}`],
      metaSlot: shape.layer === 'behind' ? 'surface' : 'content',
      level: 'L2',
      parentEid: shapesGroupEid,
      domainTag: `shape:${shape.kind}`,
      status: rootStatus,
      reason: `几何色块（${shape.layer}/${shape.blendMode}）`,
      traits: {
        geometry: {
          coordinateSpace: 'normalized',
          x: shape.x,
          y: shape.y,
          width: shape.w,
          height: shape.h,
          rotationDeg: shape.rotationDeg,
          visible: shape.enabled,
        },
        appearance: {
          inkRole: shape.inkRole,
          ...(shape.customHex ? { customHex: shape.customHex } : {}),
          blendMode: shape.blendMode,
          opacity: shape.opacity,
        },
      },
      composeReason: '色块组包含色块',
    });
    ctx.constrain(`constrain:overprint:${eid}`, eid, stageEid, `叠印混合 · ${shape.blendMode}`, '色块叠印混合于纸基画幅');
  }

  if (doc.boundaryZones.length > 0) {
    ctx.addUnit({
      eid: boundariesGroupEid,
      oid: `${doc.id}/boundaries`,
      displayName: '边界镂空与双色调区',
      metaSlot: 'region',
      level: 'L1',
      parentEid: rootEid,
      childrenEids: doc.boundaryZones.map((zone) => `${rootEid}:boundary:${zone.id}`),
      domainTag: 'boundary-zones',
      status: rootStatus,
      reason: '边界滤镜分区集合',
      composeReason: '海报包含边界滤镜组',
    });

    for (const zone of doc.boundaryZones) {
      const eid = `${rootEid}:boundary:${zone.id}`;
      ctx.addUnit({
        eid,
        oid: `${doc.id}/boundaries/${zone.id}`,
        displayName: [zone.label, `边界滤镜区 · ${zone.id}`],
        metaSlot: 'decorator',
        level: 'L2',
        parentEid: boundariesGroupEid,
        domainTag: `boundary:${zone.effectMode}`,
        status: rootStatus,
        reason: `边界滤镜（${zone.effectMode}）`,
        traits: {
          geometry: { coordinateSpace: 'normalized', x: zone.x, y: zone.y, width: zone.w, height: zone.h, visible: zone.enabled },
          appearance: { opacity: zone.strength },
        },
        composeReason: '边界组包含滤镜区',
      });
      ctx.constrain(`constrain:boundary:${eid}`, eid, stageEid, `滤镜区域作用 · ${zone.effectMode}`, '边界滤镜作用于底图画幅');
    }
  }

  if (doc.lines.length > 0) {
    ctx.addUnit({
      eid: linesGroupEid,
      oid: `${doc.id}/lines`,
      displayName: '瑞士构造辅助线组',
      metaSlot: 'region',
      level: 'L1',
      parentEid: rootEid,
      childrenEids: doc.lines.map((line) => `${rootEid}:line:${line.id}`),
      domainTag: 'construction-lines',
      status: rootStatus,
      reason: '瑞士网格构造线集合',
      composeReason: '海报包含构造线组',
    });

    for (const line of doc.lines) {
      ctx.addUnit({
        eid: `${rootEid}:line:${line.id}`,
        oid: `${doc.id}/lines/${line.id}`,
        displayName: [line.label, `构造参考线 · ${line.id}`],
        metaSlot: 'decorator',
        level: 'L2',
        parentEid: linesGroupEid,
        domainTag: `line:${line.kind}`,
        status: rootStatus,
        reason: `构造参考线（${line.kind}）`,
        traits: {
          geometry: { coordinateSpace: 'normalized', x: line.x1, y: line.y1, visible: line.enabled },
          appearance: { inkRole: line.colorRole, opacity: line.opacity },
        },
        composeReason: '构造线组包含单线',
      });
    }
  }

  ctx.addUnit({
    eid: titleEid,
    oid: `${doc.id}/title`,
    displayName: [
      doc.title.text ? `主标题 · ${doc.title.text.replace(/\s+/g, ' ').slice(0, 24)}` : undefined,
      '海报主标题排版',
    ],
    metaSlot: 'content',
    level: 'L1',
    parentEid: rootEid,
    domainTag: 'title-spec',
    status: rootStatus,
    reason: '海报瑞士排版标题',
    traits: {
      geometry: { coordinateSpace: 'normalized', x: doc.title.x, y: doc.title.y, visible: doc.title.enabled },
      typography: {
        textPreview: doc.title.text,
        fontFamily: doc.title.fontFamily,
        fontWeight: doc.title.fontWeight,
        fontSize: doc.title.fontSizeNorm,
        trackingEm: doc.title.trackingEm,
        lineHeight: doc.title.lineHeight,
        align: doc.title.align,
        uppercase: doc.title.uppercase,
        writingMode: 'horizontal',
      },
      appearance: { inkRole: doc.title.colorRole },
    },
    composeReason: '海报包含主标题',
  });

  return ctx.finish();
}

/* -------------------------------------------------------------------------- */
/* 9. Workbench Shell (One Shell · 6 Lenses) -> EU 3.0                        */
/* -------------------------------------------------------------------------- */

const SHELL_LENS_META: Readonly<Record<ShellLensId, { readonly labelZh: string; readonly slot: Eu3MetaSlot }>> =
  Object.freeze({
    web: { labelZh: '工作台项目镜', slot: 'surface' },
    registry: { labelZh: '活体组件库镜', slot: 'surface' },
    graphic: { labelZh: '创作工程镜', slot: 'surface' },
    editorial: { labelZh: '平面母版镜', slot: 'surface' },
    motion: { labelZh: '动态与角色镜', slot: 'surface' },
    govern: { labelZh: '治理中心镜', slot: 'region' },
  });

const ALL_SHELL_LENSES: readonly ShellLensId[] = ['web', 'registry', 'graphic', 'editorial', 'motion', 'govern'];

function resolveShellStatus(input: ShellLensProjectionInput): {
  readonly status: Eu3EpistemicStatus;
  readonly reason: string;
} {
  if (input.engineeringPassed === false) return { status: 'conflict', reason: '工程门禁未通过，阻断发布与导出' };
  if (input.engineeringPassed === true && input.visualSignedOff === true) {
    return { status: 'verified', reason: '工程门禁与人工视觉签收双轴均已通过' };
  }
  if (input.engineeringPassed === true) return { status: 'unknown', reason: '工程门禁已通过，人工视觉签收尚未完成' };
  return { status: 'not_evaluated', reason: '尚未运行工程证伪与视觉签收核验' };
}

export function projectShellLensToEu3(input: ShellLensProjectionInput): Eu3Projection {
  const session = input.sessionId ?? 'default';
  const rootEid = `shell:${session}`;
  const topbarEid = `${rootEid}:topbar`;
  const explorerEid = `${rootEid}:left_explorer`;
  const stageEid = `${rootEid}:lens_stage`;
  const inspectorEid = `${rootEid}:right_inspector`;
  const approvalEid = `${rootEid}:boundary_approval`;

  const ctx = createProjectionBuilder('workbench_shell', input.revision ?? 'shell-v37', rootEid);
  const lensEids = ALL_SHELL_LENSES.map((lens) => `${rootEid}:lens:${lens}`);
  const { status: shellStatus, reason: shellReason } = resolveShellStatus(input);
  const l1Regions = [topbarEid, explorerEid, stageEid, inspectorEid, approvalEid];

  ctx.addUnit({
    eid: rootEid,
    oid: `workbench/${session}`,
    displayName: [input.activeProjectTitle ? `开物单壳 · ${input.activeProjectTitle}` : undefined, '开物统一单壳工作台'],
    metaSlot: 'work',
    level: 'L0',
    parentEid: null,
    childrenEids: l1Regions,
    domainTag: 'OneShellRoot',
    status: shellStatus,
    reason: shellReason,
    traits: {
      appearance: { polarity: input.theme },
      variantLink: { linkState: 'standalone', dualState: input.theme, supportsDualTheme: true },
      lockGuard: { mutability: 'SLOT_ONLY', rationale: '单壳拓扑严格约束零嵌套弹窗与唯一核准边界' },
    },
  });

  const l1Specs: ReadonlyArray<Omit<ProjectionUnitDraft, 'level' | 'parentEid' | 'composeReason'>> = [
    {
      eid: topbarEid,
      oid: `workbench/${session}/topbar`,
      displayName: '紧凑顶栏与六镜导航',
      metaSlot: 'region',
      childrenEids: lensEids,
      domainTag: 'TopBar',
      status: 'verified',
      reason: '1440px 零溢出紧凑三区段顶栏',
      traits: { geometry: { coordinateSpace: 'viewport', height: 48 } },
    },
    {
      eid: explorerEid,
      oid: `workbench/${session}/left_explorer`,
      displayName: '统一 EU 3.0 骨相大纲栏',
      metaSlot: 'region',
      domainTag: 'LeftExplorer',
      status: 'verified',
      reason: '骨相与层级树双视图大纲',
      traits: { geometry: { coordinateSpace: 'viewport', width: 264 } },
    },
    {
      eid: stageEid,
      oid: `workbench/${session}/stage/${input.activeLens}`,
      displayName: `当前镜头舞台 · ${SHELL_LENS_META[input.activeLens].labelZh}`,
      metaSlot: 'surface',
      domainTag: `stage:${input.activeLens}`,
      status: shellStatus,
      reason: shellReason,
      traits: {
        geometry: { coordinateSpace: 'viewport', visible: true },
        lockGuard: { mutability: 'OPEN', rationale: `待提交草稿变更 ${input.pendingChangesetCount ?? 0} 项` },
      },
    },
    {
      eid: inspectorEid,
      oid: `workbench/${session}/right_inspector`,
      displayName: 'Trait 驱动上下文检视栏',
      metaSlot: 'region',
      domainTag: 'RightInspector',
      status: 'verified',
      reason: '按挂载 Trait 动态渲染属性、门禁与来源错题',
      traits: { geometry: { coordinateSpace: 'viewport', width: 320 } },
    },
    {
      eid: approvalEid,
      oid: `workbench/${session}/boundary_approval`,
      displayName: '唯一边界人工核准层',
      metaSlot: 'decorator',
      domainTag: 'BoundaryApprovalSheet',
      status: input.openApprovalRequired ? 'unknown' : 'verified',
      reason: input.openApprovalRequired
        ? '存在待核准边界写入或导出请求，等待人工确认'
        : '高仪式边界守门就绪（草稿试算 0 弹窗）',
      traits: { lockGuard: { mutability: 'LOCKED', rationale: '全应用唯一 <dialog> 边界核准入口，禁止多层嵌套' } },
    },
  ];

  for (const region of l1Specs) {
    ctx.addUnit({ ...region, level: 'L1', parentEid: rootEid, composeReason: '单壳布局区域组合' });
  }

  for (const lens of ALL_SHELL_LENSES) {
    const isActive = lens === input.activeLens;
    ctx.addUnit({
      eid: `${rootEid}:lens:${lens}`,
      oid: `workbench/${session}/lens/${lens}`,
      displayName: SHELL_LENS_META[lens].labelZh,
      metaSlot: SHELL_LENS_META[lens].slot,
      level: 'L2',
      parentEid: topbarEid,
      domainTag: `lens:${lens}`,
      status: 'verified',
      reason: isActive ? '当前激活镜头' : '平级可切换镜头',
      traits: { geometry: { coordinateSpace: 'viewport', visible: isActive } },
      composeReason: '顶栏包含镜头切换项',
    });
  }

  ctx.joint(`joint:shell:${stageEid}->${approvalEid}`, stageEid, approvalEid, '草稿汇交与边界核准联检', shellStatus, shellReason);
  return ctx.finish();
}
