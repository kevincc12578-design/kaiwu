import React, { useEffect, useRef } from 'react';
import {
  QUADRUPOLE_FRAMES_PER_CYCLE,
  QUADRUPOLE_INSTANCE_COUNT,
  QUADRUPOLE_TRIS_PER_DIPOLE,
  type QuadrupoleBudgetTier,
  type QuadrupolePresetSpec,
} from './quadrupole-data.js';

export interface QuadrupoleSpecDialogProps {
  open: boolean;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  budgetTier: QuadrupoleBudgetTier;
  preset: QuadrupolePresetSpec;
  fluxGain: number;
  harmonics: number;
  orbitRadius: number;
  damping: number;
  onClose: () => void;
  onJumpToTuning: () => void;
}

export function QuadrupoleSpecDialog({
  open,
  triggerRef,
  budgetTier,
  preset,
  fluxGain,
  harmonics,
  orbitRadius,
  damping,
  onClose,
  onJumpToTuning,
}: QuadrupoleSpecDialogProps): React.ReactElement {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef<boolean>(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      wasOpenRef.current = true;
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute('open', '');
          }
        } else {
          dialog.setAttribute('open', '');
        }
      }
      closeButtonRef.current?.focus({ preventScroll: true });
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      if (dialog.open) {
        if (typeof dialog.close === 'function') {
          try {
            dialog.close();
          } catch {
            dialog.removeAttribute('open');
          }
        } else {
          dialog.removeAttribute('open');
        }
      }
      triggerRef.current?.focus({ preventScroll: true });
    }
  }, [open, triggerRef]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDialogElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const stops = Array.from(
      dialog.querySelectorAll<HTMLElement>('button, a[href], input, select, [tabindex]:not([tabindex="-1"])'),
    ).filter((el) => !el.hasAttribute('disabled') && el.tabIndex >= 0);
    if (stops.length === 0) return;

    const currentIdx = stops.indexOf(document.activeElement as HTMLElement);
    if (event.shiftKey) {
      if (currentIdx <= 0) {
        event.preventDefault();
        stops[stops.length - 1]!.focus();
      }
    } else if (currentIdx === stops.length - 1 || currentIdx < 0) {
      event.preventDefault();
      stops[0]!.focus();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      id="qp-spec-dialog"
      className="qp-spec-dialog"
      data-eu-id="eu_L1_qp_spec_dialog"
      data-eu-role="dialog"
      data-eu-mutable="OPEN"
      data-state={open ? 'open' : 'closed'}
      data-open={open ? 'true' : 'false'}
      aria-labelledby="qp-spec-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div className="qp-spec-head">
        <div>
          <p className="qp-eyebrow">OPTICAL FIELD MONOGRAPH · v3.6</p>
          <h2 id="qp-spec-dialog-title" className="qp-spec-title">
            Quadrupole Trap Specifications
          </h2>
        </div>
        <button
          ref={closeButtonRef}
          type="button"
          className="qp-btn"
          data-close-spec
          onClick={onClose}
        >
          Close ×
        </button>
      </div>

      <div className="qp-spec-body">
        <code className="qp-formula">
          W(z) = G · ∑ sₖ log(z − zₖ) + (ε / H) Re(zᴴ), &nbsp;sₖ ∈ {'{+1, −1}'}
        </code>
        <p className="qp-spec-copy">
          Real potential contours trace equipotential shells while imaginary argument shear drives closed helical
          streamlines. Switching between Stage 0 and Stage 1 disposes and reallocates GPU buffers inside the single
          shared WebGL2 context with zero undisposed resource delta.
        </p>

        <table className="qp-table">
          <caption>Active trap configuration &amp; WebGL2 budget envelope</caption>
          <tbody>
            <tr>
              <th scope="row">Active Preset</th>
              <td className="qp-mono">{`${preset.code} · ${preset.name}`}</td>
            </tr>
            <tr>
              <th scope="row">Render Tier</th>
              <td className="qp-mono">
                {budgetTier === 'shader_single_pass'
                  ? 'Stage 0 · shader_single_pass (1 draw / 1 tri)'
                  : `Stage 1 · instanced_mesh (2 draws / ${1 + QUADRUPOLE_INSTANCE_COUNT * QUADRUPOLE_TRIS_PER_DIPOLE} tris)`}
              </td>
            </tr>
            <tr>
              <th scope="row">Flux Gain / Harmonics</th>
              <td className="qp-mono">{`${fluxGain.toFixed(2)} T · H${harmonics}`}</td>
            </tr>
            <tr>
              <th scope="row">Orbit Radius / Damping</th>
              <td className="qp-mono">{`${orbitRadius.toFixed(2)} R · ζ ${damping.toFixed(2)}`}</td>
            </tr>
            <tr>
              <th scope="row">Phase Cycle &amp; Guards</th>
              <td className="qp-mono">{`${QUADRUPOLE_FRAMES_PER_CYCLE} frames · Hidden 0 draws · <20ms SVG`}</td>
            </tr>
          </tbody>
        </table>

        <div className="qp-spec-actions">
          <button
            type="button"
            className="qp-btn qp-btn-primary"
            data-spec-jump-tuning
            onClick={() => {
              onClose();
              onJumpToTuning();
            }}
          >
            Jump to Tuning Console ↘
          </button>
          <button type="button" className="qp-btn" onClick={onClose}>
            Return to Field
          </button>
        </div>
      </div>
    </dialog>
  );
}
