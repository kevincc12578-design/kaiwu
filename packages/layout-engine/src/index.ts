export type ContainerBreakpoint = 'compact' | 'medium' | 'wide';

export interface BreakpointThresholds {
  readonly compactMaxPx?: number;
  readonly mediumMaxPx?: number;
}

export interface LayoutPresetOption<TId extends string = string> {
  readonly id: TId;
  readonly label: string;
  readonly description: string;
}

export interface SpringConfig {
  readonly stiffness?: number;
  readonly damping?: number;
  readonly mass?: number;
  readonly velocity?: number;
  readonly precision?: number;
}

export interface SpringState {
  readonly position: number;
  readonly velocity: number;
  readonly atRest: boolean;
}

export type SpringPresetName = 'snappy' | 'tactile' | 'smooth' | 'bouncy' | 'gentle';

export const SPRING_PRESETS: Readonly<Record<SpringPresetName, Required<Pick<SpringConfig, 'stiffness' | 'damping' | 'mass'>>>> = {
  snappy: { stiffness: 460, damping: 34, mass: 1 },
  tactile: { stiffness: 360, damping: 28, mass: 1 },
  smooth: { stiffness: 260, damping: 28, mass: 1 },
  bouncy: { stiffness: 340, damping: 20, mass: 1 },
  gentle: { stiffness: 200, damping: 26, mass: 1 },
};

export interface SpringLinearCurve {
  readonly durationMs: number;
  readonly easing: string;
  readonly fallbackEasing: string;
}

export interface SpringDriver {
  setTarget(nextTarget: number): void;
  snap(value: number): void;
  getState(): SpringState;
  stop(): void;
}

export interface FlipPlaybackOptions {
  readonly durationMs?: number;
  readonly easing?: string;
  readonly easingCssVar?: `--${string}`;
  readonly fallbackEasing?: string;
  readonly spring?: SpringConfig | SpringPresetName;
  readonly counterScaleSelector?: string;
  readonly reducedMotion: boolean;
  readonly keyAttribute?: string;
  readonly thresholdPx?: number;
  readonly scaleEpsilon?: number;
}

const DEFAULT_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const activeAnimationsByContainer = new WeakMap<HTMLElement, Animation[]>();

function normalizeSpring(config?: SpringConfig | SpringPresetName): Required<SpringConfig> {
  const base: SpringConfig | undefined = typeof config === 'string' ? SPRING_PRESETS[config] : config;
  return {
    stiffness: Math.max(40, Math.min(1200, base?.stiffness ?? SPRING_PRESETS.tactile.stiffness)),
    damping: Math.max(4, Math.min(140, base?.damping ?? SPRING_PRESETS.tactile.damping)),
    mass: Math.max(0.1, Math.min(10, base?.mass ?? SPRING_PRESETS.tactile.mass)),
    velocity: Number.isFinite(base?.velocity) ? (base?.velocity ?? 0) : 0,
    precision: Math.max(1e-4, Math.min(0.1, base?.precision ?? 0.002)),
  };
}

/**
 * Closed-form damped harmonic oscillator step with full velocity preservation.
 * Handles underdamped, critically damped, and overdamped regimes without RK instability.
 */
export function stepSpring(
  state: Pick<SpringState, 'position' | 'velocity'>,
  target: number,
  dtSeconds: number,
  config?: SpringConfig | SpringPresetName,
): SpringState {
  const { stiffness, damping, mass, precision } = normalizeSpring(config);
  const dt = Math.max(0, Math.min(0.064, dtSeconds));
  const x0 = state.position - target;
  const v0 = state.velocity;

  if (dt === 0) {
    const atRest = Math.abs(x0) <= precision && Math.abs(v0) <= precision;
    return { position: atRest ? target : state.position, velocity: atRest ? 0 : v0, atRest };
  }

  const omega0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));

  let displacement: number;
  let velocity: number;

  if (zeta < 1 - 1e-6) {
    const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
    const decay = Math.exp(-zeta * omega0 * dt);
    const cos = Math.cos(omegaD * dt);
    const sin = Math.sin(omegaD * dt);
    const coeff = (v0 + zeta * omega0 * x0) / omegaD;
    displacement = decay * (x0 * cos + coeff * sin);
    velocity = decay * (
      -zeta * omega0 * (x0 * cos + coeff * sin) +
      omegaD * (-x0 * sin + coeff * cos)
    );
  } else if (Math.abs(zeta - 1) <= 1e-6) {
    const decay = Math.exp(-omega0 * dt);
    const coeff = v0 + omega0 * x0;
    displacement = decay * (x0 + coeff * dt);
    velocity = decay * (coeff - omega0 * (x0 + coeff * dt));
  } else {
    const root = omega0 * Math.sqrt(zeta * zeta - 1);
    const r1 = -zeta * omega0 + root;
    const r2 = -zeta * omega0 - root;
    const c1 = (v0 - r2 * x0) / (r1 - r2);
    const c2 = x0 - c1;
    const e1 = Math.exp(r1 * dt);
    const e2 = Math.exp(r2 * dt);
    displacement = c1 * e1 + c2 * e2;
    velocity = c1 * r1 * e1 + c2 * r2 * e2;
  }

  const atRest = Math.abs(displacement) <= precision && Math.abs(velocity) <= precision * 4;
  return {
    position: atRest ? target : target + displacement,
    velocity: atRest ? 0 : velocity,
    atRest,
  };
}

export function estimateSpringDurationMs(config?: SpringConfig | SpringPresetName): number {
  const resolved = normalizeSpring(config);
  const stepSec = 1 / 120;
  const maxSteps = 240; // Cap at 2000ms
  let state: SpringState = { position: 0, velocity: resolved.velocity, atRest: false };
  let restStreak = 0;
  for (let i = 1; i <= maxSteps; i += 1) {
    state = stepSpring(state, 1, stepSec, resolved);
    if (state.atRest) {
      restStreak += 1;
      if (restStreak >= 3) {
        return Math.max(120, Math.round((i - 2) * stepSec * 1000));
      }
    } else {
      restStreak = 0;
    }
  }
  return Math.round(maxSteps * stepSec * 1000);
}

/**
 * Generates a compositor-friendly CSS `linear(...)` spring easing function paired with its true settling duration.
 */
export function generateSpringLinearEasing(
  config?: SpringConfig | SpringPresetName,
  samples = 36,
): SpringLinearCurve {
  const resolved = normalizeSpring(config);
  const count = Math.max(8, Math.min(64, Math.trunc(samples)));
  const durationMs = estimateSpringDurationMs(resolved);
  const durationSec = durationMs / 1000;
  const points: number[] = [0];
  let state: SpringState = { position: 0, velocity: resolved.velocity, atRest: false };
  const dt = durationSec / count;
  for (let i = 1; i < count; i += 1) {
    state = stepSpring(state, 1, dt, resolved);
    points.push(Number(state.position.toFixed(4)));
  }
  points.push(1);
  return {
    durationMs,
    easing: `linear(${points.join(', ')})`,
    fallbackEasing: DEFAULT_EASING,
  };
}

/**
 * Interruptible rAF spring driver that preserves instantaneous velocity when retargeted mid-flight.
 */
export function createSpringDriver(
  initial: number,
  config: SpringConfig | SpringPresetName,
  onUpdate: (value: number, velocity: number) => void,
  onRest?: (value: number) => void,
): SpringDriver {
  let target = initial;
  let state: SpringState = { position: initial, velocity: 0, atRest: true };
  let rafId: number | null = null;
  let lastTime: number | null = null;

  const stop = () => {
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
    rafId = null;
    lastTime = null;
  };

  const tick = (now: number) => {
    rafId = null;
    const dt = lastTime === null ? 1 / 60 : (now - lastTime) / 1000;
    lastTime = now;
    state = stepSpring(state, target, dt, config);
    onUpdate(state.position, state.velocity);
    if (state.atRest) {
      lastTime = null;
      onRest?.(state.position);
      return;
    }
    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(tick);
    }
  };

  const ensureRunning = () => {
    if (rafId !== null) return;
    if (typeof requestAnimationFrame !== 'function') {
      state = { position: target, velocity: 0, atRest: true };
      onUpdate(target, 0);
      onRest?.(target);
      return;
    }
    lastTime = null;
    rafId = requestAnimationFrame(tick);
  };

  return {
    setTarget(nextTarget: number) {
      target = nextTarget;
      if (Math.abs(state.position - target) <= (typeof config === 'string' ? 0.002 : (config.precision ?? 0.002)) && Math.abs(state.velocity) <= 0.008) {
        stop();
        state = { position: target, velocity: 0, atRest: true };
        onUpdate(target, 0);
        onRest?.(target);
        return;
      }
      state = { position: state.position, velocity: state.velocity, atRest: false };
      ensureRunning();
    },
    snap(value: number) {
      stop();
      target = value;
      state = { position: value, velocity: 0, atRest: true };
      onUpdate(value, 0);
      onRest?.(value);
    },
    getState() {
      return state;
    },
    stop,
  };
}

export function resolveContainerBreakpoint(widthPx: number, thresholds?: BreakpointThresholds): ContainerBreakpoint {
  if (widthPx <= (thresholds?.compactMaxPx ?? 640)) return 'compact';
  if (widthPx <= (thresholds?.mediumMaxPx ?? 1080)) return 'medium';
  return 'wide';
}

export function observeContainerBreakpoint(
  container: HTMLElement | null | undefined,
  onChange: (bp: ContainerBreakpoint, widthPx: number) => void,
  thresholds?: BreakpointThresholds,
): () => void {
  if (!container) return () => {};

  let previousWidth: number | undefined;
  let disposed = false;
  const report = () => {
    if (disposed) return;
    const width = container.getBoundingClientRect().width;
    if (width === previousWidth) return;
    previousWidth = width;
    onChange(resolveContainerBreakpoint(width, thresholds), width);
  };
  report();
  if (typeof ResizeObserver !== 'function') return () => {};

  const observer = new ResizeObserver(report);
  observer.observe(container, { box: 'border-box' });
  return () => {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
  };
}

export function isLayoutPresetId<TId extends string>(
  presets: readonly LayoutPresetOption<TId>[],
  value: unknown,
): value is TId {
  return typeof value === 'string' && presets.some(({ id }) => id === value);
}

export function cancelFlipAnimations(container: HTMLElement | null | undefined): void {
  if (!container) return;
  const previous = activeAnimationsByContainer.get(container);
  if (!previous) return;
  activeAnimationsByContainer.delete(container);
  for (const animation of previous) {
    try {
      animation.cancel();
    } catch {
      // The animation can be detached while the container is still mounted.
    }
  }
}

function keyedChildren(container: HTMLElement, keyAttribute?: string): Map<string, Element> {
  const children = Array.from(container.children, (child) => ({
    child,
    candidates: [
      keyAttribute ? child.getAttribute(keyAttribute) : null,
      child.getAttribute('data-eu-id'),
      child.getAttribute('data-flip-id'),
      child.id,
    ].filter((key): key is string => Boolean(key)),
  }));
  const declaredKeys = new Set(children.flatMap(({ candidates }) => candidates));
  const keyed = new Map<string, Element>();
  children.forEach(({ child, candidates }, index) => {
    const declared = candidates.find((candidate) => !keyed.has(candidate));
    if (declared) {
      keyed.set(declared, child);
      return;
    }

    const indexKey = `child-${index}`;
    let key = indexKey;
    for (let suffix = 2; keyed.has(key) || declaredKeys.has(key); suffix += 1) {
      key = `${indexKey}-${suffix}`;
    }
    keyed.set(key, child);
  });
  return keyed;
}

export function captureChildRects(container: HTMLElement, keyAttribute?: string): Map<string, DOMRect> {
  const rects = new Map<string, DOMRect>();
  for (const [key, child] of keyedChildren(container, keyAttribute)) {
    rects.set(key, child.getBoundingClientRect());
  }
  return rects;
}

function resolveEasing(container: HTMLElement, options: FlipPlaybackOptions): string {
  if (options.easing) return options.easing;
  const doc = container.ownerDocument;
  const root = doc?.documentElement;
  let style: CSSStyleDeclaration | undefined;
  if (root) {
    if (doc.defaultView) style = doc.defaultView.getComputedStyle(root);
    else if (typeof getComputedStyle === 'function') style = getComputedStyle(root);
  }
  const configured = options.easingCssVar && style?.getPropertyValue(options.easingCssVar).trim();
  return configured || style?.getPropertyValue('--kw-ease-standard').trim() || (options.fallbackEasing ?? DEFAULT_EASING);
}

export function playFlipFromRects(
  container: HTMLElement,
  firstRects: Map<string, DOMRect>,
  options: FlipPlaybackOptions,
): number {
  cancelFlipAnimations(container);
  if (options.reducedMotion || firstRects.size === 0) return 0;

  const springCurve = options.spring ? generateSpringLinearEasing(options.spring) : null;
  const duration = options.durationMs ?? springCurve?.durationMs ?? 460;
  const thresholdPx = options.thresholdPx ?? 0.5;
  const scaleEpsilon = options.scaleEpsilon ?? 0.01;
  const easing = options.easing ?? springCurve?.easing ?? resolveEasing(container, options);
  const running: Animation[] = [];

  for (const [key, child] of keyedChildren(container, options.keyAttribute)) {
    const first = firstRects.get(key);
    if (!first || typeof child.animate !== 'function') continue;
    const last = child.getBoundingClientRect();
    if (!first.width || !first.height || !last.width || !last.height) continue;

    const dx = first.left - last.left;
    const dy = first.top - last.top;
    const sx = first.width / last.width;
    const sy = first.height / last.height;
    const translation = Math.max(Math.abs(dx), Math.abs(dy));
    const scaleDelta = Math.max(Math.abs(sx - 1), Math.abs(sy - 1));
    if ((translation === 0 || translation < thresholdPx) && (scaleDelta === 0 || scaleDelta < scaleEpsilon)) continue;

    const animation = child.animate([
      { transformOrigin: 'top left', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
      { transformOrigin: 'top left', transform: 'none' },
    ], { duration, easing, fill: 'none' });
    if (running.length === 0) activeAnimationsByContainer.set(container, running);
    running.push(animation);

    if (
      options.counterScaleSelector &&
      scaleDelta >= scaleEpsilon &&
      typeof child.querySelectorAll === 'function'
    ) {
      const invX = 1 / sx;
      const invY = 1 / sy;
      for (const inner of Array.from(child.querySelectorAll(options.counterScaleSelector))) {
        if (typeof inner.animate !== 'function') continue;
        const counter = inner.animate([
          { transformOrigin: 'top left', transform: `scale(${invX}, ${invY})` },
          { transformOrigin: 'top left', transform: 'none' },
        ], { duration, easing, fill: 'none' });
        running.push(counter);
      }
    }
  }

  return running.length;
}

/**
 * Interruptible FLIP: captures mid-flight visual rects while prior animations are still running,
 * then cancels prior animations and smoothly redirects to the new layout without snapping.
 */
export function playInterruptibleFlipFromRects(
  container: HTMLElement,
  firstRects: Map<string, DOMRect>,
  options: FlipPlaybackOptions,
): number {
  const previous = activeAnimationsByContainer.get(container);
  let effectiveFirst = firstRects;
  if (previous && previous.length > 0 && !options.reducedMotion) {
    const live = captureChildRects(container, options.keyAttribute);
    if (live.size > 0) {
      effectiveFirst = new Map(firstRects);
      for (const [key, rect] of live) {
        if (rect.width > 0 && rect.height > 0 && effectiveFirst.has(key)) {
          effectiveFirst.set(key, rect);
        }
      }
    }
  }
  return playFlipFromRects(container, effectiveFirst, options);
}
