import { buildEdithThemeCss } from './edith-theme.js';

const EDITH_RESET_CSS = `@layer reset {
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
    background-color: var(--ed-bg);
    color: var(--ed-ink);
    font-family: var(--ed-font-sans);
    font-size: 13px;
    line-height: 1.45;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }
  h1, h2, h3, p, ul, ol, dl, dd, pre { margin: 0; }
  ul, ol { padding: 0; list-style: none; }
  button, input, select { font: inherit; color: inherit; }
  button { cursor: pointer; }
  :focus-visible { outline: 2px solid var(--ed-accent); outline-offset: 2px; }
  [data-kw-highlighted="true"],
  [data-kaiwu-active="true"] {
    outline: 2px solid var(--ed-accent);
    outline-offset: -2px;
  }
}`;

const EDITH_BASE_LAYOUT_CSS = `@layer base-layout {
  .ed-shell {
    min-block-size: 100vh;
    background-color: var(--ed-bg);
    color: var(--ed-ink);
    font-family: var(--ed-font-sans);
    --kw-bg: var(--ed-bg);
    --kw-surface: var(--ed-surface);
    --kw-surface-elevated: var(--ed-surface-elev);
    --kw-border: var(--ed-border);
    --kw-ink: var(--ed-ink);
    --kw-ink-muted: var(--ed-muted);
    --kw-accent: var(--ed-accent);
    --kw-accent-ink: var(--ed-accent-ink);
    --kw-font-sans: var(--ed-font-sans);
    --kw-font-mono: var(--ed-font-mono);
    --kw-radius-sm: 6px;
    --kw-radius-md: 10px;
    --kw-radius-lg: var(--ed-radius-panel);
    --kw-shadow-sm: none;
  }

  .ed-workspace {
    width: min(100% - 28px, 1480px);
    margin-inline: auto;
    padding-block: 0 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .ed-topbar {
    display: grid;
    grid-template-columns: minmax(200px, auto) auto minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    min-height: 54px;
    padding-block: 9px;
    border-bottom: 1px solid var(--ed-border);
  }

  .ed-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .ed-status-dot {
    width: 9px;
    height: 9px;
    border-radius: var(--ed-radius-pill);
    background-color: var(--ed-clean);
    flex: none;
  }

  .ed-workspace[data-stream="paused"] .ed-status-dot {
    background-color: var(--ed-warn);
  }

  .ed-brand-title-row {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
  }

  .ed-brand h1 {
    font-family: var(--ed-font-display);
    font-size: 18px;
    font-weight: 700;
    line-height: 1.1;
    letter-spacing: -0.04em;
    color: var(--ed-ink);
    white-space: nowrap;
  }

  .ed-model-pill {
    padding: 2px 7px;
    border: 1px solid var(--ed-border);
    border-radius: var(--ed-radius-pill);
    background-color: var(--ed-surface-elev);
    color: var(--ed-accent-text);
    font: 600 10.5px/1.2 var(--ed-font-mono);
    white-space: nowrap;
  }

  .ed-brand-sub {
    display: block;
    color: var(--ed-muted);
    font: 400 11px/1.25 var(--ed-font-mono);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ed-segmented {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 3px;
    border: 1px solid var(--ed-border);
    border-radius: var(--ed-radius-pill);
    background-color: var(--ed-surface);
  }

  .ed-segmented button {
    min-height: 28px;
    padding: 4px 12px;
    border: 0;
    border-radius: var(--ed-radius-pill);
    background-color: transparent;
    color: var(--ed-muted);
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    transition: background-color 180ms var(--ed-ease), color 180ms var(--ed-ease);
  }

  .ed-segmented button:hover {
    color: var(--ed-ink);
  }

  .ed-segmented button[aria-pressed="true"],
  .ed-segmented button[aria-current="page"] {
    background-color: var(--ed-accent);
    color: var(--ed-accent-ink);
  }

  .ed-topbar-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 7px;
    min-width: 0;
  }

  .ed-search {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 1 1 130px;
    max-width: 210px;
    min-width: 110px;
    padding: 0 10px;
    height: 34px;
    border: 1px solid var(--ed-border);
    border-radius: var(--ed-radius-pill);
    background-color: var(--ed-surface);
    color: var(--ed-muted);
  }

  .ed-search:focus-within {
    border-color: var(--ed-accent);
  }

  .ed-search input {
    width: 100%;
    min-width: 0;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--ed-ink);
    font-size: 12px;
  }

  .ed-search input::placeholder {
    color: var(--ed-muted);
    opacity: 1;
  }

  .ed-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 34px;
    padding: 5px 11px;
    border: 1px solid var(--ed-border);
    border-radius: 8px;
    background-color: var(--ed-surface);
    color: var(--ed-ink);
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    transition: background-color 160ms var(--ed-ease), border-color 160ms var(--ed-ease);
  }

  .ed-btn:hover {
    background-color: var(--ed-surface-elev);
    border-color: var(--ed-accent);
  }

  .ed-btn.is-primary {
    background-color: var(--ed-accent);
    border-color: var(--ed-accent);
    color: var(--ed-accent-ink);
  }

  .ed-btn.is-alert {
    border-color: var(--ed-alert);
    color: var(--ed-alert);
  }

  .ed-btn.is-compact {
    min-height: 28px;
    padding: 4px 9px;
    font-size: 11px;
  }

  .ed-subbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px 12px;
    padding: 7px 12px;
    border: 1px solid var(--ed-border);
    border-radius: var(--ed-radius-panel);
    background-color: var(--ed-surface);
  }

  .ed-verdict-banner {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    font: 500 11.5px/1.35 var(--ed-font-mono);
    color: var(--ed-ink);
  }

  .ed-verdict-tag {
    padding: 2px 7px;
    border-radius: var(--ed-radius-pill);
    background-color: var(--ed-surface-elev);
    border: 1px solid var(--ed-border);
    color: var(--ed-clean);
    font-size: 10.5px;
    font-weight: 700;
    white-space: nowrap;
  }

  .ed-subbar-tools {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .ed-palette-group {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 2px 4px;
    border: 1px solid var(--ed-border);
    border-radius: var(--ed-radius-pill);
    background-color: var(--ed-bg);
  }

  .ed-palette-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 24px;
    padding: 2px 8px;
    border: 1px solid transparent;
    border-radius: var(--ed-radius-pill);
    background-color: transparent;
    color: var(--ed-muted);
    font: 500 10.5px/1.2 var(--ed-font-mono);
  }

  .ed-palette-btn[aria-pressed="true"] {
    background-color: var(--ed-surface-elev);
    border-color: var(--ed-border);
    color: var(--ed-ink);
    font-weight: 700;
  }

  .ed-palette-dot {
    width: 7px;
    height: 7px;
    border-radius: var(--ed-radius-pill);
    flex: none;
  }

  .ed-stage {
    display: grid;
    grid-template-columns: 274px minmax(0, 1fr) 326px;
    grid-template-areas: "channels primary dock";
    gap: 12px;
    align-items: start;
  }

  html[data-view="trace"] .ed-stage {
    grid-template-columns: minmax(0, 1.65fr) 316px;
    grid-template-areas:
      "primary dock"
      "channels channels";
  }

  html[data-view="matrix"] .ed-stage {
    grid-template-columns: minmax(0, 1.55fr) 296px;
    grid-template-areas:
      "dock dock"
      "primary channels";
  }

  .ed-panel {
    min-width: 0;
    border: 1px solid var(--ed-border);
    border-radius: var(--ed-radius-panel);
    background-color: var(--ed-surface);
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .ed-channel-panel { grid-area: channels; }
  .ed-primary-stage { grid-area: primary; }
  .ed-metrics-dock { grid-area: dock; }

  .ed-panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }

  .ed-panel-head h2 {
    font-family: var(--ed-font-display);
    font-size: 14px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: var(--ed-ink);
  }

  .ed-mono-meta {
    font: 500 11px/1.2 var(--ed-font-mono);
    color: var(--ed-muted);
  }

  .ed-filter-row {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .ed-filter-pill {
    min-height: 26px;
    padding: 3px 9px;
    border: 1px solid var(--ed-border);
    border-radius: var(--ed-radius-pill);
    background-color: var(--ed-bg);
    color: var(--ed-muted);
    font: 600 11px/1.2 var(--ed-font-mono);
  }

  .ed-filter-pill[aria-pressed="true"] {
    background-color: var(--ed-accent);
    border-color: var(--ed-accent);
    color: var(--ed-accent-ink);
  }

  .ed-channel-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
  }

  html[data-view="trace"] .ed-channel-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .ed-channel-btn {
    width: 100%;
    text-align: left;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 4px 8px;
    padding: 7px 9px;
    border: 1px solid var(--ed-border);
    border-radius: 9px;
    background-color: var(--ed-bg);
    color: var(--ed-ink);
    transition: border-color 160ms var(--ed-ease), background-color 160ms var(--ed-ease);
  }

  .ed-channel-btn:hover,
  .ed-channel-btn[aria-pressed="true"] {
    background-color: var(--ed-surface-elev);
    border-color: var(--ed-accent);
  }

  .ed-channel-top {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .ed-channel-dot {
    width: 7px;
    height: 7px;
    border-radius: var(--ed-radius-pill);
    flex: none;
  }

  .ed-channel-name {
    font-size: 12px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ed-channel-count {
    font: 600 11.5px/1.2 var(--ed-font-mono);
    color: var(--ed-ink);
    font-variant-numeric: tabular-nums;
  }

  .ed-channel-bottom {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .ed-channel-policy {
    font: 400 10.5px/1.25 var(--ed-font-mono);
    color: var(--ed-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ed-spark {
    width: 58px;
    height: 16px;
    flex: none;
  }

  .ed-dag-strip {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    padding: 10px;
    border: 1px solid var(--ed-border);
    border-radius: 10px;
    background-color: var(--ed-bg);
  }

  .ed-dag-node {
    min-width: 0;
    padding: 8px 9px;
    border: 1px solid var(--ed-border);
    border-radius: 8px;
    background-color: var(--ed-surface);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .ed-dag-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    font: 700 11px/1.2 var(--ed-font-mono);
  }

  .ed-dag-stage {
    color: var(--ed-accent-text);
  }

  .ed-dag-ms {
    color: var(--ed-muted);
    font-variant-numeric: tabular-nums;
  }

  .ed-dag-action {
    font-size: 11.5px;
    line-height: 1.35;
    color: var(--ed-ink);
  }

  .ed-dag-bar {
    height: 4px;
    border-radius: var(--ed-radius-pill);
    background-color: var(--ed-surface-elev);
    overflow: hidden;
  }

  .ed-dag-bar > span {
    display: block;
    height: 100%;
    border-radius: inherit;
  }

  .ed-dag-meta {
    display: flex;
    justify-content: space-between;
    gap: 6px;
    font: 500 10.5px/1.2 var(--ed-font-mono);
    color: var(--ed-muted);
  }

  .ed-trace-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .ed-trace-row {
    width: 100%;
    display: grid;
    grid-template-columns: 62px 72px minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    border: 1px solid var(--ed-border);
    border-radius: 9px;
    background-color: var(--ed-bg);
    color: var(--ed-ink);
    text-align: left;
    transition: border-color 150ms var(--ed-ease), background-color 150ms var(--ed-ease);
  }

  .ed-trace-row:hover,
  .ed-trace-row[data-selected="true"] {
    background-color: var(--ed-surface-elev);
    border-color: var(--ed-accent);
  }

  .ed-trace-seq {
    font: 600 11px/1.2 var(--ed-font-mono);
    color: var(--ed-muted);
  }

  .ed-trace-kind {
    font: 700 11px/1.2 var(--ed-font-mono);
    color: var(--ed-accent-text);
  }

  .ed-trace-cmd {
    font: 500 12px/1.3 var(--ed-font-mono);
    color: var(--ed-ink);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ed-status-badge {
    padding: 2px 7px;
    border-radius: var(--ed-radius-pill);
    border: 1px solid var(--ed-border);
    background-color: var(--ed-surface);
    font: 700 10.5px/1.2 var(--ed-font-mono);
    text-transform: uppercase;
    white-space: nowrap;
  }

  .ed-status-badge[data-verdict="verified"] { color: var(--ed-clean); }
  .ed-status-badge[data-verdict="drift"] { color: var(--ed-warn); }
  .ed-status-badge[data-verdict="blocked"] { color: var(--ed-alert); }

  .ed-trace-conf {
    font: 600 11px/1.2 var(--ed-font-mono);
    color: var(--ed-muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .ed-deep-tree {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .ed-tree-summary {
    padding: 10px 12px;
    border: 1px solid var(--ed-border);
    border-radius: 10px;
    background-color: var(--ed-bg);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .ed-code-box {
    padding: 9px 10px;
    border: 1px solid var(--ed-border);
    border-radius: 8px;
    background-color: var(--ed-surface);
    color: var(--ed-ink);
    font: 400 11px/1.45 var(--ed-font-mono);
    overflow-x: auto;
    white-space: pre-wrap;
    word-break: break-word;
  }

  .ed-matrix-wrap {
    width: 100%;
    overflow-x: auto;
  }

  .ed-matrix-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
  }

  .ed-matrix-table th,
  .ed-matrix-table td {
    padding: 9px 10px;
    text-align: left;
    border-bottom: 1px solid var(--ed-border);
    white-space: nowrap;
  }

  .ed-matrix-table th {
    font: 600 11px/1.2 var(--ed-font-mono);
    color: var(--ed-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .ed-matrix-table td {
    font-family: var(--ed-font-mono);
    font-variant-numeric: tabular-nums;
    color: var(--ed-ink);
  }

  .ed-dock-grid {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  html[data-view="matrix"] .ed-dock-grid {
    display: grid;
    grid-template-columns: minmax(280px, 1fr) minmax(0, 1.35fr);
    align-items: start;
    gap: 12px;
  }

  .ed-kpi-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .ed-flame-box {
    padding: 10px;
    border: 1px solid var(--ed-border);
    border-radius: 10px;
    background-color: var(--ed-bg);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .ed-flame-track {
    display: flex;
    height: 12px;
    border-radius: 6px;
    overflow: hidden;
    gap: 2px;
  }

  .ed-flame-seg {
    height: 100%;
    border-radius: 3px;
  }

  .ed-flame-seg[data-tone="clean"] { background-color: var(--ed-clean); }
  .ed-flame-seg[data-tone="cyan"] { background-color: var(--ed-cyan); }
  .ed-flame-seg[data-tone="violet"] { background-color: var(--ed-violet); }
  .ed-flame-seg[data-tone="warn"] { background-color: var(--ed-warn); }
  .ed-flame-seg[data-tone="alert"] { background-color: var(--ed-alert); }

  .ed-flame-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 5px 10px;
  }

  .ed-flame-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    font: 500 11px/1.25 var(--ed-font-mono);
    color: var(--ed-muted);
  }

  .ed-flame-item strong {
    color: var(--ed-ink);
  }

  .ed-mini-stats {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .ed-mini-card {
    padding: 8px 10px;
    border: 1px solid var(--ed-border);
    border-radius: 9px;
    background-color: var(--ed-bg);
  }

  .ed-mini-card dt {
    font: 500 10.5px/1.2 var(--ed-font-mono);
    color: var(--ed-muted);
  }

  .ed-mini-card dd {
    margin-top: 3px;
    font: 700 17px/1.1 var(--ed-font-display);
    color: var(--ed-ink);
    font-variant-numeric: tabular-nums;
  }

  .ed-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px 16px;
    padding: 8px 12px;
    border: 1px solid var(--ed-border);
    border-radius: var(--ed-radius-panel);
    background-color: var(--ed-surface);
    font: 500 11px/1.3 var(--ed-font-mono);
    color: var(--ed-muted);
  }

  .ed-footer-metrics {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
  }

  .ed-footer strong {
    color: var(--ed-ink);
  }

  .ed-drawer-backdrop {
    position: fixed;
    inset: 0;
    z-index: 40;
    background-color: rgba(4, 6, 10, 0.58);
    display: flex;
    justify-content: flex-end;
  }

  .ed-drawer {
    width: min(520px, 100vw);
    height: 100%;
    overflow-y: auto;
    padding: 18px;
    background-color: var(--ed-surface);
    color: var(--ed-ink);
    border-left: 1px solid var(--ed-border);
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .ed-drawer-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--ed-border);
  }

  .ed-drawer-head h2 {
    font-family: var(--ed-font-display);
    font-size: 18px;
    font-weight: 700;
  }

  .ed-score-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .ed-score-row {
    padding: 7px 9px;
    border: 1px solid var(--ed-border);
    border-radius: 8px;
    background-color: var(--ed-bg);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .ed-score-label {
    display: flex;
    justify-content: space-between;
    font: 600 11px/1.2 var(--ed-font-mono);
  }

  .ed-drawer-foot {
    margin-top: auto;
    padding-top: 10px;
    border-top: 1px solid var(--ed-border);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  @media (max-width: 1120px) {
    .ed-stage,
    html[data-view="trace"] .ed-stage,
    html[data-view="matrix"] .ed-stage {
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas:
        "primary"
        "dock"
        "channels";
    }
    html[data-view="trace"] .ed-channel-grid,
    .ed-channel-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .ed-dag-strip {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    html[data-view="matrix"] .ed-dock-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (max-width: 760px) {
    .ed-workspace { width: calc(100% - 20px); }
    .ed-topbar {
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
    }
    .ed-topbar-actions {
      justify-content: flex-start;
      flex-wrap: wrap;
    }
    .ed-search {
      max-width: none;
      flex: 1 1 100%;
    }
    .ed-trace-row {
      grid-template-columns: 54px minmax(0, 1fr) auto;
    }
    .ed-trace-kind,
    .ed-trace-conf {
      display: none;
    }
    .ed-channel-grid,
    html[data-view="trace"] .ed-channel-grid,
    .ed-dag-strip,
    .ed-score-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
}`;

const EDITH_LOCKED_GUARD_CSS = `@layer locked-eu-guard {
  [hidden] { display: none; }

  [data-eu-mutable="LOCKED"]:not([hidden]) {
    box-sizing: border-box;
    isolation: isolate;
    visibility: visible;
    opacity: 1;
  }

  [data-eu-id="eu_L2_ed_primary_stage"][data-eu-mutable="LOCKED"]:not([hidden]),
  [data-eu-id="eu_L2_ed_metrics_dock"][data-eu-mutable="LOCKED"]:not([hidden]) {
    min-width: 0;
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

export const EDITH_STYLES_CSS = [
  '@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;',
  '',
  EDITH_RESET_CSS,
  '',
  buildEdithThemeCss(),
  '',
  EDITH_BASE_LAYOUT_CSS,
  '',
  EDITH_LOCKED_GUARD_CSS,
].join('\n');
