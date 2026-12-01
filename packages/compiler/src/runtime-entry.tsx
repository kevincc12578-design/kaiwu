import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  DEFAULT_CONTROL_PORT,
  KAIWU_PROTOCOL_VERSION,
  type EUContractGraph,
  type EUContractNode,
} from '@kaiwu/core-contracts';
import {
  COMPONENT_EXPORTS,
  getSharedWebGLManager,
} from '@kaiwu/registry';

interface BootstrapPayload {
  contract: EUContractGraph;
  paramOverridesByEuId: Record<string, Record<string, number | string | boolean>>;
  mode: 'light' | 'dark';
  lowGpu: boolean;
}

const KAIWU_PROTO = KAIWU_PROTOCOL_VERSION;
const CONTROL_ORIGIN = ['http:', '', `127.0.0.1:${DEFAULT_CONTROL_PORT}`].join('/');

function findEuElement(euId: string): HTMLElement | null {
  const all = Array.from(document.querySelectorAll<HTMLElement>('[data-eu-id]'));
  return all.find((el) => el.dataset.euId === euId) ?? null;
}

function GenericFsmContainer({
  node,
  children,
}: {
  node: EUContractNode;
  children?: React.ReactNode;
}): React.ReactElement {
  const states = node.fsm?.states ?? ['idle', 'active'];
  const [stateIdx, setStateIdx] = useState(0);
  const currentState = states[stateIdx] ?? node.fsm?.initial ?? 'idle';
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const hasFsm = Boolean(node.fsm && node.fsm.transitions.length > 0);

  return (
    <section
      data-eu-id={node.id}
      data-eu-role={node.role}
      data-fsm-state={currentState}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
      }}
    >
      {hasFsm && !children && (
        <div
          style={{
            padding: 14,
            borderRadius: 'var(--kw-radius-md)',
            border: '1px solid var(--kw-border)',
            background: 'var(--kw-surface)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setStateIdx(0);
              triggerRef.current?.focus();
            }
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 700 }}>{node.name}</span>
          <button
            ref={triggerRef}
            type="button"
            aria-pressed={stateIdx > 0}
            onClick={() => setStateIdx((i) => (i + 1) % states.length)}
            style={{
              padding: '6px 12px',
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: stateIdx > 0 ? 'var(--kw-accent)' : 'var(--kw-surface-elevated)',
              color: stateIdx > 0 ? 'var(--kw-accent-ink)' : 'var(--kw-ink)',
              fontFamily: 'var(--kw-font-mono)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {currentState}
          </button>
        </div>
      )}
      {!hasFsm && !children && (
        <div
          style={{
            padding: 14,
            borderRadius: 'var(--kw-radius-md)',
            border: '1px solid var(--kw-border)',
            background: 'var(--kw-surface)',
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {node.name}
        </div>
      )}
      {children}
    </section>
  );
}

function KaiwuRuntimeApp({ payload }: { payload: BootstrapPayload }): React.ReactElement {
  const { contract } = payload;
  const [paramsByEu, setParamsByEu] = useState<Record<string, Record<string, number | string | boolean>>>(
    payload.paramOverridesByEuId ?? {},
  );
  const [theme, setTheme] = useState<'light' | 'dark'>(payload.mode);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [lowGpu, setLowGpu] = useState<boolean>(Boolean(payload.lowGpu));

  const nodeMap = useMemo(
    () => new Map(contract.nodes.map((node) => [node.id, node])),
    [contract.nodes],
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-kw-mode', theme);
    document.documentElement.setAttribute('data-kw-reduced-motion', String(reducedMotion));
  }, [theme, reducedMotion]);

  // Listen to MessageChannel handshake & typed frames from Control Server (127.0.0.1:4360)
  useEffect(() => {
    let port: MessagePort | null = null;

    const sendTelemetry = () => {
      if (!port) return;
      const docEl = document.documentElement;
      const maxScroll = Math.max(0, docEl.scrollHeight - window.innerHeight);
      const progress = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
      port.postMessage({
        proto: KAIWU_PROTO,
        rev: contract.revision,
        type: 'RUNTIME_TELEMETRY',
        activeWebGLContexts: getSharedWebGLManager().getActiveContextCount(),
        scrollProgress: Number(progress.toFixed(4)),
      });
    };

    const onPortMessage = (evt: MessageEvent) => {
      const msg = evt.data;
      if (!msg || typeof msg !== 'object' || msg.proto !== KAIWU_PROTO) return;
      if (msg.type === 'HIGHLIGHT_EU') {
        for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-kaiwu-active]'))) {
          el.removeAttribute('data-kaiwu-active');
        }
        if (typeof msg.euId === 'string') {
          findEuElement(msg.euId)?.setAttribute('data-kaiwu-active', 'true');
        }
      } else if (msg.type === 'SET_PARAMS' && typeof msg.euId === 'string' && msg.params) {
        setParamsByEu((prev) => ({
          ...prev,
          [msg.euId]: { ...(prev[msg.euId] ?? {}), ...msg.params },
        }));
      } else if (msg.type === 'SET_SIMULATION') {
        if (msg.theme === 'light' || msg.theme === 'dark') setTheme(msg.theme);
        if (typeof msg.reducedMotion === 'boolean') setReducedMotion(msg.reducedMotion);
        if (typeof msg.lowGpu === 'boolean') setLowGpu(msg.lowGpu);
      }
    };

    const onWindowMessage = (event: MessageEvent) => {
      if (event.origin !== CONTROL_ORIGIN) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object' || msg.proto !== KAIWU_PROTO || msg.type !== 'HANDSHAKE_INIT') {
        return;
      }
      const transferred = event.ports[0];
      if (!transferred) return;
      port?.close();
      port = transferred;
      port.onmessage = onPortMessage;
      port.start();
      port.postMessage({ proto: KAIWU_PROTO, rev: contract.revision, type: 'HANDSHAKE_ACK' });
      sendTelemetry();
    };

    // In strict sandbox iframes without allow-same-origin, window.origin is opaque "null".
    // Proactively initiate MessageChannel handshake to exact CONTROL_ORIGIN without using "*".
    let sandboxRetryTimer: number | null = null;
    const initiateSandboxHandshake = (attempt: number) => {
      if (port || window.origin !== 'null' || !window.parent || window.parent === window) return;
      try {
        const ch = new MessageChannel();
        port = ch.port1;
        port.onmessage = (evt: MessageEvent) => {
          const msg = evt.data;
          if (msg && typeof msg === 'object' && msg.proto === KAIWU_PROTO && msg.type === 'HANDSHAKE_INIT') {
            sendTelemetry();
            return;
          }
          onPortMessage(evt);
        };
        port.start();
        window.parent.postMessage(
          { proto: KAIWU_PROTO, rev: contract.revision, type: 'HANDSHAKE_ACK' },
          CONTROL_ORIGIN,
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

    const onClick = (evt: MouseEvent) => {
      const target = (evt.target as HTMLElement | null)?.closest<HTMLElement>('[data-eu-id]');
      if (target?.dataset.euId && port) {
        port.postMessage({
          proto: KAIWU_PROTO,
          rev: contract.revision,
          type: 'SELECT_EU',
          euId: target.dataset.euId,
        });
      }
    };

    const onCustomSetParams = (evt: Event) => {
      const detail = (evt as CustomEvent<{ euId?: string; params?: Record<string, number | string | boolean> }>).detail;
      if (detail?.euId && detail.params) {
        setParamsByEu((prev) => ({
          ...prev,
          [detail.euId!]: { ...(prev[detail.euId!] ?? {}), ...detail.params },
        }));
      }
    };

    window.addEventListener('message', onWindowMessage);
    window.addEventListener('scroll', sendTelemetry, { passive: true });
    document.addEventListener('click', onClick);
    window.addEventListener('kaiwu:set-params', onCustomSetParams);

    return () => {
      if (sandboxRetryTimer !== null) window.clearTimeout(sandboxRetryTimer);
      window.removeEventListener('message', onWindowMessage);
      window.removeEventListener('scroll', sendTelemetry);
      document.removeEventListener('click', onClick);
      window.removeEventListener('kaiwu:set-params', onCustomSetParams);
      port?.close();
    };
  }, [contract.revision]);

  const renderedIds = new Set<string>();

  const renderNode = (nodeId: string): React.ReactNode => {
    const node = nodeMap.get(nodeId);
    if (!node || !node.rendered || renderedIds.has(node.id)) return null;
    renderedIds.add(node.id);

    const renderedChildren = node.childrenIds
      .map((cid) => renderNode(cid))
      .filter((el) => el !== null);

    if (node.componentRef) {
      const Component = COMPONENT_EXPORTS[node.componentRef.registryId];
      if (Component) {
        const mergedProps = {
          ...(node.componentRef.paramOverrides ?? {}),
          ...(paramsByEu[node.id] ?? {}),
          euId: node.id,
          reducedMotion,
          lowGpu,
        };
        if (node.componentRef.registryId === '@kaiwu/adaptive-workbench-shell' && renderedChildren.length > 0) {
          return (
            <Component key={node.id} {...mergedProps}>
              {renderedChildren}
            </Component>
          );
        }
        if (renderedChildren.length > 0) {
          return (
            <div key={node.id} style={{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%', maxWidth: '100%' }}>
              <Component {...mergedProps} />
              {renderedChildren}
            </div>
          );
        }
        return <Component key={node.id} {...mergedProps} />;
      }
    }

    return (
      <GenericFsmContainer key={node.id} node={node}>
        {renderedChildren.length > 0 ? renderedChildren : undefined}
      </GenericFsmContainer>
    );
  };

  // Render root tree first, then any detached rendered nodes so every rendered EU binds exactly once
  const rootTree = renderNode(contract.rootId);
  const extraNodes = contract.nodes
    .filter((n) => n.rendered && !renderedIds.has(n.id))
    .map((n) => renderNode(n.id));

  return (
    <div
      className="kw-root kw-contract-stage"
      data-kw-mode={theme}
      data-kw-reduced-motion={String(reducedMotion)}
      data-kw-project={contract.projectId}
      style={{
        minHeight: '100vh',
        width: '100%',
        maxWidth: '100%',
        padding: 16,
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      {rootTree}
      {extraNodes}
    </div>
  );
}

function mount(): void {
  const dataEl = document.getElementById('kaiwu-bootstrap');
  const rootEl = document.getElementById('kaiwu-app');
  if (!dataEl || !rootEl) return;
  try {
    const payload = JSON.parse(dataEl.textContent || '{}') as BootstrapPayload;
    createRoot(rootEl).render(<KaiwuRuntimeApp payload={payload} />);
  } catch (err) {
    console.error('[kaiwu-runtime] failed to mount payload', err);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mount, { once: true });
} else {
  mount();
}
