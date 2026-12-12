import { useEffect, useMemo, useRef, useState } from 'react';

export interface HookSpringConfig {
  readonly stiffness?: number;
  readonly damping?: number;
  readonly mass?: number;
  readonly precision?: number;
}

export interface HookSpringState {
  readonly position: number;
  readonly velocity: number;
  readonly atRest: boolean;
}

export type HookSpringPreset = 'snappy' | 'tactile' | 'smooth' | 'bouncy' | 'gentle';

export const HOOK_SPRING_PRESETS: Readonly<Record<HookSpringPreset, Required<Pick<HookSpringConfig, 'stiffness' | 'damping' | 'mass'>>>> = {
  snappy: { stiffness: 460, damping: 34, mass: 1 },
  tactile: { stiffness: 360, damping: 28, mass: 1 },
  smooth: { stiffness: 260, damping: 28, mass: 1 },
  bouncy: { stiffness: 340, damping: 20, mass: 1 },
  gentle: { stiffness: 200, damping: 26, mass: 1 },
};

function resolveSpringConfig(config?: HookSpringConfig | HookSpringPreset) {
  const base: HookSpringConfig | undefined = typeof config === 'string' ? HOOK_SPRING_PRESETS[config] : config;
  return {
    stiffness: Math.max(40, Math.min(1200, base?.stiffness ?? 360)),
    damping: Math.max(4, Math.min(140, base?.damping ?? 28)),
    mass: Math.max(0.1, Math.min(10, base?.mass ?? 1)),
    precision: Math.max(1e-4, Math.min(0.1, base?.precision ?? 0.002)),
  };
}

export function stepHookSpring(
  state: Pick<HookSpringState, 'position' | 'velocity'>,
  target: number,
  dtSeconds: number,
  config?: HookSpringConfig | HookSpringPreset,
): HookSpringState {
  const { stiffness, damping, mass, precision } = resolveSpringConfig(config);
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
    velocity = decay * (-zeta * omega0 * (x0 * cos + coeff * sin) + omegaD * (-x0 * sin + coeff * cos));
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

export function buildSpringCssCurve(
  config: HookSpringConfig | HookSpringPreset = 'tactile',
  reducedMotion = false,
  samples = 32,
): { durationMs: number; easing: string } {
  if (reducedMotion) return { durationMs: 0, easing: 'linear' };
  const resolved = resolveSpringConfig(config);
  const stepSec = 1 / 120;
  let state: HookSpringState = { position: 0, velocity: 0, atRest: false };
  let restStreak = 0;
  let settledSteps = 180;
  for (let i = 1; i <= 220; i += 1) {
    state = stepHookSpring(state, 1, stepSec, resolved);
    if (state.atRest) {
      restStreak += 1;
      if (restStreak >= 3) {
        settledSteps = i - 2;
        break;
      }
    } else {
      restStreak = 0;
    }
  }
  const durationMs = Math.max(120, Math.min(1200, Math.round(settledSteps * stepSec * 1000)));
  const count = Math.max(8, Math.min(48, Math.trunc(samples)));
  const dt = (durationMs / 1000) / count;
  const pts: number[] = [0];
  let sim: HookSpringState = { position: 0, velocity: 0, atRest: false };
  for (let i = 1; i < count; i += 1) {
    sim = stepHookSpring(sim, 1, dt, resolved);
    pts.push(Number(sim.position.toFixed(4)));
  }
  pts.push(1);
  return { durationMs, easing: `linear(${pts.join(', ')})` };
}

export function useReducedMotion(override?: boolean): boolean {
  const [prefersReduced, setPrefersReduced] = useState<boolean>(() => {
    if (override !== undefined) return override;
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (override !== undefined) {
      setPrefersReduced(override);
      return;
    }
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      const attrReduced =
        typeof document !== 'undefined' &&
        (document.documentElement.getAttribute('data-kw-reduced-motion') === 'true' ||
          document.documentElement.getAttribute('data-reduced-motion') === 'true');
      setPrefersReduced(mq.matches || attrReduced);
    };
    sync();
    mq.addEventListener?.('change', sync);
    const observer =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(sync)
        : null;
    if (observer && typeof document !== 'undefined') {
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-kw-reduced-motion', 'data-reduced-motion'],
      });
    }
    return () => {
      mq.removeEventListener?.('change', sync);
      observer?.disconnect();
    };
  }, [override]);

  return override !== undefined ? override : prefersReduced;
}

/**
 * Velocity-preserving interruptible React spring hook.
 */
export function useSpringValue(
  target: number,
  config: HookSpringConfig | HookSpringPreset = 'tactile',
  reducedMotion = false,
): number {
  const [value, setValue] = useState<number>(target);
  const stateRef = useRef<HookSpringState>({ position: target, velocity: 0, atRest: true });
  const targetRef = useRef<number>(target);
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef<number | null>(null);

  const presetKey = typeof config === 'string'
    ? config
    : `${config.stiffness ?? 360}:${config.damping ?? 28}:${config.mass ?? 1}:${config.precision ?? 0.002}`;

  useEffect(() => {
    targetRef.current = target;
    if (reducedMotion || typeof requestAnimationFrame !== 'function') {
      if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      stateRef.current = { position: target, velocity: 0, atRest: true };
      setValue(target);
      return;
    }

    const tick = (now: number) => {
      rafRef.current = null;
      const dt = lastRef.current === null ? 1 / 60 : (now - lastRef.current) / 1000;
      lastRef.current = now;
      const next = stepHookSpring(stateRef.current, targetRef.current, dt, config);
      stateRef.current = next;
      setValue(next.position);
      if (!next.atRest) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        lastRef.current = null;
      }
    };

    if (rafRef.current === null) {
      lastRef.current = null;
      rafRef.current = requestAnimationFrame(tick);
    }

    return () => {
      if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastRef.current = null;
    };
  }, [target, presetKey, reducedMotion]);

  return reducedMotion ? target : value;
}

export function useSpringCss(
  config: HookSpringConfig | HookSpringPreset = 'tactile',
  reducedMotion = false,
): { durationMs: number; easing: string } {
  const presetKey = typeof config === 'string'
    ? config
    : `${config.stiffness ?? 360}:${config.damping ?? 28}:${config.mass ?? 1}`;
  return useMemo(() => buildSpringCssCurve(config, reducedMotion), [presetKey, reducedMotion]);
}

export function springTransitionMs(stiffness: number, damping: number, reducedMotion: boolean): number {
  if (reducedMotion) return 0;
  const safeStiff = Math.max(80, Math.min(600, stiffness));
  const safeDamp = Math.max(8, Math.min(60, damping));
  const { durationMs } = buildSpringCssCurve({ stiffness: safeStiff, damping: safeDamp, mass: 1 }, false, 16);
  return Math.max(140, Math.min(720, durationMs));
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
