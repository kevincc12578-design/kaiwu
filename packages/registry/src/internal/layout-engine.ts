import {
  SPRING_PRESETS,
  cancelFlipAnimations,
  captureChildRects,
  createSpringDriver,
  estimateSpringDurationMs,
  generateSpringLinearEasing,
  isLayoutPresetId,
  observeContainerBreakpoint,
  playFlipFromRects as playGenericFlipFromRects,
  playInterruptibleFlipFromRects,
  resolveContainerBreakpoint,
  stepSpring,
  type BreakpointThresholds,
  type ContainerBreakpoint,
  type FlipPlaybackOptions,
  type LayoutPresetOption,
  type SpringConfig,
  type SpringDriver,
  type SpringLinearCurve,
  type SpringPresetName,
  type SpringState,
} from '@kaiwu/layout-engine';

export type VeltrixLayoutId = 'classic' | 'spotlight' | 'analyst';

export type VeltrixLayoutOption = LayoutPresetOption<VeltrixLayoutId>;

export type {
  BreakpointThresholds,
  ContainerBreakpoint,
  FlipPlaybackOptions,
  LayoutPresetOption,
  SpringConfig,
  SpringDriver,
  SpringLinearCurve,
  SpringPresetName,
  SpringState,
};

export {
  SPRING_PRESETS,
  cancelFlipAnimations,
  captureChildRects,
  createSpringDriver,
  estimateSpringDurationMs,
  generateSpringLinearEasing,
  observeContainerBreakpoint,
  playInterruptibleFlipFromRects,
  resolveContainerBreakpoint,
  stepSpring,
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
