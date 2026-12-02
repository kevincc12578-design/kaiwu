import { buildTalmoThemeCss } from './talmo-theme.js';

const TALMO_RESET_CSS = `@layer reset {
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
    background-color: var(--tm-bg);
    color: var(--tm-ink);
    font-family: var(--tm-font-sans);
    font-size: 13px;
    line-height: 1.48;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }
  h1, h2, h3, p, figure, dl, dd, ul { margin: 0; }
  ul { padding: 0; list-style: none; }
  button, input, select { font: inherit; color: inherit; }
  button { cursor: pointer; }
  button:disabled { cursor: default; opacity: 0.48; }
  :focus-visible { outline: 2px solid var(--tm-accent); outline-offset: 2px; }
  [data-kw-highlighted="true"],
  [data-kaiwu-active="true"] {
    outline: 2px solid var(--tm-accent);
    outline-offset: -3px;
  }
}`;

const TALMO_BASE_LAYOUT_CSS = `@layer base-layout {
  .tm-shell {
    min-block-size: 100vh;
    background-color: var(--tm-bg);
    color: var(--tm-ink);
    font-family: var(--tm-font-sans);
  }
  .tm-sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .tm-icon {
    display: inline-block;
    width: 16px;
    height: 16px;
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.65;
    stroke-linecap: round;
    stroke-linejoin: round;
    vertical-align: middle;
  }
  .tm-workspace {
    width: min(100% - 56px, 1500px);
    margin-inline: auto;
  }
  .tm-header {
    display: grid;
    grid-template-columns: minmax(158px, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 14px;
    padding-block: 11px;
    border-bottom: 1px solid var(--tm-border);
  }
  .tm-brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .tm-brand-mark {
    display: grid;
    place-items: center;
    flex: none;
    width: 38px;
    height: 38px;
    border-radius: var(--tm-radius-pill);
    color: var(--tm-invert-ink);
    background-color: var(--tm-invert-bg);
  }
  .tm-brand-mark .tm-icon { width: 21px; height: 21px; stroke-width: 1.45; }
  .tm-brand-word {
    display: block;
    font-family: var(--tm-font-display);
    font-weight: 700;
    font-size: 22px;
    line-height: 0.95;
    letter-spacing: -0.07em;
  }
  .tm-brand-caption {
    color: var(--tm-muted);
    font-size: 11px;
    margin-top: 3px;
    display: block;
    white-space: nowrap;
  }
  .tm-segmented {
    display: inline-flex;
    align-items: center;
    width: fit-content;
    max-width: 100%;
    gap: 3px;
    padding: 3px;
    border: 1px solid var(--tm-border);
    border-radius: var(--tm-radius-pill);
    background-color: var(--tm-surface-subtle);
  }
  .tm-segmented button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 30px;
    gap: 6px;
    border: 0;
    border-radius: var(--tm-radius-pill);
    padding: 5px 11px;
    background: transparent;
    color: var(--tm-muted);
    font-weight: 600;
    white-space: nowrap;
    transition: color 180ms var(--tm-ease), background-color 180ms var(--tm-ease);
  }
  .tm-segmented button:hover { color: var(--tm-ink); }
  .tm-segmented button[aria-pressed="true"] { color: var(--tm-ink); background-color: var(--tm-surface); }
  .tm-view-tabs { background-color: var(--tm-surface); }
  .tm-view-tabs button { min-height: 32px; padding-inline: 14px; }
  .tm-view-tabs button[aria-current="page"] {
    color: var(--tm-invert-ink);
    background-color: var(--tm-invert-bg);
  }
  .tm-header-actions { display: flex; justify-content: flex-end; align-items: center; gap: 8px; min-width: 0; }
  .tm-search {
    position: relative;
    display: flex;
    align-items: center;
    flex: 1 1 140px;
    max-width: 196px;
    min-width: 0;
    gap: 7px;
    padding-inline: 11px 8px;
    color: var(--tm-muted);
    background-color: var(--tm-surface);
    border: 1px solid var(--tm-border);
    border-radius: var(--tm-radius-pill);
  }
  .tm-search:focus-within { border-color: var(--tm-accent); }
  .tm-search input {
    min-width: 0;
    width: 100%;
    height: 36px;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--tm-ink);
  }
  .tm-search-cue {
    position: absolute;
    left: 34px;
    right: 28px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    pointer-events: none;
  }
  .tm-search:focus-within .tm-search-cue,
  .tm-search[data-filled="true"] .tm-search-cue { display: none; }
  .tm-kbd {
    padding: 1px 5px;
    border: 1px solid var(--tm-border);
    border-radius: 5px;
    font: 10px/1.4 var(--tm-font-mono);
    pointer-events: none;
  }
  .tm-button, .tm-icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    min-height: 38px;
    padding: 7px 14px;
    border: 1px solid var(--tm-border);
    border-radius: var(--tm-radius-pill);
    background-color: var(--tm-surface);
    color: var(--tm-ink);
    font-weight: 600;
    white-space: nowrap;
    transition: background-color 180ms var(--tm-ease), border-color 180ms var(--tm-ease);
  }
  .tm-button:hover, .tm-icon-button:hover { background-color: var(--tm-surface-subtle); }
  .tm-icon-button { width: 38px; padding: 0; flex: none; }
  .tm-button.primary {
    background-color: var(--tm-invert-bg);
    border-color: var(--tm-invert-bg);
    color: var(--tm-invert-ink);
  }
  .tm-button.primary:hover {
    background-color: color-mix(in srgb, var(--tm-invert-bg) 88%, var(--tm-invert-ink));
  }
  .tm-theme-day, html[data-theme="dark"] .tm-theme-night { display: none; }
  html[data-theme="dark"] .tm-theme-day { display: inline-block; }

  .tm-stage { padding-top: 16px; }
  .tm-page-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px 16px;
    margin-bottom: 14px;
  }
  .tm-stage h1 {
    font: 700 clamp(32px, 3.6vw, 48px)/0.98 var(--tm-font-display);
    letter-spacing: -0.065em;
  }
  .tm-page-description { color: var(--tm-muted); font-size: 12.5px; margin-top: 6px; }
  .tm-page-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
  .tm-palette-pills {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 6px;
    border: 1px solid var(--tm-border);
    border-radius: var(--tm-radius-pill);
    background-color: var(--tm-surface);
  }
  .tm-palette-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 24px;
    padding: 3px 8px;
    border: 1px solid transparent;
    border-radius: var(--tm-radius-pill);
    background: transparent;
    color: var(--tm-muted);
    font: 500 10.5px/1 var(--tm-font-mono);
    transition: background-color 180ms var(--tm-ease), color 180ms var(--tm-ease);
  }
  .tm-palette-btn[aria-pressed="true"] {
    background-color: var(--tm-surface-subtle);
    border-color: var(--tm-border);
    color: var(--tm-ink);
    font-weight: 600;
  }
  .tm-palette-swatch {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: none;
  }
  .tm-week-stamp {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 6px 11px;
    border: 1px solid var(--tm-border);
    border-radius: var(--tm-radius-pill);
    background-color: var(--tm-surface);
    color: var(--tm-muted);
    font: 11px/1.3 var(--tm-font-mono);
    white-space: nowrap;
  }
  .tm-week-stamp .tm-icon { width: 13px; height: 13px; }

  .tm-card, .tm-metric {
    min-width: 0;
    border: 1px solid var(--tm-border);
    border-radius: var(--tm-radius-card);
    background-color: var(--tm-surface);
    box-shadow: 0 12px 24px -24px color-mix(in srgb, var(--tm-ink) 32%, transparent);
  }
  .tm-workspace[data-low-gpu="true"] .tm-card,
  .tm-workspace[data-low-gpu="true"] .tm-metric { box-shadow: none; }
  .tm-inverse {
    color: var(--tm-invert-ink);
    border-color: var(--tm-invert-bg);
    background-color: var(--tm-invert-bg);
  }
  .tm-metrics {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 14px;
  }
  .tm-metric { display: flex; flex-direction: column; gap: 6px; min-height: 106px; padding: 12px 16px; }
  .tm-metric-label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    color: var(--tm-muted);
    font-weight: 600;
    font-size: 12px;
  }
  .tm-metric-value {
    font: 700 clamp(24px, 2.4vw, 34px)/1 var(--tm-font-display);
    letter-spacing: -0.05em;
    font-variant-numeric: tabular-nums;
  }
  .tm-metric-value small { font: 500 0.52em/1 var(--tm-font-mono); letter-spacing: -0.04em; }
  .tm-metric-foot { color: var(--tm-muted); margin-top: auto; font-size: 11px; }
  .tm-inverse .tm-metric-label,
  .tm-inverse .tm-metric-foot,
  .tm-inverse small {
    color: color-mix(in srgb, var(--tm-invert-ink) 80%, var(--tm-invert-bg));
  }
  .tm-capacity-line { display: flex; align-items: center; gap: 10px; }
  .tm-capacity-track {
    flex: 1;
    height: 4px;
    border-radius: var(--tm-radius-pill);
    background-color: color-mix(in srgb, var(--tm-invert-ink) 22%, transparent);
    overflow: hidden;
  }
  .tm-capacity-fill {
    display: block;
    height: 100%;
    border-radius: inherit;
    background-color: var(--tm-invert-ink);
  }
  .tm-capacity-line span { flex: none; font-family: var(--tm-font-mono); }
  .tm-status-dot {
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-right: 5px;
    border-radius: 50%;
    background-color: var(--tm-accent);
  }

  .tm-planner-tools {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px 14px;
    margin-bottom: 14px;
  }
  .tm-day-picker { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 3px; width: min(100%, 460px); }
  .tm-day-picker button { display: grid; grid-template-columns: auto auto; gap: 4px 6px; min-width: 0; padding: 6px 8px; font-size: 11px; }
  .tm-day-picker strong { font: 700 16px/1 var(--tm-font-display); letter-spacing: -0.04em; }
  .tm-day-picker button[aria-pressed="true"],
  .tm-filter-pills button[aria-pressed="true"] {
    background-color: var(--tm-invert-bg);
    color: var(--tm-invert-ink);
  }
  .tm-day-meter {
    grid-column: 1 / -1;
    width: 100%;
    height: 2px;
    border-radius: var(--tm-radius-pill);
    background-color: color-mix(in srgb, currentColor 24%, transparent);
  }
  .tm-day-meter span { display: block; height: 100%; border-radius: inherit; background-color: currentColor; opacity: 0.78; }
  .tm-planner-filters { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
  .tm-filter-pills { display: flex; flex-wrap: wrap; gap: 5px; }
  .tm-filter-pills .tm-button { min-height: 33px; padding: 5px 10px; font-size: 11px; }
  .tm-plan-mode button { padding-inline: 9px; font-size: 11px; min-height: 26px; }
  .tm-plan-mode .tm-icon { width: 13px; height: 13px; }

  .tm-schedule-grid { display: grid; grid-template-columns: minmax(0, 2.15fr) minmax(290px, 1fr); align-items: start; gap: 14px; }
  [data-view="planner"] .tm-schedule-grid { grid-template-columns: minmax(0, 3.05fr) minmax(255px, 1fr); }
  .tm-board { overflow: hidden; }
  .tm-board-head, .tm-section-head { padding: 13px 16px; }
  .tm-board-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
  .tm-stage h2, .tm-modal-title { font: 700 19px/1.15 var(--tm-font-display); letter-spacing: -0.04em; }
  .tm-board-meta, .tm-section-caption { margin-top: 3px; color: var(--tm-muted); font-size: 11px; }
  .tm-board-actions { display: flex; align-items: center; gap: 6px; }
  .tm-board-actions .tm-segmented { padding: 3px; }
  .tm-board-actions .tm-segmented button { min-height: 26px; padding: 4px 9px; font-size: 11px; }
  .tm-board-actions .tm-icon-button { width: 32px; min-height: 32px; }
  .tm-empty-board { margin: 0 16px 12px; color: var(--tm-muted); }

  .tm-timeline-scroll { max-width: 100%; overflow-x: auto; scrollbar-width: thin; scrollbar-color: var(--tm-border) transparent; }
  .tm-timeline { min-width: 660px; display: grid; grid-template-columns: 108px minmax(0, 1fr); }
  .tm-timeline-names { position: sticky; left: 0; z-index: 6; min-width: 0; background-color: var(--tm-surface); }
  .tm-timeline-axis, .tm-timeline-name-heading {
    height: 36px;
    position: relative;
    color: var(--tm-muted);
    font: 10px/1.2 var(--tm-font-mono);
  }
  .tm-timeline-name-heading { display: flex; align-items: flex-end; padding: 0 0 6px 14px; }
  .tm-timeline-tick { position: absolute; bottom: 6px; transform: translateX(-50%); white-space: nowrap; }
  .tm-timeline-tick:first-child { transform: none; padding-left: 4px; }
  .tm-timeline-tick:last-of-type { transform: translateX(-100%); padding-right: 4px; }
  .tm-timeline-track { min-width: 0; padding-right: 14px; }
  .tm-timeline-plot { position: relative; isolation: isolate; border-right: 1px solid var(--tm-border); }
  .tm-plot-lanes {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: repeating-linear-gradient(to right, var(--tm-border) 0 1px, transparent 1px calc(100% / 11));
  }
  .tm-lane-grid, .tm-lane-name { border-top: 1px solid var(--tm-border); }
  .tm-lane-grid:nth-child(even) { background-color: color-mix(in srgb, var(--tm-surface-subtle) 32%, transparent); }
  .tm-lane-name { display: flex; align-items: center; gap: 7px; padding: 0 8px 0 12px; }
  .tm-lane-name:nth-child(even) { background-color: color-mix(in srgb, var(--tm-surface-subtle) 28%, var(--tm-surface)); }
  .tm-lane-name strong { display: block; font-size: 12px; font-weight: 650; }
  .tm-lane-name small { display: block; color: var(--tm-muted); font: 9.5px/1.2 var(--tm-font-mono); }
  .tm-avatar {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 26px;
    height: 26px;
    border-radius: var(--tm-radius-pill);
    background-color: var(--tm-surface-subtle);
    color: var(--tm-ink);
    font: 600 9px/1 var(--tm-font-mono);
  }
  .tm-avatar.architecture { background-color: var(--tm-invert-bg); color: var(--tm-invert-ink); }
  .tm-avatar.landscape { background-color: color-mix(in srgb, var(--tm-accent) 18%, var(--tm-surface-subtle)); }
  .tm-now-badge {
    position: absolute;
    top: 0;
    transform: translateX(-50%);
    z-index: 2;
    padding: 2px 6px;
    border-radius: var(--tm-radius-pill);
    background-color: var(--tm-invert-bg);
    color: var(--tm-invert-ink);
    font: 9px/1.1 var(--tm-font-mono);
    pointer-events: none;
  }
  .tm-now-line { position: absolute; inset-block: 0; border-left: 1px solid var(--tm-ink); opacity: 0.72; pointer-events: none; }
  .tm-links { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; color: var(--tm-muted); }
  .tm-dependency-line { fill: none; stroke: currentColor; stroke-width: 1.25; opacity: 0.75; }
  .tm-dependency-arrow { fill: currentColor; opacity: 0.88; }
  .tm-dependency.is-linked { color: var(--tm-accent); }
  .tm-dependency.is-linked .tm-dependency-line { stroke-width: 2; opacity: 1; }
  .tm-dependency.is-dimmed { opacity: 0.25; }

  .tm-session {
    position: absolute;
    display: flex;
    align-items: center;
    gap: 5px;
    height: 34px;
    min-width: 0;
    z-index: 2;
    padding: 2px 6px 2px 3px;
    border: 1px solid transparent;
    border-radius: var(--tm-radius-pill);
    text-align: left;
    cursor: grab;
    user-select: none;
    touch-action: pan-y;
    background-color: var(--tm-invert-bg);
    color: var(--tm-invert-ink);
    box-shadow: 0 4px 8px -6px color-mix(in srgb, var(--tm-ink) 50%, transparent);
    transition: opacity 160ms var(--tm-ease);
  }
  [data-view="planner"] .tm-session { height: 39px; }
  .tm-session[data-status="penciled"] {
    border: 1px dashed var(--tm-muted);
    background-color: var(--tm-surface);
    color: var(--tm-ink);
  }
  .tm-session[data-status="done"] {
    background-color: var(--tm-surface-subtle);
    color: var(--tm-muted);
    box-shadow: none;
  }
  .tm-session.is-linked { z-index: 3; box-shadow: 0 0 0 2px var(--tm-accent); }
  .tm-session.is-dimmed { opacity: 0.36; }
  .tm-session.is-dragging { z-index: 4; cursor: grabbing; }
  .tm-session-icon {
    flex: none;
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border-radius: var(--tm-radius-pill);
    background-color: color-mix(in srgb, currentColor 14%, transparent);
  }
  .tm-session-icon .tm-icon { width: 12px; height: 12px; }
  .tm-session-text { min-width: 0; }
  .tm-session-title { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; font-weight: 600; line-height: 1.18; }
  .tm-session-time { display: none; margin-top: 2px; font: 9px/1.1 var(--tm-font-mono); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  [data-view="planner"] .tm-session-time { display: block; }
  .tm-session.is-compact { padding: 0; justify-content: center; }
  .tm-session.is-compact .tm-session-icon { width: min(22px, 100%); }
  .tm-session.is-compact .tm-session-text { display: none; }

  .tm-legend {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 14px;
    padding: 10px 16px 11px;
    border-top: 1px solid var(--tm-border);
  }
  .tm-legend span { display: inline-flex; align-items: center; gap: 5px; color: var(--tm-muted); font-size: 10.5px; }
  .tm-legend i { display: inline-block; width: 16px; height: 6px; border-radius: var(--tm-radius-pill); background-color: var(--tm-invert-bg); }
  .tm-legend .penciled { background-color: transparent; border: 1px dashed var(--tm-muted); }
  .tm-legend .done { background-color: var(--tm-surface-subtle); }
  .tm-legend .follows { height: 1.5px; border-radius: 0; background-color: var(--tm-muted); }

  .tm-agenda-list { padding: 0 16px 12px; }
  .tm-agenda-entry {
    display: grid;
    grid-template-columns: minmax(70px, 0.5fr) minmax(0, 2.5fr) auto;
    align-items: center;
    gap: 9px;
    width: 100%;
    padding: 9px 0;
    text-align: left;
    background: transparent;
    border: 0;
    border-top: 1px solid var(--tm-border);
  }
  .tm-agenda-entry time { font: 11px/1.3 var(--tm-font-mono); }
  .tm-agenda-entry strong, .tm-agenda-entry small { display: block; overflow-wrap: anywhere; }
  .tm-agenda-entry small { color: var(--tm-muted); }

  .tm-right-panel { display: grid; gap: 12px; min-width: 0; }
  .tm-next-card { padding: 15px 16px; }
  .tm-next-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
  .tm-inverse .tm-section-caption,
  .tm-next-meta,
  .tm-later-project,
  .tm-later-heading {
    color: color-mix(in srgb, var(--tm-invert-ink) 80%, var(--tm-invert-bg));
  }
  .tm-live-dot {
    width: 8px;
    height: 8px;
    flex: none;
    margin: 5px 4px 0 0;
    border-radius: 50%;
    background-color: var(--tm-accent);
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--tm-accent) 24%, transparent);
  }
  .tm-next-feature {
    padding: 13px 14px;
    border: 1px solid color-mix(in srgb, var(--tm-invert-ink) 18%, transparent);
    border-radius: calc(var(--tm-radius-card) - 5px);
    background-color: color-mix(in srgb, var(--tm-invert-bg) 93%, var(--tm-invert-ink));
  }
  .tm-next-countdown {
    display: inline-block;
    padding: 3px 7px;
    border-radius: var(--tm-radius-pill);
    background-color: color-mix(in srgb, var(--tm-invert-ink) 14%, transparent);
    font: 10px/1.2 var(--tm-font-mono);
  }
  .tm-next-title {
    margin-block: 8px 4px;
    font: 700 clamp(20px, 2.2vw, 28px)/1.05 var(--tm-font-display);
    letter-spacing: -0.045em;
    overflow-wrap: anywhere;
  }
  .tm-next-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; font-size: 11px; }
  .tm-next-meta time { font-family: var(--tm-font-mono); }
  .tm-next-meta .tm-icon { width: 13px; height: 13px; }
  .tm-next-actions { display: flex; justify-content: space-between; align-items: center; gap: 7px; flex-wrap: wrap; margin-top: 13px; }
  .tm-attendees { display: flex; }
  .tm-attendees .tm-avatar { color: var(--tm-invert-bg); background-color: var(--tm-invert-ink); box-shadow: 0 0 0 2px var(--tm-invert-bg); }
  .tm-attendees .tm-avatar + .tm-avatar { margin-left: -4px; }
  .tm-next-buttons { display: flex; align-items: center; gap: 5px; }
  .tm-next-buttons .tm-button { min-height: 31px; padding: 5px 10px; font-size: 11px; }
  .tm-next-buttons .light-action { background-color: var(--tm-invert-ink); border-color: var(--tm-invert-ink); color: var(--tm-invert-bg); }
  .tm-next-buttons .quiet-action { background-color: transparent; border-color: color-mix(in srgb, var(--tm-invert-ink) 28%, transparent); color: var(--tm-invert-ink); }
  .tm-later-heading { margin: 16px 0 4px; font-size: 11px; font-weight: 650; }
  .tm-later-item {
    display: grid;
    grid-template-columns: 48px minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 50px;
    padding: 7px 0;
    text-align: left;
    background: transparent;
    color: inherit;
    border: 0;
    border-top: 1px solid color-mix(in srgb, var(--tm-invert-ink) 18%, transparent);
  }
  .tm-later-item time { font: 11px/1.2 var(--tm-font-mono); }
  .tm-later-title, .tm-later-project { display: block; overflow-wrap: anywhere; }
  .tm-later-title { font-size: 12px; font-weight: 650; }
  .tm-later-project { margin-top: 2px; font-size: 11px; }

  .tm-summary-card { padding: 14px; }
  .tm-stats-total, .tm-stat {
    padding: 9px 11px;
    border: 1px solid var(--tm-border);
    border-radius: calc(var(--tm-radius-card) - 8px);
    background-color: color-mix(in srgb, var(--tm-surface) 64%, var(--tm-bg));
  }
  .tm-stats-total { margin-block: 10px 7px; }
  .tm-stats-total dt, .tm-stat dt { color: var(--tm-muted); font-size: 11px; }
  .tm-stats-total dd, .tm-stat dd { font: 700 22px/1.05 var(--tm-font-display); letter-spacing: -0.04em; margin-top: 3px; }
  .tm-stats-total dd { font-size: 32px; }
  .tm-stats-total p { margin-top: 4px; color: var(--tm-muted); font-size: 11px; }
  .tm-stats-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
  .tm-availability { margin: 8px 0 0; }
  .tm-availability li { display: flex; align-items: center; gap: 8px; padding: 7px 0; border-top: 1px solid var(--tm-border); }
  .tm-availability strong { display: block; font-size: 12px; }
  .tm-availability small { display: block; color: var(--tm-muted); font: 10px/1.3 var(--tm-font-mono); }

  .tm-report-controls { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
  .tm-report-controls button { font-size: 11.5px; }
  .tm-report-delta { font-weight: 700; margin-right: 4px; }
  .tm-report-delta.is-up { color: color-mix(in srgb, var(--tm-invert-ink) 88%, var(--tm-accent)); }
  .tm-chart-grid { display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr); gap: 14px; }
  .tm-chart-card { padding: 15px 16px; }
  .tm-chart-card figcaption { margin-bottom: 10px; }
  .tm-chart-shell { position: relative; min-width: 0; }
  .tm-report-plot { display: block; width: 100%; height: 256px; overflow: hidden; }
  .tm-report-plot text { fill: var(--tm-muted); font: 10px var(--tm-font-mono); }
  .tm-plot-grid { stroke: var(--tm-border); stroke-dasharray: 3 4; }
  .tm-plot-base { stroke: var(--tm-border); }
  .tm-plot-line { fill: none; stroke: var(--tm-ink); stroke-width: 2.2; stroke-linecap: round; }
  .tm-plot-bar { fill: var(--tm-muted); }
  .tm-plot-hit[data-latest="true"] .tm-plot-bar,
  .tm-plot-hit:hover .tm-plot-bar,
  .tm-plot-hit:focus-visible .tm-plot-bar { fill: var(--tm-ink); }
  .tm-plot-point { fill: var(--tm-surface); stroke: var(--tm-accent); stroke-width: 2; }
  .tm-plot-crosshair { stroke: var(--tm-accent); stroke-dasharray: 3 4; }
  .tm-chart-tip {
    position: absolute;
    z-index: 2;
    padding: 5px 8px;
    border-radius: 8px;
    background-color: var(--tm-invert-bg);
    color: var(--tm-invert-ink);
    font: 10px/1.3 var(--tm-font-mono);
    white-space: nowrap;
    pointer-events: none;
    transform: translateX(-50%);
  }

  .tm-status-strip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-top: 14px;
    padding: 10px 0 12px;
    border-top: 1px solid var(--tm-border);
    color: var(--tm-muted);
    font: 10.5px/1.4 var(--tm-font-mono);
  }
  .tm-toast-bar {
    position: fixed;
    z-index: 20;
    inset: auto auto 16px 50%;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 9px;
    width: max-content;
    max-width: calc(100% - 28px);
    padding: 7px 9px 7px 13px;
    border-radius: var(--tm-radius-pill);
    background-color: var(--tm-invert-bg);
    color: var(--tm-invert-ink);
    box-shadow: 0 10px 24px -10px color-mix(in srgb, var(--tm-ink) 42%, transparent);
  }
  .tm-toast-bar strong { font-size: 12px; font-weight: 550; }
  .tm-toast-bar .tm-button {
    min-height: 28px;
    padding: 4px 10px;
    font-size: 11px;
    color: inherit;
    background-color: color-mix(in srgb, var(--tm-invert-ink) 16%, transparent);
    border-color: transparent;
  }

  .tm-dialog {
    width: min(calc(100% - 28px), 480px);
    max-height: calc(100dvh - 28px);
    overflow: auto;
    padding: 20px;
    border: 1px solid var(--tm-border);
    border-radius: var(--tm-radius-card);
    background-color: var(--tm-surface);
    color: var(--tm-ink);
    box-shadow: 0 24px 72px -24px rgba(0, 0, 0, 0.5);
  }
  .tm-dialog::backdrop { background: rgba(17, 18, 20, 0.46); }
  .tm-modal-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 14px; }
  .tm-modal-title { font-size: 23px; overflow-wrap: anywhere; }
  .tm-modal-head .tm-icon-button { width: 32px; min-height: 32px; }
  .tm-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 11px; }
  .tm-field { display: grid; gap: 4px; min-width: 0; font-size: 12px; font-weight: 600; }
  .tm-field.wide { grid-column: 1 / -1; }
  .tm-field input, .tm-field select {
    width: 100%;
    min-width: 0;
    min-height: 38px;
    padding: 6px 9px;
    border: 1px solid var(--tm-border);
    border-radius: 10px;
    background-color: var(--tm-bg);
    color: var(--tm-ink);
    font-weight: 450;
  }
  .tm-modal-actions { display: flex; justify-content: flex-end; gap: 7px; margin-top: 14px; }
  .tm-form-error { color: var(--tm-muted); padding-top: 8px; font-size: 12px; }
  .tm-detail-list { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 8px 14px; }
  .tm-detail-list dt { color: var(--tm-muted); }
  .tm-detail-list dd { text-align: right; overflow-wrap: anywhere; }

  @media (max-width: 1010px) {
    .tm-workspace { width: calc(100% - 36px); }
    .tm-header { gap: 10px; }
    .tm-view-tabs button { padding-inline: 10px; }
    .tm-kbd { display: none; }
    .tm-search-cue { right: 8px; }
  }
  @media (max-width: 900px) {
    .tm-header { grid-template-columns: minmax(0, 1fr) auto; }
    .tm-view-tabs { grid-column: 1 / -1; grid-row: 2; justify-self: center; }
    .tm-schedule-grid,
    [data-view="planner"] .tm-schedule-grid,
    .tm-chart-grid { grid-template-columns: minmax(0, 1fr); }
    .tm-right-panel { grid-template-columns: minmax(0, 1fr); }
  }
  @media (max-width: 768px) {
    .tm-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; }
    .tm-metric { min-height: 98px; }
  }
  @media (max-width: 560px) {
    .tm-workspace { width: calc(100% - 24px); }
    .tm-header { grid-template-columns: minmax(0, 1fr) auto auto; gap: 8px; padding-block: 10px; }
    .tm-header-actions { display: contents; }
    .tm-brand { gap: 7px; }
    .tm-brand-mark { width: 34px; height: 34px; }
    .tm-brand-word { font-size: 19px; }
    .tm-brand-caption { font-size: 9.5px; }
    .tm-theme-toggle { grid-column: 2; grid-row: 1; width: 35px; min-height: 35px; }
    .tm-book-trigger { grid-column: 3; grid-row: 1; min-height: 35px; padding-inline: 10px; font-size: 11px; }
    .tm-view-tabs { grid-column: 1 / -1; grid-row: 2; width: 100%; justify-self: stretch; }
    .tm-view-tabs button { flex: 1 1 0; min-height: 32px; padding: 5px 6px; font-size: 11.5px; }
    .tm-search { grid-column: 1 / -1; grid-row: 3; max-width: none; width: 100%; }
    .tm-search input { height: 34px; }
    .tm-page-head { align-items: flex-start; flex-direction: column; gap: 8px; }
    .tm-palette-pills { max-width: 100%; flex-wrap: wrap; }
    .tm-metric { min-height: 94px; padding: 10px 11px; }
    .tm-metric-value { font-size: 24px; }
    .tm-board-head, .tm-section-head { padding: 11px 12px; }
    .tm-next-card, .tm-summary-card, .tm-chart-card { padding: 12px; }
    .tm-form-grid { grid-template-columns: minmax(0, 1fr); }
  }
}`;

const TALMO_LOCKED_GUARD_CSS = `@layer locked-eu-guard {
  [hidden] { display: none; }

  [data-eu-mutable="LOCKED"]:not([hidden]) {
    box-sizing: border-box;
    isolation: isolate;
    visibility: visible;
    opacity: 1;
  }
  [data-eu-id="eu_L2_tm_kpi_strip"][data-eu-mutable="LOCKED"]:not([hidden]) {
    display: grid;
  }
  [data-eu-id="eu_L2_tm_next_up"][data-eu-mutable="LOCKED"]:not([hidden]) {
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

export const TALMO_STYLES_CSS = [
  '@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;',
  '',
  TALMO_RESET_CSS,
  '',
  buildTalmoThemeCss(),
  '',
  TALMO_BASE_LAYOUT_CSS,
  '',
  '@layer patch-eu {}',
  '',
  TALMO_LOCKED_GUARD_CSS,
].join('\n');
