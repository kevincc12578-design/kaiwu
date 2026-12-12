import React, { useEffect, useRef, useState } from 'react';
import { type HookSpringPreset, useReducedMotion, useSpringCss } from '../../shared/hooks.js';

export type MorphButtonPhase = 'idle' | 'loading' | 'success' | 'error';

export interface MorphActionButtonProps {
  euId?: string;
  phase?: MorphButtonPhase;
  idleLabel?: string;
  loadingLabel?: string;
  successLabel?: string;
  errorLabel?: string;
  springPreset?: HookSpringPreset;
  pill?: boolean;
  compact?: boolean;
  minWidthPx?: number;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  onActivate?: () => void;
  onPhaseChange?: (next: MorphButtonPhase) => void;
}

const MORPH_BTN_CSS = `
@keyframes kw-mab-spin {
  to { transform: rotate(360deg); }
}
@keyframes kw-mab-shake {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-5px); }
  45% { transform: translateX(4.5px); }
  70% { transform: translateX(-3px); }
  88% { transform: translateX(1.5px); }
}
.kw-mab-btn {
  position: relative;
  display: inline-grid;
  place-items: center;
  min-height: 38px;
  padding: 0 16px;
  border: 1px solid var(--kw-border);
  font-family: var(--kw-font-sans);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  overflow: hidden;
  user-select: none;
  box-sizing: border-box;
  transform: translateZ(0);
}
.kw-mab-btn:active {
  transform: scale(0.97);
}
.kw-mab-layer {
  grid-area: 1 / 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  white-space: nowrap;
}
.kw-mab-spinner {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid currentColor;
  border-top-color: transparent;
  animation: kw-mab-spin 640ms linear infinite;
}
.kw-mab-shake {
  animation: kw-mab-shake 360ms cubic-bezier(0.36, 0.07, 0.19, 0.97);
}
@media (prefers-reduced-motion: reduce) {
  .kw-mab-spinner, .kw-mab-shake { animation: none; }
}
`;

export function MorphActionButton({
  euId = 'eu_morph_action_button',
  phase: phaseProp,
  idleLabel = 'Publish changes',
  loadingLabel = 'Publishing…',
  successLabel = 'Published',
  errorLabel = 'Retry publish',
  springPreset = 'snappy',
  pill = false,
  compact = false,
  minWidthPx = 148,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
  onActivate,
  onPhaseChange,
}: MorphActionButtonProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const spring = useSpringCss(springPreset, reducedMotion);
  const [internalPhase, setInternalPhase] = useState<MorphButtonPhase>(phaseProp ?? 'idle');
  const [shakeEpoch, setShakeEpoch] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activePhase = phaseProp ?? internalPhase;

  useEffect(() => {
    if (phaseProp !== undefined) {
      setInternalPhase(phaseProp);
      if (phaseProp === 'error') setShakeEpoch((n) => n + 1);
    }
  }, [phaseProp]);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const handleClick = () => {
    if (onActivate) {
      onActivate();
      return;
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    const setPhase = (next: MorphButtonPhase) => {
      setInternalPhase(next);
      onPhaseChange?.(next);
      if (next === 'error') setShakeEpoch((n) => n + 1);
    };
    if (activePhase === 'idle' || activePhase === 'error') {
      setPhase('loading');
      timerRef.current = setTimeout(() => {
        setPhase('success');
        timerRef.current = setTimeout(() => setPhase('idle'), 1400);
      }, 680);
    } else if (activePhase === 'loading') {
      setPhase('error');
    } else {
      setPhase('idle');
    }
  };

  const surfaceByPhase: Record<MorphButtonPhase, { bg: string; color: string; border: string }> = {
    idle: { bg: 'var(--kw-ink)', color: 'var(--kw-surface)', border: 'var(--kw-ink)' },
    loading: { bg: 'var(--kw-surface-elevated)', color: 'var(--kw-ink)', border: 'var(--kw-border)' },
    success: { bg: '#15803d', color: '#ffffff', border: '#15803d' },
    error: { bg: '#b91c1c', color: '#ffffff', border: '#b91c1c' },
  };
  const palette = surfaceByPhase[activePhase];
  const transitionStyle = reducedMotion
    ? 'none'
    : `transform ${spring.durationMs}ms ${spring.easing}, opacity 180ms ease, filter 180ms ease`;

  const phases: Array<{ id: MorphButtonPhase; label: string }> = [
    { id: 'idle', label: idleLabel },
    { id: 'loading', label: loadingLabel },
    { id: 'success', label: successLabel },
    { id: 'error', label: errorLabel },
  ];

  const buttonNode = (
    <button
      key={activePhase === 'error' ? `err-${shakeEpoch}` : 'btn'}
      type="button"
      data-state={activePhase}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      onClick={handleClick}
      className={`kw-mab-btn${activePhase === 'error' && !reducedMotion ? ' kw-mab-shake' : ''}`}
      aria-live="polite"
      style={{
        minWidth: minWidthPx,
        borderRadius: pill ? 999 : 'var(--kw-radius-md)',
        backgroundColor: palette.bg,
        color: palette.color,
        borderColor: palette.border,
        transition: reducedMotion
          ? 'none'
          : `background-color 200ms ease, color 200ms ease, border-color 200ms ease, transform ${spring.durationMs}ms ${spring.easing}`,
      }}
    >
      {phases.map((item) => {
        const isCurrent = item.id === activePhase;
        return (
          <span
            key={item.id}
            aria-hidden={!isCurrent}
            className="kw-mab-layer"
            style={{
              opacity: isCurrent ? 1 : 0,
              transform: isCurrent ? 'translateY(0) scale(1)' : 'translateY(6px) scale(0.95)',
              filter: isCurrent || reducedMotion || lowGpu ? 'blur(0px)' : 'blur(4px)',
              pointerEvents: isCurrent ? 'auto' : 'none',
              transition: transitionStyle,
            }}
          >
            {item.id === 'loading' && (
              <span
                className="kw-mab-spinner"
                aria-hidden="true"
                style={reducedMotion ? { animation: 'none' } : undefined}
              />
            )}
            {item.id === 'success' && (
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3.5 8.5 6.5 11.5 12.5 4.8" />
              </svg>
            )}
            {item.id === 'error' && (
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M8 4.5v4.2M8 11.4h.01" />
              </svg>
            )}
            <span>{item.label}</span>
          </span>
        );
      })}
    </button>
  );

  if (compact) {
    return (
      <>
        <style>{MORPH_BTN_CSS}</style>
        {buttonNode}
      </>
    );
  }

  return (
    <section
      data-eu-id={euId}
      data-state={activePhase}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="原地多态形变按钮"
      style={{
        width: '100%',
        maxWidth: '100%',
        boxSizing: 'border-box',
        padding: 18,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      <style>{MORPH_BTN_CSS}</style>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--kw-ink)' }}>Morph Action Button</span>
        <div role="tablist" aria-label="切换按钮态" style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap' }}>
          {(['idle', 'loading', 'success', 'error'] as const).map((item) => {
            const active = activePhase === item;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  if (timerRef.current) clearTimeout(timerRef.current);
                  setInternalPhase(item);
                  onPhaseChange?.(item);
                  if (item === 'error') setShakeEpoch((n) => n + 1);
                }}
                style={{
                  padding: '4px 9px',
                  borderRadius: 'var(--kw-radius-sm)',
                  border: '1px solid var(--kw-border)',
                  background: active ? 'var(--kw-accent)' : 'var(--kw-surface-elevated)',
                  color: active ? 'var(--kw-accent-ink)' : 'var(--kw-ink-muted)',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {item}
              </button>
            );
          })}
        </div>
      </div>
      <div
        style={{
          minHeight: 92,
          borderRadius: 'var(--kw-radius-md)',
          border: '1px solid var(--kw-border)',
          background: 'var(--kw-surface-elevated)',
          display: 'grid',
          placeItems: 'center',
          padding: 16,
        }}
      >
        {buttonNode}
      </div>
    </section>
  );
}
