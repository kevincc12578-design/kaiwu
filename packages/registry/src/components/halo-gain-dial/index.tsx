import React, { useEffect, useMemo, useRef, useState } from 'react';
import { clamp, useReducedMotion } from '../../shared/hooks.js';

export interface HaloGainDialProps {
  euId?: string;
  gainDb?: number;
  auraIntensity?: number;
  tickCount?: number;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  onChangeGain?: (nextDb: number) => void;
}

export function HaloGainDial({
  euId = 'eu_halo_gain_dial',
  gainDb = 2.5,
  auraIntensity = 0.65,
  tickCount = 28,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
  onChangeGain,
}: HaloGainDialProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const [valueDb, setValueDb] = useState<number>(() => clamp(Number(gainDb) || 0, -12, 12));
  const [charged, setCharged] = useState(false);
  const dialRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    setValueDb(clamp(Number(gainDb) || 0, -12, 12));
  }, [gainDb]);

  const safeAura = clamp(Number(auraIntensity) || 0, 0, 1);
  const safeTicks = Math.round(clamp(Number(tickCount) || 28, 16, 36));
  const norm = (valueDb + 12) / 24;
  const knobDeg = -140 + norm * 280;
  const litLimit = Math.round(norm * (safeTicks - 1));

  const commitDb = (raw: number) => {
    const snapped = Math.round(clamp(raw, -12, 12) * 2) / 2;
    setValueDb(snapped);
    onChangeGain?.(snapped);
  };

  const updateFromPointer = (clientX: number, clientY: number) => {
    const rect = dialRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (deg > 180) deg -= 360;
    const clampedDeg = clamp(deg, -140, 140);
    const nextDb = ((clampedDeg + 140) / 280) * 24 - 12;
    commitDb(nextDb);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      commitDb(valueDb + 0.5);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      commitDb(valueDb - 0.5);
    } else if (e.key === 'PageUp') {
      e.preventDefault();
      commitDb(valueDb + 3);
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      commitDb(valueDb - 3);
    } else if (e.key === 'Home') {
      e.preventDefault();
      commitDb(-12);
    } else if (e.key === 'End') {
      e.preventDefault();
      commitDb(12);
    }
  };

  const ticks = useMemo(() => {
    return Array.from({ length: safeTicks }, (_, i) => {
      const frac = i / Math.max(1, safeTicks - 1);
      const deg = -140 + frac * 280;
      const rad = ((deg - 90) * Math.PI) / 180;
      const major = i % 4 === 0;
      const r1 = 76;
      const r2 = major ? 93 : 86;
      return {
        idx: i,
        major,
        x1: 110 + Math.cos(rad) * r1,
        y1: 110 + Math.sin(rad) * r1,
        x2: 110 + Math.cos(rad) * r2,
        y2: 110 + Math.sin(rad) * r2,
      };
    });
  }, [safeTicks]);

  return (
    <section
      data-eu-id={euId}
      data-gain-db={valueDb.toFixed(1)}
      data-charged={charged ? 'true' : 'false'}
      className="kw-root"
      aria-label="弥散光增益旋钮"
      style={{
        width: '100%',
        maxWidth: '100%',
        padding: 20,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 14,
        perspective: 680,
      }}
    >
      <div
        ref={dialRef}
        role="slider"
        tabIndex={0}
        aria-label="增益分贝调节旋钮"
        aria-valuemin={-12}
        aria-valuemax={12}
        aria-valuenow={valueDb}
        aria-valuetext={`${valueDb >= 0 ? '+' : ''}${valueDb.toFixed(1)} dB`}
        onKeyDown={handleKeyDown}
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current) {
            updateFromPointer(e.clientX, e.clientY);
          }
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        style={{
          position: 'relative',
          width: 196,
          height: 196,
          display: 'grid',
          placeItems: 'center',
          cursor: 'grab',
          userSelect: 'none',
          touchAction: 'none',
          borderRadius: '50%',
          transform: reducedMotion ? 'none' : `perspective(600px) rotateX(${charged ? 8 : 3}deg)`,
          transition: reducedMotion ? 'none' : 'transform 260ms var(--kw-ease-standard)',
        }}
      >
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            width: 150,
            height: 150,
            borderRadius: '50%',
            background: `radial-gradient(circle, var(--kw-accent) 0%, var(--kw-specular) 52%, transparent 74%)`,
            filter: lowGpu ? 'none' : 'blur(20px)',
            opacity: safeAura * (charged ? 1 : 0.72),
            pointerEvents: 'none',
            transition: reducedMotion ? 'none' : 'opacity 220ms ease',
          }}
        />

        <svg viewBox="0 0 220 220" width="196" height="196" aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          {ticks.map((t) => {
            const isLit = t.idx <= litLimit;
            return (
              <line
                key={t.idx}
                x1={t.x1.toFixed(1)}
                y1={t.y1.toFixed(1)}
                x2={t.x2.toFixed(1)}
                y2={t.y2.toFixed(1)}
                stroke={isLit ? 'var(--kw-accent)' : 'var(--kw-border)'}
                strokeWidth={t.major ? 2.1 : 1.4}
                strokeLinecap="round"
                opacity={isLit ? (t.idx === litLimit ? 1 : 0.85) : 0.7}
              />
            );
          })}
        </svg>

        <div
          style={{
            position: 'relative',
            width: 122,
            height: 122,
            borderRadius: '50%',
            border: `1.5px solid ${charged ? 'var(--kw-accent)' : 'var(--kw-border)'}`,
            background: 'var(--kw-surface-elevated)',
            boxShadow: lowGpu ? 'none' : 'var(--kw-shadow-md)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              transform: `rotate(${knobDeg.toFixed(1)}deg)`,
              transition: reducedMotion ? 'none' : 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
              pointerEvents: 'none',
            }}
          >
            <span
              style={{
                position: 'absolute',
                top: 12,
                left: '50%',
                width: 7,
                height: 7,
                marginLeft: -3.5,
                borderRadius: '50%',
                background: 'var(--kw-accent)',
                boxShadow: lowGpu ? 'none' : '0 0 10px var(--kw-accent)',
              }}
            />
          </div>
          <span style={{ fontFamily: 'var(--kw-font-mono)', fontSize: 10, letterSpacing: '0.16em', color: 'var(--kw-ink-muted)' }}>
            GAIN
          </span>
          <strong style={{ fontSize: 26, fontWeight: 800, fontVariantNumeric: 'tabular-nums', lineHeight: 1.15 }}>
            {valueDb >= 0 ? '+' : ''}
            {valueDb.toFixed(1)}
          </strong>
          <span style={{ fontFamily: 'var(--kw-font-mono)', fontSize: 10, color: 'var(--kw-ink-muted)' }}>dB</span>
        </div>
      </div>

      <button
        type="button"
        aria-pressed={charged}
        onClick={() => setCharged((v) => !v)}
        style={{
          padding: '7px 16px',
          borderRadius: 999,
          border: `1px solid ${charged ? 'var(--kw-accent)' : 'var(--kw-border)'}`,
          background: charged ? 'var(--kw-accent)' : 'var(--kw-surface-elevated)',
          color: charged ? 'var(--kw-accent-ink)' : 'var(--kw-ink)',
          fontFamily: 'var(--kw-font-mono)',
          fontSize: 12,
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        {charged ? 'AURA BOOST · ON' : 'CHARGE AURA'}
      </button>
    </section>
  );
}

export default HaloGainDial;
