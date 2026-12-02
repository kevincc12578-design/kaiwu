import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { buildHavenThemeCss } from './haven-theme.js';

export const HAVEN_STYLES_CSS = [
  '@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;',
  `@layer reset {
  body:has(.hv-shell) {
    margin: 0;
    min-block-size: 100dvh;
    background-color: var(--hv-room-from);
    background-image:
      radial-gradient(ellipse at 15% 2%, #E7DCCC4A, transparent 42%),
      radial-gradient(ellipse at 87% 0%, #DCE9FF52, transparent 47%),
      radial-gradient(ellipse at 90% 100%, #191F2B42, transparent 60%),
      linear-gradient(132deg, var(--hv-room-from) 14%, var(--hv-room-to) 74%);
    color: var(--hv-ink);
  }
  .hv-shell, .hv-shell *, .hv-shell *::before, .hv-shell *::after { box-sizing: border-box; }
  .hv-shell :where(h1, h2, h3, p, ul, figure, dl, dd) { margin: 0; }
  .hv-shell :where(ul) { list-style: none; padding: 0; }
  .hv-shell :where(button, input, select) { font: inherit; color: inherit; }
  .hv-shell :where(button, summary) { cursor: pointer; }
  .hv-shell [hidden] { display: none; }
  .hv-shell :focus-visible { outline: 2px solid var(--hv-accent); outline-offset: 2px; }
}`,
  buildHavenThemeCss(),
  `@layer base-layout.kaiwu-dock { ${REFRACTIVE_GLASS_DOCK_CSS} }`,
  `@layer base-layout {
  .hv-shell {
    --kw-bg: var(--hv-glass-window);
    --kw-surface: var(--hv-glass-card);
    --kw-surface-elevated: color-mix(in srgb, var(--hv-glass-card) 94%, var(--hv-ink));
    --kw-border: var(--hv-border);
    --kw-ink: var(--hv-ink);
    --kw-ink-muted: var(--hv-muted);
    --kw-accent: var(--hv-accent);
    --kw-accent-ink: var(--hv-accent-ink);
    --kw-font-sans: var(--hv-font-sans);
    --kw-font-mono: ui-monospace, Consolas, monospace;
    --kw-radius-lg: var(--hv-radius);
    --kw-radius-md: 10px;
    --kw-shadow-sm: none;
    --kw-dock-bg: var(--hv-dock-bg);
    --kw-dock-border: var(--hv-dock-border);
    --kw-dock-shadow: inset 0 1px #E6F2FF22, 0 6px 18px #12203126;
    --kw-dock-blur: 19px;
    --kw-dock-radius: var(--hv-radius);
    --kw-dock-ink: var(--hv-ink);
    --kw-dock-ink-muted: var(--hv-muted);
    --kw-dock-hover-bg: color-mix(in srgb, var(--hv-dock-active-bg) 37%, transparent);
    --kw-dock-active-bg: var(--hv-dock-active-bg);
    --kw-dock-active-ink: var(--hv-ink);
    --kw-dock-active-border: var(--hv-accent);
    --kw-dock-backplate-bg: var(--hv-dock-backplate-bg);
    --kw-dock-badge-bg: var(--hv-accent);
    --kw-dock-badge-ink: var(--hv-accent-ink);
    --kw-dock-badge-hot-bg: var(--hv-danger);
    --kw-dock-badge-hot-ink: var(--hv-glass-window);
    --kw-dock-w-expanded: var(--hv-dock-w);
    --kw-dock-w-collapsed: var(--hv-dock-w);
    --kw-dock-dur: 180ms;
    --kw-dock-segment-bg: var(--hv-dock-active-bg);
    --kw-dock-tip-bg: var(--hv-ink);
    --kw-dock-tip-ink: var(--hv-glass-window);
    position: relative;
    display: grid;
    grid-template-columns: var(--hv-dock-w) minmax(0, 1fr);
    align-items: stretch;
    gap: var(--hv-gap);
    inline-size: min(calc(100% - 48px), 1392px);
    min-block-size: min(800px, calc(100dvh - 56px));
    margin: clamp(12px, 3.1vh, 28px) auto;
    padding: var(--hv-gap);
    border: 1px solid color-mix(in srgb, var(--hv-border), #D0DFFF 22%);
    border-radius: calc(var(--hv-radius) + 12px);
    background-color: var(--hv-glass-window);
    background-image: linear-gradient(152deg, #E7F2FF0E, transparent 45%);
    box-shadow: inset 0 1px #E3EEFF59, 0 25px 70px #12151D59;
    backdrop-filter: blur(24px) saturate(1.12);
    color: var(--hv-ink);
    font: 500 13.5px/1.42 var(--hv-font-sans);
    -webkit-font-smoothing: antialiased;
  }
  .hv-shell[data-low-gpu="true"], .hv-shell[data-low-gpu="true"] :is(.hv-card, .hv-rail) {
    backdrop-filter: none;
    box-shadow: none;
  }
  .hv-shell h1 { font-size: clamp(19px, 1.7vw, 25px); line-height: 1.13; letter-spacing: -.045em; overflow-wrap: anywhere; }
  .hv-shell h2 { font-size: 16px; line-height: 1.18; letter-spacing: -.022em; }
  .hv-shell h3 { font-size: 14px; line-height: 1.25; }
  .hv-muted { color: var(--hv-muted); font-size: 12px; }
  .hv-positive { color: var(--hv-positive); font-size: 12px; font-weight: 650; }
  .hv-amount { font-variant-numeric: tabular-nums; font-size: clamp(24px, 2.45vw, 36px); line-height: 1; letter-spacing: -.055em; }
  .hv-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
  .hv-inline { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; }
  .hv-icon { display: block; width: 18px; height: 18px; flex: none; }
  .hv-chip {
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    min-block-size: 32px; min-inline-size: 32px; padding: 4px 10px;
    border: 1px solid var(--hv-border); border-radius: 10px; background: var(--hv-glass-card);
    font-size: 12px; font-weight: 650; line-height: 1.2; white-space: nowrap;
    transition: background-color 180ms var(--hv-ease), border-color 180ms var(--hv-ease);
  }
  .hv-chip:hover:not(:disabled) { border-color: var(--hv-accent); }
  .hv-chip:disabled { cursor: default; opacity: .58; }
  .hv-chip--primary { background-color: var(--hv-accent); border-color: var(--hv-accent); color: var(--hv-accent-ink); }
  .hv-chip--icon { padding-inline: 6px; }
  .hv-badge { display: inline-flex; align-items: center; gap: 5px; padding: 3px 7px; border: 1px solid var(--hv-border); border-radius: 99px; font-size: 11px; color: var(--hv-muted); }
  .hv-dot { inline-size: 7px; block-size: 7px; border-radius: 50%; background-color: var(--hv-positive); box-shadow: 0 0 10px color-mix(in srgb, var(--hv-positive) 50%, transparent); }
  .hv-rail { z-index: 2; padding: 9px 7px; gap: 12px; transition: none; }
  .hv-rail .kw-rg-dock-nav { gap: 10px; }
  .hv-rail .kw-rg-dock-group + .kw-rg-dock-group { padding-block-start: 8px; border-block-start: 1px solid var(--hv-dock-border); }
  .hv-rail .kw-rg-dock-route { border-radius: 13px; color: var(--hv-muted); }
  .hv-rail .kw-rg-dock-route[aria-current="page"] { color: var(--hv-ink); }
  .hv-rail .kw-rg-dock-badge { font-size: 10px; }
  .hv-rail .kw-rg-dock-footer { display: grid; justify-items: stretch; gap: 5px; }
  .hv-rail .hv-chip { background: transparent; min-block-size: 40px; }
  .hv-brand {
    display: grid; place-items: center; width: 38px; height: 38px; margin: 2px auto;
    background-color: var(--hv-accent); color: var(--hv-accent-ink);
    border: 1px solid var(--hv-accent); border-radius: 13px;
    background-image: linear-gradient(145deg, #F1F7FF33, transparent 68%);
    box-shadow: inset 0 1px #FCFDFF59, 0 5px 17px #12203F4D;
  }
  .hv-brand .hv-icon { width: 25px; height: 25px; }
  .hv-stage { display: flex; flex-direction: column; gap: var(--hv-gap); min-inline-size: 0; }
  .hv-topbar {
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(250px, auto) auto;
    align-items: center; gap: 12px; min-block-size: 62px; min-inline-size: 0;
    padding: 2px 1px 10px; border-block-end: 1px solid var(--hv-border);
  }
  .hv-topbar > div { min-width: 0; }
  .hv-topbar h1 + p { margin-block-start: 4px; overflow-wrap: anywhere; }
  .hv-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 7px; }
  .hv-palette, .hv-layouts { display: inline-flex; align-items: center; gap: 2px; padding: 2px; border: 1px solid var(--hv-border); border-radius: 10px; }
  .hv-palette button, .hv-layouts button { border: 1px solid transparent; border-radius: 7px; background: transparent; color: var(--hv-muted); min-block-size: 29px; font-size: 11.5px; font-weight: 650; }
  .hv-palette button { display: grid; align-items: center; justify-items: center; inline-size: 27px; padding: 0; }
  .hv-palette button:hover, .hv-layouts button:hover { color: var(--hv-ink); border-color: var(--hv-border); }
  .hv-palette button[aria-pressed="true"], .hv-layouts button[aria-pressed="true"] { background: var(--hv-dock-active-bg); border-color: var(--hv-dock-border); color: var(--hv-ink); }
  .hv-palette span { inline-size: 13px; block-size: 13px; border: 1px solid #FFFFFF70; border-radius: 50%; background-color: var(--swatch); box-shadow: 0 0 8px #14243E33; }
  .hv-layouts button { padding-inline: 8px; }
  .hv-account { display: grid; place-items: center; flex: none; inline-size: 34px; block-size: 34px; border-radius: 50%; border: 1px solid var(--hv-accent); background-color: var(--hv-dock-active-bg); color: var(--hv-ink); font-weight: 750; font-size: 12px; }
  .hv-shell .kw-rg-dock-segment { min-height: 29px; padding-inline: 7px; }
  .hv-shell .hv-range .kw-rg-dock-segment { min-height: 25px; font-size: 11px; }
  .hv-board {
    flex: 1; display: grid; gap: var(--hv-gap); align-items: stretch;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.55fr) minmax(0, 1.18fr);
    grid-template-areas: "target commercial telemetry";
  }
  .hv-stage[data-layout="focus"] .hv-board {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.75fr);
    grid-template-areas: "target commercial" "telemetry telemetry";
  }
  .hv-stage[data-layout="ops"] .hv-board {
    grid-template-columns: minmax(0, 1.28fr) minmax(0, 1.42fr) minmax(0, 1fr);
    grid-template-areas: "telemetry commercial target";
  }
  .hv-board > * { min-inline-size: 0; }
  .hv-board[hidden] { display: none; }
  .hv-target-column { grid-area: target; display: flex; flex-direction: column; gap: var(--hv-gap); }
  .hv-commercial { grid-area: commercial; display: grid; gap: var(--hv-gap); grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); grid-template-rows: 1.2fr 1fr .9fr; grid-template-areas: "revenue revenue" "leads approvals" "sales sales"; }
  .hv-telemetry { grid-area: telemetry; display: flex; flex-direction: column; gap: var(--hv-gap); }
  .hv-stage[data-layout="focus"] .hv-telemetry { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .hv-stage[data-layout="ops"] .hv-commercial { grid-template-areas: "approvals approvals" "revenue revenue" "leads leads" "sales sales"; grid-template-rows: auto; }
  .hv-card {
    position: relative; isolation: isolate; min-inline-size: 0;
    border: 1px solid var(--hv-border); border-radius: var(--hv-radius); padding: 16px;
    background-color: var(--hv-glass-card);
    background-image: linear-gradient(158deg, #D9E8FA12, transparent 46%);
    box-shadow: inset 0 1px #E5F0FF21, 0 5px 23px #11152529;
  }
  .hv-card::after {
    content: ''; position: absolute; inset: 0; padding: 1px; border-radius: inherit;
    pointer-events: none; opacity: 0;
    background: radial-gradient(125px at var(--kw-sheen-x, 50%) var(--kw-sheen-y, 0%), color-mix(in srgb, var(--hv-accent) 68%, #E8F5FF), transparent);
    mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
    mask-composite: exclude;
    transition: opacity 180ms var(--hv-ease);
  }
  .hv-card[data-sheen="active"]::after { opacity: .78; }
  .hv-team { padding-block: 17px; }
  .hv-people { display: flex; flex-wrap: wrap; gap: 6px 10px; margin-block-start: 15px; }
  .hv-people li { display: flex; align-items: center; flex-direction: column; gap: 4px; min-inline-size: 42px; }
  .hv-avatar { display: block; inline-size: 40px; block-size: 40px; }
  .hv-avatar text { fill: #FFF; font: 750 12px var(--hv-font-sans); }
  .hv-target-card { flex: 1; display: flex; flex-direction: column; gap: 12px; min-block-size: 328px; }
  .hv-target-card .hv-muted { margin-block-start: 3px; }
  .hv-gauge {
    position: relative; isolation: isolate; inline-size: min(100%, 224px); aspect-ratio: 1;
    margin: auto; display: grid; place-items: center;
    border-radius: 50%; background-image: radial-gradient(ellipse, color-mix(in srgb, var(--hv-accent) 12%, transparent), transparent 70%);
  }
  .hv-gauge > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .hv-gauge .hv-orbit { inline-size: 82%; max-inline-size: 82%; }
  .hv-orbit .kw-rg-dock-orbit-graphic { inline-size: 100%; block-size: auto; }
  .hv-orbit .kw-rg-dock-orbit-readout { display: none; }
  .hv-gauge-ticks { color: color-mix(in srgb, var(--hv-muted) 58%, transparent); }
  .hv-gauge-forecast { color: var(--hv-accent); }
  .hv-gauge-readout {
    --kw-bg: transparent; --kw-surface: transparent; --kw-border: transparent;
    position: absolute; inset: 0; display: grid; place-items: stretch;
  }
  .hv-gauge-readout > .kw-root { justify-content: center; margin-block-end: 16px; }
  .hv-gauge-readout > .kw-root > header { position: absolute; block-size: 0; overflow: hidden; visibility: hidden; }
  .hv-gauge-caption { position: absolute; inset-block-start: 62%; inset-inline: 0; text-align: center; font-size: 11px; color: var(--hv-muted); }
  .hv-dial-controls { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 7px; }
  .hv-revenue { grid-area: revenue; display: flex; flex-direction: column; justify-content: space-between; gap: 7px; }
  .hv-revenue .hv-amount { display: inline-block; margin-block: 7px 3px; }
  .hv-trend { display: block; inline-size: 100%; block-size: 112px; overflow: visible; }
  .hv-axis { display: flex; justify-content: space-between; gap: 5px; font-size: 11px; color: var(--hv-muted); }
  .hv-leads { grid-area: leads; display: flex; flex-direction: column; justify-content: space-between; gap: 9px; }
  .hv-leads .hv-amount { font-size: clamp(25px, 2.3vw, 33px); }
  .hv-approvals { grid-area: approvals; display: flex; flex-direction: column; gap: 9px; }
  .hv-approval-detail { display: grid; gap: 3px; margin-block: auto; overflow-wrap: anywhere; }
  .hv-approval-detail strong { font-size: 21px; line-height: 1.1; }
  .hv-sales { grid-area: sales; display: flex; flex-direction: column; justify-content: space-between; gap: 8px; }
  .hv-bars { display: grid; grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; align-items: end; gap: clamp(3px, 1vw, 11px); }
  .hv-bars > span { display: grid; justify-items: stretch; align-items: end; min-inline-size: 0; gap: 4px; }
  .hv-bars i { display: block; min-block-size: 3px; border-radius: 5px 5px 2px 2px; background: color-mix(in srgb, var(--hv-accent) 50%, var(--hv-dock-active-bg)); transition: height 260ms var(--hv-ease); }
  .hv-bars .hv-bar-highlight { background: linear-gradient(180deg, var(--hv-accent), color-mix(in srgb, var(--hv-accent) 64%, var(--hv-dock-active-bg))); }
  .hv-bars small { text-align: center; color: var(--hv-muted); font-size: 11px; }
  .hv-kpis { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--hv-gap); }
  .hv-kpi { display: grid; align-content: space-between; gap: 9px; min-block-size: 126px; padding: 13px; }
  .hv-kpi .hv-amount { font-size: clamp(22px, 2vw, 29px); }
  .hv-kpi .hv-trend { block-size: 25px; }
  .hv-switch {
    display: inline-grid; grid-template-columns: 1fr; align-items: center; justify-items: start;
    min-inline-size: 34px; min-block-size: 21px; padding: 2px;
    border: 1px solid var(--hv-border); border-radius: 99px; background-color: var(--hv-dock-bg);
  }
  .hv-switch::before { content: ''; inline-size: 14px; block-size: 14px; border-radius: 50%; background-color: var(--hv-muted); transition: transform 180ms var(--hv-ease); }
  .hv-switch[aria-checked="true"] { background-color: var(--hv-accent); border-color: var(--hv-accent); }
  .hv-switch[aria-checked="true"]::before { background-color: var(--hv-accent-ink); transform: translateX(13px); }
  .hv-player { flex: 1; display: flex; flex-direction: column; gap: 13px; }
  .hv-player h2 + p { margin-block-start: 3px; }
  .hv-playback { flex: 1; display: grid; align-content: center; gap: 10px; }
  .hv-wave {
    display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); place-items: center stretch;
    gap: 2px; block-size: 74px; padding: 11px 8px; touch-action: pan-y; cursor: ew-resize;
    border: 1px solid var(--hv-border); border-radius: 12px; background-color: var(--hv-glass-window);
  }
  .hv-wave span { min-inline-size: 0; min-block-size: 2px; border-radius: 99px; background-color: color-mix(in srgb, var(--hv-muted) 65%, var(--hv-glass-window)); pointer-events: none; }
  .hv-wave span[data-played="true"] { background-color: var(--hv-accent); }
  .hv-player-controls { justify-content: center; gap: 9px; }
  .hv-player-controls .hv-chip--primary { min-inline-size: 44px; min-block-size: 44px; border-radius: 50%; }
  .hv-transport-time { font-variant-numeric: tabular-nums; color: var(--hv-muted); font-size: 12px; }
  .hv-transcript { color: var(--hv-muted); font-size: 12px; }
  .hv-transcript p { margin-block-start: 6px; }
  .hv-route { flex: 1; display: flex; flex-direction: column; gap: 15px; }
  .hv-route > header { border-block-end: 1px solid var(--hv-border); padding-block-end: 12px; }
  .hv-route > header h2 { font-size: 23px; }
  .hv-field { display: grid; gap: 5px; min-inline-size: 0; color: var(--hv-muted); font-size: 12px; }
  .hv-field :is(input, select), .hv-select {
    min-inline-size: 0; max-inline-size: 100%; min-block-size: 35px; padding: 5px 8px;
    border: 1px solid var(--hv-border); border-radius: 8px; background: var(--hv-glass-window); color: var(--hv-ink);
  }
  .hv-search-fields { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 12px; }
  .hv-records { display: grid; gap: 7px; }
  .hv-record {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 9px 16px;
    padding: 10px 12px; border: 1px solid var(--hv-border); border-radius: 12px; background-color: var(--hv-glass-window);
    min-inline-size: 0; overflow-wrap: anywhere;
  }
  .hv-record[data-selected="true"], .hv-record[aria-current="true"] { border-color: var(--hv-accent); }
  button.hv-record { width: 100%; text-align: start; }
  button.hv-record:hover { border-color: var(--hv-accent); }
  .hv-message-view { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: var(--hv-gap); }
  .hv-thread { border: 1px solid var(--hv-border); border-radius: 12px; padding: 14px; min-inline-size: 0; }
  .hv-thread ul { display: grid; gap: 9px; margin-block-start: 12px; }
  .hv-thread li { border-inline-start: 2px solid var(--hv-accent); padding-inline-start: 9px; }
  .hv-thread time { font-size: 11px; color: var(--hv-muted); padding-inline-start: 6px; }
  .hv-week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 7px; }
  .hv-day { padding: 8px; min-inline-size: 0; border: 1px solid var(--hv-border); border-radius: 10px; min-block-size: 130px; }
  .hv-day ul { margin-block-start: 6px; display: grid; gap: 6px; }
  .hv-day .hv-record { display: grid; padding: 6px; gap: 1px; font-size: 12px; }
  .hv-focus-block { padding: 5px; border: 1px solid var(--hv-border); border-radius: 6px; color: var(--hv-positive); font-size: 11px; }
  .hv-analysis-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 9px; }
  .hv-analysis-metrics > div { padding: 11px; border: 1px solid var(--hv-border); border-radius: 11px; background: var(--hv-glass-window); }
  .hv-analysis-metrics dd { font-size: 21px; font-weight: 700; letter-spacing: -.04em; }
  .hv-route > .hv-trend { block-size: 210px; }
  .hv-dialog {
    inline-size: min(440px, calc(100vw - 32px)); max-block-size: calc(100dvh - 32px); padding: 20px; margin: auto;
    border: 1px solid var(--hv-dock-border); border-radius: var(--hv-radius); background: var(--hv-glass-window);
    color: var(--hv-ink); box-shadow: 0 25px 70px #0B102777; backdrop-filter: blur(22px);
  }
  .hv-dialog::backdrop { background: #0B142966; }
  .hv-dialog form { display: grid; gap: 13px; margin-block-start: 12px; }
  .hv-dialog .hv-row { gap: 8px; }
  .hv-toast {
    position: fixed; z-index: 4; inset-block-end: 18px; inset-inline-end: 18px;
    max-inline-size: calc(100% - 36px); border-radius: 11px; padding: 10px 14px;
    border: 1px solid var(--hv-dock-border); background: var(--hv-glass-window); color: var(--hv-ink);
    box-shadow: 0 8px 32px #16192145; opacity: 0; visibility: hidden; pointer-events: none;
    transition: opacity 180ms var(--hv-ease);
  }
  .hv-toast[data-state="open"] { opacity: 1; visibility: visible; }
  @media (max-width: 1120px) {
    .hv-topbar { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "title actions" "tabs tabs"; }
    .hv-stage-title { grid-area: title; }
    .hv-domain-tabs { grid-area: tabs; justify-self: start; }
    .hv-actions { grid-area: actions; }
    .hv-board { grid-template-columns: minmax(0, 1fr) minmax(0, 1.45fr); grid-template-areas: "target commercial" "telemetry telemetry"; }
    .hv-stage[data-layout="focus"] .hv-board { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1.2fr); grid-template-areas: "commercial target" "telemetry telemetry"; }
    .hv-stage[data-layout="ops"] .hv-board { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); grid-template-areas: "telemetry telemetry" "commercial target"; }
    .hv-stage .hv-telemetry { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .hv-week { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  }
  @media (min-width: 741px) and (max-width: 850px) {
    .hv-topbar { grid-template-areas: "title title" "tabs actions"; }
    .hv-commercial { grid-template-areas: "revenue revenue" "leads leads" "approvals approvals" "sales sales"; grid-template-rows: auto; }
    .hv-card { padding: 13px; }
  }
  @media (max-width: 740px) {
    .hv-shell { grid-template-columns: minmax(0, 1fr); width: calc(100% - 20px); padding: 9px; border-radius: 24px; }
    .hv-rail[data-dock-mode="icon-rail"] { width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "brand utilities" "nav nav"; gap: 5px; padding: 5px 7px; }
    .hv-rail .kw-rg-dock-header { grid-area: brand; justify-self: start; }
    .hv-rail .kw-rg-dock-footer { grid-area: utilities; display: flex; }
    .hv-rail .kw-rg-dock-footer .hv-chip { min-inline-size: 40px; }
    .hv-rail .kw-rg-dock-nav { grid-area: nav; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); overflow: visible; gap: 6px; }
    .hv-rail .kw-rg-dock-group { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2px; }
    .hv-rail .kw-rg-dock-group + .kw-rg-dock-group { padding: 0; border: 0; }
    .hv-rail .kw-rg-dock-route { width: 100%; }
    .hv-topbar { grid-template-columns: minmax(0, 1fr); grid-template-areas: "title" "tabs" "actions"; gap: 8px; }
    .hv-domain-tabs { justify-self: stretch; }
    .hv-actions { justify-content: flex-start; }
    .hv-stage .hv-board { grid-template-columns: minmax(0, 1fr); grid-template-areas: "target" "commercial" "telemetry"; }
    .hv-stage[data-layout="focus"] .hv-board { grid-template-columns: minmax(0, 1fr); grid-template-areas: "commercial" "target" "telemetry"; }
    .hv-stage[data-layout="ops"] .hv-board { grid-template-columns: minmax(0, 1fr); grid-template-areas: "telemetry" "commercial" "target"; }
    .hv-stage .hv-telemetry, .hv-stage[data-layout="focus"] .hv-telemetry { display: flex; }
    .hv-week { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .hv-message-view { grid-template-columns: minmax(0, 1fr); }
    .hv-analysis-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 506px) {
    .hv-rail .kw-rg-dock-nav { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .hv-rail .kw-rg-dock-group:last-child { grid-column: 1 / -1; justify-self: center; grid-template-columns: repeat(3, minmax(44px, 1fr)); }
    .hv-commercial { grid-template-columns: minmax(0, 1fr); grid-template-areas: "revenue" "leads" "approvals" "sales"; grid-template-rows: auto; }
    .hv-stage[data-layout="ops"] .hv-commercial { grid-template-areas: "approvals" "revenue" "leads" "sales"; }
    .hv-card { padding: 12px; }
  }
}`,
  '@layer patch-eu {}',
  `@layer locked-eu-guard {
  .hv-shell :is([data-kw-highlighted="true"], [data-kaiwu-active="true"]) { outline: 2px solid var(--hv-accent); outline-offset: -2px; }
  .hv-shell[data-reduced-motion="true"] :is(.hv-chip, .hv-bars i, .hv-toast),
  .hv-shell[data-reduced-motion="true"] .hv-switch::before { transition: none; }
  .hv-shell[data-reduced-motion="true"] .hv-card::after { transition: none; opacity: 0; }
  @media (prefers-reduced-motion: reduce) {
    .hv-shell :is(.hv-chip, .hv-bars i, .hv-toast), .hv-shell .hv-switch::before { transition: none; }
    .hv-shell .hv-card::after { transition: none; opacity: 0; }
  }
}`,
].join('\n');
