import React, { useEffect, useRef, useState } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import {
  DEFAULT_CONTROL_PORT,
  KAIWU_PROTOCOL_VERSION,
} from '@kaiwu/core-contracts';
import {
  isKaiwuFrozenSkinId,
  isKaiwuFrozenThemeMode,
  type EuAssemblyDocument,
  type KaiwuFrozenSkinId,
  type KaiwuFrozenThemeMode,
} from '@kaiwu/core-contracts/eu3';
import { EuAssemblyRenderer } from '@kaiwu/registry/eu3-baseline';

export interface EuAssemblyBootstrapPayload {
  document: EuAssemblyDocument;
  revision: string;
  skin: KaiwuFrozenSkinId;
  theme: KaiwuFrozenThemeMode;
  includeBridge?: boolean;
  controlOrigin?: string;
  reducedMotion?: boolean;
}

declare global {
  interface Window {
    __KAIWU_EU_ASSEMBLY__?: EuAssemblyBootstrapPayload | EuAssemblyDocument;
  }
}

const KAIWU_PROTO = KAIWU_PROTOCOL_VERSION;
const DEFAULT_CONTROL_ORIGIN = ['http:', '', `127.0.0.1:${DEFAULT_CONTROL_PORT}`].join('/');

function findEuElement(euId: string): HTMLElement | null {
  const all = Array.from(document.querySelectorAll<HTMLElement>('[data-eu-id]'));
  return all.find((el) => el.dataset.euId === euId) ?? null;
}

function applyHighlightDom(euId: string | null): void {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-kaiwu-active]'))) {
    el.removeAttribute('data-kaiwu-active');
  }
  if (typeof euId === 'string' && euId.length > 0) {
    findEuElement(euId)?.setAttribute('data-kaiwu-active', 'true');
  }
}

function isBootstrapPayload(value: unknown): value is EuAssemblyBootstrapPayload {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.document === 'object' && candidate.document !== null;
}

function normalizeRuntimePayload(raw: unknown): EuAssemblyBootstrapPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  if (isBootstrapPayload(raw)) {
    const doc = raw.document;
    const skin = isKaiwuFrozenSkinId(raw.skin)
      ? raw.skin
      : isKaiwuFrozenSkinId(doc.skin)
        ? doc.skin
        : 'kaiwu-paper';
    const theme = isKaiwuFrozenThemeMode(raw.theme)
      ? raw.theme
      : isKaiwuFrozenThemeMode(doc.theme)
        ? doc.theme
        : 'light';
    return {
      ...raw,
      revision: typeof raw.revision === 'string' && raw.revision.trim() ? raw.revision : doc.revision || 'r1',
      skin,
      theme,
    };
  }
  const maybeDoc = raw as Partial<EuAssemblyDocument>;
  if (typeof maybeDoc.assemblyId === 'string' && Array.isArray(maybeDoc.units)) {
    const doc = maybeDoc as EuAssemblyDocument;
    return {
      document: doc,
      revision: doc.revision || 'r1',
      skin: isKaiwuFrozenSkinId(doc.skin) ? doc.skin : 'kaiwu-paper',
      theme: isKaiwuFrozenThemeMode(doc.theme) ? doc.theme : 'light',
    };
  }
  return null;
}

export function EuAssemblyRuntimeApp({
  payload,
}: {
  payload: EuAssemblyBootstrapPayload;
}): React.ReactElement {
  const [skin, setSkin] = useState<KaiwuFrozenSkinId>(payload.skin);
  const notifyAppearance = useRef<((skin: KaiwuFrozenSkinId, theme: KaiwuFrozenThemeMode) => void) | null>(null);
  const [theme, setTheme] = useState<KaiwuFrozenThemeMode>(payload.theme);
  const [reducedMotion, setReducedMotion] = useState<boolean>(Boolean(payload.reducedMotion));

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const html = document.documentElement;
    if (html.dataset.skin !== skin) {
      html.dataset.skin = skin;
    }
    if (html.dataset.theme !== theme) {
      html.dataset.theme = theme;
    }
    if (html.getAttribute('data-kw-mode') !== theme) {
      html.setAttribute('data-kw-mode', theme);
    }
  }, [skin, theme]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      const attrReduced =
        document.documentElement.getAttribute('data-reduced-motion') === 'true' ||
        document.documentElement.getAttribute('data-kw-reduced-motion') === 'true';
      setReducedMotion(Boolean(payload.reducedMotion) || mq.matches || attrReduced);
    };
    sync();
    mq.addEventListener?.('change', sync);
    const observer = typeof MutationObserver !== 'undefined' ? new MutationObserver(sync) : null;
    observer?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-reduced-motion', 'data-kw-reduced-motion'],
    });
    return () => {
      mq.removeEventListener?.('change', sync);
      observer?.disconnect();
    };
  }, [payload.reducedMotion]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const value = String(reducedMotion);
    document.documentElement.setAttribute('data-reduced-motion', value);
    document.documentElement.setAttribute('data-kw-reduced-motion', value);
  }, [reducedMotion]);

  // 仅当显式开启 includeBridge 时建立受控 origin 的 MessageChannel / postMessage 预览信道
  useEffect(() => {
    if (payload.includeBridge !== true || typeof window === 'undefined') {
      return;
    }

    const rawOrigin = payload.controlOrigin?.trim() || DEFAULT_CONTROL_ORIGIN;
    const controlOrigin = rawOrigin === '*' ? DEFAULT_CONTROL_ORIGIN : rawOrigin.replace(/\/+$/, '');
    let port: MessagePort | null = null;

    const sendTelemetry = (appearance?: { skin: KaiwuFrozenSkinId; theme: KaiwuFrozenThemeMode }) => {
      if (!port) return;
      const docEl = document.documentElement;
      const maxScroll = Math.max(0, docEl.scrollHeight - window.innerHeight);
      const progress = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
      port.postMessage({
        proto: KAIWU_PROTO,
        rev: payload.revision,
        type: 'RUNTIME_TELEMETRY',
        activeWebGLContexts: 0,
        scrollProgress: Number(progress.toFixed(4)),
        ...appearance,
      });
    };

    // Only user actions are sent back to the parent. Incoming settings must
    // not trigger a feedback loop on selection changes.
    notifyAppearance.current = (skin, theme) => sendTelemetry({ skin, theme });
    const onScroll = () => sendTelemetry();

    const handleControlMessage = (msg: Record<string, unknown>) => {
      if (msg.proto !== KAIWU_PROTO || msg.rev !== payload.revision) return;

      if (msg.type === 'HIGHLIGHT_EU') {
        applyHighlightDom(typeof msg.euId === 'string' ? msg.euId : null);
        return;
      }

      if (msg.type === 'SET_PARAMS' && msg.params && typeof msg.params === 'object') {
        const params = msg.params as Record<string, unknown>;
        if (isKaiwuFrozenSkinId(params.skin)) {
          setSkin(params.skin);
        }
        if (isKaiwuFrozenThemeMode(params.theme)) {
          setTheme(params.theme);
        }
        if (typeof params.reducedMotion === 'boolean') {
          setReducedMotion(params.reducedMotion);
        }
        if (typeof params.highlightEuId === 'string' || params.highlightEuId === null) {
          applyHighlightDom(params.highlightEuId);
        }
        return;
      }

      if (msg.type === 'SET_SIMULATION') {
        if (isKaiwuFrozenThemeMode(msg.theme)) {
          setTheme(msg.theme);
        }
        if (isKaiwuFrozenSkinId(msg.skin)) {
          setSkin(msg.skin);
        }
        if (typeof msg.reducedMotion === 'boolean') {
          setReducedMotion(msg.reducedMotion);
        }
        if (typeof msg.highlightEuId === 'string' || msg.highlightEuId === null) {
          applyHighlightDom(msg.highlightEuId);
        }
      }
    };

    const onPortMessage = (evt: MessageEvent) => {
      const msg = evt.data;
      if (!msg || typeof msg !== 'object') return;
      handleControlMessage(msg as Record<string, unknown>);
    };

    const onWindowMessage = (event: MessageEvent) => {
      if (event.origin !== controlOrigin) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;
      const record = msg as Record<string, unknown>;
      if (record.proto !== KAIWU_PROTO || record.rev !== payload.revision) return;

      if (record.type === 'HANDSHAKE_INIT') {
        const transferred = event.ports[0];
        if (!transferred) return;
        port?.close();
        port = transferred;
        port.onmessage = onPortMessage;
        port.start();
        port.postMessage({ proto: KAIWU_PROTO, rev: payload.revision, type: 'HANDSHAKE_ACK' });
        sendTelemetry();
        return;
      }

      handleControlMessage(record);
    };

    let sandboxRetryTimer: number | null = null;
    const initiateSandboxHandshake = (attempt: number) => {
      if (port || window.origin !== 'null' || !window.parent || window.parent === window) return;
      try {
        const ch = new MessageChannel();
        port = ch.port1;
        port.onmessage = (evt: MessageEvent) => {
          const msg = evt.data;
          if (
            msg &&
            typeof msg === 'object' &&
            (msg as Record<string, unknown>).proto === KAIWU_PROTO &&
            (msg as Record<string, unknown>).type === 'HANDSHAKE_INIT'
          ) {
            sendTelemetry();
            return;
          }
          onPortMessage(evt);
        };
        port.start();
        window.parent.postMessage(
          { proto: KAIWU_PROTO, rev: payload.revision, type: 'HANDSHAKE_ACK' },
          controlOrigin,
          [ch.port2],
        );
      } catch {
        port = null;
        if (attempt < 4) {
          sandboxRetryTimer = window.setTimeout(() => initiateSandboxHandshake(attempt + 1), 100);
        }
      }
    };
    initiateSandboxHandshake(1);

    const declared = new Set(payload.document.units.map(unit => unit.eid));
    const onClick = (evt: MouseEvent) => {
      let target = (evt.target as HTMLElement | null)?.closest<HTMLElement>('[data-eu-id]');
      // Runtime button and field IDs do not exist in the workbench projection.
      while (target && !declared.has(target.dataset.euId ?? '')) {
        target = target.parentElement?.closest<HTMLElement>('[data-eu-id]');
      }
      if (!target?.dataset.euId) return;
      if (port) {
        port.postMessage({
          proto: KAIWU_PROTO,
          rev: payload.revision,
          type: 'SELECT_EU',
          euId: target.dataset.euId,
        });
      }
    };

    window.addEventListener('message', onWindowMessage);
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('click', onClick);

    return () => {
      if (sandboxRetryTimer !== null) window.clearTimeout(sandboxRetryTimer);
      window.removeEventListener('message', onWindowMessage);
      window.removeEventListener('scroll', onScroll);
      notifyAppearance.current = null;
      document.removeEventListener('click', onClick);
      port?.close();
    };
  }, [payload.includeBridge, payload.controlOrigin, payload.revision, payload.document]);

  return (
    <div
      className="kw-root kwb-assembly-root"
      data-skin={skin}
      data-theme={theme}
      data-kw-mode={theme}
      data-kw-reduced-motion={String(reducedMotion)}
      data-kw-project={payload.document.assemblyId}
    >
      <EuAssemblyRenderer
        document={payload.document}
        skin={skin}
        theme={theme}
        onSkinChange={next => { setSkin(next); notifyAppearance.current?.(next, theme); }}
        onThemeChange={next => { setTheme(next); notifyAppearance.current?.(skin, next); }}
      />
    </div>
  );
}

function readBootstrapPayload(): EuAssemblyBootstrapPayload | null {
  if (typeof window !== 'undefined' && window.__KAIWU_EU_ASSEMBLY__) {
    const normalized = normalizeRuntimePayload(window.__KAIWU_EU_ASSEMBLY__);
    if (normalized) return normalized;
  }
  const dataEl = document.getElementById('kaiwu-eu-assembly-bootstrap');
  if (!dataEl) return null;
  try {
    const parsed: unknown = JSON.parse(dataEl.textContent || '{}');
    const normalized = normalizeRuntimePayload(parsed);
    if (normalized && typeof window !== 'undefined') {
      window.__KAIWU_EU_ASSEMBLY__ = normalized;
    }
    return normalized;
  } catch (err) {
    console.error('[kaiwu-eu-assembly] failed to parse bootstrap payload', err);
    return null;
  }
}

function mount(): void {
  const rootEl = document.getElementById('kaiwu-app');
  if (!rootEl) return;
  const payload = readBootstrapPayload();
  if (!payload) return;

  if (rootEl.childElementCount > 0) {
    hydrateRoot(rootEl, <EuAssemblyRuntimeApp payload={payload} />);
  } else {
    createRoot(rootEl).render(<EuAssemblyRuntimeApp payload={payload} />);
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
}
