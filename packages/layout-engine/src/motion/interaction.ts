import { SPRING_PRESETS, stepSpring, type SpringState } from '../index.js';

export type Gesture =
  | { type: 'enter' | 'leave' | 'focus' | 'blur' | 'scroll' | 'settle' | 'cancel' | 'reset' }
  | { type: 'down' | 'drag' | 'up' | 'lost'; id: number }
  | { type: 'press' | 'release'; key: string };

export interface Interaction {
  readonly hovered: boolean;
  readonly focused: boolean;
  readonly scrolling: boolean;
  readonly pointer: number | null;
  readonly dragging: boolean;
  readonly key: string | null;
}

export const idle: Interaction = Object.freeze({
  hovered: false, focused: false, scrolling: false, pointer: null, dragging: false, key: null,
});

// Only one gesture owns the visual response. Native controls retain activation.
export function transition(s: Interaction, event: Gesture): Interaction {
  switch (event.type) {
    case 'enter': return { ...s, hovered: true };
    case 'leave': return { ...s, hovered: false };
    case 'focus': return { ...s, focused: true };
    case 'blur': return { ...idle, hovered: s.hovered };
    case 'reset': return idle;
    case 'cancel': return { ...idle, focused: s.focused };
    case 'scroll': return { ...idle, focused: s.focused, scrolling: true };
    case 'settle': return { ...s, scrolling: false };
    case 'down':
      return s.pointer !== null || s.key !== null ? s : { ...s, scrolling: false, pointer: event.id };
    case 'drag':
      return s.pointer === event.id ? { ...s, dragging: true } : s;
    case 'lost':
      return s.pointer === event.id ? { ...idle, focused: s.focused } : s;
    case 'up':
      return s.pointer === event.id ? { ...s, pointer: null, dragging: false } : s;
    case 'press':
      return s.focused && s.pointer === null && s.key === null && ['Enter', ' '].includes(event.key)
        ? { ...s, scrolling: false, key: event.key } : s;
    case 'release':
      return s.key === event.key ? { ...s, key: null } : s;
  }
}

export function response(s: Interaction) {
  if (s.scrolling) return 0;
  if (s.dragging) return -0.5;
  if (s.pointer !== null || s.key !== null) return -1;
  return s.focused || s.hovered ? 0.45 : 0;
}

const stepMs = 4;
const config = SPRING_PRESETS.snappy;

// Each sample is also a checkpoint for interruption. Interpolate on the same
// linear segments as Web Animations, including between two fixed steps.
export function springPath(from: SpringState, target: number) {
  if (![from.position, from.velocity, target].every(Number.isFinite)) throw Error('Invalid spring state');
  const samples: SpringState[] = [{ ...from, atRest: from.position === target && from.velocity === 0 }];
  while (!samples.at(-1)!.atRest) {
    if (samples.length > 500) throw Error('Interaction spring did not settle');
    samples.push(stepSpring(samples.at(-1)!, target, stepMs / 1000, config));
  }
  function at(ms: number): SpringState {
    if (!Number.isFinite(ms)) throw Error('Invalid spring time');
    const t = Math.max(0, ms) / stepMs;
    const i = Math.floor(t);
    if (i >= samples.length - 1) return samples.at(-1)!;
    const a = samples[i]!, b = samples[i + 1]!;
    return {
      position: a.position + (b.position - a.position) * (t - i),
      velocity: a.velocity + (b.velocity - a.velocity) * (t - i),
      atRest: false,
    };
  }
  return { samples, duration: (samples.length - 1) * stepMs, at, config };
}

export function bindSpring(el: HTMLElement, property: 'scale' | 'transform',
  format: (value: number) => string, initial: number) {
  let target = initial;
  let path = springPath({ position: target, velocity: 0, atRest: true }, target);
  let animation: Animation | null = null;
  const read = () => animation ? path.at(Number(animation.currentTime ?? 0))
    : { position: target, velocity: 0, atRest: true };
  function set(next: number, instant = false) {
    if (target === next && !instant) return;
    const start = read();
    const curve = instant ? null : springPath(start, next);
    animation?.cancel();
    animation = null;
    target = next;
    // Underlying style is always the final value. No filled effects to leak.
    if (property === 'scale') el.style.scale = format(next);
    if (!curve?.duration || !el.animate) return;
    path = curve;
    const effect = el.animate(path.samples.map(p => ({ [property]: format(p.position) })),
      { duration: path.duration, easing: 'linear' });
    animation = effect;
    effect.onfinish = () => { if (animation === effect) animation = null; };
  }
  return { set, read, stop: () => set(target, true) };
}
