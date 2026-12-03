import React, { useEffect, useRef } from 'react';
import { EDITH_CHANNELS, type EdithTraceRecord } from './edith-data.js';

export interface EdithTraceInspectorProps {
  open: boolean;
  trace: EdithTraceRecord;
  traceIndex: number;
  traceCount: number;
  onClose: () => void;
  onStepTrace: (delta: -1 | 1) => void;
  children?: React.ReactNode;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

export function EdithTraceInspector({
  open,
  trace,
  traceIndex,
  traceCount,
  onClose,
  onStepTrace,
  children,
}: EdithTraceInspectorProps): React.ReactElement {
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus({ preventScroll: true });
  }, [open]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key === 'Tab' && drawerRef.current) {
      const focusables = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter(control => control.getClientRects().length > 0);
      if (focusables.length === 0) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  const matchedChannel =
    EDITH_CHANNELS.find((item) => item.key === trace.channelKey) ?? EDITH_CHANNELS[0]!;

  return (
    <div
      className="ed-drawer-backdrop"
      hidden={!open}
      data-eu-id="eu_L1_ed_inspector"
      data-eu-mutable="OPEN"
      data-state={open ? 'open' : 'closed'}
      data-open={open ? 'true' : 'false'}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div
        ref={drawerRef}
        className="ed-drawer"
        id="ed-inspector-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ed-inspector-title"
      >
        <header className="ed-drawer-head">
          <div>
            <h2 id="ed-inspector-title">Trace Inspector · {trace.seq}</h2>
            <p className="ed-mono-meta">
              {trace.modality} · {trace.elapsedMs}ms · {trace.totalTokens} tok
            </p>
          </div>
          <button
            ref={closeBtnRef}
            id="ed-close-inspector"
            type="button"
            className="ed-btn is-compact"
            onClick={onClose}
          >
            Close
          </button>
        </header>

        <div className="ed-tree-summary">
          <div className="ed-panel-head">
            <span className="ed-status-badge" data-verdict={trace.status}>
              {trace.status} · {matchedChannel.name}
            </span>
            <span className="ed-mono-meta">
              Confidence {(trace.confidence * 100).toFixed(0)}%
            </span>
          </div>
          <code>{trace.kind} {trace.command}</code>
          <p>{trace.summary}</p>
          <p className="ed-mono-meta">{trace.policy}</p>
        </div>

        <section aria-label="Multi-Agent causal decision steps">
          <h3 className="ed-mono-meta" style={{ marginBottom: 8 }}>
            MULTI-AGENT CAUSAL DECISION TREE
          </h3>
          <div className="ed-trace-list">
            {trace.decisionTree.map((step) => (
              <article key={step.stage} className="ed-dag-node">
                <div className="ed-dag-head">
                  <span className="ed-dag-stage">{step.stage}</span>
                  <span className="ed-dag-ms">
                    +{step.latencyMs}ms · {step.tokens} tok
                  </span>
                </div>
                <p className="ed-dag-action">{step.action}</p>
                <div className="ed-dag-bar" aria-hidden="true">
                  <span
                    style={{
                      width: `${Math.round(step.confidence * 100)}%`,
                      backgroundColor:
                        step.status === 'blocked'
                          ? 'var(--ed-alert)'
                          : step.status === 'drift'
                            ? 'var(--ed-warn)'
                            : 'var(--ed-clean)',
                    }}
                  />
                </div>
                <div className="ed-dag-meta">
                  <span>{step.evidenceRef}</span>
                  <span>{(step.confidence * 100).toFixed(0)}%</span>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section aria-label="Raw tool payload digest">
          <h3 className="ed-mono-meta" style={{ marginBottom: 6 }}>
            TOOL CALL PAYLOAD DIGEST
          </h3>
          <pre className="ed-code-box">{trace.toolPayload}</pre>
        </section>

        <section aria-label="Gate classification score vector">
          <h3 className="ed-mono-meta" style={{ marginBottom: 6 }}>
            8-GATE CONFIDENCE VECTOR
          </h3>
          <div className="ed-score-grid">
            {EDITH_CHANNELS.map((channel, index) => {
              const score = trace.scoreVector[index] ?? 0;
              return (
                <div key={channel.key} className="ed-score-row">
                  <div className="ed-score-label">
                    <span>{channel.name}</span>
                    <span>{(score * 100).toFixed(0)}%</span>
                  </div>
                  <div className="ed-dag-bar" aria-hidden="true">
                    <span
                      style={{
                        width: `${Math.round(score * 100)}%`,
                        backgroundColor: channel.toneVar,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {children}

        <footer className="ed-drawer-foot">
          <button
            type="button"
            className="ed-btn is-compact"
            onClick={() => onStepTrace(-1)}
          >
            Previous
          </button>
          <span className="ed-mono-meta">
            Trace {traceIndex + 1} / {traceCount}
          </span>
          <button
            type="button"
            className="ed-btn is-compact"
            onClick={() => onStepTrace(1)}
          >
            Next
          </button>
        </footer>
      </div>
    </div>
  );
}
