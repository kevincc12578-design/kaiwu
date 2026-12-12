import React, { useEffect, useRef, useState } from 'react';
import { clamp, useReducedMotion } from '../../shared/hooks.js';

export type CitationId = 'none' | 'japan-guide' | 'inside-kyoto';

export interface AiStreamCitationsProps {
  euId?: string;
  revealedSegments?: number;
  activeSource?: CitationId;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const CITATIONS: Record<Exclude<CitationId, 'none'>, { label: string; title: string; excerpt: string }> = {
  'japan-guide': {
    label: 'japan-guide',
    title: 'Kyoto Autumn Color Report',
    excerpt: 'Northern hills around Ohara and Kurama typically peak 7–10 days earlier than central temple gardens.',
  },
  'inside-kyoto': {
    label: 'Inside Kyoto',
    title: '2026 Foliage Window',
    excerpt: 'Eikando and Tofukuji reach peak crimson between November 22 and November 30; arrive before 08:00.',
  },
};

export function AiStreamCitations({
  euId = 'eu_ai_stream_citations',
  revealedSegments = 4,
  activeSource = 'none',
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: AiStreamCitationsProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const safeInit = clamp(Math.trunc(Number(revealedSegments) || 4), 1, 4);
  const [visibleCount, setVisibleCount] = useState<number>(safeInit);
  const [streaming, setStreaming] = useState<boolean>(false);
  const [selectedSource, setSelectedSource] = useState<CitationId>(activeSource);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setVisibleCount(safeInit);
    setStreaming(false);
  }, [safeInit]);

  useEffect(() => {
    setSelectedSource(activeSource);
  }, [activeSource]);

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  const replayStream = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (reducedMotion) {
      setVisibleCount(4);
      setStreaming(false);
      return;
    }
    setVisibleCount(1);
    setStreaming(true);
    timerRef.current = setInterval(() => {
      setVisibleCount((prev) => {
        if (prev >= 4) {
          if (timerRef.current) clearInterval(timerRef.current);
          setStreaming(false);
          return 4;
        }
        return prev + 1;
      });
    }, 340);
  };

  const segStyle = (index: number): React.CSSProperties => {
    const shown = visibleCount >= index;
    return {
      opacity: shown ? 1 : 0,
      filter: shown || reducedMotion || lowGpu ? 'blur(0px)' : 'blur(5px)',
      transition: reducedMotion ? 'none' : 'opacity 320ms ease, filter 320ms ease',
    };
  };

  const pillStyle = (id: Exclude<CitationId, 'none'>): React.CSSProperties => {
    const active = selectedSource === id;
    return {
      display: 'inline-flex',
      alignItems: 'center',
      padding: '1px 7px',
      marginInline: 3,
      borderRadius: 999,
      border: active ? '1px solid var(--kw-accent)' : '1px solid var(--kw-border)',
      background: active ? 'var(--kw-accent)' : 'var(--kw-surface-elevated)',
      color: active ? 'var(--kw-accent-ink)' : 'var(--kw-ink-muted)',
      fontSize: 11.5,
      fontWeight: 600,
      cursor: 'pointer',
      verticalAlign: 'baseline',
    };
  };

  return (
    <section
      data-eu-id={euId}
      data-streaming={streaming ? 'true' : 'false'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="AI 流式模糊消融引用回答卡"
      style={{
        width: '100%',
        maxWidth: 440,
        boxSizing: 'border-box',
        padding: 18,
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
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
        <span style={{ fontWeight: 700, color: 'var(--kw-ink)' }}>Kyoto trip</span>
        <button
          type="button"
          onClick={replayStream}
          style={{
            border: '1px solid var(--kw-border)',
            background: 'var(--kw-surface-elevated)',
            color: 'var(--kw-ink)',
            borderRadius: 'var(--kw-radius-sm)',
            padding: '4px 9px',
            fontSize: 11.5,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {streaming ? 'Streaming…' : 'Replay stream'}
        </button>
      </header>

      <div
        style={{
          alignSelf: 'flex-end',
          maxWidth: '85%',
          padding: '9px 13px',
          borderRadius: 14,
          background: 'var(--kw-surface-elevated)',
          border: '1px solid var(--kw-border)',
          fontSize: 13,
          color: 'var(--kw-ink)',
        }}
      >
        When do the autumn leaves peak in Kyoto this year?
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--kw-ink-muted)' }}>
          <span aria-hidden="true" style={{ display: 'inline-flex', gap: 3 }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#d97706' }} />
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#059669' }} />
          </span>
          <span>Kept 6 of 9 pages</span>
        </div>

        <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.65, color: 'var(--kw-ink)' }}>
          <span style={segStyle(1)}>Usually from mid to late November.</span>
          <span style={segStyle(2)}>
            <button
              type="button"
              onClick={() => setSelectedSource((s) => (s === 'japan-guide' ? 'none' : 'japan-guide'))}
              style={pillStyle('japan-guide')}
            >
              japan-guide
            </button>
            Ohara and Kurama, up in the hills, turn about a week before the city.
          </span>{' '}
          <span style={segStyle(3)}>
            <button
              type="button"
              onClick={() => setSelectedSource((s) => (s === 'inside-kyoto' ? 'none' : 'inside-kyoto'))}
              style={pillStyle('inside-kyoto')}
            >
              Inside Kyoto
            </button>
            This year&apos;s forecast puts the best week around November 22 to 30.
          </span>{' '}
          <span style={segStyle(4)}>
            Eikando and Tofukuji are the classic spots, and they get busy on weekends, so go early.
          </span>
        </p>

        {selectedSource !== 'none' && (
          <div
            role="region"
            aria-label="引用来源摘要"
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--kw-radius-md)',
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-surface-elevated)',
              fontSize: 12,
              lineHeight: 1.5,
            }}
          >
            <div style={{ fontWeight: 700, color: 'var(--kw-ink)' }}>{CITATIONS[selectedSource].title}</div>
            <div style={{ color: 'var(--kw-ink-muted)', marginTop: 2 }}>{CITATIONS[selectedSource].excerpt}</div>
          </div>
        )}
      </div>
    </section>
  );
}
