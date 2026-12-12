import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SPRING_PRESETS, cancelFlipAnimations, captureChildRects, createSpringDriver,
  estimateSpringDurationMs, generateSpringLinearEasing, isLayoutPresetId,
  observeContainerBreakpoint, playFlipFromRects, playInterruptibleFlipFromRects,
  resolveContainerBreakpoint, stepSpring,
} from '../src/index.js';

function rect(left: number, top = 0, width = 100, height = 100): DOMRect {
  const bounds = { x: left, y: top, left, top, width, height, right: left + width, bottom: top + height };
  return { ...bounds, toJSON: () => bounds };
}

function childFixture(bounds: DOMRect, attributes: Record<string, string> = {}, id = '') {
  const cancel = vi.fn();
  const animate = vi.fn<HTMLElement['animate']>().mockReturnValue({ cancel } as unknown as Animation);
  const child = {
    id, animate, style: Object.freeze({}),
    getAttribute: (name: string) => attributes[name] ?? null,
    getBoundingClientRect: () => bounds,
  };
  return { child: child as unknown as HTMLElement, animate, cancel, move: (next: DOMRect) => { bounds = next; } };
}

function containerFixture(children: HTMLElement[], properties: Record<string, string> = {}) {
  const root = {};
  const getComputedStyle = vi.fn(() => ({ getPropertyValue: (name: string) => properties[name] ?? '' }));
  let width = 640;
  const container = {
    children,
    ownerDocument: { documentElement: root, defaultView: { getComputedStyle } },
    getBoundingClientRect: () => rect(0, 0, width),
  } as unknown as HTMLElement;
  return { container, root, getComputedStyle, resize: (next: number) => { width = next; } };
}

afterEach(() => vi.unstubAllGlobals());

describe('container breakpoints', () => {
  it.each([[0, 'compact'], [640, 'compact'], [640.01, 'medium'], [1080, 'medium'], [1080.01, 'wide']])(
    'classifies %i px as %s', (width, expected) => expect(resolveContainerBreakpoint(width)).toBe(expected),
  );

  it('accepts custom and independently omitted thresholds', () => {
    expect(resolveContainerBreakpoint(500, { compactMaxPx: 480, mediumMaxPx: 720 })).toBe('medium');
    expect(resolveContainerBreakpoint(720, { mediumMaxPx: 720 })).toBe('medium');
    expect(resolveContainerBreakpoint(721, { mediumMaxPx: 720 })).toBe('wide');
    expect(resolveContainerBreakpoint(1080, { compactMaxPx: 420 })).toBe('medium');
  });

  it('reports the measured width immediately and observes later width changes until disposal', () => {
    const { container, resize } = containerFixture([]);
    const disconnect = vi.fn();
    const observe = vi.fn();
    let notify: () => void = () => {};
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { notify = callback; }
      observe = observe;
      disconnect = disconnect;
    });
    const onChange = vi.fn();
    const dispose = observeContainerBreakpoint(container, onChange);
    expect(onChange).toHaveBeenCalledExactlyOnceWith('compact', 640);
    expect(observe.mock.calls[0]?.[0]).toBe(container);
    notify();
    resize(702);
    notify();
    resize(718);
    notify();
    expect(onChange.mock.calls).toEqual([['compact', 640], ['medium', 702], ['medium', 718]]);
    dispose();
    dispose();
    resize(1200);
    notify();
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it('supports SSR and measures a present container without ResizeObserver', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    const onChange = vi.fn();
    observeContainerBreakpoint(undefined, onChange)();
    observeContainerBreakpoint(null, onChange)();
    expect(onChange).not.toHaveBeenCalled();
    observeContainerBreakpoint(containerFixture([]).container, onChange, { compactMaxPx: 500 })();
    expect(onChange).toHaveBeenCalledExactlyOnceWith('medium', 640);
  });

  it('recognizes only an ID from the supplied presets', () => {
    const presets = [{ id: 'grid', label: 'Grid', description: 'Two columns' }] as const;
    expect(isLayoutPresetId(presets, 'grid')).toBe(true);
    expect(isLayoutPresetId(presets, 'list')).toBe(false);
    expect(isLayoutPresetId(presets, null)).toBe(false);
  });
});

describe('FLIP playback', () => {
  it('captures unique keys in attribute, EU, FLIP, ID, and index order', () => {
    const children = [
      childFixture(rect(0), { 'data-key': 'custom', 'data-eu-id': 'not-selected' }),
      childFixture(rect(20), { 'data-eu-id': 'eu', 'data-flip-id': 'not-selected' }),
      childFixture(rect(40), { 'data-flip-id': 'flip' }, 'not-selected'),
      childFixture(rect(60), {}, 'element-id'),
      childFixture(rect(80)),
      childFixture(rect(100), { 'data-key': 'custom', 'data-eu-id': 'replacement' }),
    ];
    const { container } = containerFixture(children.map(({ child }) => child));
    const first = captureChildRects(container, 'data-key');
    expect([...first.entries()].map(([key, bounds]) => [key, bounds.left])).toEqual([
      ['custom', 0], ['eu', 20], ['flip', 40], ['element-id', 60], ['child-4', 80], ['replacement', 100],
    ]);
    children[0]!.move(rect(15));
    children[5]!.move(rect(115));
    expect(playFlipFromRects(container, first, { reducedMotion: false, keyAttribute: 'data-key' })).toBe(2);
  });

  it('skips playback when reduced motion is enabled or the first rect map is empty', () => {
    const item = childFixture(rect(0));
    const { container } = containerFixture([item.child]);
    const first = captureChildRects(container);
    item.move(rect(20));
    expect(playFlipFromRects(container, first, { reducedMotion: true })).toBe(0);
    expect(playFlipFromRects(container, new Map(), { reducedMotion: false })).toBe(0);
    expect(item.animate).not.toHaveBeenCalled();
  });

  it('animates translation and scale with fill none and no inline style changes', () => {
    const item = childFixture(rect(25, 8, 150, 50));
    const { container } = containerFixture([item.child]);
    const first = captureChildRects(container);
    item.move(rect(45, 12));
    expect(playFlipFromRects(container, first, { reducedMotion: false, durationMs: 120, easing: 'linear' })).toBe(1);
    expect(item.animate).toHaveBeenCalledExactlyOnceWith([
      { transformOrigin: 'top left', transform: 'translate(-20px, -4px) scale(1.5, 0.5)' },
      { transformOrigin: 'top left', transform: 'none' },
    ], { duration: 120, easing: 'linear', fill: 'none' });
    expect(item.child.style).toEqual({});
  });

  it.each([
    { easing: 'ease-in', custom: 'ease-in-out', standard: 'ease-out', fallback: 'linear', expected: 'ease-in' },
    { easing: undefined, custom: '  ease-in-out ', standard: 'ease-out', fallback: 'linear', expected: 'ease-in-out' },
    { easing: undefined, custom: '  ', standard: ' ease-out ', fallback: 'linear', expected: 'ease-out' },
    { easing: undefined, custom: '', standard: '', fallback: 'linear', expected: 'linear' },
    { easing: undefined, custom: '', standard: '', fallback: undefined, expected: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  ])('resolves $expected easing from the configured precedence chain', ({ easing, custom, standard, fallback, expected }) => {
    const item = childFixture(rect(0));
    const { container, root, getComputedStyle } = containerFixture([item.child], { '--custom-easing': custom, '--kw-ease-standard': standard });
    const first = captureChildRects(container);
    item.move(rect(20));
    playFlipFromRects(container, first, { reducedMotion: false, easing, easingCssVar: '--custom-easing', fallbackEasing: fallback });
    if (easing) expect(getComputedStyle).not.toHaveBeenCalled();
    else expect(getComputedStyle).toHaveBeenCalledExactlyOnceWith(root);
    expect(item.animate).toHaveBeenCalledExactlyOnceWith(expect.any(Array), { duration: 460, easing: expected, fill: 'none' });
  });

  it('ignores sub-threshold jitter and plays on the boundary or with tighter thresholds', () => {
    const item = childFixture(rect(0));
    const { container } = containerFixture([item.child]);
    const first = captureChildRects(container);
    item.move(rect(0.49, 0.49, 100.5, 100.5));
    expect(playFlipFromRects(container, first, { reducedMotion: false })).toBe(0);
    expect(item.animate).not.toHaveBeenCalled();
    expect(playFlipFromRects(container, first, { reducedMotion: false, thresholdPx: 0.1 })).toBe(1);
    item.move(rect(0.5));
    expect(playFlipFromRects(container, first, { reducedMotion: false })).toBe(1);
  });

  it('cancels earlier animations before playback or before returning for reduced motion', () => {
    const item = childFixture(rect(0));
    const { container } = containerFixture([item.child]);
    const first = captureChildRects(container);
    item.move(rect(20));
    expect(playFlipFromRects(container, first, { reducedMotion: false })).toBe(1);
    expect(playFlipFromRects(container, first, { reducedMotion: false })).toBe(1);
    expect(item.cancel.mock.invocationCallOrder[0]!).toBeLessThan(item.animate.mock.invocationCallOrder[1]!);
    expect(playFlipFromRects(container, first, { reducedMotion: true })).toBe(0);
    expect(item.cancel).toHaveBeenCalledTimes(2);
    expect(item.animate).toHaveBeenCalledTimes(2);
    cancelFlipAnimations(container);
    cancelFlipAnimations(undefined);
    expect(item.cancel).toHaveBeenCalledTimes(2);
  });

  it('keeps the portable source free of template namespaces', () => {
    const source = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/veltrix|talmo|--vx-|--tm-/i);
  });

  it('supports spring-driven easing, child counter-scaling, and interruptible mid-flight retargeting', () => {
    const innerAnimate = vi.fn<HTMLElement['animate']>().mockReturnValue({ cancel: vi.fn() } as unknown as Animation);
    const inner = { animate: innerAnimate } as unknown as HTMLElement;
    const item = childFixture(rect(0, 0, 200, 100));
    (item.child as unknown as { querySelectorAll: (sel: string) => HTMLElement[] }).querySelectorAll = () => [inner];
    const { container } = containerFixture([item.child]);

    const first = captureChildRects(container);
    item.move(rect(40, 0, 100, 100));
    const count = playFlipFromRects(container, first, {
      reducedMotion: false,
      spring: 'snappy',
      counterScaleSelector: '[data-flip-counter-scale]',
    });
    expect(count).toBe(2);
    expect(item.animate.mock.calls[0]?.[1]).toMatchObject({
      fill: 'none',
      easing: expect.stringMatching(/^linear\(0, .*, 1\)$/),
    });
    expect(innerAnimate).toHaveBeenCalledExactlyOnceWith([
      { transformOrigin: 'top left', transform: 'scale(0.5, 1)' },
      { transformOrigin: 'top left', transform: 'none' },
    ], expect.objectContaining({ fill: 'none' }));

    // Interruptible FLIP captures current live bounds before canceling prior animation.
    const live = rect(18, 0, 140, 100);
    item.move(live);
    let calls = 0;
    item.child.getBoundingClientRect = () => (++calls === 1 ? live : rect(0, 0, 200, 100));
    const retargeted = playInterruptibleFlipFromRects(container, first, { reducedMotion: false, spring: 'tactile' });
    expect(retargeted).toBe(1);
    expect(item.animate.mock.calls[1]?.[0]).toEqual([
      { transformOrigin: 'top left', transform: 'translate(18px, 0px) scale(0.7, 1)' },
      { transformOrigin: 'top left', transform: 'none' },
    ]);
  });
});

describe('spring physics solver', () => {
  it('converges accurately across underdamped, critically damped, and overdamped regimes', () => {
    for (const config of [
      SPRING_PRESETS.bouncy,
      { stiffness: 400, damping: 40, mass: 1 }, // critically damped (zeta = 1)
      { stiffness: 200, damping: 50, mass: 1 }, // overdamped (zeta > 1)
    ]) {
      let state = { position: 0, velocity: 0, atRest: false };
      for (let i = 0; i < 300 && !state.atRest; i += 1) {
        state = stepSpring(state, 1, 1 / 60, config);
      }
      expect(state.atRest).toBe(true);
      expect(state.position).toBe(1);
    }
  });

  it('preserves instantaneous velocity on mid-flight retargeting', () => {
    const mid = stepSpring({ position: 0, velocity: 0 }, 100, 0.05, 'snappy');
    expect(mid.velocity).toBeGreaterThan(200);
    const reversed = stepSpring(mid, 0, 0.016, 'snappy');
    expect(reversed.position).toBeGreaterThan(mid.position); // inertia carries forward before turning back
  });

  it('generates valid CSS linear() curves and realistic settling durations', () => {
    const snappy = generateSpringLinearEasing('snappy', 24);
    const gentle = generateSpringLinearEasing('gentle', 24);
    expect(snappy.durationMs).toBeLessThan(gentle.durationMs);
    expect(snappy.easing).toMatch(/^linear\(0, .*, 1\)$/);
    expect(estimateSpringDurationMs('bouncy')).toBeGreaterThanOrEqual(200);

    const updates: number[] = [];
    vi.stubGlobal('requestAnimationFrame', undefined);
    const driver = createSpringDriver(0, 'tactile', (v) => updates.push(v));
    driver.setTarget(10);
    expect(updates).toEqual([10]);
    expect(driver.getState()).toEqual({ position: 10, velocity: 0, atRest: true });
  });
});
