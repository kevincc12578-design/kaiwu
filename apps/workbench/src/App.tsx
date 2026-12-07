import type {
  AdmissionStatus,
  ChangeInputEU,
  ComponentCategory,
  ComponentManifest,
  EUContractGraph,
  ParamValue,
  PhysicsPresetId,
  SparseDeltaLedger,
} from '@kaiwu/core-contracts';
import { AlertCircle, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { LeftExplorer } from './components/LeftExplorer.js';
import { PreviewStage } from './components/PreviewStage.js';
import {
  RightInspector,
  type InspectorTab,
  type Tier0FeedbackState,
} from './components/RightInspector.js';
import { TopBar, type ViewportPreset, type WorkbenchMode } from './components/TopBar.js';
import { cloneSeedProjects } from './fixtures/seed-projects.js';
import { SEED_COMPONENTS, findSeedComponent } from './fixtures/seed-registry.js';
import {
  ApiClientError,
  DEFAULT_BLOCKED_PERMISSIONS,
  DEFAULT_POLICY_ID,
  WorkbenchApiClient,
  type EngineeringVerdict,
  type ExportArtifactDto,
  type KaiwuPermissions,
  type PolicyId,
  type ProjectSummaryDto,
  type TemplateFormat,
  type VisualReviewDecision,
  type VisualReviewStatus,
  type WitnessV36,
} from './lib/api-client.js';

function resolveProjectNativeTheme(
  contract: EUContractGraph | null,
  components: ComponentManifest[],
): 'light' | 'dark' {
  const componentRef =
    contract?.nodes.find((node) => node.id === contract.rootId)?.componentRef ??
    contract?.nodes.find((node) => node.componentRef)?.componentRef;
  const theme = componentRef?.paramOverrides?.theme;
  if (theme === 'light' || theme === 'dark') return theme;

  const defaultTheme = components.find((component) => component.id === componentRef?.registryId)
    ?.shellMeta?.defaultHtmlAttrs?.['data-theme'];
  if (defaultTheme === 'light' || defaultTheme === 'dark') return defaultTheme;

  return contract?.recipeId === 'tactile-editorial' ? 'dark' : 'light';
}

function defaultParamsFromManifest(
  manifest: ComponentManifest | null,
  overrides?: Record<string, ParamValue>,
): Record<string, ParamValue> {
  if (!manifest) return { ...(overrides ?? {}) };
  const result: Record<string, ParamValue> = {};
  for (const ctrl of manifest.controls) {
    result[ctrl.key] = overrides?.[ctrl.key] ?? ctrl.defaultValue;
  }
  return result;
}

function sortProjectsByManifestOrder(items: ProjectSummaryDto[]): ProjectSummaryDto[] {
  return [...items].sort((a, b) => {
    const orderA =
      typeof a.sortOrder === 'number' && Number.isFinite(a.sortOrder)
        ? a.sortOrder
        : Number.MAX_SAFE_INTEGER;
    const orderB =
      typeof b.sortOrder === 'number' && Number.isFinite(b.sortOrder)
        ? b.sortOrder
        : Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    return 0;
  });
}

export function App() {
  const apiRef = useRef<WorkbenchApiClient | null>(null);
  if (!apiRef.current) {
    apiRef.current = new WorkbenchApiClient();
  }
  const api = apiRef.current;

  const [mode, setMode] = useState<WorkbenchMode>('projects');
  const [leftCollapsed, setLeftCollapsed] = useState<boolean>(false);
  const [viewport, setViewport] = useState<ViewportPreset>('1440');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [previewThemeOverride, setPreviewThemeOverride] = useState<'light' | 'dark' | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [lowGpu, setLowGpu] = useState<boolean>(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('params');

  const [projects, setProjects] = useState<ProjectSummaryDto[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const activeProjectId = useRef('');
  const [selectedPolicyId, setSelectedPolicyId] = useState<PolicyId>(DEFAULT_POLICY_ID);
  const [availablePolicyIds, setAvailablePolicyIds] = useState<PolicyId[]>([
    'standard_v36',
    'flagship_strict_v36',
  ]);
  const [trustRootKeyId, setTrustRootKeyId] = useState<string | null>(null);

  const [contract, setContract] = useState<EUContractGraph | null>(null);
  const [latestWitness, setLatestWitness] = useState<WitnessV36 | null>(null);
  const [witnessVerifiedOffline, setWitnessVerifiedOffline] = useState<boolean>(false);
  const [projectFormat, setProjectFormat] = useState<TemplateFormat>('v36-dual');
  const [engineeringVerdict, setEngineeringVerdict] = useState<EngineeringVerdict>('UNKNOWN');
  const [visualStatus, setVisualStatus] = useState<VisualReviewStatus>('PENDING');
  const [permissions, setPermissions] = useState<KaiwuPermissions>(DEFAULT_BLOCKED_PERMISSIONS);
  const [tier0Feedback, setTier0Feedback] = useState<Tier0FeedbackState | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [selectedEuId, setSelectedEuId] = useState<string | null>(null);

  const [components, setComponents] = useState<ComponentManifest[]>(SEED_COMPONENTS);
  const [registryCategory, setRegistryCategory] = useState<ComponentCategory | 'all'>('all');
  const [registryQuery, setRegistryQuery] = useState<string>('');
  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(
    SEED_COMPONENTS[0]?.id ?? null,
  );

  // 本地未提交参数草稿与下发序列号
  const [draftParamsByTarget, setDraftParamsByTarget] = useState<
    Record<string, Record<string, ParamValue>>
  >({});
  const [liveParamCommand, setLiveParamCommand] = useState<{
    euId: string;
    params: Record<string, ParamValue>;
    seq: number;
  } | null>(null);

  const [isPatching, setIsPatching] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isManagingAssumptions, setIsManagingAssumptions] = useState(false);
  const [isSubmittingVisualReview, setIsSubmittingVisualReview] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [lastLedger, setLastLedger] = useState<SparseDeltaLedger | null>(null);
  const [exportResult, setExportResult] = useState<ExportArtifactDto | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  // 同步文档主题属性
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }, [theme]);

  // 卸载时终止挂起请求
  useEffect(() => {
    return () => api.abortAll();
  }, [api]);

  const loadProjectDetail = useCallback(
    async (projectId: string, summaryHint?: ProjectSummaryDto | null) => {
      if (!projectId) return;
      activeProjectId.current = projectId;
      if (!api.hasSession()) {
        const local = cloneSeedProjects().find((p) => p.projectId === projectId) ?? null;
        setContract(local);
        setPreviewThemeOverride(null);
        setLiveParamCommand(null);
        setLatestWitness(null);
        setWitnessVerifiedOffline(false);
        setEngineeringVerdict('UNKNOWN');
        setVisualStatus('PENDING');
        setPermissions(DEFAULT_BLOCKED_PERMISSIONS);
        setProjectFormat(summaryHint?.format ?? 'v36-dual');
        setTier0Feedback(null);
        setPreviewUrl(`${api.previewOrigin}/preview/${projectId}`);
        const firstCompNode = local?.nodes.find((n) => n.componentRef && n.mutable !== 'LOCKED');
        setSelectedEuId(firstCompNode?.id ?? local?.rootId ?? null);
        return;
      }
      try {
        const { data, stale } = await api.getProject(projectId);
        if (stale) return;
        const witness = data.latestWitness ?? null;
        setContract(data.contract);
        setPreviewThemeOverride(null);
        setLiveParamCommand(null);
        setLatestWitness(witness);
        setWitnessVerifiedOffline(Boolean(data.witnessVerifiedOffline));
        setProjectFormat(data.format ?? summaryHint?.format ?? 'v36-dual');

        const nextPolicy = data.policyId ?? witness?.policyId ?? summaryHint?.policyId;
        if (nextPolicy) {
          setSelectedPolicyId(nextPolicy);
        }

        if (witness) {
          setEngineeringVerdict(witness.engineering ?? summaryHint?.engineering ?? 'UNKNOWN');
          setVisualStatus(witness.visual ?? summaryHint?.visual ?? 'PENDING');
          setPermissions(
            witness.permissions ?? summaryHint?.permissions ?? { ...DEFAULT_BLOCKED_PERMISSIONS },
          );
        } else {
          setEngineeringVerdict('UNKNOWN');
          setVisualStatus('PENDING');
          setPermissions(DEFAULT_BLOCKED_PERMISSIONS);
        }

        setTier0Feedback(null);
        setPreviewUrl(`${data.previewUrl}?rev=${encodeURIComponent(data.contract.revision)}`);
        setLastLedger(null);
        setDraftParamsByTarget({});
        const preferredNode = data.contract.nodes.find(
          (n) => n.componentRef && n.mutable !== 'LOCKED',
        );
        setSelectedEuId(preferredNode?.id ?? data.contract.rootId);
        setBannerError(null);
      } catch (err) {
        if (err instanceof ApiClientError && err.aborted) return;
        setBannerError(err instanceof Error ? err.message : '读取项目契约失败。');
      }
    },
    [api],
  );

  // 初始载入项目索引、健康元信息与组件库
  useEffect(() => {
    if (!api.hasSession()) return;
    let active = true;
    void (async () => {
      try {
        const [projRes, regRes] = await Promise.all([api.listProjects(), api.listRegistry()]);
        if (!active) return;

        // 异步读取健康元信息（策略列表与信任根 Key ID），失败不阻塞主界面
        void api
          .getHealth()
          .then(({ data, stale }) => {
            if (!active || stale) return;
            if (data.policyIds && data.policyIds.length > 0) {
              setAvailablePolicyIds(data.policyIds);
            }
            if (data.trustRootKeyId) {
              setTrustRootKeyId(data.trustRootKeyId);
            }
          })
          .catch(() => {
            // 保持默认策略列表与空 trustRootKeyId
          });

        if (!projRes.stale && projRes.data.projects.length > 0) {
          const ordered = sortProjectsByManifestOrder(projRes.data.projects);
          setProjects(ordered);
          const leadProject = ordered[0];
          if (leadProject) {
            setSelectedProjectId(leadProject.projectId);
            await loadProjectDetail(leadProject.projectId, leadProject);
          }
        }
        if (!regRes.stale) {
          setComponents(regRes.data.components);
        }
      } catch (err) {
        if (err instanceof ApiClientError && err.aborted) return;
        if (active) {
          setBannerError(err instanceof Error ? err.message : '工作台初始化通信失败。');
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [api, loadProjectDetail]);

  // 组件库筛选（支持 API 检索或离线筛选）
  const filteredComponents = useMemo(() => {
    const q = registryQuery.trim().toLowerCase();
    return components.filter((c) => {
      if (registryCategory !== 'all' && c.category !== registryCategory) return false;
      if (q.length > 0) {
        const hay = `${c.id} ${c.name} ${c.description} ${c.spatialTier}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [components, registryCategory, registryQuery]);

  const selectedNode = useMemo(() => {
    if (!contract || !selectedEuId) return null;
    return contract.nodes.find((n) => n.id === selectedEuId) ?? null;
  }, [contract, selectedEuId]);

  const activeManifest = useMemo<ComponentManifest | null>(() => {
    if (mode === 'registry') {
      return components.find((c) => c.id === selectedComponentId) ?? components[0] ?? null;
    }
    if (!selectedNode?.componentRef) return null;
    return (
      components.find((c) => c.id === selectedNode.componentRef?.registryId) ??
      findSeedComponent(selectedNode.componentRef.registryId) ??
      null
    );
  }, [mode, components, selectedComponentId, selectedNode]);

  const activeParamTargetKey = useMemo(() => {
    if (mode === 'registry' && activeManifest) {
      return `eu-comp-${activeManifest.slug}`;
    }
    return selectedNode?.id ?? '';
  }, [mode, activeManifest, selectedNode]);

  const baseParams = useMemo(() => {
    if (mode === 'registry') {
      return defaultParamsFromManifest(activeManifest);
    }
    return defaultParamsFromManifest(activeManifest, selectedNode?.componentRef?.paramOverrides);
  }, [mode, activeManifest, selectedNode]);

  const currentParams = useMemo(() => {
    if (!activeParamTargetKey) return baseParams;
    return {
      ...baseParams,
      ...(draftParamsByTarget[activeParamTargetKey] ?? {}),
    };
  }, [activeParamTargetKey, baseParams, draftParamsByTarget]);

  const hasUnsavedChanges = useMemo(() => {
    if (mode !== 'projects' || !activeParamTargetKey) return false;
    const draft = draftParamsByTarget[activeParamTargetKey];
    if (!draft) return false;
    return Object.entries(draft).some(([k, v]) => baseParams[k] !== v);
  }, [mode, activeParamTargetKey, draftParamsByTarget, baseParams]);

  const effectivePreviewUrl = useMemo(() => {
    if (mode === 'registry' && activeManifest) {
      return `${api.previewOrigin}/preview/comp-${activeManifest.slug}`;
    }
    return previewUrl;
  }, [mode, activeManifest, api.previewOrigin, previewUrl]);

  const effectiveRevision = useMemo(() => {
    if (mode === 'registry' && activeManifest) {
      return `comp-${activeManifest.version}`;
    }
    return contract?.revision ?? 'rev-0001';
  }, [mode, activeManifest, contract]);

  const handleSelectProject = (projectId: string) => {
    if (!projectId) return;
    setSelectedProjectId(projectId);
    setExportResult(null);
    const summaryHint = projects.find((p) => p.projectId === projectId) ?? null;
    void loadProjectDetail(projectId, summaryHint);
  };

  const handleParamChange = (key: string, value: ParamValue) => {
    if (!activeParamTargetKey) return;
    const nextParams = { ...currentParams, [key]: value };
    setDraftParamsByTarget((prev) => ({
      ...prev,
      [activeParamTargetKey]: nextParams,
    }));
    const params = { ...nextParams };
    if (key === 'theme' && (value === 'light' || value === 'dark')) {
      setPreviewThemeOverride(value);
    } else {
      delete params.theme;
    }
    setLiveParamCommand((prev) => ({
      euId: activeParamTargetKey,
      params,
      seq: (prev?.seq ?? 0) + 1,
    }));
  };

  const handleApplyPhysicsPreset = (preset: PhysicsPresetId) => {
    if (!activeManifest || !activeParamTargetKey) return;
    const presetValues = activeManifest.physicsPresets[preset];
    if (!presetValues) return;
    const nextParams = { ...currentParams, ...presetValues };
    setDraftParamsByTarget((prev) => ({
      ...prev,
      [activeParamTargetKey]: nextParams,
    }));
    const params = { ...nextParams };
    if (presetValues.theme === 'light' || presetValues.theme === 'dark') {
      setPreviewThemeOverride(presetValues.theme);
    } else {
      delete params.theme;
    }
    setLiveParamCommand((prev) => ({
      euId: activeParamTargetKey,
      params,
      seq: (prev?.seq ?? 0) + 1,
    }));
  };

  const handleCommitPatch = async () => {
    if (!contract || !selectedNode || !selectedNode.componentRef || isSubmittingVisualReview) return;
    if (!api.hasSession()) {
      setBannerError('当前处于纯静态开发视图，请经 Control Server (4360) 打开以回写契约。');
      return;
    }

    setIsPatching(true);
    setBannerError(null);
    try {
      const change: ChangeInputEU = {
        projectId: contract.projectId,
        expectedBaseRevision: contract.revision,
        writeSet: [selectedNode.id],
        impactRefs: [selectedNode.id],
        advisoryReferences: [],
        nodePatches: [
          {
            op: 'update',
            nodeId: selectedNode.id,
            partial: {
              componentRef: {
                ...selectedNode.componentRef,
                paramOverrides: currentParams,
              },
            },
          },
        ],
        atomPatches: [],
        actorRole: 'patch_agent',
        stylePatches: [],
        edgePatches: [],
      };
      const { data, stale } = await api.patchProject(contract.projectId, change);
      if (stale) return;
      setContract(data.contract);
      setLatestWitness(null);
      setWitnessVerifiedOffline(false);
      setEngineeringVerdict('UNKNOWN');
      setVisualStatus('PENDING');
      setPermissions(DEFAULT_BLOCKED_PERMISSIONS);
      setTier0Feedback(null);
      setLastLedger(data.deltaLedger);
      setPreviewUrl(data.previewUrl);
      setDraftParamsByTarget((prev) => {
        const next = { ...prev };
        delete next[selectedNode.id];
        return next;
      });
      setProjects((prev) =>
        prev.map((p) =>
          p.projectId === data.contract.projectId
            ? {
                ...p,
                revision: data.contract.revision,
                admission: 'BLOCKED',
                engineering: 'UNKNOWN',
                visual: 'PENDING',
                permissions: DEFAULT_BLOCKED_PERMISSIONS,
                witnessVerifiedOffline: false,
                openAssumptions: data.contract.assumptions.filter((a) => a.status === 'open').length,
              }
            : p,
        ),
      );
    } catch (err) {
      if (err instanceof ApiClientError && err.aborted) return;
      setBannerError(err instanceof Error ? err.message : '回写契约失败。');
    } finally {
      setIsPatching(false);
    }
  };

  const handleRunVerify = async () => {
    if (!contract || isSubmittingVisualReview) return;
    if (!api.hasSession()) {
      setBannerError('请经 Control Server (4360) 启动工作台后再执行实机证伪。');
      return;
    }
    setIsVerifying(true);
    setBannerError(null);
    try {
      const { data, stale } = await api.verifyProject(contract.projectId, {
        policyId: selectedPolicyId,
      });
      if (stale) return;
      const nextWitness = data.witness;
      const verifiedOffline = Boolean(data.witnessVerifiedOffline);
      const nextEngineering: EngineeringVerdict = nextWitness.engineering ?? 'UNKNOWN';
      const nextVisual: VisualReviewStatus = nextWitness.visual ?? 'PENDING';
      const nextPermissions: KaiwuPermissions =
        nextWitness.permissions ?? DEFAULT_BLOCKED_PERMISSIONS;
      const nextPolicyId: PolicyId = nextWitness.policyId ?? selectedPolicyId;

      setLatestWitness(nextWitness);
      setWitnessVerifiedOffline(verifiedOffline);
      setEngineeringVerdict(nextEngineering);
      setVisualStatus(nextVisual);
      setPermissions(nextPermissions);
      setTier0Feedback(null);
      setInspectorTab('gates');
      setProjects((prev) =>
        prev.map((p) =>
          p.projectId === contract.projectId
            ? {
                ...p,
                admission: nextWitness.admission,
                policyId: nextPolicyId,
                engineering: nextEngineering,
                visual: nextVisual,
                permissions: nextPermissions,
                witnessVerifiedOffline: verifiedOffline,
              }
            : p,
        ),
      );
    } catch (err) {
      if (err instanceof ApiClientError && err.aborted) return;
      setBannerError(err instanceof Error ? err.message : '实机证伪执行失败。');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleManageAssumption = async (
    action: 'confirm' | 'confirm_all' | 'reset',
    assumptionId?: string,
  ) => {
    if (!contract || isSubmittingVisualReview) return;
    if (!api.hasSession()) {
      setBannerError('请经 Control Server (4360) 启动工作台后管理假设台账。');
      return;
    }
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
      const nextAdmission: AdmissionStatus = data.admission ?? nextWitness?.admission ?? 'BLOCKED';

      setContract((prev) =>
        prev ? { ...prev, revision: nextRevision, assumptions: data.assumptions } : prev,
      );
      setLatestWitness(nextWitness);
      setWitnessVerifiedOffline(verifiedOffline);
      setEngineeringVerdict(nextEngineering);
      setVisualStatus(nextVisual);
      setPermissions(nextPermissions);

      if (nextWitness?.adjudicationTier === 'tier0_readjudicate') {
        setTier0Feedback({
          issuedAt: nextWitness.issuedAt,
          reusedObservationFromRev: nextWitness.reusedObservationFromRev ?? null,
          admission: nextWitness.admission,
          productionExport: nextPermissions.productionExport,
        });
      } else {
        setTier0Feedback(null);
      }

      setProjects((prev) =>
        prev.map((p) =>
          p.projectId === contract.projectId
            ? {
                ...p,
                revision: nextRevision,
                admission: nextAdmission,
                engineering: nextEngineering,
                visual: nextVisual,
                permissions: nextPermissions,
                witnessVerifiedOffline: verifiedOffline,
                openAssumptions: data.assumptions.filter((a) => a.status === 'open').length,
              }
            : p,
        ),
      );
    } catch (err) {
      if (err instanceof ApiClientError && err.aborted) return;
      setBannerError(err instanceof Error ? err.message : '假设状态更新失败。');
    } finally {
      setIsManagingAssumptions(false);
    }
  };

  const handleSubmitVisualReview = async (status: VisualReviewDecision, reviewer: string, notes: string) => {
    if (!contract || !api.hasSession() || isSubmittingVisualReview || isVerifying || isPatching || isManagingAssumptions) return;
    const { projectId, revision: expectedRevision } = contract;
    if (activeProjectId.current !== projectId) return;
    setIsSubmittingVisualReview(true);
    setBannerError(null);
    try {
      const { data, stale } = await api.submitVisualReview(projectId, { expectedRevision, status, reviewer, notes });
      if (stale) return;
      const { witness, revision, visual, engineering, permissions: nextPermissions, witnessVerifiedOffline: verified } = data;
      setProjects((previous) => previous.map((project) => project.projectId === projectId ? {
        ...project, revision, visual, engineering, permissions: nextPermissions, witnessVerifiedOffline: verified,
        admission: witness.admission,
      } : project));
      if (activeProjectId.current !== projectId) return;
      setContract(data.contract);
      setLatestWitness(witness);
      setWitnessVerifiedOffline(verified);
      setEngineeringVerdict(engineering);
      setVisualStatus(visual);
      setPermissions(nextPermissions);
      setTier0Feedback(null);
      if (!nextPermissions.productionExport) setExportResult(null);
      if (revision !== expectedRevision) {
        setPreviewUrl(`${api.previewOrigin}/preview/${encodeURIComponent(projectId)}?rev=${encodeURIComponent(revision)}`);
      }
    } catch (err) {
      if (activeProjectId.current !== projectId || (err instanceof ApiClientError && err.aborted)) return;
      setBannerError(err instanceof Error ? err.message : '视觉签收提交失败。');
    } finally {
      setIsSubmittingVisualReview(false);
    }
  };

  const handleRunExport = async (target: 'react-source' | 'single-file-html') => {
    if (mode === 'projects' && isSubmittingVisualReview) return;
    if (!api.hasSession()) {
      setBannerError('请经 Control Server (4360) 启动工作台后触发源码导出。');
      return;
    }
    setIsExporting(true);
    setBannerError(null);
    try {
      const payload =
        mode === 'registry' && activeManifest
          ? { componentId: activeManifest.id, paramOverrides: currentParams, target }
          : { projectId: contract?.projectId ?? selectedProjectId, target };
      const { data, stale } = await api.exportArtifact(payload);
      if (stale) return;
      setExportResult(data);
    } catch (err) {
      if (err instanceof ApiClientError && err.aborted) return;
      setBannerError(err instanceof Error ? err.message : '产物导出失败。');
    } finally {
      setIsExporting(false);
    }
  };

  const nativeProjectTheme = useMemo(() => resolveProjectNativeTheme(contract, components), [contract, components]);
  const registryTheme = activeManifest?.shellMeta?.defaultHtmlAttrs?.['data-theme'];
  const previewTheme = previewThemeOverride ?? (
    mode === 'registry' ? (registryTheme === 'dark' ? 'dark' : 'light') : nativeProjectTheme
  );
  const simulation = useMemo(
    () => ({ theme: previewTheme, reducedMotion, lowGpu }),
    [previewTheme, reducedMotion, lowGpu],
  );

  const bodyStyle = {
    '--kw-left-col': leftCollapsed ? '44px' : '260px',
  } as CSSProperties;

  return (
    <div className="kw-shell">
      <TopBar
        mode={mode}
        onModeChange={(nextMode) => {
          if (nextMode !== mode) {
            setPreviewThemeOverride(null);
            setLiveParamCommand(null);
          }
          setMode(nextMode);
          setExportResult(null);
        }}
        projects={projects}
        selectedProjectId={selectedProjectId}
        onSelectProject={handleSelectProject}
        selectedPolicyId={selectedPolicyId}
        onSelectPolicyId={setSelectedPolicyId}
        availablePolicyIds={availablePolicyIds}
        viewport={viewport}
        onViewportChange={setViewport}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        reducedMotion={reducedMotion}
        onToggleReducedMotion={() => setReducedMotion((prev) => !prev)}
        lowGpu={lowGpu}
        onToggleLowGpu={() => setLowGpu((prev) => !prev)}
        latestWitness={latestWitness}
        engineering={engineeringVerdict}
        visual={visualStatus}
        isVerifying={isVerifying}
        onRunVerify={() => void handleRunVerify()}
        onOpenGates={() => setInspectorTab('gates')}
        onOpenExport={() => setInspectorTab('assumptions')}
      />

      <div className="relative flex flex-col min-h-0">
        {bannerError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs border-b border-[var(--kw-border)]"
            style={{
              background: 'var(--kw-fail-bg)',
              color: 'var(--kw-fail)',
            }}
          >
            <div className="flex items-center gap-1.5">
              <AlertCircle size={14} />
              <span>{bannerError}</span>
            </div>
            <button
              type="button"
              aria-label="关闭错误提示"
              className="kw-btn p-1"
              onClick={() => setBannerError(null)}
            >
              <X size={12} />
            </button>
          </div>
        )}

        <div className="kw-body flex-1" style={bodyStyle}>
          <LeftExplorer
            mode={mode}
            collapsed={leftCollapsed}
            onToggleCollapse={() => setLeftCollapsed((prev) => !prev)}
            contract={contract}
            selectedEuId={selectedEuId}
            onSelectEu={(euId) => {
              setSelectedEuId(euId);
              setInspectorTab('params');
            }}
            components={filteredComponents}
            totalComponentsCount={components.length}
            selectedComponentId={selectedComponentId}
            onSelectComponent={(compId) => {
              if (compId !== activeManifest?.id) {
                setPreviewThemeOverride(null);
                setLiveParamCommand(null);
              }
              setSelectedComponentId(compId);
              setExportResult(null);
              setInspectorTab('params');
            }}
            registryCategory={registryCategory}
            onRegistryCategoryChange={setRegistryCategory}
            registryQuery={registryQuery}
            onRegistryQueryChange={setRegistryQuery}
          />

          <PreviewStage
            previewOrigin={api.previewOrigin}
            previewUrl={effectivePreviewUrl}
            revision={effectiveRevision}
            viewport={viewport}
            selectedEuId={mode === 'projects' ? selectedEuId : activeParamTargetKey || null}
            simulation={simulation}
            previewThemeOverride={previewThemeOverride}
            liveParamCommand={liveParamCommand}
            onSelectEuFromPreview={(euId) => {
              if (mode === 'projects') {
                setSelectedEuId(euId);
                setInspectorTab('params');
              }
            }}
          />

          <RightInspector
            mode={mode}
            activeTab={inspectorTab}
            onTabChange={setInspectorTab}
            contract={contract}
            selectedNode={selectedNode}
            activeManifest={activeManifest}
            currentParams={currentParams}
            hasUnsavedChanges={hasUnsavedChanges}
            isPatching={isPatching}
            lastLedger={lastLedger}
            onParamChange={handleParamChange}
            onApplyPhysicsPreset={handleApplyPhysicsPreset}
            onCommitPatch={() => void handleCommitPatch()}
            latestWitness={latestWitness}
            witnessVerifiedOffline={witnessVerifiedOffline}
            selectedPolicyId={selectedPolicyId}
            trustRootKeyId={trustRootKeyId}
            projectFormat={projectFormat}
            engineering={engineeringVerdict}
            visual={visualStatus}
            permissions={permissions}
            tier0Feedback={tier0Feedback}
            isVerifying={isVerifying}
            onRunVerify={() => void handleRunVerify()}
            isSubmittingVisualReview={isSubmittingVisualReview}
            onSubmitVisualReview={(status, reviewer, notes) => void handleSubmitVisualReview(status, reviewer, notes)}
            isManagingAssumptions={isManagingAssumptions}
            onManageAssumption={(action, assumptionId) =>
              void handleManageAssumption(action, assumptionId)
            }
            exportResult={exportResult}
            isExporting={isExporting}
            onRunExport={(target) => void handleRunExport(target)}
          />
        </div>
      </div>
    </div>
  );
}
