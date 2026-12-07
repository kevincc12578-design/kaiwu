import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  VELTRIX_LAYOUT_OPTIONS,
  type VeltrixLayoutId,
} from '../../internal/layout-engine.js';
import {
  VELTRIX_PALETTES,
  VELTRIX_PALETTE_ORDER,
  type VeltrixPaletteId,
} from '../../internal/theme-engine.js';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface VeltrixCustomizeDialogProps {
  open: boolean;
  palette: VeltrixPaletteId;
  layout: VeltrixLayoutId;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  topbarRef: React.RefObject<HTMLElement | null>;
  dashboardRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  onReset: () => void;
  onSelectPalette: (palette: VeltrixPaletteId, label: string) => void;
  onSelectLayout: (layout: VeltrixLayoutId, label: string) => void;
}

function LayoutThumbnail({ id }: { id: VeltrixLayoutId }): React.ReactElement {
  if (id === 'spotlight') {
    return (
      <svg viewBox="0 0 48 32" aria-hidden="true">
        <rect className="vx-preview-base" width="48" height="32" rx="4" />
        <g className="vx-preview-card">
          <rect x="14" y="3" width="6.5" height="4.5" rx="1" />
          <rect x="21.5" y="3" width="6.5" height="4.5" rx="1" />
          <rect x="29" y="3" width="6.5" height="4.5" rx="1" />
          <rect x="14" y="8.5" width="10" height="4.5" rx="1" />
          <rect x="25.5" y="8.5" width="10" height="4.5" rx="1" />
          <rect x="14" y="14.5" width="21.5" height="8" rx="1" />
          <rect x="3" y="24" width="32.5" height="5" rx="1" />
          <rect x="37" y="14.5" width="8" height="14.5" rx="1" />
        </g>
        <rect className="vx-preview-hero" x="3" y="3" width="9.5" height="19.5" rx="1.2" />
        <rect className="vx-preview-nrr" x="37" y="3" width="8" height="10" rx="1" />
      </svg>
    );
  }
  if (id === 'analyst') {
    return (
      <svg viewBox="0 0 48 32" aria-hidden="true">
        <rect className="vx-preview-base" width="48" height="32" rx="4" />
        <g className="vx-preview-card">
          <rect x="3" y="3" width="7.2" height="4.2" rx="1" />
          <rect x="11.2" y="3" width="7.2" height="4.2" rx="1" />
          <rect x="19.4" y="3" width="7.2" height="4.2" rx="1" />
          <rect x="27.6" y="3" width="7.2" height="4.2" rx="1" />
          <rect x="35.8" y="3" width="9.2" height="4.2" rx="1" />
          <rect x="3" y="18.5" width="15" height="10.5" rx="1" />
          <rect x="19.5" y="18.5" width="15.3" height="10.5" rx="1" />
          <rect x="36.2" y="8.5" width="8.8" height="20.5" rx="1" />
        </g>
        <rect className="vx-preview-hero" x="3" y="8.5" width="23.5" height="8.6" rx="1.2" />
        <rect className="vx-preview-nrr" x="27.8" y="8.5" width="7" height="8.6" rx="1" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 32" aria-hidden="true">
      <rect className="vx-preview-base" width="48" height="32" rx="4" />
      <g className="vx-preview-card">
        <rect x="3" y="3" width="10" height="4.5" rx="1" />
        <rect x="3" y="8.5" width="10" height="4.5" rx="1" />
        <rect x="3" y="14.5" width="10" height="9" rx="1" />
        <rect x="3" y="24.5" width="10" height="4.5" rx="1" />
        <rect x="14.5" y="14.5" width="9" height="4" rx="1" />
        <rect x="24.5" y="14.5" width="9" height="4" rx="1" />
        <rect x="14.5" y="19.5" width="19" height="9.5" rx="1" />
        <rect x="35" y="3" width="10" height="18.5" rx="1" />
      </g>
      <rect className="vx-preview-hero" x="14.5" y="3" width="19" height="10" rx="1.2" />
      <rect className="vx-preview-nrr" x="35" y="22.8" width="10" height="6.2" rx="1" />
    </svg>
  );
}

export function VeltrixCustomizeDialog({
  open,
  palette,
  layout,
  triggerRef,
  topbarRef,
  dashboardRef,
  onClose,
  onReset,
  onSelectPalette,
  onSelectLayout,
}: VeltrixCustomizeDialogProps): React.ReactElement {
  const dialogRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const [position, setPosition] = useState<{ top: number; right: number }>({ top: 64, right: 20 });

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger || typeof document === 'undefined') return;
    const rect = trigger.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    const top = Math.max(12, Math.min(rect.bottom + 10, height - 380));
    const right = Math.max(12, width - rect.right);
    setPosition({ top, right });
  }, [triggerRef]);

  useIsomorphicLayoutEffect(() => {
    const topbar = topbarRef.current;
    const dashboard = dashboardRef.current;
    if (topbar) topbar.inert = open;
    if (dashboard) dashboard.inert = open;

    if (open) {
      updatePosition();
      const firstButton = dialogRef.current?.querySelector<HTMLButtonElement>('button');
      firstButton?.focus();
    } else if (wasOpenRef.current) {
      triggerRef.current?.focus({ preventScroll: true });
    }
    wasOpenRef.current = open;

    return () => {
      if (topbar) topbar.inert = false;
      if (dashboard) dashboard.inert = false;
    };
  }, [open, updatePosition, topbarRef, dashboardRef, triggerRef]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;

    const onResize = () => updatePosition();
    const onKeyDown = (event: KeyboardEvent) => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'Tab') {
        const buttons = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button'));
        if (buttons.length === 0) return;
        event.preventDefault();
        const currentIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const nextIndex =
          currentIndex < 0
            ? event.shiftKey
              ? buttons.length - 1
              : 0
            : (currentIndex + buttons.length + (event.shiftKey ? -1 : 1)) % buttons.length;
        buttons[nextIndex]?.focus();
      }
    };

    const onFocusIn = (event: FocusEvent) => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      if (!dialog.contains(event.target as Node | null)) {
        dialog.querySelector<HTMLButtonElement>('button')?.focus();
      }
    };

    window.addEventListener('resize', onResize);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [open, onClose, updatePosition]);

  return (
    <>
      <div
        className="vx-scrim"
        id="vx-scrim"
        aria-hidden="true"
        hidden={!open}
        onClick={onClose}
      />
      <section
        ref={dialogRef}
        className="vx-dialog"
        id="vx-customize-dialog"
        data-eu-id="eu_L1_vx_customize_dialog"
        data-eu-mutable="OPEN"
        data-state={open ? 'open' : 'closed'}
        role="dialog"
        aria-labelledby="vx-dialog-title"
        aria-modal="true"
        aria-hidden={!open}
        hidden={!open}
        style={
          {
            '--dialog-top': `${position.top}px`,
            '--dialog-right': `${position.right}px`,
          } as React.CSSProperties
        }
      >
        <header className="vx-dialog-header">
          <h2 id="vx-dialog-title">Customize</h2>
          <div className="vx-dialog-actions">
            <button
              className="vx-icon-button vx-dialog-reset"
              id="vx-reset"
              type="button"
              onClick={onReset}
            >
              Reset
            </button>
            <button
              className="vx-icon-button vx-dialog-close"
              id="vx-close"
              type="button"
              aria-label="Close Customize"
              onClick={onClose}
            >
              <svg className="vx-icon" aria-hidden="true">
                <use href="#vx-icon-close" />
              </svg>
            </button>
          </div>
        </header>

        <section className="vx-dialog-section" aria-labelledby="vx-palette-title">
          <h3 id="vx-palette-title">Palette</h3>
          <div
            className="vx-swatches"
            id="vx-palettes"
            role="group"
            aria-labelledby="vx-palette-title"
          >
            {VELTRIX_PALETTE_ORDER.map((id) => {
              const item = VELTRIX_PALETTES[id];
              return (
                <button
                  key={item.id}
                  type="button"
                  data-palette-choice={item.id}
                  aria-pressed={palette === item.id}
                  onClick={() => onSelectPalette(item.id, item.label)}
                >
                  <span
                    className="vx-swatch"
                    aria-hidden="true"
                    style={
                      {
                        '--swatch-light': item.swatchLight,
                        '--swatch-color': item.swatchColor,
                      } as React.CSSProperties
                    }
                  />
                  {item.label}
                </button>
              );
            })}
          </div>
        </section>

        <section className="vx-dialog-section" aria-labelledby="vx-layout-title">
          <h3 id="vx-layout-title">Layout</h3>
          <div
            className="vx-layouts"
            id="vx-layouts"
            role="group"
            aria-labelledby="vx-layout-title"
          >
            {VELTRIX_LAYOUT_OPTIONS.map((item) => (
              <button
                key={item.id}
                className="vx-layout-option"
                type="button"
                data-layout-choice={item.id}
                aria-pressed={layout === item.id}
                onClick={() => onSelectLayout(item.id, item.label)}
              >
                <LayoutThumbnail id={item.id} />
                <span className="vx-layout-meta">
                  <strong>{item.label}</strong>
                  <small>{item.description}</small>
                </span>
              </button>
            ))}
          </div>
        </section>
      </section>
    </>
  );
}
