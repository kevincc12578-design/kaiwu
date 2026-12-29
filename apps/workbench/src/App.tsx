import {
  isKaiwuFrozenSkinId,
  projectContractToEu3,
  type AdmissionStatus,
  type ComponentManifest,
  type EUContractGraph,
  type Eu3Projection,
  type EuAssemblyDocument,
  type EuAssemblyVerificationReport,
  type KaiwuFrozenSkinId,
  type ParamValue,
  type PhysicsPresetId,
  type SparseDeltaLedger,
} from '@kaiwu/core-contracts';
import { AlertCircle, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { BoundaryApprovalSheet } from './components/BoundaryApprovalSheet.js';
import { LeftExplorer, type RegistryCategoryFilter } from './components/LeftExplorer.js';
import { WorksShelf } from './components/WorksShelf.js';
import { partEntry, usePartLocation, workComponents } from './lib/work-parts.js';
import { WholeWorkStage } from './components/WholeWorkStage.js';
import { downloadWholeWork, matchesWholeWork, useWorkVisibility } from './lib/whole-work.js';
import { PreviewStage } from './components/PreviewStage.js';
import { ProjectOpenNotice } from './components/ProjectOpenNotice.js';
import {
  RightInspector,
  type InspectorTab,
  type Tier0FeedbackState,
} from './components/RightInspector.js';
import { TopBar, type ViewportPreset, type WorkbenchMode } from './components/TopBar.js';
import { SEED_COMPONENTS, findSeedComponent } from './fixtures/seed-registry.js';
import {
  ApiClientError,
  DEFAULT_BLOCKED_PERMISSIONS,
  DEFAULT_POLICY_ID,
  WorkbenchApiClient,
  type EngineeringVerdict,
  type Eu3BaselineManifestDto,
  type ExportArtifactDto,
  type KaiwuPermissions,
  type PolicyId,
  type ProjectFormat,
  type ProjectSummaryDto,
  type VisualReviewDecision,
  type VisualReviewStatus,
  type WitnessV36,
  type WholeWorkDetail,
} from './lib/api-client.js';
import {
  buildWebDraftPatch,
  ShellHostContext,
  usePendingChangeset,
  webParamsForHistory,
  type ActiveGraphicContext,
  type ApprovalRequest,
  type GovernanceTab,
  type LensSubMode,
  type PendingChangeEntry,
  type ShellHostContextValue,
  type ShellLens,
} from './lib/pending-changeset.js';
import { matchesWorkbenchSource, projectLocation, readWorkbenchRoute, resolveProjectEntry } from './lib/project-route.js';
import { Metrics } from './v37/knowledge/metrics/Metrics.js';
import { TimelineEditor, type TimelineProps } from './v37/motion/TimelineEditor.js';
import { ProviderPanel } from './v37/providers/ProviderPanel.js';
import { GraphicStudio, type GraphicStudioProps } from './v37/studio/GraphicStudio.js';
import { StudioOpen } from './v37/studio/StudioOpen.js';
import { BatchWorkspace } from './v37/studio/batch/BatchWorkspace.js';

export type { ShellLens };

const LENS_ARIA_LABELS: Record<ShellLens, string> = {
  web: '工作台项目',
  registry: '活体组件库',
  graphic: '创作工程',
  editorial: '平面母版',
  motion: '动态与角色',
  govern: '治理中心',
};

const GOVERN_TABS: readonly { id: GovernanceTab; label: string }[] = [
  { id: 'providers', label: '素材与外发授权' },
  { id: 'batches', label: '品牌与批次' },
  { id: 'notebook', label: '错题本' },
  { id: 'metrics', label: '知识效果指标' },
];

const EMBEDDED_STUDIO_LENSES = new Set<ShellLens>(['graphic', 'editorial', 'motion']);

function isThemeMode(value: unknown): value is 'light' | 'dark' {
  return value === 'light' || value === 'dark';
}

function resolveProjectNativeTheme(
  contract: EUContractGraph | null,
  components: ComponentManifest[],
): 'light' | 'dark' {
  const componentRef =
    contract?.nodes.find((node) => node.id === contract.rootId)?.componentRef ??
    contract?.nodes.find((node) => node.componentRef)?.componentRef;
  const theme = componentRef?.paramOverrides?.theme;
  if (isThemeMode(theme)) return theme;

  const defaultTheme = components.find((component) => component.id === componentRef?.registryId)
    ?.shellMeta?.defaultHtmlAttrs?.['data-theme'];
  if (isThemeMode(defaultTheme)) return defaultTheme;

  return contract?.recipeId === 'tactile-editorial' ? 'dark' : 'light';
}

function defaultParamsFromManifest(
  manifest: ComponentManifest | null,
  overrides?: Record<string, ParamValue>,
): Record<string, ParamValue> {
  if (!manifest) return { ...(overrides ?? {}) };
  const result: Record<string, ParamValue> = { ...overrides };
  for (const ctrl of manifest.controls) {
    result[ctrl.key] = overrides?.[ctrl.key] ?? ctrl.defaultValue;
  }
  return result;
}

function sortProjectsByManifestOrder(items: ProjectSummaryDto[]): ProjectSummaryDto[] {
  const toOrder = (val: number | undefined) =>
    typeof val === 'number' && Number.isFinite(val) ? val : Number.MAX_SAFE_INTEGER;
  return [...items].sort((a, b) => toOrder(a.sortOrder) - toOrder(b.sortOrder));
}

function findPreferredNodeId(contract: EUContractGraph | null): string | null {
  if (!contract) return null;
  return (
    contract.nodes.find((n) => n.componentRef && n.mutable !== 'LOCKED')?.id ?? contract.rootId
  );
}

type EditorialModule = typeof import('./v37/editorial/EditorialStudio.js');
const loadEditorial = () => import('./v37/editorial/EditorialStudio.js');
if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('editorial')) {
  void loadEditorial().catch(() => undefined);
}

function EditorialEntry(props: Parameters<EditorialModule['default']>[0]) {
  const [studio, setStudio] = useState<EditorialModule>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadEditorial().then(
      (module) => active && setStudio(module),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, []);

  if (failed) {
    return (
      <div role="alert" className="p-4 text-sm">
        平面母版加载失败{' '}
        <button type="button" className="kw-btn" onClick={props.close}>
          返回工作台
        </button>
      </div>
    );
  }
  return studio ? (
    <studio.default {...props} />
  ) : (
    <span role="status" className="p-4 text-xs text-[var(--kw-ink-muted)]">
      正在载入平面母版…
    </span>
  );
}

export type StudioHost = GraphicStudioProps & { motion?: Omit<TimelineProps, 'selection'> };

export function StudioHostView({ motion, ...studio }: StudioHost) {
  const [selection, setSelection] = useState<TimelineProps['selection']>({
    boardId: studio.doc.project.boards[0]?.id ?? '',
    ids: [],
  });
  if (!motion) return <GraphicStudio {...studio} />;
  if (motion.snapshot.doc !== studio.doc) {
    return <p role="alert">画布与时间线来自不同快照，请重新打开工程。</p>;
  }
  return (
    <GraphicStudio
      {...studio}
      onSelection={(boardId, ids) => {
        setSelection({ boardId, ids });
        studio.onSelection?.(boardId, ids);
      }}
      timeline={
        <TimelineEditor key={motion.snapshot.motion.timelineId} {...motion} selection={selection} />
      }
    />
  );
}

export function App({ studio }: { studio?: StudioHost } = {}) {
  if (studio) return <StudioHostView key={studio.doc.project.identity.projectId} {...studio} />;
  return <Workbench />;
}

interface QueuedApproval {
  request: ApprovalRequest;
  resolve: (code: string | null) => void;
}

interface GovernLensWorkspaceProps {
  readonly api: WorkbenchApiClient;
  readonly bodyStyle: CSSProperties;
  readonly leftCollapsed: boolean;
  readonly onToggleCollapse: () => void;
  readonly contract: EUContractGraph | null;
  readonly selectedEuId: string | null;
  readonly onSelectEu: (euId: string) => void;
  readonly filteredComponents: ComponentManifest[];
  readonly totalComponentsCount: number;
  readonly selectedComponentId: string | null;
  readonly onSelectComponent: (id: string) => void;
  readonly registryCategory: RegistryCategoryFilter;
  readonly onRegistryCategoryChange: (cat: RegistryCategoryFilter) => void;
  readonly registryQuery: string;
  readonly onRegistryQueryChange: (q: string) => void;
  readonly governTab: GovernanceTab;
  readonly onSelectTab: (tab: GovernanceTab) => void;
  readonly activeGraphicContext: ActiveGraphicContext | null;
  readonly manualGovernProjectId: string;
  readonly onChangeManualProjectId: (id: string) => void;
  readonly governProjectId: string;
  readonly governBaseRev: number;
  readonly onChangeManualBaseRev: (rev: number) => void;
  readonly onOpenGraphicLens: (projectId?: string) => void;
}

function GovernLensWorkspace({
  api,
  bodyStyle,
  leftCollapsed,
  onToggleCollapse,
  contract,
  selectedEuId,
  onSelectEu,
  filteredComponents,
  totalComponentsCount,
  selectedComponentId,
  onSelectComponent,
  registryCategory,
  onRegistryCategoryChange,
  registryQuery,
  onRegistryQueryChange,
  governTab,
  onSelectTab,
  activeGraphicContext,
  manualGovernProjectId,
  onChangeManualProjectId,
  governProjectId,
  governBaseRev,
  onChangeManualBaseRev,
  onOpenGraphicLens,
}: GovernLensWorkspaceProps) {
  return (
    <div className="kw-body--govern" style={bodyStyle}>
      <LeftExplorer
        mode="projects"
        collapsed={leftCollapsed}
        onToggleCollapse={onToggleCollapse}
        contract={contract}
        selectedEuId={selectedEuId}
        onSelectEu={onSelectEu}
        components={filteredComponents}
        totalComponentsCount={totalComponentsCount}
        selectedComponentId={selectedComponentId}
        onSelectComponent={onSelectComponent}
        registryCategory={registryCategory}
        onRegistryCategoryChange={onRegistryCategoryChange}
        registryQuery={registryQuery}
        onRegistryQueryChange={onRegistryQueryChange}
        defaultViewMode="skeleton"
      />

      <section className="kw-govern-stage" aria-label="治理中心工作区">
        <div className="kw-govern-header">
          <div className="kw-pill-group" role="tablist" aria-label="治理模块切换">
            {GOVERN_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={governTab === tab.id}
                className="kw-pill-btn"
                onClick={() => onSelectTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="kw-govern-context">
            <label className="flex items-center gap-1.5">
              <span>工程</span>
              <input
                type="text"
                className="kw-input kw-mono w-36"
                value={activeGraphicContext?.projectId ?? manualGovernProjectId}
                placeholder="输入工程编号"
                onChange={(e) => onChangeManualProjectId(e.target.value)}
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span>修订</span>
              <input
                type="number"
                min={0}
                className="kw-input kw-mono w-16"
                value={governBaseRev}
                onChange={(e) => onChangeManualBaseRev(Math.max(0, Number(e.target.value) || 0))}
              />
            </label>
          </div>
        </div>

        <div className="kw-govern-body kw-scroll">
          {!governProjectId ? (
            <div className="kw-govern-card">
              <h3 className="kw-govern-card__title">请先指定本机工程编号</h3>
              <p className="text-xs text-[var(--kw-ink-muted)] m-0">
                在上方输入已授权的本机工程编号，或先前往「创作工程」打开工程，即可在此集中管理外发授权、素材入库、品牌批次、错题本与知识效果统计。
              </p>
              <div>
                <button
                  type="button"
                  className="kw-btn kw-btn-primary"
                  onClick={() => onOpenGraphicLens()}
                >
                  前往创作工程
                </button>
              </div>
            </div>
          ) : (
            <>
              {(governTab === 'providers' || governTab === 'assets') && (
                <div className="kw-govern-card">
                  <h3 className="kw-govern-card__title">本机素材与外发授权</h3>
                  <ProviderPanel api={api} projectId={governProjectId} baseRev={governBaseRev} />
                </div>
              )}
              {governTab === 'batches' && (
                <div className="kw-govern-card">
                  <h3 className="kw-govern-card__title">品牌与批次 · 本机 SVG</h3>
                  <BatchWorkspace api={api} projectId={governProjectId} baseRev={governBaseRev} />
                </div>
              )}
              {governTab === 'notebook' && (
                <div className="kw-govern-card">
                  <h3 className="kw-govern-card__title">错题本与回归复现</h3>
                  {activeGraphicContext?.notebookNode ?? (
                    <div className="space-y-2">
                      <p className="text-xs text-[var(--kw-ink-muted)] m-0">
                        当前工程尚未挂载交互式错题宿主上下文；在「创作工程」打开工程后，其错题本与证据来源将自动同步至此处。
                      </p>
                      <button
                        type="button"
                        className="kw-btn"
                        onClick={() => onOpenGraphicLens(governProjectId)}
                      >
                        在创作工程中打开 {governProjectId}
                      </button>
                    </div>
                  )}
                </div>
              )}
              {governTab === 'metrics' && (
                <div className="kw-govern-card">
                  <h3 className="kw-govern-card__title">知识效果指标</h3>
                  <Metrics context={{ projectId: governProjectId, baseRev: governBaseRev }} />
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function Workbench() {
  const apiRef = useRef<WorkbenchApiClient | null>(null);
  apiRef.current ??= new WorkbenchApiClient();
  const api = apiRef.current;

  const initialSearch = useMemo(
    () => readWorkbenchRoute(typeof window === 'undefined' ? '' : window.location.search),
    [],
  );

  const initialParts = useMemo(() => partEntry(typeof window === 'undefined' ? '' : window.location.search), []);
  const [workSource, setWorkSource] = useState(initialParts?.work ?? '');
  const [showLibrary, setShowLibrary] = useState(() => typeof window !== 'undefined' &&
    !initialSearch.editorialEntry && !initialSearch.studioEntry && initialSearch.projectEntry === null &&
    new URLSearchParams(window.location.search).get('library') === 'works');
  const [activeLens, setActiveLensState] = useState<ShellLens>(() =>
    initialSearch.editorialEntry !== null ? 'editorial' : initialSearch.studioEntry !== null ? 'graphic'
      : showLibrary || initialParts ? 'registry' : 'web',
  );
  const libraryOpen = showLibrary && activeLens === 'registry';
  const beforeLibrary = useRef<string | null>(null);
  const visibility = useWorkVisibility();
  const [wholeWork, setWholeWork] = useState<WholeWorkDetail | null>(null);
  const [actualSize, setActualSize] = useState(false);
  const [fitPart, setFitPart] = useState(true);
  const [activeSubMode, setActiveSubMode] = useState<LensSubMode | null>(null);
  const [studioTargetId, setStudioTargetId] = useState<string>(initialSearch.studioEntry ?? '');
  const [editorialTargetId, setEditorialTargetId] = useState<string | null>(
    initialSearch.editorialEntry,
  );

  const [leftCollapsed, setLeftCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.innerWidth <= 820,
  );
  const [viewport, setViewport] = useState<ViewportPreset>(() => {
    const width = typeof window !== 'undefined' ? window.innerWidth : 1440;
    return width <= 480 ? '390' : width <= 820 ? '768' : '1440';
  });
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [previewThemeOverride, setPreviewThemeOverride] = useState<'light' | 'dark' | null>(null);
  const [previewSkinOverride, setPreviewSkinOverride] = useState<KaiwuFrozenSkinId | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [lowGpu, setLowGpu] = useState<boolean>(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('params');

  const [projects, setProjects] = useState<ProjectSummaryDto[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const visibleProjects = useMemo(() => projects.filter(item => !visibility.hidden.has(item.projectId)),
    [projects, visibility.hidden]);
  const [openingProject, setOpeningProject] = useState(false);
  const [openFailure, setOpenFailure] = useState<{ id: string | null; reason: string } | null>(null);
  const v36LoadedRef = useRef(false);
  const activeProjectIdRef = useRef('');
  const [selectedPolicyId, setSelectedPolicyId] = useState<PolicyId>(DEFAULT_POLICY_ID);
  const [availablePolicyIds, setAvailablePolicyIds] = useState<PolicyId[]>([
    'standard_v36',
    'flagship_strict_v36',
  ]);
  const [trustRootKeyId, setTrustRootKeyId] = useState<string | null>(null);

  const [contract, setContract] = useState<EUContractGraph | null>(null);
  const [latestWitness, setLatestWitness] = useState<WitnessV36 | null>(null);
  const [witnessVerifiedOffline, setWitnessVerifiedOffline] = useState<boolean>(false);
  const [projectFormat, setProjectFormat] = useState<ProjectFormat>('v36-dual');
  const [projectEu3Projection, setProjectEu3Projection] = useState<Eu3Projection | null>(null);
  const [projectEu3Report, setProjectEu3Report] = useState<EuAssemblyVerificationReport | null>(
    null,
  );
  const [assemblyDocument, setAssemblyDocument] = useState<EuAssemblyDocument | null>(null);
  const [engineeringVerdict, setEngineeringVerdict] = useState<EngineeringVerdict>('UNKNOWN');
  const [visualStatus, setVisualStatus] = useState<VisualReviewStatus>('PENDING');
  const [permissions, setPermissions] = useState<KaiwuPermissions>(DEFAULT_BLOCKED_PERMISSIONS);
  const [tier0Feedback, setTier0Feedback] = useState<Tier0FeedbackState | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [selectedEuId, setSelectedEuId] = useState<string | null>(null);
  const [selectedEu3Eid, setSelectedEu3Eid] = useState<string | null>(null);

  const [components, setComponents] = useState<ComponentManifest[]>(SEED_COMPONENTS);
  const [eu3BaselineManifests, setEu3BaselineManifests] = useState<Eu3BaselineManifestDto[]>([]);
  const [registryCategory, setRegistryCategory] = useState<RegistryCategoryFilter>(initialParts ? 'work-parts' : 'all');
  const [registryQuery, setRegistryQuery] = useState<string>('');
  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(
    initialParts?.id ?? SEED_COMPONENTS[0]?.id ?? null,
  );
  const [selectedEu3BaselineId, setSelectedEu3BaselineId] = useState<string | null>(null);

  const [draftParamsByTarget, setDraftParamsByTarget] = useState<
    Record<string, Record<string, ParamValue>>
  >({});
  const [liveParamCommand, setLiveParamCommand] = useState<{
    euId: string;
    params: Record<string, ParamValue>;
    seq: number;
  } | null>(null);

  const [isPatching, setIsPatching] = useState(false);
  const patchInFlight = useRef(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isManagingAssumptions, setIsManagingAssumptions] = useState(false);
  const [isSubmittingVisualReview, setIsSubmittingVisualReview] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [lastLedger, setLastLedger] = useState<SparseDeltaLedger | null>(null);
  const [exportResult, setExportResult] = useState<ExportArtifactDto | null>(null);
  const [bannerError, setBannerError] = useState<string | { message: string; detail: string } | null>(null);

  const dispatchLiveParams = useCallback(
    (targetId: string, nextParams: Record<string, ParamValue>, themeCandidate?: unknown) => {
      const liveParams = { ...nextParams };
      if (isThemeMode(themeCandidate)) {
        setPreviewThemeOverride(themeCandidate);
      } else {
        delete liveParams.theme;
      }
      setLiveParamCommand((cmd) => ({
        euId: targetId,
        params: liveParams,
        seq: (cmd?.seq ?? 0) + 1,
      }));
    },
    [],
  );

  const applyWitnessState = useCallback(
    (
      witness: WitnessV36 | null,
      verifiedOffline: boolean,
      overrides?: {
        readonly engineering?: EngineeringVerdict;
        readonly visual?: VisualReviewStatus;
        readonly permissions?: KaiwuPermissions;
        readonly tier0?: Tier0FeedbackState | null;
      },
    ) => {
      setLatestWitness(witness);
      setWitnessVerifiedOffline(verifiedOffline);
      setEngineeringVerdict(overrides?.engineering ?? witness?.engineering ?? 'UNKNOWN');
      setVisualStatus(overrides?.visual ?? witness?.visual ?? 'PENDING');
      setPermissions(
        overrides?.permissions ?? witness?.permissions ?? DEFAULT_BLOCKED_PERMISSIONS,
      );
      setTier0Feedback(overrides?.tier0 ?? null);
    },
    [],
  );

  const patchProjectSummary = useCallback(
    (projectId: string, patch: Partial<ProjectSummaryDto>) => {
      setProjects((prev) =>
        prev.map((p) => (p.projectId === projectId ? { ...p, ...patch } : p)),
      );
    },
    [],
  );

  const reportApiError = useCallback((err: unknown, fallbackMessage: string) => {
    if (err instanceof ApiClientError && err.aborted) return;
    if (
      err instanceof ApiClientError &&
      err.status === 403 &&
      err.details &&
      typeof err.details === 'object'
    ) {
      const { target, code, reason } = err.details as Record<string, unknown>;
      if (typeof target === 'string' && typeof code === 'string' && typeof reason === 'string') {
        setBannerError(`${err.message}（${target} · ${code} · ${reason}）`);
        return;
      }
    }
    setBannerError(err instanceof Error ? err.message : fallbackMessage);
  }, []);

  const selectEuNode = useCallback((euId: string | null, focusParams = false) => {
    setSelectedEuId(euId);
    setSelectedEu3Eid(euId);
    if (focusParams) setInspectorTab('params');
  }, []);

  const restoreDraft = (entry: PendingChangeEntry, side: 'before' | 'after') => {
    const current = draftParamsByTarget[entry.targetId];
    if (!current) return;
    const params = webParamsForHistory(entry, current, side);
    if (!params) return;
    setDraftParamsByTarget((prev) => ({ ...prev, [entry.targetId]: params }));
    dispatchLiveParams(entry.targetId, params, params.theme !== current.theme ? params.theme : undefined);
  };
  const pendingChangeset = usePendingChangeset(contract?.revision ?? 'r0', {
    onUndo: (entry) => restoreDraft(entry, 'before'),
    onRedo: (entry) => restoreDraft(entry, 'after'),
  });
  // Poster snapshots reset their own history. The web queue must survive even if
  // a different lens opens a project while a web save is still in flight.
  const posterChangeset = usePendingChangeset();
  const inactiveChangeset = usePendingChangeset();
  const lensChangeset = activeLens === 'web' ? pendingChangeset
    : activeLens === 'graphic' ? posterChangeset : inactiveChangeset;

  const [projectionsByLens, setProjectionsByLens] = useState<
    Partial<Record<ShellLens, Eu3Projection | null>>
  >({});
  const [activeGraphicContext, setGraphicSnapshot] = useState<ActiveGraphicContext | null>(
    null,
  );
  const latestGraphic = useRef<ActiveGraphicContext | null>(null);
  const setActiveGraphicContext = useCallback((next: ActiveGraphicContext | null) => {
    // StudioOpen reports the project identity and the poster editor adds the notebook.
    // Avoid feeding a newly created React element back into the editor on every render.
    const prev = latestGraphic.current;
    const same = prev && next && prev.projectId === next.projectId && prev.baseRev === next.baseRev;
    if (same && prev.notebookNode && !next.notebookNode) return;
    latestGraphic.current = next;
    if (same && prev.incidentCount === next.incidentCount && !!prev.notebookNode === !!next.notebookNode) return;
    setGraphicSnapshot(next);
  }, []);
  useEffect(() => {
    if (activeLens !== 'graphic') setGraphicSnapshot(latestGraphic.current);
  }, [activeLens]);
  const [governTab, setGovernTab] = useState<GovernanceTab>('providers');
  const [manualGovernProjectId, setManualGovernProjectId] = useState<string>(
    initialSearch.studioEntry ?? '',
  );
  const [manualGovernBaseRev, setManualGovernBaseRev] = useState<number>(0);

  const commitHandlersRef = useRef<Partial<Record<ShellLens, () => void | Promise<void>>>>({});
  const lensButtonRefs = useRef<Map<ShellLens, HTMLButtonElement>>(new Map());
  const approvalQueueRef = useRef<QueuedApproval[]>([]);
  const [activeApproval, setActiveApproval] = useState<QueuedApproval | null>(null);

  const requestApproval = useCallback((request: ApprovalRequest): Promise<string | null> => {
    return new Promise<string | null>((resolve) => {
      const entry: QueuedApproval = { request, resolve };
      setActiveApproval((current) => {
        if (!current) return entry;
        approvalQueueRef.current.push(entry);
        return current;
      });
    });
  }, []);

  const handleApprovalResolve = useCallback((code: string | null) => {
    setActiveApproval((current) => {
      current?.resolve(code);
      return approvalQueueRef.current.shift() ?? null;
    });
  }, []);

  const registerLensButton = useCallback((lens: ShellLens, el: HTMLButtonElement | null) => {
    if (el) lensButtonRefs.current.set(lens, el);
    else lensButtonRefs.current.delete(lens);
  }, []);

  const registerLensEu3Projection = useCallback(
    (lens: ShellLens, projection: Eu3Projection | null) => {
      setProjectionsByLens((prev) =>
        prev[lens] === projection ? prev : { ...prev, [lens]: projection },
      );
    },
    [],
  );

  const registerCommitHandler = useCallback(
    (lens: ShellLens, handler: (() => void | Promise<void>) | null) => {
      if (handler) commitHandlersRef.current[lens] = handler;
      else delete commitHandlersRef.current[lens];
    },
    [],
  );

  const exitToWebLens = useCallback((restoreButtonLens?: ShellLens) => {
    setActiveLensState('web');
    setActiveSubMode(null);
    if (restoreButtonLens) {
      queueMicrotask(() => {
        const btn = lensButtonRefs.current.get(restoreButtonLens);
        if (btn?.isConnected) btn.focus();
      });
    }
  }, []);

  const openLibrary = useCallback(() => {
    const url = new URL(window.location.href);
    beforeLibrary.current = url.href;
    for (const key of ['projectId', 'contentDigest', 'studio', 'editorial', 'work', 'componentId']) url.searchParams.delete(key);
    url.searchParams.set('library', 'works');
    window.history.replaceState(window.history.state, '', url.href);
    setShowLibrary(true);
    setActiveLensState('registry');
    setActiveSubMode(null);
  }, []);

  const closeLibrary = useCallback(() => {
    const url = new URL(beforeLibrary.current ?? window.location.href);
    url.searchParams.delete('library');
    window.history.replaceState(window.history.state, '', url.href);
    beforeLibrary.current = null;
    setShowLibrary(false);
  }, []);

  const setActiveLens = useCallback(
    async (
      lens: ShellLens,
      options?: { subMode?: LensSubMode; projectId?: string; focusEid?: string },
    ) => {
      if (activeLens === 'graphic' && lens !== 'graphic' && posterChangeset.isDirty) {
        const confirmed = await requestApproval({
          kind: 'commit', requireCode: false,
          title: '放弃未保存的修改？',
          projectId: activeGraphicContext?.projectId,
          baseRev: activeGraphicContext?.baseRev,
          summary: '离开创作工程会丢弃当前海报的未提交变更。',
          confirmLabel: '放弃并离开', cancelLabel: '继续编辑',
        });
        if (!confirmed) return;
        posterChangeset.clear();
      }
      if (lens !== activeLens) {
        setPreviewThemeOverride(null);
        setLiveParamCommand(null);
      }
      if (libraryOpen) closeLibrary();
      setActiveLensState(lens);
      setActiveSubMode(options?.subMode ?? null);
      if (options?.projectId) {
        if (lens === 'graphic') setStudioTargetId(options.projectId);
        if (lens === 'govern') setManualGovernProjectId(options.projectId);
      }
      if (options?.focusEid) setSelectedEu3Eid(options.focusEid);
      setExportResult(null);
    },
    [activeLens, activeGraphicContext, posterChangeset, requestApproval, libraryOpen, closeLibrary],
  );

  const openGovernance = useCallback((tab: GovernanceTab = 'notebook', focusEid?: string) => {
    setGovernTab(tab);
    void setActiveLens('govern', { subMode: tab, focusEid });
  }, [setActiveLens]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.key !== 'Escape' ||
        activeApproval ||
        activeLens === 'graphic' ||
        (typeof document !== 'undefined' && document.querySelector('dialog[open]'))
      ) {
        return;
      }
      if (activeLens === 'editorial' || activeLens === 'motion') {
        event.preventDefault();
        exitToWebLens(activeLens);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeApproval, activeLens, exitToWebLens]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }, [theme]);

  useEffect(() => {
    return () => {
      v36LoadedRef.current = false;
      api.abortAll();
    };
  }, [api]);

  const openProject = useCallback(
    async (id: string | null, refresh = false) => {
      setOpeningProject(true);
      try {
        if (!api.hasSession()) {
          setOpenFailure({ id, reason: '工作台会话不可用，请从本机控制服务重新打开。' });
          return;
        }
        let items = projects;
        if (refresh) {
          const { data, stale } = await api.listProjects();
          if (!v36LoadedRef.current || stale) return;
          items = sortProjectsByManifestOrder(data.projects);
          setProjects(items);
        }
        const summaryHint = resolveProjectEntry(
          id === null ? items.filter(item => !visibility.hidden.has(item.projectId)) : items, id,
        );
        if (!summaryHint && id === null && items.length) {
          if (!libraryOpen) openLibrary();
          return;
        }
        if (!summaryHint) {
          const reason = id === null
            ? '暂无工程。工程入库后可重新读取。'
            : id ? '列表中没有此工程，请检查编号或选择其他工程。' : '链接中的工程编号为空或重复，请重新选择工程。';
          setOpenFailure({ id, reason });
          return;
        }
        const { projectId } = summaryHint;
        if (pendingChangeset.count > 0) {
          const answer = await requestApproval({
            kind: 'adopt',
            title: '切换工程',
            projectId: activeProjectIdRef.current,
            summary: `打开「${summaryHint.title}」将丢弃 ${pendingChangeset.count} 项未提交变更。`,
            requireCode: false,
            confirmLabel: '放弃变更并切换',
            cancelLabel: '保留变更',
          });
          if (answer === null) return;
        }
        const { data, stale } = await (summaryHint.format === 'standalone-html'
          ? api.getWholeWork(projectId) : api.getProject(projectId));
        if (stale || !v36LoadedRef.current) return;
        const linkedProject = readWorkbenchRoute(window.location.search).projectEntry;
        if ('work' in data) {
          if (!matchesWholeWork(summaryHint, data, window.location.search)) {
            setOpenFailure({ id, reason: '作品与登记版本不一致，请重新读取作品库。' });
            return;
          }
        } else {
          if (data.contract?.projectId !== projectId || summaryHint.format === 'standalone-html') {
            setOpenFailure({ id, reason: '返回的工程编号不一致，未打开。' });
            return;
          }
          if (linkedProject === projectId && !matchesWorkbenchSource(window.location.search, data.assemblyDocument)) {
            setOpenFailure({ id, reason: '链接与本机原稿不一致。请核对数据目录，或从最新登记回执重新打开。' });
            return;
          }
        }
        // Commit the selection, URL and permissions together only after a matching detail response.
        if (id !== null) {
          const fromParts = new URLSearchParams(window.location.search).get('library') === 'components';
          window.history.replaceState(window.history.state, '', projectLocation(window.location.href, id));
          if (libraryOpen || fromParts || summaryHint.format === 'standalone-html') {
            beforeLibrary.current = null;
            setShowLibrary(false);
            exitToWebLens();
          }
        }
        activeProjectIdRef.current = projectId;
        setOpenFailure(null);
        setSelectedProjectId(projectId);
        setExportResult(null);
        setPreviewThemeOverride(null);
        setPreviewSkinOverride(null);
        setWholeWork('work' in data ? data : null);
        setActualSize(false);
        if ('work' in data) {
          setContract(null);
          setProjectFormat('standalone-html');
          setProjectEu3Projection(null);
          setProjectEu3Report(null);
          setAssemblyDocument(null);
          setLiveParamCommand(null);
          setPreviewUrl('');
          applyWitnessState(null, false);
          setLastLedger(null);
          setDraftParamsByTarget({});
          pendingChangeset.clear('r0');
          selectEuNode(null);
          setBannerError(null);
          return;
        }
        const witness = data.latestWitness ?? null;
        setContract(data.contract);
        setProjectEu3Projection(data.eu3Projection ?? null);
        setProjectEu3Report(data.eu3Report ?? null);
        setAssemblyDocument(data.assemblyDocument ?? null);
        setLiveParamCommand(null);
        setProjectFormat(data.format ?? summaryHint?.format ?? 'v36-dual');

        const nextPolicy = data.policyId ?? witness?.policyId ?? summaryHint?.policyId;
        if (nextPolicy) setSelectedPolicyId(nextPolicy);

        applyWitnessState(
          witness,
          Boolean(data.witnessVerifiedOffline),
          witness
            ? {
                engineering: witness.engineering ?? summaryHint?.engineering ?? 'UNKNOWN',
                visual: witness.visual ?? summaryHint?.visual ?? 'PENDING',
                permissions: witness.permissions ??
                  summaryHint?.permissions ?? { ...DEFAULT_BLOCKED_PERMISSIONS },
              }
            : undefined,
        );

        setPreviewUrl(`${data.previewUrl}?rev=${encodeURIComponent(data.contract.revision)}`);
        setLastLedger(null);
        setDraftParamsByTarget({});
        pendingChangeset.clear(data.contract.revision);
        selectEuNode(findPreferredNodeId(data.contract));
        setBannerError(null);
      } catch (err) {
        if (err instanceof ApiClientError && err.aborted) return;
        let reason = '工程读取失败，请检查工作台服务后重试。';
        if (err instanceof ApiClientError) {
          if ([401, 403].includes(err.status)) reason = '没有读取权限，请核对工作台会话。';
          else if (err.code.startsWith('WORK_')) reason = '作品原件缺失或已变化，请核对登记版本。';
          else if (err.code === 'EU_ASSEMBLY_SOURCE_REQUIRED') {
            reason = '请将缺失的装配单恢复到 eu-assemblies 目录，再重新读取。';
          } else if (err.code === 'REVISION_CONFLICT') {
            reason = '原稿或修订已更改。请核对数据目录和登记回执后重新读取。';
          } else if (err.code === 'EU_ASSEMBLY_REJECTED') {
            reason = '装配单校验未通过。请先检查原稿中的单元和关系。';
          }
        }
        setOpenFailure({ id, reason });
      } finally {
        setOpeningProject(false);
      }
    },
    [api, applyWitnessState, pendingChangeset, projects, requestApproval, selectEuNode,
      visibility.hidden, libraryOpen, openLibrary, exitToWebLens],
  );

  const initializeV36 = useCallback(() => {
    v36LoadedRef.current = true;
    void openProject(initialSearch.projectEntry, true);
    if (!api.hasSession()) return;

    void api
      .listRegistry()
      .then(({ data, stale }) => {
        if (!v36LoadedRef.current || stale) return;
        setComponents(data.components);
        if (initialParts && !workComponents(data.components, initialParts.work)
          .some(item => !initialParts.id || item.id === initialParts.id)) {
          setBannerError('未找到链接中的组件。可以重新选择作品来源或重置筛选。');
        }
        if (data.eu3Baseline) {
          setEu3BaselineManifests(data.eu3Baseline);
          setSelectedEu3BaselineId((prev) => prev ?? data.eu3Baseline?.[0]?.id ?? null);
        }
      })
      .catch(() => {});

    void api
      .getHealth()
      .then(({ data, stale }) => {
        if (!v36LoadedRef.current || stale) return;
        if (data.policyIds?.length) setAvailablePolicyIds(data.policyIds);
        if (data.trustRootKeyId) setTrustRootKeyId(data.trustRootKeyId);
      })
      .catch(() => {});
  }, [api, openProject, initialSearch.projectEntry, initialParts]);

  useEffect(() => {
    if (EMBEDDED_STUDIO_LENSES.has(activeLens) || v36LoadedRef.current) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) initializeV36();
    });
    return () => {
      cancelled = true;
    };
  }, [api, initializeV36, activeLens]);

  const workbenchMode: WorkbenchMode = activeLens === 'registry' ? 'registry' : 'projects';

  const filteredComponents = useMemo(() => {
    if (registryCategory === 'eu3-baseline') return [];
    const q = registryQuery.trim().toLowerCase();
    const pool = registryCategory === 'work-parts' ? workComponents(components, workSource) : components;
    return pool.filter(c => {
      if (registryCategory !== 'all' && registryCategory !== 'work-parts' && c.category !== registryCategory) return false;
      return !q || [c.id, c.name, c.description, c.spatialTier, c.sourceWorkId].join(' ').toLowerCase().includes(q) ||
        c.sourceWorkId?.replaceAll('-', '').includes(q.replace(/[- ]/g, ''));
    });
  }, [components, registryCategory, registryQuery, workSource]);

  const selectedEu3Baseline = useMemo<Eu3BaselineManifestDto | null>(() => {
    if (workbenchMode !== 'registry' || registryCategory !== 'eu3-baseline') return null;
    return (
      eu3BaselineManifests.find((item) => item.id === selectedEu3BaselineId) ??
      eu3BaselineManifests[0] ??
      null
    );
  }, [workbenchMode, registryCategory, eu3BaselineManifests, selectedEu3BaselineId]);

  const selectedNode = useMemo(
    () => (contract && selectedEuId ? contract.nodes.find((n) => n.id === selectedEuId) ?? null : null),
    [contract, selectedEuId],
  );

  const activeManifest = useMemo<ComponentManifest | null>(() => {
    if (workbenchMode === 'registry') {
      const pool = registryCategory === 'work-parts' ? filteredComponents : components;
      return pool.find((c) => c.id === selectedComponentId) ?? pool[0] ?? null;
    }
    const regId = selectedNode?.componentRef?.registryId;
    if (!regId) return null;
    return components.find((c) => c.id === regId) ?? findSeedComponent(regId) ?? null;
  }, [workbenchMode, components, filteredComponents, registryCategory, selectedComponentId, selectedNode]);

  const inParts = activeLens === 'registry' && !libraryOpen && registryCategory === 'work-parts';
  usePartLocation(inParts, libraryOpen, workSource, inParts ? activeManifest?.slug : undefined);
  const partSources = useMemo(() => projects
    .filter(item => item.format === 'standalone-html' && item.componentIds?.length)
    .map(item => ({ projectId: item.projectId, title: item.title, count: item.componentIds!.length })), [projects]);

  const selectComponent = (id: string | null) => {
    if (id !== activeManifest?.id) {
      setPreviewThemeOverride(null);
      setLiveParamCommand(null);
    }
    setSelectedComponentId(id);
    setExportResult(null);
    setInspectorTab('params');
  };

  const openParts = (work: string) => {
    if (libraryOpen) closeLibrary();
    setRegistryCategory('work-parts');
    setWorkSource(work);
    setRegistryQuery('');
    selectComponent(workComponents(components, work)[0]?.id ?? null);
    if (window.innerWidth > 820) setLeftCollapsed(false);
  };

  const showingPart = activeLens === 'registry' && !libraryOpen &&
    Boolean(inParts || (registryCategory !== 'eu3-baseline' && activeManifest?.sourceWorkId));

  const activeParamTargetKey =
    workbenchMode === 'registry' && activeManifest
      ? `eu-comp-${activeManifest.slug}`
      : (selectedNode?.id ?? '');

  const baseParams = useMemo(
    () =>
      workbenchMode === 'registry'
        ? defaultParamsFromManifest(activeManifest)
        : defaultParamsFromManifest(activeManifest, selectedNode?.componentRef?.paramOverrides),
    [workbenchMode, activeManifest, selectedNode],
  );

  const currentParams = useMemo(
    () =>
      activeParamTargetKey
        ? { ...baseParams, ...(draftParamsByTarget[activeParamTargetKey] ?? {}) }
        : baseParams,
    [activeParamTargetKey, baseParams, draftParamsByTarget],
  );

  const hasUnsavedChanges = useMemo(() => {
    if (workbenchMode !== 'projects' || !activeParamTargetKey) return false;
    const draft = draftParamsByTarget[activeParamTargetKey];
    return Boolean(draft && Object.entries(draft).some(([k, v]) => baseParams[k] !== v));
  }, [workbenchMode, activeParamTargetKey, draftParamsByTarget, baseParams]);

  const effectivePreviewUrl = workbenchMode === 'registry'
    ? activeManifest ? `${api.previewOrigin}/preview/comp-${activeManifest.slug}` : ''
    : previewUrl;

  const effectiveRevision =
    workbenchMode === 'registry' && activeManifest
      ? `comp-${activeManifest.version}`
      : (contract?.revision ?? 'rev-0001');

  const projectBusy = isPatching || isVerifying || isManagingAssumptions || isSubmittingVisualReview || isExporting;

  const webDrafts = useMemo(() => {
    const pending = new Set(pendingChangeset.entries.filter((item) => item.source === 'web').map((item) => item.targetId));
    return Object.fromEntries(Object.entries(draftParamsByTarget).filter(([id]) => pending.has(id)));
  }, [draftParamsByTarget, pendingChangeset.entries]);

  const handleParamChange = (key: string, value: ParamValue) => {
    if (!activeParamTargetKey || (activeLens === 'web' && patchInFlight.current)) return;
    if (activeLens === 'registry' && activeManifest?.sourceWorkId) setExportResult(null);
    const prevValue = currentParams[key];
    const nextParams = { ...currentParams, [key]: value };
    setDraftParamsByTarget((prev) => ({ ...prev, [activeParamTargetKey]: nextParams }));
    if (activeLens === 'web') {
      pendingChangeset.enqueue({
        source: 'web',
        targetId: activeParamTargetKey,
        targetLabel: selectedNode?.name ?? activeParamTargetKey,
        field: `param:${key}`,
        summary: `${key}: ${String(prevValue ?? '')} → ${String(value)}`,
        before: prevValue,
        after: value,
        coalesceKey: `web:${activeParamTargetKey}:${key}`,
      });
    }
    dispatchLiveParams(activeParamTargetKey, nextParams, key === 'theme' ? value : undefined);
  };

  const handleApplyPhysicsPreset = (preset: PhysicsPresetId) => {
    const presetValues = activeManifest?.physicsPresets[preset];
    if (!presetValues || !activeParamTargetKey || (activeLens === 'web' && patchInFlight.current)) return;
    const nextParams = { ...currentParams, ...presetValues };
    setDraftParamsByTarget((prev) => ({ ...prev, [activeParamTargetKey]: nextParams }));
    if (activeLens === 'web') {
      pendingChangeset.enqueue({
        source: 'web',
        targetId: activeParamTargetKey,
        targetLabel: selectedNode?.name ?? activeParamTargetKey,
        field: 'physicsPreset',
        summary: `应用物理预设 ${preset}`,
        after: preset,
        payload: { before: currentParams, after: nextParams },
      });
    }
    dispatchLiveParams(activeParamTargetKey, nextParams, presetValues.theme);
  };

  const requireControlSession = (message: string): boolean => {
    if (api.hasSession()) return true;
    setBannerError(message);
    return false;
  };

  const handleCommitPatch = useCallback(async (targets: readonly string[]) => {
    if (!contract || isSubmittingVisualReview || patchInFlight.current) return;
    const change = buildWebDraftPatch(contract, webDrafts, targets);
    if (!change) {
      setBannerError('草稿目标已锁定或不可用，未写入任何变更。请核对待提交节点。');
      return;
    }
    if (!requireControlSession('当前处于纯静态开发视图，请经 Control Server (4360) 打开以回写契约。')) {
      return;
    }

    patchInFlight.current = true;
    setIsPatching(true);
    setBannerError(null);
    try {
      const { data, stale } = await api.patchProject(contract.projectId, change);
      if (stale) return;
      setContract(data.contract);
      applyWitnessState(null, false);
      setLastLedger(data.deltaLedger);
      setPreviewUrl(data.previewUrl);
      setDraftParamsByTarget((prev) => {
        const next = { ...prev };
        for (const id of change.writeSet) delete next[id];
        return next;
      });
      setLiveParamCommand((cmd) => cmd && change.writeSet.includes(cmd.euId) ? null : cmd);
      pendingChangeset.clear(data.contract.revision, change.writeSet);
      patchProjectSummary(data.contract.projectId, {
        revision: data.contract.revision,
        admission: 'BLOCKED',
        engineering: 'UNKNOWN',
        visual: 'PENDING',
        permissions: DEFAULT_BLOCKED_PERMISSIONS,
        witnessVerifiedOffline: false,
        openAssumptions: data.contract.assumptions.filter((a) => a.status === 'open').length,
      });
    } catch (err) {
      // These responses reject the patch before publishing a new revision.
      // A lost response is different. Do not tell users it is safe to replay it.
      if (err instanceof ApiClientError && !err.aborted &&
          ['VERIFICATION_FAILED', 'VERIFICATION_TIMEOUT', 'PATCH_VERIFICATION_FAILED', 'REVISION_CONFLICT'].includes(err.code)) {
        const message = err.code === 'REVISION_CONFLICT'
          ? '工程已有新修订。草稿已保留，请先核对最新版本。'
          : err.code === 'PATCH_VERIFICATION_FAILED'
            ? '变更未通过工程检查。草稿已保留，请核对未通过项。'
            : '保存前的实机检查未完成。草稿已保留，可重试回写。';
        const details = err.details === undefined ? '' : JSON.stringify(err.details, null, 2);
        setBannerError({ message, detail: [err.code, err.message, details].filter(Boolean).join('\n') });
      } else {
        reportApiError(err, '回写契约失败。');
      }
    } finally {
      patchInFlight.current = false;
      setIsPatching(false);
    }
  }, [
    api,
    applyWitnessState,
    contract,
    webDrafts,
    isSubmittingVisualReview,
    patchProjectSummary,
    pendingChangeset,
    reportApiError,
  ]);

  useEffect(() => {
    registerCommitHandler('web', async () => {
      if (!contract || patchInFlight.current || isSubmittingVisualReview) return;
      const items = pendingChangeset.summarize().items.filter((item) => item.source === 'web');
      if (!items.length) return;
      const lockedIds = contract.nodes
        .filter((n) => n.mutable === 'LOCKED')
        .map((n) => n.name || n.id);
      const result = await requestApproval({
        kind: 'commit',
        projectId: contract.projectId,
        baseRev: contract.revision,
        summary: `即将把 ${items.length} 项本地草稿参数合并回写至项目契约。`,
        changes: items.map((item) => ({
          target: item.targetId,
          label: item.label,
          before: item.before !== undefined ? String(item.before) : undefined,
          after: item.summary,
        })),
        preservedLockedIds: lockedIds.slice(0, 8),
        requireCode: false,
        confirmLabel: '确认写入',
      });
      if (result) await handleCommitPatch(items.map((item) => item.targetId));
    });
    return () => registerCommitHandler('web', null);
  }, [contract, handleCommitPatch, isSubmittingVisualReview, pendingChangeset, registerCommitHandler, requestApproval]);

  const triggerCommitReview = useCallback(() => {
    void commitHandlersRef.current[activeLens]?.();
  }, [activeLens]);

  const handleRunVerify = async () => {
    if (!contract || isSubmittingVisualReview) return;
    if (!requireControlSession('请经 Control Server (4360) 启动工作台后再执行实机证伪。')) return;
    setIsVerifying(true);
    setExportResult(null);
    setBannerError(null);
    try {
      const { data, stale } = await api.verifyProject(contract.projectId, {
        policyId: selectedPolicyId,
      });
      if (stale) return;
      const nextWitness = data.witness;
      if (data.reactVerification && !data.reactVerification.witnessVerifiedOffline) {
        setBannerError(
          `React 源码复验未通过。待读取有效凭证后再导出。 ${data.reactVerification.error.message}`,
        );
      }
      const verifiedOffline = Boolean(data.witnessVerifiedOffline);
      const nextEngineering: EngineeringVerdict = nextWitness.engineering ?? 'UNKNOWN';
      const nextVisual: VisualReviewStatus = nextWitness.visual ?? 'PENDING';
      const nextPermissions: KaiwuPermissions =
        nextWitness.permissions ?? DEFAULT_BLOCKED_PERMISSIONS;

      applyWitnessState(nextWitness, verifiedOffline, {
        engineering: nextEngineering,
        visual: nextVisual,
        permissions: nextPermissions,
      });
      setInspectorTab('gates');
      patchProjectSummary(contract.projectId, {
        admission: nextWitness.admission,
        policyId: nextWitness.policyId ?? selectedPolicyId,
        engineering: nextEngineering,
        visual: nextVisual,
        permissions: nextPermissions,
        witnessVerifiedOffline: verifiedOffline,
      });
    } catch (err) {
      reportApiError(err, '实机证伪执行失败。');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleManageAssumption = async (
    action: 'confirm' | 'confirm_all' | 'reset',
    assumptionId?: string,
  ) => {
    if (!contract || isSubmittingVisualReview) return;
    if (!requireControlSession('请经 Control Server (4360) 启动工作台后管理假设台账。')) return;
    setIsManagingAssumptions(true);
    setBannerError(null);
    try {
      const { data, stale } = await api.manageAssumptions(contract.projectId, {
        action,
        assumptionId,
        expectedRevision: contract.revision,
      });
      if (stale) return;
      const nextWitness = data.witness ?? null;
      const nextRevision = data.revision ?? nextWitness?.snapshotRevision ?? contract.revision;
      const verifiedOffline = Boolean(data.witnessVerifiedOffline);
      const nextEngineering: EngineeringVerdict =
        data.engineering ?? nextWitness?.engineering ?? 'UNKNOWN';
      const nextVisual: VisualReviewStatus = data.visual ?? nextWitness?.visual ?? 'PENDING';
      const nextPermissions: KaiwuPermissions =
        data.permissions ?? nextWitness?.permissions ?? DEFAULT_BLOCKED_PERMISSIONS;
      const nextAdmission: AdmissionStatus =
        data.admission ?? nextWitness?.admission ?? 'BLOCKED';

      setContract((prev) =>
        prev ? { ...prev, revision: nextRevision, assumptions: data.assumptions } : prev,
      );
      applyWitnessState(nextWitness, verifiedOffline, {
        engineering: nextEngineering,
        visual: nextVisual,
        permissions: nextPermissions,
        tier0:
          nextWitness?.adjudicationTier === 'tier0_readjudicate'
            ? {
                issuedAt: nextWitness.issuedAt,
                reusedObservationFromRev: nextWitness.reusedObservationFromRev ?? null,
                admission: nextWitness.admission,
                productionExport: nextPermissions.productionExport,
              }
            : null,
      });
      patchProjectSummary(contract.projectId, {
        revision: nextRevision,
        admission: nextAdmission,
        engineering: nextEngineering,
        visual: nextVisual,
        permissions: nextPermissions,
        witnessVerifiedOffline: verifiedOffline,
        openAssumptions: data.assumptions.filter((a) => a.status === 'open').length,
      });
    } catch (err) {
      reportApiError(err, '假设状态更新失败。');
    } finally {
      setIsManagingAssumptions(false);
    }
  };

  const handleSubmitVisualReview = async (
    status: VisualReviewDecision,
    reviewer: string,
    notes: string,
  ) => {
    if (
      !contract ||
      !api.hasSession() ||
      isSubmittingVisualReview ||
      isVerifying ||
      isPatching ||
      isManagingAssumptions
    ) {
      return;
    }
    const { projectId, revision: expectedRevision } = contract;
    if (activeProjectIdRef.current !== projectId) return;
    setIsSubmittingVisualReview(true);
    setBannerError(null);
    try {
      const { data, stale } = await api.submitVisualReview(projectId, {
        expectedRevision,
        status,
        reviewer,
        notes,
      });
      if (stale) return;
      const {
        witness,
        revision,
        visual,
        engineering,
        permissions: nextPermissions,
        witnessVerifiedOffline: verified,
      } = data;
      patchProjectSummary(projectId, {
        revision,
        visual,
        engineering,
        permissions: nextPermissions,
        witnessVerifiedOffline: verified,
        admission: witness.admission,
      });
      if (activeProjectIdRef.current !== projectId) return;
      setContract(data.contract);
      applyWitnessState(witness, verified, {
        engineering,
        visual,
        permissions: nextPermissions,
      });
      if (!nextPermissions.productionExport) setExportResult(null);
      if (revision !== expectedRevision) {
        setPreviewUrl(
          `${api.previewOrigin}/preview/${encodeURIComponent(projectId)}?rev=${encodeURIComponent(revision)}`,
        );
      }
    } catch (err) {
      if (activeProjectIdRef.current === projectId) {
        reportApiError(err, '视觉签收提交失败。');
      }
    } finally {
      setIsSubmittingVisualReview(false);
    }
  };

  const downloadOriginal = async () => {
    if (!wholeWork || projectBusy || openingProject) return;
    setIsExporting(true);
    setBannerError(null);
    try { await downloadWholeWork(api, wholeWork); }
    catch (error) { reportApiError(error, '无法下载 HTML 原作。'); }
    finally { setIsExporting(false); }
  };

  const handleRunExport = async (target: 'react-source' | 'single-file-html') => {
    if (workbenchMode === 'projects' && (!contract || isSubmittingVisualReview || openingProject)) return;
    if (workbenchMode === 'registry' && !activeManifest) return;
    if (!requireControlSession('请经 Control Server (4360) 启动工作台后触发源码导出。')) return;
    setIsExporting(true);
    setExportResult(null);
    setBannerError(null);
    try {
      const payload =
        workbenchMode === 'registry' && activeManifest
          ? { componentId: activeManifest.id, paramOverrides: currentParams, target }
          : { projectId: contract?.projectId ?? selectedProjectId, target };
      const { data, stale } = await api.exportArtifact(payload);
      if (!stale) setExportResult(data);
    } catch (err) {
      reportApiError(err, '产物导出失败。');
    } finally {
      setIsExporting(false);
    }
  };

  const nativeProjectTheme = useMemo(
    () =>
      isThemeMode(assemblyDocument?.theme)
        ? assemblyDocument.theme
        : resolveProjectNativeTheme(contract, components),
    [assemblyDocument, contract, components],
  );
  const previewSkin: KaiwuFrozenSkinId =
    previewSkinOverride ??
    (assemblyDocument?.skin && isKaiwuFrozenSkinId(assemblyDocument.skin)
      ? assemblyDocument.skin
      : 'kaiwu-paper');
  const registryTheme = activeManifest?.shellMeta?.defaultHtmlAttrs?.['data-theme'];
  const previewTheme =
    previewThemeOverride ??
    (workbenchMode === 'registry'
      ? registryTheme === 'dark'
        ? 'dark'
        : 'light'
      : nativeProjectTheme);
  const simulation = useMemo(
    () => ({ theme: previewTheme, reducedMotion, lowGpu }),
    [previewTheme, reducedMotion, lowGpu],
  );

  const webEu3Projection = useMemo<Eu3Projection | null>(
    () => projectEu3Projection ?? (contract ? projectContractToEu3(contract) : null),
    [projectEu3Projection, contract],
  );
  const activeEu3Projection = projectionsByLens[activeLens] ?? webEu3Projection;

  const governProjectId = activeGraphicContext?.projectId || manualGovernProjectId.trim();
  const governBaseRev = activeGraphicContext?.baseRev ?? manualGovernBaseRev;
  const incidentCount = activeGraphicContext?.incidentCount ?? 0;

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      setPreviewThemeOverride(next);
      return next;
    });
  }, []);

  const shellHostValue = useMemo<ShellHostContextValue>(
    () => ({
      activeLens,
      setActiveLens,
      activeSubMode,
      setActiveSubMode,
      theme,
      setTheme,
      toggleTheme,
      reducedMotion,
      lowGpu,
      requestApproval,
      pendingChangeset: lensChangeset,
      registerCommitHandler,
      triggerCommitReview,
      registerLensEu3Projection,
      activeEu3Projection,
      selectedEu3Eid: activeLens === 'web' ? selectedEuId : selectedEu3Eid,
      setSelectedEu3Eid,
      openGovernance,
      activeProjectId: governProjectId,
      activeBaseRev: governBaseRev,
      activeGraphicContext,
      setActiveGraphicContext,
      incidentCount,
      exitToWebLens,
    }),
    [
      activeLens,
      setActiveLens,
      activeSubMode,
      theme,
      toggleTheme,
      reducedMotion,
      lowGpu,
      requestApproval,
      lensChangeset,
      registerCommitHandler,
      triggerCommitReview,
      registerLensEu3Projection,
      activeEu3Projection,
      selectedEuId,
      selectedEu3Eid,
      openGovernance,
      governProjectId,
      governBaseRev,
      activeGraphicContext,
      incidentCount,
      exitToWebLens,
    ],
  );

  const bodyStyle = { '--kw-left-col': leftCollapsed ? '44px' : '264px' } as CSSProperties;
  const openInspectorTab = (tab: InspectorTab) => {
    if (activeLens !== 'web' && activeLens !== 'registry') setActiveLens('web');
    setInspectorTab(tab);
    if (window.innerWidth <= 820) {
      window.requestAnimationFrame(() => {
        const target = document.querySelector<HTMLButtonElement>('.kw-pane-right [role=tab][aria-selected=true]');
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({ block: 'start' });
      });
    }
  };

  return (
    <ShellHostContext.Provider value={shellHostValue}>
      <div className="kw-shell" data-active-lens={activeLens}>
        <TopBar
          activeLens={activeLens}
          onSelectLens={setActiveLens}
          registerLensButton={registerLensButton}
          pendingCount={posterChangeset.count}
          incidentCount={incidentCount}
          onOpenEditorial={() => setActiveLens('editorial')}
          onOpenStudio={() => setActiveLens('graphic')}
          mode={workbenchMode}
          onModeChange={(nextMode) => setActiveLens(nextMode === 'registry' ? 'registry' : 'web')}
          projects={visibleProjects}
          library={{
            open: libraryOpen, original: Boolean(wholeWork), openLibrary, closeLibrary, actualSize, setActualSize,
            download: () => void downloadOriginal(),
            hiddenTitle: visibility.hidden.has(selectedProjectId)
              ? projects.find(item => item.projectId === selectedProjectId)?.title : undefined,
          }}
          selectedProjectId={selectedProjectId}
          onSelectProject={(id) => void openProject(id)}
          openingProject={openingProject}
          projectBusy={projectBusy}
          projectUnavailable={!contract}
          selectedPolicyId={selectedPolicyId}
          onSelectPolicyId={setSelectedPolicyId}
          availablePolicyIds={availablePolicyIds}
          viewport={viewport}
          onViewportChange={setViewport}
          part={showingPart ? {
            fit: fitPart, setFit: setFitPart,
            open: activeManifest?.sourceWorkId ? () => void openProject(activeManifest.sourceWorkId!) : undefined,
          } : undefined}
          theme={theme}
          onToggleTheme={toggleTheme}
          previewSkin={previewSkin}
          onPreviewSkinChange={setPreviewSkinOverride}
          reducedMotion={reducedMotion}
          onToggleReducedMotion={() => setReducedMotion((prev) => !prev)}
          lowGpu={lowGpu}
          onToggleLowGpu={() => setLowGpu((prev) => !prev)}
          latestWitness={latestWitness}
          engineering={engineeringVerdict}
          visual={visualStatus}
          isVerifying={isVerifying}
          onRunVerify={() => void handleRunVerify()}
          onOpenGates={() => openInspectorTab('gates')}
          onOpenExport={() => openInspectorTab('assumptions')}
        />

        <div className="kw-workspace-root">
          {bannerError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs border-b border-[var(--kw-border)]"
              style={{ background: 'var(--kw-fail-bg)', color: 'var(--kw-fail)' }}
            >
              <div className="flex items-start gap-1.5 min-w-0">
                <AlertCircle size={14} className="shrink-0" aria-hidden="true" />
                {typeof bannerError === 'string' ? (
                  <span className="min-w-0 [overflow-wrap:anywhere]">{bannerError}</span>
                ) : (
                  <div className="min-w-0">
                    <span>{bannerError.message}</span>
                    <details>
                      <summary className="cursor-pointer">查看错误详情</summary>
                      <pre className="kw-mono max-h-32 overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere]">{bannerError.detail}</pre>
                    </details>
                  </div>
                )}
              </div>
              <button
                type="button"
                aria-label="关闭错误提示"
                title="关闭错误提示"
                className="kw-btn p-1 shrink-0"
                onClick={() => setBannerError(null)}
              >
                <X size={12} />
              </button>
            </div>
          )}

          <main
            className={`kw-lens-stage ${
              EMBEDDED_STUDIO_LENSES.has(activeLens) ? 'kw-lens-stage--embedded' : ''
            }`}
            data-lens={activeLens}
            aria-label={`${LENS_ARIA_LABELS[activeLens]}镜头舞台`}
          >
            {(activeLens === 'web' || libraryOpen || inParts) && openFailure && (
              <ProjectOpenNotice
                failure={openFailure}
                compact={Boolean(contract || wholeWork || libraryOpen)}
                busy={projectBusy || openingProject}
                connected={api.hasSession()}
                canSwitch={projects.some((project) => project.projectId !== openFailure.id)}
                onRetry={() => api.hasSession() ? void openProject(openFailure.id, true) : window.location.reload()}
              />
            )}
            {libraryOpen && (
              <WorksShelf projects={projects} hidden={visibility.hidden} onSave={visibility.save}
                busy={projectBusy || openingProject} onOpen={id => void openProject(id)}
                onOpenParts={entry => openParts(entry.projectId)} />
            )}
            {activeLens === 'web' && wholeWork && (
              <WholeWorkStage current={wholeWork} origin={api.previewOrigin} actualSize={actualSize} />
            )}
            {((activeLens === 'web' && !wholeWork && (contract || !openFailure)) ||
              (activeLens === 'registry' && !libraryOpen)) && (
              <div
                className="kw-body flex-1"
                style={bodyStyle}
                aria-busy={activeLens === 'web' && openingProject}
                inert={activeLens === 'web' && openingProject}
              >
                <LeftExplorer
                  mode={workbenchMode}
                  collapsed={leftCollapsed}
                  onToggleCollapse={() => setLeftCollapsed((prev) => !prev)}
                  contract={contract}
                  selectedEuId={selectedEuId}
                  onSelectEu={(euId) => selectEuNode(euId, true)}
                  components={filteredComponents}
                  totalComponentsCount={components.length}
                  onOpenLibrary={showingPart ? undefined : openLibrary}
                  workCount={visibleProjects.length}
                  parts={{ sources: partSources, source: workSource, onFilter: openParts }}
                  selectedComponentId={workbenchMode === 'registry' ? activeManifest?.id ?? null : selectedComponentId}
                  onSelectComponent={selectComponent}
                  registryCategory={registryCategory}
                  onRegistryCategoryChange={category => {
                    if (category === 'work-parts') openParts('');
                    else { setRegistryCategory(category); setExportResult(null); }
                  }}
                  registryQuery={registryQuery}
                  onRegistryQueryChange={query => { setRegistryQuery(query); if (inParts) setExportResult(null); }}
                  eu3Projection={webEu3Projection}
                  eu3BaselineManifests={eu3BaselineManifests}
                  selectedEu3BaselineId={selectedEu3BaselineId}
                  onSelectEu3Baseline={(baselineId) => {
                    setSelectedEu3BaselineId(baselineId);
                    setInspectorTab('params');
                  }}
                />

                <PreviewStage
                  suspended={false}
                  isPatching={isPatching}
                  webDrafts={workbenchMode === 'projects' ? webDrafts :
                    activeManifest?.sourceWorkId ? { [activeParamTargetKey]: currentParams } : undefined}
                  previewOrigin={api.previewOrigin}
                  previewUrl={effectivePreviewUrl}
                  revision={effectiveRevision}
                  viewport={viewport}
                  fitComponent={showingPart && fitPart}
                  componentTitle={showingPart ? activeManifest?.name ?? '无匹配组件' : undefined}
                  selectedEu3Unit={showingPart ? null : undefined}
                  selectedEuId={showingPart ? null : workbenchMode === 'projects' ? selectedEuId : activeParamTargetKey || null}
                  simulation={simulation}
                  previewThemeOverride={previewThemeOverride}
                  previewSkin={showingPart ? undefined : previewSkin}
                  previewSkinOverride={showingPart ? null : previewSkinOverride}
                  skinTargetEuId={showingPart ? activeParamTargetKey : webEu3Projection?.rootEid ?? contract?.rootId ?? null}
                  liveParamCommand={liveParamCommand}
                  onSelectEuFromPreview={(euId) => {
                    if (workbenchMode === 'projects') selectEuNode(euId, true);
                  }}
                  onAppearanceFromPreview={({ skin, theme }) => {
                    if (workbenchMode !== 'projects' || projectFormat !== 'eu3-assembly') return;
                    if (skin) setPreviewSkinOverride(skin);
                    if (theme) setPreviewThemeOverride(theme);
                  }}
                  onInspectProvenance={() => setInspectorTab('assumptions')}
                />

                <RightInspector
                  mode={workbenchMode}
                  activeTab={showingPart && inspectorTab === 'gates' ? 'params' : inspectorTab}
                  onTabChange={setInspectorTab}
                  contract={showingPart ? null : contract}
                  selectedNode={showingPart ? null : selectedNode}
                  activeManifest={activeManifest}
                  currentParams={currentParams}
                  hasUnsavedChanges={hasUnsavedChanges}
                  isPatching={isPatching}
                  lastLedger={lastLedger}
                  onParamChange={handleParamChange}
                  onApplyPhysicsPreset={handleApplyPhysicsPreset}
                  onCommitPatch={() => selectedNode && void handleCommitPatch([selectedNode.id])}
                  latestWitness={latestWitness}
                  witnessVerifiedOffline={witnessVerifiedOffline}
                  selectedPolicyId={selectedPolicyId}
                  trustRootKeyId={trustRootKeyId}
                  projectFormat={projectFormat}
                  eu3Projection={webEu3Projection}
                  eu3Report={projectEu3Report}
                  assemblyDocument={assemblyDocument}
                  previewSkin={previewSkin}
                  selectedEu3Baseline={selectedEu3Baseline}
                  engineering={engineeringVerdict}
                  visual={visualStatus}
                  permissions={permissions}
                  tier0Feedback={tier0Feedback}
                  isVerifying={isVerifying}
                  onRunVerify={() => void handleRunVerify()}
                  isSubmittingVisualReview={isSubmittingVisualReview}
                  onSubmitVisualReview={(status, reviewer, notes) =>
                    void handleSubmitVisualReview(status, reviewer, notes)
                  }
                  isManagingAssumptions={isManagingAssumptions}
                  onManageAssumption={(action, assumptionId) =>
                    void handleManageAssumption(action, assumptionId)
                  }
                  exportResult={exportResult}
                  isExporting={isExporting}
                  onRunExport={(target) => void handleRunExport(target)}
                />
              </div>
            )}

            {activeLens === 'graphic' && (
              <StudioOpen
                api={api}
                initialId={studioTargetId}
                close={() => {
                  posterChangeset.clear();
                  exitToWebLens('graphic');
                }}
              />
            )}

            {(activeLens === 'editorial' || activeLens === 'motion') && (
              <EditorialEntry
                initialId={editorialTargetId}
                close={() => {
                  if (activeLens === 'editorial') setEditorialTargetId(null);
                  exitToWebLens(activeLens);
                }}
              />
            )}

            {activeLens === 'govern' && (
              <GovernLensWorkspace
                api={api}
                bodyStyle={bodyStyle}
                leftCollapsed={leftCollapsed}
                onToggleCollapse={() => setLeftCollapsed((prev) => !prev)}
                contract={contract}
                selectedEuId={selectedEuId}
                onSelectEu={(euId) => selectEuNode(euId)}
                filteredComponents={filteredComponents}
                totalComponentsCount={components.length}
                selectedComponentId={selectedComponentId}
                onSelectComponent={setSelectedComponentId}
                registryCategory={registryCategory}
                onRegistryCategoryChange={setRegistryCategory}
                registryQuery={registryQuery}
                onRegistryQueryChange={setRegistryQuery}
                governTab={governTab}
                onSelectTab={(tab) => {
                  setGovernTab(tab);
                  setActiveSubMode(tab);
                }}
                activeGraphicContext={activeGraphicContext}
                manualGovernProjectId={manualGovernProjectId}
                onChangeManualProjectId={setManualGovernProjectId}
                governProjectId={governProjectId}
                governBaseRev={governBaseRev}
                onChangeManualBaseRev={setManualGovernBaseRev}
                onOpenGraphicLens={(projectId) =>
                  setActiveLens('graphic', projectId ? { projectId } : undefined)
                }
              />
            )}
          </main>
        </div>

        <BoundaryApprovalSheet
          open={activeApproval !== null}
          request={activeApproval?.request ?? null}
          onResolve={handleApprovalResolve}
        />
      </div>
    </ShellHostContext.Provider>
  );
}
