import {
  KAIWU_PROTOCOL_VERSION,
  ParentToPreviewMessageSchema,
  PreviewToParentMessageSchema,
  type ParamValue,
  type KaiwuFrozenSkinId,
  type ParentToPreviewMessage,
} from '@kaiwu/core-contracts';

export type HandshakeStatus = 'idle' | 'handshaking' | 'connected' | 'error';

export interface PreviewSimulationState {
  theme: 'light' | 'dark';
  reducedMotion: boolean;
  lowGpu: boolean;
}

export interface PreviewTelemetryState {
  activeWebGLContexts: number;
  scrollProgress: number;
  skin?: KaiwuFrozenSkinId;
  theme?: 'light' | 'dark';
}

export interface PreviewChannelOptions {
  previewOrigin: string;
  onSelectEu: (euId: string) => void;
  onTelemetry: (telemetry: PreviewTelemetryState) => void;
  onStatusChange: (status: HandshakeStatus) => void;
}

export function assertExactOrigin(origin: string): string {
  const trimmed = origin.trim();
  if (trimmed === '*' || trimmed.length === 0) {
    throw new Error('Wildcard or empty targetOrigin is strictly forbidden.');
  }
  const parsed = new URL(trimmed);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported preview origin protocol: ${parsed.protocol}`);
  }
  return parsed.origin;
}

function isOpaqueSandboxIframe(iframe: HTMLIFrameElement): boolean {
  if (typeof iframe.getAttribute !== 'function') {
    return false;
  }
  const sandbox = iframe.getAttribute('sandbox');
  if (sandbox === null) {
    return false;
  }
  const tokens = sandbox
    .split(/\s+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return !tokens.includes('allow-same-origin');
}

export class PreviewChannelBridge {
  private readonly targetOrigin: string;
  private readonly onSelectEu: (euId: string) => void;
  private readonly onTelemetry: (telemetry: PreviewTelemetryState) => void;
  private readonly onStatusChange: (status: HandshakeStatus) => void;

  private port: MessagePort | null = null;
  private connected = false;
  private currentRev = '';
  private handshakeSeq = 0;
  private activeIframe: HTMLIFrameElement | null = null;
  private windowListener: ((event: MessageEvent<unknown>) => void) | null = null;

  private pendingHighlight: string | null | undefined = undefined;
  private pendingSimulation: PreviewSimulationState | null = null;
  private pendingParams = new Map<string, Record<string, ParamValue>>();

  constructor(options: PreviewChannelOptions) {
    this.targetOrigin = assertExactOrigin(options.previewOrigin);
    this.onSelectEu = options.onSelectEu;
    this.onTelemetry = options.onTelemetry;
    this.onStatusChange = options.onStatusChange;
  }

  /**
   * 在 iframe 加载前提前准备监听，捕获严格沙箱 iframe（无 allow-same-origin）主动发来的 MessageChannel 握手。
   */
  prepare(iframe: HTMLIFrameElement | null, revision: string): void {
    this.disconnectPortOnly();
    if (this.activeIframe !== iframe || this.currentRev !== revision) {
      this.pendingSimulation = null;
      this.pendingParams.clear();
    }
    this.activeIframe = iframe;
    this.currentRev = revision;
    const seq = ++this.handshakeSeq;
    this.onStatusChange('handshaking');
    this.installWindowHandshakeListener(seq);
  }

  connect(iframe: HTMLIFrameElement | null, revision: string): void {
    if (!iframe?.contentWindow) {
      this.onStatusChange('error');
      return;
    }

    // 若已在严格沙箱模式下经由子 iframe 握手连通同一修订，无需重复打断
    if (
      this.connected &&
      this.activeIframe === iframe &&
      this.currentRev === revision &&
      isOpaqueSandboxIframe(iframe)
    ) {
      this.flushPending();
      return;
    }

    this.activeIframe = iframe;
    this.currentRev = revision;

    // 对无 allow-same-origin 的严格沙箱 iframe，其自身为 opaque origin ("null")：
    // 禁止父窗口调用会报错的 postMessage(..., previewOrigin)，改为经 window 监听器接收该 iframe.contentWindow 主动移交的 MessagePort。
    if (isOpaqueSandboxIframe(iframe)) {
      if (!this.windowListener) {
        const seq = ++this.handshakeSeq;
        this.onStatusChange('handshaking');
        this.installWindowHandshakeListener(seq);
      }
      return;
    }

    this.disconnectPortOnly();
    const seq = ++this.handshakeSeq;

    const channel = new MessageChannel();
    this.bindActivePort(channel.port1, seq, false);
    this.onStatusChange('handshaking');

    const initMsg: ParentToPreviewMessage = ParentToPreviewMessageSchema.parse({
      proto: KAIWU_PROTOCOL_VERSION,
      rev: revision,
      type: 'HANDSHAKE_INIT',
    });

    // 严禁使用 "*"，仅定向投递到隔离预览 Origin 并移交 port2
    iframe.contentWindow.postMessage(initMsg, this.targetOrigin, [channel.port2]);
  }

  highlightEu(euId: string | null): void {
    this.pendingHighlight = euId;
    if (!this.connected || !this.port || !this.currentRev) return;
    this.sendTyped({
      proto: KAIWU_PROTOCOL_VERSION,
      rev: this.currentRev,
      type: 'HIGHLIGHT_EU',
      euId,
    });
  }

  setParams(euId: string, params: Record<string, ParamValue>): void {
    this.pendingParams.set(euId, { ...params });
    if (!this.connected || !this.port || !this.currentRev) return;
    this.sendTyped({
      proto: KAIWU_PROTOCOL_VERSION,
      rev: this.currentRev,
      type: 'SET_PARAMS',
      euId,
      params,
    });
  }

  setSimulation(simulation: PreviewSimulationState, enabled = true): void {
    const wasEnabled = this.pendingSimulation !== null;
    this.pendingSimulation = enabled ? { ...simulation } : null;
    // Disabling the last simulation only resets a runtime that received an override.
    if (!enabled && !wasEnabled) return;
    if (!this.connected || !this.port || !this.currentRev) return;
    this.sendTyped({
      proto: KAIWU_PROTOCOL_VERSION,
      rev: this.currentRev,
      type: 'SET_SIMULATION',
      theme: simulation.theme,
      reducedMotion: simulation.reducedMotion,
      lowGpu: simulation.lowGpu,
    });
  }

  dispose(): void {
    this.handshakeSeq += 1;
    this.disconnectPortOnly();
    this.removeWindowHandshakeListener();
    this.activeIframe = null;
    this.pendingParams.clear();
    this.pendingSimulation = null;
    this.pendingHighlight = undefined;
    this.onStatusChange('idle');
  }

  private installWindowHandshakeListener(seq: number): void {
    this.removeWindowHandshakeListener();
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return;
    }

    const listener = (event: MessageEvent<unknown>) => {
      if (seq !== this.handshakeSeq) return;
      if (!this.activeIframe?.contentWindow || event.source !== this.activeIframe.contentWindow) {
        return;
      }
      if (event.origin !== 'null' && event.origin !== this.targetOrigin) {
        return;
      }
      const parsed = PreviewToParentMessageSchema.safeParse(event.data);
      if (!parsed.success || parsed.data.type !== 'HANDSHAKE_ACK') {
        return;
      }
      if (parsed.data.rev !== this.currentRev) {
        return;
      }
      const incomingPort = event.ports?.[0];
      if (!incomingPort) {
        return;
      }

      this.disconnectPortOnly();
      this.bindActivePort(incomingPort, seq, true);
      this.sendTyped({
        proto: KAIWU_PROTOCOL_VERSION,
        rev: this.currentRev,
        type: 'HANDSHAKE_INIT',
      });
      this.onStatusChange('connected');
      this.flushPending();
    };

    this.windowListener = listener;
    window.addEventListener('message', listener);
  }

  private removeWindowHandshakeListener(): void {
    if (this.windowListener && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('message', this.windowListener);
    }
    this.windowListener = null;
  }

  private bindActivePort(port: MessagePort, seq: number, alreadyConnected: boolean): void {
    this.port = port;
    this.connected = alreadyConnected;

    this.port.onmessage = (event: MessageEvent<unknown>) => {
      if (seq !== this.handshakeSeq) {
        return;
      }
      const parsed = PreviewToParentMessageSchema.safeParse(event.data);
      if (!parsed.success) {
        return;
      }
      const msg = parsed.data;
      // 严校验修订号防竞态覆盖
      if (msg.rev !== this.currentRev) {
        return;
      }

      if (msg.type === 'HANDSHAKE_ACK') {
        this.connected = true;
        this.onStatusChange('connected');
        this.flushPending();
      } else if (msg.type === 'SELECT_EU') {
        this.onSelectEu(msg.euId);
      } else if (msg.type === 'RUNTIME_TELEMETRY') {
        this.onTelemetry({
          activeWebGLContexts: msg.activeWebGLContexts,
          scrollProgress: msg.scrollProgress,
          ...(msg.skin ? { skin: msg.skin } : {}),
          ...(msg.theme ? { theme: msg.theme } : {}),
        });
      }
    };
  }

  private disconnectPortOnly(): void {
    this.connected = false;
    if (this.port) {
      this.port.onmessage = null;
      try {
        this.port.close();
      } catch {
        // ignore close error on already closed port
      }
      this.port = null;
    }
  }

  private flushPending(): void {
    if (!this.connected || !this.port || !this.currentRev) return;
    if (this.pendingSimulation) {
      this.setSimulation(this.pendingSimulation);
    }
    if (this.pendingHighlight !== undefined) {
      this.highlightEu(this.pendingHighlight);
    }
    for (const [euId, params] of this.pendingParams.entries()) {
      this.sendTyped({
        proto: KAIWU_PROTOCOL_VERSION,
        rev: this.currentRev,
        type: 'SET_PARAMS',
        euId,
        params,
      });
    }
  }

  private sendTyped(message: ParentToPreviewMessage): void {
    if (!this.port) return;
    const validated = ParentToPreviewMessageSchema.parse(message);
    this.port.postMessage(validated);
  }
}
