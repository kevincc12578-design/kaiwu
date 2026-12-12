import React, { useEffect, useState } from 'react';
import { clamp, useReducedMotion, useSpringCss } from '../../shared/hooks.js';

export interface BlurTextMorphProps {
  euId?: string;
  text?: string;
  items?: readonly string[];
  activeIndex?: number;
  blurPx?: number;
  travelPx?: number;
  compact?: boolean;
  fontSizePx?: number;
  fontWeight?: number;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const DEFAULT_ITEMS = [
  'Check your email',
  'Welcome back, Maya',
  'Jan 14, 2027',
  'Feb 14, 2027',
] as const;

export function BlurTextMorph({
  euId = 'eu_blur_text_morph',
  text,
  items = DEFAULT_ITEMS,
  activeIndex = 0,
  blurPx = 5,
  travelPx = 6,
  compact = false,
  fontSizePx = 22,
  fontWeight = 700,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: BlurTextMorphProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const spring = useSpringCss('snappy', reducedMotion);
  const safeBlur = clamp(Number(blurPx) || 0, 0, 12);
  const safeTravel = clamp(Number(travelPx) || 0, 0, 16);

  const [index, setIndex] = useState(() => clamp(Math.trunc(activeIndex), 0, Math.max(0, items.length - 1)));
  useEffect(() => {
    setIndex(clamp(Math.trunc(activeIndex), 0, Math.max(0, items.length - 1)));
  }, [activeIndex, items.length]);

  const activeText = text ?? items[index] ?? '';
  const [current, setCurrent] = useState(activeText);
  const [previous, setPrevious] = useState<string | null>(null);
  const [entering, setEntering] = useState(false);

  useEffect(() => {
    if (activeText === current) return;
    if (reducedMotion) {
      setCurrent(activeText);
      setPrevious(null);
      setEntering(false);
      return;
    }
    setPrevious(current);
    setCurrent(activeText);
    setEntering(true);
    let innerRaf = 0;
    const outerRaf = typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame(() => {
        innerRaf = requestAnimationFrame(() => setEntering(false));
      })
      : 0;
    const timer = setTimeout(() => setPrevious(null), spring.durationMs + 40);
    return () => {
      if (outerRaf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(outerRaf);
      if (innerRaf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(innerRaf);
      clearTimeout(timer);
    };
  }, [activeText, current, reducedMotion, spring.durationMs]);

  const blurOff = reducedMotion || lowGpu ? 'blur(0px)' : `blur(${safeBlur}px)`;
  const transition = reducedMotion
    ? 'none'
    : `opacity 200ms ease, transform ${spring.durationMs}ms ${spring.easing}, filter 200ms ease`;

  const inlineStage = (
    <span
      style={{
        position: 'relative',
        display: 'inline-grid',
        alignItems: 'center',
        verticalAlign: 'baseline',
      }}
    >
      {previous !== null && (
        <span
          aria-hidden="true"
          style={{
            gridArea: '1 / 1',
            pointerEvents: 'none',
            opacity: entering ? 1 : 0,
            transform: entering ? 'translateY(0px)' : `translateY(${-safeTravel}px)`,
            filter: entering ? 'blur(0px)' : blurOff,
            transition,
            whiteSpace: 'nowrap',
          }}
        >
          {previous}
        </span>
      )}
      <span
        style={{
          gridArea: '1 / 1',
          opacity: entering ? 0 : 1,
          transform: entering ? `translateY(${safeTravel}px)` : 'translateY(0px)',
          filter: entering ? blurOff : 'blur(0px)',
          transition,
          whiteSpace: 'nowrap',
        }}
      >
        {current}
      </span>
    </span>
  );

  if (compact) {
    return inlineStage;
  }

  return (
    <section
      data-eu-id={euId}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="模糊消融文本变形器"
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
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--kw-ink)' }}>Blur Text Morph</span>
        <div role="tablist" aria-label="切换文案" style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap' }}>
          {items.map((label, idx) => (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={idx === index}
              onClick={() => setIndex(idx)}
              style={{
                padding: '4px 8px',
                borderRadius: 'var(--kw-radius-sm)',
                border: '1px solid var(--kw-border)',
                background: idx === index ? 'var(--kw-accent)' : 'var(--kw-surface-elevated)',
                color: idx === index ? 'var(--kw-accent-ink)' : 'var(--kw-ink-muted)',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {idx + 1}
            </button>
          ))}
        </div>
      </div>
      <div
        style={{
          minHeight: 84,
          borderRadius: 'var(--kw-radius-md)',
          border: '1px solid var(--kw-border)',
          background: 'var(--kw-surface-elevated)',
          display: 'grid',
          placeItems: 'center',
          padding: 16,
          fontSize: fontSizePx,
          fontWeight,
          color: 'var(--kw-ink)',
          letterSpacing: '-0.02em',
        }}
      >
        {inlineStage}
      </div>
    </section>
  );
}
