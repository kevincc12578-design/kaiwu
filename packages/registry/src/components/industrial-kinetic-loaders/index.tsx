import React, { useEffect, useMemo, useRef, useState } from 'react';
import { clamp, useReducedMotion } from '../../shared/hooks.js';
import {
  KINETIC_LOADER_MODELS,
  exportLoaderCssKeyframes,
  type KineticLoaderGroup,
  type KineticLoaderModel,
} from './loader-models.js';

export { KINETIC_LOADER_MODELS, exportLoaderCssKeyframes };
export type { KineticLoaderGroup, KineticLoaderModel };

export interface IndustrialKineticLoadersProps {
  euId?: string;
  group?: 'all' | KineticLoaderGroup | string;
  speed?: number;
  compact?: boolean;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

const GROUP_OPTIONS: readonly { id: 'all' | KineticLoaderGroup; label: string; range: string }[] = [
  { id: 'all', label: 'All 18', range: '01–18' },
  { id: 'mechanics', label: 'Mechanics', range: '01–06' },
  { id: 'dynamics', label: 'Dynamics', range: '07–12' },
  { id: 'signals', label: 'Signals', range: '13–18' },
];

const KINETIC_LOADERS_CSS = `
.kw-kl-svg {
  display: block;
  width: 100%;
  height: auto;
}
.kw-kl-trace, .kw-kl-track {
  fill: none;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.kw-kl-trace {
  stroke: var(--kw-ink);
}
.kw-kl-track {
  stroke: var(--kw-border);
}
.kw-kl-ticks {
  stroke-width: 1.12;
}
.kw-kl-dot {
  fill: var(--kw-accent);
}
.kw-kl-grid-point {
  fill: var(--kw-border);
}
.kw-kl-reading, .kw-kl-reading-unit {
  font-family: var(--kw-font-mono);
  text-anchor: middle;
}
.kw-kl-reading {
  fill: var(--kw-ink);
  font-size: 7.1px;
  font-weight: 700;
}
.kw-kl-reading-unit {
  fill: var(--kw-ink-muted);
  font-size: 3.65px;
  letter-spacing: 0.17em;
}
`;

function normalizeGroup(value: unknown): 'all' | KineticLoaderGroup {
  if (value === 'mechanics' || value === 'dynamics' || value === 'signals') return value;
  return 'all';
}

function wrap01(value: number): number {
  return ((value % 1) + 1) % 1;
}

export function IndustrialKineticLoaders({
  euId = 'eu_industrial_kinetic_loaders',
  group: groupProp = 'all',
  speed: speedProp = 1,
  compact = false,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: IndustrialKineticLoadersProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const [activeGroup, setActiveGroup] = useState<'all' | KineticLoaderGroup>(() =>
    normalizeGroup(groupProp),
  );
  const [localSpeed, setLocalSpeed] = useState<number>(() =>
    clamp(Number(speedProp) || 1, 0.25, 2.5),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string>('');

  const prevGroupPropRef = useRef<string>(groupProp);
  const prevSpeedPropRef = useRef<number>(speedProp);

  useEffect(() => {
    if (groupProp !== prevGroupPropRef.current) {
      prevGroupPropRef.current = groupProp;
      setActiveGroup(normalizeGroup(groupProp));
    }
  }, [groupProp]);

  useEffect(() => {
    if (speedProp !== prevSpeedPropRef.current) {
      prevSpeedPropRef.current = speedProp;
      setLocalSpeed(clamp(Number(speedProp) || 1, 0.25, 2.5));
    }
  }, [speedProp]);

  const visibleModels = useMemo(
    () =>
      activeGroup === 'all'
        ? KINETIC_LOADER_MODELS
        : KINETIC_LOADER_MODELS.filter((item) => item.group === activeGroup),
    [activeGroup],
  );

  // Refs to individual dynamic SVG elements updated by a single shared rAF loop (0 React re-renders/frame).
  const partNodeMapRef = useRef<Map<string, SVGElement>>(new Map());
  const speedRef = useRef<number>(localSpeed);
  speedRef.current = localSpeed;

  useEffect(() => {
    const applyFrameAt = (elapsedSeconds: number, stillOnly: boolean) => {
      for (const model of visibleModels) {
        const phase = stillOnly ? model.still : wrap01(model.still + elapsedSeconds / model.period);
        const values = model.frame(phase);
        for (const [partName, attrs] of Object.entries(values)) {
          const node = partNodeMapRef.current.get(`${model.id}:${partName}`);
          if (!node) continue;
          for (const [attrKey, attrValue] of Object.entries(attrs)) {
            if (attrKey === 'text') {
              const strVal = String(attrValue);
              if (node.textContent !== strVal) node.textContent = strVal;
            } else {
              node.setAttribute(attrKey, String(attrValue));
            }
          }
        }
      }
    };

    if (reducedMotion || typeof requestAnimationFrame !== 'function') {
      applyFrameAt(0, true);
      return;
    }

    let rafId: number | null = null;
    let elapsed = 0;
    let lastStamp: number | null = null;

    const tick = (stamp: number) => {
      rafId = null;
      if (typeof document !== 'undefined' && document.hidden) {
        lastStamp = null;
        return;
      }
      if (lastStamp !== null) {
        elapsed += ((stamp - lastStamp) * speedRef.current) / 1000;
      }
      lastStamp = stamp;
      applyFrameAt(elapsed, false);
      rafId = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden) {
        if (rafId !== null) cancelAnimationFrame(rafId);
        rafId = null;
        lastStamp = null;
      } else if (rafId === null) {
        rafId = requestAnimationFrame(tick);
      }
    };

    applyFrameAt(0, false);
    rafId = requestAnimationFrame(tick);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
    };
  }, [visibleModels, reducedMotion]);

  const selectedModel = useMemo(
    () => (selectedId ? KINETIC_LOADER_MODELS.find((m) => m.id === selectedId) ?? null : null),
    [selectedId],
  );

  const exportedCss = useMemo(
    () =>
      selectedModel
        ? exportLoaderCssKeyframes(selectedModel.id, { speed: localSpeed, steps: 64 })
        : '',
    [selectedModel, localSpeed],
  );

  const handleCopyCss = async () => {
    if (!exportedCss) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(exportedCss);
        setCopyFeedback('已复制 64 帧纯 CSS @keyframes');
        return;
      }
    } catch {
      // Fallback status message without throwing in headless context.
    }
    setCopyFeedback('已生成 64 帧纯 CSS 片段（可手动复制）');
  };

  return (
    <section
      data-eu-id={euId}
      data-loader-mode={reducedMotion ? 'still' : 'kinetic'}
      data-loader-group={activeGroup}
      data-loader-count={String(visibleModels.length)}
      className="kw-root"
      aria-label="18 款工业物理 SVG 加载器矩阵"
      style={{
        width: '100%',
        maxWidth: '100%',
        padding: compact ? 12 : 18,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        boxShadow: lowGpu ? 'none' : 'var(--kw-shadow-sm)',
        display: 'flex',
        flexDirection: 'column',
        gap: compact ? 10 : 14,
      }}
    >
      <style>{KINETIC_LOADERS_CSS}</style>

      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontSize: 15, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--kw-ink)' }}>
            KINETIC / 18
          </strong>
          <span
            style={{
              padding: '2px 8px',
              borderRadius: 999,
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-surface-elevated)',
              fontFamily: 'var(--kw-font-mono)',
              fontSize: 10.5,
              color: 'var(--kw-ink-muted)',
            }}
          >
            {reducedMotion ? 'STILL' : `${localSpeed.toFixed(2)}x · 1 rAF`}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div role="group" aria-label="物理分组筛选" style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {GROUP_OPTIONS.map((opt) => {
              const active = activeGroup === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveGroup(opt.id)}
                  style={{
                    padding: '4px 9px',
                    borderRadius: 999,
                    border: `1px solid ${active ? 'var(--kw-accent)' : 'var(--kw-border)'}`,
                    background: active ? 'var(--kw-accent)' : 'var(--kw-surface-elevated)',
                    color: active ? 'var(--kw-accent-ink)' : 'var(--kw-ink)',
                    fontFamily: 'var(--kw-font-mono)',
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <div role="group" aria-label="时钟倍速" style={{ display: 'inline-flex', gap: 3 }}>
            {[0.5, 1, 1.5].map((mult) => {
              const active = Math.abs(localSpeed - mult) < 0.05;
              return (
                <button
                  key={mult}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLocalSpeed(mult)}
                  style={{
                    padding: '4px 7px',
                    borderRadius: 'var(--kw-radius-sm)',
                    border: `1px solid ${active ? 'var(--kw-accent)' : 'var(--kw-border)'}`,
                    background: active ? 'var(--kw-accent)' : 'var(--kw-bg)',
                    color: active ? 'var(--kw-accent-ink)' : 'var(--kw-ink)',
                    fontFamily: 'var(--kw-font-mono)',
                    fontSize: 10.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {mult}×
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
          gap: compact ? 8 : 12,
        }}
      >
        {visibleModels.map((model) => {
          const stillFrame = model.frame(model.still);
          const isSelected = selectedId === model.id;
          return (
            <button
              key={model.id}
              type="button"
              data-loader-id={model.id}
              data-loader-group={model.group}
              aria-pressed={isSelected}
              onClick={() => {
                setSelectedId((prev) => (prev === model.id ? null : model.id));
                setCopyFeedback('');
              }}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: compact ? '10px 8px 8px' : '14px 10px 10px',
                borderRadius: 'var(--kw-radius-md)',
                border: `1px solid ${isSelected ? 'var(--kw-accent)' : 'var(--kw-border)'}`,
                background: isSelected ? 'var(--kw-surface-elevated)' : 'var(--kw-bg)',
                color: 'var(--kw-ink)',
                cursor: 'pointer',
                minWidth: 0,
              }}
            >
              <svg
                className="kw-kl-svg"
                viewBox="0 0 96 72"
                aria-hidden="true"
                focusable="false"
                style={{ maxWidth: compact ? 84 : 104 }}
              >
                {model.staticPaths?.map((sp, idx) => (
                  <path
                    key={`sp-${idx}`}
                    className={sp.className}
                    d={sp.d}
                    opacity={sp.opacity}
                  />
                ))}
                {model.staticCircles?.map((sc, idx) => (
                  <circle
                    key={`sc-${idx}`}
                    className={sc.className}
                    cx={sc.cx}
                    cy={sc.cy}
                    r={sc.r}
                  />
                ))}
                {model.dynamicParts.map((dp) => {
                  const frameAttrs = stillFrame[dp.part] ?? {};
                  const refCb = (el: SVGElement | null) => {
                    const key = `${model.id}:${dp.part}`;
                    if (el) partNodeMapRef.current.set(key, el);
                    else partNodeMapRef.current.delete(key);
                  };
                  if (dp.tag === 'circle') {
                    return (
                      <circle
                        key={dp.part}
                        ref={refCb}
                        data-part={dp.part}
                        className={dp.className}
                        cx={Number(frameAttrs.cx ?? dp.attrs?.cx ?? 48)}
                        cy={Number(frameAttrs.cy ?? dp.attrs?.cy ?? 36)}
                        r={Number(frameAttrs.r ?? dp.attrs?.r ?? 3.45)}
                        opacity={frameAttrs.opacity !== undefined ? Number(frameAttrs.opacity) : undefined}
                      />
                    );
                  }
                  if (dp.tag === 'text') {
                    return (
                      <text
                        key={dp.part}
                        ref={refCb}
                        data-part={dp.part}
                        className={dp.className}
                        x={Number(dp.attrs?.x ?? 48)}
                        y={Number(dp.attrs?.y ?? 55.5)}
                      >
                        {String(frameAttrs.text ?? '')}
                      </text>
                    );
                  }
                  return (
                    <path
                      key={dp.part}
                      ref={refCb}
                      data-part={dp.part}
                      className={dp.className}
                      d={String(frameAttrs.d ?? dp.attrs?.d ?? '')}
                      pathLength={
                        dp.attrs?.pathLength !== undefined ? Number(dp.attrs.pathLength) : undefined
                      }
                      strokeDasharray={
                        frameAttrs['stroke-dasharray'] !== undefined
                          ? String(frameAttrs['stroke-dasharray'])
                          : undefined
                      }
                      opacity={dp.attrs?.opacity !== undefined ? Number(dp.attrs.opacity) : undefined}
                    />
                  );
                })}
                {model.staticTexts?.map((st, idx) => (
                  <text key={`st-${idx}`} className={st.className} x={st.x} y={st.y}>
                    {st.text}
                  </text>
                ))}
              </svg>

              <span
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'baseline',
                  justifyContent: 'center',
                  gap: 6,
                  fontFamily: 'var(--kw-font-mono)',
                  fontSize: 10,
                  letterSpacing: '0.1em',
                }}
              >
                <span style={{ color: 'var(--kw-ink-muted)' }}>{model.id}</span>
                <span
                  style={{
                    color: 'var(--kw-ink)',
                    fontWeight: 700,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {model.name}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {selectedModel && (
        <div
          style={{
            padding: 12,
            borderRadius: 'var(--kw-radius-md)',
            border: '1px solid var(--kw-border)',
            background: 'var(--kw-surface-elevated)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontFamily: 'var(--kw-font-mono)', fontSize: 11.5, fontWeight: 700 }}>
              {selectedModel.id} {selectedModel.name} · {(selectedModel.period / localSpeed).toFixed(2)}s ·{' '}
              {selectedModel.curve}
            </span>
            <button
              type="button"
              onClick={handleCopyCss}
              style={{
                padding: '4px 10px',
                borderRadius: 'var(--kw-radius-sm)',
                border: '1px solid var(--kw-accent)',
                background: 'var(--kw-accent)',
                color: 'var(--kw-accent-ink)',
                fontFamily: 'var(--kw-font-mono)',
                fontSize: 11,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              导出 64 帧 CSS
            </button>
          </div>
          <pre
            style={{
              margin: 0,
              maxHeight: 120,
              overflow: 'auto',
              padding: 8,
              borderRadius: 'var(--kw-radius-sm)',
              border: '1px solid var(--kw-border)',
              background: 'var(--kw-bg)',
              fontFamily: 'var(--kw-font-mono)',
              fontSize: 10,
              lineHeight: 1.45,
            }}
          >
            {exportedCss}
          </pre>
          {copyFeedback && (
            <span role="status" style={{ fontSize: 11, color: 'var(--kw-ink-muted)' }}>
              {copyFeedback}
            </span>
          )}
        </div>
      )}
    </section>
  );
}

export default IndustrialKineticLoaders;
