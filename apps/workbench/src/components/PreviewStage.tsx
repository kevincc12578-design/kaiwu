import type { ParamValue } from '@kaiwu/core-contracts';
import { Activity, Lock, Radio } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  PreviewChannelBridge,
  type HandshakeStatus,
  type PreviewSimulationState,
  type PreviewTelemetryState,
} from '../lib/preview-channel.js';
import type { ViewportPreset } from './TopBar.js';

export interface PreviewStageProps {
  previewOrigin: string;
  previewUrl: string;
  revision: string;
  viewport: ViewportPreset;
  selectedEuId: string | null;
  simulation: PreviewSimulationState;
  previewThemeOverride: PreviewSimulationState['theme'] | null;
  liveParamCommand: { euId: string; params: Record<string, ParamValue>; seq: number } | null;
  onSelectEuFromPreview: (euId: string) => void;
}

const VIEWPORT_DIMENSIONS: Record<ViewportPreset, { width: number; height: number }> = {
  '1440': { width: 1440, height: 900 },
  '768': { width: 768, height: 1024 },
  '390': { width: 390, height: 844 },
};

export function PreviewStage(props: PreviewStageProps) {
  const {
    previewOrigin,
    previewUrl,
    revision,
    viewport,
    selectedEuId,
    simulation,
    previewThemeOverride,
    liveParamCommand,
    onSelectEuFromPreview,
  } = props;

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

  // 初始化严格同源定向 MessageChannel 桥
  useEffect(() => {
    const bridge = new PreviewChannelBridge({
      previewOrigin,
      onSelectEu: (euId) => onSelectRef.current(euId),
      onTelemetry: (next) => setTelemetry(next),
      onStatusChange: (status) => setHandshakeStatus(status),
    });
    bridgeRef.current = bridge;
    return () => {
      bridge.dispose();
      bridgeRef.current = null;
    };
  }, [previewOrigin]);

  // 每次切换预览 URL 或修订号时提前挂载沙箱握手监听
  useEffect(() => {
    if (!previewUrl) return;
    bridgeRef.current?.prepare(iframeRef.current, revision);
  }, [previewOrigin, previewUrl, revision]);

  // 同步高亮节点
  useEffect(() => {
    bridgeRef.current?.highlightEu(selectedEuId);
  }, [selectedEuId]);

  // 同步环境模拟参数
  useEffect(() => {
    const simulationEnabled =
      previewThemeOverride !== null || simulation.reducedMotion || simulation.lowGpu;
    bridgeRef.current?.setSimulation(simulation, simulationEnabled);
  }, [previewOrigin, previewUrl, revision, simulation, previewThemeOverride]);

  // 实时同步滑块参数到隔离预览
  useEffect(() => {
    if (!liveParamCommand) return;
    bridgeRef.current?.setParams(liveParamCommand.euId, liveParamCommand.params);
  }, [liveParamCommand]);

  const dim = VIEWPORT_DIMENSIONS[viewport];
  const scale = Math.min(1, availableWidth / dim.width);
  const scaledHeight = Math.round(dim.height * scale);

  const handleIframeLoad = () => {
    bridgeRef.current?.connect(iframeRef.current, revision);
  };

  return (
    <main className="kw-pane-stage" aria-label="隔离预览主舞台">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--kw-border)] bg-[var(--kw-surface-elevated)] text-[11px] text-[var(--kw-ink-muted)] shrink-0 flex-wrap">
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
              EU: <strong className="text-[var(--kw-ink)]">{selectedEuId}</strong>
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 kw-mono shrink-0">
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
            <iframe
              ref={iframeRef}
              key={previewUrl || 'pending-preview'}
              src={previewUrl || undefined}
              title="开物三域隔离预览舞台"
              sandbox="allow-scripts allow-forms allow-downloads"
              onLoad={previewUrl ? handleIframeLoad : undefined}
              style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
            />
          </div>
        </div>
      </div>
    </main>
  );
}
