import { buildQuadrupoleThemeCss } from './quadrupole-theme.js';

const QUADRUPOLE_RESET_CSS = `@layer reset {
  *, *::before, *::after {
    box-sizing: border-box;
  }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    max-width: 100%;
    overflow-x: clip;
  }
  body {
    min-block-size: 100vh;
    isolation: isolate;
    background-color: var(--qp-bg);
    color: var(--qp-ink);
    font-family: var(--qp-font-body);
    font-size: 15px;
    line-height: 1.52;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }
  h1, h2, h3, p, figure, dl, dd, ul {
    margin: 0;
  }
  ul {
    padding: 0;
    list-style: none;
  }
  button, input, select {
    font: inherit;
    color: inherit;
  }
  button {
    cursor: pointer;
  }
  button:disabled {
    cursor: default;
    opacity: 0.52;
  }
  a {
    color: inherit;
    text-decoration: none;
  }
  svg {
    display: block;
  }
  :focus-visible {
    outline: 2px solid var(--qp-accent);
    outline-offset: 2px;
  }
  [data-kw-highlighted="true"],
  [data-kaiwu-active="true"] {
    outline: 2px solid var(--qp-accent);
    outline-offset: -3px;
  }
}`;

const QUADRUPOLE_BASE_LAYOUT_CSS = `@layer base-layout {
  .qp-shell {
    position: relative;
    min-block-size: 100vh;
    width: 100%;
    color: var(--qp-ink);
    font-family: var(--qp-font-body);
    --kw-bg: var(--qp-bg);
    --kw-surface: var(--qp-surface);
    --kw-surface-elevated: var(--qp-surface-elev);
    --kw-border: var(--qp-line);
    --kw-ink: var(--qp-ink);
    --kw-ink-muted: var(--qp-muted);
    --kw-accent: var(--qp-accent);
    --kw-accent-ink: var(--qp-accent-ink);
    --kw-font-sans: var(--qp-font-body);
    --kw-font-mono: var(--qp-font-mono);
    --kw-radius-sm: var(--qp-radius-sm);
    --kw-radius-md: var(--qp-radius-md);
    --kw-radius-lg: var(--qp-radius-lg);
  }

  .qp-container {
    width: min(1320px, calc(100% - 2 * var(--qp-gutter)));
    margin-inline: auto;
  }

  .qp-mono {
    font-family: var(--qp-font-mono);
    font-variant-numeric: tabular-nums;
  }

  /* Fixed single-context WebGL2 stage & synchronized SVG fallback */
  .qp-webgl-stage {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    z-index: 0;
    pointer-events: none;
    background: transparent;
  }

  .qp-vector-fallback {
    position: fixed;
    inset: 0 auto auto 0;
    z-index: 1;
    pointer-events: none;
    background: transparent;
  }

  .qp-vector-svg {
    width: 100%;
    height: 100%;
  }

  .qp-fb-base {
    fill: var(--qp-bg);
  }

  .qp-fb-cross,
  .qp-fb-ring,
  .qp-fb-axis,
  .qp-fb-ticks {
    fill: none;
    stroke: var(--qp-line);
  }

  .qp-fb-cross {
    stroke-width: 1;
  }

  .qp-fb-ring {
    stroke-width: 1.4;
  }

  .qp-fb-ring-strong {
    fill: none;
    stroke: var(--qp-muted);
    stroke-width: 2;
  }

  .qp-fb-axis {
    stroke-width: 1.2;
    stroke-dasharray: 3 8;
  }

  /* Compact single-row HUD topbar (<= 64px at 1440x900) */
  .qp-topbar {
    position: sticky;
    top: 0;
    z-index: 12;
    border-bottom: 1px solid var(--qp-line);
    background-color: var(--qp-bg);
  }

  .qp-topbar-inner {
    min-height: 58px;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px 18px;
    padding-block: 8px;
  }

  .qp-brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .qp-brand-glyph {
    display: grid;
    grid-template-columns: repeat(2, 6px);
    gap: 3px;
    padding: 6px;
    border: 1px solid var(--qp-line);
    border-radius: var(--qp-radius-sm);
    background-color: var(--qp-surface);
    flex: none;
  }

  .qp-brand-glyph i {
    display: block;
    width: 6px;
    height: 6px;
    background-color: var(--qp-accent);
  }

  .qp-brand-glyph i:nth-child(2),
  .qp-brand-glyph i:nth-child(3) {
    background-color: var(--qp-secondary);
  }

  .qp-brand-text {
    display: grid;
    min-width: 0;
  }

  .qp-brand-title {
    font-family: var(--qp-font-display);
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 0.12em;
    line-height: 1.15;
    color: var(--qp-ink);
  }

  .qp-brand-sub {
    font-family: var(--qp-font-mono);
    font-size: 10px;
    letter-spacing: 0.06em;
    color: var(--qp-muted);
    white-space: nowrap;
  }

  .qp-chapter-nav {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-width: 0;
  }

  .qp-nav-link {
    display: inline-flex;
    align-items: center;
    min-height: 30px;
    padding: 4px 10px;
    border: 1px solid transparent;
    border-radius: var(--qp-radius-sm);
    font-family: var(--qp-font-mono);
    font-size: 11px;
    color: var(--qp-muted);
    white-space: nowrap;
    transition: color 180ms var(--qp-ease), border-color 180ms var(--qp-ease), background-color 180ms var(--qp-ease);
  }

  .qp-nav-link:hover,
  .qp-nav-link[aria-current="true"] {
    color: var(--qp-ink);
    border-color: var(--qp-line);
    background-color: var(--qp-surface);
  }

  .qp-topbar-controls {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: nowrap;
  }

  .qp-segmented {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 2px;
    border: 1px solid var(--qp-line);
    border-radius: var(--qp-radius-sm);
    background-color: var(--qp-surface);
  }

  .qp-seg-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 30px;
    padding: 4px 10px;
    border: 1px solid transparent;
    border-radius: calc(var(--qp-radius-sm) - 1px);
    background: transparent;
    color: var(--qp-muted);
    font-family: var(--qp-font-mono);
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
    transition: background-color 180ms var(--qp-ease), color 180ms var(--qp-ease), border-color 180ms var(--qp-ease);
  }

  .qp-seg-btn:hover {
    color: var(--qp-ink);
  }

  .qp-seg-btn[aria-pressed="true"] {
    background-color: var(--qp-accent);
    color: var(--qp-accent-ink);
    border-color: var(--qp-accent);
  }

  .qp-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    min-height: 34px;
    padding: 6px 12px;
    border: 1px solid var(--qp-line);
    border-radius: var(--qp-radius-sm);
    background-color: var(--qp-surface);
    color: var(--qp-ink);
    font-family: var(--qp-font-mono);
    font-size: 11.5px;
    font-weight: 600;
    line-height: 1.25;
    white-space: nowrap;
    transition: background-color 180ms var(--qp-ease), border-color 180ms var(--qp-ease), color 180ms var(--qp-ease);
  }

  .qp-btn:hover:not(:disabled) {
    border-color: var(--qp-accent);
    background-color: var(--qp-surface-elev);
  }

  .qp-btn[aria-pressed="true"] {
    border-color: var(--qp-accent);
    background-color: var(--qp-surface-elev);
    color: var(--qp-ink);
  }

  .qp-btn-primary {
    border-color: var(--qp-accent);
    background-color: var(--qp-accent);
    color: var(--qp-accent-ink);
  }

  .qp-btn-primary:hover:not(:disabled) {
    border-color: var(--qp-ink);
    background-color: var(--qp-ink);
    color: var(--qp-bg);
  }

  /* Main narrative content stack above fixed WebGL2 stage */
  .qp-main {
    position: relative;
  }

  .qp-chapter {
    position: relative;
    z-index: 2;
    display: grid;
    align-content: center;
    min-height: var(--qp-chapter-height);
    padding-block: clamp(40px, 5.5vw, 84px);
  }

  .qp-chapter + .qp-chapter {
    border-top: 1px solid var(--qp-line);
  }

  .qp-hero-chapter {
    min-height: clamp(680px, 86svh, 840px);
    padding-block: clamp(28px, 4vw, 56px);
  }

  .qp-split-grid {
    display: grid;
    grid-template-columns: minmax(0, 0.94fr) minmax(0, 1.06fr);
    gap: clamp(24px, 4.2vw, 60px);
    align-items: center;
  }

  .qp-split-grid > * {
    min-width: 0;
  }

  .qp-copy-panel {
    display: grid;
    justify-items: start;
    gap: 18px;
    padding: clamp(18px, 2.2vw, 28px);
    border: 1px solid var(--qp-line);
    border-radius: var(--qp-radius-lg);
    background-color: var(--qp-surface);
  }

  .qp-eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    font-family: var(--qp-font-mono);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    color: var(--qp-muted);
  }

  .qp-eyebrow::before {
    content: "";
    width: 16px;
    height: 2px;
    background-color: var(--qp-accent);
    flex: none;
  }

  .qp-hero-title {
    font-family: var(--qp-font-display);
    font-weight: 700;
    font-size: clamp(3.1rem, 7.2vw, 6.2rem);
    line-height: 0.90;
    letter-spacing: -0.06em;
    color: var(--qp-ink);
    overflow-wrap: break-word;
  }

  .qp-hero-title-accent {
    color: var(--qp-accent);
  }

  .qp-chapter-title {
    font-family: var(--qp-font-display);
    font-weight: 700;
    font-size: clamp(2.1rem, 4.2vw, 3.6rem);
    line-height: 0.98;
    letter-spacing: -0.045em;
    color: var(--qp-ink);
    overflow-wrap: break-word;
  }

  .qp-serif-title {
    font-family: var(--qp-font-serif);
    font-weight: 400;
    font-size: clamp(2.8rem, 6.4vw, 5.2rem);
    line-height: 0.92;
    letter-spacing: -0.025em;
    color: var(--qp-ink);
  }

  .qp-lead {
    max-width: 52ch;
    color: var(--qp-muted);
    font-size: clamp(0.92rem, 1.25vw, 1.04rem);
    line-height: 1.58;
  }

  .qp-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  /* Hero compact telemetry strip */
  .qp-hero-telemetry {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--qp-line);
  }

  .qp-kpi-cell {
    display: grid;
    gap: 3px;
    padding: 8px 10px;
    border: 1px solid var(--qp-line);
    border-radius: var(--qp-radius-md);
    background-color: var(--qp-surface-elev);
    min-width: 0;
  }

  .qp-kpi-label {
    font-family: var(--qp-font-mono);
    font-size: 10px;
    letter-spacing: 0.06em;
    color: var(--qp-muted);
    text-transform: uppercase;
  }

  .qp-kpi-val {
    font-family: var(--qp-font-mono);
    font-size: 12px;
    font-weight: 700;
    color: var(--qp-ink);
    overflow-wrap: anywhere;
  }

  .qp-kpi-val.is-accent {
    color: var(--qp-accent);
  }

  .qp-kpi-val.is-tertiary {
    color: var(--qp-tertiary);
  }

  /* Transparent 3D aperture windows revealing single fixed WebGL2 canvas */
  .qp-aperture-figure {
    display: grid;
    gap: 10px;
    width: min(100%, 540px);
    margin-inline: auto;
    min-width: 0;
  }

  .qp-aperture-box {
    position: relative;
    width: 100%;
    aspect-ratio: 1;
    border: 1px solid var(--qp-line);
    border-radius: var(--qp-radius-md);
    background: transparent;
    pointer-events: auto;
  }

  .qp-aperture-box::before,
  .qp-aperture-box::after {
    content: "";
    position: absolute;
    width: 14px;
    height: 14px;
    border-color: var(--qp-accent);
    border-style: solid;
    pointer-events: none;
  }

  .qp-aperture-box::before {
    inset: -1px auto auto -1px;
    border-width: 2px 0 0 2px;
  }

  .qp-aperture-box::after {
    inset: auto -1px -1px auto;
    border-width: 0 2px 2px 0;
  }

  .qp-aperture-box.is-locked-proxy {
    border-color: var(--qp-accent);
  }

  .qp-aperture-mark {
    position: absolute;
    font-family: var(--qp-font-mono);
    font-size: 10px;
    letter-spacing: 0.05em;
    color: var(--qp-muted);
    pointer-events: none;
  }

  .qp-aperture-mark.tl {
    inset: 10px auto auto 12px;
  }

  .qp-aperture-mark.br {
    inset: auto 12px 10px auto;
  }

  .qp-aperture-caption {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px 14px;
    padding: 8px 12px;
    border: 1px solid var(--qp-line);
    border-radius: var(--qp-radius-sm);
    background-color: var(--qp-surface);
    color: var(--qp-muted);
    font-family: var(--qp-font-mono);
    font-size: 11px;
  }

  .qp-spectrum-bar {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .qp-spectrum-bar i {
    display: block;
    width: 14px;
    height: 4px;
    border-radius: 1px;
  }

  /* Chapter 2: Harmonic Field Tuning Console & FLIP layout */
  .qp-section-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 14px 20px;
    margin-bottom: 22px;
    padding: 18px 22px;
    border: 1px solid var(--qp-line);
    border-radius: var(--qp-radius-lg);
    background-color: var(--qp-surface);
  }

  .qp-section-head-copy {
    display: grid;
    gap: 8px;
    min-width: 0;
  }

  .qp-tuning-stage {
    display: grid;
    grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
    gap: clamp(18px, 3vw, 32px);
    align-items: start;
  }

  .qp-tuning-stage[data-layout="matrix"] {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }

  .qp-tuning-stage > * {
    min-width: 0;
  }

  .qp-console-column {
    display: grid;
    gap: 14px;
    min-width: 0;
  }

  .qp-card {
    display: grid;
    gap: 14px;
    padding: 18px;
    border: 1px solid var(--qp-line);
    border-radius: var(--qp-radius-lg);
    background-color: var(--qp-surface);
    min-width: 0;
  }

  .qp-card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--qp-line);
  }

  .qp-card-title {
    font-family: var(--qp-font-display);
    font-size: 16px;
    font-weight: 700;
    color: var(--qp-ink);
  }

  .qp-badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border: 1px solid var(--qp-line);
    border-radius: 999px;
    background-color: var(--qp-surface-elev);
    font-family: var(--qp-font-mono);
    font-size: 10.5px;
    font-weight: 600;
    color: var(--qp-ink);
  }

  .qp-preset-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .qp-preset-btn {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 42px;
    padding: 8px 12px;
    border: 1px solid var(--qp-line);
    border-radius: var(--qp-radius-md);
    background-color: var(--qp-surface-elev);
    color: var(--qp-ink);
    font-family: var(--qp-font-mono);
    font-size: 11.5px;
    font-weight: 600;
    text-align: left;
    transition: border-color 180ms var(--qp-ease), background-color 180ms var(--qp-ease);
  }

  .qp-preset-btn[aria-pressed="true"] {
    border-color: var(--qp-accent);
    background-color: var(--qp-accent);
    color: var(--qp-accent-ink);
  }

  .qp-sliders {
    display: grid;
    gap: 12px;
  }

  .qp-slider-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: baseline;
    gap: 4px 10px;
    font-size: 13px;
    color: var(--qp-ink);
  }

  .qp-slider-val {
    font-family: var(--qp-font-mono);
    font-size: 11.5px;
    font-weight: 700;
    color: var(--qp-accent);
  }

  .qp-slider-row input[type="range"] {
    grid-column: 1 / -1;
    width: 100%;
    margin: 0;
    min-height: 24px;
    accent-color: var(--qp-accent);
    cursor: pointer;
  }

  .qp-palette-row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .qp-palette-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 36px;
    padding: 6px 10px;
    border: 1px solid var(--qp-line);
    border-radius: var(--qp-radius-sm);
    background-color: var(--qp-surface-elev);
    color: var(--qp-ink);
    font-family: var(--qp-font-mono);
    font-size: 11px;
    font-weight: 600;
    text-align: left;
  }

  .qp-palette-btn[aria-pressed="true"] {
    border-color: var(--qp-accent);
    background-color: var(--qp-accent);
    color: var(--qp-accent-ink);
  }

  .qp-swatch {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    border: 1px solid var(--qp-line);
    flex: none;
  }

  .qp-readout-panel {
    display: grid;
    gap: 8px;
    padding: 14px 16px;
    border: 1px solid var(--qp-line);
    border-left: 3px solid var(--qp-secondary);
    border-radius: var(--qp-radius-md);
    background-color: var(--qp-surface);
  }

  .qp-readout-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }

  .qp-readout-desc {
    color: var(--qp-muted);
    font-size: 13px;
  }

  .qp-formula {
    display: block;
    max-width: 100%;
    padding: 9px 12px;
    border: 1px solid var(--qp-line);
    border-left: 3px solid var(--qp-accent);
    border-radius: var(--qp-radius-sm);
    background-color: var(--qp-surface-elev);
    color: var(--qp-ink);
    font-family: var(--qp-font-mono);
    font-size: 12px;
    overflow-wrap: anywhere;
  }

  /* Chapter 3: Locked Magnetic Proxy Calibration & ExactGlyphReel */
  .qp-proxy-grid {
    display: grid;
    grid-template-columns: minmax(0, 0.96fr) minmax(0, 1.04fr);
    gap: clamp(20px, 3.5vw, 44px);
    align-items: start;
  }

  .qp-proxy-grid > * {
    min-width: 0;
  }

  .qp-proxy-telemetry {
    display: grid;
    gap: 14px;
    min-width: 0;
  }

  .qp-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }

  .qp-table caption {
    padding: 0 0 10px;
    text-align: left;
    color: var(--qp-muted);
    font-family: var(--qp-font-mono);
    font-size: 11px;
    letter-spacing: 0.04em;
  }

  .qp-table th,
  .qp-table td {
    padding: 9px 10px;
    border-top: 1px solid var(--qp-line);
    font-size: 12.5px;
    overflow-wrap: anywhere;
  }

  .qp-table th {
    text-align: left;
    font-weight: 500;
    color: var(--qp-muted);
  }

  .qp-table td {
    text-align: right;
    color: var(--qp-ink);
    font-weight: 600;
  }

  .qp-select {
    min-height: 32px;
    padding: 4px 10px;
    border: 1px solid var(--qp-line);
    border-radius: var(--qp-radius-sm);
    background-color: var(--qp-surface-elev);
    color: var(--qp-ink);
    font-family: var(--qp-font-mono);
    font-size: 11.5px;
  }

  /* Chapter 4: Monograph & Engineering Matrix */
  .qp-monograph-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
  }

  .qp-monograph-grid[data-layout="split"] {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .qp-monograph-grid[data-layout="matrix"] {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .qp-monograph-card {
    display: grid;
    align-content: start;
    gap: 10px;
    padding: 18px;
    border: 1px solid var(--qp-line);
    border-radius: var(--qp-radius-lg);
    background-color: var(--qp-surface);
    min-width: 0;
  }

  .qp-monograph-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-family: var(--qp-font-mono);
    font-size: 10.5px;
    color: var(--qp-muted);
  }

  .qp-monograph-metric {
    font-family: var(--qp-font-mono);
    font-size: 13px;
    font-weight: 700;
    color: var(--qp-accent);
  }

  .qp-monograph-summary {
    color: var(--qp-muted);
    font-size: 13px;
    line-height: 1.55;
  }

  .qp-monograph-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 16px;
    margin-top: 18px;
    padding: 18px 22px;
    border: 1px solid var(--qp-line);
    border-radius: var(--qp-radius-lg);
    background-color: var(--qp-surface);
  }

  .qp-footer-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px 20px;
    margin-top: 16px;
    padding: 14px 18px;
    border: 1px solid var(--qp-line);
    border-radius: var(--qp-radius-md);
    background-color: var(--qp-surface);
    color: var(--qp-muted);
    font-family: var(--qp-font-mono);
    font-size: 11px;
  }

  /* Spec Dialog */
  .qp-spec-dialog {
    width: min(640px, calc(100% - 28px));
    max-height: calc(100dvh - 32px);
    overflow: auto;
    padding: 22px;
    border: 1px solid var(--qp-line);
    border-radius: var(--qp-radius-lg);
    background-color: var(--qp-surface);
    color: var(--qp-ink);
  }

  .qp-spec-dialog::backdrop {
    background: color-mix(in srgb, var(--qp-bg) 78%, transparent);
  }

  .qp-spec-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 16px;
  }

  .qp-spec-title {
    margin-top: 6px;
    font-family: var(--qp-font-display);
    font-size: clamp(1.35rem, 3.2vw, 2rem);
    letter-spacing: -0.04em;
    color: var(--qp-ink);
  }

  .qp-spec-body {
    display: grid;
    gap: 14px;
  }

  .qp-spec-copy {
    color: var(--qp-muted);
    font-size: 13.5px;
    line-height: 1.58;
  }

  .qp-spec-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: flex-end;
    padding-top: 6px;
  }

  /* Tablet breakpoint (<= 1024px) */
  @media (max-width: 1024px) {
    .qp-chapter-nav {
      display: none;
    }
    .qp-topbar-inner {
      grid-template-columns: minmax(0, 1fr) auto;
    }
    .qp-split-grid,
    .qp-tuning-stage,
    .qp-tuning-stage[data-layout="matrix"],
    .qp-proxy-grid {
      grid-template-columns: minmax(0, 1fr);
    }
    .qp-monograph-grid[data-layout="matrix"] {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .qp-aperture-figure {
      width: min(100%, 460px);
    }
  }

  /* Mobile breakpoint (<= 560px / 390x844) */
  @media (max-width: 560px) {
    .qp-topbar-inner {
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
      padding-block: 8px;
    }
    .qp-topbar-controls {
      flex-wrap: wrap;
      gap: 6px;
    }
    .qp-btn,
    .qp-seg-btn {
      padding: 5px 9px;
      font-size: 11px;
    }
    .qp-chapter {
      padding-block: 32px;
      min-height: auto;
    }
    .qp-hero-chapter {
      min-height: auto;
      padding-block: 24px 36px;
    }
    .qp-hero-title {
      font-size: clamp(2.6rem, 13vw, 3.6rem);
    }
    .qp-hero-telemetry {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .qp-preset-grid,
    .qp-palette-row,
    .qp-monograph-grid,
    .qp-monograph-grid[data-layout="split"],
    .qp-monograph-grid[data-layout="matrix"] {
      grid-template-columns: minmax(0, 1fr);
    }
    .qp-copy-panel,
    .qp-card,
    .qp-section-head,
    .qp-monograph-card,
    .qp-monograph-banner {
      padding: 14px;
    }
  }
}`;

const QUADRUPOLE_LOCKED_GUARD_CSS = `@layer locked-eu-guard {
  [hidden] {
    display: none;
  }

  [data-eu-mutable="LOCKED"]:not([hidden]) {
    box-sizing: border-box;
    isolation: isolate;
    visibility: visible;
    opacity: 1;
  }

  [data-eu-id="eu_L3_qp_proxy_viewport"][data-eu-mutable="LOCKED"]:not([hidden]) {
    aspect-ratio: 1;
    width: 100%;
    background: transparent;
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

export const QUADRUPOLE_STYLES_CSS = [
  '@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;',
  '',
  QUADRUPOLE_RESET_CSS,
  '',
  buildQuadrupoleThemeCss(),
  '',
  QUADRUPOLE_BASE_LAYOUT_CSS,
  '',
  QUADRUPOLE_LOCKED_GUARD_CSS,
].join('\n');
