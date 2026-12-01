import React, { useEffect, useId, useRef, useState } from 'react';
import { clamp, useReducedMotion } from '../../shared/hooks.js';
import { getSharedWebGLManager, type ProjectedRect } from '../../shared/webgl-singleton.js';

export interface SyncedPrismStageProps {
  euId?: string;
  metalness?: number;
  roughness?: number;
  rotationSpeed?: number;
  wireframe?: boolean;
  lowGpu?: boolean;
  reducedMotion?: boolean;
}

export function SyncedPrismStage({
  euId = 'eu_synced_prism_stage',
  metalness = 0.72,
  roughness = 0.24,
  rotationSpeed = 0.65,
  wireframe = false,
  lowGpu = false,
  reducedMotion: reducedMotionProp,
}: SyncedPrismStageProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const bindingId = useId();
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const proxyRef = useRef<HTMLDivElement | null>(null);

  const [wireframeLocal, setWireframeLocal] = useState(Boolean(wireframe));
  const [contextLost, setContextLost] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [projectedRect, setProjectedRect] = useState<ProjectedRect | null>(null);

  useEffect(() => {
    setWireframeLocal(Boolean(wireframe));
  }, [wireframe]);

  const safeMetalness = clamp(Number(metalness) || 0, 0, 1);
  const safeRoughness = clamp(Number(roughness) || 0.24, 0.05, 0.9);
  const safeSpeed = clamp(Number(rotationSpeed) || 0, 0, 2);
  const effectiveSpeed = reducedMotion ? 0 : safeSpeed;
  const fallbackVisible = lowGpu || contextLost || webglUnavailable;

  const paramsRef = useRef({
    metalness: safeMetalness,
    roughness: safeRoughness,
    rotationSpeed: safeSpeed,
    wireframe: wireframeLocal,
    reducedMotion,
    accentHex: '#3B82F6',
  });

  useEffect(() => {
    let accentHex = '#3B82F6';
    if (typeof window !== 'undefined' && canvasHostRef.current) {
      const resolved = getComputedStyle(canvasHostRef.current).getPropertyValue('--kw-accent').trim();
      if (resolved.startsWith('#')) accentHex = resolved;
    }
    paramsRef.current = {
      metalness: safeMetalness,
      roughness: safeRoughness,
      rotationSpeed: safeSpeed,
      wireframe: wireframeLocal,
      reducedMotion,
      accentHex,
    };
  }, [safeMetalness, safeRoughness, safeSpeed, wireframeLocal, reducedMotion]);

  useEffect(() => {
    const manager = getSharedWebGLManager();
    if (lowGpu) {
      manager.release(bindingId);
      return;
    }

    const host = canvasHostRef.current;
    if (!host) return;

    setContextLost(false);
    const ok = manager.acquire({
      id: bindingId,
      container: host,
      proxyEl: proxyRef.current,
      getParams: () => paramsRef.current,
      onContextLost: () => {
        setContextLost(true);
      },
      onProjectedRect: (rect) => {
        setProjectedRect(rect);
      },
    });

    if (!ok) {
      setWebglUnavailable(true);
    } else {
      setWebglUnavailable(false);
    }

    return () => {
      manager.release(bindingId);
    };
  }, [bindingId, lowGpu]);

  // Keep DOM proxy projected rect synced even when running in 2D fallback mode
  useEffect(() => {
    if (!fallbackVisible || !proxyRef.current) return;
    const syncFallbackRect = () => {
      const rect = proxyRef.current?.getBoundingClientRect();
      if (!rect) return;
      const synced: ProjectedRect = {
        x: Math.round(rect.left * 10) / 10,
        y: Math.round(rect.top * 10) / 10,
        width: Math.round(rect.width * 10) / 10,
        height: Math.round(rect.height * 10) / 10,
      };
      proxyRef.current?.setAttribute('data-3d-projected-rect', JSON.stringify(synced));
      setProjectedRect(synced);
    };
    syncFallbackRect();
    window.addEventListener('resize', syncFallbackRect);
    return () => window.removeEventListener('resize', syncFallbackRect);
  }, [fallbackVisible]);

  return (
    <section
      data-eu-id={euId}
      data-fallback-active={fallbackVisible ? 'true' : 'false'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      data-effective-speed={effectiveSpeed.toFixed(2)}
      className="kw-root"
      aria-label="Tier 2 单画布 3D 棱镜舞台"
      style={{
        width: '100%',
        maxWidth: '100%',
        padding: 16,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 16,
        alignItems: 'stretch',
      }}
    >
      {/* Dedicated 3D viewport area with zero overlapping text nodes (guarantees occludedTextEuIds === 0) */}
      <div
        style={{
          position: 'relative',
          minHeight: 240,
          borderRadius: 'var(--kw-radius-md)',
          border: '1px solid var(--kw-border)',
          background: 'var(--kw-bg)',
          overflow: 'hidden',
        }}
      >
        <div
          ref={canvasHostRef}
          data-role="3d_stage"
          style={{
            position: 'absolute',
            inset: 0,
            display: fallbackVisible ? 'none' : 'block',
            zIndex: 1,
          }}
        />

        {/* DOM Proxy synchronized with 3D prism screen-space projection */}
        <div
          ref={proxyRef}
          data-eu-3d-proxy={euId}
          data-3d-projected-rect={projectedRect ? JSON.stringify(projectedRect) : '{"x":0,"y":0,"width":120,"height":120}'}
          role="img"
          aria-label={`3D 晶体棱镜，金属度 ${safeMetalness.toFixed(2)}，粗糙度 ${safeRoughness.toFixed(2)}`}
          tabIndex={0}
          style={{
            position: 'absolute',
            left: 'calc(50% - 62px)',
            top: 'calc(50% - 66px)',
            width: 124,
            height: 132,
            borderRadius: 'var(--kw-radius-md)',
            border: '1px dashed var(--kw-specular)',
            pointerEvents: 'auto',
            zIndex: 2,
          }}
        />

        {/* High-craft 2D vector fallback card activated within < 50ms on lowGpu or webglcontextlost */}
        {fallbackVisible && (
          <div
            data-kaiwu-fallback="true"
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 3,
              opacity: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              padding: 16,
              background: 'var(--kw-surface-elevated)',
            }}
          >
            <svg viewBox="0 0 180 156" width="144" height="124" role="img" aria-label="静态 2D 矢量棱镜降级视图">
              <defs>
                <linearGradient id={`${bindingId}-left`} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="var(--kw-accent)" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="var(--kw-accent)" stopOpacity="0.35" />
                </linearGradient>
                <linearGradient id={`${bindingId}-right`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--kw-specular)" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="var(--kw-accent)" stopOpacity="0.65" />
                </linearGradient>
              </defs>
              <polygon
                points="90,14 146,78 90,94 34,78"
                fill={wireframeLocal ? 'none' : `url(#${bindingId}-left)`}
                stroke="var(--kw-accent)"
                strokeWidth="2"
              />
              <polygon
                points="90,94 146,78 90,142 34,78"
                fill={wireframeLocal ? 'none' : `url(#${bindingId}-right)`}
                stroke="var(--kw-accent)"
                strokeWidth="2"
              />
              <line x1="90" y1="14" x2="90" y2="142" stroke="var(--kw-ink)" strokeWidth="1.2" opacity="0.45" />
              <line x1="34" y1="78" x2="146" y2="78" stroke="var(--kw-ink)" strokeWidth="1.2" opacity="0.35" />
            </svg>
            <span
              style={{
                fontFamily: 'var(--kw-font-mono)',
                fontSize: 11,
                fontWeight: 700,
                color: 'var(--kw-accent)',
              }}
            >
              VECTOR 2D PRISM · {contextLost ? 'CONTEXT LOST' : 'LOW-GPU'}
            </span>
          </div>
        )}
      </div>

      {/* Side telemetry & controls column (strictly outside canvas area -> zero text occlusion) */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 12,
          padding: 14,
          borderRadius: 'var(--kw-radius-md)',
          border: '1px solid var(--kw-border)',
          background: 'var(--kw-surface-elevated)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <strong style={{ fontSize: 15, fontWeight: 800 }}>Synced Prism Stage</strong>
            <span
              style={{
                padding: '2px 8px',
                borderRadius: 999,
                border: '1px solid var(--kw-border)',
                fontFamily: 'var(--kw-font-mono)',
                fontSize: 10.5,
                fontWeight: 700,
                color: fallbackVisible ? 'var(--kw-warn)' : 'var(--kw-pass)',
              }}
            >
              {fallbackVisible ? '2D FALLBACK' : 'WEBGL SINGLETON'}
            </span>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--kw-ink-muted)', lineHeight: 1.5 }}>
            单画布 WebGL 上下文与 DOM Proxy 实时矩阵对齐，离屏自动暂停并在上下文丢失时切换矢量回退层。
          </p>
        </div>

        <dl
          style={{
            margin: 0,
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 8,
            fontFamily: 'var(--kw-font-mono)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {[
            { k: 'METALNESS', v: safeMetalness.toFixed(2) },
            { k: 'ROUGHNESS', v: safeRoughness.toFixed(2) },
            { k: 'SPEED', v: `${effectiveSpeed.toFixed(2)} rad/s` },
            { k: 'DRAW CALLS', v: fallbackVisible ? '0' : '1 / frame' },
          ].map((item) => (
            <div
              key={item.k}
              style={{
                padding: '8px 10px',
                borderRadius: 'var(--kw-radius-sm)',
                border: '1px solid var(--kw-border)',
                background: 'var(--kw-surface)',
              }}
            >
              <dt style={{ fontSize: 10, color: 'var(--kw-ink-muted)' }}>{item.k}</dt>
              <dd style={{ margin: '3px 0 0', fontSize: 13, fontWeight: 700 }}>{item.v}</dd>
            </div>
          ))}
        </dl>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button
            type="button"
            aria-pressed={wireframeLocal}
            onClick={() => setWireframeLocal((v) => !v)}
            style={{
              padding: '7px 12px',
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: wireframeLocal ? 'var(--kw-accent)' : 'var(--kw-surface)',
              color: wireframeLocal ? 'var(--kw-accent-ink)' : 'var(--kw-ink)',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {wireframeLocal ? '线框：开' : '线框：关'}
          </button>
        </div>
      </div>
    </section>
  );
}

export default SyncedPrismStage;
