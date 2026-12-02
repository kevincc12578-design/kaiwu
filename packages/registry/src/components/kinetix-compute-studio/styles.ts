import { REFRACTIVE_GLASS_DOCK_CSS } from '../refractive-glass-dock/styles.js';
import { KINETIX_THEME_CSS } from './kinetix-theme.js';

export const KINETIX_STYLE_ID = 'kaiwu-kinetix-styles';

const base = `@layer base-layout {
  html, body { margin: 0; min-width: 0; background-color: var(--kx-bg); }
  .kx-shell, .kx-shell *, .kx-shell *::before, .kx-shell *::after { box-sizing: border-box; }
  .kx-shell {
    --kw-bg: var(--kx-bg); --kw-surface: var(--kx-surface); --kw-surface-elevated: var(--kx-raised);
    --kw-border: var(--kx-line); --kw-ink: var(--kx-ink); --kw-ink-muted: var(--kx-muted);
    --kw-accent: var(--kx-amber); --kw-accent-ink: var(--kx-on-amber);
    --kw-font-sans: var(--kx-font-sans); --kw-font-mono: var(--kx-font-mono);
    --kw-dock-w-expanded: 218px; --kw-dock-w-collapsed: 69px; --kw-dock-radius: 0px;
    --kw-dock-bg: var(--kx-well); --kw-dock-border: var(--kx-line); --kw-dock-hover-bg: var(--kx-raised);
    --kw-dock-segment-bg: color-mix(in srgb, var(--kx-amber) 15%, var(--kx-surface));
    --kw-dock-active-border: color-mix(in srgb, var(--kx-amber) 48%, var(--kx-line));
    --kw-dock-active-bg: var(--kw-dock-segment-bg); --kw-dock-active-ink: var(--kx-amber);
    --kw-dock-focus-ring: var(--kx-amber); --kw-dock-tip-bg: var(--kx-raised); --kw-dock-tip-ink: var(--kx-ink);
    --kw-dock-backplate-bg: color-mix(in srgb, var(--kx-amber) 14%, transparent);
    --kw-dock-shadow: none; --kw-dock-blur: 0px; --kw-dock-dur: 185ms; --kw-dock-low-gpu-bg: var(--kx-well);
    min-width: 0; min-height: 100vh; position: relative; isolation: isolate;
    background-color: var(--kx-bg); color: var(--kx-ink); font: 500 14px/1.45 var(--kx-font-sans);
    font-variant-numeric: tabular-nums;
  }
  .kx-shell :where(p, h1, h2, h3, ul, ol, figure, dl, dd) { margin: 0; }
  .kx-shell :where(ul, ol) { list-style: none; padding: 0; }
  .kx-shell :where(button, select, input) { font: inherit; color: inherit; }
  .kx-shell :where(button, select, input[type="range"]) { cursor: pointer; }
  .kx-shell :where(button, select, input, a):focus-visible { outline: 2px solid var(--kx-amber); outline-offset: 2px; }
  .kx-shell :where(button:disabled) { cursor: default; }
  .kx-shell small, .kx-shell code, .kx-code { color: var(--kx-muted); font: 500 11px/1.4 var(--kx-font-mono); }
  .kx-shell h2 { font-size: 17px; line-height: 1.3; } .kx-shell h3 { font-size: 15px; }
  .kx-room { display: flex; align-items: start; min-height: 100vh; min-width: 0; }
  .kx-skip { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
  .kx-skip:focus { z-index: 8; inset: 6px; width: max-content; height: max-content; clip-path: none; padding: 7px 12px; background: var(--kx-raised); color: var(--kx-ink); }
  .kx-dock {
    position: sticky; top: 0; z-index: 2; min-height: 100vh; min-height: 100dvh; gap: 22px;
    padding: 18px 13px; border: 0; border-inline-end: 1px solid var(--kx-line);
    background-color: var(--kx-well); background-image: linear-gradient(145deg, color-mix(in srgb, var(--kx-amber) 4%, transparent), transparent 40%);
  }
  .kx-dock .kw-rg-dock-header { padding-bottom: 16px; border-bottom: 1px solid var(--kx-line); }
  .kx-brand { display: flex; align-items: center; gap: 9px; }
  .kx-brand strong { display: block; font: 700 27px/.98 var(--kx-font-display); letter-spacing: -.055em; }
  .kx-brand small { font-size: 9px; letter-spacing: .12em; }
  .kx-mark { display: grid; width: 40px; height: 40px; flex: none; place-items: center; color: var(--kx-amber);
    border: 1px solid var(--kw-dock-active-border); border-radius: 11px; background: var(--kw-dock-active-bg); }
  .kx-dock .kw-rg-dock-toggle { min-width: 25px; min-height: 35px; padding: 0; }
  .kx-dock .kw-rg-dock-group-title { padding: 0 10px 7px; color: var(--kx-muted); font: 580 11px/1.45 var(--kx-font-sans); letter-spacing: .08em; }
  .kx-dock .kw-rg-dock-nav { gap: 23px; }
  .kx-dock .kw-rg-dock-route { min-height: 41px; font-size: 13px; font-weight: 600; }
  .kx-dock .kw-rg-dock-route[aria-current="page"]::after { content: ''; margin-inline-start: auto; width: 3px; height: 13px; border-radius: 2px; background: currentColor; }
  .kx-rail-status { display: grid; gap: 16px; }
  .kx-rail-info { padding: 13px; background: var(--kx-surface); border: 1px solid var(--kx-line); border-radius: 10px; }
  .kx-rail-info > small, .kx-code { letter-spacing: .08em; }
  .kx-rail-info ul { display: grid; gap: 8px; margin-top: 11px; }
  .kx-rail-info li { display: flex; align-items: center; gap: 7px; font-size: 12px; }
  .kx-rail-info li b { margin-left: auto; font: 600 12px var(--kx-font-mono); }
  .kx-online { display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 12px; color: var(--kx-jade); }
  .kx-led, .kx-status::before { display: inline-block; content: ''; flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--kx-jade); }
  .kx-led[data-off="true"], .kx-status[data-off="true"]::before { background: var(--kx-alert); }
  .kx-status { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
  .kx-dock[data-collapsed="true"] { padding-inline: 9px; }
  .kx-dock[data-collapsed="true"] :is(.kx-brand-text, .kx-rail-info, .kx-online > span:last-child) { display: none; }
  .kx-dock[data-collapsed="true"] .kw-rg-dock-route[aria-current="page"]::after { display: none; }

  .kx-stage {
    flex: 1; display: grid; min-width: 0; max-width: 1740px; margin-inline: auto; align-content: start; align-items: stretch;
    grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
    grid-template-areas: "top top" "instruments instruments" "health health" "spectrum queue";
    gap: var(--kx-gap); padding: 18px clamp(15px, 2.1vw, 35px) 24px; outline: none;
  }
  .kx-stage[data-layout="focus"] { grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
    grid-template-areas: "top top" "instruments instruments" "spectrum queue" "health health"; }
  .kx-stage[data-layout="compact"] { gap: 9px; grid-template-columns: minmax(0, 1fr) minmax(0, 1.28fr);
    grid-template-areas: "top top" "health health" "instruments instruments" "queue spectrum"; }
  .kx-topbar { grid-area: top; display: flex; gap: 12px; justify-content: space-between; align-items: center; min-height: 61px;
    padding-bottom: 11px; border-bottom: 1px solid var(--kx-line); }
  .kx-title { min-width: 0; }
  .kx-title h1 { font: 680 clamp(21px, 1.65vw, 27px)/1.16 var(--kx-font-sans); letter-spacing: -.045em; overflow-wrap: anywhere; }
  .kx-title p, .kx-route-heading p, .kx-muted { margin-top: 4px; color: var(--kx-muted); font-size: 12px; }
  .kx-tools, .kx-actions, .kx-layouts, .kx-heading, .kx-field-inline { display: flex; align-items: center; gap: 7px; }
  .kx-tools, .kx-actions { flex-wrap: wrap; }
  .kx-button, .kx-shell :where(select, input[type="search"]), .kx-layouts {
    min-height: 33px; border: 1px solid var(--kx-line); border-radius: 7px; background-color: var(--kx-surface); color: var(--kx-ink);
  }
  .kx-button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 5px 10px; font-size: 12px; font-weight: 650; }
  .kx-button:hover, .kx-shell select:hover { border-color: var(--kw-dock-active-border); background: var(--kx-raised); }
  .kx-button.kx-primary { border-color: var(--kx-amber); background-color: var(--kx-amber); color: var(--kx-on-amber); }
  .kx-button.kx-primary:hover { background: color-mix(in srgb, var(--kx-amber) 89%, var(--kx-ink)); }
  .kx-button:disabled { background: var(--kx-well); color: var(--kx-muted); border-color: var(--kx-line); }
  .kx-icon { width: 33px; padding: 3px; }
  .kx-shell select { max-width: 100%; padding: 4px 6px; font-size: 12px; }
  .kx-layouts { gap: 1px; padding: 2px; background: var(--kx-well); }
  .kx-layouts button { border: 0; border-radius: 5px; padding: 4px 9px; color: var(--kx-muted); background: transparent; font-size: 12px; }
  .kx-layouts button[aria-pressed="true"] { color: var(--kx-ink); background: var(--kx-raised); }
  .kx-card { position: relative; min-width: 0; padding: var(--kx-inset); border: 1px solid var(--kx-line); border-radius: var(--kx-radius);
    background-color: var(--kx-surface); box-shadow: inset 0 1px color-mix(in srgb, var(--kx-ink) 6%, transparent), 0 5px 15px #0000000a; }
  .kx-glass { isolation: isolate; background-image: linear-gradient(120deg, color-mix(in srgb, var(--kx-amber) 5%, transparent), transparent 49%); }
  .kx-glass::after { content: ''; position: absolute; z-index: -1; inset: 0; pointer-events: none; border-radius: inherit; opacity: 0;
    background: radial-gradient(ellipse at var(--kw-sheen-x, 50%) var(--kw-sheen-y, 50%), color-mix(in srgb, var(--kx-amber) 10%, transparent), transparent 49%);
    transition: opacity 170ms var(--kx-ease); }
  .kx-glass[data-sheen="active"]::after { opacity: 1; }
  .kx-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
  .kx-heading { gap: 8px; font-weight: 650; letter-spacing: -.025em; }
  .kx-heading > svg { color: var(--kx-amber); flex: none; }
  .kx-instruments { grid-area: instruments; display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr); gap: var(--kx-gap); }
  .kx-stage[data-layout="focus"] .kx-instruments { grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); }
  .kx-stage[data-layout="compact"] .kx-instruments { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); }
  .kx-stage[data-layout="compact"] .kx-card { padding: 13px; }
  .kx-shell .kw-rg-dock-segments { border-radius: 20px; background-color: var(--kx-well); font-size: 11px; }
  .kx-shell .kw-rg-dock-segment { min-height: 25px; padding: 3px 9px; border-radius: 16px; }
  .kx-shell .kw-rg-dock-segment-indicator { border-radius: 18px; }
  .kx-reading-row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 6px 14px; min-height: 98px; margin-block: 5px; }
  .kx-reading { display: flex; align-items: baseline; min-width: 0; gap: 8px; }
  .kx-reel { --kw-bg: transparent; --kw-surface: transparent; --kw-border: transparent; --kw-shadow-sm: none;
    --kw-ink: var(--kx-ink); margin: -10px -20px -10px -28px; min-width: 0; }
  .kx-reel .kw-root { position: relative; }
  .kx-reel .kw-root > header { position: absolute; width: 1px; height: 1px; visibility: hidden; overflow: hidden; }
  .kx-unit { font: 600 13px/1 var(--kx-font-mono); color: var(--kx-muted); }
  .kx-spark { display: block; width: 100%; height: 33px; }
  .kx-history { color: var(--kx-amber); width: 118px; text-align: end; }
  .kx-history small { display: block; margin-top: 3px; }
  .kx-topology { padding: 11px 14px 8px; background-color: var(--kx-well); border: 1px solid var(--kx-line); border-radius: 10px; }
  .kx-topology figcaption, .kx-map-detail, .kx-quota, .kx-range-ticks, .kx-host-metric { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .kx-topology figcaption { font-size: 12px; }
  .kx-map { position: relative; isolation: isolate; display: grid; grid-template-columns: max-content minmax(20px, 1fr) auto; gap: 5px 0;
    align-items: center; padding-block: 9px; background-image: radial-gradient(circle, color-mix(in srgb, var(--kx-ice) 12%, transparent) .7px, transparent 1px); background-size: 12px 12px; }
  .kx-wires { position: absolute; z-index: -1; top: 9px; bottom: 9px; left: 14%; width: 72%; height: calc(100% - 18px); color: var(--kx-line); }
  .kx-wire-active { color: var(--kx-amber); }
  .kx-map-node { display: flex; align-items: center; justify-content: space-between; gap: 7px; grid-column: 3; min-height: 32px;
    background: var(--kx-surface); border: 1px solid var(--kx-line); padding: 4px 9px; border-radius: 6px; font-size: 12px; }
  .kx-map-node[aria-pressed="true"] { border-color: var(--kw-dock-active-border); color: var(--kx-amber); background: var(--kw-dock-active-bg); }
  .kx-map-node small { font-size: 10px; } .kx-map-node strong { font-weight: 630; }
  .kx-ingress { grid-column: 1; grid-row: 1 / 4; padding: 7px 10px; } .kx-ingress span { display: grid; text-align: start; }
  .kx-map-detail { flex-wrap: wrap; padding-top: 7px; border-top: 1px solid var(--kx-line); color: var(--kx-muted); font-size: 11px; }
  .kx-map-detail strong { color: var(--kx-ink); }
  .kx-cache-display { display: flex; align-items: center; justify-content: center; gap: clamp(16px, 2vw, 35px); margin: 6px auto; }
  .kx-dial { width: 154px; height: 154px; max-width: 100%; display: grid; place-items: center; flex: none; }
  .kx-dial > * { grid-area: 1 / 1; } .kx-ticks { width: 100%; height: 100%; }
  .kx-dial .kw-rg-dock-orbit-value { font: 630 22px/1.12 var(--kx-font-display); } .kx-dial .kw-rg-dock-orbit-caption { font: 10px var(--kx-font-mono); }
  .kx-gauge-key { display: grid; gap: 12px; min-width: 75px; }
  .kx-gauge-key dt, .kx-legend span { display: flex; align-items: center; gap: 6px; color: var(--kx-muted); font-size: 11px; }
  .kx-gauge-key i, .kx-legend i { display: inline-block; width: 8px; height: 3px; background: var(--kx-amber); }
  .kx-gauge-key i, .kx-legend span + span i { background: var(--kx-jade); }
  .kx-gauge-key dd { margin: 1px 0 0 14px; font: 650 21px/1.2 var(--kx-font-display); }
  .kx-switches { display: grid; gap: 0; }
  .kx-switch { width: 100%; display: flex; align-items: center; gap: 9px; padding: 8px 0; min-height: 32px; border: 0;
    border-top: 1px solid var(--kx-line); background: transparent; text-align: start; }
  .kx-switch strong { font-size: 12px; font-weight: 620; } .kx-switch small { margin-left: auto; }
  .kx-switch-track { flex: none; display: inline-flex; align-items: center; width: 28px; height: 16px; padding: 2px;
    margin-left: auto; border-radius: 15px; background-color: var(--kx-line); }
  .kx-switch small + .kx-switch-track { margin-left: 0; }
  .kx-switch-track::before { content: ''; width: 12px; height: 12px; border-radius: 50%; background-color: var(--kx-ink); transition: transform 160ms var(--kx-ease); }
  .kx-switch[aria-checked="true"] .kx-switch-track { background: var(--kx-amber); }
  .kx-switch[aria-checked="true"] .kx-switch-track::before { transform: translateX(12px); background: var(--kx-on-amber); }
  .kx-kpis { grid-area: health; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--kx-gap); }
  .kx-kpi { padding-block: 12px; } .kx-kpi h3 { color: var(--kx-muted); font-size: 12px; font-weight: 550; }
  .kx-kpi-number { font: 600 32px/1.1 var(--kx-font-display); letter-spacing: -.035em; margin: 5px 0 3px; }
  .kx-kpi-number small { margin-left: 4px; }
  .kx-kpi-trace { display: flex; align-items: end; justify-content: space-between; gap: 10px; }
  .kx-kpi-trace small { font-size: 10px; letter-spacing: .06em; }
  .kx-kpi-trace .kx-spark { width: 47%; height: 23px; color: var(--kx-jade); }
  .kx-kpi[data-tone="amber"] .kx-spark { color: var(--kx-amber); } .kx-kpi[data-tone="ice"] .kx-spark { color: var(--kx-ice); }

  .kx-spectrum { grid-area: spectrum; } .kx-queue { grid-area: queue; }
  .kx-legend, .kx-trace-key { display: flex; flex-wrap: wrap; gap: 15px; align-items: center; margin: 12px 0 8px; }
  .kx-plot, .kx-latency-plot { display: flex; align-items: stretch; gap: 7px; }
  .kx-axis { display: flex; flex-direction: column; justify-content: space-between; align-items: end; padding-bottom: 23px; }
  .kx-axis small, .kx-bars small { font-size: 10px; }
  .kx-bars { flex: 1; min-width: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); height: 137px; }
  .kx-bar-pair { display: grid; grid-template-rows: minmax(0, 1fr) 23px; padding: 0; border: 0; background: transparent; min-width: 0; }
  .kx-columns { display: flex; align-items: end; justify-content: center; gap: 4px; border-bottom: 1px solid var(--kx-line);
    background-image: repeating-linear-gradient(to top, transparent 0 calc(33.333% - 1px), var(--kx-line) 33.333%); }
  .kx-columns i { width: clamp(8px, 1.15vw, 20px); border-radius: 3px 3px 0 0; background-color: var(--kx-amber);
    background-image: linear-gradient(to top, #0003, transparent); transition: height var(--kx-motion-ms) var(--kx-ease); }
  .kx-columns i + i { background-color: var(--kx-jade); }
  .kx-bar-pair small { margin: auto 0; color: var(--kx-muted); white-space: nowrap; }
  .kx-bar-pair[aria-pressed="true"] small { color: var(--kx-amber); }
  .kx-spectrum .kx-map-detail { margin-top: 6px; }
  .kx-quota { margin-top: 16px; font-size: 12px; } .kx-quota output { color: var(--kx-amber); font-family: var(--kx-font-mono); }
  .kx-shell input[type="range"] { width: 100%; accent-color: var(--kx-amber); margin: 4px 0; vertical-align: middle; }
  .kx-range-ticks small { font-size: 10px; }
  .kx-lanes { margin-top: 8px; } .kx-lanes > li { display: flex; align-items: center; gap: 10px; padding: 4px 0; font-size: 12px; }
  .kx-lanes b { font: 600 11px var(--kx-font-mono); color: var(--kx-ice); }
  .kx-lanes li:first-child b { color: var(--kx-amber); } .kx-lanes strong { margin-left: auto; }
  .kx-job { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding-top: 8px; margin-top: 6px; border-top: 1px solid var(--kx-line); }
  .kx-link { border: 0; background: transparent; color: var(--kx-amber); font: 650 12px var(--kx-font-sans); margin-left: auto; padding: 3px 0; }
  .kx-route { grid-column: 1 / -1; display: grid; gap: var(--kx-gap); min-width: 0; }
  .kx-route-heading { padding: 3px 0; } .kx-route-heading h2 { font-size: 23px; }
  .kx-stage[data-layout="focus"] .kx-route { width: 94%; justify-self: center; }
  .kx-stage[data-layout="compact"] .kx-route { width: 98%; justify-self: center; }
  .kx-route-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--kx-gap); }
  .kx-host-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr)); gap: var(--kx-gap); }
  .kx-host { text-align: start; display: grid; gap: 7px; }
  .kx-host:hover { border-color: var(--kx-amber); } .kx-host svg { color: var(--kx-amber); }
  .kx-host > strong { font: 600 20px var(--kx-font-mono); } .kx-host-metric { margin-top: 7px; font-size: 12px; }
  .kx-waterfall { display: grid; gap: 9px; margin: 16px 0; } .kx-waterfall li { display: grid; grid-template-columns: 6em 1fr 5ch; align-items: center; gap: 8px; font-size: 12px; }
  .kx-shell meter { width: 100%; height: 9px; appearance: none; background: var(--kx-well); border-radius: 4px; }
  .kx-shell meter::-webkit-meter-bar { background: var(--kx-well); border: 0; }
  .kx-shell meter::-webkit-meter-optimum-value { background: var(--kx-jade); border-radius: 4px; }
  .kx-field-inline { color: var(--kx-muted); font-size: 12px; }
  .kx-trace-key span { font: 12px var(--kx-font-mono); }
  .kx-latency-plot .kx-axis { padding: 0; } .kx-latency-plot svg { flex: 1; min-width: 0; height: 185px; }
  .kx-items { margin-top: 12px; }
  .kx-items li, .kx-node-detail dl > div { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 0; border-top: 1px solid var(--kx-line); }
  .kx-items strong, .kx-items small { display: block; font-size: 12px; } .kx-items small { margin-top: 3px; }
  .kx-items b, .kx-audit time { font: 600 12px var(--kx-font-mono); color: var(--kx-amber); }
  .kx-filters { justify-content: start; } .kx-filters > small { margin-left: auto; }
  .kx-audit li { justify-content: start; } .kx-audit b { color: var(--kx-jade); } .kx-audit b[data-level="warn"] { color: var(--kx-alert); }
  .kx-audit b[data-level="rate"] { color: var(--kx-amber); } .kx-audit time { white-space: nowrap; color: var(--kx-muted); }
  .kx-shell input[type="search"] { padding: 6px 9px; min-width: 0; max-width: 100%; }
  .kx-policy-rate { margin: 19px 0; color: var(--kx-muted); font-family: var(--kx-font-mono); }
  .kx-policy-rate strong { color: var(--kx-ink); font: 650 37px var(--kx-font-display); }
  .kx-route-grid .kx-switches, .kx-route-grid .kx-primary { margin-top: 16px; }
  .kx-dialog { width: min(470px, calc(100% - 24px)); max-height: 84dvh; padding: 20px; border: 1px solid var(--kx-line);
    border-radius: var(--kx-radius); background-color: var(--kx-surface); color: var(--kx-ink); box-shadow: 0 22px 64px #0006; }
  .kx-dialog::backdrop { background: #080a0cc2; }
  .kx-command-body, .kx-node-detail, .kx-form { display: grid; gap: 12px; margin-top: 15px; }
  .kx-form label { display: grid; gap: 4px; font-size: 13px; } .kx-form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .kx-form p, .kx-node-detail p, .kx-empty { font-size: 13px; color: var(--kx-muted); }
  .kx-node-detail dd { font: 600 14px var(--kx-font-mono); }
  .kx-commands button { display: flex; justify-content: space-between; flex-wrap: wrap; width: 100%; gap: 4px 10px; padding: 10px 6px;
    border: 0; border-top: 1px solid var(--kx-line); background: transparent; text-align: start; font-size: 13px; }
  .kx-commands button:hover { background: var(--kx-raised); } .kx-command-body input { width: 100%; }
  .kx-toast { position: sticky; bottom: 12px; z-index: 3; height: 0; display: flex; align-items: end; justify-content: center; pointer-events: none; }
  .kx-toast > span { padding: 8px 15px; border: 1px solid var(--kx-line); border-radius: 22px; color: var(--kx-ink); background: var(--kx-raised); font-size: 13px; }
  @media (max-width: 1170px) {
    .kx-stage { padding-inline: 14px; } .kx-instruments { grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); }
    .kx-thru > .kx-head { align-items: start; } .kx-history { width: 78px; } .kx-cache-display { gap: 12px; }
  }
  @media (max-width: 940px) {
    .kx-topbar { flex-wrap: wrap; } .kx-instruments, .kx-stage[data-layout] .kx-instruments { grid-template-columns: minmax(0, 1fr) minmax(0, .85fr); }
    .kx-stage[data-layout] { grid-template-columns: minmax(0, 1fr) minmax(0, .85fr); }
    .kx-card { padding: 13px; } .kx-reading-row { min-height: 75px; } .kx-history { display: none; }
    .kx-cache-display { gap: 6px; } .kx-dial { width: 140px; height: 140px; } .kx-gauge-key { min-width: 65px; }
    .kx-map-node { padding-inline: 6px; gap: 5px; } .kx-map-node > small { display: none; }
    .kx-topology { padding-inline: 8px; } .kx-kpis { gap: 8px; } .kx-tools { gap: 5px; }
  }
  @media (max-width: 740px) and (min-width: 661px) {
    .kx-room .kx-dock { width: 170px; flex-direction: column; flex-wrap: nowrap; align-items: stretch; }
    .kx-room .kx-dock[data-collapsed="true"] { width: 64px; }
    .kx-dock .kw-rg-dock-nav, .kx-dock .kw-rg-dock-group { display: grid; flex: none; overflow: visible; }
    .kx-dock .kw-rg-dock-footer { margin-top: auto; }
  }
  @media (max-width: 750px) {
    .kx-stage[data-layout] .kx-instruments { grid-template-columns: minmax(0, 1fr); }
    .kx-stage[data-layout] { grid-template-columns: minmax(0, 1fr); grid-template-areas: "top" "instruments" "health" "spectrum" "queue"; }
    .kx-stage[data-layout="focus"] { grid-template-areas: "top" "instruments" "spectrum" "queue" "health"; }
    .kx-stage[data-layout="compact"] { grid-template-areas: "top" "health" "instruments" "queue" "spectrum"; }
    .kx-kpis, .kx-host-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .kx-route-grid { grid-template-columns: minmax(0, 1fr); }
  }
  @media (max-width: 660px) {
    .kx-room { display: block; } .kx-room .kx-dock { position: relative; min-height: auto; width: 100%; flex-direction: row; align-items: center;
      padding: 9px 12px; gap: 6px 12px; border-inline-end: 0; border-bottom: 1px solid var(--kx-line); }
    .kx-dock .kw-rg-dock-header, .kx-dock[data-collapsed="true"] .kw-rg-dock-header { flex-direction: row; gap: 9px; padding: 0; border: 0; }
    .kx-dock .kw-rg-dock-header { flex: 1; } .kx-brand strong { font-size: 22px; }
    .kx-mark { width: 33px; height: 33px; } .kx-mark svg { width: 25px; }
    .kx-brand small { font-size: 8px; } .kx-dock .kw-rg-dock-toggle { margin-left: auto; }
    .kx-dock .kw-rg-dock-nav { order: 1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); flex: 1 0 100%; gap: 6px; overflow: visible; }
    .kx-dock .kw-rg-dock-group { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1px; }
    .kx-dock .kw-rg-dock-route { width: 100%; min-width: 0; min-height: 39px; display: grid; justify-items: center; align-content: center; gap: 3px; padding: 2px; }
    .kx-dock .kw-rg-dock-label { font-size: 10px; }
    .kx-dock .kw-rg-dock-route[aria-current="page"]::after { display: none; }
    .kx-dock .kw-rg-dock-icon { width: 16px; height: 16px; }
    .kx-dock .kw-rg-dock-footer { margin: 0; } .kx-rail-info { display: none; }
    .kx-dock[data-collapsed="true"] .kw-rg-dock-route { min-height: 29px; }
    .kx-dock[data-collapsed="true"] .kx-brand-text { display: block; }
    .kx-stage, .kx-stage[data-layout] { padding: 11px; gap: 10px; }
    .kx-topbar { display: grid; align-items: center; gap: 8px 5px; grid-template-columns: auto auto minmax(0, 1fr) auto;
      grid-template-areas: "title title title launch" "theme palette layouts commands"; }
    .kx-title { grid-area: title; } .kx-tools { display: contents; }
    #kx-theme-toggle { grid-area: theme; } .kx-palette { grid-area: palette; }
    .kx-layouts { grid-area: layouts; justify-self: start; } #kx-cmd-trigger { grid-area: commands; }
    .kx-tools .kx-primary { grid-area: launch; }
    .kx-tools .kx-button, .kx-layouts button { padding-inline: 6px; }
    .kx-instruments { gap: 10px; } .kx-dial { width: 144px; height: 144px; } .kx-cache-display { gap: 24px; }
    .kx-shell .kx-heading { font-size: 15px; } .kx-shell .kw-rg-dock-segment { padding-inline: 6px; }
    .kx-topology { padding-inline: 10px; } .kx-map-node > small { display: block; }
    .kx-route .kx-host-grid { grid-template-columns: minmax(0, 1fr); }
    .kx-stage[data-layout] .kx-route { width: 100%; } .kx-audit li { flex-wrap: wrap; } .kx-audit li > span { flex-basis: 100%; }
  }
}`;

const guards = `@layer locked-eu-guard {
  .kx-shell :is([data-kw-highlighted="true"], [data-kaiwu-active="true"]) { outline: 2px solid var(--kx-amber); outline-offset: -2px; }
  .kx-shell[data-reduced-motion="true"] *, html[data-reduced-motion="true"] .kx-shell * { transition-duration: 0ms; }
  .kx-shell[data-reduced-motion="true"] .kx-glass::after, .kx-shell[data-low-gpu="true"] .kx-glass::after { display: none; }
  html:has(.kx-shell[data-reduced-motion="true"]) { transition-duration: 0ms; }
  .kx-shell[data-low-gpu="true"] .kx-card { box-shadow: none; background-image: none; }
  @media (prefers-reduced-motion: reduce) {
    .kx-shell *, .kx-shell *::before, .kx-shell *::after { transition-duration: 0ms; }
    .kx-glass::after { display: none; }
  }
}`;

export const KINETIX_STYLES_CSS = [
  '@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;',
  KINETIX_THEME_CSS,
  `@layer base-layout.kaiwu-dock {\n${REFRACTIVE_GLASS_DOCK_CSS}\n}`,
  base,
  guards,
].join('\n\n');
