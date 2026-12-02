import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildLoaderCssSnippet,
  buildLoaderReactSnippet,
  type KineticModelSpec,
} from './kinetic-specs.js';

export interface KineticInspectorDrawerProps {
  open: boolean;
  model: KineticModelSpec;
  speed: number;
  still: boolean;
  strokeWidth: number;
  onChangeStrokeWidth: (width: number) => void;
  onToggleStill: () => void;
  onStepModel: (delta: -1 | 1) => void;
  onClose: () => void;
  renderSvg: (model: KineticModelSpec, slotPrefix: string, className?: string) => React.ReactElement;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function KineticInspectorDrawer({
  open,
  model,
  speed,
  still,
  strokeWidth,
  onChangeStrokeWidth,
  onToggleStill,
  onStepModel,
  onClose,
  renderSvg,
}: KineticInspectorDrawerProps): React.ReactElement {
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [codeTab, setCodeTab] = useState<'css' | 'react'>('css');
  const [copyStatus, setCopyStatus] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    setCopyStatus('');
    closeBtnRef.current?.focus({ preventScroll: true });
  }, [open, model.id]);

  const codeSnippet = useMemo(
    () =>
      codeTab === 'css'
        ? buildLoaderCssSnippet(model.id, speed)
        : buildLoaderReactSnippet(model, speed),
    [codeTab, model, speed],
  );

  const handleCopy = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(codeSnippet);
        setCopyStatus(
          codeTab === 'css' ? 'Copied 64-frame CSS @keyframes' : 'Copied React 19 specimen',
        );
        return;
      }
    } catch {
      // Headless clipboard fallback without raising.
    }
    setCopyStatus(
      codeTab === 'css' ? '64-frame CSS ready to copy' : 'React 19 snippet ready to copy',
    );
  };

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
      );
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

  return (
    <div
      className="kl-drawer-backdrop"
      hidden={!open}
      data-eu-id="eu_L1_kl_inspector"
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
        id="kl-inspector-drawer"
        className="kl-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="kl-inspector-title"
      >
        <header className="kl-drawer-head">
          <div>
            <h2 id="kl-inspector-title">
              {model.id} · {model.name}
            </h2>
            <p className="kl-chapter-sub">
              {model.categoryLabel} · {(model.period / speed).toFixed(2)}s cycle @ {speed.toFixed(1)}×
            </p>
          </div>
          <button
            ref={closeBtnRef}
            id="kl-close-inspector"
            type="button"
            className="kl-btn"
            onClick={onClose}
          >
            Close
          </button>
        </header>

        <div
          className="kl-drawer-stage"
          style={{ '--kl-stroke-w': String(strokeWidth) } as React.CSSProperties}
        >
          {renderSvg(model, 'inspector')}
        </div>

        <div className="kl-code-header">
          <div className="kl-segmented" role="group" aria-label="Stroke weight calibration">
            {[1.6, 2.2, 3.0].map((weight) => (
              <button
                key={weight}
                type="button"
                aria-pressed={Math.abs(strokeWidth - weight) < 0.05}
                onClick={() => onChangeStrokeWidth(weight)}
              >
                {weight.toFixed(1)}px
              </button>
            ))}
          </div>
          <button
            type="button"
            className="kl-btn"
            aria-pressed={still}
            onClick={onToggleStill}
          >
            {still ? 'Still Frame: ON' : 'Still Frame: OFF'}
          </button>
        </div>

        <dl className="kl-spec-dl">
          <div className="kl-spec-cell">
            <dt>KINEMATIC CURVE</dt>
            <dd>{model.curve}</dd>
          </div>
          <div className="kl-spec-cell">
            <dt>DEGREES OF FREEDOM</dt>
            <dd>{model.degrees}</dd>
          </div>
          <div className="kl-spec-cell">
            <dt>GEOMETRY PRIMITIVES</dt>
            <dd>{model.primitiveCount} SVG nodes</dd>
          </div>
          <div className="kl-spec-cell">
            <dt>EST. PAYLOAD / FREQ</dt>
            <dd>
              {model.svgBytes} B · {model.frequencyHz} Hz
            </dd>
          </div>
        </dl>

        <section aria-label="Exportable CSS and React source">
          <div className="kl-code-header" style={{ marginBottom: 8 }}>
            <div className="kl-segmented" role="tablist" aria-label="Code export format">
              <button
                type="button"
                role="tab"
                aria-selected={codeTab === 'css'}
                aria-pressed={codeTab === 'css'}
                onClick={() => {
                  setCodeTab('css');
                  setCopyStatus('');
                }}
              >
                64-Frame CSS
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={codeTab === 'react'}
                aria-pressed={codeTab === 'react'}
                onClick={() => {
                  setCodeTab('react');
                  setCopyStatus('');
                }}
              >
                React 19 JSX
              </button>
            </div>

            <button
              id="kl-copy-snippet"
              type="button"
              className="kl-btn is-accent"
              onClick={handleCopy}
            >
              Copy Snippet
            </button>
          </div>

          <pre className="kl-code-pre">{codeSnippet}</pre>
          {copyStatus && (
            <p role="status" className="kl-chapter-sub" style={{ marginTop: 6 }}>
              {copyStatus}
            </p>
          )}
        </section>

        <footer className="kl-code-header" style={{ marginTop: 'auto', paddingTop: 8 }}>
          <button type="button" className="kl-btn" onClick={() => onStepModel(-1)}>
            Prev Specimen
          </button>
          <span className="kl-chapter-sub">Specimen {model.id} / 18</span>
          <button type="button" className="kl-btn" onClick={() => onStepModel(1)}>
            Next Specimen
          </button>
        </footer>
      </div>
    </div>
  );
}
