import React, { useEffect, useState } from 'react';
import { clamp, useReducedMotion, useSpringCss } from '../../shared/hooks.js';
import { BlurTextMorph } from '../blur-text-morph/index.js';

export interface SubscriptionPausePickerProps {
  euId?: string;
  pauseMonths?: '1' | '2' | '3' | number;
  monthlyPrice?: number;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const MONTHS = ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May'] as const;
const NEXT_DATES: Record<number, string> = {
  1: 'Jan 14, 2027',
  2: 'Feb 14, 2027',
  3: 'Mar 14, 2027',
};

export function SubscriptionPausePicker({
  euId = 'eu_subscription_pause_picker',
  pauseMonths = '1',
  monthlyPrice = 12,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: SubscriptionPausePickerProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const spring = useSpringCss('snappy', reducedMotion);
  const safePrice = clamp(Math.round(Number(monthlyPrice) || 12), 5, 99);
  const parseMonths = (v: '1' | '2' | '3' | number) => clamp(Number(v) || 1, 1, 3);

  const [months, setMonths] = useState<number>(() => parseMonths(pauseMonths));
  const [status, setStatus] = useState<'active' | 'paused'>('active');

  useEffect(() => {
    setMonths(parseMonths(pauseMonths));
    setStatus('active');
  }, [pauseMonths]);

  const savedAmount = months * safePrice;
  const nextChargeIndex = months; // Dec=0 is skipped for 1 month, Jan=1 is next charge; etc.
  const nextDateText = NEXT_DATES[months] ?? 'Jan 14, 2027';

  return (
    <section
      data-eu-id={euId}
      data-pause-months={months}
      data-state={status}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="订阅暂停时长联动卡片"
      style={{
        width: '100%',
        maxWidth: 420,
        boxSizing: 'border-box',
        padding: 20,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        fontFamily: 'var(--kw-font-sans)',
        color: 'var(--kw-ink)',
        display: 'flex',
        flexDirection: 'column',
        gap: 15,
      }}
    >
      <header style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 700, color: 'var(--kw-ink)' }}>Pro plan</h3>
          <div style={{ fontSize: 12.5, color: 'var(--kw-ink-muted)', marginTop: 2 }}>
            ${safePrice}/month · Visa 4242
          </div>
        </div>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 10px',
            borderRadius: 999,
            fontSize: 12,
            fontWeight: 600,
            background: status === 'paused' ? 'color-mix(in srgb, #d97706 14%, var(--kw-surface))' : 'color-mix(in srgb, #16a34a 14%, var(--kw-surface))',
            color: status === 'paused' ? '#b45309' : '#15803d',
          }}
        >
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor' }} />
          {status === 'paused' ? 'Paused' : 'Active'}
        </span>
      </header>

      <div>
        <div style={{ fontSize: 12, color: 'var(--kw-ink-muted)' }}>Next charge after pause</div>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 4, gap: 8 }}>
          <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.03em', color: 'var(--kw-ink)' }}>
            <BlurTextMorph compact text={nextDateText} reducedMotion={reducedMotion} lowGpu={lowGpu} />
          </div>
          <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--kw-ink-muted)', fontVariantNumeric: 'tabular-nums' }}>
            ${safePrice}.00
          </span>
        </div>
      </div>

      {/* 1 / 2 / 3 month spring segmented control */}
      <div
        role="tablist"
        aria-label="暂停时长"
        style={{
          position: 'relative',
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          padding: 3,
          borderRadius: 'var(--kw-radius-md)',
          background: 'var(--kw-surface-elevated)',
          border: '1px solid var(--kw-border)',
        }}
      >
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 3,
            bottom: 3,
            left: 3,
            width: 'calc((100% - 6px) / 3)',
            borderRadius: 'calc(var(--kw-radius-md) - 2px)',
            background: 'var(--kw-surface)',
            border: '1px solid var(--kw-border)',
            boxShadow: lowGpu ? 'none' : '0 2px 6px rgba(15, 23, 42, 0.08)',
            transform: `translateX(${(months - 1) * 100}%)`,
            transition: reducedMotion ? 'none' : `transform ${spring.durationMs}ms ${spring.easing}`,
            pointerEvents: 'none',
          }}
        />
        {[1, 2, 3].map((m) => {
          const active = months === m;
          return (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => { setMonths(m); setStatus('active'); }}
              style={{
                position: 'relative',
                zIndex: 1,
                border: 'none',
                background: 'transparent',
                padding: '7px 6px',
                fontSize: 12.5,
                fontWeight: active ? 700 : 500,
                color: active ? 'var(--kw-ink)' : 'var(--kw-ink-muted)',
                cursor: 'pointer',
              }}
            >
              {m} {m === 1 ? 'month' : 'months'}
            </button>
          );
        })}
      </div>

      {/* 6-month calendar strip with sliding green highlight frame */}
      <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 5 }}>
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            width: 'calc((100% - 25px) / 6)',
            borderRadius: 'var(--kw-radius-sm)',
            border: '1.8px solid #16a34a',
            background: 'color-mix(in srgb, #16a34a 10%, transparent)',
            transform: `translateX(calc(${nextChargeIndex * 100}% + ${nextChargeIndex * 5}px))`,
            transition: reducedMotion ? 'none' : `transform ${spring.durationMs}ms ${spring.easing}`,
            pointerEvents: 'none',
            boxSizing: 'border-box',
          }}
        />
        {MONTHS.map((label, idx) => {
          const isSkipped = idx < months;
          const isNext = idx === nextChargeIndex;
          return (
            <div
              key={label}
              style={{
                position: 'relative',
                zIndex: 1,
                padding: '8px 4px',
                borderRadius: 'var(--kw-radius-sm)',
                border: '1px solid var(--kw-border)',
                background: isNext ? 'transparent' : 'var(--kw-surface-elevated)',
                textAlign: 'center',
                opacity: isSkipped ? 0.5 : 1,
                transition: reducedMotion ? 'none' : 'opacity 200ms ease',
              }}
            >
              <div style={{ fontSize: 11.5, fontWeight: isNext ? 700 : 600, color: isNext ? '#15803d' : 'var(--kw-ink)' }}>
                {label}
              </div>
              <div
                style={{
                  fontSize: 11,
                  marginTop: 2,
                  fontVariantNumeric: 'tabular-nums',
                  color: isNext ? '#15803d' : 'var(--kw-ink-muted)',
                  textDecoration: isSkipped ? 'line-through' : 'none',
                }}
              >
                ${safePrice}
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ fontSize: 12.5, color: 'var(--kw-ink-muted)' }}>
        You won&apos;t be charged{' '}
        <strong style={{ color: 'var(--kw-ink)' }}>
          <BlurTextMorph compact text={`$${savedAmount}`} reducedMotion={reducedMotion} lowGpu={lowGpu} blurPx={3} travelPx={3} />
        </strong>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 8 }}>
        <button
          type="button"
          onClick={() => setStatus('active')}
          style={{
            padding: '9px 14px',
            borderRadius: 'var(--kw-radius-md)',
            border: '1px solid var(--kw-border)',
            background: 'var(--kw-surface-elevated)',
            color: 'var(--kw-ink)',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Keep plan
        </button>
        <button
          type="button"
          onClick={() => setStatus((s) => (s === 'paused' ? 'active' : 'paused'))}
          style={{
            padding: '9px 14px',
            borderRadius: 'var(--kw-radius-md)',
            border: '1px solid transparent',
            background: status === 'paused' ? '#15803d' : 'var(--kw-ink)',
            color: status === 'paused' ? '#ffffff' : 'var(--kw-surface)',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            transition: reducedMotion ? 'none' : 'background-color 200ms ease',
          }}
        >
          <BlurTextMorph
            compact
            text={status === 'paused' ? `✓ Paused for ${months} ${months === 1 ? 'month' : 'months'}` : `Pause ${months} ${months === 1 ? 'month' : 'months'}`}
            reducedMotion={reducedMotion}
            lowGpu={lowGpu}
            blurPx={3}
            travelPx={3}
          />
        </button>
      </div>
    </section>
  );
}
