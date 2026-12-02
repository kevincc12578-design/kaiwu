import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/index.js';
import { buildCodeXrThemeCss } from './code-xr-theme.js';

export const CODE_XR_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;

@layer reset {
  html, body { margin: 0; min-height: 100%; }
  .cx-workspace, .cx-workspace *, .cx-workspace *::before, .cx-workspace *::after { box-sizing: border-box; }
  .cx-workspace :where(h1, h2, h3, p, dl, dd, figure) { margin: 0; }
  .cx-workspace :where(button, input, select) { font: inherit; color: inherit; }
  .cx-workspace :where(svg) { flex: none; vertical-align: middle; }
}

${buildCodeXrThemeCss()}

@layer base-layout {
  ${REFRACTIVE_GLASS_DOCK_CSS}

  .cx-workspace {
    --kw-bg: var(--cx-surface);
    --kw-surface: var(--cx-surface);
    --kw-surface-elevated: var(--cx-surface-elev);
    --kw-border: var(--cx-border);
    --kw-ink: var(--cx-ink);
    --kw-ink-muted: var(--cx-muted);
    --kw-accent: var(--cx-accent);
    --kw-accent-ink: var(--cx-accent-ink);
    --kw-font-sans: var(--cx-font-sans);
    --kw-font-mono: var(--cx-font-mono);
    --kw-dock-dur: 230ms;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    column-gap: 16px;
    align-items: start;
    min-height: 100vh;
    min-width: 0;
    width: 100%;
    padding: clamp(12px, 2vw, 26px);
    background-color: var(--cx-bg);
    background-image:
      radial-gradient(ellipse at 69% 5%, var(--cx-bg-glow), transparent 66%),
      repeating-linear-gradient(103deg, #3d24150b 0 1px, transparent 2px 9px),
      linear-gradient(143deg, var(--cx-bg-glow), var(--cx-bg) 58%, var(--cx-bg-glow));
    color: var(--cx-ink);
    font: 500 14px/1.45 var(--cx-font-sans);
    overflow-wrap: anywhere;
  }

  .cx-dock.kw-rg-dock {
    --kw-dock-bg: var(--cx-dock-bg);
    --kw-dock-low-gpu-bg: var(--cx-dock-bg);
    --kw-dock-ink: var(--cx-dock-ink);
    --kw-dock-ink-muted: var(--cx-dock-muted);
    --kw-dock-w-expanded: var(--cx-dock-width);
    --kw-dock-w-collapsed: 66px;
    --kw-dock-radius: var(--cx-radius-panel);
    --kw-dock-blur: 0px;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
    --kw-dock-border: color-mix(in srgb, var(--cx-dock-bg) 65%, var(--cx-dock-ink));
    --kw-dock-hover-bg: color-mix(in srgb, var(--cx-dock-bg) 86%, #1b1014);
    --kw-dock-active-bg: color-mix(in srgb, var(--cx-dock-bg) 74%, #1b1014);
    --kw-dock-active-border: color-mix(in srgb, var(--cx-dock-bg) 45%, var(--cx-dock-ink));
    --kw-dock-active-ink: var(--cx-dock-ink);
    --kw-dock-backplate-bg: linear-gradient(135deg, #ffffff10, #ffffff04);
    --kw-dock-badge-bg: var(--kw-dock-active-bg);
    --kw-dock-badge-ink: var(--cx-dock-ink);
    --kw-dock-badge-hot-bg: var(--cx-accent);
    --kw-dock-badge-hot-ink: var(--cx-accent-ink);
    --kw-dock-tip-bg: var(--cx-dock-bg);
    --kw-dock-tip-ink: var(--cx-dock-ink);
    --kw-dock-focus-ring: var(--cx-dock-ink);
    --kw-dock-shadow: inset 0 1px 1px #fff4, 0 16px 36px #21160d36;
    z-index: 1;
    align-self: stretch;
    gap: 15px;
    padding: 12px 9px;
    background-image: linear-gradient(152deg, #ffffff08, transparent 43%, #10080e24);
  }

  .cx-dock .kw-rg-dock-brand {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
  }
  .cx-brand-identity, .cx-profile {
    display: flex;
    gap: 8px;
    align-items: center;
    min-width: 0;
  }
  .cx-brand-identity strong { display: block; font-size: 16px; white-space: nowrap; }
  .cx-brand-identity small { display: block; color: var(--cx-dock-muted); font-size: 11px; white-space: nowrap; }
  .cx-mark {
    display: grid;
    flex: none;
    place-items: center;
    width: 34px;
    aspect-ratio: 1;
    border: 1px solid #ffffff65;
    border-radius: 11px;
    background: linear-gradient(145deg, #ffffff28, #ffffff08);
  }
  .cx-dock .kw-rg-dock-toggle { min-width: 32px; min-height: 36px; padding: 0; }
  .cx-dock[data-collapsed="true"] .kw-rg-dock-brand { flex-direction: column; width: 100%; }
  .cx-dock .kw-rg-dock-search {
    border-color: var(--kw-dock-border);
    background-color: var(--kw-dock-active-bg);
  }
  .cx-search-orb {
    display: grid;
    place-items: center;
    width: 23px;
    aspect-ratio: 1;
    border: 1px solid #ffffff73;
    border-radius: 50%;
    background: radial-gradient(circle at 32% 26%, #ffffff82, transparent 58%),
      conic-gradient(from 30deg, #b0addc54, #fac7a526, #729ab362, #b0addc54);
  }
  .cx-search-orb > svg { width: 14px; height: 14px; }
  .cx-dock .kw-rg-dock-group { gap: 5px; }
  .cx-dock .kw-rg-dock-group-title { font-size: 11px; letter-spacing: 0.08em; }
  .cx-dock .kw-rg-dock-footer { display: grid; gap: 5px; }
  .cx-dock .kw-rg-dock-footer > button { width: 100%; }
  .cx-dock .cx-profile small { display: block; color: var(--cx-dock-muted); font-size: 11px; }

  .cx-stage {
    display: grid;
    grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
    gap: 12px;
    align-content: start;
    align-items: start;
    min-height: calc(100vh - 52px);
    min-width: 0;
    padding: clamp(12px, 1.4vw, 20px);
    border: 1px solid var(--cx-border);
    border-radius: calc(var(--cx-radius-panel) + 4px);
    background-color: var(--cx-surface-elev);
    background-image: linear-gradient(166deg, #ffffff13, transparent 48%);
    box-shadow: inset 0 1px 0 #ffffff32, 0 18px 45px #21160d24;
  }
  .cx-stage[data-layout="studio"] {
    grid-template-areas: "heading heading" "hero hero" "metrics metrics" "actions actions" "revenue revenue";
  }
  .cx-stage[data-layout="focus"] {
    grid-template-areas: "heading heading" "hero hero" "revenue revenue" "metrics actions";
  }
  .cx-stage[data-layout="compact"] {
    grid-template-areas: "heading heading" "metrics metrics" "hero hero" "revenue actions";
  }
  .cx-header { grid-area: heading; }
  .cx-hero-band { grid-area: hero; }
  .cx-kpi-strip { grid-area: metrics; }
  .cx-quick-actions { grid-area: actions; }
  .cx-revenue-band { grid-area: revenue; }
  .cx-stage[data-route]:not([data-route="dashboard"]) {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: "heading";
  }

  .cx-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    min-width: 0;
    padding: 5px 12px;
    border: 1px solid var(--cx-border);
    border-radius: calc(var(--cx-radius-panel) - 5px);
    background-color: var(--cx-surface);
  }
  .cx-heading-copy { min-width: 0; }
  .cx-heading-copy h1 { font-size: clamp(22px, 2.2vw, 30px); line-height: 1.13; letter-spacing: -0.045em; }
  .cx-heading-copy p { margin-top: 3px; font-size: 13px; line-height: 1.35; color: var(--cx-muted); }
  .cx-heading-actions, .cx-palette-controls, .cx-layout-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
  }
  .cx-heading-actions { justify-content: flex-end; flex: 0 0 auto; gap: 8px; }
  .cx-palette-controls, .cx-layout-controls {
    padding: 2px;
    border: 1px solid var(--cx-border);
    border-radius: 12px;
    background: var(--cx-surface-elev);
  }
  .cx-button, .cx-layout-choice, .cx-palette-choice, .cx-icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 36px;
    padding: 5px 10px;
    border: 1px solid var(--cx-border);
    border-radius: 10px;
    background-color: var(--cx-surface-elev);
    color: var(--cx-ink);
    font: 700 12px/1.25 var(--cx-font-sans);
    cursor: pointer;
  }
  .cx-icon-button { min-width: 36px; padding: 5px; }
  .cx-button:hover, .cx-icon-button:hover { border-color: var(--cx-muted); }
  .cx-palette-choice, .cx-layout-choice { min-height: 28px; border-color: transparent; background: transparent; }
  .cx-palette-choice { min-width: 28px; padding: 2px; }
  .cx-layout-choice { padding-inline: 7px; white-space: nowrap; }
  .cx-palette-choice[aria-pressed="true"], .cx-layout-choice[aria-pressed="true"] {
    border-color: var(--cx-border);
    background: var(--cx-surface);
  }
  .cx-swatch { width: 14px; aspect-ratio: 1; border: 1px solid var(--cx-border); border-radius: 50%; }
  .cx-button--primary { background-color: var(--cx-accent); color: var(--cx-accent-ink); border-color: transparent; }

  .cx-card {
    min-width: 0;
    padding: 14px;
    border: 1px solid var(--cx-border);
    border-radius: var(--cx-radius-panel);
    background-color: var(--cx-surface);
    box-shadow: inset 0 1px 0 #fff2, 0 6px 16px #21160d0e;
  }
  .cx-card h2 { font-size: 17px; line-height: 1.2; letter-spacing: -0.015em; }
  .cx-card h3 { font-size: 14px; line-height: 1.25; }
  .cx-card-title, .cx-chart-header, .cx-calendar-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
  }
  .cx-meta { color: var(--cx-muted); font-size: 12px; }
  .cx-hero-band, .cx-revenue-band {
    display: grid;
    grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
    gap: 12px;
    min-width: 0;
  }
  .cx-revenue-band { grid-template-columns: minmax(0, 1.85fr) minmax(0, 1fr); }

  .cx-sprint {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
    padding: 16px 18px;
    border-color: transparent;
    background-color: var(--cx-accent);
    background-image: radial-gradient(ellipse at 86% 0, #ffffff13, transparent 58%),
      repeating-linear-gradient(118deg, #20090a04 0 1px, transparent 1px 13px),
      linear-gradient(118deg, transparent, #1b101410);
    color: var(--cx-accent-ink);
  }
  .cx-sprint h2 { margin: 6px 0; font-size: clamp(22px, 2.25vw, 34px); line-height: 1.1; }
  .cx-sprint p, .cx-sprint-tag { font-size: 12px; }
  .cx-sprint-tag { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 4px 10px; }
  .cx-sprint-tag strong { padding: 3px 8px; border: 1px solid currentColor; border-radius: 999px; }
  .cx-sprint-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; margin: 10px 0; }
  .cx-sprint-stats dt { font: 700 19px/1.2 var(--cx-font-mono); }
  .cx-sprint-stats dd { font-size: 11px; }
  .cx-sprint-actions, .cx-chart-controls, .cx-form-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .cx-sprint .cx-button { min-height: 32px; background: var(--cx-accent-ink); color: var(--cx-accent); }
  .cx-sprint .cx-button--outline { border-color: currentColor; background: transparent; color: inherit; }
  .cx-orbit-wrap { position: relative; margin: 12px 16px; min-width: 0; }
  .cx-sprint .kw-rg-dock-orbit, .cx-sprint .kw-rg-dock-orbit-caption { color: inherit; }
  .cx-avatar {
    width: 30px;
    height: 30px;
    border-radius: 50%;
  }
  .cx-avatar text { fill: white; font: 700 14px var(--cx-font-sans); }
  .cx-orbit-person {
    position: absolute;
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    padding: 0;
    border: 1px solid var(--cx-accent-ink);
    border-radius: 50%;
    background: var(--cx-accent);
    cursor: pointer;
  }
  .cx-orbit-person .cx-avatar { width: 31px; height: 31px; }
  .cx-orbit-person:nth-of-type(1) { top: 0; left: 5%; }
  .cx-orbit-person:nth-of-type(2) { top: 8%; right: -6%; }
  .cx-orbit-person:nth-of-type(3) { bottom: 0; right: 8%; }
  .cx-orbit-person:nth-of-type(4) { bottom: 13%; left: -8%; }

  .cx-calendar { min-height: 100%; }
  .cx-calendar-heading { margin-bottom: 8px; }
  .cx-calendar-heading > div { flex: 1; }
  .cx-calendar-date { font: 700 26px/1 var(--cx-font-mono); }
  .cx-week-picker { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; margin-bottom: 7px; }
  .cx-day {
    display: grid;
    justify-items: center;
    min-width: 0;
    min-height: 39px;
    padding: 2px;
    border: 1px solid var(--cx-border);
    border-radius: 8px;
    background: var(--cx-surface-elev);
    font-size: 12px;
    cursor: pointer;
  }
  .cx-day[aria-pressed="true"] { background-color: var(--cx-accent); color: var(--cx-accent-ink); border-color: transparent; }
  .cx-day[data-has-event="true"]::after { content: ""; width: 3px; height: 3px; background: currentColor; border-radius: 50%; }
  .cx-event-list { display: grid; gap: 4px; }
  .cx-event {
    display: flex;
    align-items: center;
    gap: 9px;
    width: 100%;
    min-height: 38px;
    padding: 4px 7px;
    border: 1px solid transparent;
    border-radius: 9px;
    background: var(--cx-surface-elev);
    text-align: start;
    cursor: pointer;
  }
  .cx-event:hover { border-color: var(--cx-border); }
  .cx-event time { color: var(--cx-muted); font: 650 11px/1.2 var(--cx-font-mono); white-space: nowrap; }
  .cx-event strong { display: block; font-size: 12px; }
  .cx-event small { display: block; color: var(--cx-muted); font-size: 11px; }

  .cx-kpi-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; min-width: 0; }
  .cx-kpi-strip > .cx-card { padding: 10px 12px; }
  .cx-kpi-head, .cx-chart-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .cx-kpi-head > strong { font-size: 13px; }
  .cx-kpi-reel {
    --kw-bg: transparent;
    --kw-surface: transparent;
    --kw-border: transparent;
    --kw-shadow-sm: none;
  }
  .cx-kpi-reel > [data-glyph-value] { align-items: start; margin-block: -20px; }
  .cx-kpi-reel > [data-glyph-value] > header { display: none; }
  .cx-kpi-reel > [data-glyph-value] > div { margin-inline-start: -16px; }
  .cx-kpi-foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px; }
  .cx-kpi-foot b { font-size: 12px; font-family: var(--cx-font-mono); }
  .cx-icon-tile {
    display: inline-grid;
    flex: none;
    place-items: center;
    width: 33px;
    aspect-ratio: 1;
    border: 1px solid var(--cx-border);
    border-radius: 10px;
    background: var(--cx-surface-elev);
    color: var(--cx-ink);
  }
  .cx-kpi-head .cx-icon-tile { width: 28px; }

  .cx-quick-actions { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 9px; min-width: 0; }
  .cx-quick-action {
    display: flex;
    align-items: center;
    gap: 7px;
    min-height: 64px;
    padding: 7px;
    border-radius: 14px;
    text-align: start;
    cursor: pointer;
  }
  .cx-quick-action:hover { background-color: var(--cx-surface-elev); }
  .cx-quick-action strong, .cx-quick-action small { display: block; }
  .cx-quick-action strong { font-size: 12px; }
  .cx-quick-action small { color: var(--cx-muted); font-size: 11px; }
  .cx-stage[data-layout="focus"] :is(.cx-kpi-strip, .cx-quick-actions),
  .cx-stage[data-layout="compact"] .cx-quick-actions { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .cx-stage[data-layout="compact"] .cx-revenue-band { grid-template-columns: minmax(0, 1fr); }

  .cx-revenue-chart, .cx-donut-card { min-height: 100%; }
  .cx-chart-header { flex-wrap: wrap; align-items: flex-start; }
  .cx-chart-header p { margin-top: 3px; }
  .cx-chart-controls .kw-rg-dock-segments {
    --kw-dock-ink: var(--cx-ink);
    --kw-dock-ink-muted: var(--cx-muted);
    --kw-dock-hover-bg: var(--cx-surface-elev);
    --kw-dock-segment-bg: var(--cx-surface);
  }
  .cx-chart-controls .kw-rg-dock-segment { min-height: 28px; font-family: var(--cx-font-mono); }
  .cx-chart-legend { margin-block: 8px 4px; color: var(--cx-muted); font-size: 11px; }
  .cx-chart-legend > span { display: inline-flex; align-items: center; gap: 4px; }
  .cx-key { width: 7px; height: 7px; border-radius: 50%; background-color: var(--cx-accent); }
  .cx-key--cost { background-color: var(--cx-chart-cost); }
  .cx-bars {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 5px;
  }
  .cx-bar-axis {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding-block-end: 16px;
    color: var(--cx-muted);
    font: 500 10px/1 var(--cx-font-mono);
  }
  .cx-bar-list {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    gap: 2px;
    min-width: 0;
    min-height: 136px;
    background: repeating-linear-gradient(to top, var(--cx-border) 0 1px, transparent 1px 25%) top / 100% calc(100% - 16px) no-repeat;
  }
  .cx-bar-group {
    display: grid;
    grid-template-rows: minmax(0, 1fr) 16px;
    justify-items: center;
    min-width: 0;
    padding: 0;
    border: 0;
    border-radius: 3px;
    background: transparent;
    color: var(--cx-muted);
    font: 550 10px/16px var(--cx-font-mono);
    cursor: pointer;
  }
  .cx-bar-group:hover { background: var(--cx-surface-elev); }
  .cx-bar-pair { display: flex; justify-content: center; align-items: end; gap: 2px; width: min(85%, 54px); height: 100%; }
  .cx-bar-pair > i {
    flex: 1;
    min-width: 2px;
    border-radius: 4px 4px 0 0;
    background-color: var(--cx-accent);
    transition: height 250ms var(--cx-ease);
  }
  .cx-bar-pair > i + i { background-color: var(--cx-chart-cost); }
  .cx-donut-body { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 12px; margin-top: 12px; }
  .cx-donut {
    display: grid;
    flex: none;
    place-items: center;
    width: 124px;
    aspect-ratio: 1;
    border-radius: 50%;
  }
  .cx-donut > div {
    display: grid;
    place-content: center;
    width: 77%;
    aspect-ratio: 1;
    border-radius: 50%;
    background-color: var(--cx-surface);
    text-align: center;
  }
  .cx-donut b { font: 750 18px/1.1 var(--cx-font-mono); }
  .cx-donut-keys { display: grid; gap: 4px; flex: 1; min-width: 120px; margin: 0; padding: 0; list-style: none; }
  .cx-donut-keys li { display: flex; align-items: center; gap: 5px; font-size: 11px; }
  .cx-donut-keys strong { margin-inline-start: auto; font-family: var(--cx-font-mono); white-space: nowrap; }

  .cx-route-view { display: grid; gap: 12px; min-width: 0; }
  .cx-route-view > .cx-card { min-height: auto; }
  .cx-stage[data-layout="focus"] .cx-route-view {
    width: min(100%, 860px);
    justify-self: center;
    margin-block-start: 6px;
  }
  .cx-stage[data-layout="compact"] .cx-route-view {
    width: min(100%, 760px);
    gap: 8px;
  }
  .cx-stage[data-layout="compact"] .cx-route-view > .cx-card { padding: 10px; }
  .cx-people-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-block: 10px 14px; }
  .cx-person, .cx-list-row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 8px;
    border: 1px solid var(--cx-border);
    border-radius: 11px;
    background-color: var(--cx-surface-elev);
    text-align: start;
  }
  .cx-person { cursor: pointer; }
  .cx-person:hover { border-color: var(--cx-muted); }
  .cx-person small, .cx-list-row small { display: block; color: var(--cx-muted); }
  .cx-list { display: grid; gap: 6px; margin: 8px 0 0; padding: 0; list-style: none; }
  .cx-list-row > div { flex: 1; min-width: 0; }
  .cx-list-row > .cx-button { flex: none; }
  .cx-list-row[data-unread="true"] { border-inline-start: 3px solid var(--cx-accent); }

  .cx-dialog {
    width: min(520px, calc(100% - 26px));
    max-height: min(82vh, 680px);
    padding: 18px;
    border: 1px solid var(--cx-border);
    border-radius: var(--cx-radius-panel);
    background: var(--cx-surface);
    box-shadow: 0 18px 65px #18101061;
    color: var(--cx-ink);
    overflow-y: auto;
  }
  .cx-dialog:not([open]) { display: none; }
  .cx-dialog::backdrop { background-color: #17111bb0; }
  .cx-dialog-header { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
  .cx-dialog-header h2 { font-size: 20px; }
  .cx-dialog-form { display: grid; gap: 10px; }
  .cx-dialog-form > label { display: grid; gap: 3px; font-weight: 700; }
  .cx-dialog input {
    width: 100%;
    min-height: 40px;
    padding: 6px 9px;
    border: 1px solid var(--cx-border);
    border-radius: 9px;
    background-color: var(--cx-surface-elev);
  }
  .cx-search-results { display: grid; gap: 4px; margin: 8px 0 0; padding: 0; list-style: none; }
  .cx-search-results button { justify-content: flex-start; width: 100%; }
  .cx-toast {
    position: sticky;
    grid-column: 1 / -1;
    inset-block-end: 14px;
    z-index: 2;
    justify-self: end;
    margin-block-start: -62px;
    padding: 10px 14px;
    border: 1px solid var(--cx-border);
    border-radius: 14px;
    background: var(--cx-surface);
    color: var(--cx-ink);
    box-shadow: 0 8px 26px #21160d31;
    pointer-events: none;
  }
  .cx-toast[data-state="closed"] { visibility: hidden; }

  @media (max-width: 1100px) {
    .cx-header { flex-wrap: wrap; }
    .cx-heading-actions { justify-content: flex-start; }
    .cx-quick-actions { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .cx-kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .cx-hero-band, .cx-revenue-band { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .cx-sprint { grid-template-columns: minmax(0, 1fr); }
    .cx-orbit-wrap { justify-self: center; margin-block: 0; }
  }
  @media (max-width: 900px) {
    .cx-workspace { column-gap: 10px; }
    .cx-stage[data-layout="focus"] {
      grid-template-areas: "heading heading" "revenue revenue" "hero hero" "metrics metrics" "actions actions";
    }
    .cx-stage[data-layout="compact"] {
      grid-template-areas: "heading heading" "metrics metrics" "actions actions" "hero hero" "revenue revenue";
    }
    .cx-stage[data-layout="compact"] .cx-revenue-band { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 740px) {
    .cx-workspace { grid-template-columns: minmax(0, 1fr); gap: 10px; padding: 9px; }
    .cx-dock.kw-rg-dock { gap: 6px; padding: 6px; }
    .cx-dock .kw-rg-dock-header { flex: 1; min-width: 0; }
    .cx-dock[data-collapsed="true"] :is(.kw-rg-dock-header, .kw-rg-dock-brand) { flex-direction: row; }
    .cx-dock .kw-rg-dock-brand { width: auto; justify-content: flex-start; }
    .cx-dock .kw-rg-dock-search { min-width: 38px; min-height: 38px; justify-content: center; padding-inline: 4px; }
    .cx-dock .kw-rg-dock-search :is(.kw-rg-dock-label, .kw-rg-dock-shortcut),
    .cx-dock .kw-rg-dock-footer .kw-rg-dock-label { display: none; }
    .cx-dock .kw-rg-dock-footer { order: 0; display: flex; flex: none; }
    .cx-dock .kw-rg-dock-footer > button { width: auto; min-width: 38px; min-height: 38px; padding: 0 4px; }
    .cx-dock .kw-rg-dock-nav { order: 1; max-width: 100%; }
    .cx-dock .kw-rg-dock-route { white-space: nowrap; }
    .cx-stage { padding: 10px; min-height: 0; }
    .cx-heading-actions { flex: 1 1 auto; }
    .cx-header { padding: 9px; }
    .cx-hero-band, .cx-revenue-band, .cx-stage[data-layout="compact"] .cx-revenue-band {
      grid-template-columns: minmax(0, 1fr);
    }
    .cx-sprint { grid-template-columns: minmax(0, 1fr) auto; }
    .cx-orbit-wrap { width: min(25vw, 132px); margin-inline: 6px; }
    .cx-orbit-person { width: 27px; height: 27px; }
    .cx-orbit-person .cx-avatar { width: 24px; height: 24px; }
    .cx-people-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 480px) {
    .cx-kpi-strip, .cx-quick-actions, .cx-stage[data-layout] :is(.cx-kpi-strip, .cx-quick-actions) {
      grid-template-columns: minmax(0, 1fr);
    }
    .cx-quick-action { min-height: 52px; }
    .cx-quick-action strong { font-size: 13px; }
    .cx-chart-header { flex-direction: column; }
  }
}

@layer patch-eu {}

@layer locked-eu-guard {
  .cx-workspace [data-kaiwu-active="true"] { outline: 2px solid currentColor; outline-offset: -3px; }
  .cx-workspace :where(button, input, select):focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
  .cx-workspace[data-low-gpu="true"] :is(.cx-dock, .cx-card, .cx-stage, .cx-dialog, .cx-toast) { box-shadow: none; }
  .cx-workspace[data-low-gpu="true"] .kw-rg-dock-orbit-point { filter: none; }
  .cx-workspace[data-reduced-motion="true"] .cx-bar-pair > i { transition: none; }
  @media (prefers-reduced-motion: reduce) {
    .cx-workspace .cx-bar-pair > i { transition: none; }
  }
}
`;
