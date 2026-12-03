import { LIVE_ACTIVITIES_THEME_CSS } from './live-activities-theme.js';

export const LIVE_ACTIVITIES_STYLES_CSS = `
@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;
@layer reset {
  html:has(.la-root), body:has(.la-root) { min-height: 100%; margin: 0; background-color: var(--la-bg, #070709); }
}
${LIVE_ACTIVITIES_THEME_CSS}
@layer base-layout {
  .la-root, .la-root *, .la-root *::before, .la-root *::after { box-sizing: border-box; }
  .la-root {
    --kw-bg: var(--la-bg); --kw-surface: var(--la-panel); --kw-surface-elevated: var(--la-raised);
    --kw-ink: var(--la-ink); --kw-ink-muted: var(--la-muted); --kw-border: var(--la-line);
    --kw-accent: var(--la-accent); --kw-accent-ink: var(--la-accent-ink);
    --kw-font-sans: var(--la-font-body); --kw-font-mono: var(--la-font-mono);
    background: var(--la-bg); color: var(--la-ink); min-width: 0; min-height: 100vh; position: relative;
    padding: 17px clamp(11px, 3.15vw, 48px) 24px; font: 400 14px/1.32 var(--la-font-body);
    font-variant-numeric: tabular-nums; text-align: left; -webkit-font-smoothing: antialiased;
  }
  .la-root[data-slow=true] { --la-tempo: 960ms; }
  .la-root :where(h1, h2, h3, p, pre) { margin: 0; }
  .la-root :where(button) { border: 1px solid var(--la-line); border-radius: 999px; color: var(--la-ink);
    background: var(--la-raised); font: inherit; padding: 4px 9px; cursor: pointer; }
  .la-root button:disabled { cursor: default; color: var(--la-muted); }
  .la-root :where(button, input, pre, [tabindex]):focus-visible { outline: 2px solid var(--la-accent); outline-offset: 2px; }
  .la-root :where(button):hover:not(:disabled) { border-color: var(--la-muted); }
  .la-skip { position: absolute; top: 4px; left: 4px; transform: translateY(-160%); padding: 8px;
    background: var(--la-ink); color: var(--la-bg); z-index: 5; }
  .la-skip:focus { transform: none; }
  .la-head, .la-stage, .la-index { max-width: 1280px; margin-inline: auto; }

  .la-head { display: grid; grid-template-columns: minmax(0, auto) minmax(0, 1fr); align-items: center; gap: 14px;
    border: 1px solid var(--la-line); border-radius: 999px; background: var(--la-panel); padding: 9px 13px 9px 17px;
    box-shadow: 0 6px 29px #0003, inset 0 1px 0 #ffffff0d; }
  .la-mast { min-width: 0; }
  .la-mast h1 { font-size: 20px; font-weight: 660; letter-spacing: -.025em; line-height: 1.08; }
  .la-mast p { margin-top: 4px; color: var(--la-muted); font: 540 9px/1.3 var(--la-font-mono); letter-spacing: .064em; }
  .la-controls { display: grid; grid-template-columns: minmax(0,1fr) auto auto; align-items: center; gap: 6px; min-width: 0; }
  .la-clock, .la-index-head, .la-dialog-head, .la-appearance, .la-swatches, .la-layouts {
    display: flex; align-items: center; flex-wrap: wrap; gap: 6px; min-width: 0;
  }
  .la-clock button, .la-specs, .la-index-head button { min-height: 30px; font-size: 12px; white-space: nowrap; }
  .la-clock button[aria-pressed=true] { border-color: color-mix(in srgb, var(--la-green) 53%, var(--la-line)); }
  .la-clock b { color: var(--la-amber); font-weight: 650; }
  .la-led { display: inline-block; width: 6px; height: 6px; margin-right: 6px; vertical-align: .09em; border-radius: 50%; background: var(--la-muted); }
  [aria-pressed=true] > .la-led { background: var(--la-green); box-shadow: 0 0 9px var(--la-green); }
  .la-filter.kw-rg-dock-segments { justify-self: center; display: flex; align-items: center; gap: 3px; min-width: 0;
    max-width: 100%; padding: 0; border: 0; background: transparent; }
  .la-filter .kw-rg-dock-segment { min-width: 0; min-height: 29px; padding: 5px 9px; color: var(--la-muted); border: 0;
    border-radius: 999px; background: transparent; font: 620 12px/1.2 var(--la-font-body); white-space: nowrap; }
  .la-filter .kw-rg-dock-segment:hover { color: var(--la-ink); background: var(--la-raised); }
  .la-filter .kw-rg-dock-segment[aria-selected=true] { color: var(--la-bg); background: var(--la-ink); }
  .la-filter .kw-rg-dock-segment-indicator { display: none; }

  .la-stage { --columns: 3; --card-height: 144px;
    display: grid; grid-template-columns: repeat(var(--columns), minmax(0,1fr)); grid-auto-rows: minmax(var(--card-height), auto);
    gap: var(--la-gap); margin-top: 16px; }
  /* Each semantic family spans the shared rows occupied by its cards, which retain their order in the wall. */
  .la-group { --first-row: round(down, var(--first-card) / var(--columns), 1);
    display: grid; grid-template-columns: subgrid; grid-template-rows: subgrid; grid-column: 1 / -1;
    grid-row: calc(1 + var(--first-row)) / calc(2 + round(down, var(--last-card) / var(--columns), 1));
    pointer-events: none; }
  .la-group[hidden] { display: none; }
  .la-group > .la-card { grid-column: calc(1 + mod(var(--card-slot), var(--columns)));
    grid-row: calc(1 + round(down, var(--card-slot) / var(--columns), 1) - var(--first-row)); pointer-events: auto; }
  .la-card, .la-widget { min-width: 0; }
  .la-root [data-signal=pink] { --signal: var(--la-pink); }
  .la-root [data-signal=amber] { --signal: var(--la-amber); }
  .la-root [data-signal=red] { --signal: var(--la-red); }
  .la-root [data-signal=purple] { --signal: var(--la-purple); }
  .la-root [data-signal=blue] { --signal: var(--la-blue); }
  .la-root [data-signal=green] { --signal: var(--la-green); }
  .la-card { position: relative; display: grid; grid-template-rows: auto 1fr; gap: 5px; min-height: 0;
    border: 1px solid var(--la-line); border-radius: var(--la-radius); padding: 9px 16px 12px;
    background-color: var(--la-panel); box-shadow: 0 8px 30px #0005, inset 0 1px 0 #ffffff0b;
    transition: filter var(--la-tempo) var(--la-ease), border-color var(--la-tempo) var(--la-ease), transform var(--la-tempo) var(--la-ease); }
  .la-card:hover, .la-card:focus-within { border-color: var(--la-muted); }
  .la-stage[data-depth=true] .la-card[data-focused=false] { filter: saturate(.59) blur(.65px); transform: scale(.984); }
  .la-stage[data-depth=true] .la-card[data-focused=true] { border-color: var(--signal); box-shadow: 0 0 0 1px var(--signal), 0 0 24px color-mix(in srgb,var(--signal) 19%,transparent); }
  .la-stage[data-depth=true] .la-card:focus-within, .la-stage[data-depth=true] .la-card:hover { filter: none; }
  .la-card-head, .la-row, .la-song, .la-call, .la-buttons, .la-score, .la-flight, .la-stop-labels, .la-breath, .la-timer-label {
    display: flex; align-items: center; min-width: 0; gap: 8px;
  }
  .la-card-head, .la-row, .la-score, .la-flight, .la-stop-labels { justify-content: space-between; }
  .la-card-head h3 { min-width: 0; font-size: 12px; }
  .la-card-head h3 button { display: block; padding: 3px 0; text-align: left;
    color: var(--la-muted); background: transparent; border: 0; font-weight: 650; }
  .la-card-head h3 button[aria-pressed=true] { color: var(--signal); }
  .la-match-live { display: flex; align-items: center; gap: 7px; color: var(--la-red); letter-spacing: .1em; }
  .la-match-live::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: currentColor; box-shadow: 0 0 9px currentColor; }
  .la-inspect { flex: 0 0 24px; height: 24px; padding: 0; color: var(--la-muted); background: transparent; border-color: transparent; }
  .la-widget { display: grid; align-content: space-between; gap: 6px; }
  .la-widget small { color: var(--la-muted); font-size: 11px; font-weight: 480; }
  .la-widget button { min-height: 26px; font-size: 11px; font-weight: 600; }
  .la-widget > button { justify-self: start; }
  .la-widget strong { font-weight: 650; }
  .la-widget :is(.la-main-value, .la-flight strong) { display: block; font-size: clamp(17px, 1.53vw, 23px); line-height: 1.1; letter-spacing: -.026em; }
  .la-row { flex-wrap: wrap; gap: 4px 8px; }
  .la-mono { font-family: var(--la-font-mono); }
  .la-signal { color: var(--signal); }

  .la-song, .la-call { gap: 10px; }
  .la-song > div, .la-call > div { min-width: 0; flex: 1; }
  .la-song strong, .la-call strong, .la-song small, .la-call small { display: block; }
  .la-song strong, .la-call strong { font-size: 17px; line-height: 1.18; }
  .la-cover { width: 42px; height: 42px; flex: none; border-radius: 8px; box-shadow: 0 0 16px #e75b9a49; }
  .la-wave { display: flex; align-items: center; justify-content: center; gap: 3px; height: 25px; min-width: 0; }
  .la-wave i { display: block; flex: 1; height: 100%; background: var(--signal); border-radius: 4px;
    box-shadow: 0 0 7px color-mix(in srgb, var(--signal) 46%, transparent); }
  .la-song .la-wave, .la-call .la-wave { width: clamp(40px, 5vw, 64px); }
  .la-buttons { gap: 4px; }
  .la-buttons button { display: grid; place-content: center; min-width: 27px; padding: 1px 5px; background: transparent; border-color: transparent; }
  .la-meter { border-radius: 6px; height: 3px; background: var(--la-line); }
  .la-meter i { display: block; height: 100%; border-radius: inherit; background: var(--signal);
    box-shadow: 0 0 8px color-mix(in srgb,var(--signal) 55%,transparent); }
  .la-card[data-activity-id="02"] small b { color: var(--signal); }
  .la-steps { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); position: relative; gap: 2px; }
  .la-steps::before { content: ""; position: absolute; top: 11px; left: 12.5%; right: 12.5%; height: 2px; border-radius: 99px;
    background: linear-gradient(to right, var(--signal) var(--step-progress), var(--la-line) var(--step-progress)); }
  .la-steps button { display: grid; justify-items: center; gap: 4px; padding: 0; background: transparent; border: 0; min-width: 0; z-index: 1; }
  .la-steps i { display: grid; place-content: center; height: 24px; width: 24px; border-radius: 50%; background: var(--la-raised);
    border: 1px solid var(--la-line); font: 650 11px var(--la-font-mono); }
  .la-steps span { color: var(--la-muted); font-size: 10px; }
  .la-steps [data-done=true] i { color: var(--signal); border-color: var(--signal); }
  .la-steps [aria-pressed=true] i { color: var(--la-bg); background: var(--signal);
    box-shadow: 0 0 16px color-mix(in srgb, var(--signal) 52%, transparent); }
  .la-timer-label strong { font-size: 17px; }
  .la-ring { position: relative; width: 39px; height: 39px; flex: none; color: var(--signal); }
  .la-ring:has(span) { width: 48px; height: 48px; }
  .la-ring svg { display: block; width: 100%; height: 100%; fill: none; stroke-width: 5; }
  .la-ring-track { stroke: var(--la-line); }
  .la-ring-value { stroke: var(--signal); stroke-linecap: round; filter: drop-shadow(0 0 4px var(--signal)); }
  .la-ring span { position: absolute; inset: 0; display: grid; place-content: center; font: 650 10px var(--la-font-mono); }
  .la-actions { display: flex; gap: 8px; }
  .la-actions button { flex: 1; }
  .la-actions button:first-child { background: color-mix(in srgb,var(--signal) 15%,var(--la-panel)); color: var(--signal); }
  .la-score button { display: flex; align-items: center; gap: 6px; background: transparent; border: 0; padding: 0; color: var(--la-ink); }
  .la-score b { display: grid; place-items: center; flex: none; width: 26px; aspect-ratio: 1; border-radius: 50%;
    background: color-mix(in srgb, var(--la-blue) 19%, var(--la-panel)); color: var(--la-blue); font: 680 10px var(--la-font-mono); }
  .la-score button:last-child b { background: color-mix(in srgb,var(--la-red) 19%,var(--la-panel)); color: var(--la-red); }
  .la-card[data-activity-id="04"] .la-meter { background: var(--la-red); }
  .la-card[data-activity-id="04"] .la-meter i { background: var(--la-blue); box-shadow: 0 0 5px var(--la-blue); }
  .la-breath { align-self: start; }
  .la-halo { width: 47px; height: 47px; flex: none; fill: var(--la-purple); filter: drop-shadow(0 0 9px color-mix(in srgb,var(--la-purple) 65%,transparent)); }
  .la-flight strong { flex: none; }
  .la-flight-path { flex: 1; min-width: 0; width: 50%; max-width: 212px; height: 42px; }
  .la-path-track, .la-path-ink { fill: none; stroke-width: 2; stroke-linecap: round; }
  .la-path-track { stroke: var(--la-line); }
  .la-path-ink { stroke: var(--signal); filter: drop-shadow(0 0 3px var(--signal)); }
  .la-hist { width: 100%; height: 31px; display: flex; align-items: end; gap: 3px; }
  .la-hist i { flex: 1; min-width: 0; background: linear-gradient(0deg,color-mix(in srgb,var(--signal) 36%,var(--la-panel)),var(--signal));
    border-radius: 2px 2px 0 0; box-shadow: 0 -2px 7px color-mix(in srgb,var(--signal) 15%,transparent); }
  .la-card[data-activity-id="07"] .la-main-value, .la-card[data-activity-id="14"] .la-main-value { color: var(--la-green); }
  .la-axis small, .la-stop-labels span { font: 10px/1.25 var(--la-font-mono); color: var(--la-muted); }
  .la-slider { min-width: 0; }
  .la-slider input { display: block; width: 100%; height: 25px; margin: 0; appearance: none; cursor: pointer; background: transparent; }
  .la-slider input::-webkit-slider-runnable-track { height: 3px; border-radius: 99px;
    background: linear-gradient(to right,var(--signal) var(--stop-progress),var(--la-line) var(--stop-progress)); }
  .la-slider input::-webkit-slider-thumb { appearance: none; width: 14px; height: 14px; margin-top: -5.5px; border-radius: 50%;
    background: var(--signal); box-shadow: 0 0 10px var(--signal); }
  .la-slider input::-moz-range-track { height: 3px; border-radius: 99px; background: var(--la-line); }
  .la-slider input::-moz-range-progress { height: 3px; background: var(--signal); }
  .la-slider input::-moz-range-thumb { width: 14px; height: 14px; border-radius: 50%; border: 0;
    background: var(--signal); box-shadow: 0 0 10px var(--signal); }
  .la-stop-labels [data-current=true] { color: var(--signal); font-weight: 700; }
  .la-avatar { width: 41px; height: 41px; flex: none; display: grid; place-content: center; border-radius: 50%; color: #281411;
    background: radial-gradient(circle at 36% 26%, #ffd4a7, #f38961 88%); box-shadow: 0 0 12px #f086594d; font: 750 16px var(--la-font-body); }
  .la-widget .la-call-toggle { display: grid; place-content: center; flex: 0 0 31px; width: 31px; height: 31px; padding: 0;
    color: var(--la-bg); background: var(--la-green); border-color: transparent; }
  .la-widget .la-call-toggle[aria-pressed=true] { background: var(--la-red); }
  .la-widget:has(.la-call) { align-content: center; }
  .la-ride-path { display: block; width: 100%; height: 27px; }
  .la-card[data-activity-id="13"] .la-main-value { color: var(--la-red); }
  .la-widget .la-cells { display: grid; grid-template-columns: repeat(12,minmax(0,1fr)); align-items: center; gap: 4px;
    width: 100%; padding: 4px; background: transparent; border: 1px solid var(--la-line); border-radius: 7px; }
  .la-cells i { display: block; height: 16px; background: var(--la-raised); border-radius: 3px; }
  .la-cells i[data-lit=true] { background: linear-gradient(180deg, var(--la-green), color-mix(in srgb, var(--la-green) 60%, var(--la-panel)));
    box-shadow: 0 0 9px color-mix(in srgb,var(--la-green) 42%,transparent); }
  .la-pills { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 5px; align-self: center; }
  .la-pills > div { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 1px 4px; min-width: 0;
    padding: 4px 8px; border-radius: 999px; background: var(--la-raised); border: 1px solid var(--la-line); }
  .la-pills small { font-size: 10px; }
  .la-pills b { color: var(--signal); font: 650 10px/1.2 var(--la-font-mono); }
  .la-card[data-activity-id="15"] .la-widget { align-content: center; }

  .la-reel { position: relative; min-width: 0; pointer-events: none;
    --kw-bg: transparent; --kw-surface: transparent; --kw-border: transparent; --kw-shadow-sm: none; }
  .la-reel > section { position: absolute; inset: 0; }
  .la-reel > section > header { display: none !important; }
  .la-reel > section > div { display: contents !important; }
  .la-reel .kw-egr-readout { position: absolute; top: 50%; transform: translateY(-50%); }
  .la-reel .kw-egr-sep { white-space: pre; }
  .la-timer { width: 91px; height: 36px; --kw-ink: var(--la-amber); }
  .la-timer .kw-egr-readout { right: 0; }
  .la-score-value { width: 106px; height: 35px; }
  .la-score-value .kw-egr-readout { left: 50%; transform: translate(-50%,-50%); }

  .la-index { margin-top: 25px; padding: 15px 0 2px; border-top: 1px solid var(--la-line); }
  .la-index-head, .la-dialog-head { justify-content: space-between; }
  .la-index-head h2 { font-size: 17px; font-weight: 640; }
  .la-families { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: var(--la-gap); margin-top: 12px; }
  .la-family { text-align: left; background: var(--la-panel); border-radius: var(--la-radius); padding: 11px 14px; min-width: 0; }
  .la-family strong, .la-family span { display: block; }
  .la-family strong { margin-bottom: 3px; }
  .la-family span { color: var(--la-muted); font-size: 12px; }
  .la-family[aria-pressed=true] { border-color: var(--la-accent); }
  .la-appearance { justify-content: end; margin-top: 12px; font-size: 11px; }
  .la-swatches button, #la-theme-toggle { display: grid; place-items: center; width: 27px; height: 27px; padding: 0; }
  .la-swatches i { width: 9px; height: 9px; border-radius: 50%; }
  .la-swatches [aria-pressed=true], .la-layouts [aria-pressed=true] { border-color: var(--la-ink); }
  .la-layouts { gap: 4px; }
  .la-layouts button { text-transform: capitalize; }
  .la-dialog { max-width: calc(100vw - 28px); max-height: 84vh; width: 510px; overflow: auto; padding: 19px;
    border: 1px solid var(--la-line); border-radius: var(--la-radius); background: var(--la-panel); color: var(--la-ink);
    box-shadow: 0 18px 75px #0005; }
  .la-dialog::backdrop { background: #070913a6; }
  .la-dialog h2 { font-size: 24px; line-height: 1.15; }
  .la-dialog p { margin-top: 9px; color: var(--la-muted); }
  .la-dialog pre { max-height: 43vh; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; margin: 14px 0; padding: 14px;
    border: 1px solid var(--la-line); border-radius: 10px; background: var(--la-bg); color: var(--la-ink); font: 12px/1.6 var(--la-font-mono); }
  .la-toast:not(:empty) { position: fixed; bottom: 14px; left: 50%; transform: translateX(-50%); z-index: 3; width: max-content;
    max-width: calc(100% - 24px); padding: 8px 15px; border-radius: 999px; background: var(--la-accent); color: var(--la-accent-ink); font-size: 13px; }

  .la-stage[data-layout=focus] { --card-height: 154px; grid-template-columns: minmax(0, 1.22fr) repeat(2,minmax(0,.89fr)); }
  .la-stage[data-layout=focus] .la-card[data-focused=true] { border-color: var(--signal); }
  .la-stage[data-layout=compact] { --card-height: 125px; gap: 8px; }
  .la-stage[data-layout=compact] .la-card { padding: 7px 13px 8px; border-radius: 16px; gap: 3px; }
  .la-root[data-low-gpu=true] :is(.la-head, .la-card, .la-wave i, .la-steps i, .la-cells i, .la-cover) { box-shadow: none; }
  .la-root[data-low-gpu=true] :is(.la-halo, .la-ring-value, .la-path-ink), .la-root[data-low-gpu=true] .la-stage .la-card { filter: none; }
  @media (max-width: 1070px) {
    .la-head { grid-template-columns: 1fr; border-radius: var(--la-radius); gap: 8px; }
    .la-filter.kw-rg-dock-segments { justify-self: start; }
  }
  @media (max-width: 920px) {
    .la-stage, .la-stage[data-layout] { --columns: 2; grid-template-columns: repeat(2,minmax(0,1fr)); }
    .la-stage[data-layout=focus] { grid-template-columns: minmax(0, 1.14fr) minmax(0,.86fr); }
  }
  @media (max-width: 880px) {
    .la-controls { grid-template-columns: minmax(0,1fr) auto; row-gap: 7px; }
    .la-filter.kw-rg-dock-segments { grid-column: 1 / -1; width: 100%; justify-content: space-between; }
    .la-filter .kw-rg-dock-segment { padding-inline: 7px; font-size: 11px; white-space: normal; }
    .la-clock { gap: 4px; }
    .la-clock button, .la-specs { padding-inline: 7px; font-size: 11px; }
  }
  @media (max-width: 570px) {
    .la-stage, .la-stage[data-layout], .la-stage[data-layout=focus] { --columns: 1; grid-template-columns: minmax(0,1fr); }
    .la-stage { margin-top: 11px; }
    .la-families { grid-template-columns: minmax(0,1fr); gap: 8px; }
  }
}
@layer patch-eu {}
@layer locked-eu-guard {
  .la-root :is([data-kaiwu-active=true]:not(.la-group), .la-group[data-kaiwu-active=true] > .la-card) { outline: 2px solid var(--la-accent); outline-offset: -2px; }
  .la-root[data-still=true] *, .la-root[data-still=true] *::before, .la-root[data-still=true] *::after,
  html[data-reduced-motion=true] .la-root * { animation: none; transition: none; scroll-behavior: auto; }
  @media (prefers-reduced-motion: reduce) {
    .la-root *, .la-root *::before, .la-root *::after { animation: none; transition: none; scroll-behavior: auto; }
  }
}
`;
