import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { clamp, stepHookSpring, useReducedMotion } from '../../shared/hooks.js';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface GlyphViewportRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ExactGlyphReelProps {
  euId?: string;
  value?: string;
  presetValue?: string;
  label?: string;
  fontSizePx?: number;
  durationMs?: number;
  tabularMono?: boolean;
  compact?: boolean;
  showControls?: boolean;
  showStatusBadge?: boolean;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  springPhysics?: boolean;
}

const PRESET_VALUES = ['$148,400', '99.4%', '2,048', '48,920'] as const;

interface ReelTrackJob {
  wheel: HTMLElement;
  travel: number;
  delay: number;
  position: number;
  velocity: number;
  settled: boolean;
}

interface SharedReelJob {
  startedAt: number;
  lastTickAt: number;
  durationMs: number;
  springPhysics: boolean;
  tracks: ReelTrackJob[];
  onSettle: () => void;
}

const activeReelJobs = new Map<string, SharedReelJob>();
const lastCarryVelocity = new Map<string, number>();
let sharedRafId: number | null = null;

function tickSharedReels(now: number): void {
  sharedRafId = null;
  for (const [jobId, job] of Array.from(activeReelJobs.entries())) {
    const dt = clamp((now - job.lastTickAt) / 1000, 0.001, 0.05);
    job.lastTickAt = now;
    let allSettled = true;
    let peakVelocity = 0;

    for (const track of job.tracks) {
      const elapsed = now - job.startedAt - track.delay;
      if (elapsed <= 0) {
        allSettled = false;
        track.wheel.style.transform = `translateY(${(-track.travel * track.position).toFixed(4)}px)`;
        continue;
      }

      if (job.springPhysics) {
        const stiffness = clamp(Math.round((620 / Math.max(180, job.durationMs)) * 220), 120, 420);
        const damping = Math.round(2 * Math.sqrt(stiffness) * 0.94);
        const next = stepHookSpring(
          { position: track.position, velocity: track.velocity },
          1,
          dt,
          { stiffness, damping, mass: 1, precision: 0.0015 },
        );
        track.position = next.position;
        track.velocity = next.velocity;
        track.settled = next.atRest || elapsed >= job.durationMs * 1.45;
        if (!track.settled) allSettled = false;
        const clampedPos = track.settled ? 1 : track.position;
        peakVelocity = Math.max(peakVelocity, Math.abs(track.velocity));
        track.wheel.style.transform = `translateY(${(-track.travel * clampedPos).toFixed(4)}px)`;
      } else {
        const progress = clamp(elapsed / Math.max(1, job.durationMs), 0, 1);
        if (progress < 1) allSettled = false;
        const eased = 1 - (1 - progress) ** 3;
        track.position = eased;
        track.velocity = 3 * (1 - progress) ** 2 / Math.max(0.18, job.durationMs / 1000);
        peakVelocity = Math.max(peakVelocity, track.velocity);
        track.wheel.style.transform = `translateY(${(-track.travel * eased).toFixed(4)}px)`;
      }
    }

    lastCarryVelocity.set(jobId, peakVelocity);
    if (allSettled) {
      activeReelJobs.delete(jobId);
      lastCarryVelocity.delete(jobId);
      job.onSettle();
    }
  }
  if (activeReelJobs.size > 0 && typeof requestAnimationFrame === 'function') {
    sharedRafId = requestAnimationFrame(tickSharedReels);
  }
}

function scheduleSharedReel(jobId: string, job: SharedReelJob): void {
  activeReelJobs.set(jobId, job);
  if (sharedRafId === null && typeof requestAnimationFrame === 'function') {
    sharedRafId = requestAnimationFrame(tickSharedReels);
  }
}

function cancelSharedReel(jobId: string): void {
  activeReelJobs.delete(jobId);
  if (activeReelJobs.size === 0 && sharedRafId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(sharedRafId);
    sharedRafId = null;
  }
}

function round4(value: number): number {
  return Number(value.toFixed(4));
}

const EXACT_GLYPH_REEL_CSS = `
.kw-egr-readout {
  display: inline-flex;
  align-items: baseline;
  white-space: nowrap;
  font-kerning: none;
  max-width: 100%;
}
.kw-egr-sep {
  display: inline-block;
}
.kw-egr-slot-host {
  position: relative;
  display: inline-block;
  overflow: visible;
  font-kerning: none;
}
.kw-egr-glyph-text {
  display: inline;
}
.kw-egr-slot-host[data-glyph-settled="false"] > .kw-egr-glyph-text {
  color: transparent;
}
.kw-egr-overlay {
  position: absolute;
  overflow: hidden;
  pointer-events: none;
  text-align: left;
  color: var(--kw-ink);
}
.kw-egr-slot-host[data-glyph-settled="true"] > .kw-egr-overlay {
  display: none;
}
.kw-egr-slot-host[data-glyph-settled="false"] > .kw-egr-overlay {
  display: block;
}
.kw-egr-wheel, .kw-egr-wheel > span {
  display: block;
}
.kw-egr-wheel > span {
  letter-spacing: 0;
}
.kw-egr-wheel > span::before {
  content: attr(data-digit);
}
`;

export function ExactGlyphReel({
  euId = 'eu_exact_glyph_reel',
  value: valueProp,
  presetValue = '$148,400',
  label = 'EXACT GLYPH RECT TELEMETRY',
  fontSizePx = 44,
  durationMs = 620,
  tabularMono = true,
  compact = false,
  showControls = true,
  showStatusBadge = false,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
  springPhysics = true,
}: ExactGlyphReelProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const jobId = useId();
  const resolvedInitial = valueProp ?? presetValue ?? '$148,400';

  const [displayValue, setDisplayValue] = useState<string>(resolvedInitial);
  const [settled, setSettled] = useState<boolean>(true);
  const [rollEpoch, setRollEpoch] = useState<number>(0);

  const slotRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const glyphTextRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const overlayRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const prevValuePropRef = useRef<string>(resolvedInitial);

  const safeFontSize = clamp(Number(fontSizePx) || 44, 24, 72);
  const safeDuration = clamp(Number(durationMs) || 620, 180, 900);

  const tokens = React.useMemo(() => {
    let digitOrder = 0;
    return Array.from(displayValue, (ch, charIndex) => {
      const isDigit = /\d/.test(ch);
      const order = isDigit ? digitOrder++ : -1;
      return { ch, charIndex, isDigit, order };
    });
  }, [displayValue]);

  const digitCount = React.useMemo(
    () => tokens.reduce((count, item) => count + (item.isDigit ? 1 : 0), 0),
    [tokens],
  );

  useEffect(() => {
    const incoming = valueProp ?? presetValue ?? '$148,400';
    if (incoming !== prevValuePropRef.current) {
      prevValuePropRef.current = incoming;
      setDisplayValue(incoming);
      setRollEpoch((n) => n + 1);
    }
  }, [valueProp, presetValue]);

  const clearOverlayAndRestoreColor = useCallback(() => {
    cancelSharedReel(jobId);
    for (let i = 0; i < digitCount; i += 1) {
      const overlay = overlayRefs.current[i];
      if (overlay) {
        overlay.replaceChildren();
      }
      const slot = slotRefs.current[i];
      if (slot) {
        slot.setAttribute('data-glyph-settled', 'true');
      }
    }
    setSettled(true);
  }, [digitCount, jobId]);

  const measureSlotBaselines = useCallback((): Array<{
    order: number;
    digit: number;
    slot: HTMLSpanElement;
    overlay: HTMLSpanElement;
    rect: GlyphViewportRect;
    relX: number;
    relY: number;
    relWidth: number;
    relHeight: number;
  }> => {
    if (typeof document === 'undefined') return [];
    const range = document.createRange();
    const measured: Array<{
      order: number;
      digit: number;
      slot: HTMLSpanElement;
      overlay: HTMLSpanElement;
      rect: GlyphViewportRect;
      relX: number;
      relY: number;
      relWidth: number;
      relHeight: number;
    }> = [];

    for (let order = 0; order < digitCount; order += 1) {
      const slot = slotRefs.current[order];
      const textWrap = glyphTextRefs.current[order];
      const overlay = overlayRefs.current[order];
      if (!slot || !textWrap || !overlay) continue;
      const textNode = textWrap.firstChild;
      if (!textNode || textNode.nodeType !== Node.TEXT_NODE) continue;

      range.selectNodeContents(textNode);
      const digitRect = range.getBoundingClientRect();
      const slotRect = slot.getBoundingClientRect();
      if (digitRect.width <= 0 || digitRect.height <= 0) continue;

      const computed = getComputedStyle(slot);
      const cssWidth = Number.parseFloat(computed.width);
      const cssHeight = Number.parseFloat(computed.height);
      const scaleX = cssWidth > 0 ? slotRect.width / cssWidth : 1;
      const scaleY = cssHeight > 0 ? slotRect.height / cssHeight : 1;

      const baseline: GlyphViewportRect = {
        x: round4(digitRect.x),
        y: round4(digitRect.y),
        width: round4(digitRect.width),
        height: round4(digitRect.height),
      };
      slot.setAttribute('data-glyph-baseline-rect', JSON.stringify(baseline));

      const rawDigit = Number(slot.getAttribute('data-glyph-digit') ?? '0');
      measured.push({
        order,
        digit: Number.isFinite(rawDigit) ? rawDigit : 0,
        slot,
        overlay,
        rect: baseline,
        relX: round4((digitRect.left - slotRect.left) / scaleX),
        relY: round4((digitRect.top - slotRect.top) / scaleY),
        relWidth: round4(digitRect.width / scaleX),
        relHeight: round4(digitRect.height / scaleY),
      });
    }

    return measured;
  }, [digitCount]);

  const syncAndMaybeRoll = useCallback(
    (animate: boolean) => {
      clearOverlayAndRestoreColor();
      const metrics = measureSlotBaselines();
      if (
        !animate ||
        reducedMotion ||
        typeof document === 'undefined' ||
        document.hidden ||
        metrics.length === 0
      ) {
        return;
      }

      const carriedVel = clamp((lastCarryVelocity.get(jobId) ?? 0) * 0.35, 0, 2.2);
      const tracks: ReelTrackJob[] = metrics.map((item) => {
        const turns = 12 + item.order * 2;
        const first = (item.digit + 20 - turns) % 10;

        item.slot.setAttribute('data-glyph-settled', 'false');
        item.overlay.style.left = `${(item.relX - 1).toFixed(4)}px`;
        item.overlay.style.top = `${item.relY.toFixed(4)}px`;
        item.overlay.style.width = `${(item.relWidth + 2).toFixed(4)}px`;
        item.overlay.style.height = `${item.relHeight.toFixed(4)}px`;

        const wheel = document.createElement('span');
        wheel.className = 'kw-egr-wheel';
        for (let turn = 0; turn <= turns; turn += 1) {
          const face = document.createElement('span');
          face.setAttribute('data-digit', String((first + turn) % 10));
          face.style.height = `${item.relHeight.toFixed(4)}px`;
          face.style.lineHeight = `${item.relHeight.toFixed(4)}px`;
          face.style.paddingLeft = '1px';
          wheel.append(face);
        }
        item.overlay.replaceChildren(wheel);

        return {
          wheel,
          travel: turns * item.relHeight,
          delay: item.order * 24,
          position: 0,
          velocity: carriedVel,
          settled: false,
        };
      });

      const now = performance.now();
      setSettled(false);
      scheduleSharedReel(jobId, {
        startedAt: now,
        lastTickAt: now,
        durationMs: safeDuration,
        springPhysics,
        tracks,
        onSettle: () => {
          clearOverlayAndRestoreColor();
          measureSlotBaselines();
        },
      });
    },
    [clearOverlayAndRestoreColor, jobId, measureSlotBaselines, reducedMotion, safeDuration, springPhysics],
  );

  useIsomorphicLayoutEffect(() => {
    slotRefs.current.length = digitCount;
    glyphTextRefs.current.length = digitCount;
    overlayRefs.current.length = digitCount;
    syncAndMaybeRoll(rollEpoch > 0 && !reducedMotion);
    return () => {
      cancelSharedReel(jobId);
    };
  }, [displayValue, digitCount, rollEpoch, safeFontSize, tabularMono, reducedMotion, syncAndMaybeRoll, jobId]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const remeasure = () => {
      measureSlotBaselines();
    };
    window.addEventListener('resize', remeasure);
    window.addEventListener('scroll', remeasure, { passive: true });
    let active = true;
    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (active) remeasure();
      });
    }
    return () => {
      active = false;
      window.removeEventListener('resize', remeasure);
      window.removeEventListener('scroll', remeasure);
    };
  }, [measureSlotBaselines]);

  const handleSelectPreset = (nextVal: string) => {
    setDisplayValue(nextVal);
    setRollEpoch((n) => n + 1);
  };

  return (
    <section
      data-eu-id={euId}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      data-glyph-value={displayValue}
      className="kw-root"
      aria-label="Exact-Glyph-Rect 零畸变数字滚轮"
      style={{
        width: '100%',
        maxWidth: '100%',
        padding: compact ? 14 : 20,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        boxShadow: lowGpu ? 'none' : 'var(--kw-shadow-sm)',
        display: 'flex',
        flexDirection: 'column',
        gap: compact ? 10 : 14,
      }}
    >
      <style>{EXACT_GLYPH_REEL_CSS}</style>

      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <span
          style={{
            fontFamily: 'var(--kw-font-mono)',
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: '0.1em',
            color: 'var(--kw-ink-muted)',
          }}
        >
          {label}
        </span>
        {showStatusBadge === true && (
          <span
            style={{
              fontFamily: 'var(--kw-font-mono)',
              fontSize: 11,
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: 999,
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-surface-elevated)',
              color: 'var(--kw-ink)',
            }}
          >
            {reducedMotion ? 'STILL · 0ms' : settled ? 'SETTLED · ≤0.05px' : 'ROLLING'}
          </span>
        )}
      </header>

      <div
        style={{
          padding: compact ? '14px 12px' : '22px 16px',
          borderRadius: 'var(--kw-radius-md)',
          border: '1px solid var(--kw-border)',
          background: 'var(--kw-bg)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: compact ? 76 : 108,
          maxWidth: '100%',
        }}
      >
        <span
          className="kw-egr-readout"
          aria-label={displayValue}
          style={{
            fontFamily: tabularMono ? 'var(--kw-font-mono)' : 'var(--kw-font-sans)',
            fontSize: `clamp(24px, 11vw, ${safeFontSize}px)`,
            fontWeight: 700,
            lineHeight: 1.04,
            letterSpacing: tabularMono ? '-0.02em' : '-0.04em',
            fontVariantNumeric: tabularMono ? 'tabular-nums' : 'normal',
            color: 'var(--kw-ink)',
          }}
        >
          {tokens.map((token) =>
            token.isDigit ? (
              <span
                key={`d-${token.charIndex}`}
                ref={(el) => {
                  slotRefs.current[token.order] = el;
                }}
                className="kw-egr-slot-host"
                data-kaiwu-glyph-reel="true"
                data-glyph-digit={token.ch}
                data-glyph-settled={settled ? 'true' : 'false'}
              >
                <span
                  ref={(el) => {
                    glyphTextRefs.current[token.order] = el;
                  }}
                  className="kw-egr-glyph-text"
                >
                  {token.ch}
                </span>
                <span
                  ref={(el) => {
                    overlayRefs.current[token.order] = el;
                  }}
                  className="kw-egr-overlay"
                  aria-hidden="true"
                />
              </span>
            ) : (
              <span key={`s-${token.charIndex}`} className="kw-egr-sep">
                {token.ch}
              </span>
            ),
          )}
        </span>
      </div>

      {showControls ? (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <div role="group" aria-label="滚轮数值预设" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {PRESET_VALUES.map((item) => {
            const active = displayValue === item;
            return (
              <button
                key={item}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectPreset(item)}
                style={{
                  padding: '5px 10px',
                  borderRadius: 'var(--kw-radius-sm)',
                  border: `1px solid ${active ? 'var(--kw-accent)' : 'var(--kw-border)'}`,
                  background: active ? 'var(--kw-accent)' : 'var(--kw-surface-elevated)',
                  color: active ? 'var(--kw-accent-ink)' : 'var(--kw-ink)',
                  fontFamily: 'var(--kw-font-mono)',
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {item}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setRollEpoch((n) => n + 1)}
          style={{
            padding: '5px 12px',
            borderRadius: 'var(--kw-radius-sm)',
            border: '1px solid var(--kw-border)',
            background: 'var(--kw-surface-elevated)',
            color: 'var(--kw-ink)',
            fontFamily: 'var(--kw-font-mono)',
            fontSize: 11.5,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          重播滚轮
        </button>
      </div>
      ) : null}
    </section>
  );
}

export default ExactGlyphReel;
