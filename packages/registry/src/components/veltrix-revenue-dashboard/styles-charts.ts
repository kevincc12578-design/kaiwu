export const VELTRIX_CHARTS_CSS = `
  /* ── NRR Card ── */
  .vx-nrr {
    isolation: isolate; overflow: hidden; justify-content: space-between; gap: 10px;
    padding: 18px 20px; background-color: var(--vx-surface);
    background-image: radial-gradient(122% 94% at 64% 116%, var(--retention-glow) 0%, color-mix(in srgb, var(--retention-glow) 40%, transparent) 44%, transparent 74%);
  }
  .vx-nrr h2 {
    font-family: var(--vx-font-display); font-size: 1.15rem; font-style: italic;
    font-weight: 700; letter-spacing: -0.02em; color: var(--vx-ink);
  }
  .vx-nrr-label { color: color-mix(in srgb, var(--vx-ink) 74%, var(--vx-muted)); font-size: 0.76rem; }
  .vx-nrr .vx-kpi-val {
    margin-block-start: 4px; font-size: clamp(2.15rem, 3vw, 2.85rem);
    font-weight: 420; letter-spacing: -0.035em;
  }
  .vx-nrr .vx-fraction { opacity: 0.64; }
  .vx-nrr .vx-chip {
    background-color: rgb(255 255 255 / 11%); backdrop-filter: blur(8px);
    color: var(--vx-ink); font-weight: 500;
  }
  html[data-theme="light"] .vx-nrr .vx-chip { background-color: rgb(20 21 23 / 8%); }
  html[data-layout="analyst"] .vx-nrr .vx-kpi-val { font-size: clamp(1.9rem, 2.5vw, 2.45rem); }

  /* ── Pipeline Breakdown ── */
  .vx-pipeline { gap: 12px; padding: 18px 18px 16px; }
  .vx-pipeline-body {
    display: grid; align-content: space-between; gap: 14px; flex: 1; min-inline-size: 0;
  }
  .vx-gauge {
    position: relative; justify-self: center; align-self: center;
    inline-size: min(100%, 248px); margin-block-start: 4px; min-inline-size: 0;
  }
  .vx-gauge svg { display: block; inline-size: 100%; block-size: auto; overflow: visible; }
  .vx-gauge-track { stroke: color-mix(in srgb, var(--vx-border) 86%, transparent); }
  .vx-gauge-inner { stroke: url(#vx-gauge-shade); }
  .vx-gauge-tone-0 { color: var(--vx-accent); }
  .vx-gauge-tone-1 { color: var(--vx-accent-soft); }
  .vx-gauge-tone-2 { color: var(--vx-accent-tier2); }
  .vx-gauge-tone-3 { color: color-mix(in srgb, var(--vx-danger) 76%, var(--vx-accent) 24%); }
  .vx-gauge-arc {
    stroke: currentColor;
    transition: stroke-dasharray 440ms var(--vx-ease), stroke-dashoffset 440ms var(--vx-ease), color 440ms var(--vx-ease);
  }
  .vx-gauge-readout {
    position: absolute; inset: auto 0 6%; display: grid;
    justify-items: center; gap: 2px; text-align: center;
  }
  .vx-gauge-readout .vx-kpi-val {
    font-size: clamp(1.48rem, 2.05vw, 1.85rem); font-weight: 450; letter-spacing: -0.03em;
  }
  .vx-gauge-readout .vx-muted { font-size: 0.7rem; }
  .vx-pipeline-key { display: grid; gap: 0; min-inline-size: 0; }
  .vx-pipeline-key > div {
    display: flex; align-items: baseline; justify-content: space-between;
    gap: 8px; min-inline-size: 0; padding: 6px 4px; font-size: 0.74rem;
    border-bottom: 1px solid color-mix(in srgb, var(--vx-border) 62%, transparent);
  }
  .vx-pipeline-key > div:last-child { border-bottom-color: transparent; }
  .vx-pipeline-key dt {
    display: flex; align-items: center; min-inline-size: 0;
    color: color-mix(in srgb, var(--vx-ink) 84%, var(--vx-muted)); overflow-wrap: anywhere;
  }
  .vx-pipeline-key dd { color: color-mix(in srgb, var(--vx-ink) 88%, var(--vx-muted)); font-size: 0.73rem; }
  .vx-dot {
    display: inline-block; flex: none; inline-size: 6px; block-size: 6px;
    border-radius: var(--vx-radius-pill); background-color: currentColor;
  }
  .vx-pipeline-key .vx-dot { margin-inline-end: 8px; }
  html[data-layout="analyst"] .vx-pipeline-body {
    grid-template-columns: minmax(0, 1.04fr) minmax(0, 0.92fr); align-items: center; gap: 20px;
  }
  html[data-layout="analyst"] .vx-pipeline-key { gap: 4px; }
  html[data-layout="analyst"] .vx-pipeline-key > div {
    padding: 7px 10px; border-bottom-color: transparent; border-radius: 8px;
    background-color: color-mix(in srgb, var(--vx-surface-elev) 48%, transparent);
  }

  /* ── Revenue Mix Stacked Bars & Crisp White Tooltip ── */
  .vx-revenue-mix { gap: 14px; padding: 18px 20px 16px; }
  .vx-chart-actions, .vx-feed-controls, .vx-dialog-actions {
    display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
  }
  .vx-revenue-figure {
    display: grid; grid-template-rows: minmax(210px, 1fr) auto; gap: 10px; flex: 1;
  }
  .vx-plot {
    position: relative; display: grid; grid-template-columns: max-content minmax(0, 1fr);
    column-gap: 10px; min-inline-size: 0; --axis-label-height: 24px;
  }
  .vx-axis, .vx-guide-lines {
    display: flex; flex-direction: column; justify-content: space-between;
    padding-block-end: var(--axis-label-height); pointer-events: none;
  }
  .vx-axis {
    align-items: flex-end; color: color-mix(in srgb, var(--vx-muted) 78%, transparent);
    font-size: 0.64rem; white-space: nowrap;
  }
  .vx-plot-area { display: grid; position: relative; min-inline-size: 0; }
  .vx-guide-lines { position: absolute; inset: 6px 0 0; }
  .vx-guide-lines span { border-top: 1px solid color-mix(in srgb, var(--vx-border) 46%, transparent); }
  .vx-columns {
    position: relative; display: grid;
    grid-template-columns: repeat(var(--month-count, 6), minmax(0, 1fr));
    column-gap: clamp(6px, 0.95vw, 14px); padding-inline: 4px; min-inline-size: 0;
  }
  .vx-columns[data-count="12"] { column-gap: clamp(2px, 0.42vw, 6px); padding-inline: 0; }
  .vx-month {
    display: grid; grid-template-rows: minmax(0, 1fr) var(--axis-label-height);
    gap: 0; min-inline-size: 0; border-radius: 8px;
    transition: opacity 180ms var(--vx-ease);
  }
  .vx-stack {
    display: flex; flex-direction: column-reverse; justify-content: flex-start;
    align-items: center; gap: 3px; min-block-size: 0;
  }
  .vx-bar {
    flex: none; inline-size: min(88%, 56px);
    block-size: calc((100% - 9px) * var(--segment-ratio, 0));
    border-radius: 7.5px;
    transition: block-size 460ms var(--vx-ease), background-color 460ms var(--vx-ease);
  }
  .vx-columns[data-count="12"] .vx-bar { inline-size: min(92%, 34px); border-radius: 5px; }
  .vx-bar-enterprise { background-color: var(--vx-accent-soft); }
  .vx-bar-midmarket { background-color: var(--vx-accent-tier2); }
  .vx-bar-growth { background-color: var(--vx-accent-tier3); }
  .vx-bar-starter { background-color: var(--vx-accent-tier4); }
  .vx-month-label {
    align-self: end; color: var(--vx-muted); font-size: 0.68rem; white-space: nowrap;
    transition: color 180ms var(--vx-ease);
  }
  .vx-columns[data-count="12"] .vx-month-label { font-size: 0.6rem; }
  .vx-columns[data-active="true"] .vx-month:not([data-active]) { opacity: 0.36; }
  .vx-month[data-active] .vx-month-label { color: var(--vx-ink); font-weight: 500; }
  .vx-revenue-legend {
    display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 16px;
    color: var(--vx-muted); font-size: 0.7rem;
  }
  .vx-revenue-legend li { display: flex; align-items: center; gap: 6px; }
  .vx-tooltip {
    position: absolute; z-index: 3; inline-size: min(176px, calc(100% - 16px));
    padding: 11px 13px; border-radius: 13px; background-color: #FFFFFF;
    color: var(--vx-ink-dark); box-shadow: 0 14px 36px rgb(0 0 0 / 42%);
    font-size: 0.71rem; pointer-events: none;
  }
  .vx-tooltip strong { font-size: 0.75rem; font-weight: 650; letter-spacing: -0.01em; }
  .vx-tooltip dl { display: grid; gap: 3px; margin-block-start: 7px; }
  .vx-tooltip dl > div { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; }
  .vx-tooltip dt { display: inline-flex; align-items: center; color: #50535A; }
  .vx-tooltip dd { font-weight: 600; color: var(--vx-ink-dark); }
  .vx-tooltip dt .vx-dot { margin-inline-end: 6px; }
`;
