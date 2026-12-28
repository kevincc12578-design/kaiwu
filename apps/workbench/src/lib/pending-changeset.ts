import type { ChangeInputEU, EUContractGraph, Eu3Projection, Eu3VisualBucket, ParamValue } from '@kaiwu/core-contracts';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type ShellLens = 'web' | 'registry' | 'graphic' | 'editorial' | 'motion' | 'govern';

export type LensSubMode =
  | 'brief'
  | 'standard'
  | 'variants'
  | 'templates'
  | 'style-dna'
  | 'swiss'
  | 'timeline'
  | 'scene-motion'
  | 'headrig'
  | 'character'
  | 'notebook'
  | 'metrics'
  | 'batches'
  | 'providers'
  | 'assets';

export type GovernanceTab = 'notebook' | 'metrics' | 'batches' | 'providers' | 'assets';

export type PendingChangeSource = ShellLens;

export interface PendingChangeEntry<TPayload = unknown> {
  readonly id: string;
  readonly source: PendingChangeSource;
  readonly targetId: string;
  readonly targetLabel?: string;
  readonly field?: string;
  readonly summary: string;
  readonly before?: unknown;
  readonly after?: unknown;
  readonly payload?: TPayload;
  readonly timestamp: number;
  /** 显式传入 coalesceKey 时，连续同 key 草稿会被原地更新（保留最初 before）；默认不折叠以精确记录每步变更。 */
  readonly coalesceKey?: string;
}

export type PendingChangeInput<TPayload = unknown> = Omit<
  PendingChangeEntry<TPayload>,
  'id' | 'timestamp'
> & {
  readonly id?: string;
  readonly timestamp?: number;
};

export interface PendingChangesetState {
  readonly baseRev: string;
  readonly entries: readonly PendingChangeEntry[];
  readonly undone: readonly PendingChangeEntry[];
}

export interface PendingChangesetSummaryItem {
  readonly id: string;
  readonly source: PendingChangeSource;
  readonly targetId: string;
  readonly label: string;
  readonly summary: string;
  readonly before?: unknown;
  readonly after?: unknown;
}

export interface PendingChangesetSummary {
  readonly baseRev: string;
  readonly count: number;
  readonly targetIds: readonly string[];
  readonly writeSet: readonly string[];
  readonly bySource: Record<PendingChangeSource, number>;
  readonly items: readonly PendingChangesetSummaryItem[];
}

let entrySeq = 0;

function nextEntryId(): string {
  entrySeq += 1;
  return `chg_${Date.now().toString(36)}_${entrySeq}`;
}

export function createPendingChangeset(baseRev = 'r0'): PendingChangesetState {
  return {
    baseRev,
    entries: [],
    undone: [],
  };
}

export function enqueueChange<TPayload = unknown>(
  state: PendingChangesetState,
  input: PendingChangeInput<TPayload>,
): PendingChangesetState {
  const timestamp = input.timestamp ?? Date.now();
  const prevEntries = state.entries;
  const last = prevEntries[prevEntries.length - 1];

  if (input.coalesceKey && last && last.coalesceKey === input.coalesceKey) {
    const merged: PendingChangeEntry<TPayload> = {
      ...last,
      ...input,
      id: last.id,
      before: last.before !== undefined ? last.before : input.before,
      payload: input.payload !== undefined ? input.payload : (last.payload as TPayload | undefined),
      timestamp,
    };
    return {
      baseRev: state.baseRev,
      entries: [...prevEntries.slice(0, -1), merged],
      undone: [],
    };
  }

  const nextEntry: PendingChangeEntry<TPayload> = {
    ...input,
    id: input.id ?? nextEntryId(),
    timestamp,
  };
  return {
    baseRev: state.baseRev,
    entries: [...prevEntries, nextEntry],
    undone: [],
  };
}

export function undoChange(state: PendingChangesetState): PendingChangesetState {
  if (state.entries.length === 0) return state;
  const popped = state.entries[state.entries.length - 1]!;
  return {
    baseRev: state.baseRev,
    entries: state.entries.slice(0, -1),
    undone: [popped, ...state.undone],
  };
}

export function redoChange(state: PendingChangesetState): PendingChangesetState {
  if (state.undone.length === 0) return state;
  const [restored, ...rest] = state.undone;
  return {
    baseRev: state.baseRev,
    entries: [...state.entries, restored!],
    undone: rest,
  };
}

export function clearChangeset(
  state: PendingChangesetState,
  nextBaseRev?: string,
  savedWebTargets?: readonly string[],
): PendingChangesetState {
  const saved = new Set(savedWebTargets);
  const keep = (entry: PendingChangeEntry) => entry.source !== 'web' || !saved.has(entry.targetId);
  return {
    baseRev: nextBaseRev ?? state.baseRev,
    entries: savedWebTargets ? state.entries.filter(keep) : [],
    undone: savedWebTargets ? state.undone.filter(keep) : [],
  };
}

export function webParamsForHistory(
  entry: PendingChangeEntry,
  current: Record<string, ParamValue>,
  side: 'before' | 'after',
): Record<string, ParamValue> | null {
  if (entry.source !== 'web') return null;
  if (entry.field === 'physicsPreset') {
    const snapshot = entry.payload as Record<'before' | 'after', Record<string, ParamValue>> | undefined;
    return snapshot?.[side] ?? null;
  }
  if (!entry.field?.startsWith('param:')) return null;
  const key = entry.field.slice('param:'.length);
  const next = { ...current };
  if (entry[side] === undefined) delete next[key];
  else next[key] = entry[side] as ParamValue;
  return next;
}

/** Use exactly the reviewed targets. Never silently omit one when constructing a batch. */
export function buildWebDraftPatch(
  contract: EUContractGraph,
  drafts: Readonly<Record<string, Record<string, ParamValue>>>,
  targets: readonly string[],
): ChangeInputEU | null {
  const writeSet = [...new Set(targets)];
  if (!writeSet.length) return null;
  const nodePatches: ChangeInputEU['nodePatches'] = [];
  for (const nodeId of writeSet) {
    const node = contract.nodes.find((item) => item.id === nodeId);
    if (!node?.componentRef || node.mutable === 'LOCKED' || !Object.hasOwn(drafts, nodeId)) return null;
    const paramOverrides = { ...node.componentRef.paramOverrides, ...drafts[nodeId] };
    nodePatches.push({
      op: 'update', nodeId, partial: { componentRef: { ...node.componentRef, paramOverrides } },
    });
  }
  return {
    projectId: contract.projectId, expectedBaseRevision: contract.revision,
    writeSet, impactRefs: [...writeSet], advisoryReferences: [], nodePatches,
    atomPatches: [], edgePatches: [], stylePatches: [], actorRole: 'patch_agent',
  };
}

export function summarizeChangeset(state: PendingChangesetState): PendingChangesetSummary {
  const bySource: Record<PendingChangeSource, number> = {
    web: 0,
    registry: 0,
    graphic: 0,
    editorial: 0,
    motion: 0,
    govern: 0,
  };
  const targetOrder: string[] = [];
  const targetSeen = new Set<string>();
  const items: PendingChangesetSummaryItem[] = [];

  for (const entry of state.entries) {
    bySource[entry.source] = (bySource[entry.source] ?? 0) + 1;
    if (entry.targetId && !targetSeen.has(entry.targetId)) {
      targetSeen.add(entry.targetId);
      targetOrder.push(entry.targetId);
    }
    items.push({
      id: entry.id,
      source: entry.source,
      targetId: entry.targetId,
      label: entry.targetLabel || entry.targetId,
      summary: entry.summary,
      before: entry.before,
      after: entry.after,
    });
  }

  return {
    baseRev: state.baseRev,
    count: state.entries.length,
    targetIds: targetOrder,
    writeSet: targetOrder,
    bySource,
    items,
  };
}

/** 纯函数命名空间导出，兼容 PendingChangeset.enqueue(...) 与具名函数两种导入方式 */
export const PendingChangeset = {
  create: createPendingChangeset,
  enqueue: enqueueChange,
  undo: undoChange,
  redo: redoChange,
  clear: clearChangeset,
  summarize: summarizeChangeset,
} as const;

export const enqueue = enqueueChange;
export const undo = undoChange;
export const redo = redoChange;
export const clear = clearChangeset;
export const summarize = summarizeChangeset;

export interface PendingChangesetController {
  readonly state: PendingChangesetState;
  readonly baseRev: string;
  readonly entries: readonly PendingChangeEntry[];
  readonly count: number;
  readonly isDirty: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly summary: PendingChangesetSummary;
  enqueue: <TPayload = unknown>(input: PendingChangeInput<TPayload>) => void;
  undo: () => PendingChangeEntry | null;
  redo: () => PendingChangeEntry | null;
  clear: (nextBaseRev?: string, savedWebTargets?: readonly string[]) => void;
  setBaseRev: (nextBaseRev: string) => void;
  summarize: () => PendingChangesetSummary;
}

export interface UsePendingChangesetOptions {
  readonly onUndo?: (entry: PendingChangeEntry) => void;
  readonly onRedo?: (entry: PendingChangeEntry) => void;
}

export function usePendingChangeset(
  initialBaseRev = 'r0',
  options?: UsePendingChangesetOptions,
): PendingChangesetController {
  const [state, setState] = useState<PendingChangesetState>(() =>
    createPendingChangeset(initialBaseRev),
  );
  const stateRef = useRef(state);
  stateRef.current = state;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const enqueueFn = useCallback(<TPayload = unknown>(input: PendingChangeInput<TPayload>) => {
    setState((prev) => {
      const next = enqueueChange(prev, input);
      stateRef.current = next;
      return next;
    });
  }, []);

  const undoFn = useCallback((): PendingChangeEntry | null => {
    const current = stateRef.current;
    if (current.entries.length === 0) return null;
    const popped = current.entries[current.entries.length - 1] ?? null;
    setState((prev) => {
      const next = undoChange(prev);
      stateRef.current = next;
      return next;
    });
    if (popped) optionsRef.current?.onUndo?.(popped);
    return popped;
  }, []);

  const redoFn = useCallback((): PendingChangeEntry | null => {
    const current = stateRef.current;
    if (current.undone.length === 0) return null;
    const restored = current.undone[0] ?? null;
    setState((prev) => {
      const next = redoChange(prev);
      stateRef.current = next;
      return next;
    });
    if (restored) optionsRef.current?.onRedo?.(restored);
    return restored;
  }, []);

  const clearFn = useCallback((nextBaseRev?: string, savedWebTargets?: readonly string[]) => {
    setState((prev) => {
      const next = clearChangeset(prev, nextBaseRev, savedWebTargets);
      stateRef.current = next;
      return next;
    });
  }, []);

  const setBaseRevFn = useCallback((nextBaseRev: string) => {
    setState((prev) => {
      if (prev.baseRev === nextBaseRev) return prev;
      const next = { ...prev, baseRev: nextBaseRev };
      stateRef.current = next;
      return next;
    });
  }, []);

  const summary = useMemo(() => summarizeChangeset(state), [state]);
  const summarizeFn = useCallback(() => summarizeChangeset(stateRef.current), []);

  return useMemo<PendingChangesetController>(
    () => ({
      state,
      baseRev: state.baseRev,
      entries: state.entries,
      count: state.entries.length,
      isDirty: state.entries.length > 0,
      canUndo: state.entries.length > 0,
      canRedo: state.undone.length > 0,
      summary,
      enqueue: enqueueFn,
      undo: undoFn,
      redo: redoFn,
      clear: clearFn,
      setBaseRev: setBaseRevFn,
      summarize: summarizeFn,
    }),
    [state, summary, enqueueFn, undoFn, redoFn, clearFn, setBaseRevFn, summarizeFn],
  );
}

/* ============================================================================
 * BoundaryApprovalSheet 请求契约（供全应用 5 类边界后果指令统一复用）
 * ============================================================================ */

export type ApprovalKind = 'commit' | 'export' | 'grant' | 'adopt' | 'batch';
export type ApprovalVisualState = Eu3VisualBucket;

export interface ApprovalDiffItem {
  readonly target: string;
  readonly label?: string;
  readonly before?: string;
  readonly after: string;
}

export interface ApprovalJointCheck {
  readonly id: string;
  readonly label: string;
  readonly status: ApprovalVisualState;
  readonly detail?: string;
}

export interface ApprovalRequest {
  readonly kind: ApprovalKind;
  readonly title?: string;
  readonly projectId?: string;
  readonly baseRev?: string | number;
  readonly summary?: string;
  readonly changes?: readonly ApprovalDiffItem[];
  readonly preservedLockedIds?: readonly string[];
  readonly jointChecks?: readonly ApprovalJointCheck[];
  readonly digest?: string;
  /** 核准码输入框标签，默认「终端核准码」 */
  readonly codeLabel?: string;
  /** 可选 HTML pattern 校验，例如 "[a-f0-9]{10}" */
  readonly codePattern?: string;
  readonly codePlaceholder?: string;
  readonly codeHint?: string;
  /** 是否需要输入核准码；设为 false 可替代原生 window.confirm 做本地边界确认 */
  readonly requireCode?: boolean;
  /** 提交按钮文案，默认「确认写入」 */
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly extraDetail?: string;
  readonly previewNode?: ReactNode;
  readonly className?: string;
}

/* ============================================================================
 * ShellHostContext —— Wave 1 单壳总控 → Wave 2 子镜头零 Props 爆破衔接总线
 * ============================================================================ */

export interface ActiveGraphicContext {
  readonly projectId: string;
  readonly baseRev: number;
  readonly incidentCount?: number;
  readonly notebookNode?: ReactNode;
}

export interface ShellHostContextValue {
  readonly activeLens: ShellLens;
  readonly setActiveLens: (
    lens: ShellLens,
    options?: {
      subMode?: LensSubMode;
      projectId?: string;
      focusEid?: string;
    },
  ) => void;
  readonly activeSubMode: LensSubMode | null;
  readonly setActiveSubMode: (subMode: LensSubMode | null) => void;
  readonly theme: 'light' | 'dark';
  readonly setTheme: (theme: 'light' | 'dark') => void;
  readonly toggleTheme: () => void;
  readonly reducedMotion: boolean;
  readonly lowGpu: boolean;
  readonly requestApproval: (request: ApprovalRequest) => Promise<string | null>;
  readonly pendingChangeset: PendingChangesetController;
  readonly registerCommitHandler: (
    lens: ShellLens,
    handler: (() => void | Promise<void>) | null,
  ) => void;
  readonly triggerCommitReview: () => void;
  readonly registerLensEu3Projection: (
    lens: ShellLens,
    projection: Eu3Projection | null,
  ) => void;
  readonly activeEu3Projection: Eu3Projection | null;
  readonly selectedEu3Eid: string | null;
  readonly setSelectedEu3Eid: (eid: string | null) => void;
  readonly openGovernance: (tab?: GovernanceTab, focusEid?: string) => void;
  readonly activeProjectId: string;
  readonly activeBaseRev: number;
  readonly activeGraphicContext: ActiveGraphicContext | null;
  readonly setActiveGraphicContext: (ctx: ActiveGraphicContext | null) => void;
  readonly incidentCount: number;
  readonly exitToWebLens: (restoreButtonLens?: ShellLens) => void;
}

export const ShellHostContext = createContext<ShellHostContextValue | null>(null);

export function useOptionalShellHost(): ShellHostContextValue | null {
  return useContext(ShellHostContext);
}

export function useShellHost(): ShellHostContextValue {
  const ctx = useContext(ShellHostContext);
  if (!ctx) {
    throw new Error('useShellHost() 必须在 ShellHostContext.Provider（App 单壳）内部调用。');
  }
  return ctx;
}
