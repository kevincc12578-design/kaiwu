import {
  EU3_PROJECTION_SCHEMA_VERSION,
  assemblyToneToEpistemic,
  assemblyToneToVisualBucket,
  createEu3Guard,
  createEu3Identity,
  eu3LevelAt,
  isEuAssemblyTone,
  type BaselineComponentName,
  type Eu3Edge,
  type Eu3EpistemicStatus,
  type Eu3Level,
  type Eu3MetaSlot,
  type Eu3Mutability,
  type Eu3Projection,
  type Eu3Unit,
  type Eu3VisualBucket,
  type EuAssemblyTone,
  type KaiwuFrozenSkinId,
  type KaiwuFrozenThemeMode,
} from '@kaiwu/core-contracts/eu3';
import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from 'react';
import { BASELINE_COMPONENT_META } from '../manifests.js';
import type { BaselineEuBindProps, Eu3RuntimeNodeRecord } from '../types.js';

const RAW_EU_DISPLAY_NAME_PATTERN = /\beu_L\d+(?:_[a-zA-Z0-9-]+)?\b/i;

export function cx(...parts: ReadonlyArray<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/**
 * 抽屉类浮层共享生命周期：打开时记录触发焦点并移交初始按钮，支持 Escape 关闭并自动归还焦点。
 */
export function useDrawerLifecycle(
  open: boolean,
  onClose: () => void,
  initialFocusRef: RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const stage = trigger?.closest('.kwb-assembly-stage');
    initialFocusRef.current?.focus({ preventScroll: true });
    return () => {
      // 流转可能将原卡片移至别列，或使记录离开当前筛选范围。
      const fallback = stage?.querySelector<HTMLElement>('.kwb-board-card--selected, .kwb-tr--selected')
        ?? stage?.querySelector<HTMLElement>('.kwb-filter-search-input, .kwb-tab--active, .kwb-empty button');
      (trigger?.isConnected ? trigger : fallback)?.focus();
    };
  }, [open, initialFocusRef]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'Tab') {
        const drawer = initialFocusRef.current?.closest('[role="dialog"]');
        if (!drawer) return;
        const items = Array.from(drawer.querySelectorAll<HTMLElement>(
          'button, a[href], input, select, textarea, summary, [tabindex]',
        )).filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length);
        const first = items[0];
        const last = items[items.length - 1];
        if (first && last && (!drawer.contains(document.activeElement) ||
          document.activeElement === (event.shiftKey ? first : last))) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, initialFocusRef]);
}

export interface Eu3RuntimeRegistry {
  register(record: Eu3RuntimeNodeRecord): void;
  unregister(runtimeId: string): void;
  getSnapshot(): readonly Eu3RuntimeNodeRecord[];
  subscribe(listener: () => void): () => void;
}

export function createEu3RuntimeRegistry(): Eu3RuntimeRegistry {
  const map = new Map<string, Eu3RuntimeNodeRecord>();
  const listeners = new Set<() => void>();
  let snapshot: readonly Eu3RuntimeNodeRecord[] = [];

  const emit = () => {
    snapshot = Array.from(map.values()).sort((a, b) => a.mountedAt - b.mountedAt);
    for (const listener of listeners) listener();
  };

  return {
    register(record) {
      const prev = map.get(record.runtimeId);
      if (
        prev &&
        prev.componentId === record.componentId &&
        prev.displayName === record.displayName &&
        prev.metaSlot === record.metaSlot &&
        prev.level === record.level &&
        prev.mutability === record.mutability &&
        prev.evidenceState === record.evidenceState
      ) {
        return;
      }
      map.set(record.runtimeId, { ...record, mountedAt: prev?.mountedAt ?? record.mountedAt });
      emit();
    },
    unregister(runtimeId) {
      if (map.delete(runtimeId)) emit();
    },
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const Eu3RuntimeContext = createContext<Eu3RuntimeRegistry | null>(null);

export interface Eu3RuntimeProviderProps {
  readonly children: ReactNode;
}

export function Eu3RuntimeProvider({ children }: Eu3RuntimeProviderProps) {
  const registryRef = useRef<Eu3RuntimeRegistry | null>(null);
  if (!registryRef.current) {
    registryRef.current = createEu3RuntimeRegistry();
  }
  return createElement(Eu3RuntimeContext.Provider, { value: registryRef.current }, children);
}

const EMPTY_RUNTIME_NODES: readonly Eu3RuntimeNodeRecord[] = Object.freeze([]);
const NOOP_UNSUBSCRIBE = () => {};

export function useEu3RuntimeNodes(): readonly Eu3RuntimeNodeRecord[] {
  const registry = useContext(Eu3RuntimeContext);
  return useSyncExternalStore(
    (onStoreChange) => (registry ? registry.subscribe(onStoreChange) : NOOP_UNSUBSCRIBE),
    () => (registry ? registry.getSnapshot() : EMPTY_RUNTIME_NODES),
    () => EMPTY_RUNTIME_NODES,
  );
}

export interface Eu3DomAttributes {
  readonly 'data-eu-id': string;
  readonly 'data-meta-slot': Eu3MetaSlot;
  readonly 'data-eu-slot': Eu3MetaSlot;
  readonly 'data-eu-component': BaselineComponentName;
  readonly 'data-eu-level': Eu3Level;
  readonly 'data-eu-mutable': Eu3Mutability;
  readonly 'data-eu-evidence': Eu3VisualBucket;
}

/**
 * 标准组件挂载钩子：自动向最近的 Eu3RuntimeProvider 登记在场 EU 节点，并返回规范 DOM 属性。
 */
export function useRegisterEu3Component(
  componentId: BaselineComponentName,
  bind: BaselineEuBindProps = {},
  fallbackLabel?: string,
): Eu3DomAttributes {
  const registry = useContext(Eu3RuntimeContext);
  const autoId = useId();
  const meta = BASELINE_COMPONENT_META[componentId];
  const runtimeId =
    bind.euId?.trim() || `${componentId.toLowerCase()}-${autoId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const rawLabel = bind.euLabel?.trim() || fallbackLabel?.trim() || meta.displayName;
  const safeDisplayName = RAW_EU_DISPLAY_NAME_PATTERN.test(rawLabel) ? meta.displayName : rawLabel;
  const metaSlot: Eu3MetaSlot = bind.euMetaSlot ?? meta.metaSlot;
  const level: Eu3Level = bind.euLevel ?? meta.defaultLevel;
  const mutability: Eu3Mutability = bind.euMutability ?? meta.defaultMutability;
  const evidenceTone: EuAssemblyTone =
    bind.euEvidence && isEuAssemblyTone(bind.euEvidence) ? bind.euEvidence : 'verified';
  const visualBucket: Eu3VisualBucket = assemblyToneToVisualBucket(evidenceTone);

  useEffect(() => {
    if (!registry) return;
    registry.register({
      runtimeId,
      componentId,
      displayName: safeDisplayName,
      metaSlot,
      level,
      mutability,
      evidenceState: evidenceTone,
      traits: meta.traits,
      mountedAt: Date.now(),
    });
    return () => registry.unregister(runtimeId);
  }, [
    registry,
    runtimeId,
    componentId,
    safeDisplayName,
    metaSlot,
    level,
    meta.traits,
    mutability,
    evidenceTone,
  ]);

  return useMemo(
    () => ({
      'data-eu-id': runtimeId,
      'data-meta-slot': metaSlot,
      'data-eu-slot': metaSlot,
      'data-eu-component': componentId,
      'data-eu-level': level,
      'data-eu-mutable': mutability,
      'data-eu-evidence': visualBucket,
    }),
    [componentId, level, metaSlot, mutability, runtimeId, visualBucket],
  );
}

const EPISTEMIC_RANK: Readonly<Record<Eu3EpistemicStatus, number>> = Object.freeze({
  verified: 0,
  not_evaluated: 1,
  unknown: 2,
  stale: 3,
  infeasible: 4,
  conflict: 5,
  action_forbidden: 6,
});

function worstEpistemicStatus(statuses: readonly Eu3EpistemicStatus[]): Eu3EpistemicStatus {
  if (statuses.length === 0) return 'not_evaluated';
  return statuses.reduce<Eu3EpistemicStatus>(
    (worst, cur) => (EPISTEMIC_RANK[cur] > EPISTEMIC_RANK[worst] ? cur : worst),
    'verified',
  );
}

interface RuntimeNodeTreeSpec {
  readonly id: string;
  readonly componentId: BaselineComponentName;
  readonly title: string;
  readonly metaSlot: Eu3MetaSlot;
  readonly mutability: Eu3Mutability;
  readonly evidenceState: EuAssemblyTone;
  readonly lockRationale?: string;
  readonly children?: readonly RuntimeNodeTreeSpec[];
}

function toRuntimeSpec(
  rec: Eu3RuntimeNodeRecord,
  children?: readonly RuntimeNodeTreeSpec[],
): RuntimeNodeTreeSpec {
  return {
    id: rec.runtimeId,
    componentId: rec.componentId,
    title: rec.displayName,
    metaSlot: rec.metaSlot,
    mutability: rec.mutability,
    evidenceState: rec.evidenceState,
    ...(children && children.length > 0 ? { children } : {}),
  };
}

function makeAnchorSpec(
  id: string,
  componentId: BaselineComponentName,
  title: string,
  metaSlot: Eu3MetaSlot,
  children: readonly RuntimeNodeTreeSpec[],
): RuntimeNodeTreeSpec {
  return {
    id,
    componentId,
    title,
    metaSlot,
    mutability: 'OPEN',
    evidenceState: 'verified',
    children,
  };
}

function buildRuntimeTree(
  pageTitle: string,
  runtimeNodes: readonly Eu3RuntimeNodeRecord[],
): RuntimeNodeTreeSpec {
  const shellRecord = runtimeNodes.find((n) => n.componentId === 'AppShell');
  const regions = runtimeNodes.filter((n) => n.componentId !== 'AppShell' && n.metaSlot === 'region');
  const subjects = runtimeNodes.filter((n) => n.metaSlot === 'subject');
  const contents = runtimeNodes.filter((n) => n.metaSlot === 'content');
  const decorators = runtimeNodes.filter((n) => n.metaSlot === 'decorator');

  const decoratorSpecs = decorators.map((d) => toRuntimeSpec(d));
  const contentSpecs = contents.map((c, idx) =>
    toRuntimeSpec(c, idx === 0 ? decoratorSpecs : undefined),
  );

  let subjectSpecs: RuntimeNodeTreeSpec[] = [];
  if (subjects.length > 0) {
    const firstSubjectChildren =
      contentSpecs.length > 0
        ? contentSpecs
        : decoratorSpecs.length > 0
          ? [makeAnchorSpec('runtime-content-bridge', 'SectionCard', '内容承载单元', 'content', decoratorSpecs)]
          : undefined;
    subjectSpecs = subjects.map((s, idx) =>
      toRuntimeSpec(s, idx === 0 ? firstSubjectChildren : undefined),
    );
  } else if (contentSpecs.length > 0 || decoratorSpecs.length > 0) {
    const children =
      contentSpecs.length > 0
        ? contentSpecs
        : [makeAnchorSpec('runtime-content-anchor', 'EmptyState', '饰件挂载承载', 'content', decoratorSpecs)];
    subjectSpecs = [makeAnchorSpec('runtime-subject-anchor', 'SectionCard', '页面核心主体区', 'subject', children)];
  }

  const regionSpecs: RuntimeNodeTreeSpec[] =
    regions.length > 0
      ? regions.map((r, idx) => toRuntimeSpec(r, idx === 0 ? subjectSpecs : undefined))
      : subjectSpecs.length > 0
        ? [makeAnchorSpec('runtime-region-main', 'SectionCard', '主内容分区', 'region', subjectSpecs)]
        : [];

  return {
    id: shellRecord?.runtimeId ?? 'runtime-shell',
    componentId: 'AppShell',
    title: shellRecord?.displayName ?? `${pageTitle} · 锁死应用骨架`,
    metaSlot: 'surface',
    mutability: 'LOCKED',
    lockRationale: '开物原版基线 L1 锁死应用骨架',
    evidenceState: shellRecord?.evidenceState ?? 'verified',
    children: regionSpecs,
  };
}

/**
 * 零手写运行态合成：把当前屏幕自动登记的在场基线组件直接合成为标准原版 Eu3Projection（真 SHA-256 chash）。
 */
export function composeRuntimeEu3Projection(
  pageTitle: string,
  runtimeNodes: readonly Eu3RuntimeNodeRecord[],
  options: {
    readonly pageId?: string;
    readonly domain?: string;
    readonly revision?: string;
    readonly skin?: KaiwuFrozenSkinId;
    readonly theme?: KaiwuFrozenThemeMode;
  } = {},
): Eu3Projection {
  const pageId = options.pageId ?? 'runtime-live';
  const domain = options.domain ?? 'eu3-baseline-live';
  const revision = options.revision ?? 'r1';
  const skin: KaiwuFrozenSkinId = options.skin ?? 'kaiwu-paper';
  const theme: KaiwuFrozenThemeMode = options.theme ?? 'light';
  const rootEid = `eu:work:${pageId}`;
  const sourceRef = `eu3-baseline:runtime/${pageId}`;

  const shellNode = buildRuntimeTree(pageTitle, runtimeNodes);
  const units: Eu3Unit[] = [];
  const edges: Eu3Edge[] = [];
  const usedEids = new Set<string>([rootEid]);

  const sharedVariantTrait = {
    linkState: 'linked',
    supportsDualTheme: true,
    supportsMultiSkin: true,
    activeSkin: skin,
    dualState: theme,
  } as const;

  const allocateEid = (rawId: string, metaSlot: Eu3MetaSlot): string => {
    const base = rawId.startsWith('eu:') ? rawId : `eu:${metaSlot}:${pageId}:${rawId}`;
    let candidate = base;
    let idx = 2;
    while (usedEids.has(candidate)) {
      candidate = `${base}#${idx++}`;
    }
    usedEids.add(candidate);
    return candidate;
  };

  const buildSubtree = (
    spec: RuntimeNodeTreeSpec,
    parentEid: string,
    depth: number,
    oidPath: string,
  ): Eu3Unit => {
    const eid = allocateEid(spec.id, spec.metaSlot);
    const level: Eu3Level = eu3LevelAt(depth) ?? 'L5';
    const childrenEids = (spec.children ?? []).map(
      (child) => buildSubtree(child, eid, depth + 1, `${oidPath}/${child.id}`).identity.eid,
    );
    const status = assemblyToneToEpistemic(spec.evidenceState);
    const domainTag = `${domain}.${spec.componentId}`;
    const nodeSourceRefs = [`${sourceRef}#${spec.id}`];
    const guard = createEu3Guard(
      status,
      status === 'verified'
        ? `运行态组件 ${spec.componentId} 已按 EU 基线契约登记`
        : `运行态组件 ${spec.componentId} 当前处于 ${status} 状态`,
      { sourceRefs: nodeSourceRefs },
    );
    const identity = createEu3Identity(eid, revision, oidPath, {
      eid,
      displayName: spec.title,
      metaSlot: spec.metaSlot,
      level,
      parentEid,
      childrenEids,
      domainSource: 'eu3_assembly',
      domainTag,
      status,
      mutability: spec.mutability,
    });
    const unit: Eu3Unit = {
      identity,
      displayName: spec.title,
      metaSlot: spec.metaSlot,
      level,
      parentEid,
      childrenEids,
      domainSource: 'eu3_assembly',
      domainTag,
      guard,
      traits: {
        geometry: {
          coordinateSpace: spec.componentId === 'AppShell' ? 'viewport' : 'grid',
          responsiveBreakpoints: [1440, 768, 390],
        },
        appearance: { skinAware: true, dualTheme: true },
        lockGuard: {
          mutability: spec.mutability,
          protectedBaseline: spec.mutability !== 'OPEN',
          ...(spec.lockRationale ? { rationale: spec.lockRationale } : {}),
        },
        provenance: {
          identity,
          origin: 'observed',
          sourceRefs: nodeSourceRefs,
          epistemicStatus: status,
        },
        variantLink: sharedVariantTrait,
      },
    };
    units.push(unit);
    edges.push({
      id: `edge:compose:${parentEid}->${eid}`,
      kind: 'compose',
      fromEid: parentEid,
      toEid: eid,
      label: `装配 ${spec.title}`,
      guard: createEu3Guard(status, `父级组合 ${spec.componentId}`, { sourceRefs: [sourceRef] }),
    });
    if (spec.mutability !== 'OPEN') {
      edges.push({
        id: `edge:constrain:${parentEid}->${eid}`,
        kind: 'constrain',
        fromEid: parentEid,
        toEid: eid,
        label: spec.mutability === 'LOCKED' ? '基线锁死护栏' : '槽位受控边界',
        guard: createEu3Guard('verified', `基线约束 ${spec.componentId} 为 ${spec.mutability}`, {
          sourceRefs: [sourceRef],
        }),
      });
    }
    return unit;
  };

  const shellUnit = buildSubtree(shellNode, rootEid, 1, `${pageId}/${shellNode.id}`);
  const rootChildrenEids = [shellUnit.identity.eid];
  const overallStatus = worstEpistemicStatus(units.map((u) => u.guard.status));
  const safeRootTitle =
    pageTitle.trim() && !RAW_EU_DISPLAY_NAME_PATTERN.test(pageTitle)
      ? pageTitle.trim()
      : '当前业务工作区';
  const rootIdentity = createEu3Identity(rootEid, revision, pageId, {
    eid: rootEid,
    displayName: safeRootTitle,
    metaSlot: 'work',
    level: 'L0',
    parentEid: null,
    childrenEids: rootChildrenEids,
    domainSource: 'eu3_assembly',
    domainTag: `${domain}.work`,
    overallStatus,
  });

  const rootUnit: Eu3Unit = {
    identity: rootIdentity,
    displayName: safeRootTitle,
    metaSlot: 'work',
    level: 'L0',
    parentEid: null,
    childrenEids: rootChildrenEids,
    domainSource: 'eu3_assembly',
    domainTag: `${domain}.work`,
    guard: createEu3Guard(overallStatus, `运行态工作区「${safeRootTitle}」EU 3.0 实时聚合`, {
      sourceRefs: [sourceRef],
    }),
    traits: {
      lockGuard: {
        mutability: 'SLOT_ONLY',
        protectedBaseline: true,
        rationale: '工作区作品根受 EU 3.0 封闭六元槽保护',
      },
      variantLink: sharedVariantTrait,
      provenance: {
        identity: rootIdentity,
        origin: 'observed',
        sourceRefs: [sourceRef],
        epistemicStatus: overallStatus,
      },
    },
  };

  const byEid = new Map<string, Eu3Unit>(units.map((u) => [u.identity.eid, u]));
  const orderedUnits: Eu3Unit[] = [rootUnit];
  const appendPreorder = (eid: string) => {
    const unit = byEid.get(eid);
    if (!unit) return;
    orderedUnits.push(unit);
    for (const childEid of unit.childrenEids) appendPreorder(childEid);
  };
  appendPreorder(shellUnit.identity.eid);

  edges.push({
    id: `edge:joint_verify:${rootEid}->${shellUnit.identity.eid}`,
    kind: 'joint_verify',
    fromEid: rootEid,
    toEid: shellUnit.identity.eid,
    label: '作品根 ↔ 舞台骨架联合验收',
    guard: createEu3Guard(overallStatus, '联合验收六元槽封闭、绝对层级与对比度约束', {
      sourceRefs: [sourceRef],
    }),
  });

  return {
    schemaVersion: EU3_PROJECTION_SCHEMA_VERSION,
    rootEid,
    units: orderedUnits,
    edges,
    migrationGaps: [],
  };
}
