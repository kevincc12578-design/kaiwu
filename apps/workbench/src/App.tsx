import type {
  ChangeInputEU,
  ComponentCategory,
  ComponentManifest,
  EUContractGraph,
  ParamValue,
  PhysicsPresetId,
  ScopedProofWitness,
  SparseDeltaLedger,
} from '@kaiwu/core-contracts';
import { AlertCircle, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { LeftExplorer } from './components/LeftExplorer.js';
import { PreviewStage } from './components/PreviewStage.js';
import { RightInspector, type InspectorTab } from './components/RightInspector.js';
import { TopBar, type ViewportPreset, type WorkbenchMode } from './components/TopBar.js';
import { cloneSeedProjects } from './fixtures/seed-projects.js';
import { SEED_COMPONENTS, findSeedComponent } from './fixtures/seed-registry.js';
import {
  ApiClientError,
  WorkbenchApiClient,
  type ExportArtifactDto,
  type ProjectSummaryDto,
} from './lib/api-client.js';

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
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [lowGpu, setLowGpu] = useState<boolean>(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('params');

  const [projects, setProjects] = useState<ProjectSummaryDto[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('flagship-atelier-os');
  const [contract, setContract] = useState<EUContractGraph | null>(null);
  const [latestWitness, setLatestWitness] = useState<ScopedProofWitness | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>(
    `${api.previewOrigin}/preview/flagship-atelier-os`,
  );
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
    async (projectId: string) => {
      if (!api.hasSession()) {
        const local = cloneSeedProjects().find((p) => p.projectId === projectId) ?? null;
        setContract(local);
        setLatestWitness(null);
        setPreviewUrl(`${api.previewOrigin}/preview/${projectId}`);
        const firstCompNode = local?.nodes.find((n) => n.componentRef && n.mutable !== 'LOCKED');
        setSelectedEuId(firstCompNode?.id ?? local?.rootId ?? null);
        return;
      }
      try {
        const { data, stale } = await api.getProject(projectId);
        if (stale) return;
        setContract(data.contract);
        setLatestWitness(data.latestWitness);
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

  // 初始载入项目索引与组件库
  useEffect(() => {
    if (!api.hasSession()) return;
    let active = true;
    void (async () => {
      try {
        const [projRes, regRes] = await Promise.all([api.listProjects(), api.listRegistry()]);
        if (!active) return;
        if (!projRes.stale && projRes.data.projects.length > 0) {
          setProjects(projRes.data.projects);
          const firstId = projRes.data.projects[0]?.projectId ?? 'v34-code-xr';
          setSelectedProjectId(firstId);
          await loadProjectDetail(firstId);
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
    setSelectedProjectId(projectId);
    setExportResult(null);
    void loadProjectDetail(projectId);
  };

  const handleParamChange = (key: string, value: ParamValue) => {
    if (!activeParamTargetKey) return;
    const nextParams = { ...currentParams, [key]: value };
    setDraftParamsByTarget((prev) => ({
      ...prev,
      [activeParamTargetKey]: nextParams,
    }));
    setLiveParamCommand((prev) => ({
      euId: activeParamTargetKey,
      params: nextParams,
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
    setLiveParamCommand((prev) => ({
      euId: activeParamTargetKey,
      params: nextParams,
      seq: (prev?.seq ?? 0) + 1,
    }));
  };

  const handleCommitPatch = async () => {
    if (!contract || !selectedNode || !selectedNode.componentRef) return;
    if (!api.hasSession()) {
      setBannerError('当前处于纯静态开发视图，请经 Control Server (4350) 打开以回写契约。');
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
      };
      const { data, stale } = await api.patchProject(contract.projectId, change);
      if (stale) return;
      setContract(data.contract);
      setLatestWitness(null);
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
    if (!contract) return;
    if (!api.hasSession()) {
      setBannerError('请经 Control Server (4350) 启动工作台后再执行实机证伪。');
      return;
    }
    setIsVerifying(true);
    setBannerError(null);
    try {
      const { data, stale } = await api.verifyProject(contract.projectId);
      if (stale) return;
      setLatestWitness(data.witness);
      setInspectorTab('gates');
      setProjects((prev) =>
        prev.map((p) =>
          p.projectId === contract.projectId
            ? { ...p, admission: data.witness.admission }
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
    if (!contract) return;
    if (!api.hasSession()) {
      setBannerError('请经 Control Server (4350) 启动工作台后管理假设台账。');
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
      setContract((prev) => (prev ? { ...prev, assumptions: data.assumptions } : prev));
      setLatestWitness(data.witness);
      setProjects((prev) =>
        prev.map((p) =>
          p.projectId === contract.projectId
            ? {
                ...p,
                admission: data.admission,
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

  const handleRunExport = async (target: 'react-source' | 'single-file-html') => {
    if (!api.hasSession()) {
      setBannerError('请经 Control Server (4350) 启动工作台后触发源码导出。');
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

  const simulation = useMemo(
    () => ({ theme, reducedMotion, lowGpu }),
    [theme, reducedMotion, lowGpu],
  );

  const bodyStyle = {
    '--kw-left-col': leftCollapsed ? '44px' : '260px',
  } as CSSProperties;

  return (
    <div className="kw-shell">
      <TopBar
        mode={mode}
        onModeChange={(nextMode) => {
          setMode(nextMode);
          setExportResult(null);
        }}
        projects={projects}
        selectedProjectId={selectedProjectId}
        onSelectProject={handleSelectProject}
        viewport={viewport}
        onViewportChange={setViewport}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        reducedMotion={reducedMotion}
        onToggleReducedMotion={() => setReducedMotion((prev) => !prev)}
        lowGpu={lowGpu}
        onToggleLowGpu={() => setLowGpu((prev) => !prev)}
        latestWitness={latestWitness}
        isVerifying={isVerifying}
        onRunVerify={() => void handleRunVerify()}
        onOpenExport={() => setInspectorTab('assumptions')}
      />

      <div className="relative flex flex-col min-h-0">
        {bannerError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs border-b border-[var(--kw-border)]"
            style={{
              background: 'color-mix(in srgb, var(--kw-fail) 10%, var(--kw-surface))',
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
            selectedComponentId={selectedComponentId}
            onSelectComponent={(compId) => {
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
            isVerifying={isVerifying}
            onRunVerify={() => void handleRunVerify()}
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
