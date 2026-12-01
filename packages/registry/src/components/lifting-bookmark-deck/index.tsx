import React, { useRef, useState } from 'react';
import { clamp, useReducedMotion } from '../../shared/hooks.js';

export interface BookmarkDeckItem {
  brand: string;
  caption: string;
  headline: string;
  wavePath: string;
}

export interface LiftingBookmarkDeckProps {
  euId?: string;
  hoverLift?: number;
  rotateX?: number;
  glowAlpha?: number;
  items?: BookmarkDeckItem[];
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const DEFAULT_BOOKMARKS: BookmarkDeckItem[] = [
  {
    brand: 'ARCHIVE 01',
    caption: '实时契约编译与多视口门禁',
    headline: '0px Drift',
    wavePath: 'M0 44 Q 35 12, 70 36 T 140 24 T 210 38',
  },
  {
    brand: 'PRISM 02',
    caption: '单画布 WebGL 同步代理视窗',
    headline: '1 Context',
    wavePath: 'M0 36 Q 40 54, 80 22 T 155 34 T 210 18',
  },
  {
    brand: 'TOKENS 03',
    caption: '双模精工色板与无障碍焦点环',
    headline: '12:1 Ink',
    wavePath: 'M0 28 Q 45 10, 90 38 T 165 20 T 210 34',
  },
];

export function LiftingBookmarkDeck({
  euId = 'eu_lifting_bookmark_deck',
  hoverLift = 18,
  rotateX = 6,
  glowAlpha = 0.55,
  items = DEFAULT_BOOKMARKS,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: LiftingBookmarkDeckProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const [active, setActive] = useState(0);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const safeLift = clamp(Number(hoverLift) || 18, 6, 28);
  const safeRotX = clamp(Number(rotateX) || 6, 0, 16);
  const safeGlow = clamp(Number(glowAlpha) || 0.55, 0, 1);

  const select = (nextIdx: number, focus = false) => {
    const idx = ((nextIdx % items.length) + items.length) % items.length;
    setActive(idx);
    if (focus) cardRefs.current[idx]?.focus();
  };

  return (
    <section
      data-eu-id={euId}
      data-active-bookmark={String(active)}
      className="kw-root"
      aria-label="3D 抬升书签卡组"
      style={{
        width: '100%',
        maxWidth: '100%',
        padding: '34px 16px 20px',
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
      }}
    >
      <div
        role="listbox"
        aria-label="书签卡片列表"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: 18,
          perspective: 900,
        }}
      >
        {items.map((item, i) => {
          const isAct = active === i;
          return (
            <button
              key={item.brand}
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
              type="button"
              role="option"
              aria-selected={isAct}
              onMouseEnter={() => select(i)}
              onClick={() => select(i)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  select(i + 1, true);
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  select(i - 1, true);
                }
              }}
              style={{
                position: 'relative',
                width: '100%',
                minHeight: 192,
                padding: 12,
                borderRadius: '13px 13px 18px 13px',
                border: `1.5px solid ${isAct ? 'var(--kw-accent)' : 'var(--kw-border)'}`,
                background: 'var(--kw-surface-elevated)',
                color: 'var(--kw-ink)',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                transform:
                  isAct && !reducedMotion
                    ? `perspective(700px) translateY(-${safeLift}px) scale(1.03) rotateX(${safeRotX}deg) rotateY(-4deg)`
                    : 'perspective(700px) translateY(2px) scale(0.97)',
                boxShadow:
                  isAct && !lowGpu
                    ? `0 20px 38px rgba(0, 0, 0, ${(0.22 * safeGlow).toFixed(2)}), 0 0 0 1px var(--kw-accent)`
                    : 'none',
                transition: reducedMotion ? 'none' : 'transform 380ms cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 260ms ease',
              }}
            >
              {/* Top ear tab */}
              <span
                style={{
                  position: 'absolute',
                  right: 8,
                  top: -14,
                  padding: '2px 10px',
                  borderRadius: '8px 8px 0 0',
                  border: '1px solid var(--kw-border)',
                  borderBottom: 'none',
                  background: isAct ? 'var(--kw-accent)' : 'var(--kw-bg)',
                  color: isAct ? 'var(--kw-accent-ink)' : 'var(--kw-ink-muted)',
                  fontFamily: 'var(--kw-font-mono)',
                  fontSize: 10,
                  fontWeight: 700,
                }}
              >
                {item.brand}
              </span>

              {/* Pure vector wave viewport (zero external bitmap) */}
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  height: 88,
                  borderRadius: 'var(--kw-radius-md)',
                  border: `1px solid ${isAct ? 'var(--kw-accent)' : 'var(--kw-border)'}`,
                  background: 'var(--kw-bg)',
                  overflow: 'hidden',
                  padding: 8,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <svg viewBox="0 0 210 60" width="100%" height="52" aria-hidden="true" style={{ display: 'block' }}>
                  <path
                    d={item.wavePath}
                    fill="none"
                    stroke="var(--kw-accent)"
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    opacity={isAct ? 0.95 : 0.45}
                  />
                </svg>
                <span style={{ fontSize: 11, color: 'var(--kw-ink-muted)', lineHeight: 1.3 }}>
                  {item.caption}
                </span>
              </div>

              <div style={{ marginTop: 12, fontSize: 18, fontWeight: 800, fontFamily: 'var(--kw-font-mono)' }}>
                {item.headline}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default LiftingBookmarkDeck;
