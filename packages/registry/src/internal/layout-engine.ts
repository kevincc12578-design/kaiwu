import {
  cancelFlipAnimations,
  captureChildRects,
  isLayoutPresetId,
  observeContainerBreakpoint,
  playFlipFromRects as playGenericFlipFromRects,
  resolveContainerBreakpoint,
  type BreakpointThresholds,
  type ContainerBreakpoint,
  type FlipPlaybackOptions,
  type LayoutPresetOption,
} from '@kaiwu/layout-engine';

export type VeltrixLayoutId = 'classic' | 'spotlight' | 'analyst';

export type VeltrixLayoutOption = LayoutPresetOption<VeltrixLayoutId>;

export type {
  BreakpointThresholds,
  ContainerBreakpoint,
  FlipPlaybackOptions,
  LayoutPresetOption,
};

export {
  cancelFlipAnimations,
  captureChildRects,
  observeContainerBreakpoint,
  resolveContainerBreakpoint,
};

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
  return isLayoutPresetId(VELTRIX_LAYOUT_OPTIONS, value);
}

export function playFlipFromRects(
  container: HTMLElement,
  firstRects: Map<string, DOMRect>,
  options: FlipPlaybackOptions,
): number {
  return playGenericFlipFromRects(container, firstRects, {
    ...options,
    easingCssVar: options.easingCssVar ?? '--vx-ease',
  });
}
