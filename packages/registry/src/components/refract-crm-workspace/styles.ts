import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { buildRefractThemeCss } from './refract-theme.js';

export const REFRACT_STYLE_ID = 'kaiwu-refract-styles';

const resetCss = `@layer reset {
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; min-inline-size: 0; }
  body { background-color: var(--rf-bg); }
  .rf-shell :where(h1, h2, h3, p, ul, ol, figure) { margin: 0; }
  .rf-shell :where(ul, ol) { padding: 0; list-style: none; }
  .rf-shell :where(button, input, select) { font: inherit; color: inherit; }
  .rf-shell :where(button:focus-visible, input:focus-visible, select:focus-visible, a:focus-visible) {
    outline: 2px solid var(--rf-cyan);
    outline-offset: 2px;
  }
}`;

const baseCss = `@layer base-layout {
  .rf-shell {
    --kw-bg: var(--rf-bg);
    --kw-surface: var(--rf-surface);
    --kw-surface-elevated: var(--rf-surface-elevated);
    --kw-border: var(--rf-border);
    --kw-ink: var(--rf-ink);
    --kw-ink-muted: var(--rf-muted);
    --kw-accent: var(--rf-accent);
    --kw-accent-ink: var(--rf-accent-ink);
    --kw-font-sans: var(--rf-font-sans);
    --kw-font-mono: var(--rf-font-mono);
    --kw-dock-bg: var(--rf-dock-bg);
    --kw-dock-border: var(--rf-dock-border);
    --kw-dock-radius: var(--rf-radius-card);
    --kw-dock-ink: var(--rf-ink);
    --kw-dock-ink-muted: var(--rf-muted);
    --kw-dock-hover-bg: var(--rf-surface-elevated);
    --kw-dock-active-bg: color-mix(in srgb, var(--rf-accent) 14%, var(--rf-surface-elevated));
    --kw-dock-active-ink: var(--rf-ink);
    --kw-dock-active-border: color-mix(in srgb, var(--rf-accent) 65%, var(--rf-dock-border));
    --kw-dock-segment-bg: var(--kw-dock-active-bg);
    --kw-dock-backplate-bg: linear-gradient(105deg,
      color-mix(in srgb, var(--rf-cyan) 27%, transparent),
      color-mix(in srgb, var(--rf-coral) 25%, transparent));
    --kw-dock-badge-bg: var(--rf-surface-elevated);
    --kw-dock-badge-ink: var(--rf-ink);
    --kw-dock-badge-hot-bg: var(--rf-accent);
    --kw-dock-badge-hot-ink: var(--rf-accent-ink);
    --kw-dock-shadow: inset 1px 0 16px color-mix(in srgb, var(--rf-cyan) 12%, transparent),
      inset -1px 0 20px color-mix(in srgb, var(--rf-coral) 21%, transparent), 0 18px 36px #130b0844;
    --kw-dock-blur: 18px;
    --kw-dock-w-expanded: 218px;
    --kw-dock-w-collapsed: 68px;
    --kw-dock-dur: var(--rf-motion-ms);
    --kw-dock-focus-ring: var(--rf-cyan);
    --kw-dock-low-gpu-bg: var(--rf-surface-elevated);
    position: relative;
    isolation: isolate;
    min-block-size: 100vh;
    min-inline-size: 0;
    background-color: var(--rf-bg);
    color: var(--rf-ink);
    font: 500 14px/1.42 var(--rf-font-sans);
  }
  .rf-shell::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    background:
      radial-gradient(ellipse at 78% -15%, color-mix(in srgb, var(--rf-coral) 20%, transparent), transparent 52%),
      repeating-linear-gradient(90deg, #180b0a22 0 2px, transparent 2px 58px, #fff1 58px 60px),
      repeating-linear-gradient(90deg, transparent 0 40px, #14090824 48px, transparent 60px),
      linear-gradient(125deg, var(--rf-bg), var(--rf-bg-slat) 62%, var(--rf-bg));
  }
  .rf-room {
    display: flex;
    gap: 16px;
    width: min(100%, 1504px);
    min-block-size: 100vh;
    margin-inline: auto;
    padding: 20px;
  }
  .rf-sr-only, .rf-reel .kw-root > header {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .rf-reel .kw-root > header { visibility: hidden; }
  .rf-skip:focus-visible {
    z-index: 3;
    inset: 10px auto auto 10px;
    inline-size: auto;
    block-size: auto;
    padding: 8px 10px;
    border-radius: 8px;
    background-color: var(--rf-surface-elevated);
    color: var(--rf-ink);
    clip-path: none;
  }

  .rf-dock { gap: 16px; padding: 10px; }
  .rf-dock[data-collapsed="true"] { padding-inline: 6px; }
  .rf-dock .kw-rg-dock-group-title {
    margin-block-end: 4px;
    font: 650 11px/1.4 var(--rf-font-mono);
    letter-spacing: 0.1em;
  }
  .rf-dock .kw-rg-dock-route { font-weight: 600; }
  .rf-brand-head, .rf-brand, .rf-profile, .rf-contact-name {
    display: flex;
    align-items: center;
    gap: 10px;
    min-inline-size: 0;
  }
  .rf-brand-head { justify-content: space-between; min-block-size: 46px; }
  .rf-brand strong { display: block; font-size: 18px; font-weight: 740; letter-spacing: -0.04em; }
  .rf-brand small, .rf-profile small, .rf-list-item small, .rf-dial-heading p { display: block; color: var(--rf-muted); }
  .rf-brand small { font: 650 10px/1.25 var(--rf-font-mono); letter-spacing: 0.08em; }
  .rf-prism {
    flex: 0 0 auto;
    width: 35px;
    height: 35px;
    color: var(--rf-accent-ink);
    border-radius: 11px;
    background: linear-gradient(135deg, var(--rf-accent), var(--rf-coral));
  }
  .rf-dock .rf-collapse { min-width: 36px; min-height: 40px; }
  .rf-dock[data-collapsed="true"] .rf-brand-head { flex-direction: column; gap: 4px; }
  .rf-dock[data-collapsed="true"] :is(.rf-brand-copy, .rf-profile-copy, .rf-quota-caption, .rf-quota-label) {
    display: none;
  }
  .rf-rail-meta { display: grid; gap: 10px; }
  .rf-quota {
    display: grid;
    gap: 6px;
    padding: 10px;
    border: 1px solid var(--rf-dock-border);
    border-radius: 12px;
    background-color: var(--rf-surface-elevated);
    font-size: 12px;
  }
  .rf-quota-title { display: flex; justify-content: space-between; gap: 6px; font-weight: 700; }
  .rf-quota strong { color: var(--rf-accent); font-family: var(--rf-font-mono); }
  .rf-quota-caption { color: var(--rf-muted); }
  .rf-quota progress {
    inline-size: 100%;
    block-size: 5px;
    border: 0;
    border-radius: var(--rf-radius-pill);
    overflow: hidden;
    appearance: none;
    background-color: var(--rf-border);
  }
  .rf-quota progress::-webkit-progress-bar { background-color: var(--rf-border); }
  .rf-quota progress::-webkit-progress-value { background: linear-gradient(90deg, var(--rf-cyan), var(--rf-coral)); }
  .rf-quota progress::-moz-progress-bar { background: linear-gradient(90deg, var(--rf-cyan), var(--rf-coral)); }
  .rf-profile { padding: 6px 2px 2px; }
  .rf-profile strong { display: block; font-size: 13px; }
  .rf-avatar {
    flex: 0 0 auto;
    width: 40px;
    height: 40px;
    border: 1px solid var(--rf-border);
    border-radius: 13px;
    color: var(--rf-ink);
    background: linear-gradient(140deg, var(--rf-surface-elevated), var(--rf-surface));
    font: 700 16px var(--rf-font-mono);
  }
  .rf-dock[data-collapsed="true"] :is(.rf-quota-title, .rf-profile) { justify-content: center; }
  .rf-dock[data-collapsed="true"] .rf-quota { padding-inline: 4px; }

  .rf-stage {
    flex: 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: 14px;
    min-inline-size: 0;
  }
  .rf-stage[data-layout="pipeline"] { --rf-band-gap: 14px; }
  .rf-stage[data-layout="focus"] { --rf-band-gap: 14px; }
  .rf-stage[data-layout="compact"] { --rf-band-gap: 10px; gap: 10px; }
  .rf-glass {
    position: relative;
    isolation: isolate;
    min-inline-size: 0;
    border: 1px solid var(--rf-border);
    border-radius: var(--rf-radius-card);
    background-color: var(--rf-surface);
    box-shadow: inset 2px 0 18px color-mix(in srgb, var(--rf-cyan) 14%, transparent),
      inset -2px 0 20px color-mix(in srgb, var(--rf-coral) 19%, transparent),
      inset 0 1px 0 #fff2, 0 14px 32px #12090636;
    backdrop-filter: blur(14px);
  }
  .rf-glass::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    border-radius: inherit;
    pointer-events: none;
    opacity: 0;
    background: radial-gradient(230px circle at var(--kw-sheen-x, 50%) var(--kw-sheen-y, 50%),
      color-mix(in srgb, var(--rf-coral) 18%, transparent),
      color-mix(in srgb, var(--rf-cyan) 11%, transparent) 44%, transparent 78%);
    transition: opacity var(--rf-motion-ms) var(--rf-ease);
  }
  .rf-glass[data-sheen="active"]::after { opacity: 1; }
  .rf-shell[data-low-gpu="true"] .rf-glass {
    background-color: var(--rf-surface-elevated);
    backdrop-filter: none;
    box-shadow: none;
  }
  .rf-shell[data-low-gpu="true"] .rf-glass::after { display: none; }
  .rf-shell[data-low-gpu="true"] :is(.rf-dock, .kw-rg-dock-orbit-point) { box-shadow: none; filter: none; }
  .rf-panel { padding: 17px; }
  .rf-panel h2 { font-size: 19px; font-weight: 720; letter-spacing: -0.03em; }
  .rf-panel h3 { font-size: 15px; }
  .rf-panel :where(small, .rf-caption) { color: var(--rf-muted); }
  .rf-caption { font-size: 12px; }
  .rf-card-head, .rf-revenue-controls, .rf-kpi-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 9px;
    min-inline-size: 0;
  }

  .rf-topbar {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 10px 14px;
    padding: 6px 12px 6px 16px;
    min-block-size: 64px;
  }
  .rf-greeting { min-inline-size: 0; overflow-wrap: anywhere; }
  .rf-greeting h1 { font-size: clamp(23px, 2.2vw, 32px); font-weight: 740; line-height: 1.05; letter-spacing: -0.05em; }
  .rf-greeting p { margin-block-start: 3px; color: var(--rf-muted); font-size: 12px; }
  .rf-actions, .rf-layout-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .rf-button, .rf-select {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-block-size: 36px;
    min-inline-size: 0;
    max-inline-size: 100%;
    padding: 4px 10px;
    border: 1px solid var(--rf-border);
    border-radius: 10px;
    background-color: var(--rf-surface-elevated);
    color: var(--rf-ink);
    font-weight: 650;
    text-decoration: none;
    cursor: pointer;
  }
  .rf-button svg { flex: 0 0 auto; }
  .rf-button:disabled { opacity: 0.65; cursor: default; }
  .rf-button:is([aria-pressed="true"], :hover:not(:disabled)), .rf-select:hover { border-color: var(--rf-accent); }
  .rf-button[aria-pressed="true"] { background-color: var(--kw-dock-active-bg); }
  .rf-primary, .rf-primary[aria-pressed="true"] { background-color: var(--rf-accent); border-color: var(--rf-accent); color: var(--rf-accent-ink); }
  .rf-icon-button { min-inline-size: 36px; padding-inline: 6px; }
  .rf-command { white-space: nowrap; }
  .rf-command kbd {
    padding: 1px 4px;
    border: 1px solid var(--rf-border);
    border-radius: 4px;
    color: var(--rf-muted);
    font: 650 11px/1.3 var(--rf-font-mono);
  }
  .rf-layout-controls {
    gap: 1px;
    padding: 2px;
    border: 1px solid var(--rf-border);
    border-radius: 11px;
    background-color: var(--rf-surface-elevated);
  }
  .rf-layout-controls .rf-button { min-block-size: 30px; padding-inline: 7px; border-radius: 8px; border-color: transparent; font-size: 12px; }
  .rf-layout-controls .rf-button[aria-pressed="true"] { border-color: var(--rf-accent); }
  .rf-actions .rf-select { font-size: 12px; }
  .rf-actions .rf-primary { white-space: nowrap; }

  .rf-kpis, .rf-mid-band, .rf-bottom-band, .rf-board, .rf-inbox {
    display: grid;
    gap: var(--rf-band-gap);
    min-inline-size: 0;
  }
  .rf-kpis { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .rf-mid-band { grid-template-columns: minmax(0, 1.9fr) minmax(0, 1fr); }
  .rf-bottom-band, .rf-inbox { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .rf-kpi { padding: 15px; }
  .rf-kpi-head { flex-wrap: wrap; gap: 6px; font-size: inherit; font-weight: 650; }
  .rf-kpi-head > span:first-child { color: var(--rf-muted); }
  .rf-kpi-reading { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; min-block-size: 62px; }
  .rf-reel {
    --kw-bg: transparent;
    --kw-surface: transparent;
    --kw-border: transparent;
    --kw-shadow-sm: none;
    min-inline-size: 0;
    margin: -24px -26px;
  }
  .rf-reel .kw-root { position: relative; }
  .rf-reel .kw-egr-readout { margin-inline-end: auto; white-space: nowrap; }
  .rf-kpi svg.rf-sparkline { width: clamp(30px, 4.5vw, 69px); height: auto; color: var(--rf-coral); }
  .rf-kpi svg.rf-sparkline[data-tone="cyan"] { color: var(--rf-cyan); }
  .rf-win-orbit .kw-rg-dock-orbit-readout { display: none; }
  .rf-chip {
    justify-self: start;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 7px;
    border: 1px solid var(--rf-border);
    border-radius: var(--rf-radius-pill);
    background-color: var(--rf-surface-elevated);
    color: var(--rf-ink);
    font: 650 11px/1.2 var(--rf-font-mono);
  }
  .rf-chip[data-tone="positive"] { color: var(--rf-success); }

  .rf-revenue .rf-card-head { flex-wrap: wrap; }
  .rf-revenue-controls { flex-wrap: wrap; justify-content: flex-start; }
  .rf-revenue-figure { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px 10px; margin: 10px 0 9px; }
  .rf-revenue-figure > strong { font-size: clamp(26px, 3vw, 38px); line-height: 1; letter-spacing: -0.05em; font-weight: 740; }
  .rf-chart {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) auto;
    gap: 6px 8px;
    padding: 10px 10px 6px;
    border: 1px solid var(--rf-border);
    border-radius: 12px;
    background-color: var(--rf-surface-elevated);
    color: var(--rf-muted);
    font: 550 11px/1 var(--rf-font-mono);
  }
  .rf-chart svg { display: block; inline-size: 100%; block-size: 144px; overflow: visible; }
  .rf-chart-scale { display: flex; flex-direction: column; justify-content: space-between; text-align: end; }
  .rf-chart-periods { grid-column: 2; display: flex; justify-content: space-between; gap: 2px; }
  .rf-series-legend { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-block-start: 9px; color: var(--rf-muted); font-size: 12px; }
  .rf-series-legend li { display: inline-flex; align-items: center; gap: 6px; }
  .rf-series-legend li::before { content: ''; inline-size: 16px; border-block-start: 2px solid var(--rf-coral); }
  .rf-series-legend li + li::before { border-block-start: 2px dashed var(--rf-cyan); }

  .rf-dial { display: flex; flex-direction: column; gap: 12px; }
  .rf-dial-heading h3 { font-size: 17px; }
  .rf-dial-heading p { font-size: 12px; }
  .rf-dial .rf-avatar { width: 49px; height: 49px; }
  .rf-dial-subject { font-size: 15px; font-weight: 650; }
  .rf-dial-context { color: var(--rf-muted); font-size: 12px; }
  .rf-dialer-controls { display: grid; grid-template-columns: minmax(0, 1fr); gap: 9px; margin-block-start: auto; padding-block-start: 12px; border-block-start: 1px solid var(--rf-border); }
  .rf-dialer-meta { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 8px; color: var(--rf-muted); font-size: 12px; }
  .rf-dialer-meta strong { color: var(--rf-ink); font-variant-numeric: tabular-nums; }
  .rf-dial-buttons { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
  .rf-dial-buttons .rf-button { min-block-size: 40px; }
  .rf-call[aria-pressed="true"] { background-color: var(--rf-success); color: var(--rf-bg); border-color: var(--rf-success); }
  [data-theme="light"] .rf-call[aria-pressed="true"] { color: #fff; }

  .rf-list { display: grid; gap: 6px; margin-block-start: 10px; }
  .rf-list-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px 12px;
    min-inline-size: 0;
    min-block-size: 42px;
    padding: 7px 9px;
    border-radius: 10px;
    border: 1px solid var(--rf-border);
    background-color: var(--rf-surface-elevated);
    color: var(--rf-ink);
    overflow-wrap: anywhere;
    text-align: start;
  }
  button.rf-list-item { cursor: pointer; }
  button.rf-list-item:hover, button.rf-list-item[aria-pressed="true"] { border-color: var(--rf-accent); }
  .rf-list-item small { margin-block-start: 1px; }
  .rf-list-item > :is(.rf-button, time, data, .rf-chip) { flex-shrink: 0; }
  .rf-list-item data, .rf-list-item time { font: 650 12px/1.3 var(--rf-font-mono); }
  .rf-task { display: flex; align-items: center; gap: 8px; inline-size: 100%; cursor: pointer; }
  .rf-task input { flex: 0 0 auto; inline-size: 17px; block-size: 17px; margin: 0; accent-color: var(--rf-accent); }
  .rf-task input:checked + span { color: var(--rf-muted); text-decoration: line-through; }

  .rf-route-view { display: grid; gap: var(--rf-band-gap); grid-column: 1 / -1; min-inline-size: 0; }
  .rf-route-view .rf-panel > p { margin-block-start: 8px; }
  .rf-route-view .rf-panel > p + p { color: var(--rf-muted); }
  .rf-stage[data-layout="focus"] .rf-route-view { inline-size: 93%; justify-self: center; }
  .rf-stage[data-layout="compact"] .rf-route-view { inline-size: 97%; justify-self: center; }
  .rf-stage[data-layout="compact"] .rf-panel { padding: 13px; }
  .rf-stage[data-layout="compact"] .rf-chart svg { block-size: 120px; }
  .rf-board { grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: start; }
  .rf-board .rf-list-item { align-items: start; flex-direction: column; }
  .rf-board .rf-select { min-block-size: 30px; margin-block-start: 3px; font-size: 12px; }
  .rf-calendar-days { display: flex; flex-wrap: wrap; gap: 6px; margin-block-start: 10px; }
  .rf-report-table { inline-size: 100%; table-layout: fixed; margin-block-start: 9px; border-collapse: collapse; }
  .rf-report-table :is(th, td) { padding: 7px 5px; border-block-end: 1px solid var(--rf-border); overflow-wrap: anywhere; text-align: end; }
  .rf-report-table :is(th, td):first-child { text-align: start; }
  .rf-report-table td { font-variant-numeric: tabular-nums; }

  .rf-dialog {
    inline-size: min(550px, calc(100% - 24px));
    max-block-size: min(80dvh, 620px);
    padding: 16px;
    border: 1px solid var(--rf-border);
    border-radius: var(--rf-radius-card);
    background-color: var(--rf-bg);
    color: var(--rf-ink);
    box-shadow: 0 24px 70px #1009086b, inset 2px 0 32px color-mix(in srgb, var(--rf-cyan) 10%, transparent),
      inset -2px 0 32px color-mix(in srgb, var(--rf-coral) 16%, transparent);
  }
  .rf-dialog::backdrop { background-color: #08060999; }
  .rf-dialog h2 { font-size: 20px; letter-spacing: -0.02em; }
  .rf-dialog-body { display: grid; gap: 10px; margin-block-start: 12px; }
  .rf-dialog label { display: grid; gap: 4px; }
  .rf-dialog input {
    inline-size: 100%;
    min-block-size: 40px;
    padding: 6px 9px;
    border: 1px solid var(--rf-border);
    border-radius: 10px;
    background-color: var(--rf-surface-elevated);
  }
  .rf-command-list { display: grid; gap: 5px; }
  .rf-command-list .rf-list-item { inline-size: 100%; }
  .rf-command-list small { color: var(--rf-muted); }
  .rf-dialog .rf-primary { justify-self: end; }
  .rf-toast {
    position: sticky;
    z-index: 4;
    inset-block-end: 16px;
    display: flex;
    justify-content: center;
    align-items: flex-end;
    block-size: 0;
    padding-inline: 12px;
    pointer-events: none;
  }
  .rf-toast > span {
    padding: 8px 13px;
    border: 1px solid var(--rf-border);
    border-radius: var(--rf-radius-pill);
    background-color: var(--rf-surface-elevated);
    color: var(--rf-ink);
    box-shadow: 0 6px 24px #12090644;
    text-align: center;
  }

  @media (min-width: 1061px) {
    .rf-stage[data-layout="focus"] { grid-template-columns: minmax(0, 1.48fr) minmax(0, 1fr); }
    .rf-stage[data-layout="focus"] .rf-mid-band { grid-column: 1; grid-template-columns: minmax(0, 1fr); }
    .rf-stage[data-layout="focus"] .rf-kpis { grid-column: 2; grid-template-columns: repeat(2, minmax(0, 1fr)); align-content: start; }
    .rf-stage[data-layout="focus"] .rf-bottom-band { grid-column: 1 / -1; }
  }
  @media (max-width: 1160px) {
    .rf-topbar { grid-template-columns: minmax(0, 1fr) auto; }
    .rf-actions { grid-column: 1 / -1; }
  }
  @media (max-width: 1060px) { .rf-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 880px) { .rf-room { gap: 10px; padding: 10px; } }
  @media (max-width: 740px) {
    .rf-room { flex-direction: column; }
    .rf-dock { padding: 8px; gap: 8px; }
    .rf-dock .kw-rg-dock-header { flex: 1; }
    .rf-dock[data-collapsed="true"] .rf-brand-head { flex-direction: row; }
    .rf-dock .kw-rg-dock-nav { order: 1; min-inline-size: 0; padding-block: 1px; }
    .rf-dock .rf-rail-meta { grid-auto-flow: column; align-items: center; }
    .rf-dock .rf-quota { min-inline-size: 46px; padding: 5px; }
    .rf-dock .rf-profile { padding: 0; }
    .rf-dock :is(.rf-profile-copy, .rf-quota-caption) { display: none; }
    .rf-dock .rf-avatar { inline-size: 34px; block-size: 34px; }
    .rf-stage, .rf-stage[data-layout] { gap: 10px; }
    .rf-stage .rf-route-view, .rf-stage[data-layout] .rf-route-view { inline-size: 100%; }
    .rf-mid-band, .rf-bottom-band, .rf-inbox, .rf-board { grid-template-columns: minmax(0, 1fr); }
  }
  @media (max-width: 480px) {
    .rf-topbar, .rf-kpis { grid-template-columns: minmax(0, 1fr); }
    .rf-command { justify-self: start; }
    .rf-dock .kw-rg-dock-route { justify-content: center; inline-size: 44px; padding-inline: 0; }
    .rf-dock .kw-rg-dock-label { display: none; }
    .rf-dock .kw-rg-dock-badge { position: absolute; inset: 0 0 auto auto; }
    .rf-card-head { flex-wrap: wrap; }
    .rf-panel { padding: 13px; }
  }
}`;

const lockedGuardCss = `@layer locked-eu-guard {
  html:has(.rf-shell[data-reduced-motion="true"]), html[data-kw-reduced-motion="true"] { transition-duration: 0ms; }
  .rf-shell :is([data-kw-highlighted="true"], [data-kaiwu-active="true"]) {
    outline: 2px solid var(--rf-cyan);
    outline-offset: -2px;
  }
  .rf-shell[data-reduced-motion="true"] .rf-glass::after,
  html[data-kw-reduced-motion="true"] .rf-shell .rf-glass::after,
  html[data-reduced-motion="true"] .rf-shell .rf-glass::after {
    transition: none;
  }
  .rf-shell[data-reduced-motion="true"] .rf-glass::after { opacity: 0; }
  @media (prefers-reduced-motion: reduce) {
    .rf-shell .rf-glass::after { transition: none; opacity: 0; }
  }
}`;

export const REFRACT_STYLES_CSS = [
  '@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;',
  resetCss,
  buildRefractThemeCss(),
  `@layer base-layout.kaiwu-dock {\n${REFRACTIVE_GLASS_DOCK_CSS}\n}`,
  baseCss,
  lockedGuardCss,
].join('\n\n');
