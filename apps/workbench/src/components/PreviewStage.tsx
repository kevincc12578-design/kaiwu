import {
  EU3_VISUAL_BUCKET_META,
  toEu3VisualBucket,
  type Eu3Unit,
  type KaiwuFrozenSkinId,
  type ParamValue,
} from '@kaiwu/core-contracts';
import {
  ChevronDown,
  BookOpen,
  CheckCircle2,
  Link2,
  Lock,
  Radio,
  Undo2,
} from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
  isPatching?: boolean;
  webDrafts?: Readonly<Record<string, Record<string, ParamValue>>>;
  previewOrigin: string;
  previewUrl: string;
  revision: string;
  viewport: ViewportPreset;
  fitComponent?: boolean;
  componentTitle?: string;
  selectedEuId: string | null;
  simulation: PreviewSimulationState;
  previewThemeOverride: PreviewSimulationState['theme'] | null;
  previewSkin?: KaiwuFrozenSkinId;
  previewSkinOverride?: KaiwuFrozenSkinId | null;
  skinTargetEuId?: string | null;
  liveParamCommand: { euId: string; params: Record<string, ParamValue>; seq: number } | null;
  onSelectEuFromPreview: (euId: string) => void;
  onAppearanceFromPreview?: (appearance: PreviewTelemetryState) => void;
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
  const onAppearanceRef = useRef(props.onAppearanceFromPreview);
  onAppearanceRef.current = props.onAppearanceFromPreview;
  const webDraftsRef = useRef(props.webDrafts);
  webDraftsRef.current = props.webDrafts;

  const [handshakeStatus, setHandshakeStatus] = useState<HandshakeStatus>('idle');
  const [telemetry, setTelemetry] = useState<PreviewTelemetryState>({
    activeWebGLContexts: 0,
    scrollProgress: 0,
  });
  const [availableWidth, setAvailableWidth] = useState<number>(960);
  const [availableHeight, setAvailableHeight] = useState(560);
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
      setAvailableWidth(Math.max(1, el.clientWidth - 32));
      if (props.fitComponent) {
        setAvailableHeight(window.innerWidth <= 820 ? 580 : Math.max(360, el.clientHeight - 32));
      }
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, [props.fitComponent]);

  // 在子文档发起握手前绑定，挂起时同步释放端口与监听器。
  useLayoutEffect(() => {
    if (!src) return;
    const bridge = new PreviewChannelBridge({
      previewOrigin,
      onSelectEu: (euId) => onSelectRef.current(euId),
      onTelemetry: (next) => {
        setTelemetry(next);
        if (next.skin || next.theme) onAppearanceRef.current?.(next);
      },
      onStatusChange: (status) => setHandshakeStatus(status),
    });
    bridgeRef.current = bridge;
    bridge.prepare(iframeRef.current, revision);
    // The new frame only contains the stored revision. Replay drafts left by a partial save.
    for (const [target, params] of Object.entries(webDraftsRef.current ?? {})) {
      bridge.setParams(target, params);
    }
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
  const skinTarget = skinTargetEuId || shellHost?.activeEu3Projection?.rootEid || selectedEuId || '__kaiwu_root__';
  useEffect(() => {
    if (!previewSkin) return;
    if (previewSkinOverride === null && !isEu3AssemblyStage) return;
    bridgeRef.current?.setParams(skinTarget, {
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
    skinTarget,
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
    lockGuard?.rationale?.trim() || '未提供锁定原因，请向工程负责人核实。';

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

  const dim = props.fitComponent ? { width: availableWidth, height: availableHeight } : VIEWPORT_DIMENSIONS[viewport];
  const scale = Math.min(1, availableWidth / dim.width);
  const scaledHeight = Math.round(dim.height * scale);

  const diagnosticsId = useId();
  const toolbarRef = useRef<HTMLDivElement>(null);
  const diagnosticsButton = useRef<HTMLButtonElement>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  // A sandbox can load without sending an acknowledgement. Keep the listener active
  // after a timeout so a late acknowledgement still restores the correct state.
  useEffect(() => {
    setTimedOut(false);
    if (!src || handshakeStatus !== 'handshaking') return;
    const timer = window.setTimeout(() => setTimedOut(true), 15_000);
    return () => window.clearTimeout(timer);
  }, [src, revision, handshakeStatus]);

  useEffect(() => {
    if (!showDiagnostics) return;
    const close = () => setShowDiagnostics(false);
    const outside = (event: Event) => {
      if (!toolbarRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      window.removeEventListener('blur', close);
    };
  }, [showDiagnostics]);

  const connected = handshakeStatus === 'connected';
  const timeout = handshakeStatus === 'handshaking' && timedOut;
  const failed = handshakeStatus === 'error' || timeout;
  const connectionLabel = timeout ? '连接超时' : {
    connected: '已连接', error: '连接失败', handshaking: '连接中', idle: suspended ? '已暂停' : '待载入',
  }[handshakeStatus];
  const selection = props.componentTitle ?? resolvedUnit?.displayName ?? selectedEuId;
  const retry = () => {
    const iframe = iframeRef.current;
    if (!iframe || !src || !bridgeRef.current) return;
    setTimedOut(false);
    bridgeRef.current.prepare(iframe, revision);
    iframe.src = src;
    diagnosticsButton.current?.focus();
    setShowDiagnostics(false);
  };

  const handleIframeLoad = () => {
    bridgeRef.current?.connect(iframeRef.current, revision);
  };

  return (
    <main className="kw-pane-stage" aria-label="隔离预览主舞台">
      {/* 顶条 1：隔离信道与视口遥测 */}
      <div
        className="kw-stage-telemetry"
        ref={toolbarRef}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !showDiagnostics) return;
          event.preventDefault();
          setShowDiagnostics(false);
          diagnosticsButton.current?.focus();
        }}
      >
        <span
          role="status"
          className={`kw-badge ${connected ? 'kw-badge-pass' : failed ? 'kw-badge-fail' : 'kw-badge-muted'}`}
        >
          <Radio size={11} aria-hidden="true" />
          {connectionLabel}
        </span>
        <strong className="kw-stage-selection" title={selection ?? undefined}>
          {selection}
        </strong>
        <span className="kw-mono">{dim.width}×{dim.height} · {Math.round(scale * 100)}%</span>
        <button
          type="button"
          ref={diagnosticsButton}
          aria-label="预览诊断"
          aria-expanded={showDiagnostics}
          aria-controls={diagnosticsId}
          className="kw-btn"
          onClick={() => setShowDiagnostics((open) => !open)}
        >
          诊断
          <ChevronDown size={12} aria-hidden="true" />
        </button>
        <section
          id={diagnosticsId}
          className="kw-stage-diagnostics"
          aria-label="预览诊断"
          hidden={!showDiagnostics}
        >
          {selection && <strong>{selection}</strong>}
          {selectedEuId && selectedEuId !== selection && <div className="kw-mono">EU: {selectedEuId}</div>}
          <div className="kw-mono">{previewOrigin}</div>
          <div>MessageChannel {connected ? '已握手' : failed ? (timeout ? '握手超时' : '握手失败') : connectionLabel}</div>
          {previewSkin && (isEu3AssemblyStage || previewSkinOverride !== null) && (
            <div data-testid="kw-stage-skin-badge" className="kw-mono" title={`当前预览皮肤：${previewSkin}`}>
              Skin:{previewSkin}
            </div>
          )}
          <div className="kw-mono">
            WebGL:{connected ? telemetry.activeWebGLContexts : '—'} · Scroll:{connected ? `${Math.round(telemetry.scrollProgress * 100)}%` : '—'}
          </div>
          {failed && src && (
            <>
              <p>预览无法与工作台联动。重新载入会清除预览内的临时改动。</p>
              <button type="button" className="kw-btn" onClick={retry}>重新载入预览</button>
            </>
          )}
        </section>
      </div>

      {/* 顶条 2：EU 3.0 画布平静护栏叠层（草稿队列 + 五态证据 + 锁区琥珀平静条 + 来源/错题微标） */}
      {showCalmGuardBar && !props.componentTitle && (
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
                  disabled={props.isPatching || !pendingChangeset.canUndo}
                  onClick={() => pendingChangeset.undo()}
                  title="撤销上一步草稿变更"
                >
                  <Undo2 size={11} aria-hidden="true" />
                  <span>撤销</span>
                </button>
                <button
                  type="button"
                  className="kw-calm-chip-btn kw-calm-chip-btn--primary"
                  disabled={props.isPatching}
                  aria-label="审阅并提交"
                  onClick={() => shellHost?.triggerCommitReview()}
                  title="集中审阅变更清单并一次性提交核准"
                >
                  <CheckCircle2 size={11} aria-hidden="true" />
                  <span>{props.isPatching ? '保存中…' : '审阅并提交'}</span>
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
                <span>已锁定，仅可查看。{lockRationale}</span>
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
            overflow: props.componentTitle ? 'clip' : undefined,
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
            {!previewUrl && props.componentTitle ? (
              <p className="p-4 text-sm text-[var(--kw-ink-muted)]">没有匹配的组件，请调整筛选条件。</p>
            ) : suspended ? (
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
