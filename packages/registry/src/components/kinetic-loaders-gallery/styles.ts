import { buildKineticThemeCss } from './kinetic-theme.js';

const KINETIC_RESET_CSS = `@layer reset {
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    max-width: 100%;
    overflow-x: clip;
  }
  body {
    min-block-size: 100vh;
    background-color: var(--kl-bg);
    color: var(--kl-ink);
    font-family: var(--kl-font-sans);
    font-size: 13px;
    line-height: 1.45;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }
  h1, h2, h3, p, ul, ol, dl, dd, pre, figure { margin: 0; }
  ul, ol { padding: 0; list-style: none; }
  button, select { font: inherit; color: inherit; }
  button { cursor: pointer; }
  :focus-visible { outline: 2px solid var(--kl-accent); outline-offset: 2px; }
  [data-kw-highlighted="true"],
  [data-kaiwu-active="true"] {
    outline: 2px solid var(--kl-accent);
    outline-offset: -2px;
  }
}`;

const KINETIC_BASE_LAYOUT_CSS = `@layer base-layout {
  .kl-shell {
    min-block-size: 100vh;
    background-color: var(--kl-bg);
    color: var(--kl-ink);
    font-family: var(--kl-font-sans);
  }

  .kl-workspace {
    width: min(100% - 32px, 1440px);
    margin-inline: auto;
    padding-block: 0 18px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .kl-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px 14px;
    min-height: 58px;
    padding-block: 10px;
    border-bottom: 1px solid var(--kl-border);
  }

  .kl-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .kl-brand-mark {
    width: 30px;
    height: 30px;
    border-radius: var(--kl-radius-pill);
    background-color: var(--kl-invert-bg);
    color: var(--kl-invert-ink);
    display: grid;
    place-items: center;
    flex: none;
    font: 700 11px/1 var(--kl-font-mono);
  }

  .kl-brand h1 {
    font-family: var(--kl-font-display);
    font-size: 20px;
    font-weight: 700;
    line-height: 1;
    letter-spacing: -0.055em;
    color: var(--kl-ink);
    white-space: nowrap;
  }

  .kl-brand-sub {
    display: block;
    margin-top: 3px;
    font: 500 10.5px/1.2 var(--kl-font-mono);
    color: var(--kl-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .kl-segmented {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 3px;
    border: 1px solid var(--kl-border);
    border-radius: var(--kl-radius-pill);
    background-color: var(--kl-surface);
  }

  .kl-segmented button {
    min-height: 29px;
    padding: 4px 12px;
    border: 0;
    border-radius: var(--kl-radius-pill);
    background-color: transparent;
    color: var(--kl-muted);
    font: 600 11.5px/1.2 var(--kl-font-mono);
    white-space: nowrap;
    transition: background-color 180ms var(--kl-ease), color 180ms var(--kl-ease);
  }

  .kl-segmented button:hover {
    color: var(--kl-ink);
  }

  .kl-segmented button[aria-pressed="true"],
  .kl-segmented button[aria-current="page"] {
    background-color: var(--kl-invert-bg);
    color: var(--kl-invert-ink);
  }

  .kl-topbar-right {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 8px;
    min-width: 0;
    max-width: 100%;
  }

  .kl-palette-strip {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 3px 5px;
    border: 1px solid var(--kl-border);
    border-radius: var(--kl-radius-pill);
    background-color: var(--kl-surface);
  }

  .kl-palette-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 24px;
    padding: 2px 8px;
    border: 1px solid transparent;
    border-radius: var(--kl-radius-pill);
    background-color: transparent;
    color: var(--kl-muted);
    font: 500 10.5px/1.2 var(--kl-font-mono);
  }

  .kl-palette-btn[aria-pressed="true"] {
    background-color: var(--kl-surface-elev);
    border-color: var(--kl-border);
    color: var(--kl-ink);
    font-weight: 700;
  }

  .kl-swatch {
    width: 7px;
    height: 7px;
    border-radius: var(--kl-radius-pill);
    flex: none;
  }

  .kl-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 33px;
    padding: 5px 12px;
    border: 1px solid var(--kl-border);
    border-radius: var(--kl-radius-pill);
    background-color: var(--kl-surface);
    color: var(--kl-ink);
    font: 600 11.5px/1.2 var(--kl-font-mono);
    white-space: nowrap;
    transition: background-color 160ms var(--kl-ease), border-color 160ms var(--kl-ease);
  }

  .kl-btn:hover {
    background-color: var(--kl-surface-elev);
    border-color: var(--kl-accent);
  }

  .kl-btn.is-accent {
    background-color: var(--kl-accent);
    border-color: var(--kl-accent);
    color: var(--kl-accent-ink);
  }

  .kl-btn[aria-pressed="true"] {
    background-color: var(--kl-accent);
    border-color: var(--kl-accent);
    color: var(--kl-accent-ink);
  }

  .kl-clockbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px 14px;
    padding: 10px 14px;
    border: 1px solid var(--kl-border);
    border-radius: var(--kl-radius-card);
    background-color: var(--kl-surface);
  }

  .kl-curator-block {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .kl-curator-kicker {
    font: 700 10.5px/1.2 var(--kl-font-mono);
    color: var(--kl-accent-text);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .kl-curator-note {
    font-size: 12.5px;
    color: var(--kl-ink);
  }

  .kl-clock-controls {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .kl-compare-stage {
    padding: 14px;
    border: 1px solid var(--kl-border);
    border-radius: var(--kl-radius-card);
    background-color: var(--kl-surface);
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
  }

  .kl-compare-slot {
    padding: 12px;
    border: 1px solid var(--kl-border);
    border-radius: calc(var(--kl-radius-card) - 4px);
    background-color: var(--kl-bg);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .kl-compare-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }

  .kl-compare-select {
    min-height: 30px;
    padding: 4px 10px;
    border: 1px solid var(--kl-border);
    border-radius: 8px;
    background-color: var(--kl-surface);
    color: var(--kl-ink);
    font: 600 11.5px/1.2 var(--kl-font-mono);
  }

  .kl-compare-viewport {
    display: grid;
    place-items: center;
    min-height: 152px;
    border: 1px solid var(--kl-border);
    border-radius: 10px;
    background-color: var(--kl-surface);
    padding: 10px;
  }

  .kl-compare-viewport svg {
    width: 180px;
    height: auto;
  }

  .kl-compare-meta {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
    font: 500 11px/1.3 var(--kl-font-mono);
    color: var(--kl-muted);
  }

  .kl-compare-meta strong {
    display: block;
    color: var(--kl-ink);
  }

  .kl-catalog {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
    align-items: start;
  }

  html[data-layout="compare"] .kl-catalog {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }

  html[data-layout="blueprint"] .kl-catalog {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  html[data-layout="blueprint"] .kl-chapter:last-child {
    grid-column: 1 / -1;
  }

  .kl-chapter {
    min-width: 0;
    padding: 12px 14px 14px;
    border: 1px solid var(--kl-border);
    border-radius: var(--kl-radius-card);
    background-color: var(--kl-surface);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .kl-chapter-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    padding-bottom: 6px;
    border-bottom: 1px solid var(--kl-border);
  }

  .kl-chapter-head h2 {
    font-family: var(--kl-font-display);
    font-size: 15px;
    font-weight: 700;
    letter-spacing: -0.03em;
    color: var(--kl-ink);
  }

  .kl-chapter-sub {
    font: 500 11px/1.25 var(--kl-font-mono);
    color: var(--kl-muted);
  }

  .kl-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 10px;
  }

  html[data-layout="compare"] .kl-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  html[data-layout="blueprint"] .kl-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
  }

  .kl-card {
    width: 100%;
    min-width: 0;
    min-height: 158px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 10px 10px;
    border: 1px solid var(--kl-border);
    border-radius: calc(var(--kl-radius-card) - 2px);
    background-color: var(--kl-bg);
    color: var(--kl-ink);
    text-align: left;
    transition: background-color 160ms var(--kl-ease), border-color 160ms var(--kl-ease);
  }

  .kl-card:hover,
  .kl-card[aria-expanded="true"],
  .kl-card[data-selected="true"] {
    background-color: var(--kl-surface-elev);
    border-color: var(--kl-accent);
  }

  .kl-card-top {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    font: 600 10.5px/1.2 var(--kl-font-mono);
    color: var(--kl-muted);
  }

  .kl-card-period {
    color: var(--kl-accent-text);
    font-variant-numeric: tabular-nums;
  }

  .kl-card-svg {
    display: block;
    width: 98px;
    max-width: 100%;
    height: auto;
  }

  .kl-card-foot {
    width: 100%;
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 6px;
    font: 700 11px/1.2 var(--kl-font-mono);
  }

  .kl-card-name {
    color: var(--kl-ink);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .kl-card-cat {
    font-size: 10px;
    font-weight: 500;
    color: var(--kl-muted);
    white-space: nowrap;
  }

  .kl-blueprint-row {
    width: 100%;
    display: grid;
    grid-template-columns: 44px 56px 110px minmax(0, 1fr) 74px 66px 76px;
    align-items: center;
    gap: 8px;
    padding: 7px 10px;
    border: 1px solid var(--kl-border);
    border-radius: 9px;
    background-color: var(--kl-bg);
    color: var(--kl-ink);
    text-align: left;
    font: 500 11px/1.3 var(--kl-font-mono);
  }

  .kl-blueprint-row:hover,
  .kl-blueprint-row[aria-expanded="true"] {
    background-color: var(--kl-surface-elev);
    border-color: var(--kl-accent);
  }

  .kl-blueprint-thumb {
    width: 48px;
    height: auto;
    display: block;
  }

  .kl-blueprint-curve {
    color: var(--kl-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .kl-svg-trace,
  .kl-svg-track {
    fill: none;
    stroke-width: var(--kl-stroke-w, 2.2);
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .kl-svg-trace { stroke: var(--kl-ink); }
  .kl-svg-track { stroke: var(--kl-track); }
  .kl-svg-ticks { stroke-width: 1.15; }
  .kl-svg-dot { fill: var(--kl-accent); }
  .kl-svg-grid-point { fill: var(--kl-track); }
  .kl-svg-reading,
  .kl-svg-reading-unit {
    font-family: var(--kl-font-mono);
    text-anchor: middle;
  }
  .kl-svg-reading { fill: var(--kl-ink); font-size: 7.1px; font-weight: 700; }
  .kl-svg-reading-unit { fill: var(--kl-muted); font-size: 3.65px; letter-spacing: 0.16em; }

  .kl-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px 16px;
    padding: 9px 14px;
    border: 1px solid var(--kl-border);
    border-radius: var(--kl-radius-card);
    background-color: var(--kl-surface);
    font: 500 11px/1.3 var(--kl-font-mono);
    color: var(--kl-muted);
  }

  .kl-footer strong {
    color: var(--kl-ink);
  }

  .kl-drawer-backdrop {
    position: fixed;
    inset: 0;
    z-index: 40;
    background-color: rgba(10, 12, 16, 0.56);
    display: flex;
    justify-content: flex-end;
  }

  .kl-drawer {
    width: min(560px, 100vw);
    height: 100%;
    overflow-y: auto;
    padding: 18px;
    background-color: var(--kl-surface);
    color: var(--kl-ink);
    border-left: 1px solid var(--kl-border);
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .kl-drawer-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--kl-border);
  }

  .kl-drawer-head h2 {
    font-family: var(--kl-font-display);
    font-size: 20px;
    font-weight: 700;
    letter-spacing: -0.04em;
  }

  .kl-drawer-stage {
    display: grid;
    place-items: center;
    min-height: 186px;
    padding: 14px;
    border: 1px solid var(--kl-border);
    border-radius: var(--kl-radius-card);
    background-color: var(--kl-bg);
  }

  .kl-drawer-stage svg {
    width: 224px;
    max-width: 100%;
    height: auto;
  }

  .kl-spec-dl {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .kl-spec-cell {
    padding: 8px 10px;
    border: 1px solid var(--kl-border);
    border-radius: 9px;
    background-color: var(--kl-bg);
  }

  .kl-spec-cell dt {
    font: 500 10.5px/1.2 var(--kl-font-mono);
    color: var(--kl-muted);
  }

  .kl-spec-cell dd {
    margin-top: 3px;
    font: 600 12px/1.3 var(--kl-font-mono);
    color: var(--kl-ink);
  }

  .kl-code-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
  }

  .kl-code-pre {
    margin: 0;
    max-height: 220px;
    overflow: auto;
    padding: 10px 12px;
    border: 1px solid var(--kl-border);
    border-radius: 10px;
    background-color: var(--kl-bg);
    color: var(--kl-ink);
    font: 400 11px/1.48 var(--kl-font-mono);
    white-space: pre;
  }

  @media (max-width: 1120px) {
    .kl-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    html[data-layout="compare"] .kl-catalog,
    html[data-layout="blueprint"] .kl-catalog {
      grid-template-columns: minmax(0, 1fr);
    }
    .kl-compare-stage {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (max-width: 760px) {
    .kl-workspace { width: calc(100% - 20px); }
    .kl-topbar {
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
    }
    .kl-topbar-right {
      justify-content: flex-start;
      flex-wrap: wrap;
    }
    .kl-grid,
    html[data-layout="compare"] .kl-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .kl-blueprint-row {
      grid-template-columns: 38px 48px minmax(0, 1fr) auto;
    }
    .kl-blueprint-curve,
    .kl-blueprint-hide-sm {
      display: none;
    }
  }
}`;

const KINETIC_LOCKED_GUARD_CSS = `@layer locked-eu-guard {
  [hidden] { display: none; }

  [data-eu-mutable="LOCKED"]:not([hidden]) {
    box-sizing: border-box;
    isolation: isolate;
    visibility: visible;
    opacity: 1;
  }

  [data-eu-id="eu_L1_kl_clockbar"][data-eu-mutable="LOCKED"]:not([hidden]) {
    display: flex;
  }

  [data-eu-id="eu_L1_kl_catalog"][data-eu-mutable="LOCKED"]:not([hidden]) {
    display: grid;
  }

  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation: none;
      transition: none;
      scroll-behavior: auto;
    }
  }

  html[data-reduced-motion="true"],
  html[data-reduced-motion="true"] *,
  html[data-reduced-motion="true"] *::before,
  html[data-reduced-motion="true"] *::after,
  html[data-kw-reduced-motion="true"],
  html[data-kw-reduced-motion="true"] *,
  html[data-kw-reduced-motion="true"] *::before,
  html[data-kw-reduced-motion="true"] *::after {
    animation: none;
    transition: none;
    scroll-behavior: auto;
  }
}`;

export const KINETIC_LOADERS_GALLERY_STYLES_CSS = [
  '@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;',
  '',
  KINETIC_RESET_CSS,
  '',
  buildKineticThemeCss(),
  '',
  KINETIC_BASE_LAYOUT_CSS,
  '',
  KINETIC_LOCKED_GUARD_CSS,
].join('\n');
