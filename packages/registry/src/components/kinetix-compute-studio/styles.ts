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
    --kw-dock-w-expanded: 220px; --kw-dock-w-collapsed: 68px;
    --kw-dock-ink: var(--kx-muted); --kw-dock-hover-bg: var(--kx-raised);
    --kw-dock-active-border: color-mix(in srgb, var(--kx-amber) 35%, var(--kx-line));
    --kw-dock-active-bg: color-mix(in srgb, var(--kx-amber) 9%, var(--kx-well));
    --kw-dock-active-ink: var(--kx-amber); --kw-dock-segment-bg: var(--kx-raised);
    --kw-dock-focus-ring: var(--kx-amber); --kw-dock-tip-bg: var(--kx-raised); --kw-dock-tip-ink: var(--kx-ink);
    --kw-dock-backplate-bg: color-mix(in srgb, var(--kx-amber) 14%, transparent);
    --kw-dock-shadow: none; --kw-dock-dur: var(--kx-motion-ms);
    --kx-topbar-height: 64px; --kx-gutter: clamp(14px, 2.3vw, 32px);
    --kx-warm-halo: color-mix(in srgb, var(--kx-amber) 11%, transparent);
    --kx-ice-halo: color-mix(in srgb, var(--kx-ice) 10%, transparent);
    min-width: 0; min-height: 100vh; position: relative; isolation: isolate;
    background-color: var(--kx-bg); color: var(--kx-ink); font: 14px/1.5 var(--kx-font-sans);
    font-variant-numeric: tabular-nums;
  }
  .kx-shell::before {
    content: ''; position: fixed; z-index: -1; inset: 0; pointer-events: none;
    background:
      radial-gradient(ellipse at 56% -18%, var(--kx-warm-halo), transparent 63%),
      radial-gradient(ellipse at 106% 76%, var(--kx-ice-halo), transparent 64%),
      linear-gradient(128deg, var(--kx-bg) 17%, var(--kx-well));
  }
  .kx-shell::after {
    content: ''; position: fixed; z-index: -1; inset: 0; pointer-events: none;
    background-image: radial-gradient(circle, color-mix(in srgb, var(--kx-ink) 13%, transparent) .65px, transparent .9px);
    background-size: 20px 20px; mask-image: linear-gradient(110deg, transparent 10%, #000 49%, transparent 96%);
  }
  .kx-shell :where(p, h1, h2, h3, ul, ol, figure, dl, dd) { margin: 0; }
  .kx-shell :where(ul, ol) { list-style: none; padding: 0; }
  .kx-shell :where(button, select, input) { font: inherit; color: inherit; }
  .kx-shell :where(button, select, input[type="range"]) { cursor: pointer; }
  .kx-shell :where(button, select, input, a):focus-visible { outline: 2px solid var(--kx-amber); outline-offset: 2px; }
  .kx-shell :where(button:disabled) { cursor: default; }
  .kx-shell small, .kx-shell code, .kx-code { color: var(--kx-muted); font: 500 11px/1.4 var(--kx-font-mono); }
  .kx-shell h2 { font-size: 16px; line-height: 1.35; }
  .kx-shell h3 { font-size: 15px; }
  .kx-room { display: flex; align-items: start; min-height: 100vh; min-width: 0; }
  .kx-skip { position: fixed; z-index: 10; top: -64px; left: 16px; padding: 8px 14px;
    border-radius: 8px; background: var(--kx-amber); color: var(--kx-on-amber); }
  .kx-skip:focus { top: 12px; }

  .kx-rail-host { position: sticky; inset-block-start: 0; z-index: 8; flex: none; }
  .kx-room .kx-dock {
    display: flex; flex-direction: column; align-items: stretch; min-height: 100dvh; gap: 0; padding: 0;
    border: 0; border-inline-end: 1px solid var(--kx-line); border-radius: 0;
    background: linear-gradient(145deg, color-mix(in srgb, var(--kx-amber) 4%, transparent), transparent 48%), var(--kx-surface);
    box-shadow: inset 0 1px var(--kx-line); backdrop-filter: none; -webkit-backdrop-filter: none;
  }
  .kx-dock .kw-rg-dock-header { min-height: var(--kx-topbar-height); border-block-end: 1px solid var(--kx-line); }
  .kx-brand { display: flex; align-items: center; gap: 10px; padding-inline: 17px; white-space: nowrap; }
  .kx-brand strong, .kx-mobile-brand { display: block; font: 690 19px/1.1 var(--kx-font-display);
    letter-spacing: -.025em; color: var(--kx-ink); }
  .kx-brand small { display: block; margin-top: 4px; font: 11px/1.5 var(--kx-font-sans); }
  .kx-mark { display: grid; place-items: center; width: 33px; height: 33px; flex: none;
    border: 1px solid var(--kw-dock-active-border); border-radius: 9px;
    background: var(--kw-dock-active-bg); color: var(--kx-amber); }
  .kx-dock .kw-rg-dock-nav { display: grid; flex: none; overflow: visible; margin: 23px 11px 0; gap: 5px; }
  .kx-dock .kw-rg-dock-group { display: grid; gap: 5px; }
  .kx-dock .kw-rg-dock-group-title { padding: 0 9px 5px; color: var(--kx-muted); font: 550 11px/1.45 var(--kx-font-sans); }
  .kx-dock .kw-rg-dock-route { min-height: 41px; width: 100%; padding-inline: 9px; gap: 10px;
    border-radius: 9px; font-size: 13px; font-weight: 550; }
  .kx-dock .kw-rg-dock-route[aria-current="page"] { color: var(--kx-amber); }
  .kx-dock .kw-rg-dock-icon { flex-basis: 27px; width: 27px; height: 27px; }
  .kx-dock .kw-rg-dock-icon > svg { width: 16px; height: 16px; }
  .kx-dock .kw-rg-dock-route[aria-current="page"]::after { content: ''; position: absolute; inset-inline-end: 9px;
    width: 3px; height: 13px; border-radius: 2px; background: currentColor; }
  .kx-dock .kw-rg-dock-footer { margin-block-start: auto; }
  .kx-rail-status { display: grid; gap: 12px; padding: 12px 11px; }
  .kx-rail-info { padding: 10px 11px; background: var(--kx-raised); border: 1px solid var(--kx-line); border-radius: 10px; }
  .kx-rail-info > small { font: 600 11px var(--kx-font-sans); }
  .kx-rail-info ul { display: grid; gap: 4px; margin-block: 7px 2px; }
  .kx-rail-info li { display: flex; align-items: center; gap: 7px; font-size: 11px; }
  .kx-rail-info li b { margin-left: auto; color: var(--kx-jade); font: 600 11px var(--kx-font-mono); }
  .kx-rail-info li:has(.kx-led[data-off="true"]) b { color: var(--kx-amber); }
  .kx-rail-toggle { display: flex; align-items: center; gap: 14px; min-height: 41px; padding-inline: 15px; border: 1px solid transparent;
    border-radius: 9px; background: none; color: var(--kx-muted); font-size: 13px; font-weight: 550; }
  .kx-rail-toggle:hover { background: var(--kx-raised); color: var(--kx-ink); }
  .kx-dock[data-collapsed="true"] .kx-brand { padding-inline: 0; justify-content: center; }
  .kx-dock[data-collapsed="true"] :is(.kx-brand-text, .kx-rail-info, .kx-rail-toggle span) { display: none; }
  .kx-dock[data-collapsed="true"] .kx-rail-toggle { padding-inline: 0; justify-content: center; }
  .kx-dock[data-collapsed="true"] .kx-rail-toggle svg { transform: scaleX(-1); }
  .kx-dock[data-collapsed="true"] .kw-rg-dock-route { padding-inline: 0; }
  .kx-dock[data-collapsed="true"] .kw-rg-dock-route[aria-current="page"]::after { inset-inline-end: 3px; height: 11px; }
  .kx-led, .kx-status::before { display: inline-block; content: ''; flex: none; width: 6px; height: 6px;
    border-radius: 50%; background: var(--kx-jade); }
  .kx-led[data-off="true"], .kx-status[data-off="true"]::before { background: var(--kx-alert); }
  .kx-status { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
  .kx-shell .kx-status, .kx-shell .kx-cache-memory { color: var(--kx-jade); }
  .kx-shell .kx-status[data-off="true"] { color: var(--kx-alert); }
  .kx-drawer-shade { display: none; }

  .kx-stage { flex: 1; min-width: 0; outline: none; container-type: inline-size; }
  .kx-topbar { position: sticky; top: 0; z-index: 7; display: flex; align-items: center; justify-content: space-between;
    gap: 12px; min-height: var(--kx-topbar-height); padding-inline: var(--kx-gutter);
    background: color-mix(in srgb, var(--kx-bg) 35%, var(--kx-surface)); border-block-end: 1px solid var(--kx-line); }
  .kx-plane, .kx-plane-title, .kx-tools, .kx-actions, .kx-heading, .kx-field-inline {
    display: flex; align-items: center; gap: 8px; min-width: 0;
  }
  .kx-plane-title { white-space: nowrap; font-size: 13px; }
  .kx-plane-title svg { color: var(--kx-ice); }
  .kx-plane-title span { color: var(--kx-muted); }
  .kx-online { display: flex; align-items: center; gap: 7px; margin-inline-start: 8px; padding-inline-start: 14px;
    border-inline-start: 1px solid var(--kx-line); color: var(--kx-jade); font-size: 12px; white-space: nowrap; }
  .kx-online:has(.kx-led[data-off="true"]) { color: var(--kx-alert); }
  .kx-online .kx-led[data-off="false"] { animation: kx-signal 2600ms ease-out infinite; }
  @keyframes kx-signal {
    0%, 45%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--kx-jade) 25%, transparent); }
    25% { box-shadow: 0 0 0 5px transparent; }
  }
  .kx-tools { flex: none; }
  .kx-topbar kbd { padding: 0 5px; border: 1px solid var(--kx-line); border-radius: 4px;
    color: var(--kx-muted); font: 11px/1.55 var(--kx-font-mono); }
  .kx-topbar .kx-menu, .kx-topbar .kx-mobile-brand { display: none; }
  .kx-button, .kx-shell :where(select, input[type="search"]) {
    min-height: 36px; border: 1px solid var(--kx-line); border-radius: 8px; background-color: var(--kx-raised); color: var(--kx-ink);
  }
  .kx-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; padding: 6px 11px; font-size: 12px;
    font-weight: 620; white-space: nowrap; transition: background-color var(--kx-motion-ms) ease, border-color var(--kx-motion-ms) ease; }
  .kx-button:hover, .kx-shell select:hover { border-color: var(--kw-dock-active-border); }
  .kx-button.kx-primary { border-color: var(--kx-amber); background-color: var(--kx-amber); color: var(--kx-on-amber); }
  .kx-button.kx-primary:hover { background: color-mix(in srgb, var(--kx-amber) 90%, var(--kx-ink)); }
  .kx-button:disabled { background: var(--kx-well); color: var(--kx-muted); border-color: var(--kx-line); }
  .kx-icon { width: 36px; padding: 4px; }
  .kx-shell select { max-width: 100%; padding: 4px 8px; font-size: 12px; }

  .kx-view { display: grid; max-width: 1560px; margin-inline: auto; padding: 22px var(--kx-gutter) 28px;
    grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
    grid-template-areas: "heading heading" "instruments instruments" "health health" "spectrum queue"; gap: var(--kx-gap); }
  .kx-stage[data-layout="focus"] .kx-view {
    grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
    grid-template-areas: "heading heading" "instruments instruments" "spectrum queue" "health health";
  }
  .kx-stage[data-layout="compact"] .kx-view {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.28fr); gap: 10px;
    grid-template-areas: "heading heading" "health health" "instruments instruments" "queue spectrum";
  }
  .kx-stage-heading { grid-area: heading; display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin-block-end: 2px; }
  .kx-stage-heading h1 { font: 650 clamp(25px, 3vw, 35px)/1.18 var(--kx-font-sans); letter-spacing: -.04em; overflow-wrap: anywhere; }
  .kx-stage-heading p { margin-top: 7px; color: var(--kx-muted); font-size: 13px; }
  .kx-scope { display: inline-flex; align-items: center; gap: 7px; min-height: 31px; padding: 4px 9px;
    border: 1px solid var(--kx-line); border-radius: 7px; background: var(--kx-raised); color: var(--kx-muted);
    font-size: 12px; white-space: nowrap; }
  .kx-card { position: relative; min-width: 0; padding: var(--kx-inset); border: 1px solid var(--kx-line); border-radius: var(--kx-radius);
    background: linear-gradient(133deg, color-mix(in srgb, var(--kx-ink) 3%, transparent), transparent 53%), var(--kx-surface);
    box-shadow: inset 0 1px color-mix(in srgb, var(--kx-ink) 12%, transparent), 0 12px 30px rgb(0 0 0 / .19); }
  .kx-glass { isolation: isolate; }
  .kx-glass::after { content: ''; position: absolute; z-index: -1; inset: 0; pointer-events: none; border-radius: inherit; opacity: 0;
    background: radial-gradient(ellipse 150px 100px at var(--kw-sheen-x, 50%) var(--kw-sheen-y, 0%), var(--kx-warm-halo), transparent);
    transition: opacity var(--kx-motion-ms) var(--kx-ease); }
  .kx-glass[data-sheen="active"]::after { opacity: 1; }
  .kx-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
  .kx-heading { gap: 7px; font-weight: 640; letter-spacing: -.015em; }
  .kx-heading > svg { color: var(--kx-amber); flex: none; }
  .kx-instruments { grid-area: instruments; display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); gap: var(--kx-gap); }
  .kx-stage[data-layout="focus"] .kx-instruments { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); }
  .kx-stage[data-layout="compact"] .kx-instruments { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); }
  .kx-stage[data-layout="compact"] .kx-card { padding: 13px; }
  .kx-shell .kw-rg-dock-segments { --kw-dock-segment-padding: 3px; border: 1px solid var(--kx-line);
    border-radius: 9px; background-color: var(--kx-well); }
  .kx-shell .kw-rg-dock-segment { min-height: 27px; padding: 4px 9px; border-radius: 6px; color: var(--kx-muted); font-size: 12px; }
  .kx-shell .kw-rg-dock-segment[aria-selected="true"] { color: var(--kx-amber); }
  .kx-shell .kw-rg-dock-segment-indicator { border: 1px solid var(--kw-dock-active-border);
    border-radius: 6px; box-sizing: border-box; background: var(--kw-dock-active-bg); }

  .kx-thru, .kx-cache { display: flex; flex-direction: column; min-height: 415px; }
  .kx-thru { background-image: radial-gradient(ellipse at 16% -6%, var(--kx-warm-halo), transparent 62%),
    linear-gradient(143deg, color-mix(in srgb, var(--kx-ink) 3.5%, transparent), transparent 60%); }
  .kx-reading-row { display: flex; justify-content: space-between; align-items: end; gap: 12px; margin: 16px 0 14px; }
  .kx-reading { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
  .kx-reel { --kw-font-sans: var(--kx-font-display); }
  .kx-reel .kw-root { width: auto !important; padding: 0 !important; border: 0 !important; background: none !important; box-shadow: none !important; }
  .kx-reel .kw-root > header { display: none !important; }
  .kx-reel .kw-root > div { min-height: 0 !important; padding: 0 !important; border: 0 !important; background: none !important; }
  .kx-reel .kw-egr-readout { font: 670 clamp(38px, 5.2cqw, 72px)/1.02 var(--kx-font-display) !important;
    letter-spacing: -.035em !important; font-variant-numeric: tabular-nums !important; }
  .kx-unit { font: 600 clamp(11px, 1.3cqw, 17px)/1 var(--kx-font-mono); color: var(--kx-amber); }
  .kx-load-delta { display: flex; align-items: center; gap: 5px; margin-block-start: 7px; color: var(--kx-amber); }
  .kx-load-delta b { font: 700 11px var(--kx-font-mono); color: var(--kx-jade); }
  .kx-load-delta b[data-negative="true"] { color: var(--kx-amber); }
  .kx-spark { display: block; width: 100%; height: 30px; }
  .kx-history { color: var(--kx-amber); width: clamp(65px, 24%, 185px); text-align: end; }
  .kx-history .kx-spark { height: 37px; }
  .kx-history small { display: block; margin-top: 3px; }

  .kx-topology { margin-block-start: auto; overflow: hidden; color: var(--kx-muted); background-color: var(--kx-well);
    border: 1px solid color-mix(in srgb, var(--kx-amber) 12%, var(--kx-line)); border-radius: 12px;
    background-image: radial-gradient(ellipse at 30% 50%, color-mix(in srgb, var(--kx-amber) 5%, transparent), transparent 60%),
      radial-gradient(circle, color-mix(in srgb, var(--kx-ice) 14%, transparent) .6px, transparent .9px);
    background-size: auto, 15px 15px;
  }
  .kx-topology figcaption, .kx-map-detail, .kx-quota, .kx-range-ticks, .kx-host-metric {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
  }
  .kx-topology figcaption { padding: 9px 11px 5px; font-size: 12px; }
  .kx-map { position: relative; isolation: isolate; display: grid; height: 150px;
    grid-template-columns: minmax(0, 31%) minmax(0, 1fr) minmax(0, 38%);
    grid-template-rows: repeat(3, minmax(0, 1fr)); align-items: center; padding: 3px 11px; gap: 5px 0; }
  .kx-wires { position: absolute; z-index: -1; inset: 0; width: 100%; height: 100%;
    pointer-events: none; color: var(--kw-dock-active-border); }
  .kx-wire-active { color: var(--kx-amber); stroke-width: 2; }
  .kx-map-node { display: flex; align-items: center; gap: 7px; grid-column: 3; min-width: 0; min-height: 44px;
    background: var(--kx-raised); color: var(--kx-ink); border: 1px solid color-mix(in srgb, var(--kx-amber) 12%, var(--kx-line));
    padding: 4px 7px; border-radius: 7px; font-size: 12px; text-align: start; }
  .kx-map-node[aria-pressed="true"], .kx-map-node:hover {
    border-color: color-mix(in srgb, var(--kx-amber) 48%, var(--kx-line)); background: var(--kw-dock-active-bg); }
  .kx-map-node svg { color: var(--kx-amber); flex: none; }
  .kx-map-node small, .kx-map-node strong { display: block; line-height: 1.2; }
  .kx-map-node strong { font-weight: 620; }
  .kx-map-node .kx-led { margin-inline-start: auto; }
  .kx-ingress { grid-column: 1; grid-row: 2; }
  .kx-topology .kx-map-detail { background: var(--kx-well); min-height: 35px; padding: 6px 10px; }
  .kx-map-detail { flex-wrap: wrap; padding-block-start: 8px; border-block-start: 1px solid var(--kx-line); color: var(--kx-muted); font-size: 12px; }
  .kx-map-detail strong { color: var(--kx-ink); }
  .kx-map-detail small { color: var(--kx-ice); }

  .kx-cache-display { flex: 1; display: grid; justify-items: center; align-content: center; padding-block: 3px 7px; }
  .kx-dial { position: relative; isolation: isolate; display: grid; place-items: center; width: min(100%, 220px); aspect-ratio: 1; }
  .kx-dial::before { content: ''; position: absolute; z-index: -1; width: 79%; aspect-ratio: 1;
    border-radius: 50%; background: radial-gradient(circle at 40% 36%, var(--kx-raised), var(--kx-well) 67%, transparent 70%); }
  .kx-ticks { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .kx-ticks line { stroke: color-mix(in srgb, var(--kx-line) 70%, var(--kx-muted)); stroke-width: .7px; }
  .kx-ticks .kx-tick-major { stroke: var(--kx-muted); stroke-width: 1px; }
  .kx-ring-guide { stroke: var(--kx-line); stroke-dasharray: 1 4; }
  .kx-ring-track { stroke: var(--kx-line); }
  .kx-ring-value { transition: stroke-dasharray var(--kx-motion-ms) var(--kx-ease); }
  .kx-ring-beacon { transform-origin: 110px 110px; transition: transform var(--kx-motion-ms) var(--kx-ease); }
  .kx-dial-reading { display: grid; gap: 4px; justify-items: center; }
  .kx-dial-reading strong { font: 650 clamp(34px, 4.4cqw, 48px)/1.02 var(--kx-font-display); letter-spacing: -.035em; }
  .kx-cache-display .kx-gauge-key { margin: 3px 0 0; gap: 7px; }
  .kx-switches { display: grid; gap: 2px; }
  .kx-switch { width: 100%; display: flex; align-items: center; gap: 8px; padding: 6px 0; min-height: 32px; border: 0;
    border-block-start: 1px solid var(--kx-line); background: transparent; text-align: start; }
  .kx-switch:hover { color: var(--kx-amber); }
  .kx-switch strong { font-size: 12px; font-weight: 500; } .kx-switch small { margin-inline-start: auto; }
  .kx-switch-track { display: inline-flex; align-items: center; flex: none; width: 30px; height: 17px; padding: 2px;
    margin-inline-start: auto; border: 1px solid var(--kx-muted); border-radius: 12px; background: var(--kx-raised); }
  .kx-switch small + .kx-switch-track { margin-inline-start: 0; }
  .kx-switch-track::before { content: ''; width: 11px; height: 11px; border-radius: 50%; background: var(--kx-muted);
    transition: transform var(--kx-motion-ms) var(--kx-ease), background-color var(--kx-motion-ms) ease; }
  .kx-switch[aria-checked="true"] .kx-switch-track { background: var(--kw-dock-active-bg); border-color: var(--kw-dock-active-border); }
  .kx-switch[aria-checked="true"] .kx-switch-track::before { transform: translateX(13px); background: var(--kx-amber); }

  .kx-kpis { grid-area: health; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--kx-gap); }
  .kx-kpi { min-height: 145px; padding: 12px clamp(11px, 1.65cqw, 17px) 9px; }
  .kx-kpi h3 { margin-block-end: 7px; color: var(--kx-muted); font-size: 12px; font-weight: 600; }
  .kx-kpi-number { font: 650 clamp(25px, 3.1cqw, 38px)/1.02 var(--kx-font-display); letter-spacing: -.035em; }
  .kx-kpi-number small { margin-inline-start: 4px; }
  .kx-kpi-trace { margin-top: 6px; }
  .kx-kpi-trace small { display: block; }
  .kx-kpi-trace .kx-spark { margin-block-start: 6px; color: var(--kx-jade); }
  .kx-kpi[data-tone="amber"] .kx-spark { color: var(--kx-amber); }
  .kx-kpi[data-tone="ice"] .kx-spark { color: var(--kx-ice); }

  .kx-spectrum { grid-area: spectrum; min-height: 305px; }
  .kx-queue { grid-area: queue; }
  .kx-legend, .kx-trace-key { display: flex; flex-wrap: wrap; gap: 13px; align-items: center; margin: 12px 0 7px; }
  .kx-legend span { display: inline-flex; align-items: center; gap: 6px; color: var(--kx-muted); font: 11px var(--kx-font-mono); }
  .kx-legend i { display: inline-block; flex: none; width: 12px; height: 3px; border-radius: 2px; background: var(--kx-amber); }
  .kx-legend span + span i { background: var(--kx-jade); }
  .kx-plot, .kx-latency-plot { display: flex; align-items: stretch; gap: 5px; }
  .kx-axis { display: flex; flex-direction: column; justify-content: space-between; align-items: end; padding-bottom: 23px; }
  .kx-axis-right { align-items: start; }
  .kx-axis small, .kx-bars small { font-size: 10px; line-height: 1; }
  .kx-bars { flex: 1; min-width: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); height: 149px; }
  .kx-bar-pair { display: grid; grid-template-rows: minmax(0, 1fr) 23px; padding: 0; border: 0; background: transparent; min-width: 0; }
  .kx-columns { display: flex; align-items: end; justify-content: center; gap: clamp(3px, 1cqw, 9px); border-block-end: 1px solid var(--kx-line);
    background: repeating-linear-gradient(to top, transparent 0 calc(33.333% - 1px), var(--kx-line) 33.333%); }
  .kx-columns i { width: clamp(9px, 24%, 26px); border: 1px solid var(--kx-amber); border-radius: 4px 4px 0 0;
    background: linear-gradient(to top, var(--kw-dock-active-bg), var(--kx-amber)); transition: height var(--kx-motion-ms) var(--kx-ease); }
  .kx-columns i + i { border-color: var(--kx-jade); background: linear-gradient(to top, var(--kx-raised), var(--kx-jade)); }
  .kx-bar-pair small { margin: auto 0; color: var(--kx-muted); overflow-wrap: anywhere; }
  .kx-bar-pair[aria-pressed="true"] small { color: var(--kx-amber); }
  .kx-spectrum .kx-map-detail { margin-top: 6px; }
  .kx-quota { margin-top: 14px; color: var(--kx-muted); font-size: 12px; }
  .kx-quota output, .kx-queue-predictions dd { color: var(--kx-amber); font: 650 18px var(--kx-font-display); }
  .kx-shell input[type="range"] { width: 100%; height: 25px; margin: 1px 0 0; accent-color: var(--kx-amber); vertical-align: middle; }
  .kx-queue input[type="range"] { appearance: none; background: transparent; }
  .kx-queue input[type="range"]::-webkit-slider-runnable-track {
    height: 5px; border-radius: 5px; background: linear-gradient(90deg, var(--kx-amber) 0 var(--kx-range-fill), var(--kx-line) var(--kx-range-fill)); }
  .kx-queue input[type="range"]::-webkit-slider-thumb { appearance: none; width: 15px; height: 15px; margin-top: -5px;
    border: 1px solid var(--kx-ink); border-radius: 50%; background: var(--kx-amber); box-shadow: 0 0 0 3px var(--kx-warm-halo); }
  .kx-queue input[type="range"]::-moz-range-track { height: 5px; border-radius: 5px; background: var(--kx-line); }
  .kx-queue input[type="range"]::-moz-range-progress { height: 5px; border-radius: 5px; background: var(--kx-amber); }
  .kx-range-ticks small { font-size: 11px; }
  .kx-queue-predictions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-block: 10px; }
  .kx-queue-predictions > div { border: 1px solid var(--kx-line); border-radius: 7px; background: var(--kx-well); padding: 7px 9px; }
  .kx-queue-predictions dt { color: var(--kx-muted); font: 11px var(--kx-font-mono); }
  .kx-queue-predictions dd { color: var(--kx-ink); font-size: 22px; margin-top: 3px; }
  .kx-lanes > li { display: flex; align-items: center; gap: 7px; padding: 6px 0; border-block-start: 1px solid var(--kx-line); font-size: 12px; }
  .kx-lanes b, .kx-lanes strong { font: 500 11px var(--kx-font-mono); }
  .kx-lanes b { color: var(--kx-muted); min-width: 23px; }
  .kx-lanes li:first-child b { color: var(--kx-amber); }
  .kx-lanes li:nth-child(2) b { color: var(--kx-ice); }
  .kx-lanes strong { color: var(--kx-muted); margin-inline-start: auto; }
  .kx-job { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 5px 8px; margin-top: 6px;
    min-height: 32px; border: 1px solid var(--kw-dock-active-border); border-radius: 7px; background: var(--kx-well); }
  .kx-link { border: 0; background: transparent; color: var(--kx-amber); font: 650 12px var(--kx-font-sans); margin-inline-start: auto; padding: 3px 0; }
  .kx-route { grid-column: 1 / -1; display: grid; gap: var(--kx-gap); min-width: 0; }
  .kx-muted { margin-top: 4px; color: var(--kx-muted); font-size: 12px; }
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

  @container (max-width: 870px) {
    .kx-stage[data-layout] .kx-instruments { grid-template-columns: minmax(0, 1fr); }
    .kx-stage[data-layout] .kx-view { grid-template-columns: minmax(0, 1fr); grid-template-areas: "heading" "instruments" "health" "spectrum" "queue"; }
    .kx-stage[data-layout="focus"] .kx-view { grid-template-areas: "heading" "instruments" "spectrum" "queue" "health"; }
    .kx-stage[data-layout="compact"] .kx-view { grid-template-areas: "heading" "health" "instruments" "queue" "spectrum"; }
    .kx-thru, .kx-cache { min-height: 0; }
    .kx-reel .kw-egr-readout { font-size: clamp(38px, 8cqw, 66px) !important; }
    .kx-dial-reading strong { font-size: 44px; }
  }
  @container (max-width: 610px) {
    .kx-view { padding-block: 17px 20px; }
    .kx-stage-heading h1 { font-size: 26px; }
    .kx-stage-heading p { font-size: 12px; }
    .kx-scope { display: none; }
    .kx-view, .kx-kpis, .kx-instruments { gap: 11px; }
    .kx-card { padding: 13px; }
    .kx-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .kx-kpi { min-height: 126px; padding: 10px; }
    .kx-kpi-number { font-size: clamp(25px, 6cqw, 35px); }
    .kx-route-grid { grid-template-columns: minmax(0, 1fr); }
    .kx-stage[data-layout] .kx-route { width: 100%; }
    .kx-audit li { flex-wrap: wrap; }
    .kx-audit li > span { flex-basis: 100%; }
  }
  @container (max-width: 440px) {
    .kx-map { grid-template-columns: minmax(0, 34%) minmax(0, 1fr) minmax(0, 44%); padding-inline: 7px; }
    .kx-map-node { padding-inline: 4px; gap: 4px; }
    .kx-map-node svg { width: 13px; height: 13px; }
    .kx-shell .kw-rg-dock-segment { padding-inline: 6px; }
    .kx-reading-row { gap: 8px; }
  }
  @media (max-width: 960px) {
    .kx-topbar kbd { display: none; }
    .kx-online { margin-inline-start: 0; padding-inline-start: 8px; }
  }
  @media (max-width: 700px) {
    .kx-shell { --kx-topbar-height: 56px; }
    .kx-room { display: block; }
    .kx-topbar { gap: 5px; padding-inline: 9px; }
    .kx-topbar :is(.kx-plane-title, .kx-action-caption) { display: none; }
    .kx-topbar .kx-menu { display: inline-flex; }
    .kx-topbar .kx-mobile-brand { display: block; font-size: clamp(12px, 4.3vw, 19px); white-space: nowrap; }
    .kx-plane, .kx-tools { gap: 5px; }
    .kx-online { padding: 0; border: 0; }
    .kx-online > span:last-child { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
    .kx-topbar .kx-button { min-width: 35px; min-height: 35px; padding-inline: 7px; }
    .kx-rail-host { display: none; position: fixed; inset: var(--kx-topbar-height) auto 0 0; width: min(260px, 83vw); }
    .kx-rail-host[data-drawer="true"] { display: block; overflow-y: auto; }
    .kx-room .kx-dock { width: 100%; min-height: 100%; }
    .kx-room .kx-dock .kx-brand { padding-inline: 17px; justify-content: start; }
    .kx-dock[data-collapsed="true"] .kx-brand-text, .kx-dock[data-collapsed="true"] .kx-rail-info { display: block; }
    .kx-dock[data-collapsed="true"] .kw-rg-dock-route { justify-content: start; padding-inline: 9px; }
    .kx-dock[data-collapsed="true"] .kw-rg-dock-label, .kx-dock[data-collapsed="true"] .kw-rg-dock-group-title { display: block; }
    .kx-dock .kx-rail-toggle { display: none; }
    .kx-drawer-shade { display: block; position: fixed; inset: var(--kx-topbar-height) 0 0; z-index: 6;
      border: 0; background: rgb(5 4 3 / .63); }
  }
  @media (max-width: 360px) {
    .kx-history, .kx-topbar .kx-primary svg { display: none; }
  }

}`;

const guards = `@layer locked-eu-guard {
  .kx-shell :is([data-kw-highlighted="true"], [data-kaiwu-active="true"]) { outline: 2px solid var(--kx-amber); outline-offset: -2px; }
  .kx-shell[data-reduced-motion="true"] *, .kx-shell[data-reduced-motion="true"] *::before, .kx-shell[data-reduced-motion="true"] *::after { transition: none; animation: none; }
  .kx-shell[data-reduced-motion="true"] .kx-glass::after { display: none; }
  html:has(.kx-shell[data-reduced-motion="true"]) { transition-duration: 0ms; }
  .kx-shell[data-low-gpu="true"] .kx-card { box-shadow: none; background-image: none; }
  @media (prefers-reduced-motion: reduce) {
    .kx-shell *, .kx-shell *::before, .kx-shell *::after { transition: none; animation: none; scroll-behavior: auto; }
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
