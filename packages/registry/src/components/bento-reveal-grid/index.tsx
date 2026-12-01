import React, { useEffect, useRef, useState } from 'react';
import { clamp, useReducedMotion } from '../../shared/hooks.js';

export interface BentoTile {
  id: string;
  badge: string;
  title: string;
  metric: string;
  detail: string;
}

export interface BentoRevealGridProps {
  euId?: string;
  columns?: number;
  gapPx?: number;
  staggerMs?: number;
  tiles?: BentoTile[];
  reducedMotion?: boolean;
}

const DEFAULT_TILES: BentoTile[] = [
  { id: 'b1', badge: 'UI-01', title: '三断点零溢出', metric: '0px', detail: '1440 / 768 / 390 自动重构栅格列数。' },
  { id: 'b2', badge: 'UI-02', title: '单源样式 Token', metric: '100%', detail: '全部色板与圆角由 --kw-* 统一驱动。' },
  { id: 'b3', badge: 'S3D-01', title: '单例 WebGL 预算', metric: '1 CTX', detail: '跨视口共享画布并在卸载时零泄漏回收。' },
  { id: 'b4', badge: 'WB-01', title: '单调滚动叙事', metric: 'MONO', detail: '章节进度严格随滚程单调递增。' },
  { id: 'b5', badge: 'KT-01', title: '极值参数鲁棒性', metric: '3 TIERS', detail: 'min / default / max 三档极值零报错。' },
  { id: 'b6', badge: 'GN-04', title: '局部契约护栏', metric: 'LOCKED', detail: '未决区与锁定节点在局部改造中严格守恒。' },
];

export function BentoRevealGrid({
  euId = 'eu_bento_reveal_grid',
  columns = 3,
  gapPx = 16,
  staggerMs = 45,
  tiles = DEFAULT_TILES,
  reducedMotion: reducedMotionProp,
}: BentoRevealGridProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const [selectedId, setSelectedId] = useState<string>(tiles[0]?.id ?? 'b1');
  const [containerWidth, setContainerWidth] = useState(960);
  const gridRef = useRef<HTMLDivElement | null>(null);

  const safeCols = Math.round(clamp(Number(columns) || 3, 2, 4));
  const safeGap = clamp(Number(gapPx) || 16, 10, 24);
  const safeStagger = reducedMotion ? 0 : clamp(Number(staggerMs) || 45, 0, 90);

  useEffect(() => {
    const sync = () => {
      const w = gridRef.current?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 960);
      setContainerWidth(w);
    };
    sync();
    if (typeof ResizeObserver !== 'undefined' && gridRef.current) {
      const ro = new ResizeObserver(sync);
      ro.observe(gridRef.current);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  const responsiveCols = containerWidth < 460 ? 1 : containerWidth < 760 ? Math.min(2, safeCols) : safeCols;

  return (
    <section
      ref={gridRef}
      data-eu-id={euId}
      data-selected-tile={selectedId}
      data-columns={String(responsiveCols)}
      className="kw-root"
      aria-label="Bento 叙事特性栅格"
      style={{
        width: '100%',
        maxWidth: '100%',
        padding: 16,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${responsiveCols}, minmax(0, 1fr))`,
          gap: safeGap,
        }}
      >
        {tiles.map((tile, idx) => {
          const active = tile.id === selectedId;
          return (
            <button
              key={tile.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedId(tile.id)}
              style={{
                minWidth: 0,
                padding: 16,
                borderRadius: 'var(--kw-radius-md)',
                border: `1.5px solid ${active ? 'var(--kw-accent)' : 'var(--kw-border)'}`,
                background: active ? 'var(--kw-surface-elevated)' : 'var(--kw-bg)',
                color: 'var(--kw-ink)',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 10,
                boxShadow: active ? '0 10px 24px var(--kw-specular)' : 'none',
                transition: reducedMotion
                  ? 'none'
                  : `border-color 180ms ease ${idx * safeStagger}ms, transform 180ms ease`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span
                  style={{
                    padding: '2px 7px',
                    borderRadius: 'var(--kw-radius-sm)',
                    border: '1px solid var(--kw-border)',
                    background: active ? 'var(--kw-accent)' : 'var(--kw-surface)',
                    color: active ? 'var(--kw-accent-ink)' : 'var(--kw-ink-muted)',
                    fontFamily: 'var(--kw-font-mono)',
                    fontSize: 10.5,
                    fontWeight: 700,
                  }}
                >
                  {tile.badge}
                </span>
                <strong
                  style={{
                    fontFamily: 'var(--kw-font-mono)',
                    fontSize: 14,
                    fontWeight: 800,
                    color: 'var(--kw-accent)',
                  }}
                >
                  {tile.metric}
                </strong>
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.3 }}>{tile.title}</div>
                <p style={{ margin: '5px 0 0', fontSize: 12, color: 'var(--kw-ink-muted)', lineHeight: 1.45 }}>
                  {tile.detail}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default BentoRevealGrid;
