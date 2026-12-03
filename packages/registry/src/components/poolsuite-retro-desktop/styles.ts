import { POOLSUITE_THEME_CSS, POOLSUITE_TRANSITION_MS } from './poolsuite-theme.js';

export const POOLSUITE_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;

@layer reset {
  body:has(.ps-root) { margin: 0; }
  .ps-root, .ps-root *, .ps-root *::before, .ps-root *::after { box-sizing: border-box; }
  .ps-root :where(h1, h2, p, ul, figure, dl, dd) { margin: 0; }
  .ps-root ul { list-style: none; padding: 0; }
  .ps-root button { font: inherit; color: inherit; cursor: pointer; }
}

${POOLSUITE_THEME_CSS}

@layer base-layout {
  .ps-root {
    --ps-tint-ink: #090707;
    --kw-ink: var(--ps-ink);
    --kw-ink-muted: var(--ps-muted);
    --kw-font-mono: var(--ps-font-mono);
    --kw-dock-dur: ${POOLSUITE_TRANSITION_MS}ms;
    width: 100%; min-width: 0; min-height: 100vh; padding: 14px var(--ps-gutter);
    background-color: var(--ps-canvas);
    background-image: radial-gradient(color-mix(in srgb, var(--ps-line) 14%, transparent) 1px, transparent 1px);
    background-size: 16px 16px;
    color: var(--ps-ink); font: 400 13px var(--ps-font-body); text-align: left;
  }
  .ps-root :where(button, a):focus-visible { outline: 2px solid var(--ps-signal); outline-offset: 2px; }
  .ps-skip {
    position: absolute; top: -48px; left: 16px; z-index: 5; padding: 5px 10px;
    border: 2px solid var(--ps-line); background: var(--ps-panel); color: var(--ps-ink); text-decoration: none;
  }
  .ps-skip:focus { top: 8px; }
  .ps-desktop {
    width: 100%; max-width: var(--ps-maxw); min-height: calc(100vh - 28px); margin-inline: auto;
    display: flex; flex-direction: column; gap: var(--ps-gap);
  }
  .ps-menubar, .ps-window, .ps-queue, .ps-dialog {
    border: 2px solid var(--ps-line); border-radius: var(--ps-radius); background: var(--ps-panel);
    box-shadow: 4px 4px 0 var(--ps-line);
  }
  .ps-menubar {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
    gap: var(--ps-gap); padding: 8px 14px; box-shadow: 3px 3px 0 var(--ps-line);
  }
  .ps-menu-left, .ps-menu-right { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
  .ps-menu-left h1 { font: 700 16px var(--ps-font-display); letter-spacing: -0.02em; }
  .ps-sun {
    width: 24px; height: 24px; display: grid; place-items: center;
    border: 2px solid var(--ps-line); border-radius: 3px; background: var(--ps-tint);
    color: var(--ps-tint-ink); font-size: 14px;
  }
  .ps-menu-item, .ps-clock { font-size: 12px; }
  .ps-menu-item { color: var(--ps-muted); }
  .ps-clock { font-weight: 700; }
  .ps-root .ps-theme-tabs { display: inline-flex; flex-wrap: wrap; gap: 6px; padding: 0; border: 0; background: none; }
  .ps-theme-tabs .kw-rg-dock-segment-indicator { display: none; }
  .ps-theme-tabs .kw-rg-dock-segment, .ps-button, .ps-filter {
    min-height: 0; padding: 5px 12px; border: 2px solid var(--ps-line); border-radius: var(--ps-radius);
    background: var(--ps-panel); color: var(--ps-ink); font: 400 12px var(--ps-font-mono);
  }
  .ps-theme-tabs .kw-rg-dock-segment { padding: 4px 11px; background: var(--ps-canvas); transition: box-shadow ${POOLSUITE_TRANSITION_MS}ms ease; }
  .ps-theme-tabs .kw-rg-dock-segment[aria-selected="true"] {
    background: var(--ps-tint); color: var(--ps-tint-ink); box-shadow: 2px 2px 0 var(--ps-line); font-weight: 700;
  }
  .ps-button {
    box-shadow: 2px 2px 0 var(--ps-line);
    transition: box-shadow ${POOLSUITE_TRANSITION_MS}ms var(--ps-ease);
  }
  .ps-button:hover { box-shadow: 3px 3px 0 var(--ps-line); }
  .ps-button:active { box-shadow: 1px 1px 0 var(--ps-line); }
  .ps-button.ps-primary, .ps-filter[aria-pressed="true"] { background: var(--ps-accent); color: var(--ps-accent-ink); font-weight: 700; }

  .ps-stage { min-width: 0; flex: 1 1 auto; display: flex; flex-direction: column; gap: var(--ps-gap); }
  .ps-windows-stage {
    flex: 1 1 auto; display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: var(--ps-gap); align-items: stretch;
  }
  .ps-root .ps-dock {
    display: flex; flex-direction: column; justify-content: flex-start; align-items: stretch; gap: 0;
    width: 100%; padding: 6px 0 0; border: 0; box-shadow: none; background: none;
    color: var(--ps-ink); font: 700 11px var(--ps-font-mono); backdrop-filter: none; -webkit-backdrop-filter: none;
  }
  .ps-dock .kw-rg-dock-nav, .ps-dock .kw-rg-dock-group { display: flex; flex-direction: column; gap: 14px; }
  .ps-dock[data-dock-mode] .kw-rg-dock-route {
    display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px 6px;
    width: 100%; min-width: 0; border: 2px solid transparent; border-radius: var(--ps-radius);
    background: transparent; color: var(--ps-ink); text-align: center;
  }
  .ps-dock[data-dock-mode] .kw-rg-dock-route:is(:hover, :focus-visible) { border-color: var(--ps-line); background: var(--ps-panel); }
  .ps-dock[data-dock-mode] .kw-rg-dock-label { display: block; flex: none; overflow: visible; }
  .ps-dock .kw-rg-dock-icon { font-size: 26px; line-height: 1; width: auto; height: auto; flex: none; }
  .ps-dock[data-dock-mode] .kw-rg-dock-tip, .ps-dock .kw-rg-dock-backplate { display: none; }

  .ps-windows { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--ps-gap); }
  .ps-window {
    min-width: 0; display: flex; flex-direction: column;
    transition: box-shadow ${POOLSUITE_TRANSITION_MS}ms ease;
  }
  .ps-window[data-front="true"] { box-shadow: 6px 6px 0 var(--ps-line); }
  .ps-titlebar {
    display: flex; align-items: center; gap: 8px; padding: 6px 9px; min-width: 0;
    border-radius: 2px 2px 0 0; border-bottom: 2px solid var(--ps-line); background: var(--ps-canvas);
  }
  .ps-window[data-front="true"] .ps-titlebar { background: var(--ps-tint); color: var(--ps-tint-ink); }
  .ps-close-box { width: 12px; height: 12px; border: 2px solid var(--ps-line); background: var(--ps-panel); flex: none; }
  .ps-titlebar h2 {
    flex: 1; min-width: 0; text-align: center; font: 700 12px var(--ps-font-mono);
    background: repeating-linear-gradient(0deg, color-mix(in srgb, var(--ps-line) 22%, transparent) 0 1px, transparent 1px 3px);
  }
  .ps-titlebar h2 span { padding-inline: 8px; background: var(--ps-canvas); }
  .ps-window[data-front="true"] .ps-titlebar h2 span { background: var(--ps-tint); }
  .ps-window-body { min-width: 0; flex: 1 1 auto; display: flex; flex-direction: column; gap: 11px; padding: 13px; }
  .ps-cassette {
    padding: 10px 12px; border: 2px solid var(--ps-line); border-radius: var(--ps-radius);
    background: var(--ps-tint); color: var(--ps-tint-ink); display: flex; flex-direction: column; gap: 8px;
  }
  .ps-track strong { display: block; font-size: 14px; }
  .ps-track span { font-size: 11px; }
  .ps-reels {
    display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 10px;
    border: 2px solid var(--ps-line); background: var(--ps-panel); color: var(--ps-ink);
    font-size: 10.5px; font-weight: 700; letter-spacing: 0.06em;
  }
  .ps-reels i { width: 18px; height: 18px; flex: none; border: 3px dashed var(--ps-line); border-radius: 50%; }
  .ps-chart { display: block; width: 100%; height: auto; }
  .ps-transport { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; margin-top: auto; }
  .ps-transport .ps-primary { min-width: 60px; }

  .ps-stat-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
  .ps-listeners { display: flex; align-items: baseline; gap: 0.6ch; font-size: 17px; }
  .ps-listeners [data-glyph-value], .ps-listeners [data-glyph-value] > div {
    display: inline !important; width: auto !important; min-height: 0 !important; padding: 0 !important;
    border: 0 !important; background: none !important; box-shadow: none !important;
  }
  .ps-listeners [data-glyph-value] > header { display: none !important; }
  .ps-listeners .kw-egr-readout { color: var(--ps-ink) !important; font: 700 17px var(--ps-font-mono) !important; letter-spacing: normal !important; }
  .ps-growth {
    padding: 2px 7px; border: 1.5px solid var(--ps-line); background: var(--ps-tint); color: var(--ps-tint-ink);
    font-size: 10.5px; font-weight: 700;
  }
  .ps-genre { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
  .ps-donut { display: block; width: 92px; height: 92px; flex: none; }
  .ps-donut circle { transition: opacity ${POOLSUITE_TRANSITION_MS}ms ease; }
  .ps-legend-gauge { display: none; }
  .ps-legend { flex: 1; min-width: 100px; display: grid; gap: 5px; font-size: 11.5px; }
  .ps-legend div, .ps-legend dt { display: flex; align-items: center; gap: 6px; }
  .ps-legend dd { margin-left: auto; font-weight: 700; }
  .ps-legend-dot { display: block; width: 9px; height: 9px; border: 1.5px solid var(--ps-line); flex: none; }
  .ps-legend-dot.vx-gauge-tone-0 { background: var(--ps-tint); }
  .ps-legend-dot.vx-gauge-tone-1 { background: var(--ps-accent); }
  .ps-legend-dot.vx-gauge-tone-2 { background: var(--ps-muted); }

  .ps-cache-heading { display: flex; justify-content: space-between; gap: 8px; margin-top: 4px; font-size: 11px; font-weight: 700; }
  .ps-heat { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 5px; }
  .ps-heat span {
    display: grid; place-items: center; height: 24px; border: 1.5px solid var(--ps-line);
    background: var(--ps-canvas); font-size: 10px; font-weight: 700;
  }
  .ps-heat span[data-level="2"] { background: var(--ps-tint); color: var(--ps-tint-ink); }
  .ps-heat span[data-level="3"] { background: var(--ps-accent); color: var(--ps-accent-ink); }
  .ps-mini-list { display: grid; gap: 6px; margin-top: auto; padding-top: 8px; border-top: 1.5px dashed var(--ps-line); }
  .ps-mini-list div {
    display: flex; justify-content: space-between; gap: 8px; padding: 4px 8px;
    border: 1.5px solid var(--ps-line); background: var(--ps-canvas); font-size: 11px;
  }
  .ps-mini-list dd { font-weight: 700; text-align: right; }

  .ps-queue { display: flex; flex-direction: column; padding: 12px 14px; gap: 10px; }
  .ps-queue-tools, .ps-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .ps-queue-tools { justify-content: space-between; gap: 10px; }
  .ps-filters h2 { font-size: 13px; }
  .ps-filter { padding: 3px 10px; background: var(--ps-canvas); }
  .ps-channels { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--ps-gap); }
  .ps-root .ps-channel {
    width: 100%; height: 100%; min-width: 0; padding: 10px 12px; display: flex; flex-direction: column; gap: 5px;
    border: 2px solid var(--ps-line); border-radius: var(--ps-radius); background: var(--ps-raised); text-align: left;
  }
  .ps-channel-meta {
    width: 100%; display: flex; justify-content: space-between; gap: 6px;
    font-size: 11px; color: var(--ps-muted);
  }
  .ps-channel-listeners { font-size: 11px; }
  .ps-channel:not([aria-pressed="true"]):hover { border-color: var(--ps-good); }
  .ps-filter:not([aria-pressed="true"]):focus-visible { outline-color: var(--ps-warn); }
  .ps-root .ps-channel[aria-pressed="true"] { background: var(--ps-tint); color: var(--ps-tint-ink); box-shadow: 2px 2px 0 var(--ps-line); }
  .ps-channel[aria-pressed="true"] .ps-channel-meta { color: var(--ps-tint-ink); }

  .ps-dialog { width: min(440px, calc(100vw - 24px)); padding: 0; color: var(--ps-ink); box-shadow: 6px 6px 0 var(--ps-line); }
  .ps-dialog::backdrop { background: rgba(28, 25, 23, 0.55); }
  .ps-dialog-body { display: grid; gap: 10px; padding: 16px; }
  .ps-menu-readouts { display: grid; gap: 6px; }
  .ps-menu-readouts div { display: flex; justify-content: space-between; gap: 8px; }
  .ps-dialog-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; }
  .ps-toast { position: fixed; right: 16px; bottom: 16px; z-index: 5; pointer-events: none; }
  .ps-toast:not(:empty) { padding: 8px 12px; border: 2px solid var(--ps-line); background: var(--ps-panel); box-shadow: 3px 3px 0 var(--ps-line); }

  .ps-root[data-layout="deck"] .ps-windows { grid-template-columns: minmax(0, 1.35fr) repeat(2, minmax(0, 1fr)); }
  .ps-root[data-layout="compact"] { --ps-gap: 10px; }
  .ps-root[data-layout="compact"] .ps-queue { order: -1; }

  @media (max-width: 1120px) {
    .ps-windows-stage { grid-template-columns: minmax(0, 1fr); }
    .ps-dock .kw-rg-dock-group { flex-direction: row; flex-wrap: wrap; }
    .ps-dock[data-dock-mode] .kw-rg-dock-route { width: 84px; }
    .ps-root .ps-windows, .ps-root[data-layout="deck"] .ps-windows, .ps-channels { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .ps-root[data-layout="deck"] [data-window="cassette"] { grid-column: 1 / -1; }
    .ps-window { min-height: 320px; }
  }
  @media (max-width: 740px) {
    .ps-root { padding: 10px; }
    .ps-desktop { min-height: calc(100vh - 20px); }
    .ps-root .ps-windows, .ps-root[data-layout="deck"] .ps-windows, .ps-channels { grid-template-columns: minmax(0, 1fr); }
    .ps-menu-left, .ps-menubar { gap: 8px; }
    .ps-theme-tabs .kw-rg-dock-segment { padding-inline: 7px; }
  }
  .ps-root[data-reduced-motion="true"] *, .ps-root[data-reduced-motion="true"] *::before,
  .ps-root[data-reduced-motion="true"] *::after { animation: none !important; transition: none !important; }
  @media (prefers-reduced-motion: reduce) {
    .ps-root, .ps-root *, .ps-root *::before, .ps-root *::after { animation: none !important; transition: none !important; }
  }
}
`;
