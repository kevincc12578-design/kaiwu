import React, { useEffect, useState } from 'react';
import { useReducedMotion, useSpringCss, useSpringValue } from '../../shared/hooks.js';

export type RewriteTone = 'original' | 'concise' | 'executive' | 'metrics';

export interface InlineRewriteDraftProps {
  euId?: string;
  tone?: RewriteTone;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const VERSIONS: ReadonlyArray<{ id: RewriteTone; label: string; body: string }> = [
  {
    id: 'original',
    label: 'Original',
    body: 'October was our strongest month. Revenue grew 18% to $142k MRR, mostly from the new annual plans we launched in early September. Churn stayed under 1% for a third month. We signed Kobe Freight as our first logistics customer, and the team is now 14 people.',
  },
  {
    id: 'concise',
    label: 'Concise',
    body: 'October hit $142k MRR (+18% MoM), driven by September annual plans. Churn remained below 1% for a third consecutive month, Kobe Freight joined as our first logistics customer, and headcount reached 14.',
  },
  {
    id: 'executive',
    label: 'Executive',
    body: 'October marked our strongest operating month to date: $142k MRR (+18%), sub-1% net churn for three straight months, and our first enterprise logistics win with Kobe Freight across a 14-person team.',
  },
  {
    id: 'metrics',
    label: 'Metrics-first',
    body: '$142k MRR (+18% MoM) · <1% churn (3rd straight month) · Annual plans led expansion · New anchor customer: Kobe Freight (logistics) · Team: 14.',
  },
];

export function InlineRewriteDraft({
  euId = 'eu_inline_rewrite_draft',
  tone = 'concise',
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: InlineRewriteDraftProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const spring = useSpringCss('snappy', reducedMotion);
  const [activeTone, setActiveTone] = useState<RewriteTone>(tone);
  const [applied, setApplied] = useState<boolean>(false);

  useEffect(() => {
    setActiveTone(tone);
    setApplied(false);
  }, [tone]);

  const current = VERSIONS.find((v) => v.id === activeTone) ?? VERSIONS[0]!;
  const wordCount = current.body.trim().split(/\s+/).length;
  const animatedWords = Math.round(useSpringValue(wordCount, 'snappy', reducedMotion));

  return (
    <section
      data-eu-id={euId}
      data-tone={activeTone}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="AI 文档行内改写建议卡片"
      style={{
        width: '100%',
        maxWidth: 460,
        boxSizing: 'border-box',
        padding: 20,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        fontFamily: 'var(--kw-font-sans)',
        color: 'var(--kw-ink)',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      <header style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--kw-ink)' }}>October update</h3>
          <div style={{ fontSize: 12, color: 'var(--kw-ink-muted)', marginTop: 2 }}>Draft · To investors</div>
        </div>
        <span style={{ fontSize: 12, color: applied ? '#15803d' : 'var(--kw-ink-muted)', fontWeight: applied ? 600 : 500 }}>
          {applied ? '✓ Suggestion applied' : 'Draft saved'}
        </span>
      </header>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div role="tablist" aria-label="改写建议版本" style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap' }}>
          {VERSIONS.map((item) => {
            const active = item.id === activeTone;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveTone(item.id);
                  setApplied(false);
                }}
                style={{
                  padding: '4px 9px',
                  borderRadius: 999,
                  border: active ? '1px solid var(--kw-ink)' : '1px solid var(--kw-border)',
                  background: active ? 'var(--kw-ink)' : 'var(--kw-surface-elevated)',
                  color: active ? 'var(--kw-surface)' : 'var(--kw-ink-muted)',
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: reducedMotion ? 'none' : 'background-color 180ms ease, color 180ms ease',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {activeTone !== 'original' && (
          <button
            type="button"
            onClick={() => setApplied(true)}
            style={{
              padding: '4px 10px',
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: applied ? '#15803d' : 'var(--kw-surface-elevated)',
              color: applied ? '#ffffff' : 'var(--kw-ink)',
              fontSize: 11.5,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {applied ? 'Applied' : 'Apply'}
          </button>
        )}
      </div>

      {/* Zero-jump layered blur-dissolve paragraph swap */}
      <div style={{ display: 'grid', minHeight: 116 }}>
        {VERSIONS.map((item) => {
          const active = item.id === activeTone;
          return (
            <p
              key={item.id}
              aria-hidden={!active}
              style={{
                gridArea: '1 / 1',
                margin: 0,
                fontSize: 14,
                lineHeight: 1.68,
                color: 'var(--kw-ink)',
                opacity: active ? 1 : 0,
                transform: active ? 'translateY(0)' : 'translateY(4px)',
                filter: active || reducedMotion || lowGpu ? 'blur(0px)' : 'blur(5px)',
                pointerEvents: active ? 'auto' : 'none',
                transition: reducedMotion
                  ? 'none'
                  : `opacity 220ms ease, transform ${spring.durationMs}ms ${spring.easing}, filter 220ms ease`,
              }}
            >
              {item.body}
            </p>
          );
        })}
      </div>

      <footer style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, borderTop: '1px solid var(--kw-border)', fontSize: 12, color: 'var(--kw-ink-muted)' }}>
        <span style={{ fontFamily: 'var(--kw-font-mono)', fontVariantNumeric: 'tabular-nums' }}>
          {animatedWords} words
        </span>
        <span>Blur-dissolve inline morph</span>
      </footer>
    </section>
  );
}
