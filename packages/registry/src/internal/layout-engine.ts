export type VeltrixLayoutId = 'classic' | 'spotlight' | 'analyst';

export interface VeltrixLayoutOption {
  readonly id: VeltrixLayoutId;
  readonly label: string;
  readonly description: string;
}

export interface FlipPlaybackOptions {
  durationMs?: number;
  easing?: string;
  reducedMotion: boolean;
}

export const VELTRIX_LAYOUT_OPTIONS: readonly VeltrixLayoutOption[] = [
  {
    id: 'classic',
    label: 'Classic',
    description: 'Three columns, MRR in the middle',
  },
  {
    id: 'spotlight',
    label: 'Spotlight',
    description: 'Net MRR as a tall feature card',
  },
  {
    id: 'analyst',
    label: 'Analyst',
    description: 'KPI strip on top, charts below',
  },
] as const;

export function isVeltrixLayoutId(value: unknown): value is VeltrixLayoutId {
  return value === 'classic' || value === 'spotlight' || value === 'analyst';
}

const activeAnimationsByContainer = new WeakMap<HTMLElement, Animation[]>();

function resolveFlipKey(element: Element, index: number): string {
  return (
    element.getAttribute('data-eu-id') ||
    element.getAttribute('data-flip-id') ||
    element.id ||
    `child-${index}`
  );
}

export function cancelFlipAnimations(container: HTMLElement | null | undefined): void {
  if (!container) return;
  const previous = activeAnimationsByContainer.get(container);
  if (!previous) return;
  for (const animation of previous) {
    try {
      animation.cancel();
    } catch {
      // Animation may already be finished or detached.
    }
  }
  activeAnimationsByContainer.delete(container);
}

export function captureChildRects(container: HTMLElement): Map<string, DOMRect> {
  const rects = new Map<string, DOMRect>();
  const children = Array.from(container.children);
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index]!;
    rects.set(resolveFlipKey(child, index), child.getBoundingClientRect());
  }
  return rects;
}

export function playFlipFromRects(
  container: HTMLElement,
  firstRects: Map<string, DOMRect>,
  options: FlipPlaybackOptions,
): void {
  cancelFlipAnimations(container);
  if (options.reducedMotion || firstRects.size === 0) {
    return;
  }

  const duration = options.durationMs ?? 460;
  let easing = options.easing;
  if (!easing && typeof getComputedStyle === 'function' && container.ownerDocument?.documentElement) {
    easing = getComputedStyle(container.ownerDocument.documentElement)
      .getPropertyValue('--vx-ease')
      .trim();
  }
  const resolvedEasing = easing || 'cubic-bezier(0.22, 1, 0.36, 1)';

  const children = Array.from(container.children);
  const running: Animation[] = [];

  for (let index = 0; index < children.length; index += 1) {
    const child = children[index]!;
    if (typeof child.animate !== 'function') continue;

    const key = resolveFlipKey(child, index);
    const first = firstRects.get(key);
    if (!first) continue;
    const last = child.getBoundingClientRect();
    if (!first.width || !first.height || !last.width || !last.height) continue;

    const dx = first.left - last.left;
    const dy = first.top - last.top;
    const sx = first.width / last.width;
    const sy = first.height / last.height;

    if (
      Math.abs(dx) < 0.5 &&
      Math.abs(dy) < 0.5 &&
      Math.abs(sx - 1) < 0.01 &&
      Math.abs(sy - 1) < 0.01
    ) {
      continue;
    }

    // Strict DOM ownership rule: animate only via Web Animations API with fill: 'none',
    // never mutating DOM structure, React-managed attributes, or inline styles.
    const animation = child.animate(
      [
        {
          transformOrigin: 'top left',
          transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`,
        },
        {
          transformOrigin: 'top left',
          transform: 'none',
        },
      ],
      {
        duration,
        easing: resolvedEasing,
        fill: 'none',
      },
    );
    running.push(animation);
  }

  if (running.length > 0) {
    activeAnimationsByContainer.set(container, running);
  }
}
