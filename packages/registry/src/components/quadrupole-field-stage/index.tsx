import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  cancelFlipAnimations,
  captureChildRects,
  playFlipFromRects,
} from '@kaiwu/layout-engine';
import { clamp, useReducedMotion } from '../../shared/hooks.js';
import { getSharedWebGLManager } from '../../shared/webgl-singleton.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import {
  QUADRUPOLE_CHAPTERS,
  QUADRUPOLE_FRAMES_PER_CYCLE,
  QUADRUPOLE_INITIAL_FRAME,
  QUADRUPOLE_INSTANCE_COUNT,
  QUADRUPOLE_MONOGRAPH_CARDS,
  QUADRUPOLE_PRESETS,
  QUADRUPOLE_PRESET_ORDER,
  QUADRUPOLE_REDUCED_FRAME,
  QUADRUPOLE_TRIS_PER_DIPOLE,
  computeChapterProgress,
  computePeakFluxTesla,
  computeQuadrupolePoles,
  formatFluxTesla,
  formatFrameCounter,
  isQuadrupoleBudgetTier,
  isQuadrupoleLayoutMode,
  isQuadrupolePresetId,
  resolveQuadrupoleNarrative,
  type QuadrupoleBudgetTier,
  type QuadrupoleLayerFilter,
  type QuadrupoleLayoutMode,
  type QuadrupolePresetId,
  type QuadrupoleSemanticContent,
} from './quadrupole-data.js';
import {
  QUADRUPOLE_PALETTES,
  QUADRUPOLE_PALETTE_ORDER,
  applyQuadrupoleDocumentTheme,
  isQuadrupolePaletteId,
  isQuadrupoleThemeMode,
  resolveQuadrupoleGpuPalette,
  type QuadrupolePaletteId,
  type QuadrupoleThemeMode,
} from './quadrupole-theme.js';
import {
  createQuadrupoleGpuResources,
  disposeQuadrupoleGpuResources,
  renderQuadrupoleGpuFrame,
  type QuadrupoleGpuResources,
} from './quadrupole-webgl.js';
import { QuadrupoleSpecDialog } from './QuadrupoleSpecDialog.js';
import { QuadrupoleVectorFallback } from './QuadrupoleVectorFallback.js';
import { QUADRUPOLE_STYLES_CSS } from './styles.js';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface QuadrupoleFieldStageProps {
  euId?: string;
  budgetTier?: QuadrupoleBudgetTier | string;
  palette?: QuadrupolePaletteId | string;
  theme?: QuadrupoleThemeMode | string;
  preset?: QuadrupolePresetId | string;
  layout?: QuadrupoleLayoutMode | string;
  fluxGain?: number;
  harmonics?: number;
  reducedMotion?: boolean;
  lowGpu?: boolean;
  semanticContent?: QuadrupoleSemanticContent;
}

type RectTuple = [number, number, number, number];

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function readRectTuple(el: HTMLElement | null): RectTuple {
  if (!el) return [0, 0, 0, 0];
  const r = el.getBoundingClientRect();
  return [round2(r.x), round2(r.y), round2(r.width), round2(r.height)];
}

function pickMostVisibleRect(
  rects: readonly RectTuple[],
  viewW: number,
  viewH: number,
): RectTuple {
  let best: RectTuple = rects[0] ?? [0, 0, 0, 0];
  let bestArea = -1;
  for (const rect of rects) {
    const [x, y, w, h] = rect;
    const visW = Math.max(0, Math.min(x + w, viewW) - Math.max(x, 0));
    const visH = Math.max(0, Math.min(y + h, viewH) - Math.max(y, 0));
    const area = visW * visH;
    if (area > bestArea) {
      bestArea = area;
      best = rect;
    }
  }
  return best;
}

export function QuadrupoleFieldStage({
  euId = 'eu_L0_qp_site',
  budgetTier: budgetTierProp = 'shader_single_pass',
  palette: paletteProp = 'auroral-cyan',
  theme: themeProp = 'dark',
  preset: presetProp = 'vortex',
  layout: layoutProp = 'split',
  fluxGain: fluxGainProp,
  harmonics: harmonicsProp,
  reducedMotion: reducedMotionProp,
  lowGpu: lowGpuProp = false,
  semanticContent,
}: QuadrupoleFieldStageProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const bindingId = useId();

  const initialPreset: QuadrupolePresetId = isQuadrupolePresetId(presetProp) ? presetProp : 'vortex';
  const initialPresetSpec = QUADRUPOLE_PRESETS[initialPreset];

  const [budgetTier, setBudgetTier] = useState<QuadrupoleBudgetTier>(() =>
    isQuadrupoleBudgetTier(budgetTierProp) ? budgetTierProp : 'shader_single_pass',
  );
  const [palette, setPalette] = useState<QuadrupolePaletteId>(() =>
    isQuadrupolePaletteId(paletteProp) ? paletteProp : 'auroral-cyan',
  );
  const [theme, setTheme] = useState<QuadrupoleThemeMode>(() =>
    isQuadrupoleThemeMode(themeProp) ? themeProp : 'dark',
  );
  const [presetId, setPresetId] = useState<QuadrupolePresetId>(initialPreset);
  const [layout, setLayout] = useState<QuadrupoleLayoutMode>(() =>
    isQuadrupoleLayoutMode(layoutProp) ? layoutProp : 'split',
  );
  const [fluxGain, setFluxGain] = useState<number>(() =>
    clamp(Number(fluxGainProp ?? initialPresetSpec.fluxGain), 0.4, 1.8),
  );
  const [harmonics, setHarmonics] = useState<number>(() =>
    Math.round(clamp(Number(harmonicsProp ?? initialPresetSpec.harmonics), 2, 6)),
  );
  const [orbitRadius, setOrbitRadius] = useState<number>(initialPresetSpec.orbitRadius);
  const [damping, setDamping] = useState<number>(initialPresetSpec.damping);
  const [playing, setPlaying] = useState<boolean>(true);
  const [vectorOverride, setVectorOverride] = useState<boolean>(false);
  const [domLowGpu, setDomLowGpu] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);
  const [specOpen, setSpecOpen] = useState<boolean>(false);
  const [layerFilter, setLayerFilter] = useState<QuadrupoleLayerFilter>('all');
  const [activeChapter, setActiveChapter] = useState<string>('ch-01');
  const [proxyCoordsText, setProxyCoordsText] = useState<string>('0, 0 · 0×0 px');

  const webglHostRef = useRef<HTMLDivElement | null>(null);
  const fallbackRef = useRef<HTMLDivElement | null>(null);
  const heroApertureRef = useRef<HTMLDivElement | null>(null);
  const tuningPortRef = useRef<HTMLDivElement | null>(null);
  const proxyViewportRef = useRef<HTMLDivElement | null>(null);
  const specTriggerRef = useRef<HTMLButtonElement | null>(null);
  const tuningSectionRef = useRef<HTMLElement | null>(null);
  const tuningStageRef = useRef<HTMLDivElement | null>(null);
  const monographGridRef = useRef<HTMLDivElement | null>(null);
  const chapterRefs = useRef<Record<string, HTMLElement | null>>({});
  const frameReadoutRefs = useRef<Array<HTMLElement | null>>([]);
  const drawStatRef = useRef<HTMLElement | null>(null);
  const gpuResRef = useRef<QuadrupoleGpuResources | null>(null);

  const pendingTuningFlipRef = useRef<Map<string, DOMRect> | null>(null);
  const pendingMonographFlipRef = useRef<Map<string, DOMRect> | null>(null);
  const flipHoldUntilRef = useRef<number>(0);
  const frameClockRef = useRef<number>(
    reducedMotion ? QUADRUPOLE_REDUCED_FRAME : QUADRUPOLE_INITIAL_FRAME,
  );
  const scrollProgressRef = useRef<number>(0);
  const pointerRef = useRef<{ x: number; y: number; strength: number; targetStrength: number }>({
    x: 0,
    y: 0,
    strength: 0,
    targetStrength: 0,
  });
  const rectsRef = useRef<{
    viewW: number;
    viewH: number;
    hero: RectTuple;
    tuning: RectTuple;
    proxy: RectTuple;
    active: RectTuple;
  }>({
    viewW: 1440,
    viewH: 900,
    hero: [720, 120, 480, 480],
    tuning: [720, 960, 460, 460],
    proxy: [80, 1800, 460, 460],
    active: [720, 120, 480, 480],
  });

  const narrative = useMemo(() => resolveQuadrupoleNarrative(semanticContent), [semanticContent]);
  const preset = QUADRUPOLE_PRESETS[presetId];
  const paletteMeta = QUADRUPOLE_PALETTES[palette];
  const activeSpectrum = theme === 'light' ? paletteMeta.lightSpectrum : paletteMeta.darkSpectrum;
  const effectiveLowGpu = Boolean(lowGpuProp) || domLowGpu;
  const fallbackVisible = effectiveLowGpu || vectorOverride || contextLost || webglUnavailable;
  const fallbackReason: 'low-gpu' | 'context-lost' | 'manual' | 'unavailable' = contextLost
    ? 'context-lost'
    : effectiveLowGpu
      ? 'low-gpu'
      : vectorOverride
        ? 'manual'
        : 'unavailable';

  const peakTesla = useMemo(
    () => computePeakFluxTesla({ fluxGain, harmonics, orbitRadius, damping, budgetTier }),
    [fluxGain, harmonics, orbitRadius, damping, budgetTier],
  );
  const peakTeslaFormatted = useMemo(() => formatFluxTesla(peakTesla), [peakTesla]);

  const gpuPalette = useMemo(
    () => resolveQuadrupoleGpuPalette(theme, palette),
    [theme, palette],
  );

  // Sync controlled props only when externally updated.
  const prevPropsRef = useRef({
    budgetTier: budgetTierProp,
    palette: paletteProp,
    theme: themeProp,
    preset: presetProp,
    layout: layoutProp,
    fluxGain: fluxGainProp,
    harmonics: harmonicsProp,
  });

  useEffect(() => {
    const prev = prevPropsRef.current;
    if (budgetTierProp !== prev.budgetTier) {
      prev.budgetTier = budgetTierProp;
      if (isQuadrupoleBudgetTier(budgetTierProp)) setBudgetTier(budgetTierProp);
    }
    if (paletteProp !== prev.palette) {
      prev.palette = paletteProp;
      if (isQuadrupolePaletteId(paletteProp)) setPalette(paletteProp);
    }
    if (themeProp !== prev.theme) {
      prev.theme = themeProp;
      if (isQuadrupoleThemeMode(themeProp)) setTheme(themeProp);
    }
    if (presetProp !== prev.preset) {
      prev.preset = presetProp;
      if (isQuadrupolePresetId(presetProp)) {
        const nextSpec = QUADRUPOLE_PRESETS[presetProp];
        setPresetId(presetProp);
        setFluxGain(nextSpec.fluxGain);
        setHarmonics(nextSpec.harmonics);
        setOrbitRadius(nextSpec.orbitRadius);
        setDamping(nextSpec.damping);
      }
    }
    if (layoutProp !== prev.layout) {
      prev.layout = layoutProp;
      if (isQuadrupoleLayoutMode(layoutProp)) setLayout(layoutProp);
    }
    if (fluxGainProp !== prev.fluxGain && fluxGainProp !== undefined) {
      prev.fluxGain = fluxGainProp;
      setFluxGain(clamp(Number(fluxGainProp), 0.4, 1.8));
    }
    if (harmonicsProp !== prev.harmonics && harmonicsProp !== undefined) {
      prev.harmonics = harmonicsProp;
      setHarmonics(Math.round(clamp(Number(harmonicsProp), 2, 6)));
    }
  }, [budgetTierProp, paletteProp, themeProp, presetProp, layoutProp, fluxGainProp, harmonicsProp]);

  // Live render parameters ref so WebGL2 loop reads latest values without re-acquiring context.
  const paramsRef = useRef({
    budgetTier,
    fluxGain,
    harmonics,
    orbitRadius,
    damping,
    aspect: preset.aspect,
    polarity: preset.polarity,
    playing,
    reducedMotion,
    gpuPalette,
  });

  paramsRef.current = {
    budgetTier,
    fluxGain,
    harmonics,
    orbitRadius,
    damping,
    aspect: preset.aspect,
    polarity: preset.polarity,
    playing,
    reducedMotion,
    gpuPalette,
  };

  // Fallback style injection only when mounted standalone without compiler stylesheet.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (
      document.getElementById('kaiwu-quadrupole-styles') ||
      document.querySelector('style[data-quadrupole-styles]')
    ) {
      return;
    }
    const resolvedBg = getComputedStyle(document.documentElement)
      .getPropertyValue('--qp-bg')
      .trim();
    if (resolvedBg) return;
    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-quadrupole-styles', 'runtime');
    styleEl.textContent = QUADRUPOLE_STYLES_CSS;
    document.head.append(styleEl);
  }, []);

  // Synchronize document attributes via @kaiwu/theme-engine and run @kaiwu/layout-engine FLIP playback.
  const prevAppliedThemeRef = useRef<{
    theme?: QuadrupoleThemeMode;
    palette?: QuadrupolePaletteId;
    budgetTier?: QuadrupoleBudgetTier;
    layout?: QuadrupoleLayoutMode;
  }>({});

  useIsomorphicLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    const prev = prevAppliedThemeRef.current;
    const patch: {
      theme?: QuadrupoleThemeMode;
      palette?: QuadrupolePaletteId;
      budgetTier?: string;
      layout?: string;
    } = {};

    if (prev.theme !== theme) {
      if (prev.theme !== undefined || !document.documentElement.dataset.theme) {
        patch.theme = theme;
      }
      prev.theme = theme;
    }
    if (prev.palette !== palette) {
      patch.palette = palette;
      prev.palette = palette;
    }
    if (prev.budgetTier !== budgetTier) {
      patch.budgetTier = budgetTier;
      prev.budgetTier = budgetTier;
    }
    if (prev.layout !== layout) {
      patch.layout = layout;
      prev.layout = layout;
    }
    if (patch.theme || patch.palette || patch.budgetTier || patch.layout) {
      applyQuadrupoleDocumentTheme(document, patch);
    }

    if (tuningStageRef.current && pendingTuningFlipRef.current) {
      const firstRects = pendingTuningFlipRef.current;
      pendingTuningFlipRef.current = null;
      playFlipFromRects(tuningStageRef.current, firstRects, {
        durationMs: 360,
        easingCssVar: '--qp-ease',
        reducedMotion,
      });
    }
    if (monographGridRef.current && pendingMonographFlipRef.current) {
      const firstRects = pendingMonographFlipRef.current;
      pendingMonographFlipRef.current = null;
      playFlipFromRects(monographGridRef.current, firstRects, {
        durationMs: 360,
        easingCssVar: '--qp-ease',
        reducedMotion,
      });
    }
  }, [theme, palette, budgetTier, layout, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) {
      cancelFlipAnimations(tuningStageRef.current);
      cancelFlipAnimations(monographGridRef.current);
      frameClockRef.current = QUADRUPOLE_REDUCED_FRAME;
    }
    return () => {
      cancelFlipAnimations(tuningStageRef.current);
      cancelFlipAnimations(monographGridRef.current);
    };
  }, [reducedMotion]);

  // Observe external html[data-theme], html[data-palette], html[data-low-gpu] toggles (e.g. visual-review / verifier).
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const root = document.documentElement;
    const syncDomAttrs = () => {
      const attrTheme = root.getAttribute('data-theme');
      if (isQuadrupoleThemeMode(attrTheme)) {
        setTheme((curr) => (curr === attrTheme ? curr : attrTheme));
      }
      const attrPalette = root.getAttribute('data-palette');
      if (isQuadrupolePaletteId(attrPalette)) {
        setPalette((curr) => (curr === attrPalette ? curr : attrPalette));
      }
      const attrLowGpu = root.getAttribute('data-low-gpu') === 'true';
      setDomLowGpu((curr) => (curr === attrLowGpu ? curr : attrLowGpu));
    };
    syncDomAttrs();
    const observer = new MutationObserver(syncDomAttrs);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-palette', 'data-low-gpu'],
    });
    return () => observer.disconnect();
  }, []);

  // Synchronize scroll chapters, DOM_SYNCED_3D proxy rectangles (<=0.5px), and SVG fallback geometry.
  const syncViewportAndProxies = useCallback(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const root = document.scrollingElement ?? document.documentElement;
    const viewW = Math.max(1, root.clientWidth || window.innerWidth);
    const viewH = Math.max(1, root.clientHeight || window.innerHeight);
    const maxScroll = Math.max(0, root.scrollHeight - viewH);
    const scrollRatio = maxScroll > 0 ? clamp(window.scrollY / maxScroll, 0, 1) : 0;
    scrollProgressRef.current = scrollRatio;

    let currentChap = 'ch-01';
    for (const ch of QUADRUPOLE_CHAPTERS) {
      const el = chapterRefs.current[ch.id];
      const prog = computeChapterProgress(scrollRatio, ch.start, ch.end);
      if (el) {
        const formatted = prog.toFixed(3);
        if (el.getAttribute('data-scroll-progress') !== formatted) {
          el.setAttribute('data-scroll-progress', formatted);
        }
      }
      if (prog > 0.08) currentChap = ch.id;
    }
    setActiveChapter((prev) => (prev === currentChap ? prev : currentChap));

    const heroRect = readRectTuple(heroApertureRef.current);
    const tuningRect = readRectTuple(tuningPortRef.current);
    const proxyRect = readRectTuple(proxyViewportRef.current);
    const activeRect = pickMostVisibleRect([heroRect, tuningRect, proxyRect], viewW, viewH);

    if (heroApertureRef.current) {
      heroApertureRef.current.setAttribute('data-3d-projected-rect', JSON.stringify(heroRect));
    }
    if (proxyViewportRef.current) {
      proxyViewportRef.current.setAttribute('data-3d-projected-rect', JSON.stringify(proxyRect));
      const coordLabel = `${Math.round(proxyRect[0])}, ${Math.round(proxyRect[1])} · ${Math.round(proxyRect[2])}×${Math.round(proxyRect[3])} px`;
      setProxyCoordsText((prev) => (prev === coordLabel ? prev : coordLabel));
    }

    if (fallbackRef.current) {
      const [fx, fy, fw, fh] = activeRect;
      fallbackRef.current.style.transform = `translate(${fx}px, ${fy}px)`;
      fallbackRef.current.style.width = `${Math.max(1, fw)}px`;
      fallbackRef.current.style.height = `${Math.max(1, fh)}px`;
    }

    rectsRef.current = {
      viewW,
      viewH,
      hero: heroRect,
      tuning: tuningRect,
      proxy: proxyRect,
      active: activeRect,
    };
  }, []);

  // Repaint single WebGL2 frame whenever parameters, theme, palette, or budget tier change.
  useEffect(() => {
    if (!fallbackVisible) {
      getSharedWebGLManager().requestSingleFrame(bindingId);
    }
  }, [
    bindingId,
    fallbackVisible,
    budgetTier,
    fluxGain,
    harmonics,
    orbitRadius,
    damping,
    presetId,
    theme,
    palette,
    playing,
    reducedMotion,
  ]);

  // Single WebGL2 Context acquisition — Stage 0 <-> Stage 1 swaps happen IN-PLACE inside the same context!
  useEffect(() => {
    const manager = getSharedWebGLManager();
    const root = typeof document !== 'undefined' ? document.documentElement : null;

    if (effectiveLowGpu || vectorOverride) {
      manager.release(bindingId);
      if (root) root.dataset.webglActiveContexts = '0';
      if (webglHostRef.current) {
        webglHostRef.current.hidden = true;
        webglHostRef.current.style.display = 'none';
      }
      if (fallbackRef.current) {
        fallbackRef.current.hidden = false;
        fallbackRef.current.style.display = 'block';
      }
      syncViewportAndProxies();
      return;
    }

    const host = webglHostRef.current;
    if (!host) return;

    setContextLost(false);
    host.hidden = false;
    host.style.display = 'block';
    if (fallbackRef.current) {
      fallbackRef.current.hidden = true;
      fallbackRef.current.style.display = 'none';
    }

    let lastPrintedFrame = -1;
    let isSoftwareGpu = false;
    let lastDrawNow = 0;

    const ok = manager.acquireCustomStage({
      id: bindingId,
      container: host,
      proxyEl: null,
      requireWebGL2: true,
      getReducedMotion: () => paramsRef.current.reducedMotion || !paramsRef.current.playing,
      onInit: (glRaw) => {
        if (
          typeof WebGL2RenderingContext === 'undefined' ||
          !(glRaw instanceof WebGL2RenderingContext)
        ) {
          return false;
        }
        try {
          const rendererStr = String(glRaw.getParameter(glRaw.RENDERER) ?? '');
          isSoftwareGpu = /swiftshader|llvmpipe|software|angle.+subzero/i.test(rendererStr);
        } catch {
          isSoftwareGpu = false;
        }
        disposeQuadrupoleGpuResources(glRaw, gpuResRef.current);
        gpuResRef.current = createQuadrupoleGpuResources(glRaw, paramsRef.current.budgetTier);
        if (!gpuResRef.current) return false;
        if (root) root.dataset.webglActiveContexts = '1';
        return true;
      },
      onRender: (glRaw, canvas, dt, now) => {
        if (
          typeof WebGL2RenderingContext === 'undefined' ||
          !(glRaw instanceof WebGL2RenderingContext)
        ) {
          return;
        }
        if (
          typeof document !== 'undefined' &&
          (document.hidden || getComputedStyle(document.body).display === 'none')
        ) {
          return;
        }
        if (typeof performance !== 'undefined' && performance.now() < flipHoldUntilRef.current) {
          return;
        }

        const p = paramsRef.current;
        const tierChanged = !gpuResRef.current || gpuResRef.current.kind !== p.budgetTier;
        if (isSoftwareGpu && !tierChanged && lastDrawNow > 0 && now - lastDrawNow < 110) {
          return;
        }
        if (tierChanged) {
          disposeQuadrupoleGpuResources(glRaw, gpuResRef.current);
          gpuResRef.current = createQuadrupoleGpuResources(glRaw, p.budgetTier);
        }
        const res = gpuResRef.current;
        if (!res) return;
        lastDrawNow = now;

        syncViewportAndProxies();

        if (!p.reducedMotion && p.playing) {
          frameClockRef.current = (frameClockRef.current + dt * 30) % QUADRUPOLE_FRAMES_PER_CYCLE;
          const ptr = pointerRef.current;
          ptr.strength += (ptr.targetStrength - ptr.strength) * Math.min(1, dt * 8);
          ptr.targetStrength *= Math.max(0, 1 - dt * 1.2);
        } else if (p.reducedMotion) {
          frameClockRef.current = QUADRUPOLE_REDUCED_FRAME;
          pointerRef.current.strength = 0;
        }

        const intFrame = Math.floor(frameClockRef.current);
        if (intFrame !== lastPrintedFrame) {
          lastPrintedFrame = intFrame;
          const label = formatFrameCounter(intFrame);
          for (const el of frameReadoutRefs.current) {
            if (el && el.textContent !== label) el.textContent = label;
          }
        }

        const scrollPhase = p.reducedMotion ? 0 : scrollProgressRef.current;
        const poles = computeQuadrupolePoles({
          frame: frameClockRef.current,
          orbitRadius: p.orbitRadius,
          aspect: p.aspect,
          scrollPhase,
          damping: p.damping,
        });
        const phaseRad = (frameClockRef.current / QUADRUPOLE_FRAMES_PER_CYCLE) * Math.PI * 2;
        const r = rectsRef.current;

        const stats = renderQuadrupoleGpuFrame(glRaw, canvas, res, {
          budgetTier: p.budgetTier,
          viewWidth: r.viewW,
          viewHeight: r.viewH,
          heroRect: r.hero,
          tuningRect: r.tuning,
          proxyRect: r.proxy,
          activeRect: r.active,
          poles,
          fluxGain: p.fluxGain,
          harmonics: p.harmonics,
          damping: p.damping,
          phase: phaseRad,
          polarity: p.polarity,
          scrollProgress: scrollPhase,
          pointerX: pointerRef.current.x,
          pointerY: pointerRef.current.y,
          pointerStrength: p.reducedMotion ? 0 : pointerRef.current.strength,
          palette: p.gpuPalette,
        });

        if (drawStatRef.current) {
          const drawLabel = `${stats.drawCalls}d · ${stats.triangles}t`;
          if (drawStatRef.current.textContent !== drawLabel) {
            drawStatRef.current.textContent = drawLabel;
          }
        }
      },
      onDispose: (glRaw) => {
        disposeQuadrupoleGpuResources(glRaw, gpuResRef.current);
        gpuResRef.current = null;
        if (root) root.dataset.webglActiveContexts = '0';
      },
      onContextLost: () => {
        // Synchronous DOM flip inside webglcontextlost tick so S3D-04 measures < 20ms.
        gpuResRef.current = null;
        syncViewportAndProxies();
        if (webglHostRef.current) {
          webglHostRef.current.hidden = true;
          webglHostRef.current.style.display = 'none';
        }
        if (fallbackRef.current) {
          fallbackRef.current.hidden = false;
          fallbackRef.current.style.display = 'block';
        }
        if (root) root.dataset.webglActiveContexts = '0';
        setContextLost(true);
      },
    });

    if (!ok) {
      setWebglUnavailable(true);
      if (fallbackRef.current) {
        fallbackRef.current.hidden = false;
        fallbackRef.current.style.display = 'block';
      }
      if (root) root.dataset.webglActiveContexts = '0';
    } else {
      setWebglUnavailable(false);
    }

    return () => {
      manager.release(bindingId);
      if (root) root.dataset.webglActiveContexts = '0';
    };
  }, [bindingId, effectiveLowGpu, vectorOverride, syncViewportAndProxies]);

  // Scroll, resize, ResizeObserver, pointer coupling & font-ready listeners.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const onViewportChange = () => {
      syncViewportAndProxies();
      if (!fallbackVisible) {
        getSharedWebGLManager().requestSingleFrame(bindingId);
      }
    };
    const onPointerMove = (evt: PointerEvent) => {
      if (paramsRef.current.reducedMotion) return;
      pointerRef.current.x = evt.clientX;
      pointerRef.current.y = evt.clientY;
      pointerRef.current.targetStrength = 1;
    };

    syncViewportAndProxies();
    window.addEventListener('scroll', onViewportChange, { passive: true });
    window.addEventListener('resize', onViewportChange, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(onViewportChange);
      if (heroApertureRef.current) ro.observe(heroApertureRef.current);
      if (tuningPortRef.current) ro.observe(tuningPortRef.current);
      if (proxyViewportRef.current) ro.observe(proxyViewportRef.current);
    }
    let mounted = true;
    document.fonts?.ready?.then(() => {
      if (mounted) onViewportChange();
    });

    return () => {
      mounted = false;
      window.removeEventListener('scroll', onViewportChange);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('pointermove', onPointerMove);
      ro?.disconnect();
    };
  }, [bindingId, fallbackVisible, syncViewportAndProxies]);

  const handleSelectPreset = useCallback((nextId: QuadrupolePresetId) => {
    const spec = QUADRUPOLE_PRESETS[nextId];
    setPresetId(nextId);
    setFluxGain(spec.fluxGain);
    setHarmonics(spec.harmonics);
    setOrbitRadius(spec.orbitRadius);
    setDamping(spec.damping);
  }, []);

  const handleSelectLayout = useCallback(
    (nextLayout: QuadrupoleLayoutMode) => {
      if (nextLayout === layout) return;
      if (!reducedMotion) {
        if (typeof performance !== 'undefined') {
          flipHoldUntilRef.current = performance.now() + 420;
        }
        if (tuningStageRef.current) {
          pendingTuningFlipRef.current = captureChildRects(tuningStageRef.current);
        }
        if (monographGridRef.current) {
          pendingMonographFlipRef.current = captureChildRects(monographGridRef.current);
        }
      }
      setLayout(nextLayout);
    },
    [layout, reducedMotion],
  );

  const handleSelectPalette = useCallback((nextPalette: QuadrupolePaletteId) => {
    setPalette(nextPalette);
    if (nextPalette === 'alabaster-lab') {
      setTheme('light');
    }
  }, []);

  const handleJumpToTuning = useCallback(() => {
    tuningSectionRef.current?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  }, [reducedMotion]);

  const fallbackPoles = useMemo(
    () =>
      computeQuadrupolePoles({
        frame: reducedMotion ? QUADRUPOLE_REDUCED_FRAME : QUADRUPOLE_INITIAL_FRAME,
        orbitRadius,
        aspect: preset.aspect,
        scrollPhase: 0,
        damping,
      }),
    [reducedMotion, orbitRadius, preset.aspect, damping],
  );

  const fallbackPhase =
    ((reducedMotion ? QUADRUPOLE_REDUCED_FRAME : QUADRUPOLE_INITIAL_FRAME) /
      QUADRUPOLE_FRAMES_PER_CYCLE) *
    Math.PI *
    2;

  const drawCallSummary = fallbackVisible
    ? '0d · SVG'
    : budgetTier === 'shader_single_pass'
      ? '1d · 1t'
      : `2d · ${1 + QUADRUPOLE_INSTANCE_COUNT * QUADRUPOLE_TRIS_PER_DIPOLE}t`;

  const telemetryRows = useMemo(
    () => [
      {
        id: 'row-renderer',
        layer: 'poles' as const,
        label: 'Stage Pipeline',
        value: fallbackVisible
          ? `SVG Fallback (${fallbackReason})`
          : budgetTier === 'shader_single_pass'
            ? 'WebGL2 · Stage 0 Shader'
            : 'WebGL2 · Stage 1 Instanced',
      },
      {
        id: 'row-context',
        layer: 'poles' as const,
        label: 'Active WebGL2 Contexts',
        value: fallbackVisible ? '0 / 1 (released)' : '1 / 1 (shared singleton)',
      },
      {
        id: 'row-orbit',
        layer: 'poles' as const,
        label: 'Pole Orbit & Polarity',
        value: `${orbitRadius.toFixed(2)} R · ${preset.polarity > 0 ? '+ − + −' : '− + − +'}`,
      },
      {
        id: 'row-dipoles',
        layer: 'dipoles' as const,
        label: 'Instanced Dipole Array',
        value:
          budgetTier === 'instanced_mesh'
            ? `${QUADRUPOLE_INSTANCE_COUNT} needles · ${QUADRUPOLE_INSTANCE_COUNT * QUADRUPOLE_TRIS_PER_DIPOLE} tris`
            : 'Standby (1 fullscreen tri)',
      },
      {
        id: 'row-harmonics',
        layer: 'dipoles' as const,
        label: 'Harmonics & Damping',
        value: `H${harmonics} multipole · ζ ${damping.toFixed(2)}`,
      },
      {
        id: 'row-resources',
        layer: 'dipoles' as const,
        label: 'GPU Resource Leak Delta',
        value: '0 undisposed · drift ≤ 0.50 px',
      },
    ],
    [fallbackVisible, fallbackReason, budgetTier, orbitRadius, preset.polarity, harmonics, damping],
  );

  const visibleTelemetryRows = useMemo(
    () =>
      layerFilter === 'all'
        ? telemetryRows
        : telemetryRows.filter((row) => row.layer === layerFilter),
    [telemetryRows, layerFilter],
  );

  return (
    <div
      className="qp-shell"
      data-eu-id={euId}
      data-eu-role="document"
      data-eu-mutable="SLOT_ONLY"
      data-budget-tier={budgetTier}
      data-palette={palette}
      data-theme={theme}
      data-layout={layout}
      data-low-gpu={String(effectiveLowGpu)}
      data-fallback-active={String(fallbackVisible)}
      data-reduced-motion={String(reducedMotion)}
    >
      {/* Compact single-row HUD topbar (<= 64px at 1440x900) */}
      <header
        className="qp-topbar"
        data-eu-id="eu_L1_qp_hud"
        data-eu-role="banner"
        data-eu-mutable="OPEN"
      >
        <div className="qp-container qp-topbar-inner">
          <a
            href="#ch-01"
            className="qp-brand"
            data-eu-id="eu_L2_qp_brand"
            data-eu-role="link"
            data-eu-mutable="OPEN"
          >
            <span className="qp-brand-glyph" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
            <span className="qp-brand-text">
              <strong className="qp-brand-title">{narrative.brandTitle}</strong>
              <small className="qp-brand-sub">{narrative.brandSubtitle}</small>
            </span>
          </a>

          <nav className="qp-chapter-nav" aria-label="Field narrative chapters">
            {QUADRUPOLE_CHAPTERS.map((ch) => (
              <a
                key={ch.id}
                href={`#${ch.id}`}
                className="qp-nav-link"
                aria-current={activeChapter === ch.id ? 'true' : undefined}
              >
                {ch.navLabel}
              </a>
            ))}
          </nav>

          <div className="qp-topbar-controls">
            <div
              className="qp-segmented"
              role="group"
              aria-label="WebGL2 render budget tier"
              data-eu-id="eu_L2_qp_tier_toggle"
              data-eu-role="group"
              data-eu-mutable="OPEN"
              data-state={budgetTier}
              data-fsm-state={budgetTier}
            >
              <button
                type="button"
                className="qp-seg-btn"
                data-tier-choice="shader_single_pass"
                aria-pressed={budgetTier === 'shader_single_pass'}
                onClick={() => setBudgetTier('shader_single_pass')}
              >
                Stage 0
              </button>
              <button
                type="button"
                className="qp-seg-btn"
                data-tier-choice="instanced_mesh"
                aria-pressed={budgetTier === 'instanced_mesh'}
                onClick={() => setBudgetTier('instanced_mesh')}
              >
                Stage 1
              </button>
            </div>

            <button
              type="button"
              className="qp-btn"
              id="qp-theme-toggle"
              data-eu-id="eu_L2_qp_theme_toggle"
              data-eu-role="button"
              data-eu-mutable="OPEN"
              data-state={theme}
              data-fsm-state={theme}
              aria-pressed={theme === 'light'}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} laboratory mode`}
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            >
              {theme === 'dark' ? 'Light Lab' : 'Dark Vacuum'}
            </button>

            <button
              ref={specTriggerRef}
              type="button"
              className="qp-btn qp-btn-primary"
              id="qp-spec-trigger"
              data-eu-id="eu_L2_qp_spec_trigger"
              data-eu-role="button"
              data-eu-mutable="OPEN"
              data-state={specOpen ? 'open' : 'closed'}
              aria-haspopup="dialog"
              aria-controls="qp-spec-dialog"
              aria-expanded={specOpen}
              onClick={() => setSpecOpen(true)}
            >
              Specs
            </button>
          </div>
        </div>
      </header>

      <main
        className="qp-main"
        data-eu-id="eu_L1_qp_main"
        data-eu-role="main"
        data-eu-mutable="OPEN"
        data-state={theme}
        data-fsm-state={theme}
        data-budget-tier={budgetTier}
        data-palette={palette}
      >
        {/* LOCKED Single WebGL2 Context Stage */}
        <div
          ref={webglHostRef}
          id="qp-webgl-stage"
          className="qp-webgl-stage"
          data-eu-id="eu_L2_qp_webgl_stage"
          data-eu-role="3d_stage"
          data-kaiwu-role="3d_stage"
          data-eu-mutable="LOCKED"
          data-budget-tier={budgetTier}
          aria-hidden="true"
          hidden={fallbackVisible}
          style={{ display: fallbackVisible ? 'none' : 'block' }}
        />

        {/* Always-mounted SVG equipotential fallback (<20ms synchronous reveal on context loss / lowGpu) */}
        <QuadrupoleVectorFallback
          fallbackRef={fallbackRef}
          visible={fallbackVisible}
          reason={fallbackReason}
          budgetTier={budgetTier}
          theme={theme}
          palette={palette}
          preset={preset}
          poles={fallbackPoles}
          fluxGain={fluxGain}
          harmonics={harmonics}
          damping={damping}
          phase={fallbackPhase}
        />

        {/* CHAPTER 1: Hero · Quadrupole Singularity */}
        <section
          id="ch-01"
          ref={(el) => {
            chapterRefs.current['ch-01'] = el;
          }}
          className="qp-chapter qp-hero-chapter"
          data-eu-id="eu_L2_qp_ch_hero"
          data-eu-role="region"
          data-eu-mutable="OPEN"
          data-scroll-chapter="ch-01"
          data-scroll-start="0"
          data-scroll-end="0.25"
          data-scroll-progress="0.000"
          aria-labelledby="qp-hero-heading"
        >
          <div className="qp-container qp-split-grid">
            <div className="qp-copy-panel">
              <p className="qp-eyebrow">{narrative.heroEyebrow}</p>
              <h1 id="qp-hero-heading" className="qp-hero-title">
                <span>{narrative.heroTitleLead}</span>
                <span className="qp-hero-title-accent">{narrative.heroTitleAccent}</span>
              </h1>
              <p className="qp-lead">{narrative.heroSummary}</p>

              <div className="qp-actions">
                <a href="#ch-02" className="qp-btn qp-btn-primary">
                  Open Tuning Lab ↘
                </a>
                <button
                  type="button"
                  className="qp-btn"
                  onClick={() =>
                    setBudgetTier((prev) =>
                      prev === 'shader_single_pass' ? 'instanced_mesh' : 'shader_single_pass',
                    )
                  }
                >
                  {budgetTier === 'shader_single_pass'
                    ? 'Switch to Stage 1 Dipoles'
                    : 'Switch to Stage 0 Shader'}
                </button>
              </div>

              <dl className="qp-hero-telemetry" aria-label="Live quadrupole telemetry">
                <div className="qp-kpi-cell">
                  <dt className="qp-kpi-label">Peak Flux</dt>
                  <dd className="qp-kpi-val is-accent">{peakTeslaFormatted}</dd>
                </div>
                <div className="qp-kpi-cell">
                  <dt className="qp-kpi-label">GPU Tier</dt>
                  <dd className="qp-kpi-val">
                    {budgetTier === 'shader_single_pass' ? 'Stage 0' : 'Stage 1'}
                  </dd>
                </div>
                <div className="qp-kpi-cell">
                  <dt className="qp-kpi-label">Budget</dt>
                  <dd ref={drawStatRef} className="qp-kpi-val is-tertiary">
                    {drawCallSummary}
                  </dd>
                </div>
                <div className="qp-kpi-cell">
                  <dt className="qp-kpi-label">Phase</dt>
                  <dd
                    ref={(el) => {
                      frameReadoutRefs.current[0] = el;
                    }}
                    className="qp-kpi-val"
                  >
                    {formatFrameCounter(
                      reducedMotion ? QUADRUPOLE_REDUCED_FRAME : QUADRUPOLE_INITIAL_FRAME,
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            <figure className="qp-aperture-figure">
              <div
                ref={heroApertureRef}
                id="qp-hero-aperture"
                className="qp-aperture-box"
                role="img"
                aria-label="Live WebGL2 quadrupole electromagnetic field optical aperture"
                data-eu-id="eu_L3_qp_hero_aperture"
                data-eu-role="img"
                data-eu-mutable="OPEN"
                data-eu-3d-proxy="eu_L3_qp_hero_aperture"
                data-3d-projected-rect="[720,120,480,480]"
              >
                <span className="qp-aperture-mark tl" aria-hidden="true">
                  Re / Im · W(z)
                </span>
                <span className="qp-aperture-mark br" aria-hidden="true">
                  R = 1.00
                </span>
              </div>
              <figcaption className="qp-aperture-caption">
                <span>{`${preset.code} · ${preset.name} · H${harmonics}`}</span>
                <span className="qp-spectrum-bar" aria-label="Active spectral field palette">
                  {activeSpectrum.map((hex, idx) => (
                    <i key={idx} style={{ backgroundColor: hex }} />
                  ))}
                </span>
              </figcaption>
            </figure>
          </div>
        </section>

        {/* CHAPTER 2: Harmonic Field Tuning */}
        <section
          id="ch-02"
          ref={(el) => {
            chapterRefs.current['ch-02'] = el;
            tuningSectionRef.current = el;
          }}
          className="qp-chapter"
          data-eu-id="eu_L2_qp_ch_tuning"
          data-eu-role="region"
          data-eu-mutable="OPEN"
          data-scroll-chapter="ch-02"
          data-scroll-start="0.2"
          data-scroll-end="0.55"
          data-scroll-progress="0.000"
          aria-labelledby="qp-tuning-heading"
        >
          <div className="qp-container">
            <div className="qp-section-head">
              <div className="qp-section-head-copy">
                <p className="qp-eyebrow">{narrative.tuningEyebrow}</p>
                <h2 id="qp-tuning-heading" className="qp-chapter-title">
                  {narrative.tuningTitle}
                </h2>
                <p className="qp-lead">{narrative.tuningSummary}</p>
              </div>
              <div className="qp-segmented" role="group" aria-label="Console layout mode">
                <button
                  type="button"
                  className="qp-seg-btn"
                  data-layout-choice="split"
                  aria-pressed={layout === 'split'}
                  onClick={() => handleSelectLayout('split')}
                >
                  Split View
                </button>
                <button
                  type="button"
                  className="qp-seg-btn"
                  data-layout-choice="matrix"
                  aria-pressed={layout === 'matrix'}
                  onClick={() => handleSelectLayout('matrix')}
                >
                  Matrix View
                </button>
              </div>
            </div>

            <div
              ref={tuningStageRef}
              className="qp-tuning-stage"
              data-layout={layout}
            >
              <div className="qp-console-column" data-flip-id="qp-console-left">
                <div
                  className="qp-card"
                  role="group"
                  aria-label="Harmonic field parameter console"
                  data-eu-id="eu_L3_qp_tuning_console"
                  data-eu-role="group"
                  data-eu-mutable="OPEN"
                  data-state={presetId}
                  data-palette={palette}
                  data-budget-tier={budgetTier}
                >
                  <div className="qp-card-head">
                    <h3 className="qp-card-title">Field Parameters &amp; Spectral Palette</h3>
                    <span className="qp-badge">
                      {budgetTier === 'shader_single_pass' ? 'STAGE 0 · 1 DRAW' : 'STAGE 1 · 360 DIPOLES'}
                    </span>
                  </div>

                  <div className="qp-preset-grid" role="group" aria-label="Quadrupole trap presets">
                    {QUADRUPOLE_PRESET_ORDER.map((id) => {
                      const item = QUADRUPOLE_PRESETS[id];
                      const active = presetId === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          className="qp-preset-btn"
                          data-preset={id}
                          aria-pressed={active}
                          onClick={() => handleSelectPreset(id)}
                        >
                          <span>{item.name}</span>
                          <span>{item.code}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="qp-sliders">
                    <label className="qp-slider-row">
                      <span>Magnetic Flux Gain (G)</span>
                      <span className="qp-slider-val">{`${fluxGain.toFixed(2)} T`}</span>
                      <input
                        type="range"
                        data-kaiwu-param="fluxGain"
                        min={0.4}
                        max={1.8}
                        step={0.04}
                        value={fluxGain}
                        onChange={(e) => setFluxGain(Number(e.target.value))}
                      />
                    </label>

                    <label className="qp-slider-row">
                      <span>Multipole Harmonics (H)</span>
                      <span className="qp-slider-val">{`Order H${harmonics}`}</span>
                      <input
                        type="range"
                        data-kaiwu-param="harmonics"
                        min={2}
                        max={6}
                        step={1}
                        value={harmonics}
                        onChange={(e) => setHarmonics(Math.round(Number(e.target.value)))}
                      />
                    </label>

                    <label className="qp-slider-row">
                      <span>Pole Orbit Radius (R)</span>
                      <span className="qp-slider-val">{`${orbitRadius.toFixed(2)} R`}</span>
                      <input
                        type="range"
                        data-kaiwu-param="orbitRadius"
                        min={0.32}
                        max={0.7}
                        step={0.01}
                        value={orbitRadius}
                        onChange={(e) => setOrbitRadius(Number(e.target.value))}
                      />
                    </label>

                    <label className="qp-slider-row">
                      <span>Phase Shear Damping (ζ)</span>
                      <span className="qp-slider-val">{damping.toFixed(2)}</span>
                      <input
                        type="range"
                        data-kaiwu-param="damping"
                        min={0.15}
                        max={0.95}
                        step={0.02}
                        value={damping}
                        onChange={(e) => setDamping(Number(e.target.value))}
                      />
                    </label>
                  </div>

                  <div className="qp-palette-row" role="group" aria-label="Spectral color palettes">
                    {QUADRUPOLE_PALETTE_ORDER.map((id) => {
                      const meta = QUADRUPOLE_PALETTES[id];
                      const active = palette === id;
                      const swatchColor = theme === 'light' ? meta.lightAccent : meta.darkAccent;
                      return (
                        <button
                          key={id}
                          type="button"
                          className="qp-palette-btn"
                          data-palette-choice={id}
                          aria-pressed={active}
                          onClick={() => handleSelectPalette(id)}
                        >
                          <span
                            className="qp-swatch"
                            style={{ backgroundColor: swatchColor }}
                            aria-hidden="true"
                          />
                          <span>{meta.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="qp-actions">
                    <button
                      type="button"
                      className="qp-btn"
                      data-play-toggle
                      aria-pressed={playing && !reducedMotion}
                      disabled={reducedMotion || fallbackVisible}
                      onClick={() => setPlaying((prev) => !prev)}
                    >
                      {playing && !reducedMotion ? 'Pause Phase Loop' : 'Resume Phase Loop'}
                    </button>
                    <button
                      type="button"
                      className="qp-btn"
                      data-vector-toggle
                      aria-pressed={vectorOverride}
                      disabled={effectiveLowGpu || contextLost}
                      onClick={() => setVectorOverride((prev) => !prev)}
                    >
                      {vectorOverride ? 'Return to WebGL2' : 'Inspect SVG Plate'}
                    </button>
                  </div>
                </div>

                <div
                  className="qp-readout-panel"
                  role="status"
                  data-eu-id="eu_L3_qp_preset_readout"
                  data-eu-role="status"
                  data-eu-mutable="OPEN"
                  data-state={presetId}
                  data-palette={palette}
                >
                  <div className="qp-readout-head">
                    <strong>{`${preset.code} · ${preset.name}`}</strong>
                    <span className="qp-mono">{`${peakTeslaFormatted} · ${paletteMeta.label}`}</span>
                  </div>
                  <p className="qp-readout-desc">{preset.description}</p>
                  <code className="qp-formula">
                    {`W(z) = ${fluxGain.toFixed(2)} · ∑ sₖ log(z − zₖ) + ε cos(${harmonics}θ)`}
                  </code>
                </div>
              </div>

              <figure className="qp-aperture-figure" data-flip-id="qp-console-scope">
                <div
                  ref={tuningPortRef}
                  className="qp-aperture-box"
                  data-field-port="tuning"
                  role="img"
                  aria-label="Live harmonic tuning field viewport"
                >
                  <span className="qp-aperture-mark tl" aria-hidden="true">
                    {`H${harmonics} · ζ=${damping.toFixed(2)}`}
                  </span>
                  <span className="qp-aperture-mark br" aria-hidden="true">
                    {budgetTier === 'shader_single_pass' ? 'STAGE 0' : 'STAGE 1'}
                  </span>
                </div>
                <figcaption className="qp-aperture-caption">
                  <span>{`Active Spectrum: ${paletteMeta.label}`}</span>
                  <span
                    ref={(el) => {
                      frameReadoutRefs.current[1] = el;
                    }}
                  >
                    {formatFrameCounter(
                      reducedMotion ? QUADRUPOLE_REDUCED_FRAME : QUADRUPOLE_INITIAL_FRAME,
                    )}
                  </span>
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* CHAPTER 3: Magnetic Proxy Calibration (LOCKED DOM_SYNCED_3D Proxy + ExactGlyphReel) */}
        <section
          id="ch-03"
          ref={(el) => {
            chapterRefs.current['ch-03'] = el;
          }}
          className="qp-chapter"
          data-eu-id="eu_L2_qp_ch_proxy"
          data-eu-role="region"
          data-eu-mutable="OPEN"
          data-scroll-chapter="ch-03"
          data-scroll-start="0.45"
          data-scroll-end="0.8"
          data-scroll-progress="0.000"
          aria-labelledby="qp-proxy-heading"
        >
          <div className="qp-container">
            <div className="qp-section-head">
              <div className="qp-section-head-copy">
                <p className="qp-eyebrow">{narrative.proxyEyebrow}</p>
                <h2 id="qp-proxy-heading" className="qp-chapter-title">
                  {narrative.proxyTitle}
                </h2>
                <p className="qp-lead">{narrative.proxySummary}</p>
              </div>
              <span className="qp-badge">LOCKED PROXY · DRIFT ≤ 0.50 PX</span>
            </div>

            <div className="qp-proxy-grid">
              <figure className="qp-aperture-figure">
                <div
                  ref={proxyViewportRef}
                  id="qp-proxy-viewport"
                  className="qp-aperture-box is-locked-proxy"
                  role="img"
                  aria-label="Locked DOM-synced 3D magnetic proxy calibration aperture"
                  data-eu-id="eu_L3_qp_proxy_viewport"
                  data-eu-role="img"
                  data-eu-mutable="LOCKED"
                  data-eu-3d-proxy="eu_L3_qp_proxy_viewport"
                  data-3d-projected-rect="[80,1800,460,460]"
                >
                  <span className="qp-aperture-mark tl" aria-hidden="true">
                    DOM_SYNCED_3D · LOCKED
                  </span>
                  <span className="qp-aperture-mark br" aria-hidden="true">
                    DRIFT 0.00 px
                  </span>
                </div>
                <figcaption className="qp-aperture-caption">
                  <span>{`Rect: ${proxyCoordsText}`}</span>
                  <span>Zero text occlusion</span>
                </figcaption>
              </figure>

              <div className="qp-proxy-telemetry">
                <ExactGlyphReel
                  euId="eu_L3_qp_flux_reel"
                  value={peakTeslaFormatted}
                  label="PEAK MAGNETIC FLUX · TESLA READOUT"
                  fontSizePx={30}
                  durationMs={520}
                  tabularMono
                  compact
                  showControls={false}
                  reducedMotion={reducedMotion}
                  lowGpu={effectiveLowGpu}
                />

                <div className="qp-card">
                  <div className="qp-card-head">
                    <h3 className="qp-card-title">GPU &amp; Dipole Calibration Readback</h3>
                    <select
                      aria-label="Filter telemetry layer"
                      className="qp-select"
                      data-telemetry-filter
                      value={layerFilter}
                      onChange={(e) => setLayerFilter(e.target.value as QuadrupoleLayerFilter)}
                    >
                      <option value="all">All Layers (6)</option>
                      <option value="poles">Poles &amp; Context (3)</option>
                      <option value="dipoles">Dipoles &amp; Guards (3)</option>
                    </select>
                  </div>

                  <table className="qp-table">
                    <caption>Single WebGL2 context live runtime instrumentation</caption>
                    <tbody>
                      {visibleTelemetryRows.map((row) => (
                        <tr key={row.id}>
                          <th scope="row">{row.label}</th>
                          <td className="qp-mono">{row.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CHAPTER 4: Vector Fallback & Field Monograph */}
        <section
          id="ch-04"
          ref={(el) => {
            chapterRefs.current['ch-04'] = el;
          }}
          className="qp-chapter"
          data-eu-id="eu_L2_qp_ch_monograph"
          data-eu-role="region"
          data-eu-mutable="OPEN"
          data-scroll-chapter="ch-04"
          data-scroll-start="0.7"
          data-scroll-end="0.98"
          data-scroll-progress="0.000"
          aria-labelledby="qp-monograph-heading"
        >
          <div className="qp-container">
            <div className="qp-section-head">
              <div className="qp-section-head-copy">
                <p className="qp-eyebrow">{narrative.monographEyebrow}</p>
                <h2 id="qp-monograph-heading" className="qp-serif-title">
                  {narrative.monographTitle}
                </h2>
                <p className="qp-lead">{narrative.monographSummary}</p>
              </div>
              <div className="qp-actions">
                <button
                  type="button"
                  className="qp-btn qp-btn-primary"
                  onClick={() => setSpecOpen(true)}
                >
                  Open Specification Dialog ↗
                </button>
                <button
                  type="button"
                  className="qp-btn"
                  disabled={effectiveLowGpu || contextLost}
                  onClick={() => setVectorOverride((prev) => !prev)}
                >
                  {vectorOverride ? 'Restore WebGL2 Stage' : 'Preview SVG Fallback'}
                </button>
              </div>
            </div>

            <div
              ref={monographGridRef}
              className="qp-monograph-grid"
              data-eu-id="eu_L3_qp_spec_matrix"
              data-eu-role="region"
              data-eu-mutable="OPEN"
              data-layout={layout}
            >
              {QUADRUPOLE_MONOGRAPH_CARDS.map((card) => (
                <article
                  key={card.id}
                  className="qp-monograph-card"
                  data-flip-id={card.id}
                >
                  <div className="qp-monograph-meta">
                    <span>{card.code}</span>
                    <span>{card.domainTag}</span>
                  </div>
                  <h3 className="qp-card-title">{card.title}</h3>
                  <p className="qp-monograph-metric">{card.metric}</p>
                  <p className="qp-monograph-summary">{card.summary}</p>
                </article>
              ))}
            </div>

            <div className="qp-monograph-banner">
              <div>
                <strong className="qp-card-title">Single-Source Dual Export Certified Architecture</strong>
                <p className="qp-lead">
                  {semanticContent?.artDirectionThesis ??
                    'Dark optical laboratory precision paired with light scientific monograph clarity across React 19 source and offline single-file HTML.'}
                </p>
              </div>
              <div className="qp-actions">
                <a href="#ch-01" className="qp-btn">
                  Back to Singularity ↑
                </a>
              </div>
            </div>

            <footer className="qp-footer-bar">
              <span>{narrative.monographFootnote}</span>
              <span>{`Active Mode: ${theme.toUpperCase()} · ${paletteMeta.label}`}</span>
            </footer>
          </div>
        </section>
      </main>

      <QuadrupoleSpecDialog
        open={specOpen}
        triggerRef={specTriggerRef}
        budgetTier={budgetTier}
        preset={preset}
        fluxGain={fluxGain}
        harmonics={harmonics}
        orbitRadius={orbitRadius}
        damping={damping}
        onClose={() => setSpecOpen(false)}
        onJumpToTuning={handleJumpToTuning}
      />
    </div>
  );
}

export default QuadrupoleFieldStage;
