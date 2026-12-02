import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import {
  cancelFlipAnimations,
  captureChildRects,
  playFlipFromRects,
} from '@kaiwu/layout-engine';
import { clamp, useReducedMotion } from '../../shared/hooks.js';
import {
  KINETIC_GROUPS,
  KINETIC_SPECIMENS,
  KINETIC_SPEED_PRESETS,
  isKineticCategoryFilter,
  isKineticGalleryLayout,
  type KineticCategoryFilter,
  type KineticGalleryLayout,
  type KineticModelSpec,
} from './kinetic-specs.js';
import {
  KINETIC_PALETTES,
  KINETIC_PALETTE_ORDER,
  applyKineticDocumentTheme,
  isKineticPaletteId,
  isKineticThemeMode,
  type KineticPaletteId,
  type KineticThemeMode,
} from './kinetic-theme.js';
import { KineticInspectorDrawer } from './KineticInspectorDrawer.js';
import { KINETIC_LOADERS_GALLERY_STYLES_CSS } from './styles.js';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface KineticLoadersGalleryProps {
  euId?: string;
  theme?: KineticThemeMode | string;
  palette?: KineticPaletteId | string;
  layout?: KineticGalleryLayout | string;
  speed?: number;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  semanticContent?: SemanticContentPayload;
}

function readNarrativeString(
  semanticContent: SemanticContentPayload | undefined,
  key: string,
  fallback: string,
): string {
  const raw = semanticContent?.narrativeAtoms?.[key];
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : fallback;
}

function wrap01(value: number): number {
  return ((value % 1) + 1) % 1;
}

function mapSvgClass(raw: string): string {
  return raw
    .split(/\s+/)
    .map((cls) => cls.replace(/^kw-kl-/, 'kl-svg-'))
    .join(' ');
}

export function KineticLoadersGallery({
  euId = 'eu_L0_kl_gallery',
  theme: themeProp = 'light',
  palette: paletteProp = 'swiss-paper',
  layout: layoutProp = 'matrix',
  speed: speedProp = 1.0,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
  semanticContent,
}: KineticLoadersGalleryProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);

  const initialTheme: KineticThemeMode = isKineticThemeMode(themeProp) ? themeProp : 'light';
  const initialPalette: KineticPaletteId = isKineticPaletteId(paletteProp)
    ? paletteProp
    : 'swiss-paper';
  const initialLayout: KineticGalleryLayout = isKineticGalleryLayout(layoutProp)
    ? layoutProp
    : 'matrix';

  const [theme, setTheme] = useState<KineticThemeMode>(initialTheme);
  const [palette, setPalette] = useState<KineticPaletteId>(initialPalette);
  const [layout, setLayout] = useState<KineticGalleryLayout>(initialLayout);
  const [category, setCategory] = useState<KineticCategoryFilter>('all');
  const [speed, setSpeed] = useState<number>(() => clamp(Number(speedProp) || 1.0, 0.5, 2.0));
  const [stillMode, setStillMode] = useState<boolean>(false);
  const [strokeWidth, setStrokeWidth] = useState<number>(2.2);
  const [compareIds, setCompareIds] = useState<readonly [string, string]>(['01', '12']);
  const [inspectedId, setInspectedId] = useState<string>('01');
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(false);

  const catalogRef = useRef<HTMLElement | null>(null);
  const pendingFlipRectsRef = useRef<Map<string, DOMRect> | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const partNodesRef = useRef<Map<string, SVGElement>>(new Map());
  const speedRef = useRef<number>(speed);
  speedRef.current = speed;

  const prevThemePropRef = useRef(themeProp);
  const prevPalettePropRef = useRef(paletteProp);
  const prevLayoutPropRef = useRef(layoutProp);
  const prevSpeedPropRef = useRef(speedProp);
  const prevAppliedRef = useRef<{
    theme?: KineticThemeMode;
    palette?: KineticPaletteId;
    layout?: KineticGalleryLayout;
  }>({});

  useEffect(() => {
    if (themeProp !== prevThemePropRef.current) {
      prevThemePropRef.current = themeProp;
      if (isKineticThemeMode(themeProp)) setTheme(themeProp);
    }
  }, [themeProp]);

  useEffect(() => {
    if (paletteProp !== prevPalettePropRef.current) {
      prevPalettePropRef.current = paletteProp;
      if (isKineticPaletteId(paletteProp)) setPalette(paletteProp);
    }
  }, [paletteProp]);

  useEffect(() => {
    if (layoutProp !== prevLayoutPropRef.current) {
      prevLayoutPropRef.current = layoutProp;
      if (isKineticGalleryLayout(layoutProp)) {
        if (catalogRef.current && !reducedMotion) {
          pendingFlipRectsRef.current = captureChildRects(catalogRef.current);
        }
        setLayout(layoutProp);
      }
    }
  }, [layoutProp, reducedMotion]);

  useEffect(() => {
    if (speedProp !== prevSpeedPropRef.current) {
      prevSpeedPropRef.current = speedProp;
      setSpeed(clamp(Number(speedProp) || 1.0, 0.5, 2.0));
    }
  }, [speedProp]);

  // Fallback style injection only when mounted standalone without compiler stylesheet.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (
      document.getElementById('kaiwu-kinetic-loaders-styles') ||
      document.querySelector('style[data-kinetic-gallery-styles]')
    ) {
      return;
    }
    const resolvedBg = getComputedStyle(document.documentElement).getPropertyValue('--kl-bg').trim();
    if (resolvedBg) return;
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-kinetic-gallery-styles', 'runtime');
    styleEl.textContent = KINETIC_LOADERS_GALLERY_STYLES_CSS;
    document.head.append(styleEl);
  }, []);

  useIsomorphicLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    const prev = prevAppliedRef.current;
    const patch: {
      theme?: KineticThemeMode;
      palette?: KineticPaletteId;
      layout?: KineticGalleryLayout;
    } = {};
    if (prev.theme !== theme) {
      patch.theme = theme;
      prev.theme = theme;
    }
    if (prev.palette !== palette) {
      patch.palette = palette;
      prev.palette = palette;
    }
    if (prev.layout !== layout) {
      patch.layout = layout;
      prev.layout = layout;
    }
    if (patch.theme || patch.palette || patch.layout) {
      applyKineticDocumentTheme(document, patch);
    }

    const catalogEl = catalogRef.current;
    const firstRects = pendingFlipRectsRef.current;
    if (catalogEl && firstRects) {
      pendingFlipRectsRef.current = null;
      playFlipFromRects(catalogEl, firstRects, {
        durationMs: 420,
        easingCssVar: '--kl-ease',
        reducedMotion,
      });
    }
  }, [theme, palette, layout, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) cancelFlipAnimations(catalogRef.current);
    return () => cancelFlipAnimations(catalogRef.current);
  }, [reducedMotion]);

  const effectiveStill = reducedMotion || stillMode;

  // Single shared rAF loop driving all 18 catalog cards + compare slots + inspector preview.
  useEffect(() => {
    const applyAll = (elapsedSec: number, isStill: boolean) => {
      for (const model of KINETIC_SPECIMENS) {
        const phase = isStill ? model.still : wrap01(model.still + elapsedSec / model.period);
        const frame = model.frame(phase);
        for (const [partName, attrs] of Object.entries(frame)) {
          for (const prefix of ['grid', 'compareA', 'compareB', 'inspector']) {
            const node = partNodesRef.current.get(`${prefix}:${model.id}:${partName}`);
            if (!node) continue;
            for (const [attrKey, attrVal] of Object.entries(attrs)) {
              if (attrKey === 'text') {
                const str = String(attrVal);
                if (node.textContent !== str) node.textContent = str;
              } else {
                node.setAttribute(attrKey, String(attrVal));
              }
            }
          }
        }
      }
    };

    if (effectiveStill || typeof requestAnimationFrame !== 'function') {
      applyAll(0, true);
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
      applyAll(elapsed, false);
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

    applyAll(0, false);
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
  }, [effectiveStill, layout, inspectorOpen, compareIds, category]);

  const switchLayout = useCallback(
    (nextLayout: KineticGalleryLayout) => {
      if (nextLayout === layout) return;
      if (catalogRef.current && !reducedMotion) {
        pendingFlipRectsRef.current = captureChildRects(catalogRef.current);
      }
      setLayout(nextLayout);
    },
    [layout, reducedMotion],
  );

  const openInspector = useCallback((modelId: string, trigger?: HTMLElement | null) => {
    returnFocusRef.current = trigger ?? null;
    setInspectedId(modelId);
    setInspectorOpen(true);
  }, []);

  const closeInspector = useCallback(() => {
    setInspectorOpen(false);
    const target = returnFocusRef.current;
    if (target) {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => target.focus({ preventScroll: true }));
      } else {
        target.focus({ preventScroll: true });
      }
    }
  }, []);

  const renderSpecimenSvg = useCallback(
    (model: KineticModelSpec, slotPrefix: string, className?: string): React.ReactElement => {
      const stillFrame = model.frame(model.still);
      return (
        <svg
          className={className}
          viewBox="0 0 96 72"
          aria-hidden="true"
          focusable="false"
        >
          {model.staticPaths?.map((sp, idx) => (
            <path
              key={`sp-${idx}`}
              className={mapSvgClass(sp.className)}
              d={sp.d}
              opacity={sp.opacity}
            />
          ))}
          {model.staticCircles?.map((sc, idx) => (
            <circle
              key={`sc-${idx}`}
              className={mapSvgClass(sc.className)}
              cx={sc.cx}
              cy={sc.cy}
              r={sc.r}
            />
          ))}
          {model.dynamicParts.map((dp) => {
            const frameAttrs = stillFrame[dp.part] ?? {};
            const mapKey = `${slotPrefix}:${model.id}:${dp.part}`;
            const refCb = (el: SVGElement | null) => {
              if (el) partNodesRef.current.set(mapKey, el);
              else partNodesRef.current.delete(mapKey);
            };
            const mappedClass = mapSvgClass(dp.className);
            if (dp.tag === 'circle') {
              return (
                <circle
                  key={dp.part}
                  ref={refCb}
                  data-part={dp.part}
                  className={mappedClass}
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
                  className={mappedClass}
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
                className={mappedClass}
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
            <text key={`st-${idx}`} className={mapSvgClass(st.className)} x={st.x} y={st.y}>
              {st.text}
            </text>
          ))}
        </svg>
      );
    },
    [],
  );

  const inspectedModel = useMemo(
    () => KINETIC_SPECIMENS.find((item) => item.id === inspectedId) ?? KINETIC_SPECIMENS[0]!,
    [inspectedId],
  );

  const compareModelA = useMemo(
    () => KINETIC_SPECIMENS.find((item) => item.id === compareIds[0]) ?? KINETIC_SPECIMENS[0]!,
    [compareIds],
  );
  const compareModelB = useMemo(
    () => KINETIC_SPECIMENS.find((item) => item.id === compareIds[1]) ?? KINETIC_SPECIMENS[11]!,
    [compareIds],
  );

  const visibleCount = useMemo(
    () =>
      category === 'all'
        ? KINETIC_SPECIMENS.length
        : KINETIC_SPECIMENS.filter((item) => item.group === category).length,
    [category],
  );

  const galleryTitle = readNarrativeString(semanticContent, 'kl.narrative.title', 'KINETIC / 18');
  const curatorNote = readNarrativeString(
    semanticContent,
    'kl.narrative.curator_note',
    'Swiss Industrial Kinetic Archive · 18 deterministic SVG physical loaders driven by 1 shared rAF clock',
  );
  const clockCaption = readNarrativeString(
    semanticContent,
    'kl.narrative.clock_caption',
    'SINGLE-RAF DETERMINISTIC PHASE BUS',
  );

  const speedState = `speed-${speed.toFixed(1)}`;
  const catalogState = `${category}:${speedState}:${effectiveStill ? 'still' : 'live'}`;

  return (
    <div className="kl-shell">
      <div
        className="kl-workspace"
        data-eu-id={euId}
        data-eu-role="application"
        data-eu-mutable="SLOT_ONLY"
        data-low-gpu={String(Boolean(lowGpu))}
        data-loader-mode={effectiveStill ? 'still' : 'kinetic'}
      >
        <header
          className="kl-topbar"
          data-eu-id="eu_L1_kl_header"
          data-eu-role="banner"
          data-eu-mutable="OPEN"
        >
          <div className="kl-brand" data-eu-id="eu_L2_kl_brand" data-eu-mutable="OPEN">
            <span className="kl-brand-mark" aria-hidden="true">
              18
            </span>
            <div style={{ minWidth: 0 }}>
              <h1 id="kl-gallery-title">{galleryTitle}</h1>
              <span className="kl-brand-sub">Industrial Physics Exhibition · v3.6</span>
            </div>
          </div>

          <nav
            className="kl-segmented"
            aria-label="Exhibition layout presets"
            data-eu-id="eu_L2_kl_layout_tabs"
            data-eu-mutable="OPEN"
          >
            {(
              [
                { id: 'matrix', label: 'Matrix' },
                { id: 'compare', label: 'Compare' },
                { id: 'blueprint', label: 'Blueprint' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-layout-choice={opt.id}
                aria-current={layout === opt.id ? 'page' : undefined}
                aria-pressed={layout === opt.id}
                onClick={() => switchLayout(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </nav>

          <div className="kl-topbar-right">
            <div className="kl-palette-strip" role="group" aria-label="Exhibition color palette">
              {KINETIC_PALETTE_ORDER.map((id) => {
                const meta = KINETIC_PALETTES[id];
                const active = palette === id;
                return (
                  <button
                    key={id}
                    type="button"
                    className="kl-palette-btn"
                    data-palette-choice={id}
                    aria-pressed={active}
                    onClick={() => setPalette(id)}
                  >
                    <span
                      className="kl-swatch"
                      style={{ backgroundColor: theme === 'dark' ? meta.darkAccent : meta.lightAccent }}
                      aria-hidden="true"
                    />
                    {meta.shortLabel}
                  </button>
                );
              })}
            </div>

            <button
              id="kl-theme-toggle"
              type="button"
              className="kl-btn"
              data-eu-id="eu_L2_kl_theme_btn"
              data-eu-mutable="OPEN"
              data-state={theme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              aria-pressed={theme === 'dark'}
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            >
              {theme === 'dark' ? 'Paper' : 'Dark'}
            </button>
          </div>
        </header>

        <section
          className="kl-clockbar"
          aria-label="Global physics clock and category filters"
          data-eu-id="eu_L1_kl_clockbar"
          data-eu-mutable="LOCKED"
        >
          <div className="kl-curator-block">
            <span className="kl-curator-kicker" id="kl-clock-caption">
              {clockCaption} · {effectiveStill ? 'STILL REPRESENTATIVE FRAMES' : `${speed.toFixed(1)}× LIVE`}
            </span>
            <p className="kl-curator-note" id="kl-curator-note">
              {curatorNote}
            </p>
          </div>

          <div className="kl-clock-controls">
            <div
              className="kl-segmented"
              role="group"
              aria-label="Specimen category filter"
              data-eu-id="eu_L2_kl_category_filter"
              data-eu-mutable="OPEN"
              data-state={category}
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'mechanics', label: 'Mechanical' },
                  { id: 'dynamics', label: 'Orbital' },
                  { id: 'signals', label: 'Signals' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-category={item.id}
                  aria-pressed={category === item.id}
                  onClick={() => {
                    if (isKineticCategoryFilter(item.id)) setCategory(item.id);
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div
              className="kl-segmented"
              role="group"
              aria-label="Global clock speed multiplier"
              data-eu-id="eu_L2_kl_speed_control"
              data-eu-mutable="OPEN"
              data-state={speedState}
            >
              {KINETIC_SPEED_PRESETS.map((mult) => {
                const active = Math.abs(speed - mult) < 0.05;
                return (
                  <button
                    key={mult}
                    type="button"
                    data-speed={mult.toFixed(1)}
                    aria-pressed={active}
                    onClick={() => setSpeed(mult)}
                  >
                    {mult.toFixed(1)}×
                  </button>
                );
              })}
            </div>

            <button
              id="kl-still-toggle"
              type="button"
              className="kl-btn"
              data-eu-id="eu_L2_kl_still_toggle"
              data-eu-mutable="OPEN"
              data-state={effectiveStill ? 'still' : 'live'}
              aria-pressed={effectiveStill}
              onClick={() => setStillMode((prev) => !prev)}
            >
              Still
            </button>
          </div>
        </section>

        {layout === 'compare' && (
          <section className="kl-compare-stage" aria-label="Dual specimen kinematic comparison deck">
            {(
              [
                { slot: 'A', prefix: 'compareA', model: compareModelA, idx: 0 },
                { slot: 'B', prefix: 'compareB', model: compareModelB, idx: 1 },
              ] as const
            ).map(({ slot, prefix, model, idx }) => (
              <article key={slot} className="kl-compare-slot">
                <div className="kl-compare-head">
                  <strong className="kl-curator-kicker">CHANNEL {slot}</strong>
                  <select
                    className="kl-compare-select"
                    aria-label={`Select comparison specimen ${slot}`}
                    value={model.id}
                    onChange={(event) => {
                      const nextVal = event.target.value;
                      setCompareIds((prev) =>
                        idx === 0 ? [nextVal, prev[1]] : [prev[0], nextVal],
                      );
                    }}
                  >
                    {KINETIC_SPECIMENS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.id} · {opt.name} ({opt.period.toFixed(2)}s)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="kl-compare-viewport">{renderSpecimenSvg(model, prefix)}</div>
                <div className="kl-compare-meta">
                  <div>
                    <span>CYCLE</span>
                    <strong>{(model.period / speed).toFixed(2)}s</strong>
                  </div>
                  <div>
                    <span>FREQ</span>
                    <strong>{(model.frequencyHz * speed).toFixed(2)} Hz</strong>
                  </div>
                  <div>
                    <span>NODES</span>
                    <strong>
                      {model.primitiveCount} · {model.svgBytes}B
                    </strong>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}

        <main
          ref={catalogRef}
          id="kl-catalog"
          className="kl-catalog"
          data-eu-id="eu_L1_kl_catalog"
          data-eu-mutable="LOCKED"
          data-state={catalogState}
          data-speed={speed.toFixed(1)}
          data-category={category}
          aria-label="18 industrial kinetic loader specimens"
        >
          {(
            [
              { group: KINETIC_GROUPS[0]!, staticId: 'eu_L2_kl_group_mechanics' },
              { group: KINETIC_GROUPS[1]!, staticId: 'eu_L2_kl_group_dynamics' },
              { group: KINETIC_GROUPS[2]!, staticId: 'eu_L2_kl_group_signals' },
            ] as const
          ).map(({ group }) => {
            const models = KINETIC_SPECIMENS.filter((item) => item.group === group.id);
            const groupHidden = category !== 'all' && category !== group.id;
            const body = (
              <>
                <header className="kl-chapter-head">
                  <h2>{group.displayName}</h2>
                  <span className="kl-chapter-sub">
                    {group.indexRange} · {group.subtitle}
                  </span>
                </header>

                <div className="kl-grid">
                  {models.map((model) => {
                    const isOpen = inspectorOpen && inspectedId === model.id;
                    const inCompare =
                      layout === 'compare' &&
                      (compareIds[0] === model.id || compareIds[1] === model.id);

                    if (layout === 'blueprint') {
                      return (
                        <button
                          key={model.id}
                          id={`kl-specimen-${model.id}`}
                          type="button"
                          className="kl-blueprint-row"
                          data-loader-id={model.id}
                          data-loader-group={model.group}
                          aria-haspopup="dialog"
                          aria-controls="kl-inspector-drawer"
                          aria-expanded={isOpen}
                          onClick={(event) => openInspector(model.id, event.currentTarget)}
                        >
                          <span>{model.id}</span>
                          {renderSpecimenSvg(model, 'grid', 'kl-blueprint-thumb')}
                          <strong>{model.name}</strong>
                          <span className="kl-blueprint-curve">{model.curve}</span>
                          <span>{(model.period / speed).toFixed(2)}s</span>
                          <span className="kl-blueprint-hide-sm">{model.primitiveCount} prim</span>
                          <span className="kl-blueprint-hide-sm">{model.svgBytes} B</span>
                        </button>
                      );
                    }

                    return (
                      <button
                        key={model.id}
                        id={`kl-specimen-${model.id}`}
                        type="button"
                        className="kl-card"
                        data-loader-id={model.id}
                        data-loader-group={model.group}
                        data-selected={inCompare ? 'true' : 'false'}
                        aria-haspopup="dialog"
                        aria-controls="kl-inspector-drawer"
                        aria-expanded={isOpen}
                        onClick={(event) => {
                          if (layout === 'compare') {
                            setCompareIds((prev) =>
                              prev[0] === model.id ? prev : [prev[1], model.id],
                            );
                          }
                          openInspector(model.id, event.currentTarget);
                        }}
                      >
                        <span className="kl-card-top">
                          <span>{model.id}</span>
                          <span className="kl-card-period">
                            {(model.period / speed).toFixed(2)}s
                          </span>
                        </span>
                        {renderSpecimenSvg(model, 'grid', 'kl-card-svg')}
                        <span className="kl-card-foot">
                          <span className="kl-card-name">{model.name}</span>
                          <span className="kl-card-cat">{model.categoryLabel}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            );

            if (group.id === 'mechanics') {
              return (
                <section
                  key="mechanics"
                  className="kl-chapter"
                  data-eu-id="eu_L2_kl_group_mechanics"
                  data-flip-id="eu_L2_kl_group_mechanics"
                  data-eu-mutable="OPEN"
                  data-inspector-state={inspectorOpen ? 'open' : 'closed'}
                  hidden={groupHidden}
                  aria-label={group.displayName}
                >
                  {body}
                </section>
              );
            }
            if (group.id === 'dynamics') {
              return (
                <section
                  key="dynamics"
                  className="kl-chapter"
                  data-eu-id="eu_L2_kl_group_dynamics"
                  data-flip-id="eu_L2_kl_group_dynamics"
                  data-eu-mutable="OPEN"
                  hidden={groupHidden}
                  aria-label={group.displayName}
                >
                  {body}
                </section>
              );
            }
            return (
              <section
                key="signals"
                className="kl-chapter"
                data-eu-id="eu_L2_kl_group_signals"
                data-flip-id="eu_L2_kl_group_signals"
                data-eu-mutable="OPEN"
                hidden={groupHidden}
                aria-label={group.displayName}
              >
                {body}
              </section>
            );
          })}
        </main>

        <footer
          className="kl-footer"
          data-eu-id="eu_L1_kl_footer"
          data-eu-mutable="OPEN"
          aria-label="Exhibition technical summary"
        >
          <span>
            Showing <strong>{visibleCount}</strong> / 18 specimens · Layout{' '}
            <strong>{layout.toUpperCase()}</strong>
          </span>
          <span>
            Clock <strong>{effectiveStill ? 'STILL' : `${speed.toFixed(1)}×`}</strong> ·{' '}
            <strong>64-frame CSS</strong> &amp; <strong>React 19</strong> export enabled
          </span>
        </footer>

        <KineticInspectorDrawer
          open={inspectorOpen}
          model={inspectedModel}
          speed={speed}
          still={effectiveStill}
          strokeWidth={strokeWidth}
          onChangeStrokeWidth={setStrokeWidth}
          onToggleStill={() => setStillMode((prev) => !prev)}
          onStepModel={(delta) => {
            const idx = KINETIC_SPECIMENS.findIndex((item) => item.id === inspectedModel.id);
            const next = KINETIC_SPECIMENS[(idx + delta + KINETIC_SPECIMENS.length) % KINETIC_SPECIMENS.length]!;
            setInspectedId(next.id);
          }}
          onClose={closeInspector}
          renderSvg={renderSpecimenSvg}
        />
      </div>
    </div>
  );
}

export default KineticLoadersGallery;
