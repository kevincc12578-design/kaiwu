import React, { useEffect, useState } from 'react';
import { clamp, springTransitionMs, useReducedMotion } from '../../shared/hooks.js';

export type KineticVariant = 'theme-switch' | 'orbit-loader' | 'like-burst';

export interface KineticMicroPackProps {
  euId?: string;
  variant?: KineticVariant;
  speedScale?: number;
  springStiffness?: number;
  reducedMotion?: boolean;
  onVariantChange?: (variant: KineticVariant) => void;
}

const VARIANTS: Array<{ id: KineticVariant; label: string }> = [
  { id: 'theme-switch', label: '主题切换' },
  { id: 'orbit-loader', label: '八点轨道' },
  { id: 'like-burst', label: '星芒点赞' },
];

export function KineticMicroPack({
  euId = 'eu_kinetic_micro_pack',
  variant = 'theme-switch',
  speedScale = 1,
  springStiffness = 340,
  reducedMotion: reducedMotionProp,
  onVariantChange,
}: KineticMicroPackProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const [activeVariant, setActiveVariant] = useState<KineticVariant>(variant);
  const [darkToggle, setDarkToggle] = useState(true);
  const [orbitFast, setOrbitFast] = useState(false);
  const [liked, setLiked] = useState(false);
  const [burstKey, setBurstKey] = useState(0);

  useEffect(() => {
    setActiveVariant(variant);
  }, [variant]);

  const safeSpeed = clamp(Number(speedScale) || 1, 0.5, 2);
  const safeStiff = clamp(Number(springStiffness) || 340, 180, 520);
  const durMs = Math.round(springTransitionMs(safeStiff, 28, reducedMotion) / safeSpeed);
  const orbitSec = (orbitFast ? 0.95 : 2.2) / safeSpeed;
  const pulseSec = 1.35 / safeSpeed;

  const selectVariant = (next: KineticVariant) => {
    setActiveVariant(next);
    onVariantChange?.(next);
  };

  return (
    <section
      data-eu-id={euId}
      data-variant={activeVariant}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="动态微交互组件包"
      style={{
        width: '100%',
        maxWidth: '100%',
        padding: 18,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--kw-ink)' }}>微交互工坊</span>
        <div role="tablist" aria-label="微交互类型切换" style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap' }}>
          {VARIANTS.map((item) => {
            const active = activeVariant === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectVariant(item.id)}
                style={{
                  padding: '5px 10px',
                  borderRadius: 'var(--kw-radius-sm)',
                  border: '1px solid var(--kw-border)',
                  background: active ? 'var(--kw-accent)' : 'var(--kw-surface-elevated)',
                  color: active ? 'var(--kw-accent-ink)' : 'var(--kw-ink-muted)',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        style={{
          minHeight: 132,
          borderRadius: 'var(--kw-radius-md)',
          border: '1px solid var(--kw-border)',
          background: 'var(--kw-surface-elevated)',
          display: 'grid',
          placeItems: 'center',
          padding: 20,
        }}
      >
        {activeVariant === 'theme-switch' && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              role="switch"
              aria-checked={darkToggle}
              aria-label="切换明暗主题开关"
              onClick={() => setDarkToggle((v) => !v)}
              style={{
                position: 'relative',
                width: 96,
                height: 44,
                borderRadius: 999,
                border: '1px solid var(--kw-border)',
                background: darkToggle ? 'var(--kw-ink)' : 'var(--kw-surface)',
                color: darkToggle ? 'var(--kw-bg)' : 'var(--kw-ink)',
                paddingInline: 14,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
                transition: reducedMotion ? 'none' : `background ${durMs}ms ease`,
              }}
            >
              <svg viewBox="0 0 18 18" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true" style={{ position: 'relative', zIndex: 2 }}>
                <circle cx="9" cy="9" r="3.2" />
                <path d="M9 2v1.6M9 14.4V16M2 9h1.6M14.4 9H16M4.1 4.1l1.1 1.1M12.8 12.8l1.1 1.1M13.9 4.1l-1.1 1.1M5.2 12.8l-1.1 1.1" />
              </svg>
              <svg viewBox="0 0 18 18" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ position: 'relative', zIndex: 2 }}>
                <path d="M13.6 10.9A5.4 5.4 0 0 1 7.1 4.4a5.4 5.4 0 1 0 6.5 6.5Z" />
              </svg>
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: 4,
                  left: 4,
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  background: 'var(--kw-accent)',
                  boxShadow: '0 3px 10px var(--kw-specular)',
                  transform: darkToggle ? 'translateX(52px)' : 'translateX(0px)',
                  transition: reducedMotion ? 'none' : `transform ${durMs}ms cubic-bezier(0.34, 1.45, 0.64, 1)`,
                }}
              />
            </button>
            <span style={{ fontSize: 12, fontFamily: 'var(--kw-font-mono)', color: 'var(--kw-ink-muted)' }}>
              {darkToggle ? 'DARK MODE' : 'LIGHT MODE'}
            </span>
          </div>
        )}

        {activeVariant === 'orbit-loader' && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              aria-pressed={orbitFast}
              aria-label="切换八点轨道加速档位"
              onClick={() => setOrbitFast((v) => !v)}
              style={{
                width: 82,
                height: 82,
                borderRadius: '50%',
                border: '1px solid var(--kw-border)',
                background: 'var(--kw-surface)',
                display: 'grid',
                placeItems: 'center',
                cursor: 'pointer',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  position: 'relative',
                  width: 56,
                  height: 56,
                  display: 'block',
                  animation: reducedMotion ? 'none' : `kw-orbit-spin ${orbitSec.toFixed(2)}s linear infinite`,
                }}
              >
                {Array.from({ length: 8 }).map((_, idx) => (
                  <span
                    key={idx}
                    style={{
                      position: 'absolute',
                      top: '50%',
                      left: '50%',
                      width: 8,
                      height: 8,
                      margin: '-4px 0 0 -4px',
                      borderRadius: '50%',
                      background: idx % 2 === 0 ? 'var(--kw-accent)' : 'var(--kw-ink)',
                      ['--kw-dot-angle' as string]: `${idx * 45}deg`,
                      transform: `rotate(${idx * 45}deg) translateY(-21px)`,
                      animation: reducedMotion ? 'none' : `kw-orbit-pulse ${pulseSec.toFixed(2)}s ease-in-out infinite`,
                      animationDelay: reducedMotion ? '0s' : `${(-idx * (pulseSec / 8)).toFixed(3)}s`,
                    }}
                  />
                ))}
              </span>
            </button>
            <span style={{ fontSize: 12, fontFamily: 'var(--kw-font-mono)', color: 'var(--kw-ink-muted)' }}>
              {orbitFast ? 'TURBO 2.3x' : 'STEADY 1.0x'}
            </span>
          </div>
        )}

        {activeVariant === 'like-burst' && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              aria-pressed={liked}
              aria-label="星芒点赞按钮"
              onClick={() => {
                setLiked((prev) => {
                  const next = !prev;
                  if (next) setBurstKey((k) => k + 1);
                  return next;
                });
              }}
              style={{
                position: 'relative',
                width: 60,
                height: 60,
                borderRadius: '50%',
                border: `1.5px solid ${liked ? 'var(--kw-accent)' : 'var(--kw-border)'}`,
                background: liked ? 'var(--kw-accent)' : 'var(--kw-surface)',
                color: liked ? 'var(--kw-accent-ink)' : 'var(--kw-ink)',
                display: 'grid',
                placeItems: 'center',
                cursor: 'pointer',
                transform: liked && !reducedMotion ? 'scale(1.06)' : 'scale(1)',
                transition: reducedMotion ? 'none' : `transform ${durMs}ms cubic-bezier(0.34, 1.65, 0.64, 1), background 180ms ease`,
              }}
            >
              {liked && !reducedMotion && (
                <span key={burstKey} aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <i
                      key={idx}
                      style={{
                        position: 'absolute',
                        top: '50%',
                        left: '50%',
                        width: 3,
                        height: 8,
                        borderRadius: 99,
                        background: 'var(--kw-accent)',
                        ['--kw-spark-angle' as string]: `${idx * 45}deg`,
                        animation: `kw-spark-burst ${(0.48 / safeSpeed).toFixed(2)}s ease-out forwards`,
                      }}
                    />
                  ))}
                </span>
              )}
              <svg
                viewBox="0 0 24 24"
                width="24"
                height="24"
                fill={liked ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 20.4s-7.2-4.6-9.1-8.7C1.5 8.5 3.6 5 7 5c2 0 3.7 1.1 5 2.7C13.3 6.1 15 5 17 5c3.4 0 5.5 3.5 4.1 6.7-1.9 4.1-9.1 8.7-9.1 8.7Z" />
              </svg>
            </button>
            <span style={{ fontSize: 12, fontFamily: 'var(--kw-font-mono)', color: 'var(--kw-ink-muted)' }}>
              {liked ? 'LIKED · ACTIVE' : 'TAP TO PULSE'}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

export default KineticMicroPack;
