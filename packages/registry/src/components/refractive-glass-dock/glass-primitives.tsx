import React, { useCallback } from 'react';
import { clamp, useReducedMotion } from '../../shared/hooks.js';
import { OrbitProgressGraphic, orbitPercent, orbitSize } from '../../shared/OrbitProgressGraphic.js';
import { useDockStyles } from './styles.js';

export function useGlassSheen(reducedMotion: boolean): {
  onPointerMove: React.PointerEventHandler<HTMLElement>;
  onPointerLeave: React.PointerEventHandler<HTMLElement>;
} {
  const onPointerMove = useCallback<React.PointerEventHandler<HTMLElement>>((event) => {
    if (reducedMotion) return;

    const { currentTarget, clientX, clientY } = event;
    const { left, top, width, height } = currentTarget.getBoundingClientRect();
    if (width <= 0 || height <= 0) return;

    const x = clamp((clientX - left) / width, 0, 1) * 100;
    const y = clamp((clientY - top) / height, 0, 1) * 100;
    currentTarget.style.setProperty('--kw-sheen-x', `${x}%`);
    currentTarget.style.setProperty('--kw-sheen-y', `${y}%`);
    currentTarget.dataset.sheen = 'active';
  }, [reducedMotion]);

  const onPointerLeave = useCallback<React.PointerEventHandler<HTMLElement>>((event) => {
    if (reducedMotion) return;
    delete event.currentTarget.dataset.sheen;
  }, [reducedMotion]);

  return { onPointerMove, onPointerLeave };
}

export interface SegmentedOption<T extends string = string> {
  readonly id: T;
  readonly label: string;
}

export interface SlidingSegmentedControlProps<T extends string = string> {
  readonly options: readonly SegmentedOption<T>[];
  readonly value: T;
  readonly onChange: (next: T) => void;
  readonly ariaLabel: string;
  readonly euId?: string;
  readonly variant?: 'pill' | 'underline';
  readonly className?: string;
  readonly reducedMotion?: boolean;
}

export function SlidingSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  euId,
  variant = 'pill',
  className,
  reducedMotion: reducedMotionProp,
}: SlidingSegmentedControlProps<T>): React.ReactElement {
  useDockStyles();
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const selectedIndex = options.findIndex((option) => option.id === value);

  function onTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number): void {
    let nextIndex: number;
    switch (event.key) {
      case 'ArrowLeft':
        nextIndex = (index + options.length - 1) % options.length;
        break;
      case 'ArrowRight':
        nextIndex = (index + 1) % options.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = options.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    const next = options[nextIndex];
    if (!next) return;
    const tabs = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabs?.[nextIndex]?.focus();
    if (next.id !== value) onChange(next.id);
  }

  return (
    <div
      className={className ? `kw-rg-dock-segments ${className}` : 'kw-rg-dock-segments'}
      data-eu-id={euId}
      data-reduced-motion={reducedMotion}
      data-variant={variant}
      role="tablist"
      aria-label={ariaLabel}
    >
      {selectedIndex >= 0 && (
        <span
          className="kw-rg-dock-segment-indicator"
          aria-hidden="true"
          style={{
            '--kw-dock-segment-offset': selectedIndex / options.length,
            '--kw-dock-segment-size': 1 / options.length,
          } as React.CSSProperties}
        />
      )}
      {options.map((option, index) => (
        <button
          key={option.id}
          type="button"
          className="kw-rg-dock-segment"
          role="tab"
          aria-selected={index === selectedIndex}
          tabIndex={index === Math.max(0, selectedIndex) ? 0 : -1}
          onClick={() => {
            if (option.id !== value) onChange(option.id);
          }}
          onKeyDown={(event) => onTabKeyDown(event, index)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export interface OrbitProgressArcProps {
  readonly percent: number;
  readonly size?: number;
  readonly strokeWidth?: number;
  readonly label: string;
  readonly caption?: string;
  readonly euId?: string;
  readonly trackColor?: string;
  readonly valueColor?: string;
  readonly pointColor?: string;
  readonly className?: string;
}

export function OrbitProgressArc({
  percent,
  size,
  strokeWidth,
  label,
  caption,
  euId,
  trackColor = 'var(--kw-dock-border, var(--kw-border, #c6d1df))',
  valueColor = 'var(--kw-accent, #235ab3)',
  pointColor = valueColor,
  className,
}: OrbitProgressArcProps): React.ReactElement {
  useDockStyles();
  const progress = orbitPercent(percent);
  const dimension = orbitSize(size);
  const valueLabel = `${Number(progress.toFixed(2))}%`;

  return (
    <figure
      className={className ? `kw-rg-dock-orbit ${className}` : 'kw-rg-dock-orbit'}
      data-eu-id={euId}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progress}
      aria-valuetext={caption ? `${valueLabel}, ${caption}` : valueLabel}
      style={{ width: dimension, '--kw-dock-orbit-value-size': `${dimension * 0.2}px` } as React.CSSProperties}
    >
      <OrbitProgressGraphic
        percent={progress}
        size={dimension}
        strokeWidth={strokeWidth}
        trackColor={trackColor}
        valueColor={valueColor}
        pointColor={pointColor}
        className="kw-rg-dock-orbit-graphic"
        pointClassName="kw-rg-dock-orbit-point"
      />
      <div className="kw-rg-dock-orbit-readout" aria-hidden="true">
        <span className="kw-rg-dock-orbit-value">{valueLabel}</span>
        {caption && <span className="kw-rg-dock-orbit-caption">{caption}</span>}
      </div>
    </figure>
  );
}
