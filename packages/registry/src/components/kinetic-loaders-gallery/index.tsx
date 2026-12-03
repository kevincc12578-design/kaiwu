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
  isKineticGalleryLayout,
  type KineticCategoryFilter,
  type KineticGalleryLayout,
  type KineticModelSpec,
} from './kinetic-specs.js';
import {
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
  const motionPreference = useReducedMotion();
  const reducedMotion = Boolean(reducedMotionProp) || motionPreference;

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

  const catalogRef = useRef<HTMLDivElement | null>(null);
  const pendingFlipRectsRef = useRef<Map<string, DOMRect> | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const partNodesRef = useRef<Map<string, SVGElement>>(new Map());
  const elapsedRef = useRef(0);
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
    const root = document.documentElement;
    // The workbench also writes the document theme when SET_PARAMS repeats the previous prop.
    const observer = new MutationObserver(() => {
      if (isKineticThemeMode(root.dataset.theme)) setTheme(root.dataset.theme);
    });
    observer.observe(root, { attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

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
        durationMs: 200,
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
    let lastStamp: number | null = null;

    const tick = (stamp: number) => {
      rafId = null;
      if (typeof document !== 'undefined' && document.hidden) {
        lastStamp = null;
        return;
      }
      if (lastStamp !== null) {
        elapsedRef.current += ((stamp - lastStamp) * speedRef.current) / 1000;
      }
      lastStamp = stamp;
      applyAll(elapsedRef.current, false);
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

    applyAll(elapsedRef.current, false);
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

  useIsomorphicLayoutEffect(() => {
    const chapters = catalogRef.current?.querySelectorAll<HTMLElement>('.kl-chapter');
    if (!chapters?.length) return;

    const updateMeters = () => {
      const height = window.innerHeight;
      const extent = Math.max(0, document.documentElement.scrollHeight - height);
      const y = clamp(window.scrollY, 0, extent);
      for (const chapter of chapters) {
        if (chapter.hidden) continue;
        const bounds = chapter.getBoundingClientRect();
        const start = clamp(bounds.top + y - height * .62, 0, extent);
        const end = clamp(bounds.bottom + y - height * .34, 0, extent);
        const progress = extent ? clamp((y - start) / Math.max(1, end - start), 0, 1) : 1;
        chapter.style.setProperty('--kl-chapter-progress', progress.toFixed(4));
      }
    };
    updateMeters();
    window.addEventListener('scroll', updateMeters, { passive: true });
    window.addEventListener('resize', updateMeters);
    return () => {
      window.removeEventListener('scroll', updateMeters);
      window.removeEventListener('resize', updateMeters);
    };
  }, [category, layout]);

  const openInspector = useCallback((modelId: string, trigger?: HTMLElement | null) => {
    returnFocusRef.current = trigger ?? null;
    setInspectedId(modelId);
    setInspectorOpen(true);
  }, []);

  const closeInspector = useCallback(() => setInspectorOpen(false), []);

  useIsomorphicLayoutEffect(() => {
    if (!inspectorOpen) {
      returnFocusRef.current?.focus({ preventScroll: true });
      returnFocusRef.current = null;
    }
  }, [inspectorOpen]);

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

  const galleryTitle = readNarrativeString(semanticContent, 'kl.narrative.title', 'KINETIC / 18');
  const speedState = `speed-${speed.toFixed(1)}`;

  return (
    <div className="kl-shell">
      <div
        className="kl-workspace"
        data-eu-id={euId}
        data-eu-role="application"
        data-eu-mutable="SLOT_ONLY"
        data-layout={layout}
        data-reduced-motion={reducedMotion}
        data-low-gpu={lowGpu}
        data-loader-mode={effectiveStill ? 'still' : 'kinetic'}
      >
        <header className="kl-masthead" data-eu-id="eu_L1_kl_header" data-eu-mutable="OPEN">
          <h1 className="kl-brand" id="kl-gallery-title" data-eu-id="eu_L2_kl_brand" data-eu-mutable="OPEN">
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <circle className="kl-svg-track" cx="12" cy="12" r="8.5" />
              <path className="kl-svg-trace" d="M4 14.9A8.5 8.5 0 0 1 12 3.5" />
              <circle className="kl-svg-dot" cx="12" cy="3.5" r="2.1" />
            </svg>
            {galleryTitle === 'KINETIC / 18' ? <span>KINETIC <span className="kl-brand-slash">/</span> 18</span> : galleryTitle}
          </h1>
          <div className="kl-clockbar" data-eu-id="eu_L1_kl_clockbar" data-eu-mutable="LOCKED">
            <nav
              className="kl-filters"
              aria-label="Loader categories"
              data-eu-id="eu_L2_kl_category_filter"
              data-eu-mutable="OPEN"
              data-state={category}
            >
              {KINETIC_GROUPS.map(group => (
                <button
                  key={group.id}
                  type="button"
                  data-category={group.id}
                  aria-pressed={category === group.id}
                  onClick={() => setCategory(group.id)}
                >
                  {group.displayName} <span className="kl-pill-range">{group.indexRange}</span>
                </button>
              ))}
              <button type="button" data-category="all" aria-pressed={category === 'all'} onClick={() => setCategory('all')}>
                All 18
              </button>
            </nav>
            <div className="kl-transport" role="group" aria-label="Playback and theme" data-eu-id="eu_L1_kl_footer" data-eu-mutable="OPEN">
              <div
                className="kl-speeds"
                role="group"
                aria-label="Playback speed"
                data-eu-id="eu_L2_kl_speed_control"
                data-eu-mutable="OPEN"
                data-state={speedState}
              >
                {KINETIC_SPEED_PRESETS.map(mult => (
                  <button
                    key={mult}
                    type="button"
                    data-speed={mult.toFixed(1)}
                    aria-pressed={speed === mult}
                    onClick={() => setSpeed(mult)}
                  >
                    {mult.toFixed(1)}×
                  </button>
                ))}
              </div>
              <button
                id="kl-theme-toggle"
                type="button"
                className="kl-theme"
                data-eu-id="eu_L2_kl_theme_btn"
                data-eu-mutable="OPEN"
                data-state={theme}
                aria-label="Dark theme"
                aria-pressed={theme === 'dark'}
                onClick={() => setTheme(prev => prev === 'dark' ? 'light' : 'dark')}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  {theme === 'dark' ? <>
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4" />
                  </> : <path d="M20.9 13.8A8.9 8.9 0 0 1 10.2 3.1 9.1 9.1 0 1 0 20.9 13.8Z" />}
                </svg>
              </button>
            </div>
          </div>
        </header>

        <main
          id="kl-catalog"
          className="kl-gallery"
          data-eu-id="eu_L1_kl_catalog"
          data-eu-mutable="LOCKED"
          data-state={speedState}
          data-speed={speed.toFixed(1)}
          data-category={category}
          aria-label="18 industrial kinetic loader specimens"
        >
          <section className="kl-collection" data-eu-id="eu_L2_kl_layout_tabs" data-eu-mutable="OPEN" aria-label="Specimen arrangement">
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
            <div ref={catalogRef} className="kl-catalog">
              {KINETIC_GROUPS.map(group => (
                <section
                  key={group.id}
                  className="kl-chapter"
                  data-eu-id={group.euId}
                  data-eu-mutable="OPEN"
                  data-inspector-state={inspectorOpen ? 'open' : 'closed'}
                  hidden={category !== 'all' && category !== group.id}
                  aria-labelledby={`kl-chapter-${group.id}`}
                >
                  <div className="kl-chapter-head">
                    <h2 id={`kl-chapter-${group.id}`}>{group.displayName}</h2>
                    <span className="kl-chapter-meter" aria-hidden="true" />
                  </div>
                  <div className="kl-grid">
                    {KINETIC_SPECIMENS.filter(model => model.group === group.id).map(model => {
                      const isOpen = inspectorOpen && inspectedId === model.id;
                      const inCompare = layout === 'compare' && compareIds.includes(model.id);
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
                          data-selected={inCompare ? 'true' : undefined}
                          aria-haspopup="dialog"
                          aria-controls="kl-inspector-drawer"
                          aria-expanded={isOpen}
                          onClick={(event) => {
                            if (layout === 'compare') {
                              setCompareIds(prev => prev[0] === model.id ? prev : [prev[1], model.id]);
                            }
                            openInspector(model.id, event.currentTarget);
                          }}
                        >
                          {renderSpecimenSvg(model, 'grid', 'kl-card-svg')}
                          <span className="kl-card-label"><span>{model.id}</span>{model.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          </section>
        </main>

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
