import React from 'react';

export interface OrbitProgressGraphicProps {
  readonly percent: number;
  readonly size?: number;
  readonly strokeWidth?: number;
  readonly trackColor?: string;
  readonly valueColor?: string;
  readonly pointColor?: string;
  readonly className?: string;
  readonly pointClassName?: string;
}

export function orbitPercent(percent: number): number {
  return Number.isNaN(percent) ? 0 : Math.min(100, Math.max(0, percent));
}

export function orbitSize(size = 128): number {
  return Number.isFinite(size) ? Math.max(1, size) : 128;
}

/** Decorative SVG only. The host owns the accessible value, EU identity and theme. */
export function OrbitProgressGraphic({
  percent,
  size,
  strokeWidth = 7,
  trackColor = 'currentColor',
  valueColor = 'currentColor',
  pointColor = valueColor,
  className,
  pointClassName,
}: OrbitProgressGraphicProps): React.ReactElement {
  const progress = orbitPercent(percent);
  const dimension = orbitSize(size);
  const weight = Math.min(dimension / 4, Math.max(0.2, Number.isFinite(strokeWidth) ? strokeWidth : 7));
  const center = dimension / 2;
  const radius = center - weight;
  const angle = (progress / 100) * 2 * Math.PI - Math.PI / 2;
  const visibility = progress === 0 ? 'hidden' : undefined;

  return (
    <svg
      className={className}
      width={dimension}
      height={dimension}
      viewBox={`0 0 ${dimension} ${dimension}`}
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx={center} cy={center} r={radius} stroke={trackColor} strokeWidth={weight} />
      <circle
        cx={center}
        cy={center}
        r={radius}
        pathLength="100"
        stroke={valueColor}
        strokeWidth={weight}
        strokeLinecap="round"
        strokeDasharray={`${progress} 100`}
        transform={`rotate(-90 ${center} ${center})`}
        visibility={visibility}
      />
      <circle
        className={pointClassName}
        cx={center + radius * Math.cos(angle)}
        cy={center + radius * Math.sin(angle)}
        r={weight / 2}
        fill="currentColor"
        style={{ color: pointColor }}
        visibility={visibility}
      />
    </svg>
  );
}
