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

export interface FlipPlaybackOptions {
  readonly durationMs?: number;
  readonly easing?: string;
  readonly easingCssVar?: `--${string}`;
  readonly fallbackEasing?: string;
  readonly reducedMotion: boolean;
  readonly keyAttribute?: string;
  readonly thresholdPx?: number;
  readonly scaleEpsilon?: number;
}

const DEFAULT_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const activeAnimationsByContainer = new WeakMap<HTMLElement, Animation[]>();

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

  const duration = options.durationMs ?? 460;
  const thresholdPx = options.thresholdPx ?? 0.5;
  const scaleEpsilon = options.scaleEpsilon ?? 0.01;
  const easing = resolveEasing(container, options);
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
  }

  return running.length;
}
