import {
  EU3_VISUAL_BUCKET_META,
  toEu3VisualBucket,
  type Eu3Unit,
  type KaiwuFrozenSkinId,
  type ParamValue,
} from '@kaiwu/core-contracts';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  Link2,
  Lock,
  Radio,
  Undo2,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useOptionalShellHost } from '../lib/pending-changeset.js';
import {
  PreviewChannelBridge,
  type HandshakeStatus,
  type PreviewSimulationState,
  type PreviewTelemetryState,
} from '../lib/preview-channel.js';
import type { ViewportPreset } from './TopBar.js';

export interface PreviewStageProps {
  suspended?: boolean;
  previewOrigin: string;
  previewUrl: string;
  revision: string;
  viewport: ViewportPreset;
  selectedEuId: string | null;
  simulation: PreviewSimulationState;
  previewThemeOverride: PreviewSimulationState['theme'] | null;
  previewSkin?: KaiwuFrozenSkinId;
  previewSkinOverride?: KaiwuFrozenSkinId | null;
  skinTargetEuId?: string | null;
  liveParamCommand: { euId: string; params: Record<string, ParamValue>; seq: number } | null;
  onSelectEuFromPreview: (euId: string) => void;
  /** 可选直接注入的选中 EU 3.0 单元；未传时自动从 ShellHostContext 匹配 */
  selectedEu3Unit?: Eu3Unit | null;
  /** 可选跳转来源/假设检视器回调 */
  onInspectProvenance?: () => void;
}

const VIEWPORT_DIMENSIONS: Record<ViewportPreset, { width: number; height: number }> = {
  '1440': { width: 1440, height: 900 },
  '768': { width: 768, height: 1024 },
  '390': { width: 390, height: 844 },
};

export function PreviewStage(props: PreviewStageProps) {
  const {
    suspended = false,
    previewOrigin,
    previewUrl,
    revision,
    viewport,
    selectedEuId,
    simulation,
    previewThemeOverride,
    previewSkin,
    previewSkinOverride = null,
    skinTargetEuId = null,
    liveParamCommand,
    onSelectEuFromPreview,
    selectedEu3Unit,
    onInspectProvenance,
  } = props;

  const shellHost = useOptionalShellHost();

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const stageBodyRef = useRef<HTMLDivElement | null>(null);
  const bridgeRef = useRef<PreviewChannelBridge | null>(null);
  const onSelectRef = useRef(onSelectEuFromPreview);
  onSelectRef.current = onSelectEuFromPreview;

  const [handshakeStatus, setHandshakeStatus] = useState<HandshakeStatus>('idle');
  const [telemetry, setTelemetry] = useState<PreviewTelemetryState>({
    activeWebGLContexts: 0,
    scrollProgress: 0,
  });
  const [availableWidth, setAvailableWidth] = useState<number>(960);
  const [iframeReady, setIframeReady] = useState(false);
  const canPreview = !suspended && Boolean(previewUrl);
  const src = canPreview && iframeReady ? previewUrl : undefined;

  // 预览子文档不能参与主页面的 load 等待。后台标签页可能暂停动画帧。
  useEffect(() => {
    if (!canPreview || typeof window === 'undefined' || typeof document === 'undefined') {
      setIframeReady(false);
      return;
    }
    let frame: number;
    let timer: number;
    const ready = () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      setIframeReady(true);
    };
    const schedule = () => {
      frame = window.requestAnimationFrame(ready);
      timer = window.setTimeout(ready, 80);
    };
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule, { once: true });
    return () => {
      window.removeEventListener('load', schedule);
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [canPreview]);

  // 监测舞台可用宽度，按需等比缩放视口帧，避免出现外层横向溢出
  useEffect(() => {
    const el = stageBodyRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateWidth = () => {
      setAvailableWidth(Math.max(320, el.clientWidth - 32));
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // 在子文档发起握手前绑定，挂起时同步释放端口与监听器。
  useLayoutEffect(() => {
    if (!src) return;
    const bridge = new PreviewChannelBridge({
      previewOrigin,
      onSelectEu: (euId) => onSelectRef.current(euId),
      onTelemetry: (next) => setTelemetry(next),
      onStatusChange: (status) => setHandshakeStatus(status),
    });
    bridgeRef.current = bridge;
    bridge.prepare(iframeRef.current, revision);
    return () => {
      bridge.dispose();
      bridgeRef.current = null;
      setTelemetry({ activeWebGLContexts: 0, scrollProgress: 0 });
    };
  }, [previewOrigin, src, revision]);

  // 同步高亮节点
  useEffect(() => {
    bridgeRef.current?.highlightEu(selectedEuId);
  }, [previewOrigin, src, revision, selectedEuId]);

  // 同步环境模拟参数（含 theme / reducedMotion / lowGpu）
  useEffect(() => {
    const simulationEnabled =
      previewThemeOverride !== null ||
      previewSkinOverride !== null ||
      simulation.reducedMotion ||
      simulation.lowGpu;
    bridgeRef.current?.setSimulation(simulation, simulationEnabled);
  }, [previewOrigin, src, revision, simulation, previewThemeOverride, previewSkinOverride]);

  // 经 MessageChannel SET_PARAMS 实时下发冻结皮肤与主题到 4361 沙箱（零重载防闪烁、严格通过协议 Schema）
  const isEu3AssemblyStage = Boolean(
    shellHost?.activeEu3Projection?.units.some((unit) => unit.domainSource === 'eu3_assembly'),
  );
  useEffect(() => {
    if (!previewSkin) return;
    if (previewSkinOverride === null && !isEu3AssemblyStage) return;
    const targetEuId =
      skinTargetEuId ||
      shellHost?.activeEu3Projection?.rootEid ||
      selectedEuId ||
      '__kaiwu_root__';
    bridgeRef.current?.setParams(targetEuId, {
      skin: previewSkin,
      theme: simulation.theme,
    });
  }, [
    previewOrigin,
    src,
    revision,
    previewSkin,
    previewSkinOverride,
    isEu3AssemblyStage,
    skinTargetEuId,
    shellHost?.activeEu3Projection?.rootEid,
    selectedEuId,
    simulation.theme,
  ]);

  // 实时同步滑块参数到隔离预览
  useEffect(() => {
    if (!liveParamCommand) return;
    bridgeRef.current?.setParams(liveParamCommand.euId, liveParamCommand.params);
  }, [previewOrigin, src, revision, liveParamCommand]);

  const resolvedUnit = useMemo<Eu3Unit | null>(() => {
    if (selectedEu3Unit !== undefined) return selectedEu3Unit;
    const projection = shellHost?.activeEu3Projection;
    if (!projection) return null;
    const targetId = shellHost?.selectedEu3Eid ?? selectedEuId;
    if (!targetId) return null;
    return (
      projection.units.find(
        (u) => u.identity.eid === targetId || u.identity.oid === targetId,
      ) ?? null
    );
  }, [selectedEu3Unit, shellHost?.activeEu3Projection, shellHost?.selectedEu3Eid, selectedEuId]);

  const lockGuard = resolvedUnit?.traits.lockGuard;
  const isLocked = lockGuard?.mutability === 'LOCKED';
  const lockRationale =
    lockGuard?.rationale?.trim() || '存量受保护锁区，修改须经显式解锁或边界核准';

  const provenance = resolvedUnit?.traits.provenance;
  const sourceCount =
    provenance?.sourceRefs.length ?? resolvedUnit?.guard.sourceRefs.length ?? 0;
  const unitIncidentCount = provenance?.incidentRuleRefs?.length ?? 0;

  const visualBucket = resolvedUnit ? toEu3VisualBucket(resolvedUnit.guard.status) : null;
  const bucketMeta = visualBucket ? EU3_VISUAL_BUCKET_META[visualBucket] : null;

  const pendingChangeset = shellHost?.pendingChangeset ?? null;
  const pendingCount = pendingChangeset?.count ?? 0;
  const totalIncidents = Math.max(unitIncidentCount, shellHost?.incidentCount ?? 0);

  const showCalmGuardBar =
    pendingCount > 0 ||
    isLocked ||
    sourceCount > 0 ||
    totalIncidents > 0 ||
    visualBucket !== null;

  const dim = VIEWPORT_DIMENSIONS[viewport];
  const scale = Math.min(1, availableWidth / dim.width);
  const scaledHeight = Math.round(dim.height * scale);

  const handleIframeLoad = () => {
    bridgeRef.current?.connect(iframeRef.current, revision);
  };

  return (
    <main className="kw-pane-stage" aria-label="隔离预览主舞台">
      {/* 顶条 1：隔离信道与视口遥测 */}
      <div className="kw-stage-telemetry">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 kw-mono text-[var(--kw-ink)]">
            <Lock size={11} className="text-[var(--kw-pass)]" />
            {previewOrigin}
          </span>
          <span
            className={`kw-badge ${
              handshakeStatus === 'connected'
                ? 'kw-badge-pass'
                : handshakeStatus === 'error'
                  ? 'kw-badge-fail'
                  : 'kw-badge-muted'
            }`}
          >
            <Radio size={10} />
            {handshakeStatus === 'connected'
              ? 'MessageChannel 已握手'
              : handshakeStatus === 'handshaking'
                ? '握手中…'
                : '等待隔离载入'}
          </span>
          {selectedEuId && (
            <span className="kw-mono truncate" title={`当前选中 EU: ${selectedEuId}`}>
              EU:{' '}
              <strong className="text-[var(--kw-ink)]">
                {resolvedUnit?.displayName ?? selectedEuId}
              </strong>
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 kw-mono shrink-0">
          {previewSkin && (isEu3AssemblyStage || previewSkinOverride !== null) && (
            <span data-testid="kw-stage-skin-badge" title={`当前预览皮肤：${previewSkin}`}>
              Skin:{previewSkin}
            </span>
          )}
          <span>
            {dim.width}×{dim.height}
            {scale < 0.995 ? ` (${Math.round(scale * 100)}%)` : ''}
          </span>
          <span className="inline-flex items-center gap-1">
            <Activity size={11} />
            WebGL:{telemetry.activeWebGLContexts} · Scroll:{Math.round(telemetry.scrollProgress * 100)}%
          </span>
        </div>
      </div>

      {/* 顶条 2：EU 3.0 画布平静护栏叠层（草稿队列 + 五态证据 + 锁区琥珀平静条 + 来源/错题微标） */}
      {showCalmGuardBar && (
        <div className="kw-calm-guard-bar" role="region" aria-label="画布平静护栏">
          <div className="kw-calm-guard-bar__left">
            {pendingCount > 0 && pendingChangeset && (
              <div
                className="kw-pending-pill"
                data-testid="kw-pending-changeset-bar"
                role="status"
              >
                <span className="kw-pending-pill__dot" aria-hidden="true" />
                <span className="kw-pending-pill__text">
                  待提交变更 (<strong className="kw-mono">{pendingCount}</strong>)
                </span>
                <button
                  type="button"
                  className="kw-calm-chip-btn"
                  disabled={!pendingChangeset.canUndo}
                  onClick={() => pendingChangeset.undo()}
                  title="撤销上一步草稿变更"
                >
                  <Undo2 size={11} aria-hidden="true" />
                  <span>撤销</span>
                </button>
                <button
                  type="button"
                  className="kw-calm-chip-btn kw-calm-chip-btn--primary"
                  onClick={() => shellHost?.triggerCommitReview()}
                  title="集中审阅变更清单并一次性提交核准"
                >
                  <CheckCircle2 size={11} aria-hidden="true" />
                  <span>审阅并提交</span>
                </button>
              </div>
            )}

            {visualBucket && bucketMeta && resolvedUnit && (
              <span
                className="kw-eu3-state-pill"
                data-eu3-state={visualBucket}
                title={`${bucketMeta.labelZh} · ${resolvedUnit.guard.reason}`}
              >
                <span className="kw-eu3-dot" data-eu3-state={visualBucket} aria-hidden="true" />
                <span>{bucketMeta.labelZh}</span>
              </span>
            )}

            {isLocked && (
              <div
                className="kw-lock-guard-pill"
                data-testid="kw-lock-guard-banner"
                title={lockRationale}
              >
                <Lock size={11} aria-hidden="true" />
                <span>锁区保护：{lockRationale}</span>
              </div>
            )}
          </div>

          <div className="kw-calm-guard-bar__right">
            {sourceCount > 0 && (
              <button
                type="button"
                className="kw-calm-micro-link"
                onClick={() => {
                  if (onInspectProvenance) onInspectProvenance();
                  else shellHost?.openGovernance('providers', resolvedUnit?.identity.eid);
                }}
                title={`已绑定 ${sourceCount} 条来源依据，点击查看溯源`}
              >
                <Link2 size={11} aria-hidden="true" />
                <span>来源 ({sourceCount})</span>
              </button>
            )}

            {totalIncidents > 0 && (
              <button
                type="button"
                className="kw-calm-micro-link kw-calm-micro-link--warn"
                data-testid="kw-incident-pill"
                onClick={() => shellHost?.openGovernance('notebook', resolvedUnit?.identity.eid)}
                title={`发现 ${totalIncidents} 条相关错题记录，点击前往治理中心复现`}
              >
                <BookOpen size={11} aria-hidden="true" />
                <span>{totalIncidents} 条相关错题</span>
              </button>
            )}
          </div>
        </div>
      )}

      <div ref={stageBodyRef} className="kw-scroll flex-1 p-4 flex justify-center items-start">
        <div
          style={{
            width: `${Math.round(dim.width * scale)}px`,
            height: `${scaledHeight}px`,
            position: 'relative',
            flexShrink: 0,
          }}
        >
          <div
            className="kw-stage-frame"
            style={{
              width: `${dim.width}px`,
              height: `${dim.height}px`,
              transform: scale < 1 ? `scale(${scale})` : undefined,
              transformOrigin: 'top left',
            }}
          >
            {suspended ? (
              <p className="p-4 text-sm text-[var(--kw-ink-muted)]">
                预览已暂停，返回工作台后自动恢复。
              </p>
            ) : (
              <iframe
                ref={iframeRef}
                key={src || 'pending-preview'}
                src={src}
                title="开物三域隔离预览舞台"
                sandbox="allow-scripts allow-forms allow-downloads"
                onLoad={src ? handleIframeLoad : undefined}
                style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
              />
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
