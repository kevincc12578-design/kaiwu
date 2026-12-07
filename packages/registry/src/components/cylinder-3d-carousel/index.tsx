import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { clamp, useReducedMotion } from '../../shared/hooks.js';

export interface CylinderSlide {
  id: string;
  title: string;
  subtitle: string;
  meta: string;
}

export interface Cylinder3dCarouselProps {
  euId?: string;
  radiusPx?: number;
  tiltDeg?: number;
  perspectivePx?: number;
  items?: CylinderSlide[];
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const DEFAULT_SLIDES: CylinderSlide[] = [
  { id: 'c1', title: '确定性微内核', subtitle: '四值诚实判决，未知即阻断。', meta: 'KERNEL' },
  { id: 'c2', title: '单源 Token 色板', subtitle: '宣纸炭墨与黑曜石双模对齐。', meta: 'TOKENS' },
  { id: 'c3', title: '三断点真布局', subtitle: '1440 / 768 / 390 全程零溢出。', meta: 'LAYOUT' },
  { id: 'c4', title: '单画布 3D 舞台', subtitle: 'DOM Proxy 实时投影零偏移。', meta: 'TIER 2' },
  { id: 'c5', title: '五目标反例归因', subtitle: '精准定位产物与探针责任边界。', meta: 'FALSIFY' },
  { id: 'c6', title: '离线单文件导出', subtitle: '零外链依赖双击可离线运行。', meta: 'COMPILER' },
];

export function Cylinder3dCarousel({
  euId = 'eu_cylinder_3d_carousel',
  radiusPx = 165,
  tiltDeg = -6,
  perspectivePx = 860,
  items = DEFAULT_SLIDES,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: Cylinder3dCarouselProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const [focus, setFocus] = useState(0);
  const [stageWidth, setStageWidth] = useState(420);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const safeRadius = clamp(Number(radiusPx) || 165, 110, 260);
  const safeTilt = clamp(Number(tiltDeg) || -6, -12, 12);
  const safePerspective = clamp(Number(perspectivePx) || 860, 600, 1200);

  useEffect(() => {
    const sync = () => {
      const w = stageRef.current?.clientWidth || 420;
      setStageWidth(w);
    };
    sync();
    if (typeof ResizeObserver !== 'undefined' && stageRef.current) {
      const ro = new ResizeObserver(sync);
      ro.observe(stageRef.current);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  const n = items.length;
  const effectiveRadius = Math.min(safeRadius, Math.max(82, stageWidth * 0.34));
  const cardW = stageWidth < 400 ? 112 : 132;
  const cardH = 104;

  const step = (delta: number) => {
    setFocus((prev) => ((prev + delta) % n + n) % n);
  };

  const activeItem = items[focus] ?? items[0]!;

  return (
    <section
      data-eu-id={euId}
      data-focus-index={String(focus)}
      className="kw-root"
      aria-label="圆柱 3D 环面轮播"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          step(1);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          step(-1);
        }
      }}
      style={{
        width: '100%',
        maxWidth: '100%',
        padding: 16,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div
        ref={stageRef}
        style={{
          position: 'relative',
          width: '100%',
          height: 224,
          overflow: 'hidden',
          perspective: safePerspective,
          borderRadius: 'var(--kw-radius-md)',
          border: '1px solid var(--kw-border)',
          background: 'var(--kw-bg)',
        }}
      >
        {items.map((item, i) => {
          let d = i - focus;
          while (d > n / 2) d -= n;
          while (d < -n / 2 + 1) d += n;
          const theta = (d * (360 / n) * Math.PI) / 180;
          const rx = Math.round(Math.sin(theta) * effectiveRadius);
          const ry = Math.round((1 - Math.cos(theta)) * (safeTilt * 2.2) + 8);
          const rotY = Math.round(Math.sin(theta) * -36);
          const isBack = Math.cos(theta) < -0.1;
          const isFront = d === 0;

          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={isFront}
              aria-label={`${item.title} · ${item.subtitle}`}
              onClick={() => setFocus(i)}
              style={{
                position: 'absolute',
                left: `calc(50% - ${cardW / 2}px)`,
                top: 56,
                width: cardW,
                height: cardH,
                padding: 10,
                borderRadius: 'var(--kw-radius-md)',
                border: `1.5px solid ${isFront ? 'var(--kw-accent)' : 'var(--kw-border)'}`,
                background: isFront ? 'var(--kw-surface-elevated)' : 'var(--kw-surface)',
                color: 'var(--kw-ink)',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                transform: `perspective(${safePerspective}px) translate3d(${rx}px, ${ry}px, 0) rotateY(${rotY}deg) rotateX(${safeTilt}deg) scale(${isFront ? 1.12 : isBack ? 0.64 : 0.88})`,
                zIndex: Math.round((Math.cos(theta) + 1) * 20),
                opacity: isFront ? 1 : isBack ? 0.38 : 0.9,
                filter: isBack && !lowGpu && !reducedMotion ? 'blur(1px)' : 'none',
                boxShadow: isFront && !lowGpu ? '0 14px 28px var(--kw-specular)' : 'none',
                transition: reducedMotion ? 'none' : 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms ease',
              }}
            >
              <span style={{ fontSize: 11.5, fontWeight: 700, lineHeight: 1.25 }}>{item.title}</span>
              <span style={{ fontSize: 10, color: 'var(--kw-ink-muted)', lineHeight: 1.3 }}>{item.subtitle}</span>
              <span style={{ fontSize: 9.5, fontWeight: 700, fontFamily: 'var(--kw-font-mono)', color: 'var(--kw-accent)' }}>
                ● {item.meta}
              </span>
            </button>
          );
        })}
      </div>

      <footer
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <div aria-live="polite" style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 700 }}>{activeItem.title}</div>
          <div style={{ fontSize: 11.5, color: 'var(--kw-ink-muted)' }}>{activeItem.subtitle}</div>
        </div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            aria-label="上一项"
            onClick={() => step(-1)}
            style={{
              width: 34,
              height: 34,
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-surface-elevated)',
              color: 'var(--kw-ink)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <span style={{ fontFamily: 'var(--kw-font-mono)', fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
            {focus + 1}/{n}
          </span>
          <button
            type="button"
            aria-label="下一项"
            onClick={() => step(1)}
            style={{
              width: 34,
              height: 34,
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-surface-elevated)',
              color: 'var(--kw-ink)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      </footer>
    </section>
  );
}

export default Cylinder3dCarousel;
