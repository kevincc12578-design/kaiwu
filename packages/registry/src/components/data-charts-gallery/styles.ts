import { CHART_SLOW_FACTOR, DATA_CHARTS_THEME_CSS } from './data-charts-theme.js';

export const DATA_CHARTS_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;

@layer reset {
  body:has(.dc-root) { margin: 0; }
  .dc-root, .dc-root *, .dc-root *::before, .dc-root *::after { box-sizing: border-box; }
  .dc-root :where(h1, h2, p, figure, pre, dl, dd) { margin: 0; }
}

${DATA_CHARTS_THEME_CSS}

@layer base-layout {
  .dc-root {
    --dc-blue: #4c63ff;
    --dc-violet: #9e5ef0;
    --dc-pink: #f16795;
    --dc-gold: #fbbc52;
    --dc-color-halo: color-mix(in srgb, var(--dc-accent) 65%, var(--dc-violet));
    --dc-canvas-width: 780px;
    --kw-ink: var(--dc-ink);
    --kw-ink-muted: var(--dc-muted);
    --kw-font-mono: var(--dc-font-mono);
    --kw-font-sans: var(--dc-font-body);
    --kw-dock-dur: var(--dc-tempo);
    width: 100%; min-width: 0; min-height: 100vh; padding: 18px var(--dc-gutter) 42px;
    background: radial-gradient(ellipse 780px 340px at 50% 0%, color-mix(in srgb, var(--dc-violet) 12%, transparent), transparent 72%), var(--dc-bg);
    color: var(--dc-ink); text-align: left; font: 400 13.5px/1.45 var(--dc-font-body);
  }
  .dc-root[data-layout="spotlight"] { --dc-canvas-width: 880px; --dc-plot-height: 465px; }
  .dc-root[data-layout="compact"] { --dc-canvas-width: 660px; --dc-plot-height: 349px; --dc-gap: 10px; }
  .dc-root[data-slow="true"] { --dc-slow-scale: ${CHART_SLOW_FACTOR}; }
  .dc-root :where(button, a, [tabindex]):focus-visible { outline: 2px solid var(--dc-accent); outline-offset: 2px; }
  .dc-root button { cursor: pointer; }
  .dc-root button:disabled { cursor: default; }

  .dc-skip {
    position: fixed; top: -60px; left: 16px; z-index: 5; padding: 8px 14px; border-radius: 8px;
    background: var(--dc-ink); color: var(--dc-bg); font: 700 11px/1.45 var(--dc-font-mono); text-decoration: none;
  }
  .dc-skip:focus { top: 12px; }
  .dc-container { max-width: 1220px; margin-inline: auto; display: flex; flex-direction: column; gap: calc(var(--dc-gap) + 6px); }

  .dc-topbar, .dc-hero, .dc-card, .dc-index, .dc-dialog {
    background: var(--dc-panel); border: 1px solid var(--dc-line); border-radius: var(--dc-radius);
  }
  .dc-topbar {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--dc-gap);
    padding: 12px 16px; background: color-mix(in srgb, var(--dc-panel) 90%, transparent); backdrop-filter: blur(12px);
  }
  .dc-mast { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .dc-mast h1 { font-size: var(--dc-title-size); font-weight: 700; letter-spacing: -0.03em; line-height: 1.08; }
  .dc-summary, .dc-hero-caption p {
    color: var(--dc-muted); font: 400 11px/1.45 var(--dc-font-mono); letter-spacing: .16em;
  }
  .dc-summary [data-glyph-value], .dc-summary [data-glyph-value] > div,
  .dc-counter [data-glyph-value], .dc-counter [data-glyph-value] > div {
    display: inline !important; width: auto !important; min-height: 0 !important; padding: 0 !important;
    border: 0 !important; box-shadow: none !important; background: none !important;
  }
  .dc-summary [data-glyph-value] > header, .dc-counter [data-glyph-value] > header { display: none !important; }
  .dc-summary [data-glyph-value] { margin-inline: 1ch; }
  .dc-summary .kw-egr-readout, .dc-counter .kw-egr-readout { color: inherit !important; font: inherit !important; letter-spacing: inherit !important; }

  .dc-controls, .dc-actions, .dc-clock, .dc-index-head, .dc-dialog-head, .dc-dialog-actions {
    display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-width: 0;
  }
  .dc-controls { flex: 1 1 auto; justify-content: space-between; }
  .dc-root .dc-filter {
    display: flex; flex-wrap: wrap; gap: 4px; padding: 0; border: 0; background: none; margin-inline: auto;
  }
  .dc-filter .kw-rg-dock-segment-indicator { display: none; }
  .dc-filter .kw-rg-dock-segment {
    min-height: 0; padding: 6px 11px; border: 1px solid transparent; border-radius: 9px;
    background: transparent; color: var(--dc-muted); font: 600 12.5px Arial, sans-serif;
    transition: border-color var(--dc-tempo) var(--dc-ease);
  }
  .dc-filter .kw-rg-dock-segment:hover { color: var(--dc-ink); background: var(--dc-raised); }
  .dc-filter .kw-rg-dock-segment[aria-selected="true"] {
    color: var(--dc-ink); border-color: color-mix(in srgb, var(--dc-line), var(--dc-muted) 22%);
    background: linear-gradient(135deg, color-mix(in srgb, var(--dc-blue) 24%, var(--dc-panel)),
      color-mix(in srgb, var(--dc-pink) 22%, var(--dc-panel)), color-mix(in srgb, var(--dc-gold) 22%, var(--dc-panel)));
  }
  .dc-button {
    display: inline-flex; align-items: center; gap: 7px; padding: 6px 11px;
    border: 1px solid var(--dc-line); border-radius: 9px; background: var(--dc-panel); color: var(--dc-ink);
    font: 600 12px Arial, sans-serif;
    transition: border-color var(--dc-tempo) ease;
  }
  .dc-button:not(:disabled):hover, .dc-step:hover { border-color: var(--dc-accent); }
  .dc-button[aria-pressed="true"] {
    border-color: color-mix(in srgb, var(--dc-accent) 58%, var(--dc-line));
    box-shadow: 0 0 18px color-mix(in srgb, var(--dc-color-halo) 16%, transparent);
  }
  .dc-button code {
    padding: 1px 5px; border-radius: 5px; background: var(--dc-raised); color: var(--dc-accent);
    font: 700 11px/1 var(--dc-font-mono);
  }
  .dc-led { display: block; width: 6px; height: 6px; border-radius: 50%; background: var(--dc-muted); }
  [aria-pressed="true"] > .dc-led {
    background: linear-gradient(135deg, var(--dc-blue), var(--dc-pink), var(--dc-gold));
    box-shadow: 0 0 8px var(--dc-color-halo);
  }

  .dc-stage { display: flex; flex-direction: column; gap: calc(var(--dc-gap) + 4px); min-width: 0; }
  .dc-hero {
    display: flex; flex-direction: column; gap: 14px; padding: 18px 22px 16px;
    background: radial-gradient(circle at 50% 42%, color-mix(in srgb, var(--dc-violet) 7%, var(--dc-panel)), var(--dc-panel) 64%);
  }
  .dc-hero-canvas-wrap {
    position: relative; width: 100%; max-width: min(var(--dc-canvas-width), calc(var(--dc-plot-height) * 720 / 380)); margin-inline: auto;
  }
  .dc-plot, .dc-mini { width: 100%; height: auto; display: block; }
  .dc-plot { overflow: visible; }
  .dc-guide { pointer-events: none; }
  .dc-guide :is(path, circle) { fill: none; stroke: var(--dc-grid); stroke-width: 1; stroke-dasharray: 3 4; }
  .dc-guide text { fill: var(--dc-muted); font: 400 10.5px var(--dc-font-mono); }
  .dc-datum { cursor: crosshair; }
  .dc-datum:hover { filter: brightness(1.18); }
  .dc-donut-label, .dc-callout { pointer-events: none; }
  .dc-donut-label text:first-child, .dc-mini-total { fill: var(--dc-ink); font-size: 32px; font-weight: 700; }
  .dc-donut-label text:last-child { fill: var(--dc-muted); font: 400 10px var(--dc-font-mono); letter-spacing: 2px; }
  .dc-callout path { stroke: var(--dc-ink); stroke-opacity: .82; stroke-width: 1.2; }
  .dc-callout circle { fill: var(--dc-bg); stroke: var(--dc-ink); stroke-width: 2; }
  .dc-tooltip {
    position: absolute; transform: translate(-50%, -50%);
    display: inline-flex; align-items: center; gap: 7px; padding: 5px 12px;
    border-radius: 999px; background: #fff; color: #09090d;
    font: 700 11.5px/1.45 var(--dc-font-mono); white-space: nowrap; pointer-events: none;
    box-shadow: 0 6px 20px #0008, 0 0 18px #ffffff40;
  }
  .dc-tooltip i { width: 3px; height: 3px; border-radius: 50%; background: #8a8d9e; }
  .dc-root[data-low-gpu="true"] .dc-topbar { backdrop-filter: none; }
  .dc-root[data-low-gpu="true"] :is(.dc-hero-marks, .dc-datum) { filter: none; }

  .dc-hero-meta { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: end; gap: 10px; }
  .dc-hero-caption h2 { font-size: 28px; line-height: 1.1; letter-spacing: -0.025em; }
  .dc-hero-caption p { margin-top: 4px; }
  .dc-pager { display: flex; align-items: center; gap: 10px; }
  .dc-step {
    width: 28px; height: 28px; padding: 0; display: grid; place-items: center; border-radius: 8px;
    border: 1px solid var(--dc-line); background: var(--dc-panel); color: var(--dc-ink); font: 400 13px Arial, sans-serif;
  }
  .dc-counter {
    min-width: 58px; display: flex; align-items: center; justify-content: center; gap: 1ch;
    color: var(--dc-muted); font: 400 13px/1.45 var(--dc-font-mono); white-space: nowrap;
  }
  .dc-counter [data-glyph-value] { color: var(--dc-ink); font-weight: 700; }

  .dc-timeline { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 6px; }
  .dc-timeline button { height: 12px; padding: 5px 0 4px; border: 0; background: none; }
  .dc-timeline i {
    position: relative; display: block; height: 3px; border-radius: 99px; background: var(--dc-track);
    transition: background-color var(--dc-tempo) ease;
  }
  .dc-timeline button:hover i { background: var(--dc-muted); }
  .dc-timeline button[aria-pressed="true"] i { background: color-mix(in srgb, var(--dc-ink) 24%, var(--dc-panel)); }
  .dc-time-fill {
    position: absolute; inset: 0; border-radius: inherit; background: var(--dc-ink);
    box-shadow: 0 0 9px color-mix(in srgb, var(--dc-ink) 45%, transparent); transform-origin: left center;
  }
  .dc-time-fill[data-touring="true"] {
    animation: dc-cycle-progress calc(var(--dc-cycle-interval) * var(--dc-slow-scale)) linear infinite;
  }
  @keyframes dc-cycle-progress { from { transform: scaleX(0); } to { transform: scaleX(1); } }

  .dc-gallery-band { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--dc-gap); }
  .dc-card {
    position: relative; min-width: 0;
    background: linear-gradient(180deg, var(--dc-raised), var(--dc-panel));
    transition: border-color var(--dc-tempo) ease, box-shadow var(--dc-tempo) ease;
  }
  .dc-card:hover { border-color: var(--dc-muted); }
  .dc-card[data-active="true"] {
    border-color: color-mix(in srgb, var(--dc-accent) 68%, var(--dc-panel));
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--dc-pink) 35%, transparent), 0 12px 26px #0004;
  }
  .dc-pick {
    width: 100%; min-width: 0; height: 100%; display: flex; flex-direction: column; gap: 6px;
    padding: 10px 12px 11px; border: 0; border-radius: inherit; background: none; color: var(--dc-ink); text-align: left;
    font: inherit;
  }
  .dc-card-no, .dc-card-caption span { color: var(--dc-muted); font: 400 11px/1.45 var(--dc-font-mono); }
  .dc-card-no { display: flex; align-items: center; min-height: 20px; }
  .dc-mini-wrap { width: 100%; flex: 1; min-height: 126px; display: grid; place-items: center; }
  .dc-root[data-layout="compact"] .dc-mini-wrap { min-height: 0; }
  .dc-card-caption { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; min-width: 0; }
  .dc-card-caption strong { font-size: 13px; }
  .dc-card-caption span { font-size: 9px; letter-spacing: .08em; text-align: right; }
  .dc-inspect {
    position: absolute; top: 10px; right: 12px; width: 20px; height: 20px; padding: 0; display: grid; place-items: center;
    border-radius: 6px; border: 1px solid transparent; background: transparent; color: var(--dc-muted); font: 400 11px Arial, sans-serif;
  }
  .dc-inspect:hover { background: var(--dc-panel); border-color: var(--dc-line); color: var(--dc-ink); }

  .dc-index { display: flex; flex-direction: column; gap: 14px; padding: 16px; }
  .dc-index-head, .dc-dialog-head { justify-content: space-between; }
  .dc-index-head h2 { font-size: 16px; }
  .dc-families { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--dc-gap); }
  .dc-family {
    min-width: 0; padding: 14px; display: flex; flex-direction: column; gap: 6px; text-align: left;
    border: 1px solid var(--dc-line); border-radius: 12px; background: var(--dc-raised); color: var(--dc-ink); font: inherit;
    transition: border-color var(--dc-tempo) ease;
  }
  .dc-family:is(:hover, [aria-pressed="true"]) { border-color: var(--dc-accent); }
  .dc-family span { color: var(--dc-muted); font-size: 12px; }

  .dc-dialog { width: min(560px, 92vw); padding: 18px; color: var(--dc-ink); }
  .dc-dialog::backdrop { background: rgba(0, 0, 0, .8); }
  .dc-dialog-head { align-items: start; margin-bottom: 14px; }
  .dc-dialog-head span { color: var(--dc-muted); font: 400 11px var(--dc-font-mono); letter-spacing: .12em; }
  .dc-dialog-head h2 { font-size: 17px; }
  .dc-dialog-stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-bottom: 12px; }
  .dc-dialog-stats div { padding: 10px; border: 1px solid var(--dc-line); border-radius: 10px; background: var(--dc-raised); }
  .dc-dialog-stats dt { color: var(--dc-muted); font-size: 11px; }
  .dc-dialog-stats dd { color: var(--dc-accent); font: 400 11px/1.45 var(--dc-font-mono); }
  .dc-dialog pre {
    max-height: 180px; overflow: auto; padding: 10px 12px; border: 1px solid var(--dc-line); border-radius: 10px;
    background: var(--dc-bg); color: var(--dc-ink); font: 400 11px/1.45 var(--dc-font-mono); white-space: pre-wrap; overflow-wrap: anywhere;
  }
  .dc-dialog-actions { margin-top: 14px; justify-content: flex-end; }
  .dc-toast { position: fixed; right: 16px; bottom: 16px; z-index: 5; pointer-events: none; }
  .dc-toast:not(:empty) {
    padding: 8px 12px; border: 1px solid var(--dc-line); border-radius: 9px; background: var(--dc-accent); color: var(--dc-accent-ink);
  }

  @media (max-width: 1020px) {
    .dc-controls { flex-basis: 100%; }
    .dc-root .dc-filter { margin-inline: 0; }
    .dc-gallery-band { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .dc-families { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 740px) {
    .dc-root { padding: 12px 12px 32px; }
    .dc-topbar { padding-inline: 12px; }
    .dc-gallery-band { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .dc-families, .dc-dialog-stats { grid-template-columns: minmax(0, 1fr); }
    .dc-hero { padding: 12px; }
    .dc-hero-caption h2 { font-size: 22px; }
    .dc-pick { padding-inline: 9px; }
    .dc-inspect { right: 9px; }
    .dc-mini-wrap { min-height: 82px; }
  }
  .dc-root[data-reduced-motion="true"] *, .dc-root[data-reduced-motion="true"] *::before,
  .dc-root[data-reduced-motion="true"] *::after { animation: none !important; transition: none !important; }
  @media (prefers-reduced-motion: reduce) {
    .dc-root *, .dc-root *::before, .dc-root *::after { animation: none !important; transition: none !important; }
  }
}
`;
