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
    --kl-card: var(--kl-surface);
    --kl-dot: var(--kl-accent);
    width: min(1120px, calc(100% - clamp(32px, 8vw, 112px)));
    margin-inline: auto;
  }

  .kl-masthead {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 14px 24px;
    min-height: 86px;
    padding-block: 16px;
    border-bottom: 1px solid var(--kl-border);
  }

  .kl-brand {
    display: flex;
    align-items: center;
    gap: 9px;
    font: 700 clamp(19px, 2vw, 27px)/1 var(--kl-font-display);
    letter-spacing: -.065em;
    white-space: nowrap;
  }

  .kl-brand svg { width: 23px; height: 23px; flex: none; }
  .kl-brand-slash { color: var(--kl-muted); }

  .kl-clockbar {
    display: grid;
    grid-column: 2 / -1;
    grid-template-columns: subgrid;
    align-items: center;
  }

  .kl-filters, .kl-transport, .kl-speeds, .kl-segmented {
    display: flex;
    align-items: center;
    gap: 5px;
  }

  .kl-filters { justify-self: center; }
  .kl-transport { justify-self: end; }
  .kl-speeds, .kl-segmented {
    gap: 2px;
    padding: 3px;
    border: 1px solid var(--kl-border);
    border-radius: var(--kl-radius-pill);
    background-color: var(--kl-card);
  }

  .kl-filters button, .kl-speeds button, .kl-theme, .kl-segmented button {
    border: 1px solid transparent;
    border-radius: var(--kl-radius-pill);
    background-color: transparent;
    white-space: nowrap;
    transition: background-color 200ms var(--kl-ease), border-color 200ms var(--kl-ease);
  }

  .kl-filters button {
    min-height: 36px;
    padding: 5px 11px;
    border-color: var(--kl-border);
    font-size: 12px;
    font-weight: 550;
  }

  .kl-pill-range {
    margin-inline-start: 3px;
    color: var(--kl-muted);
    font: 400 9px/1 var(--kl-font-mono);
  }

  .kl-speeds button {
    min-width: 39px;
    min-height: 29px;
    padding: 3px 5px;
    font: 500 11px/1 var(--kl-font-mono);
  }

  .kl-segmented button {
    min-height: 29px;
    padding: 4px 11px;
    font: 600 11px/1 var(--kl-font-mono);
  }

  .kl-filters button:hover, .kl-speeds button:hover, .kl-theme:hover, .kl-segmented button:hover {
    background-color: var(--kl-surface-elev);
    border-color: var(--kl-border);
  }

  .kl-filters button[aria-pressed="true"], .kl-speeds button[aria-pressed="true"], .kl-segmented button[aria-pressed="true"] {
    background-color: var(--kl-invert-bg);
    color: var(--kl-invert-ink);
    border-color: var(--kl-invert-bg);
  }

  .kl-filters button[aria-pressed="true"] .kl-pill-range { color: inherit; }

  .kl-theme {
    display: grid;
    width: 37px;
    height: 37px;
    padding: 0;
    place-items: center;
    flex: none;
    border-color: var(--kl-border);
    background-color: var(--kl-card);
  }

  .kl-theme svg {
    width: 17px;
    height: 17px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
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

  .kl-curator-kicker {
    font: 700 10.5px/1.2 var(--kl-font-mono);
    color: var(--kl-accent-text);
    letter-spacing: .08em;
  }

  .kl-chapter-sub {
    font: 500 11px/1.35 var(--kl-font-mono);
    color: var(--kl-muted);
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
    max-width: 100%;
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

  .kl-collection {
    padding-block: clamp(22px, 3vw, 38px) clamp(28px, 6vw, 88px);
  }

  .kl-compare-stage { margin-bottom: 26px; }
  .kl-catalog {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: clamp(38px, 5vw, 72px);
    align-items: start;
  }

  .kl-workspace[data-layout="compare"] .kl-catalog {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
  }

  .kl-workspace[data-layout="blueprint"] .kl-catalog {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 20px;
  }

  .kl-workspace[data-layout="blueprint"] .kl-chapter:last-child { grid-column: 1 / -1; }

  .kl-chapter { min-width: 0; }
  .kl-chapter-head {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: clamp(12px, 2vw, 28px);
    margin-block-end: clamp(12px, 1.7vw, 20px);
  }

  .kl-chapter-head h2 {
    font: 600 clamp(22px, 2.6vw, 36px)/1 var(--kl-font-display);
    letter-spacing: -.058em;
  }

  .kl-chapter-meter { height: 1px; background-color: var(--kl-track); }
  .kl-chapter-meter::after {
    display: block;
    height: 100%;
    background-color: var(--kl-dot);
    transform: scaleX(var(--kl-chapter-progress, 0));
    transform-origin: left center;
    content: '';
  }

  .kl-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: clamp(14px, 2.7vw, 32px);
  }

  .kl-workspace[data-layout="compare"] .kl-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .kl-workspace[data-layout="blueprint"] .kl-grid { grid-template-columns: minmax(0, 1fr); gap: 6px; }

  .kl-card {
    position: relative;
    display: block;
    width: 100%;
    min-width: 0;
    aspect-ratio: 1;
    padding: 0;
    border: 1px solid var(--kl-border);
    border-radius: var(--kl-radius-card);
    background-color: var(--kl-card);
    color: var(--kl-ink);
    text-align: left;
    transition: background-color 200ms var(--kl-ease), border-color 200ms var(--kl-ease);
  }

  .kl-card:hover, .kl-card[aria-expanded="true"], .kl-card[data-selected="true"] {
    background-color: var(--kl-surface-elev);
  }

  .kl-card[data-selected="true"] { border-color: var(--kl-dot); }

  .kl-card-svg {
    position: absolute;
    top: 44%;
    left: 50%;
    display: block;
    width: 60%;
    height: auto;
    transform: translate(-50%, -50%);
    pointer-events: none;
  }

  .kl-card-label {
    position: absolute;
    inset: auto 8.5% 8.5%;
    display: flex;
    align-items: baseline;
    gap: .9em;
    color: color-mix(in srgb, var(--kl-ink) 79%, var(--kl-card));
    font: 500 clamp(9px, .83vw, 12px)/1.25 var(--kl-font-mono);
    letter-spacing: .15em;
  }

  .kl-card-label > span { color: var(--kl-muted); }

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
  .kl-svg-dot { fill: var(--kl-dot, var(--kl-accent)); }
  .kl-svg-grid-point { fill: var(--kl-track); }
  .kl-svg-reading,
  .kl-svg-reading-unit {
    font-family: var(--kl-font-mono);
    text-anchor: middle;
  }
  .kl-svg-reading { fill: var(--kl-ink); font-size: 7.1px; font-weight: 700; }
  .kl-svg-reading-unit { fill: var(--kl-muted); font-size: 3.65px; letter-spacing: 0.16em; }

  .kl-drawer {
    width: min(982px, calc(100% - 28px));
    max-width: none;
    max-height: calc(100dvh - 28px);
    margin: auto;
    padding: clamp(15px, 3vw, 30px);
    overflow: auto;
    overscroll-behavior: contain;
    border: 1px solid var(--kl-border);
    border-radius: var(--kl-radius-card);
    background-color: var(--kl-card);
    color: var(--kl-ink);
    box-shadow: 0 24px 90px rgb(0 0 0 / 15%);
  }

  .kl-drawer::backdrop { background: rgb(12 12 12 / 56%); }
  .kl-drawer-body {
    display: grid;
    grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
    align-items: center;
    gap: clamp(15px, 2.5vw, 26px);
    margin-bottom: 14px;
  }

  .kl-drawer-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding-bottom: 10px;
  }

  .kl-drawer-head h2 {
    font-family: var(--kl-font-display);
    font-size: clamp(22px, 3.5vw, 34px);
    font-weight: 700;
    letter-spacing: -0.04em;
  }

  .kl-drawer-index {
    margin-inline-end: .65em;
    color: var(--kl-muted);
    font: 500 .5em/1 var(--kl-font-mono);
    vertical-align: .25em;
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
    width: 100%;
    max-width: 464px;
    height: auto;
  }

  .kl-spec-dl {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    margin-block: 12px;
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

  .kl-workspace[data-low-gpu="true"] .kl-drawer { box-shadow: none; }

  @media (max-width: 1120px) {
    .kl-workspace[data-layout="compare"] .kl-catalog,
    .kl-workspace[data-layout="blueprint"] .kl-catalog { grid-template-columns: minmax(0, 1fr); }
  }

  @media (max-width: 980px) {
    .kl-masthead { grid-template-columns: minmax(0, 1fr) auto; }
    .kl-brand { grid-area: 1 / 1; }
    .kl-clockbar {
      grid-area: 1 / 1 / span 2 / -1;
      grid-template-rows: subgrid;
      pointer-events: none;
    }
    .kl-clockbar > * { pointer-events: auto; }
    .kl-transport { grid-area: 1 / 2; }
    .kl-filters { grid-area: 2 / 1 / 3 / -1; justify-self: start; }
    .kl-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .kl-drawer { width: min(630px, calc(100% - 24px)); }
    .kl-drawer-body { grid-template-columns: minmax(0, 1fr); }
  }

  @media (max-width: 640px) {
    .kl-compare-stage { grid-template-columns: minmax(0, 1fr); }
    .kl-blueprint-row { grid-template-columns: 38px 48px minmax(0, 1fr) auto; }
    .kl-blueprint-curve, .kl-blueprint-hide-sm { display: none; }
  }

  @media (max-width: 540px) {
    .kl-masthead { gap: 10px 8px; }
    .kl-brand { gap: 5px; }
    .kl-brand svg { width: 18px; height: 18px; }
    .kl-filters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); justify-self: stretch; }
    .kl-speeds button { min-width: 32px; }
    .kl-workspace[data-layout="matrix"] .kl-chapter {
      width: min(100%, calc((100vw - 76px) / 1.32));
      margin-inline: auto;
    }
    .kl-grid { grid-template-columns: minmax(0, 1fr); }
    .kl-card-label { font-size: 11px; }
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

  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation: none;
      transition: none;
      scroll-behavior: auto;
    }
  }

  .kl-workspace[data-reduced-motion="true"] *,
  .kl-workspace[data-reduced-motion="true"] *::before,
  .kl-workspace[data-reduced-motion="true"] *::after,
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
